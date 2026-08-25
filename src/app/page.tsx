import { DashboardView } from "@/components/dashboard/DashboardView";
import { DashboardProvider } from "@/components/providers/DashboardProvider";
import { repository } from "@/lib/repository";

/**
 * Server component: reads the snapshot straight from the repository (no HTTP
 * round-trip on first paint) and hands it to the client store.
 */
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const snapshot = await repository.getSnapshot();

  return (
    <DashboardProvider snapshot={snapshot}>
      <DashboardView />
    </DashboardProvider>
  );
}
