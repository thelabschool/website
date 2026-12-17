# The Lab School website: Google Sheets backend (Apps Script)

Your sheet: https://docs.google.com/spreadsheets/d/1OMYkBD1cX4h_r27rdE0dbQBkxDZyAmabdEXiyt82JqE/edit

Use a school Google account (for example admin@thelabschool.pk) for all the steps below.
Emails to parents and applicants will be sent from this account.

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
