"use client";

import Shell from "@/components/shell";
import { MONTH_NAMES, SECTION_ORDER } from "@/lib/pathway-steps";
import {
  CheckCircle2,
  Circle,
  Clock,
  ChevronDown,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";

interface Step {
  id: string;
  stepNumber: number;
  section: string;
  description: string;
  status: Status;
  completedBy: string;
  completedAt: string | null;
  remarks: string;
}

interface Tracker {
  id: string;
  month: number;
  year: number;
  preparedBy: string;
  steps: Step[];
}

interface TrackerSummary {
  id: string;
  month: number;
  year: number;
  preparedBy: string;
  total: number;
  completed: number;
  inProgress: number;
}

const STATUS_CONFIG = {
  PENDING:     { label: "Pending",     icon: Circle,       color: "text-gray-400" },
  IN_PROGRESS: { label: "In Progress", icon: Clock,        color: "text-amber-500" },
  COMPLETED:   { label: "Completed",   icon: CheckCircle2, color: "text-emerald-500" },
};

export default function HistoryPage() {
  const [trackers, setTrackers] = useState<TrackerSummary[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Tracker | null>(null);
  const [expandedLoading, setExpandedLoading] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadTrackers = useCallback(async () => {
    const res = await fetch("/api/trackers");
    setTrackers(await res.json());
  }, []);

  useEffect(() => { loadTrackers(); }, []);

  const expand = async (id: string) => {
    if (expandedId === id) { setExpandedId(null); setExpanded(null); return; }
    setExpandedId(id);
    setExpandedLoading(true);
    setCollapsedSections(new Set());
    const res = await fetch(`/api/trackers/${id}`);
    setExpanded(await res.json());
    setExpandedLoading(false);
  };

  const deleteTracker = async (id: string) => {
    if (!confirm("Delete this month's tracker? This cannot be undone.")) return;
    setDeletingId(id);
    await fetch(`/api/trackers/${id}`, { method: "DELETE" });
    if (expandedId === id) { setExpandedId(null); setExpanded(null); }
    await loadTrackers();
    setDeletingId(null);
  };

  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section); else next.add(section);
      return next;
    });
  };

  const stepsBySection = (steps: Step[]) => {
    const map: Record<string, Step[]> = {};
    for (const s of steps) {
      if (!map[s.section]) map[s.section] = [];
      map[s.section].push(s);
    }
    return map;
  };

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2B5B]">History Log</h1>
            <p className="text-sm text-gray-500 mt-1">All completed monthly close periods</p>
          </div>
          <Link
            href="/tracker"
            className="px-4 py-2.5 bg-[#0F2B5B] text-white rounded-xl text-sm font-semibold hover:bg-[#1A3F7A] transition-colors shadow-sm"
          >
            ← Back to Tracker
          </Link>
        </div>

        {trackers.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-gray-400">
            No history yet. Complete a month in the tracker to see it here.
          </div>
        )}

        {/* Summary cards grid */}
        {trackers.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {trackers.map((t) => {
              const pct = t.total > 0 ? Math.round((t.completed / t.total) * 100) : 0;
              const isExpanded = expandedId === t.id;
              return (
                <div
                  key={t.id}
                  className={`bg-white rounded-2xl border-2 transition-all shadow-sm ${
                    isExpanded ? "border-[#2BBCC4]" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="text-base font-bold text-[#0F2B5B]">
                          {MONTH_NAMES[t.month - 1]} {t.year}
                        </h3>
                        {t.preparedBy && (
                          <p className="text-xs text-gray-400 mt-0.5">by {t.preparedBy}</p>
                        )}
                      </div>
                      <span
                        className={`text-sm font-bold px-2 py-0.5 rounded-lg ${
                          pct === 100
                            ? "bg-emerald-100 text-emerald-600"
                            : pct > 0
                            ? "bg-amber-100 text-amber-600"
                            : "bg-gray-100 text-gray-400"
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mb-3">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: pct === 100 ? "#10B981" : "linear-gradient(90deg, #0F2B5B, #2BBCC4)",
                        }}
                      />
                    </div>

                    {/* Stats row */}
                    <div className="flex gap-4 text-xs text-gray-500">
                      <span><span className="font-semibold text-emerald-500">{t.completed}</span> done</span>
                      <span><span className="font-semibold text-amber-500">{t.inProgress}</span> in progress</span>
                      <span><span className="font-semibold text-gray-400">{t.total - t.completed - t.inProgress}</span> pending</span>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 mt-4">
                      <button
                        onClick={() => expand(t.id)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors border ${
                          isExpanded
                            ? "bg-[#0F2B5B] text-white border-[#0F2B5B]"
                            : "border-gray-200 text-gray-600 hover:border-[#0F2B5B] hover:text-[#0F2B5B]"
                        }`}
                      >
                        {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        {isExpanded ? "Collapse" : "View Details"}
                      </button>
                      <button
                        onClick={() => deleteTracker(t.id)}
                        disabled={deletingId === t.id}
                        className="p-2 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded detail */}
                  {isExpanded && (
                    <div className="border-t border-gray-100">
                      {expandedLoading ? (
                        <div className="p-6 text-center text-gray-400 text-sm">Loading…</div>
                      ) : expanded ? (
                        <div className="divide-y divide-gray-100">
                          {SECTION_ORDER.map((section) => {
                            const map = stepsBySection(expanded.steps);
                            const steps = map[section] || [];
                            if (!steps.length) return null;
                            const isCollapsed = collapsedSections.has(section);
                            const doneCount = steps.filter((s) => s.status === "COMPLETED").length;

                            return (
                              <div key={section}>
                                <button
                                  onClick={() => toggleSection(section)}
                                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-50 text-left"
                                >
                                  <span className="text-[12px] font-semibold text-[#0F2B5B]">{section}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] text-gray-400">{doneCount}/{steps.length}</span>
                                    {isCollapsed ? <ChevronRight className="w-3 h-3 text-gray-400" /> : <ChevronDown className="w-3 h-3 text-gray-400" />}
                                  </div>
                                </button>
                                {!isCollapsed && (
                                  <div className="pb-1">
                                    {steps.map((step) => {
                                      const cfg = STATUS_CONFIG[step.status];
                                      const Icon = cfg.icon;
                                      return (
                                        <div key={step.id} className="flex items-start gap-2.5 px-4 py-2">
                                          <Icon className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${cfg.color}`} />
                                          <div className="flex-1 min-w-0">
                                            <p className={`text-[11px] leading-snug ${step.status === "COMPLETED" ? "text-gray-400 line-through" : "text-gray-700"}`}>
                                              <span className="text-gray-400 mr-1">#{step.stepNumber}</span>
                                              {step.description}
                                            </p>
                                            {(step.completedBy || step.remarks) && (
                                              <p className="text-[10px] text-gray-400 mt-0.5">
                                                {step.completedBy && <span>By: {step.completedBy}</span>}
                                                {step.completedBy && step.remarks && " · "}
                                                {step.remarks && <span>{step.remarks}</span>}
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Shell>
  );
}
