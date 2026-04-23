"use client";

import Shell from "@/components/shell";
import SectionSteps from "@/components/section-steps";
import KpiInput from "@/components/kpi-input";
import PaymentsContent from "@/components/payments-content";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import { CreditCard, AlertCircle, CheckCircle2 } from "lucide-react";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
interface Step { id: string; stepNumber: number; section: string; description: string; status: Status; completedBy: string; remarks: string; }
interface Financials { paymentsInST?: number | null; paymentsInQBO?: number | null; }

export default function PaymentsPage() {
  return <Suspense fallback={null}><PaymentsPageInner /></Suspense>;
}

function PaymentsPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const monthParam = parseInt(searchParams.get("month") ?? "0", 10);
  const yearParam  = parseInt(searchParams.get("year")  ?? "0", 10);
  const [steps, setSteps] = useState<Step[]>([]);
  const [tracker, setTracker] = useState<{ month: number; year: number } | null>(null);
  const [financials, setFinancials] = useState<Financials>({});

  const load = useCallback(async () => {
    if (!tid) return;
    const [tRes, fRes] = await Promise.all([fetch(`/api/trackers/${tid}`), fetch(`/api/financials/${tid}`)]);
    const t = await tRes.json(); const f = await fRes.json();
    setTracker({ month: t.month, year: t.year });
    setSteps(t.steps.filter((s: Step) => s.section === "Payment Reconciliation"));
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
  const diff = (financials.paymentsInST ?? 0) - (financials.paymentsInQBO ?? 0);
  const hasCounts = financials.paymentsInST != null || financials.paymentsInQBO != null;

  return (
    <Shell>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-[#2BBCC4]" /> Payment Reconciliation
          </h1>
          {tracker && <p className="text-sm text-gray-500 mt-0.5">{MONTH_NAMES[tracker.month - 1]} {tracker.year} · {completed}/{steps.length} steps complete</p>}
        </div>

        {hasCounts && (
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Payments in ST", value: financials.paymentsInST },
              { label: "Payments in QBO", value: financials.paymentsInQBO },
              { label: "Difference", value: diff, special: true },
            ].map(k => (
              <div key={k.label} className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm text-center">
                <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                <p className={`text-2xl font-black mt-1 ${k.special ? (diff === 0 ? "text-emerald-600" : "text-red-600") : "text-[#0F2B5B]"}`}>
                  {k.value ?? "—"}
                </p>
              </div>
            ))}
          </div>
        )}

        {hasCounts && diff === 0 && (
          <div className="flex items-center gap-2 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <p className="text-sm text-emerald-700 font-semibold">Payments match — ST equals QBO</p>
          </div>
        )}
        {hasCounts && diff !== 0 && (
          <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-2xl">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            <p className="text-sm text-red-700"><span className="font-bold">{Math.abs(diff)} payment mismatch</span> between Service Titan and QBO</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Payment Counts</p>
            <KpiInput
              fields={[
                { key: "paymentsInST", label: "Payments in Service Titan", type: "integer" },
                { key: "paymentsInQBO", label: "Payments in QBO", type: "integer" },
              ]}
              values={{ paymentsInST: financials.paymentsInST ?? null, paymentsInQBO: financials.paymentsInQBO ?? null }}
              onSave={saveFinancials}
            />
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Checklist Steps</p>
            </div>
            <SectionSteps steps={steps} onStatusChange={changeStatus} onSaveDetails={saveDetails} />
          </div>
        </div>

        {/* Payment file data pulled from Reconciliation page */}
        <PaymentsContent
          month={monthParam || (tracker?.month ?? 0)}
          year={yearParam  || (tracker?.year  ?? 0)}
        />
      </div>
    </Shell>
  );
}
