/* ============================================================
   v94: Settings → My Account — an admin's own sign-in, all in one place
   The email, a login name, the password, two-step sign-in, recovery codes, the computers, alerts and what asks for a
   code; and what makes codes work, the academy's mail service. (The database's rules stand in System Health.)
   ============================================================ */
const llqaAccBtn = (label, onClick, opt) => llqaMini(label, onClick, { big: true, ...(opt || {}) });
const llqaAccText = (t, col, key, st) => React.createElement("div", { key, style: { color: col || c.textSec, fontSize: 12, lineHeight: 1.55, ...(st || {}) } }, t);
const llqaAccMsg = (m) => (m && m.t ? React.createElement("div", { key: "msg", role: m.ok ? "status" : "alert", style: { color: m.ok ? c.success : c.danger, fontSize: 12, lineHeight: 1.5, fontWeight: 600 } }, m.t) : null);
const llqaAccBox = (kids, key) => React.createElement("div", { key, style: { display: "grid", gap: 12, padding: 14, margin: "4px 0 14px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 10 } }, kids);
// fields side by side, in even columns (one under the other on a phone)
const llqaAccGrid = (kids, key) => React.createElement("div", { key, style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(230px, 100%), 1fr))", gap: 12, maxWidth: 840 } }, ...kids);
const llqaAccLine = (kids, key) => React.createElement("div", { key, style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } }, kids);
const llqaAccDay = (ms) => (ms ? new Date(ms).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric" }) : "");
const llqaAccWhen = (ms) => (ms ? new Date(ms).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) + " PKT" : "");
const LLQAAccField = ({ label, value, onChange, type, auto, hint, onEnter, mode, max, width, id }) =>
  React.createElement(
    "label",
    { style: { display: "block", flex: "1 1 " + (width || 220) + "px", minWidth: 0 } },
    React.createElement("span", { style: { display: "block", color: c.textSec, fontSize: 11.5, fontWeight: 600, marginBottom: 5 } }, label),
    React.createElement("input", {
      id,
      "aria-label": label,
      type: type || "text",
      value: value || "",
      autoComplete: auto || "off",
      autoCapitalize: "none",
      inputMode: mode,
      maxLength: max || 120,
      spellCheck: false,
      onChange: (e) => onChange(e.target.value),
      onKeyDown: (e) => {
        if (e.key === "Enter" && onEnter) onEnter();
      },
      style: { ...llqaFieldStyle },
    }),
    hint ? React.createElement("span", { style: { display: "block", color: c.textMuted, fontSize: 11, marginTop: 4, lineHeight: 1.45 } }, hint) : null,
  );
// a password with its eye (the sign-in's own field), as wide as the others
const LLQAAccPass = ({ label, value, onChange, onEnter, isNew }) =>
  React.createElement("div", { style: { flex: "1 1 220px", minWidth: 0 } }, React.createElement(LLQAAccSecret, { label, value, onChange, onEnter, isNew }));
const LLQAAccSecret = ({ label, value, onChange, onEnter, isNew }) => {
  const [show, setShow] = React.useState(false);
  return React.createElement(
    "label",
    { style: { display: "block" } },
    React.createElement("span", { style: { display: "block", color: c.textSec, fontSize: 11.5, fontWeight: 600, marginBottom: 5 } }, label),
    React.createElement(
      "span",
      { style: { display: "flex", alignItems: "stretch" } },
      React.createElement("input", {
        type: show ? "text" : "password",
        value: value || "",
        autoComplete: isNew ? "new-password" : "current-password",
        maxLength: 128,
        spellCheck: false,
        onChange: (e) => onChange(e.target.value),
        onKeyDown: (e) => {
          if (e.key === "Enter" && onEnter) onEnter();
        },
        style: { ...llqaFieldStyle, flex: 1, minWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
      }),
      React.createElement(
        "button",
        {
          type: "button",
          "data-llqa-plain": "",
          "aria-label": (show ? "Hide " : "Show ") + label.toLowerCase(),
          "aria-pressed": show,
          onClick: (e) => {
            e.preventDefault();
            setShow(!show);
          },
          style: { flex: "0 0 40px", display: "flex", alignItems: "center", justifyContent: "center", background: c.bgInput, border: "1px solid " + c.border, borderLeft: "none", borderTopRightRadius: 6, borderBottomRightRadius: 6, color: c.textSec, cursor: "pointer" },
        },
        React.createElement(show ? LLQAEyeOff : Eye, { size: 16 }),
      ),
    ),
  );
};
// how hard a password is to guess: 0 too short … 4 strong
const llqaPassStrength = (pw, words) => {
  const s = String(pw || "");
  if (s.length < 8) return [0, "Too short"];
  const low = s.toLowerCase();
  let n = (s.length >= 10) + (s.length >= 13) + (s.length >= 16);
  n += /[a-z]/.test(s) && /[A-Z]/.test(s) ? 1 : 0;
  n += /\d/.test(s) ? 1 : 0;
  n += /[^A-Za-z0-9]/.test(s) ? 1 : 0;
  if (/(.)\1\1|0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf|passw|admin|quran|llqa|academy|pakistan/.test(low)) n -= 2;
  if ((words || []).some((w) => w && w.length > 3 && low.includes(String(w).toLowerCase()))) n -= 2;
  if (new Set(low).size < 6) n -= 2;
  return n >= 5 ? [4, "Strong"] : n >= 3 ? [3, "Good"] : n >= 2 ? [2, "Could be stronger"] : [1, "Easy to guess"];
};
const LLQAAccStrength = ({ pw, words }) => {
  if (!pw) return null;
  const [n, t] = llqaPassStrength(pw, words);
  const col = n >= 3 ? c.success : n === 2 ? c.warn : c.danger;
  return React.createElement(
    "div",
    { style: { display: "flex", alignItems: "center", gap: 10, maxWidth: 420 }, role: "status" },
    React.createElement("div", { "aria-hidden": true, style: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 4, flex: 1 } }, [1, 2, 3, 4].map((i) => React.createElement("i", { key: i, style: { height: 4, borderRadius: 2, background: i <= Math.max(1, n) ? col : c.border } }))),
    React.createElement("span", { style: { color: col, fontSize: 11.5, fontWeight: 600, whiteSpace: "nowrap" } }, t),
  );
};
// one setting: an icon, its name and what it is now, its buttons; what opens under it
const LLQAAccRow = ({ icon, label, value, note, tone, children, open, last }) =>
  React.createElement(
    "div",
    { style: { borderBottom: last && !open ? "none" : "1px solid " + c.border } },
    React.createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: 12, padding: "13px 0", flexWrap: "wrap" } },
      React.createElement("span", { "aria-hidden": true, style: { width: 32, height: 32, borderRadius: 9, flexShrink: 0, display: "grid", placeItems: "center", background: c.bgDeep, border: "1px solid " + c.border, color: c.textSec } }, React.createElement(llqaIcon(icon), { size: 15 })),
      React.createElement(
        "div",
        { style: { flex: "1 1 200px", minWidth: 0 } },
        React.createElement("div", { style: { color: c.textSec, fontSize: 11.5 } }, label),
        React.createElement("div", { style: { color: c.text, fontSize: 13.5, fontWeight: 600, marginTop: 1, overflowWrap: "anywhere" } }, value),
        note ? React.createElement("div", { style: { color: tone || c.textMuted, fontSize: 11.5, marginTop: 2, lineHeight: 1.45 } }, note) : null,
      ),
      React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } }, children),
    ),
    open || null,
  );
const llqaAccSwitch = (label, desc, value, onChange, key, off) =>
  React.createElement(
    "div",
    { key, style: { display: "flex", alignItems: "center", gap: 14, padding: "11px 0", borderBottom: "1px solid " + c.border } },
    React.createElement("div", { style: { flex: 1, minWidth: 0 } }, React.createElement("div", { style: { color: c.text, fontSize: 12.5, fontWeight: 600 } }, label), desc ? React.createElement("div", { style: { color: c.textSec, fontSize: 11.5, marginTop: 2, lineHeight: 1.45 } }, desc) : null),
    React.createElement("div", { style: { flexShrink: 0, opacity: off ? 0.4 : 1 } }, value === "always" ? React.createElement(Badge, { text: "Always", color: "success" }) : React.createElement(Toggle, { value: !!value, onChange, label, disabled: off })),
  );
const LLQAAvatar = ({ photo, name, size }) =>
  React.createElement(
    "span",
    { "aria-hidden": true, style: { width: size, height: size, borderRadius: size / 3.2, flexShrink: 0, overflow: "hidden", display: "grid", placeItems: "center", background: c.gradientPrimary, color: c.accentText, fontSize: size * 0.4, fontWeight: 700 } },
    photo ? React.createElement("img", { src: photo, alt: "", style: { width: "100%", height: "100%", objectFit: "cover" } }) : llqaTxt(name || "A").charAt(0).toUpperCase(),
  );
// a photo made small (160 × 160) before it is kept
const llqaPhotoSmall = (file) =>
  new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error("Choose a picture."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const s = Math.min(img.width, img.height);
      const cv = document.createElement("canvas");
      cv.width = cv.height = 160;
      const g = cv.getContext("2d");
      g.fillStyle = "#FFFFFF";
      g.fillRect(0, 0, 160, 160);
      g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
      res(cv.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => rej(new Error("This picture can't be read."));
    img.src = url;
  });

/* ---------- the code window (above everything) ---------- */
const LLQACodeInput = ({ value, onChange, onFull, inputRef, disabled }) =>
  React.createElement("input", {
    ref: inputRef,
    type: "text",
    inputMode: "numeric",
    autoComplete: "one-time-code",
    "aria-label": "6-digit code",
    placeholder: "000000",
    value,
    disabled,
    maxLength: 12,
    onChange: (e) => {
      const v = e.target.value.replace(/\D/g, "").slice(0, 6);
      onChange(v);
      if (v.length === 6 && value.length < 6) onFull(v);
    },
    onKeyDown: (e) => {
      if (e.key === "Enter" && value.length === 6) onFull(value);
    },
    style: { ...llqaFieldStyle, width: 230, padding: "12px 14px", fontSize: 26, lineHeight: 1.2, fontWeight: 700, letterSpacing: 9, textAlign: "center", fontVariantNumeric: "tabular-nums" },
  });
const LLQACodeWin = ({ why, done }) => {
  const [to, setTo] = useState("");
  const [code, setCode] = useState("");
  const [rec, setRec] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [next, setNext] = useState(0);
  const [second, setSecond] = useState(false);
  const [soon, setSoon] = useState(false);
  const ref = React.useRef(null);
  const alive = React.useRef(true);
  const focus = () => setTimeout(() => ref.current && ref.current.focus(), 50);
  const send = async (b) => {
    setBusy("send");
    setMsg("");
    const r = await LLQAGuard.send("change", b ? { b: true } : null);
    if (!alive.current) return;
    setBusy("");
    if (r.ok) setTo(r.to);
    else if (r.error !== "wait") setMsg(r.say);
    setNext(r.ok ? 30 : r.error === "wait" ? r.in : 0);
    setSoon(r.error === "wait"); // one was sent moments ago (and used): the next goes out by itself
    focus();
  };
  useEffect(() => {
    send();
    llqaSecureGet().then((s) => alive.current && setSecond(!!(s && s.mailB)));
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!next) return;
    const t = setTimeout(() => {
      setNext(next - 1);
      if (next === 1 && soon) send();
    }, 1000);
    return () => clearTimeout(t);
  }, [next]);
  // the keyboard stays in this window: Escape is Cancel, Tab goes round in it; afterwards it is back where it was
  useEffect(() => {
    const was = document.activeElement;
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return done(false);
      }
      if (e.key !== "Tab") return;
      const w = document.querySelector("[data-llqa-code]");
      const l = w ? [...w.querySelectorAll("button, input")].filter((x) => !x.disabled) : [];
      if (!l.length) return;
      const i = l.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i < 0 || i === l.length - 1) {
        e.preventDefault();
        l[e.shiftKey ? l.length - 1 : 0].focus();
      }
    };
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      try {
        if (was && was.focus && document.contains(was)) was.focus();
      } catch (e) {}
    };
  }, []);
  const go = async (v) => {
    if (busy) return;
    setBusy("check");
    setMsg("");
    const r = rec ? await LLQAGuard.recover(v) : await LLQAGuard.check("change", v);
    if (!alive.current) return;
    if (r.ok) return done(true);
    setBusy("");
    if (!rec) setCode("");
    setMsg(r.say);
    focus();
  };
  return llqaShell(
    rec ? "Enter a recovery code" : "Enter the code",
    "Needed for " + why + ".",
    React.createElement(
      "div",
      { style: { display: "grid", gap: 14, justifyItems: "start" } },
      llqaAccText(rec ? "Type one of the ten codes you saved. Each one works once." : busy === "send" ? "Sending a 6-digit code to your email…" : soon && next ? "A code goes out to your email in " + next + " seconds." : to ? "We sent a 6-digit code to " + to + ". It works for 10 minutes." : "A code from your email shows that it is you.", null, "t", { fontSize: 13 }),
      rec
        ? React.createElement(LLQAAccField, { label: "Recovery code", value: code, onChange: (v) => setCode(v.toUpperCase()), onEnter: () => go(code), max: 14 })
        : React.createElement(LLQACodeInput, { value: code, onChange: setCode, onFull: go, inputRef: ref, disabled: busy === "check" }),
      msg ? llqaAccMsg({ t: msg }) : null,
      llqaAccLine(
        [
          rec ? null : llqaMini(next ? "New code in " + next + " s" : "Send a new code", () => send(), { key: "n", disabled: !!busy || next > 0 }),
          rec || !second ? null : llqaMini("Send it to my second email", () => send(true), { key: "b", disabled: !!busy || next > 0 }),
          llqaMini(rec ? "Use the code from the mail" : "Use a recovery code", () => { setRec(!rec); setCode(""); setMsg(""); focus(); }, { key: "r" }),
        ],
        "l",
      ),
    ),
    [llqaAccBtn("Cancel", () => done(false), { key: "x" }), llqaAccBtn(busy === "check" ? "Checking…" : "Confirm", () => go(code), { key: "ok", solid: true, tone: "accent", disabled: !!busy || (rec ? code.replace(/[^A-Z0-9]/g, "").length !== 10 : code.length !== 6) })],
    { z: 1500, width: 460, onClose: () => done(false), attrs: { role: "dialog", "aria-modal": "true", "aria-label": rec ? "Enter a recovery code" : "Enter the code", "data-llqa-code": "" } },
  );
};

// a part of Settings whose changes ask for a code: it reads as before; the code (or a press on anything in it) opens it for
// 14 minutes, or until the page is left
const LLQACodeGate = ({ kind, why, text, children }) => {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), 14 * 60000);
    return () => clearTimeout(t);
  }, [open]);
  const shut = !open && llqaCodeOn(llqaAcct(), kind);
  const ask = async () => {
    if (await llqaCodeFor(kind, why)) setOpen(true);
  };
  return React.createElement(
    React.Fragment,
    null,
    shut
      ? React.createElement(
          "div",
          { key: "bar", style: { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 14px", marginBottom: 14, background: c.bgCard, border: "1px solid " + c.border, borderRadius: 10 } },
          React.createElement("span", { "aria-hidden": "true", style: { color: c.accent, display: "flex" } }, React.createElement(llqaIcon("lock"), { size: 16 })),
          React.createElement("span", { style: { flex: "1 1 200px", color: c.text, fontSize: 12.5 } }, text),
          llqaAccBtn("Open for changes", ask, { tone: "accent", solid: true }),
        )
      : null,
    React.createElement("div", { key: "in", onClick: shut ? ask : undefined }, React.createElement("div", shut ? { inert: "" } : null, children)),
  );
};
/* ---------- what this section reads ---------- */
const llqaUseAuth = () => {
  const [, bump] = useState(0);
  useEffect(() => LLQAAuth.sub(() => bump((n) => n + 1)), []);
  return LLQAAuth.get();
};
// the private settings as they are now: null while loading, false when the cloud refuses (the newest rules are missing)
const llqaUseSecure = (uid, on) => {
  const [s, setS] = useState(null);
  useEffect(() => {
    if (!uid || !on) return setS(on === false ? {} : null);
    try {
      return fb.db.collection("adminSecure").doc(uid).onSnapshot((d) => setS(d.exists ? d.data() || {} : {}), () => setS(false));
    } catch (e) {
      setS(false);
    }
  }, [uid, on]);
  return s;
};
const llqaUseProofs = (uid, on) => {
  const [l, setL] = useState([]);
  useEffect(() => {
    if (!uid || !on) return setL([]);
    try {
      return fb.db.collection("proofs").where("uid", "==", uid).onSnapshot((q) => setL(q.docs.filter((d) => !/_c$/.test(d.id)).map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0))), () => setL([]));
    } catch (e) {}
  }, [uid, on]);
  return l;
};

/* ---------- the section ---------- */
const LLQA_ACC_SOON = "This starts once the CRM's security update is done."; // the newest database rules aren't in Firebase yet
const LLQAMyAccount = () => {
  const S = llqaUseAuth();
  const a = S.acct || {};
  const uid = S.uid;
  const [rules, setRules] = useState(null); // the newest database rules: true | false | null (asking)
  const [mail, setMail] = useState(llqaMyMail());
  const [wait, setWait] = useState(llqaMailWait.get());
  const [open, setOpen] = useState(""); // which form is open
  const [at, setAt] = useState(0);
  const sec = llqaUseSecure(uid, rules === null ? undefined : rules === true);
  const proofs = llqaUseProofs(uid, !!a.two);
  const askRules = async () => {
    const r = await llqaRulesCheck();
    if (r !== null) setRules(r);
    return r;
  };
  const look = async () => {
    const w = llqaMailWait.get();
    const r = await llqaMailLook();
    if (r === "changed") {
      const m = (w && w.mail) || "";
      if (m) llqaLgnLast.set(llqaLgnMail(m, a.key));
      try {
        sessionStorage.setItem("llqa_signin_msg", "✓ Your email is changed. Sign in with " + m + " from now on.");
      } catch (e) {}
      return llqaSignOutAll();
    }
    if (r === "confirmed") {
      llqaToast({ kind: "info", ttl: 7000, text: "✓ Your email is confirmed." });
      setMail(llqaMyMail());
    }
  };
  useEffect(() => {
    askRules();
    LLQAGuard.tok().then((t) => setAt(Number(llqaClaims(t).auth_time)), () => {});
    // back from the mailbox: what was done there is seen at once
    const back = () => {
      if (document.hidden) return;
      askRules();
      look();
    };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
  const watching = !!wait || (!mail.ok && !mail.madeUp);
  useEffect(() => {
    if (!watching) return;
    const t = setInterval(() => !document.hidden && look(), wait ? 5000 : 15000);
    return () => clearInterval(t);
  }, [watching, !!wait]);
  if (S.status !== "in") return null;
  if (a.role !== "superadmin") return React.createElement(LLQASignInSettings, {});
  if (a.spare) return React.createElement(LLQAAccSpareSelf, {});
  const rec = sec && sec.rec ? Object.keys(sec.rec).length : 0;
  const steps = [
    ["mail", "Your official email", mail.ok && !wait, mail.ok ? mail.mail : wait ? "Waiting: press the link in " + wait.mail : "Change the temporary email to your official one, or confirm the one you have."],
    ["codes", "Codes by email", !!a.codes, a.codes ? "Codes go to " + llqaMailMask((sec && sec.mail) || mail.mail) + "." : "A small script in your Google account sends them. About 3 minutes, once."],
    ["two", "Two-step sign-in", !!a.two, a.two ? (a.two === "always" ? "Every sign-in asks for a code." : "New computers ask for a code.") : "A stolen password alone opens nothing."],
    ["rec", "Recovery codes", rec > 0, rec ? rec + " left" : "For the day your mailbox can't be reached."],
  ];
  const done = steps.filter((x) => x[2]).length;
  const nextStep = steps.find((x) => !x[2]);
  const jump = (k) => {
    setOpen(k);
    setTimeout(() => {
      const el = document.getElementById("acc-" + k);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  };
  const need = { mail: "", codes: !mail.ok ? "Confirm your email first." : rules === false ? LLQA_ACC_SOON : "", two: !a.codes ? "Set up codes by email first." : "", rec: rules === false ? LLQA_ACC_SOON : "" };
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(LLQAAccTop, { a, mail, done, total: steps.length, open: open === "profile", setOpen }),
    done < steps.length
      ? React.createElement(
          SettingCard,
          { title: "Make your account safe", icon: llqaIcon("shield-check"), color: c.accent },
          React.createElement(
            "ol",
            { style: { listStyle: "none", margin: 0, padding: 0 } },
            steps.map(([k, label, ok, note], i) =>
              React.createElement(
                "li",
                { key: k, style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: i < steps.length - 1 ? "1px solid " + c.border : "none" } },
                React.createElement("span", { "aria-hidden": true, style: { width: 26, height: 26, borderRadius: 13, flexShrink: 0, display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, background: ok ? c.successBg : nextStep && nextStep[0] === k ? c.accentFill : c.bgDeep, color: ok ? c.success : nextStep && nextStep[0] === k ? c.accentText : c.textSec, border: "1px solid " + (ok ? llqaAlpha(c.success, "55") : nextStep && nextStep[0] === k ? "transparent" : c.border) } }, ok ? React.createElement(Check, { size: 14 }) : i + 1),
                React.createElement("div", { style: { flex: "1 1 190px", minWidth: 0 } }, React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 600 } }, label, ok ? React.createElement("span", { style: { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" } }, " (done)") : null), llqaAccText(need[k] && !ok ? need[k] : note, null, "n", { fontSize: 11.5, marginTop: 1, overflowWrap: "anywhere" })),
                ok ? null : llqaAccBtn({ mail: "Set the email", codes: "Set it up", two: "Switch it on", rec: "Make the codes" }[k], () => jump(k), { key: "o", solid: nextStep && nextStep[0] === k, tone: nextStep && nextStep[0] === k ? "accent" : "", disabled: !!need[k] || (rules !== true && (k === "codes" || k === "rec")), title: need[k] || label }),
              ),
            ),
          ),
        )
      : null,
    // what still has to be set up stands in the order of the steps; once done it goes to the end
    React.createElement(LLQAAccSignIn, { key: "in", a, mail, wait, setWait, open, setOpen, look }),
    a.codes ? null : React.createElement(LLQAAccService, { key: "svc", a, mail, sec, rules, open, setOpen }),
    React.createElement(LLQAAccTwo, { key: "two", a, uid, sec, rules, open, setOpen, rec }),
    a.key === "owner" ? React.createElement(LLQAAccSpare, { key: "spare", sec, rules }) : null,
    React.createElement(LLQAAccOuts, { key: "outs", a, uid, proofs, at, sec, rules }),
    React.createElement(LLQAAccProtect, { key: "prot", a, sec, rules }),
    a.codes ? React.createElement(LLQAAccService, { key: "svc", a, mail, sec, rules, open, setOpen }) : null,
  );
};
// the person: photo, name, title, phone, and how far the account's safety is
const LLQAAccTop = ({ a, mail, done, total, open, setOpen }) => {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const file = React.useRef(null);
  useEffect(() => {
    if (open) setF({ name: a.name || "", title: a.title || "", phone: a.phone || "", photo: a.photo || "" });
    setMsg(null);
  }, [open]);
  const save = async () => {
    const name = String(f.name || "").trim();
    if (name.length < 2) return setMsg({ t: llqaBad("Write your name.", ["Name"]) });
    setBusy(true);
    setMsg(null);
    if (!(await llqaAskCode("your name and photo"))) return setBusy(false);
    const r = await llqaAcctSave({ name, title: String(f.title || "").trim().slice(0, 60), phone: String(f.phone || "").trim().slice(0, 30), photo: f.photo || "" });
    setBusy(false);
    if (!r.ok) return setMsg({ t: r.error });
    const ctx = LLQAApp.ctx || {};
    if (ctx.setUser && ctx.user) ctx.setUser({ ...ctx.user, name });
    setOpen("");
    llqaToast({ kind: "info", ttl: 5000, text: "✓ Saved." });
  };
  const pick = async (e) => {
    const x = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!x) return;
    try {
      const p = await llqaPhotoSmall(x);
      setF((o) => ({ ...o, photo: p }));
    } catch (er) {
      setMsg({ t: er.message });
    }
  };
  const pct = Math.round((done / total) * 100);
  return React.createElement(
    "section",
    { "aria-label": "My account", style: { background: c.bgCard, backdropFilter: "blur(16px)", boxShadow: c.shadow3d, border: "1px solid " + c.border, borderRadius: 14, padding: 20, marginBottom: 14 } },
    React.createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" } },
      React.createElement(LLQAAvatar, { photo: open && f ? f.photo : a.photo, name: a.name, size: 60 }),
      React.createElement(
        "div",
        { style: { flex: "1 1 220px", minWidth: 0 } },
        React.createElement("div", { style: { color: c.text, fontSize: 18, fontWeight: 700, overflowWrap: "anywhere" } }, a.name || "Admin"),
        llqaAccText([a.title || (a.key === "owner" ? "Owner" : "Admin"), mail.mail].filter(Boolean).join(", "), null, "m", { overflowWrap: "anywhere" }),
      ),
      React.createElement(
        "div",
        { style: { flex: "0 1 210px", minWidth: 170 } },
        React.createElement("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 11.5, color: c.textSec, marginBottom: 6 } }, React.createElement("span", null, "Account safety"), React.createElement("b", { style: { color: done === total ? c.success : c.text } }, done + " of " + total)),
        React.createElement("div", { role: "progressbar", "aria-valuenow": done, "aria-valuemin": 0, "aria-valuemax": total, "aria-label": "Account safety", style: { height: 6, borderRadius: 3, background: c.border, overflow: "hidden" } }, React.createElement("div", { style: { width: pct + "%", height: "100%", borderRadius: 3, background: done === total ? c.successFill : c.accentFill, transition: "width .4s" } })),
      ),
      llqaAccBtn(open ? "Close" : "Edit profile", () => setOpen(open ? "" : "profile"), { key: "e" }),
    ),
    open && f
      ? React.createElement(
          "div",
          { style: { display: "grid", gap: 14, marginTop: 18, paddingTop: 16, borderTop: "1px solid " + c.border } },
          llqaAccLine(
            [
              React.createElement("input", { key: "f", ref: file, type: "file", accept: "image/*", onChange: pick, style: { display: "none" }, "aria-label": "Photo" }),
              llqaAccBtn(f.photo ? "Another photo" : "Add a photo", () => file.current && file.current.click(), { key: "p", icon: "camera" }),
              f.photo ? llqaAccBtn("Remove the photo", () => setF({ ...f, photo: "" }), { key: "r" }) : null,
            ],
            "ph",
          ),
          llqaAccGrid([
            React.createElement(LLQAAccField, { label: "Name", value: f.name, onChange: (v) => setF({ ...f, name: v }), auto: "name", max: 60, onEnter: save, hint: "Shown inside the CRM and in the sign-in log." }),
            React.createElement(LLQAAccField, { label: "Job title", value: f.title, onChange: (v) => setF({ ...f, title: v }), max: 60, onEnter: save }),
            React.createElement(LLQAAccField, { label: "Phone", value: f.phone, onChange: (v) => setF({ ...f, phone: v }), auto: "tel", mode: "tel", max: 30, onEnter: save }),
          ], "g"),
          llqaAccMsg(msg),
          llqaAccLine([llqaAccBtn(busy ? "Saving…" : "Save", save, { key: "s", solid: true, tone: "accent", disabled: busy }), llqaAccBtn("Cancel", () => setOpen(""), { key: "x" })], "b"),
        )
      : null,
  );
};
// how this person signs in: email, login name, password
const LLQAAccSignIn = ({ a, mail, wait, setWait, open, setOpen, look }) => {
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [pwAt, setPwAt] = useState(0);
  const set = (p) => setF((o) => ({ ...o, ...p }));
  useEffect(() => {
    llqaPassAt().then(setPwAt);
  }, []);
  useEffect(() => {
    setF(open === "login" ? { login: a.login || "" } : {});
    setMsg(null);
  }, [open]);
  const run = async (fn) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (r && r.error) setMsg({ t: llqaBad(r.error) });
      return r;
    } finally {
      setBusy(false);
    }
  };
  const sendLink = () =>
    run(async () => {
      const r = await llqaMailChange(f.mail, f.pw);
      if (r.ok) {
        setWait(llqaMailWait.get());
        setOpen("");
      }
      return r;
    });
  const confirm = () =>
    run(async () => {
      const r = await llqaMailConfirm();
      if (r.ok) setMsg({ ok: true, t: "Google sent a link to " + mail.mail + ". Open that mailbox and press it. Look in the spam folder too." });
      return r;
    });
  const savePass = () => {
    const miss = llqaNeed([[!f.old, "Current password", "Enter your current password."], [!f.n1, "New password", "Write the new password."], [!f.n2, "The new one again", "Write the new password a second time."]]); // v103: the button was grey, without a word
    if (miss) return setMsg({ t: llqaBad(miss) });
    if (f.n1 !== f.n2) return setMsg({ t: llqaBad("The two new passwords are not the same.", ["The new one again"]) });
    return run(async () => {
      const r = await llqaPassChange(f.old, f.n1);
      if (r.ok) {
        try {
          sessionStorage.setItem("llqa_signin_msg", "✓ Your password is changed. Sign in with the new one.");
        } catch (e) {}
        await llqaSignOutAll();
      }
      return r;
    });
  };
  const saveLogin = (v) =>
    run(async () => {
      const r = await llqaLoginNameSet(v);
      if (r.ok) {
        setOpen("");
        llqaToast({ kind: "info", ttl: 5000, text: v ? "✓ You can now sign in with “" + v + "” too." : "✓ The login name is gone. Sign in with your email." });
      }
      return r;
    });
  const saveName = () => (String(f.login || "").trim() ? saveLogin(f.login) : setMsg({ t: llqaBad("Write the login name.", ["Login name#2|Login name"]) }));
  const mailNote = wait ? "Waiting for the link in " + wait.mail : mail.ok ? "Confirmed" : mail.madeUp ? "No real email yet" : "Temporary: not confirmed yet";
  const x = llqaAccBtn("Cancel", () => setOpen(""), { key: "x" });
  return React.createElement(
    SettingCard,
    { title: "How you sign in", icon: llqaIcon("mail"), color: c.accent },
    React.createElement(
      LLQAAccRow,
      {
        icon: "mail",
        label: "Email",
        value: mail.madeUp ? "None" : mail.mail,
        note: mailNote,
        tone: mail.ok && !wait ? c.success : c.warn,
        open: React.createElement(
          "div",
          { id: "acc-mail" },
          wait
            ? llqaAccBox(
                [
                  llqaAccText(["Google sent a link to ", React.createElement("b", { key: "b", style: { color: c.text } }, wait.mail), ". Open that mailbox and press the link. Then this page signs you out, and you sign in with the new email. Until then the old one stays."], null, "t"),
                  llqaAccLine([llqaAccBtn("I pressed it", look, { key: "l", solid: true, tone: "accent" }), llqaAccBtn("Use another email", () => { llqaMailWait.set(null); setWait(null); setOpen("mail"); }, { key: "o" })], "b"),
                ],
                "w",
              )
            : open === "mail"
              ? llqaAccBox(
                  [
                    llqaAccGrid([React.createElement(LLQAAccField, { label: "New email", type: "email", value: f.mail, onChange: (v) => set({ mail: v }), auto: "email", onEnter: sendLink }), React.createElement(LLQAAccPass, { label: "Your current password", value: f.pw, onChange: (v) => set({ pw: v }), onEnter: sendLink })], "f"),
                    llqaAccText("Google sends a link to the new address. The change counts once you press it, so a wrong address can't lock you out.", null, "h"),
                    llqaAccMsg(msg),
                    llqaAccLine([llqaAccBtn(busy ? "Sending…" : "Send the link", sendLink, { key: "s", solid: true, tone: "accent", disabled: busy }), x], "b"),
                  ],
                  "e",
                )
              : msg && !open
                ? llqaAccBox([llqaAccMsg(msg)], "m")
                : null,
        ),
      },
      wait || open === "mail" ? null : llqaAccBtn("Change", () => setOpen("mail"), { key: "c", solid: !mail.ok, tone: mail.ok ? "" : "accent" }),
      !wait && !mail.ok && !mail.madeUp && open !== "mail" ? llqaAccBtn(busy ? "Sending…" : "Confirm this one", confirm, { key: "k", disabled: busy }) : null,
    ),
    React.createElement(
      LLQAAccRow,
      {
        icon: "id-card",
        label: "Login name",
        value: a.login || "None",
        note: "A short name you can type instead of the email.",
        open:
          open === "login"
            ? llqaAccBox(
                [
                  React.createElement(LLQAAccField, { key: "f", label: "Login name", value: f.login, onChange: (v) => set({ login: v }), max: 30, onEnter: () => saveName(), hint: "4 to 30 letters or numbers. Whoever knows it could find out your email, so the email alone is a little safer." }),
                  llqaAccMsg(msg),
                  llqaAccLine([llqaAccBtn(busy ? "Saving…" : "Save", saveName, { key: "s", solid: true, tone: "accent", disabled: busy }), a.login ? llqaAccBtn("Remove it", () => saveLogin(""), { key: "r", disabled: busy }) : null, x], "b"),
                ],
                "l",
              )
            : null,
      },
      open === "login" ? null : llqaAccBtn(a.login ? "Change" : "Add", () => setOpen("login"), { key: "c" }),
    ),
    React.createElement(
      LLQAAccRow,
      {
        icon: "lock",
        label: "Password",
        value: "••••••••••",
        note: pwAt ? "Last changed " + llqaAccDay(pwAt) : "",
        last: true,
        open:
          open === "pass"
            ? llqaAccBox(
                [
                  llqaAccGrid([React.createElement(LLQAAccPass, { label: "Current password", value: f.old, onChange: (v) => set({ old: v }) }), React.createElement("i", { "aria-hidden": true })], "o"),
                  llqaAccGrid([React.createElement(LLQAAccPass, { label: "New password", isNew: true, value: f.n1, onChange: (v) => set({ n1: v }) }), React.createElement(LLQAAccPass, { label: "The new one again", isNew: true, value: f.n2, onChange: (v) => set({ n2: v }), onEnter: savePass })], "n"),
                  React.createElement(LLQAAccStrength, { key: "s", pw: f.n1, words: [a.name, mail.mail.split("@")[0], a.login] }),
                  llqaAccText("Afterwards every computer is signed out, this one too. Sign in again with the new password.", null, "h"),
                  llqaAccMsg(msg),
                  llqaAccLine([llqaAccBtn(busy ? "Changing…" : "Change the password", savePass, { key: "g", solid: true, tone: "accent", disabled: busy }), x], "b"),
                ],
                "p",
              )
            : null,
      },
      open === "pass" ? null : llqaAccBtn("Change", () => setOpen("pass"), { key: "c" }),
    ),
  );
};
// two-step sign-in, the trusted computers, the recovery codes
const LLQAAccTwo = ({ a, uid, sec, rules, open, setOpen, rec }) => {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [codes, setCodes] = useState(null); // just made: shown once
  const mode = a.two || "";
  const pick = async (m) => {
    if (busy || m === mode) return;
    setBusy("two" + m);
    setMsg(null);
    const r = await llqaTwoSet(m, true);
    setBusy("");
    if (!r.ok) return setMsg(r.error ? { t: r.error } : null);
    llqaToast({ kind: "info", ttl: 7000, text: m === "new" ? "✓ Two-step sign-in is on. This computer is trusted for 30 days." : m ? "✓ Two-step sign-in is on for every sign-in." : "Two-step sign-in is off." });
    if (m && !rec) setTimeout(() => { setOpen("rec"); const el = document.getElementById("acc-rec"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 600);
  };
  const make = async () => {
    setBusy("rec");
    setMsg(null);
    const r = await llqaRecoveryMake();
    setBusy("");
    if (!r.ok) return setMsg(r.error ? { t: r.error, at: "rec" } : null);
    setCodes(r.list);
  };
  const text = () => "LLQA CRM: recovery codes\nMade " + llqaAccDay(Date.now()) + ". Each code works once.\n\n" + codes.map((x, i) => String(i + 1).padStart(2, " ") + ".  " + x).join("\n") + "\n";
  const save = () => {
    const url = URL.createObjectURL(new Blob([text()], { type: "text/plain" }));
    const el = document.createElement("a");
    el.href = url;
    el.download = "LLQA CRM recovery codes.txt";
    document.body.appendChild(el);
    el.click();
    el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const print = () => {
    const w = window.open("", "_blank", "width=520,height=640");
    if (!w) return;
    w.document.write("<title>LLQA CRM recovery codes</title><pre style=\"font:18px/1.9 monospace;padding:30px\">" + text() + "</pre>");
    w.document.close();
    w.focus();
    w.print();
  };
  const ready = !!a.codes;
  const pcs = Object.entries((sec && sec.pcs) || {}).filter(([, p]) => p && p.until > Date.now()).sort((x, y) => (y[1].at || 0) - (x[1].at || 0));
  const mine = LLQATrust.get(uid);
  const choice = (m, title, sub) =>
    React.createElement(
      "button",
      {
        key: m || "off",
        type: "button",
        role: "radio",
        "aria-checked": mode === m,
        className: "llqa-choice",
        disabled: !!busy || (!ready && !!m),
        onClick: () => pick(m),
        style: { flex: "1 1 190px", textAlign: "left", padding: "12px 14px", borderRadius: 10, cursor: !ready && m ? "not-allowed" : "pointer", border: "1.5px solid " + (mode === m ? c.accent : c.border), background: mode === m ? c.accentBg : "transparent", color: c.text, opacity: !ready && m ? 0.6 : 1 },
      },
      React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700 } }, React.createElement("span", { "aria-hidden": true, style: { width: 14, height: 14, borderRadius: 7, flexShrink: 0, border: "4px solid " + (mode === m ? c.accentFill : c.border), background: c.bgCard } }), busy === "two" + m ? "One moment…" : title),
      React.createElement("div", { style: { fontSize: 11.5, lineHeight: 1.45, marginTop: 5, color: c.textSec } }, sub),
    );
  return React.createElement(
    SettingCard,
    { title: "Two-step sign-in", icon: llqaIcon("shield-check"), color: c.success },
    React.createElement(
      "div",
      { id: "acc-two", style: { padding: "12px 0 14px", borderBottom: "1px solid " + c.border } },
      llqaAccText(ready ? "After the password, the CRM asks for a 6-digit code from your email. Without it the database gives nothing." : "This needs codes by email. Set them up first.", ready ? null : c.warn, "t", { marginBottom: 12 }),
      React.createElement("div", { role: "radiogroup", "aria-label": "Two-step sign-in", style: { display: "flex", gap: 10, flexWrap: "wrap" } }, choice("new", "On new computers", "A trusted computer is asked once every 30 days. Recommended."), choice("always", "At every sign-in", "Also after each refresh of the page."), choice("", "Off", "The password alone opens the CRM.")),
      msg && msg.at !== "rec" ? React.createElement("div", { style: { marginTop: 10 } }, llqaAccMsg(msg)) : null,
    ),
    mode === "new"
      ? React.createElement(
          "div",
          { style: { padding: "12px 0", borderBottom: "1px solid " + c.border } },
          React.createElement("div", { style: { color: c.text, fontSize: 12.5, fontWeight: 600, marginBottom: 6 } }, "Trusted computers"),
          pcs.length
            ? pcs.map(([tid, p]) =>
                React.createElement(
                  "div",
                  { key: tid, style: { display: "flex", alignItems: "center", gap: 12, padding: "7px 0", flexWrap: "wrap" } },
                  React.createElement(llqaIcon(/iPhone|Android|iPad/.test(p.name) ? "smartphone" : "laptop"), { size: 15, color: c.textSec, "aria-hidden": true }),
                  React.createElement("div", { style: { flex: "1 1 180px", minWidth: 0 } }, React.createElement("div", { style: { color: c.text, fontSize: 12.5 } }, p.name || "A computer", mine && mine.tid === tid ? React.createElement("b", { style: { color: c.success } }, " (this one)") : null), llqaAccText("Trusted until " + llqaAccDay(p.until), c.textMuted, "d", { fontSize: 11.5 })),
                  llqaMini(busy === tid ? "…" : "Remove", async () => {
                    setBusy(tid);
                    try {
                      await LLQATrust.forget(uid, tid);
                    } catch (e) {
                      setMsg({ t: llqaAuthMsg(e) });
                    }
                    setBusy("");
                  }, { key: "r", disabled: !!busy }),
                ),
              )
            : llqaAccText("None: every computer asks for a code.", c.textMuted, "n"),
        )
      : null,
    React.createElement(
      LLQAAccRow,
      {
        icon: "life-buoy",
        label: "Recovery codes",
        value: codes ? "Save them now: they are shown only once" : rec ? rec + " of 10 left" : "None yet",
        note: codes ? "" : rec ? "Made " + llqaAccDay(sec.recAt) + (rec < 4 ? ". Make new ones soon." : "") : "They let you in when your mailbox can't be reached.",
        tone: rec && rec < 4 ? c.warn : null,
        last: true,
        open: React.createElement(
          "div",
          { id: "acc-rec" },
          codes
            ? llqaAccBox(
                [
                  React.createElement("div", { key: "g", style: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 8 } }, codes.map((x) => React.createElement("code", { key: x, style: { padding: "9px 10px", borderRadius: 7, background: c.bgCard, border: "1px solid " + c.border, color: c.text, fontSize: 14, fontWeight: 600, letterSpacing: 1, textAlign: "center" } }, x))),
                  llqaAccText("Keep them on paper or in a safe place, not in this mailbox. Older codes no longer work.", null, "t"),
                  llqaAccLine([llqaAccBtn("Copy", () => llqaCopyText(text()).then(() => llqaToast({ kind: "info", ttl: 4000, text: "✓ Copied." })), { key: "c", icon: "copy" }), llqaAccBtn("Download", save, { key: "d", icon: "download" }), llqaAccBtn("Print", print, { key: "p", icon: "printer" }), llqaAccBtn("I saved them", () => { setCodes(null); setOpen(""); }, { key: "k", solid: true, tone: "accent" })], "b"),
                ],
                "c",
              )
            : msg && msg.at === "rec"
              ? llqaAccBox([llqaAccMsg(msg)], "m")
              : null,
        ),
      },
      codes ? null : llqaAccBtn(busy === "rec" ? "Making…" : rec ? "Make new ones" : "Make 10 codes", make, { key: "m", solid: open === "rec" && !rec, tone: open === "rec" && !rec ? "accent" : "", disabled: !!busy || rules !== true, title: rules === false ? LLQA_ACC_SOON : ""}),
    ),
  );
};
// v94.2: the emergency sign-in: a spare admin only the owner knows. It is set once: this card is there until then, and
// never again after it (the password is shown a single time)
const llqaSpareText = (mail, pw) => "LLQA CRM: emergency sign-in\n\nEmail:     " + mail + "\nPassword:  " + pw + "\n\nMade " + llqaAccDay(Date.now()) + ". It opens the CRM without a code.\nKeep this paper where only you can reach it.\n";
const LLQAAccSpareMade = ({ mail, pw, done }) => {
  const print = () => {
    const w = window.open("", "_blank", "width=560,height=460");
    if (!w) return;
    w.document.write("<title>LLQA CRM emergency sign-in</title><pre style=\"font:17px/1.8 monospace;padding:30px\">" + llqaSpareText(mail, pw).replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</pre>");
    w.document.close();
    w.focus();
    w.print();
  };
  const line = (l, v) =>
    React.createElement(
      "div",
      { key: l, style: { display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 12px" } },
      React.createElement("span", { style: { color: c.textSec, fontSize: 12, width: 70 } }, l),
      React.createElement("code", { style: { color: c.text, fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" } }, v),
    );
  return llqaAccBox([
    line("Email", mail),
    line("Password", pw),
    llqaAccText("Write it on paper now. Google keeps the password scrambled: nobody can read it later, not even you.", null, "t"),
    llqaAccLine([llqaAccBtn("Print", print, { key: "p", icon: "printer" }), llqaAccBtn("Copy", () => llqaCopyText(llqaSpareText(mail, pw)).then(() => llqaToast({ kind: "info", ttl: 4000, text: "✓ Copied." })), { key: "c", icon: "copy" }), llqaAccBtn("I wrote it down", done, { key: "k", solid: true, tone: "accent" })], "b"),
  ]);
};
const LLQAAccSpare = ({ sec, rules }) => {
  const [mail, setMail] = useState("");
  const [pw, setPw] = useState(llqaSpareNew);
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  if (!made && (!sec || sec.spare || rules !== true)) return null; // set already: nothing of it stays here
  const save = async () => {
    setBusy(true);
    setMsg(null);
    const to = llqaMailNorm(mail);
    const r = await llqaSpareMake(to, pw);
    setBusy(false);
    if (r.ok) return setMade({ mail: to, pw });
    if (r.error) setMsg({ t: llqaBad(r.error) });
  };
  return React.createElement(
    SettingCard,
    { title: "Emergency sign-in", icon: llqaIcon("key-round"), color: c.accent },
    React.createElement(
      "div",
      { id: "acc-spare", style: { paddingTop: 12 } },
      llqaAccText(made ? "This is shown only once. Afterwards this card is gone." : "A spare admin for the day you can't get in. You set it once: afterwards this card is gone, and only you know the login.", c.text, "t", { marginBottom: 10 }),
      made
        ? React.createElement(LLQAAccSpareMade, { ...made, done: () => setMade(null) })
        : llqaAccBox([
            llqaAccGrid(
              [
                React.createElement(LLQAAccField, { label: "Email", type: "email", value: mail, onChange: setMail, hint: "One that no other sign-in uses." }),
                React.createElement(LLQAAccField, { label: "Password", value: pw, onChange: setPw, max: 128, onEnter: save, hint: "Made for you. You can type your own: at least 14 characters." }),
              ],
              "g",
            ),
            React.createElement(LLQAAccStrength, { key: "s", pw, words: llqaSpareWords(mail) }),
            llqaAccText("It opens everything without a code, so this password is its only lock.", null, "l"),
            llqaAccMsg(msg),
            llqaAccLine([llqaAccBtn(busy ? "Saving…" : "Save for always", save, { key: "s", solid: true, tone: "accent", disabled: busy }), llqaAccBtn("Another password", () => setPw(llqaSpareNew()), { key: "a", disabled: busy })], "b"),
          ]),
    ),
  );
};
// what the emergency sign-in itself sees in My Account: what it is, and its password (the only place to change it)
const LLQAAccSpareSelf = () => {
  const mail = llqaMyMail().mail;
  const [f, setF] = useState(null); // {old, pw}
  const [made, setMade] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    const r = await llqaSparePass({ mail }, f.old, f.pw);
    setBusy(false);
    if (r.ok) return setMade(f.pw);
    if (r.error) setMsg({ t: llqaBad(r.error) });
  };
  const out = () => {
    try {
      if (made) sessionStorage.setItem("llqa_signin_msg", "✓ The password is changed. Sign in with the new one.");
    } catch (e) {}
    llqaSignOutAll();
  };
  return React.createElement(
    SettingCard,
    { title: "Emergency sign-in", icon: llqaIcon("key-round"), color: c.accent },
    React.createElement(
      "div",
      { style: { paddingTop: 12 } },
      llqaAccText("You are signed in with the emergency sign-in. It opens everything, and the owner is told that it was used. Use your own account for the daily work.", c.text, "t", { marginBottom: 12 }),
      made
        ? React.createElement(LLQAAccSpareMade, { mail, pw: made, done: out })
        : f
          ? llqaAccBox([
              llqaAccGrid([React.createElement(LLQAAccPass, { label: "Present password", value: f.old, onChange: (v) => setF({ ...f, old: v }) }), React.createElement(LLQAAccField, { label: "New password", value: f.pw, onChange: (v) => setF({ ...f, pw: v }), max: 128, onEnter: save })], "g"),
              React.createElement(LLQAAccStrength, { key: "s", pw: f.pw, words: llqaSpareWords(mail) }),
              llqaAccMsg(msg),
              llqaAccLine([llqaAccBtn(busy ? "Saving…" : "Save", save, { key: "s", solid: true, tone: "accent", disabled: busy }), llqaAccBtn("Another password", () => setF({ ...f, pw: llqaSpareNew() }), { key: "a", disabled: busy }), llqaAccBtn("Cancel", () => { setF(null); setMsg(null); }, { key: "x" })], "b"),
            ])
          : llqaAccLine([llqaAccBtn("Sign out", out, { key: "o", solid: true, tone: "accent" }), llqaAccBtn("Change its password", () => setF({ old: "", pw: llqaSpareNew() }), { key: "p" })]),
    ),
  );
};
// who is signed in right now, and out with all the others
const LLQAAccOuts = ({ a, uid, proofs, at, sec, rules }) => {
  const [ask, setAsk] = useState(false);
  const [pw, setPw] = useState("");
  const [forget, setForget] = useState(true);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const live = proofs.filter((p) => (p.at || 0) * 1000 > Date.now() - 30 * 86400000).slice(0, 12);
  const go = async () => {
    setBusy("all");
    setMsg(null);
    const r = await llqaOutAll(pw, forget);
    setBusy("");
    if (!r.ok) return setMsg(r.error ? { t: llqaBad(r.error) } : null);
    setAsk(false);
    setPw("");
    llqaToast({ kind: "info", ttl: 7000, text: "✓ Every other computer is signed out." });
  };
  return React.createElement(
    SettingCard,
    { title: "Signed in now", icon: llqaIcon("monitor"), color: c.cyan },
    a.two
      ? React.createElement(
          "div",
          { style: { paddingTop: 6 } },
          live.map((p) =>
            React.createElement(
              "div",
              { key: p.id, style: { display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderBottom: "1px solid " + c.border, flexWrap: "wrap" } },
              React.createElement(llqaIcon(/iPhone|Android|iPad/.test(p.dev) ? "smartphone" : "laptop"), { size: 15, color: c.textSec, "aria-hidden": true }),
              React.createElement("div", { style: { flex: "1 1 180px", minWidth: 0 } }, React.createElement("div", { style: { color: c.text, fontSize: 12.5 } }, p.dev || "A computer", p.at === at ? React.createElement("b", { style: { color: c.success } }, " (this one)") : null), llqaAccText("Since " + llqaAccWhen((p.at || 0) * 1000) + ({ code: ", with a code", pc: ", trusted computer", recovery: ", with a recovery code" }[p.by] || ""), c.textMuted, "d", { fontSize: 11.5 })),
              p.at === at ? null : llqaMini(busy === p.id ? "…" : "Sign out", async () => { setBusy(p.id); try { await fb.db.collection("proofs").doc(p.id).delete(); } catch (e) { setMsg({ t: llqaAuthMsg(e) }); } setBusy(""); }, { key: "o", disabled: !!busy }),
            ),
          ),
        )
      : llqaAccText("With two-step sign-in, every open computer is listed here and can be signed out one by one.", null, "t", { padding: "12px 0" }),
    React.createElement(
      "div",
      { style: { paddingTop: 12 } },
      ask
        ? llqaAccBox(
            [
              llqaAccText("Every other computer and phone is signed out of your account at once. This one stays.", null, "t"),
              a.two ? null : React.createElement(LLQAAccPass, { key: "p", label: "Your current password", value: pw, onChange: setPw, onEnter: go }),
              a.two && Object.keys((sec && sec.pcs) || {}).length ? React.createElement("label", { key: "f", style: { display: "flex", alignItems: "center", gap: 9, color: c.text, fontSize: 12.5, cursor: "pointer" } }, React.createElement("input", { type: "checkbox", checked: forget, onChange: (e) => setForget(e.target.checked) }), "Also forget the trusted computers (each asks for a code again)") : null,
              llqaAccMsg(msg),
              llqaAccLine([llqaAccBtn(busy === "all" ? "Signing out…" : "Sign out everywhere", go, { key: "g", solid: true, tone: "danger", disabled: !!busy }), llqaAccBtn("Cancel", () => { setAsk(false); setMsg(null); }, { key: "x" })], "b"),
            ],
            "a",
          )
        : React.createElement(React.Fragment, null, msg ? React.createElement("div", { style: { marginBottom: 8 } }, llqaAccMsg(msg)) : null, llqaAccLine([llqaAccBtn("Sign out everywhere else", () => setAsk(true), { key: "o", tone: "danger", disabled: rules !== true, title: rules === false ? LLQA_ACC_SOON : "" }), llqaAccBtn("Sign-in log", () => { window.__llqaSettingsSection = "security"; window.dispatchEvent(new Event("llqa-settings")); }, { key: "l" })], "ln")),
    ),
  );
};
// alerts, what asks for a code, signing out by itself
const LLQAAccProtect = ({ a, sec, rules }) => {
  const [msg, setMsg] = useState(null);
  const [keep, setKeep] = useState(!llqaLgnLast.hidden());
  const save = async (why, f) => {
    setMsg(null);
    if (!(await llqaAskCode(why))) return;
    const r = await f();
    if (!r.ok) setMsg({ t: r.error });
  };
  const al = (sec && sec.alerts) || {};
  const alert1 = (k, v) => save("your alerts", () => llqaSecureSave({ alerts: { ...al, [k]: v } }));
  const forKeep = (v) => {
    try {
      if (v) localStorage.removeItem(LLQA_NOMAIL_KEY);
      else {
        localStorage.setItem(LLQA_NOMAIL_KEY, "1");
        localStorage.removeItem(LLQA_LGN_LAST);
      }
      if (v) llqaLgnLast.set(llqaLgnMail(llqaMyMail().mail, a.key));
    } catch (e) {}
    setKeep(v);
  };
  const head = (t, k) => React.createElement("div", { key: k, style: { color: c.textSec, fontSize: 11.5, fontWeight: 600, padding: "14px 0 2px" } }, t);
  return React.createElement(
    SettingCard,
    { title: "Alerts and protection", icon: llqaIcon("bell"), color: c.warn },
    llqaAccMsg(msg),
    a.codes ? null : llqaAccText("The alerts and the extra codes start once codes by email are set up.", c.warn, "w", { paddingTop: 12 }),
    head("Mail me when", "h1"),
    llqaAccSwitch("A new computer signs in", "", a.codes && al.pc !== false, (v) => alert1("pc", v), "a1", !a.codes),
    llqaAccSwitch("My password, email or two-step sign-in changes", "", a.codes && al.change !== false, (v) => alert1("change", v), "a2", !a.codes),
    head("Ask for a code before", "h2"),
    LLQA_CODE_FOR.map(([k, l, fixed]) => llqaAccSwitch(l, "", fixed && a.codes ? "always" : llqaCodeOn(a, k), (v) => save("what asks for a code", () => llqaAcctSave({ codeFor: { ...(a.codeFor || {}), [k]: v } })), k, !a.codes)),
    head("On this computer", "h3"),
    llqaAccSwitch("Show my email on the sign-in page", "Off: the page keeps nothing, you type the email each time.", keep, forKeep, "k"),
    React.createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: 14, padding: "11px 0 2px", flexWrap: "wrap" } },
      React.createElement("div", { style: { flex: "1 1 220px", minWidth: 0 } }, React.createElement("div", { style: { color: c.text, fontSize: 12.5, fontWeight: 600 } }, "Sign me out by itself"), React.createElement("div", { style: { color: c.textSec, fontSize: 11.5, marginTop: 2, lineHeight: 1.45 } }, "On every computer, when nobody has used it for a while. A minute's warning comes first.")),
      React.createElement(LLQASelect, { value: String(a.idle || 0), title: "Sign me out by itself", onChange: (e) => { const v = Number(e.target.value); save("signing out by itself", () => llqaAcctSave({ idle: v })); }, style: { ...llqaSelectStyle, fontSize: 12, padding: "8px 10px" } }, [[0, "Never"], [15, "After 15 minutes"], [30, "After 30 minutes"], [60, "After 1 hour"], [120, "After 2 hours"]].map(([v, l]) => React.createElement("option", { key: v, value: String(v) }, l))),
    ),
  );
};
// the mail service: made here, pasted in Google, tested with a real code; and a second email for codes
const LLQAAccService = ({ a, mail, sec, rules, open, setOpen }) => {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [sent, setSent] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [sm, setSm] = useState(null); // the second email: {mail, sent}
  const ref = React.useRef(null);
  const on = open === "codes" || !!text;
  const can = rules === true && mail.ok;
  const act = async (k, f) => {
    setBusy(k);
    setMsg(null);
    try {
      const r = await f();
      if (r && !r.ok) setMsg(r.say || r.error ? { t: llqaBad(r.say || r.error) } : null);
      return r;
    } finally {
      setBusy("");
    }
  };
  const make = () => act("make", async () => { const r = await llqaServiceMake(); if (r.ok) setText(r.text); return r; });
  const copy = () => llqaCopyText(text).then(() => setMsg({ ok: true, t: "Copied. Now paste it in Google." }));
  const test = () => act("test", async () => { const r = await llqaServiceTest(url); if (r.ok) { setSent(r.to); setTimeout(() => ref.current && ref.current.focus(), 60); } return r; });
  const finish = (v) => act("done", async () => { const r = await llqaServiceDone(url, v); if (r.ok) { setText(""); setSent(""); setUrl(""); setCode(""); setOpen("two"); llqaToast({ kind: "info", ttl: 8000, text: "✓ Codes by email work. Next: switch on two-step sign-in." }); } else setCode(""); return r; });
  const again = () => act("again", async () => { const r = await LLQAGuard.call({ a: "hello" }); if (r.ok) setMsg({ ok: true, t: "The mail service answers. It can send " + r.left + " more mails today." }); return r; });
  const step = (n, title, body) =>
    React.createElement(
      "li",
      { key: n, style: { display: "flex", gap: 12, alignItems: "flex-start" } },
      React.createElement("span", { "aria-hidden": true, style: { width: 24, height: 24, borderRadius: 12, flexShrink: 0, display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, background: c.bgCard, color: c.text, border: "1px solid " + c.border } }, n),
      React.createElement("div", { style: { flex: 1, minWidth: 0, display: "grid", gap: 8, paddingTop: 2 } }, React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 600 } }, title), body),
    );
  const b = (t) => React.createElement("b", { key: t, style: { color: c.text } }, t);
  const link = (label, href) => React.createElement("a", { key: href, href, target: "_blank", rel: "noopener noreferrer", style: { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 7, border: "1px solid " + llqaAlpha(c.accent, "55"), color: c.accent, fontSize: 12, fontWeight: 700, textDecoration: "none" } }, label, React.createElement(llqaIcon("external-link"), { size: 13, "aria-hidden": true }));
  const guide = llqaAccBox(
    [
      llqaAccText("The CRM is a website and can't send mail by itself. This small script in your own Google account does it, free, up to 100 mails a day.", null, "i"),
      React.createElement(
        "ol",
        { key: "ol", style: { listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 18 } },
        step(1, "Copy the script", llqaAccLine([text ? llqaAccBtn("Copy the script", copy, { key: "c", solid: true, tone: "accent", icon: "copy" }) : llqaAccBtn(busy === "make" ? "Making…" : "Make the script", make, { key: "m", solid: true, tone: "accent", disabled: !!busy })], "b")),
        step(2, "Paste it in Google", React.createElement(React.Fragment, null, llqaAccText(["Open a new script with the Google account that should send the codes. Delete what stands there, paste, and press the ", b("save"), " symbol."], null, "t"), llqaAccLine([link("Open a new script", "https://script.google.com/create")], "l"))),
        step(3, "Switch it on there", llqaAccText(["Top right: ", b("Deploy → New deployment"), ". Press the gear and choose ", b("Web app"), ". Execute as: ", b("Me"), ". Who has access: ", b("Anyone"), ". Press ", b("Deploy"), ", then ", b("Authorize access"), ". Google warns that it doesn't know the app: it is your own script, so press ", b("Advanced"), ", then ", b("Go to…"), ", tick every box and allow it."], null, "t")),
        step(4, "Bring the address here", React.createElement(React.Fragment, null, React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" } }, React.createElement(LLQAAccField, { label: "Web app URL (ends in /exec)", value: url, onChange: setUrl, max: 300, width: 280, onEnter: test }), llqaAccBtn(busy === "test" ? "Sending…" : sent ? "Send again" : "Send a test code", test, { key: "t", solid: !sent, tone: "accent", disabled: !!busy })))),
        sent ? step(5, "Type the code that came", React.createElement(React.Fragment, null, llqaAccText("It went to " + sent + ". Look in the spam folder too.", null, "t"), React.createElement(LLQACodeInput, { value: code, onChange: setCode, onFull: finish, inputRef: ref, disabled: busy === "done" }))) : null,
      ),
      llqaAccMsg(msg),
      llqaAccLine([llqaAccBtn("Close", () => { setText(""); setOpen(""); setMsg(null); setSent(""); }, { key: "x" })], "x"),
    ],
    "g",
  );
  const saveSecond = async () => {
    if (!sm.sent) {
      const to = llqaMailNorm(sm.mail);
      if (!llqaMailOk(to)) return setMsg({ t: llqaBad("Write the whole email address.", ["Second email#2|Second email"]), at: "sm" });
      if (to === llqaMailNorm(sec && sec.mail)) return setMsg({ t: llqaBad("Use another mailbox than your first one.", ["Second email#2|Second email"]), at: "sm" });
      if (!(await llqaAskCode("a second email"))) return;
      const r = await act("sm", () => LLQAGuard.send("second", { to }));
      if (r && r.ok) setSm({ ...sm, mail: to, sent: r.to, code: "" });
      return;
    }
    const r = await act("sm", async () => {
      const x = await LLQAGuard.check("second", sm.code);
      return x.ok ? llqaSecureSave({ mailB: sm.mail }) : x;
    });
    if (r && r.ok) setSm(null);
    else setSm((o) => ({ ...o, code: "" }));
  };
  return React.createElement(
    SettingCard,
    { title: "Codes by email", icon: llqaIcon("send"), color: c.purple },
    React.createElement(
      "div",
      { id: "acc-codes" },
      React.createElement(
        LLQAAccRow,
        {
          icon: "mail",
          label: "Mail service",
          value: a.codes ? "On" : "Not set up yet",
          note: a.codes ? "Codes go to " + llqaMailMask((sec && sec.mail) || mail.mail) + "." : !mail.ok ? "Confirm your email first." : rules === false ? LLQA_ACC_SOON : "About 3 minutes, once.",
          tone: a.codes ? c.success : c.warn,
          open: on ? guide : msg && !sm ? llqaAccBox([llqaAccMsg(msg)], "m") : null,
        },
        on ? null : a.codes ? llqaAccBtn(busy === "again" ? "Asking…" : "Check it", again, { key: "c", disabled: !!busy }) : null,
        on ? null : llqaAccBtn(a.codes ? "Set it up again" : "Set it up", () => { setMsg(null); setOpen("codes"); }, { key: "s", solid: !a.codes && can, tone: !a.codes && can ? "accent" : "", disabled: !can, title: can ? "" : "Not yet" }),
      ),
      React.createElement(
        LLQAAccRow,
        {
          icon: "send",
          label: "Second email for codes",
          value: sec && sec.mailB ? sec.mailB : "None",
          note: "Another mailbox of yours, if the first one can't be opened.",
          last: true,
          open: sm
            ? llqaAccBox(
                [
                  sm.sent ? llqaAccText("We sent a code to " + sm.sent + ". Type it here.", null, "t") : React.createElement(LLQAAccField, { key: "f", label: "Second email", type: "email", value: sm.mail, onChange: (v) => setSm({ ...sm, mail: v }), auto: "email", onEnter: saveSecond }),
                  sm.sent ? React.createElement(LLQACodeInput, { key: "c", value: sm.code || "", onChange: (v) => setSm((o) => ({ ...o, code: v })), onFull: () => {} }) : null,
                  llqaAccMsg(msg),
                  llqaAccLine([llqaAccBtn(busy === "sm" ? "One moment…" : sm.sent ? "Save" : "Send a code there", saveSecond, { key: "s", solid: true, tone: "accent", disabled: !!busy || (sm.sent && String(sm.code || "").length !== 6) }), llqaAccBtn("Cancel", () => { setSm(null); setMsg(null); }, { key: "x" })], "b"),
                ],
                "s",
              )
            : null,
        },
        sm ? null : llqaAccBtn(sec && sec.mailB ? "Change" : "Add", () => { setMsg(null); setSm({ mail: "", sent: "" }); }, { key: "a", disabled: !a.codes, title: a.codes ? "" : "Set up codes by email first" }),
        !sm && sec && sec.mailB ? llqaAccBtn("Remove", async () => { if (await llqaAskCode("removing your second email")) { const r = await llqaSecureSave({ mailB: "" }); if (!r.ok) setMsg({ t: r.error }); } }, { key: "r" }) : null,
      ),
    ),
  );
};
// Settings → Advanced → System Health: the database's rules (who may read and change what). They are published by the
// CRM's developer; when newer ones wait, this window gives them, with the owner's own number in them
const LLQARulesWin = ({ onClose }) => {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    llqaRulesText().then(setText, (e) => setMsg({ t: (e && e.message) || "The rules could not be read. Check the internet." }));
  }, []);
  const check = async () => {
    setBusy(true);
    const r = await llqaRulesCheck();
    setBusy(false);
    setMsg(r === true ? { ok: true, t: "✓ Up to date." } : { t: r === null ? "No answer from the cloud. Try again." : "Not there yet. Publishing takes up to a minute." });
  };
  const url = "https://console.firebase.google.com/project/" + firebaseConfig.projectId + "/firestore/databases/-default-/rules";
  return llqaShell(
    "Database rules",
    "Newer rules wait to be published in Firebase.",
    React.createElement(
      "div",
      { style: { display: "grid", gap: 12 } },
      llqaAccText("Copy them, open Firebase, replace everything in the box there, and press Publish."),
      llqaAccLine(
        [
          llqaAccBtn(text ? "Copy the rules" : "Loading…", () => llqaCopyText(text).then(() => setMsg({ ok: true, t: "Copied." })), { key: "c", solid: true, tone: "accent", icon: "copy", disabled: !text }),
          llqaAccBtn("Open Firebase", () => window.open(url, "_blank", "noopener"), { key: "f", icon: "external-link" }),
          llqaAccBtn(busy ? "Checking…" : "Check", check, { key: "k", disabled: busy }),
        ],
        "b",
      ),
      llqaAccMsg(msg),
    ),
    null,
    { onClose, width: 520 },
  );
};
Object.assign(LLQA_MODALS3, { dbRules: LLQARulesWin });
