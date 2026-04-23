"use client";

import Shell from "@/components/shell";
import SectionSteps from "@/components/section-steps";
import InvoicesContent from "@/components/invoices-content";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import { FileText } from "lucide-react";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
interface Step { id: string; stepNumber: number; section: string; description: string; status: Status; completedBy: string; remarks: string; }

export default function InvoicesPage() {
  return <Suspense fallback={null}><InvoicesPageInner /></Suspense>;
}

function InvoicesPageInner() {
  const searchParams = useSearchParams();
  const tid   = searchParams.get("tid")   ?? "";
  const month = parseInt(searchParams.get("month") ?? "0");
  const year  = parseInt(searchParams.get("year")  ?? "0");

  const [steps,   setSteps]   = useState<Step[]>([]);
  const [tracker, setTracker] = useState<{ month: number; year: number } | null>(null);

  const load = useCallback(async () => {
    if (!tid) return;
    const res = await fetch(`/api/trackers/${tid}`);
    const t   = await res.json();
    setTracker({ month: t.month, year: t.year });
    setSteps(t.steps.filter((s: Step) => s.section === "Invoice Reconciliation"));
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

  const completed = steps.filter(s => s.status === "COMPLETED").length;

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <FileText className="w-6 h-6 text-[#2BBCC4]" /> Invoices
          </h1>
          {tracker && (
            <p className="text-sm text-gray-500 mt-0.5">
              {MONTH_NAMES[tracker.month - 1]} {tracker.year}
              {steps.length > 0 && ` · ${completed}/${steps.length} checklist steps complete`}
            </p>
          )}
          {!tracker && month > 0 && year > 0 && (
            <p className="text-sm text-gray-500 mt-0.5">
              {MONTH_NAMES[month - 1]} {year}
            </p>
          )}
        </div>

        {/* File-based invoice comparison */}
        <InvoicesContent month={month} year={year} />

        {/* Checklist Steps (only when a tracker is linked) */}
        {steps.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Invoice Reconciliation Checklist</p>
            </div>
            <SectionSteps steps={steps} onStatusChange={changeStatus} onSaveDetails={saveDetails} />
          </div>
        )}
      </div>
    </Shell>
  );
}
