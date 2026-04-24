# BLUEPRINT — Infin Portal: Pathway Dashboard (HCh)

> **Purpose:** This file is the single source of truth for the Pathway Dashboard application built for Hampden County HVAC. Any Claude Code instance reading this file on a fresh machine (after cloning the repo from https://github.com/XINFINIANS/dashboard-hch) must be able to understand, extend, debug, or fully rebuild every feature without seeing any other documentation.

---

## 1. QUICK START (Fresh Machine)

```bash
# Prerequisites: Node.js v18+
git clone https://github.com/XINFINIANS/dashboard-hch.git
cd dashboard-hch

# Create environment file
echo 'DATABASE_URL="file:./prisma/pathway.db"' > .env

# Install dependencies
npm install

# Initialize database (creates pathway.db and all tables)
npx prisma generate
npx prisma db push

# Run development server
npm run dev
# Open http://localhost:3000
```

Useful npm scripts:
- `npm run dev` — start Next.js dev server
- `npm run build` — production build
- `npm run start` — run production build
- `npm run db:push` — push schema changes to SQLite
- `npm run db:studio` — open Prisma Studio (GUI for the database)

---

## 2. TECH STACK (Exact versions)

```json
{
  "next": "16.2.3",
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "@prisma/client": "^6.0.0",
  "prisma": "^6.0.0",
  "pdf-parse": "^2.4.5",
  "recharts": "^3.8.1",
  "xlsx": "^0.18.5",
  "lucide-react": "^0.577.0",
  "tailwindcss": "^4",
  "@tailwindcss/postcss": "^4",
  "typescript": "^5"
}
```

Key architecture decisions:
- **Next.js App Router only** — no `pages/` directory anywhere
- **SQLite via Prisma** — `file:./prisma/pathway.db`, no external database
- **Tailwind CSS 4** — uses `@import "tailwindcss"` syntax (NOT `@tailwind base/components/utilities`)
- **No authentication** — completely open, no login system, no NextAuth
- **pdf-parse is server-side only** — never import in client components; use `require()` inside API route handlers
- **SheetJS (xlsx) is client-side only** — used in browser components for file parsing
- **recharts** — all charts use `ResponsiveContainer`

---

## 3. DESIGN SYSTEM & COLORS

| Token | Value | Usage |
|-------|-------|-------|
| Navy | `#0F2B5B` | Primary text, active nav, primary buttons, headings |
| Teal | `#2BBCC4` | Accent, active indicators, secondary buttons, links |
| Background | `#F5F7FA` | Page background (`--bg` CSS variable) |
| Body text | `#1F2937` | Default text color |

### CSS Variables (in `app/globals.css`)
```css
@import "tailwindcss";

:root {
  --navy: #0F2B5B;
  --teal: #2BBCC4;
  --bg: #F5F7FA;
}

* { box-sizing: border-box; }

body {
  background: var(--bg);
  color: #1F2937;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

/* Custom scrollbar */
::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: #D1D5DB; border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: #9CA3AF; }
```

### Component Styling Patterns

**Card:** `bg-white rounded-2xl border border-gray-200 shadow-sm p-5`

**Primary Button (Navy):**
```
bg-[#0F2B5B] text-white rounded-xl px-4 py-2.5 text-sm font-semibold
hover:bg-[#1A3F7A] transition-colors shadow-sm
```

**Teal Button:**
```
bg-[#2BBCC4] text-white rounded-xl px-4 py-2.5 text-sm font-semibold
hover:opacity-80 transition-colors
```

**Table Headers:**
```
text-[9px] font-bold text-gray-400 uppercase tracking-wider bg-gray-50
```

**Status Badges (inline-flex):**
- Matched: `bg-emerald-100 text-emerald-700 border-emerald-200`
- Review: `bg-amber-100 text-amber-700 border-amber-200`
- Unmatched: `bg-red-100 text-red-600 border-red-200`
- QBO Only: `bg-gray-100 text-gray-500 border-gray-200`

**Active Nav Item:** `bg-[#0F2B5B] text-white` with a `3px` teal left-border indicator (absolutely positioned `w-[3px] h-6 rounded-r-full bg-[#2BBCC4]`)

**Section progress bars:**
- In-progress: gradient `linear-gradient(90deg,#0F2B5B,#2BBCC4)`
- Completed (100%): `#10B981` (emerald)

### Section Color Map (used on Overview + Tracker pages)
```typescript
{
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
}
```

---

## 4. FILE STRUCTURE

```
project-root/
├── .env                              ← DATABASE_URL="file:./prisma/pathway.db"
├── next.config.ts                    ← empty NextConfig (no special options)
├── tsconfig.json                     ← standard Next.js TS config with @/ path alias
├── postcss.config.mjs                ← Tailwind 4 PostCSS plugin
├── package.json
├── prisma/
│   ├── schema.prisma                 ← full DB schema (see Section 5)
│   └── pathway.db                   ← SQLite database file (gitignored)
├── public/
│   └── infin-logo.svg                ← Infin Portal logo (navy/teal)
├── app/
│   ├── layout.tsx                    ← root layout (just sets metadata + <html><body>)
│   ├── globals.css                   ← Tailwind + CSS vars + scrollbar
│   ├── page.tsx                      ← redirects to /overview
│   ├── overview/page.tsx             ← dashboard KPIs, charts, section progress
│   ├── invoices/page.tsx             ← invoice table from ReconContext
│   ├── payments/page.tsx             ← payments table from ReconContext
│   ├── receivables/page.tsx          ← AR aging buckets
│   ├── payables/page.tsx             ← AP aging buckets
│   ├── reconciliation/page.tsx       ← ST↔QBO recon (3 tabs)
│   ├── banks/page.tsx                ← Banks & CCs (Balances + Statements tabs)
│   ├── loans/page.tsx                ← loan accounts
│   ├── deposits/page.tsx             ← deposit workings
│   ├── reporting/page.tsx            ← P&L reporting
│   ├── tracker/page.tsx              ← full 59-step checklist
│   ├── history/page.tsx              ← past tracker periods
│   └── api/
│       ├── trackers/
│       │   ├── route.ts              ← GET (list), POST (create)
│       │   └── [id]/route.ts         ← GET, PATCH, DELETE by ID
│       ├── steps/
│       │   └── [id]/route.ts         ← PATCH step status/details
│       ├── financials/
│       │   ├── route.ts              ← GET all (for trend charts)
│       │   └── [trackerId]/route.ts  ← GET, PATCH financials
│       ├── accounts/
│       │   ├── route.ts              ← GET (by trackerId), POST
│       │   └── [id]/route.ts         ← PATCH, DELETE
│       ├── deposits/
│       │   ├── [trackerId]/route.ts  ← GET, POST deposit
│       │   ├── bulk/route.ts         ← POST bulk create
│       │   ├── bulk-period/route.ts  ← POST by period
│       │   └── by-period/route.ts    ← GET grouped by period
│       ├── deposit-payments/
│       │   ├── [depositId]/route.ts  ← PATCH (update deposit), DELETE, POST (add payment)
│       │   └── entry/[id]/route.ts   ← PATCH, DELETE a payment entry
│       ├── aging/
│       │   └── [trackerId]/[type]/route.ts ← GET, PATCH aging buckets (ar/ap)
│       └── parse-bank-pdf/
│           └── route.ts              ← POST: PDF → StatementResult JSON
├── components/
│   ├── shell.tsx                     ← layout wrapper (TopNav + Sidebar + PeriodBar + main)
│   ├── sidebar.tsx                   ← collapsible left nav
│   ├── top-nav.tsx                   ← returns null (branding in sidebar)
│   ├── period-bar.tsx                ← sticky month/year selector + New Month button
│   ├── reconciliation-content.tsx    ← 3-tab reconciliation UI
│   ├── invoices-content.tsx          ← invoice table with search
│   ├── payments-content.tsx          ← payments view from ReconContext
│   ├── bank-statements-content.tsx   ← folder upload + PDF parsing + transaction viewer
│   ├── bank-deposits-content.tsx     ← deposit workings table
│   ├── bank-deposits-modal.tsx       ← modal for assigning payment IDs to deposits
│   ├── kpi-input.tsx                 ← editable KPI card with save button
│   ├── section-steps.tsx             ← step list for a tracker section
│   └── top-nav.tsx                   ← returns null
└── lib/
    ├── db.ts                         ← Prisma singleton
    ├── recon.ts                      ← pure reconciliation engine
    ├── recon-context.tsx             ← React Context for shared file state
    ├── pathway-steps.ts              ← 59 steps + section order + month names
    ├── clients.ts                    ← client list + YEARS constant
    └── use-selected-tracker.ts       ← hook for tracker URL params
```

---

## 5. DATABASE SCHEMA (Prisma — SQLite)

File: `prisma/schema.prisma`

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

enum PathwayStepStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
}

enum AccountType {
  BANK
  CREDIT_CARD
  LOAN
}

enum AgingType {
  AR
  AP
}

model PathwayTracker {
  id              String             @id @default(cuid())
  month           Int
  year            Int
  preparedBy      String             @default("")
  steps           PathwayStep[]
  financials      MonthlyFinancials?
  accountBalances AccountBalance[]
  agingBuckets    AgingBucket[]
  bankDeposits    BankDeposit[]
  createdAt       DateTime           @default(now())
  updatedAt       DateTime           @updatedAt

  @@unique([month, year])
}

model PathwayStep {
  id          String            @id @default(cuid())
  trackerId   String
  tracker     PathwayTracker    @relation(fields: [trackerId], references: [id], onDelete: Cascade)
  stepNumber  Int
  section     String
  description String
  status      PathwayStepStatus @default(PENDING)
  completedBy String            @default("")
  completedAt DateTime?
  remarks     String            @default("")
  sortOrder   Int

  @@unique([trackerId, stepNumber])
  @@index([trackerId])
}

model MonthlyFinancials {
  id        String         @id @default(cuid())
  trackerId String         @unique
  tracker   PathwayTracker @relation(fields: [trackerId], references: [id], onDelete: Cascade)
  month     Int
  year      Int

  // P&L
  revenue           Float?
  costOfGoods       Float?
  grossProfit       Float?
  operatingExpenses Float?
  netIncome         Float?

  // Balance Sheet
  totalAssets       Float?
  totalLiabilities  Float?
  totalEquity       Float?

  // AR / AP snapshots
  arBalance         Float?
  arBalanceST       Float?
  apBalance         Float?

  // Invoice counts
  invoicesInST      Int?
  invoicesInQBO     Int?

  // Payment counts
  paymentsInST      Int?
  paymentsInQBO     Int?

  // Bank
  undepositedFunds      Float?
  uncategorizedIncome   Float?
  uncategorizedExpenses Float?

  notes     String   @default("")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([year, month])
}

model AccountBalance {
  id               String         @id @default(cuid())
  trackerId        String
  tracker          PathwayTracker @relation(fields: [trackerId], references: [id], onDelete: Cascade)
  accountName      String
  accountType      AccountType
  stepNumber       Int?
  openingBalance   Float?
  statementBalance Float?
  qboBalance       Float?
  statementDate    String?
  notes            String         @default("")
  createdAt        DateTime       @default(now())
  updatedAt        DateTime       @updatedAt

  @@unique([trackerId, accountName])
  @@index([trackerId])
}

model AgingBucket {
  id         String         @id @default(cuid())
  trackerId  String
  tracker    PathwayTracker @relation(fields: [trackerId], references: [id], onDelete: Cascade)
  agingType  AgingType

  current    Float?
  days31to60 Float?
  days61to90 Float?
  days91plus Float?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([trackerId, agingType])
  @@index([trackerId])
}

model BankDeposit {
  id              String           @id @default(cuid())
  trackerId       String
  tracker         PathwayTracker   @relation(fields: [trackerId], references: [id], onDelete: Cascade)
  depositDate     DateTime
  bankDescription String
  depositAmount   Float
  bankAccount     String           @default("Freedom Chk-2292")
  remarks         String           @default("")
  payments        DepositPayment[]
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt

  @@index([trackerId])
}

model DepositPayment {
  id          String      @id @default(cuid())
  depositId   String
  deposit     BankDeposit @relation(fields: [depositId], references: [id], onDelete: Cascade)
  paymentId   String
  customer    String      @default("")
  amount      Float
  paymentDate DateTime?
  remarks     String      @default("")
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt

  @@index([depositId])
}
```

**Important schema notes:**
- `PathwayTracker` has `@@unique([month, year])` — only one tracker per period
- All child models use `onDelete: Cascade` — deleting a tracker deletes all steps, financials, deposits, etc.
- `AgingBucket` stores single-row per tracker+type (AR or AP), not per-customer detail
- `AccountBalance` is upserted by `trackerId_accountName` composite unique key
- IDs use `@default(cuid())` — not uuid, not autoincrement

---

## 6. PRISMA CLIENT SINGLETON (lib/db.ts)

```typescript
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

This prevents connection exhaustion during Next.js hot-reload in development. Always import `prisma` from `@/lib/db`.

---

## 7. CLIENT DATA (lib/clients.ts)

```typescript
export interface Client {
  id: string;
  name: string;
}

export const CLIENTS: Client[] = [
  { id: "hampden-county-hvac", name: "Hampden County HVAC" },
];

export const YEARS = [2025, 2026];

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
```

Currently single-client. Adding more clients only requires adding to the `CLIENTS` array.

---

## 8. PATHWAY STEPS (lib/pathway-steps.ts)

All 59 steps, verbatim, across 11 sections:

```typescript
export interface StepTemplate {
  stepNumber: number;
  section: string;
  description: string;
  sortOrder: number;
}

export const PATHWAY_STEPS: StepTemplate[] = [
  // Section 1: Invoice Reconciliation (steps 1-4)
  { stepNumber: 1,  section: "Invoice Reconciliation", description: "Check Invoice Status by Invoice Reconciliation", sortOrder: 1 },
  { stepNumber: 2,  section: "Invoice Reconciliation", description: "Export all remaining invoices from ST to QBO", sortOrder: 2 },
  { stepNumber: 3,  section: "Invoice Reconciliation", description: "Correct all the wrong invoices in QBO", sortOrder: 3 },
  { stepNumber: 4,  section: "Invoice Reconciliation", description: "Invoice ST = Invoice QBO (Final Check)", sortOrder: 4 },

  // Section 2: Payment Reconciliation (steps 5-8)
  { stepNumber: 5,  section: "Payment Reconciliation", description: "Check payment status by Payment Reconciliation", sortOrder: 5 },
  { stepNumber: 6,  section: "Payment Reconciliation", description: "Export all remaining payments from ST to QBO", sortOrder: 6 },
  { stepNumber: 7,  section: "Payment Reconciliation", description: "Correct all the wrong payments in QBO", sortOrder: 7 },
  { stepNumber: 8,  section: "Payment Reconciliation", description: "Payments ST = Payments QBO (Final Check)", sortOrder: 8 },

  // Section 3: AR Reconciliation (steps 9-11)
  { stepNumber: 9,  section: "AR Reconciliation", description: "All invoices & payments match in QBO and Service Titan", sortOrder: 9 },
  { stepNumber: 10, section: "AR Reconciliation", description: "Correct AR unless mistake by previous balances (diff may exist for incomplete jobs in ST)", sortOrder: 10 },
  { stepNumber: 11, section: "AR Reconciliation", description: "AR ST = AR QBO (Final Check)", sortOrder: 11 },

  // Section 4: Bank Deposits Workings (steps 12-14)
  { stepNumber: 12, section: "Bank Deposits Workings", description: "Assign Payment IDs for bank deposits from statements", sortOrder: 12 },
  { stepNumber: 13, section: "Bank Deposits Workings", description: "Review undeposited funds (unassigned Payment IDs remain in Undeposited Funds)", sortOrder: 13 },
  { stepNumber: 14, section: "Bank Deposits Workings", description: "Review uncategorized income (unknown deposit sources)", sortOrder: 14 },

  // Section 5: Loan Journal Entries (steps 15-27)
  { stepNumber: 15, section: "Loan Journal Entries", description: "Freedom Loan – 3731", sortOrder: 15 },
  { stepNumber: 16, section: "Loan Journal Entries", description: "Freedom Loan – 3762", sortOrder: 16 },
  { stepNumber: 17, section: "Loan Journal Entries", description: "Freedom Loan – 3811", sortOrder: 17 },
  { stepNumber: 18, section: "Loan Journal Entries", description: "Freedom Loan – 8715", sortOrder: 18 },
  { stepNumber: 19, section: "Loan Journal Entries", description: "Freedom Loan – 4488", sortOrder: 19 },
  { stepNumber: 20, section: "Loan Journal Entries", description: "M&T Loan – 5411/0018", sortOrder: 20 },
  { stepNumber: 21, section: "Loan Journal Entries", description: "M&T LOC – 6001", sortOrder: 21 },
  { stepNumber: 22, section: "Loan Journal Entries", description: "GM Financial – 9016", sortOrder: 22 },
  { stepNumber: 23, section: "Loan Journal Entries", description: "Guideline 401K Clearing", sortOrder: 23 },
  { stepNumber: 24, section: "Loan Journal Entries", description: "M&T – 6274", sortOrder: 24 },
  { stepNumber: 25, section: "Loan Journal Entries", description: "M&T – 6387", sortOrder: 25 },
  { stepNumber: 26, section: "Loan Journal Entries", description: "M&T – 7706", sortOrder: 26 },
  { stepNumber: 27, section: "Loan Journal Entries", description: "M&T – 7786", sortOrder: 27 },

  // Section 6: Bank & Credit Card Feed Matching (steps 28-40)
  { stepNumber: 28, section: "Bank & Credit Card Feed Matching", description: "Freedom Chk – 2292", sortOrder: 28 },
  { stepNumber: 29, section: "Bank & Credit Card Feed Matching", description: "Freedom Sav – 2309", sortOrder: 29 },
  { stepNumber: 30, section: "Bank & Credit Card Feed Matching", description: "M&T Chk – 8061", sortOrder: 30 },
  { stepNumber: 31, section: "Bank & Credit Card Feed Matching", description: "M&T Money Market Sweep", sortOrder: 31 },
  { stepNumber: 32, section: "Bank & Credit Card Feed Matching", description: "Capital One Spark – 2152", sortOrder: 32 },
  { stepNumber: 33, section: "Bank & Credit Card Feed Matching", description: "WinSupply – 5555", sortOrder: 33 },
  { stepNumber: 34, section: "Bank & Credit Card Feed Matching", description: "AMEX 1002", sortOrder: 34 },
  { stepNumber: 35, section: "Bank & Credit Card Feed Matching", description: "M&T CC – 6058", sortOrder: 35 },
  { stepNumber: 36, section: "Bank & Credit Card Feed Matching", description: "Quicksilver – 5998", sortOrder: 36 },
  { stepNumber: 37, section: "Bank & Credit Card Feed Matching", description: "Savor – 3956", sortOrder: 37 },
  { stepNumber: 38, section: "Bank & Credit Card Feed Matching", description: "Shell – 6406", sortOrder: 38 },
  { stepNumber: 39, section: "Bank & Credit Card Feed Matching", description: "HD Commercial – 6664", sortOrder: 39 },
  { stepNumber: 40, section: "Bank & Credit Card Feed Matching", description: "Calculate EPD for HD Commercial 6664 CC (if applicable)", sortOrder: 40 },

  // Section 7: Transaction Categorization (steps 41-43)
  { stepNumber: 41, section: "Transaction Categorization", description: "Categorize necessary transactions (bank feed / manual entry)", sortOrder: 41 },
  { stepNumber: 42, section: "Transaction Categorization", description: "Ensure no transactions left out in bank/CC feed for the period", sortOrder: 42 },
  { stepNumber: 43, section: "Transaction Categorization", description: "Check no transactions left unmatched (except EPD)", sortOrder: 43 },

  // Section 8: Balance Reconciliation (steps 44-46)
  { stepNumber: 44, section: "Balance Reconciliation – Banks, CC & Loans", description: "Reconcile bank account balances (QBO vs Statements)", sortOrder: 44 },
  { stepNumber: 45, section: "Balance Reconciliation – Banks, CC & Loans", description: "Reconcile loan account balances (QBO vs Statements)", sortOrder: 45 },
  { stepNumber: 46, section: "Balance Reconciliation – Banks, CC & Loans", description: "Reconcile credit card balances (QBO vs Statements)", sortOrder: 46 },

  // Section 9: P&L and Balance Sheet Analysis (steps 47-48)
  { stepNumber: 47, section: "P&L and Balance Sheet Analysis", description: "Identify & resolve unusual entries in P&L and BS", sortOrder: 47 },
  { stepNumber: 48, section: "P&L and Balance Sheet Analysis", description: "Analyze trends and overall status of P&L and BS", sortOrder: 48 },

  // Section 10: Client Communication (steps 49-56)
  { stepNumber: 49, section: "Client Communication", description: "Report: Payment IDs remaining under Undeposited Funds", sortOrder: 49 },
  { stepNumber: 50, section: "Client Communication", description: "Report: Deposits under Uncategorized Income", sortOrder: 50 },
  { stepNumber: 51, section: "Client Communication", description: "Report: Expenses under Uncategorized Expenses", sortOrder: 51 },
  { stepNumber: 52, section: "Client Communication", description: "Report: Any other Uncategorized heading items", sortOrder: 52 },
  { stepNumber: 53, section: "Client Communication", description: "Report: EPD calculation for HD Commercial CC", sortOrder: 53 },
  { stepNumber: 54, section: "Client Communication", description: "Report: Unmatched deposits/withdrawals in QBO", sortOrder: 54 },
  { stepNumber: 55, section: "Client Communication", description: "Report: AP Insights and AP Ageing", sortOrder: 55 },
  { stepNumber: 56, section: "Client Communication", description: "Report: Any other queries", sortOrder: 56 },

  // Section 11: Final Reporting (steps 57-59)
  { stepNumber: 57, section: "Final Reporting", description: "Prepare P&L Account", sortOrder: 57 },
  { stepNumber: 58, section: "Final Reporting", description: "Prepare Balance Sheet (BS)", sortOrder: 58 },
  { stepNumber: 59, section: "Final Reporting", description: "Prepare Cash Flow Statement (CFS)", sortOrder: 59 },
];

export const SECTION_ORDER = [
  "Invoice Reconciliation",
  "Payment Reconciliation",
  "AR Reconciliation",
  "Bank Deposits Workings",
  "Loan Journal Entries",
  "Bank & Credit Card Feed Matching",
  "Transaction Categorization",
  "Balance Reconciliation – Banks, CC & Loans",
  "P&L and Balance Sheet Analysis",
  "Client Communication",
  "Final Reporting",
];

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
```

---

## 9. RECONCILIATION ENGINE (lib/recon.ts)

This is the most complex file. It is pure TypeScript — no React, no side effects. Safe to call from client components.

### 9.1 Types

```typescript
export interface STInvoiceRow {
  invoiceNum: string;
  customer:   string;
  amount:     number;
  date:       string;   // YYYY-MM-DD
  raw:        Record<string, unknown>;
}

export interface QBOInvoiceRow {
  num:      string;       // leading "-" stripped; suffixes like -N preserved
  customer: string;
  amount:   number;
  date:     string;
  type:     "Invoice" | "Credit Memo";
  raw:      Record<string, unknown>;
}

export interface STPaymentRow {
  paymentId: string;
  customer:  string;
  amount:    number;
  date:      string;
  raw:       Record<string, unknown>;
}

export interface QBOPaymentRow {
  rawNum:      string;   // original num field value
  effectiveId: string;   // memo Id:xxxxx if present, else stripped rawNum
  customer:    string;
  amount:      number;
  date:        string;
  memo:        string;
  raw:         Record<string, unknown>;
}

export type MatchStatus = "matched" | "review" | "unmatched" | "qbo-only";

export interface InvoiceMatchResult {
  uid:         string;   // "st-0", "qbo-1", etc.
  status:      MatchStatus;
  stRow:       STInvoiceRow | null;
  qboRow:      QBOInvoiceRow | null;
  reason:      string;
  fuzzyScore?: number;
}

export interface PaymentMatchResult {
  uid:         string;
  status:      MatchStatus;
  stRow:       STPaymentRow | null;
  qboRow:      QBOPaymentRow | null;
  reason:      string;
  fuzzyScore?: number;
}
```

### 9.2 smartLoad(buffer: ArrayBuffer)

Reads an Excel or CSV file using SheetJS. Returns `{ headers: string[], rows: Record<string,unknown>[] }`.

**Algorithm:**
1. `XLSX.read(buffer, { type: "array", cellDates: false })`
2. Use first sheet: `wb.Sheets[wb.SheetNames[0]]`
3. Convert sheet to raw array using custom `sheetToArray()` (reads `cell.v` for value)
4. Scan first 12 rows to find header row: count how many cells contain any of these keywords (case-insensitive): `["num", "number", "date", "amount", "customer", "type", "memo", "description", "invoice", "payment", "total", "balance", "name"]`. Pick row with maximum hits.
5. Build deduplicated header list: if the same header appears twice, second becomes `"Header (2)"`, third `"Header (3)"`, etc.
6. Build data rows from `headerIdx+1` onward. Skip empty rows. Skip rows where first cell matches any NOISE_RE pattern: `/^beginning balance$/i`, `/^ending balance$/i`, `/^total for\s/i`, `/^total\s*$/i`, `/^balance\s*$/i`
7. Return filtered headers (empty strings removed) and rows.

### 9.3 Value Parsers

```typescript
// parseAmount — always returns positive number
export function parseAmount(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return Math.abs(v);
  return Math.abs(parseFloat(String(v).replace(/[$,\s]/g, "")) || 0);
}

// parseSignedAmount — preserves sign (for invoices/credits)
export function parseSignedAmount(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return parseFloat(String(v).replace(/[$,\s]/g, "")) || 0;
}

// parseDate — returns YYYY-MM-DD string
export function parseDate(v: unknown): string {
  if (v == null) return "";
  // Excel serial number
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${d.y}-${String(d.m).padStart(2,"0")}-${String(d.d).padStart(2,"0")}`;
  }
  const s = String(v).trim();
  // MM/DD/YYYY or M/D/YY
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const yr = m[3].length === 2 ? (parseInt(m[3]) > 50 ? "19" : "20") + m[3] : m[3];
    return `${yr}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}`;
  }
  // ISO or other parseable date
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
}

// daysDiff — absolute days between two YYYY-MM-DD strings
export function daysDiff(a: string, b: string): number {
  if (!a || !b) return Infinity;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (isNaN(ta) || isNaN(tb)) return Infinity;
  return Math.abs((ta - tb) / 86400_000);
}
```

### 9.4 Fuzzy Matching — tokenSetRatio (LCS-based)

Implements the `token_set_ratio` algorithm from fuzzywuzzy, using LCS for similarity instead of edit distance.

```typescript
function lcsLen(a: string, b: string): number {
  // Standard LCS dynamic programming (rolling array optimization)
  const m = a.length, n = b.length;
  let prev = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    const curr = new Array<number>(n + 1).fill(0);
    for (let j = 1; j <= n; j++) {
      curr[j] = a[i-1] === b[j-1] ? prev[j-1] + 1 : Math.max(prev[j], curr[j-1]);
    }
    prev = curr;
  }
  return prev[n];
}

function seqRatio(a: string, b: string): number {
  if (!a && !b) return 100;
  if (!a || !b) return 0;
  return Math.round((2 * lcsLen(a, b)) / (a.length + b.length) * 100);
}

export function tokenSetRatio(a: string, b: string): number {
  const tok = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean).sort();

  const tA = tok(a);
  const tB = tok(b);
  const setA = new Set(tA);
  const setB = new Set(tB);

  const inter = [...setA].filter(t => setB.has(t)).sort();
  const onlyA = tA.filter(t => !setB.has(t));
  const onlyB = tB.filter(t => !setA.has(t));

  const t0 = inter.join(" ");
  const t1 = [...inter, ...onlyA].sort().join(" ");
  const t2 = [...inter, ...onlyB].sort().join(" ");

  return Math.max(seqRatio(t0, t1), seqRatio(t0, t2), seqRatio(t1, t2));
}
```

**Threshold:** `FUZZY_THRESHOLD = 88` — used for both invoice and payment matching.

### 9.5 reconcileInvoices(stRows, qboRows): InvoiceMatchResult[]

```
For each ST invoice row:
  Pass 1 — Exact invoice number match (case-insensitive):
    - Find QBO row (not yet used) where st.invoiceNum.toLowerCase() === q.num.toLowerCase()
    - If found: status="matched", reason="Invoice # match"
    - Mark QBO row as used (usedQbo Set)

  Pass 2 — Amount + fuzzy customer (fallback):
    - Find all unused QBO rows where |q.amount - st.amount| < 0.01
    - If none: status="unmatched", reason="No amount match in QBO"
    - Among candidates, pick best: highest tokenSetRatio score, tie-break on fewer days
    - If bestScore < 88: status="unmatched", reason="Customer mismatch (score: X%)"
    - If bestScore >= 88 AND days < 1: status="matched", reason="Amount + customer (same date)"
    - If bestScore >= 88 AND days <= 5: status="review", reason="Amount + customer (±Nd)"
    - If bestScore >= 88 AND days > 5: status="unmatched", reason="Date diff too large (Nd)"
    - Mark matched/review QBO row as used

After all ST rows:
  Remaining unused QBO rows → status="qbo-only", reason="No matching ST invoice"
```

### 9.6 reconcilePayments(stRows, qboRows): PaymentMatchResult[]

```
For each ST payment row:
  Pass 1 — Payment ID match:
    - QBO effectiveId: extracted from memo with /Id:(\d+)/i pattern if present,
      else rawNum.replace(/^-/, "")
    - Find unused QBO row where st.paymentId.toLowerCase() === q.effectiveId.toLowerCase()
    - If found:
      - Compute tokenSetRatio(st.customer, q.customer)
      - score >= 88: status="matched", reason="Payment ID match"
      - score < 88: status="review", reason="ID match, customer differs (X%)"
      - Mark QBO row as used

  Pass 2 — Amount + fuzzy customer (same logic as invoices):
    - If no amount match: "unmatched", reason="No amount match in QBO"
    - Best candidate: highest score, then fewest days
    - score < 88: "unmatched", reason="Customer mismatch"
    - days < 1: "matched", reason="Amount + customer (same date)"
    - days <= 5: "review", reason="Amount + customer (±Nd)"
    - days > 5: "unmatched", reason="Date diff too large"

After all ST rows:
  Unused QBO rows → "qbo-only", reason="No matching ST payment"
```

### 9.7 extractOpeningBalance(data)

Used for AR reconciliation to get a single balance number from an uploaded opening balance file.

```
Strategy:
1. Scan rows in reverse
2. For each row, join all cell values as a string, test for /\btotal\b|\bbalance\b/
3. If matched: take max of all positive amounts in that row
4. If no total/balance row found: sum all positive amounts across all rows
```

---

## 10. RECON CONTEXT (lib/recon-context.tsx)

A React Context that stores all uploaded file data in memory for the session. Files uploaded on the Reconciliation page are instantly available on the Invoices and Payments pages without re-uploading.

**Must be placed in `app/layout.tsx` (via `Shell`)** — actually `Shell` component wraps children with `ReconProvider`.

```typescript
export type FileData = { headers: string[]; rows: Record<string, unknown>[] };
export type StInvCols  = { invoiceNum: string|null; customer: string|null; amount: string|null; date: string|null };
export type QboInvCols = { num: string|null; customer: string|null; amount: string|null; date: string|null; type: string|null };
export type QboCmCols  = { num: string|null; customer: string|null; amount: string|null; date: string|null };
export type StPayCols  = { paymentId: string|null; customer: string|null; amount: string|null; date: string|null };
export type QboPayCols = { num: string|null; memo: string|null; customer: string|null; amount: string|null; date: string|null; type: string|null };
```

**State exposed by context:**
- ST Invoice: `stInvFileName`, `stInvData`, `stInvCols` + setters
- QBO Invoice: `qboInvFileName`, `qboInvData`, `qboInvCols` + setters
- QBO Credit Memo: `qboCmFileName`, `qboCmData`, `qboCmCols` + setters
- ST Payment: `stPayFileName`, `stPayData`, `stPayCols` + setters
- QBO Payment: `qboPayFileName`, `qboPayData`, `qboPayCols` + setters

**Usage:**
```typescript
import { useReconContext } from "@/lib/recon-context";
const { stInvData, stInvCols, ... } = useReconContext();
```

Throws if used outside `<ReconProvider>`.

---

## 11. LAYOUT HIERARCHY

```
app/layout.tsx (RootLayout)
  └── <html><body>
        └── {children}  ← each page.tsx

Each page renders <Shell> as its top-level wrapper:
  <Shell>
    <ReconProvider>
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
        <Suspense><TopNav /></Suspense>         ← returns null
        <div className="flex flex-1 min-h-0">
          <Suspense><Sidebar /></Suspense>       ← fixed 240px/64px left nav
          <main className="flex-1 overflow-auto flex flex-col">
            <PeriodBar />                        ← sticky top bar
            <div className="flex-1 p-6">
              {children}                         ← page content
            </div>
          </main>
        </div>
      </div>
    </ReconProvider>
  </Shell>
```

**Note:** `ReconProvider` is inside `Shell`, not in `app/layout.tsx`. This means the context is tied to the Shell wrapper (which every page uses). The root `app/layout.tsx` only sets metadata and renders `<html><body>{children}</body></html>`.

---

## 12. SIDEBAR (components/sidebar.tsx)

**Behavior:**
- Fixed position: `top-0 bottom-0 left-0 z-40`
- Width: 240px expanded (`w`=240), 64px collapsed (`w`=64)
- Smooth CSS transition: `transition-[width] duration-300`
- A spacer `<div>` with the same width sits in the document flow so main content shifts correctly
- Collapse state stored in `localStorage["pathway-sidebar-collapsed"]` (string "true"/"false")
- Reads on mount via `useEffect`

**Structure (expanded):**
1. Infin Portal logo + "INFIN PORTAL" text (uses `next/image` with `/infin-logo.svg`)
2. Client selector dropdown (`<select>` with `CLIENTS` list)
3. Collapse toggle button (ChevronLeft icon → ChevronRight when collapsed)
4. Navigation sections (grouped by Dashboard / Financials / Banking / Reports / Tracker)
5. Each nav item: icon + label, active state uses navy bg + teal left indicator

**Collapsed mode:**
- Logo only (no text)
- Client avatar circle with initials (first 2 letters of client name)
- Icons only (no labels)
- Tooltip on hover: navy bg absolute-positioned div with arrow, z-50

**Nav sections and items:**
```
Dashboard:
  /overview → Overview (LayoutDashboard icon)

Financials:
  /invoices → Invoices (FileText)
  /payments → Payments (CreditCard)
  /receivables → Account Receivables (TrendingUp)
  /payables → Account Payables (TrendingDown)
  /reconciliation → Reconciliation (GitMerge)

Banking:
  /banks → Banks & Credit Cards (Building2)
  /loans → Loan Accounts (Landmark)
  /deposits → Deposit Workings (Layers)

Reports:
  /reporting → Reporting (BarChart2)

Tracker:
  /tracker → Full Checklist (ClipboardList)
  /history → History (History)
```

**URL param preservation:** `buildHref(base)` constructs URLs preserving `tid`, `month`, `year`, `client` from current `useSearchParams()`.

**Active state:** `pathname === item.href || pathname.startsWith(item.href + "/")`

---

## 13. PERIOD BAR (components/period-bar.tsx)

Sticky bar below TopNav (which is null), above page content.

**Features:**
- Month dropdown (January–December, values 1–12)
- Year dropdown (from `YEARS` array: `[2025, 2026]`)
- Progress pill showing current tracker's completion: mini progress bar + percentage + "X/Y steps"
- "No tracker for Month Year" warning badge when no tracker matches selected period
- "New Month" button (navy) → opens modal

**Period change logic:**
- On month or year change: find tracker in list matching that period
- If found: `navigate({ tid, month, year })` (URL update)
- If not found: `navigate({ month, year, tid: "" })` (clears tid, shows warning)

**New Month modal:**
- Month and Year selects
- "Create" button → `POST /api/trackers` with `{ month, year }`
- On success: reload tracker list, navigate to new tracker

**Implementation note:** Wrapped in `<Suspense>` because it uses `useSearchParams`. The exported `PeriodBar` component wraps `PeriodBarInner` in a Suspense with a fallback div.

---

## 14. URL PARAM PROPAGATION

All navigation preserves four URL params across pages:

| Param | Value | Source |
|-------|-------|--------|
| `tid` | tracker ID (cuid) | Selected tracker |
| `month` | 1–12 | Selected month |
| `year` | e.g. 2025 | Selected year |
| `client` | e.g. "hampden-county-hvac" | Selected client |

**Pattern in every navigating component:**
```typescript
const buildHref = (base: string) => {
  const p = new URLSearchParams();
  if (tid) p.set("tid", tid);
  if (month) p.set("month", month);
  if (year) p.set("year", year);
  if (client) p.set("client", client);
  const qs = p.toString();
  return qs ? `${base}?${qs}` : base;
};
```

**useSelectedTracker hook** (lib/use-selected-tracker.ts):
- Fetches `GET /api/trackers` on mount
- Auto-selects tracker matching `month`+`year` from URL, or falls back to most recent
- Exposes: `trackerId`, `setTrackerId`, `trackers`, `currentTracker`, `loading`, `reload`, `navigate`
- `navigate(params)` merges new params into current URL and `router.push()`

---

## 15. API ROUTES

### 15.1 Trackers

**GET /api/trackers**
Returns all trackers ordered by year/month desc. Each includes computed `total`, `completed`, `inProgress` counts from steps.

**POST /api/trackers**
Body: `{ month: number, year: number, preparedBy?: string }`
- Validates month (1-12) and year
- Returns 409 with `{ error, id }` if tracker already exists for that period
- Creates tracker with all 59 steps from `PATHWAY_STEPS` template
- Returns created tracker with steps (201)

**GET /api/trackers/[id]**
Returns tracker with all steps ordered by `sortOrder`. 404 if not found.

**PATCH /api/trackers/[id]**
Body: `{ preparedBy: string }` — updates only the preparedBy field.

**DELETE /api/trackers/[id]**
Deletes tracker (cascades to all steps, financials, deposits, etc.)

### 15.2 Steps

**PATCH /api/steps/[id]**
Body: any subset of `{ status, completedBy, remarks }`
- When `status` is set: also sets `completedAt = now()` if COMPLETED, else `null`
- Returns updated step

### 15.3 Financials

**GET /api/financials**
Returns all MonthlyFinancials records ordered by year/month asc (for trend charts).

**GET /api/financials/[trackerId]**
Returns single financials record for tracker, or `null` if none exists yet.

**PATCH /api/financials/[trackerId]**
Body: any subset of MonthlyFinancials fields (partial update).
- Uses Prisma `upsert`: creates with `{ trackerId, month, year, ...body }` if not exists, updates with `body` if exists
- Gets tracker to fill month/year for create case
- Returns updated financials record

### 15.4 Accounts (AccountBalance)

**GET /api/accounts?trackerId=**
Returns all AccountBalance records for the tracker, ordered by accountName.

**POST /api/accounts**
Body: `{ trackerId, accountName, accountType, stepNumber?, statementBalance?, qboBalance?, notes? }`
Upserts by `trackerId_accountName` composite key.

**PATCH /api/accounts/[id]**
Updates account fields.

**DELETE /api/accounts/[id]**
Deletes account.

### 15.5 Deposits

**GET /api/deposits/[trackerId]**
Returns deposits with their DepositPayments, ordered by depositDate asc.

**POST /api/deposits/[trackerId]**
Body: `{ depositDate, bankDescription?, depositAmount, bankAccount?, remarks? }`
Creates a new deposit. Default bankAccount = "Freedom Chk-2292".

**PATCH /api/deposit-payments/[depositId]**
Updates the deposit itself (date, description, amount, account, remarks).

**DELETE /api/deposit-payments/[depositId]**
Deletes deposit and all its payments (cascade).

**POST /api/deposit-payments/[depositId]**
Body: `{ paymentId, customer?, amount, paymentDate?, remarks? }`
Adds a payment entry to the deposit.

**PATCH /api/deposit-payments/entry/[id]**
Updates a single payment entry.

**DELETE /api/deposit-payments/entry/[id]**
Deletes a single payment entry.

### 15.6 Aging

**GET /api/aging/[trackerId]/[type]**
`type` = "ar" or "ap" (case-insensitive, converted to uppercase enum).
Returns single AgingBucket record or null.

**PATCH /api/aging/[trackerId]/[type]**
Body: any subset of `{ current, days31to60, days61to90, days91plus }`
Upserts aging bucket. Gets tracker for month/year.

### 15.7 PDF Parser

**POST /api/parse-bank-pdf**
FormData: `file` (PDF File), `year` (optional string, year hint for Freedom CU)

Returns `StatementResult`:
```typescript
interface Transaction {
  date: string;        // YYYY-MM-DD
  description: string;
  credit: number;      // deposits/payments received (positive)
  debit: number;       // withdrawals/charges (stored as positive)
  balance: number | null;
}

interface StatementResult {
  format: "mt_bank" | "freedom_cu" | "amex" | "generic";
  openingBalance: number | null;
  closingBalance: number | null;
  totalDeposits: number;
  totalWithdrawals: number;
  period: string;
  transactions: Transaction[];
  rawText?: string;   // first 2000 chars of PDF text (for debugging)
}
```

**Critical:** Uses `require("pdf-parse")` (not ESM import) inside the route handler to avoid Next.js build issues with pdf-parse.

---

## 16. PDF PARSING LOGIC (app/api/parse-bank-pdf/route.ts)

### Format Detection

```typescript
function detectFormat(text): "mt_bank" | "freedom_cu" | "amex" | "generic" {
  if (/M&T\s*(BANK|TAILORED|BUSINESS)/i.test(text) || /M&T Chk/i.test(text)) return "mt_bank";
  if (/freedom\s*(credit union|federal)/i.test(text) || /Freedom Chk|Freedom Sav/i.test(text)) return "freedom_cu";
  if (/american\s*express|amex|CARD MEMBER/i.test(text)) return "amex";
  return "generic";
}
```

### M&T Bank Parser

Lines start with `MM/DD/YYYY` date pattern. Extracts amounts using `/$?([\d,]+\.\d{2})/g`. When multiple amounts on a line, first = transaction amount, last = running balance. Classifies credit vs debit by keyword matching in the description:
- Credit keywords: `deposit, credit, transfer in, payroll, direct dep, interest paid, refund, return, redemption, received, cr cd`
- Debit keywords: `withdrawal, debit, check number, investment, sweep invest, payment, fee, charge, service charge, ach debit`
- Skips BEGINNING BALANCE / ENDING BALANCE lines

Opening/Closing: regex `/BEGINNING\s+BALANCE\s+\$?([\d,]+\.?\d*)/i` and `/ENDING\s+BALANCE.../i`
Period: regex `/(\d{2}\/\d{2}\/\d{2,4})\s*[-–]\s*(\d{2}\/\d{2}\/\d{2,4})/`

### Freedom Credit Union Parser

Lines start with `Mmm DD` date format (e.g., "Apr 01", "Jan 5"). Uses `yearHint` parameter (passed from frontend as the selected year). If not provided, tries to extract from period string.

Transaction amount = second-to-last amount on line. Last amount = running balance.
Sign determines direction: **negative = withdrawal, positive = deposit** (different from M&T).

Period: regex `/([A-Za-z]+ \d{1,2},? \d{4})\s+(?:thru|through|-|–)\s+([A-Za-z]+ \d{1,2},? \d{4})/i`

### AMEX Parser

Lines start with `MM/DD/YY` or `MM/DD/YYYY`. Last token on line = amount.
- Negative amount = payment/credit (credit column)
- Positive amount = charge/debit (debit column)

Opening = "Previous Balance", Closing = "New Balance" (uses "=" in regex).
Period: "Closing Date MM/DD/YY"

Skips these header/summary keywords: `Payment Coupon, New Charges, Previous Balance, Account Summary, Payments/Credits, Fees, Interest, New Balance, Closing Date, Payment Due, Minimum Payment`

### Generic Parser

Fallback. Tries both `MM/DD/YYYY` and `Mmm DD` date patterns.
Uses first amount as transaction, last as balance if multiple.
Positive = credit/deposit, negative = debit/withdrawal.
Skips lines starting with "beginning", "ending", "balance", "statement".

### Date Normalization (shared helper)

```typescript
function normalizeDate(raw: string, fallbackYear?: number | null): string {
  // MM/DD/YYYY → YYYY-MM-DD
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)) { ... }
  // MM/DD/YY → YYYY-MM-DD (year < 50 → 20xx, >= 50 → 19xx)
  if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(raw)) { ... }
  // Mmm DD → YYYY-MM-DD using fallbackYear
  const mmmMatch = raw.match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
  if (mmmMatch) { ... }
  return raw; // fallback: return as-is
}
```

---

## 17. BANK STATEMENTS UI (components/bank-statements-content.tsx)

### Folder Upload

Uses HTML `webkitdirectory` attribute on file input. TypeScript requires `@ts-expect-error` comment since `webkitdirectory` is not in the HTMLInputElement type definition.

```typescript
// @ts-expect-error webkitdirectory is not standard
inputRef.current.webkitdirectory = true;
// OR directly in JSX:
// {/* @ts-expect-error */}
// <input type="file" multiple webkitdirectory ... />
```

### Path Parsing

When files are uploaded, parse `file.webkitRelativePath`:
```
"MyStatements/BANKS/Freedom Chk-2292/202601-Freedom-Statement.pdf"

segs = relPath.split(/[/\\]/)
segs[0] = root folder (ignored)
segs[1] = category ("BANKS", "CREDIT CARDS", "LOANS", etc.)
segs[2] = account name ("Freedom Chk-2292")
segs[3+] = remaining path including filename
```

### Filename Pattern for Month/Year

```typescript
function fileMonthYear(filename: string): { year: number; month: number } {
  // Pattern: YYYYMMDD- or YYYYMM- prefix
  const m = filename.match(/^(\d{4})(\d{2})\d{0,2}[-_]/);
  if (m) return { year: parseInt(m[1]), month: parseInt(m[2]) };
  return { year: new Date().getFullYear(), month: new Date().getMonth() + 1 };
}
```

### Account Type Auto-Detection

```typescript
function autoType(category: string): AccountType {
  const c = category.toUpperCase();
  if (c.includes("BANK")) return "BANK";
  if (c.includes("CREDIT")) return "CREDIT_CARD";
  if (c.includes("LOAN") || c.includes("LIABILIT") || c.includes("FORD") || c.includes("FINANCING")) return "LOAN";
  return "OTHER";
}
```

Type overrides are stored in `localStorage["bankStmtTypes"]` as a JSON object mapping account key to AccountType.

### ParseCache

```typescript
type ParseCache = Record<string, {
  status: "loading" | "done" | "error";
  data?: StatementResult;
  error?: string;
}>;
```

Cache key = `"${accountKey}/${label}"` (e.g., `"BANKS/Freedom Chk-2292/Apr 2025"`).

When user selects an account + month: auto-triggers PDF parse if not already cached. Uses `useEffect` watching `[selectedAccount, selectedMonth]`. If `status === "loading"` → call API. Retry by deleting cache entry and re-triggering.

### Summary Card Labels by Account Type

| Type | Card 1 | Card 2 | Card 3 | Card 4 |
|------|--------|--------|--------|--------|
| BANK | Opening Balance | Closing Balance | Total Deposits | Total Withdrawals |
| CREDIT_CARD | Prev Balance | New Balance | Payments | Total Charges |
| LOAN | Opening Balance | Closing Balance | Payments | Total Charges |
| OTHER | Opening Balance | Closing Balance | Total Deposits | Total Withdrawals |

---

## 18. RECONCILIATION UI (components/reconciliation-content.tsx)

### Auto-Column Detection (find helper)

```typescript
function find(hdrs: string[], ...kws: string[]): string|null {
  return hdrs.find(h => kws.some(k => h.toLowerCase().includes(k.toLowerCase()))) ?? null;
}

// ST Invoice
autoStInv = (h) => ({
  invoiceNum: find(h, "invoice #","invoice no","invoice number","inv #","inv num","number","num"),
  customer:   find(h, "customer name","customer","client","bill to","name"),
  amount:     find(h, "invoice total","total","amount","balance due"),
  date:       find(h, "invoice date","date","created"),
})

// QBO Invoice
autoQboInv = (h) => ({
  num:      find(h, "num","number"),
  customer: find(h, "customer","name"),
  amount:   find(h, "amount","total"),
  date:     find(h, "date"),
  type:     find(h, "transaction type","type"),
})

// QBO Credit Memo
autoQboCm = (h) => ({
  num:      find(h, "num","number","credit memo","ref"),
  customer: find(h, "customer","name"),
  amount:   find(h, "amount","total"),
  date:     find(h, "date"),
})

// ST Payment
autoStPay = (h) => ({
  paymentId: find(h, "payment id","payment #","payment no","id","reference","check #"),
  customer:  find(h, "customer name","customer","client","name"),
  amount:    find(h, "payment amount","amount","total","paid"),
  date:      find(h, "payment date","date"),
})

// QBO Payment
autoQboPay = (h) => ({
  num:      find(h, "num","number"),
  memo:     find(h, "memo/description","memo","description"),
  customer: find(h, "customer","name"),
  amount:   find(h, "amount","total"),
  date:     find(h, "date"),
  type:     find(h, "transaction type","type"),
})
```

### Row Builders

**buildQboInvRows:** Filters rows where type column is empty, "invoice", or includes "credit". Strips leading "-" from num. Sets type to "Credit Memo" if type contains "credit memo", else "Invoice".

**buildQboPayRows:** Filters rows where type is empty, "payment", or includes "payment". Extracts effectiveId from memo field: `/Id:(\d+)/i` match[1], else rawNum.replace(/^-/, "").

**buildStInvRows:** Filters by amount !== 0.

**buildStPayRows:** Filters by paymentId present OR amount > 0.

### Three Tabs

1. **Invoice Recon** — 3 file upload zones (ST Invoice, QBO Invoice, QBO Credit Memo optional)
2. **Payment Recon** — 2 file upload zones (ST Payment, QBO Payment)
3. **AR Recon** — shows after both invoice and payment results exist; prerequisite check with warning if not

Each tab shows a green dot indicator when results are available.

### Results Display (4 sub-tabs per recon)

Tabs: Matched | Review | Unmatched | QBO Only — each with count badge. Active tab has teal bottom border.

Status label rendering:
- `"matched"` → "✓ Matched" (emerald)
- `"review"` → "⚠ Review" (amber)
- `"unmatched"` → "✗ Unmatched" (red)
- `"qbo-only"` → "QBO Only" (gray)

### Variance Banner

For invoices: `STTotal - (QBOInvoices - QBOCreditMemos) = Variance`
Green if |variance| < $0.01, red otherwise.

### Save to Tracker

Only shown if `tid` is in URL.

Invoice save → `PATCH /api/financials/{tid}`:
```json
{
  "invoicesInST": stRows.length,
  "invoicesInQBO": qboInvRows.length,
  "arBalanceST": stTotal,
  "arBalance": qboTotal
}
```

Payment save → `PATCH /api/financials/{tid}`:
```json
{
  "paymentsInST": stRows.length,
  "paymentsInQBO": qboRows.length
}
```

### AR Reconciliation Tab

Requires: `invResults` (invoice recon done) AND `payResults` (payment recon done).

Computation:
```
Opening Balance (from uploaded file, via extractOpeningBalance)
+ Invoices (from ST)
- Credit Memos (from QBO)
- Payments (from ST)
= Calculated AR
```

Compare ST AR vs QBO AR, show variance. Green banner if balanced (|variance| < $0.01).

---

## 19. OVERVIEW PAGE (app/overview/page.tsx)

Wrapped in `<Suspense>` because inner component uses `useSearchParams`. Reads `?tid` from URL.

### Data Fetching

```typescript
// Parallel fetch, non-blocking financials
const tRes = await fetch(`/api/trackers/${tid}`);    // required
const [fRes, hRes] = await Promise.all([
  fetch(`/api/financials/${tid}`).catch(() => null),
  fetch(`/api/financials`).catch(() => null),        // all periods for trend
]);
historical = hRes.json().slice(-6);  // last 6 months
```

### Row 1 — KPI Cards (4-column grid)

1. **Close Progress** — `completed/total * 100%` — badge: "Complete" (green) | "On Track" (blue, >50%) | "In Progress" (amber)
2. **Revenue** — `financials.revenue` formatted as `$XXK`
3. **Net Income** — green if ≥0, red if negative; TrendingUp/TrendingDown icon
4. **Remaining** — `pending + inProgress` count; shows "X in progress" + "Y pending" sub-labels

### Row 2 — AR/AP + Donut (3-column)

- AR card: teal icon, links to `/receivables`
- AP card: purple icon, links to `/payables`
- Donut chart: Completed=`#10B981`, In-Progress=`#F59E0B`, Pending=`#E5E7EB`
  - Uses recharts `PieChart` + `Pie` (innerRadius=40, outerRadius=60)

### Row 3 — Section Progress + Revenue Trend (2-column)

- Section progress: 11 progress bars, each colored by SECTION_COLORS, linked to relevant page
- Revenue trend: recharts `AreaChart` with dual areas (Revenue=navy, Net Income=teal)
  - Only shown if `trendData.length >= 2`
  - Y-axis formatter: `$XXK`
  - X-axis: abbreviated month + year (e.g., "Jan 2025")
  - Custom gradient fills via SVG `<defs>`

### Row 4 — AR Trend + Quick Nav (2-column)

- AR trend: recharts `BarChart`, teal bars, only shown if `trendData.length >= 2`
- Quick nav: 8 cards in a 2-column grid, each showing:
  - Section label + step range
  - Completion percentage (computed from steps)
  - Mini progress bar colored by the card's color

### Alerts Row (conditional)

Shown only if `financials.undepositedFunds` or `financials.uncategorizedIncome` is non-null:
- Undeposited Funds: amber card with AlertCircle icon
- Uncategorized Income: red card with AlertCircle icon

### fmtShort helper

```typescript
function fmtShort(v?: number | null) {
  if (v == null) return "—";
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return fmt(v);  // full currency format
}
```

---

## 20. TRACKER PAGE (app/tracker/page.tsx)

Does not use URL params for tracker selection — has its own internal tab selector.

### State

- `trackers: TrackerSummary[]` — list of all trackers (for tab row)
- `selectedId: string | null` — currently viewed tracker
- `tracker: Tracker | null` — full tracker with all steps
- `collapsedSections: Set<string>` — which sections are collapsed
- `editingStep: string | null` — step ID being edited for completedBy/remarks

### Month Tabs

Horizontal scrollable row of buttons. Selected = navy bg, white text. Shows completion percentage.

### Per-Step UI

Each step row:
- Step number circle (gray bg, gray text)
- Description text (strikethrough + gray if COMPLETED)
- Pencil edit button → opens inline form for `completedBy` + `remarks`
- Status cycle button: PENDING → IN_PROGRESS → COMPLETED → PENDING (wraps)

Status cycle button uses `STATUS_CONFIG`:
```typescript
const STATUS_CONFIG = {
  PENDING:     { label: "Pending",     icon: Circle,       color: "text-gray-400",   bg: "bg-gray-50",   border: "border-gray-200" },
  IN_PROGRESS: { label: "In Progress", icon: Clock,        color: "text-amber-500",  bg: "bg-amber-50",  border: "border-amber-200" },
  COMPLETED:   { label: "Completed",   icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-50", border: "border-emerald-200" },
}
```

Status update: **optimistic** — updates local state immediately, then fires `PATCH /api/steps/{id}` in background.

### Section Headers

Collapsible. Shows:
- Colored left bar (3px, section color)
- Section name + "X/Y complete" + "N in progress" (amber)
- Mini progress bar (24px wide, `w-24`)
- Percentage
- ChevronRight (collapsed) or ChevronUp (expanded)

### preparedBy

Inline editable field. Click to edit → input appears with Save/Cancel. Enter key saves, Escape cancels. Saves via `PATCH /api/trackers/{id}` with `{ preparedBy }`.

---

## 21. KEY IMPLEMENTATION NOTES

### Next.js App Router Requirements

1. **Suspense around useSearchParams:** Every component using `useSearchParams()` MUST be wrapped in `<Suspense>`. Failure causes a build error. Pattern:
   ```typescript
   export default function Page() {
     return <Suspense fallback={null}><PageInner /></Suspense>;
   }
   function PageInner() {
     const searchParams = useSearchParams();
     // ...
   }
   ```

2. **params is a Promise in API routes:** In Next.js App Router (v15+), dynamic route params are Promises:
   ```typescript
   type Ctx = { params: Promise<{ id: string }> };
   export async function GET(_req: NextRequest, { params }: Ctx) {
     const { id } = await params;  // must await!
   }
   ```

3. **"use client" for all interactive components:** Shell, Sidebar, PeriodBar, and all page inner components that use hooks must have `"use client"` at top.

4. **Server-side only for pdf-parse:** Never import `pdf-parse` in any client component. Use `require()` inside the API route handler:
   ```typescript
   // Inside POST handler:
   const pdfParse = require("pdf-parse");
   ```

### SheetJS (xlsx) Usage

```typescript
import * as XLSX from "xlsx";

// Read file from ArrayBuffer (from FileReader.readAsArrayBuffer or File.arrayBuffer())
const wb = XLSX.read(buffer, { type: "array", cellDates: false });

// Parse Excel serial dates
const d = XLSX.SSF.parse_date_code(serialNumber);
// d.y = year, d.m = month (1-12), d.d = day
```

### webkitdirectory on Input

```tsx
<input
  type="file"
  multiple
  // @ts-expect-error webkitdirectory is not in HTMLInputElement types
  webkitdirectory=""
  onChange={handleChange}
/>
```

### Tailwind 4 Import

```css
/* app/globals.css */
@import "tailwindcss";
```

This is the Tailwind 4 way — NOT `@tailwind base; @tailwind components; @tailwind utilities;`.

### Font

No special font import. Uses system fonts:
```css
font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
```

### Recharts

All charts wrapped in `ResponsiveContainer`:
```typescript
<ResponsiveContainer width="100%" height={200}>
  <AreaChart data={data}>
    ...
  </AreaChart>
</ResponsiveContainer>
```

### KPI Save Pattern

```typescript
// State
const [saving, setSaving] = useState(false);
const [saved, setSaved] = useState(false);

const handleSave = async () => {
  setSaving(true);
  await fetch(`/api/financials/${tid}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revenue: value }),
  });
  setSaving(false);
  setSaved(true);
  setTimeout(() => setSaved(false), 2000);  // green checkmark for 2 seconds
};
```

---

## 22. ACCOUNT LISTS

### Bank Accounts (BANK type)
- Freedom Chk-2292
- Freedom Sav-2309
- M&T Chk-8061
- M&T Money Market

### Credit Cards (CREDIT_CARD type)
- Capital One Spark-2152
- WinSupply-5555
- AMEX 1002
- M&T CC-6058
- Quicksilver-5998
- Savor-3956
- Shell-6406
- HD Commercial-6664

### Loans (LOAN type)
- Freedom 3731
- Freedom 3762
- Freedom 3811
- Freedom 8715
- Freedom 4488
- M&T 5411/0018
- M&T LOC 6001
- GM Financial 9016
- Guideline 401K
- M&T 6274
- M&T 6387
- M&T 7706
- M&T 7786

---

## 23. STANDALONE HTML VERSION

File: `infin-portal.html` — a single-file, self-contained replica using:
- Tailwind CSS via CDN
- Chart.js via CDN
- Lucide icons via CDN
- localStorage only (no database connection)

Use for offline demos or sharing with clients who cannot run the Node.js app. Does not connect to the SQLite database.

---

## 24. ENVIRONMENT

Single required environment variable:

```bash
# .env
DATABASE_URL="file:./prisma/pathway.db"
```

The SQLite file is stored at `prisma/pathway.db` relative to the project root. It is gitignored (add to `.gitignore` if not already).

---

## 25. COMMON EXTENSION PATTERNS

### Adding a new client
1. Add to `CLIENTS` array in `lib/clients.ts`
2. No database changes needed — trackers are scoped by the URL `client` param but not stored in DB

### Adding a new account to track
- No code changes needed — accounts are created dynamically via `POST /api/accounts`
- The `bankAccount` dropdown in deposit forms is hard-coded in the UI; add new accounts to that list in `components/bank-deposits-content.tsx`

### Adding new KPI fields to financials
1. Add column to `MonthlyFinancials` model in `prisma/schema.prisma`
2. Run `npx prisma db push`
3. Update `PATCH /api/financials/[trackerId]/route.ts` to accept new fields (partial update already works)
4. Add KPI input card in the relevant page

### Adding more years
Update the `YEARS` array in `lib/clients.ts`:
```typescript
export const YEARS = [2025, 2026, 2027];
```

### Adding a new PDF bank statement format
1. Add new format type to the union in `route.ts`
2. Add format detection regex in `detectFormat()`
3. Write parser function following the pattern of `parseMTBank` or `parseFreedomCU`
4. Add case to the `parseStatement` dispatcher switch

---

## 26. GITHUB REPOSITORY

**URL:** https://github.com/XINFINIANS/dashboard-hch

**Branch:** main

**Commit and deploy workflow:**
1. Make changes on a feature branch
2. Run `npm run build` to verify no build errors
3. Create PR, review, merge to main
4. No CI/CD configured — deploy manually

---

*This blueprint was generated from the actual source code at C:/Users/DilipAdhikari/Downloads/Dashboard HCh. All types, function signatures, algorithm descriptions, and configuration values reflect the real implementation.*
