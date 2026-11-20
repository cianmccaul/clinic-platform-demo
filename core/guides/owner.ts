import type { Guide } from "./types.ts";

/** Guides for owners. Demo content. */
export const OWNER_GUIDES: Guide[] = [
  {
    slug: "kpis",
    audience: "owner",
    title: "Clinic KPIs",
    summary: "Last week against the clinic's usual range: value per hour, how full, rebooking, missed visits, new and active patients.",
    updated: "2026-11-20",
    blocks: [
      { type: "text", text: "In the sidebar, under **Performance**, open **Clinic KPIs**. The same cards are at the top of **Overview**. Numbers come from the diary and the payments, worked out each night." },
      { type: "picture", shot: { id: "kpis", alt: "The Clinic KPIs page: last week's cards, each with the usual range it's compared with." }, caption: "In this demo the report runs on the demo's own diary." },
      {
        type: "list",
        items: [
          "**Usual range**: each card shows the range last week's figure normally falls in, never just an average. **Above** or **Below** means it's outside that range.",
          "**Only full weeks** since the clinic moved its diary to Cliniko count. Until there are 4 of them, a card says **Not enough history yet**.",
          "**No automatic target**: an owner sets the month's target on **Value of care**. Leave it empty for none.",
        ],
      },
    ],
  },
];
