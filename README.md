# Clinic platform demo

Online booking, payments and a reception dashboard for a physiotherapy clinic.

**[Live demo](https://cian-clinic-demo.vercel.app)** · **[Portfolio](https://cianmccaul.vercel.app)**

![The dashboard's Overview, viewed as the owner: a grouped sidebar (Today, Payments, Performance, Team, Clinic) with counts beside Call messages and Not invoiced yet, Clock in in the top bar, last week's KPI cards against the usual range, a "Try this" card suggesting a switch to Reception, and "Viewing as: Owner · Reception · Therapist" in the dark demo bar](docs/screenshot.png)

This is a public, working copy of a platform I built for a multi-therapist clinic in Dublin. The real system has been live since October 2026, taking bookings and payments every day. Here it runs as a **fictional clinic, Northbank Physio**, with made-up patients. It's the production interface, unchanged, with a pretend back end that runs in your browser, so there are no accounts or keys and nothing is ever charged or sent.

**[How the production system works →](docs/architecture.md)**

## Run it locally

```
npm install
npm run dev
```

Open http://localhost:3000. No instructions needed:

- **The patient pages are in the demo's sidebar** (on a phone, the **Menu** button), with **← Back to portfolio** at the foot.
- **The dashboard is the live system's "HQ" layout**: a sidebar grouped into Today, Payments, Performance, Team and Clinic, built from your role's permissions, a slim top bar with the page's name and **Clock in**, tabs for pages that belong together, and a menu button on phones.
- **New features arrive on What's new** (the menu under your name, owners): each one Off, Trying (owners only) or On (everyone it's for). The demo starts with Reception TV, the Stock shop and the Weekly numbers on Trying. The switches last until you close the browser, like the role.
- **Viewing as: Owner · Reception · Therapist.** The dark demo bar on the dashboard switches who you're signed in as. The sidebar, the home page and what the pretend server allows all follow from that role, exactly as in production.
- **A "Try this" card** under the dark demo bar says what to do on each page, with one-tap demo data (a ready email, a sample voucher code, a patient to look up) and a link to the next thing to try. Close it and it stays closed.
- **Light, Dark or Auto.** A switch with an icon and a word for each, in the patient pages' header, the dashboard's top bar and the menu under your name. Auto follows your device. The choice is kept in this browser and set before the page draws, so nothing flashes.
- **Sign-in codes arrive as a simulated phone notification**, top right. Click it to fill the code in.
- The **Inbox** in the demo bar has every email and text the clinic "sends". **Reset** starts the clinic again.

### New in December

| What's new | Rent statements | Sent: the email, PDF attached |
| --- | --- | --- |
| ![What's new: the Stock shop and Weekly numbers cards, each with a screenshot from the demo, who it's for, why, and its Off / Trying / On switch, with the hint "Try turning Stock shop on, then switch to Reception"](docs/whats-new.png) | ![Rent statements: one row per therapist with their model, patients against their maximum and tier, billed, rent due, a "3 not invoiced" badge on Tom Hayes, the status, and Preview, Edit, Download and Send](docs/rent-statements.png) | ![After pressing Send on Tom Hayes and confirming twice: the demo Inbox opens on "Your Northbank statement", with Tom Hayes_November_2026.pdf attached](docs/rent-send.png) |

| Weekly numbers | By therapist | Stock shop | Stock shop on a phone | Nothing to pay online |
| --- | --- | --- | --- | --- |
| ![Weekly numbers: one row per week, each of the ten numbers in a green, amber or red badge against the owners' weekly targets](docs/weekly-numbers.png) | ![Weekly numbers by therapist: badges against the gold standards, "Follow-up problem" beside Mark Ryan's red CDNR, and 8-week trend lines](docs/weekly-therapists.png) | ![The Stock shop as an owner: search, category and status chips, and a card per item with its studio-style picture, price, status, Running low and We're out](docs/stock-shop.png) | ![The Stock shop on a phone, as a therapist: no prices, Running low and We're out on each card, and the tab bar at the bottom](docs/stock-shop-phone.png) | ![A return patient's last step with Lucy Chen: Review and confirm, Nothing to pay online €0.00, and Confirm booking](docs/free-booking.png) |

| Reception TV: the dashboard | The TV itself |
| --- | --- |
| ![Clinic › Reception TV as the owner: the hint "Try opening the TV, then press Next from the dashboard", a note that in the demo the remote works between tabs while the real Hub works across devices, and the Reception TV screen's remote with Open the TV in a new tab, Showing now, Back, Pause and Next, and a tile per slide](docs/reception-tv.png) | ![The reception TV's welcome slide: "Good afternoon, and welcome to Northbank", the time, the date and the weather in Northbank, and the logo](docs/reception-tv-screen.png) |

### The rest

| Front desk (reception) | Home (therapist) | Call messages |
| --- | --- | --- |
| ![Reception's Front desk: Needs you and quick links, no KPIs or money totals, and a shorter sidebar](docs/front-desk.png) | ![A therapist's Home: only their own pages, and a short sidebar](docs/therapist-home.png) | ![Call messages: Open and Done tabs, each message with a note box and a Done button, and the count in the sidebar](docs/call-messages.png) |

| Dark mode | Phone menu | Code notification | Annotated help-centre guide |
| --- | --- | --- | --- |
| ![Clinic KPIs in dark mode, with the light-lettered logo](docs/dark-mode.png) | ![The dashboard's phone menu: the grouped sidebar as a drawer](docs/phone-menu.png) | ![A simulated Messages notification showing the sign-in code on Manage a booking](docs/notification.png) | ![The role switcher guide: an annotated screenshot of Viewing as and reception's sidebar](docs/guide.png) |

### Things to try

1. **Book an appointment.** The treatment menu opens in place: Physiotherapy, then General Physio or Pediatric Physio (with Eimear Doran, the demo's children's physio), then New or Return Patient, then the appointment. Return patients can also pick shockwave or laser on their own or with physio (30 or 45 minutes), and the club members' rate. Pick a therapist and time.
2. **Skip the form as a returning patient.** On Your details, choose *Use my details on file* as `maeve.lynch@example.com`: her details are on file, so there's nothing to type and she pays by card. As `jack.murphy@example.com`, his saved card is used too, so he skips the card page as well.
3. **Break it on purpose.** On the pretend card page, choose *"Someone takes the time while I pay"*: you keep your payment and get a link (in the Inbox) to pick another time, or ask for a refund. Choose *"The clinic diary is down"*: you're refunded in full automatically.
4. **Manage a booking** as `jack.murphy@example.com` (one tap from the hint). Move or cancel under the 24-hour rule, and see **Past payments**: every payment, its card, an extra treatment and a refund.
5. **Buy a gift voucher**, then use its code (from the Inbox) on the Pay step of a booking, check what's left on [Check a gift voucher](http://localhost:3000/vouchers/balance), or use it at the desk on the dashboard.
6. **Work the reception TV.** **Clinic › Reception TV** (owners): press **Open the TV in a new tab**, click **Start display** there, then come back and press **Next**, **Pause**, or tap a slide: the other tab follows within a second, through the pretend back end. The real Hub does this across devices, from a phone to the TV on the wall. Switch the radio on under **Radio** and **Save**: *Northbank Calm*, a made-up station playing a bundled public-domain piano recording, with volume on the remote. The TV's slides are welcome with the time and weather, the next free appointments from the demo diary with a QR code to book, the award and the clinic's numbers, sample reviews, and six pictures.
7. **Open a booking link.** [`/?treatment=pediatric-physio&patient=new`](http://localhost:3000/?treatment=pediatric-physio&patient=new) opens the booking page straight at Eimear Doran's new-patient appointment; [`/?appointment_type_id=216&practitioner_id=106`](http://localhost:3000/?appointment_type_id=216&practitioner_id=106) goes on to her times. A link that matches nothing just shows the normal menu.
8. **Turn a feature on.** As the owner, open **What's new** (the menu under your name), set **Stock shop** to **On**, then switch **Viewing as** to Reception: Clinic › Stock shop appears in Joan's sidebar, without prices. Tap **Running low** on something; as the owner, try **Paste link** (simulated: the demo has made-up supplier pages, read by the real importer), **Upload a picture** on an item (kept in this browser), or **Delete item**: it leaves every list, with **Undo** on the shop and **Restore** on its page.
9. **Send a rent statement.** **Payments › Rent statements**: each self-employed therapist's month, worked out by the real calculation from made-up invoices. **Preview** and **Download** draw a real PDF. **Send** on Tom Hayes asks you to confirm, then asks again because three of his visits aren't invoiced, then opens the Inbox on the email with the PDF attached, and freezes the statement as Sent.
10. **Read the weekly numbers.** **Performance › Numbers › Weekly numbers**: 16 weeks of made-up history, coloured against the owners' targets, with a storm week in red. Press a week for its gold-standard tiles and the notes form. **By therapist** shows Mark Ryan's follow-up problem.
11. **Book a return visit with nothing to pay.** Massage, Return Patient, Lucy Chen: her return patients book without paying, so the last step is **Review and confirm** with **Nothing to pay online €0.00**. Reception's phone booking shows **Book (no payment needed)**. Owners switch it per therapist under People & access › Payment rules.
12. **Clock in** from the top bar: it shows the time running on every page. Timesheets accept future days too.
13. **Switch roles** on the dashboard with **Viewing as** in the dark bar. You start as Ruth, an **owner**, on **Overview**: KPI cards against the usual range, what needs you, and what's coming next. Switch to **Reception** (Joan) for **Front desk**: what needs doing and quick links, with no KPIs or money totals, and the owner pages gone from the sidebar. Switch to **Therapist** (Sarah) for **Home**: only her own pages. Type the address of a page your role doesn't include, like `/dashboard/kpis` as reception, and you get "Not part of your role": the pretend server refuses it too.
14. **Tick off call messages.** The answering service's messages, one shared list: add a note, press **Done**, and the count in the sidebar drops. **Undo** puts it back.
15. **Run reception** from the dashboard as the owner or reception.
   - **Patient lookup and appointments**: find anyone by name or date of birth, then move or cancel their appointments.
   - **Book a patient by phone**: look the caller up (their details fill in), then send a payment link **by text** or email, or charge their saved card.
   - **Online bookings**: refunds, extras, no-show and late-cancel fees, pausing online booking and the activity log.
   - **Waitlist** (offers go out by text), **Gift vouchers** (use, undo, refund, cancel), **Payment for a past appointment**, **Invoices**, **Not invoiced yet** and **Clinic KPIs**.
16. **Read the help centre.** Patient and staff guides, every step with a screenshot captured from this demo and numbered callouts.
17. **Look around the rest.** Machine clashes, tasks, therapist stats, shifts, emails and People & access are view-only, with sample data (Payment rules on People & access works). **Marketing** and **Team** show the "Coming next" layouts the live system has, with no made-up figures (Team is off the sidebar, as in the live system).

## What it does

**A dashboard for every role.** One list of permissions per role (`core/roles.ts`) decides everything: the sidebar shows only the pages a role may open (`core/nav.ts`, unit-tested so every link's permission matches its page's gate), each page checks again, and so does every route on the server. Owners get **Overview** with the KPI cards, reception **Front desk**, therapists **Home**. Hiding a link is never the security.

**New features behind a switch.** Every new feature has an entry in one list (`core/features.ts`): Off, Trying (owners and super admins only) or On (everyone whose role has the feature's permission). The sidebar, the page (a server-side 404) and every route of the pretend server all ask the same `featureVisible` rule, so a feature that's off doesn't exist for anyone.

**Rent statements.** Self-employed therapists pay the clinic rent each month: a share of what they billed by capacity tier, a hybrid with weekend and bank holiday rates, a fixed %, a fixed amount, or room rental by the day. The calculation (`core/rent-statement.ts`) is ported line for line and checked against golden statements to the cent; the PDF is drawn as real text. Nothing is sent without a confirm, a second one when visits aren't invoiced, and a sent statement is frozen. Every therapist, rule and figure in the demo is invented.

**Weekly numbers.** The clinic's ten numbers each week (`core/weekly-numbers.ts`): new patients, rebooking within 48 hours, cancelled-and-didn't-rebook, utilisation, visits per patient… coloured against the owners' targets and the gold standards, per clinic and per therapist, with the definitions on the page.

**A stock shop.** Running low and We're out in one tap (a second tap within 48 hours folds into the first; Undo, never "are you sure?"), deliveries in boxes or units, counts that save as you go and show only big differences, and shelf labels with QR codes. Owners upload an item's picture (checked by its first bytes, never its name) and delete items softly: the history stays and Restore brings it back. Prices and supplier links are removed on the server for everyone but owners.

**A reception TV.** The waiting-room TV runs a calm slideshow from one link, no app: the clinic's pictures, a welcome with the time and weather, the next free appointments with a QR code to book, the award and the clinic's numbers, and reviews. An owner orders the slides, gives them dates and seconds, and works the TV from any phone: Back, Pause, Next, a slide held on screen, and the radio with its volume, showing what the TV is on right now. The TV's feed is built from a whitelist (`core/tv.ts` `publicFeed`, tested), so nothing about patients, payments or the diary can reach a screen patients look at. It keeps an offline copy (a service worker scoped to `/tv`), blanks outside opening hours if asked, and says nothing on screen while paused. In the demo the remote works between tabs (a `BroadcastChannel` stands in for Redis), and the radio plays one bundled CC0 recording, never a real station.

**Booking links.** `?treatment=pediatric-physio&patient=new` or the diary system's own `?appointment_type_id=…&practitioner_id=…` open the booking page at that treatment, appointment or therapist (`core/booking-link.ts`); a link that doesn't match anything shows the normal menu, never an error.

**Return patients who don't pay online.** A switch per therapist: their return patients book with nothing to pay, decided on the server from the therapist, the appointment type and the patient's answer (never a flag the page sends), with a cap of four future free bookings per email per therapist.

**KPIs that compare fairly.** Each figure is shown against the range it usually falls in, never a bare average, from full weeks since the clinic moved its diary only. Under four full weeks it says "Not enough history yet". There's no automatic target: an owner sets one.

**Call messages.** The answering service emails each message it takes; the dashboard lists them for the whole front desk to tick off, with a note and Undo, and the open count in the sidebar.

**Pay, then book, without ever losing a payment.** The time is re-checked and held while the patient pays, then re-checked again when the payment lands. If it's gone, the payment is kept and the patient picks another time with the same therapist (refunded automatically after 7 days if they don't). If the diary can't be reached, they're refunded in full. Nobody is left paid but not booked.

**Safe retries.** Payment webhooks get retried. The handler ignores an event it has already processed and looks for the appointment it already made before creating one, so a retry never double-books or double-charges.

**One cancellation policy.** The 24-hour rule and its wording live in one module, used by booking, "Manage my booking", reception and every email.

**Therapists paid directly.** Each payment is a direct charge on the therapist's own Stripe account, because they're self-employed and the money is theirs. Staff the clinic pays itself are charged on the clinic's own account.

**A booking menu in the clinic's own words.** Step 1 is dropdowns that open in place, laid out exactly as the clinic wrote its list. Every line is matched to an appointment type in the diary, so the price shown is always the price charged, a level with one choice is skipped, and a type the list doesn't mention is never hidden.

**Returning patients don't type it all again.** An emailed code proves who they are; their details come from their record and only what's missing is asked. With a saved card they skip the card page too. A family sharing one email still gets the full form, because the booking could go on the wrong record.

**Gift vouchers as a ledger.** A voucher's balance is the sum of its lines (bought, used, undone, refunded), so every change is on record. What an online booking is using is set aside while the patient pays, so it can't be spent twice, and cancelling in time puts it back.

**Texts that say nothing private.** Payment links and waitlist offers go by text to Irish mobiles: the date and a link, never the treatment, because texts show on lock screens.

**One machine, one booking.** There's one shockwave machine and one laser, so the Hub never offers a time when the machine is in use, and a dashboard page catches clashes made straight in the diary.

**Money in cents, time in Irish time.** Amounts are whole cents end to end. Every date is an Irish calendar day, including when the clocks change.

## How it works

The pages and components in `app/`, `components/` and `core/` are the production code, with the clinic's name, staff and details swapped for fictional ones. They call `/api/...` exactly as they do in production. In the demo, `demo/install.ts` answers those calls in the browser instead, from `demo/server/`, which follows the production route handlers and keeps everything in local storage. Each visitor gets their own clinic, rebuilt every day.

```
app/, components/        the production pages and components
  components/dashboard/hq.tsx, HqPages.tsx, app/dashboard/hq.css   the HQ shell and home pages
core/                    the production business logic: pure, no I/O
  policy.ts              the 24-hour rule, its wording, money helpers
  waitlist.ts            who gets offered a time, and when
  machines.ts            shockwave and laser capacity, clash finding
  booking-menu.ts        step 1's dropdowns, built from the clinic's list
  booking-link.ts        links that open the booking page at a treatment, type or therapist
  tv.ts                  the reception TV: the feed's whitelist, slide order and dates, opening hours, the radio
  roles.ts, nav.ts       who may do what, and the dashboard sidebar built from it
  features.ts            new features' Off / Trying / On switches and who sees them
  rent-statement.ts, rent-rules.ts, room-lines.ts   rent statements: the calculation, tiers, room-rental lines
  weekly-numbers.ts      the weekly numbers and their definitions
  stock.ts               the stock shop's rules: who sees prices, flags folding, pack sizes, reading supplier pages
  return-no-payment.ts   when a return patient books with nothing to pay
  returning-checkout.ts  returning patients: details from their record, only gaps asked
  vouchers.ts            gift voucher codes, ledger rules, what a voucher covers
  guides/                the help centre's guides; shots.ts is written by the capture script
  kpi2.ts, kpi2-report   the KPI report (it runs on the demo diary here)
  ...
lib/                     type-only stand-ins for the server modules, and rent-pdf.ts (the statement PDF, drawn in the browser)
demo/
  install.ts             answers the pages' /api calls in the browser
  DemoBar.tsx            the demo bar ("Viewing as", Inbox, Reset), the patient pages' sidebar and phone Menu
  roles.ts               the three made-up people you can be, kept in a session cookie
  features.ts            the feature switches, also kept in a session cookie
  DashboardExtras.tsx    the hint card and the ways out (patient pages, portfolio) in the dashboard's shell
  DemoHints.tsx          the "Try this" card for each page
  DemoNotification.tsx   the simulated phone notification for sign-in codes
  nav.ts                 every page of the demo, and each page's hint
  server/
    flows.ts             pay-then-book, the webhook, rebook, refunds, cancelling
    diary.ts             stands in for Cliniko: availability, holds, appointments
    stripe.ts            stands in for Stripe: charges and refunds per account
    paylinks.ts          phone bookings and waitlist offers, by email or text
    vouchers.ts          gift vouchers: bought, emailed, used, set aside while paying
    kpis.ts              feeds the real KPI report from the demo diary
    rent.ts              made-up therapists, rent rules and invoices; sending goes to the Inbox
    weekly.ts            16 weeks of made-up diary for the weekly numbers
    stock.ts, stock-pages.ts   30 made-up supplies, and the made-up supplier pages "Paste link" reads
    tv.ts, tv-remote.ts  the reception TV's slides, screens and remote (production's lib/tv.ts and lib/tv-remote.ts)
    kv.ts                stands in for Redis: shared between this browser's tabs with a BroadcastChannel
    upload.ts            a picture sent as a request's body, read and resized in the browser first (demo/uploads.ts)
    free-booking.ts      return patients with nothing to pay, and the cap
    seed.ts              a believable month of made-up data
    permissions.ts       what each staff route needs: the router refuses everyone else
    routes/              the /api routes: patient, reception, money, waitlist, messages, view-only
app/demo-checkout/       the pretend Stripe page, with "simulate a problem"
app/tv/, components/tv/  the reception TV's own page (/tv) and slideshow; public/tv-sw.js is its offline copy
scripts/guide-shots.mjs  captures every help-centre screenshot (and What's new's pictures) from the running demo
scripts/readme-shots.mjs captures this README's pictures from the running demo
scripts/stock-renders/   draws the stock shop's pictures (public/stock/*.webp); see CREDITS.md
scripts/tv-slides/       draws the TV's six picture slides from CC0 photos (public/tv-slides); see CREDITS.md
tests/                   the demo server end to end, plus the production unit tests for core/
docs/architecture.md     how the real system is designed
```

## Tests

```
npm test
```

329 tests in 35 files (Vitest), all passing. `tests/nav.test.ts` is production's sidebar test: each role's exact sidebar (the December menu: Not invoiced yet under Today, Rent statements under Payments, Numbers with its tabs, the Clinic group, What's new), and every link's permission matching its page's gate. `tests/demo-december.test.ts` runs the December features through the API as each role: the switches (Off, Trying, On, and 404 when a feature isn't yours), rent statements (two confirms, the Inbox email with its PDF, frozen once sent), weekly numbers (red weeks, a therapist's follow-up problem, notes), the stock shop (no prices except for owners, flags folding, Undo, counts, Paste link), return patients with nothing to pay (the rule, the cap, phone booking, cancelling) and timesheets (clock in and out, planned days). `tests/core/` adds production's tests for the rent calculation (golden statements invented for the demo, to the cent), the weekly numbers (22 tests), the stock shop's rules and its colour contrast. `tests/core/theme-contrast.test.ts` reads the colour tokens (`app/tokens.css`, `app/dashboard/hq.css`, `app/demo.css`) and checks every text and background pair against WCAG AA in light and dark: 4.5:1 for text, 3:1 for borders and icons, including each sidebar group's and KPI card's colour chip. `tests/demo-roles.test.ts` covers the role switcher: the three people, their sidebars and home pages, where a switch lands, the pretend server refusing every staff route a role lacks (with production's words), a therapist limited to their own diary, owner-only voucher refunds and timesheets, and call messages (Done, note, Undo, the count). `tests/demo-features.test.ts` covers the features brought over from the live system: returning patients skipping the form (and a shared email not), past payments, gift vouchers bought, used online and at the desk and put back on cancelling, texts, and the demo's menu, hints and guide pictures. `tests/demo-server.test.ts` runs the flows through the API: a paid booking, a repeated webhook, a time taken mid-payment (payment kept, rebooked, or refunded after 7 days), the diary down, the 24-hour rule both ways, refund limits, phone pay links, waitlist offers and the machine rule. `tests/demo-tv.test.ts` runs the reception TV through the API: owners only while it's on Trying (404 to everyone else, and to owners with it off), the TV's own key (a wrong or removed one is told the screen isn't set up), the feed carrying only whitelisted keys and no patient's name or email, the remote's command reaching the TV and the TV reporting what it shows, the radio refusing any stream but the bundled one, and picture uploads by their first bytes; and the stock shop's delete, Restore (403 for reception) and picture upload. `tests/core/tv.test.ts` is production's TV test (the feed whitelist, smuggled fields included, slide order and dates, opening hours in Dublin time, safe settings), with the demo's radio. `tests/core/booking-link.test.ts` covers booking links. `tests/core/` holds the production unit tests for the shared logic (policy, waitlist, KPIs, invoices, roles and more), unchanged apart from the clinic's details, plus production's new KPI tests (full weeks only, the usual range, no automatic target).

### Help-centre screenshots

Every guide picture is captured from this demo, never from a real clinic's system, with Playwright:

```
npm run dev
npm run guide-shots
```

It walks through the demo as a patient (phone size) and as each staff role (desktop size, signed in as the owner, reception and a therapist in turn), saves each screen to `public/guide-img/`, and records where each numbered callout goes in `core/guides/shots.ts`. It also takes What's new's pictures (`public/whats-new/`). `npm run readme-shots` takes this README's (`docs/`). The callouts are drawn over the pictures when a guide is shown, so they stay sharp at any size.

## Built with

Next.js 14, React 18, TypeScript and plain CSS with design tokens. The production system also uses Stripe Connect, the Cliniko API, Upstash Redis, Postgres, Better Auth with passkeys, Resend and Twilio. See [docs/architecture.md](docs/architecture.md).

The stock shop's pictures are studio-style renders made for this demo, not photos: where they come from, their licence and how to swap in real photos are in [CREDITS.md](CREDITS.md).

---

Built by [Cian McCaul](https://github.com/cianmccaul).
