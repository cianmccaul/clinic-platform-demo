import { PDFDocument, StandardFonts, degrees, rgb, setCharacterSpacing, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { BANK, isFixedModel, shortDay, slashDay, type RentResult } from "../core/rent-statement.ts";
import type { DayKind } from "../core/rent-rules.ts";
import { CLINIC_EMAIL, CLINIC_PHONE } from "../core/policy.ts";
import { CLINIC_ADDRESS } from "../core/format.ts";

/**
 * A therapist's monthly rent statement as an A4 PDF (production's lib/rent-pdf.ts), drawn as real text, laid out like
 * the statements the clinic always sent. Measurements are CSS pixels (a 794 px wide page, A4 at 96 dpi), drawn at
 * 0.75 pt per px. Demo: drawn in the browser with the built-in Helvetica (production embeds Inter), in Northbank's
 * colours, with "DEMO" across the page, made-up bank details and a footer that says it isn't a real statement.
 * The same statement always draws to the same bytes (fixed dates).
 */
export type StatementView = {
  therapist: string;
  fromDay: string;
  toDay: string;
  /** The date printed on it (default the 29th). */
  invoiceDay: string;
  calc: RentResult;
  /** Hybrid bank holidays with billing, for the note under the capacity boxes. */
  bankHolidays: string[];
};

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const NAVY = hex("#0f2235"); // Northbank ink
const RED = hex("#0a6fa8"); // Northbank ocean, where the real statement uses the clinic's red
const MUTED = hex("#56657a");
const LINE = hex("#e1e5ea");
const TINT = hex("#f5f8fb");
const PINK = hex("#e4f1fa");
const GREEN = hex("#11713a");
const WARN = hex("#c42b2b");
const WHITE = rgb(1, 1, 1);

const PX = 0.75;
const PAGE_W = 794;
const PAGE_H = 1122.5;
const LEFT = 13 + 32; // coloured edge + padding
const RIGHT = PAGE_W - 40;
const CW = RIGHT - LEFT;

const eur = (minor: number) => `€${(minor / 100).toFixed(2)}`;
const rate = (f: number) => `${(f * 100).toFixed(1)}%`;
const DAY_LABEL: Record<DayKind, string> = { weekday: "Weekdays", saturday: "Saturdays", sunday: "Sundays", bankHoliday: "Bank Holidays" };

type TextOpts = { size?: number; font?: PDFFont; color?: RGB; align?: "left" | "right" | "center"; spacing?: number; opacity?: number; italic?: boolean };

export async function renderRentStatementPdf(v: StatementView): Promise<Uint8Array> {
  const c = v.calc;
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle(`Statement of Earnings: ${v.therapist} (demo)`);
  doc.setAuthor("Northbank Physio (a fictional clinic)");
  doc.setCreator("Northbank HQ demo");
  doc.setProducer("Northbank HQ demo");
  const when = new Date(`${v.invoiceDay}T09:00:00Z`);
  doc.setCreationDate(when);
  doc.setModificationDate(when);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const semi = await doc.embedFont(StandardFonts.HelveticaBold);
  const bold = semi;
  const page: PDFPage = doc.addPage([PAGE_W * PX, PAGE_H * PX]);

  // ---- drawing helpers, in CSS px from the top-left ----
  const X = (px: number) => px * PX;
  const Y = (px: number) => (PAGE_H - px) * PX;
  const width = (s: string, size: number, font: PDFFont, spacing = 0) => font.widthOfTextAtSize(s, size) + spacing * s.length;
  /** `base` is the text's baseline. Helvetica can only draw Western European letters: anything else becomes "?". */
  const text = (raw: string, x: number, base: number, o: TextOpts = {}) => {
    const s = raw.replace(/[−]/g, "-").replace(/[^\x20-\x7E\u00A0-\u00FF€–—×‘’“”•]/g, "?");
    const size = o.size ?? 12.5;
    const font = o.font ?? reg;
    const w = width(s, size, font, o.spacing ?? 0);
    const left = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    if (o.spacing) page.pushOperators(setCharacterSpacing(o.spacing * PX));
    page.drawText(s, { x: X(left), y: Y(base), size: size * PX, font, color: o.color ?? NAVY, opacity: o.opacity, ...(o.italic ? { ySkew: degrees(12) } : {}) });
    if (o.spacing) page.pushOperators(setCharacterSpacing(0));
    return w;
  };
  const rect = (x: number, top: number, w: number, h: number, o: { color?: RGB; border?: RGB; borderWidth?: number; radius?: number } = {}) => {
    const r = o.radius ?? 0;
    if (!r) {
      page.drawRectangle({ x: X(x), y: Y(top + h), width: w * PX, height: h * PX, color: o.color, borderColor: o.border, borderWidth: o.border ? (o.borderWidth ?? 1) * PX : undefined });
      return;
    }
    const W = w * PX, H = h * PX, R = r * PX;
    const path = `M ${R} 0 H ${W - R} A ${R} ${R} 0 0 1 ${W} ${R} V ${H - R} A ${R} ${R} 0 0 1 ${W - R} ${H} H ${R} A ${R} ${R} 0 0 1 0 ${H - R} V ${R} A ${R} ${R} 0 0 1 ${R} 0 Z`;
    page.drawSvgPath(path, { x: X(x), y: Y(top), color: o.color, borderColor: o.border, borderWidth: o.border ? (o.borderWidth ?? 1) * PX : undefined });
  };
  const hline = (x1: number, x2: number, y: number, thickness: number, color: RGB) => rect(x1, y, x2 - x1, thickness, { color });
  /** Centre a line of `size` px text in a box from `top`, `h` px tall: its baseline. */
  const mid = (top: number, h: number, size: number) => top + h / 2 + size * 0.36;

  /** h3: 10 px red caps, 1.8 px spacing, grey rule; returns where the content starts. */
  const heading = (title: string, top: number, x = LEFT, w = CW) => {
    text(title.toUpperCase(), x, top + 10 + 9.6, { size: 10, font: bold, color: RED, spacing: 1.8 });
    hline(x, x + w, top + 27, 1, LINE);
    return top + 28 + 9;
  };

  type Cell = { text: string; color?: RGB; font?: PDFFont; align?: "right" };
  /** The statement's table: dark head, 13 px rows, a tinted foot with a coloured top rule. */
  const table = (top: number, head: { text: string; x: number; align?: "right" }[], rows: Cell[][], cols: number[], foot: Cell[] | null) => {
    rect(LEFT, top, CW, 25.4, { color: NAVY });
    for (const h of head) text(h.text.toUpperCase(), h.x, mid(top, 25.4, 9.5), { size: 9.5, font: bold, color: WHITE, spacing: 1, align: h.align });
    let y = top + 25.4;
    rows.forEach((row, i) => {
      const h = 30;
      if (i % 2 === 1) rect(LEFT, y, CW, h, { color: TINT });
      row.forEach((cell, j) => {
        const first = j === 0;
        text(cell.text, cols[j], mid(y, h, 13), { size: 13, font: cell.font ?? (first ? semi : reg), color: cell.color ?? (first ? NAVY : MUTED), align: cell.align });
      });
      hline(LEFT, RIGHT, y + h - 0.5, 0.5, LINE);
      y += h;
    });
    if (foot) {
      rect(LEFT, y, CW, 30, { color: PINK });
      hline(LEFT, RIGHT, y, 2, RED);
      foot.forEach((cell, j) => text(cell.text, cols[j], mid(y + 1, 30, 13), { size: 13, font: bold, color: cell.color ?? NAVY, align: cell.align }));
      y += 30;
    }
    return y + 12; // table margin
  };

  // ---- "DEMO" across the page, faintly, so nobody mistakes it for a real statement ----
  page.drawText("DEMO", { x: X(170), y: Y(760), size: 190 * PX, font: bold, color: RED, opacity: 0.06, rotate: degrees(35) });

  // ---- coloured left edge ----
  rect(0, 0, 13, 1050, { color: RED });

  // ---- header ----
  let y = 26;
  text("NORTHBANK", LEFT, y + 25, { size: 26, font: bold, spacing: 2 });
  text("PHYSIO CLINIC  ·  DEMO", LEFT, y + 41, { size: 8, font: bold, color: MUTED, spacing: 2.5 });
  const meta: [string, string][] = [["Date:", slashDay(v.invoiceDay)], ["Billing Period:", `${shortDay(v.fromDay)} - ${shortDay(v.toDay)}`], ["Therapist:", v.therapist]];
  meta.forEach(([label, value], i) => {
    const base = y + i * 20.7 + 15.3;
    const vw = text(value, RIGHT, base, { size: 11.5, color: MUTED, align: "right" });
    text(`${label} `, RIGHT - vw, base, { size: 11.5, font: bold, align: "right" });
  });
  y += 62 + 10;
  hline(LEFT, RIGHT, y, 2, RED);
  y += 2 + 2;

  // ---- navy bar ----
  y += 10;
  rect(LEFT, y, CW, 37, { color: NAVY });
  rect(LEFT, y, 5, 37, { color: RED });
  text("Statement of Earnings", LEFT + 5 + 18, mid(y, 37, 16), { size: 16, font: bold, color: WHITE });
  text((isFixedModel(c.rentModel) ? "Fixed Monthly Model" : "Revenue Share Model").toUpperCase(), RIGHT - 18, mid(y, 37, 9), { size: 9, font: bold, color: WHITE, opacity: 0.65, spacing: 1, align: "right" });
  y += 37 + 14;

  const fixed = isFixedModel(c.rentModel);
  const hybrid = c.rentModel === "hybrid_complex";

  // ---- clinic capacity ----
  if (c.hasCapacity) {
    y = heading("Clinic Capacity", y);
    const bw = (CW - 20) / 3;
    const boxes: [string, string][] = [["Number of Patients", String(c.patients)], ["Max Capacity", String(c.maxPatients)], ["Capacity Percentage", `${c.capacityPct}%`]];
    boxes.forEach(([label, value], i) => {
      const x = LEFT + i * (bw + 10);
      rect(x, y, bw, 59, { color: TINT, border: LINE, borderWidth: 0.5, radius: 6 });
      text(label.toUpperCase(), x + bw / 2, y + 9 + 9, { size: 9, font: bold, color: MUTED, spacing: 1.2, align: "center" });
      text(value, x + bw / 2, y + 9 + 11 + 6 + 19, { size: 20, font: bold, align: "center" });
    });
    y += 59;
    if (hybrid && v.bankHolidays.length) {
      text(`Bank Holiday rate applied on: ${v.bankHolidays.map(shortDay).join(", ")}`, LEFT, y + 8 + 10, { size: 10, color: MUTED, italic: true });
      y += 8 + 12;
    }
    y += 13;
  }

  // ---- revenue breakdown ----
  const revenueRows: Cell[][] = fixed
    ? c.grossMinor > 0 ? [[{ text: "Fixed Monthly Rent" }, { text: "-" }, { text: "Flat Rate" }, { text: eur(c.grossMinor), align: "right" }]] : []
    : c.lines.map((l) => [{ text: `Revenue Share (${DAY_LABEL[l.kind]})` }, { text: eur(l.billedMinor) }, { text: rate(l.pct) }, { text: eur(l.shareMinor), align: "right" as const }]);
  if (!(fixed && c.grossMinor <= 0)) {
    y = heading("Revenue Breakdown", y);
    const cols = [LEFT + 12, LEFT + CW * 0.43, LEFT + CW * 0.62, RIGHT - 12];
    y = table(
      y,
      [{ text: "Category", x: cols[0] }, { text: "Total Billed", x: cols[1] }, { text: "Applied Rate", x: cols[2] }, { text: "Therapist Share", x: cols[3], align: "right" }],
      revenueRows,
      cols,
      [{ text: "Gross Therapist Share" }, { text: "" }, { text: "" }, { text: eur(c.grossMinor), align: "right" }],
    );
    y += 13;
  }

  // ---- tier table ----
  if (c.hasCapacity) {
    y = heading("Tier Table", y);
    c.tiers.forEach((t, i) => {
      const h = 31;
      const match = i === c.tierIndex;
      if (match) rect(LEFT, y, CW, h, { color: NAVY, radius: 3 });
      else if (i < c.tiers.length - 1) hline(LEFT, RIGHT, y + h - 0.5, 0.5, LINE);
      const o = { size: 12.5, font: match ? bold : reg, color: match ? WHITE : MUTED };
      text(`${t.min}%–${t.max}%`, LEFT + 12, mid(y, h, 12.5), o);
      text(`${rate(t.pct)} rent`, RIGHT - 12, mid(y, h, 12.5), { ...o, align: "right" });
      y += h;
    });
    if (hybrid) {
      text("Saturday, Sunday and Bank Holiday rent use fixed rates and are not affected by the tiers above.", LEFT, y + 8 + 10, { size: 10, color: MUTED, italic: true });
      y += 8 + 12;
    }
    y += 13;
  }

  // ---- itemised charges ----
  if (c.itemised.length) {
    y = heading("Itemized Charges", y);
    const cols = [LEFT + 12, RIGHT - 12];
    y = table(
      y,
      [{ text: "Description", x: cols[0] }, { text: "Amount", x: cols[1], align: "right" }],
      c.itemised.map((l) => [{ text: l.label || "Charge", font: semi, color: NAVY }, { text: eur(l.amountMinor), font: bold, color: NAVY, align: "right" }]),
      cols,
      [{ text: "Total Itemized Charges" }, { text: eur(c.itemisedMinor), align: "right" }],
    );
    y += 13;
  }

  // ---- adjustments & fees ----
  const showMachine = c.machineMinor > 0;
  const showCapRet = !fixed;
  if (showMachine || showCapRet) {
    y = heading("Adjustments & Fees", y);
    const two = showMachine && showCapRet;
    const colW = two ? (CW - 14) / 2 : CW;
    const item = (x: number, top: number, w: number, label: string, value: string, vo: TextOpts) => {
      text(label, x, mid(top, 25, 12.5), { size: 12.5, color: MUTED });
      text(value, x + w, mid(top, 25, 12.5), { size: 12.5, align: "right", ...vo });
      hline(x, x + w, top + 25, 0.5, LINE);
    };
    let colH = 0;
    if (showMachine) {
      item(LEFT, y, colW, "Machine Usage Fee (added to rent):", eur(c.machineMinor), { font: bold, color: RED });
      colH = 25.5;
    }
    if (showCapRet) {
      const x = two ? LEFT + colW + 14 : LEFT;
      const yes = (on: boolean): TextOpts => ({ font: on ? bold : semi, color: on ? WARN : GREEN });
      const rows: [string, string, TextOpts][] = [
        ["Rent Cap:", c.rentCapMinor > 0 ? eur(c.rentCapMinor) : "None", { font: bold }],
        ["Cap Triggered:", c.capApplied ? "Yes - Cap Applied" : "No", yes(c.capApplied)],
        ["Min. Retainer:", c.minRetainerMinor > 0 ? eur(c.minRetainerMinor) : "None", { font: bold }],
        ["Retainer Applied:", c.retainerApplied ? "Yes - Retainer Applied" : "No", yes(c.retainerApplied)],
      ];
      rows.forEach(([l, val, o], i) => item(x, y + i * 31.5, colW, l, val, o));
      colH = Math.max(colH, 4 * 31.5 - 6);
    }
    y += colH + 13;
  }

  // ---- manual adjustments ----
  if (c.adjustments.length) {
    y = heading("Manual Adjustments", y);
    const cols = [LEFT + 12, RIGHT - 12];
    const signed = (m: number) => `${m < 0 ? "-" : "+"}${eur(Math.abs(m))}`;
    y = table(
      y,
      [{ text: "Description", x: cols[0] }, { text: "Amount", x: cols[1], align: "right" }],
      c.adjustments.map((l) => [{ text: l.label || "Unlabelled adjustment", color: NAVY }, { text: signed(l.amountMinor), font: bold, color: l.amountMinor < 0 ? WARN : GREEN, align: "right" }]),
      cols,
      [{ text: "Net Manual Adjustment" }, { text: signed(c.adjustmentsMinor), align: "right" }],
    );
    y -= 12; // the note sits 6 px under the table instead of its margin
    text("These adjustments were manually entered by clinic administration and are included in the Total Rent Due below.", LEFT, y + 6 + 10, { size: 10, color: MUTED, italic: true });
    y += 6 + 12 + 13;
  }

  // ---- final calculation summary ----
  type TrailRow = { label: string; value: string; color?: RGB; dot?: boolean };
  const trail: TrailRow[] = [];
  if (fixed) {
    if (c.grossMinor > 0) trail.push({ label: "Fixed Monthly Rent", value: eur(c.grossMinor) });
    for (const l of c.itemised) trail.push({ label: l.label || "Itemized charge", value: eur(l.amountMinor) });
  } else {
    for (const l of c.lines) trail.push({ label: `${DAY_LABEL[l.kind]}  ${eur(l.billedMinor)} × ${rate(l.pct)}`, value: `= ${eur(l.shareMinor)}` });
    trail.push({ label: "Gross Rent Share", value: eur(c.grossMinor) });
    // The statement lists itemised lines in the trail too; the total includes them either way.
    for (const l of c.itemised) trail.push({ label: l.label || "Itemized charge", value: eur(l.amountMinor) });
  }
  if (c.capApplied) trail.push({ label: `Rent Cap Applied (ceiling: ${eur(c.rentCapMinor)})`, value: eur(c.rentCapMinor), color: RED, dot: true });
  else if (c.retainerApplied) trail.push({ label: `Min. Retainer Applied (floor: ${eur(c.minRetainerMinor)})`, value: eur(c.minRetainerMinor), color: RED, dot: true });
  if (c.machineMinor > 0) trail.push({ label: `Machine Fees  (${c.machineRuleText})`, value: `+ ${eur(c.machineMinor)}` });
  for (const l of c.adjustments) trail.push({ label: `Manual Adj: ${l.label || "Unlabelled"}`, value: `${l.amountMinor < 0 ? "-" : "+"} ${eur(Math.abs(l.amountMinor))}`, color: l.amountMinor < 0 ? WARN : GREEN });

  const boxTop = y;
  const innerL = LEFT + 18;
  const innerR = RIGHT - 18;
  const boxH = 14 + (37 - 9 + 10) + trail.length * 29.5 + 4 + 2 + 9 + 18 + 2 + 14;
  rect(LEFT, boxTop, CW, boxH, { color: TINT, border: LINE, borderWidth: 1, radius: 8 });
  let ty = heading("Final Calculation Summary", boxTop + 14, innerL, innerR - innerL) - 9 + 10;
  for (const t of trail) {
    let lx = innerL;
    if (t.dot) {
      page.drawCircle({ x: X(lx + 6), y: Y(mid(ty, 25, 12.5) - 4.5), size: 6 * PX, color: RED });
      lx += 16;
    }
    text(t.label, lx, mid(ty, 25, 12.5), { size: 12.5, color: MUTED });
    text(t.value, innerR, mid(ty, 25, 12.5), { size: 12.5, font: bold, color: t.color ?? NAVY, align: "right" });
    hline(innerL, innerR, ty + 25, 0.5, LINE);
    ty += 25.5 + 4;
  }
  ty += 4;
  hline(innerL, innerR, ty, 2, RED);
  text("TOTAL RENT DUE", innerL, ty + 2 + 9 + 13, { size: 13.5, font: bold });
  text(eur(c.totalMinor), innerR, ty + 2 + 9 + 13, { size: 15, font: bold, color: RED, align: "right" });
  y = boxTop + boxH;

  // ---- bottom block: total bar, payment details, footer (pinned to the bottom) ----
  const BLOCK = 60 + 14 + 51.4 + 16 + 39;
  let by = Math.max(1030 - BLOCK, y + 13);
  rect(LEFT, by, CW, 60, { color: NAVY });
  rect(LEFT, by, 5, 60, { color: RED });
  text("Total Rent Due", LEFT + 5 + 22, by + 13 + 13, { size: 13, font: semi, color: WHITE });
  const notes = [c.machineMinor > 0 && "machine fees", c.itemised.length > 0 && "itemized charges", c.adjustments.length > 0 && "manual adjustments"].filter(Boolean);
  text(notes.length ? `Base rent + ${notes.join(" + ")}` : "Base rent only", LEFT + 5 + 22, by + 13 + 15.6 + 2 + 10, { size: 10, color: WHITE, opacity: 0.65 });
  text(eur(c.totalMinor), RIGHT - 22, mid(by, 60, 28), { size: 28, font: bold, color: WHITE, align: "right" });
  by += 60 + 14;

  rect(LEFT, by, CW, 51.4, { color: TINT, border: LINE, borderWidth: 1, radius: 6 });
  rect(LEFT, by, 4, 51.4, { color: NAVY });
  text("PAYMENT DETAILS - PLEASE TRANSFER RENT TO:", LEFT + 4 + 16, by + 10 + 10, { size: 10.5, font: bold, color: RED, spacing: 1 });
  let px = LEFT + 4 + 16;
  const py = by + 10 + 12.7 + 6 + 10;
  for (const [label, value] of [["Account Name:", BANK.accountName], ["IBAN:", BANK.iban], ["BIC:", BANK.bic]] as const) {
    px += text(label, px, py, { size: 10.5, font: bold, color: MUTED });
    px += text(`  ${value}`, px, py, { size: 10.5 }) + 32;
  }
  by += 51.4 + 16;

  hline(LEFT, RIGHT, by, 2, RED);
  const fy = by + 2 + 8;
  text("NORTHBANK PHYSIO (A FICTIONAL CLINIC)", LEFT, fy + 11, { size: 10, font: bold, spacing: 0.5 });
  text("Demo statement: made-up figures, not a real invoice", LEFT, fy + 11 + 15, { size: 9.5, color: MUTED });
  text(CLINIC_ADDRESS, RIGHT, fy + 11, { size: 9.5, color: MUTED, align: "right" });
  text(`${CLINIC_EMAIL}  |  ${CLINIC_PHONE}`, RIGHT, fy + 11 + 15, { size: 9.5, color: MUTED, align: "right" });

  // Too tall for A4 (many lines): shrink the whole page to fit and centre it.
  const needed = fy + 11 + 15 + 20 + 30;
  if (needed > PAGE_H) {
    const s = PAGE_H / needed;
    page.setSize(PAGE_W * PX, needed * PX);
    page.translateContent(0, (needed - PAGE_H) * PX);
    page.scale(s, s);
    page.setSize(PAGE_W * PX, PAGE_H * PX);
    page.translateContent(((1 - s) * PAGE_W * PX) / 2, 0);
  }
  return doc.save();
}
