/**
 * Staff sign-in state. In the demo nobody types a code: you're signed in as whoever "Viewing as" in the demo bar
 * says (demo/roles.ts), with a strong session on an approved computer, so the dashboard shows that role in full.
 */
import { currentRole, demoMe } from "../../roles";
import { ok, route } from "../router";

route("GET", "/api/staff/me", () => ok(demoMe(currentRole())));
route("POST", "/api/staff/computer", () => ok({ ok: true }));
route("GET", "/api/staff/devices", () => ok({ devices: [] }));
route("GET", "/api/staff/devices/team", () => ok({ devices: [] }));
route("GET", "/api/staff/features", () => ok({ tasks: { admin: true, owner: true, superadmin: true } }));
