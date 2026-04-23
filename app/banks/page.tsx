"use client";

import { Suspense } from "react";
import Shell from "@/components/shell";
import BankStatementsContent from "@/components/bank-statements-content";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import {
  Building2, Save, CheckCircle2, AlertCircle, Loader2,
  TrendingUp, TrendingDown, Minus, CreditCard, ArrowRight, FileText,
} from "lucide-react";

interface Account {
  id: string; accountName: string; accountType: string; stepNumber?: number | null;
  openingBalance?: number | null; statementBalance?: number | null; qboBalance?: number | null;
  statementDate?: string | null; notes: string;
}

const PRESET_ACCOUNTS = [
  { name: "Freedom Chk \u2013 2292",     type: "BANK",        step: 28 },
  { name: "Freedom Sav \u2013 2309",     type: "BANK",        step: 29 },
  { name: "M&T Chk \u2013 8061",         type: "BANK",        step: 30 },
  { name: "M&T Money Market Sweep",      type: "BANK",        step: 31 },
  { name: "Capital One Spark \u2013 2152", type: "CREDIT_CARD", step: 32 },
  { name: "WinSupply \u2013 5555",        type: "CREDIT_CARD", step: 33 },
  { name: "AMEX 1002",                   type: "CREDIT_CARD", step: 34 },
  { name: "M&T CC \u2013 6058",           type: "CREDIT_CARD", step: 35 },
  { name: "Quicksilver \u2013 5998",      type: "CREDIT_CARD", step: 36 },
  { name: "Savor \u2013 3956",            type: "CREDIT_CARD", step: 37 },
  { name: "Shell \u2013 6406",            type: "CREDIT_CARD", step: 38 },
  { name: "HD Commercial \u2013 6664",    type: "CREDIT_CARD", step: 39 },
];

export default function BanksPage() {
  return <Suspense fallback={null}><BanksPageInner /></Suspense>;
}

/* ── helpers ─────────────────────────────────────────────── */
const fmt = (v?: number | null) =>
  v != null ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(v) : "—";

const fmtShort = (v?: number | null) =>
  v != null ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v) : "—";

const fmtDate = (s?: string | null) => {
  if (!s) return "—";
  const d = new Date(s + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const pct = (opening?: number | null, closing?: number | null): string | null => {
  if (opening == null || closing == null || opening === 0) return null;
  return ((closing - opening) / Math.abs(opening) * 100).toFixed(1);
};

function ChangePill({ opening, closing }: { opening?: number | null; closing?: number | null }) {
  const p = pct(opening, closing);
  if (p === null) return null;
  const n = parseFloat(p);
  const up = n > 0;
  const flat = n === 0;
  return (
    <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
      flat ? "bg-gray-100 text-gray-500" : up ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"
    }`}>
      {flat ? <Minus className="w-2.5 h-2.5" /> : up ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
      {up ? "+" : ""}{p}%
    </span>
  );
}

/* ── Draft type ──────────────────────────────────────────── */
interface Draft { open: string; stmt: string; qbo: string; date: string; notes: string; }

/* ══════════════════════════════════════════════════════════ */
function BanksPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const [tracker, setTracker] = useState<{ month: number; year: number } | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pageTab, setPageTab] = useState<"balances" | "statements">("balances");
  const [activeTab, setActiveTab] = useState<"BANK" | "CREDIT_CARD">("BANK");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  const load = useCallback(async () => {
    if (!tid) return;
    const [tRes, aRes] = await Promise.all([fetch(`/api/trackers/${tid}`), fetch(`/api/accounts?trackerId=${tid}`)]);
    const t = await tRes.json(); let a = await aRes.json();
    setTracker({ month: t.month, year: t.year });

    if (a.length === 0) {
      await Promise.all(PRESET_ACCOUNTS.map(p =>
        fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trackerId: tid, accountName: p.name, accountType: p.type, stepNumber: p.step }) })
      ));
      const r2 = await fetch(`/api/accounts?trackerId=${tid}`);
      a = await r2.json();
    }
    setAccounts(a);
    const d: Record<string, Draft> = {};
    a.forEach((ac: Account) => {
      d[ac.id] = {
        open: ac.openingBalance != null ? String(ac.openingBalance) : "",
        stmt: ac.statementBalance != null ? String(ac.statementBalance) : "",
        qbo: ac.qboBalance != null ? String(ac.qboBalance) : "",
        date: ac.statementDate ?? "",
        notes: ac.notes ?? "",
      };
    });
    setDrafts(d);
  }, [tid]);

  useEffect(() => { load(); }, [load]);

  const saveAccount = async (ac: Account) => {
    const d = drafts[ac.id];
    setSavingId(ac.id);
    const payload = {
      openingBalance: d.open === "" ? null : Number(d.open),
      statementBalance: d.stmt === "" ? null : Number(d.stmt),
      qboBalance: d.qbo === "" ? null : Number(d.qbo),
      statementDate: d.date || null,
      notes: d.notes,
    };
    await fetch(`/api/accounts/${ac.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    setAccounts(prev => prev.map(a => a.id === ac.id ? { ...a, ...payload } : a));
    setSavingId(null);
    setSavedId(ac.id);
    setTimeout(() => setSavedId(id => id === ac.id ? null : id), 2000);
  };

  const filteredAccounts = accounts.filter(a => a.accountType === activeTab);

  /* ── totals for the active tab ── */
  const totalOpen  = filteredAccounts.reduce((s, a) => s + (a.openingBalance ?? 0), 0);
  const totalStmt  = filteredAccounts.reduce((s, a) => s + (a.statementBalance ?? 0), 0);
  const totalQBO   = filteredAccounts.reduce((s, a) => s + (a.qboBalance ?? 0), 0);
  const netChange  = totalStmt - totalOpen;
  const qboVariance = Math.abs(totalStmt - totalQBO);
  const hasOpen    = filteredAccounts.some(a => a.openingBalance != null);
  const changePct  = totalOpen !== 0 ? ((netChange / Math.abs(totalOpen)) * 100).toFixed(1) : null;

  const setDraft = (id: string, key: keyof Draft, val: string) =>
    setDrafts(p => ({ ...p, [id]: { ...p[id], [key]: val } }));

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-5">

        {/* ── Page header ── */}
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
              <Building2 className="w-6 h-6 text-[#DB2777]" /> Banks &amp; Credit Cards
            </h1>
            {tracker && (
              <p className="text-sm text-gray-500 mt-0.5">
                {MONTH_NAMES[tracker.month - 1]} {tracker.year}
              </p>
            )}
          </div>
          {/* Page-level tab: Balances vs Statements */}
          <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
            {([
              { id: "balances" as const, label: "Balances", icon: Building2 },
              { id: "statements" as const, label: "Statements", icon: FileText },
            ]).map(t => (
              <button key={t.id} onClick={() => setPageTab(t.id)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  pageTab === t.id ? "bg-white text-[#0F2B5B] shadow-sm" : "text-gray-400 hover:text-[#0F2B5B]"
                }`}>
                <t.icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── STATEMENTS VIEW ── */}
        {pageTab === "statements" && (
          <BankStatementsContent />
        )}

        {/* ── BALANCES VIEW ── */}
        {pageTab === "balances" && <>

        {/* ── Account type tabs ── */}
        <div className="flex gap-2">
          {(["BANK", "CREDIT_CARD"] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === tab
                  ? "bg-[#0F2B5B] text-white shadow-md"
                  : "bg-white border border-gray-200 text-gray-400 hover:text-[#0F2B5B]"
              }`}>
              {tab === "BANK" ? (
                <span className="flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> Bank Accounts</span>
              ) : (
                <span className="flex items-center gap-1.5"><CreditCard className="w-3.5 h-3.5" /> Credit Cards</span>
              )}
            </button>
          ))}
        </div>

        {/* ── Summary strip ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {
              label: "Opening Balance",
              value: hasOpen ? fmtShort(totalOpen) : "—",
              sub: "Period start",
              color: "text-gray-700",
              bg: "bg-white",
            },
            {
              label: "Closing Balance",
              value: fmtShort(totalStmt),
              sub: "Statement",
              color: "text-[#0F2B5B]",
              bg: "bg-white",
              extra: hasOpen ? changePct : null,
              changeVal: netChange,
            },
            {
              label: "QBO Balance",
              value: fmtShort(totalQBO),
              sub: "QuickBooks",
              color: "text-[#0F2B5B]",
              bg: "bg-white",
            },
            {
              label: "Stmt vs QBO Variance",
              value: fmtShort(qboVariance),
              sub: qboVariance < 0.01 ? "Balanced ✓" : "Unreconciled",
              color: qboVariance < 0.01 ? "text-emerald-600" : "text-red-600",
              bg: qboVariance < 0.01 ? "bg-emerald-50" : "bg-red-50",
            },
          ].map(card => (
            <div key={card.label} className={`${card.bg} rounded-2xl border border-gray-200 shadow-sm p-4`}>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{card.label}</p>
              <p className={`text-xl font-black mt-1 ${card.color}`}>{card.value}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <p className="text-[11px] text-gray-400">{card.sub}</p>
                {card.extra != null && (
                  <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    parseFloat(card.extra) > 0 ? "bg-emerald-100 text-emerald-700" : parseFloat(card.extra) < 0 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-500"
                  }`}>
                    {parseFloat(card.extra) > 0 ? <TrendingUp className="w-2.5 h-2.5" /> : parseFloat(card.extra) < 0 ? <TrendingDown className="w-2.5 h-2.5" /> : <Minus className="w-2.5 h-2.5" />}
                    {parseFloat(card.extra) > 0 ? "+" : ""}{card.extra}%
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* ── Account cards ── */}
        <div className="space-y-3">
          {filteredAccounts.map(ac => {
            const d = drafts[ac.id] ?? { open: "", stmt: "", qbo: "", date: "", notes: "" };
            const openNum = ac.openingBalance;
            const stmtNum = ac.statementBalance;
            const qboNum  = ac.qboBalance;
            const diff = stmtNum != null && qboNum != null ? Math.abs(stmtNum - qboNum) : null;
            const matched = diff !== null && diff < 0.01;
            const isSaving = savingId === ac.id;
            const isSaved  = savedId === ac.id;

            return (
              <div key={ac.id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
                matched ? "border-emerald-200" : diff != null ? "border-red-200" : "border-gray-200"
              }`}>
                {/* Card header */}
                <div className={`px-5 py-3 flex items-center justify-between ${
                  matched ? "bg-emerald-50/60" : diff != null ? "bg-red-50/40" : "bg-gray-50/50"
                }`}>
                  <div className="flex items-center gap-2.5">
                    {matched
                      ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      : diff != null
                      ? <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      : <div className="w-4 h-4 rounded-full border-2 border-gray-300 shrink-0" />}
                    <span className="text-sm font-bold text-[#0F2B5B]">{ac.accountName}</span>
                    {matched && <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">Matched</span>}
                    {diff != null && !matched && <span className="text-[10px] font-semibold text-red-500 bg-red-100 px-2 py-0.5 rounded-full">Diff {fmt(diff)}</span>}
                    <ChangePill opening={openNum} closing={stmtNum} />
                  </div>
                  <button onClick={() => saveAccount(ac)} disabled={isSaving}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      isSaved ? "bg-emerald-500 text-white" : "bg-[#0F2B5B] text-white hover:bg-[#1A3F7A]"
                    } disabled:opacity-60`}>
                    {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : isSaved ? <CheckCircle2 className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                    {isSaving ? "Saving…" : isSaved ? "Saved!" : "Save"}
                  </button>
                </div>

                {/* Balance flow */}
                {(openNum != null || stmtNum != null) && (
                  <div className="px-5 py-3 flex items-center gap-3 border-b border-gray-100 bg-white">
                    <div className="text-center">
                      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Opening</p>
                      <p className="text-base font-black text-gray-600">{fmt(openNum)}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-gray-300 shrink-0" />
                    <div className="text-center">
                      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Closing (Stmt)</p>
                      <p className="text-base font-black text-[#0F2B5B]">{fmt(stmtNum)}</p>
                    </div>
                    {openNum != null && stmtNum != null && (
                      <>
                        <div className={`text-center ml-1 px-3 py-1.5 rounded-xl ${stmtNum >= openNum ? "bg-emerald-50" : "bg-red-50"}`}>
                          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Change</p>
                          <p className={`text-sm font-black ${stmtNum >= openNum ? "text-emerald-600" : "text-red-600"}`}>
                            {stmtNum >= openNum ? "+" : ""}{fmt(stmtNum - openNum)}
                          </p>
                        </div>
                        <ChangePill opening={openNum} closing={stmtNum} />
                      </>
                    )}
                    <div className="ml-auto text-right">
                      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">QBO Balance</p>
                      <p className={`text-base font-black ${matched ? "text-emerald-600" : diff != null ? "text-red-500" : "text-gray-500"}`}>{fmt(qboNum)}</p>
                    </div>
                    {ac.statementDate && (
                      <div className="text-right ml-3">
                        <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Stmt Date</p>
                        <p className="text-xs font-semibold text-gray-600">{fmtDate(ac.statementDate)}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Input fields */}
                <div className="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Opening Balance</label>
                    <input type="number" placeholder="$0.00" value={d.open}
                      onChange={e => setDraft(ac.id, "open", e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Statement Balance</label>
                    <input type="number" placeholder="$0.00" value={d.stmt}
                      onChange={e => setDraft(ac.id, "stmt", e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mb-1">QBO Balance</label>
                    <input type="number" placeholder="$0.00" value={d.qbo}
                      onChange={e => setDraft(ac.id, "qbo", e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Statement Date</label>
                    <input type="date" value={d.date}
                      onChange={e => setDraft(ac.id, "date", e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        </>}

      </div>
    </Shell>
  );
}
