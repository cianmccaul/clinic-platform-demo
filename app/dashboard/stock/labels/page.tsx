"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { Labels } from "@/components/dashboard/stock/Lists";
import { roleOf } from "@/components/dashboard/stock/shared";

/** Clinic › Stock shop › Shelf labels. Behind the stock-shop switch (./layout.tsx); every route checks again. */
export default function Page() {
  return (
    <StaffGate permission="stock:manage" title="Shelf labels">
      {(me) => <Labels role={roleOf(me.permissions)} />}
    </StaffGate>
  );
}
