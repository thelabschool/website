# Instructions for the Netlify site AI: connect www-thelabschool-pk.netlify.app to the Google Sheets backend

The site is a single static `index.html` (+ `img/`). Its backend is a Google Apps Script web app. No Netlify functions, no server.

## Backend URL (must be exact)
```js
const SHEETS_API='https://script.google.com/macros/s/AKfycbwyhXBjY-gILUTNYGfKXwlLChpmB8InDGKl38cVPJO16XcqOhf_ZV4ZT4ygicIv9tR_/exec';
```
Keep this constant at the top of the first `<script>` in index.html. Do not proxy it through Netlify redirects.

## How every call works
- `fetch(SHEETS_API, {method:'POST', body: JSON.stringify({...})})`
- Do NOT set a `Content-Type` header (the default text/plain avoids a CORS preflight, which Apps Script cannot answer). Do not send cookies.
- The response is always JSON: `{ok:true, ...}` or `{ok:false, status:401, error:'message'}`. HTTP status is always 200; check `ok`.
- Admin calls must include `token` (from login), kept in `sessionStorage['tls_admin_token']`.

## Actions (field `action` in the body)
| action | body fields | returns |
|---|---|---|
| `contact` | subject (`admission`/`feedback`/`proposal`), name, occupation, phone, email, message, student, dob, level, lastClass, lastSchool, hafiz (`yes`/`no`), website (honeypot, must be empty), file `{name,type,data(base64)}` optional | `{ok, ref}` |
| `career` | name, phone, email, role, about (≥100 chars), website, file (CV pdf/doc/docx, base64) optional | `{ok, ref}` |
| `auth_login` | username, password | `{ok, token, user}` |
| `auth_me` | token | `{ok, user or null}` |
| `auth_logout` | token | `{ok, token:''}` |
| `auth_password` | token, username, current, password, confirm | `{ok}` |
| `content` | (none) | `{ok, text:{key:html}, img:{key:url}}` |
| `content_save` | token, text:{key:html}, img:{key:url} | full content |
| `content_undo` | token | full content |
| `upload` | token, file (jpeg/png/webp base64) | `{ok, url}` |

Files: max 8 MB, sent as base64 without the `data:...;base64,` prefix.

## Admin login
Hidden: 6 quick clicks on the footer Cambridge badge open the login box. Username `admin@thelabschool.pk`. The password is checked only by the backend (keep `PROTO_PW_HASH=''`).

## Do not change
- Do not add a Netlify Form (`netlify` attribute) to the forms; they submit via the script above.
- Do not add a Content-Security-Policy that blocks `script.google.com` / `script.googleusercontent.com` in `connect-src`.
