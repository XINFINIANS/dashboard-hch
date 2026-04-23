"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Building2, CreditCard, FolderOpen, Search, Settings,
  ChevronRight, FileText, AlertCircle, Loader2, RefreshCw,
  TrendingUp, TrendingDown, Minus, ArrowDownLeft, ArrowUpRight,
} from "lucide-react";
import type { StatementResult, Transaction } from "@/app/api/parse-bank-pdf/route";

/* ═══════════════════════════════════════════════════════════════
   TYPES
═══════════════════════════════════════════════════════════════ */
type AccountType = "BANK" | "CREDIT_CARD" | "LOAN" | "OTHER";

interface AccountFile {
  accountKey: string;   // "BANKS/Freedom Chk-2292"
  accountName: string;  // "Freedom Chk-2292"
  category: string;     // "BANKS"
  file: File;
  year: number;
  month: number;        // 1–12 from filename
  label: string;        // "Apr 2025"
}

interface AccountInfo {
  key: string;
  name: string;
  category: string;
  type: AccountType;
  files: AccountFile[];
}

type ParseCache = Record<string, { status: "loading" | "done" | "error"; data?: StatementResult; error?: string }>;

/* ═══════════════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════════════ */
const fmt = (v: number | null) =>
  v != null ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(v) : "—";

const fmtDate = (s: string) => {
  const d = new Date(s + "T00:00:00");
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function autoType(category: string): AccountType {
  const c = category.toUpperCase();
  if (c.includes("BANK")) return "BANK";
  if (c.includes("CREDIT")) return "CREDIT_CARD";
  if (c.includes("LOAN") || c.includes("LIABILIT") || c.includes("FORD") || c.includes("FINANCING")) return "LOAN";
  return "OTHER";
}

function fileMonthYear(filename: string): { year: number; month: number } {
  // Filename pattern: YYYYMMDD-*.pdf or YYYYMM-*.pdf
  const m = filename.match(/^(\d{4})(\d{2})\d{0,2}[-_]/);
  if (m) return { year: parseInt(m[1]), month: parseInt(m[2]) };
  return { year: new Date().getFullYear(), month: new Date().getMonth() + 1 };
}

const TYPES: { value: AccountType; label: string }[] = [
  { value: "BANK",        label: "Bank Account" },
  { value: "CREDIT_CARD", label: "Credit Card" },
  { value: "LOAN",        label: "Loan / Liability" },
  { value: "OTHER",       label: "Other" },
];

const TYPE_ICON: Record<AccountType, React.ElementType> = {
  BANK: Building2,
  CREDIT_CARD: CreditCard,
  LOAN: TrendingDown,
  OTHER: FileText,
};

const TYPE_COLOR: Record<AccountType, string> = {
  BANK:        "text-[#0F2B5B]",
  CREDIT_CARD: "text-purple-600",
  LOAN:        "text-orange-600",
  OTHER:       "text-gray-500",
};

/* ═══════════════════════════════════════════════════════════════
   TRANSACTION TABLE
═══════════════════════════════════════════════════════════════ */
function TxnTable({ transactions, format }: { transactions: Transaction[]; format: string }) {
  const [query, setQuery] = useState("");

  const filtered = query.trim()
    ? transactions.filter(t => {
        const q = query.toLowerCase();
        return (
          t.description.toLowerCase().includes(q) ||
          (t.credit > 0 && fmt(t.credit).toLowerCase().includes(q)) ||
          (t.debit > 0 && fmt(t.debit).toLowerCase().includes(q)) ||
          String(t.credit || t.debit).includes(q) ||
          t.date.includes(q)
        );
      })
    : transactions;

  const isCreditCard = format === "amex";
  const debitLabel   = isCreditCard ? "Charge" : "Withdrawal";
  const creditLabel  = isCreditCard ? "Payment" : "Deposit";

  return (
    <div>
      {/* Search */}
      <div className="px-4 py-2 border-b border-gray-100 flex items-center gap-2 bg-gray-50/60">
        <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search by description or amount…"
          className="flex-1 text-xs bg-transparent outline-none text-[#0F2B5B] placeholder:text-gray-400"
        />
        {query && <button onClick={() => setQuery("")} className="text-[10px] text-gray-400 hover:text-gray-600">✕</button>}
        <span className="text-[10px] text-gray-400">{filtered.length} transaction{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-gray-400 text-sm">
          {query ? "No transactions match your search." : "No transactions found."}
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2.5 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider w-28">Date</th>
                <th className="px-4 py-2.5 text-left text-[9px] font-bold text-gray-400 uppercase tracking-wider">Description</th>
                <th className="px-4 py-2.5 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider w-28 text-emerald-600">{creditLabel}</th>
                <th className="px-4 py-2.5 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider w-28 text-red-500">{debitLabel}</th>
                <th className="px-4 py-2.5 text-right text-[9px] font-bold text-gray-400 uppercase tracking-wider w-28">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((t, i) => (
                <tr key={i} className={`hover:bg-gray-50/60 ${t.credit > 0 ? "bg-emerald-50/20" : ""}`}>
                  <td className="px-4 py-2 text-gray-500 whitespace-nowrap font-mono text-[11px]">{fmtDate(t.date)}</td>
                  <td className="px-4 py-2 text-gray-700 max-w-xs truncate" title={t.description}>{t.description}</td>
                  <td className="px-4 py-2 text-right font-semibold text-emerald-600">
                    {t.credit > 0 ? fmt(t.credit) : ""}
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-red-500">
                    {t.debit > 0 ? fmt(t.debit) : ""}
                  </td>
                  <td className="px-4 py-2 text-right font-bold text-[#0F2B5B]">
                    {t.balance != null ? fmt(t.balance) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════ */
export default function BankStatementsContent() {
  const folderInputRef = useRef<HTMLInputElement>(null!);
  const [rootName, setRootName] = useState<string | null>(null);
  const [allAccountFiles, setAllAccountFiles] = useState<AccountFile[]>([]);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [typeOverrides, setTypeOverrides] = useState<Record<string, AccountType>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number>(0);
  const [selectedYear, setSelectedYear] = useState<number>(0);
  const [sidebarTab, setSidebarTab] = useState<"accounts" | "settings">("accounts");
  const [parseCache, setParseCache] = useState<ParseCache>({});

  /* ── Load type overrides from localStorage ── */
  useEffect(() => {
    try {
      const saved = localStorage.getItem("bankStmtTypes");
      if (saved) setTypeOverrides(JSON.parse(saved));
    } catch { /* ignore */ }
  }, []);

  const saveTypeOverrides = (next: Record<string, AccountType>) => {
    setTypeOverrides(next);
    localStorage.setItem("bankStmtTypes", JSON.stringify(next));
  };

  /* ── Folder selection ── */
  function onFolderSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const pdfs = files.filter(f => f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length === 0) return;

    // Infer root folder name from first file's webkitRelativePath
    const firstPath = (pdfs[0] as File & { webkitRelativePath?: string }).webkitRelativePath ?? pdfs[0].name;
    const segs0 = firstPath.split(/[/\\]/);
    setRootName(segs0[0] ?? "Folder");

    const accountFiles: AccountFile[] = [];

    for (const file of pdfs) {
      const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? file.name;
      const segs = relPath.split(/[/\\]/);
      // segs: [root, category, account, ...maybe year..., filename]
      if (segs.length < 3) continue;
      const category    = segs[1] ?? "Unknown";
      const accountName = segs[2] ?? "Unknown";
      const accountKey  = `${category}/${accountName}`;
      const { year, month } = fileMonthYear(file.name);
      accountFiles.push({
        accountKey,
        accountName,
        category,
        file,
        year,
        month,
        label: `${MONTH_NAMES[month - 1]} ${year}`,
      });
    }

    setAllAccountFiles(accountFiles);

    // Build unique accounts
    const accMap = new Map<string, AccountInfo>();
    for (const af of accountFiles) {
      if (!accMap.has(af.accountKey)) {
        accMap.set(af.accountKey, {
          key: af.accountKey,
          name: af.accountName,
          category: af.category,
          type: typeOverrides[af.accountKey] ?? autoType(af.category),
          files: [],
        });
      }
      accMap.get(af.accountKey)!.files.push(af);
    }
    // Sort files within each account by year/month desc
    for (const acc of accMap.values()) {
      acc.files.sort((a, b) => b.year !== a.year ? b.year - a.year : b.month - a.month);
    }
    const sorted = [...accMap.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    setAccounts(sorted);
    setSelectedKey(null);
    setParseCache({});
    // Auto-select first account
    if (sorted.length > 0) {
      const first = sorted[0];
      setSelectedKey(first.key);
      if (first.files.length > 0) {
        setSelectedYear(first.files[0].year);
        setSelectedMonth(first.files[0].month);
      }
    }
  }

  /* ── Select account ── */
  function selectAccount(key: string) {
    setSelectedKey(key);
    const acc = accounts.find(a => a.key === key);
    if (acc?.files.length) {
      setSelectedYear(acc.files[0].year);
      setSelectedMonth(acc.files[0].month);
    }
  }

  /* ── Parse the selected statement ── */
  const selectedAcc    = accounts.find(a => a.key === selectedKey);
  const selectedFile   = selectedAcc?.files.find(f => f.year === selectedYear && f.month === selectedMonth);
  const parseCacheKey  = selectedFile ? `${selectedKey}/${selectedFile.label}` : "";

  const parseStatement = useCallback(async (af: AccountFile, cacheKey: string) => {
    setParseCache(p => ({ ...p, [cacheKey]: { status: "loading" } }));
    try {
      const fd = new FormData();
      fd.append("file", af.file);
      fd.append("year", String(af.year));
      const res = await fetch("/api/parse-bank-pdf", { method: "POST", body: fd });
      if (!res.ok) throw new Error(await res.text());
      const data: StatementResult = await res.json();
      setParseCache(p => ({ ...p, [cacheKey]: { status: "done", data } }));
    } catch (e) {
      setParseCache(p => ({ ...p, [cacheKey]: { status: "error", error: String(e) } }));
    }
  }, []);

  useEffect(() => {
    if (!selectedFile || !parseCacheKey) return;
    if (parseCache[parseCacheKey]) return; // already cached
    parseStatement(selectedFile, parseCacheKey);
  }, [selectedFile, parseCacheKey, parseCache, parseStatement]);

  const parseState = parseCacheKey ? parseCache[parseCacheKey] : undefined;

  /* ── Type override change ── */
  function changeType(key: string, type: AccountType) {
    const next = { ...typeOverrides, [key]: type };
    saveTypeOverrides(next);
    setAccounts(prev => prev.map(a => a.key === key ? { ...a, type } : a));
  }

  /* ── Group accounts by type for sidebar ── */
  const banks   = accounts.filter(a => a.type === "BANK");
  const ccs     = accounts.filter(a => a.type === "CREDIT_CARD");
  const loans   = accounts.filter(a => a.type === "LOAN");
  const others  = accounts.filter(a => a.type === "OTHER");

  /* ── Grouped years for selected account ── */
  const availableYears = selectedAcc
    ? [...new Set(selectedAcc.files.map(f => f.year))].sort((a, b) => b - a)
    : [];

  /* ── Summary ── */
  const stmtData = parseState?.data;

  /* ══════════════════ NO FOLDER LOADED ══════════════════ */
  if (!rootName) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-5 text-gray-400">
        <FolderOpen className="w-14 h-14 text-gray-200" />
        <div className="text-center space-y-1 max-w-sm">
          <p className="text-base font-bold text-gray-600">Upload your bank statements folder</p>
          <p className="text-sm">Select the folder containing your bank and credit card statement PDFs. The structure will be auto-detected.</p>
          <p className="text-xs text-gray-300 mt-2">Expected structure: Root / Category / Account / Year / PDFs</p>
        </div>
        <button
          onClick={() => folderInputRef.current?.click()}
          className="flex items-center gap-2 px-6 py-3 bg-[#0F2B5B] text-white text-sm font-bold rounded-xl hover:bg-[#1A3F7A] transition-colors shadow-sm"
        >
          <FolderOpen className="w-4 h-4" /> Choose Folder
        </button>
        <input
          ref={folderInputRef}
          type="file"
          className="hidden"
          // @ts-expect-error webkitdirectory is non-standard
          webkitdirectory="true"
          multiple
          onChange={onFolderSelected}
        />
      </div>
    );
  }

  /* ══════════════════ FOLDER LOADED ══════════════════ */
  return (
    <div className="flex gap-4 min-h-[600px]">

      {/* ── SIDEBAR ──────────────────────────────────────── */}
      <div className="w-56 shrink-0 flex flex-col gap-0 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">

        {/* Folder info + change button */}
        <div className="px-3 py-3 border-b border-gray-100 bg-gray-50/60">
          <div className="flex items-center gap-1.5 mb-1">
            <FolderOpen className="w-3.5 h-3.5 text-[#2BBCC4]" />
            <p className="text-[10px] font-bold text-[#0F2B5B] truncate">{rootName}</p>
          </div>
          <p className="text-[10px] text-gray-400">{accounts.length} accounts · {allAccountFiles.length} PDFs</p>
          <button
            onClick={() => folderInputRef.current?.click()}
            className="mt-1.5 text-[10px] text-[#2BBCC4] font-semibold hover:underline"
          >
            Change folder
          </button>
        </div>

        {/* Tab bar */}
        <div className="flex border-b border-gray-100">
          {(["accounts", "settings"] as const).map(t => (
            <button key={t} onClick={() => setSidebarTab(t)}
              className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors ${sidebarTab === t ? "border-b-2 border-[#2BBCC4] text-[#0F2B5B]" : "text-gray-400"}`}>
              {t === "accounts" ? "Accounts" : <span className="flex items-center justify-center gap-1"><Settings className="w-3 h-3" />Settings</span>}
            </button>
          ))}
        </div>

        {/* Accounts list */}
        {sidebarTab === "accounts" && (
          <div className="flex-1 overflow-y-auto py-2">
            {[
              { label: "Banks", list: banks, type: "BANK" as const },
              { label: "Credit Cards", list: ccs, type: "CREDIT_CARD" as const },
              { label: "Loans", list: loans, type: "LOAN" as const },
              { label: "Other", list: others, type: "OTHER" as const },
            ].filter(g => g.list.length > 0).map(g => (
              <div key={g.label} className="mb-1">
                <p className="px-3 py-1 text-[9px] font-black text-gray-400 uppercase tracking-wider">{g.label}</p>
                {g.list.map(acc => {
                  const Icon = TYPE_ICON[acc.type];
                  const active = acc.key === selectedKey;
                  return (
                    <button key={acc.key} onClick={() => { selectAccount(acc.key); setSidebarTab("accounts"); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left transition-colors ${active ? "bg-[#0F2B5B]/8 border-l-2 border-[#2BBCC4]" : "hover:bg-gray-50 border-l-2 border-transparent"}`}>
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? TYPE_COLOR[acc.type] : "text-gray-400"}`} />
                      <span className={`text-[11px] font-semibold truncate ${active ? "text-[#0F2B5B]" : "text-gray-600"}`}>{acc.name}</span>
                      {active && <ChevronRight className="w-3 h-3 text-[#2BBCC4] ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* Settings tab */}
        {sidebarTab === "settings" && (
          <div className="flex-1 overflow-y-auto py-2">
            <p className="px-3 py-2 text-[10px] text-gray-400">Assign type to each detected account:</p>
            {accounts.map(acc => (
              <div key={acc.key} className="px-3 py-2 border-b border-gray-50 last:border-0">
                <p className="text-[11px] font-semibold text-[#0F2B5B] truncate mb-1" title={acc.name}>{acc.name}</p>
                <p className="text-[9px] text-gray-400 mb-1.5">{acc.category}</p>
                <select
                  value={acc.type}
                  onChange={e => changeType(acc.key, e.target.value as AccountType)}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1 text-[11px] text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none bg-white"
                >
                  {TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── MAIN AREA ────────────────────────────────────── */}
      <div className="flex-1 min-w-0 space-y-4">

        {!selectedAcc ? (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-12 text-center text-gray-400">
            <Building2 className="w-10 h-10 text-gray-200 mx-auto mb-2" />
            <p className="text-sm font-semibold text-gray-500">Select an account from the sidebar</p>
          </div>
        ) : (
          <>
            {/* Account header */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4 flex items-center gap-3">
              {(() => {
                const Icon = TYPE_ICON[selectedAcc.type];
                return <Icon className={`w-5 h-5 ${TYPE_COLOR[selectedAcc.type]}`} />;
              })()}
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-bold text-[#0F2B5B] truncate">{selectedAcc.name}</h2>
                <p className="text-xs text-gray-400">{selectedAcc.category} · {TYPES.find(t => t.value === selectedAcc.type)?.label}</p>
              </div>
              <span className="text-[11px] text-gray-400">{selectedAcc.files.length} statement{selectedAcc.files.length !== 1 ? "s" : ""}</span>
            </div>

            {/* Year / Month selector */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4 space-y-3">
              {availableYears.map(yr => {
                const monthsInYear = selectedAcc.files
                  .filter(f => f.year === yr)
                  .sort((a, b) => a.month - b.month);
                return (
                  <div key={yr} className="space-y-1.5">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider">{yr}</p>
                    <div className="flex flex-wrap gap-2">
                      {monthsInYear.map(f => {
                        const active = f.year === selectedYear && f.month === selectedMonth;
                        const ck = `${selectedKey}/${f.label}`;
                        const cached = parseCache[ck];
                        return (
                          <button
                            key={f.label}
                            onClick={() => { setSelectedYear(f.year); setSelectedMonth(f.month); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                              active
                                ? "bg-[#0F2B5B] text-white shadow-sm"
                                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                            }`}
                          >
                            {f.label}
                            {cached?.status === "done" && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                            {cached?.status === "error" && <span className="w-1.5 h-1.5 rounded-full bg-red-400" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Statement content */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">

              {/* Loading */}
              {parseState?.status === "loading" && (
                <div className="flex items-center justify-center gap-3 py-16 text-gray-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#2BBCC4]" />
                  <span className="text-sm font-semibold">Parsing PDF…</span>
                </div>
              )}

              {/* Error */}
              {parseState?.status === "error" && (
                <div className="p-6 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-red-700">Failed to parse PDF</p>
                    <p className="text-xs text-red-600">{parseState.error}</p>
                    <button onClick={() => { setParseCache(p => { const n = {...p}; delete n[parseCacheKey]; return n; }); }}
                      className="flex items-center gap-1 mt-2 text-xs font-semibold text-[#2BBCC4] hover:underline">
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  </div>
                </div>
              )}

              {/* Success */}
              {parseState?.status === "done" && stmtData && (
                <>
                  {/* Summary cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-0 border-b border-gray-100">
                    {[
                      {
                        label: selectedAcc.type === "CREDIT_CARD" ? "Prev Balance" : "Opening Balance",
                        value: fmt(stmtData.openingBalance),
                        icon: Minus,
                        color: "text-gray-600",
                        bg: "bg-gray-50",
                      },
                      {
                        label: selectedAcc.type === "CREDIT_CARD" ? "New Balance" : "Closing Balance",
                        value: fmt(stmtData.closingBalance),
                        icon: stmtData.closingBalance != null && stmtData.openingBalance != null
                          ? stmtData.closingBalance >= stmtData.openingBalance ? TrendingUp : TrendingDown
                          : Minus,
                        color: stmtData.closingBalance != null && stmtData.openingBalance != null
                          ? stmtData.closingBalance >= stmtData.openingBalance ? "text-emerald-600" : "text-red-600"
                          : "text-[#0F2B5B]",
                        bg: "bg-white",
                      },
                      {
                        label: selectedAcc.type === "CREDIT_CARD" ? "Payments" : "Total Deposits",
                        value: fmt(stmtData.totalDeposits),
                        icon: ArrowDownLeft,
                        color: "text-emerald-600",
                        bg: "bg-emerald-50/40",
                      },
                      {
                        label: selectedAcc.type === "CREDIT_CARD" ? "Total Charges" : "Total Withdrawals",
                        value: fmt(stmtData.totalWithdrawals),
                        icon: ArrowUpRight,
                        color: "text-red-500",
                        bg: "bg-red-50/40",
                      },
                    ].map((c, i) => (
                      <div key={i} className={`${c.bg} p-4 ${i < 3 ? "border-r border-gray-100" : ""}`}>
                        <div className="flex items-center gap-1.5 mb-1">
                          <c.icon className={`w-3.5 h-3.5 ${c.color}`} />
                          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">{c.label}</p>
                        </div>
                        <p className={`text-lg font-black ${c.color}`}>{c.value}</p>
                        {stmtData.period && i === 1 && (
                          <p className="text-[10px] text-gray-400 mt-0.5">{stmtData.period}</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Transactions */}
                  {stmtData.transactions.length > 0 ? (
                    <TxnTable transactions={stmtData.transactions} format={stmtData.format} />
                  ) : (
                    <div className="py-12 text-center text-gray-400 text-sm">
                      <FileText className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                      <p>No transactions could be extracted from this PDF.</p>
                      <p className="text-xs mt-1 text-gray-300">The statement format may not be fully supported yet.</p>
                    </div>
                  )}
                </>
              )}

              {/* Not yet parsed */}
              {!parseState && (
                <div className="py-16 text-center text-gray-400 text-sm">
                  <Loader2 className="w-6 h-6 text-gray-200 mx-auto mb-2 animate-spin" />
                  <p>Loading statement…</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Hidden folder input */}
      <input
        ref={folderInputRef}
        type="file"
        className="hidden"
        // @ts-expect-error webkitdirectory is non-standard
        webkitdirectory="true"
        multiple
        onChange={onFolderSelected}
      />
    </div>
  );
}
