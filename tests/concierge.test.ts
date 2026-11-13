// SCS Concierge (worker/concierge.ts): off without a key, handovers decided before any model call, the monthly limit,
// site content only, and nothing a visitor types stored. The model call is injected, so no test spends money.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { costMicroUsd, handleConcierge, handoverReason } from "../worker/concierge";
import type { Env } from "../worker/types";

const ORIGIN = "https://review.test";

function makeEnv(extra: Partial<Env> = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync("migrations/0003_concierge.sql", "utf8"));
  const env = {
    ANTHROPIC_API_KEY: "test-key",
    BOOKING_URL: "https://cal.com/example/30min",
    DB: {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          run: async () => db.prepare(sql).run(...(values as never[])),
          all: async () => ({ results: db.prepare(sql).all(...(values as never[])) }),
        }),
      }),
    },
    ...extra,
  } as unknown as Env;
  return { env, db };
}
const ask = (text: string, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/concierge`, { method: "POST", headers: { "Content-Type": "application/json", origin }, body: JSON.stringify({ messages: [{ role: "user", content: text }] }) });
const usage = { input_tokens: 200, output_tokens: 100, cache_read_input_tokens: 10000, cache_creation_input_tokens: 0 };
type Reply = { reply: string; handover?: { whatsapp: string; booking: string }; limit?: boolean };

test("concierge: off until the API key is set; the status address tells the widget", async () => {
  const off = makeEnv({ ANTHROPIC_API_KEY: undefined });
  assert.deepEqual(await (await handleConcierge(new Request(`${ORIGIN}/api/concierge/status`), off.env, "/api/concierge/status")).json(), { enabled: false });
  assert.equal((await handleConcierge(ask("hello"), off.env, "/api/concierge")).status, 503);
  const on = makeEnv();
  assert.deepEqual(await (await handleConcierge(new Request(`${ORIGIN}/api/concierge/status`), on.env, "/api/concierge/status")).json(), { enabled: true });
  assert.equal((await handleConcierge(ask("hello", "https://evil.example"), on.env, "/api/concierge")).status, 403);
});

test("concierge: a person, fees or legal advice is handed over without calling the model", async () => {
  const t = makeEnv();
  let calls = 0;
  const call = async () => (calls++, { text: "x", refused: false, usage });
  for (const [q, reason] of [
    ["Can I speak to a human please?", "person"],
    ["How much does company formation cost?", "fees"],
    ["What are your fees?", "fees"],
    ["Can my landlord sue me? I need legal advice", "legal"],
  ] as const) {
    assert.equal(handoverReason(q), reason, q);
    const body = (await (await handleConcierge(ask(q), t.env, "/api/concierge", { call, context: async () => "" })).json()) as Reply;
    assert.match(body.handover!.whatsapp, /^https:\/\/wa\.me\//);
    assert.equal(body.handover!.booking, "https://cal.com/example/30min");
  }
  assert.equal(calls, 0);
  assert.equal(handoverReason("Do you help with staff handbooks and annual returns?"), null);
  const legal = (await (await handleConcierge(ask("is it legal to do this"), t.env, "/api/concierge", { call })).json()) as Reply;
  assert.match(legal.reply, /not a law firm and does not give legal advice/);
});

test("concierge: answers from the site content only, counts the cost, and stores nothing the visitor typed", async () => {
  const t = makeEnv({ CONCIERGE_MODEL: "claude-haiku-5-5" });
  let seen: { model: string; system: string; messages: { content: string }[] } | undefined;
  const call = async (args: { model: string; system: string; messages: { role: "user" | "assistant"; content: string }[] }) => ((seen = args), { text: "See /services/customer-care.", refused: false, usage });
  const body = (await (await handleConcierge(ask("Do you offer customer care? My secret word is PINEAPPLE"), t.env, "/api/concierge", { call, context: async () => "SITE-CONTENT-MARKER" })).json()) as Reply;
  assert.equal(body.reply, "See /services/customer-care.");
  assert.equal(body.handover, undefined);
  assert.equal(seen!.model, "claude-haiku-5-5");
  for (const rule of ["SITE-CONTENT-MARKER", "Answer only from the site content", "Never give legal advice", "Never state or estimate a fee"]) assert.ok(seen!.system.includes(rule), rule);
  const rows = t.db.prepare("SELECT * FROM concierge_usage").all() as { month: string; cost_microusd: number; requests: number }[];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].requests, 1);
  assert.equal(rows[0].cost_microusd, costMicroUsd("claude-haiku-5-5", usage));
  assert.ok(!JSON.stringify(rows).includes("PINEAPPLE"));
  // Opus 5.5: 200 input + 10,000 cached at a tenth + 100 output = (200 + 1000) x $4 + 100 x $20 per million
  assert.equal(costMicroUsd("claude-opus-5-5", usage), 1200 * 4 + 100 * 20);
});

test("concierge: at the monthly limit it stops and offers WhatsApp and booking; a new month starts again", async () => {
  const t = makeEnv({ CONCIERGE_MONTHLY_LIMIT_USD: "10" });
  t.db.prepare("INSERT INTO concierge_usage (month, cost_microusd, requests) VALUES ('2026-11', 10000000, 900)").run();
  let calls = 0;
  const call = async () => (calls++, { text: "An answer.", refused: false, usage });
  const november = () => new Date("2026-11-20T10:00:00Z");
  const stopped = (await (await handleConcierge(ask("What is the Partnership?"), t.env, "/api/concierge", { call, now: november, context: async () => "" })).json()) as Reply;
  assert.equal(stopped.limit, true);
  assert.ok(stopped.handover);
  assert.equal(calls, 0);
  const december = () => new Date("2026-12-01T10:00:00Z");
  const again = (await (await handleConcierge(ask("What is the Partnership?"), t.env, "/api/concierge", { call, now: december, context: async () => "" })).json()) as Reply;
  assert.equal(again.reply, "An answer.");
  assert.equal(calls, 1);
});

test("concierge: a refusal, an empty answer, a legal-sounding answer or an API failure all end in a handover", async () => {
  const t = makeEnv();
  const run = async (call: () => Promise<{ text: string; refused: boolean; usage: typeof usage }>) =>
    (await (await handleConcierge(ask("Tell me about annual returns"), t.env, "/api/concierge", { call, context: async () => "" })).json()) as Reply;
  assert.ok((await run(async () => ({ text: "", refused: true, usage }))).handover);
  assert.ok((await run(async () => ({ text: "You should consult a lawyer about your liability.", refused: false, usage }))).handover);
  assert.ok((await run(async () => { throw new Error("network"); })).handover);
  const tooLong = new Request(`${ORIGIN}/api/concierge`, { method: "POST", body: JSON.stringify({ messages: [{ role: "assistant", content: "only an assistant turn" }] }) });
  assert.equal((await handleConcierge(tooLong, t.env, "/api/concierge")).status, 400);
});
