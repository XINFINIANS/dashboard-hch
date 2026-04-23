import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

async function getOrCreateTracker(month: number, year: number) {
  let tracker = await prisma.pathwayTracker.findUnique({ where: { month_year: { month, year } } });
  if (!tracker) {
    tracker = await prisma.pathwayTracker.create({ data: { month, year } });
  }
  return tracker;
}

export async function POST(req: NextRequest) {
  const month = parseInt(req.nextUrl.searchParams.get("month") ?? "0");
  const year  = parseInt(req.nextUrl.searchParams.get("year")  ?? "0");
  if (!month || !year) return NextResponse.json({ error: "month and year required" }, { status: 400 });

  const body = await req.json();
  const rows: { depositDate: string; bankDescription: string; depositAmount: number; bankAccount?: string }[] = body.deposits ?? [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "deposits array required" }, { status: 400 });
  }

  const tracker = await getOrCreateTracker(month, year);

  const created = await Promise.all(
    rows.map(r =>
      prisma.bankDeposit.create({
        data: {
          trackerId:       tracker.id,
          depositDate:     new Date(r.depositDate),
          bankDescription: r.bankDescription ?? "",
          depositAmount:   Number(r.depositAmount) || 0,
          bankAccount:     r.bankAccount ?? "M&T Chk \u2013 8061",
          remarks:         "",
        },
        include: { payments: true },
      })
    )
  );

  return NextResponse.json(created, { status: 201 });
}
