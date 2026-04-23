"use client";

import { CheckCircle2, Clock, Circle, Pencil, Save, X } from "lucide-react";
import { useState } from "react";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";

export interface StepRow {
  id: string;
  stepNumber: number;
  description: string;
  status: Status;
  completedBy: string;
  remarks: string;
}

const STATUS_CFG = {
  PENDING:     { label: "Pending",     icon: Circle,       cls: "text-gray-400 bg-gray-50 border-gray-200" },
  IN_PROGRESS: { label: "In Progress", icon: Clock,        cls: "text-amber-500 bg-amber-50 border-amber-200" },
  COMPLETED:   { label: "Completed",   icon: CheckCircle2, cls: "text-emerald-500 bg-emerald-50 border-emerald-200" },
};
const ORDER: Status[] = ["PENDING", "IN_PROGRESS", "COMPLETED"];

interface Props {
  steps: StepRow[];
  onStatusChange: (id: string, status: Status) => void;
  onSaveDetails: (id: string, data: { completedBy: string; remarks: string }) => void;
}

export default function SectionSteps({ steps, onStatusChange, onSaveDetails }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ completedBy: "", remarks: "" });

  return (
    <div className="divide-y divide-gray-100">
      {steps.map(step => {
        const cfg = STATUS_CFG[step.status];
        const Icon = cfg.icon;
        const isEditing = editing === step.id;
        return (
          <div key={step.id} className={`px-5 py-3.5 ${step.status === "COMPLETED" ? "bg-emerald-50/30" : step.status === "IN_PROGRESS" ? "bg-amber-50/20" : ""}`}>
            <div className="flex items-start gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-gray-100 text-gray-400 text-[11px] font-bold flex items-center justify-center mt-0.5">
                {step.stepNumber}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-[13px] font-medium leading-snug ${step.status === "COMPLETED" ? "text-gray-400 line-through" : "text-gray-800"}`}>
                  {step.description}
                </p>
                {isEditing && (
                  <div className="mt-2 space-y-2">
                    <input
                      value={draft.completedBy}
                      onChange={e => setDraft(d => ({ ...d, completedBy: e.target.value }))}
                      placeholder="Completed by"
                      className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-[#2BBCC4] outline-none"
                    />
                    <textarea
                      value={draft.remarks}
                      onChange={e => setDraft(d => ({ ...d, remarks: e.target.value }))}
                      placeholder="Remarks / notes"
                      rows={2}
                      className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-[#2BBCC4] outline-none resize-none"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => { onSaveDetails(step.id, draft); setEditing(null); }}
                        className="flex items-center gap-1 px-2.5 py-1 bg-[#0F2B5B] text-white text-xs font-semibold rounded-lg"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                      <button onClick={() => setEditing(null)} className="px-2.5 py-1 text-xs text-gray-500 border border-gray-200 rounded-lg">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {!isEditing && (step.completedBy || step.remarks) && (
                  <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-gray-400">
                    {step.completedBy && <span>By: <span className="font-medium text-gray-600">{step.completedBy}</span></span>}
                    {step.remarks && <span>Note: <span className="font-medium text-gray-600">{step.remarks}</span></span>}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!isEditing && (
                  <button
                    onClick={() => { setEditing(step.id); setDraft({ completedBy: step.completedBy, remarks: step.remarks }); }}
                    className="p-1.5 text-gray-300 hover:text-[#2BBCC4] rounded-lg hover:bg-gray-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => onStatusChange(step.id, ORDER[(ORDER.indexOf(step.status) + 1) % 3])}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all hover:opacity-80 ${cfg.cls}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{cfg.label}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
