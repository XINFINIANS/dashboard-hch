import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// PATCH /api/steps/[id] — update a single step
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const { status, completedBy, remarks } = body as {
    status?: "PENDING" | "IN_PROGRESS" | "COMPLETED";
    completedBy?: string;
    remarks?: string;
  };

  const data: Record<string, unknown> = {};
  if (status !== undefined) {
    data.status = status;
    data.completedAt = status === "COMPLETED" ? new Date() : null;
  }
  if (completedBy !== undefined) data.completedBy = completedBy;
  if (remarks !== undefined) data.remarks = remarks;

  const step = await prisma.pathwayStep.update({ where: { id }, data });

  return NextResponse.json(step);
}
