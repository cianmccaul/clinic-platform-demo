/**
 * Demo only: the patient pages, for the demo's sidebar (desktop) and Menu
 * (phones), and the "try this" hint shown on each page. The dashboard has its
 * own sidebar, built from the signed-in role (core/nav.ts).
 */
import type { DemoRole } from "./roles";

export const PORTFOLIO_URL = "https://cianmccaul.vercel.app";

export type NavItem = { href: string; label: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Patients",
    items: [
      { href: "/", label: "Book an appointment" },
      { href: "/manage", label: "Manage a booking" },
      { href: "/vouchers", label: "Buy a gift voucher" },
      { href: "/vouchers/balance", label: "Check a gift voucher" },
      { href: "/waitlist", label: "Join the waitlist" },
      { href: "/cancellation-policy", label: "Cancellation policy" },
      { href: "/help", label: "Help centre" },
    ],
  },
  {
    title: "Clinic dashboard",
    items: [
      { href: "/dashboard", label: "Overview (owner)" },
      { href: "/dashboard/messages", label: "Call messages" },
      { href: "/dashboard/appointments", label: "Appointments" },
      { href: "/dashboard/book", label: "Book a patient in" },
      { href: "/dashboard/kpis", label: "Clinic KPIs" },
      { href: "/dashboard/whats-new", label: "What's new (owner)" },
      { href: "/dashboard/help", label: "Staff help centre" },
    ],
  },
];

/** The nav item for this address: the longest href it starts with. */
export function currentHref(pathname: string): string | null {
  const all = NAV.flatMap((g) => g.items.map((i) => i.href));
  const hits = all.filter((h) => pathname === h || (h !== "/" && pathname.startsWith(`${h}/`)));
  return hits.sort((a, b) => b.length - a.length)[0] ?? null;
}

export type Hint = {
  id: string;
  /** Shown on this address and the ones under it (longest match wins). */
  path: string;
  title: string;
  text: string;
  /** One tap fills a field on the page with ready demo data. Shown only while that field is on screen. */
  fills?: { label: string; selector: string; value: string; submit?: boolean }[];
  next?: { label: string; href: string };
  /** Only for these roles (the dashboard); left out: everyone. */
  roles?: DemoRole[];
  /** Only on this exact address, not the ones under it. */
  exact?: boolean;
  /** A button that switches "Viewing as" to this role. */
  switchTo?: { role: DemoRole; label: string };
};

export const DEMO_EMAIL = "jack.murphy@example.com";
export const RETURNING_EMAIL = "maeve.lynch@example.com";

export const HINTS: Hint[] = [
  {
    id: "book", path: "/", title: "Try booking an appointment",
    text: "Open Physiotherapy, General Physio, then Return Patient, and pick a time. (Pediatric Physio, next to it, asks the same New / Return question.) On Your details, choose \"Use my details on file\" to skip the form as a returning patient. Or try Massage, Return Patient, with Lucy Chen: her return patients book without paying, so the last step is \"Review and confirm\" with nothing to pay online.",
    fills: [
      { label: `Use ${RETURNING_EMAIL}`, selector: "#returning-email", value: RETURNING_EMAIL },
      { label: `Use ${DEMO_EMAIL}`, selector: "#returning-email", value: DEMO_EMAIL },
    ],
    next: { label: "Try managing a booking", href: "/manage" },
  },
  {
    id: "checkout", path: "/demo-checkout", title: "Try breaking it on purpose",
    text: "Pick \"Someone takes the time while I pay\": the payment is kept and you get a link to choose another time. Nobody is ever left paid but not booked.",
  },
  {
    id: "manage", path: "/manage", title: "Try it as Jack",
    text: "Jack has upcoming bookings to move or cancel, and past payments. His sign-in code arrives as a simulated notification, top right: click it to fill the code in.",
    fills: [{ label: `Use ${DEMO_EMAIL}`, selector: "#manage-email", value: DEMO_EMAIL }],
    next: { label: "Try buying a gift voucher", href: "/vouchers" },
  },
  {
    id: "voucher-buy", path: "/vouchers", title: "Try buying a gift voucher",
    text: "Pay on the pretend card page. The voucher's code arrives in the Inbox; type it on the Pay step of a booking to use it.",
    next: { label: "Try checking a voucher", href: "/vouchers/balance" },
  },
  {
    id: "voucher-balance", path: "/vouchers/balance", title: "Try checking a voucher",
    text: "This sample voucher was bought for €100 and part used at the desk.",
    fills: [{ label: "Use a sample code", selector: "#b-code", value: "{voucher}" }],
    next: { label: "Try the reception dashboard", href: "/dashboard" },
  },
  {
    id: "waitlist", path: "/waitlist", title: "Try joining the waitlist",
    text: "Texts are switched on: give an Irish mobile like 087 123 4567 and the confirmation arrives as a text in the Inbox. Offers are sent the same way.",
    next: { label: "See reception's waitlist board", href: "/dashboard/waitlist" },
  },
  {
    id: "dashboard", path: "/dashboard", exact: true, roles: ["owner"], title: "You're Ruth, an owner: this is Overview",
    text: "Last week's KPI figures, what needs someone now, and what's coming next. Every page your role opens is in the sidebar, grouped as the clinic uses them. Try switching to Reception: the sidebar and this page change to what the front desk sees.",
    switchTo: { role: "admin", label: "Switch to Reception" },
    next: { label: "Or try the call messages", href: "/dashboard/messages" },
  },
  {
    id: "front-desk", path: "/dashboard", exact: true, roles: ["admin"], title: "You're Joan, at the front desk",
    text: "Front desk: what needs doing and quick links, with no KPIs or money totals. Owner pages (KPIs, Team, People & access) are gone from the sidebar, and typing their address shows \"Not part of your role\". The demo's pretend server refuses them too.",
    switchTo: { role: "therapist", label: "Switch to Therapist" },
    next: { label: "Try opening Clinic KPIs anyway", href: "/dashboard/kpis" },
  },
  {
    id: "therapist-home", path: "/dashboard", exact: true, roles: ["therapist"], title: "You're Sarah, a physiotherapist",
    text: "Home: just your own pages. You can book a patient in with yourself (by payment link), and take payment for a past appointment of yours. Nobody else's diary, no refunds, no money totals.",
    switchTo: { role: "owner", label: "Back to Owner" },
    next: { label: "Try booking a patient in", href: "/dashboard/book" },
  },
  {
    // Shown instead of the page's own hint on any page the role doesn't include (hintFor's `allowed`).
    id: "not-allowed", path: "/dashboard/*", title: "Not part of this role",
    text: "This is what the live system shows when someone types the address of a page their role doesn't include. The figures were never sent: the server checks the role on every request, not just the sidebar.",
    switchTo: { role: "owner", label: "Switch to Owner" },
  },
  {
    id: "kpis", path: "/dashboard/kpis", roles: ["owner"], title: "The usual range, not an average",
    text: "Each card compares last week with the range it usually falls in, counting only full weeks since the clinic moved its diary. There's no automatic target: set one on Value of care.",
    next: { label: "See each therapist's month", href: "/dashboard/therapists" },
  },
  {
    id: "messages", path: "/dashboard/messages", title: "Try ticking a message off",
    text: "The answering service's call messages, one shared list. Add a note if you like and press Done: the count in the sidebar drops. Undo puts it back, and the Done tab shows who handled each one.",
    next: { label: "Try looking up a patient", href: "/dashboard/appointments" },
  },
  {
    id: "clashes", path: "/dashboard/machine-clashes", title: "Two pages, one sidebar item",
    text: "Appointments and Machine clashes belong together, so they share one item in the sidebar and show as tabs. The number is how many clashes are in the next 7 days.",
    next: { label: "See invoices", href: "/dashboard/invoices" },
  },
  {
    id: "coming-marketing", path: "/dashboard/marketing", title: "Coming next",
    text: "Laid out as in the live system. Like Team, it shows what's planned with no made-up figures: the panels fill in once their sources are connected.",
    next: { label: "See People & access", href: "/dashboard/team" },
  },
  {
    id: "coming-team", path: "/dashboard/people", title: "Coming next",
    text: "The team at a glance, laid out as in the live system. Who can sign in, and their roles, is on People & access.",
    next: { label: "See People & access", href: "/dashboard/team" },
  },
  {
    id: "access", path: "/dashboard/team", title: "Who can sign in, and as what",
    text: "The three people you can be in this demo are here: Ruth (owner), Joan (reception) and Sarah (therapist). Each role's pages come from one permissions list, used by the sidebar, the pages and the server alike. Under Payment rules, Lucy Chen's return patients book without paying: tick another therapist to try it with them.",
    switchTo: { role: "admin", label: "Try it as Reception" },
  },
  {
    id: "therapist-book", path: "/dashboard/book", roles: ["therapist"], title: "Book a patient in, with yourself",
    text: "The same five steps patients use, but only your own diary, and the patient pays by a link (text or email, both in the Inbox). The time goes in your diary once they've paid.",
    next: { label: "Take payment for a past appointment", href: "/dashboard/take-payment" },
  },
  {
    id: "lookup", path: "/dashboard/appointments", title: "Try looking up a patient",
    text: "Search by surname, full name or date of birth, then move or cancel any of their appointments, however they were booked.",
    fills: [
      { label: "Search for Murphy", selector: "#appt-q", value: "Murphy", submit: true },
      { label: "Search by date of birth", selector: "#appt-q", value: "17/04/1991", submit: true },
    ],
    next: { label: "Try booking a patient by phone", href: "/dashboard/book" },
  },
  {
    id: "phone", path: "/dashboard/book", roles: ["owner", "admin"], title: "Try a phone booking",
    text: "Look the caller up first: their details are filled in for you. At the end, send the payment link by text or email (both land in the Inbox), or charge their saved card. Book a Return Patient massage with Lucy Chen and there's nothing to take: \"Book (no payment needed)\".",
    fills: [
      { label: "Look up Maeve Lynch", selector: "#patient-lookup", value: "Maeve Lynch" },
      { label: "Look up Murphy", selector: "#patient-lookup", value: "Murphy" },
    ],
    next: { label: "See online bookings and refunds", href: "/dashboard/bookings" },
  },
  {
    id: "bookings", path: "/dashboard/bookings", title: "Try a refund",
    text: "Pick a day to see who has paid. Refund, waive a late fee or charge an agreed extra: a refund can never be more than was paid.",
    next: { label: "Try the gift vouchers page", href: "/dashboard/vouchers" },
  },
  {
    id: "dash-vouchers", path: "/dashboard/vouchers", title: "Try using a voucher at the desk",
    text: "Look a code up, then press \"Use for a treatment\". Every use is a line on the voucher's ledger and can be undone.",
    fills: [{ label: "Look up a sample code", selector: "#v-code", value: "{voucher}", submit: true }],
    next: { label: "See the clinic KPIs", href: "/dashboard/kpis" },
  },
  {
    id: "dash-waitlist", path: "/dashboard/waitlist", title: "Try offering a time",
    text: "Press \"Look for times now\", or offer a time by hand. The offer goes out by text and holds the time for two hours.",
    next: { label: "Open the help centre", href: "/dashboard/help" },
  },
  {
    id: "whats-new", path: "/dashboard/whats-new", roles: ["owner"], title: "Try turning Stock shop on, then switch to Reception",
    text: "New features arrive here first. Off: nobody sees it. Trying: only owners. On: everyone it's for, each with their own view. Reception TV, Stock shop and the Weekly numbers start on Trying. Set Stock shop to On, then switch to Reception: Clinic › Stock shop appears in Joan's sidebar, with her own view (no prices).",
    switchTo: { role: "admin", label: "Switch to Reception" },
    next: { label: "Open the Stock shop", href: "/dashboard/stock" },
  },
  {
    id: "rent", path: "/dashboard/rent", roles: ["owner"], title: "Try sending a rent statement",
    text: "Each self-employed therapist's statement, worked out from the diary. Preview and Download draw a real PDF. Press Send on Tom Hayes: you're asked to confirm, then asked again because three of his visits aren't invoiced. Nothing is sent: the email opens in the Inbox, PDF attached, and the statement is frozen as Sent. Edit adds lines, credits, or a patient count with a reason.",
    next: { label: "See the Weekly numbers", href: "/dashboard/weekly" },
  },
  {
    id: "weekly", path: "/dashboard/weekly", exact: true, roles: ["owner"], title: "Sixteen weeks of made-up history",
    text: "Each week's ten numbers against the owners' targets: green met, amber between baseline and target, red below. The red week in October is the storms; three weeks ago Tom was off sick. Press a week for its gold-standard tiles and the notes form (bottleneck, actions), then Copy numbers.",
    next: { label: "See them by therapist", href: "/dashboard/weekly/therapists" },
  },
  {
    id: "weekly-therapists", path: "/dashboard/weekly/therapists", roles: ["owner"], title: "One therapist has a follow-up problem",
    text: "Mark Ryan's first visits rebook well, but his patients cancel later and don't come back: a red CDNR, \"Follow-up problem\", and in the Months view a low PVA. Scroll right for each therapist's three 8-week trend lines.",
    next: { label: "Back to What's new", href: "/dashboard/whats-new" },
  },
  {
    id: "reception-tv", path: "/dashboard/tv", roles: ["owner"], title: "Try opening the TV, then press Next from the dashboard",
    text: "Press \"Open the TV in a new tab\" and click Start display there. Come back here and press Next, Pause, or tap a slide: the other tab follows within a second. The real Hub does this across devices, from a phone to the TV on the wall; the demo does it between tabs in this browser. Switch the radio on under Radio and Save: it plays a bundled public-domain recording, never a real station.",
    next: { label: "Read the Reception TV guide", href: "/dashboard/help/reception-tv" },
  },
  {
    id: "stock-owner", path: "/dashboard/stock", exact: true, roles: ["owner"], title: "Try the stock shop",
    text: "Tap Running low or We're out on anything: the toast asks how many are left, with Undo. Paste link adds an item from a supplier page (simulated: the demo has made-up pages). Prices are owners-only: switch to Reception or Therapist once Stock shop is On in What's new.",
    next: { label: "Count the cupboard", href: "/dashboard/stock/count" },
  },
  {
    id: "stock-desk", path: "/dashboard/stock", exact: true, roles: ["admin", "therapist"], title: "Your own view of the stock shop",
    text: "No prices or supplier links: the pretend server takes them out before answering, as production does. Tap Running low on something. Reception can also log deliveries and count; therapists just flag. On a phone, the tabs move to a bar at the bottom.",
    next: { label: "See what's due", href: "/dashboard/stock/due" },
  },
  {
    id: "stock-count", path: "/dashboard/stock/count", title: "Count from a phone",
    text: "Pick a set to count. Each item is saved as you go, so you can pause; count in boxes or units, or \"Same as last time\". At the end, only the big differences are shown for a second look.",
    next: { label: "See the basket", href: "/dashboard/stock/basket" },
  },
  {
    id: "timesheets", path: "/dashboard/timesheets", title: "Clock in from the top bar",
    text: "Press Clock in at the top: the button shows the time running, here and on every page. Entries can be for future days too (planned work, for the monthly payroll); they show as Planned.",
  },
  {
    id: "help", path: "/help", title: "Step-by-step guides",
    text: "Every screenshot in these guides was captured from this demo and annotated with numbered callouts.",
    next: { label: "See the staff help centre", href: "/dashboard/help" },
  },
  {
    id: "staff-help", path: "/dashboard/help", title: "Guides for staff",
    text: "What each role reads on their first day: switch role and the list changes. Each step has an annotated screenshot of this demo. There's a guide to the role switcher too.",
    next: { label: "Back to booking", href: "/" },
  },
];

/** The hint for this address and role: the longest matching path. `allowed: false`: the role can't open this page. */
export function hintFor(pathname: string, role?: DemoRole | null, allowed = true): Hint | null {
  if (!allowed) return HINTS.find((h) => h.id === "not-allowed") ?? null;
  const hits = HINTS.filter(
    (h) => (pathname === h.path || (!h.exact && h.path !== "/" && pathname.startsWith(`${h.path}/`))) && (!h.roles || (role != null && h.roles.includes(role))),
  );
  return hits.sort((a, b) => b.path.length - a.path.length)[0] ?? null;
}
