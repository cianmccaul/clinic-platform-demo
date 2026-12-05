"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { TvAdmin } from "@/components/dashboard/tv/TvAdmin";

/** Clinic › Reception TV. Behind the reception-tv switch (./layout.tsx); every route checks again. */
export default function Page() {
  return (
    <StaffGate permission="features:preview" title="Reception TV">
      {() => <TvAdmin />}
    </StaffGate>
  );
}
