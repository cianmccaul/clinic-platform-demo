"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { Basket } from "@/components/dashboard/stock/Lists";
import { roleOf } from "@/components/dashboard/stock/shared";

/** Clinic › Stock shop › Basket. Behind the stock-shop switch (./layout.tsx); every route checks again. */
export default function Page() {
  return (
    <StaffGate permission="stock:manage" title="Basket">
      {(me) => <Basket role={roleOf(me.permissions)} />}
    </StaffGate>
  );
}
