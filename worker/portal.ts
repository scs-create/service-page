// Client portal (docs/CLIENT_PORTAL_PLAN.md). Everything here answers 404 unless PORTAL_ENABLED is "true", which the
// deploy workflow sets only for review builds.
//
//   POST /api/portal/login    { email }  → always the same answer; a registered address gets a single-use link by email
//   POST /api/portal/session  { token }  → exchanges the link for a session cookie (HttpOnly, Secure, SameSite=Strict)
//   GET  /api/portal/me                  → the signed-in client's own details and items
//   GET  /api/portal/file?id=            → one of the signed-in client's own documents
//   POST /api/portal/logout
//   /admin/portal…                       → staff: logins and items (behind the /admin gate; called from worker/index.ts)
//
// Links and sessions are stored only as SHA-256 hashes. Every data query is filtered by the session's client id.
import { sendMail } from "./email";
import type { Env } from "./types";

export const CLIENT_TYPES = ["founder", "corporation", "investor", "partner"] as const;
export const ITEM_KINDS = ["engagement", "invoice", "document", "deadline"] as const;
const TOKEN_MINUTES = 15;
const SESSION_HOURS = 12;
const COOKIE = "scs_portal";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const GENERIC = "If that address is registered, a sign-in link is on its way. It works once, for 15 minutes.";

type Client = { id: string; email: string; name: string; organisation: string; client_type: string };
type Deps = { now?: () => Date; fetcher?: typeof fetch };

export const portalEnabled = (env: Env) => env.PORTAL_ENABLED === "true";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const sameOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
};
const cookieValue = (request: Request) => (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`))?.[1];
const setCookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

async function audit(env: Env, at: Date, actor: string, action: string, clientId: string | null) {
  await env.DB!.prepare("INSERT INTO portal_audit (id, at, actor, action, client_id) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), at.toISOString(), actor, action, clientId).run();
}

async function sessionClient(request: Request, env: Env, now: Date): Promise<Client | null> {
  const value = cookieValue(request);
  if (!value) return null;
  const { results } = await env.DB!.prepare(
    "SELECT c.id, c.email, c.name, c.organisation, c.client_type FROM portal_sessions s JOIN portal_clients c ON c.id = s.client_id WHERE s.session_hash = ? AND s.expires_at > ?"
  ).bind(await sha256(value), now.toISOString()).all<Client>();
  return results[0] ?? null;
}

// ---------- client API ----------
export async function handlePortalApi(request: Request, env: Env, pathname: string, deps: Deps = {}): Promise<Response> {
  if (!portalEnabled(env) || !env.DB) return json(404, { ok: false, error: "not_found" });
  const now = (deps.now ?? (() => new Date()))();
  const action = pathname.replace(/^\/api\/portal\/?/, "");
  const post = request.method === "POST";
  if (post && !sameOrigin(request)) return json(403, { ok: false, error: "forbidden" });

  if (action === "login" && post) {
    const ip = request.headers.get("cf-connecting-ip") ?? "";
    if (env.RATE_LIMITER && !(await env.RATE_LIMITER.limit({ key: `${ip}:portal` })).success) {
      return json(429, { ok: false, message: "Too many attempts. Please wait a minute and try again." });
    }
    const body = (await request.json().catch(() => ({}))) as { email?: unknown };
    const email = String(body.email ?? "").trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254) {
      const { results } = await env.DB.prepare("SELECT id, name FROM portal_clients WHERE email = ?").bind(email).all<{ id: string; name: string }>();
      const client = results[0];
      if (client) {
        const token = randomToken();
        await env.DB.prepare("INSERT INTO portal_tokens (token_hash, client_id, expires_at) VALUES (?, ?, ?)")
          .bind(await sha256(token), client.id, new Date(now.getTime() + TOKEN_MINUTES * 60000).toISOString()).run();
        const link = `${new URL(request.url).origin}/portal?token=${token}`;
        await sendMail(env, {
          to: [email],
          subject: "Your sign-in link for the SCS client portal",
          text: `Hello ${client.name},\n\nUse this link to sign in to the SCS client portal. It works once and expires in ${TOKEN_MINUTES} minutes.\n\n${link}\n\nIf you did not ask for it, you can ignore this email.\n\nStephen Corporate Services - SCS Ltd`,
          html: `<p>Hello ${client.name.replace(/[&<>"']/g, "")},</p><p>Use this link to sign in to the SCS client portal. It works once and expires in ${TOKEN_MINUTES} minutes.</p><p><a href="${link}">Sign in to the client portal</a></p><p>If you did not ask for it, you can ignore this email.</p><p>Stephen Corporate Services - SCS Ltd</p>`,
          replyTo: env.MAIL_REPLY_TO,
          idempotencyKey: `portal-${(await sha256(token)).slice(0, 32)}`,
        }, deps.fetcher);
      }
    }
    return json(200, { ok: true, message: GENERIC }); // the same answer for every address
  }

  if (action === "session" && post) {
    const body = (await request.json().catch(() => ({}))) as { token?: unknown };
    const token = String(body.token ?? "");
    if (!/^[a-f0-9]{64}$/.test(token)) return json(400, { ok: false, message: "This sign-in link is not valid. Ask for a new one." });
    const hash = await sha256(token);
    const { results } = await env.DB.prepare("SELECT client_id FROM portal_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?").bind(hash, now.toISOString()).all<{ client_id: string }>();
    if (!results[0]) return json(400, { ok: false, message: "This sign-in link has expired or was already used. Ask for a new one." });
    await env.DB.prepare("UPDATE portal_tokens SET used_at = ? WHERE token_hash = ?").bind(now.toISOString(), hash).run();
    const session = randomToken();
    await env.DB.prepare("INSERT INTO portal_sessions (session_hash, client_id, expires_at) VALUES (?, ?, ?)")
      .bind(await sha256(session), results[0].client_id, new Date(now.getTime() + SESSION_HOURS * 3600000).toISOString()).run();
    await audit(env, now, "client", "signed_in", results[0].client_id);
    return json(200, { ok: true }, { "Set-Cookie": setCookie(session, SESSION_HOURS * 3600) });
  }

  if (action === "logout" && post) {
    const value = cookieValue(request);
    if (value) await env.DB.prepare("DELETE FROM portal_sessions WHERE session_hash = ?").bind(await sha256(value)).run();
    return json(200, { ok: true }, { "Set-Cookie": setCookie("", 0) });
  }

  const client = await sessionClient(request, env, now);
  if (!client) return json(401, { ok: false, error: "signed_out" });

  if (action === "me" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, kind, title, status, note, due_date, file_key IS NOT NULL AS has_file, updated_at FROM portal_items WHERE client_id = ? ORDER BY kind, due_date, updated_at DESC").bind(client.id).all();
    return json(200, { ok: true, client: { name: client.name, organisation: client.organisation, type: client.client_type }, items: results });
  }

  if (action === "file" && request.method === "GET") {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const { results } = await env.DB.prepare("SELECT title, file_key FROM portal_items WHERE id = ? AND client_id = ? AND file_key IS NOT NULL").bind(id, client.id).all<{ title: string; file_key: string }>();
    const obj = results[0] && env.UPLOADS ? await env.UPLOADS.get(results[0].file_key) : null;
    if (!obj) return json(404, { ok: false, error: "not_found" });
    return new Response(obj.body, {
      headers: { "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream", "Content-Disposition": `attachment; filename="${results[0].file_key.split("/").pop()}"`, "Cache-Control": "no-store" },
    });
  }
  return json(404, { ok: false, error: "not_found" });
}

// Nightly: expired links and sessions, and audit rows older than 24 months.
export async function purgePortal(env: Env, now = new Date()): Promise<void> {
  if (!env.DB || !portalEnabled(env)) return;
  const iso = now.toISOString();
  await env.DB.prepare("DELETE FROM portal_tokens WHERE expires_at < ?").bind(iso).run();
  await env.DB.prepare("DELETE FROM portal_sessions WHERE expires_at < ?").bind(iso).run();
  await env.DB.prepare("DELETE FROM portal_audit WHERE at < ?").bind(new Date(now.getTime() - 730 * 86400000).toISOString()).run();
}

// ---------- staff pages (/admin/portal) ----------
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const STYLE = `body{font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0b1730;margin:0;background:#f1f5fc}header,main{max-width:1100px;margin:0 auto;padding:16px 24px}header{border-bottom:4px solid #f9b91a;background:#fff;max-width:none}h1{font-size:20px;margin:0}h2{font-size:17px;margin:28px 0 10px}a{color:#0340a9}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d6e0f2}th,td{text-align:left;padding:8px 12px;border-top:1px solid #d6e0f2;vertical-align:top}th{background:#011550;color:#fff;font-weight:600}form.card{background:#fff;border:1px solid #d6e0f2;padding:16px;display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));align-items:end}label{display:block;font-size:13px;font-weight:600}input,select{width:100%;box-sizing:border-box;min-height:38px;padding:6px 8px;border:1px solid #8a9bbb;border-radius:4px;font:inherit}button{min-height:38px;padding:6px 14px;border:0;border-radius:4px;background:#0340a9;color:#fff;font:inherit;font-weight:600;cursor:pointer}button.danger{background:#b3261e}.muted{color:#475a7d}`;
function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · SCS client portal</title><style>${STYLE}</style></head><body><header><h1>SCS client portal: staff</h1></header><main>${body}</main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}
const back = (to = "/admin/portal") => new Response(null, { status: 303, headers: { Location: to } });
const options = (list: readonly string[], selected = "") => list.map((v) => `<option value="${v}"${v === selected ? " selected" : ""}>${v}</option>`).join("");

const SAMPLE: [string, string, string, string, string | null][] = [
  ["engagement", "Sample: annual return filing", "In progress", "Sample item, for the review only.", null],
  ["engagement", "Sample: Quarterly Business Check-Up", "Scheduled", "Sample item, for the review only.", null],
  ["invoice", "Sample: invoice for the first quarter", "Sent", "Sample item, for the review only.", null],
  ["deadline", "Sample: annual return due", "Upcoming", "Sample item, for the review only.", "2027-06-30"],
];

async function removeClient(env: Env, id: string) {
  const { results } = await env.DB!.prepare("SELECT file_key FROM portal_items WHERE client_id = ? AND file_key IS NOT NULL").bind(id).all<{ file_key: string }>();
  if (results.length) await env.UPLOADS?.delete(results.map((r) => r.file_key));
  for (const t of ["portal_items", "portal_tokens", "portal_sessions"]) await env.DB!.prepare(`DELETE FROM ${t} WHERE client_id = ?`).bind(id).run();
  await env.DB!.prepare("DELETE FROM portal_clients WHERE id = ?").bind(id).run();
}

// Called only after the admin gate (Access or password) has passed. `actor` is the staff identity from that gate.
export async function handlePortalAdmin(request: Request, env: Env, pathname: string, actor = "staff", deps: Deps = {}): Promise<Response> {
  if (!portalEnabled(env)) return page("Not found", "<p>The client portal is switched off.</p>", 404);
  if (!env.DB) return page("Unavailable", "<p>The database is not configured yet.</p>", 503);
  const now = (deps.now ?? (() => new Date()))();
  const rest = pathname.replace(/^\/admin\/portal\/?/, "");
  const post = request.method === "POST";
  if (post && !sameOrigin(request)) return page("Refused", "<p>That request came from another site.</p>", 403);

  if (rest === "" && !post) {
    const { results } = await env.DB.prepare("SELECT id, name, email, organisation, client_type, created_at FROM portal_clients ORDER BY organisation").bind().all<Client & { created_at: string }>();
    const rows = results.map((c) => `<tr><td><a href="/admin/portal/${esc(c.id)}">${esc(c.organisation)}</a></td><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.client_type)}</td></tr>`).join("");
    return page("Logins", `<p class="muted">Clients sign in at <a href="/portal">/portal</a> with a link sent to the email below. Enter only what docs/CLIENT_PORTAL_PLAN.md allows.</p>
<h2>Logins (${results.length})</h2><table><tr><th>Organisation</th><th>Contact</th><th>Email</th><th>Type</th></tr>${rows || '<tr><td colspan="4">No logins yet.</td></tr>'}</table>
<h2>Create a login</h2><form class="card" method="post" action="/admin/portal/clients">
<div><label for="o">Organisation</label><input id="o" name="organisation" required maxlength="200"></div>
<div><label for="n">Contact name</label><input id="n" name="name" required maxlength="200"></div>
<div><label for="e">Email</label><input id="e" name="email" type="email" required maxlength="254"></div>
<div><label for="t">Client type</label><select id="t" name="client_type">${options(CLIENT_TYPES)}</select></div>
<div><label><input type="checkbox" name="sample" value="1" style="width:auto;min-height:0"> Add sample items (for a review login)</label></div>
<div><button>Create login</button></div></form>`);
  }

  if (rest === "clients" && post) {
    const f = await request.formData();
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const email = get("email").toLowerCase();
    if (!get("organisation") || !get("name") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !(CLIENT_TYPES as readonly string[]).includes(get("client_type"))) {
      return page("Invalid", '<p>Please fill every field with a valid email and type. <a href="/admin/portal">Back</a></p>', 400);
    }
    const existing = await env.DB.prepare("SELECT id FROM portal_clients WHERE email = ?").bind(email).all();
    if (existing.results.length) return page("Already exists", '<p>A login with that email already exists. <a href="/admin/portal">Back</a></p>', 409);
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO portal_clients (id, email, name, organisation, client_type, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, email, get("name").slice(0, 200), get("organisation").slice(0, 200), get("client_type"), now.toISOString(), actor).run();
    if (f.get("sample")) {
      for (const [kind, title, status, note, due] of SAMPLE) {
        await env.DB.prepare("INSERT INTO portal_items (id, client_id, kind, title, status, note, due_date, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), id, kind, title, status, note, due, now.toISOString()).run();
      }
    }
    await audit(env, now, actor, "client_created", id);
    return back(`/admin/portal/${id}`);
  }

  const m = rest.match(/^([a-f0-9-]{36})(?:\/(remove|items|items\/([a-f0-9-]{36})\/remove))?$/);
  if (!m) return page("Not found", "<p>Not found.</p>", 404);
  const id = m[1];
  const { results: found } = await env.DB.prepare("SELECT id, name, email, organisation, client_type FROM portal_clients WHERE id = ?").bind(id).all<Client>();
  const client = found[0];
  if (!client) return page("Not found", '<p>No such login. <a href="/admin/portal">Back</a></p>', 404);

  if (!m[2] && !post) {
    const { results: items } = await env.DB.prepare("SELECT id, kind, title, status, note, due_date, file_key FROM portal_items WHERE client_id = ? ORDER BY kind, updated_at DESC").bind(id).all<Record<string, string | null>>();
    const rows = items.map((i) => `<tr><td>${esc(i.kind)}</td><td>${esc(i.title)}${i.file_key ? " (file)" : ""}</td><td>${esc(i.status)}</td><td>${esc(i.due_date)}</td><td>${esc(i.note)}</td><td><form method="post" action="/admin/portal/${id}/items/${esc(i.id)}/remove"><button class="danger">Remove</button></form></td></tr>`).join("");
    return page(client.organisation, `<p><a href="/admin/portal">← All logins</a></p><h2>${esc(client.organisation)}</h2><p>${esc(client.name)} · ${esc(client.email)} · ${esc(client.client_type)}</p>
<table><tr><th>Kind</th><th>Title</th><th>Status</th><th>Due</th><th>Note</th><th></th></tr>${rows || '<tr><td colspan="6">No items yet.</td></tr>'}</table>
<h2>Add an item</h2><form class="card" method="post" action="/admin/portal/${id}/items" enctype="multipart/form-data">
<div><label for="k">Kind</label><select id="k" name="kind">${options(ITEM_KINDS)}</select></div>
<div><label for="ti">Title</label><input id="ti" name="title" required maxlength="200"></div>
<div><label for="s">Status</label><input id="s" name="status" maxlength="60"></div>
<div><label for="d">Due date (compliance dates)</label><input id="d" name="due_date" type="date"></div>
<div><label for="no">Note</label><input id="no" name="note" maxlength="500"></div>
<div><label for="f">File (documents; PDF, up to 10 MB)</label><input id="f" name="file" type="file" accept="application/pdf"></div>
<div><button>Add item</button></div></form>
<h2>Remove this login</h2><form method="post" action="/admin/portal/${id}/remove"><p class="muted">Deletes the login, its items and files, and signs the client out at once.</p><button class="danger">Remove login and all its data</button></form>`);
  }

  if (m[2] === "remove" && post) {
    await removeClient(env, id);
    await audit(env, now, actor, "client_removed", id);
    return back();
  }

  if (m[2] === "items" && post) {
    const f = await request.formData();
    const get = (k: string) => String(f.get(k) ?? "").trim();
    if (!(ITEM_KINDS as readonly string[]).includes(get("kind")) || !get("title")) return page("Invalid", `<p>Choose a kind and give a title. <a href="/admin/portal/${id}">Back</a></p>`, 400);
    const due = /^\d{4}-\d{2}-\d{2}$/.test(get("due_date")) ? get("due_date") : null;
    let fileKey: string | null = null;
    const file = f.get("file");
    if (file && typeof file !== "string" && (file as File).size > 0) {
      const upload = file as File;
      const head = new Uint8Array(await upload.slice(0, 5).arrayBuffer());
      const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
      if (!env.UPLOADS || !isPdf || upload.size > MAX_FILE_BYTES) return page("Invalid file", `<p>Upload a PDF of 10 MB or less. <a href="/admin/portal/${id}">Back</a></p>`, 400);
      fileKey = `portal/${id}/${crypto.randomUUID()}.pdf`;
      await env.UPLOADS.put(fileKey, await upload.arrayBuffer(), { httpMetadata: { contentType: "application/pdf" } });
    }
    await env.DB.prepare("INSERT INTO portal_items (id, client_id, kind, title, status, note, due_date, file_key, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), id, get("kind"), get("title").slice(0, 200), get("status").slice(0, 60) || null, get("note").slice(0, 500) || null, due, fileKey, now.toISOString()).run();
    await audit(env, now, actor, "item_added", id);
    return back(`/admin/portal/${id}`);
  }

  if (m[3] && post) {
    const { results } = await env.DB.prepare("SELECT file_key FROM portal_items WHERE id = ? AND client_id = ?").bind(m[3], id).all<{ file_key: string | null }>();
    if (results[0]?.file_key) await env.UPLOADS?.delete(results[0].file_key);
    await env.DB.prepare("DELETE FROM portal_items WHERE id = ? AND client_id = ?").bind(m[3], id).run();
    await audit(env, now, actor, "item_removed", id);
    return back(`/admin/portal/${id}`);
  }
  return new Response(null, { status: 405 });
}
