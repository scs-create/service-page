"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/track";

// SCS Concierge (worker/concierge.ts). The button appears only when the Worker says the chatbot is switched on.
// The conversation lives in this component and nowhere else: it is not stored, and nothing typed goes to analytics.
type Handover = { whatsapp: string; booking: string };
type Line = { role: "user" | "assistant"; content: string; handover?: Handover };

const GREETING = "Hello. I can help you find the right service or page on this site. What are you looking for?";

export default function Concierge() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // After the page has settled, so the check never competes with the page itself.
    const timer = window.setTimeout(() => {
      fetch("/api/concierge/status")
        .then((r) => (r.ok ? r.json() : { enabled: false }))
        .then((s: { enabled?: boolean }) => setEnabled(!!s.enabled))
        .catch(() => undefined);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines, busy]);

  if (!enabled) return null;

  async function send(text: string) {
    const next: Line[] = [...lines, { role: "user", content: text }];
    setLines(next);
    setBusy(true);
    try {
      const res = await fetch("/api/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      const body = (await res.json()) as { reply?: string; handover?: Handover };
      setLines([...next, { role: "assistant", content: body.reply ?? "I can't answer that just now.", handover: body.handover }]);
    } catch {
      setLines([...next, { role: "assistant", content: "I can't answer that just now. Please use the phone, WhatsApp or booking links on this page." }]);
    }
    setBusy(false);
  }

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <div data-location="concierge" className="fixed bottom-24 right-4 z-40 md:bottom-6 md:right-6">
      {open && (
        <div
          role="dialog"
          aria-label="SCS Concierge"
          onKeyDown={(e) => e.key === "Escape" && close()}
          className="mb-3 flex max-h-[70vh] w-[min(92vw,380px)] flex-col rounded-md border border-border border-t-4 border-t-accent bg-bg shadow-[var(--shadow-overlay)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <p className="font-semibold text-text">SCS Concierge</p>
            <button type="button" onClick={close} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-text hover:bg-surface" aria-label="Close the Concierge">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <div ref={log} role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
            <p className="rounded-md bg-surface p-3 text-text">{GREETING}</p>
            {lines.map((l, i) => (
              <div key={i} className={l.role === "user" ? "ml-8 rounded-md bg-primary p-3 text-white" : "mr-4 rounded-md bg-surface p-3 text-text"}>
                <p className="whitespace-pre-wrap">{l.content}</p>
                {l.handover && (
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    <a href={l.handover.whatsapp} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">WhatsApp<span className="sr-only"> (opens in new tab)</span></a>
                    {l.handover.booking && (
                      <a href={l.handover.booking} target="_blank" rel="noopener noreferrer" data-booking="" className="font-medium text-primary underline">Book a Discovery Call<span className="sr-only"> (opens in new tab)</span></a>
                    )}
                  </p>
                )}
              </div>
            ))}
            {busy && <p className="mr-4 rounded-md bg-surface p-3 text-muted">Looking that up…</p>}
          </div>
          <form
            className="flex gap-2 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              const text = (input.current?.value ?? "").trim();
              if (!text || busy) return;
              input.current!.value = "";
              void send(text);
            }}
          >
            <label htmlFor="concierge-input" className="sr-only">Your question</label>
            <input ref={input} id="concierge-input" maxLength={600} autoComplete="off" placeholder="Ask about a service or page" className="min-h-11 flex-1 rounded-md border px-3 text-sm" />
            <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-white hover:bg-secondary disabled:opacity-50">Send</button>
          </form>
          <p className="px-4 pb-3 text-xs text-muted">An automated assistant that answers from this website only. It does not give legal advice or quote fees.</p>
        </div>
      )}
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) track("cta_click", { cta_name: "concierge_open" });
          setOpen((v) => !v);
        }}
        className="ml-auto flex min-h-12 items-center gap-2 rounded-full bg-secondary px-5 font-medium text-white shadow-[var(--shadow-menu)] hover:bg-primary"
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h16v11H9l-5 4z" /></svg>
        {open ? "Close" : "Ask SCS"}
      </button>
    </div>
  );
}
