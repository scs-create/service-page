# Client portal: plan

Written 13 November 2026, before any portal code, on the CEO's instruction. It replaces the phase-two note from v1.
The portal holds client data, so this plan sets out what is held, who can see it, the data protection points and how
long it is kept. The portal is built behind a switch that is **off on the live site**; it runs only on the review
address until the owners switch it on.

## 1. What it is

One portal with a view for each client type. A client signs in and sees only their own organisation's items.

| Client type | What the view leads with |
| --- | --- |
| Founders | Formation and filing status, documents and certificates, compliance calendar, invoices |
| Corporations | Entity records and filings, compliance calendar, documents, invoices |
| Investors | Records reviews and their findings, documents |
| Partners | Quarterly Business Check-Up and Business Growth Report, projects, compliance calendar, documents, invoices |

Four kinds of item, the same for every type: **engagements** (title, status, note), **invoices** (title, status;
no amounts are shown, in line with the rule that fee amounts are never published), **documents and certificates**
(files the client may download) and **compliance dates** (title, due date, status).

Clients cannot change anything. They read, and they download their own documents.

## 2. Data held

| Data | Where | Notes |
| --- | --- | --- |
| Client login: name, email, organisation, client type, active or not | D1 `portal_clients` | Created by staff only; there is no self sign-up |
| Sign-in links | D1 `portal_tokens` | Only a SHA-256 hash of each link is stored; a link works once, for 15 minutes |
| Sessions | D1 `portal_sessions` | Only a hash of the session cookie is stored; a session lasts 12 hours |
| Items (engagements, invoices, documents, dates) | D1 `portal_items` | Titles, statuses, notes and dates entered by staff |
| Document files | Private R2 bucket, under `portal/<client id>/` | Never public; streamed to the signed-in owner only |
| Audit trail | D1 `portal_audit` | Who created or removed a login, who added or removed an item, each sign-in; no document contents |

Not held: passwords (there are none), payment card or bank details, invoice amounts, national ID numbers, and
anything about a client's own customers or staff. Staff must not upload documents containing those unless the
engagement needs the client to have them back.

## 3. Access rules

- **Clients** sign in with an email magic link. The sign-in page gives the same answer whether or not an address is
  registered, so nobody can test which addresses are clients. Sign-in requests are rate limited.
- The session cookie is `HttpOnly`, `Secure` and `SameSite=Strict`. Every request for data checks the session and
  returns only rows whose `client_id` matches it. A document is served only if it belongs to that client.
- **Staff** manage logins and items at `/admin/portal`, behind the same gate as the rest of `/admin` (Cloudflare
  Access once it is set up; the password gate until then). Changes there are accepted only from this site's own
  pages.
- **Who creates and removes logins:** the Admin and staff (CEO, 15 November 2026), which is everyone on the
  `/admin` access list. Each creation and removal is recorded in the audit trail with the member of staff's sign-in
  once Cloudflare Access is on. Removing a login ends that client's sessions at once.
- Portal pages are `noindex`, are left out of the sitemap, and are never cached.
- No analytics events carry portal data. The portal sends nothing to PostHog beyond the ordinary page view, and only
  with the visitor's consent, as on the rest of the site.

## 4. Nigeria Data Protection Act 2023 (NDPA) points

| Point | How the portal meets it |
| --- | --- |
| Lawful basis | Performance of the client's contract with SCS, and SCS's legitimate interest in giving clients their own records. No marketing use |
| Transparency | The Privacy Notice needs a short portal section before the portal goes live (question 3) |
| Data minimisation | Only the fields in §2; no amounts, IDs or third-party data |
| Accuracy | Staff can correct any item; the client can ask through their coordinator |
| Storage limitation | §5 below |
| Security | Hashed links and sessions, single-use links, private file store, per-client checks on every request, audit trail, Cloudflare Access for staff |
| Data subject rights | A client can ask to see, correct or delete their data through privacy@. Deleting a login deletes its items, files, links and sessions |
| Processors | Cloudflare (hosting, database, files) and Resend (the sign-in email). Both are already named in the Privacy Notice for the forms |
| Cross-border transfer | Cloudflare and Resend process data outside Nigeria, as for the forms. The same safeguards and notice wording apply |
| Breach response | The audit trail shows sign-ins and changes. A suspected breach goes to the Founder the same day; the NDPA's 72-hour notification clock applies where the breach is likely to risk people's rights |
| Impact assessment | A short data protection impact assessment is advisable before real client data is loaded (question 4) |

SCS Ltd is not a law firm. Matters handled by SCS Attorneys & Solicitors do not go in this portal.

## 5. Retention

| Data | Kept for |
| --- | --- |
| Sign-in links | 15 minutes; expired links are deleted by the nightly job |
| Sessions | 12 hours; expired sessions are deleted by the nightly job |
| A client's items and files | While the login is active |
| After a login is removed | Items, files, links and sessions are deleted at once. The audit rows keep only the client id and the action |
| Audit trail | 24 months (proposed; question 2) |
| Weekly backup | The weekly backup covers form submissions only. Portal tables are not in it yet (question 5) |

## 6. The switch

- Worker variable `PORTAL_ENABLED`. It is `"false"` in `wrangler.jsonc`. The deploy workflow sets it to `"true"`
  only for review builds (before cutover, or on a branch). With it off, every portal address returns 404, the API
  included.
- The portal page is built only when `NEXT_PUBLIC_ENABLE_PORTAL_PROTOTYPE` is `"true"`, which the same workflow sets
  only for review builds.
- To go live later: an owner decision recorded in `docs/v2/02-DECISIONS.md`, the answers below, then one change to
  the workflow.

## 7. Open questions for the owners

1. Answered: the Admin and staff create and remove logins.
2. Is 24 months right for the audit trail?
3. Approve a portal paragraph for the Privacy Notice. It changes a legal page, so the Founder must word or approve it.
4. Who carries out the impact assessment before real data is loaded?
5. Should portal tables be added to the weekly backup?
6. Should invoices show amounts to the signed-in client? They are private pages, but the default follows the
   no-amounts rule.
