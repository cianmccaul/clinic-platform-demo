import "../../tv/tv.css";
import "./tv-admin.css";
import type { ReactNode } from "react";
import { featurePage } from "@/demo/feature-page";

/** Clinic › Reception TV is a new feature (core/features.ts reception-tv): 404 unless its switch lets this person see it. */
export const dynamic = "force-dynamic";

export default function TvLayout({ children }: { children: ReactNode }) {
  featurePage("reception-tv");
  return children;
}
