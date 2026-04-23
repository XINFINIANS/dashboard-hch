"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { ChevronDown, Plus, X } from "lucide-react";
import { MONTH_NAMES, YEARS } from "@/lib/clients";
import { Suspense } from "react";

interface TrackerSummary { id: string; month: number; year: number; completed: number; total: number; }

function PeriodBarInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [trackers, setTrackers] = useState<TrackerSummary[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newMonth, setNewMonth] = useState(new Date().getMonth() + 1);
  const [newYear, setNewYear] = useState(new Date().getFullYear());

  const tid = searchParams.get("tid") ?? "";
  const selMonth = searchParams.get("month") ? Number(searchParams.get("month")) : null;
  const selYear = searchParams.get("year") ? Number(searchParams.get("year")) : null;

  const navigate = useCallback((params: Record<string, string>) => {
    const p = new URLSearchParams(searchParams.toString());
    Object.entries(params).forEach(([k, v]) => { if (v) p.set(k, v); else p.delete(k); });
    router.push(`${pathname}?${p.toString()}`);
  }, [searchParams, router, pathname]);

  const loadTrackers = useCallback(async () => {
    const res = await fetch("/api/trackers").catch(() => null);
    if (!res?.ok) return;
    const data: TrackerSummary[] = await res.json();
    setTrackers(data);
    if (data.length > 0 && !tid) {
      const t = data[0];
      navigate({ tid: t.id, month: String(t.month), year: String(t.year) });
    }
  }, [tid]);

  useEffect(() => { loadTrackers(); }, []);

  const handleMonthChange = (month: number) => {
    const year = selYear ?? new Date().getFullYear();
    const match = trackers.find(t => t.month === month && t.year === year);
    if (match) navigate({ tid: match.id, month: String(month), year: String(year) });
    else navigate({ month: String(month), year: String(year), tid: "" });
  };

  const handleYearChange = (year: number) => {
    const month = selMonth ?? new Date().getMonth() + 1;
    const match = trackers.find(t => t.month === month && t.year === year);
    if (match) navigate({ tid: match.id, month: String(month), year: String(year) });
    else navigate({ month: String(month), year: String(year), tid: "" });
  };

  const createTracker = async () => {
    setCreating(true);
    const res = await fetch("/api/trackers", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month: newMonth, year: newYear }),
    });
    const data = await res.json();
    setShowNew(false);
    await loadTrackers();
    navigate({ tid: data.id, month: String(newMonth), year: String(newYear) });
    setCreating(false);
  };

  const currentTracker = trackers.find(t => t.id === tid);
  const pct = currentTracker && currentTracker.total > 0
    ? Math.round((currentTracker.completed / currentTracker.total) * 100) : null;
  const displayMonth = selMonth ?? (currentTracker?.month ?? new Date().getMonth() + 1);
  const displayYear = selYear ?? (currentTracker?.year ?? new Date().getFullYear());

  return (
    <>
      <div className="sticky top-0 z-30 bg-white border-b border-gray-100 px-6 py-2.5 flex items-center gap-3 flex-wrap">
        {/* Month selector */}
        <div className="relative">
          <select value={displayMonth} onChange={e => handleMonthChange(Number(e.target.value))}
            className="appearance-none bg-[#F5F7FA] border border-gray-200 rounded-xl pl-3 pr-8 py-1.5 text-[13px] font-semibold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none cursor-pointer">
            {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <ChevronDown className="w-3 h-3 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Year selector */}
        <div className="relative">
          <select value={displayYear} onChange={e => handleYearChange(Number(e.target.value))}
            className="appearance-none bg-[#F5F7FA] border border-gray-200 rounded-xl pl-3 pr-8 py-1.5 text-[13px] font-semibold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none cursor-pointer">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <ChevronDown className="w-3 h-3 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Status pill */}
        {currentTracker && pct !== null && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#F5F7FA] rounded-xl border border-gray-200">
            <div className="w-20 h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct === 100 ? "#10B981" : "linear-gradient(90deg,#0F2B5B,#2BBCC4)" }} />
            </div>
            <span className="text-[12px] font-bold text-[#0F2B5B]">{pct}%</span>
            <span className="text-[11px] text-gray-400">{currentTracker.completed}/{currentTracker.total} steps</span>
          </div>
        )}

        {!currentTracker && (
          <span className="text-[11px] text-amber-600 font-semibold bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
            No tracker for {MONTH_NAMES[displayMonth - 1]} {displayYear}
          </span>
        )}

        <div className="flex-1" />

        <button onClick={() => setShowNew(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2B5B] text-white rounded-xl text-[12px] font-semibold hover:bg-[#1A3F7A] transition-colors shadow-sm">
          <Plus className="w-3.5 h-3.5" /> New Month
        </button>
      </div>

      {showNew && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#0F2B5B]">New Monthly Tracker</h2>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">Month</label>
                <select value={newMonth} onChange={e => setNewMonth(Number(e.target.value))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-[#0F2B5B] font-medium focus:ring-2 focus:ring-[#2BBCC4] outline-none">
                  {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">Year</label>
                <select value={newYear} onChange={e => setNewYear(Number(e.target.value))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-[#0F2B5B] font-medium focus:ring-2 focus:ring-[#2BBCC4] outline-none">
                  {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowNew(false)}
                className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={createTracker} disabled={creating}
                className="flex-1 px-4 py-2.5 bg-[#0F2B5B] text-white rounded-xl text-sm font-semibold hover:bg-[#1A3F7A] disabled:opacity-60">
                {creating ? "Creating…" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function PeriodBar() {
  return <Suspense fallback={<div className="h-11 border-b border-gray-100 bg-white" />}><PeriodBarInner /></Suspense>;
}
