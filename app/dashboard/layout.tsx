import "./hq.css";
import { cookies } from "next/headers";
import { HqProvider } from "@/components/dashboard/hq";
import { DashboardHint, HqPortfolioBar, HqSidebarFoot } from "@/demo/DashboardExtras";
import { ROLE_COOKIE, demoMe, parseRole } from "@/demo/roles";
import { FEATURES_COOKIE, parseFeatures } from "@/demo/features";

export const metadata = { title: "Dashboard · Northbank", robots: { index: false, follow: false } };

// Rendered per request, as in production (where it's for the CSP nonce): here so the role cookie is read each time.
export const dynamic = "force-dynamic";

/**
 * Everyone signed in gets the HQ shell, with the sidebar their role allows (core/nav.ts). Only for showing: every page
 * and every route checks again (in the demo, demo/server/router.ts).
 * The layout stays put while staff move between pages (next/link), so this runs once per full page load, and pages get
 * who is signed in from here instead of waiting for /api/staff/me (components/dashboard/staff.tsx useStaff).
 *
 * Demo: who is signed in is the "Viewing as" choice in the demo bar (demo/roles.ts), read from its session cookie,
 * where production reads the staff session; the new features' switches are the demo's session cookie (demo/features.ts).
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const jar = cookies();
  const me = demoMe(parseRole(jar.get(ROLE_COOKIE)?.value), parseFeatures(jar.get(FEATURES_COOKIE)?.value));
  return (
    <HqProvider shell short={false} me={me} top={<DashboardHint />} foot={<HqSidebarFoot />} bar={<HqPortfolioBar />}>
      {children}
    </HqProvider>
  );
}
