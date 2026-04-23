"use client";

import Shell from "@/components/shell";
import { MONTH_NAMES, SECTION_ORDER } from "@/lib/pathway-steps";
import {
  Plus,
  ChevronDown,
  CheckCircle2,
  Circle,
  Clock,
  ChevronRight,
  ChevronUp,
  Save,
  Pencil,
  X,
} from "lucide-react";
import { useEffect, useState, useCallback } from "react";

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
  sortOrder: number;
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
  PENDING:     { label: "Pending",     icon: Circle,       color: "text-gray-400",   bg: "bg-gray-50",   border: "border-gray-200" },
  IN_PROGRESS: { label: "In Progress", icon: Clock,        color: "text-amber-500",  bg: "bg-amber-50",  border: "border-amber-200" },
  COMPLETED:   { label: "Completed",   icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-50", border: "border-emerald-200" },
};

const SECTION_COLORS: Record<string, string> = {
  "Invoice Reconciliation":                  "#0F2B5B",
  "Payment Reconciliation":                  "#1A4080",
  "AR Reconciliation":                       "#2BBCC4",
  "Bank Deposits Workings":                  "#1A8A9E",
  "Loan Journal Entries":                    "#7C3AED",
  "Bank & Credit Card Feed Matching":        "#DB2777",
  "Transaction Categorization":              "#D97706",
  "Balance Reconciliation – Banks, CC & Loans": "#16A34A",
  "P&L and Balance Sheet Analysis":          "#DC2626",
  "Client Communication":                    "#2563EB",
  "Final Reporting":                         "#0F2B5B",
};

const now = new Date();

export default function TrackerPage() {
  const [trackers, setTrackers] = useState<TrackerSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tracker, setTracker] = useState<Tracker | null>(null);
  const [loading, setLoading] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [editingPreparedBy, setEditingPreparedBy] = useState(false);
  const [preparedByDraft, setPreparedByDraft] = useState("");
  const [editingStep, setEditingStep] = useState<string | null>(null);
  const [stepDraft, setStepDraft] = useState<{ completedBy: string; remarks: string }>({ completedBy: "", remarks: "" });

  // New month form
  const [showNewForm, setShowNewForm] = useState(false);
  const [newMonth, setNewMonth] = useState(now.getMonth() + 1);
  const [newYear, setNewYear] = useState(now.getFullYear());
  const [creating, setCreating] = useState(false);

  const loadTrackers = useCallback(async () => {
    const res = await fetch("/api/trackers");
    const data = await res.json();
    setTrackers(data);
    // Auto-select first if none selected
    if (data.length > 0 && !selectedId) setSelectedId(data[0].id);
  }, [selectedId]);

  const loadTracker = useCallback(async (id: string) => {
    setLoading(true);
    const res = await fetch(`/api/trackers/${id}`);
    const data = await res.json();
    setTracker(data);
    setPreparedByDraft(data.preparedBy || "");
    setLoading(false);
  }, []);

  useEffect(() => { loadTrackers(); }, []);
  useEffect(() => { if (selectedId) loadTracker(selectedId); }, [selectedId]);

  const createTracker = async () => {
    setCreating(true);
    const res = await fetch("/api/trackers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month: newMonth, year: newYear }),
    });
    if (res.ok || res.status === 409) {
      const data = await res.json();
      setShowNewForm(false);
      await loadTrackers();
      setSelectedId(res.status === 409 ? data.id : data.id);
    }
    setCreating(false);
  };

  const updateStepStatus = async (stepId: string, status: Status) => {
    if (!tracker) return;
    // Optimistic update
    setTracker((t) =>
      t
        ? {
            ...t,
            steps: t.steps.map((s) =>
              s.id === stepId ? { ...s, status, completedAt: status === "COMPLETED" ? new Date().toISOString() : null } : s
            ),
          }
        : t
    );
    await fetch(`/api/steps/${stepId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    // Refresh summary
    loadTrackers();
  };

  const saveStepDetails = async (stepId: string) => {
    if (!tracker) return;
    setTracker((t) =>
      t
        ? {
            ...t,
            steps: t.steps.map((s) =>
              s.id === stepId ? { ...s, ...stepDraft } : s
            ),
          }
        : t
    );
    await fetch(`/api/steps/${stepId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(stepDraft),
    });
    setEditingStep(null);
  };

  const savePreparedBy = async () => {
    if (!tracker) return;
    await fetch(`/api/trackers/${tracker.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preparedBy: preparedByDraft }),
    });
    setTracker((t) => t ? { ...t, preparedBy: preparedByDraft } : t);
    setEditingPreparedBy(false);
    loadTrackers();
  };

  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section); else next.add(section);
      return next;
    });
  };

  // Derived stats
  const total = tracker?.steps.length || 0;
  const completed = tracker?.steps.filter((s) => s.status === "COMPLETED").length || 0;
  const inProgress = tracker?.steps.filter((s) => s.status === "IN_PROGRESS").length || 0;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Group steps by section
  const stepsBySection: Record<string, Step[]> = {};
  if (tracker) {
    for (const step of tracker.steps) {
      if (!stepsBySection[step.section]) stepsBySection[step.section] = [];
      stepsBySection[step.section].push(step);
    }
  }

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* ─── Header row ─── */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2B5B]">Monthly Pathway Tracker</h1>
            <p className="text-sm text-gray-500 mt-1">Cris Bookkeeping – Monthly Close Checklist</p>
          </div>
          <button
            onClick={() => setShowNewForm(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#0F2B5B] text-white rounded-xl text-sm font-semibold hover:bg-[#1A3F7A] transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Month
          </button>
        </div>

        {/* ─── New month modal ─── */}
        {showNewForm && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-[#0F2B5B]">New Monthly Tracker</h2>
                <button onClick={() => setShowNewForm(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">Month</label>
                  <select
                    value={newMonth}
                    onChange={(e) => setNewMonth(Number(e.target.value))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-[#0F2B5B] font-medium focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                  >
                    {MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">Year</label>
                  <input
                    type="number"
                    value={newYear}
                    onChange={(e) => setNewYear(Number(e.target.value))}
                    min={2020}
                    max={2030}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-[#0F2B5B] font-medium focus:ring-2 focus:ring-[#2BBCC4] outline-none"
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowNewForm(false)}
                  className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createTracker}
                  disabled={creating}
                  className="flex-1 px-4 py-2.5 bg-[#0F2B5B] text-white rounded-xl text-sm font-semibold hover:bg-[#1A3F7A] transition-colors disabled:opacity-60"
                >
                  {creating ? "Creating…" : "Create"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── Month selector tabs ─── */}
        {trackers.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {trackers.map((t) => {
              const isSelected = t.id === selectedId;
              const pctDone = t.total > 0 ? Math.round((t.completed / t.total) * 100) : 0;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`shrink-0 px-4 py-2 rounded-xl text-sm font-semibold transition-all border ${
                    isSelected
                      ? "bg-[#0F2B5B] text-white border-[#0F2B5B] shadow-sm"
                      : "bg-white text-gray-600 border-gray-200 hover:border-[#0F2B5B] hover:text-[#0F2B5B]"
                  }`}
                >
                  {MONTH_NAMES[t.month - 1]} {t.year}
                  <span className={`ml-2 text-xs ${isSelected ? "text-[#2BBCC4]" : "text-gray-400"}`}>
                    {pctDone}%
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ─── No trackers yet ─── */}
        {trackers.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
            <ClipboardListIcon className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-700 mb-2">No trackers yet</h3>
            <p className="text-gray-500 text-sm mb-6">Create your first monthly tracker to get started.</p>
            <button
              onClick={() => setShowNewForm(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F2B5B] text-white rounded-xl text-sm font-semibold hover:bg-[#1A3F7A] transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Month
            </button>
          </div>
        )}

        {/* ─── Tracker content ─── */}
        {loading && (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-gray-400">
            Loading…
          </div>
        )}

        {!loading && tracker && (
          <>
            {/* Progress card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <div className="flex items-start justify-between flex-wrap gap-4">
                <div>
                  <h2 className="text-xl font-bold text-[#0F2B5B]">
                    {MONTH_NAMES[tracker.month - 1]} {tracker.year}
                  </h2>
                  {/* Prepared by */}
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-gray-400">Prepared by:</span>
                    {editingPreparedBy ? (
                      <div className="flex items-center gap-1">
                        <input
                          autoFocus
                          value={preparedByDraft}
                          onChange={(e) => setPreparedByDraft(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") savePreparedBy(); if (e.key === "Escape") setEditingPreparedBy(false); }}
                          className="text-sm border border-[#2BBCC4] rounded-lg px-2 py-0.5 outline-none w-40"
                          placeholder="Your name"
                        />
                        <button onClick={savePreparedBy} className="text-[#2BBCC4] hover:text-[#1A9FAA]"><Save className="w-3.5 h-3.5" /></button>
                        <button onClick={() => setEditingPreparedBy(false)} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setEditingPreparedBy(true); setPreparedByDraft(tracker.preparedBy); }}
                        className="flex items-center gap-1 text-sm font-medium text-[#0F2B5B] hover:text-[#2BBCC4] transition-colors"
                      >
                        {tracker.preparedBy || <span className="text-gray-300 italic">Click to set name</span>}
                        <Pencil className="w-3 h-3 text-gray-400" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Stats */}
                <div className="flex items-center gap-6 text-center">
                  <div>
                    <p className="text-2xl font-bold text-emerald-500">{completed}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Completed</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-amber-500">{inProgress}</p>
                    <p className="text-xs text-gray-400 mt-0.5">In Progress</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-gray-400">{total - completed - inProgress}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Pending</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[#0F2B5B]">{total}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Total</p>
                  </div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="mt-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Overall Progress</span>
                  <span className="text-sm font-bold text-[#0F2B5B]">{completed} / {total} steps ({pct}%)</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      background: pct === 100 ? "#10B981" : "linear-gradient(90deg, #0F2B5B, #2BBCC4)",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* ─── Sections ─── */}
            <div className="space-y-3">
              {SECTION_ORDER.map((section) => {
                const steps = stepsBySection[section] || [];
                if (!steps.length) return null;
                const sCompleted = steps.filter((s) => s.status === "COMPLETED").length;
                const sInProgress = steps.filter((s) => s.status === "IN_PROGRESS").length;
                const sPct = Math.round((sCompleted / steps.length) * 100);
                const isCollapsed = collapsedSections.has(section);
                const color = SECTION_COLORS[section] || "#0F2B5B";

                return (
                  <div key={section} className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                    {/* Section header */}
                    <button
                      onClick={() => toggleSection(section)}
                      className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-1 h-8 rounded-full" style={{ background: color }} />
                        <div className="text-left">
                          <h3 className="text-[13px] font-bold text-[#0F2B5B]">{section}</h3>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                            {sCompleted}/{steps.length} complete
                            {sInProgress > 0 && <span className="text-amber-500 ml-2">· {sInProgress} in progress</span>}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {/* Mini progress */}
                        <div className="hidden sm:flex items-center gap-2">
                          <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${sPct}%`, background: sPct === 100 ? "#10B981" : color }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-gray-400">{sPct}%</span>
                        </div>
                        {isCollapsed
                          ? <ChevronRight className="w-4 h-4 text-gray-400" />
                          : <ChevronUp className="w-4 h-4 text-gray-400" />}
                      </div>
                    </button>

                    {/* Steps */}
                    {!isCollapsed && (
                      <div className="border-t border-gray-100">
                        {steps.map((step, idx) => {
                          const cfg = STATUS_CONFIG[step.status];
                          const StatusIcon = cfg.icon;
                          const isEditing = editingStep === step.id;

                          return (
                            <div
                              key={step.id}
                              className={`px-5 py-3.5 ${idx < steps.length - 1 ? "border-b border-gray-100" : ""} ${
                                step.status === "COMPLETED" ? "bg-emerald-50/30" : step.status === "IN_PROGRESS" ? "bg-amber-50/30" : ""
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                {/* Step number */}
                                <span className="shrink-0 w-6 h-6 rounded-full bg-gray-100 text-gray-400 text-[11px] font-bold flex items-center justify-center mt-0.5">
                                  {step.stepNumber}
                                </span>

                                {/* Description */}
                                <div className="flex-1 min-w-0">
                                  <p className={`text-[13px] leading-snug ${step.status === "COMPLETED" ? "text-gray-400 line-through" : "text-[#1F2937]"} font-medium`}>
                                    {step.description}
                                  </p>

                                  {/* Inline edit */}
                                  {isEditing && (
                                    <div className="mt-2 space-y-2">
                                      <input
                                        value={stepDraft.completedBy}
                                        onChange={(e) => setStepDraft((d) => ({ ...d, completedBy: e.target.value }))}
                                        placeholder="Completed by"
                                        className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-[#2BBCC4] outline-none"
                                      />
                                      <textarea
                                        value={stepDraft.remarks}
                                        onChange={(e) => setStepDraft((d) => ({ ...d, remarks: e.target.value }))}
                                        placeholder="Remarks / notes"
                                        rows={2}
                                        className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-[#2BBCC4] outline-none resize-none"
                                      />
                                      <div className="flex gap-2">
                                        <button
                                          onClick={() => saveStepDetails(step.id)}
                                          className="flex items-center gap-1 px-2.5 py-1 bg-[#0F2B5B] text-white text-xs font-semibold rounded-lg hover:bg-[#1A3F7A]"
                                        >
                                          <Save className="w-3 h-3" /> Save
                                        </button>
                                        <button
                                          onClick={() => setEditingStep(null)}
                                          className="px-2.5 py-1 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {/* Meta info (non-edit mode) */}
                                  {!isEditing && (step.completedBy || step.remarks) && (
                                    <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-gray-400">
                                      {step.completedBy && <span>By: <span className="font-medium text-gray-600">{step.completedBy}</span></span>}
                                      {step.remarks && <span>Note: <span className="font-medium text-gray-600">{step.remarks}</span></span>}
                                    </div>
                                  )}
                                </div>

                                {/* Controls */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {/* Edit details button */}
                                  {!isEditing && (
                                    <button
                                      onClick={() => {
                                        setEditingStep(step.id);
                                        setStepDraft({ completedBy: step.completedBy, remarks: step.remarks });
                                      }}
                                      className="p-1.5 text-gray-300 hover:text-[#2BBCC4] rounded-lg hover:bg-gray-100 transition-colors"
                                      title="Edit details"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {/* Status cycle button */}
                                  <StatusCycleButton status={step.status} onChange={(s) => updateStepStatus(step.id, s)} />
                                </div>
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
          </>
        )}
      </div>
    </Shell>
  );
}

function StatusCycleButton({ status, onChange }: { status: Status; onChange: (s: Status) => void }) {
  const order: Status[] = ["PENDING", "IN_PROGRESS", "COMPLETED"];
  const next = order[(order.indexOf(status) + 1) % order.length];
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;

  return (
    <button
      onClick={() => onChange(next)}
      title={`Mark as ${STATUS_CONFIG[next].label}`}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all hover:opacity-80 ${cfg.bg} ${cfg.border} ${cfg.color}`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">{cfg.label}</span>
    </button>
  );
}

// Inline icon component to avoid import issues
function ClipboardListIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
  );
}
