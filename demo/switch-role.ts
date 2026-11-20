"use client";

import { currentPlace, linkShown } from "@/core/nav";
import { demoMe, setDemoRole, type DemoRole } from "./roles";

/** Whether this role's sidebar has this page (home always). Pages outside the sidebar: no. */
export function roleOpens(role: DemoRole, pathname: string): boolean {
  if (pathname === "/dashboard") return true;
  const me = demoMe(role);
  const place = currentPlace(pathname);
  return !!place && linkShown({ permissions: me.permissions, timesheets: me.timesheets })(place.link);
}

/** Where switching to `role` lands: this page if their role opens it, otherwise their home page. Pure, tested. */
export const pageAfterSwitch = (role: DemoRole, pathname: string): string => (roleOpens(role, pathname) ? pathname : "/dashboard");

/**
 * Demo only: be someone else. A full page load, as after signing in for real, so the dashboard's layout draws their
 * sidebar from the start.
 */
export function switchRole(role: DemoRole, pathname = window.location.pathname) {
  setDemoRole(role);
  const to = pageAfterSwitch(role, pathname);
  window.location.assign(to === pathname ? pathname + window.location.search : to);
}
