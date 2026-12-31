/* ============================================================
   v94: an admin's own sign-in — the email, codes by email, two-step sign-in, trusted computers, recovery codes
   - The email signs in (Google's own accounts, as before); the name is no longer on the public list. A new email counts
     when the link Google sends to it was pressed.
   - Codes: the academy's mail service (mail-service/Code.gs, a script in its own Google account) makes, mails and checks
     them; a right code is written in the database by that service only (proofs), and the database's rules ask for it.
     Nothing here can skip a code: without the note the cloud gives no data and changes nothing.
   - Two-step sign-in: a new computer needs a code; a trusted one proves itself with a secret kept on it (30 days).
   - A recovery code does the same when the mail can't be reached; each works once.
   ============================================================ */
const LLQA_RULES_V = "v94";
const LLQA_TRUST_KEY = "llqa_trust_v1"; // this computer's secrets: {uid: {tid, s, until}}
const LLQA_MAILWAIT_KEY = "llqa_mail_wait_v1"; // a new sign-in email whose link was not pressed yet: {uid, mail, at}
const LLQA_NOMAIL_KEY = "llqa_signin_hide_v1"; // "1": this computer's sign-in page keeps no email
const LLQA_TRUST_DAYS = 30;
const llqaHex = (buf) => Array.from(new Uint8Array(buf), (b) => ("0" + b.toString(16)).slice(-2)).join("");
const llqaSha = async (t) => llqaHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(t))));
const llqaMailOk = (m) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(String(m || "").trim());
const llqaMailNorm = (m) => String(m || "").trim().toLowerCase();
const llqaMailMadeUp = (m) => String(m || "").toLowerCase().endsWith("@" + LLQA_ACCT_DOMAIN);
const llqaMailMask = (m) => {
  const p = String(m || "").split("@");
  return p.length < 2 ? "" : p[0].slice(0, p[0].length > 4 ? 2 : 1) + "•••" + (p[0].length > 2 ? p[0].slice(-1) : "") + "@" + p[1];
};
// what a sign-in's token says (its time is the sign-in's name in the rules)
const llqaClaims = (tok) => {
  try {
    const p = String(tok).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(Array.from(atob(p + "===".slice((p.length + 3) % 4)), (ch) => "%" + ("0" + ch.charCodeAt(0).toString(16)).slice(-2)).join("")));
  } catch (e) {
    return {};
  }
};
// "Chrome on Windows": how this computer is named in the lists and mails
const llqaThisPc = () => {
  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "Chromebook" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return getBrowser() + (os ? " on " + os : "");
};
const llqaRestCommit = async (writes, tok) => {
  const base = llqaRestBase();
  if (!base) throw { code: "unavailable" };
  let r;
  try {
    r = await fetch(base.replace(/\/$/, "") + ":commit", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify({ writes }) });
  } catch (e) {
    throw { code: "unavailable" };
  }
  if (r.ok) return true;
  throw { code: r.status === 403 ? "permission-denied" : r.status === 409 ? "already-exists" : "unavailable" };
};
const llqaRestName = (path) => "projects/" + fb.db.app.options.projectId + "/databases/(default)/documents/" + path;
const llqaProofWrite = (uid, at, extra, replace) => ({
  update: { name: llqaRestName("proofs/" + uid + "_" + at), fields: { uid: { stringValue: uid }, at: { integerValue: String(at) }, dev: { stringValue: llqaThisPc() }, ...extra } },
  updateTransforms: [{ fieldPath: "made", setToServerValue: "REQUEST_TIME" }],
  ...(replace ? {} : { currentDocument: { exists: false } }),
});

/* ---------- a trusted computer ---------- */
const LLQATrust = (() => {
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(LLQA_TRUST_KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  };
  const write = (o) => {
    try {
      localStorage.setItem(LLQA_TRUST_KEY, JSON.stringify(o));
    } catch (e) {}
  };
  const get = (uid) => {
    const t = read()[uid];
    return t && t.tid && t.s && t.until > Date.now() ? t : null;
  };
  const drop = (uid) => {
    const o = read();
    delete o[uid];
    write(o);
  };
  // this sign-in proven with this computer's secret: "ok" | "no" (the cloud does not know it any more) | "later"
  const prove = async (uid, tok) => {
    const t = get(uid);
    if (!t) return "no";
    const at = Number(llqaClaims(tok).auth_time);
    try {
      const k = await llqaSha(t.s + "." + at);
      await llqaRestCommit([llqaProofWrite(uid, at, { by: { stringValue: "pc" }, tid: { stringValue: t.tid }, k: { stringValue: k } })], tok);
      return "ok";
    } catch (e) {
      if (e && e.code === "already-exists") return "ok";
      if (e && e.code === "permission-denied") {
        drop(uid);
        return "no";
      }
      return "later";
    }
  };
  // right after a code: this computer is trusted for 30 days
  const make = async (uid) => {
    const tid = llqaRandStr(14, "abcdefghjkmnpqrstuvwxyz23456789");
    const s = llqaRandStr(48, "0123456789abcdef");
    const until = Date.now() + LLQA_TRUST_DAYS * 86400000;
    const TS = firebase.firestore.Timestamp;
    await fb.db.collection("trustKeys").doc(uid + "_" + tid).set({ uid, tid, s, until: TS.fromMillis(until), made: TS.fromMillis(Date.now()) });
    const o = read();
    o[uid] = { tid, s, until };
    write(o);
    try {
      await fb.db.collection("adminSecure").doc(uid).set({ pcs: { [tid]: { name: llqaThisPc(), at: Date.now(), until } } }, { merge: true });
    } catch (e) {}
    return tid;
  };
  const forget = async (uid, tid) => {
    await fb.db.collection("trustKeys").doc(uid + "_" + tid).delete();
    try {
      await fb.db.collection("adminSecure").doc(uid).update({ ["pcs." + tid]: firebase.firestore.FieldValue.delete() });
    } catch (e) {}
    const mine = read()[uid];
    if (mine && mine.tid === tid) drop(uid);
  };
  return { get, drop, prove, make, forget };
})();

/* ---------- the second step of a sign-in, and codes ---------- */
const LLQA_CODE_SAY = {
  key: "This CRM's Google key works only from the website, so the script can't use it. In Google Cloud → APIs & Services → Credentials, open the browser key, choose Application restrictions: None, and save.",
  many: "Too many codes were sent. Try again in an hour, or use a recovery code.",
  quota: "The Google account has sent all its mails for today. Use a recovery code.",
  old: "That code no longer works. Ask for a new one.",
  tries: "Five wrong codes. Ask for a new one.",
  service: "The mail service can't sign in to the CRM any more. Set it up again: Settings → My Account → Codes by email.",
  unconfirmed: "Your sign-in email isn't confirmed yet. Confirm it first in My Account.",
  nosecond: "There's no second email yet.",
  signin: "Your sign-in is no longer valid. Sign in again.",
  code: "Give the code first.",
};
const LLQAGuard = (() => {
  let given = { at: 0, until: 0 }; // the last right code in this sign-in
  let off = [];
  let turn = 0;
  const tok = async (fresh) => fb.auth.currentUser.getIdToken(!!fresh);
  const urlOk = (u) => /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(String(u || "")) || (!!window.__LLQA_EMU && /^http:\/\/127\.0\.0\.1:\d+\//.test(String(u || "")));
  // one request to the mail service: {ok, …} or {error, say}
  const call = async (body, url, as) => {
    const a = LLQAAuth.get().acct || {};
    const u = url || a.codeUrl;
    if (!urlOk(u)) return { error: "url", say: "The mail service isn't set up yet." };
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), 40000);
    try {
      const r = await fetch(u, { method: "POST", body: JSON.stringify({ ...body, t: as || (await tok()), d: llqaThisPc() }), signal: ctl ? ctl.signal : undefined, redirect: "follow", credentials: "omit" });
      const txt = await r.text();
      let j = null;
      try {
        j = JSON.parse(txt);
      } catch (e) {}
      // Google's own page instead of an answer: the script isn't open to the CRM (or not allowed to send yet)
      if (!j) return { error: "closed", say: "Google answered with its own page. In the script: Deploy → Manage deployments → Who has access: Anyone — and allow it once." };
      if (j.error === "wrong") return { ...j, say: "Wrong code. " + (j.left === 1 ? "One try left." : j.left + " tries left.") };
      if (j.ok && body.a === "check") given = { at: Number(llqaClaims(await tok()).auth_time), until: Date.now() + 14 * 60000 }; // the next changes need no code of their own (by this computer's own clock: it may be wrong)
      if (j.error === "wait") return { ...j, in: j.in || 30, say: "" };
      if (j.error) return { ...j, say: LLQA_CODE_SAY[j.error] || "The mail service could not do it" + (j.info ? ": " + j.info : ".") };
      return j;
    } catch (e) {
      return { error: "net", say: "The mail service did not answer. Check the internet and try again." };
    } finally {
      clearTimeout(timer);
    }
  };
  // after Google confirmed the password: may this sign-in go on? "ok" | "code" | "later"
  const second = async (u, acct) => {
    if (!acct || !acct.two) return "ok";
    const t = await u.getIdToken();
    if (acct.two !== "always" && LLQATrust.get(u.uid)) {
      const E = llqaEarlyTrust && llqaEarlyTrust.uid === u.uid ? llqaEarlyTrust.p : null;
      llqaEarlyTrust = null;
      const r = await (E || LLQATrust.prove(u.uid, t));
      if (r !== "no") return r;
    }
    // proven before with this same sign-in (the 24/7 runner after a reload)
    try {
      if (await llqaRestGet("proofs/" + u.uid + "_" + llqaClaims(t).auth_time, t)) return "ok";
    } catch (e) {}
    return "code";
  };
  const send = (w, more) => call({ a: "send", w, ...(more || {}) });
  const check = (w, code) => call({ a: "check", w, c: String(code || "").replace(/\D/g, "") });
  // a recovery code: used and taken off the list in one save
  const recover = async (code) => {
    const c0 = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c0.length !== 10) return { error: "wrong", say: "A recovery code has 10 letters and numbers." };
    const u = fb.auth.currentUser;
    const t = await u.getIdToken();
    const at = Number(llqaClaims(t).auth_time);
    const h = await llqaSha(u.uid + "." + c0);
    try {
      await llqaRestCommit(
        [
          llqaProofWrite(u.uid, at, { by: { stringValue: "recovery" }, r: { stringValue: c0 } }, true),
          { update: { name: llqaRestName("adminSecure/" + u.uid), fields: {} }, updateMask: { fieldPaths: ["rec.`" + h + "`"] }, currentDocument: { exists: true } },
        ],
        t,
      );
      given = { at, until: Date.now() + 14 * 60000 };
      return { ok: true };
    } catch (e) {
      return e && e.code === "permission-denied" ? { error: "wrong", say: "That recovery code isn't right, or it was used before." } : { error: "net", say: "No connection to the cloud — check the internet." };
    }
  };
  const isGiven = async () => {
    try {
      return given.until > Date.now() + 20000 && given.at === Number(llqaClaims(await tok()).auth_time);
    } catch (e) {
      return false;
    }
  };
  // while signed in: this sign-in ended from another computer ("Sign out", "Sign out everywhere", switched off)
  const watch = async (uid, acct) => {
    stop();
    if (!acct || !fb.db) return;
    let at = 0;
    try {
      at = Number(llqaClaims(await tok()).auth_time);
    } catch (e) {}
    const end = (why) => {
      stop();
      try {
        sessionStorage.setItem("llqa_signin_msg", why);
      } catch (e) {}
      llqaSignOutAll();
    };
    // v100: teachers, families, team leads and staff too: switched off, or given a new PIN, the page they had open stayed
    // there with everything on it
    if (acct.role !== "superadmin") {
      if (llqaRunnerTab) return;
      const mine = llqaIsPinRole(acct.role) ? "PIN" : "password", changed = "Your " + mine + " was changed by the office. Sign in with the new one.";
      let seen = false;
      try {
        off.push(
          fb.db.collection("accounts").doc(uid).onSnapshot(LLQA_META, (s) => {
            if (s.metadata.fromCache) return;
            if (!s.exists) return seen ? end(changed) : undefined;
            seen = true;
            const a = s.data() || {};
            if (a.active === false) return end("This sign-in is switched off. Ask the office.");
            if (at && Number(a.outAt || 0) > at) end(changed);
          }, () => {}),
        );
      } catch (e) {}
      // a new PIN made by a team lead or a staff role: Google ends the old sign-in; it is asked now and then
      const ask = async () => {
        const u = fb.auth && fb.auth.currentUser;
        if (!u || u.uid !== uid) return;
        try {
          await u.reload();
        } catch (e) {
          if (/user-token-expired|invalid-user-token|user-disabled|user-not-found/.test(String((e && e.code) || ""))) end(changed);
        }
      };
      const id = setInterval(ask, 300000);
      off.push(() => clearInterval(id));
      return;
    }
    let proof = false;
    const now = turn;
    if (acct.key === "owner") llqaSpareWatch((f) => (now === turn ? off.push(f) : f())).catch(() => {});
    try {
      off.push(
        fb.db.collection("accounts").doc(uid).onSnapshot(LLQA_META, (s) => {
          if (!s.exists || s.metadata.fromCache) return;
          const a = s.data() || {};
          if (a.active === false) return end("This sign-in was switched off.");
          if (at && Number(a.outAt || 0) > at) return end("You were signed out from another computer.");
          const cur = LLQAAuth.get();
          if (cur.status === "in" && cur.uid === uid && llqaStable(cur.acct) !== llqaStable({ ...a, uid })) LLQAAuth.set({ acct: { ...a, uid } });
          if (a.two && !proof && at) {
            proof = true;
            let seen = false;
            off.push(
              fb.db.collection("proofs").where("uid", "==", uid).onSnapshot(LLQA_META, (q) => {
                if (q.metadata.fromCache) return;
                const me = q.docs.some((d) => d.id === uid + "_" + at);
                if (me) seen = true;
                else if (seen) end("You were signed out from another computer.");
              }, async (e) => {
                // the cloud ended the listening: is this sign-in's note gone? (it is asked, not assumed)
                if (!/permission/.test(String((e && e.code) || ""))) return;
                for (let i = 0; i < 3; i++) {
                  const r = await llqaRulesAsk("proven", "x", await tok().catch(() => ""));
                  if (r === true) return;
                  if (r === false) return end("You were signed out from another computer.");
                  await new Promise((x) => setTimeout(x, 2000));
                }
              }),
            );
          }
        }, () => {}),
      );
    } catch (e) {}
  };
  const stop = () => {
    turn++;
    off.forEach((f) => {
      try {
        f();
      } catch (e) {}
    });
    off = [];
  };
  // this sign-in's note goes with it (at Logout), and notes of sign-ins older than 45 days
  const leave = async () => {
    const s = LLQAAuth.get();
    if (s.status !== "in" || !s.acct || !s.acct.two || llqaRunnerTab) return;
    stop();
    const at = llqaClaims(await tok()).auth_time;
    await fb.db.collection("proofs").doc(s.uid + "_" + at).delete();
  };
  const tidy = async (uid) => {
    try {
      const q = await fb.db.collection("proofs").where("uid", "==", uid).get();
      const old = q.docs.filter((d) => !/_c$/.test(d.id)).sort((x, y) => (y.data().at || 0) - (x.data().at || 0)).filter((d, i) => i >= 30 || (d.data().at || 0) * 1000 < Date.now() - 45 * 86400000);
      for (const d of old.slice(0, 20)) await d.ref.delete();
    } catch (e) {}
  };
  return { second, call, send, check, recover, isGiven, watch, stop, leave, tidy, urlOk, tok, forgetGiven: () => (given = { at: 0, until: 0 }) };
})();
let llqaEarlyTrust = null; // a trusted computer's proof, started with Google's first answer

/* ---------- a code before a change ---------- */
// true once this person showed it is them: a code from the mail (or a recovery code) in the last minutes. Without codes
// (the mail service isn't set up yet) the change goes on as before
// v97: an instant sign-in opens the CRM before Google confirms it, and in those seconds nobody's settings are known: a code
// that is switched on was not asked for. The change waits for the confirmation
const llqaAcctSure = async () => {
  for (let i = 0; i < 120 && LLQAQuick.held(); i++) await new Promise((r) => setTimeout(r, 100));
  if (!LLQAQuick.held()) return true;
  llqaToast({ kind: "warn", key: "notsure", ttl: 9000, text: "Google has not confirmed your sign-in yet. Check the internet and try again in a moment." });
  return false;
};
const llqaAskCode = async (why) => {
  if (!(await llqaAcctSure())) return false;
  const a = llqaAcct();
  if (!a || a.role !== "superadmin") return true;
  if (!a.codes) return true;
  if (await LLQAGuard.isGiven()) return true;
  return new Promise((resolve) => {
    if (LLQAUI.code) LLQAUI.code.done(false);
    LLQAUI.code = {
      why: String(why || "this change"),
      key: Date.now(),
      done: (ok) => {
        LLQAUI.code = null;
        llqaUIChanged();
        resolve(!!ok);
      },
    };
    llqaUIChanged();
  });
};
// the big changes that ask for a code too, unless the admin switched that off (My Account → Ask for a code before)
const LLQA_CODE_FOR = [
  ["admins", "Adding an admin, switching one off, or a new password for one", true],
  ["restore", "Restoring a backup or resetting the settings"],
  ["copy", "Downloading a full copy of the data"],
  ["pay", "Approving salaries"],
  ["roles", "Changing roles and what each one opens"],
  ["bank", "Changing the bank and payment details families see"],
];
const llqaCodeOn = (a, kind) => {
  const row = LLQA_CODE_FOR.find((x) => x[0] === kind);
  return !!(a && a.role === "superadmin" && a.codes && row) && (!!row[2] || (a.codeFor || {})[kind] !== false);
};
const llqaCodeFor = async (kind, why) => ((await llqaAcctSure()) ? (llqaCodeOn(llqaAcct(), kind) ? llqaAskCode(why) : true) : false);

/* ---------- changing one's own account ---------- */
const llqaAcctSave = async (patch) => {
  const s = LLQAAuth.get();
  if (s.status !== "in") return { error: "Not signed in." };
  try {
    await fb.db.collection("accounts").doc(s.uid).set(patch, { merge: true });
    await LLQAAuth.refresh();
    return { ok: true };
  } catch (e) {
    return { error: /permission/.test(String((e && e.code) || "")) ? "The cloud refused this change. Try again: a new code may be needed." : llqaAuthMsg(e) };
  }
};
const llqaSecureGet = async () => {
  const s = LLQAAuth.get();
  try {
    const d = await fb.db.collection("adminSecure").doc(s.uid).get();
    return d.exists ? d.data() || {} : {};
  } catch (e) {
    return null; // not readable: the newest rules aren't in Firebase yet
  }
};
const llqaSecureSave = async (patch) => {
  const s = LLQAAuth.get();
  try {
    await fb.db.collection("adminSecure").doc(s.uid).set(patch, { merge: true });
    return { ok: true };
  } catch (e) {
    return { error: /permission/.test(String((e && e.code) || "")) ? "The cloud refused this change. Try again: a new code may be needed." : llqaAuthMsg(e) };
  }
};
// the password again, before Google lets the email or the password change. Google wants a sign-in of the last minutes for
// that: it is made beside this one (the CRM's second connection), because two-step sign-in knows this one by its time.
// then: what to do with that fresh sign-in
const llqaBeside = async (pw, then) => {
  const u = fb.auth && fb.auth.currentUser;
  if (!u) return { error: "Not signed in." };
  if (!pw) return { error: llqaAt("Enter your current password.", ["Your current password|Current password"]) };
  const A = llqaMaker();
  try {
    const r = await A.signInWithEmailAndPassword(u.email, String(pw));
    if (then) await then(r.user);
    return { ok: true };
  } catch (e) {
    const m = llqaAuthMsg(e);
    return { error: m === "wrong" ? llqaAt("The current password is wrong.", ["Your current password|Current password"]) : m };
  } finally {
    try {
      await A.signOut();
    } catch (e) {}
  }
};
const llqaSiteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, "");
// the sign-in email as Google has it: {mail, ok (its link was pressed)}
const llqaMyMail = () => {
  const u = fb.auth && fb.auth.currentUser;
  return { mail: (u && u.email) || "", ok: !!(u && u.emailVerified) && !llqaMailMadeUp(u && u.email), madeUp: llqaMailMadeUp(u && u.email) };
};
const llqaMailWait = {
  get: () => {
    try {
      const o = JSON.parse(localStorage.getItem(LLQA_MAILWAIT_KEY) || "null");
      // the link was pressed and this is the new email already: nothing to wait for
      if (o && fb.auth && fb.auth.currentUser && llqaMailNorm(fb.auth.currentUser.email) === o.mail) {
        localStorage.removeItem(LLQA_MAILWAIT_KEY);
        return null;
      }
      return o && o.uid === LLQAAuth.get().uid && Date.now() - o.at < 3 * 86400000 ? o : null;
    } catch (e) {
      return null;
    }
  },
  set: (o) => {
    try {
      if (o) localStorage.setItem(LLQA_MAILWAIT_KEY, JSON.stringify(o));
      else localStorage.removeItem(LLQA_MAILWAIT_KEY);
    } catch (e) {}
  },
};
const llqaSendWithUrl = async (f) => {
  try {
    return await f({ url: llqaSiteUrl() });
  } catch (e) {
    // the site's address isn't on Firebase's list: the mail goes without the "back to the CRM" button
    if (/continue-uri|unauthorized-domain|invalid-dynamic/.test(String((e && e.code) || ""))) return f(undefined);
    throw e;
  }
};
// keep the email as it is: Google sends it a link; pressed, the email is confirmed
const llqaMailConfirm = async () => {
  try {
    await llqaSendWithUrl((s) => fb.auth.currentUser.sendEmailVerification(s));
    return { ok: true };
  } catch (e) {
    return { error: llqaAuthMsg(e) };
  }
};
// another email: the password, the code (once codes are on), then Google's link in the new mailbox
const llqaMailChange = async (mail, pw) => {
  const to = llqaMailNorm(mail);
  const now = llqaMyMail();
  const miss = llqaNeed([[!to, "New email", "Write the new email."], [!pw, "Your current password", "Enter your current password."]]); // v103
  if (miss) return { error: miss };
  if (!llqaMailOk(to)) return { error: llqaAt("Write the whole email address.", ["New email"]) };
  if (llqaMailMadeUp(to)) return { error: llqaAt("Use an address you can open.", ["New email"]) };
  if (to === llqaMailNorm(now.mail)) return { error: llqaAt("That is your email already.", ["New email"]) };
  const r = await llqaBeside(pw);
  if (!r.ok) return r;
  if (!(await llqaAskCode("changing your email"))) return { error: "" };
  const a = llqaAcct();
  if (a && a.codes) {
    const s = await llqaSecureSave({ mailNext: to }); // the codes follow once the link was pressed
    if (!s.ok) return s;
  }
  const v = await llqaBeside(pw, (x) => llqaSendWithUrl((s) => x.verifyBeforeUpdateEmail(to, s)));
  if (!v.ok) return v;
  llqaMailWait.set({ uid: LLQAAuth.get().uid, mail: to, at: Date.now() });
  return { ok: true, mail: to };
};
// was the link pressed meanwhile? "same" | "confirmed" | "changed" (Google ends this sign-in when the email changes)
const llqaMailLook = async () => {
  const u = fb.auth && fb.auth.currentUser;
  if (!u) return "same";
  const before = { mail: u.email, ok: u.emailVerified };
  const w = llqaMailWait.get();
  try {
    await u.reload();
    const n = fb.auth.currentUser;
    if (n && w && llqaMailNorm(n.email) === w.mail) return "changed";
    if (n && !before.ok && n.emailVerified) {
      await n.getIdToken(true);
      return "confirmed";
    }
    return "same";
  } catch (e) {
    return w && /user-token-expired|invalid-user-token|user-not-found/.test(String((e && e.code) || "")) ? "changed" : "same";
  }
};
// the password: the current one, the code, the new one. Google ends every sign-in of this person with it, this one too:
// the next one is with the new password
const llqaPassChange = async (oldS, newS) => {
  const a = llqaAcct();
  if (!a) return { error: "Not signed in." };
  const bad = llqaPassProblem(newS, false);
  if (bad) return { error: llqaAt(bad, ["New password"]) };
  if (String(oldS) === String(newS)) return { error: llqaAt("Choose a password you don't use now.", ["New password"]) };
  const r = await llqaBeside(oldS);
  if (!r.ok) return r;
  if (!(await llqaAskCode("changing your password"))) return { error: "" };
  let fresh = "";
  const v = await llqaBeside(oldS, async (x) => {
    await x.updatePassword(String(newS));
    fresh = await x.getIdToken();
  });
  if (!v.ok) return v;
  await LLQAQuick.end(a.key); // this computer's locked copy was locked with the old one
  await Promise.race([llqaTell("password", fresh), new Promise((x) => setTimeout(x, 4000))]);
  return { ok: true };
};
// when Google last saw the password change (0: not known)
const llqaPassAt = async () => {
  try {
    const E = window.__LLQA_EMU;
    const r = await fetch((E ? "http://" + E.host + ":" + E.auth + "/" : "https://") + "identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(firebaseConfig.apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: await LLQAGuard.tok() }),
    });
    const j = await r.json();
    return Number((j.users && j.users[0] && j.users[0].passwordUpdatedAt) || 0);
  } catch (e) {
    return 0;
  }
};
// a notice in the person's own mailbox (when they want them)
const llqaTell = async (w, as) => {
  try {
    const a = llqaAcct();
    if (!a || !a.codes) return;
    const s = await llqaSecureGet();
    if (s && s.alerts && s.alerts[w === "pc" ? "pc" : "change"] === false) return;
    await LLQAGuard.call({ a: "note", w }, null, as);
  } catch (e) {}
};
// two-step sign-in: "" (off) | "new" (a new computer needs a code) | "always"
const llqaTwoSet = async (mode, trustThis) => {
  const s = LLQAAuth.get();
  const a = s.acct || {};
  if (mode && !a.codes) return { error: "Set up codes by email first." };
  if (!(await llqaAskCode(mode ? "two-step sign-in" : "switching two-step sign-in off"))) return { error: "" };
  if (mode) {
    // the rules really know this sign-in as proven, before the cloud asks for it (nobody is locked out)
    const t = await LLQAGuard.tok();
    let good = false;
    try {
      good = (await llqaRulesAsk("proven", "x", t)) === true;
    } catch (e) {}
    if (!good) return { error: "The cloud doesn't confirm this sign-in yet. Ask for a new code and try once more." };
    if (mode === "new" && trustThis) {
      try {
        if (!LLQATrust.get(s.uid)) await LLQATrust.make(s.uid);
      } catch (e) {
        return { error: "This computer could not be kept as trusted: " + llqaAuthMsg(e) };
      }
    }
  }
  const r = await llqaAcctSave({ two: mode || "" });
  if (r.ok && !mode) llqaTell("twooff");
  return r;
};
// ten recovery codes: shown once, kept scrambled
const llqaRecoveryMake = async () => {
  if (!(await llqaAskCode("new recovery codes"))) return { error: "" };
  const uid = LLQAAuth.get().uid;
  const list = Array.from({ length: 10 }, () => llqaRandStr(10, "ABCDEFGHJKMNPQRSTUVWXYZ23456789"));
  const rec = {};
  for (const x of list) rec[await llqaSha(uid + "." + x)] = true;
  try {
    // the whole list is replaced (the old codes stop working)
    const ref = fb.db.collection("adminSecure").doc(uid);
    const d = await ref.get();
    if (d.exists) await ref.update({ rec, recAt: Date.now() });
    else await ref.set({ rec, recAt: Date.now() });
    return { ok: true, list: list.map((x) => x.slice(0, 5) + "-" + x.slice(5)) };
  } catch (e) {
    return { error: /permission/.test(String((e && e.code) || "")) ? "The cloud refused this. Try again in a minute." : llqaAuthMsg(e) };
  }
};
// every other computer out: with two-step sign-in their notes go (the cloud refuses them at once); without it, sign-ins
// older than this moment stop counting — this one is made anew with the password
const llqaOutAll = async (pw, forget) => {
  const s = LLQAAuth.get();
  const a = s.acct || {};
  if (!a.two) {
    const r0 = await llqaBeside(pw);
    if (!r0.ok) return r0;
  }
  if (!(await llqaAskCode("signing out everywhere"))) return { error: "" };
  try {
    if (a.two) {
      const at = Number(llqaClaims(await LLQAGuard.tok()).auth_time);
      const q = await fb.db.collection("proofs").where("uid", "==", s.uid).get();
      for (const d of q.docs) if (d.id !== s.uid + "_" + at && !/_c$/.test(d.id)) await d.ref.delete();
      if (forget) {
        const sec = (await llqaSecureGet()) || {};
        for (const tid of Object.keys(sec.pcs || {})) await LLQATrust.forget(s.uid, tid);
      }
    } else {
      // Google's own clock (the token just made): sign-ins older than that stop counting, this one is made anew right after
      const now = Number(llqaClaims(await LLQAGuard.tok(true)).iat);
      LLQAGuard.stop();
      const u = fb.auth.currentUser;
      await fb.db.collection("accounts").doc(s.uid).set({ outAt: now }, { merge: true });
      await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, String(pw)));
      LLQAGuard.forgetGiven();
      await LLQAAuth.refresh();
      LLQAGuard.watch(s.uid, a);
    }
    llqaTell("out");
    return { ok: true };
  } catch (e) {
    return { error: llqaAuthMsg(e) };
  }
};
// a short name to sign in with, instead of the whole email (optional)
const llqaLoginNameKey = (n) => "u-" + llqaKeySan(n);
const llqaLoginNameSet = async (name) => {
  const s = LLQAAuth.get();
  const a = s.acct || {};
  const n = String(name || "").trim();
  const k = n ? llqaLoginNameKey(n) : "";
  if (n && (n.length < 4 || k === "u-x" || !/^[a-z0-9][a-z0-9._ -]{3,29}$/i.test(n))) return { error: llqaAt("Use 4 to 30 letters or numbers.", ["Login name#2|Login name"]) };
  if (n && llqaLgnPid(n)) return { error: llqaAt("That looks like a family's Parent ID. Choose another name.", ["Login name#2|Login name"]) };
  if (!(await llqaAskCode("your login name"))) return { error: "" };
  try {
    const old = a.login ? llqaLoginNameKey(a.login) : "";
    if (k && k !== old) {
      const taken = await llqaLoginGet(k);
      if (taken && taken.uid !== s.uid) return { error: llqaAt("Someone else signs in with that name.", ["Login name#2|Login name"]) };
    }
    const b = fb.db.batch();
    if (k) b.set(fb.db.collection("logins").doc(k), { id: k, email: llqaMyMail().mail, uid: s.uid, at: new Date().toISOString() });
    if (old && old !== k) b.delete(fb.db.collection("logins").doc(old));
    b.set(fb.db.collection("accounts").doc(s.uid), { login: n }, { merge: true });
    await b.commit();
    await LLQAAuth.refresh();
    return { ok: true };
  } catch (e) {
    return { error: llqaAuthMsg(e) };
  }
};
/* ---------- v94.2: the emergency sign-in ----------
   A spare admin of the owner's for the day they can't get in (the mailbox lost, no codes coming): an email and a password
   that is hard to guess. It opens the CRM without a code, so the password is its only lock. Google keeps it scrambled:
   nobody can read it, and it is in no file. It is set once: nothing in the CRM shows it afterwards, no list and no
   computer; which one it is stands in the owner's private settings, and the owner is told when it was used. */
const LLQA_SPARE_SEEN = "llqa_spare_seen_v1";
const llqaSpareNew = () => [0, 1, 2, 3].map(() => llqaRandStr(5, "abcdefghjkmnpqrstuvwxyz23456789")).join("-");
const llqaSpareWeak = (pw, words) => (String(pw || "").length < 14 || llqaPassStrength(pw, words)[0] < 3 ? "Too easy to guess for a sign-in that opens everything. Take the suggested one, or five words that don't belong together." : "");
const llqaSpareWords = (mail) => [String(mail || "").split("@")[0], (llqaAcct() || {}).name];
const llqaSpareMake = async (mail, pw) => {
  const s = LLQAAuth.get();
  const a = s.acct || {};
  const to = llqaMailNorm(mail);
  if (a.key !== "owner") return { error: "Only the owner can make it." };
  if (!llqaMailOk(to) || llqaMailMadeUp(to)) return { error: llqaAt("Write the whole email address.", ["Email"]) };
  if (to === llqaMailNorm(llqaMyMail().mail)) return { error: llqaAt("That is your own sign-in. Use another email for this one.", ["Email"]) };
  const weak = llqaSpareWeak(pw, llqaSpareWords(to));
  if (weak) return { error: llqaAt(weak, ["Password"]) };
  if (!(await llqaAskCode("an emergency sign-in"))) return { error: "" };
  const A = llqaMaker();
  let made = null;
  try {
    made = await A.createUserWithEmailAndPassword(to, String(pw));
    const uid = made.user.uid;
    const b = fb.db.batch();
    b.set(fb.db.collection("accounts").doc(uid), { id: uid, role: "superadmin", key: "a-" + llqaRandStr(8, "abcdefghjkmnpqrstuvwxyz23456789"), name: "Super Admin", active: true, spare: true, createdAt: new Date().toISOString() });
    b.set(fb.db.collection("adminSecure").doc(s.uid), { spare: { uid, mail: to, at: Date.now() } }, { merge: true });
    await b.commit();
    LLQAGuard.watch(s.uid, a);
    return { ok: true };
  } catch (e) {
    try {
      if (made) await made.user.delete();
    } catch (x) {}
    return { error: /email-already-in-use/.test(String((e && e.code) || "")) ? llqaAt("This email has a sign-in already. Use another one.", ["Email"]) : llqaAuthMsg(e) };
  } finally {
    try {
      await A.signOut();
    } catch (x) {}
  }
};
// its password: the present one, then the new one
const llqaSparePass = async (sp, old, pw) => {
  const miss = llqaNeed([[!old, "Present password", "Enter its present password."], [!pw, "New password", "Write the new password."]]); // v103
  if (miss) return { error: miss };
  const weak = llqaSpareWeak(pw, llqaSpareWords(sp.mail));
  if (weak) return { error: llqaAt(weak, ["New password"]) };
  if (!(await llqaAskCode("the emergency password"))) return { error: "" };
  const A = llqaMaker();
  try {
    const r = await A.signInWithEmailAndPassword(sp.mail, String(old));
    await r.user.updatePassword(String(pw));
    return { ok: true };
  } catch (e) {
    const m = llqaAuthMsg(e);
    return { error: m === "wrong" ? llqaAt("Its present password is wrong.", ["Present password"]) : m };
  } finally {
    try {
      await A.signOut();
    } catch (x) {}
  }
};
const llqaSpareUsed = (acct) => fb.db.collection("accounts").doc(acct.uid || acct.id).set({ usedAt: Date.now(), usedOn: llqaThisPc() }, { merge: true }).catch(() => {});
// the owner is told once on each computer that it was used, and can switch it off there (nothing of it stands in the CRM)
const llqaSpareOff = async (sp) => {
  if (!confirm("Switch the emergency sign-in off? It opens nothing any more, and whoever uses it now is signed out. You can then set a new one in My Account.")) return;
  if (!(await llqaAskCode("switching the emergency sign-in off"))) return;
  const s = LLQAAuth.get();
  try {
    const b = fb.db.batch();
    b.set(fb.db.collection("accounts").doc(sp.uid), { active: false }, { merge: true });
    b.update(fb.db.collection("adminSecure").doc(s.uid), { spare: firebase.firestore.FieldValue.delete() });
    await b.commit();
    llqaToast({ kind: "info", ttl: 9000, text: "✓ The emergency sign-in is off." });
  } catch (e) {
    llqaToast({ kind: "warn", ttl: 9000, text: "It was not switched off: " + llqaAuthMsg(e) });
  }
};
const llqaSpareWatch = async (keep) => {
  const s = await llqaSecureGet();
  const sp = s && s.spare;
  if (!sp || !sp.uid) return;
  keep(
    fb.db.collection("accounts").doc(sp.uid).onSnapshot((d) => {
      const x = d.exists ? d.data() || {} : {};
      if (d.metadata.fromCache || !x.usedAt || x.active === false || x.usedAt < Date.now() - 30 * 86400000) return;
      try {
        if (x.usedAt <= Number(localStorage.getItem(LLQA_SPARE_SEEN) || 0)) return;
        localStorage.setItem(LLQA_SPARE_SEEN, String(x.usedAt));
      } catch (e) {}
      llqaToast({ kind: "warn", key: "spare", sticky: true, text: "The emergency sign-in was used: " + llqaAccWhen(x.usedAt) + (x.usedOn ? ", " + x.usedOn : "") + ". Was it you?", actions: [{ label: "It was me", tone: "accent", run: () => {} }, { label: "No, switch it off", tone: "danger", run: () => llqaSpareOff(sp) }] });
    }, () => {}),
  );
};
// after a sign-in with a new email: the login name points to it, the codes go to it, the owner's public note keeps no email
const llqaMailSettled = async (uid, acct) => {
  try {
    if (!acct || acct.role !== "superadmin") return;
    const u = fb.auth.currentUser;
    const mail = llqaMailNorm(u && u.email);
    const w = llqaMailWait.get();
    if (w && w.mail === mail) llqaMailWait.set(null);
    if (acct.key === "owner") {
      const L = await llqaLoginGet("owner");
      if (L && L.email) await fb.db.collection("logins").doc("owner").set({ id: "owner", uid, at: L.at || new Date().toISOString(), byMail: true }).catch(() => {});
    }
    if (acct.codes) {
      const s = await llqaSecureGet();
      if (s && s.mailNext && s.mailNext === mail && u.emailVerified) {
        await u.getIdToken(true);
        await fb.db.collection("adminSecure").doc(uid).set({ mail, mailNext: "" }, { merge: true });
        llqaTell("email");
      }
    }
    if (acct.login) {
      const k = llqaLoginNameKey(acct.login);
      const L = await llqaLoginGet(k);
      if (L && llqaMailNorm(L.email) !== mail) await fb.db.collection("logins").doc(k).set({ ...L, email: mail }).catch(() => {});
    }
  } catch (e) {}
};

/* ---------- the mail service and the database's rules ---------- */
const llqaFileStamp = () => {
  try {
    return (document.querySelector('script[src*="account.js"]').src.match(/\?v=(\d+)/) || [])[1] || "";
  } catch (e) {
    return "";
  }
};
const llqaSiteFile = async (path) => {
  const r = await fetch(path + "?vc=" + (llqaFileStamp() || Date.now()), { cache: "no-store" });
  if (!r.ok) throw new Error("later");
  return r.text();
};
// the rules to paste in Firebase, with the owner's own sign-in number in them
const llqaRulesText = async () => {
  const t = await llqaSiteFile("firestore.rules");
  const L = await llqaLoginGet("owner");
  if (!L || !L.uid) throw new Error("The owner's sign-in was not found.");
  return t.split("OWNER_UID").join(L.uid);
};
// are the newest rules in Firebase? true | false | null (no answer)
const llqaRulesAsk = async (what, x, tok) => {
  const base = llqaRestBase();
  if (!base) return null;
  try {
    const r = await fetch(base + "rulesCheck/" + LLQA_RULES_V + "/" + what + "/" + x, tok ? { headers: { Authorization: "Bearer " + tok } } : undefined);
    return r.status === 404 ? true : r.status === 403 ? false : null;
  } catch (e) {
    return null;
  }
};
const llqaRulesCheck = async () => {
  const t = await LLQAGuard.tok();
  const on = await llqaRulesAsk("on", "x", t);
  if (on !== true) return on;
  const all = await Promise.all([llqaRulesAsk("hash", await llqaSha("llqa"), t), llqaRulesAsk("at", String(llqaClaims(t).auth_time), t)]);
  return all.every((x) => x === true) ? true : all.some((x) => x === null) ? null : false;
};
// the script to paste in Google: made with a sign-in of its own (it may only note that a code was right)
const llqaServiceMake = async () => {
  if ((await llqaRulesCheck()) !== true) return { error: "The CRM's security update isn't done yet. Try again later." };
  if (!llqaMyMail().ok) return { error: "Confirm your sign-in email first: the codes go there." };
  if (!(await llqaAskCode("a new mail service"))) return { error: "" };
  const me = llqaAcct();
  const email = "mail-service-" + llqaRandStr(8, "abcdefghjkmnpqrstuvwxyz23456789") + "@" + LLQA_ACCT_DOMAIN;
  const pass = llqaRandStr(40, "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789");
  const A = llqaMaker();
  let made = null;
  try {
    const src = await llqaSiteFile("mail-service/Code.gs");
    made = await A.createUserWithEmailAndPassword(email, pass);
    await fb.db.collection("accounts").doc(made.user.uid).set({ id: made.user.uid, role: "mailer", key: "mailer", name: "Mail service", active: true, createdAt: new Date().toISOString(), createdBy: (me && me.name) || "" });
    const fill = { __KEY__: firebaseConfig.apiKey, __PROJECT__: firebaseConfig.projectId, __MAIL__: email, __PASS__: pass };
    let text = src;
    Object.keys(fill).forEach((k) => (text = text.split(k).join(fill[k])));
    return { ok: true, text, uid: made.user.uid };
  } catch (e) {
    try {
      if (made) await made.user.delete();
    } catch (x) {}
    return { error: llqaAuthMsg(e) };
  } finally {
    try {
      await A.signOut();
    } catch (x) {}
  }
};
// the address Google gave the script: asked for a sign of life, then a test code
const llqaServiceTest = async (url) => {
  const u = String(url || "").trim();
  if (/\/dev$/.test(u)) return { error: "url", say: llqaAt("That is the test address (it ends in /dev). Copy the Web app URL that ends in /exec.", ["Web app URL"]) };
  if (!LLQAGuard.urlOk(u)) return { error: "url", say: llqaAt("Paste the Web app URL. It starts with https://script.google.com/macros/s/ and ends in /exec.", ["Web app URL"]) };
  return LLQAGuard.call({ a: "send", w: "test" }, u);
};
const llqaServiceDone = async (url, code) => {
  const u = String(url || "").trim();
  const r = await LLQAGuard.call({ a: "check", w: "test", c: String(code || "").replace(/\D/g, "") }, u);
  if (!r.ok) return r;
  const s = await llqaSecureSave({ mail: llqaMailNorm(llqaMyMail().mail), mailNext: "" });
  if (!s.ok) return { error: "save", say: s.error };
  const a = await llqaAcctSave({ codeUrl: u, codes: true });
  if (!a.ok) return { error: "save", say: a.error };
  // mail services made before (a script pasted earlier) stop working
  try {
    const q = r.svc ? await fb.db.collection("accounts").where("role", "==", "mailer").get() : { docs: [] };
    for (const d of q.docs) if (d.id !== r.svc && (d.data() || {}).active !== false) await d.ref.set({ active: false }, { merge: true });
  } catch (e) {}
  return { ok: true };
};

/* ---------- signing out by itself ---------- */
// an admin's own choice (My Account): out after so many minutes without use, with a minute's warning
const LLQAIdle = (() => {
  let last = Date.now(),
    said = 0;
  const hit = () => {
    last = Date.now();
    if (said) {
      said = 0;
      LLQAUI.toasts.filter((t) => t.key === "idle").forEach((t) => llqaDismiss(t.id));
    }
  };
  try {
    if (typeof window !== "undefined") {
      ["pointerdown", "keydown", "wheel", "touchstart"].forEach((n) => window.addEventListener(n, hit, { passive: true, capture: true }));
      setInterval(() => {
        const a = llqaAcct();
        const m = Number(a && a.idle) || 0;
        if (!m || a.role !== "superadmin" || llqaRunnerTab) {
          last = Date.now();
          return;
        }
        const left = last + m * 60000 - Date.now();
        if (left <= 0) {
          try {
            sessionStorage.setItem("llqa_signin_msg", "You were signed out after " + m + " minutes without use.");
          } catch (e) {}
          return llqaSignOutAll();
        }
        if (left <= 60000 && !said) {
          said = 1;
          llqaToast({ kind: "warn", key: "idle", sticky: true, text: "You will be signed out in a minute: nobody has used this computer for a while.", actions: [{ label: "Stay signed in", tone: "accent", run: hit }] });
        }
      }, 5000);
    }
  } catch (e) {}
  return { hit };
})();

// Settings → My Account
const llqaOpenAccount = () => {
  window.__llqaSettingsSection = "account";
  const app = LLQAApp.ctx || {};
  if (typeof app.setPage === "function") app.setPage("settings");
  window.dispatchEvent(new Event("llqa-settings"));
};
/* ---------- a computer this admin never used before ---------- */
const LLQA_PCSEEN_KEY = "llqa_pc_seen_v1";
const llqaPcSeen = (acct, coded) => {
  try {
    if (!acct || acct.role !== "superadmin") return;
    const o = JSON.parse(localStorage.getItem(LLQA_PCSEEN_KEY) || "{}") || {};
    const id = String(acct.uid || acct.id || acct.key);
    const known = !!o[id];
    o[id] = Date.now();
    localStorage.setItem(LLQA_PCSEEN_KEY, JSON.stringify(o));
    if (!known && acct.codes) setTimeout(() => llqaTell("pc"), 6000);
  } catch (e) {}
};
