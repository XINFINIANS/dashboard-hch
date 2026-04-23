import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ trackerId: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { trackerId } = await params;
  const deposits = await prisma.bankDeposit.findMany({
    where: { trackerId },
    include: { payments: { orderBy: { createdAt: "asc" } } },
    orderBy: { depositDate: "asc" },
  });
  return NextResponse.json(deposits);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { trackerId } = await params;
  const body = await req.json();
  const deposit = await prisma.bankDeposit.create({
    data: {
      trackerId,
      depositDate: new Date(body.depositDate),
      bankDescription: body.bankDescription ?? "",
      depositAmount: Number(body.depositAmount) || 0,
      bankAccount: body.bankAccount ?? "Freedom Chk-2292",
      remarks: body.remarks ?? "",
    },
    include: { payments: true },
  });
  return NextResponse.json(deposit, { status: 201 });
}
