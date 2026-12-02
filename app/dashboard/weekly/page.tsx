"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { WeeklyNumbers } from "@/components/dashboard/WeeklyNumbers";

/** Performance › Numbers › Weekly numbers (the clinic). Hidden behind the weekly-numbers switch by ./layout.tsx. */
export default function WeeklyPage() {
  return (
    <StaffGate permission="kpis:view" title="Weekly numbers">
      {() => <WeeklyNumbers tab="clinic" />}
    </StaffGate>
  );
}
