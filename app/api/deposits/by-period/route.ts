import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

async function getOrCreateTracker(month: number, year: number) {
  let tracker = await prisma.pathwayTracker.findUnique({ where: { month_year: { month, year } } });
  if (!tracker) {
    tracker = await prisma.pathwayTracker.create({ data: { month, year } });
  }
  return tracker;
}

export async function GET(req: NextRequest) {
  const month = parseInt(req.nextUrl.searchParams.get("month") ?? "0");
  const year  = parseInt(req.nextUrl.searchParams.get("year")  ?? "0");
  if (!month || !year) return NextResponse.json({ error: "month and year required" }, { status: 400 });

  const start = new Date(year, month - 1, 1);
  const end   = new Date(year, month, 1);

  const deposits = await prisma.bankDeposit.findMany({
    where: { depositDate: { gte: start, lt: end } },
    include: { payments: { orderBy: { createdAt: "asc" } } },
    orderBy: { depositDate: "asc" },
  });
  return NextResponse.json(deposits);
}

export async function POST(req: NextRequest) {
  const month = parseInt(req.nextUrl.searchParams.get("month") ?? "0");
  const year  = parseInt(req.nextUrl.searchParams.get("year")  ?? "0");
  if (!month || !year) return NextResponse.json({ error: "month and year required" }, { status: 400 });

  const body = await req.json();
  const tracker = await getOrCreateTracker(month, year);

  const deposit = await prisma.bankDeposit.create({
    data: {
      trackerId:       tracker.id,
      depositDate:     new Date(body.depositDate),
      bankDescription: body.bankDescription ?? "",
      depositAmount:   Number(body.depositAmount) || 0,
      bankAccount:     body.bankAccount ?? "M&T Chk \u2013 8061",
      remarks:         body.remarks ?? "",
    },
    include: { payments: true },
  });
  return NextResponse.json(deposit, { status: 201 });
}
