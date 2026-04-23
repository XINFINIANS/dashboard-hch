import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/financials — all months for trend charts
export async function GET() {
  const fins = await prisma.monthlyFinancials.findMany({
    orderBy: [{ year: "asc" }, { month: "asc" }],
  });
  return NextResponse.json(fins);
}
