"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { WeeklyNumbers } from "@/components/dashboard/WeeklyNumbers";

/** Performance › Numbers › Weekly numbers by therapist. Hidden behind its switch by ./layout.tsx. */
export default function WeeklyTherapistsPage() {
  return (
    <StaffGate permission="kpis:view" title="Weekly numbers by therapist">
      {() => <WeeklyNumbers tab="therapists" />}
    </StaffGate>
  );
}
