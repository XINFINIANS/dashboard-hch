"use client";

import { Suspense } from "react";
import Shell from "@/components/shell";
import BankDepositsContent from "@/components/bank-deposits-content";
import { useSearchParams } from "next/navigation";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import { Layers } from "lucide-react";

export default function DepositsPage() {
  return <Suspense fallback={null}><DepositsPageInner /></Suspense>;
}

function DepositsPageInner() {
  const searchParams = useSearchParams();
  const month = parseInt(searchParams.get("month") ?? "0");
  const year  = parseInt(searchParams.get("year")  ?? "0");

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <Layers className="w-6 h-6 text-[#2BBCC4]" /> Deposit Workings
          </h1>
          {month > 0 && year > 0 && (
            <p className="text-sm text-gray-500 mt-0.5">
              {MONTH_NAMES[month - 1]} {year} — Assign Payment IDs from Service Titan to bank deposits
            </p>
          )}
          {(!month || !year) && (
            <p className="text-sm text-amber-600 mt-1">Select a period from the bar above to load deposits.</p>
          )}
        </div>

        {month > 0 && year > 0
          ? <BankDepositsContent month={month} year={year} />
          : (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-10 flex flex-col items-center justify-center gap-3 text-gray-400">
              <Layers className="w-10 h-10 text-gray-200" />
              <p className="text-sm font-medium">No period selected</p>
              <p className="text-xs text-center">Use the month and year dropdowns in the top bar to select a period, then deposits for that month will load here.</p>
            </div>
          )
        }
      </div>
    </Shell>
  );
}
