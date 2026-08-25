import { NextResponse } from "next/server";
import { repository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/**
 * Restores the seeded values.
 *
 * Lives under /api/admin rather than /api/kpis so it can never be confused with
 * a KPI id by the dynamic `[id]` route. Available in development and test runs
 * so end-to-end tests start from a known state; in production it is off unless
 * `ALLOW_DATA_RESET=1` is set explicitly.
 */
export async function POST() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DATA_RESET !== "1")
    return NextResponse.json({ error: "Not available" }, { status: 404 });

  await repository.reset();
  const snapshot = await repository.getSnapshot();
  return NextResponse.json({ ok: true, kpis: snapshot.kpis.length });
}
