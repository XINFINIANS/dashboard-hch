import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const body = await req.json();
  const updated = await prisma.depositPayment.update({
    where: { id },
    data: {
      ...(body.paymentId !== undefined && { paymentId: body.paymentId }),
      ...(body.customer !== undefined && { customer: body.customer }),
      ...(body.amount !== undefined && { amount: Number(body.amount) }),
      ...(body.paymentDate !== undefined && { paymentDate: body.paymentDate ? new Date(body.paymentDate) : null }),
      ...(body.remarks !== undefined && { remarks: body.remarks }),
    },
  });
  return NextResponse.json(updated);
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  await prisma.depositPayment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
