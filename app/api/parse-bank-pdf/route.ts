import { NextRequest, NextResponse } from "next/server";

export interface Transaction {
  date: string;        // YYYY-MM-DD
  description: string;
  credit: number;      // amount received (positive)
  debit: number;       // amount paid (stored as positive)
  balance: number | null;
}

export interface StatementResult {
  format: "mt_bank" | "freedom_cu" | "amex" | "generic";
  openingBalance: number | null;
  closingBalance: number | null;
  totalDeposits: number;
  totalWithdrawals: number;
  period: string;
  transactions: Transaction[];
  rawText?: string;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const yearHint = formData.get("year") ? parseInt(formData.get("year") as string, 10) : null;
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pdfParse = require("pdf-parse");
    const data = await pdfParse(buffer);
    const text: string = data.text;

    const result = parseStatement(text, yearHint);
    return NextResponse.json({ ...result, rawText: text.slice(0, 2000) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/* ═══════════════════════════════════════════════════════════════
   FORMAT DETECTION
═══════════════════════════════════════════════════════════════ */
function detectFormat(text: string): "mt_bank" | "freedom_cu" | "amex" | "generic" {
  if (/M&T\s*(BANK|TAILORED|BUSINESS)/i.test(text) || /M&T Chk/i.test(text)) return "mt_bank";
  if (/freedom\s*(credit union|federal)/i.test(text) || /Freedom Chk|Freedom Sav/i.test(text)) return "freedom_cu";
  if (/american\s*express|amex|CARD MEMBER/i.test(text)) return "amex";
  return "generic";
}

/* ═══════════════════════════════════════════════════════════════
   SHARED HELPERS
═══════════════════════════════════════════════════════════════ */
function parseAmt(s: string): number {
  return parseFloat(s.replace(/[$,\s]/g, "")) || 0;
}

function normalizeDate(raw: string, fallbackYear?: number | null): string {
  // MM/DD/YYYY
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)) {
    const [m, d, y] = raw.split("/");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // MM/DD/YY
  if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(raw)) {
    const [m, d, y] = raw.split("/");
    const year = parseInt(y) > 50 ? "19" + y : "20" + y;
    return `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // Mmm DD (no year — Freedom CU format)
  const mmmMatch = raw.match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
  if (mmmMatch) {
    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const mi = monthNames.findIndex(n => n.toLowerCase() === mmmMatch[1].toLowerCase());
    if (mi >= 0) {
      const year = fallbackYear ?? new Date().getFullYear();
      return `${year}-${String(mi + 1).padStart(2, "0")}-${mmmMatch[2].padStart(2, "0")}`;
    }
  }
  return raw;
}

/* ═══════════════════════════════════════════════════════════════
   M&T BANK PARSER
═══════════════════════════════════════════════════════════════ */
function parseMTBank(text: string): StatementResult {
  const openMatch = text.match(/BEGINNING\s+BALANCE\s+\$?([\d,]+\.?\d*)/i);
  const closeMatch = text.match(/ENDING\s+BALANCE\s+\$?([\d,]+\.?\d*)/i);
  const periodMatch = text.match(/(\d{2}\/\d{2}\/\d{2,4})\s*[-–]\s*(\d{2}\/\d{2}\/\d{2,4})/);

  const openBal = openMatch ? parseAmt(openMatch[1]) : null;
  const closeBal = closeMatch ? parseAmt(closeMatch[1]) : null;
  const period = periodMatch ? `${periodMatch[1]} – ${periodMatch[2]}` : "";

  const creditKw = /\b(credit|dep(?:osit)?|redemption|incoming|refund|return|interest|sweep\s+redemption|sweep\s+interest|received|cr\s+cd)/i;
  const debitKw  = /\b(debit|check\s+number|investment|sweep\s+invest|payment|fee|charge|service\s+charge|ach\s+debit)\b/i;

  const transactions: Transaction[] = [];
  const lines = text.split("\n");
  const dateLine = /^(\d{2}\/\d{2}\/\d{4})\s+(.+)$/;

  for (const raw of lines) {
    const line = raw.trim();
    const dm = line.match(dateLine);
    if (!dm) continue;
    const dateStr = dm[1];
    const rest = dm[2].trim();

    if (/BEGINNING\s+BALANCE|ENDING\s+BALANCE/i.test(rest)) continue;

    // Find all dollar amounts in rest
    const amtRe = /\$?([\d,]+\.\d{2})/g;
    const amounts: number[] = [];
    let am: RegExpExecArray | null;
    while ((am = amtRe.exec(rest)) !== null) {
      amounts.push(parseAmt(am[1]));
    }
    if (amounts.length === 0) continue;

    // Last amount is usually running balance if there are multiple
    let txnAmt: number;
    let bal: number | null = null;
    if (amounts.length >= 2) {
      // Heuristic: if last amount is significantly different from others, it's the balance
      txnAmt = amounts[0];
      bal = amounts[amounts.length - 1];
    } else {
      txnAmt = amounts[0];
    }

    // Description: text before first amount
    const firstAmtIdx = rest.search(/\$?[\d,]+\.\d{2}/);
    const desc = firstAmtIdx > 0 ? rest.slice(0, firstAmtIdx).trim() : rest;

    const isCredit = creditKw.test(desc);
    const isDebit  = debitKw.test(desc);

    // If explicitly labeled credit and not debit → credit; else debit
    const credit = (isCredit && !isDebit) ? txnAmt : 0;
    const debit  = (!isCredit || isDebit)  ? txnAmt : 0;

    transactions.push({ date: normalizeDate(dateStr), description: desc || rest, credit, debit, balance: bal });
  }

  const totalDeposits    = transactions.reduce((s, t) => s + t.credit, 0);
  const totalWithdrawals = transactions.reduce((s, t) => s + t.debit, 0);

  return { format: "mt_bank", openingBalance: openBal, closingBalance: closeBal, totalDeposits, totalWithdrawals, period, transactions };
}

/* ═══════════════════════════════════════════════════════════════
   FREEDOM CREDIT UNION PARSER
═══════════════════════════════════════════════════════════════ */
function parseFreedomCU(text: string, yearHint: number | null): StatementResult {
  const openMatch = text.match(/BEGINNING\s+BALANCE\s+\$?([\d,]+\.?\d*)/i);
  const closeMatch = text.match(/ENDING\s+BALANCE\s+\$?([\d,]+\.?\d*)/i);
  const periodMatch = text.match(/([A-Za-z]+ \d{1,2},? \d{4})\s+(?:thru|through|-|–)\s+([A-Za-z]+ \d{1,2},? \d{4})/i);

  const openBal = openMatch ? parseAmt(openMatch[1]) : null;
  const closeBal = closeMatch ? parseAmt(closeMatch[1]) : null;
  const period = periodMatch ? `${periodMatch[1]} – ${periodMatch[2]}` : "";

  // Infer year from period if available
  let year = yearHint;
  if (!year && periodMatch) {
    const y = periodMatch[1].match(/\d{4}/);
    if (y) year = parseInt(y[0]);
  }

  const transactions: Transaction[] = [];
  const lines = text.split("\n");
  // Date at start: "Apr 01", "Apr 1", "Jan 31"
  const dateRe = /^([A-Za-z]{3}\s+\d{1,2})\s+(.+)$/;
  // Amounts: optional leading minus, digits, optional comma, decimal
  const amtRe = /(-?[\d,]+\.\d{2})/g;

  for (const raw of lines) {
    const line = raw.trim();
    const dm = line.match(dateRe);
    if (!dm) continue;

    // Skip header/summary lines
    if (/BEGINNING\s+BALANCE|ENDING\s+BALANCE|Date\s+Balance|Outstanding/i.test(line)) continue;

    const dateStr = dm[1];
    const rest = dm[2].trim();

    // Find all amounts in rest
    const amounts: { val: number; idx: number }[] = [];
    let am: RegExpExecArray | null;
    amtRe.lastIndex = 0;
    while ((am = amtRe.exec(rest)) !== null) {
      amounts.push({ val: parseAmt(am[1].replace(",", "")), idx: am.index });
    }
    if (amounts.length === 0) continue;

    // Last amount = running balance, second to last = transaction amount
    let txnAmt: number;
    let bal: number | null = null;
    if (amounts.length >= 2) {
      bal = amounts[amounts.length - 1].val;
      txnAmt = amounts[amounts.length - 2].val;
    } else {
      txnAmt = amounts[0].val;
    }

    // Description: everything before first amount
    const firstAmtPos = amounts.length > 0 ? amounts[0].idx : rest.length;
    const desc = rest.slice(0, firstAmtPos).trim().replace(/[-–]\s*$/, "").trim();

    // Sign determines direction: negative = withdrawal, positive = deposit
    const credit = txnAmt > 0 ? txnAmt : 0;
    const debit  = txnAmt < 0 ? -txnAmt : 0;

    transactions.push({ date: normalizeDate(dateStr, year), description: desc || rest, credit, debit, balance: bal });
  }

  const totalDeposits    = transactions.reduce((s, t) => s + t.credit, 0);
  const totalWithdrawals = transactions.reduce((s, t) => s + t.debit, 0);

  return { format: "freedom_cu", openingBalance: openBal, closingBalance: closeBal, totalDeposits, totalWithdrawals, period, transactions };
}

/* ═══════════════════════════════════════════════════════════════
   AMEX CREDIT CARD PARSER
═══════════════════════════════════════════════════════════════ */
function parseAMEX(text: string): StatementResult {
  // Previous Balance = opening, New Balance = closing
  const prevMatch  = text.match(/Previous\s+Balance\s+\$?([\d,]+\.\d{2})/i);
  const newMatch   = text.match(/New\s+Balance\s*=?\s*\$?([\d,]+\.\d{2})/i);
  const closingMatch = text.match(/Closing\s+Date[:\s]+(\d{2}\/\d{2}\/\d{2,4})/i);

  const openBal  = prevMatch ? parseAmt(prevMatch[1]) : null;
  const closeBal = newMatch  ? parseAmt(newMatch[1])  : null;
  const period   = closingMatch ? `Closing ${closingMatch[1]}` : "";

  const transactions: Transaction[] = [];
  const lines = text.split("\n");
  // Date at start: MM/DD/YY or MM/DD/YYYY
  const dateRe = /^(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(.+)$/;
  const amtRe  = /(-?\$?[\d,]+\.\d{2})$/;

  // Track if we're in the transaction section (after the account summary)
  let inTxSection = false;

  for (const raw of lines) {
    const line = raw.trim();

    // Skip payment coupon / summary lines
    if (/Payment Coupon|New Charges|Previous Balance|Account Summary|Payments\/Credits|Fees|Interest|New Balance|Closing Date|Payment Due|Minimum Payment/i.test(line)) {
      continue;
    }
    if (line.length < 6) continue;

    const dm = line.match(dateRe);
    if (!dm) continue;

    const dateStr = dm[1];
    const rest = dm[2].trim();

    // Last token is the amount
    const amtMatch = rest.match(amtRe);
    if (!amtMatch) continue;

    const rawAmt = amtMatch[1];
    const isNegative = rawAmt.startsWith("-");
    const amt = parseAmt(rawAmt.replace("-", ""));

    // Description: everything before the amount
    const desc = rest.slice(0, rest.length - amtMatch[0].length).trim();

    // For AMEX: negative = payment/credit, positive = charge (debit)
    const credit = isNegative ? amt : 0;
    const debit  = !isNegative ? amt : 0;

    inTxSection = true;
    transactions.push({ date: normalizeDate(dateStr), description: desc || rest, credit, debit, balance: null });
  }
  void inTxSection;

  const totalDeposits    = transactions.reduce((s, t) => s + t.credit, 0); // payments
  const totalWithdrawals = transactions.reduce((s, t) => s + t.debit, 0);  // charges

  return { format: "amex", openingBalance: openBal, closingBalance: closeBal, totalDeposits, totalWithdrawals, period, transactions };
}

/* ═══════════════════════════════════════════════════════════════
   GENERIC FALLBACK PARSER
═══════════════════════════════════════════════════════════════ */
function parseGeneric(text: string, yearHint: number | null): StatementResult {
  const openMatch  = text.match(/(?:beginning|opening|start)\s+balance[:\s]+\$?([\d,]+\.?\d*)/i);
  const closeMatch = text.match(/(?:ending|closing|final)\s+balance[:\s]+\$?([\d,]+\.?\d*)/i);
  const openBal  = openMatch  ? parseAmt(openMatch[1])  : null;
  const closeBal = closeMatch ? parseAmt(closeMatch[1]) : null;

  const transactions: Transaction[] = [];
  const lines = text.split("\n");
  const dateRe1 = /^(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(.+)$/;
  const dateRe2 = /^([A-Za-z]{3}\s+\d{1,2})\s+(.+)$/;
  const amtGlobal = /(-?\$?[\d,]+\.\d{2})/g;

  for (const raw of lines) {
    const line = raw.trim();
    const dm = line.match(dateRe1) || line.match(dateRe2);
    if (!dm) continue;
    if (/beginning|ending|balance|statement/i.test(line.slice(0, 25))) continue;

    const amts: number[] = [];
    let m: RegExpExecArray | null;
    amtGlobal.lastIndex = 0;
    while ((m = amtGlobal.exec(dm[2])) !== null) amts.push(parseAmt(m[1]));
    if (amts.length === 0) continue;

    const txnAmt = amts[0];
    const bal = amts.length >= 2 ? amts[amts.length - 1] : null;
    const firstAmtIdx = dm[2].search(/(-?\$?[\d,]+\.\d{2})/);
    const desc = firstAmtIdx > 0 ? dm[2].slice(0, firstAmtIdx).trim() : dm[2];
    const credit = txnAmt >= 0 ? txnAmt : 0;
    const debit  = txnAmt < 0 ? -txnAmt : 0;
    transactions.push({ date: normalizeDate(dm[1], yearHint), description: desc, credit, debit, balance: bal });
  }

  const totalDeposits    = transactions.reduce((s, t) => s + t.credit, 0);
  const totalWithdrawals = transactions.reduce((s, t) => s + t.debit, 0);
  return { format: "generic", openingBalance: openBal, closingBalance: closeBal, totalDeposits, totalWithdrawals, period: "", transactions };
}

/* ═══════════════════════════════════════════════════════════════
   DISPATCHER
═══════════════════════════════════════════════════════════════ */
function parseStatement(text: string, yearHint: number | null): StatementResult {
  const fmt = detectFormat(text);
  switch (fmt) {
    case "mt_bank":   return parseMTBank(text);
    case "freedom_cu": return parseFreedomCU(text, yearHint);
    case "amex":      return parseAMEX(text);
    default:          return parseGeneric(text, yearHint);
  }
}
