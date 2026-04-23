"use client";

/**
 * PaymentsContent — reads the payment files already uploaded on the Reconciliation page.
 * No re-upload needed. Month/year from URL params filters totals and the payment list.
 * Duplicate payment IDs in either raw file are flagged as errors.
 */

import { useMemo, useState } from "react";
import { GitMerge, AlertTriangle, FileText, Search } from "lucide-react";
import { parseAmount, parseDate } from "@/lib/recon";
import { useReconContext } from "@/lib/recon-context";
import type { StPayCols, QboPayCols, FileData } from "@/lib/recon-context";

// ── Helpers ──────────────────────────────────────────────────────────────────

const fmt     = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(v);
const fmtDate = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function buildStRows(data: FileData, c: StPayCols) {
  return data.rows.map(r => ({
    paymentId: String(r[c.paymentId??""]??"").trim(),
    customer:  String(r[c.customer??""]??"").trim(),
    amount:    parseAmount(r[c.amount??""]),
    date:      parseDate(r[c.date??""]),
  })).filter(r => r.paymentId || r.amount > 0);
}

function buildQboRows(data: FileData, c: QboPayCols) {
  return data.rows
    .filter(r => { const t = String(r[c.type??""]??"").toLowerCase(); return !c.type || !t || t.includes("payment"); })
    .map(r => {
      const rawNum = String(r[c.num??""]??"").trim();
      const memo   = String(r[c.memo??""]??"").trim();
      const memoId = memo.match(/Id:(\d+)/i)?.[1] ?? "";
      return {
        effectiveId: memoId || rawNum.replace(/^-/, ""),
        customer: String(r[c.customer??""]??"").trim(),
        amount:   parseAmount(r[c.amount??""]),
        date:     parseDate(r[c.date??""]),
        memo,
      };
    }).filter(r => r.effectiveId || r.amount > 0);
}

function getMonthYear(date: string) {
  const d = new Date(date);
  return isNaN(d.getTime()) ? null : { m: d.getMonth() + 1, y: d.getFullYear() };
}

function filterPeriod<T extends { date: string }>(rows: T[], month: number, year: number) {
  if (!month || !year) return rows;
  return rows.filter(r => { const my = getMonthYear(r.date); return my?.m === month && my?.y === year; });
}

function findDuplicates(ids: string[]): Set<string> {
  const count = new Map<string, number>();
  for (const n of ids) if (n) count.set(n, (count.get(n) ?? 0) + 1);
  return new Set([...count.entries()].filter(([, v]) => v > 1).map(([k]) => k));
}

// ── Sub-components ────────────────────────────────────────────────────────────

function KpiCard({ label, value, count, sub, color }: { label: string; value: string; count?: number; sub?: string; color: string }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 text-center">
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{label}</p>
      <p className={`text-2xl font-black mt-1 ${color}`}>{value}</p>
      {count !== undefined && <p className="text-[11px] text-gray-400 mt-0.5">{count} payment{count !== 1 ? "s" : ""}</p>}
      {sub && <p className={`text-[11px] mt-0.5 font-semibold ${color}`}>{sub}</p>}
    </div>
  );
}

function PaymentTable({ rows, dupIds, label }: {
  rows: { id: string; customer: string; amount: number; date: string }[];
  dupIds: Set<string>;
  label: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = query.trim()
    ? rows.filter(r => {
        const q = query.trim().toLowerCase();
        return r.id.toLowerCase().includes(q) ||
               fmt(r.amount).toLowerCase().includes(q) ||
               String(r.amount).includes(q);
      })
    : rows;

  return (
    <div>
      <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-2 bg-gray-50/50">
        <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={`Search ${label} by ID or amount…`}
          className="flex-1 text-xs bg-transparent outline-none text-[#0F2B5B] placeholder:text-gray-400"
        />
        {query && <button onClick={() => setQuery("")} className="text-[10px] text-gray-400 hover:text-gray-600">✕</button>}
        <span className="text-[10px] text-gray-400">{filtered.length} row{filtered.length !== 1 ? "s" : ""}</span>
      </div>
      {filtered.length === 0 ? (
        <div className="py-12 text-center text-gray-400 text-sm">{query ? "No results match your search." : "No payments for this period."}</div>
      ) : (
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>{["Payment ID","Customer","Amount","Date"].map(h => (
                <th key={h} className="px-4 py-2.5 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((r, i) => {
                const isDup = dupIds.has(r.id);
                return (
                  <tr key={i} className={isDup ? "bg-red-50" : "hover:bg-gray-50/60"}>
                    <td className={`px-4 py-2 font-mono font-semibold ${isDup ? "text-red-700" : "text-[#0F2B5B]"}`}>
                      {r.id || "—"}
                      {isDup && <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-200 text-red-700">DUP</span>}
                    </td>
                    <td className="px-4 py-2 text-gray-700">{r.customer || "—"}</td>
                    <td className="px-4 py-2 font-bold text-[#0F2B5B]">{fmt(r.amount)}</td>
                    <td className="px-4 py-2 text-gray-500 whitespace-nowrap">{r.date ? fmtDate(r.date) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FileBadge({ name, color, label }: { name: string; color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border" style={{ borderColor: color + "40", color, background: color + "10" }}>
      <FileText className="w-3 h-3" />
      <span className="font-bold">{label}:</span>
      <span className="font-normal text-gray-600 max-w-[140px] truncate">{name}</span>
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function PaymentsContent({ month, year }: { month: number; year: number }) {
  const {
    stPayFileName, stPayData, stPayCols,
    qboPayFileName, qboPayData, qboPayCols,
  } = useReconContext();
  const reconHref = "/reconciliation";

  const [listTab, setListTab] = useState<"st"|"qbo">("st");

  const allStRows  = useMemo(() => stPayData  ? buildStRows(stPayData, stPayCols)   : [], [stPayData, stPayCols]);
  const allQboRows = useMemo(() => qboPayData ? buildQboRows(qboPayData, qboPayCols) : [], [qboPayData, qboPayCols]);

  const stRows  = useMemo(() => filterPeriod(allStRows, month, year),  [allStRows, month, year]);
  const qboRows = useMemo(() => filterPeriod(allQboRows, month, year), [allQboRows, month, year]);

  const stTotal  = useMemo(() => stRows.reduce((s, r) => s + r.amount, 0),  [stRows]);
  const qboTotal = useMemo(() => qboRows.reduce((s, r) => s + r.amount, 0), [qboRows]);
  const variance = stTotal - qboTotal;
  const balanced = Math.abs(variance) < 0.01;

  const stDups  = useMemo(() => findDuplicates(allStRows.map(r => r.paymentId)),  [allStRows]);
  const qboDups = useMemo(() => findDuplicates(allQboRows.map(r => r.effectiveId)), [allQboRows]);

  const availableMonths = useMemo(() => {
    const set = new Map<string, { m: number; y: number }>();
    for (const r of [...allStRows, ...allQboRows]) {
      const my = getMonthYear(r.date);
      if (my) set.set(`${my.y}-${my.m}`, my);
    }
    return [...set.values()].sort((a, b) => a.y !== b.y ? a.y - b.y : a.m - b.m);
  }, [allStRows, allQboRows]);

  const hasData = !!(stPayData || qboPayData);
  const periodLabel = month && year ? `${MONTH_NAMES[month - 1]} ${year}` : "All periods";

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-gray-400">
        <FileText className="w-12 h-12 text-gray-200" />
        <div className="text-center space-y-1">
          <p className="text-sm font-semibold text-gray-600">No payment files loaded yet.</p>
          <p className="text-xs">Upload the ST Payment file and QBO Payment file on the Reconciliation page — the data will appear here automatically.</p>
        </div>
        <a
          href={reconHref}
          className="flex items-center gap-2 px-5 py-2.5 bg-[#0F2B5B] text-white text-sm font-semibold rounded-xl hover:bg-[#1A3F7A] transition-colors"
        >
          <GitMerge className="w-4 h-4" /> Go to Reconciliation
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* ── Loaded files badge ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Files loaded:</span>
        {stPayFileName  && <FileBadge name={stPayFileName}  color="#0F2B5B" label="ST Payment" />}
        {qboPayFileName && <FileBadge name={qboPayFileName} color="#2BBCC4" label="QBO Payment" />}
        <a
          href={reconHref}
          className="ml-auto text-[11px] font-semibold text-[#2BBCC4] hover:underline flex items-center gap-1"
        >
          <GitMerge className="w-3 h-3" /> Change files
        </a>
      </div>

      {/* ── Available months ────────────────────────────────────────────────── */}
      {availableMonths.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Months in files:</span>
          {availableMonths.map(my => {
            const active = my.m === month && my.y === year;
            return (
              <span key={`${my.y}-${my.m}`} className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${active ? "bg-[#0F2B5B] text-white" : "bg-gray-100 text-gray-600"}`}>
                {MONTH_NAMES[my.m - 1].slice(0, 3)} {my.y}
              </span>
            );
          })}
          {!month && <span className="text-[11px] text-amber-600 font-semibold ml-1">← select a month in the header to filter</span>}
        </div>
      )}

      {/* ── KPI Cards ───────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4">
        <KpiCard label="ST Payment Total"  value={fmt(stTotal)}  count={stRows.length}  color="text-[#0F2B5B]" />
        <KpiCard label="QBO Payment Total" value={fmt(qboTotal)} count={qboRows.length} color="text-[#2BBCC4]" />
        <KpiCard
          label="Variance"
          value={fmt(Math.abs(variance))}
          color={balanced ? "text-emerald-600" : "text-red-600"}
          sub={balanced ? "✓ Balanced" : `${variance > 0 ? "ST higher" : "QBO higher"}`}
        />
      </div>

      {/* ── Duplicate Warnings ──────────────────────────────────────────────── */}
      {(stDups.size > 0 || qboDups.size > 0) && (
        <div className="space-y-2">
          {stDups.size > 0 && (
            <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="text-xs text-red-700 space-y-0.5">
                <p className="font-bold">Duplicate payment IDs in ST file ({stDups.size}):</p>
                <p className="font-mono">{[...stDups].join(" · ")}</p>
              </div>
            </div>
          )}
          {qboDups.size > 0 && (
            <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="text-xs text-red-700 space-y-0.5">
                <p className="font-bold">Duplicate payment IDs in QBO file ({qboDups.size}):</p>
                <p className="font-mono">{[...qboDups].join(" · ")}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Payment List ────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex border-b border-gray-100">
          {([
            ["st",  `ST Payments (${stRows.length})`],
            ["qbo", `QBO Payments (${qboRows.length})`],
          ] as const).map(([id, label]) => (
            <button key={id} onClick={() => setListTab(id as "st"|"qbo")}
              className={`px-5 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${listTab === id ? "border-b-2 border-[#2BBCC4] text-[#0F2B5B]" : "text-gray-400 hover:text-[#0F2B5B]"}`}>
              {label}
            </button>
          ))}
          <div className="flex-1" />
          <span className="self-center pr-4 text-[11px] text-gray-400">{periodLabel}</span>
        </div>

        {listTab === "st" && (
          <PaymentTable
            rows={stRows.map(r => ({ id: r.paymentId, customer: r.customer, amount: r.amount, date: r.date }))}
            dupIds={stDups}
            label="ST"
          />
        )}
        {listTab === "qbo" && (
          <PaymentTable
            rows={qboRows.map(r => ({ id: r.effectiveId, customer: r.customer, amount: r.amount, date: r.date }))}
            dupIds={qboDups}
            label="QBO"
          />
        )}
      </div>
    </div>
  );
}
