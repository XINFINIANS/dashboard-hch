"use client";

import Shell from "@/components/shell";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES, SECTION_ORDER, PATHWAY_STEPS } from "@/lib/pathway-steps";
import {
  CheckCircle2, Clock, Circle, TrendingUp, TrendingDown,
  DollarSign, AlertCircle, BarChart2, ArrowUpRight, ArrowDownRight,
} from "lucide-react";
import Link from "next/link";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";

interface Step { id: string; section: string; status: "PENDING" | "IN_PROGRESS" | "COMPLETED"; }
interface Tracker { id: string; month: number; year: number; preparedBy: string; steps: Step[]; }
interface Financials {
  revenue?: number; netIncome?: number; arBalance?: number; apBalance?: number;
  invoicesInST?: number; invoicesInQBO?: number;
  paymentsInST?: number; paymentsInQBO?: number;
  undepositedFunds?: number; uncategorizedIncome?: number;
}
interface HistoricalFin { month: number; year: number; revenue?: number; netIncome?: number; arBalance?: number; }

const SECTION_COLORS: Record<string, string> = {
  "Invoice Reconciliation": "#0F2B5B",
  "Payment Reconciliation": "#1A4080",
  "AR Reconciliation": "#2BBCC4",
  "Bank Deposits Workings": "#1A8A9E",
  "Loan Journal Entries": "#7C3AED",
  "Bank & Credit Card Feed Matching": "#DB2777",
  "Transaction Categorization": "#D97706",
  "Balance Reconciliation – Banks, CC & Loans": "#16A34A",
  "P&L and Balance Sheet Analysis": "#DC2626",
  "Client Communication": "#2563EB",
  "Final Reporting": "#0F2B5B",
};

const PIE_COLORS = { COMPLETED: "#10B981", IN_PROGRESS: "#F59E0B", PENDING: "#E5E7EB" };

function fmt(v?: number | null) {
  if (v == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}
function fmtShort(v?: number | null) {
  if (v == null) return "—";
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return fmt(v);
}

export default function OverviewPage() {
  return <Suspense fallback={null}><OverviewPageInner /></Suspense>;
}

function OverviewPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const [tracker, setTracker] = useState<Tracker | null>(null);
  const [financials, setFinancials] = useState<Financials>({});
  const [historical, setHistorical] = useState<HistoricalFin[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    if (!tid) return;
    setLoading(true);
    setLoadError(false);
    try {
      // Fetch tracker first — required. Financials are optional.
      const tRes = await fetch(`/api/trackers/${tid}`);
      if (!tRes.ok) { setLoadError(true); return; }
      const t = await tRes.json();
      setTracker(t);

      // Fetch financials in parallel — failures are non-blocking
      const [fRes, hRes] = await Promise.all([
        fetch(`/api/financials/${tid}`).catch(() => null),
        fetch(`/api/financials`).catch(() => null),
      ]);
      if (fRes?.ok) {
        const f = await fRes.json().catch(() => null);
        setFinancials(f ?? {});
      }
      if (hRes?.ok) {
        const h = await hRes.json().catch(() => []);
        setHistorical(Array.isArray(h) ? h.slice(-6) : []);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [tid]);

  useEffect(() => { load(); }, [load]);

  if (!tid) return (
    <Shell>
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-gray-400">
        <BarChart2 className="w-10 h-10 text-gray-200" />
        <p className="text-sm">Select a month from the top to get started.</p>
      </div>
    </Shell>
  );

  if (loading) return (
    <Shell>
      <div className="max-w-7xl mx-auto space-y-4">
        {[1,2,3].map(i => (
          <div key={i} className="bg-white rounded-2xl border border-gray-200 h-32 animate-pulse" />
        ))}
      </div>
    </Shell>
  );

  if (loadError || !tracker) return (
    <Shell>
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <AlertCircle className="w-10 h-10 text-amber-400" />
        <p className="text-sm text-gray-500">Could not load tracker data.</p>
        <button onClick={load} className="text-xs font-semibold text-[#2BBCC4] hover:underline">Retry</button>
      </div>
    </Shell>
  );

  const steps = tracker.steps;
  const total = steps.length;
  const completed = steps.filter(s => s.status === "COMPLETED").length;
  const inProgress = steps.filter(s => s.status === "IN_PROGRESS").length;
  const pending = total - completed - inProgress;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Section progress
  const sectionData = SECTION_ORDER.map(sec => {
    const secSteps = steps.filter(s => s.section === sec);
    const done = secSteps.filter(s => s.status === "COMPLETED").length;
    const inp = secSteps.filter(s => s.status === "IN_PROGRESS").length;
    return { name: sec.length > 28 ? sec.slice(0, 28) + "…" : sec, fullName: sec, total: secSteps.length, done, inp, pct: secSteps.length ? Math.round((done / secSteps.length) * 100) : 0 };
  });

  const pieData = [
    { name: "Completed", value: completed, color: PIE_COLORS.COMPLETED },
    { name: "In Progress", value: inProgress, color: PIE_COLORS.IN_PROGRESS },
    { name: "Pending", value: pending, color: PIE_COLORS.PENDING },
  ].filter(d => d.value > 0);

  const trendData = historical.map(h => ({
    label: `${MONTH_NAMES[h.month - 1].slice(0, 3)} ${h.year}`,
    revenue: h.revenue ?? 0,
    netIncome: h.netIncome ?? 0,
    arBalance: h.arBalance ?? 0,
  }));

  const navLinks: Record<string, string> = {
    "Invoice Reconciliation": "/invoices",
    "Payment Reconciliation": "/payments",
    "AR Reconciliation": "/receivables",
    "Bank Deposits Workings": "/banks",
    "Loan Journal Entries": "/loans",
    "Bank & Credit Card Feed Matching": "/banks",
    "Transaction Categorization": "/banks",
    "Balance Reconciliation – Banks, CC & Loans": "/banks",
    "P&L and Balance Sheet Analysis": "/reporting",
    "Client Communication": "/reporting",
    "Final Reporting": "/reporting",
  };

  const qs = `?tid=${tid}&month=${tracker.month}&year=${tracker.year}`;

  return (
    <Shell>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Page header */}
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B]">
            {MONTH_NAMES[tracker.month - 1]} {tracker.year} — Overview
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Monthly close dashboard · Hampden County HVAC
            {tracker.preparedBy && <span className="ml-2 text-gray-400">· Prepared by {tracker.preparedBy}</span>}
          </p>
        </div>

        {/* ── Row 1: KPI Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Completion */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Close Progress</span>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-lg ${pct === 100 ? "bg-emerald-100 text-emerald-600" : pct > 50 ? "bg-blue-100 text-blue-600" : "bg-amber-100 text-amber-600"}`}>
                {pct === 100 ? "Complete" : pct > 50 ? "On Track" : "In Progress"}
              </span>
            </div>
            <p className="text-3xl font-black text-[#0F2B5B]">{pct}%</p>
            <p className="text-xs text-gray-400 mt-1">{completed} of {total} steps done</p>
            <div className="mt-3 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: pct === 100 ? "#10B981" : "linear-gradient(90deg,#0F2B5B,#2BBCC4)" }} />
            </div>
          </div>

          {/* Revenue */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Revenue</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                <DollarSign className="w-4 h-4 text-blue-500" />
              </div>
            </div>
            <p className="text-2xl font-black text-[#0F2B5B]">{fmtShort(financials?.revenue)}</p>
            <p className="text-xs text-gray-400 mt-1">This month</p>
          </div>

          {/* Net Income */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Net Income</span>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${(financials?.netIncome ?? 0) >= 0 ? "bg-emerald-50" : "bg-red-50"}`}>
                {(financials?.netIncome ?? 0) >= 0
                  ? <TrendingUp className="w-4 h-4 text-emerald-500" />
                  : <TrendingDown className="w-4 h-4 text-red-500" />}
              </div>
            </div>
            <p className={`text-2xl font-black ${(financials?.netIncome ?? 0) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
              {fmtShort(financials?.netIncome)}
            </p>
            <p className="text-xs text-gray-400 mt-1">P&L bottom line</p>
          </div>

          {/* Steps remaining */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Remaining</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
                <AlertCircle className="w-4 h-4 text-amber-500" />
              </div>
            </div>
            <p className="text-3xl font-black text-[#0F2B5B]">{pending + inProgress}</p>
            <div className="flex gap-3 mt-1">
              <span className="text-xs text-amber-500">{inProgress} in progress</span>
              <span className="text-xs text-gray-400">{pending} pending</span>
            </div>
          </div>
        </div>

        {/* ── Row 2: AR/AP + Completion Donut ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* AR */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Accounts Receivable</p>
                <p className="text-2xl font-black text-[#0F2B5B] mt-1">{fmtShort(financials?.arBalance)}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#2BBCC4]/10 flex items-center justify-center">
                <ArrowUpRight className="w-5 h-5 text-[#2BBCC4]" />
              </div>
            </div>
            <Link href={`/receivables${qs}`} className="text-xs font-semibold text-[#2BBCC4] hover:underline">
              View AR detail →
            </Link>
          </div>

          {/* AP */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Accounts Payable</p>
                <p className="text-2xl font-black text-[#0F2B5B] mt-1">{fmtShort(financials?.apBalance)}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center">
                <ArrowDownRight className="w-5 h-5 text-purple-500" />
              </div>
            </div>
            <Link href={`/payables${qs}`} className="text-xs font-semibold text-[#2BBCC4] hover:underline">
              View AP detail →
            </Link>
          </div>

          {/* Completion donut */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Step Status</p>
            <ResponsiveContainer width="100%" height={140}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={60} dataKey="value" strokeWidth={2}>
                  {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Legend iconType="circle" iconSize={8} formatter={(v) => <span className="text-[11px] text-gray-600">{v}</span>} />
                <Tooltip formatter={(v) => [v, ""]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ── Row 3: Section progress + Revenue trend ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Section progress bars */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">Section Progress</p>
            <div className="space-y-2.5">
              {sectionData.map(s => (
                <div key={s.name}>
                  <div className="flex items-center justify-between mb-1">
                    <Link href={`${navLinks[s.fullName] ?? "/tracker"}${qs}`} className="text-[11px] font-medium text-gray-600 hover:text-[#0F2B5B] truncate max-w-[200px]">
                      {s.name}
                    </Link>
                    <span className="text-[11px] font-semibold text-gray-500 ml-2 shrink-0">{s.done}/{s.total}</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${s.pct}%`, background: s.pct === 100 ? "#10B981" : SECTION_COLORS[s.fullName] }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Revenue trend */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">Revenue & Net Income Trend</p>
            {trendData.length < 2 ? (
              <div className="flex items-center justify-center h-48 text-gray-300 text-sm">
                Add financial data across months to see trends
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={trendData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F2B5B" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#0F2B5B" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="niGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2BBCC4" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#2BBCC4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} />
                  <Tooltip formatter={(v) => [fmt(Number(v)), ""]} />
                  <Area type="monotone" dataKey="revenue" stroke="#0F2B5B" strokeWidth={2} fill="url(#revGrad)" name="Revenue" />
                  <Area type="monotone" dataKey="netIncome" stroke="#2BBCC4" strokeWidth={2} fill="url(#niGrad)" name="Net Income" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* ── Row 4: AR trend + Quick nav cards ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* AR trend */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">AR Balance Trend</p>
            {trendData.length < 2 ? (
              <div className="flex items-center justify-center h-48 text-gray-300 text-sm">
                Enter AR balances across months to see trend
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={trendData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} />
                  <Tooltip formatter={(v) => [fmt(Number(v)), "AR Balance"]} />
                  <Bar dataKey="arBalance" fill="#2BBCC4" radius={[4, 4, 0, 0]} name="AR Balance" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Quick nav section cards */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">Quick Navigation</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Invoices",   href: "/invoices",    desc: "Steps 1–4",    color: "#0F2B5B" },
                { label: "Payments",   href: "/payments",    desc: "Steps 5–8",    color: "#1A4080" },
                { label: "Receivables",href: "/receivables", desc: "Steps 9–11",   color: "#2BBCC4" },
                { label: "Payables",   href: "/payables",    desc: "Steps 44–46",  color: "#7C3AED" },
                { label: "Banks & CCs",href: "/banks",       desc: "Steps 28–43",  color: "#DB2777" },
                { label: "Loans",      href: "/loans",       desc: "Steps 15–27",  color: "#D97706" },
                { label: "Reporting",  href: "/reporting",   desc: "Steps 57–59",  color: "#16A34A" },
                { label: "Tracker",    href: "/tracker",     desc: "All 59 steps", color: "#374151" },
              ].map(card => {
                const secSteps = steps.filter(s => {
                  if (card.href === "/invoices") return s.section === "Invoice Reconciliation";
                  if (card.href === "/payments") return s.section === "Payment Reconciliation";
                  if (card.href === "/receivables") return s.section === "AR Reconciliation";
                  if (card.href === "/banks") return ["Bank Deposits Workings","Bank & Credit Card Feed Matching","Transaction Categorization","Balance Reconciliation – Banks, CC & Loans"].includes(s.section);
                  if (card.href === "/loans") return s.section === "Loan Journal Entries";
                  if (card.href === "/payables") return s.section === "Balance Reconciliation – Banks, CC & Loans";
                  if (card.href === "/reporting") return ["P&L and Balance Sheet Analysis","Client Communication","Final Reporting"].includes(s.section);
                  return true;
                });
                const sDone = secSteps.filter(s => s.status === "COMPLETED").length;
                const sPct = secSteps.length ? Math.round((sDone / secSteps.length) * 100) : 0;
                return (
                  <Link key={card.href} href={`${card.href}${qs}`}
                    className="flex flex-col p-3 rounded-xl border border-gray-200 hover:border-gray-300 hover:shadow-sm transition-all group"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[12px] font-bold text-[#0F2B5B] group-hover:text-[#2BBCC4] transition-colors">{card.label}</span>
                      <span className="text-[10px] font-semibold text-gray-400">{sPct}%</span>
                    </div>
                    <span className="text-[10px] text-gray-400">{card.desc}</span>
                    <div className="mt-2 h-1 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${sPct}%`, background: card.color }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Alerts row ── */}
        {(financials?.undepositedFunds || financials?.uncategorizedIncome) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {financials?.undepositedFunds != null && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-amber-800">Undeposited Funds</p>
                  <p className="text-sm text-amber-700">{fmt(financials.undepositedFunds)} pending assignment</p>
                </div>
              </div>
            )}
            {financials?.uncategorizedIncome != null && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-red-800">Uncategorized Income</p>
                  <p className="text-sm text-red-700">{fmt(financials.uncategorizedIncome)} needs review</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Shell>
  );
}
