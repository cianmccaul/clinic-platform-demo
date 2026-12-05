/**
 * What each staff route of the demo server needs, copied from production's routes (each one's requireStaff call in
 * app/api). demo/server/router.ts refuses a request whose role lacks it, so typing a page's address, or calling the
 * API from the console, gets nothing a role shouldn't see. Routes not listed are the patients' own (booking, paying,
 * managing a booking), which need no staff sign-in.
 *
 * A few routes check more inside the handler, as production does: a therapist only books, and takes payments, for
 * their own diary (phone-booking:own without phone-booking); refunding or cancelling a voucher needs vouchers:manage.
 */
import type { Permission } from "@/core/roles";
import type { FeatureKey } from "@/core/features";

export const ROUTE_NEEDS: Record<string, Permission> = {
  // Who is signed in, and their own devices: everyone on the staff
  "POST /api/staff/computer": "guides:therapist",
  "GET /api/staff/devices": "guides:therapist",
  "GET /api/staff/devices/team": "guides:therapist",
  "GET /api/staff/guides": "guides:therapist",
  "GET /api/staff/guides/:slug": "guides:therapist",
  "GET /api/staff/timesheets": "guides:therapist",
  "POST /api/staff/timesheets": "guides:therapist",
  "PATCH /api/staff/timesheets/:id": "guides:therapist",
  "DELETE /api/staff/timesheets/:id": "guides:therapist",
  "POST /api/staff/timesheets/clock": "guides:therapist",
  // Booking a patient in, and payments for past appointments: therapists for their own diary
  "GET /api/admin/phone-booking": "phone-booking:own",
  "POST /api/admin/phone-booking": "phone-booking:own",
  "POST /api/admin/slot-check": "phone-booking:own",
  "GET /api/staff/visit-payments": "phone-booking:own",
  "POST /api/staff/visit-payments": "phone-booking:own",
  // Reception and up
  "POST /api/admin/saved-card": "phone-booking",
  "GET /api/admin/pay-links": "phone-booking",
  "POST /api/admin/pay-links": "phone-booking",
  "POST /api/admin/patient-lookup": "phone-booking",
  "GET /api/admin/bookings": "bookings:view",
  "GET /api/admin/invoices": "bookings:view",
  "POST /api/admin/invoices": "bookings:view",
  "GET /api/admin/machine-clashes": "bookings:view",
  "GET /api/admin/uninvoiced": "bookings:view",
  "GET /api/admin/waitlist": "bookings:view",
  "POST /api/admin/waitlist": "bookings:manage",
  "POST /api/admin/action": "bookings:manage",
  "GET /api/admin/appointments": "bookings:manage",
  "POST /api/admin/appointments": "bookings:manage",
  "GET /api/admin/flags": "clinic:controls",
  "POST /api/admin/flags": "clinic:controls",
  "GET /api/admin/audit": "clinic:controls",
  "POST /api/cron/reconcile": "clinic:controls",
  "GET /api/admin/vouchers": "vouchers:use",
  "POST /api/admin/vouchers": "vouchers:use",
  "GET /api/staff/tasks": "tasks:use",
  "GET /api/staff/messages": "messages:use",
  "PATCH /api/staff/messages/:id": "messages:use",
  "GET /api/admin/shifts": "shifts:manage",
  "GET /api/admin/email-templates": "emails:edit",
  // Owners and super admins
  "GET /api/admin/kpis": "kpis:view",
  "POST /api/admin/kpis": "kpis:view",
  "GET /api/admin/therapist-stats": "kpis:view",
  "GET /api/staff/team": "staff:manage",
  "GET /api/staff/practitioners": "staff:manage",
  "GET /api/staff/features": "staff:manage",
  "GET /api/admin/payment-rules": "staff:manage",
  "POST /api/admin/payment-rules": "staff:manage",
  "GET /api/admin/rent-statements": "kpis:view",
  "POST /api/admin/rent-statements": "kpis:view",
  // What's new (owners and super admins)
  "GET /api/staff/whats-new": "features:preview",
  "PATCH /api/staff/whats-new": "features:preview",
  "POST /api/staff/whats-new": "features:preview",
  // New features: also behind their switches (ROUTE_FEATURES)
  "GET /api/admin/weekly-numbers": "kpis:view",
  "POST /api/admin/weekly-numbers": "kpis:view",
  "GET /api/admin/weekly-numbers/therapists": "kpis:view",
  "GET /api/staff/stock": "stock:flag",
  "POST /api/staff/stock": "stock:manage",
  "GET /api/staff/stock/:id": "stock:flag",
  "PATCH /api/staff/stock/:id": "stock:manage",
  "POST /api/staff/stock/:id/image": "stock:manage",
  "DELETE /api/staff/stock/:id/image": "stock:manage",
  "POST /api/staff/stock/flag": "stock:flag",
  "POST /api/staff/stock/undo": "stock:flag",
  "POST /api/staff/stock/delivery": "stock:receive",
  "POST /api/staff/stock/count": "stock:receive",
  "POST /api/staff/stock/import": "stock:manage",
  "DELETE /api/staff/stock/:id": "stock:manage",
  "POST /api/staff/stock/:id/restore": "stock:manage",
  "PUT /api/staff/stock/:id/image": "stock:manage",
  // The reception TV (owners and super admins while it's being tried). The TV's own routes (/api/tv/*) need its screen key instead.
  "GET /api/staff/tv": "features:preview",
  "POST /api/staff/tv": "features:preview",
  "PUT /api/staff/tv/upload": "features:preview",
};

/**
 * Routes of a new feature (core/features.ts): they answer 404 to anyone the feature isn't visible to, as production's
 * requireFeature does (lib/feature-gate.ts), so nobody can tell they exist.
 */
export const ROUTE_FEATURES: Record<string, FeatureKey> = Object.fromEntries(
  Object.keys(ROUTE_NEEDS).flatMap((k): [string, FeatureKey][] =>
    k.includes("/api/admin/weekly-numbers/therapists") ? [[k, "weekly-numbers-therapists"]] : k.includes("/api/admin/weekly-numbers") ? [[k, "weekly-numbers"]] : k.includes("/api/staff/stock") ? [[k, "stock-shop"]] : k.includes("/api/staff/tv") ? [[k, "reception-tv"]] : []
  )
);
