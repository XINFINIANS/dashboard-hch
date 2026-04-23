"use client";

import Shell from "@/components/shell";
import ReconciliationContent from "@/components/reconciliation-content";
import { GitMerge } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

export default function ReconciliationPage() {
  return <Suspense fallback={null}><ReconciliationPageInner /></Suspense>;
}

function ReconciliationPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";

  return (
    <Shell>
      <div className="max-w-6xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <GitMerge className="w-6 h-6 text-[#2BBCC4]" /> ST ↔ QBO Reconciliation
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Match Service Titan invoices and payments against QuickBooks Online exports. Run Invoice Recon and Payment Recon first, then check AR.
          </p>
        </div>
        <ReconciliationContent tid={tid} />
      </div>
    </Shell>
  );
}
