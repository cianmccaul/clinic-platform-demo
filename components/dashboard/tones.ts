/**
 * Each KPI's own colour (the .tone-* pairs in app/tokens.css, classes in hq.css): the Overview's number cards, the
 * Clinic KPIs page's cards and their trend lines all use it, so a figure keeps one colour wherever it's shown.
 */
export const KPI_TONE: Record<string, string> = {
  "north-star": "ocean",
  revenue: "green",
  "new-patients": "violet",
  active: "teal",
  rebooking: "indigo",
  utilisation: "amber",
  missed: "coral",
};
export const kpiTone = (id: string) => `tone-${KPI_TONE[id] ?? "ocean"}`;
