import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ trackerId: string; type: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { trackerId, type } = await params;
  const agingType = type.toUpperCase() as "AR" | "AP";
  const bucket = await prisma.agingBucket.findUnique({
    where: { trackerId_agingType: { trackerId, agingType } },
  });
  return NextResponse.json(bucket ?? null);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { trackerId, type } = await params;
  const agingType = type.toUpperCase() as "AR" | "AP";
  const body = await req.json();

  const tracker = await prisma.pathwayTracker.findUnique({ where: { id: trackerId } });
  if (!tracker) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const bucket = await prisma.agingBucket.upsert({
    where: { trackerId_agingType: { trackerId, agingType } },
    create: { trackerId, agingType, month: tracker.month, year: tracker.year, ...body },
    update: body,
  });
  return NextResponse.json(bucket);
}
