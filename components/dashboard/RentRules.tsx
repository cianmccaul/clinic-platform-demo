"use client";

import { MODEL_NAME, isFixedModel } from "@/core/rent-statement";
import { DEFAULT_TIERS, rentModelOf, tiersOf, usesCapacity, type RentModelName, type TherapistRules } from "@/core/rent-rules";
import type { StatementView } from "@/lib/rent-pdf";

/**
 * One therapist's rent rules, in the rent tool's terms, and the statement PDF (lib/rent-pdf.ts). Production edits the
 * rules here too ("Change rules", shared with Therapist stats); the demo shows them read-only.
 */
export const RENT_MODEL_LABEL: Record<RentModelName, string> = {
  variable_capacity: "Revenue share, rate from capacity tiers",
  hybrid_complex: "Hybrid: tiers on weekdays, fixed weekend and bank holiday rates",
  fixed_percentage: "Revenue share at a fixed rate",
  fixed_amount: "Fixed monthly amount (and itemised charges)",
  room_rental: "Room rental: lines filled in from their bookings in Cliniko",
};
export const RENT_MODEL_BADGE = MODEL_NAME;

const pct = (f: number | undefined) => (f == null ? "–" : `${Math.round(f * 1000) / 10}%`);
const eur = (n: number | undefined) => (n == null ? "–" : `€${n.toLocaleString("en-IE")}`);

export function RentRulesSummary({ rules }: { rules: TherapistRules }) {
  const model = rentModelOf(rules);
  const hybrid = model === "hybrid_complex";
  const rows: [string, string][] = [["How they pay", RENT_MODEL_LABEL[model]]];
  if (usesCapacity(rules)) {
    rows.push(["Max patients a month", rules.maxPatients ? String(rules.maxPatients) : "Not set"]);
    rows.push([rules.tiers.length ? "Their tiers" : "Tiers (the clinic's)", tiersOf(rules).map((t) => `${t.min}–${t.max}%: ${pct(t.pct)}`).join(" · ")]);
  }
  if (model === "fixed_percentage") rows.push(["Rate", `${pct(rules.weekdayPct)} weekdays · ${pct(rules.saturdayPct)} Saturdays · ${pct(rules.sundayPct)} Sundays`]);
  if (model === "variable_capacity") rows.push(["Weekends", `${pct(rules.saturdayPct)} Saturdays · ${pct(rules.sundayPct)} Sundays`]);
  if (hybrid) rows.push(["Weekends and bank holidays", `${pct(rules.hybridSatPct)} Saturdays · ${pct(rules.hybridSunPct)} Sundays · ${pct(rules.hybridBHPct)} bank holidays${rules.hybridBHDates ? ` (also ${rules.hybridBHDates})` : ""}`]);
  if (!isFixedModel(model)) rows.push(["Cap and floor", `${rules.rentCap ? eur(rules.rentCap) : "No cap"} · minimum ${rules.minRetainer ? eur(rules.minRetainer) : "none"}`]);
  if (model === "fixed_amount") rows.push(["Monthly rent", eur(rules.fixedMonthlyRent)]);
  if (model === "room_rental")
    rows.push(["Room rates", [rules.roomFullDay != null && `full day ${eur(rules.roomFullDay)}`, rules.roomHalfDay != null && `5 hours or less ${eur(rules.roomHalfDay)}`, rules.roomHourly != null && `${eur(rules.roomHourly)} an hour`].filter(Boolean).join(" · ")]);
  rows.push(["Machines", rules.machineMode === "fixed_monthly" ? `${eur(rules.machineMonthlyFee)} a month` : rules.machineMode === "none" ? "None" : `${eur(rules.machineFeePerSession ?? 10)} a session`]);
  rows.push(["Statements go to", rules.noStatement ? "No monthly statement" : rules.statementEmail || "No email set"]);
  return (
    <div className="stack-3">
      <dl className="kpi-defs">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {usesCapacity(rules) && !rules.tiers.length && <p className="field-hint">The clinic&apos;s tiers: {DEFAULT_TIERS.map((t) => `${t.min}–${t.max}%`).join(", ")}.</p>}
      <p className="field-hint">In the live system an owner changes these here. They&apos;re fixed in the demo.</p>
    </div>
  );
}

/** The statement as a PDF, drawn here in the browser (production draws it on the server, the same layout). */
async function pdfUrl(view: StatementView) {
  const { renderRentStatementPdf } = await import("@/lib/rent-pdf");
  const bytes = await renderRentStatementPdf(view);
  return URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
}

/** Preview: the PDF in a new tab. The tab opens straight away (so it isn't blocked as a pop-up), then gets the file. */
export async function previewStatement(view: StatementView) {
  const tab = window.open("", "_blank");
  const url = await pdfUrl(view);
  if (tab) tab.location.href = url;
  else window.location.href = url;
}

/** Download: the same PDF as a file, named "Therapist_Month_Year.pdf". */
export async function downloadStatement(view: StatementView, filename: string) {
  const url = await pdfUrl(view);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
