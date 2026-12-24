/* LLQA CRM — the mail service (v94)
   This small script lives in the academy's own Google account. It makes the 6-digit codes, mails them from that
   account and checks them; the CRM's page only shows the boxes. Nothing else is stored or read here.
   Set it up from the CRM: Settings → My Account → Codes by email (the CRM fills in the four values below).
   - A request counts only with the sign-in of an admin of this CRM (asked of Google each time).
   - A code: 6 digits, 10 minutes, 5 tries, kept here scrambled. At most 5 mails an hour and 20 a day for one person.
   - A right code: this script's own sign-in writes a note that this person's sign-in was proven. The database's rules
     let nobody else write that note, so the code can't be skipped by changing the page. */
var LLQA = {
  key: "__KEY__",
  project: "__PROJECT__",
  mail: "__MAIL__",
  pass: "__PASS__",
  name: "LLQA CRM",
  auth: "https://identitytoolkit.googleapis.com/v1/",
  db: "https://firestore.googleapis.com/v1/",
};
var MIN = 60 * 1000;

function doGet() {
  return out({ ok: true, app: "llqa-mail", v: 1 });
}
function doPost(e) {
  var q;
  try {
    q = JSON.parse(e.postData.contents);
  } catch (x) {
    return out({ error: "bad" });
  }
  try {
    return out(run(q));
  } catch (x) {
    return out({ error: (x && x.llqa) || "later", in: (x && x.wait) || 0, info: x && x.llqa ? "" : String((x && x.message) || x).slice(0, 200) });
  }
}
function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function no(code) {
  var x = new Error(code);
  x.llqa = code;
  return x;
}

function run(q) {
  if (!q || !q.t) throw no("bad");
  q.d = String(q.d || "").replace(/[^A-Za-z0-9 ]/g, "").slice(0, 50); // the computer's name ("Chrome on Windows"): never a link or a sentence of someone else's
  var who = person(q.t);
  if (q.a === "hello") return { ok: true, v: 1, left: MailApp.getRemainingDailyQuota() };
  if (q.a === "send") return send(q, who);
  if (q.a === "check") return check(q, who);
  if (q.a === "note") return note(q, who);
  throw no("bad");
}

// who asks: the sign-in is confirmed by Google, and it is an admin of this CRM
function person(t) {
  var r = ask("post", LLQA.auth + "accounts:lookup?key=" + LLQA.key, { idToken: t });
  if (r.code === 403) throw no("key"); // the CRM's key is limited to the website
  var u = r.code === 200 && r.body.users && r.body.users[0];
  if (!u || u.disabled) throw no("signin");
  var a = doc("accounts/" + u.localId, t);
  if (!a || a.active === false || a.role !== "superadmin") throw no("signin");
  var p = t.split(".")[1];
  while (p.length % 4) p += "=";
  var claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString());
  return { uid: u.localId, mail: String(u.email || "").toLowerCase(), ok: !!u.emailVerified, at: Number(claims.auth_time), name: a.name || "" };
}
// where a person's codes go: the mail kept in the CRM (not simply the sign-in email: a stolen password can change that
// one). A new sign-in email counts once the CRM's owner of the account asked for it with a code and pressed Google's link
function target(who, second) {
  var s = doc("adminSecure/" + who.uid, mine()) || {};
  if (second) {
    if (!s.mailB) throw no("nosecond");
    return s.mailB;
  }
  if (s.mailNext && who.mail === s.mailNext && who.ok) return s.mailNext;
  if (s.mail) return s.mail;
  if (!who.ok) throw no("unconfirmed");
  return who.mail;
}

function send(q, who) {
  var what = { signin: "signing in", change: "changing your account", test: "testing the codes", second: "adding this as your second email" }[q.w];
  if (!what) throw no("bad");
  var to;
  if (q.w === "second") {
    if (!proven(who)) throw no("code");
    to = String(q.to || "").trim().toLowerCase();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to)) throw no("bad");
  } else to = target(who, !!q.b);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    may(who.uid);
    var code = ("00000" + (parseInt(hex(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12), 16) % 1000000)).slice(-6);
    var salt = Utilities.getUuid();
    var html = page("Your code", "For " + what + (q.d ? " on " + safe(q.d) : "") + ".", code, "It works for 10 minutes. If this was not you, nobody gets in without this code — change your password in the CRM.");
    MailApp.sendEmail({ to: to, subject: code + " is your " + LLQA.name + " code", body: "Your " + LLQA.name + " code: " + code + "\nFor " + what + (q.d ? " on " + q.d : "") + ". It works for 10 minutes.\nIf this was not you, change your password in the CRM.", htmlBody: html, name: LLQA.name });
    store().setProperty("c:" + who.uid, JSON.stringify({ w: q.w, s: salt, h: hex(salt + code), x: Date.now() + 10 * MIN, n: 0, at: who.at, to: to }));
  } finally {
    lock.releaseLock();
  }
  return { ok: true, to: mask(to), left: MailApp.getRemainingDailyQuota() };
}
function check(q, who) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  var c;
  try {
    c = JSON.parse(store().getProperty("c:" + who.uid) || "null");
    if (!c || c.x < Date.now() || c.at !== who.at || c.w !== q.w) throw no("old");
    if (hex(c.s + String(q.c || "").replace(/\D/g, "")) !== c.h) {
      c.n++;
      if (c.n >= 5) {
        store().deleteProperty("c:" + who.uid);
        throw no("tries");
      }
      store().setProperty("c:" + who.uid, JSON.stringify(c));
      return { error: "wrong", left: 5 - c.n };
    }
    store().deleteProperty("c:" + who.uid);
  } finally {
    lock.releaseLock();
  }
  var now = new Date();
  var until = new Date(now.getTime() + 15 * MIN);
  if (c.w !== "second") write("proofs/" + who.uid + "_" + who.at, { uid: str(who.uid), at: num(who.at), by: str("code"), made: time(now), dev: str(q.d || "") });
  write("proofs/" + who.uid + "_c", { uid: str(who.uid), at: num(who.at), until: time(until) });
  return { ok: true, to: c.to, until: until.getTime(), svc: CacheService.getScriptCache().get("uid") || "" };
}
// a short notice to the person themself ("a new computer signed in", "your password was changed")
function note(q, who) {
  var text = { pc: "A new computer signed in to your account", password: "Your password was changed", email: "Your sign-in email was changed", twooff: "Two-step sign-in was switched off", out: "You were signed out on every other computer" }[q.w];
  if (!text) throw no("bad");
  var to = target(who, false);
  mayNote(who.uid);
  MailApp.sendEmail({ to: to, subject: LLQA.name + ": " + text, body: text + (q.d ? " (" + q.d + ")" : "") + ".\nIf this was not you, open the CRM, change your password and press “Sign out everywhere”.", htmlBody: page(text, q.d ? safe(q.d) : "", "", "If this was not you, open the CRM, change your password and press “Sign out everywhere”."), name: LLQA.name });
  return { ok: true };
}

// at most one code in 30 seconds, 5 an hour and 20 a day for one person
function may(uid) {
  var l = sent("s:" + uid), now = Date.now();
  if (l.length && now - l[l.length - 1] < 30000) {
    var x = no("wait");
    x.wait = Math.ceil((30000 - now + l[l.length - 1]) / 1000);
    throw x;
  }
  if (l.length >= 20 || l.filter(function (x) { return now - x < 60 * MIN; }).length >= 5) throw no("many");
  if (MailApp.getRemainingDailyQuota() < 1) throw no("quota");
  l.push(now);
  store().setProperty("s:" + uid, JSON.stringify(l));
}
// notices are counted apart (10 a day), and the last 20 mails of the day are kept for codes
function mayNote(uid) {
  var l = sent("n:" + uid);
  if (l.length >= 10) throw no("many");
  if (MailApp.getRemainingDailyQuota() < 20) throw no("quota");
  l.push(Date.now());
  store().setProperty("n:" + uid, JSON.stringify(l));
}
function sent(k) {
  var now = Date.now();
  return JSON.parse(store().getProperty(k) || "[]").filter(function (x) { return now - x < 24 * 60 * MIN; });
}
// this sign-in was proven with a code in the last minutes
function proven(who) {
  var p = doc("proofs/" + who.uid + "_c", mine());
  return !!p && p.at === who.at && Date.parse(p.until) > Date.now();
}

/* ---------- Google and the database ---------- */
function ask(method, url, body, token) {
  var o = { method: method, muteHttpExceptions: true, contentType: "application/json", headers: token ? { Authorization: "Bearer " + token } : {} };
  if (body) o.payload = JSON.stringify(body);
  var r = UrlFetchApp.fetch(url, o);
  var j = {};
  try {
    j = JSON.parse(r.getContentText() || "{}");
  } catch (x) {}
  return { code: r.getResponseCode(), body: j };
}
// this script's own sign-in (an hour at a time)
function mine() {
  var c = CacheService.getScriptCache();
  var t = c.get("me");
  if (t) return t;
  var r = ask("post", LLQA.auth + "accounts:signInWithPassword?key=" + LLQA.key, { email: LLQA.mail, password: LLQA.pass, returnSecureToken: true });
  if (r.code === 403) throw no("key");
  if (r.code !== 200 || !r.body.idToken) throw no("service");
  c.put("me", r.body.idToken, 3000);
  c.put("uid", r.body.localId, 21600);
  return r.body.idToken;
}
function base() {
  return LLQA.db + "projects/" + LLQA.project + "/databases/(default)/documents/";
}
function doc(path, token) {
  var r = ask("get", base() + path, null, token);
  if (r.code !== 200) return null;
  var f = r.body.fields || {}, o = {};
  Object.keys(f).forEach(function (k) {
    var v = f[k];
    o[k] = "integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : "timestampValue" in v ? v.timestampValue : "stringValue" in v ? v.stringValue : "doubleValue" in v ? v.doubleValue : null;
  });
  return o;
}
function write(path, fields) {
  var r = ask("patch", base() + path, { fields: fields }, mine());
  if (r.code === 401) {
    CacheService.getScriptCache().remove("me");
    r = ask("patch", base() + path, { fields: fields }, mine());
  }
  if (r.code !== 200) throw no("service");
}
function str(v) { return { stringValue: String(v).slice(0, 200) }; }
function num(v) { return { integerValue: String(v) }; }
function time(d) { return { timestampValue: d.toISOString() }; }
function store() { return PropertiesService.getScriptProperties(); }
function hex(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}
function mask(m) {
  var p = m.split("@");
  return p[0].slice(0, p[0].length > 4 ? 2 : 1) + "•••" + (p[0].length > 2 ? p[0].slice(-1) : "") + "@" + p[1];
}
function safe(t) {
  return String(t).slice(0, 120).replace(/[&<>"]/g, function (x) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[x]; });
}
function page(title, line, code, foot) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:460px;margin:0 auto;padding:28px 24px;color:#0E1330">'
    + '<div style="font-size:14px;color:#3F4864;margin-bottom:20px">Let\'s Learn Quran Academy</div>'
    + '<div style="font-size:22px;font-weight:bold;margin-bottom:8px">' + title + "</div>"
    + (line ? '<div style="font-size:15px;line-height:1.5;color:#3F4864">' + line + "</div>" : "")
    + (code ? '<div style="font-size:36px;font-weight:bold;letter-spacing:8px;margin:24px 0;padding:18px 0;text-align:center;background:#F1F3F8;border-radius:10px">' + code + "</div>" : '<div style="height:18px"></div>')
    + '<div style="font-size:13px;line-height:1.6;color:#5D6684">' + foot + "</div></div>";
}
