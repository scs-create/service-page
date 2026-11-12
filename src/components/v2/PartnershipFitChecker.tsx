"use client";

import { useState } from "react";
import Link from "next/link";
import { PARTNERSHIP_CTA } from "@/content/v2/pages";
import { SERVICE_FINDER_HREF } from "@/lib/nav";
import { track } from "@/lib/track";

// "Is the Partnership right for us?" (v2.1, improvement I02). Five plain questions about recurring needs. The result
// is a suggestion for the next conversation, never a price, a promise or a score shown to the visitor. Nothing chosen
// here is stored or sent; only the fact that the tool was completed, and its band, goes to analytics.
const QUESTIONS = [
  "Do you have filings, renewals or returns that come round every year?",
  "Does someone on your team spend time most weeks on registrations, documents or compliance?",
  "Do you use more than one outside provider for corporate, tax, people or documentation work?",
  "Do you expect to hire, expand, restructure or seek funding in the next twelve months?",
  "Could you name one person on your side to work with a coordinator?",
];

export default function PartnershipFitChecker() {
  const [answers, setAnswers] = useState<(boolean | null)[]>(QUESTIONS.map(() => null));
  const [shown, setShown] = useState(false);
  const yes = answers.filter((a) => a === true).length;
  const complete = answers.every((a) => a !== null);
  const fit = yes >= 3;

  return (
    <section aria-labelledby="checker-title" className="border-t border-border">
      <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-6 md:py-20 lg:px-8">
        <p className="type-eyebrow mb-3 text-primary">A two-minute check</p>
        <h2 id="checker-title" className="type-h2 text-text">Is the Partnership right for us?</h2>
        <span aria-hidden="true" className="mb-8 mt-4 block h-1 w-14 rounded-sm bg-accent" />
        <form
          className="max-w-[760px]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!complete) return;
            track("tool_complete", { tool_name: "partnership_fit", result_band: fit ? "partnership" : "single_service" });
            setShown(true);
          }}
        >
          <ol className="space-y-6">
            {QUESTIONS.map((q, i) => (
              <li key={q}>
                <fieldset>
                  <legend className="font-medium text-text">{i + 1}. {q}</legend>
                  <div className="mt-2 flex gap-6">
                    {([["Yes", true], ["No", false]] as const).map(([label, value]) => (
                      <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name={`fit-${i}`}
                          required
                          checked={answers[i] === value}
                          onChange={() => {
                            setShown(false);
                            setAnswers((a) => a.map((v, j) => (j === i ? value : v)));
                          }}
                          className="h-5 w-5 accent-[var(--color-primary)]"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </li>
            ))}
          </ol>
          <button type="submit" className="mt-8 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-medium text-white hover:bg-secondary">
            See the suggestion
          </button>
        </form>

        <div aria-live="polite" className="mt-8 max-w-[760px]">
          {shown && (
            <div className="rounded-sm border border-border border-t-4 border-t-accent bg-surface p-6">
              {fit ? (
                <>
                  <h3 className="text-xl font-semibold text-text">A partnership conversation looks worthwhile.</h3>
                  <p className="mt-2 text-muted">
                    Your answers point to recurring needs that one coordinator could carry. The next step is a conversation, where we check the fit on both sides.
                  </p>
                  <Link href={PARTNERSHIP_CTA} data-track="partnership_cta" className="mt-5 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-medium text-white hover:bg-secondary">
                    Start a partnership conversation
                  </Link>
                </>
              ) : (
                <>
                  <h3 className="text-xl font-semibold text-text">A single service may suit you better for now.</h3>
                  <p className="mt-2 text-muted">
                    Your answers point to a specific need more than a recurring one. Start with the service that fits, and we can revisit a partnership when your needs grow.
                  </p>
                  <Link href={SERVICE_FINDER_HREF} className="mt-5 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-medium text-white hover:bg-secondary">
                    Use the Service Finder
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
