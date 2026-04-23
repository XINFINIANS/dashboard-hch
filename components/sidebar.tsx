"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import {
  LayoutDashboard, FileText, CreditCard, TrendingUp, Landmark,
  Building2, TrendingDown, BarChart2, ClipboardList, History,
  ChevronLeft, ChevronRight, ChevronDown, Layers, GitMerge,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { CLIENTS } from "@/lib/clients";

const STORAGE_KEY = "pathway-sidebar-collapsed";

const NAV_SECTIONS = [
  {
    label: "Dashboard",
    items: [
      { href: "/overview",    label: "Overview",             icon: LayoutDashboard },
    ],
  },
  {
    label: "Financials",
    items: [
      { href: "/invoices",       label: "Invoices",             icon: FileText },
      { href: "/payments",       label: "Payments",             icon: CreditCard },
      { href: "/receivables",    label: "Account Receivables",  icon: TrendingUp },
      { href: "/payables",       label: "Account Payables",     icon: TrendingDown },
      { href: "/reconciliation", label: "Reconciliation",       icon: GitMerge },
    ],
  },
  {
    label: "Banking",
    items: [
      { href: "/banks",       label: "Banks & Credit Cards", icon: Building2 },
      { href: "/loans",       label: "Loan Accounts",        icon: Landmark },
      { href: "/deposits",    label: "Deposit Workings",     icon: Layers },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/reporting",   label: "Reporting",            icon: BarChart2 },
    ],
  },
  {
    label: "Tracker",
    items: [
      { href: "/tracker",     label: "Full Checklist",       icon: ClipboardList },
      { href: "/history",     label: "History",              icon: History },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "true") setCollapsed(true);
  }, []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(STORAGE_KEY, String(next));
  };

  const tid = searchParams.get("tid") ?? "";
  const month = searchParams.get("month") ?? "";
  const year = searchParams.get("year") ?? "";
  const client = searchParams.get("client") ?? CLIENTS[0].id;

  const buildHref = (base: string) => {
    const p = new URLSearchParams();
    if (tid) p.set("tid", tid);
    if (month) p.set("month", month);
    if (year) p.set("year", year);
    if (client) p.set("client", client);
    const qs = p.toString();
    return qs ? `${base}?${qs}` : base;
  };

  const handleClientChange = useCallback((clientId: string) => {
    const p = new URLSearchParams(searchParams.toString());
    p.set("client", clientId);
    router.push(`${pathname}?${p.toString()}`);
  }, [searchParams, router, pathname]);

  const currentClient = CLIENTS.find(c => c.id === client) ?? CLIENTS[0];
  const initials = currentClient.name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

  const w = collapsed ? 64 : 240;

  return (
    <>
      <div className="shrink-0 transition-[width] duration-300" style={{ width: w }} />

      <aside
        className="fixed top-0 bottom-0 left-0 z-40 flex flex-col overflow-hidden transition-[width] duration-300 border-r border-gray-200/80 bg-gradient-to-b from-white via-white to-[#FAFBFC]"
        style={{ width: w }}
      >
        {/* Infin Portal brand */}
        <div className={`shrink-0 flex items-center gap-2.5 ${collapsed ? "justify-center py-4 px-2" : "px-4 py-3"}`}>
          <Image
            src="/infin-logo.svg"
            alt="Infin"
            width={collapsed ? 38 : 48}
            height={collapsed ? 38 : 48}
            className="shrink-0"
          />
          {!collapsed && (
            <div className="leading-tight">
              <span className="text-[15px] font-bold text-[#0F2B5B] tracking-tight">INFIN</span>
              <span className="text-[10px] block text-[#2BBCC4] font-medium -mt-0.5 tracking-wider">PORTAL</span>
            </div>
          )}
        </div>

        <div className={`${collapsed ? "mx-2" : "mx-4"} h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent`} />

        {/* Client selector */}
        <div className={`shrink-0 ${collapsed ? "py-3 flex flex-col items-center gap-2" : "px-4 py-3"}`}>
          {collapsed ? (
            <div title={currentClient.name}>
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2BBCC4] via-[#1A8A9E] to-[#0F2B5B] flex items-center justify-center text-white text-[11px] font-bold ring-2 ring-white shadow-md">
                {initials}
              </div>
            </div>
          ) : (
            <div>
              <p className="text-[9px] font-bold uppercase tracking-widest text-[#0F2B5B]/40 mb-1.5">Client</p>
              <div className="relative">
                <select
                  value={client}
                  onChange={e => handleClientChange(e.target.value)}
                  className="w-full appearance-none bg-[#F0F7FF] border border-[#2BBCC4]/30 rounded-xl pl-3 pr-7 py-2 text-[12px] font-bold text-[#0F2B5B] focus:ring-2 focus:ring-[#2BBCC4] outline-none cursor-pointer"
                >
                  {CLIENTS.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-[#2BBCC4] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}
          {/* Collapse toggle */}
          <button
            onClick={toggle}
            className={`flex items-center justify-center rounded-md text-gray-400 hover:text-[#0F2B5B] hover:bg-gray-100 transition-all ${collapsed ? "w-7 h-7" : "absolute right-3 top-[5.5rem] w-6 h-6"}`}
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className={`${collapsed ? "mx-2" : "mx-4"} h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent`} />

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3">
          {NAV_SECTIONS.map((section, sIdx) => (
            <div key={section.label} className={sIdx > 0 ? "mt-4" : ""}>
              {!collapsed && (
                <div className="px-4 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F2B5B]/30">{section.label}</span>
                </div>
              )}
              <div className="px-2 space-y-0.5">
                {section.items.map(item => {
                  const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <div key={item.href} className="relative group">
                      {isActive && !collapsed && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 rounded-r-full bg-[#2BBCC4]" />
                      )}
                      <Link
                        href={buildHref(item.href)}
                        className={`flex items-center rounded-xl transition-all duration-200 ${
                          collapsed ? "justify-center w-10 h-10 mx-auto" : "gap-3 px-3 h-9"
                        } ${
                          isActive
                            ? "bg-[#0F2B5B] text-white shadow-[0_1px_3px_rgba(15,43,91,0.3),0_4px_12px_rgba(15,43,91,0.15)]"
                            : "text-gray-500 hover:bg-gray-100 hover:text-[#0F2B5B]"
                        }`}
                      >
                        <item.icon className={`w-[17px] h-[17px] shrink-0 ${isActive ? "text-white" : "text-gray-400 group-hover:text-[#0F2B5B]"}`} />
                        {!collapsed && (
                          <span className={`text-[12.5px] leading-none ${isActive ? "font-semibold" : "font-medium"}`}>
                            {item.label}
                          </span>
                        )}
                      </Link>
                      {collapsed && (
                        <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-[#0F2B5B] text-white text-[11px] font-medium rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 pointer-events-none shadow-lg">
                          {item.label}
                          <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0F2B5B]" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
