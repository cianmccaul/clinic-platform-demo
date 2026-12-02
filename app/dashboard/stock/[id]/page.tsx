"use client";

import { StaffGate } from "@/components/dashboard/staff";
import { Item } from "@/components/dashboard/stock/Item";
import { roleOf } from "@/components/dashboard/stock/shared";

/** One stock item: the page a shelf QR code opens (https://<hub>/stock/<id>). Signed out, the sign-in comes back here. */
export default function Page({ params }: { params: { id: string } }) {
  const { id } = params;
  return <StaffGate permission="stock:flag" title="Stock item">{(me) => <Item id={id} role={roleOf(me.permissions)} />}</StaffGate>;
}
