import SiteForm from "@/components/sections/SiteForm";
import { CONSENT_FIELD, type FormField } from "@/lib/formSchema";
import { SITE } from "@/lib/site";

const fields: FormField[] = [
  { name: "name", label: "Full Name", type: "text", required: true, autoComplete: "name" },
  { name: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  { name: "organisation", label: "Organisation", type: "text", autoComplete: "organization" },
  CONSENT_FIELD,
];

// "Request the Company Growth Portfolio" (v1 home, restored on Home and Partnership by owner direction, v2.1).
// An enquiry with request_type "growth-portfolio": stored, emailed to sales@ and copied to the leads sheet.
export default function GrowthPortfolioRequest({ sourcePage }: { sourcePage: string }) {
  return (
    <section id="growth-portfolio" aria-labelledby="gp-title" data-location="growth_portfolio" className="border-t border-border">
      <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-11 md:grid-cols-2 md:gap-14 md:px-6 md:py-20 lg:px-8">
        <div>
          <p className="type-eyebrow mb-3 text-primary">A lighter first step</p>
          <h2 id="gp-title" className="type-h2 text-text">Request the Company Growth Portfolio.</h2>
          <span aria-hidden="true" className="my-5 block h-1 w-14 rounded-sm bg-accent" />
          <p className="max-w-[56ch] text-muted">
            Our 2026 portfolio of service lines, deliverables and the systems behind them, sent to you directly by our team. {SITE.responsePromise}
          </p>
        </div>
        <div className="rounded-sm border border-border border-t-4 border-t-accent bg-bg p-6">
          <SiteForm
            form="enquiry"
            requestType="growth-portfolio"
            sourcePage={sourcePage}
            fields={fields}
            submitLabel="Request the Portfolio"
            successTitle="Request received."
            successMessage="Thank you. We will send the portfolio to your email."
          />
        </div>
      </div>
    </section>
  );
}
