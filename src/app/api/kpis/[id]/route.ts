import { NextResponse } from "next/server";
import { RepositoryError, repository, type KpiPatch } from "@/lib/repository";

export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(_request: Request, { params }: Params) {
  const kpi = await repository.getKpi(params.id);
  if (!kpi) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(kpi);
}

/** Update the fields a user can edit from the dashboard. */
export async function PATCH(request: Request, { params }: Params) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const patch: KpiPatch = {};

  if ("actual" in input) {
    const n = Number(input.actual);
    if (!Number.isFinite(n))
      return NextResponse.json(
        { error: "`actual` must be a number" },
        { status: 422 },
      );
    patch.actual = n;
  }
  if ("target" in input) {
    const n = Number(input.target);
    if (!Number.isFinite(n))
      return NextResponse.json(
        { error: "`target` must be a number" },
        { status: 422 },
      );
    patch.target = n;
  }
  if ("notes" in input) {
    patch.notes = input.notes === null ? null : String(input.notes);
  }

  if (Object.keys(patch).length === 0)
    return NextResponse.json({ error: "Nothing to update" }, { status: 422 });

  try {
    const updated = await repository.updateKpi(params.id, patch);
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof RepositoryError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
