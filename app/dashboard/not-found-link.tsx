"use client";

import type { ReactNode } from "react";
import { DashLink } from "@/components/dashboard/hq";

/** DashLink, for the server-rendered not-found page. */
export function DashLinkServer({ href, children }: { href: string; children: ReactNode }) {
  return <DashLink href={href}>{children}</DashLink>;
}
