"use client";

/**
 * Demo only: what the demo adds to the dashboard's HQ shell (components/dashboard/hq.tsx), through its slots:
 * the "Try this" card above each page, and the ways out of the dashboard (the patient pages, the portfolio)
 * at the foot of the sidebar and, on phones, in the top bar.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHq } from "@/components/dashboard/hq";
import { currentPlace } from "@/core/nav";
import { roleOpens } from "./switch-role";
import { DemoHint } from "./DemoHints";
import { PORTFOLIO_URL } from "./nav";

export function DashboardHint() {
  const pathname = usePathname() ?? "/dashboard";
  const r = useHq().me?.role;
  const role = r === "owner" || r === "admin" || r === "therapist" ? r : null;
  // A page this role can't open shows "Not part of your role": the hint says why, not how to use the page.
  const allowed = !role || !currentPlace(pathname) || roleOpens(role, pathname);
  return <DemoHint pathname={pathname} role={role} allowed={allowed} />;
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
