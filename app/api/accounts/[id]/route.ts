import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const body = await req.json();
  const acc = await prisma.accountBalance.update({ where: { id }, data: body });
  return NextResponse.json(acc);
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  await prisma.accountBalance.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
