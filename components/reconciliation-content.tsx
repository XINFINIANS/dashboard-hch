"use client";
// rev: force-recompile
import { useState, useRef } from "react";
import {
  Upload, Play, CheckCircle2, AlertCircle, Loader2, RefreshCw,
  ChevronRight, FileSpreadsheet, FileText, GitMerge, ArrowRight, Save, Search,
} from "lucide-react";
import {
  smartLoad, parseAmount, parseSignedAmount, parseDate, tokenSetRatio,
  reconcileInvoices, reconcilePayments, extractOpeningBalance,
  type STInvoiceRow, type QBOInvoiceRow,
  type STPaymentRow,  type QBOPaymentRow,
  type InvoiceMatchResult, type PaymentMatchResult, type MatchStatus,
} from "@/lib/recon";
import { useReconContext } from "@/lib/recon-context";

/* ── Column-map shapes ──────────────────────────────────────────────────── */
interface StInvCols  { invoiceNum: string|null; customer: string|null; amount: string|null; date: string|null; }
interface QboInvCols { num: string|null; customer: string|null; amount: string|null; date: string|null; type: string|null; }
interface QboCmCols  { num: string|null; customer: string|null; amount: string|null; date: string|null; }
interface StPayCols  { paymentId: string|null; customer: string|null; amount: string|null; date: string|null; }
interface QboPayCols { num: string|null; memo: string|null; customer: string|null; amount: string|null; date: string|null; type: string|null; }
type Section    = "invoice" | "payment" | "ar";
type ResultTab  = "matched" | "review" | "unmatched" | "qbo-only";

/* ── Auto-detect helpers ────────────────────────────────────────────────── */
function find(hdrs: string[], ...kws: string[]): string|null {
  return hdrs.find(h => kws.some(k => h.toLowerCase().includes(k.toLowerCase()))) ?? null;
}
const autoStInv  = (h: string[]): StInvCols  => ({ invoiceNum: find(h,"invoice #","invoice no","invoice number","inv #","inv num","number","num"), customer: find(h,"customer name","customer","client","bill to","name"), amount: find(h,"invoice total","total","amount","balance due"), date: find(h,"invoice date","date","created") });
const autoQboInv = (h: string[]): QboInvCols => ({ num: find(h,"num","number"), customer: find(h,"customer","name"), amount: find(h,"amount","total"), date: find(h,"date"), type: find(h,"transaction type","type") });
const autoQboCm  = (h: string[]): QboCmCols  => ({ num: find(h,"num","number","credit memo","ref"), customer: find(h,"customer","name"), amount: find(h,"amount","total"), date: find(h,"date") });
const autoStPay  = (h: string[]): StPayCols  => ({ paymentId: find(h,"payment id","payment #","payment no","id","reference","check #"), customer: find(h,"customer name","customer","client","name"), amount: find(h,"payment amount","amount","total","paid"), date: find(h,"payment date","date") });
const autoQboPay = (h: string[]): QboPayCols => ({ num: find(h,"num","number"), memo: find(h,"memo/description","memo","description"), customer: find(h,"customer","name"), amount: find(h,"amount","total"), date: find(h,"date"), type: find(h,"transaction type","type") });

/* ── Row builders ───────────────────────────────────────────────────────── */
function buildStInvRows(rows: Record<string,unknown>[], c: StInvCols): STInvoiceRow[] {
  return rows.map(r => ({ invoiceNum: String(r[c.invoiceNum??""]??"").trim(), customer: String(r[c.customer??""]??"").trim(), amount: parseSignedAmount(r[c.amount??""]), date: parseDate(r[c.date??""]), raw: r })).filter(r => r.amount !== 0);
}
function buildQboInvRows(rows: Record<string,unknown>[], c: QboInvCols): QBOInvoiceRow[] {
  return rows
    .filter(r => { const t = String(r[c.type??""]??"").toLowerCase(); return !c.type || !t || t === "invoice" || t.includes("credit"); })
    .map(r => {
      const rawNum = String(r[c.num??""]??"").trim();
      const t = String(r[c.type??""]??"").trim();
      return { num: rawNum.replace(/^-/, ""), customer: String(r[c.customer??""]??"").trim(), amount: parseSignedAmount(r[c.amount??""]), date: parseDate(r[c.date??""]), type: /credit memo/i.test(t) ? "Credit Memo" : "Invoice", raw: r } as QBOInvoiceRow;
    }).filter(r => r.amount !== 0);
}
function buildQboCmRows(rows: Record<string,unknown>[], c: QboCmCols): QBOInvoiceRow[] {
  return rows.map(r => ({
    num:      String(r[c.num      ?? ""] ?? "").trim().replace(/^-/, ""),
    customer: String(r[c.customer ?? ""] ?? "").trim(),
    amount:   parseSignedAmount(r[c.amount ?? ""]),
    date:     parseDate(r[c.date ?? ""]),
    type:     "Credit Memo" as const,
    raw:      r,
  })).filter(r => r.amount !== 0);
}
function buildStPayRows(rows: Record<string,unknown>[], c: StPayCols): STPaymentRow[] {
  return rows.map(r => ({ paymentId: String(r[c.paymentId??""]??"").trim(), customer: String(r[c.customer??""]??"").trim(), amount: parseAmount(r[c.amount??""]), date: parseDate(r[c.date??""]), raw: r })).filter(r => r.paymentId || r.amount > 0);
}
function buildQboPayRows(rows: Record<string,unknown>[], c: QboPayCols): QBOPaymentRow[] {
  return rows
    .filter(r => { const t = String(r[c.type??""]??"").toLowerCase(); return !c.type || !t || t === "payment" || t.includes("payment"); })
    .map(r => {
      const rawNum = String(r[c.num??""]??"").trim();
      const memo   = String(r[c.memo??""]??"").trim();
      const memoId = memo.match(/Id:(\d+)/i)?.[1] ?? "";
      return { rawNum, effectiveId: memoId || rawNum.replace(/^-/, ""), customer: String(r[c.customer??""]??"").trim(), amount: parseAmount(r[c.amount??""]), date: parseDate(r[c.date??""]), memo, raw: r } as QBOPaymentRow;
    }).filter(r => r.effectiveId || r.amount > 0);
}

/* ── Display helpers ────────────────────────────────────────────────────── */
const fmt     = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(v);
const fmtDate = (s: string) => { if (!s) return "—"; const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };

const STATUS_STYLE: Record<MatchStatus, string> = {
  "matched":   "bg-emerald-100 text-emerald-700 border-emerald-200",
  "review":    "bg-amber-100 text-amber-700 border-amber-200",
  "unmatched": "bg-red-100 text-red-600 border-red-200",
  "qbo-only":  "bg-gray-100 text-gray-500 border-gray-200",
};
const STATUS_LABEL: Record<MatchStatus, string> = {
  "matched": "✓ Matched", "review": "⚠ Review", "unmatched": "✗ Unmatched", "qbo-only": "QBO Only",
};

/* ── Sub-components ─────────────────────────────────────────────────────── */
function DropZone({ label, file, onFile, inputRef, icon: Icon }: { label: string; file: File|null; onFile: (f:File)=>void; inputRef: React.RefObject<HTMLInputElement>; icon: React.ElementType }) {
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
        <Icon className="w-4 h-4 text-[#0F2B5B]" />
        <p className="text-xs font-bold text-[#0F2B5B] uppercase tracking-wider">{label}</p>
      </div>
      <div
        onClick={() => inputRef.current?.click()}
        className="p-5 text-center cursor-pointer hover:bg-[#2BBCC4]/5 transition-colors"
      >
        {file ? (
          <div className="flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span className="text-sm font-semibold text-emerald-700 truncate max-w-[220px]">{file.name}</span>
          </div>
        ) : (
          <>
            <Upload className="w-7 h-7 text-gray-300 mx-auto mb-1.5" />
            <p className="text-xs font-semibold text-gray-400">Click to select file</p>
            <p className="text-[10px] text-gray-300 mt-0.5">.xlsx · .csv</p>
          </>
        )}
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </div>
      {file && (
        <button onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
          className="w-full py-1.5 text-[10px] font-semibold text-[#2BBCC4] hover:bg-[#2BBCC4]/5 border-t border-gray-100 transition-colors">
          Change file
        </button>
      )}
    </div>
  );
}

function ColMapRow({ label, headers, value, onChange }: { label: string; headers: string[]; value: string|null; onChange: (v:string|null)=>void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider w-28 shrink-0">{label}</span>
      <select
        value={value ?? ""}
        onChange={e => onChange(e.target.value || null)}
        className="flex-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none bg-white"
      >
        <option value="">— not mapped —</option>
        {headers.map(h => <option key={h} value={h}>{h}</option>)}
      </select>
    </div>
  );
}

function SummaryCards({ results }: { results: (InvoiceMatchResult | PaymentMatchResult)[] }) {
  const counts = { matched: 0, review: 0, unmatched: 0, "qbo-only": 0 };
  results.forEach(r => { counts[r.status]++; });
  const cards = [
    { key: "matched",   label: "Matched",   color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200" },
    { key: "review",    label: "Review",    color: "text-amber-700",   bg: "bg-amber-50 border-amber-200" },
    { key: "unmatched", label: "Unmatched", color: "text-red-600",     bg: "bg-red-50 border-red-200" },
    { key: "qbo-only",  label: "QBO Only",  color: "text-gray-500",    bg: "bg-gray-50 border-gray-200" },
  ] as const;
  return (
    <div className="grid grid-cols-4 gap-3">
      {cards.map(c => (
        <div key={c.key} className={`rounded-xl border ${c.bg} p-3 text-center`}>
          <p className={`text-2xl font-black ${c.color}`}>{counts[c.key]}</p>
          <p className={`text-[10px] font-bold uppercase tracking-wider mt-0.5 ${c.color}`}>{c.label}</p>
        </div>
      ))}
    </div>
  );
}

function ResultTabBar({ active, results, onChange }: { active: ResultTab; results: (InvoiceMatchResult|PaymentMatchResult)[]; onChange: (t:ResultTab)=>void }) {
  const counts = { matched: 0, review: 0, unmatched: 0, "qbo-only": 0 };
  results.forEach(r => { counts[r.status]++; });
  const tabs: { id: ResultTab; label: string; color: string }[] = [
    { id: "matched",   label: `Matched (${counts.matched})`,     color: "text-emerald-600" },
    { id: "review",    label: `Review (${counts.review})`,       color: "text-amber-600" },
    { id: "unmatched", label: `Unmatched (${counts.unmatched})`, color: "text-red-500" },
    { id: "qbo-only",  label: `QBO Only (${counts["qbo-only"]})`, color: "text-gray-500" },
  ];
  return (
    <div className="flex border-b border-gray-100">
      {tabs.map(t => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
            active === t.id ? `border-b-2 border-[#2BBCC4] ${t.color}` : "text-gray-400 hover:text-[#0F2B5B]"
          }`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ── Invoice Results Table ──────────────────────────────────────────────── */
function InvoiceResultsTable({ results, tab }: { results: InvoiceMatchResult[]; tab: ResultTab }) {
  const [query, setQuery] = useState("");
  const tabRows = results.filter(r => r.status === tab);
  const rows = query.trim()
    ? tabRows.filter(r => {
        const q = query.trim().toLowerCase();
        const stNum = (r.stRow?.invoiceNum ?? "").toLowerCase();
        const qboNum = (r.qboRow?.num ?? "").toLowerCase();
        const stAmt = r.stRow ? String(r.stRow.amount) : "";
        const qboAmt = r.qboRow ? String(r.qboRow.amount) : "";
        const stAmtFmt = r.stRow ? fmt(r.stRow.amount).toLowerCase() : "";
        const qboAmtFmt = r.qboRow ? fmt(r.qboRow.amount).toLowerCase() : "";
        return stNum.includes(q) || qboNum.includes(q) || stAmt.includes(q) || qboAmt.includes(q) || stAmtFmt.includes(q) || qboAmtFmt.includes(q);
      })
    : tabRows;

  return (
    <div>
      <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-2 bg-gray-50/50">
        <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search by invoice # or amount…"
          className="flex-1 text-xs bg-transparent outline-none text-[#0F2B5B] placeholder:text-gray-400"
        />
        {query && <button onClick={() => setQuery("")} className="text-[10px] text-gray-400 hover:text-gray-600">✕</button>}
        <span className="text-[10px] text-gray-400">{rows.length} row{rows.length !== 1 ? "s" : ""}</span>
      </div>
      {rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-gray-400">{query ? "No results match your search." : "No items in this category."}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[820px]">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Status</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Invoice #</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Customer</th>
                <th className="px-3 py-2 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Amount</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Date</th>
                <th className="px-3 py-2 w-6"></th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Num</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Type</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Customer</th>
                <th className="px-3 py-2 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Amount</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Date</th>
                <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map(r => (
                <tr key={r.uid} className="hover:bg-gray-50/60">
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${STATUS_STYLE[r.status]}`}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono font-semibold text-[#0F2B5B]">{r.stRow?.invoiceNum || "—"}</td>
                  <td className="px-3 py-2 text-gray-700 max-w-[140px] truncate">{r.stRow?.customer || "—"}</td>
                  <td className="px-3 py-2 text-right font-bold text-[#0F2B5B]">{r.stRow ? fmt(r.stRow.amount) : "—"}</td>
                  <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{r.stRow ? fmtDate(r.stRow.date) : "—"}</td>
                  <td className="px-3 py-2 text-gray-300"><ArrowRight className="w-3 h-3" /></td>
                  <td className="px-3 py-2 font-mono font-semibold text-[#0F2B5B]">{r.qboRow?.num || "—"}</td>
                  <td className="px-3 py-2">
                    {r.qboRow && (
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold ${r.qboRow.type === "Credit Memo" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>
                        {r.qboRow.type}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-gray-700 max-w-[140px] truncate">{r.qboRow?.customer || "—"}</td>
                  <td className="px-3 py-2 text-right font-bold text-[#0F2B5B]">{r.qboRow ? fmt(r.qboRow.amount) : "—"}</td>
                  <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{r.qboRow ? fmtDate(r.qboRow.date) : "—"}</td>
                  <td className="px-3 py-2 text-gray-400 text-[10px] max-w-[150px]">
                    {r.reason}
                    {r.fuzzyScore != null && <span className="ml-1 text-[#2BBCC4]">({r.fuzzyScore}%)</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Payment Results Table ──────────────────────────────────────────────── */
function PaymentResultsTable({ results, tab }: { results: PaymentMatchResult[]; tab: ResultTab }) {
  const [query, setQuery] = useState("");
  const tabRows = results.filter(r => r.status === tab);
  const rows = query.trim()
    ? tabRows.filter(r => {
        const q = query.trim().toLowerCase();
        const stId = (r.stRow?.paymentId ?? "").toLowerCase();
        const qboId = (r.qboRow?.effectiveId ?? "").toLowerCase();
        const stAmt = r.stRow ? String(r.stRow.amount) : "";
        const qboAmt = r.qboRow ? String(r.qboRow.amount) : "";
        const stAmtFmt = r.stRow ? fmt(r.stRow.amount).toLowerCase() : "";
        const qboAmtFmt = r.qboRow ? fmt(r.qboRow.amount).toLowerCase() : "";
        return stId.includes(q) || qboId.includes(q) || stAmt.includes(q) || qboAmt.includes(q) || stAmtFmt.includes(q) || qboAmtFmt.includes(q);
      })
    : tabRows;

  return (
    <div>
      <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-2 bg-gray-50/50">
        <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search by payment ID or amount…"
          className="flex-1 text-xs bg-transparent outline-none text-[#0F2B5B] placeholder:text-gray-400"
        />
        {query && <button onClick={() => setQuery("")} className="text-[10px] text-gray-400 hover:text-gray-600">✕</button>}
        <span className="text-[10px] text-gray-400">{rows.length} row{rows.length !== 1 ? "s" : ""}</span>
      </div>
      {rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-gray-400">{query ? "No results match your search." : "No items in this category."}</div>
      ) : (
      <div className="overflow-x-auto">
      <table className="w-full text-xs min-w-[720px]">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Status</th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Payment ID</th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Customer</th>
            <th className="px-3 py-2 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Amount</th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">ST Date</th>
            <th className="px-3 py-2 w-6"></th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO ID</th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Customer</th>
            <th className="px-3 py-2 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Amount</th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">QBO Date</th>
            <th className="px-3 py-2 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Reason</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map(r => (
            <tr key={r.uid} className="hover:bg-gray-50/60">
              <td className="px-3 py-2">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${STATUS_STYLE[r.status]}`}>
                  {STATUS_LABEL[r.status]}
                </span>
              </td>
              <td className="px-3 py-2 font-mono font-semibold text-[#0F2B5B]">{r.stRow?.paymentId || "—"}</td>
              <td className="px-3 py-2 text-gray-700 max-w-[140px] truncate">{r.stRow?.customer || "—"}</td>
              <td className="px-3 py-2 text-right font-bold text-[#0F2B5B]">{r.stRow ? fmt(r.stRow.amount) : "—"}</td>
              <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{r.stRow ? fmtDate(r.stRow.date) : "—"}</td>
              <td className="px-3 py-2 text-gray-300"><ArrowRight className="w-3 h-3" /></td>
              <td className="px-3 py-2 font-mono font-semibold text-[#0F2B5B]">{r.qboRow?.effectiveId || "—"}</td>
              <td className="px-3 py-2 text-gray-700 max-w-[140px] truncate">{r.qboRow?.customer || "—"}</td>
              <td className="px-3 py-2 text-right font-bold text-[#0F2B5B]">{r.qboRow ? fmt(r.qboRow.amount) : "—"}</td>
              <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{r.qboRow ? fmtDate(r.qboRow.date) : "—"}</td>
              <td className="px-3 py-2 text-gray-400 text-[10px] max-w-[150px]">
                {r.reason}
                {r.fuzzyScore != null && <span className="ml-1 text-[#2BBCC4]">({r.fuzzyScore}%)</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
════════════════════════════════════════════════════════════════════════════ */
export default function ReconciliationContent({ tid = "" }: { tid?: string }) {
  const [section, setSection] = useState<Section>("invoice");

  /* ── Invoice + Payment state — data/cols live in shared ReconContext ── */
  const {
    stInvFileName:  stInvFile,   setStInvFileName:  setStInvFileCtx,
    stInvData,                   setStInvData,
    stInvCols,                   setStInvCols,
    qboInvFileName: qboInvFile,  setQboInvFileName: setQboInvFileCtx,
    qboInvData,                  setQboInvData,
    qboInvCols,                  setQboInvCols,
    qboCmFileName:  qboCmFile,   setQboCmFileName:  setQboCmFileCtx,
    qboCmData,                   setQboCmData,
    qboCmCols,                   setQboCmCols,
    stPayFileName:  stPayFileCtxName,  setStPayFileName:  setStPayFileCtx,
    stPayData:      stPayDataCtx,      setStPayData:      setStPayDataCtx,
    stPayCols:      stPayColsCtx,      setStPayCols:      setStPayColsCtx,
    qboPayFileName: qboPayFileCtxName, setQboPayFileName: setQboPayFileCtx,
    qboPayData:     qboPayDataCtx,     setQboPayData:     setQboPayDataCtx,
    qboPayCols:     qboPayColsCtx,     setQboPayCols:     setQboPayColsCtx,
  } = useReconContext();
  // local File objects for the input display
  const [stInvFileObj,  setStInvFileObj]  = useState<File|null>(null);
  const [qboInvFileObj, setQboInvFileObj] = useState<File|null>(null);
  const [qboCmFileObj,  setQboCmFileObj]  = useState<File|null>(null);
  const [invResults,   setInvResults]   = useState<InvoiceMatchResult[]>([]);
  const [invResultTab, setInvResultTab] = useState<ResultTab>("matched");
  const [invRunning,   setInvRunning]   = useState(false);
  const [invError,     setInvError]     = useState<string|null>(null);
  const [invSaving,    setInvSaving]    = useState(false);
  const [invSaved,     setInvSaved]     = useState(false);
  const [invSaveErr,   setInvSaveErr]   = useState<string|null>(null);
  const stInvRef  = useRef<HTMLInputElement>(null!);
  const qboInvRef = useRef<HTMLInputElement>(null!);
  const qboCmRef  = useRef<HTMLInputElement>(null!);

  /* ── Payment state — data/cols live in shared ReconContext ── */
  // alias context names to the short local names used throughout
  const stPayData   = stPayDataCtx;
  const stPayCols   = stPayColsCtx;
  const qboPayData  = qboPayDataCtx;
  const qboPayCols  = qboPayColsCtx;
  const setStPayData  = setStPayDataCtx;
  const setStPayCols  = setStPayColsCtx;
  const setQboPayData = setQboPayDataCtx;
  const setQboPayCols = setQboPayColsCtx;
  const [stPayFile,    setStPayFile]    = useState<File|null>(null);
  const [qboPayFile,   setQboPayFile]   = useState<File|null>(null);
  const [payResults,   setPayResults]   = useState<PaymentMatchResult[]>([]);
  const [payResultTab, setPayResultTab] = useState<ResultTab>("matched");
  const [payRunning,   setPayRunning]   = useState(false);
  const [payError,     setPayError]     = useState<string|null>(null);
  const [paySaving,    setPaySaving]    = useState(false);
  const [paySaved,     setPaySaved]     = useState(false);
  const [paySaveErr,   setPaySaveErr]   = useState<string|null>(null);
  const stPayRef  = useRef<HTMLInputElement>(null!);
  const qboPayRef = useRef<HTMLInputElement>(null!);

  /* ── AR state ── */
  const [stArFile,    setStArFile]    = useState<File|null>(null);
  const [stArBal,     setStArBal]     = useState<number|null>(null);
  const [qboArFile,   setQboArFile]   = useState<File|null>(null);
  const [qboArBal,    setQboArBal]    = useState<number|null>(null);
  const stArRef  = useRef<HTMLInputElement>(null!);
  const qboArRef = useRef<HTMLInputElement>(null!);

  /* ── File loaders ── */
  async function loadData(file: File) {
    const buf = await file.arrayBuffer();
    return smartLoad(buf);
  }

  async function onStInvFile(file: File) {
    setStInvFileObj(file); setStInvFileCtx(file.name); setInvResults([]); setInvError(null);
    const d = await loadData(file); setStInvData(d); setStInvCols(autoStInv(d.headers));
  }
  async function onQboInvFile(file: File) {
    setQboInvFileObj(file); setQboInvFileCtx(file.name); setInvResults([]); setInvError(null);
    const d = await loadData(file); setQboInvData(d); setQboInvCols(autoQboInv(d.headers));
  }
  async function onQboCmFile(file: File) {
    setQboCmFileObj(file); setQboCmFileCtx(file.name); setInvResults([]); setInvError(null);
    const d = await loadData(file); setQboCmData(d); setQboCmCols(autoQboCm(d.headers));
  }
  async function onStPayFile(file: File) {
    setStPayFile(file); setStPayFileCtx(file.name); setPayResults([]); setPayError(null);
    const d = await loadData(file); setStPayData(d); setStPayCols(autoStPay(d.headers));
  }
  async function onQboPayFile(file: File) {
    setQboPayFile(file); setQboPayFileCtx(file.name); setPayResults([]); setPayError(null);
    const d = await loadData(file); setQboPayData(d); setQboPayCols(autoQboPay(d.headers));
  }
  async function onStArFile(file: File) {
    setStArFile(file); setStArBal(null);
    const d = await loadData(file); setStArBal(extractOpeningBalance(d));
  }
  async function onQboArFile(file: File) {
    setQboArFile(file); setQboArBal(null);
    const d = await loadData(file); setQboArBal(extractOpeningBalance(d));
  }

  /* ── Run reconciliation ── */
  function runInvRecon() {
    if (!stInvData || !qboInvData) return;
    setInvRunning(true); setInvError(null);
    try {
      const st     = buildStInvRows(stInvData.rows, stInvCols);
      const qboInv = buildQboInvRows(qboInvData.rows, qboInvCols);
      const qboCm  = qboCmData ? buildQboCmRows(qboCmData.rows, qboCmCols) : [];
      const qbo    = [...qboInv, ...qboCm];
      const res = reconcileInvoices(st, qbo);
      setInvResults(res);
      const first = (["matched","review","unmatched","qbo-only"] as ResultTab[]).find(t => res.some(r => r.status === t));
      if (first) setInvResultTab(first);
    } catch (e) { setInvError(String(e)); }
    finally { setInvRunning(false); }
  }

  function runPayRecon() {
    if (!stPayData || !qboPayData) return;
    setPayRunning(true); setPayError(null);
    try {
      const st  = buildStPayRows(stPayData.rows, stPayCols);
      const qbo = buildQboPayRows(qboPayData.rows, qboPayCols);
      const res = reconcilePayments(st, qbo);
      setPayResults(res);
      const first = (["matched","review","unmatched","qbo-only"] as ResultTab[]).find(t => res.some(r => r.status === t));
      if (first) setPayResultTab(first);
    } catch (e) { setPayError(String(e)); }
    finally { setPayRunning(false); }
  }

  async function saveInvRecon() {
    if (!tid) return;
    setInvSaving(true); setInvSaved(false); setInvSaveErr(null);
    try {
      const stCount  = invResults.filter(r => r.stRow).length;
      const qboCount = invResults.filter(r => r.qboRow?.type === "Invoice").length;
      const res = await fetch(`/api/financials/${tid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoicesInST: stCount, invoicesInQBO: qboCount, arBalanceST: stInvTotal, arBalance: qboInvTotal - qboCmTotal }),
      });
      if (!res.ok) throw new Error(await res.text());
      setInvSaved(true);
    } catch (e) { setInvSaveErr(String(e)); }
    finally { setInvSaving(false); }
  }

  async function savePayRecon() {
    if (!tid) return;
    setPaySaving(true); setPaySaved(false); setPaySaveErr(null);
    try {
      const stCount  = payResults.filter(r => r.stRow).length;
      const qboCount = payResults.filter(r => r.qboRow).length;
      const res = await fetch(`/api/financials/${tid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentsInST: stCount, paymentsInQBO: qboCount }),
      });
      if (!res.ok) throw new Error(await res.text());
      setPaySaved(true);
    } catch (e) { setPaySaveErr(String(e)); }
    finally { setPaySaving(false); }
  }

  /* ── AR computation ── */
  const invDone = invResults.length > 0;
  const payDone = payResults.length > 0;

  const stInvTotal  = invResults.filter(r => r.stRow && (r.status === "matched" || r.status === "review" || r.status === "unmatched")).reduce((s, r) => s + (r.stRow?.amount ?? 0), 0);
  const qboInvTotal = invResults.filter(r => r.qboRow && r.qboRow.type === "Invoice").reduce((s, r) => s + (r.qboRow?.amount ?? 0), 0);
  const qboCmTotal  = invResults.filter(r => r.qboRow && r.qboRow.type === "Credit Memo").reduce((s, r) => s + (r.qboRow?.amount ?? 0), 0);

  const stPayTotal  = payResults.filter(r => r.stRow && (r.status === "matched" || r.status === "review" || r.status === "unmatched")).reduce((s, r) => s + (r.stRow?.amount ?? 0), 0);
  const qboPayTotal = payResults.filter(r => r.qboRow && (r.status === "matched" || r.status === "review" || r.status === "qbo-only")).reduce((s, r) => s + (r.qboRow?.amount ?? 0), 0);

  const stAR  = stArBal  != null ? stArBal  + stInvTotal  - stPayTotal  : null;
  const qboAR = qboArBal != null ? qboArBal + (qboInvTotal - qboCmTotal) - qboPayTotal : null;
  const arVariance = stAR != null && qboAR != null ? stAR - qboAR : null;

  /* ── Sections ── */
  const SECTIONS = [
    { id: "invoice" as const, label: "Invoice Recon",  icon: FileText },
    { id: "payment" as const, label: "Payment Recon",  icon: FileSpreadsheet },
    { id: "ar"      as const, label: "AR Recon",        icon: GitMerge },
  ];

  return (
    <div className="space-y-4">
      {/* Section tabs */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex border-b border-gray-100">
          {SECTIONS.map(s => {
            const done = s.id === "invoice" ? invDone : s.id === "payment" ? payDone : (invDone && payDone);
            return (
              <button key={s.id} onClick={() => setSection(s.id)}
                className={`flex items-center gap-2 px-6 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                  section === s.id ? "border-b-2 border-[#2BBCC4] text-[#0F2B5B]" : "text-gray-400 hover:text-[#0F2B5B]"
                }`}>
                <s.icon className="w-3.5 h-3.5" />
                {s.label}
                {done && <span className="w-2 h-2 rounded-full bg-emerald-400 ml-1" />}
              </button>
            );
          })}
        </div>

        {/* ═══════ INVOICE RECON ═══════ */}
        {section === "invoice" && (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <DropZone label="ST Invoice File" file={stInvFileObj} onFile={onStInvFile} inputRef={stInvRef} icon={FileText} />
              <DropZone label="QBO Invoice File" file={qboInvFileObj} onFile={onQboInvFile} inputRef={qboInvRef} icon={FileSpreadsheet} />
              <DropZone label="QBO Credit Memo File (Optional)" file={qboCmFileObj} onFile={onQboCmFile} inputRef={qboCmRef} icon={FileSpreadsheet} />
            </div>

            {(stInvData || qboInvData || qboCmData) && (
              <div className="grid grid-cols-3 gap-4">
                {/* ST column map */}
                {stInvData && (
                  <div className="rounded-xl border border-gray-200 p-4 space-y-2.5">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">ST Columns <span className="font-normal text-gray-300">({stInvData.rows.length} rows)</span></p>
                    {([ ["Invoice #", "invoiceNum"], ["Customer", "customer"], ["Amount", "amount"], ["Date", "date"] ] as [string, keyof StInvCols][]).map(([lbl, key]) => (
                      <ColMapRow key={key} label={lbl} headers={stInvData.headers} value={stInvCols[key]} onChange={v => setStInvCols(c => ({...c, [key]: v}))} />
                    ))}
                  </div>
                )}
                {/* QBO Invoice column map */}
                {qboInvData && (
                  <div className="rounded-xl border border-gray-200 p-4 space-y-2.5">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">QBO Invoice Columns <span className="font-normal text-gray-300">({qboInvData.rows.length} rows)</span></p>
                    {([ ["Num", "num"], ["Customer", "customer"], ["Amount", "amount"], ["Date", "date"], ["Type", "type"] ] as [string, keyof QboInvCols][]).map(([lbl, key]) => (
                      <ColMapRow key={key} label={lbl} headers={qboInvData.headers} value={qboInvCols[key]} onChange={v => setQboInvCols(c => ({...c, [key]: v}))} />
                    ))}
                  </div>
                )}
                {/* QBO Credit Memo column map */}
                {qboCmData && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/30 p-4 space-y-2.5">
                    <p className="text-[10px] font-bold text-purple-500 uppercase tracking-wider">QBO Credit Memo Columns <span className="font-normal text-purple-300">({qboCmData.rows.length} rows — all tagged Credit Memo)</span></p>
                    {([ ["Num", "num"], ["Customer", "customer"], ["Amount", "amount"], ["Date", "date"] ] as [string, keyof QboCmCols][]).map(([lbl, key]) => (
                      <ColMapRow key={key} label={lbl} headers={qboCmData.headers} value={qboCmCols[key]} onChange={v => setQboCmCols(c => ({...c, [key]: v}))} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {invError && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <p className="text-xs text-red-700">{invError}</p>
              </div>
            )}

            {stInvData && qboInvData && (
              <button onClick={runInvRecon} disabled={invRunning}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#0F2B5B] text-white text-sm font-semibold rounded-xl hover:bg-[#1A3F7A] disabled:opacity-60 shadow-sm">
                {invRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {invRunning ? "Running…" : "Run Invoice Reconciliation"}
              </button>
            )}

            {invResults.length > 0 && (
              <div className="space-y-3">
                {tid && (
                  <div className="flex items-center gap-3">
                    <button onClick={saveInvRecon} disabled={invSaving || invSaved}
                      className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl shadow-sm transition-colors ${
                        invSaved ? "bg-emerald-50 border border-emerald-200 text-emerald-700" :
                        "bg-[#2BBCC4] text-white hover:bg-[#23a8b0] disabled:opacity-60"
                      }`}>
                      {invSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : invSaved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                      {invSaving ? "Saving…" : invSaved ? "Saved to Tracker" : "Save to Tracker"}
                    </button>
                    {invSaveErr && <p className="text-xs text-red-600">{invSaveErr}</p>}
                  </div>
                )}
                <SummaryCards results={invResults} />

                {/* Variance banner */}
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: "ST Total", value: fmt(stInvTotal), sub: `${invResults.filter(r=>r.stRow).length} invoices` },
                    { label: "QBO Invoices", value: fmt(qboInvTotal), sub: `${invResults.filter(r=>r.qboRow?.type==="Invoice").length} rows` },
                    { label: "QBO Credit Memos", value: fmt(qboCmTotal), sub: `${invResults.filter(r=>r.qboRow?.type==="Credit Memo").length} rows`, neg: true },
                    { label: "Variance", value: fmt(Math.abs(stInvTotal - (qboInvTotal - qboCmTotal))), sub: Math.abs(stInvTotal - (qboInvTotal - qboCmTotal)) < 0.01 ? "✓ Balanced" : "⚠ Investigate", ok: Math.abs(stInvTotal - (qboInvTotal - qboCmTotal)) < 0.01 },
                  ].map(c => (
                    <div key={c.label} className={`rounded-xl border p-3 ${c.ok ? "bg-emerald-50 border-emerald-200" : "bg-white border-gray-200"}`}>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{c.label}</p>
                      <p className={`text-lg font-black mt-0.5 ${c.ok ? "text-emerald-700" : c.neg ? "text-purple-700" : "text-[#0F2B5B]"}`}>{c.value}</p>
                      <p className="text-[10px] text-gray-400">{c.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <ResultTabBar active={invResultTab} results={invResults} onChange={setInvResultTab} />
                  <InvoiceResultsTable results={invResults} tab={invResultTab} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════ PAYMENT RECON ═══════ */}
        {section === "payment" && (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <DropZone label="ST Payment File" file={stPayFile} onFile={onStPayFile} inputRef={stPayRef} icon={FileText} />
              <DropZone label="QBO Payment File" file={qboPayFile} onFile={onQboPayFile} inputRef={qboPayRef} icon={FileSpreadsheet} />
            </div>

            {(stPayData || qboPayData) && (
              <div className="grid grid-cols-2 gap-4">
                {stPayData && (
                  <div className="rounded-xl border border-gray-200 p-4 space-y-2.5">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">ST Columns <span className="font-normal text-gray-300">({stPayData.rows.length} rows)</span></p>
                    {([ ["Payment ID", "paymentId"], ["Customer", "customer"], ["Amount", "amount"], ["Date", "date"] ] as [string, keyof StPayCols][]).map(([lbl, key]) => (
                      <ColMapRow key={key} label={lbl} headers={stPayData.headers} value={stPayCols[key]} onChange={v => setStPayCols(c => ({...c, [key]: v}))} />
                    ))}
                  </div>
                )}
                {qboPayData && (
                  <div className="rounded-xl border border-gray-200 p-4 space-y-2.5">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">QBO Columns <span className="font-normal text-gray-300">({qboPayData.rows.length} rows)</span></p>
                    {([ ["Num", "num"], ["Memo", "memo"], ["Customer", "customer"], ["Amount", "amount"], ["Date", "date"], ["Type", "type"] ] as [string, keyof QboPayCols][]).map(([lbl, key]) => (
                      <ColMapRow key={key} label={lbl} headers={qboPayData.headers} value={qboPayCols[key]} onChange={v => setQboPayCols(c => ({...c, [key]: v}))} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {payError && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <p className="text-xs text-red-700">{payError}</p>
              </div>
            )}

            {stPayData && qboPayData && (
              <button onClick={runPayRecon} disabled={payRunning}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#0F2B5B] text-white text-sm font-semibold rounded-xl hover:bg-[#1A3F7A] disabled:opacity-60 shadow-sm">
                {payRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {payRunning ? "Running…" : "Run Payment Reconciliation"}
              </button>
            )}

            {payResults.length > 0 && (
              <div className="space-y-3">
                {tid && (
                  <div className="flex items-center gap-3">
                    <button onClick={savePayRecon} disabled={paySaving || paySaved}
                      className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl shadow-sm transition-colors ${
                        paySaved ? "bg-emerald-50 border border-emerald-200 text-emerald-700" :
                        "bg-[#2BBCC4] text-white hover:bg-[#23a8b0] disabled:opacity-60"
                      }`}>
                      {paySaving ? <Loader2 className="w-4 h-4 animate-spin" /> : paySaved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                      {paySaving ? "Saving…" : paySaved ? "Saved to Tracker" : "Save to Tracker"}
                    </button>
                    {paySaveErr && <p className="text-xs text-red-600">{paySaveErr}</p>}
                  </div>
                )}
                <SummaryCards results={payResults} />

                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "ST Payments Total", value: fmt(stPayTotal), sub: `${payResults.filter(r=>r.stRow).length} payments` },
                    { label: "QBO Payments Total", value: fmt(qboPayTotal), sub: `${payResults.filter(r=>r.qboRow).length} rows` },
                    { label: "Variance", value: fmt(Math.abs(stPayTotal - qboPayTotal)), sub: Math.abs(stPayTotal - qboPayTotal) < 0.01 ? "✓ Balanced" : "⚠ Investigate", ok: Math.abs(stPayTotal - qboPayTotal) < 0.01 },
                  ].map(c => (
                    <div key={c.label} className={`rounded-xl border p-3 ${c.ok ? "bg-emerald-50 border-emerald-200" : "bg-white border-gray-200"}`}>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{c.label}</p>
                      <p className={`text-lg font-black mt-0.5 ${c.ok ? "text-emerald-700" : "text-[#0F2B5B]"}`}>{c.value}</p>
                      <p className="text-[10px] text-gray-400">{c.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <ResultTabBar active={payResultTab} results={payResults} onChange={setPayResultTab} />
                  <PaymentResultsTable results={payResults} tab={payResultTab} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════ AR RECON ═══════ */}
        {section === "ar" && (
          <div className="p-5 space-y-4">
            {/* Prerequisites check */}
            {(!invDone || !payDone) && (
              <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-amber-700">Complete Reconciliation First</p>
                  <p className="text-xs text-amber-600">AR is calculated from reconciliation results. Please run:</p>
                  <ul className="text-xs text-amber-600 list-disc ml-4 space-y-0.5">
                    {!invDone && <li><button onClick={() => setSection("invoice")} className="underline font-semibold">Invoice Reconciliation</button> — not yet run</li>}
                    {!payDone && <li><button onClick={() => setSection("payment")} className="underline font-semibold">Payment Reconciliation</button> — not yet run</li>}
                  </ul>
                </div>
              </div>
            )}

            {invDone && payDone && (
              <>
                {/* Recon summary */}
                <div className="rounded-xl border border-gray-200 p-4 bg-gray-50">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Period Totals (from Recon)</p>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1">
                      <p className="font-bold text-gray-500">Invoice Recon</p>
                      <div className="flex justify-between"><span className="text-gray-500">ST Invoices</span><span className="font-bold text-[#0F2B5B]">{fmt(stInvTotal)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">QBO Invoices</span><span className="font-bold text-[#0F2B5B]">{fmt(qboInvTotal)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">QBO Credit Memos</span><span className="font-bold text-purple-700">({fmt(qboCmTotal)})</span></div>
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-gray-500">Payment Recon</p>
                      <div className="flex justify-between"><span className="text-gray-500">ST Payments</span><span className="font-bold text-[#0F2B5B]">{fmt(stPayTotal)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">QBO Payments</span><span className="font-bold text-[#0F2B5B]">{fmt(qboPayTotal)}</span></div>
                    </div>
                  </div>
                </div>

                {/* Opening balance file uploads */}
                <div>
                  <p className="text-xs font-bold text-[#0F2B5B] uppercase tracking-wider mb-3">Upload Opening Balance Files (as of period start)</p>
                  <div className="grid grid-cols-2 gap-4">
                    <DropZone label="ST AR Opening Balance" file={stArFile} onFile={onStArFile} inputRef={stArRef} icon={FileText} />
                    <DropZone label="QBO AR Opening Balance" file={qboArFile} onFile={onQboArFile} inputRef={qboArRef} icon={FileSpreadsheet} />
                  </div>
                  {stArBal != null && <p className="text-xs text-emerald-600 mt-2">ST Opening Balance detected: <strong>{fmt(stArBal)}</strong></p>}
                  {qboArBal != null && <p className="text-xs text-emerald-600 mt-1">QBO Opening Balance detected: <strong>{fmt(qboArBal)}</strong></p>}
                </div>

                {/* AR Table */}
                {stArBal != null && qboArBal != null && stAR != null && qboAR != null && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-gray-200 overflow-hidden">
                      <table className="w-full text-xs">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">System</th>
                            <th className="px-4 py-3 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">Opening Balance</th>
                            <th className="px-4 py-3 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">+ Invoices</th>
                            <th className="px-4 py-3 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">− Credit Memos</th>
                            <th className="px-4 py-3 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">− Payments</th>
                            <th className="px-4 py-3 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider">= AR Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          <tr className="hover:bg-gray-50/60">
                            <td className="px-4 py-3 font-bold text-[#0F2B5B]">Service Titan</td>
                            <td className="px-4 py-3 text-right text-gray-700">{fmt(stArBal)}</td>
                            <td className="px-4 py-3 text-right text-emerald-700 font-semibold">+{fmt(stInvTotal)}</td>
                            <td className="px-4 py-3 text-right text-purple-700">—</td>
                            <td className="px-4 py-3 text-right text-red-600 font-semibold">−{fmt(stPayTotal)}</td>
                            <td className="px-4 py-3 text-right font-black text-[#0F2B5B] text-sm">{fmt(stAR)}</td>
                          </tr>
                          <tr className="hover:bg-gray-50/60">
                            <td className="px-4 py-3 font-bold text-[#0F2B5B]">QuickBooks Online</td>
                            <td className="px-4 py-3 text-right text-gray-700">{fmt(qboArBal)}</td>
                            <td className="px-4 py-3 text-right text-emerald-700 font-semibold">+{fmt(qboInvTotal)}</td>
                            <td className="px-4 py-3 text-right text-purple-700 font-semibold">−{fmt(qboCmTotal)}</td>
                            <td className="px-4 py-3 text-right text-red-600 font-semibold">−{fmt(qboPayTotal)}</td>
                            <td className="px-4 py-3 text-right font-black text-[#0F2B5B] text-sm">{fmt(qboAR)}</td>
                          </tr>
                          <tr className={`font-bold ${Math.abs(arVariance!) < 0.01 ? "bg-emerald-50" : "bg-red-50"}`}>
                            <td className="px-4 py-3 text-sm font-black text-[#0F2B5B]">Variance</td>
                            <td className="px-4 py-3"></td>
                            <td className="px-4 py-3"></td>
                            <td className="px-4 py-3"></td>
                            <td className="px-4 py-3"></td>
                            <td className={`px-4 py-3 text-right text-lg font-black ${Math.abs(arVariance!) < 0.01 ? "text-emerald-700" : "text-red-600"}`}>
                              {fmt(Math.abs(arVariance!))}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {Math.abs(arVariance!) < 0.01 ? (
                      <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <p className="text-xs font-semibold text-emerald-700">AR is balanced — ST and QBO agree. ✓</p>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-red-700">AR Variance: {fmt(Math.abs(arVariance!))}</p>
                          <p className="text-xs text-red-600 mt-0.5">
                            Common cause: ST invoice exported to QBO without matching payment, or payment received in ST but invoice not yet in QBO. Flag to client as FYI.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
