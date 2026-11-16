// Client portal (docs/CLIENT_PORTAL_PLAN.md): the switch, single-use sign-in links, sessions, per-client isolation,
// staff pages. Runs the real migration on an in-memory SQLite database behind a D1-shaped adapter.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { handlePortalAdmin, handlePortalApi, purgePortal, sha256 } from "../worker/portal";
import type { Env } from "../worker/types";

const ORIGIN = "https://review.test";

function makeEnv(enabled = true) {
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync("migrations/0002_portal.sql", "utf8"));
  const files = new Map<string, Uint8Array>();
  const mails: { to: string[]; text: string }[] = [];
  const env = {
    PORTAL_ENABLED: enabled ? "true" : "false",
    RESEND_API_KEY: "test",
    MAIL_FROM: "SCS <contact@send.example>",
    DB: {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          run: async () => db.prepare(sql).run(...(values as never[])),
          all: async () => ({ results: db.prepare(sql).all(...(values as never[])) }),
        }),
      }),
    },
    UPLOADS: {
      put: async (k: string, v: ArrayBuffer | Uint8Array) => void files.set(k, new Uint8Array(v as ArrayBuffer)),
      delete: async (k: string | string[]) => void (Array.isArray(k) ? k : [k]).forEach((x) => files.delete(x)),
      get: async (k: string) => (files.has(k) ? { body: new Response(files.get(k) as unknown as BodyInit).body, httpMetadata: { contentType: "application/pdf" } } : null),
    },
  } as unknown as Env;
  const fetcher = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { to: string[]; text: string };
    mails.push(body);
    return new Response("{}");
  }) as unknown as typeof fetch;
  return { env, db, files, mails, fetcher };
}

const api = (path: string, init: RequestInit & { cookie?: string } = {}) =>
  new Request(`${ORIGIN}/api/portal/${path}`, { ...init, headers: { "Content-Type": "application/json", origin: ORIGIN, ...(init.cookie ? { cookie: init.cookie } : {}) } });
const form = (path: string, fields: Record<string, string | Blob>) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return new Request(`${ORIGIN}/admin/portal/${path}`, { method: "POST", body, headers: { origin: ORIGIN } });
};

async function addClient(t: ReturnType<typeof makeEnv>, email: string, type = "founder") {
  const res = await handlePortalAdmin(form("clients", { organisation: `${email} Ltd`, name: "Ada", email, client_type: type, sample: "1" }), t.env, "/admin/portal/clients", "kelvin@example.com");
  assert.equal(res.status, 303);
  return res.headers.get("location")!.split("/").pop()!;
}
async function signIn(t: ReturnType<typeof makeEnv>, email: string, now?: () => Date) {
  await handlePortalApi(api("login", { method: "POST", body: JSON.stringify({ email }) }), t.env, "/api/portal/login", { fetcher: t.fetcher, now });
  const token = t.mails.at(-1)!.text.match(/token=([a-f0-9]{64})/)![1];
  const res = await handlePortalApi(api("session", { method: "POST", body: JSON.stringify({ token }) }), t.env, "/api/portal/session", { now });
  return { token, res, cookie: (res.headers.get("set-cookie") ?? "").split(";")[0] };
}

test("portal: switched off, every address answers 404", async () => {
  const t = makeEnv(false);
  assert.equal((await handlePortalApi(api("me"), t.env, "/api/portal/me")).status, 404);
  assert.equal((await handlePortalApi(api("login", { method: "POST", body: "{}" }), t.env, "/api/portal/login")).status, 404);
  assert.equal((await handlePortalAdmin(new Request(`${ORIGIN}/admin/portal`), t.env, "/admin/portal")).status, 404);
});

test("portal: the sign-in answer is the same for any address; only a registered one gets a link, stored as a hash", async () => {
  const t = makeEnv();
  await addClient(t, "ada@example.com");
  const unknown = await handlePortalApi(api("login", { method: "POST", body: JSON.stringify({ email: "nobody@example.com" }) }), t.env, "/api/portal/login", { fetcher: t.fetcher });
  const known = await handlePortalApi(api("login", { method: "POST", body: JSON.stringify({ email: " ADA@example.com " }) }), t.env, "/api/portal/login", { fetcher: t.fetcher });
  assert.deepEqual(await unknown.json(), await known.json());
  assert.equal(t.mails.length, 1);
  const token = t.mails[0].text.match(/token=([a-f0-9]{64})/)![1];
  const stored = t.db.prepare("SELECT token_hash FROM portal_tokens").all() as { token_hash: string }[];
  assert.deepEqual(stored.map((r) => r.token_hash), [await sha256(token)]);
});

test("portal: a link works once and expires; the session cookie is HttpOnly, Secure and SameSite=Strict", async () => {
  const t = makeEnv();
  await addClient(t, "ada@example.com");
  const { token, res } = await signIn(t, "ada@example.com");
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie")!;
  for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(cookie.includes(flag), flag);
  assert.equal((await handlePortalApi(api("session", { method: "POST", body: JSON.stringify({ token }) }), t.env, "/api/portal/session")).status, 400); // reuse

  await handlePortalApi(api("login", { method: "POST", body: JSON.stringify({ email: "ada@example.com" }) }), t.env, "/api/portal/login", { fetcher: t.fetcher });
  const late = t.mails.at(-1)!.text.match(/token=([a-f0-9]{64})/)![1];
  const in16 = () => new Date(Date.now() + 16 * 60000);
  assert.equal((await handlePortalApi(api("session", { method: "POST", body: JSON.stringify({ token: late }) }), t.env, "/api/portal/session", { now: in16 })).status, 400);
  assert.equal((await handlePortalApi(new Request(`${ORIGIN}/api/portal/login`, { method: "POST", body: "{}", headers: { origin: "https://evil.example" } }), t.env, "/api/portal/login")).status, 403);
});

test("portal: a client sees only their own items and files; sessions end after 12 hours and on sign-out", async () => {
  const t = makeEnv();
  const ada = await addClient(t, "ada@example.com", "partner");
  const ben = await addClient(t, "ben@example.com", "investor");
  const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])], "c.pdf", { type: "application/pdf" });
  assert.equal((await handlePortalAdmin(form(`${ben}/items`, { kind: "document", title: "Ben's certificate", file: pdf }), t.env, `/admin/portal/${ben}/items`)).status, 303);
  const bensFile = (t.db.prepare("SELECT id FROM portal_items WHERE file_key IS NOT NULL").get() as { id: string }).id;
  const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03])], "c.pdf", { type: "application/pdf" });
  assert.equal((await handlePortalAdmin(form(`${ben}/items`, { kind: "document", title: "x", file: exe }), t.env, `/admin/portal/${ben}/items`)).status, 400);

  const { cookie } = await signIn(t, "ada@example.com");
  const me = (await (await handlePortalApi(api("me", { cookie }), t.env, "/api/portal/me")).json()) as { client: { type: string }; items: { title: string }[] };
  assert.equal(me.client.type, "partner");
  assert.equal(me.items.length, 4);
  assert.ok(!JSON.stringify(me).includes("Ben"));
  assert.equal((await handlePortalApi(api(`file?id=${bensFile}`, { cookie }), t.env, "/api/portal/file")).status, 404); // not hers
  assert.equal((await handlePortalApi(api("me"), t.env, "/api/portal/me")).status, 401);
  assert.equal((await handlePortalApi(api("me", { cookie: "scs_portal=" + "0".repeat(64) }), t.env, "/api/portal/me")).status, 401);

  const bens = await signIn(t, "ben@example.com");
  assert.equal((await handlePortalApi(api(`file?id=${bensFile}`, { cookie: bens.cookie }), t.env, "/api/portal/file")).status, 200);

  const in13h = () => new Date(Date.now() + 13 * 3600000);
  assert.equal((await handlePortalApi(api("me", { cookie }), t.env, "/api/portal/me", { now: in13h })).status, 401);
  await handlePortalApi(api("logout", { method: "POST", cookie: bens.cookie }), t.env, "/api/portal/logout");
  assert.equal((await handlePortalApi(api("me", { cookie: bens.cookie }), t.env, "/api/portal/me")).status, 401);
  void ada;
});

test("portal: removing a login deletes its items, files, links and sessions at once; staff changes are audited and same-site only", async () => {
  const t = makeEnv();
  const ada = await addClient(t, "ada@example.com");
  const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "c.pdf");
  await handlePortalAdmin(form(`${ada}/items`, { kind: "document", title: "Certificate", file: pdf }), t.env, `/admin/portal/${ada}/items`);
  const { cookie } = await signIn(t, "ada@example.com");
  assert.equal(t.files.size, 1);

  const cross = new Request(`${ORIGIN}/admin/portal/${ada}/remove`, { method: "POST", headers: { origin: "https://evil.example" } });
  assert.equal((await handlePortalAdmin(cross, t.env, `/admin/portal/${ada}/remove`)).status, 403);
  assert.equal((await handlePortalAdmin(form(`${ada}/remove`, {}), t.env, `/admin/portal/${ada}/remove`, "kelvin@example.com")).status, 303);
  for (const table of ["portal_clients", "portal_items", "portal_tokens", "portal_sessions"]) {
    assert.equal((t.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n, 0, table);
  }
  assert.equal(t.files.size, 0);
  assert.equal((await handlePortalApi(api("me", { cookie }), t.env, "/api/portal/me")).status, 401);
  const actions = (t.db.prepare("SELECT action, actor FROM portal_audit ORDER BY at").all() as { action: string; actor: string }[]).map((a) => a.action);
  for (const a of ["client_created", "item_added", "signed_in", "client_removed"]) assert.ok(actions.includes(a), a);

  const list = await (await handlePortalAdmin(new Request(`${ORIGIN}/admin/portal`), t.env, "/admin/portal")).text();
  assert.match(list, /No logins yet/);
  await purgePortal(t.env, new Date(Date.now() + 800 * 86400000));
  assert.equal((t.db.prepare("SELECT COUNT(*) AS n FROM portal_audit").get() as { n: number }).n, 0); // audit kept 24 months
});

test("portal: the switch is off in wrangler.jsonc and on only for review deploys; staff pages escape what they show", async () => {
  assert.match(fs.readFileSync("wrangler.jsonc", "utf8"), /"PORTAL_ENABLED": "false"/);
  assert.match(fs.readFileSync(".github/workflows/deploy.yml", "utf8"), /"\$NEXT_PUBLIC_SITE_ENV" != "production" \] && portal="--var PORTAL_ENABLED:true"/);
  // GitHub expressions treat '' as false, so "cond && '' || 'true'" would always give 'true'.
  assert.match(fs.readFileSync(".github/workflows/deploy.yml", "utf8"), /NEXT_PUBLIC_ENABLE_PORTAL_PROTOTYPE: \$\{\{ vars\.SITE_LIVE != 'true' && 'true' \|\| '' \}\}/);
  const t = makeEnv();
  const res = await handlePortalAdmin(form("clients", { organisation: "<script>alert(1)</script>", name: "A", email: "x@example.com", client_type: "founder" }), t.env, "/admin/portal/clients");
  const html = await (await handlePortalAdmin(new Request(`${ORIGIN}${res.headers.get("location")}`), t.env, res.headers.get("location")!)).text();
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});
