/**
 * Golden rent statements for the demo: invented therapists, rules and figures (nothing from any real clinic), each total
 * worked out by hand, line by line, in the comments. tests/core/rent-statement.test.ts checks the calculation gives
 * exactly these, to the cent.
 */
import type { TherapistRules } from "../../core/rent-rules.ts";
import type { Billed, Line } from "../../core/rent-statement.ts";

export type Golden = {
  name: string;
  rules: TherapistRules;
  sessions: number;
  billed: Billed; // cents
  shockwave?: number;
  laser?: number;
  itemised?: Line[];
  adjustments?: Line[];
  expected: { totalMinor: number; capacityPct?: number; weekdayPct?: number; capApplied?: boolean; retainerApplied?: boolean };
};

const eur = (n: number) => Math.round(n * 100);
const B = (weekday = 0, saturday = 0, sunday = 0, bankHoliday = 0): Billed => ({ weekday: eur(weekday), saturday: eur(saturday), sunday: eur(sunday), bankHoliday: eur(bankHoliday) });

export const GOLDEN: Golden[] = [
  {
    // 100 / 120 = 83.3% → 83% → the 76–90 tier, 40%. €6,800 × 40% = €2,720.00; Saturdays €700 × 38% = €266.00.
    // Gross €2,986.00, under the €3,200 cap, over the €400 floor. 9 shockwave × €8 = €72.00. Total €3,058.00.
    name: "Nora Quinn",
    rules: {
      maxPatients: 120,
      tiers: [
        { min: 0, max: 55, pct: 0.48 },
        { min: 56, max: 75, pct: 0.44 },
        { min: 76, max: 90, pct: 0.4 },
        { min: 91, max: 100, pct: 0.36 },
      ],
      rentModel: "variable_capacity",
      saturdayPct: 0.38,
      sundayPct: 0.35,
      rentCap: 3200,
      minRetainer: 400,
      machineMode: "per_session",
      machineFeePerSession: 8,
    },
    sessions: 100,
    billed: B(6800, 700),
    shockwave: 9,
    expected: { totalMinor: 305800, capacityPct: 83, weekdayPct: 0.4 },
  },
  {
    // Hybrid. 50 / 90 = 55.6% → 56% → the 0–60 tier, 46%. €3,500.50 × 46% = €1,610.23; Saturdays €420 × 40% = €168.00;
    // bank holidays €280 × 45% = €126.00. Gross €1,904.23, no cap, over the €350 floor. Machines €60 a month. Total €1,964.23.
    name: "Kevin Walsh-Dunne",
    rules: {
      maxPatients: 90,
      tiers: [
        { min: 0, max: 60, pct: 0.46 },
        { min: 61, max: 80, pct: 0.42 },
        { min: 81, max: 100, pct: 0.38 },
      ],
      rentModel: "hybrid_complex",
      hybridSatPct: 0.4,
      hybridSunPct: 0.42,
      hybridBHPct: 0.45,
      rentCap: 0,
      minRetainer: 350,
      machineMode: "fixed_monthly",
      machineMonthlyFee: 60,
    },
    sessions: 50,
    billed: B(3500.5, 420, 0, 280),
    expected: { totalMinor: 196423, capacityPct: 56, weekdayPct: 0.46 },
  },
  {
    // Fixed 41%. €4,200 × 41% = €1,722.00; Saturdays €600 × 41% = €246.00. Gross €1,968.00, over the €1,800 cap:
    // rent €1,800.00. A €40 credit. Total €1,760.00.
    name: "Elaine Ferris",
    rules: { maxPatients: null, tiers: [], rentModel: "fixed_percentage", weekdayPct: 0.41, saturdayPct: 0.41, sundayPct: 0.41, rentCap: 1800, minRetainer: 0, machineMode: "none" },
    sessions: 66,
    billed: B(4200, 600),
    adjustments: [{ label: "Credit: room closed for repairs", amountMinor: -4000 }],
    expected: { totalMinor: 176000, capApplied: true },
  },
  {
    // The clinic's tiers. 10 / 110 = 9% → the 0–45 tier, 50%. €500 × 50% = €250.00, under the €300 floor: rent €300.00.
    // 2 shockwave × €8 = €16.00. Total €316.00.
    name: "Ross Delaney",
    rules: { maxPatients: 110, tiers: [], rentModel: "variable_capacity", saturdayPct: 0.38, sundayPct: 0.35, rentCap: 2800, minRetainer: 300, machineMode: "per_session", machineFeePerSession: 8 },
    sessions: 10,
    billed: B(500),
    shockwave: 2,
    expected: { totalMinor: 31600, capacityPct: 9, weekdayPct: 0.5, retainerApplied: true },
  },
  {
    // A fixed €450 a month, plus one room hire typed in, €35. Billing doesn't matter. Total €485.00.
    name: "Gavin Tierney",
    rules: { maxPatients: null, tiers: [], rentModel: "fixed_amount", fixedMonthlyRent: 450, machineMode: "none" },
    sessions: 0,
    billed: B(9999),
    itemised: [{ label: "November 14th (Extra room hire)", amountMinor: 3500 }],
    expected: { totalMinor: 48500 },
  },
  {
    // Room rental: three full days at €90 and a half day at €55. Total €325.00.
    name: "Maeve Corrigan – Yoga",
    rules: { maxPatients: null, tiers: [], rentModel: "room_rental", roomFullDay: 90, roomHalfDay: 55, machineMode: "none" },
    sessions: 0,
    billed: B(),
    itemised: [
      { label: "November 3rd Full Day Rate (9 - 3PM)", amountMinor: 9000 },
      { label: "November 10th Full Day Rate (9 - 3PM)", amountMinor: 9000 },
      { label: "November 17th Full Day Rate (9 - 3PM)", amountMinor: 9000 },
      { label: "November 19th Half Day Rate (5 - 8PM)", amountMinor: 5500 },
    ],
    expected: { totalMinor: 32500 },
  },
];
