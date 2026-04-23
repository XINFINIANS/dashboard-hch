"use client";

import Shell from "@/components/shell";
import SectionSteps from "@/components/section-steps";
import KpiInput from "@/components/kpi-input";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import { TrendingUp } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
interface Step { id: string; stepNumber: number; section: string; description: string; status: Status; completedBy: string; remarks: string; }
interface Financials { arBalance?: number | null; arBalanceST?: number | null; }
interface Aging { current?: number | null; days31to60?: number | null; days61to90?: number | null; days91plus?: number | null; }

const AGING_COLORS = ["#10B981", "#F59E0B", "#F97316", "#EF4444"];

export default function ReceivablesPage() {
  return <Suspense fallback={null}><ReceivablesPageInner /></Suspense>;
}

function ReceivablesPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const [steps, setSteps] = useState<Step[]>([]);
  const [tracker, setTracker] = useState<{ month: number; year: number } | null>(null);
  const [financials, setFinancials] = useState<Financials>({});
  const [aging, setAging] = useState<Aging>({});

  const load = useCallback(async () => {
    if (!tid) return;
    const [tRes, fRes, aRes] = await Promise.all([
      fetch(`/api/trackers/${tid}`),
      fetch(`/api/financials/${tid}`),
      fetch(`/api/aging/${tid}/AR`),
    ]);
    const t = await tRes.json(); const f = await fRes.json(); const a = await aRes.json();
    setTracker({ month: t.month, year: t.year });
    setSteps(t.steps.filter((s: Step) => s.section === "AR Reconciliation"));
    setFinancials(f ?? {}); setAging(a ?? {});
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
  const saveAging = async (data: Record<string, number | null>) => {
    setAging(a => ({ ...a, ...data }));
    await fetch(`/api/aging/${tid}/AR`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  };

  const completed = steps.filter(s => s.status === "COMPLETED").length;
  const fmt = (v?: number | null) => v != null ? `$${v.toLocaleString()}` : "—";

  const agingChart = [
    { name: "Current (0–30)", value: aging.current ?? 0 },
    { name: "31–60 Days", value: aging.days31to60 ?? 0 },
    { name: "61–90 Days", value: aging.days61to90 ?? 0 },
    { name: "90+ Days", value: aging.days91plus ?? 0 },
  ];
  const hasAging = agingChart.some(a => a.value > 0);

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-[#2BBCC4]" /> Account Receivables
          </h1>
          {tracker && <p className="text-sm text-gray-500 mt-0.5">{MONTH_NAMES[tracker.month - 1]} {tracker.year} · {completed}/{steps.length} steps complete</p>}
        </div>

        {/* AR Balance cards */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm text-center">
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">AR Balance (QBO)</p>
            <p className="text-2xl font-black text-[#0F2B5B] mt-1">{fmt(financials.arBalance)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm text-center">
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">AR Balance (ST)</p>
            <p className="text-2xl font-black text-[#0F2B5B] mt-1">{fmt(financials.arBalanceST)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm text-center col-span-2 lg:col-span-1">
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Variance</p>
            <p className={`text-2xl font-black mt-1 ${financials.arBalance != null && financials.arBalanceST != null ? Math.abs((financials.arBalance ?? 0) - (financials.arBalanceST ?? 0)) < 1 ? "text-emerald-600" : "text-red-600" : "text-gray-300"}`}>
              {financials.arBalance != null && financials.arBalanceST != null ? fmt(Math.abs((financials.arBalance ?? 0) - (financials.arBalanceST ?? 0))) : "—"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left column */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AR Balances</p>
              <KpiInput
                fields={[
                  { key: "arBalance", label: "AR Balance (QBO)", prefix: "$" },
                  { key: "arBalanceST", label: "AR Balance (Service Titan)", prefix: "$" },
                ]}
                values={{ arBalance: financials.arBalance ?? null, arBalanceST: financials.arBalanceST ?? null }}
                onSave={saveFinancials}
              />
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AR Aging Buckets</p>
              <KpiInput
                fields={[
                  { key: "current", label: "Current (0–30 days)", prefix: "$" },
                  { key: "days31to60", label: "31–60 Days", prefix: "$" },
                  { key: "days61to90", label: "61–90 Days", prefix: "$" },
                  { key: "days91plus", label: "90+ Days", prefix: "$" },
                ]}
                values={{ current: aging.current ?? null, days31to60: aging.days31to60 ?? null, days61to90: aging.days61to90 ?? null, days91plus: aging.days91plus ?? null }}
                onSave={saveAging}
              />
            </div>
          </div>

          {/* Right column */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AR Aging Chart</p>
              {hasAging ? (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={agingChart} layout="vertical" margin={{ left: 60, right: 20, top: 4, bottom: 4 }}>
                    <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={80} />
                    <Tooltip formatter={(v) => [`$${Number(v).toLocaleString()}`, "Amount"]} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {agingChart.map((_, i) => <Cell key={i} fill={AGING_COLORS[i]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-40 text-gray-300 text-sm">Enter aging data to see chart</div>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Checklist Steps</p>
              </div>
              <SectionSteps steps={steps} onStatusChange={changeStatus} onSaveDetails={saveDetails} />
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
