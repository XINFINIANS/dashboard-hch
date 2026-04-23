import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/trackers/[id] — fetch tracker with all steps
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const tracker = await prisma.pathwayTracker.findUnique({
    where: { id },
    include: { steps: { orderBy: { sortOrder: "asc" } } },
  });

  if (!tracker) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(tracker);
}

// PATCH /api/trackers/[id] — update preparedBy
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const { preparedBy } = body as { preparedBy: string };

  const tracker = await prisma.pathwayTracker.update({
    where: { id },
    data: { preparedBy: preparedBy ?? "" },
  });

  return NextResponse.json(tracker);
}

// DELETE /api/trackers/[id]
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.pathwayTracker.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
