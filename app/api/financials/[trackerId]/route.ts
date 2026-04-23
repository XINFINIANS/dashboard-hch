import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ trackerId: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { trackerId } = await params;
  const fin = await prisma.monthlyFinancials.findUnique({ where: { trackerId } });
  if (!fin) return NextResponse.json(null);
  return NextResponse.json(fin);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { trackerId } = await params;
  const body = await req.json();

  // Get tracker to fill month/year
  const tracker = await prisma.pathwayTracker.findUnique({ where: { id: trackerId } });
  if (!tracker) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const fin = await prisma.monthlyFinancials.upsert({
    where: { trackerId },
    create: { trackerId, month: tracker.month, year: tracker.year, ...body },
    update: body,
  });
  return NextResponse.json(fin);
}
