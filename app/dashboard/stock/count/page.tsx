"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { Count } from "@/components/dashboard/stock/Count";
import { roleOf } from "@/components/dashboard/stock/shared";

/** Clinic › Stock shop › Count stock. Behind the stock-shop switch (./layout.tsx); every route checks again. */
export default function Page() {
  return (
    <StaffGate permission="stock:receive" title="Count stock">
      {(me) => <Count role={roleOf(me.permissions)} name={me.name} />}
    </StaffGate>
  );
}
