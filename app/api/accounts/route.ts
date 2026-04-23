import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const tid = req.nextUrl.searchParams.get("trackerId");
  if (!tid) return NextResponse.json([]);
  const accounts = await prisma.accountBalance.findMany({
    where: { trackerId: tid },
    orderBy: { accountName: "asc" },
  });
  return NextResponse.json(accounts);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { trackerId, accountName, accountType, stepNumber, statementBalance, qboBalance, notes } = body;
  const acc = await prisma.accountBalance.upsert({
    where: { trackerId_accountName: { trackerId, accountName } },
    create: { trackerId, accountName, accountType, stepNumber, statementBalance, qboBalance, notes: notes ?? "" },
    update: { statementBalance, qboBalance, notes: notes ?? "" },
  });
  return NextResponse.json(acc);
}
