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
  {
    slug: "rent-statements",
    audience: "owner",
    title: "Rent statements",
    summary: "Each self-employed therapist's monthly statement: check it, change it if needed, then send it, one at a time.",
    updated: "2026-12-02",
    blocks: [
      { type: "text", text: "In the sidebar, under **Payments**, open **Rent statements**. Periods run from the 29th to the 28th; the page opens on the one just ended. Every figure comes from the diary's invoices, worked out the way the clinic's old rent tool did." },
      {
        type: "steps",
        steps: [
          {
            text: "Each row is one therapist: how they pay (capacity tiers, hybrid, a fixed %, a fixed amount or room rental), patients against their maximum and the tier that gives, what they billed, and the rent due.",
            more: ["**Not invoiced** warns about visits that went ahead with no invoice: they're left out of billed, so the rent would come out low. Invoice them in Cliniko, then press **Recalculate**."],
            shot: { id: "rent-list", alt: "The Rent statements table: one row per therapist with model, patients, billed, rent due, a Not invoiced badge and the Preview, Edit, Download and Send buttons. The not-invoiced badge and Send are marked." },
          },
          {
            text: "Press **Preview** to see the statement as a PDF, or **Download** to save it. **Edit** opens the statement: itemised lines (room hire), adjustments (credits, with a reason), the number of patients if the diary's count is wrong (with why), and the date printed on it.",
            shot: { id: "rent-edit", alt: "A therapist's statement opened for editing: itemised charges, manual adjustments, patients seen with a reason, and Save statement. The adjustment and Save are marked." },
          },
          {
            text: "Press **Send**. You're asked first: \"Send Tom Hayes's November statement (€…) to tom@…?\" If visits aren't invoiced you're asked a second time. Sent statements are frozen: what went, to whom and when is kept exactly.",
            more: ["In this demo nothing is sent: the email opens in the **Inbox**, with the PDF attached."],
            shot: { id: "rent-confirm", alt: "The confirm dialog: Send Tom Hayes's statement, with Cancel and Send. Send is marked." },
          },
        ],
      },
      { type: "callout", tone: "info", title: "Nothing is ever sent automatically", text: "Each statement has its own Send button. Sending again asks again, and if the figures change after sending, the row says **Changed since sent**." },
    ],
  },
  {
    slug: "weekly-numbers",
    audience: "owner",
    title: "Weekly numbers",
    summary: "The clinic's ten numbers each week against the owners' targets, the gold standards, and the same per therapist.",
    updated: "2026-12-02",
    blocks: [
      { type: "text", text: "Under **Performance**, open **Numbers**, then the **Weekly numbers** tab. It's a new feature: you see it while it's on **Trying** in [What's new](/dashboard/help/whats-new)." },
      {
        type: "steps",
        steps: [
          {
            text: "One row a week, newest first. Each number is coloured against its weekly target: **green** met, **amber** between the baseline and the target, **red** below the baseline (for CDNR and DNA, lower is better). **Months** and **Quarters** add the weeks up.",
            shot: { id: "weekly-clinic", alt: "The Weekly numbers table: one row per week, each number in a green, amber or red badge, with Weeks, Months and Quarters above. The view buttons and a red week are marked." },
          },
          {
            text: "Press a week for its gold-standard tiles (IA rebook, package, CDNR, utilisation) with a hint beside any red one, then type the week's reviews, main bottleneck and actions and **Save**. **Copy numbers** copies the ten numbers, tab-separated, for the owners' spreadsheet.",
            shot: { id: "weekly-week", alt: "One week's tiles against the gold standards, the notes form and Copy numbers. The tiles and Copy numbers are marked." },
          },
          {
            text: "The **Weekly numbers by therapist** tab has a row per therapist, with badges, \"IA problem\" or \"Follow-up problem\" next to a red number, and three 8-week trend lines.",
            shot: { id: "weekly-therapists", alt: "The by-therapist table: one row per therapist with gold-standard badges and a Follow-up problem note. The note is marked." },
          },
        ],
      },
      { type: "text", text: "**How these are worked out**, at the foot of the page, defines every number. Targets, and which appointment types count as a first visit, are under **Settings**." },
    ],
  },
  {
    slug: "reception-tv",
    audience: "owner",
    title: "Reception TV: the waiting-room slideshow, its remote and radio",
    summary: "Choose what the waiting-room TV shows, set it up once, then work it from your phone or the desk: Back, Pause, Next and the radio.",
    updated: "2026-12-05",
    blocks: [
      { type: "text", text: "Under **Clinic**, open **Reception TV** (on **Trying** in What's new, so owners only for now). Everything here reaches the TV within a minute; you never touch the TV itself." },
      {
        type: "steps",
        steps: [
          {
            text: "**Slides** lists what the TV shows, in order: the built-in slides (welcome with the clock and weather, the next free appointments with a QR code to book, the award and the clinic's numbers, a Google review) and your own pictures. Drop pictures in, move them with the arrows, switch any off, and under **More** give one its own seconds or dates to show it from and until.",
            more: [
              "16:9 pictures (1920×1080) fill the screen exactly; others are cropped to fit, and the page says so.",
              "**Preview** above plays the slideshow exactly as the TV will, with **Back**, **Pause** and **Next**.",
            ],
            shot: { id: "tv-slides", alt: "The Slides list: each slide's picture, name, whether it's on, the up and down arrows, Switch off and More. The drop area and the first slide's arrows are marked." },
          },
          {
            text: "**What the built-in slides say**: the welcome line, the award, up to four numbers, the reviews, which treatments show their next free time (up to 3), and the opening hours. Tick **Blank screen outside opening hours** and the screen goes dark when the clinic is closed.",
          },
          {
            text: "Set up a TV once: **Add a screen**, then open its link on the TV's browser (or scan the QR code), and press **Start display**, or OK on the TV's remote. Each TV has its own link; **Remove screen** stops it working.",
          },
          {
            text: "Then use the **remote** from any phone or computer: **Back**, **Pause**, **Next**, or tap a slide to show it now. It holds there until you press **Play** (or 15 minutes pass). **Showing now** says what's on the TV.",
            more: ["While paused, nothing on the TV says so: it just stays on the slide."],
            shot: { id: "tv-remote", alt: "A screen's remote, held on Next free appointments: Showing now, the Back, Play and Next buttons, the radio playing at 40% with its volume buttons, and the slides to tap. Showing now and the Back, Play and Next buttons are marked." },
          },
          {
            text: "The **radio** stays off until you switch it on in **Radio**. Then the remote shows it playing, with **−** and **+** for the volume and **Radio off**. If it drops, the TV reconnects by itself.",
            more: ["If the remote says **Press OK on the TV's remote once to allow sound**, the TV's browser won't play sound until someone presses a button: press OK once on the TV's own remote."],
          },
        ],
      },
      { type: "picture", shot: { id: "tv-screen", alt: "The reception TV showing the Next free appointments slide: three treatments with their next free time, and a QR code to book." }, caption: "What patients see: here, the next free appointments, straight from the diary." },
      { type: "callout", tone: "info", title: "Try it in the demo", text: "Press **Open the TV in a new tab**, click **Start display** there, then come back and press **Next**: the other tab moves on. In the demo the remote works between tabs in the same browser; the real Hub does it across devices, from a phone to the TV on the wall. The radio plays a bundled public-domain piano recording under a made-up station name." },
      { type: "callout", tone: "info", title: "Nothing private on the TV", text: "The TV's feed is built from a fixed list of what it may carry: slides, the clock, weather, opening hours, next free times and the words you typed. No patient, payment or diary detail can reach it." },
    ],
  },
  {
    slug: "whats-new",
    audience: "owner",
    title: "What's new: trying a feature before everyone gets it",
    summary: "Switch a new feature Off, Trying (owners only) or On (everyone it's for), and see what each role would get.",
    updated: "2026-12-02",
    blocks: [
      { type: "text", text: "Open the menu under your name at the foot of the sidebar and choose **What's new**. Each new feature has a card, newest first." },
      {
        type: "steps",
        steps: [
          {
            text: "Use the switch on its card. **Off**: nobody sees it. **Trying**: only owners and super admins, to try it on real work. **On**: everyone it's meant for, each with their own view. Only some features can go On yet; the others say so.",
            shot: { id: "whats-new", alt: "The Stock shop card on What's new: what it does, a screenshot, who it's for, and the Off, Trying and On switch. The switch is marked." },
          },
          {
            text: "**Preview as reception / therapist** lists the sidebar each role would get with the feature On, new items in green.",
          },
          { text: "While a feature is off, its pages and its part of the server answer \"not found\" to everyone, so nobody stumbles on it half-finished." },
        ],
      },
      { type: "callout", tone: "info", title: "Try it in the demo", text: "Set **Stock shop** to **On**, then switch **Viewing as** to Reception: Clinic › Stock shop appears in Joan's sidebar, without prices. The switches last until you close the browser." },
    ],
  },
];
