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

export const ROUTE_NEEDS: Record<string, Permission> = {
  // Who is signed in, and their own devices: everyone on the staff
  "POST /api/staff/computer": "guides:therapist",
  "GET /api/staff/devices": "guides:therapist",
  "GET /api/staff/devices/team": "guides:therapist",
  "GET /api/staff/guides": "guides:therapist",
  "GET /api/staff/guides/:slug": "guides:therapist",
  "GET /api/staff/timesheets": "guides:therapist",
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
};
