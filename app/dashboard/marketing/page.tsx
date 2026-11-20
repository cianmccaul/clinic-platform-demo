"use client";

import { DashboardShell, StaffGate } from "@/components/dashboard/staff";
import { ComingNext } from "@/components/dashboard/HqPages";

/** Where marketing will live (17 Nov 2026). Layout only, no figures yet, as in production. */
export default function MarketingPage() {
  return (
    <StaffGate permission="kpis:view" title="Marketing">
      {() => (
        <DashboardShell bare title="Marketing" lede="Where new patients come from and what brings them back.">
          <ComingNext title="Marketing: coming next" items={["New patients by source", "Website visits and bookings", "Google reviews", "Email newsletters", "Instagram", "Facebook"]} note="Connects automatically once set up." />
        </DashboardShell>
      )}
    </StaffGate>
  );
}
