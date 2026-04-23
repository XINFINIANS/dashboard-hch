import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ depositId: string }> };

// PATCH — update a deposit itself
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { depositId } = await params;
  const body = await req.json();
  const updated = await prisma.bankDeposit.update({
    where: { id: depositId },
    data: {
      ...(body.depositDate && { depositDate: new Date(body.depositDate) }),
      ...(body.bankDescription !== undefined && { bankDescription: body.bankDescription }),
      ...(body.depositAmount !== undefined && { depositAmount: Number(body.depositAmount) }),
      ...(body.bankAccount !== undefined && { bankAccount: body.bankAccount }),
      ...(body.remarks !== undefined && { remarks: body.remarks }),
    },
    include: { payments: true },
  });
  return NextResponse.json(updated);
}

// DELETE — delete a deposit and its payments
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { depositId } = await params;
  await prisma.bankDeposit.delete({ where: { id: depositId } });
  return NextResponse.json({ ok: true });
}

// POST — add a payment to a deposit
export async function POST(req: NextRequest, { params }: Ctx) {
  const { depositId } = await params;
  const body = await req.json();
  const payment = await prisma.depositPayment.create({
    data: {
      depositId,
      paymentId: body.paymentId ?? "",
      customer: body.customer ?? "",
      amount: Number(body.amount) || 0,
      paymentDate: body.paymentDate ? new Date(body.paymentDate) : null,
      remarks: body.remarks ?? "",
    },
  });
  return NextResponse.json(payment, { status: 201 });
}
