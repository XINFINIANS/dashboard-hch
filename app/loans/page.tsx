"use client";

import Shell from "@/components/shell";
import SectionSteps from "@/components/section-steps";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { MONTH_NAMES } from "@/lib/pathway-steps";
import { Landmark, Save, CheckCircle2, AlertCircle } from "lucide-react";

type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
interface Step { id: string; stepNumber: number; section: string; description: string; status: Status; completedBy: string; remarks: string; }
interface Account { id: string; accountName: string; accountType: string; stepNumber?: number | null; statementBalance?: number | null; qboBalance?: number | null; notes: string; }

const PRESET_LOANS = [
  { name: "Freedom Loan \u2013 3731", type: "LOAN", step: 15 },
  { name: "Freedom Loan \u2013 3762", type: "LOAN", step: 16 },
  { name: "Freedom Loan \u2013 3811", type: "LOAN", step: 17 },
  { name: "Freedom Loan \u2013 8715", type: "LOAN", step: 18 },
  { name: "Freedom Loan \u2013 4488", type: "LOAN", step: 19 },
  { name: "M&T Loan \u2013 5411/0018", type: "LOAN", step: 20 },
  { name: "M&T LOC \u2013 6001", type: "LOAN", step: 21 },
  { name: "GM Financial \u2013 9016", type: "LOAN", step: 22 },
  { name: "Guideline 401K Clearing", type: "LOAN", step: 23 },
  { name: "M&T \u2013 6274", type: "LOAN", step: 24 },
  { name: "M&T \u2013 6387", type: "LOAN", step: 25 },
  { name: "M&T \u2013 7706", type: "LOAN", step: 26 },
  { name: "M&T \u2013 7786", type: "LOAN", step: 27 },
];

export default function LoansPage() {
  return <Suspense fallback={null}><LoansPageInner /></Suspense>;
}

function LoansPageInner() {
  const searchParams = useSearchParams();
  const tid = searchParams.get("tid") ?? "";
  const [steps, setSteps] = useState<Step[]>([]);
  const [tracker, setTracker] = useState<{ month: number; year: number } | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { stmt: string; qbo: string }>>({});

  const load = useCallback(async () => {
    if (!tid) return;
    const [tRes, aRes] = await Promise.all([fetch(`/api/trackers/${tid}`), fetch(`/api/accounts?trackerId=${tid}`)]);
    const t = await tRes.json(); let a = await aRes.json();
    setTracker({ month: t.month, year: t.year });
    setSteps(t.steps.filter((s: Step) => s.section === "Loan Journal Entries"));

    const loanAccs = a.filter((ac: Account) => ac.accountType === "LOAN");
    if (loanAccs.length === 0) {
      await Promise.all(PRESET_LOANS.map(p =>
        fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trackerId: tid, accountName: p.name, accountType: p.type, stepNumber: p.step }) })
      ));
      const r2 = await fetch(`/api/accounts?trackerId=${tid}`);
      a = await r2.json();
    }
    const loans = a.filter((ac: Account) => ac.accountType === "LOAN");
    setAccounts(loans);
    const d: Record<string, { stmt: string; qbo: string }> = {};
    loans.forEach((ac: Account) => { d[ac.id] = { stmt: ac.statementBalance != null ? String(ac.statementBalance) : "", qbo: ac.qboBalance != null ? String(ac.qboBalance) : "" }; });
    setDrafts(d);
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
  const saveAccount = async (ac: Account) => {
    const d = drafts[ac.id];
    setSavingId(ac.id);
    await fetch(`/api/accounts/${ac.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statementBalance: d.stmt === "" ? null : Number(d.stmt), qboBalance: d.qbo === "" ? null : Number(d.qbo) }),
    });
    setTimeout(() => setSavingId(null), 1500);
  };

  const completed = steps.filter(s => s.status === "COMPLETED").length;
  const fmt = (v?: number | null) => v != null ? `$${v.toLocaleString()}` : "—";

  // Total loan exposure
  const totalStmt = accounts.reduce((s, a) => s + (a.statementBalance ?? 0), 0);
  const totalQBO = accounts.reduce((s, a) => s + (a.qboBalance ?? 0), 0);

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2B5B] flex items-center gap-2">
            <Landmark className="w-6 h-6 text-[#D97706]" /> Loan Accounts
          </h1>
          {tracker && <p className="text-sm text-gray-500 mt-0.5">{MONTH_NAMES[tracker.month - 1]} {tracker.year} · {completed}/{steps.length} steps complete</p>}
        </div>

        {/* Summary totals */}
        {totalStmt > 0 && (
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Total Loan Balance (Stmt)", value: fmt(totalStmt) },
              { label: "Total Loan Balance (QBO)", value: fmt(totalQBO) },
              { label: "Total Variance", value: fmt(Math.abs(totalStmt - totalQBO)), isVar: true, diff: Math.abs(totalStmt - totalQBO) },
            ].map(k => (
              <div key={k.label} className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm text-center">
                <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                <p className={`text-2xl font-black mt-1 ${k.isVar ? (k.diff! < 1 ? "text-emerald-600" : "text-red-600") : "text-[#0F2B5B]"}`}>{k.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Loan balance table */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Loan Balances</p>
            </div>
            <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto">
              {accounts.map(ac => {
                const d = drafts[ac.id] ?? { stmt: "", qbo: "" };
                const diff = ac.statementBalance != null && ac.qboBalance != null ? Math.abs(ac.statementBalance - ac.qboBalance) : null;
                const matched = diff !== null && diff < 0.01;
                return (
                  <div key={ac.id} className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {matched ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : diff != null ? <AlertCircle className="w-3.5 h-3.5 text-amber-400" /> : <div className="w-3.5 h-3.5 rounded-full border-2 border-gray-200" />}
                        <span className="text-xs font-semibold text-[#0F2B5B]">{ac.accountName}</span>
                      </div>
                      <button onClick={() => saveAccount(ac)}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${savingId === ac.id ? "bg-emerald-500 text-white" : "bg-[#0F2B5B] text-white hover:bg-[#1A3F7A]"}`}>
                        <Save className="w-3 h-3" /> {savingId === ac.id ? "✓" : "Save"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="number" value={d.stmt} onChange={e => setDrafts(p => ({ ...p, [ac.id]: { ...d, stmt: e.target.value } }))}
                        placeholder="Statement $" className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#0F2B5B] focus:ring-1 focus:ring-[#2BBCC4] outline-none" />
                      <input type="number" value={d.qbo} onChange={e => setDrafts(p => ({ ...p, [ac.id]: { ...d, qbo: e.target.value } }))}
                        placeholder="QBO $" className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#0F2B5B] focus:ring-1 focus:ring-[#2BBCC4] outline-none" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Steps */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Journal Entry Steps</p>
            </div>
            <div className="max-h-[500px] overflow-y-auto">
              <SectionSteps steps={steps} onStatusChange={changeStatus} onSaveDetails={saveDetails} />
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
