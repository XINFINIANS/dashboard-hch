import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { trackerId, deposits } = await req.json();
    if (!trackerId || !Array.isArray(deposits) || deposits.length === 0) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const created = await prisma.$transaction(
      deposits.map((d: { depositDate: string; bankDescription: string; depositAmount: number; bankAccount: string; remarks?: string }) =>
        prisma.bankDeposit.create({
          data: {
            trackerId,
            depositDate: new Date(d.depositDate),
            bankDescription: d.bankDescription ?? "",
            depositAmount: Number(d.depositAmount) || 0,
            bankAccount: d.bankAccount ?? "Freedom Chk \u2013 2292",
            remarks: d.remarks ?? "",
          },
          include: { payments: true },
        })
      )
    );

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
