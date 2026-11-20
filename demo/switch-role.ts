"use client";

import { currentPlace, linkShown } from "@/core/nav";
import { demoMe, setDemoRole, type DemoRole } from "./roles";

/** Where switching to `role` lands: this page if their role opens it, otherwise their home page. Pure, tested. */
export function pageAfterSwitch(role: DemoRole, pathname: string): string {
  if (pathname === "/dashboard") return pathname;
  const me = demoMe(role);
  const place = currentPlace(pathname);
  return place && linkShown({ permissions: me.permissions, timesheets: me.timesheets })(place.link) ? pathname : "/dashboard";
}

/**
 * Demo only: be someone else. A full page load, as after signing in for real, so the dashboard's layout draws their
 * sidebar from the start.
 */
export function switchRole(role: DemoRole, pathname = window.location.pathname) {
  setDemoRole(role);
  const to = pageAfterSwitch(role, pathname);
  window.location.assign(to === pathname ? pathname + window.location.search : to);
}
