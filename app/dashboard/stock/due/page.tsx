"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { DueSoon } from "@/components/dashboard/stock/Lists";
import { roleOf } from "@/components/dashboard/stock/shared";

/** Clinic › Stock shop › Due soon. Behind the stock-shop switch (./layout.tsx); every route checks again. */
export default function Page() {
  return (
    <StaffGate permission="stock:flag" title="Due soon">
      {(me) => <DueSoon role={roleOf(me.permissions)} />}
    </StaffGate>
  );
}
