import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET() {
  try {
    await db.get(sql`SELECT 1`);
    return NextResponse.json({
      status: "ok",
      db: "ok",
      timestamp: Date.now(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        db: "error",
        error: (error as Error).message,
        timestamp: Date.now(),
      },
      { status: 503 }
    );
  }
}
