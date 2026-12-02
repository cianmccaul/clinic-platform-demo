import type { ReactNode } from "react";
import { featurePage } from "@/demo/feature-page";

/** Weekly numbers by therapist: its own switch (core/features.ts), inside Weekly numbers' (../layout.tsx). */
export const dynamic = "force-dynamic";

export default function WeeklyTherapistsLayout({ children }: { children: ReactNode }) {
  featurePage("weekly-numbers-therapists");
  return children;
}
