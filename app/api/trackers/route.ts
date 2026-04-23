import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PATHWAY_STEPS } from "@/lib/pathway-steps";

// GET /api/trackers — list all months
export async function GET() {
  const trackers = await prisma.pathwayTracker.findMany({
    orderBy: [{ year: "desc" }, { month: "desc" }],
    include: { steps: { select: { status: true } } },
  });

  const result = trackers.map((t) => {
    const total = t.steps.length;
    const completed = t.steps.filter((s) => s.status === "COMPLETED").length;
    const inProgress = t.steps.filter((s) => s.status === "IN_PROGRESS").length;
    return {
      id: t.id,
      month: t.month,
      year: t.year,
      preparedBy: t.preparedBy,
      total,
      completed,
      inProgress,
      createdAt: t.createdAt,
    };
  });

  return NextResponse.json(result);
}

// POST /api/trackers — create a new monthly tracker
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { month, year, preparedBy } = body as { month: number; year: number; preparedBy?: string };

  if (!month || !year || month < 1 || month > 12) {
    return NextResponse.json({ error: "Invalid month or year" }, { status: 400 });
  }

  // Check if already exists
  const existing = await prisma.pathwayTracker.findUnique({ where: { month_year: { month, year } } });
  if (existing) {
    return NextResponse.json({ error: "Tracker for this month already exists", id: existing.id }, { status: 409 });
  }

  const tracker = await prisma.pathwayTracker.create({
    data: {
      month,
      year,
      preparedBy: preparedBy || "",
      steps: {
        create: PATHWAY_STEPS.map((s) => ({
          stepNumber: s.stepNumber,
          section: s.section,
          description: s.description,
          sortOrder: s.sortOrder,
          status: "PENDING",
        })),
      },
    },
    include: { steps: { orderBy: { sortOrder: "asc" } } },
  });

  return NextResponse.json(tracker, { status: 201 });
}
