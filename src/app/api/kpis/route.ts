import { NextResponse } from "next/server";
import { repository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Full dashboard snapshot: reference data plus the current KPI set. */
export async function GET() {
  const snapshot = await repository.getSnapshot();
  return NextResponse.json(snapshot);
}
