"use client";

import Shell from "@/components/shell";
import SectionSteps from "@/components/section-steps";
import KpiInput from "@/components/kpi-input";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES, PATHWAY_STEPS } from "@/lib/pathway-steps";
import { TrendingDown } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
interface Step { id: string; stepNumber: number; section: string; description: string; status: Status; completedBy: string; remarks: string; }
interface Financials { apBalance?: number | null; }
interface Aging { current?: number | null; days31to60?: number | null; days61to90?: number | null; days91plus?: number | null; }

const AGING_COLORS = ["#10B981", "#F59E0B", "#F97316", "#EF4444"];
const AP_STEP_NUMS = [44, 45, 46, 55];

export default function PayablesPage() {
  return <Suspense fallback={null}><PayablesPageInner /></Suspense>;
}

function PayablesPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const [steps, setSteps] = useState<Step[]>([]);
  const [tracker, setTracker] = useState<{ month: number; year: number } | null>(null);
  const [financials, setFinancials] = useState<Financials>({});
  const [aging, setAging] = useState<Aging>({});

  const load = useCallback(async () => {
    if (!tid) return;
    const [tRes, fRes, aRes] = await Promise.all([
      fetch(`/api/trackers/${tid}`), fetch(`/api/financials/${tid}`), fetch(`/api/aging/${tid}/AP`),
    ]);
    const t = await tRes.json(); const f = await fRes.json(); const a = await aRes.json();
    setTracker({ month: t.month, year: t.year });
    setSteps(t.steps.filter((s: Step) => AP_STEP_NUMS.includes(s.stepNumber)));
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
    await fetch(`/api/aging/${tid}/AP`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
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
            <TrendingDown className="w-6 h-6 text-purple-500" /> Account Payables
          </h1>
          {tracker && <p className="text-sm text-gray-500 mt-0.5">{MONTH_NAMES[tracker.month - 1]} {tracker.year} · {completed}/{steps.length} steps complete</p>}
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm inline-block">
          <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">AP Balance (QBO)</p>
          <p className="text-3xl font-black text-[#0F2B5B] mt-1">{fmt(financials.apBalance)}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AP Balance</p>
              <KpiInput
                fields={[{ key: "apBalance", label: "AP Balance (QBO)", prefix: "$" }]}
                values={{ apBalance: financials.apBalance ?? null }}
                onSave={saveFinancials}
              />
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AP Aging Buckets</p>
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
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AP Aging Chart</p>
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
