"use client";

import { useEffect, useState } from "react";
import { Notice } from "@/components/Brand";
import { GuideList } from "@/components/guides/GuideView";
import { DashboardShell, StaffGate } from "@/components/dashboard/staff";
import { DashLink, useDashHref } from "@/components/dashboard/hq";

type Group = { audience: string; label: string; guides: { slug: string; title: string; summary: string }[] };

/**
 * Staff guides: the ones the signed-in person's role includes, from the
 * staff guides API (which checks the role). Opens on an emailed-code
 * session too, so new starters can read how to set up Face ID.
 */
export default function StaffHelpPage() {
  return (
    <StaffGate permission="guides:therapist" title="Help centre">
      {() => (
        <DashboardShell title="Help centre" lede="New here? Start with Start here: how the clinic's systems fit together. Every guide has the steps, with numbered pictures of the screen." narrow>
          <GuideIndex />
        </DashboardShell>
      )}
    </StaffGate>
  );
}

function GuideIndex() {
  const dash = useDashHref();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [limited, setLimited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/staff/guides", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Couldn't load the guides.");
        setGroups(d.groups);
        setLimited(!!d.limited);
      })
      .catch((e) => setError(e.message ?? "Couldn't load the guides."));
  }, []);

  if (error)
    return (
      <Notice tone="error">
        <p>{error}</p>
      </Notice>
    );
  if (!groups) return <p className="secondary">Loading…</p>;
  return (
    <div className="stack-6">
      {limited && (
        <Notice tone="warning" title="More of the help centre after Face ID">
          <p>
            You signed in with an emailed code. Set up Face ID or fingerprint on the <DashLink href="/dashboard">dashboard home</DashLink> to see the guides for your
            role.
          </p>
        </Notice>
      )}
      {groups.map((g) => (
        <section key={g.audience} className="stack-3" aria-labelledby={`g-${g.audience}`}>
          <h2 id={`g-${g.audience}`}>{g.label}</h2>
          <GuideList guides={g.guides} hrefFor={(slug) => dash(`/dashboard/help/${slug}`)} />
        </section>
      ))}
    </div>
  );
}
