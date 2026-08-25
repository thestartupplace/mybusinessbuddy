import { NextResponse } from "next/server";
import { RepositoryError, repository } from "@/lib/repository";
import { buildImportPatches } from "@/lib/selectors";
import type { Kpi } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Bulk-apply a CSV report against the KPIs already on record. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const csv = (body as Record<string, unknown>)?.csv;
  if (typeof csv !== "string" || !csv.trim())
    return NextResponse.json({ error: "No CSV content received" }, { status: 400 });

  const kpis = await repository.listKpis();
  const { patches, errors } = buildImportPatches(csv, kpis);

  const updated: Kpi[] = [];
  for (const { id, name, patch } of patches) {
    try {
      updated.push(await repository.updateKpi(id, patch, "import"));
    } catch (error) {
      errors.push(
        error instanceof RepositoryError
          ? `${name}: ${error.message}`
          : `${name}: update failed`,
      );
    }
  }

  return NextResponse.json({ updated, errors });
}
