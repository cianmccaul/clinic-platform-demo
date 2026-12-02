import type { Guide } from "./types.ts";

/** The first guides every member of staff reads. Demo content. */
export const START_HERE_GUIDES: Guide[] = [
  {
    slug: "start-here",
    audience: "therapist",
    title: "Start here: how the clinic's systems fit together",
    summary: "Which system to use for what, and finding your way around the dashboard.",
    updated: "2026-11-20",
    blocks: [
      {
        type: "table",
        head: ["For", "Use"],
        rows: [
          ["Appointments, patient notes, the diary", "The practice management system (Cliniko)"],
          ["Card payments, refunds, payouts", "Stripe, through this dashboard"],
          ["Online bookings, phone bookings, pay links, refunds, no-shows, call messages", "This dashboard"],
          ["How do I...?", "The guides (the menu under your name)"],
        ],
      },
      { type: "heading", text: "Finding your way around" },
      {
        type: "picture",
        shot: { id: "dashboard-home", alt: "The dashboard's Overview: the sidebar grouped into Today, Payments, Performance, Team and Clinic, last week's figures, and the menu under your name. All three are marked." },
        caption: "An owner's Overview. Reception see Front desk, and therapists see Home.",
      },
      {
        type: "list",
        items: [
          "**The sidebar** lists only the pages your role includes, grouped as the day goes: **Today**, **Payments**, **Performance**, **Team** and **Clinic**. A number beside an item is how many need someone (machine clashes, open call messages, bookings not invoiced yet).",
          "**Pages that belong together share one item** and show as tabs at the top: Appointments · Machine clashes, and Numbers: Clinic KPIs · Therapist stats · Weekly numbers.",
          "**Clock in** at the top right, if your timesheets are on: it shows how long you've been clocked in, on every page.",
          "**Your home page** depends on your role. Owners: **Overview**, with last week's figures. Reception: **Front desk**, with what needs doing and quick links. Therapists: **Home**, with your own pages.",
          "**The menu under your name**, at the foot of the sidebar: your sign-in, these guides, **What's new** (owners), the emails the clinic sends, and signing out.",
          "**Light or dark**: the button at the top right switches between following your device, dark and light.",
          "**On a phone**, the sidebar opens from the menu button at the top left.",
        ],
      },
      { type: "text", text: "The diary is always the source of truth for who is booked when. The dashboard asks the diary every time, so it never shows an out-of-date copy." },
      { type: "callout", tone: "info", title: "Therapists are paid directly", text: "Every payment for your appointments goes straight into your own Stripe account." },
    ],
  },
  {
    slug: "viewing-as",
    audience: "therapist",
    title: "Trying the dashboard as each role (demo only)",
    summary: "Switch between owner, reception and therapist to see what each one sees and may do.",
    updated: "2026-11-20",
    blocks: [
      {
        type: "text",
        text: "In the live system everyone signs in as themselves, and what they see follows their role. In this demo you choose who you are with **Viewing as** in the dark demo bar at the top of the dashboard.",
      },
      {
        type: "steps",
        steps: [
          {
            text: "Press **Owner**, **Reception** or **Therapist**. You're signed in as Ruth Doyle (owner), Joan Walsh (reception) or Sarah Byrne (a physiotherapist), and the choice lasts until you close the browser.",
            more: ["You stay on the same page if the new role includes it. If it doesn't, you go to that role's home page."],
            shot: { id: "role-switch", alt: "The demo bar with Viewing as: Owner, Reception and Therapist. Reception is chosen and marked; the sidebar shows reception's pages." },
          },
          {
            text: "**Reception** sees **Front desk**: what needs doing and quick links, with no KPIs or money totals. Numbers, Rent statements, Marketing and People & access aren't in the sidebar.",
            shot: { id: "front-desk", alt: "Reception's Front desk: the Needs you card and the quick links, both marked." },
          },
          {
            text: "A **therapist** sees **Home**: booking a patient in with themselves, payment for one of their past appointments, their timesheets and the guides. Nobody else's diary, no refunds.",
            shot: { id: "therapist-home", alt: "A therapist's Home page, with the Your pages list marked, and a short sidebar." },
          },
        ],
      },
      {
        type: "callout",
        tone: "info",
        title: "Hiding a link isn't the security",
        text: "Type the address of a page your role doesn't include and you get **Not part of your role**. The demo's pretend server checks the role on every request too, as the live server does, so the data never reaches the page.",
      },
    ],
  },
];
