"use client";

import { Notice } from "@/components/Brand";
import { FrontDesk, Overview } from "@/components/dashboard/HqPages";
import { DashboardShell, FaceIdTip, SignIn, StrongSignInNotice, TeamWaitingDevices, WaitingDevices, useStaff } from "@/components/dashboard/staff";

/**
 * The dashboard home: sign in, then the home page for your role (core/nav.ts names it). Owners and super admins:
 * Overview, with the KPI figures. Reception: Front desk, what needs doing and quick links. Therapists: Home,
 * their own pages. The sidebar has everything else; sign out is in the menu under your name.
 */
export default function DashboardHome() {
  const { me, error, reload, computerError } = useStaff();

  if (error) {
    return (
      <DashboardShell title="Dashboard" narrow>
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      </DashboardShell>
    );
  }
  if (!me) return <DashboardShell title="Dashboard" narrow>{<p className="secondary">Loading…</p>}</DashboardShell>;
  if (!me.signedIn) return <SignIn />;

  const first = me.name.split(" ")[0];
  // The home is chosen by role, never by what this session happens to allow (a weak session says so in its own card).
  const owner = me.role === "owner" || me.role === "superadmin";
  const desk = me.role === "admin";
  const today = new Date().toLocaleDateString("en-IE", { timeZone: "Europe/Dublin", weekday: "long", day: "numeric", month: "long" });

  return (
    <DashboardShell
      title={`${greeting()}, ${first}`}
      lede={owner ? `${today}. How Northbank is doing, and what needs you.` : desk ? `${today}. What needs doing at the desk.` : `${today}. Your pages.`}
      bare>
      <div className="stack-5">
        {me.limited && <StrongSignInNotice me={me} onDone={reload} computerError={computerError} />}
        {me.strong && <WaitingDevices devices={me.waitingDevices} onChange={reload} />}
        {me.strong && me.approvesDevices && <TeamWaitingDevices />}
        <FaceIdTip me={me} />
        {me.limited ? null : owner ? <Overview perms={me.permissions} features={me.features} /> : <FrontDesk perms={me.permissions} timesheets={me.timesheets} desk={desk} />}
      </div>
    </DashboardShell>
  );
}

/** "Good morning" and so on, by the clinic's clock. */
function greeting() {
  const h = Number(new Date().toLocaleString("en-IE", { timeZone: "Europe/Dublin", hour: "numeric", hour12: false }));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
