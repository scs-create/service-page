import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHero from "@/components/ui/PageHero";
import PortalApp from "@/components/portal/PortalApp";

// Client portal (docs/CLIENT_PORTAL_PLAN.md). Built only when NEXT_PUBLIC_ENABLE_PORTAL_PROTOTYPE is "true", which
// the deploy workflow sets for review builds only; the Worker's own switch (PORTAL_ENABLED) closes the API the same
// way. Not linked from anywhere, not in the sitemap, noindex.
export const metadata: Metadata = { title: "Client portal", description: "Sign in to see your organisation's engagements, documents and compliance dates with SCS.", robots: { index: false, follow: false } };

export default function PortalPage() {
  if (process.env.NEXT_PUBLIC_ENABLE_PORTAL_PROTOTYPE !== "true") notFound();
  return (
    <>
      <PageHero eyebrow="Clients" title="Client portal" intro="Your organisation's engagements, documents and compliance dates, in one place. Under review: not yet open to clients." />
      <PortalApp />
    </>
  );
}
