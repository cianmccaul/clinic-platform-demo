"use client";

/**
 * Demo only: what the demo adds to the dashboard's HQ shell (components/dashboard/hq.tsx), through its slots:
 * the "Try this" card above each page, and the ways out of the dashboard (the patient pages, the portfolio)
 * at the foot of the sidebar and, on phones, in the top bar.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHq } from "@/components/dashboard/hq";
import { DemoHint } from "./DemoHints";
import { PORTFOLIO_URL } from "./nav";

export function DashboardHint() {
  const role = useHq().me?.role;
  return <DemoHint pathname={usePathname() ?? "/dashboard"} role={role === "owner" || role === "admin" || role === "therapist" ? role : null} />;
}

export function HqSidebarFoot() {
  return (
    <>
      <Link className="hq-foot-link" href="/">
        Patient booking pages <span aria-hidden="true">→</span>
      </Link>
      <a className="demo-portfolio hq-foot-link" href={PORTFOLIO_URL}>
        <span aria-hidden="true">←</span> Back to portfolio
      </a>
    </>
  );
}

/** Phones: the sidebar is a drawer, so the way back to the portfolio sits in the top bar too. */
export function HqPortfolioBar() {
  return (
    <a className="demo-portfolio hq-bar-portfolio" href={PORTFOLIO_URL}>
      <span aria-hidden="true">←</span> Portfolio
    </a>
  );
}
