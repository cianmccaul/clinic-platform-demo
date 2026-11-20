"use client";

import { DashboardShell, StaffGate } from "@/components/dashboard/staff";
import { ComingNext } from "@/components/dashboard/HqPages";

/** The team at a glance (17 Nov 2026). Layout only, as in production; sign-ins and roles stay under People & access. */
export default function PeoplePage() {
  return (
    <StaffGate permission="staff:manage" title="Team">
      {() => (
        <DashboardShell bare title="Team" lede="Who's working, how the week is going and what's coming up for the team.">
          <ComingNext title="Team: coming next" items={["Who's in today, from Cliniko and the rota", "Each person's tasks for the week", "Hours worked, from Timesheets", "Holidays and time off", "Training and CPD"]} note="Connects automatically once set up." />
        </DashboardShell>
      )}
    </StaffGate>
  );
}
