import { DashboardShell } from "@/components/dashboard/staff";
import { DashLinkServer } from "./not-found-link";

/**
 * A dashboard address that isn't there for you: a page that doesn't exist, or a new feature that's off or not opened to
 * your role (core/features.ts). The same words either way, so nobody can tell a hidden feature exists.
 */
export default function DashboardNotFound() {
  return (
    <DashboardShell title="Not found" narrow>
      <p>There&apos;s nothing at this address.</p>
      <p>
        <DashLinkServer href="/dashboard">Back to the dashboard</DashLinkServer>
      </p>
    </DashboardShell>
  );
}
