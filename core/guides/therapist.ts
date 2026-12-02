import type { Guide } from "./types.ts";

/** Guides for therapists. Demo content. */
export const THERAPIST_GUIDES: Guide[] = [
  {
    slug: "extras",
    audience: "therapist",
    title: "Extra treatments",
    summary: "Adding shockwave or laser during a session.",
    updated: "2026-11-14",
    blocks: [
      {
        type: "steps",
        steps: [
          { text: "Only add an extra treatment if the patient agrees to it first." },
          {
            text: "Reception adds it from **Online bookings** with **Charge an extra…**. It's charged to the card the patient already used, on your own Stripe account.",
            shot: { id: "bookings-actions", alt: "One booking on the Online bookings page, with Refund or waive, Charge an extra, and Cancel and refund marked." },
          },
        ],
      },
      { type: "callout", tone: "info", title: "Machines", text: "There's one shockwave machine and one laser. The dashboard warns if two appointments need the same machine at once." },
    ],
  },
  {
    slug: "stock-shop",
    audience: "therapist",
    title: "Stock shop: running low, deliveries and counts",
    summary: "Tell the owners something's running out with one tap, log what arrives, and count the cupboard from a phone.",
    updated: "2026-12-02",
    blocks: [
      { type: "text", text: "Under **Clinic**, open **Stock shop** (once an owner has switched it on). Every shelf has a label with a QR code: scan it and that item opens on your phone." },
      {
        type: "steps",
        steps: [
          {
            text: "Find the item, or scan its shelf label, and tap **Running low** or **We're out**. Then say about how many are left. **Undo** takes it back. A second tap on the same item within two days is added to the first, not a new flag.",
            shot: { id: "stock-item", alt: "A stock item on a phone: its picture, the Running low and We're out buttons, and its history. Both buttons are marked." },
          },
          {
            text: "**Reception**: when a delivery comes, open the item and **Log delivery**, in boxes or single units, ticking **Part of the order** if more is to come.",
          },
          {
            text: "**Reception**: **Count** walks through the shelf one item at a time. Each is saved as you go, so you can pause. At the end only the big differences are shown for a second look.",
            shot: { id: "stock-count", alt: "Counting on a phone: the item, Boxes or units, the number, plus and minus, Same as last time, and Next item. The number and Next item are marked." },
          },
        ],
      },
      {
        type: "list",
        items: [
          "**Owners** also see prices, add items with **Paste link** (the supplier's page fills in the name, price, pack size and picture; in the demo the supplier pages are made up), and print shelf labels.",
          "**Due soon** lists what's flagged, out first. **Basket** (owners) groups it by supplier with each one's free-delivery threshold.",
          "On a phone the tabs move to a bar at the bottom of the screen.",
        ],
      },
    ],
  },
  {
    slug: "clock-in",
    audience: "therapist",
    title: "Clocking in and out",
    summary: "The Clock in button at the top of every page, and adding or fixing hours on Timesheets.",
    updated: "2026-12-02",
    blocks: [
      {
        type: "steps",
        steps: [
          {
            text: "Press **Clock in** at the top right of any dashboard page when you start. While you're clocked in it shows how long, and turns into **Clock out**.",
            shot: { id: "clock-in", alt: "The top bar with the Clock out button showing the time clocked in. The button is marked." },
          },
          { text: "Forgot to clock out yesterday? The button says **Fix clock-out** and takes you to **Timesheets** (under **Team**) to add the time you finished." },
          { text: "On **Timesheets** you can also add a shift or leave by hand, for a past day or a future one (planned work for the monthly payroll shows as **Planned**)." },
        ],
      },
    ],
  },
];
