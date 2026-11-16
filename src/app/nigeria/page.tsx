import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/ui/PageHero";
import { getServiceById } from "@/content/v2/catalogue";
import { TOPICS, TOPICS_REVIEWED } from "@/content/v2/topics";
import regulators from "@/content/regulators.json";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Nigeria: formation and compliance",
  description: "For companies in Nigeria or setting up there: the agencies, the recurring obligations, the free compliance tools and the services SCS provides, in one place.",
  alternates: { canonical: "/nigeria" },
};

// The Nigeria page (Founder, 12 November 2026): the rest of the site uses global wording; everything specific to
// Nigeria (agencies by name, the local tools, the local guides) is gathered here.
const SERVICES = ["CS-03", "CS-01", "CR-01", "CR-02", "CR-03", "CR-04", "CR-06"];
const TOOLS = [
  { href: "/compliance-checklist", title: "Compliance Starter Checklist", text: "A checklist by business type and sector, with the Nigerian agencies to review." },
  { href: "/compliance-calendar", title: "Compliance Calendar", text: "The recurring obligations to keep on your radar." },
  { href: "/business-structure", title: "Business Structure Chooser", text: "Business name, limited company or incorporated trustees?" },
];
const H2 = "type-h2 text-text";
const Rule = () => <span aria-hidden="true" className="mb-8 mt-4 block h-1 w-14 rounded-sm bg-accent" />;
const WRAP = "mx-auto max-w-[1280px] px-4 py-12 md:px-6 md:py-20 lg:px-8";

export default function NigeriaPage() {
  const services = SERVICES.map(getServiceById).filter((s) => !!s);
  const reviewed = new Date(TOPICS_REVIEWED).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <>
      <PageHero
        breadcrumbs={[{ label: "Nigeria" }]}
        eyebrow="Nigeria"
        title="Formation and compliance in Nigeria."
        intro={`${SITE.titleName} is registered in Nigeria (RC ${SITE.rc}). This page gathers what is specific to Nigerian companies and to organisations setting up there: the agencies, the obligations, the tools and the guides.`}
      />

      <section aria-labelledby="ng-topics">
        <div className={WRAP}>
          <h2 id="ng-topics" className={H2}>Guides by topic</h2>
          <Rule />
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {TOPICS.map((t) => (
              <li key={t.slug}>
                <Link href={`/corporate-college/corporate-school/topics/${t.slug}`} className="block h-full rounded-sm border border-border border-t-4 border-t-accent bg-bg p-6 hover:border-primary">
                  <span className="block font-semibold text-text">{t.name} →</span>
                  <span className="mt-2 block text-sm text-muted">{t.intro}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-muted">Sources last checked on {reviewed}. Rules change, so confirm the current position with the agency before acting.</p>
        </div>
      </section>

      <section aria-labelledby="ng-tools" className="bg-surface">
        <div className={WRAP}>
          <h2 id="ng-tools" className={H2}>Free tools for Nigerian companies</h2>
          <Rule />
          <ul className="grid gap-5 md:grid-cols-3">
            {TOOLS.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="block h-full rounded-sm border border-border bg-bg p-6 hover:border-primary">
                  <span className="block font-semibold text-text">{t.title} →</span>
                  <span className="mt-2 block text-sm text-muted">{t.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="ng-services">
        <div className={WRAP}>
          <h2 id="ng-services" className={H2}>Services most often needed</h2>
          <Rule />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <li key={s!.id}>
                <Link href={s!.path} data-service-id={s!.id} className="block h-full rounded-sm border border-border bg-bg p-5 hover:border-primary">
                  <span className="block font-semibold text-text">{s!.name} →</span>
                  <span className="mt-1.5 block text-sm text-muted">{s!.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-muted">
            Setting up from abroad? <Link href="/clients/doing-business-in-nigeria" className="font-medium text-primary hover:underline">Doing business in Nigeria →</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="ng-agencies" className="bg-surface">
        <div className={WRAP}>
          <h2 id="ng-agencies" className={H2}>Agencies named on this site</h2>
          <Rule />
          <ul className="grid gap-x-10 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {regulators.regulators.map((r) => <li key={r.code} className="border-b border-border py-2.5 text-sm">{r.name}</li>)}
          </ul>
          <p className="mt-8 text-muted">
            Our own registration and our clients&apos; can be checked on the public register:{" "}
            <Link href="/verification" className="font-medium text-primary hover:underline">Verification →</Link>
          </p>
        </div>
      </section>
    </>
  );
}
