"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  X, Plus, Trash2, ChevronDown, ChevronRight, CheckCircle2, AlertCircle,
  Save, Loader2, Upload, FileSpreadsheet, FileText, Check, RefreshCw,
} from "lucide-react";
import * as XLSX from "xlsx";

/* ── Constants ──────────────────────────────────────────────────────── */

const BANK_ACCOUNTS = [
  "Freedom Chk \u2013 2292",
  "Freedom Sav \u2013 2309",
  "M&T Chk \u2013 8061",
  "M&T Money Market Sweep",
];

// Amounts the user flagged as "common / round" → always goes to Review
const COMMON_AMOUNTS = new Set([100, 199, 250, 420, 450, 1000]);

/* ── Types ──────────────────────────────────────────────────────────── */

interface DepositPayment {
  id: string;
  paymentId: string;
  customer: string;
  amount: number;
  paymentDate: string | null;
  remarks: string;
}

interface BankDeposit {
  id: string;
  depositDate: string;
  bankDescription: string;
  depositAmount: number;
  bankAccount: string;
  remarks: string;
  payments: DepositPayment[];
}

interface ParsedBankRow {
  date: string;          // ISO yyyy-mm-dd
  description: string;
  amount: number;
  selected: boolean;
}

interface ColumnMap {
  date: number | null;
  description: number | null;
  amount: number | null;
}

interface STRow {
  paymentId: string;
  customer: string;
  amount: number;
  paymentDate: string;
}

interface STColMap {
  paymentId: number | null;
  customer: number | null;
  amount: number | null;
  date: number | null;
}

interface ReviewItem {
  uid: string;
  deposit: BankDeposit | null;   // null if no matching deposit yet
  stRow: STRow;
  reason: string;
  selected: boolean;
}

interface AutoMatchResult {
  deposit: BankDeposit;
  stRow: STRow;
}

interface Props { trackerId: string; onClose: () => void; }

/* ── Helpers ─────────────────────────────────────────────────────────── */

const fmt = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(v);

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const today = () => new Date().toISOString().slice(0, 10);

const emptyDeposit = () => ({
  depositDate: today(), bankDescription: "", depositAmount: "", bankAccount: BANK_ACCOUNTS[2], remarks: "",
});

const emptyPayment = () => ({
  paymentId: "", customer: "", amount: "", paymentDate: "", remarks: "",
});

// Detect column index by looking for header keywords
function detectCol(headers: string[], ...keywords: string[]): number | null {
  const idx = headers.findIndex(h =>
    keywords.some(kw => h.toLowerCase().includes(kw.toLowerCase()))
  );
  return idx >= 0 ? idx : null;
}

// Convert xlsx serial date or string to ISO date
function parseExcelDate(raw: unknown): string {
  if (raw == null) return today();
  if (typeof raw === "number") {
    // Excel serial
    const d = XLSX.SSF.parse_date_code(raw);
    if (d) {
      const month = String(d.m).padStart(2, "0");
      const day = String(d.d).padStart(2, "0");
      return `${d.y}-${month}-${day}`;
    }
  }
  const s = String(raw).trim();
  // MM/DD/YYYY
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const yr = m[3].length === 2 ? (parseInt(m[3]) > 50 ? "19" : "20") + m[3] : m[3];
    return `${yr}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  }
  // Try native Date
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return today();
}

function parseAmount(raw: unknown): number {
  if (raw == null) return 0;
  if (typeof raw === "number") return raw;
  const s = String(raw).replace(/[$,\s]/g, "");
  return parseFloat(s) || 0;
}

/* ── Excel sheet → 2D array helper ──────────────────────────────────── */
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

/* ── Auto-matching algorithm ─────────────────────────────────────────── */
function autoMatch(
  deposits: BankDeposit[],
  stRows: STRow[]
): { matched: AutoMatchResult[]; review: ReviewItem[] } {
  // Count occurrences of each amount (rounded to cents) in each list
  const depAmtCount = new Map<number, number>();
  const stAmtCount = new Map<number, number>();

  for (const d of deposits) {
    const k = Math.round(d.depositAmount * 100);
    depAmtCount.set(k, (depAmtCount.get(k) ?? 0) + 1);
  }
  for (const r of stRows) {
    const k = Math.round(r.amount * 100);
    stAmtCount.set(k, (stAmtCount.get(k) ?? 0) + 1);
  }

  const matched: AutoMatchResult[] = [];
  const review: ReviewItem[] = [];
  const usedDepIds = new Set<string>();

  stRows.forEach((stRow, i) => {
    const amt = Math.round(stRow.amount * 100);
    const whole = Math.round(stRow.amount);

    const isCommon = COMMON_AMOUNTS.has(whole);
    const repeatedInST = (stAmtCount.get(amt) ?? 0) > 1;
    const repeatedInDep = (depAmtCount.get(amt) ?? 0) > 1;

    const shouldReview = isCommon || repeatedInST || repeatedInDep;

    const matchingDeposit = deposits.find(
      d => !usedDepIds.has(d.id) && Math.abs(d.depositAmount - stRow.amount) < 0.01
    );

    if (!matchingDeposit) {
      review.push({ uid: `rev-${i}`, deposit: null, stRow, reason: "No matching deposit found", selected: false });
    } else if (shouldReview) {
      const reason = isCommon
        ? "Common amount"
        : repeatedInST
        ? "Amount repeated in ST extract"
        : "Amount repeated in deposits";
      review.push({
        uid: `rev-${i}`,
        deposit: matchingDeposit ?? null,
        stRow,
        reason,
        selected: false,
      });
    } else {
      matched.push({ deposit: matchingDeposit, stRow });
      usedDepIds.add(matchingDeposit.id);
    }
  });

  return { matched, review };
}

/* ══════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════════════════════════ */

export default function BankDepositsModal({ trackerId, onClose }: Props) {
  /* ── Core state ── */
  const [deposits, setDeposits] = useState<BankDeposit[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"workings" | "import" | "review">("workings");
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);

  /* ── Workings state ── */
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showAddDeposit, setShowAddDeposit] = useState(false);
  const [newDeposit, setNewDeposit] = useState(emptyDeposit);
  const [depositErrors, setDepositErrors] = useState<Record<string, string>>({});
  const [savingDeposit, setSavingDeposit] = useState(false);
  const [addingPaymentFor, setAddingPaymentFor] = useState<string | null>(null);
  const [newPayment, setNewPayment] = useState(emptyPayment);
  const [paymentErrors, setPaymentErrors] = useState<Record<string, string>>({});
  const [savingPayment, setSavingPayment] = useState(false);

  /* ── Import: bank statement ── */
  const [bankFile, setBankFile] = useState<File | null>(null);
  const [bankRawRows, setBankRawRows] = useState<unknown[][]>([]);
  const [bankHeaders, setBankHeaders] = useState<string[]>([]);
  const [bankColMap, setBankColMap] = useState<ColumnMap>({ date: null, description: null, amount: null });
  const [bankPreview, setBankPreview] = useState<ParsedBankRow[]>([]);
  const [bankImportAccount, setBankImportAccount] = useState(BANK_ACCOUNTS[2]);
  const [bankParsing, setBankParsing] = useState(false);
  const [bankParseError, setBankParseError] = useState<string | null>(null);
  const [bankImporting, setBankImporting] = useState(false);
  const [bankImported, setBankImported] = useState(false);
  const bankInputRef = useRef<HTMLInputElement>(null);

  /* ── Import: ST extract ── */
  const [stFile, setStFile] = useState<File | null>(null);
  const [stRawRows, setStRawRows] = useState<unknown[][]>([]);
  const [stHeaders, setStHeaders] = useState<string[]>([]);
  const [stColMap, setStColMap] = useState<STColMap>({ paymentId: null, customer: null, amount: null, date: null });
  const [stRows, setStRows] = useState<STRow[]>([]);
  const [autoMatched, setAutoMatched] = useState<AutoMatchResult[]>([]);
  const [stParsing, setStParsing] = useState(false);
  const [stParseError, setStParseError] = useState<string | null>(null);
  const [applyingMatches, setApplyingMatches] = useState(false);
  const [matchesApplied, setMatchesApplied] = useState(false);
  const stInputRef = useRef<HTMLInputElement>(null);

  /* ── Review ── */
  const [approvingReview, setApprovingReview] = useState(false);

  /* ── Load deposits ── */
  const load = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await fetch(`/api/deposits/${trackerId}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setApiError(err?.error ?? `Server error ${res.status}`);
        return;
      }
      setDeposits(await res.json());
    } catch {
      setApiError("Could not reach server. Make sure the dev server is running.");
    } finally {
      setLoading(false);
    }
  }, [trackerId]);

  useEffect(() => { load(); }, [load]);

  /* ── Rebuild bank preview when column map changes ── */
  useEffect(() => {
    if (bankRawRows.length < 2) return;
    const dataRows = bankRawRows.slice(1); // skip header row
    const { date: dCol, description: descCol, amount: aCol } = bankColMap;
    if (dCol == null || aCol == null) return;

    const parsed: ParsedBankRow[] = dataRows
      .map(row => ({
        date: parseExcelDate(dCol != null ? row[dCol] : null),
        description: descCol != null ? String(row[descCol] ?? "").trim() : "",
        amount: parseAmount(aCol != null ? row[aCol] : null),
        selected: true,
      }))
      .filter(r => r.amount !== 0);
    setBankPreview(parsed);
  }, [bankColMap, bankRawRows]);

  /* ── Rebuild ST rows when ST col map changes ── */
  useEffect(() => {
    if (stRawRows.length < 2) return;
    const dataRows = stRawRows.slice(1);
    const { paymentId: pidCol, customer: custCol, amount: aCol, date: dCol } = stColMap;
    if (pidCol == null || aCol == null) return;

    const rows: STRow[] = dataRows
      .map(row => ({
        paymentId: String(row[pidCol!] ?? "").trim(),
        customer: custCol != null ? String(row[custCol] ?? "").trim() : "",
        amount: parseAmount(aCol != null ? row[aCol] : null),
        paymentDate: parseExcelDate(dCol != null ? row[dCol] : null),
      }))
      .filter(r => r.paymentId && r.amount !== 0);
    setStRows(rows);

    // Auto-run matching
    const result = autoMatch(deposits, rows);
    setAutoMatched(result.matched);
    setReviewItems(result.review);
    setMatchesApplied(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stColMap, stRawRows]);

  /* ═══════════════════ Bank Statement Upload ═══════════════════ */

  async function handleBankFile(file: File) {
    setBankFile(file);
    setBankParsing(true);
    setBankParseError(null);
    setBankPreview([]);
    setBankImported(false);

    try {
      if (file.name.toLowerCase().endsWith(".pdf")) {
        // Server-side PDF parsing
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/parse-bank-pdf", { method: "POST", body: fd });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setBankParseError(err?.error ?? "Failed to parse PDF");
          return;
        }
        const { rows } = await res.json() as { rows: { date: string; description: string; amount: number }[] };
        const preview: ParsedBankRow[] = rows.map(r => ({ ...r, selected: true }));
        setBankPreview(preview);
        // No column map needed for PDF (already parsed)
        setBankRawRows([]);
        setBankHeaders([]);
      } else {
        // Client-side Excel/CSV parsing
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: "array", cellDates: false });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const raw = sheetToArray(ws);
        if (raw.length < 2) { setBankParseError("File appears empty"); return; }

        setBankRawRows(raw);
        const headers = (raw[0] as unknown[]).map(h => String(h ?? ""));
        setBankHeaders(headers);

        // Auto-detect columns
        const dateCol = detectCol(headers, "date", "posting date", "trans date", "value date", "transaction date");
        const descCol = detectCol(headers, "description", "memo", "details", "narrative", "reference", "particulars", "transaction", "type");
        const amtCol = detectCol(headers, "credit", "deposit", "amount", "receipts", "in", "debit") ;

        setBankColMap({ date: dateCol, description: descCol, amount: amtCol });
      }
    } catch (err) {
      setBankParseError(String(err));
    } finally {
      setBankParsing(false);
    }
  }

  async function importBankStatement() {
    const selected = bankPreview.filter(r => r.selected);
    if (selected.length === 0) return;
    setBankImporting(true);
    try {
      const res = await fetch("/api/deposits/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackerId,
          deposits: selected.map(r => ({
            depositDate: r.date,
            bankDescription: r.description,
            depositAmount: r.amount,
            bankAccount: bankImportAccount,
          })),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setBankParseError(err?.error ?? "Import failed");
        return;
      }
      const created: BankDeposit[] = await res.json();
      setDeposits(prev => [...prev, ...created]);
      setBankImported(true);
    } catch (err) {
      setBankParseError(String(err));
    } finally {
      setBankImporting(false);
    }
  }

  /* ═══════════════════ ST Extract Upload ═══════════════════════ */

  async function handleSTFile(file: File) {
    setStFile(file);
    setStParsing(true);
    setStParseError(null);
    setAutoMatched([]);
    setMatchesApplied(false);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = sheetToArray(ws);
      if (raw.length < 2) { setStParseError("File appears empty"); return; }

      setStRawRows(raw);
      const headers = (raw[0] as unknown[]).map(h => String(h ?? ""));
      setStHeaders(headers);

      const pidCol = detectCol(headers, "payment id", "payment no", "paymentid", "id", "reference", "number");
      const custCol = detectCol(headers, "customer", "name", "customer name", "client");
      const aCol = detectCol(headers, "amount", "total", "payment amount", "paid", "value");
      const dCol = detectCol(headers, "date", "payment date", "paid date");

      setStColMap({ paymentId: pidCol, customer: custCol, amount: aCol, date: dCol });
    } catch (err) {
      setStParseError(String(err));
    } finally {
      setStParsing(false);
    }
  }

  async function applyAutoMatches() {
    if (autoMatched.length === 0) return;
    setApplyingMatches(true);
    try {
      await Promise.all(autoMatched.map(({ deposit, stRow }) =>
        fetch(`/api/deposit-payments/${deposit.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId: stRow.paymentId,
            customer: stRow.customer,
            amount: stRow.amount,
            paymentDate: stRow.paymentDate || null,
            remarks: "Auto-matched",
          }),
        })
      ));
      await load();
      setMatchesApplied(true);
      if (reviewItems.length > 0) setActiveTab("review");
    } catch (err) {
      setStParseError(String(err));
    } finally {
      setApplyingMatches(false);
    }
  }

  /* ═══════════════════ Review Tab ════════════════════════════════ */

  async function approveSelected() {
    const toApprove = reviewItems.filter(r => r.selected && r.deposit);
    if (toApprove.length === 0) return;
    setApprovingReview(true);
    try {
      await Promise.all(toApprove.map(item =>
        fetch(`/api/deposit-payments/${item.deposit!.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId: item.stRow.paymentId,
            customer: item.stRow.customer,
            amount: item.stRow.amount,
            paymentDate: item.stRow.paymentDate || null,
            remarks: "Manually approved from Review",
          }),
        })
      ));
      setReviewItems(prev => prev.filter(r => !r.selected || !r.deposit));
      await load();
    } catch (err) {
      alert(String(err));
    } finally {
      setApprovingReview(false);
    }
  }

  /* ═══════════════════ Workings CRUD ════════════════════════════ */

  const validateDeposit = () => {
    const errs: Record<string, string> = {};
    if (!newDeposit.depositDate) errs.depositDate = "Required";
    if (!newDeposit.bankDescription.trim()) errs.bankDescription = "Required";
    if (!newDeposit.depositAmount || isNaN(Number(newDeposit.depositAmount))) errs.depositAmount = "Enter a valid amount";
    return errs;
  };

  const addDeposit = async () => {
    const errs = validateDeposit();
    if (Object.keys(errs).length) { setDepositErrors(errs); return; }
    setSavingDeposit(true);
    setDepositErrors({});
    try {
      const res = await fetch(`/api/deposits/${trackerId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newDeposit, depositAmount: Number(newDeposit.depositAmount) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setDepositErrors({ _global: err?.error ?? `Server error ${res.status}` });
        return;
      }
      const d: BankDeposit = await res.json();
      setDeposits(prev => [...prev, d]);
      setExpandedIds(prev => new Set([...prev, d.id]));
      setShowAddDeposit(false);
      setNewDeposit(emptyDeposit());
    } catch {
      setDepositErrors({ _global: "Network error — check the dev server." });
    } finally {
      setSavingDeposit(false);
    }
  };

  const deleteDeposit = async (id: string) => {
    if (!confirm("Delete this deposit and all its payment assignments?")) return;
    await fetch(`/api/deposit-payments/${id}`, { method: "DELETE" });
    setDeposits(prev => prev.filter(d => d.id !== id));
  };

  const validatePayment = () => {
    const errs: Record<string, string> = {};
    if (!newPayment.paymentId.trim()) errs.paymentId = "Required";
    if (!newPayment.amount || isNaN(Number(newPayment.amount))) errs.amount = "Enter a valid amount";
    return errs;
  };

  const addPayment = async (depositId: string) => {
    const errs = validatePayment();
    if (Object.keys(errs).length) { setPaymentErrors(errs); return; }
    setSavingPayment(true);
    setPaymentErrors({});
    try {
      const res = await fetch(`/api/deposit-payments/${depositId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newPayment, amount: Number(newPayment.amount) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setPaymentErrors({ _global: err?.error ?? `Server error ${res.status}` });
        return;
      }
      const p: DepositPayment = await res.json();
      setDeposits(prev => prev.map(d => d.id === depositId ? { ...d, payments: [...d.payments, p] } : d));
      setAddingPaymentFor(null);
      setNewPayment(emptyPayment());
    } catch {
      setPaymentErrors({ _global: "Network error." });
    } finally {
      setSavingPayment(false);
    }
  };

  const deletePayment = async (depositId: string, paymentId: string) => {
    await fetch(`/api/deposit-payments/entry/${paymentId}`, { method: "DELETE" });
    setDeposits(prev => prev.map(d =>
      d.id === depositId ? { ...d, payments: d.payments.filter(p => p.id !== paymentId) } : d
    ));
  };

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  /* ─── Totals ─── */
  const totalDeposits = deposits.reduce((s, d) => s + d.depositAmount, 0);
  const totalIdentified = deposits.reduce((s, d) => s + d.payments.reduce((ps, p) => ps + p.amount, 0), 0);
  const totalVariance = totalDeposits - totalIdentified;

  /* ══════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════ */

  const TABS = [
    { id: "workings" as const, label: "Workings" },
    { id: "import" as const, label: "Import" },
    { id: "review" as const, label: `Review${reviewItems.length > 0 ? ` (${reviewItems.length})` : ""}` },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#0F2B5B]">Bank Deposit Workings</h2>
            <p className="text-xs text-gray-400 mt-0.5">Import statements · Auto-match ST payments · Assign Payment IDs</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Summary bar ── */}
        <div className="grid grid-cols-3 divide-x divide-gray-100 border-b border-gray-100 shrink-0">
          {[
            { label: "Total Deposits", value: fmt(totalDeposits), color: "text-[#0F2B5B]" },
            { label: "Total Identified", value: fmt(totalIdentified), color: "text-emerald-600" },
            { label: "Variance", value: fmt(Math.abs(totalVariance)), color: Math.abs(totalVariance) < 0.01 ? "text-emerald-600" : "text-red-600" },
          ].map(s => (
            <div key={s.label} className="text-center py-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{s.label}</p>
              <p className={`text-xl font-black mt-0.5 ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* ── Tab bar ── */}
        <div className="flex border-b border-gray-100 shrink-0">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${
                activeTab === tab.id
                  ? "border-b-2 border-[#2BBCC4] text-[#0F2B5B]"
                  : "text-gray-400 hover:text-[#0F2B5B]"
              }`}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* ═══ WORKINGS TAB ═══ */}
        {activeTab === "workings" && (
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {apiError && (
              <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-red-700">Could not load deposits</p>
                  <p className="text-xs text-red-600 mt-0.5">{apiError}</p>
                  <button onClick={load} className="text-xs font-semibold text-red-700 underline mt-1">Retry</button>
                </div>
              </div>
            )}

            {loading && (
              <div className="flex items-center justify-center h-32 gap-2 text-gray-400">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading…
              </div>
            )}

            {!loading && !apiError && deposits.length === 0 && !showAddDeposit && (
              <div className="flex flex-col items-center justify-center h-32 gap-2 text-gray-400">
                <Upload className="w-8 h-8 text-gray-200" />
                <p className="text-sm text-center">No deposits yet — use the <strong>Import</strong> tab to upload a bank statement, or click <strong>Add Deposit</strong> below</p>
              </div>
            )}

            {/* Deposit list */}
            {deposits.map(deposit => {
              const assigned = deposit.payments.reduce((s, p) => s + p.amount, 0);
              const diff = deposit.depositAmount - assigned;
              const matched = Math.abs(diff) < 0.01;
              const expanded = expandedIds.has(deposit.id);

              return (
                <div key={deposit.id} className={`rounded-2xl border overflow-hidden ${matched ? "border-emerald-200 bg-emerald-50/20" : "border-gray-200 bg-white"}`}>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <button onClick={() => toggleExpand(deposit.id)} className="text-gray-400 hover:text-[#0F2B5B] shrink-0">
                      {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    <div className="flex-1 grid grid-cols-4 gap-3 items-start">
                      <div>
                        <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Date</p>
                        <p className="text-xs font-semibold text-[#0F2B5B]">{fmtDate(deposit.depositDate)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Description</p>
                        <p className="text-xs font-semibold text-[#0F2B5B] truncate">{deposit.bankDescription}</p>
                        <p className="text-[10px] text-gray-400">{deposit.bankAccount}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Deposit</p>
                        <p className="text-sm font-black text-[#0F2B5B]">{fmt(deposit.depositAmount)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Assigned / Variance</p>
                        <p className="text-sm font-bold text-emerald-600">{fmt(assigned)}</p>
                        {matched
                          ? <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-semibold"><CheckCircle2 className="w-3 h-3" /> Matched</span>
                          : <span className="text-[10px] text-red-500 font-semibold">Diff: {fmt(Math.abs(diff))}</span>}
                      </div>
                    </div>
                    <button onClick={() => deleteDeposit(deposit.id)}
                      className="p-1.5 text-gray-300 hover:text-red-400 hover:bg-red-50 rounded-lg transition-colors shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {expanded && (
                    <div className="border-t border-gray-100 bg-gray-50/50 px-5 py-3">
                      {deposit.payments.length > 0 && (
                        <table className="w-full mb-3">
                          <thead>
                            <tr>
                              {["Payment ID", "Customer", "Amount", "Date", "Remarks", ""].map(h => (
                                <th key={h} className="text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider pb-1.5 pr-3">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {deposit.payments.map(pmt => (
                              <tr key={pmt.id} className="hover:bg-white/60">
                                <td className="py-1.5 pr-3 text-xs font-mono font-semibold text-[#0F2B5B]">{pmt.paymentId}</td>
                                <td className="py-1.5 pr-3 text-xs text-gray-700">{pmt.customer || "—"}</td>
                                <td className="py-1.5 pr-3 text-xs font-bold text-[#0F2B5B]">{fmt(pmt.amount)}</td>
                                <td className="py-1.5 pr-3 text-xs text-gray-500">{pmt.paymentDate ? fmtDate(pmt.paymentDate) : "—"}</td>
                                <td className="py-1.5 pr-3 text-xs text-gray-400 truncate max-w-[120px]">{pmt.remarks || "—"}</td>
                                <td className="py-1.5">
                                  <button onClick={() => deletePayment(deposit.id, pmt.id)}
                                    className="p-1 text-gray-300 hover:text-red-400 rounded transition-colors">
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}

                      {addingPaymentFor === deposit.id ? (
                        <div className="bg-white border border-gray-200 rounded-xl p-4">
                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-3">Assign Payment ID</p>
                          {paymentErrors._global && (
                            <div className="flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg mb-3">
                              <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              <p className="text-xs text-red-700">{paymentErrors._global}</p>
                            </div>
                          )}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                            {[
                              { key: "paymentId", label: "Payment ID *", placeholder: "e.g. 21799256", type: "text", mono: true },
                              { key: "customer", label: "Customer", placeholder: "Customer name", type: "text", mono: false },
                              { key: "amount", label: "Amount *", placeholder: "0.00", type: "number", mono: false },
                              { key: "paymentDate", label: "Payment Date", placeholder: "", type: "date", mono: false },
                            ].map(f => (
                              <div key={f.key}>
                                <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mb-1">{f.label}</label>
                                <input
                                  autoFocus={f.key === "paymentId"}
                                  type={f.type}
                                  placeholder={f.placeholder}
                                  value={(newPayment as Record<string, string>)[f.key]}
                                  onChange={e => setNewPayment(p => ({ ...p, [f.key]: e.target.value }))}
                                  className={`w-full border rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-[#2BBCC4] outline-none ${f.mono ? "font-mono" : ""} ${(paymentErrors as Record<string, string>)[f.key] ? "border-red-300 bg-red-50" : "border-gray-200"} text-[#0F2B5B]`}
                                />
                                {(paymentErrors as Record<string, string>)[f.key] && (
                                  <p className="text-[10px] text-red-500 mt-0.5">{(paymentErrors as Record<string, string>)[f.key]}</p>
                                )}
                              </div>
                            ))}
                          </div>
                          <div className="mb-3">
                            <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Remarks</label>
                            <input placeholder="e.g. Revenue, In Dec 2024…"
                              value={newPayment.remarks}
                              onChange={e => setNewPayment(p => ({ ...p, remarks: e.target.value }))}
                              className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => addPayment(deposit.id)} disabled={savingPayment}
                              className="flex items-center gap-1.5 px-4 py-2 bg-[#0F2B5B] text-white text-xs font-semibold rounded-xl hover:bg-[#1A3F7A] disabled:opacity-60">
                              {savingPayment ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                              {savingPayment ? "Saving…" : "Save Payment"}
                            </button>
                            <button onClick={() => { setAddingPaymentFor(null); setNewPayment(emptyPayment()); setPaymentErrors({}); }}
                              className="px-4 py-2 text-xs text-gray-500 border border-gray-200 rounded-xl hover:bg-gray-50">
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => { setAddingPaymentFor(deposit.id); setNewPayment(emptyPayment()); setPaymentErrors({}); }}
                          className="flex items-center gap-1.5 text-xs font-semibold text-[#2BBCC4] hover:text-[#1A9FAA] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" /> Assign Payment ID
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add deposit form */}
            {showAddDeposit && (
              <div className="bg-[#F0F7FF] border border-[#2BBCC4]/30 rounded-2xl p-5">
                <p className="text-xs font-bold text-[#0F2B5B] uppercase tracking-wider mb-4">New Bank Deposit</p>
                {depositErrors._global && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl mb-4">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                    <p className="text-xs text-red-700">{depositErrors._global}</p>
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                  <div>
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Date *</label>
                    <input type="date" value={newDeposit.depositDate}
                      onChange={e => setNewDeposit(d => ({ ...d, depositDate: e.target.value }))}
                      className={`w-full border rounded-xl px-3 py-2 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none ${depositErrors.depositDate ? "border-red-300 bg-red-50" : "border-gray-200 bg-white"}`}
                    />
                    {depositErrors.depositDate && <p className="text-[10px] text-red-500 mt-0.5">{depositErrors.depositDate}</p>}
                  </div>
                  <div className="col-span-2">
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Bank Statement Description *</label>
                    <input placeholder="e.g. MOBILE DEPOSIT - XXXXXXXXX1234"
                      value={newDeposit.bankDescription}
                      onChange={e => setNewDeposit(d => ({ ...d, bankDescription: e.target.value }))}
                      className={`w-full border rounded-xl px-3 py-2 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none ${depositErrors.bankDescription ? "border-red-300 bg-red-50" : "border-gray-200 bg-white"}`}
                    />
                    {depositErrors.bankDescription && <p className="text-[10px] text-red-500 mt-0.5">{depositErrors.bankDescription}</p>}
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Deposit Amount *</label>
                    <input type="number" placeholder="0.00"
                      value={newDeposit.depositAmount}
                      onChange={e => setNewDeposit(d => ({ ...d, depositAmount: e.target.value }))}
                      className={`w-full border rounded-xl px-3 py-2 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none ${depositErrors.depositAmount ? "border-red-300 bg-red-50" : "border-gray-200 bg-white"}`}
                    />
                    {depositErrors.depositAmount && <p className="text-[10px] text-red-500 mt-0.5">{depositErrors.depositAmount}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Bank Account</label>
                    <select value={newDeposit.bankAccount}
                      onChange={e => setNewDeposit(d => ({ ...d, bankAccount: e.target.value }))}
                      className="w-full border border-gray-200 bg-white rounded-xl px-3 py-2 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none">
                      {BANK_ACCOUNTS.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Remarks</label>
                    <input placeholder="Revenue / etc."
                      value={newDeposit.remarks}
                      onChange={e => setNewDeposit(d => ({ ...d, remarks: e.target.value }))}
                      className="w-full border border-gray-200 bg-white rounded-xl px-3 py-2 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={addDeposit} disabled={savingDeposit}
                    className="flex items-center gap-2 px-5 py-2.5 bg-[#0F2B5B] text-white text-sm font-semibold rounded-xl hover:bg-[#1A3F7A] disabled:opacity-60">
                    {savingDeposit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    {savingDeposit ? "Saving…" : "Add Deposit"}
                  </button>
                  <button onClick={() => { setShowAddDeposit(false); setNewDeposit(emptyDeposit()); setDepositErrors({}); }}
                    className="px-5 py-2.5 text-sm text-gray-600 border border-gray-200 rounded-xl hover:bg-gray-50">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══ IMPORT TAB ═══ */}
        {activeTab === "import" && (
          <div className="flex-1 overflow-y-auto p-5 space-y-6">

            {/* ─── Bank Statement section ─── */}
            <section className="rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#0F2B5B]" />
                <p className="text-xs font-bold text-[#0F2B5B] uppercase tracking-wider">Step 1 — Upload Bank Statement</p>
                <span className="text-[10px] text-gray-400 ml-auto">Excel (.xlsx/.csv) or PDF</span>
              </div>
              <div className="p-5 space-y-4">
                {/* Drop zone */}
                <div
                  onClick={() => bankInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-[#2BBCC4] hover:bg-[#2BBCC4]/5 transition-colors"
                >
                  <Upload className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-gray-500">
                    {bankFile ? bankFile.name : "Click to select bank statement"}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1">.xlsx · .csv · .pdf</p>
                  <input
                    ref={bankInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.pdf"
                    className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; if (f) handleBankFile(f); }}
                  />
                </div>

                {bankParsing && (
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#2BBCC4]" /> Parsing file…
                  </div>
                )}

                {bankParseError && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-700">{bankParseError}</p>
                  </div>
                )}

                {/* Column mapper for Excel files */}
                {bankRawRows.length > 1 && bankHeaders.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Map Columns</p>
                    <div className="grid grid-cols-3 gap-3">
                      {(["date", "description", "amount"] as (keyof ColumnMap)[]).map(field => (
                        <div key={field}>
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                            {field === "amount" ? "Credit / Deposit Amount" : field}
                          </label>
                          <select
                            value={bankColMap[field] ?? ""}
                            onChange={e => setBankColMap(m => ({ ...m, [field]: e.target.value === "" ? null : parseInt(e.target.value) }))}
                            className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none bg-white"
                          >
                            <option value="">— Select column —</option>
                            {bankHeaders.map((h, i) => (
                              <option key={i} value={i}>{h || `Column ${String.fromCharCode(65 + i)}`}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bank account selector + preview */}
                {bankPreview.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-4 flex-wrap">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Bank Account</label>
                        <select value={bankImportAccount} onChange={e => setBankImportAccount(e.target.value)}
                          className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none bg-white">
                          {BANK_ACCOUNTS.map(a => <option key={a} value={a}>{a}</option>)}
                        </select>
                      </div>
                      <div className="ml-auto flex items-center gap-2">
                        <span className="text-xs text-gray-400">
                          {bankPreview.filter(r => r.selected).length} of {bankPreview.length} rows selected
                        </span>
                        <button
                          onClick={() => setBankPreview(p => p.map(r => ({ ...r, selected: !p.every(x => x.selected) })))}
                          className="text-xs font-semibold text-[#2BBCC4] hover:underline"
                        >
                          Toggle all
                        </button>
                      </div>
                    </div>

                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <table className="w-full text-xs">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider w-8"></th>
                            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Date</th>
                            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Description</th>
                            <th className="px-3 py-2 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 max-h-[200px]">
                          {bankPreview.map((row, i) => (
                            <tr key={i} className={`cursor-pointer ${row.selected ? "bg-white" : "bg-gray-50/60 opacity-50"}`}
                              onClick={() => setBankPreview(p => p.map((r, j) => j === i ? { ...r, selected: !r.selected } : r))}>
                              <td className="px-3 py-1.5">
                                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${row.selected ? "bg-[#0F2B5B] border-[#0F2B5B]" : "border-gray-300"}`}>
                                  {row.selected && <Check className="w-2.5 h-2.5 text-white" />}
                                </div>
                              </td>
                              <td className="px-3 py-1.5 font-semibold text-[#0F2B5B] whitespace-nowrap">{fmtDate(row.date)}</td>
                              <td className="px-3 py-1.5 text-gray-600 truncate max-w-[220px]">{row.description}</td>
                              <td className="px-3 py-1.5 text-right font-bold text-[#0F2B5B]">{fmt(row.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {bankImported ? (
                      <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <p className="text-xs font-semibold text-emerald-700">
                          {bankPreview.filter(r => r.selected).length} deposits imported successfully. Now upload the ST Payment Extract below.
                        </p>
                      </div>
                    ) : (
                      <button onClick={importBankStatement} disabled={bankImporting || bankPreview.filter(r => r.selected).length === 0}
                        className="flex items-center gap-2 px-5 py-2.5 bg-[#0F2B5B] text-white text-sm font-semibold rounded-xl hover:bg-[#1A3F7A] disabled:opacity-50 transition-colors">
                        {bankImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        {bankImporting ? "Importing…" : `Import ${bankPreview.filter(r => r.selected).length} Deposits`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* ─── ST Extract section ─── */}
            <section className="rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#D97706]" />
                <p className="text-xs font-bold text-[#0F2B5B] uppercase tracking-wider">Step 2 — Upload Service Titan Payment Extract</p>
                <span className="text-[10px] text-gray-400 ml-auto">Excel only (.xlsx)</span>
              </div>
              <div className="p-5 space-y-4">
                {deposits.length === 0 && (
                  <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                    <p className="text-xs text-amber-700">Import your bank statement first (Step 1) before uploading the ST extract.</p>
                  </div>
                )}

                <div
                  onClick={() => deposits.length > 0 && stInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${deposits.length === 0 ? "border-gray-100 cursor-not-allowed opacity-50" : "border-gray-200 cursor-pointer hover:border-[#D97706] hover:bg-amber-50/30"}`}
                >
                  <Upload className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-gray-500">
                    {stFile ? stFile.name : "Click to select ST payment extract"}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1">.xlsx only</p>
                  <input
                    ref={stInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; if (f) handleSTFile(f); }}
                  />
                </div>

                {stParsing && (
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-500" /> Parsing extract…
                  </div>
                )}

                {stParseError && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-700">{stParseError}</p>
                  </div>
                )}

                {/* ST Column mapper */}
                {stRawRows.length > 1 && stHeaders.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Map Columns</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {([
                        { field: "paymentId", label: "Payment ID *" },
                        { field: "customer", label: "Customer" },
                        { field: "amount", label: "Amount *" },
                        { field: "date", label: "Payment Date" },
                      ] as { field: keyof STColMap; label: string }[]).map(({ field, label }) => (
                        <div key={field}>
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">{label}</label>
                          <select
                            value={stColMap[field] ?? ""}
                            onChange={e => setStColMap(m => ({ ...m, [field]: e.target.value === "" ? null : parseInt(e.target.value) }))}
                            className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none bg-white"
                          >
                            <option value="">— Select column —</option>
                            {stHeaders.map((h, i) => (
                              <option key={i} value={i}>{h || `Column ${String.fromCharCode(65 + i)}`}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Auto-match results */}
                {stRows.length > 0 && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Auto-matched</p>
                        <p className="text-2xl font-black text-emerald-700">{autoMatched.length}</p>
                        <p className="text-[10px] text-emerald-600">Unique decimal amounts</p>
                      </div>
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">Needs Review</p>
                        <p className="text-2xl font-black text-amber-700">{reviewItems.length}</p>
                        <p className="text-[10px] text-amber-600">Common/round/repeated</p>
                      </div>
                      <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">ST Payments</p>
                        <p className="text-2xl font-black text-gray-600">{stRows.length}</p>
                        <p className="text-[10px] text-gray-400">Total parsed</p>
                      </div>
                    </div>

                    {autoMatched.length > 0 && (
                      <div className="border border-emerald-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-100">
                          <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Auto-matched (will be applied)</p>
                        </div>
                        <table className="w-full text-xs">
                          <thead className="bg-emerald-50/50">
                            <tr>
                              {["Deposit Date", "Deposit Desc.", "Amount", "Payment ID", "Customer"].map(h => (
                                <th key={h} className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-50">
                            {autoMatched.map((m, i) => (
                              <tr key={i} className="hover:bg-emerald-50/30">
                                <td className="px-3 py-1.5 text-[#0F2B5B] font-semibold whitespace-nowrap">{fmtDate(m.deposit.depositDate)}</td>
                                <td className="px-3 py-1.5 text-gray-600 truncate max-w-[150px]">{m.deposit.bankDescription}</td>
                                <td className="px-3 py-1.5 font-bold text-emerald-700">{fmt(m.stRow.amount)}</td>
                                <td className="px-3 py-1.5 font-mono text-[#0F2B5B]">{m.stRow.paymentId}</td>
                                <td className="px-3 py-1.5 text-gray-600">{m.stRow.customer || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {matchesApplied ? (
                      <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <p className="text-xs font-semibold text-emerald-700">
                          {autoMatched.length} auto-matches applied.{reviewItems.length > 0 && " Check the Review tab for items needing manual approval."}
                        </p>
                        {reviewItems.length > 0 && (
                          <button onClick={() => setActiveTab("review")}
                            className="ml-auto text-xs font-bold text-amber-600 hover:underline">
                            Go to Review →
                          </button>
                        )}
                      </div>
                    ) : (
                      <button onClick={applyAutoMatches} disabled={applyingMatches || autoMatched.length === 0}
                        className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white text-sm font-semibold rounded-xl hover:bg-emerald-700 disabled:opacity-50 transition-colors">
                        {applyingMatches ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        {applyingMatches ? "Applying…" : `Apply ${autoMatched.length} Auto-matches`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ═══ REVIEW TAB ═══ */}
        {activeTab === "review" && (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {reviewItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 gap-3 text-gray-400">
                <CheckCircle2 className="w-10 h-10 text-gray-200" />
                <p className="text-sm">No items pending review.</p>
                <p className="text-xs text-gray-400">Upload an ST extract in the Import tab to start auto-matching.</p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-gray-500">
                    Select items to approve and assign the payment ID to the matching deposit.
                  </p>
                  <button
                    onClick={() => setReviewItems(p => p.map(r => ({ ...r, selected: !p.every(x => x.selected) })))}
                    className="text-xs font-semibold text-[#2BBCC4] hover:underline"
                  >
                    Toggle all
                  </button>
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 w-8"></th>
                        <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Deposit</th>
                        <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Amount</th>
                        <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Payment ID</th>
                        <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Customer</th>
                        <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Reason for Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {reviewItems.map((item, i) => (
                        <tr
                          key={item.uid}
                          className={`cursor-pointer transition-colors ${item.selected ? "bg-amber-50/40" : "hover:bg-gray-50/60"} ${!item.deposit ? "opacity-50" : ""}`}
                          onClick={() => item.deposit && setReviewItems(p => p.map((r, j) => j === i ? { ...r, selected: !r.selected } : r))}
                        >
                          <td className="px-3 py-2">
                            <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${item.selected && item.deposit ? "bg-amber-500 border-amber-500" : "border-gray-300"}`}>
                              {item.selected && item.deposit && <Check className="w-2.5 h-2.5 text-white" />}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            {item.deposit ? (
                              <div>
                                <p className="font-semibold text-[#0F2B5B]">{fmtDate(item.deposit.depositDate)}</p>
                                <p className="text-gray-400 truncate max-w-[140px]">{item.deposit.bankDescription}</p>
                              </div>
                            ) : (
                              <span className="text-gray-400 italic">No deposit found</span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-bold text-[#0F2B5B]">{fmt(item.stRow.amount)}</td>
                          <td className="px-3 py-2 font-mono text-[#0F2B5B]">{item.stRow.paymentId}</td>
                          <td className="px-3 py-2 text-gray-600">{item.stRow.customer || "—"}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700">
                              {item.reason}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={approveSelected}
                    disabled={approvingReview || reviewItems.filter(r => r.selected && r.deposit).length === 0}
                    className="flex items-center gap-2 px-5 py-2.5 bg-amber-600 text-white text-sm font-semibold rounded-xl hover:bg-amber-700 disabled:opacity-50 transition-colors"
                  >
                    {approvingReview ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {approvingReview ? "Approving…" : `Approve ${reviewItems.filter(r => r.selected && r.deposit).length} Selected`}
                  </button>
                  <button onClick={() => setReviewItems([])}
                    className="flex items-center gap-1 px-4 py-2.5 text-sm text-gray-500 border border-gray-200 rounded-xl hover:bg-gray-50">
                    <RefreshCw className="w-3.5 h-3.5" /> Clear Review
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── Footer ── */}
        <div className="px-6 py-4 border-t border-gray-100 shrink-0 flex items-center justify-between">
          {activeTab === "workings" ? (
            <>
              <button onClick={() => { setShowAddDeposit(true); setDepositErrors({}); }}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#2BBCC4] text-white text-sm font-semibold rounded-xl hover:bg-[#1A9FAA] transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Add Deposit
              </button>
              <span className="text-xs text-gray-400">
                {deposits.length} deposit{deposits.length !== 1 ? "s" : ""} · {deposits.reduce((s, d) => s + d.payments.length, 0)} payment IDs assigned
              </span>
            </>
          ) : (
            <button onClick={() => setActiveTab("workings")}
              className="text-xs font-semibold text-[#2BBCC4] hover:underline">
              ← Back to Workings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
