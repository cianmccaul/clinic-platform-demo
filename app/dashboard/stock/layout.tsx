import "./stock.css";
import type { ReactNode } from "react";
import { featurePage } from "@/demo/feature-page";

/**
 * The stock shop is a new feature (core/features.ts stock-shop): 404 unless its switch lets this person see it (Trying:
 * owners and super admins; On: every role, each with its own view). Every route checks again on the server.
 */
export const dynamic = "force-dynamic";

export default function StockLayout({ children }: { children: ReactNode }) {
  featurePage("stock-shop");
  return children;
}
