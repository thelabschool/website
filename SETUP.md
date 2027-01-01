# The Lab School website: Google Sheets backend (Apps Script)

Your sheet: https://docs.google.com/spreadsheets/d/1OMYkBD1cX4h_r27rdE0dbQBkxDZyAmabdEXiyt82JqE/edit

Use a school Google account (for example admin@thelabschool.pk) for all the steps below.
All website emails are sent **from noreply@thelabschool.pk** (set in `CONFIG.FROM_EMAIL`).

## 0. Let the script send from noreply@thelabschool.pk (once, 5 minutes)
The noreply@ app password goes **only** into Gmail settings below. Never put it in Code.gs or GitHub (this repository is public).
1. Sign in to Gmail with the account that owns the Apps Script (the one you deploy with, e.g. admin@thelabschool.pk).
2. **Settings (gear) > See all settings > Accounts > Send mail as > Add another email address.**
3. Name: `The Lab School`. Email: `noreply@thelabschool.pk`. Untick **Treat as an alias**. Next.
4. SMTP server: `smtp.gmail.com`, Port: `587`, Username: `noreply@thelabschool.pk`, Password: the noreply@ **app password** (16 letters, no spaces). Secured connection using **TLS**. Add account.
5. Gmail emails a confirmation code to noreply@thelabschool.pk. Open that mailbox, click the link (or paste the code). Done.
6. In Apps Script, pick **testEmail** and click **Run** (allow the new Gmail permission). The log must say `OK: noreply@thelabschool.pk is a Send-mail-as alias`, and a test email arrives from noreply@.

If this step is skipped, the script still works: on Google Workspace it falls back to Google's own no-reply sender, and writes an
`email-from-missing` line in the Admin Log tab.

## 1. Paste the backend code (5 minutes)
1. Open the sheet, then **Extensions > Apps Script**.
2. Delete everything in `Code.gs` and paste the whole of `Code.gs` from this folder. Click **Save**.
3. At the top, check `CONFIG` (admin email, which inbox gets which form). Change only if needed.

## 2. Run setup once
1. In the function dropdown pick **setup** and click **Run**.
2. Google asks for permission (Sheets, Drive, Gmail). Click **Review permissions > Allow**.
   If you see "Google hasn't verified this app", click **Advanced > Go to project (unsafe)**. This is normal for your own script.
3. setup creates these tabs: Admission Queries, Feedback & Proposals, Job Applications, Site Content, Content History, Admin Log,
   and a Drive folder "The Lab School Website Uploads" (Birth certificates, CVs, Site photos).

## 3. Admin password
setup() already set the starting password from `CONFIG.INITIAL_ADMIN_PASSWORD`. After your first login, change it on the website
(Change password page), then blank that line in Code.gs. To reset a forgotten password, use `setAdminPassword()`.

## 4. Publish the backend as a Web app
1. **Deploy > New deployment**, gear icon **> Web app**.
2. Execute as: **Me**. Who has access: **Anyone**. Click **Deploy**.
3. Copy the **Web app URL** (it ends with `/exec`).

## 5. Connect the website
1. Open `site/index.html`, search for `PASTE_YOUR_WEB_APP_URL_HERE` and replace it with your URL.
2. Upload the whole `site` folder (your Netlify site: www-thelabschool-pk.netlify.app) (index.html + img) to any hosting: Hostinger, cPanel, Netlify, Vercel, GitHub Pages, etc.
   No server, database or Node.js is needed. Everything runs through Google.

## 6. Test
- Send an Admission Query with a birth certificate: a row appears in "Admission Queries", the file in Drive,
  admissions@ gets an email with the attachment, and the parent gets a thank-you email with a reference number.
- Send a careers application with a CV: row in "Job Applications", email to careers@ with the CV.
- Admin: tap the Cambridge badge in the footer 6 times, sign in as admin@thelabschool.pk.
  Edit page > change text or click a photo > Save. Visitors see it at once. "Undo last save" works too.

## What is where
Every email below is sent from noreply@thelabschool.pk. The visitor also gets a welcome email from noreply@ that names no school inbox.

| Website feature | Saved in | Emailed to |
|---|---|---|
| Admission Query (+ birth certificate) | Admission Queries tab + Drive | admissions@thelabschool.pk |
| Feedback / Proposals | Feedback & Proposals tab | admin@thelabschool.pk |
| Careers form (+ CV) | Job Applications tab + Drive | careers@thelabschool.pk |
| Admin text/photo edits | Site Content tab (+ Content History for undo), photos in Drive | - |
| Logins, password changes, saves | Admin Log tab | - |

Use the **Status** column (New / Contacted / Done) to track follow-ups.

## Important
- **After every change to Code.gs**: Deploy > Manage deployments > pencil icon > Version: **New version** > Deploy. The URL stays the same.
- Photo uploads by the admin are made "Anyone with the link can view" so the website can show them. If your Google Workspace blocks
  this, ask the Workspace admin to allow link sharing, or the upload will show an error.
- Email limit: about 1,500 emails/day on Google Workspace (100/day on a free Gmail account).
- Files up to 8 MB. Spam protection: hidden trap box + max 5 messages per email address per hour.
- Admin login: 5 wrong tries locks it for 15 minutes. Sessions last 6 hours.
- Optional Google sign-in: put your OAuth client ID in `CONFIG.GOOGLE_CLIENT_ID` (Code.gs) and `GOOGLE_CLIENT_ID` (index.html).

## Update of 18 Dec 2026 (what to upload)
- **Website host (thelabschool.pk, Apache):** upload everything in `site/`, including the hidden file `site/.htaccess`, plus `robots.txt` and `sitemap.xml`. `.htaccess` makes the server send UTF-8 (this fixes the garbled `Â·` / `â€“` characters), forces HTTPS and adds security headers.
- **Netlify:** publish the `site/` folder; `site/_headers` adds the same security headers there.
- **Apps Script:** paste the new `Code.gs` into the script editor and use Deploy > Manage deployments > Edit > Version: New version (keeps the same /exec URL). The new version adds site-wide form limits and no longer contains a password.
- **Admin password:** the old starting password was visible in this public repository. Change it on the website (Change password page) or set a new one with `setAdminPassword()` in the editor, then clear `INITIAL_ADMIN_PASSWORD` again.
- **Search engines:** add thelabschool.pk to Google Search Console and Bing Webmaster Tools and submit `https://thelabschool.pk/sitemap.xml`.

## Update of 21 Dec 2026 (emails from noreply@)
- Do **step 0** above once (Gmail "Send mail as" for noreply@thelabschool.pk with its app password).
- Paste the new `Code.gs`, Run `testEmail`, then Deploy > Manage deployments > Edit > Version: New version > Deploy (same /exec URL).
- Admission queries now go to **admissions@thelabschool.pk**; feedback and proposals to **admin@thelabschool.pk**; careers to careers@. All from noreply@.
- Visitors get a "Welcome to The Lab School" email from noreply@ with their reference number, and no school email address in it.
- Upload the new `site/index.html` too: the school inbox addresses were removed from the page source.

## Update of 1 Jan 2027 (job applications by department and role)
- The careers form asks for a role under a department: Faculty, Management, Admin or Internship.
- Email subject to careers@: `Job Application - Faculty - Mathematics - Name`. In Gmail, search `subject:"Job Application - Faculty - Mathematics"`, or `subject:"Job Application - Admin"` for a whole department.
- In the sheet, filter the "Applying for" column of the Job Applications tab.
- To add a role, add an `<option>` in `site/index.html` (`c-role`) with the value `Department - Role`. Code.gs needs no change.
- Paste the new `Code.gs`, then Deploy > Manage deployments > Edit > Version: New version > Deploy (same /exec URL). `?action=status` then shows version `2027-01-01b`.
