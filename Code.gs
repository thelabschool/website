/**
 * The Lab School website backend: Google Apps Script + Google Sheets
 * ---------------------------------------------------------------
 * Paste this whole file into Extensions > Apps Script of the spreadsheet,
 * run setup() once, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Put the /exec URL into
 * SHEETS_API at the top of the website's script.
 *
 * What it does (all from any hosting platform, no server of your own):
 *  - Contact form: Admission Query -> "Admission Queries" tab + birth certificate in Drive
 *                  Feedback / Proposals -> "Feedback & Proposals" tab
 *    Each one is emailed to the right inbox, and the sender gets a welcome email.
 *    All emails are sent from CONFIG.FROM_EMAIL (noreply@thelabschool.pk).
 *  - Careers form -> "Job Applications" tab + CV in Drive, emailed to careers@ with the CV.
 *  - Hidden admin login (username + password, or Google sign-in), lockout after 5 wrong tries,
 *    change password.
 *  - Admin page editing: text and photos are saved in the "Site Content" tab, every save
 *    can be undone ("Content History" tab). Photos go to a Drive folder.
 *
 * Passwords are never stored: only a salted, stretched hash in Script Properties.
 */

/* ===================== SETTINGS (edit these) ===================== */
const CONFIG = {
  SCHOOL_NAME: 'The Lab School',
  ADMIN_EMAILS: ['admin@thelabschool.pk'],          // who may edit the site
  ROUTES: {                                         // where each form is emailed
    admission: 'admissions@thelabschool.pk',
    feedback:  'admin@thelabschool.pk',
    proposal:  'admin@thelabschool.pk',
    career:    'careers@thelabschool.pk'
  },
  SEND_THANK_YOU: true,                             // automatic welcome email to the person who wrote
  // Every email (to the school inboxes and to visitors) is sent from this address.
  // It must be added as a "Send mail as" address in the Gmail of the account that deploys
  // this script (see SETUP.md, step 0). Its app password goes ONLY into Gmail settings,
  // never into this file: this repository is public.
  FROM_EMAIL: 'noreply@thelabschool.pk',
  GOOGLE_CLIENT_ID: '',                             // optional, for "Sign in with Google"
  MAX_FILE_MB: 8,
  SESSION_HOURS: 6,
  // Starting admin password, used once by setup() / setAdminPassword().
  // SECURITY: type it only in your own Apps Script editor, run setup(), then clear it again.
  // Never commit a real password to GitHub (this repository is public).
  INITIAL_ADMIN_PASSWORD: '',
  // Anti-abuse limits for the public forms (protects your daily email quota)
  MAX_FORMS_PER_10_MIN: 20,                         // all visitors together
  MAX_FORMS_PER_DAY: 150
};
/* ================================================================= */

const SHEET_ID = '1OMYkBD1cX4h_r27rdE0dbQBkxDZyAmabdEXiyt82JqE';  // your Google Sheet
function book_() { return SpreadsheetApp.openById(SHEET_ID); }

const TABS = {
  admission: ['Received', 'Ref', 'Parent name', 'Occupation', 'Phone', 'Email', 'Student name',
              'Date of birth', 'Level', 'Last class', 'Last school', 'Hafiz', 'Message',
              'Birth certificate', 'Status'],
  feedback:  ['Received', 'Ref', 'Type', 'Name', 'Occupation', 'Phone', 'Email', 'Message', 'Status'],
  career:    ['Received', 'Ref', 'Name', 'Phone', 'Email', 'Applying for', 'About', 'CV', 'Status'],
  content:   ['Key', 'Type', 'Value', 'Updated at', 'Updated by'],
  history:   ['Save ID', 'Time', 'By', 'Key', 'Type', 'Old value', 'Existed before'],
  log:       ['Time', 'Event', 'User', 'Detail']
};
const TAB_NAMES = {
  admission: 'Admission Queries', feedback: 'Feedback & Proposals', career: 'Job Applications',
  content: 'Site Content', history: 'Content History', log: 'Admin Log'
};

/* ---------- run once from the editor ---------- */
function setup() {
  Object.keys(TAB_NAMES).forEach(function (k) { tab_(k); });
  folder_('Birth certificates'); folder_('CVs'); folder_('Site photos');
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ADMIN_PW')) {
    if (String(CONFIG.INITIAL_ADMIN_PASSWORD || '').length >= 8) {
      p.setProperty('ADMIN_PW', makeHash_(CONFIG.INITIAL_ADMIN_PASSWORD));
      Logger.log('Admin password set from CONFIG.INITIAL_ADMIN_PASSWORD (only its hash is stored).');
    } else {
      Logger.log('No admin password yet. Open setAdminPassword(), type the password, run it, then delete the password from the code.');
    }
  }
  Logger.log('Setup done. Drive folder: ' + rootFolder_().getUrl());
}

/** Sets (or resets) the admin password. Just press Run: it uses CONFIG.INITIAL_ADMIN_PASSWORD
 *  unless you type a different one in PASSWORD below. */
function setAdminPassword() {
  const PASSWORD = '' || CONFIG.INITIAL_ADMIN_PASSWORD;
  if (String(PASSWORD || '').length < 8) throw new Error('Put a password of at least 8 characters in CONFIG.INITIAL_ADMIN_PASSWORD first.');
  PropertiesService.getScriptProperties().setProperty('ADMIN_PW', makeHash_(PASSWORD));
  log_('password-set', 'editor', 'Password set from the script editor');
  Logger.log('Admin password saved (only its hash is stored). Now clear PASSWORD in the code.');
}

/* ---------- web entry points ---------- */
function doGet(e) {
  const a = (e && e.parameter && e.parameter.action) || '';
  try {
    if (a === 'content') return json_(Object.assign({ ok: true }, readContent_()));
    if (a === 'status') return json_({ ok: true, version: '2027-01-01b',
      passwordSet: !!PropertiesService.getScriptProperties().getProperty('ADMIN_PW'),
      adminUser: CONFIG.ADMIN_EMAILS[0] });
    return json_({ ok: true, service: CONFIG.SCHOOL_NAME + ' website API' });
  } catch (err) { return fail_(500, err.message); }
}

function doPost(e) {
  let b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return fail_(400, 'Bad request'); }
  const routes = {
    contact: submitContact_, career: submitCareer_,
    auth_login: login_, auth_google: googleLogin_, auth_me: me_, auth_logout: logout_,
    auth_password: changePassword_,
    content: function () { return Object.assign({ ok: true }, readContent_()); },
    content_save: saveContent_, content_undo: undoContent_, upload: uploadPhoto_
  };
  const fn = routes[b.action];
  if (!fn) return fail_(404, 'Unknown action');
  try { return json_(fn(b)); }
  catch (err) {
    if (err.status) return fail_(err.status, err.message);
    console.error(err);
    return fail_(500, 'Something went wrong. Please try again.');
  }
}

/* ===================== FORMS ===================== */
function submitContact_(b) {
  spamCheck_(b);
  const kind = ['admission', 'feedback', 'proposal'].indexOf(b.subject) >= 0 ? b.subject : null;
  if (!kind) throw err_(400, 'Please choose a subject.');
  const name = req_(b.name, 'full name', 120), phone = req_(b.phone, 'contact number', 40);
  const email = reqEmail_(b.email), occ = opt_(b.occupation, 120), msg = opt_(b.message, 5000);
  const ref = ref_(kind === 'admission' ? 'ADM' : kind === 'feedback' ? 'FB' : 'PR');
  const now = new Date();
  let fileUrl = '', attach = [];

  if (kind === 'admission') {
    const child = opt_(b.student, 120), dob = opt_(b.dob, 20), level = opt_(b.level, 60),
          last = opt_(b.lastClass, 120), school = opt_(b.lastSchool, 160),
          hafiz = b.hafiz === 'yes' ? 'Yes' : 'No';
    if (b.file && b.file.data) {
      const f = saveFile_(b.file, 'Birth certificates', ref + ' ' + (child || name),
                          /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/);
      fileUrl = f.getUrl(); attach = [f.getBlob()];
    }
    append_('admission', [now, ref, name, occ, phone, email, child, dob, level, last, school,
                          hafiz, msg, fileUrl, 'New']);
    mail_(CONFIG.ROUTES.admission, 'Admission Query ' + ref + ': ' + (child || name), email, [
      ['Parent / guardian', name], ['Occupation', occ], ['Phone', phone], ['Email', email],
      ['Student', child], ['Date of birth', dob], ['Level interested in', level],
      ['Last class', last], ['Last school', school], ['Hafiz', hafiz], ['Message', msg],
      ['Birth certificate', fileUrl ? 'Attached (also saved in Drive)' : 'Not attached']
    ], attach);
  } else {
    const type = kind === 'feedback' ? 'Feedback / suggestions' : 'Proposals and collaborations';
    if (!msg) throw err_(400, 'Please write your message.');
    append_('feedback', [now, ref, type, name, occ, phone, email, msg, 'New']);
    mail_(CONFIG.ROUTES[kind], type + ' ' + ref + ': ' + name, email, [
      ['Name', name], ['Occupation', occ], ['Phone', phone], ['Email', email], ['Message', msg]
    ], []);
  }
  thankYou_(email, name, ref, kind === 'admission'
    ? 'Thank you for your interest in ' + CONFIG.SCHOOL_NAME + '. We have received your admission query and our admissions team will contact you soon.'
    : 'Thank you for reaching out to ' + CONFIG.SCHOOL_NAME + '. We have received your message and our team will get back to you soon.');
  return { ok: true, ref: ref };
}

/** Role names the form sent before departments were added (pages still open in a browser may send them). */
const OLD_ROLES = {
  'English': 'Faculty - English', 'English Faculty': 'Faculty - English',
  'Urdu': 'Faculty - Urdu', 'Urdu Faculty': 'Faculty - Urdu',
  'Maths': 'Faculty - Mathematics', 'Mathematics Faculty': 'Faculty - Mathematics',
  'Science': 'Faculty - Science', 'Science Faculty': 'Faculty - Science',
  'STEM': 'Faculty - STEM', 'STEM Faculty': 'Faculty - STEM', 'Sports': 'Faculty - Sports',
  'Teacher Assistant': 'Faculty - Teacher Assistant', 'Advisor': 'Faculty - Advisor',
  'Principal': 'Management - Principal', 'Coordinator': 'Management - Coordinator',
  'Management': 'Management - School Management',
  'Admin': 'Admin - Office Administration', 'Administration': 'Admin - Office Administration',
  'Accounts': 'Admin - Accounts', 'Human Resources': 'Admin - Human Resources',
  'Tech Support': 'Admin - IT Assistant', 'Lab Assistant': 'Admin - Lab Assistant',
  'Librarian': 'Admin - Librarian', 'Internee': 'Internship - Internee'
};

/** The form sends "Department - Role", e.g. "Faculty - Mathematics" or "Admin - Procurement".
 *  It goes in the "Applying for" column and in the email subject:
 *  "Job Application - Faculty - Mathematics - Name". The JOB-... reference is inside the email only. */
function submitCareer_(b) {
  spamCheck_(b);
  const name = req_(b.name, 'full name', 120), phone = req_(b.phone, 'contact number', 40);
  const email = reqEmail_(b.email), picked = req_(b.role, 'role', 80), role = OLD_ROLES[picked] || picked;
  const about = req_(b.about, 'about yourself', 5000);
  if (about.length < 100) throw err_(400, 'Please write at least 100 characters about yourself.');
  const ref = ref_('JOB');
  let cvUrl = '', attach = [];
  if (b.file && b.file.data) {
    const f = saveFile_(b.file, 'CVs', ref + ' ' + name,
      /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/);
    cvUrl = f.getUrl(); attach = [f.getBlob()];
  }
  append_('career', [new Date(), ref, name, phone, email, role, about, cvUrl, 'New']);
  mail_(CONFIG.ROUTES.career, 'Job Application - ' + role + ' - ' + name, email, [
    ['Reference', ref], ['Name', name], ['Phone', phone], ['Email', email], ['Applying for', role], ['About', about],
    ['CV', cvUrl ? 'Attached (also saved in Drive)' : 'Not attached']
  ], attach);
  thankYouCareer_(email, name, ref, role);
  return { ok: true, ref: ref };
}
function thankYouCareer_(email, name, ref, role) {
  thankYou_(email, name, ref, 'Thank you for applying to ' + CONFIG.SCHOOL_NAME +
    '. Our HR team reviews every application and will contact you if your profile matches an opening.',
    'Job Application - ' + role + ' - ' + CONFIG.SCHOOL_NAME);
}

/* ===================== ADMIN LOGIN ===================== */
function login_(b) {
  const u = String(b.username || '').trim().toLowerCase(), p = String(b.password || '');
  checkLock_(u);
  const stored = PropertiesService.getScriptProperties().getProperty('ADMIN_PW');
  if (!stored || !isAdmin_(u) || !checkHash_(p, stored)) {
    failedTry_(u); log_('login-failed', u, ''); throw err_(401, 'Incorrect username or password.');
  }
  CacheService.getScriptCache().remove('lk_' + u);
  log_('login', u, 'password');
  return session_(u);
}

function googleLogin_(b) {
  if (!CONFIG.GOOGLE_CLIENT_ID) throw err_(400, 'Google sign-in is not set up.');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' +
                              encodeURIComponent(String(b.credential || '')), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw err_(401, 'Google sign-in failed.');
  const t = JSON.parse(r.getContentText());
  const okIss = t.iss === 'accounts.google.com' || t.iss === 'https://accounts.google.com';
  if (t.aud !== CONFIG.GOOGLE_CLIENT_ID || !okIss || String(t.email_verified) !== 'true')
    throw err_(401, 'Google sign-in failed.');
  const email = String(t.email).toLowerCase();
  if (!isAdmin_(email)) { log_('login-refused', email, 'google'); throw err_(403, 'This Google account is not an admin.'); }
  log_('login', email, 'google');
  return session_(email);
}

function me_(b) {
  const u = userFor_(b.token);
  return { ok: true, user: u ? { email: u, name: 'Admin', isAdmin: true } : null };
}

function logout_(b) {
  if (b.token) CacheService.getScriptCache().remove('tk_' + b.token);
  return { ok: true, token: '' };
}

function changePassword_(b) {
  const who = needAdmin_(b);
  const u = String(b.username || '').trim().toLowerCase();
  checkLock_(u);
  const stored = PropertiesService.getScriptProperties().getProperty('ADMIN_PW');
  if (u !== who || !stored || !checkHash_(String(b.current || ''), stored)) {
    failedTry_(u); throw err_(401, 'The username or current password is incorrect.');
  }
  const n = String(b.password || '');
  if (n.length < 8) throw err_(400, 'The new password must be at least 8 characters.');
  if (n !== String(b.confirm || '')) throw err_(400, 'The new passwords do not match.');
  PropertiesService.getScriptProperties().setProperty('ADMIN_PW', makeHash_(n));
  log_('password-changed', who, '');
  return { ok: true };
}

function session_(email) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('tk_' + token, email, Math.min(21600, CONFIG.SESSION_HOURS * 3600));
  return { ok: true, token: token, user: { email: email, name: 'Admin', isAdmin: true } };
}
function userFor_(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const u = CacheService.getScriptCache().get('tk_' + token);
  return u && isAdmin_(u) ? u : null;
}
function needAdmin_(b) {
  const u = userFor_(b.token);
  if (!u) throw err_(401, 'Please sign in again.');
  return u;
}
function isAdmin_(email) {
  return CONFIG.ADMIN_EMAILS.map(function (x) { return x.trim().toLowerCase(); })
    .indexOf(String(email || '').trim().toLowerCase()) >= 0;
}
function checkLock_(u) {
  const n = Number(CacheService.getScriptCache().get('lk_' + u) || 0);
  if (n >= 5) throw err_(429, 'Too many attempts. Please wait 15 minutes and try again.');
}
function failedTry_(u) {
  const c = CacheService.getScriptCache(), n = Number(c.get('lk_' + u) || 0) + 1;
  c.put('lk_' + u, String(n), 900);
}

/* password hash: random salt + 1000 rounds of HMAC-SHA256 */
function makeHash_(pw) {
  const salt = Utilities.base64Encode(Utilities.getUuid() + Utilities.getUuid());
  return salt + '$' + stretch_(pw, salt);
}
function checkHash_(pw, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 2) return false;
  const h = stretch_(pw, parts[0]);
  let diff = h.length ^ parts[1].length;
  for (let i = 0; i < Math.min(h.length, parts[1].length); i++) diff |= h.charCodeAt(i) ^ parts[1].charCodeAt(i);
  return diff === 0;
}
function stretch_(pw, salt) {
  let h = Utilities.computeHmacSha256Signature(pw, salt);
  for (let i = 0; i < 1000; i++) h = Utilities.computeHmacSha256Signature(h, Utilities.newBlob(salt + pw).getBytes());
  return Utilities.base64Encode(h);
}

/* ===================== SITE CONTENT ===================== */
function readContent_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('content');
  if (hit) return JSON.parse(hit);
  const out = { text: {}, img: {} };
  const sh = tab_('content'), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, 3).getValues().forEach(function (r) {
    if (r[0] && (r[1] === 'text' || r[1] === 'img')) out[r[1]][r[0]] = String(r[2]);
  });
  const s = JSON.stringify(out);
  if (s.length < 90000) cache.put('content', s, 21600);
  return out;
}

function saveContent_(b) {
  const who = needAdmin_(b);
  const changes = [];
  Object.keys(b.text || {}).forEach(function (k) {
    if (!validKey_(k)) return;
    const v = cleanHtml_(String(b.text[k] || '')).slice(0, 8000);
    changes.push([k, 'text', v]);
  });
  Object.keys(b.img || {}).forEach(function (k) {
    if (!validKey_(k) || !okImg_(b.img[k])) return;
    changes.push([k, 'img', String(b.img[k])]);
  });
  if (!changes.length) throw err_(400, 'Nothing to save.');

  withLock_(function () {
    const sh = tab_('content'), hist = tab_('history');
    const index = contentIndex_(sh);
    const saveId = Date.now(), now = new Date(), histRows = [];
    changes.forEach(function (c) {
      const id = c[1] + '|' + c[0], row = index[id];
      if (row) {
        histRows.push([saveId, now, who, c[0], c[1], sh.getRange(row, 3).getValue(), 'yes']);
        sh.getRange(row, 3, 1, 3).setValues([[c[2], now, who]]);
      } else {
        histRows.push([saveId, now, who, c[0], c[1], '', 'no']);
        sh.appendRow([c[0], c[1], c[2], now, who]);
        index[id] = sh.getLastRow();
      }
    });
    hist.getRange(hist.getLastRow() + 1, 1, histRows.length, histRows[0].length).setValues(histRows);
  });
  CacheService.getScriptCache().remove('content');
  log_('content-saved', who, changes.length + ' change(s)');
  return Object.assign({ ok: true }, readContent_());
}

function undoContent_(b) {
  const who = needAdmin_(b);
  let undone = false;
  withLock_(function () {
    const hist = tab_('history'), n = hist.getLastRow();
    if (n < 2) return;
    const rows = hist.getRange(2, 1, n - 1, 7).getValues();
    const last = rows[rows.length - 1][0];
    const sh = tab_('content'), index = contentIndex_(sh), toDelete = [];
    for (let i = rows.length - 1; i >= 0 && rows[i][0] === last; i--) {
      const r = rows[i], row = index[r[4] + '|' + r[3]];
      if (row) {
        if (r[6] === 'yes') sh.getRange(row, 3, 1, 3).setValues([[r[5], new Date(), who + ' (undo)']]);
        else toDelete.push(row);
      }
      hist.deleteRow(i + 2);
    }
    toDelete.sort(function (a, c) { return c - a; }).forEach(function (r) { sh.deleteRow(r); });
    undone = true;
  });
  if (!undone) throw err_(404, 'Nothing to undo.');
  CacheService.getScriptCache().remove('content');
  log_('content-undo', who, '');
  return Object.assign({ ok: true }, readContent_());
}

function uploadPhoto_(b) {
  const who = needAdmin_(b);
  const f = saveFile_(b.file, 'Site photos', 'photo ' + Utilities.formatDate(new Date(), 'Asia/Karachi', 'yyyy-MM-dd HHmmss'),
                      /^image\/(jpeg|png|webp)$/);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { throw err_(500, 'Photo saved in Drive but could not be made public. Your Google Workspace admin must allow "Anyone with the link" sharing.'); }
  log_('photo-uploaded', who, f.getUrl());
  return { ok: true, url: 'https://lh3.googleusercontent.com/d/' + f.getId() };
}

function contentIndex_(sh) {
  const idx = {}, n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, 2).getValues().forEach(function (r, i) { idx[r[1] + '|' + r[0]] = i + 2; });
  return idx;
}
function validKey_(k) { return /^[a-z0-9-]{1,30}:(img)?\d{1,4}$/i.test(k); }
function okImg_(u) {
  return typeof u === 'string' && (/^img\/[\w-]+\.(jpe?g|png)$/i.test(u) ||
         /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]{20,80}$/.test(u));
}
/* keep only b, strong, i, em, br and safe links */
function cleanHtml_(html) {
  return html
    .replace(/<(script|style|iframe|object|embed|svg|math)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?([a-z][a-z0-9]*)\b([^>]*)>/gi, function (m, tag, attrs) {
      tag = tag.toLowerCase();
      const closing = m.charAt(1) === '/';
      if (['b', 'strong', 'i', 'em'].indexOf(tag) >= 0) return closing ? '</' + tag + '>' : '<' + tag + '>';
      if (tag === 'br') return '<br>';
      if (tag === 'a') {
        if (closing) return '</a>';
        const h = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
        const url = h ? (h[2] || h[3] || '').trim() : '';
        return /^(https?:|mailto:|tel:|#)/i.test(url) ? '<a href="' + url.replace(/"/g, '&quot;') + '">' : '<a>';
      }
      return '';
    });
}

/* ===================== HELPERS ===================== */
function tab_(k) {
  const ss = book_();
  let sh = ss.getSheetByName(TAB_NAMES[k]);
  if (!sh) {
    sh = ss.insertSheet(TAB_NAMES[k]);
    sh.getRange(1, 1, 1, TABS[k].length).setValues([TABS[k]])
      .setFontWeight('bold').setBackground('#5A1347').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    if (k === 'content' || k === 'history' || k === 'log') sh.setTabColor('#999999');
    else sh.setTabColor('#EBBD27');
  }
  return sh;
}
function append_(k, row) {
  withLock_(function () {
    // prefix = + - @ so a visitor's text is never run as a formula
    tab_(k).appendRow(row.map(function (v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }));
  });
}
function withLock_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw err_(503, 'The server is busy. Please try again.');
  try { return fn(); } finally { l.releaseLock(); }
}
function rootFolder_() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('ROOT_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(CONFIG.SCHOOL_NAME + ' Website Uploads');
  p.setProperty('ROOT_FOLDER', f.getId());
  return f;
}
function folder_(name) {
  const p = PropertiesService.getScriptProperties(), key = 'FOLDER_' + name;
  const id = p.getProperty(key);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = rootFolder_().createFolder(name);
  p.setProperty(key, f.getId());
  return f;
}
function saveFile_(file, folderName, baseName, typeRe) {
  if (!file || !file.data) throw err_(400, 'No file received.');
  const type = String(file.type || '').toLowerCase();
  if (!typeRe.test(type)) throw err_(400, 'This file type is not allowed.');
  const bytes = Utilities.base64Decode(String(file.data).replace(/^data:[^,]*,/, ''));
  if (bytes.length > CONFIG.MAX_FILE_MB * 1024 * 1024) throw err_(400, 'The file is larger than ' + CONFIG.MAX_FILE_MB + ' MB.');
  const ext = (String(file.name || '').match(/\.(\w{1,5})$/) || ['', type.split('/')[1] || 'bin'])[1];
  const blob = Utilities.newBlob(bytes, type, baseName.replace(/[^\w .-]/g, '').slice(0, 80) + '.' + ext);
  return folder_(folderName).createFile(blob);
}
function spamCheck_(b) {
  if (b.website) throw err_(400, 'Could not send.');                 // hidden honeypot box was filled
  const key = 'rl_' + String(b.email || '').toLowerCase().slice(0, 100);
  const c = CacheService.getScriptCache(), n = Number(c.get(key) || 0);
  if (n >= 5) throw err_(429, 'You have sent several messages already. Please try again in an hour.');
  // site-wide limits, so a bot changing email addresses can't flood the inboxes or use up the email quota
  const slot = 'rg_' + Math.floor(Date.now() / 600000), g = Number(c.get(slot) || 0);
  const day = 'rd_' + Utilities.formatDate(new Date(), 'Asia/Karachi', 'yyyyMMdd'), d = Number(c.get(day) || 0);
  if (g >= CONFIG.MAX_FORMS_PER_10_MIN || d >= CONFIG.MAX_FORMS_PER_DAY)
    throw err_(429, 'We are receiving a lot of messages right now. Please try again later or WhatsApp us on +92 341 1857857.');
  c.put(key, String(n + 1), 3600); c.put(slot, String(g + 1), 900); c.put(day, String(d + 1), 21600 * 4);
}
function req_(v, label, max) {
  v = String(v == null ? '' : v).trim();
  if (!v) throw err_(400, 'Please fill in your ' + label + '.');
  return v.slice(0, max);
}
function opt_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function reqEmail_(v) {
  v = String(v || '').trim();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v) || v.length > 150) throw err_(400, 'Please enter a valid email address.');
  return v;
}
function ref_(prefix) {
  return prefix + '-' + Utilities.formatDate(new Date(), 'Asia/Karachi', 'yyMMdd') + '-' +
         Math.floor(1000 + Math.random() * 9000);
}
function esc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function mail_(to, subject, replyTo, rows, attachments) {
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
    '<h2 style="color:#5A1347;margin:0 0 12px">' + esc_(subject) + '</h2><table cellpadding="6" style="border-collapse:collapse">' +
    rows.map(function (r) {
      return '<tr><td style="background:#f6eef4;font-weight:bold;vertical-align:top">' + esc_(r[0]) +
             '</td><td style="white-space:pre-wrap">' + esc_(r[1] || '-') + '</td></tr>';
    }).join('') + '</table><p style="color:#888;font-size:12px">Sent from the website form. Also saved in the Google Sheet. ' +
    'Press Reply to answer the sender directly.</p></div>';
  try {
    send_({ to: to, subject: subject, htmlBody: html, replyTo: replyTo,
            name: CONFIG.SCHOOL_NAME + ' Website', attachments: attachments });
  } catch (e) { log_('email-failed', to, e.message); }    // the row is already saved in the sheet
}
/** Welcome email to the visitor. It names no school inbox: it comes from noreply@ only. */
function thankYou_(email, name, ref, line, subject) {
  if (!CONFIG.SEND_THANK_YOU) return;
  const site = 'https://thelabschool.pk';
  try {
    send_({
      to: email, name: CONFIG.SCHOOL_NAME,
      subject: subject || 'Welcome to ' + CONFIG.SCHOOL_NAME + ' (ref ' + ref + ')',
      htmlBody: '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;max-width:560px">' +
        '<h2 style="color:#5A1347;margin:0 0 12px">Welcome to ' + esc_(CONFIG.SCHOOL_NAME) + '</h2>' +
        '<p>Dear ' + esc_(name) + ',</p><p>' + esc_(line) + '</p>' +
        '<p>Your reference number is <b>' + esc_(ref) + '</b>. Please keep it for any follow-up.</p>' +
        '<p>To learn more about us, visit <a href="' + site + '" style="color:#5A1347">thelabschool.pk</a>.</p>' +
        '<p>Warm regards,<br>' + esc_(CONFIG.SCHOOL_NAME) + '</p>' +
        '<p style="color:#888;font-size:12px;border-top:1px solid #eee;padding-top:8px">' +
        'This is an automated message. Please do not reply to this email.</p></div>'
    });
  } catch (e) { log_('email-failed', email, e.message); }
}
/**
 * Sends one email from CONFIG.FROM_EMAIL.
 * 1) If that address is a "Send mail as" alias of the deploying account, Gmail sends from it.
 * 2) Otherwise falls back to Google Workspace's own no-reply sender (noreply@<your domain>),
 *    and records a warning in the Admin Log so the missing alias is noticed.
 */
function send_(o) {
  const from = String(CONFIG.FROM_EMAIL || '').trim().toLowerCase();
  if (from && hasAlias_(from)) {
    const opts = { htmlBody: o.htmlBody, name: o.name, from: from };
    if (o.replyTo) opts.replyTo = o.replyTo;
    if (o.attachments && o.attachments.length) opts.attachments = o.attachments;
    GmailApp.sendEmail(o.to, o.subject, '', opts);
    return;
  }
  if (from) log_('email-from-missing', from, 'Not a Send-mail-as alias of this account; used the Workspace no-reply sender.');
  const m = { to: o.to, subject: o.subject, htmlBody: o.htmlBody, name: o.name, noReply: true };
  if (o.replyTo) m.replyTo = o.replyTo;
  if (o.attachments && o.attachments.length) m.attachments = o.attachments;
  MailApp.sendEmail(m);
}
function hasAlias_(addr) {
  const c = CacheService.getScriptCache(), k = 'alias_' + addr, hit = c.get(k);
  if (hit) return hit === '1';
  let ok = false;
  try { ok = GmailApp.getAliases().map(function (a) { return a.toLowerCase(); }).indexOf(addr) >= 0; }
  catch (e) { ok = false; }
  c.put(k, ok ? '1' : '0', 600);
  return ok;
}
/** Run this from the editor to check the noreply@ sender. It emails the account running it. */
function testEmail() {
  const from = String(CONFIG.FROM_EMAIL || '').trim().toLowerCase();
  CacheService.getScriptCache().remove('alias_' + from);
  const me = Session.getEffectiveUser().getEmail();
  Logger.log('Running as ' + me + '. Aliases: ' + GmailApp.getAliases().join(', '));
  Logger.log(hasAlias_(from) ? 'OK: ' + from + ' is a Send-mail-as alias. Emails will come from it.'
    : 'NOT SET UP: add ' + from + ' under Gmail Settings > Accounts > Send mail as (see SETUP.md step 0).');
  send_({ to: me, subject: 'Test email from the website backend', name: CONFIG.SCHOOL_NAME,
          htmlBody: '<p>If this came from ' + esc_(from) + ', the website emails are set up.</p>' });
}
function log_(event, user, detail) {
  try { tab_('log').appendRow([new Date(), event, user, String(detail || '').slice(0, 300)]); } catch (e) {}
}
function err_(status, message) { const e = new Error(message); e.status = status; return e; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(status, message) { return json_({ ok: false, status: status, error: message }); }
