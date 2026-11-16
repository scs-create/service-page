"use client";

import { useEffect, useState } from "react";
import { SITE } from "@/lib/site";

// Client portal (docs/CLIENT_PORTAL_PLAN.md). One portal, a view per client type. The page holds no client data
// itself: it asks the Worker (/api/portal/*), which answers only for the signed-in client. Nothing here is sent to
// analytics.
type Item = { id: string; kind: "engagement" | "invoice" | "document" | "deadline"; title: string; status: string | null; note: string | null; due_date: string | null; has_file: number };
type Me = { client: { name: string; organisation: string; type: "founder" | "corporation" | "investor" | "partner" }; items: Item[] };

const SECTION_TITLES: Record<Me["client"]["type"], Record<Item["kind"], string>> = {
  founder: { engagement: "Formation and filing status", document: "Documents and certificates", deadline: "Compliance calendar", invoice: "Invoices" },
  corporation: { engagement: "Entity records and filings", deadline: "Compliance calendar", document: "Documents and certificates", invoice: "Invoices" },
  investor: { engagement: "Records reviews", document: "Reports and documents", deadline: "Dates to note", invoice: "Invoices" },
  partner: { engagement: "Check-Up, Growth Report and projects", deadline: "Compliance calendar", document: "Documents and certificates", invoice: "Invoices" },
};
const TYPE_LABEL: Record<Me["client"]["type"], string> = { founder: "Founder view", corporation: "Corporation view", investor: "Investor view", partner: "Partner view" };
const WRAP = "mx-auto max-w-[1280px] px-4 py-12 md:px-6 md:py-16 lg:px-8";
const date = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default function PortalApp() {
  const [state, setState] = useState<"loading" | "signed_out" | "signed_in">("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = new URLSearchParams(window.location.search).get("token");
      if (token) {
        window.history.replaceState(null, "", "/portal"); // the link never stays in the address bar or history
        const res = await fetch("/api/portal/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
        if (!res.ok && !cancelled) setMessage(((await res.json().catch(() => ({}))) as { message?: string }).message ?? "This sign-in link is not valid. Ask for a new one.");
      }
      const res = await fetch("/api/portal/me");
      if (cancelled) return;
      if (res.ok) {
        setMe((await res.json()) as Me);
        setState("signed_in");
      } else setState("signed_out");
    })().catch(() => !cancelled && setState("signed_out"));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "loading") return <div className={WRAP}><p role="status" className="text-muted">Loading…</p></div>;

  if (state === "signed_out") {
    return (
      <div className={WRAP}>
        <div className="max-w-[520px] rounded-sm border border-border border-t-4 border-t-accent bg-bg p-6">
          <h2 className="text-xl font-semibold text-text">Sign in</h2>
          <p className="mt-2 text-sm text-muted">Enter the email address your SCS coordinator registered for you. We will send a sign-in link that works once, for 15 minutes.</p>
          <form
            className="mt-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const email = String(new FormData(e.currentTarget).get("email") ?? "");
              const res = await fetch("/api/portal/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
              const body = (await res?.json().catch(() => ({}))) as { message?: string } | undefined;
              setMessage(body?.message ?? "We could not send the link just now. Please try again in a minute.");
              setBusy(false);
            }}
          >
            <label htmlFor="portal-email" className="block text-sm font-medium text-text">Email</label>
            <input id="portal-email" name="email" type="email" required autoComplete="email" className="mt-1 block min-h-12 w-full rounded-md border px-3" />
            <button type="submit" disabled={busy} className="mt-4 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-medium text-white hover:bg-secondary disabled:opacity-50">
              {busy ? "Sending…" : "Send me a sign-in link"}
            </button>
          </form>
          <p role="status" aria-live="polite" className="mt-4 text-sm text-text">{message}</p>
          <p className="mt-6 text-sm text-muted">
            No login yet, or the link has not arrived? Call or WhatsApp <a href={`tel:${SITE.phoneHref}`} className="font-medium text-primary hover:underline">{SITE.phone}</a>.
          </p>
        </div>
      </div>
    );
  }

  const titles = SECTION_TITLES[me!.client.type];
  const kinds = Object.keys(titles) as Item["kind"][];
  return (
    <div className={WRAP}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="type-eyebrow text-primary">{TYPE_LABEL[me!.client.type]}</p>
          <h2 className="type-h2 text-text">{me!.client.organisation}</h2>
          <p className="mt-1 text-muted">Signed in as {me!.client.name}</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/portal/logout", { method: "POST" }).catch(() => null);
            setMe(null);
            setMessage("You are signed out.");
            setState("signed_out");
          }}
          className="inline-flex min-h-11 items-center rounded-md border border-primary px-4 font-medium text-primary hover:bg-surface"
        >
          Sign out
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {kinds.map((kind) => {
          const items = me!.items.filter((i) => i.kind === kind);
          return (
            <section key={kind} aria-labelledby={`portal-${kind}`} className="rounded-sm border border-border border-t-4 border-t-accent bg-bg p-6">
              <h3 id={`portal-${kind}`} className="text-lg font-semibold text-text">{titles[kind]}</h3>
              {items.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Nothing here yet.</p>
              ) : (
                <ul className="mt-3">
                  {items.map((i) => (
                    <li key={i.id} className="border-t border-border py-3">
                      <p className="font-medium text-text">{i.title}</p>
                      <p className="text-sm text-muted">
                        {[i.status, i.due_date ? `Due ${date(i.due_date)}` : null].filter(Boolean).join(" · ")}
                      </p>
                      {i.note && <p className="mt-1 text-sm text-text">{i.note}</p>}
                      {i.has_file ? (
                        <a href={`/api/portal/file?id=${i.id}`} className="mt-1 inline-block text-sm font-medium text-primary hover:underline">Download<span className="sr-only"> {i.title}</span> (PDF)</a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <p className="mt-10 text-sm text-muted">
        Something missing or wrong? Tell your coordinator, or email <a href={`mailto:${SITE.email}`} className="font-medium text-primary hover:underline">{SITE.email}</a>. {SITE.responsePromise}
      </p>
    </div>
  );
}
