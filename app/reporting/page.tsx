"use client";

import Shell from "@/components/shell";
import SectionSteps from "@/components/section-steps";
import KpiInput from "@/components/kpi-input";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import { BarChart2, TrendingUp, TrendingDown, DollarSign, CheckCircle2 } from "lucide-react";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
interface Step { id: string; stepNumber: number; section: string; description: string; status: Status; completedBy: string; remarks: string; }
interface Financials {
  revenue?: number | null; costOfGoods?: number | null; grossProfit?: number | null;
  operatingExpenses?: number | null; netIncome?: number | null;
  totalAssets?: number | null; totalLiabilities?: number | null; totalEquity?: number | null;
  arBalance?: number | null; apBalance?: number | null;
}

const REPORT_SECTIONS = ["P&L and Balance Sheet Analysis", "Client Communication", "Final Reporting"];

function fmt(v?: number | null) {
  if (v == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}

export default function ReportingPage() {
  return <Suspense fallback={null}><ReportingPageInner /></Suspense>;
}

function ReportingPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const [steps, setSteps] = useState<Step[]>([]);
  const [tracker, setTracker] = useState<{ month: number; year: number; preparedBy: string } | null>(null);
  const [financials, setFinancials] = useState<Financials>({});

  const load = useCallback(async () => {
    if (!tid) return;
    const [tRes, fRes] = await Promise.all([fetch(`/api/trackers/${tid}`), fetch(`/api/financials/${tid}`)]);
    const t = await tRes.json(); const f = await fRes.json();
    setTracker({ month: t.month, year: t.year, preparedBy: t.preparedBy });
    setSteps(t.steps.filter((s: Step) => REPORT_SECTIONS.includes(s.section)));
    setFinancials(f ?? {});
  }, [tid]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (id: string, status: Status) => {
    setSteps(s => s.map(x => x.id === id ? { ...x, status } : x));
    await fetch(`/api/steps/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
  };
  const saveDetails = async (id: string, data: { completedBy: string; remarks: string }) => {
    setSteps(s => s.map(x => x.id === id ? { ...x, ...data } : x));
    await fetch(`/api/steps/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  };
  const saveFinancials = async (data: Record<string, number | null>) => {
    setFinancials(f => ({ ...f, ...data }));
    await fetch(`/api/financials/${tid}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  };

  const completed = steps.filter(s => s.status === "COMPLETED").length;
  const margin = financials.revenue && financials.revenue > 0 && financials.netIncome != null
    ? ((financials.netIncome / financials.revenue) * 100).toFixed(1) : null;
  const grossMargin = financials.revenue && financials.revenue > 0 && financials.grossProfit != null
    ? ((financials.grossProfit / financials.revenue) * 100).toFixed(1) : null;

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <BarChart2 className="w-6 h-6 text-emerald-500" /> Reporting
          </h1>
          {tracker && <p className="text-sm text-gray-500 mt-0.5">{MONTH_NAMES[tracker.month - 1]} {tracker.year} · {completed}/{steps.length} steps complete{tracker.preparedBy && ` · ${tracker.preparedBy}`}</p>}
        </div>

        {/* P&L Summary */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-[#2BBCC4]" />
            <p className="text-sm font-bold text-[#0F2B5B]">P&L Summary</p>
            {tracker && <span className="text-xs text-gray-400 ml-1">— {MONTH_NAMES[tracker.month - 1]} {tracker.year}</span>}
          </div>
          <div className="p-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
              {[
                { label: "Revenue", value: financials.revenue, icon: TrendingUp, color: "text-[#0F2B5B]", bg: "bg-blue-50" },
                { label: "Cost of Goods", value: financials.costOfGoods, icon: TrendingDown, color: "text-red-500", bg: "bg-red-50" },
                { label: "Gross Profit", value: financials.grossProfit, icon: TrendingUp, color: "text-[#2BBCC4]", bg: "bg-cyan-50" },
                { label: "Operating Exp.", value: financials.operatingExpenses, icon: TrendingDown, color: "text-amber-500", bg: "bg-amber-50" },
                { label: "Net Income", value: financials.netIncome, icon: financials.netIncome != null && financials.netIncome >= 0 ? TrendingUp : TrendingDown, color: (financials.netIncome ?? 0) >= 0 ? "text-emerald-600" : "text-red-600", bg: (financials.netIncome ?? 0) >= 0 ? "bg-emerald-50" : "bg-red-50" },
              ].map(k => {
                const Icon = k.icon;
                return (
                  <div key={k.label} className="text-center">
                    <div className={`w-8 h-8 rounded-xl ${k.bg} flex items-center justify-center mx-auto mb-2`}>
                      <Icon className={`w-4 h-4 ${k.color}`} />
                    </div>
                    <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                    <p className={`text-lg font-black mt-0.5 ${k.color}`}>{fmt(k.value)}</p>
                  </div>
                );
              })}
            </div>

            {(grossMargin || margin) && (
              <div className="flex gap-4 p-3 bg-gray-50 rounded-xl text-center">
                {grossMargin && <div className="flex-1"><p className="text-[10px] text-gray-400 font-semibold uppercase">Gross Margin</p><p className="text-lg font-black text-[#2BBCC4]">{grossMargin}%</p></div>}
                {margin && <div className="flex-1"><p className="text-[10px] text-gray-400 font-semibold uppercase">Net Margin</p><p className={`text-lg font-black ${Number(margin) >= 0 ? "text-emerald-600" : "text-red-600"}`}>{margin}%</p></div>}
              </div>
            )}

            <div className="mt-4">
              <KpiInput
                fields={[
                  { key: "revenue", label: "Revenue", prefix: "$" },
                  { key: "costOfGoods", label: "Cost of Goods Sold", prefix: "$" },
                  { key: "grossProfit", label: "Gross Profit", prefix: "$" },
                  { key: "operatingExpenses", label: "Operating Expenses", prefix: "$" },
                  { key: "netIncome", label: "Net Income", prefix: "$" },
                ]}
                values={{ revenue: financials.revenue ?? null, costOfGoods: financials.costOfGoods ?? null, grossProfit: financials.grossProfit ?? null, operatingExpenses: financials.operatingExpenses ?? null, netIncome: financials.netIncome ?? null }}
                onSave={saveFinancials}
              />
            </div>
          </div>
        </div>

        {/* Balance Sheet Summary */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="text-sm font-bold text-[#0F2B5B]">Balance Sheet Summary</p>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-3 gap-4 mb-4">
              {[
                { label: "Total Assets", value: financials.totalAssets, color: "text-[#0F2B5B]" },
                { label: "Total Liabilities", value: financials.totalLiabilities, color: "text-red-500" },
                { label: "Total Equity", value: financials.totalEquity, color: "text-emerald-600" },
              ].map(k => (
                <div key={k.label} className="text-center">
                  <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                  <p className={`text-xl font-black mt-1 ${k.color}`}>{fmt(k.value)}</p>
                </div>
              ))}
            </div>
            <KpiInput
              fields={[
                { key: "totalAssets", label: "Total Assets", prefix: "$" },
                { key: "totalLiabilities", label: "Total Liabilities", prefix: "$" },
                { key: "totalEquity", label: "Total Equity", prefix: "$" },
              ]}
              values={{ totalAssets: financials.totalAssets ?? null, totalLiabilities: financials.totalLiabilities ?? null, totalEquity: financials.totalEquity ?? null }}
              onSave={saveFinancials}
            />
          </div>
        </div>

        {/* Checklist Steps */}
        {REPORT_SECTIONS.map(sec => {
          const secSteps = steps.filter(s => s.section === sec);
          if (!secSteps.length) return null;
          const done = secSteps.filter(s => s.status === "COMPLETED").length;
          return (
            <div key={sec} className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{sec}</p>
                <div className="flex items-center gap-2">
                  {done === secSteps.length && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                  <span className="text-xs font-semibold text-gray-400">{done}/{secSteps.length}</span>
                </div>
              </div>
              <SectionSteps steps={secSteps} onStatusChange={changeStatus} onSaveDetails={saveDetails} />
            </div>
          );
        })}
      </div>
    </Shell>
  );
}
