import "./tv.css";
import { Display } from "@/components/tv/Display";

/**
 * The reception TV (core/tv.ts): /tv?k=<screen key>, opened in the TV's own browser (in the demo, a new tab, from
 * Clinic › Reception TV). The page itself holds nothing private; everything comes from /api/tv/feed, which needs the
 * screen's key. Demo: the booking address on the QR code is wherever the demo is open (Display reads it).
 */
export const metadata = { title: "Northbank", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function Page() {
  return <Display />;
}
