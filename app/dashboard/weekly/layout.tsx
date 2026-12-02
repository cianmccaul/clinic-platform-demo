import type { ReactNode } from "react";
import { featurePage } from "@/demo/feature-page";

/** Weekly numbers is a new feature (core/features.ts): 404 unless its switch lets you see it (Trying: owners and super admins). */
export const dynamic = "force-dynamic";

export default function WeeklyLayout({ children }: { children: ReactNode }) {
  featurePage("weekly-numbers");
  return children;
}
