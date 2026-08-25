import { NextResponse } from "next/server";
import { repository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Most recent first. */
export async function GET() {
  const events = await repository.listActivity();
  return NextResponse.json({ events });
}
