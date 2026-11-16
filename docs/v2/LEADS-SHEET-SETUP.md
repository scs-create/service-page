# Leads into the Google Sheet (owner step O6)

Every enquiry and proposal request is stored in the site's database and emailed to the team. This adds a third copy:
a new row on the **leads** tab of the "SCS PostHog Data Warehouse" sheet, so the team sees website leads where it
already works. It costs nothing and uses only the SCS Google Workspace.

What goes to the sheet: date, reference, form, request type, name, email, phone, organisation, country, interest,
service, audience, page, campaign tags and the anonymous lead ID. Messages and uploaded files stay in
`/admin/submissions`. Job and expert applications are never sent.

## 1. Add the script (about 5 minutes, signed in as the SCS Workspace account that owns the sheet)

1. Open the sheet → **Extensions → Apps Script**.
2. Delete what is in `Code.gs`, paste the script below, and click **Save**.
3. Left side → **Project Settings** (the cog) → **Script Properties** → **Add script property**:
   name `SHEET_WEBHOOK_SECRET`, value: a long random phrase you make up (30+ characters). Keep it in KeePassXC.
   Never send it in chat.
4. **Deploy → New deployment** → type **Web app** → Execute as **Me** → Who has access **Anyone** → **Deploy**.
   Approve the permissions Google asks for. Copy the **Web app URL** (it ends in `/exec`).

"Anyone" is needed because the website has no Google account. Rows without the right signature are refused, and the
signature can only be made with the secret.

## 2. Tell the website (Cloudflare → Workers & Pages → scs-website → Settings → Variables and Secrets)

Add two **Secret** values: `SHEET_WEBHOOK_URL` (the Web app URL) and `SHEET_WEBHOOK_SECRET` (the same phrase as in
step 3). Then tell the builder "done O6"; it sends a test enquiry and checks the row arrives.

## The script

```js
const COLUMNS = ["received_at", "ref", "form", "request_type", "name", "email", "phone", "organisation", "country",
  "interest", "service_id", "audience", "source_page", "utm_source", "utm_medium", "utm_campaign", "lead_id"];

function doPost(e) {
  const out = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const { ts, sig, row } = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty("SHEET_WEBHOOK_SECRET");
    if (!secret || !ts || !sig || !row) return out({ ok: false });
    if (Math.abs(Date.now() - Number(ts)) > 10 * 60 * 1000) return out({ ok: false }); // older than 10 minutes
    const bytes = Utilities.computeHmacSha256Signature(ts + "." + JSON.stringify(row), secret);
    const hex = bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
    if (hex !== sig) return out({ ok: false });

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("leads");
    if (sheet.getLastRow() === 0) sheet.appendRow(COLUMNS);
    const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    // A value starting with = + - or @ is stored as text, so nothing typed into a form can run as a formula.
    const safe = (v) => (/^[=+\-@]/.test(String(v || "")) ? "'" + v : String(v || ""));
    sheet.appendRow(header.map((h) => safe(row[h])));
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false });
  }
}
```

If the **leads** tab already has other column names, add the names above as extra columns in row 1; the script fills
only the columns whose names match.
