"use client";

/**
 * ReconContext — shared session state for uploaded reconciliation files.
 * Uploaded once on the Reconciliation page, consumed anywhere (e.g. Invoices, Payments).
 * Wrap the app with <ReconProvider>; read state via useReconContext().
 */

import { createContext, useContext, useState } from "react";

export type FileData = { headers: string[]; rows: Record<string, unknown>[] };
export type StInvCols  = { invoiceNum: string|null; customer: string|null; amount: string|null; date: string|null };
export type QboInvCols = { num: string|null; customer: string|null; amount: string|null; date: string|null; type: string|null };
export type QboCmCols  = { num: string|null; customer: string|null; amount: string|null; date: string|null };
export type StPayCols  = { paymentId: string|null; customer: string|null; amount: string|null; date: string|null };
export type QboPayCols = { num: string|null; memo: string|null; customer: string|null; amount: string|null; date: string|null; type: string|null };

interface ReconCtx {
  stInvFileName:  string|null; setStInvFileName:  (v: string|null) => void;
  stInvData:      FileData|null; setStInvData:    (v: FileData|null) => void;
  stInvCols:      StInvCols;  setStInvCols:       (v: StInvCols | ((p: StInvCols) => StInvCols)) => void;

  qboInvFileName: string|null; setQboInvFileName: (v: string|null) => void;
  qboInvData:     FileData|null; setQboInvData:   (v: FileData|null) => void;
  qboInvCols:     QboInvCols; setQboInvCols:      (v: QboInvCols | ((p: QboInvCols) => QboInvCols)) => void;

  qboCmFileName:  string|null; setQboCmFileName:  (v: string|null) => void;
  qboCmData:      FileData|null; setQboCmData:    (v: FileData|null) => void;
  qboCmCols:      QboCmCols;  setQboCmCols:       (v: QboCmCols | ((p: QboCmCols) => QboCmCols)) => void;

  stPayFileName:  string|null; setStPayFileName:  (v: string|null) => void;
  stPayData:      FileData|null; setStPayData:    (v: FileData|null) => void;
  stPayCols:      StPayCols;  setStPayCols:       (v: StPayCols | ((p: StPayCols) => StPayCols)) => void;

  qboPayFileName: string|null; setQboPayFileName: (v: string|null) => void;
  qboPayData:     FileData|null; setQboPayData:   (v: FileData|null) => void;
  qboPayCols:     QboPayCols; setQboPayCols:      (v: QboPayCols | ((p: QboPayCols) => QboPayCols)) => void;
}

const ReconContext = createContext<ReconCtx | null>(null);

export function ReconProvider({ children }: { children: React.ReactNode }) {
  const [stInvFileName,  setStInvFileName]  = useState<string|null>(null);
  const [stInvData,      setStInvData]      = useState<FileData|null>(null);
  const [stInvCols,      setStInvCols]      = useState<StInvCols>({ invoiceNum: null, customer: null, amount: null, date: null });

  const [qboInvFileName, setQboInvFileName] = useState<string|null>(null);
  const [qboInvData,     setQboInvData]     = useState<FileData|null>(null);
  const [qboInvCols,     setQboInvCols]     = useState<QboInvCols>({ num: null, customer: null, amount: null, date: null, type: null });

  const [qboCmFileName,  setQboCmFileName]  = useState<string|null>(null);
  const [qboCmData,      setQboCmData]      = useState<FileData|null>(null);
  const [qboCmCols,      setQboCmCols]      = useState<QboCmCols>({ num: null, customer: null, amount: null, date: null });

  const [stPayFileName,  setStPayFileName]  = useState<string|null>(null);
  const [stPayData,      setStPayData]      = useState<FileData|null>(null);
  const [stPayCols,      setStPayCols]      = useState<StPayCols>({ paymentId: null, customer: null, amount: null, date: null });

  const [qboPayFileName, setQboPayFileName] = useState<string|null>(null);
  const [qboPayData,     setQboPayData]     = useState<FileData|null>(null);
  const [qboPayCols,     setQboPayCols]     = useState<QboPayCols>({ num: null, memo: null, customer: null, amount: null, date: null, type: null });

  return (
    <ReconContext.Provider value={{
      stInvFileName, setStInvFileName,
      stInvData, setStInvData,
      stInvCols, setStInvCols: setStInvCols as ReconCtx["setStInvCols"],

      qboInvFileName, setQboInvFileName,
      qboInvData, setQboInvData,
      qboInvCols, setQboInvCols: setQboInvCols as ReconCtx["setQboInvCols"],

      qboCmFileName, setQboCmFileName,
      qboCmData, setQboCmData,
      qboCmCols, setQboCmCols: setQboCmCols as ReconCtx["setQboCmCols"],

      stPayFileName, setStPayFileName,
      stPayData, setStPayData,
      stPayCols, setStPayCols: setStPayCols as ReconCtx["setStPayCols"],

      qboPayFileName, setQboPayFileName,
      qboPayData, setQboPayData,
      qboPayCols, setQboPayCols: setQboPayCols as ReconCtx["setQboPayCols"],
    }}>
      {children}
    </ReconContext.Provider>
  );
}

export function useReconContext() {
  const ctx = useContext(ReconContext);
  if (!ctx) throw new Error("useReconContext must be used inside <ReconProvider>");
  return ctx;
}
