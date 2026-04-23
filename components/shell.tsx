"use client";

import { Suspense } from "react";
import TopNav from "./top-nav";
import Sidebar from "./sidebar";
import PeriodBar from "./period-bar";
import { ReconProvider } from "@/lib/recon-context";

export default function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ReconProvider>
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
        <Suspense fallback={<div className="h-14 bg-white border-b border-gray-200" />}>
          <TopNav />
        </Suspense>
        <div className="flex flex-1 min-h-0">
          <Suspense fallback={<div className="w-60 bg-white border-r border-gray-200" />}>
            <Sidebar />
          </Suspense>
          <main className="flex-1 min-w-0 overflow-auto flex flex-col">
            <PeriodBar />
            <div className="flex-1 p-6">{children}</div>
          </main>
        </div>
      </div>
    </ReconProvider>
  );
}
