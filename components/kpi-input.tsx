"use client";

import { useState } from "react";
import { Save, Check } from "lucide-react";

interface Field { key: string; label: string; prefix?: string; type?: "number" | "integer"; }

interface Props {
  fields: Field[];
  values: Record<string, number | null>;
  onSave: (data: Record<string, number | null>) => Promise<void>;
}

export default function KpiInput({ fields, values, onSave }: Props) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map(f => [f.key, values[f.key] != null ? String(values[f.key]) : ""]))
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    const data: Record<string, number | null> = {};
    fields.forEach(f => {
      const v = draft[f.key];
      data[f.key] = v === "" ? null : Number(v);
    });
    await onSave(data);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map(f => (
          <div key={f.key}>
            <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">{f.label}</label>
            <div className="relative">
              {f.prefix && (
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">{f.prefix}</span>
              )}
              <input
                type="number"
                value={draft[f.key]}
                onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))}
                placeholder="—"
                className={`w-full border border-gray-200 rounded-xl py-2.5 text-sm font-semibold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none ${f.prefix ? "pl-7 pr-3" : "px-3"}`}
              />
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={handleSave}
        disabled={saving}
        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
          saved ? "bg-emerald-500 text-white" : "bg-[#0F2B5B] text-white hover:bg-[#1A3F7A]"
        } disabled:opacity-60`}
      >
        {saved ? <><Check className="w-3.5 h-3.5" /> Saved</> : saving ? "Saving…" : <><Save className="w-3.5 h-3.5" /> Save KPIs</>}
      </button>
    </div>
  );
}
