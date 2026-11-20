/**
 * Call messages: when the clinic's answering service takes a call, it emails the message, and production files it
 * on the dashboard (13 Nov 2026). Here, a handful of made-up messages from the last couple of days, so the inbox
 * has something to tick off. Same shape as production's list (lib/messages.ts).
 */
import type { CallMessage, Db } from "./db";

const AGO = (now: number, hours: number) => new Date(now - hours * 3_600_000).toISOString();

export function seedMessages(db: Db, now: number) {
  const m = (i: number, hours: number, x: Partial<CallMessage> & { message: string }): CallMessage => ({
    id: `msg${i}`,
    receivedAt: AGO(now, hours - 0.05),
    takenAt: AGO(now, hours),
    forLine: "Reception",
    callerName: null,
    phone: null,
    email: null,
    company: null,
    reference: null,
    takenBy: "Amy, answering service",
    parsed: true,
    attachmentNames: [],
    doneAt: null,
    doneByName: null,
    note: null,
    ...x,
  });
  db.messages = [
    m(1, 0.6, { callerName: "Declan Murray", phone: "087 555 0142", message: "Wants to move Thursday's 10am with Mark to any time Friday. Please ring back after 2pm." }),
    m(2, 1.8, { callerName: "Gemma Foley", phone: "086 555 0178", email: "gemma.foley@example.com", message: "Asking if her health insurer covers sports massage, and whether she needs a GP referral. Happy with an email reply." }),
    m(3, 3.5, { forLine: "Sarah Byrne", callerName: "Peadar Lynch", phone: "085 555 0119", message: "Knee is much better after shockwave. Asking whether he still needs next week's appointment or can stretch it to a fortnight." }),
    m(4, 5.2, { callerName: "Rachel Doherty", company: "Riverside Running Club", phone: "01 555 0163", message: "Would like a price for a group running assessment evening for about 12 club members in the new year." }),
    m(5, 20.5, { callerName: "Kevin Brady", phone: "087 555 0127", reference: "Invoice NB-W-001248", message: "Needs a receipt for last month's visits for his health insurer. Has his invoice number." }),
    m(6, 23, { callerName: null, phone: "089 555 0104", parsed: false, takenBy: null, message: "Caller didn't leave a name. Asked about Saturday morning appointments and said she'd ring back. (Line was poor.)" }),
    m(7, 27, {
      callerName: "Maeve Kinsella",
      phone: "083 555 0151",
      message: "Running late for her 9.15, about 10 minutes.",
      doneAt: AGO(now, 26.5),
      doneByName: "Joan Walsh",
      note: "Told Lucy. Seen at 9.25.",
    }),
    m(8, 30, {
      forLine: "Tom Hayes",
      callerName: "Brian Coyle",
      phone: "086 555 0190",
      message: "Shoulder exercises sheet: asked for it to be emailed again.",
      doneAt: AGO(now, 28),
      doneByName: "Ruth Doyle",
      note: "Emailed it.",
    }),
  ];
}
