/**
 * lib/recon.ts
 * Core reconciliation engine: smart file loader, fuzzy matching,
 * invoice reconciliation, and payment reconciliation.
 *
 * All logic is pure (no React, no side effects) — safe to call from any client component.
 */
import * as XLSX from "xlsx";

// ── Types ───────────────────────────────────────────────────────────────────

export interface STInvoiceRow {
  invoiceNum: string;
  customer:   string;
  amount:     number;
  date:       string;
  raw:        Record<string, unknown>;
}

export interface QBOInvoiceRow {
  num:      string;       // leading - stripped; suffixes like -N preserved
  customer: string;
  amount:   number;
  date:     string;
  type:     "Invoice" | "Credit Memo";
  raw:      Record<string, unknown>;
}

export interface STPaymentRow {
  paymentId: string;
  customer:  string;
  amount:    number;
  date:      string;
  raw:       Record<string, unknown>;
}

export interface QBOPaymentRow {
  rawNum:      string;   // original
  effectiveId: string;   // memo Id:xxxxx if present, else stripped num
  customer:    string;
  amount:      number;
  date:        string;
  memo:        string;
  raw:         Record<string, unknown>;
}

export type MatchStatus = "matched" | "review" | "unmatched" | "qbo-only";

export interface InvoiceMatchResult {
  uid:         string;
  status:      MatchStatus;
  stRow:       STInvoiceRow | null;
  qboRow:      QBOInvoiceRow | null;
  reason:      string;
  fuzzyScore?: number;
}

export interface PaymentMatchResult {
  uid:         string;
  status:      MatchStatus;
  stRow:       STPaymentRow | null;
  qboRow:      QBOPaymentRow | null;
  reason:      string;
  fuzzyScore?: number;
}

// ── Smart File Loader ────────────────────────────────────────────────────────

const HEADER_KEYWORDS = [
  "num", "number", "date", "amount", "customer", "type", "memo",
  "description", "invoice", "payment", "total", "balance", "name",
];
const NOISE_RE = [
  /^beginning balance$/i, /^ending balance$/i,
  /^total for\s/i,        /^total\s*$/i,
  /^balance\s*$/i,
];

function sheetToArray(ws: XLSX.WorkSheet): unknown[][] {
  const ref = ws["!ref"];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const rows: unknown[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: unknown[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      row.push(cell ? cell.v : null);
    }
    rows.push(row);
  }
  return rows;
}

export function smartLoad(buffer: ArrayBuffer): { headers: string[]; rows: Record<string, unknown>[] } {
  const wb = XLSX.read(buffer, { type: "array", cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = sheetToArray(ws);

  // Find header row: scan first 12 rows, pick the one with most keyword hits
  let headerIdx = 0;
  let maxHits = -1;
  for (let i = 0; i < Math.min(12, raw.length); i++) {
    const cells = raw[i].map(c => String(c ?? "").toLowerCase().trim());
    const hits  = cells.filter(c => c && HEADER_KEYWORDS.some(kw => c.includes(kw))).length;
    if (hits > maxHits) { maxHits = hits; headerIdx = i; }
  }

  // Build deduplicated header names
  const rawHdrs = raw[headerIdx].map(h => String(h ?? "").trim());
  const headers: string[] = [];
  const seen = new Map<string, number>();
  for (const h of rawHdrs) {
    if (!h) { headers.push(""); continue; }
    const n = seen.get(h) ?? 0;
    seen.set(h, n + 1);
    headers.push(n === 0 ? h : `${h} (${n + 1})`);
  }

  // Build rows, filter noise
  const rows: Record<string, unknown>[] = [];
  for (let i = headerIdx + 1; i < raw.length; i++) {
    const row = raw[i];
    const obj: Record<string, unknown> = {};
    let hasData = false;
    for (let j = 0; j < headers.length; j++) {
      if (!headers[j]) continue;
      obj[headers[j]] = row[j] ?? null;
      if (row[j] != null && row[j] !== "") hasData = true;
    }
    if (!hasData) continue;
    const first = String(row[0] ?? "").trim();
    if (NOISE_RE.some(r => r.test(first))) continue;
    rows.push(obj);
  }

  return { headers: headers.filter(Boolean), rows };
}

// ── Value Parsers ────────────────────────────────────────────────────────────

export function parseAmount(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return Math.abs(v);
  return Math.abs(parseFloat(String(v).replace(/[$,\s]/g, "")) || 0);
}

/** Like parseAmount but preserves the sign — use for invoice/credit amounts. */
export function parseSignedAmount(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return parseFloat(String(v).replace(/[$,\s]/g, "")) || 0;
}

export function parseDate(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const yr = m[3].length === 2 ? (parseInt(m[3]) > 50 ? "19" : "20") + m[3] : m[3];
    return `${yr}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
}

export function daysDiff(a: string, b: string): number {
  if (!a || !b) return Infinity;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (isNaN(ta) || isNaN(tb)) return Infinity;
  return Math.abs((ta - tb) / 86400_000);
}

// ── Fuzzy Matching — token_set_ratio (LCS-based) ─────────────────────────────

function lcsLen(a: string, b: string): number {
  const m = a.length, n = b.length;
  let prev = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    const curr = new Array<number>(n + 1).fill(0);
    for (let j = 1; j <= n; j++) {
      curr[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], curr[j - 1]);
    }
    prev = curr;
  }
  return prev[n];
}

function seqRatio(a: string, b: string): number {
  if (!a && !b) return 100;
  if (!a || !b) return 0;
  return Math.round((2 * lcsLen(a, b)) / (a.length + b.length) * 100);
}

export function tokenSetRatio(a: string, b: string): number {
  const tok = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean).sort();

  const tA = tok(a);
  const tB = tok(b);
  const setA = new Set(tA);
  const setB = new Set(tB);

  const inter = [...setA].filter(t => setB.has(t)).sort();
  const onlyA = tA.filter(t => !setB.has(t));
  const onlyB = tB.filter(t => !setA.has(t));

  const t0 = inter.join(" ");
  const t1 = [...inter, ...onlyA].sort().join(" ");
  const t2 = [...inter, ...onlyB].sort().join(" ");

  return Math.max(seqRatio(t0, t1), seqRatio(t0, t2), seqRatio(t1, t2));
}

// ── Invoice Reconciliation ───────────────────────────────────────────────────

const FUZZY_THRESHOLD = 88;

export function reconcileInvoices(
  stRows:  STInvoiceRow[],
  qboRows: QBOInvoiceRow[],
): InvoiceMatchResult[] {
  const results: InvoiceMatchResult[]  = [];
  const usedQbo = new Set<number>();

  for (let si = 0; si < stRows.length; si++) {
    const st = stRows[si];

    // Pass 1 — exact invoice number match (case-insensitive)
    const exactIdx = qboRows.findIndex((q, qi) =>
      !usedQbo.has(qi) &&
      st.invoiceNum &&
      q.num &&
      st.invoiceNum.toLowerCase() === q.num.toLowerCase()
    );
    if (exactIdx >= 0) {
      usedQbo.add(exactIdx);
      results.push({ uid: `st-${si}`, status: "matched", stRow: st, qboRow: qboRows[exactIdx], reason: "Invoice # match" });
      continue;
    }

    // Pass 2 — fallback: amount + fuzzy customer
    const amtCandidates = qboRows
      .map((q, qi) => ({ q, qi }))
      .filter(({ q, qi }) => !usedQbo.has(qi) && Math.abs(q.amount - st.amount) < 0.01);

    if (amtCandidates.length === 0) {
      results.push({ uid: `st-${si}`, status: "unmatched", stRow: st, qboRow: null, reason: "No amount match in QBO" });
      continue;
    }

    let bestIdx = -1, bestScore = 0, bestDays = Infinity;
    for (const { q, qi } of amtCandidates) {
      const score = tokenSetRatio(st.customer, q.customer);
      const days  = daysDiff(st.date, q.date);
      if (score > bestScore || (score === bestScore && days < bestDays)) {
        bestScore = score; bestDays = days; bestIdx = qi;
      }
    }

    if (bestScore < FUZZY_THRESHOLD) {
      results.push({ uid: `st-${si}`, status: "unmatched", stRow: st, qboRow: null, reason: `Customer mismatch (score: ${bestScore}%)` });
    } else if (bestDays < 1) {
      usedQbo.add(bestIdx);
      results.push({ uid: `st-${si}`, status: "matched", stRow: st, qboRow: qboRows[bestIdx], reason: "Amount + customer (same date)", fuzzyScore: bestScore });
    } else if (bestDays <= 5) {
      usedQbo.add(bestIdx);
      results.push({ uid: `st-${si}`, status: "review",   stRow: st, qboRow: qboRows[bestIdx], reason: `Amount + customer (±${Math.round(bestDays)}d)`, fuzzyScore: bestScore });
    } else {
      results.push({ uid: `st-${si}`, status: "unmatched", stRow: st, qboRow: null, reason: `Date diff too large (${Math.round(bestDays)}d)`, fuzzyScore: bestScore });
    }
  }

  // QBO orphans
  qboRows.forEach((q, qi) => {
    if (!usedQbo.has(qi)) {
      results.push({ uid: `qbo-${qi}`, status: "qbo-only", stRow: null, qboRow: q, reason: "No matching ST invoice" });
    }
  });

  return results;
}

// ── Payment Reconciliation ───────────────────────────────────────────────────

export function reconcilePayments(
  stRows:  STPaymentRow[],
  qboRows: QBOPaymentRow[],
): PaymentMatchResult[] {
  const results: PaymentMatchResult[] = [];
  const usedQbo = new Set<number>();

  for (let si = 0; si < stRows.length; si++) {
    const st = stRows[si];

    // Pass 1 — Payment ID match
    const idIdx = qboRows.findIndex((q, qi) =>
      !usedQbo.has(qi) &&
      st.paymentId &&
      q.effectiveId &&
      st.paymentId.toLowerCase() === q.effectiveId.toLowerCase()
    );

    if (idIdx >= 0) {
      const q     = qboRows[idIdx];
      const score = tokenSetRatio(st.customer, q.customer);
      usedQbo.add(idIdx);
      if (score >= FUZZY_THRESHOLD) {
        results.push({ uid: `st-${si}`, status: "matched", stRow: st, qboRow: q, reason: "Payment ID match", fuzzyScore: score });
      } else {
        results.push({ uid: `st-${si}`, status: "review",  stRow: st, qboRow: q, reason: `ID match, customer differs (${score}%)`, fuzzyScore: score });
      }
      continue;
    }

    // Pass 2 — fallback: amount + fuzzy customer
    const amtCandidates = qboRows
      .map((q, qi) => ({ q, qi }))
      .filter(({ q, qi }) => !usedQbo.has(qi) && Math.abs(q.amount - st.amount) < 0.01);

    if (amtCandidates.length === 0) {
      results.push({ uid: `st-${si}`, status: "unmatched", stRow: st, qboRow: null, reason: "No amount match in QBO" });
      continue;
    }

    let bestIdx = -1, bestScore = 0, bestDays = Infinity;
    for (const { q, qi } of amtCandidates) {
      const score = tokenSetRatio(st.customer, q.customer);
      const days  = daysDiff(st.date, q.date);
      if (score > bestScore || (score === bestScore && days < bestDays)) {
        bestScore = score; bestDays = days; bestIdx = qi;
      }
    }

    if (bestScore < FUZZY_THRESHOLD) {
      results.push({ uid: `st-${si}`, status: "unmatched", stRow: st, qboRow: null, reason: `Customer mismatch (score: ${bestScore}%)` });
    } else if (bestDays < 1) {
      usedQbo.add(bestIdx);
      results.push({ uid: `st-${si}`, status: "matched", stRow: st, qboRow: qboRows[bestIdx], reason: "Amount + customer (same date)", fuzzyScore: bestScore });
    } else if (bestDays <= 5) {
      usedQbo.add(bestIdx);
      results.push({ uid: `st-${si}`, status: "review",   stRow: st, qboRow: qboRows[bestIdx], reason: `Amount + customer (±${Math.round(bestDays)}d)`, fuzzyScore: bestScore });
    } else {
      results.push({ uid: `st-${si}`, status: "unmatched", stRow: st, qboRow: null, reason: `Date diff too large (${Math.round(bestDays)}d)`, fuzzyScore: bestScore });
    }
  }

  // QBO orphans
  qboRows.forEach((q, qi) => {
    if (!usedQbo.has(qi)) {
      results.push({ uid: `qbo-${qi}`, status: "qbo-only", stRow: null, qboRow: q, reason: "No matching ST payment" });
    }
  });

  return results;
}

// ── Opening Balance Extractor ────────────────────────────────────────────────

/**
 * Extracts a single total balance from an opening balance file.
 * Strategy: find a row labelled "Total" / "Balance", otherwise sum all amounts.
 */
export function extractOpeningBalance(
  data: { headers: string[]; rows: Record<string, unknown>[] }
): number {
  // Find a "total" or "balance" summary row
  for (const row of [...data.rows].reverse()) {
    const label = Object.values(row).map(v => String(v ?? "").toLowerCase()).join(" ");
    if (/\btotal\b|\bbalance\b/.test(label)) {
      const nums = Object.values(row).map(parseAmount).filter(n => n > 0);
      if (nums.length) return Math.max(...nums);
    }
  }
  // Fallback: sum all positive amounts found in the file
  let total = 0;
  for (const row of data.rows) {
    for (const v of Object.values(row)) {
      const n = parseAmount(v);
      if (n > 0) total += n;
    }
  }
  return total;
}
