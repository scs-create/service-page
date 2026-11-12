// Leads to the team's Google Sheet (v2.1, owner settings: forms_and_email.lead_destinations). After a lead is stored
// in D1, a signed copy of its contact fields goes to a Google Apps Script web app owned by the SCS Workspace, which
// appends a row to the "leads" tab. Apps Script cannot read request headers, so the signature travels in the body:
// HMAC-SHA256(SHEET_WEBHOOK_SECRET, `${ts}.${JSON.stringify(row)}`), hex. Free-text messages and files never leave
// D1 and R2; staff read them in /admin/submissions. Applications (career, expert) are not sent at all.
import type { Env } from "./types";

export const SHEET_FORMS = ["enquiry", "proposal"] as const;
export const SHEET_COLUMNS = [
  "received_at", "ref", "form", "request_type", "name", "email", "phone", "organisation", "country", "interest",
  "service_id", "audience", "source_page", "utm_source", "utm_medium", "utm_campaign", "lead_id",
] as const;

export function sheetRow(form: string, ref: string, fields: Record<string, string>, now: Date): Record<string, string> {
  const pick = (k: string) => fields[k] ?? "";
  return {
    received_at: now.toISOString(), ref, form, request_type: pick("request_type"), name: pick("name"), email: pick("email"),
    phone: pick("phone"), organisation: pick("organisation"), country: pick("country"),
    interest: pick("service") || pick("topic") || pick("interest"), service_id: pick("service_id"), audience: pick("audience"),
    source_page: pick("source_page"), utm_source: pick("utm_source"), utm_medium: pick("utm_medium"), utm_campaign: pick("utm_campaign"),
    lead_id: pick("lead_id"),
  };
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function sign(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

// Returns true when the sheet accepted the row. Never throws: a failed copy must not lose the stored submission.
export async function sendToSheet(env: Env, form: string, ref: string, fields: Record<string, string>, now: Date, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!env.SHEET_WEBHOOK_URL || !env.SHEET_WEBHOOK_SECRET) return false;
  if (!(SHEET_FORMS as readonly string[]).includes(form)) return false;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.SHEET_WEBHOOK_URL)) return false;
  try {
    const row = sheetRow(form, ref, fields, now);
    const ts = String(now.getTime());
    const sig = await sign(env.SHEET_WEBHOOK_SECRET, `${ts}.${JSON.stringify(row)}`);
    const res = await fetcher(env.SHEET_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ts, sig, row }) });
    return res.ok;
  } catch {
    return false;
  }
}
