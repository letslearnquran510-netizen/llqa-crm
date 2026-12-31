/* ============================================================
   v65 — automation: trial pipeline, messages and contacts,
   today's classes, reschedule, waitlist, clock changes.
   Part 1: shared state and logic (no screens).
   ============================================================ */

/* ---------- app context (set by App on every render) ---------- */
const LLQAApp = { ctx: {}, tab: {}, tabSubs: {} };
LLQAApp.set = (ctx) => {
  LLQAApp.ctx = ctx || {};
};
// Props given to a component win; anything missing comes from the app.
const llqaCtx = (p) => {
  const o = { ...LLQAApp.ctx };
  Object.keys(p || {}).forEach((k) => {
    if (p[k] !== undefined) o[k] = p[k];
  });
  return o;
};
// Admin side (not a teacher or parent login).
const llqaCanManage = () => {
  const u = LLQAApp.ctx.user;
  return !u || (u.role !== "teacher" && u.role !== "parent");
};
// v67.2: can this user open that page (it is in their menu)? Notices, cards
// and automatic work for a page they can't open are left out (a Team Lead has
// no Sales: no fee or follow-up notices, no Sales cards on the Dashboard).
const llqaCanOpen = (page) => {
  const ctx = LLQAApp.ctx;
  const u = ctx.user;
  if (!u) return false;
  if (u.role === "superadmin") return true;
  if (!Array.isArray(ctx.pages)) return llqaCanManage(); // not known yet
  return ctx.pages.includes(page);
};

/* ---------- the 24/7 runner (v67.3) ---------- */
// The server keeps one Super Admin tab open around the clock
// (index.html?runner=1). It does the saving work — automatic cover, Fee
// Status, clock changes, leave starts — every 2 minutes and writes a
// heartbeat. While it is alive, people's own tabs leave that work to it and
// show what it did once, with the usual buttons (tell substitutes / families).
const LLQA_RUNNER = (() => {
  try {
    return /(^|&)runner=1(&|$)/.test(String(window.location.search || "").replace(/^\?/, ""));
  } catch (e) {
    return false;
  }
})();
const LLQA_RUNNER_NAME = "24/7 runner";
const LLQA_RUNNER_STALE_MS = 5 * 60 * 1000;
const llqaRunnerAge = () => {
  const at = Date.parse(((LLQAApp.ctx && LLQAApp.ctx.runnerInfo) || {}).at || "");
  return isNaN(at) ? null : Math.max(0, Date.now() - at);
};
const llqaRunnerAlive = () => {
  const a = llqaRunnerAge();
  return a != null && a < LLQA_RUNNER_STALE_MS;
};
// The name saved on automatic records: the runner, or the person signed in.
const llqaByName = () => {
  if (LLQA_RUNNER) return LLQA_RUNNER_NAME;
  const u = (LLQAApp.ctx && LLQAApp.ctx.user) || {};
  return u.name || u.role || "";
};
const llqaRunnerBeat = () => {
  const ctx = LLQAApp.ctx;
  if (!LLQA_RUNNER || !ctx.user || typeof ctx.setRunnerInfo !== "function") return;
  let st = {};
  try {
    st = (typeof LLQASync !== "undefined" && LLQASync.get && LLQASync.get()) || {};
  } catch (e) {}
  ctx.setRunnerInfo({ ...(ctx.runnerInfo || {}), at: new Date().toISOString(), version: window.__LLQA_VERSION__ || "", mode: st.mode || "", waiting: st.pending || 0, saveError: st.writeError || "" });
};
const LLQA_RUNNER_SEEN = "llqa_runner_seen_v1";
const llqaRunnerSeen = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(LLQA_RUNNER_SEEN) || "[]"));
  } catch (e) {
    return new Set();
  }
};
const llqaRunnerMark = (keys) => {
  try {
    localStorage.setItem(LLQA_RUNNER_SEEN, JSON.stringify([...llqaRunnerSeen(), ...keys].slice(-400)));
  } catch (e) {}
};
// In a person's tab: what the runner did in the last day and a half that needs
// someone to tell people — shown once in each browser.
const llqaRunnerNews = () => {
  const ctx = LLQAApp.ctx;
  if (LLQA_RUNNER || !ctx.user || !llqaCanManage()) return;
  const seen = llqaRunnerSeen();
  const since = Date.now() - 36 * 3600 * 1000;
  if (llqaCanOpen("timetable")) {
    const covers = (ctx.covers || []).filter((x) => x && x.auto && x.by === LLQA_RUNNER_NAME && Date.parse(x.at || "") > since && !seen.has("cv:" + x.id + ":" + x.at));
    if (covers.length) {
      llqaRunnerMark(covers.map((x) => "cv:" + x.id + ":" + x.at));
      llqaToast({ kind: "covers", key: "covers", covers, text: "🔁 Teacher on leave: the 24/7 runner gave " + covers.length + " class" + (covers.length === 1 ? "" : "es") + " to a substitute. Tell the substitutes and families?" });
    }
  }
  const run = ctx.automation && ctx.automation.lastRun;
  if (run && run.by === LLQA_RUNNER_NAME && run.at && Date.parse(run.at) > since && !seen.has("ck:" + run.at) && llqaCanOpen("sales")) {
    llqaRunnerMark(["ck:" + run.at]);
    llqaToast({ kind: "clockFixed", key: "clockFixed", run, text: "🕐 Clocks changed — the 24/7 runner moved the classes. " + llqaRunText(run) });
  }
};

/* ---------- open a page on a given tab ---------- */
const llqaGo = (page, tab) => {
  // v99: a button to a page this person doesn't have ("Set budgets" → Settings, for a team lead) says so; it dropped them on
  // the first page of their menu without a word
  if (LLQAApp.ctx.user && page && !llqaCanOpen(page)) {
    const n = typeof NAV !== "undefined" && NAV.find((x) => x.id === page);
    llqaToast({ kind: "info", key: "nopage", ttl: 8000, text: "The page “" + ((n && n.label) || page) + "” is not open for you. The Super Admin can change this" + (page === "settings" ? "." : " in Settings → Roles & Permissions.") });
    return;
  }
  if (tab) {
    // v100: only the page that is open is told directly. One that was just being left took the tab with it, and the page
    // came up on its first tab instead of the asked one (a slow computer, two presses in one moment)
    const sub = LLQAApp.tabSubs[page];
    if (sub && LLQAApp.ctx.page === page) sub(tab);
    else LLQAApp.tab[page] = tab;
  }
  if (LLQAApp.ctx.setPage) LLQAApp.ctx.setPage(page);
};
const llqaTakeTab = (page, dflt) => {
  const t = LLQAApp.tab[page];
  if (t) {
    delete LLQAApp.tab[page];
    return t;
  }
  return dflt;
};
// A mounted page listens for tab requests while it is open.
const llqaOnTab = (page, fn) => {
  LLQAApp.tabSubs[page] = fn;
  return () => {
    if (LLQAApp.tabSubs[page] === fn) delete LLQAApp.tabSubs[page];
  };
};

/* ---------- pop-ups and notices (shown by LLQAHost) ---------- */
const LLQAUI = { modal: null, toasts: [], subs: new Set() };
// v93: "Copied" only when it was: the browser can refuse (then the old way is tried, else the text is shown to copy by hand)
const llqaCopyText = async (text) => {
  const t = String(text || "");
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch (e) {}
  try {
    const a = document.createElement("textarea");
    a.value = t;
    a.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(a);
    a.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(a);
    if (ok) return true;
  } catch (e) {}
  prompt("Copy this text (Ctrl+C):", t);
  return false;
};
const llqaUIChanged = () =>
  LLQAUI.subs.forEach((f) => {
    try {
      f();
    } catch (e) {}
  });
// v93: windows that change the office's records don't open for a teacher or a family
const LLQA_OFFICE_WINS = new Set(["reschedule", "convert", "quit", "shiftNew", "makeup", "lead", "leadNote", "addStudent", "restore", "templates", "billing", "perfEdit", "probation", "payEdit", "income", "chase", "apBill", "apPay", "apVendor"]);
const llqaOpen = (kind, data) => {
  if (LLQA_OFFICE_WINS.has(kind) && !llqaCanManage()) return llqaOfficeOnly();
  LLQAUI.modal = { kind, data: data || {}, key: Date.now() + Math.random() };
  llqaUIChanged();
};
const llqaClose = () => {
  LLQAUI.modal = null;
  llqaUIChanged();
};
const llqaToast = (t) => {
  // v99: “✓ Payment recorded” came right after “Nothing was saved” on a teacher's screen
  if (t && t.key !== "office-only" && LLQAUI.refused && Date.now() - LLQAUI.refused < 900 && /^(✓|🗑|🔁|✎)/u.test(String(t.text || ""))) return "";
  const id = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const next = [...LLQAUI.toasts.filter((x) => !(t.key && x.key === t.key)), { ...t, id, at: Date.now() }];
  // v93: the newest 60 (it was 8: on a busy morning the first ones, "clocks changed, one class needs a decision", were
  // pushed out before anybody saw them); a sticky one (new version out) is never pushed out
  const sticky = next.filter((x) => x.sticky);
  LLQAUI.toasts = [...sticky, ...next.filter((x) => !x.sticky).slice(-60)];
  llqaUIChanged();
  try {
    LLQADesk.push(t); // v95: on the desktop too, where this computer allows it
  } catch (e) {}
  // short confirmations close by themselves; questions wait for the admin
  if (t.ttl) setTimeout(() => llqaDismiss(id), t.ttl);
  return id;
};
const llqaDismiss = (id) => {
  LLQAUI.toasts = LLQAUI.toasts.filter((x) => x.id !== id);
  if (!LLQAUI.toasts.length) LLQAUI.open = false;
  llqaUIChanged();
};

/* ---------- v103: the box that is missing or wrong is red ----------
   "Fill in: Student Name, Phone." stood at the bottom of the window (or in a browser pop-up), and the person looked for the
   box. Now the box itself is red with the reason under it, the window goes to the first one, and the red goes as soon as it
   is changed. A check says which boxes it is about with llqaAt("…", ["Label"]); a text like "Fill in: A, B." or
   "Label: reason" says it by itself. "A|B" is the first of them that is there, "Time#2" the second Time, "@Student" the
   box named so itself (not the one after such a label). [label, reason, true]: one of these is enough, the red of all goes
   with the first one filled in ("~label": this one is not red itself) */
const LLQABad = (() => {
  const CTL = "input:not([type=hidden]),textarea,select,[role=combobox],[data-llqa-group]";
  const clean = (t) => String(t == null ? "" : t).replace(/\s+/g, " ").replace(/\s*\*\s*$/, "").trim();
  const low = (t) => clean(t).toLowerCase();
  const seen = (e) => !!e && e.getClientRects().length > 0;
  const words = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ");
  const about = new Map(); // a check's text → the boxes it is about
  let marks = [], timer = null, soon = null, btn = null, seq = 0, note = "", line = null, hid = null;
  const at = (text, names) => {
    if (about.size > 200) about.delete(about.keys().next().value);
    about.set(text, names);
    return text;
  };
  // the window (or the part of the page) that the pressed button belongs to
  const root = () => {
    const here = btn && btn.isConnected;
    const w = here ? btn.closest("[role=dialog]") : null;
    if (seen(w)) return w;
    for (let x = here ? btn.parentElement : null, i = 0; x && x.tagName !== "MAIN" && x !== document.body && i < 9; x = x.parentElement, i++) if (x.querySelector(CTL)) return x;
    return [...document.querySelectorAll("[role=dialog]")].filter(seen).pop() || document.querySelector("main") || document.body;
  };
  const boxesOf = (w) => [...w.querySelectorAll(CTL)].filter(seen);
  const tagsOf = (w) => [...w.querySelectorAll("label,div,span,b,strong,small,p,h4,h5")].filter((e) => e.textContent.length < 180 && !e.querySelector(CTL) && seen(e));
  // the box a label stands for: the next one after it, with no other label between
  const after = (w, l, boxes) => {
    if (l.htmlFor) return document.getElementById(l.htmlFor);
    const e = boxes.find((c) => l.compareDocumentPosition(c) & 4);
    return e && ![...w.querySelectorAll("label")].some((x) => x !== l && !x.contains(e) && !x.contains(l) && l.compareDocumentPosition(x) & 4 && x.compareDocumentPosition(e) & 4) ? e : null;
  };
  // the box with this name: "A|B" = the first of them that is there
  const find1 = (w, name) => {
    const boxes = boxesOf(w), tags = tagsOf(w);
    for (const one of String(name).split("|")) {
      const nth = Number((/#(\d+)$/.exec(one) || [])[1]) || 1, want = low(one.replace(/^@|#\d+$/g, ""));
      const g = boxes.find((e) => e.hasAttribute("data-llqa-group") && low(e.getAttribute("data-llqa-group")) === want);
      if (g) return { e: g, l: null };
      if (one[0] !== "@")
        for (const same of [(e) => low(words(e)) === want || (e.tagName === "LABEL" && low(e.textContent) === want), (e) => low(words(e)).startsWith(want)]) {
          const hits = tags.filter(same).map((l) => ({ e: after(w, l, boxes), l })).filter((x) => x.e);
          if (hits[nth - 1]) return hits[nth - 1];
        }
      const e = nth < 2 && boxes.find((c) => low(c.getAttribute("aria-label") || c.placeholder || c.title || (c.parentElement && c.parentElement.title)).startsWith(want));
      if (e) return { e, l: null };
    }
    return null;
  };
  // the same thing under another label (Sales → Edit has shorter ones than the student form)
  const ALSO = { "student name": "Name", "parent / guardian name": "Parent / Guardian", "custom course name": "Course", "date of registration": "Enrolled Date" };
  const find = (w, name) => {
    for (let x = w; x && x !== document.body; x = x.parentElement) {
      const hit = find1(x, name) || (ALSO[low(name)] ? find1(x, ALSO[low(name)]) : null);
      if (hit || x.tagName === "MAIN" || x.getAttribute("role") === "dialog") return hit;
    }
    return null;
  };
  const own = (e) => e.matches("input,textarea,select");
  const empty = (e) => (own(e) ? !String(e.value || "").trim() : e.hasAttribute("data-llqa-empty"));
  const need = (e) => (e.matches("[data-llqa-group]") ? "Choose at least one." : e.matches("select,[role=combobox]") ? "Choose one from the list." : /^(date|month|time)$/.test(e.type || "") ? "Choose the " + (e.type === "date" ? "day" : e.type) + "." : "Fill this in.");
  // what the box holds: when that changes, its red goes
  const holds = (e) => (own(e) ? e.value : e.textContent + [...e.querySelectorAll("input,[aria-pressed],[aria-checked],button")].map((x) => (x.checked ? 1 : 0) + (x.getAttribute("aria-pressed") || "") + (x.getAttribute("aria-checked") || "") + (x.getAttribute("style") || "")).join());
  const off = (m) => {
    if (m.still) return;
    [m.f, m.c].forEach((e) => ["data-llqa-bad", "aria-invalid", "aria-describedby"].forEach((k) => e.removeAttribute(k)));
    if (m.l) m.l.removeAttribute("data-llqa-badl");
    m.n.remove();
  };
  // the window's own red line ("Fill in: …" at the bottom) goes with the last red box. The window still has it: it is only
  // put out of sight, and is there again when the window writes anything into it
  const show = () => {
    if (hid) hid.eye.disconnect(), (hid.e.style.display = hid.was);
    hid = null;
  };
  const hide = () => {
    const e = line && line.w.isConnected && [...line.w.querySelectorAll("div,span,p")].find((x) => x.textContent.trim() === line.text && !x.classList.contains("llqa-why") && !x.querySelector(CTL + ",button"));
    if (!e) return;
    show();
    hid = { e, was: e.style.display, eye: new MutationObserver(show) };
    e.style.display = "none";
    hid.eye.observe(e, { childList: true, characterData: true, subtree: true });
  };
  const look = () => {
    const done = new Set(marks.filter((m) => !m.c.isConnected || holds(m.c) !== m.v));
    const said = new Set([...done].map((m) => m.t).filter(Boolean)); // two boxes and one reason (the first and the last day): both
    if (done.size) marks = marks.filter((m) => !(done.has(m) || said.has(m.t)) || off(m));
    if (marks.some((m) => !m.still)) return;
    marks = [];
    if (done.size) hide();
    line = null;
    if (timer) timer = clearInterval(timer) || null;
    if (note) llqaDismiss(note); // “Not saved” stood there after the next Save went through
    note = "";
  };
  const clear = () => {
    marks.forEach(off);
    marks = [];
    look();
  };
  const tell = (text) => (note = llqaToast({ kind: "info", key: "last-look", ttl: 12000, text }));
  const put = (w, hit, why, t, still) => {
    const c = hit.e;
    if (marks.some((m) => m.c === c)) return;
    if (still) return void marks.push({ c, still, t, v: holds(c) }); // not red itself: once it is filled in, the red of its pair goes
    const f = /border(-style)?:\s*none/.test(c.getAttribute("style") || "") && c.parentElement ? c.parentElement : c; // a box inside a frame: the frame
    const n = document.createElement("div");
    n.className = "llqa-why";
    n.id = "llqa-why-" + ++seq;
    n.textContent = why;
    // under the box: at the end of the part with this label and this box only, else straight after the box
    let p = hit.l;
    while (p && p !== w && !p.contains(c)) p = p.parentElement;
    if (p && p !== w && p.querySelectorAll(CTL).length === 1) {
      if (p.tagName === "LABEL" && p.parentElement && getComputedStyle(p.parentElement).display === "block") p.insertAdjacentElement("afterend", n); // not into the label's own words
      else p.appendChild(n);
    } else {
      let x = c;
      while (x.parentElement && x.parentElement !== p && x.parentElement !== w && x.parentElement.querySelectorAll(CTL).length === 1 && !(hit.l && x.parentElement.contains(hit.l))) x = x.parentElement;
      x.insertAdjacentElement("afterend", n);
    }
    f.setAttribute("data-llqa-bad", "");
    c.setAttribute("aria-invalid", "true");
    c.setAttribute("aria-describedby", n.id);
    if (hit.l) hit.l.setAttribute("data-llqa-badl", "");
    marks.push({ c, f, l: hit.l, n, t, v: holds(c) });
    if (!timer) timer = setInterval(look, 250);
  };
  // the window goes to the first red box, and the cursor into it
  const go = () => {
    if (!marks.length) return;
    const m = marks.filter((x) => !x.still).sort((a, b) => (a.c.compareDocumentPosition(b.c) & 4 ? -1 : 1))[0];
    try {
      m.f.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      ((m.c.matches("[data-llqa-group]") && m.c.querySelector("button,input,[tabindex]")) || m.c).focus({ preventScroll: true });
    } catch (e) {}
  };
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  // which boxes a text names by itself
  const read = (text) => {
    const t = String(text || "").trim();
    let m = /Fill in: ([^.]+)\.?$/.exec(t);
    if (m) return m[1].split(/, | and /);
    m = /^“([^”]{2,60})”:? (.+)$/s.exec(t) || /^([A-Z][^:.!?“”]{1,44}): (.+)$/s.exec(t);
    return m ? [[m[1], cap(m[2])]] : [];
  };
  // what has a * and is still empty is shown with the rest: all that is missing at once, not one more at every press
  const stars = (w) => {
    const boxes = boxesOf(w);
    tagsOf(w).filter((l) => /\*\s*$/.test(words(l))).forEach((l) => {
      const e = after(w, l, boxes);
      if (e && empty(e) && !e.disabled && e.getAttribute("aria-disabled") !== "true") put(w, { e, l }, need(e));
    });
  };
  const paint = (names, text) => {
    clear();
    show();
    const w = root(), said = String(text).replace(/^[^\p{L}\p{N}“"]+/u, "");
    const all = (names || []).map((x) => (Array.isArray(x) ? { hit: find(w, x[0].replace("~", "")), why: x[1], pair: x[2], still: x[0][0] === "~" } : { hit: find(w, x), why: "" })), l = all.filter((x) => x.hit);
    if (!l.some((x) => !x.still)) return 0;
    const open = l.filter((x) => !x.why), some = open.some((x) => empty(x.hit.e));
    // several boxes and one text: the ones that are empty (all of them when none is)
    l.filter((x) => x.why || open.length < 2 || !some || empty(x.hit.e)).forEach((x) => {
      const own = x.why || (empty(x.hit.e) && (open.length > 1 || /Fill in: /.test(text)) ? need(x.hit.e) : "");
      put(w, x.hit, own || said, x.pair || !own ? own || said : "", x.still);
    });
    stars(w);
    line = { w, text: String(text).trim() };
    go();
    return l.length === all.length ? 2 : 1; // 2: every box it is about is red
  };
  const names = (text, l) => l || about.get(text) || read(text);
  document.addEventListener("click", (e) => { btn = (e.target && e.target.closest && e.target.closest("button,[role=button]")) || btn; }, true);
  document.addEventListener("input", () => marks.length && setTimeout(look, 0), true);
  return {
    at,
    clear,
    // the window says the text itself (its red line): the boxes a moment later, when the window is drawn again
    point: (text, l) => {
      clearTimeout(soon);
      if (text) soon = setTimeout(() => paint(names(text, l), text), 30);
      return text;
    },
    // the text was a browser pop-up: the boxes, and the text as a notice. No box of that name: the pop-up
    say: (text, l) => {
      const n = paint(names(text, l), text), list = String(text).search(/:\s*\n+• /);
      if (!n) return void alert(text);
      const t = n > 1 && list > 0 ? text.slice(0, list) + "." : text; // each line of the list stands at its box
      tell(/^[^a-z]*(student )?not (saved|changed)/i.test(t) ? "⚠ " + t.replace(/^\W+/, "") : "⚠ Not saved. " + t);
    },
    // [box, why] found by the last look
    show: (w, list) => {
      clear();
      list.forEach(([e, why]) => put(w, { e, l: null }, why.replace(/^“[^”]*”:? (?:(\p{L})|(?=“))/u, (_, x) => (x || "").toUpperCase())));
      stars(w);
      go();
      tell((!w.matches("[role=dialog]") && w.closest(".llqa-set") ? "⚠ Look at this box again. " : "⚠ Nothing was saved. ") + list[0][1]); // (Settings keeps what is typed at once)
    },
  };
})();
const llqaAt = LLQABad.at, llqaBad = LLQABad.point, llqaSay = LLQABad.say;
// several boxes looked at together: [[missing?, "Label", "what to say when it is the only one", its name in a list], …]
// → "" or the text. ["Label", "Label 2"]: one of them is enough
const llqaNeed = (list) => {
  const m = list.filter((x) => x[0]), name = (x) => x[3] || (Array.isArray(x[1]) ? x[1][0] : x[1]).replace(/^@|[|#].*$/g, "");
  return !m.length ? "" : llqaAt(m.length > 1 ? "Fill in: " + m.map(name).join(", ") + "." : m[0][2], m.flatMap((x) => (Array.isArray(x[1]) ? x[1].map((l) => [l, x[2], true]) : [x[1]])));
};

/* ---------- v100: the last look before anything is saved ----------
   A leave until 31 Dec 2999, a payment dated 1900, a salary with twelve digits, a child of −5 years: one wrong key, and
   it was saved without a word. Now the press on Save stops there, the box is named and gets the cursor; nothing is written */
const LLQA_SAVE_WORD = /^[^a-z]*(save|add|create|book|record|submit|apply|update|confirm|approve|pay|mark|give|assign|post|request|enroll|register|set|send|log|issue|receive|order|publish|move|shift|done|yes|hire|transfer|write off|convert|return)\b/i;
const llqaBoxName = (e) => {
  const clean = (t) => String(t || "").replace(/\s+/g, " ").replace(/\s*\*\s*$/, "").trim();
  const own = clean((e.labels && e.labels[0] && e.labels[0].textContent) || e.getAttribute("aria-label"));
  if (own) return own;
  for (let x = e, i = 0; i < 4 && x; i++, x = x.parentElement) {
    const t = clean(x.previousElementSibling && x.previousElementSibling.textContent);
    if (t && t.length < 90) return t;
  }
  return clean(e.placeholder || e.title);
};
// v103: “abc” as a phone number, “ali@gmail” as an email, “zoom.us/j/12” as the link of a class (families had no Join button) were
// saved without a word. Only what is typed now is looked at: an old record with such a one can still be changed
const llqaTyped = new WeakSet();
const llqaIsLinkBox = (name) => /\b(link|url)\b/i.test(name) && !/\bor\b|note|web app|search/i.test(name);
// a link without its https:// gets it; of a whole invitation that was pasted, the link in it
const llqaLinkFull = (v) => {
  const s = String(v || "").trim(), m = /\s/.test(s) && /https?:\/\/\S+/i.exec(s);
  return m ? m[0] : /^[\w-]+(\.[\w-]+)+\/\S+$/.test(s) ? "https://" + s : s;
};
const llqaBoxWrong = (name, v) => {
  const said = "“" + v.slice(0, 40) + "” ";
  if (/^((their|parent's|family's) )?(phone|whats ?app|mobile|cell|telephone|emergency contact)( ?(\/|number|no\b|\().*)?$/i.test(name)) {
    const n = (v.match(/\p{Nd}/gu) || []).length; // (a company's short number, like 1218, is one)
    return n < 3 || (n < 7 && /\p{L}/u.test(v)) ? said + "isn't a phone number. Write it with the country code, for example +92 300 1234567." : "";
  }
  if (/^((new|second|their|parent's) )?e-?mail( address)?( ?\(.*)?$/i.test(name)) return llqaMailBad(v) ? said + "isn't an email address." : "";
  if (/\biban\b/i.test(name)) {
    const i = v.replace(/[\s-]/g, "").toUpperCase(); // an IBAN tells by itself that a digit is wrong (a plain account number is fine)
    if (!/^(PK\d{2}|[A-Z]{2}\d{2}[A-Z0-9]{11})[A-Z0-9]*$/.test(i)) return "";
    let r = 0;
    for (const x of i.slice(4) + i.slice(0, 4)) for (const d of String(parseInt(x, 36))) r = (r * 10 + Number(d)) % 97;
    return r === 1 && (i.slice(0, 2) !== "PK" || i.length === 24) ? "" : said + "isn't a right IBAN: something in it is wrong or missing. Copy it again.";
  }
  if (/^website$/i.test(name)) return /^\S+\.\S{2,}$/.test(v) ? "" : said + "isn't a website address.";
  if (!llqaIsLinkBox(name) || (/dialer/i.test(name) ? /^[a-z][\w+.-]*:\S/i : /^https?:\/\/[^\s/]{3,}\S*$/i).test(v)) return "";
  return said + "isn't a link. Copy the whole link: it starts with https://";
};
// what can't be right in a box, or ""
const llqaBoxOdd = (e) => {
  const v = String(e.value || "").trim();
  if (e.disabled || e.readOnly || !String(e.value || "")) return "";
  const name = llqaBoxName(e), q = "“" + (name || "This box") + "”", today = todayPK(), now = +today.slice(0, 4);
  if (!v) return e.required ? q + " has only spaces in it." : "";
  const wrong = llqaTyped.has(e) && !e.closest("#llqa-login") ? llqaBoxWrong(name, v) : "";
  if (wrong) return q + ": " + wrong;
  if (e.type === "date" || e.type === "month") {
    const y = +v.slice(0, 4);
    if (/birth|\bdob\b/i.test(name)) return y < now - 100 || v > today ? q + ": " + v + " can't be a date of birth." : "";
    if (y < 1990 || y > now + (/expir|valid/i.test(name) ? 60 : 10)) return q + ": the year " + y + " can't be right. Choose the date again.";
    if (e.type === "date" && /received|paid on|date paid|paid date|payment date/i.test(name) && v > llqaAddDays(today, 1)) return q + ": " + llqaRangeLabel(v, v) + " has not come yet. Money is entered with the day it came.";
    return "";
  }
  const age = /^(their |child's |student's )?age\b/i.test(name);
  if (!age && e.type !== "number" && !/numeric|decimal/.test(e.inputMode || "")) return "";
  const n = Number(v.replace(/,/g, ""));
  if (age) return !Number.isFinite(n) || n < 2 || n > 99 ? q + ": “" + v + "” can't be right." : "";
  if (!Number.isFinite(n)) return q + ": write a number.";
  if (Math.abs(n) > 1e8) return q + ": " + n.toLocaleString("en-US") + " is too big. Look at the zeros again.";
  if (n < 0 && !/adjust|differ|change|offset|correct|in hand|balance/i.test(name)) return q + " can't be below 0.";
  return "";
};
const llqaLastLook = (ev) => {
  const b = ev.target && ev.target.closest ? ev.target.closest("button,[role=button]") : null;
  if (!b || b.disabled || !LLQA_SAVE_WORD.test(String(b.textContent || ""))) return;
  // the boxes that belong to this button: its window, else the nearest part of the page that has boxes
  let w = b.closest("[role=dialog]");
  for (let x = b.parentElement, i = 0; !w && x && x.tagName !== "MAIN" && x !== document.body && i < 7; x = x.parentElement, i++) if (x.querySelector("input")) w = x;
  LLQABad.clear();
  if (!w) return;
  const bad = [];
  for (const e of w.querySelectorAll("input")) {
    let t = "";
    try { t = e.getClientRects().length ? llqaBoxOdd(e) : ""; } catch (x) {}
    if (t) bad.push([e, t]);
  }
  if (!bad.length) return;
  ev.stopPropagation();
  ev.preventDefault();
  LLQABad.show(w, bad); // v103: every such box is red with its reason (only the first was named), and what is still empty and needed
};
// the spaces before and after what was typed go when the box is left (a phone's keyboard adds one after every word): “Ali ”
// and “Ali” were two references, two banks, two places
const llqaBoxLeft = (ev) => {
  const e = ev.target;
  if (!e || (e.tagName !== "TEXTAREA" && !(e.tagName === "INPUT" && /^(text|tel|email|url)?$/.test(e.getAttribute("type") || "")))) return;
  if (!document.hasFocus() || e.readOnly || e.disabled || e.getAttribute("role") === "combobox" || (e.closest && e.closest("#llqa-login"))) return; // another program came to the front: still typing
  const v = e.value, t = e.tagName === "INPUT" && llqaTyped.has(e) && llqaIsLinkBox(llqaBoxName(e)) ? llqaLinkFull(v) : v.trim();
  if (v === t) return;
  Object.getOwnPropertyDescriptor(e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set.call(e, t);
  llqaTyped.own = true; // (not typed: only made clean)
  try {
    e.dispatchEvent(new Event("input", { bubbles: true }));
  } finally {
    llqaTyped.own = false;
  }
};
// a window with boxes is being filled in: the line for saving is opened now, so Save doesn't wait for it (see LLQACloud.warm)
const llqaWarmLine = (ev) => {
  const e = ev.target;
  if (e && e.closest && /^(INPUT|TEXTAREA|SELECT)$|^combobox$/.test(e.getAttribute("role") === "combobox" ? "combobox" : e.tagName) && e.closest("[role=dialog]")) LLQACloud.warm();
};
if (typeof document !== "undefined") {
  document.addEventListener("input", (ev) => ev.target && !llqaTyped.own && llqaTyped.add(ev.target), true); // v103
  document.addEventListener("click", llqaLastLook, true);
  document.addEventListener("focusout", llqaBoxLeft, true);
  document.addEventListener("focusin", llqaWarmLine, true);
  document.addEventListener("keydown", llqaWarmLine, true);
}

/* ---------- dates (Pakistan calendar) ---------- */
// (v66: each date string is read once — these run thousands of times)
const llqaDayNumMemo = new Map();
const llqaDayNum = (d) => {
  const k = String(d || "").slice(0, 10);
  let v = llqaDayNumMemo.get(k);
  if (v === undefined) {
    v = Date.parse(k + "T00:00:00Z");
    if (llqaDayNumMemo.size > 20000) llqaDayNumMemo.clear();
    llqaDayNumMemo.set(k, v);
  }
  return v;
};
const llqaDays = (a, b) => {
  const pa = llqaDayNum(a);
  const pb = llqaDayNum(b);
  return isNaN(pa) || isNaN(pb) ? null : Math.round((pb - pa) / 86400000);
};
// v67.2: remembered (asked tens of thousands of times after each data change)
const llqaAddDaysMemo = new Map();
const llqaAddDays = (d, n) => {
  const k = d + "|" + n;
  let v = llqaAddDaysMemo.get(k);
  if (v === undefined) {
    if (llqaAddDaysMemo.size > 50000) llqaAddDaysMemo.clear();
    v = new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
    llqaAddDaysMemo.set(k, v);
  }
  return v;
};
const llqaWeekday = (d) => LLQABooking.DAYS[(new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7];
const llqaDateLabelMemo = new Map();
const llqaDateLabel = (d) => {
  const hit = llqaDateLabelMemo.get(d);
  if (hit !== undefined) return hit;
  let v;
  try {
    const x = new Date(d + "T12:00:00Z");
    v = isNaN(x) ? (d ? String(d) : "—") : x.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }); // v93: a record without a date said "Invalid Date"
  } catch (e) {
    v = d;
  }
  if (llqaDateLabelMemo.size > 5000) llqaDateLabelMemo.clear();
  llqaDateLabelMemo.set(d, v);
  return v;
};
// "17 Mar 2024" (with the year — for dates that may be in another year)
const llqaDateYear = (d) => {
  try {
    const x = new Date(String(d).slice(0, 10) + "T12:00:00Z");
    return isNaN(x) ? (d ? String(d) : "—") : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  } catch (e) {
    return d;
  }
};
const llqaNowPkMin = () => {
  try {
    const s = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi", hour12: false, hour: "2-digit", minute: "2-digit" });
    const [h, m] = s.split(":").map(Number);
    return (h % 24) * 60 + m;
  } catch (e) {
    const d = new Date();
    return ((d.getUTCHours() + 5) % 24) * 60 + d.getUTCMinutes();
  }
};
const llqaSlotMin = (slot) => {
  const [h, m] = String(slot || "").split(":").map(Number);
  return isNaN(h) ? 0 : h * 60 + (m || 0);
};
const llqaAgo = (iso) => {
  if (!iso) return "";
  const ms = Date.now() - Date.parse(iso);
  if (isNaN(ms)) return "";
  const m = Math.round(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  if (h < 24) return h + "h ago";
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : d + " days ago";
};
// The family's clock right now: "Tue 4:12 PM".
// v66.2: from the CRM's own offset (it knows the 2026 Canada rules a browser may not).
const llqaLocalNow = (tz) => {
  if (!tz) return "";
  try {
    const off = LLQABooking.offsetAt(tz, new Date());
    return new Date(Date.now() + off * 60000).toLocaleString("en-US", { timeZone: "UTC", weekday: "short", hour: "numeric", minute: "2-digit" });
  } catch (e) {
    return "";
  }
};

/* ---------- trials ---------- */
const llqaTrialTarget = (s) => Math.max(1, Math.min(20, parseInt(s && s.trialTarget, 10) || 3));
const llqaIsPaid = (s, arPayments) =>
  !!s && (s.fee === "paid" || llqaPayIndex(arPayments).has(String(s.id))); // v66: indexed (was a scan per student)
const llqaTrialInfo = (s, opt) => {
  const o = opt || {};
  const today = o.today || llqaToday();
  const inTrial = llqaInTrial(s);
  const target = llqaTrialTarget(s);
  const done = llqaTrialDone(s); // v73: counted from the class records since the trial began
  const paid = llqaIsPaid(s, o.arPayments || LLQAApp.ctx.arPayments);
  const start = (s && (s.trialStart || s.dor)) || "";
  const days = start ? llqaDays(start, today) : null;
  const lastDay = (llqaDpOf(LLQAApp.ctx.dailyProgress, s && s.id)[0] || {}).date || (s && s.lastDate) || ""; // v73
  const sinceLast = lastDay ? llqaDays(lastDay, today) : null;
  const active = !!s && inTrial && !paid && s.status !== "quit";
  const stage = !active ? "none" : done >= target ? "complete" : done === 0 ? "new" : "active";
  // no class for a week, or still short of the target 10+ days in
  const stalled =
    active && done < target && ((sinceLast != null && sinceLast > 7) || (days != null && days > 10));
  return { inTrial, target, done, paid, start, days, sinceLast, active, stage, stalled };
};
// Timetable / Subjects colour for a booked cell (one rule for both screens).
const llqaTrialStage = (cell, students, arPayments) => {
  if (!cell || !cell.s) return null;
  const list = students || LLQAApp.ctx.students || [];
  const st =
    cell.sid != null && cell.sid !== ""
      ? list.find((x) => String(x.id) === String(cell.sid))
      : list.find((x) => x.name === cell.s && llqaInTrial(x));
  if (!st || !llqaInTrial(st)) return null;
  if (llqaIsPaid(st, arPayments || LLQAApp.ctx.arPayments)) return null;
  const done = llqaTrialDone(st); // v73
  const target = llqaTrialTarget(st);
  return done >= target
    ? { bg: "color-mix(in srgb, var(--warn) 12%, transparent)", bd: c.warn, label: "Trial done " + done + "/" + target, stage: "complete" } // v68: pale fill + solid border
    : { bg: "color-mix(in srgb, var(--danger) 12%, transparent)", bd: c.danger, label: "Trial " + done + "/" + target, stage: "trial" };
};
// After a class is counted: the moment a trial reaches its target, offer the
// fee message (once).
const llqaAfterCount = (before, cnt) => {
  if (!before || !cnt || !llqaInTrial(before) || !llqaCanManage() || !llqaCanOpen("sales")) return;
  if (llqaIsPaid(before)) return;
  const target = llqaTrialTarget(before);
  const was = parseInt(before.attended, 10) || 0;
  if (was < target && cnt.attended >= target)
    llqaToast({
      kind: "trialComplete",
      key: "trial-" + before.id,
      studentId: before.id,
      text: "🎉 " + (before.name || "Student") + " completed " + target + " trial classes — send the fee message?",
    });
};

/* ---------- phone numbers ---------- */
const LLQA_CC = {
  usa: "1", us: "1", "united states": "1", america: "1", canada: "1",
  uk: "44", "united kingdom": "44", england: "44", scotland: "44", wales: "44", "northern ireland": "44",
  pakistan: "92", uae: "971", "united arab emirates": "971", "saudi arabia": "966", saudi: "966", ksa: "966",
  qatar: "974", kuwait: "965", oman: "968", bahrain: "973", australia: "61", "new zealand": "64", ireland: "353",
  germany: "49", france: "33", netherlands: "31", belgium: "32", norway: "47", sweden: "46", denmark: "45",
  italy: "39", spain: "34", turkey: "90", malaysia: "60", singapore: "65", "south africa": "27", india: "91",
  bangladesh: "880", egypt: "20", finland: "358", switzerland: "41", austria: "43", portugal: "351", greece: "30",
};
// International digits (no +) for WhatsApp / calls, or "" if it can't be
// worked out safely. Local numbers get the country code of the student.
const llqaPhone = (phone, country) => {
  const raw = String(phone || "").trim();
  if (!raw) return "";
  let d = raw.replace(/\D/g, "");
  // v66.2: +1 (USA / Canada) numbers are always 11 digits — a typo'd one would
  // open WhatsApp on a number that doesn't exist
  const ok = (x) => (x.startsWith("1") ? (x.length === 11 ? x : "") : x.length >= 8 && x.length <= 15 ? x : "");
  if (raw.startsWith("+")) return ok(d);
  if (raw.startsWith("00")) return ok(d.slice(2));
  const cc = LLQA_CC[String(country || "").trim().toLowerCase()] || "";
  if (cc === "1") {
    if (d.length === 10) return "1" + d;
    if (d.length === 11 && d.startsWith("1")) return d;
    return "";
  }
  if (cc) {
    if (d.startsWith(cc) && !d.startsWith("0") && d.length >= cc.length + 8) return ok(d);
    d = d.replace(/^0+/, "");
    return d.length >= 7 ? ok(cc + d) : "";
  }
  return d.length >= 10 ? ok(d) : "";
};

// v95: whether a number can work, said while it is typed (a digit missing was accepted, and WhatsApp opened on nobody).
// Digits after the + of each country's numbers (landline and mobile)
const LLQA_PHONE_LEN = { 1: [11, 11], 44: [12, 12], 92: [12, 12], 971: [11, 12], 966: [12, 12], 61: [11, 11], 353: [11, 12], 974: [11, 11], 965: [11, 11], 968: [11, 11], 973: [11, 11], 64: [10, 12], 91: [12, 12] };
const llqaPhoneHint = (phone, country) => {
  const raw = String(phone || "").trim();
  if (!raw) return null;
  const plus = /^(\+|00)/.test(raw);
  const own = LLQA_CC[String(country || "").trim().toLowerCase()] || "";
  let d = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) d = d.slice(2);
  if (!plus) d = own ? (d.startsWith(own) && d.length > 10 ? d : own + d.replace(/^0+/, "")) : "";
  if (!d) return { ok: false, text: "⚠ Start with + and the country code, for example +1 555 010 1234." };
  const cc = Object.keys(LLQA_PHONE_LEN).sort((a, b) => b.length - a.length).find((k) => d.startsWith(k));
  const len = cc && LLQA_PHONE_LEN[cc];
  if (len && (d.length < len[0] || d.length > len[1])) {
    const n = d.length < len[0] ? len[0] - d.length : d.length - len[1];
    return { ok: false, text: "⚠ " + n + " digit" + (n === 1 ? "" : "s") + (d.length < len[0] ? " missing" : " too many") + ": a " + (cc === "1" ? "USA / Canada" : "+" + cc) + " number has " + (len[0] - cc.length) + (len[1] > len[0] ? "–" + (len[1] - cc.length) : "") + " digits after +" + cc + "." };
  }
  return llqaPhone(raw, country) ? { ok: true, text: "✓ WhatsApp opens on +" + d } : { ok: false, text: "⚠ This number can't work: write it with + and the country code." };
};

/* ---------- message templates ---------- */
const LLQA_TEMPLATES = [
  ["welcome", "Welcome + class times",
    "Assalamu Alaikum {parent},\n\nWelcome to {academy}! 🌙 {student}'s classes are booked ({zone} time):\n{schedule}\nTeacher: {teacher}\n\nParent Portal: {portalLink}\nParent ID: {portalId} · PIN: {pin}\n(Attendance, progress and teacher notes are there.)\n\nJazakAllah Khair!"],
  ["portalIntro", "Parent Portal intro (existing families)",
    "Assalamu Alaikum {parent},\n\n{student}'s attendance, daily progress and teacher notes are now in our Parent Portal:\n{portalLink}\nParent ID: {portalId} · PIN: {pin}\n\nYou can also ask for leave or a different class time there. Classes ({zone} time):\n{schedule}\n\nJazakAllah Khair!"],
  ["classReminder", "Class reminder",
    "Assalamu Alaikum {parent}, a reminder that {student}'s class with {teacher} is {nextClass} ({zone} time). JazakAllah Khair!"],
  ["newTimes", "New class times",
    "Assalamu Alaikum {parent}, {student}'s class times have changed ({zone} time):\n{schedule}\nTeacher: {teacher}\n\nJazakAllah Khair!"],
  ["trialFollowUp", "Trial check-in",
    "Assalamu Alaikum {parent}, how are {student}'s trial classes going? {trialDone} of {trialTarget} done so far. Is the class time still good for you?"],
  ["trialComplete", "Trial complete — fee",
    "Assalamu Alaikum {parent},\n\nAlhamdulillah, {student} has completed the {trialTarget} trial classes with {teacher}. 🎉\n\nTo continue the classes, the fee is {fee}. Please let us know when you'd like to start and how you prefer to pay.\n\nJazakAllah Khair!"],
  ["feeDue", "Fee reminder",
    "Assalamu Alaikum {parent}, a gentle reminder that {student}'s fee ({fee}) is due. Please let us know once it's sent. JazakAllah Khair!"],
  ["missedClass", "Missed class",
    "Assalamu Alaikum {parent}, {student} missed the class on {date}. Is everything okay? We can arrange a make-up class."],
  ["shiftFeedback", "New teacher — after a week",
    "Assalamu Alaikum {parent}, {student} has now had a week of classes with {teacher}. How are the classes going? Your feedback helps us. JazakAllah Khair!"],
  ["clockChange", "Clock change",
    "Assalamu Alaikum {parent}, clocks change on {changeDate}. From then, {student}'s class will be at {newTime} your time (same teacher). Please tell us if that doesn't suit you."],
  ["clockChanged", "After a clock change",
    "Assalamu Alaikum {parent}, after the clock change {student}'s class is now at {newTime} your time (same teacher). If you'd prefer to keep the old time, reply and we'll move it."],
  ["slotFree", "Waitlist — time free",
    "Assalamu Alaikum {parent}, good news: the class time you asked for is now available — {wantTime} ({zone} time). Reply to confirm and we'll book it for {student}."],
  ["clockKept", "Clock change — time kept",
    "Assalamu Alaikum {parent}, the clocks have changed — {student}'s class stays at your usual time ({zone} time):\n{schedule}\nJazakAllah Khair!"],
  // v66
  ["firstClass", "After the first class",
    "Assalamu Alaikum {parent}, {student} had the first class with {teacher}. How did it go? Is the class time working well for you? JazakAllah Khair!"],
  ["monthlyReport", "Monthly progress report",
    "Assalamu Alaikum {parent},\n\nHere is {student}'s update for the last 30 days:\n• Classes: {classes} (attended {present}, {pct})\n• Current lesson: {lesson}\n• Teacher: {teacher}\n\nDaily progress and teacher notes are in the Parent Portal: {portalLink} (Parent ID {portalId}).\nJazakAllah Khair!"],
  ["checkIn", "Check-in (missed classes)",
    "Assalamu Alaikum {parent}, we noticed {student} has missed some classes recently. Is everything okay? If the class time or teacher doesn't suit you, we can change it. JazakAllah Khair!"],
  ["holidayNotice", "Holiday notice",
    "Assalamu Alaikum {parent}, the academy is closed for {holiday} ({holidayDates}) — no classes on these days. Classes continue on {resume} at the usual time. JazakAllah Khair!"],
  ["ramadanNotice", "Ramadan message",
    "Assalamu Alaikum {parent}, Ramadan Mubarak! 🌙 {student}'s classes continue during Ramadan ({holidayDates}) at the usual time. JazakAllah Khair!"],
  ["coverFamily", "Teacher on leave — cover",
    "Assalamu Alaikum {parent}, {teacherName} is on leave on {date}, so {cover} will teach {student}'s class at the usual time ({time}). JazakAllah Khair!", "ctx"],
  ["classOff", "Class cancelled — teacher on leave",
    "Assalamu Alaikum {parent}, {student}'s class on {date} ({time}) can't take place because the teacher is on leave. We'll arrange a make-up class — please tell us a time that suits you. JazakAllah Khair!", "ctx"],
  ["feeReceipt", "Payment received",
    "Assalamu Alaikum {parent}, JazakAllah Khair — we have received {amount} for {student}'s fee ({month}).", "ctx"],
  ["approvalAsk", "Ask the parent to approve",
    "Assalamu Alaikum {parent},\n\n{proposal}\n\nPlease approve or decline here: {approvalLink}\n(or simply reply to this message). JazakAllah Khair!", "ctx"],
  ["requestReply", "Reply to a request",
    "Assalamu Alaikum {parent}, about your request ({request}): {decision}. JazakAllah Khair!", "ctx"],
  ["custom", "Custom message", "Assalamu Alaikum {parent},\n\n"],
  // to teachers (not shown in the family message list)
  ["teacherMoves", "Teachers — moved classes",
    "Assalamu Alaikum {name}, the clocks changed for some families, so these classes move to keep the families' usual time:\n{moves}\n\nYour Timetable already shows the new times. JazakAllah Khair!", "staff"],
  ["coverTeacher", "Teachers — cover classes",
    "Assalamu Alaikum {name}, please take these classes (Pakistan time) while their teacher is on leave:\n{moves}\n\nThey are in your Today's Classes. JazakAllah Khair!", "staff"],
  ["holidayTeachers", "Teachers — holiday",
    "Assalamu Alaikum {name}, a reminder that the academy is closed for {holiday} ({holidayDates}) — no classes on these days. JazakAllah Khair!", "staff"],
  ["portalReply", "Reply in the Parent Portal",
    "Assalamu Alaikum {parent}, there's a reply for you about {student} in our Parent Portal: {portalLink} (Parent ID {portalId}). JazakAllah Khair!"],
  ["portalPin", "Parents Portal — sign-in PIN",
    "Assalamu Alaikum {parent}, here is your sign-in for our Parents Portal: {portalLink} — choose Parent Portal, Parent ID {portalId}, PIN {pin}. Please keep the PIN private. JazakAllah Khair!"],
  ["teacherPin", "Teachers — sign-in PIN",
    "Assalamu Alaikum {name},\n\nYour Teacher Portal PIN is {pin}. Open {portalLink}, choose Teacher Portal and your name. Please keep it private.\n\nJazakAllah Khair!", "staff"],
  ["staffPass", "Staff — temporary password",
    "Assalamu Alaikum {name},\n\nYour CRM sign-in: open {portalLink}, choose {role} and your name. Temporary password: {pin} — you'll set your own when you sign in.\n\nJazakAllah Khair!", "staff"],
  ["trainingReminder", "Teachers — training reminder",
    "Assalamu Alaikum {name},\n\nA reminder: training \"{topic}\" is on {when} at {place}. Please be on time.\n\nJazakAllah Khair!", "staff"],
];
const llqaTplName = (k) => (LLQA_TEMPLATES.find((x) => x[0] === k) || [k, !k || k === "call" ? "Phone call" : k])[1]; // v93: a call has no message text ("undefined just now")
const llqaTplText = (k, messaging) => {
  const own = messaging && messaging.templates && messaging.templates[k];
  if (own && String(own).trim()) return String(own);
  return (LLQA_TEMPLATES.find((x) => x[0] === k) || LLQA_TEMPLATES[LLQA_TEMPLATES.length - 1])[2];
};
const llqaPortalLink = (messaging) => {
  if (messaging && messaging.portalLink) return messaging.portalLink;
  try {
    return window.location.origin + window.location.pathname;
  } catch (e) {
    return "";
  }
};
// "today at 05:00 PM" / "tomorrow at …" / "on Wed at …" on the family's clock.
const llqaNextRow = (s, now) => {
  const B = LLQABooking;
  const tz = (s && (B.timezoneFor(s.country, s.state) || s.tz)) || "";
  const rows = s ? B.scheduleOf(s).filter((r) => r.day && r.time) : [];
  if (!tz || !rows.length) return null;
  let wd = "";
  let mins = 0;
  try {
    // v66.2: the family's clock from the CRM's own offset (2026 Canada rules included)
    const at = now || new Date();
    const loc = new Date(at.getTime() + B.offsetAt(tz, at) * 60000);
    wd = B.DAYS[(loc.getUTCDay() + 6) % 7];
    mins = loc.getUTCHours() * 60 + loc.getUTCMinutes();
  } catch (e) {
    return null;
  }
  const di = B.DAYS.indexOf(wd);
  if (di < 0) return null;
  let best = null;
  rows.forEach((r) => {
    const p = parseUSTime(r.time);
    if (!p) return;
    const m = p.hour * 60 + p.minute;
    let k = (B.DAYS.indexOf(r.day) - di + 7) % 7;
    if (k === 0 && m < mins) k = 7;
    const score = k * 1440 + m;
    if (!best || score < best.score) best = { score, k, r };
  });
  return best;
};
const llqaNextClass = (s, now) => {
  const best = llqaNextRow(s, now);
  if (!best) return "";
  const t = LLQABooking.timeLabel(best.r.time);
  return best.k === 0 ? "today at " + t : best.k === 1 ? "tomorrow at " + t : "on " + best.r.day + " at " + t;
};
// Fill a template for a student (or a waitlist family) — extra overrides.
const llqaFill = (text, s, extra, messaging) => {
  const B = LLQABooking;
  const st = s || {};
  const tz = B.timezoneFor(st.country, st.state) || st.tz || "";
  const rows = B.scheduleOf(st).filter((r) => r.day && r.time);
  const info = llqaTrialInfo(st);
  const fee = st.fee_amount
    ? st.fee_amount + " " + (st.currency || "USD") + " per month"
    : "the monthly fee";
  // v66: last 30 days and the next holiday, for the report / holiday messages
  const today = todayPK();
  const ms = st.id != null ? llqaMonthStats(st, LLQAApp.ctx.dailyProgress, today) : { classes: 0, present: 0, pct: null };
  const hol = llqaNextHoliday(today);
  const names = llqaTeachersOf(st);
  const next = names.length > 1 && /\{nextClass\}/.test(String(text || "")) ? llqaNextRow(st) : null; // v93: a reminder names the teacher of that class
  const v = {
    classes: String(ms.classes),
    present: String(ms.present),
    pct: ms.pct == null ? "—" : ms.pct + "%",
    lesson: st.lastLesson || "—",
    page: st.page ? String(st.page) : "—",
    holiday: hol ? hol.name || "the holiday" : "the holiday",
    holidayDates: hol ? llqaRangeLabel(hol.from, hol.to) : "",
    resume: hol ? llqaDateLabel(llqaAddDays(hol.to || hol.from, 1)) : "",
    parent: st.parent || "",
    student: llqaStuName(st), // v93
    teacher: (next && next.r.teacher) || llqaAnd(names) || "your teacher", // v93: a subject student can have several
    schedule: rows.length ? rows.map((r) => "• " + r.day + " " + B.timeLabel(r.time)).join("\n") : "• (time to be confirmed)",
    zone: llqaZoneLabel(tz) || "your",
    portalId: st.parentId || "—",
    pin: llqaPinFor(st.parentId), // v81: the family's sign-in PIN
    portalLink: llqaPortalLink(messaging),
    academy: (messaging && messaging.academy) || "Let's Learn Quran Academy",
    nextClass: llqaNextClass(st) || "at the usual time",
    trialDone: String(info.done),
    trialTarget: String(info.target),
    fee,
    date: llqaDateLabel(todayPK()),
    // v95: chosen by hand these stayed as "{deadline}", "{offer}" in the message to the family
    deadline: llqaDateLabel(llqaAddDays(today, 3)),
    offer: typeof llqaWinbackOffer === "function" ? llqaWinbackOffer() : "",
    promise: st.feeChase && st.feeChase.promise && st.feeChase.promise.date ? llqaDateLabel(st.feeChase.promise.date) : null,
    ...(extra || {}),
  };
  return String(text || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : m));
};
// v95: what is still a blank in a message ({newTime}, {wantTime} …): such a message isn't offered by hand and isn't sent
const llqaBlanks = (text) => [...new Set(String(text || "").match(/\{[A-Za-z]\w*\}/g) || [])];
const llqaBlankNote = (text) => {
  const b = llqaBlanks(text);
  return b.length ? React.createElement("div", { role: "alert", style: { color: c.danger, fontSize: 11, marginTop: 6 } }, llqaLabel("⚠ Not ready to send: write the right words in place of " + b.join(", ") + ".")) : null;
};
const llqaLastMsg = (log, studentId, template) => {
  let best = null;
  // v66: the log is grouped by student once (it grows every day)
  (llqaLogIndex(log).byStu.get(String(studentId)) || []).forEach((m) => {
    if (template && m.template !== template) return;
    if (!best || String(m.at) > String(best.at)) best = m;
  });
  return best;
};
// Best message to send now.
const llqaSuggest = (s, log) => {
  const info = llqaTrialInfo(s);
  if (info.stage === "complete") return "trialComplete";
  if (s.fee === "overdue" || s.fee === "partial") return "feeDue";
  if (!llqaLastMsg(log, s.id, "welcome")) return "welcome";
  if (info.active) return "trialFollowUp";
  return "custom";
};
const llqaLogMsg = (entry) => {
  const set = LLQAApp.ctx.setMessageLog;
  if (typeof set !== "function") return;
  const u = LLQAApp.ctx.user || {};
  const e = {
    id: "m_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    at: new Date().toISOString(),
    by: u.name || u.role || "",
    ...entry,
  };
  if (e.text) e.text = String(e.text).slice(0, 600);
  set((prev) => [...(prev || []), e]);
};
const llqaWhatsApp = (digits, text, meta) => {
  if (!digits) return false;
  try {
    window.open("https://wa.me/" + digits + "?text=" + encodeURIComponent(text || ""), "_blank", "noopener");
  } catch (e) {}
  llqaLogMsg({ channel: "whatsapp", phone: digits, text, ...(meta || {}) });
  return true;
};
// Call through the academy dialer when its link is set in the templates
// settings ({phone} is replaced), otherwise the computer's phone app.
const llqaCall = (digits, meta) => {
  if (!digits) return false;
  const dialer = String((LLQAApp.ctx.messaging && LLQAApp.ctx.messaging.dialer) || "").trim();
  try {
    if (dialer && dialer.includes("{phone}")) window.open(dialer.split("{phone}").join(encodeURIComponent("+" + digits)), "_blank", "noopener");
    else window.location.href = "tel:+" + digits;
  } catch (e) {}
  llqaLogMsg({ channel: dialer ? "dialer" : "call", phone: digits, ...(meta || {}) });
  return true;
};

/* ---------- today's classes ---------- */
// Every class on a Pakistan date: night slots belong to the next Pakistan
// morning, because Timetable rows follow the family's day.
// v66: the Pakistan weekday and family time of a Timetable slot, given the
// zone difference (Pakistan minus family, in minutes) — same as
// LLQABooking.pktDayOf, but the difference is worked out once per date.
const llqaPktDayMemo = new Map();
const llqaPktDay = (rowDay, slot, diff) => {
  const k = rowDay + "|" + slot + "|" + diff;
  let v = llqaPktDayMemo.get(k);
  if (v === undefined) {
    if (llqaPktDayMemo.size > 20000) llqaPktDayMemo.clear();
    v = llqaPktDayRaw(rowDay, slot, diff);
    llqaPktDayMemo.set(k, v);
  }
  return v;
};
const llqaPktDayRaw = (rowDay, slot, diff) => {
  const B = LLQABooking;
  const [h, m] = String(slot || "").split(":").map(Number);
  if (isNaN(h)) return { pktDay: rowDay, shift: 0, famTime: "" };
  const famMin = h * 60 + (m || 0) - diff;
  const shift = famMin < 0 ? 1 : famMin >= 1440 ? -1 : 0;
  const fam = ((famMin % 1440) + 1440) % 1440;
  return {
    pktDay: B.DAYS[(((B.DAYS.indexOf(rowDay) + shift) % 7) + 7) % 7],
    shift,
    famTime: B.fmt12(String(Math.floor(fam / 60)).padStart(2, "0") + ":" + String(fam % 60).padStart(2, "0")),
  };
};
// v67.2: every booked cell of the Timetable (with its family time zone), once
// per version of the teacher list — each day's class list reuses it
const llqaBookedMemo = new WeakMap();
const llqaBookedList = (teachers) => {
  const list = teachers || [];
  let v = llqaBookedMemo.get(list);
  if (!v) {
    v = [];
    LLQABooking.eachBooked(list, (c) => v.push({ ...c, tz: LLQABooking.timezoneFor(c.cell.country, c.cell.state) }));
    llqaBookedMemo.set(list, v);
  }
  return v;
};
/* ---------- v98: the Timetable on a date with other clocks ---------- */
// A family keeps its own time, so its classes move by an hour in Pakistan when its clocks change. The lists of the days
// after a coming change showed them at the old time until the change came: substitutes and make-ups for those days were
// planned an hour off and could land on another class. On the day of a change, the classes before it were shown at the new time.
const LLQA_DAY = 86400000;
const llqaDayStart = (date) => Date.parse(date + "T00:00:00Z") - 18000000; // midnight in Pakistan
const llqaZonesMemo = new WeakMap();
const llqaZonesOf = (teachers) => {
  const list = teachers || [];
  let v = llqaZonesMemo.get(list);
  if (!v) llqaZonesMemo.set(list, (v = new Set(llqaBookedList(list).map((x) => x.tz).filter(Boolean))));
  return v;
};
// the clock change of each of these zones between two moments: zone → the moment
const llqaZoneMoves = (zones, from, to) => {
  const B = LLQABooking, out = new Map();
  if (!(to > from)) return out;
  zones.forEach((tz) => {
    const was = B.offsetAt(tz, new Date(from));
    if (was === B.offsetAt(tz, new Date(to))) return;
    let lo = from, hi = to;
    while (hi - lo > 1000) {
      const mid = Math.floor((lo + hi) / 2);
      if (B.offsetAt(tz, new Date(mid)) === was) lo = mid;
      else hi = mid;
    }
    out.set(tz, Math.round(hi / 60000) * 60000);
  });
  return out;
};
// the classes that are not at their family's time at that moment (what llqaClockFix moves)
const llqaClockDue = (students, teachers, when) => {
  const B = LLQABooking, ix = B.indexCells(teachers || []), memo = new Map(), out = [];
  const toPk = (day, time, tz) => {
    const k = day + "|" + time + "|" + tz;
    if (!memo.has(k)) memo.set(k, B.toPkt(day, time, tz, when));
    return memo.get(k);
  };
  (students || []).forEach((s) => {
    if (!s || s.status === "quit" || !Array.isArray(s.schedule)) return;
    const tz = B.timezoneFor(s.country, s.state) || s.tz;
    if (!tz) return;
    let cells = null;
    const rows = [];
    s.schedule.forEach((r, ri) => {
      if (!r || !r.day || !r.time || !r.pktSlot) return;
      const pk = toPk(r.day, r.time, tz);
      if (!pk || pk.slot === r.pktSlot) return;
      if (!cells) cells = B.cellsFromIndex(ix, s);
      const cell = cells.find((x) => x.day === r.day && x.slot === r.pktSlot && (!r.teacher || x.teacher === r.teacher));
      if (cell) rows.push({ ri, row: r, cell, kind: "moved", needSlot: pk.slot, needPk: pk });
    });
    if (rows.length) out.push({ s, tz, zone: llqaZoneLabel(tz), rows });
  });
  return out;
};
// a moved student's own class rows
const llqaClockRows = (moved) => {
  const byId = new Map(moved.map((m) => [String(m.s.id), m]));
  return (x) => {
    const m = x && byId.get(String(x.id));
    if (!m || !Array.isArray(x.schedule)) return x;
    return {
      ...x,
      schedule: x.schedule.map((r, i) => {
        const mv = m.rows.find((y) => y.ri === i);
        return mv ? { ...r, pktSlot: mv.to, pktDay: mv.toDay } : r;
      }),
    };
  };
};
// The lists as the automatic work will leave them after the clock changes that come until then; null when none comes.
// { teachers, students, moves: zone → the moment, moved, skipped: the classes that need a person's decision }
const llqaClockAhead = (to) => {
  const ctx = LLQAApp.ctx || {}, T = ctx.teachers || [], S = ctx.students || [], now = Date.now();
  if (!(to > now)) return null;
  const moves = llqaZoneMoves(llqaZonesOf(T), now, to);
  if (!moves.size) return null;
  const days = [...new Set([...moves.values()].map((m) => Math.floor((m + 18000000) / LLQA_DAY)))].sort((a, b) => a - b); // Pakistan dates
  const v = llqaCachedFor(T, "ahead:" + days.join(","), [S, S.length, T.length], () => {
    let t = T, s = S, skipped = [];
    const moved = [];
    days.forEach((d) => {
      const when = new Date((d + 1) * LLQA_DAY - 18000000 - 60000); // the evening of that day
      const r = llqaClockFix(llqaClockDue(s, t, when), t, when);
      t = r.teachers;
      if (r.moved.length) s = s.map(llqaClockRows(r.moved));
      moved.push(...r.moved);
      skipped = r.skipped;
    });
    return { teachers: t, students: s, moved, skipped };
  });
  return { ...v, moves };
};
const llqaClockAuto = () => ((LLQAApp.ctx || {}).automation || {}).clockAuto !== false;
// the teachers with their Timetable as it will be on a date
const llqaTeachersOn = (date) => {
  const a = llqaClockAuto() ? llqaClockAhead(llqaDayStart(date) + LLQA_DAY - 60000) : null;
  return a ? a.teachers : (LLQAApp.ctx || {}).teachers || [];
};
// every booked class of the Timetable, each on the slot it has on that date
const llqaBookedOn = (date, teachers, students) => {
  const B = LLQABooking, list = llqaBookedList(teachers), zones = llqaZonesOf(teachers);
  if (!zones.size) return list;
  const start = llqaDayStart(date), end = start + LLQA_DAY - 60000, now = Date.now();
  const at = (slot) => start + llqaSlotMin(slot) * 60000;
  let out = list;
  const ahead = llqaClockAuto() ? llqaClockAhead(end) : null;
  if (ahead) {
    const ids = new Set((teachers || []).map((t) => String(t && t.id)));
    const change = (x) => (x.tz && ahead.moves.get(x.tz)) || 0;
    const before = (x) => change(x) >= start && at(x.slot) < change(x); // the change is on that very day, after this class
    out = list.filter((x) => !change(x) || before(x));
    llqaBookedList(ahead.teachers).forEach((x) => {
      if (change(x) && !before(x) && ids.has(String(x.teacherId))) out.push(x);
    });
  }
  const done = start < now ? llqaZoneMoves(zones, start, Math.min(end, now)) : new Map();
  if (done.size) {
    const byId = new Map((students || []).map((s) => [String(s.id), s]));
    out = out.flatMap((x) => {
      const m = x.tz && done.get(x.tz);
      const s = m && x.cell.sid != null && x.cell.sid !== "" ? byId.get(String(x.cell.sid)) : null;
      const r = s && Array.isArray(s.schedule) ? s.schedule.find((y) => y && y.day === x.day && y.pktSlot === x.slot && (!y.teacher || y.teacher === x.teacher)) : null;
      const pk = r && B.toPkt(r.day, r.time, x.tz, new Date(end));
      if (!pk || pk.slot !== x.slot) return [x]; // nobody has moved it: it was here all day
      const old = B.toPkt(r.day, r.time, x.tz, new Date(start));
      return [...(at(x.slot) >= m ? [x] : []), ...(old && at(old.slot) < m ? [{ ...x, slot: old.slot }] : [])];
    });
  }
  return out;
};
// The classes a student had on a past day before the classes were moved for a clock change (clsHist): on the day of the
// change itself, and until somebody opened the CRM, the ones after it were already at the family's new hour
const llqaHistOn = (h, date) => {
  const B = LLQABooking, start = llqaDayStart(date);
  return h.cells.map((x) => {
    const m = x.tz ? llqaZoneMoves([x.tz], start - 14 * LLQA_DAY, start + llqaSlotMin(x.slot) * 60000).get(x.tz) : 0;
    if (!m) return x;
    const day = todayPK(new Date(m));
    if ((h.stu.clsHist || []).some((e) => e && e.until >= llqaAddDays(day, -1) && e.until < date)) return x; // moved already before that day
    const slot = llqaHm((((llqaSlotMin(x.slot) + B.offsetAt(x.tz, new Date(m - 60000)) - B.offsetAt(x.tz, new Date(m))) % 1440) + 1440) % 1440);
    return (h.stu.schedule || []).some((r) => r && r.day === x.day && r.pktSlot === slot && (!r.teacher || r.teacher === x.teacher)) ? { ...x, slot } : x;
  });
};
// Pakistan minus the family (minutes) at a slot of that date
const llqaDiffOn = (date) => {
  const B = LLQABooking, start = llqaDayStart(date), by = new Map();
  return (tz, slot) => {
    let v = by.get(tz);
    if (!v) {
      const a = B.offsetAt(tz, new Date(start)), b = B.offsetAt(tz, new Date(start + LLQA_DAY - 60000));
      by.set(tz, (v = a === b ? { one: 300 - a } : {}));
    }
    if (v.one !== undefined) return v.one;
    if (v[slot] === undefined) v[slot] = 300 - B.offsetAt(tz, new Date(start + llqaSlotMin(slot) * 60000));
    return v[slot];
  };
};

// v66: worked out once per data change (screens ask for the same day many times)
const llqaClassesOn = (date, teachers, students, dailyProgress) => {
  const ctx = LLQAApp.ctx;
  const n = (a) => (Array.isArray(a) ? a.length : -1);
  return llqaCachedFor(
    teachers,
    "cls:" + date,
    [students, dailyProgress, ctx.leaves, ctx.covers, ctx.calendar, ctx.makeups, n(teachers), n(students), n(dailyProgress), n(ctx.leaves), n(ctx.covers), n(ctx.makeups),
      llqaClockAuto(), date >= llqaToday() ? Math.floor(Date.now() / 1800000) : 0], // v98: a clock change comes without any change in the data
    () => llqaClassesOnRaw(date, teachers, students, dailyProgress),
  );
};
const llqaClassesOnRaw = (date, teachers, students, dailyProgress) => {
  const B = LLQABooking;
  const wd = llqaWeekday(date);
  const byId = new Map((students || []).map((s) => [String(s.id), s]));
  const tById = new Map((teachers || []).map((t) => [String(t.id), t]));
  const dpx = llqaDpIndex(dailyProgress);
  const diffAt = llqaDiffOn(date); // v98: the family's clock at the class itself (it was the one at noon)
  const holiday = llqaHolidayOn(date, "holiday");
  const out = [];
  const hist = llqaClsHistFor(date, students, teachers); // v74: a student whose classes changed since had these that day
  const add = (c, past) => {
    const cell = c.cell;
    const tz = c.tz;
    let pd = { pktDay: c.day, shift: 0, famTime: "" };
    if (tz) pd = llqaPktDay(c.day, c.slot, diffAt(tz, c.slot));
    if (pd.pktDay !== wd) return;
    const stu =
      cell.sid != null && cell.sid !== ""
        ? byId.get(String(cell.sid))
        : B.ownerOf(cell, c, students || []) || (students || []).find((s) => B.sameStudent(cell, s)); // v93: one who is here before one who quit
    if (!past && stu && hist.has(String(stu.id))) return; // v74: that day this student had the classes kept in clsHist
    const entry = stu ? llqaClsEntry(dpx, stu.id, date, c.slot) : null; // v73: this class's own record
    // (v66: a scheduled leave counts on its dates before it starts)
    const onLeave = llqaStuAwayOn(stu, llqaFamDate(date, c.day)); // v73.1: a leave that is over still counts on its days; v99: the family's own days
    // v66: teacher on leave, a substitute (or class off) for this date, holidays.
    // A cover made for a leave that was later cancelled doesn't count; nor
    // does a substitute who is on leave that day too.
    const t = tById.get(String(c.teacherId)) || { id: c.teacherId, name: c.teacher };
    const tLeave = llqaLeaveOn(t, date);
    const left = ((llqaTeacherGone(t) || t.status === "quit") && llqaIsDay(t.leftOn) && date > t.leftOn) || llqaOnBreak(t, date); // v78: after their last day; v100: or before they came back
    const rec = llqaCoverOn(date, c.teacherId, c.day, c.slot, stu ? stu.id : cell.sid);
    const stale = !!rec && rec.leaveId != null && rec.leaveId !== "" && !(tLeave && llqaSameLeave(tLeave, rec.leaveId));
    const cover = stale ? null : rec;
    const hasSub = !!(cover && cover.coverId != null && cover.coverId !== "");
    const subAway = hasSub && !!llqaLeaveOn(tById.get(String(cover.coverId)) || { id: cover.coverId, name: cover.cover }, date);
    out.push({
      key: c.teacherId + "|" + c.day + "|" + c.slot + (past && stu && out.some((o) => o.key === c.teacherId + "|" + c.day + "|" + c.slot) ? "|h" + stu.id : ""),
      teacherId: c.teacherId,
      teacher: t.name || c.teacher, // v93: the name they have now (past days kept the old one: two rows in the scores)
      rowDay: c.day,
      slot: c.slot,
      min: llqaSlotMin(c.slot),
      cell,
      tz,
      famTime: pd.famTime,
      stu: stu || null,
      entry: entry || null,
      onLeave,
      quit: !!stu && stu.status === "quit",
      tLeave,
      cover,
      covered: hasSub && !subAway,
      subAway,
      off: !!(cover && cover.cancelled),
      kept: !!(cover && cover.keep),
      holiday,
      by: hasSub && !subAway ? (tById.get(String(cover.coverId)) || {}).name || cover.cover : t.name || c.teacher,
      left, // v78
    });
  };
  llqaBookedOn(date, teachers, students).forEach((c) => add(c, false));
  hist.forEach((h) => llqaHistOn(h, date).forEach((c) => add(c, true)));
  // v67: make-up classes booked for this date
  if (typeof llqaMakeupItems === "function") llqaMakeupItems(date, tById, byId, dpx, holiday).forEach((x) => out.push(x));
  out.sort((a, b) => a.min - b.min || String(a.teacher).localeCompare(String(b.teacher)));
  return out;
};
const llqaNoCover = (it) => !!it.tLeave && !it.covered && !it.off && !it.kept && !it.left && !it.onLeave && !it.quit && !it.holiday && !it.entry;
// What to show for one class on that date.
const llqaClassState = (it, date, nowMin) => {
  const today = llqaToday();
  if (it.entry) {
    const a = String(it.entry.attended || "").toLowerCase();
    return a === "absent"
      ? { k: "absent", text: "✗ Absent", col: c.danger }
      : a === "excused"
        ? { k: "excused", text: "Excused", col: c.textSec }
        : { k: "logged", text: "✓ " + (a === "late" ? "Late" : "Present"), col: c.success };
  }
  if (it.onLeave) return { k: "leave", text: "On leave", col: c.textSec };
  if (it.quit) return { k: "quit", text: "Quit — slot still booked", col: c.warn };
  if (it.left && !it.covered) return { k: "left", text: "Teacher left — move this student", col: c.danger }; // v78
  // v66: holidays, class off, teacher on leave without a substitute
  if (it.holiday) return { k: "holiday", text: "🗓 " + (it.holiday.name || "Holiday"), col: c.textSec };
  if (it.off) return { k: "off", text: "Class off — teacher on leave", col: c.textSec };
  if (it.tLeave && !it.covered && !it.kept)
    return date < today
      ? { k: "noteacher", text: "Teacher was on leave", col: c.warn }
      : { k: "cover", text: it.subAway ? "⚠ Substitute on leave too" : "⚠ Needs cover", col: c.danger };
  if (date < today) return { k: "missing", text: "⚠ Not logged", col: c.danger };
  if (date > today) return { k: "upcoming", text: "Upcoming", col: c.textSec };
  const n = nowMin == null ? llqaNowPkMin() : nowMin;
  if (n < it.min - 10) {
    const d = it.min - n;
    return { k: "upcoming", text: "In " + (d >= 60 ? Math.floor(d / 60) + "h " : "") + (d % 60) + "m", col: c.accent };
  }
  if (n <= it.min + 40) return { k: "now", text: "● Now", col: c.success };
  return { k: "missing", text: "⚠ Not logged", col: c.danger };
};

/* ---------- waitlist ---------- */
const llqaDeptOk = (course, subjects) => (t) =>
  course !== "Subject"
    ? !t.department || t.department === "Quran" || t.department === "Both"
    : (t.department === "Subject" || t.department === "Both") &&
      (!(subjects || []).length || (subjects || []).some((s) => (t.subjects || []).includes(s)));
// Is the wanted time free now? (preferred teacher first, then anyone suitable)
const llqaWaitMatch = (w, teachers) => {
  const B = LLQABooking;
  const tz = w.tz || B.timezoneFor(w.country, w.state);
  const pk = tz ? B.toPkt(w.wantDay, w.wantTime, tz) : null;
  if (!pk) return { pk: null, tz, free: [], preferred: false };
  const subs = Array.isArray(w.specificSubject) ? w.specificSubject : [];
  const ok = llqaDeptOk(w.course, subs);
  const own = w.studentId != null && w.studentId !== "" ? { id: w.studentId, name: w.name, parent: w.parent } : null;
  const free = (teachers || [])
    .filter((t) => B.isActive(t) && ok(t) && B.slotInfo(t, pk.rowDay, pk.slot, own, pk.pktDay).state === "free")
    .map((t) => t.name);
  return { pk, tz, free, preferred: !!w.teacher && free.includes(w.teacher) };
};
const llqaWaitingFree = (waitlist, teachers) =>
  (waitlist || []).filter((w) => w && w.status === "waiting" && llqaWaitMatch(w, teachers).free.length > 0);
// After slots are freed: tell the admin about families who can now be booked.
const llqaWaitCheck = (beforeTeachers, afterTeachers) => {
  const list = LLQAApp.ctx.waitlist || [];
  if (!list.length) return [];
  const was = new Set(llqaWaitingFree(list, beforeTeachers).map((w) => w.id));
  const now = llqaWaitingFree(list, afterTeachers).filter((w) => !was.has(w.id));
  if (now.length)
    llqaToast({
      kind: "waitlist",
      key: "wait-" + now.map((w) => w.id).join(","),
      text:
        "⏳ A freed time suits " + now.length + " waiting famil" + (now.length === 1 ? "y" : "ies") + ": " +
        now.map((w) => w.name + " (" + w.wantDay + " " + LLQABooking.timeLabel(w.wantTime) + ")").join(", "),
    });
  return now;
};
// Add the form's family to the waitlist for one wanted time.
const llqaAddWaitlist = (pf, row, own) => {
  const set = LLQAApp.ctx.setWaitlist;
  if (typeof set !== "function") return "The waitlist isn't available here.";
  if (!String(pf.name || "").trim() || !String(pf.parent || "").trim())
    return llqaAt("Enter the student's and parent's names first, then add them to the waitlist.", ["Student name", "Parent name|Parent / Guardian Name"]);
  const odd = llqaReachBad(pf, null, "Phone / WhatsApp"); // v103
  if (odd) return odd;
  const B = LLQABooking;
  const tz = B.timezoneFor(pf.country, pf.state);
  const dup = (LLQAApp.ctx.waitlist || []).some(
    (w) =>
      w.status === "waiting" &&
      String(w.name).trim().toLowerCase() === String(pf.name).trim().toLowerCase() &&
      w.wantDay === row.day &&
      w.wantTime === row.time,
  );
  if (dup) return llqaAt("⏳ " + pf.name + " is already on the waitlist for " + row.day + " " + B.timeLabel(row.time) + ".", ["Wanted time"]);
  const u = LLQAApp.ctx.user || {};
  set((prev) => [
    ...(prev || []),
    {
      id: "w_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      status: "waiting",
      name: String(pf.name).trim(),
      parent: String(pf.parent).trim(),
      phone: pf.phone || "",
      email: pf.email || "",
      country: pf.country || "USA",
      state: pf.state || "",
      tz: tz || "",
      age: pf.age || "",
      gender: pf.gender || "",
      course: pf.course || "Quran",
      specificSubject: pf.course === "Subject" && Array.isArray(pf.specificSubject) ? pf.specificSubject : [],
      wantDay: row.day,
      wantTime: row.time,
      teacher: row.teacher || "",
      studentId: own && own.id != null ? own.id : pf.editingId != null ? pf.editingId : null,
      notes: pf.notes || "",
      createdAt: new Date().toISOString(),
      createdBy: u.name || u.role || "",
    },
  ]);
  return "⏳ Added to the waitlist: " + row.day + " " + B.timeLabel(row.time) +
    ". It shows in Sales → Waitlist, and you'll be told the moment a teacher is free then.";
};
const llqaWaitDone = (id, studentId) => {
  const set = LLQAApp.ctx.setWaitlist;
  if (!id || typeof set !== "function") return;
  set((prev) =>
    (prev || []).map((w) =>
      w.id === id ? { ...w, status: "booked", studentId: studentId != null ? studentId : w.studentId, bookedAt: new Date().toISOString() } : w,
    ),
  );
};

/* ---------- clock changes ---------- */
// Next change within ~8 months, and the latest one in the last 30 days.
const llqaNextChange = (tz, from) => {
  const B = LLQABooking;
  let start = from || new Date();
  for (let i = 0; i < 4; i++) {
    const cc = B.clockChange(tz, start);
    if (cc) return cc;
    start = new Date(start.getTime() + 60 * 86400000);
  }
  return null;
};
const llqaRecentChange = (tz, now) => {
  const n = now || new Date();
  const cc = LLQABooking.clockChange(tz, new Date(n.getTime() - 30 * 86400000));
  return cc && cc.date.getTime() <= n.getTime() ? cc : null;
};
// Every booked class whose family time and Pakistan slot no longer match
// ("moved": a change already happened) or will stop matching at the next
// change ("upcoming"). Uses each student's saved class rows.
// v66: reused for 5 minutes while the students and Timetable are unchanged
const llqaClockReport = (students, teachers, now) =>
  now
    ? llqaClockReportRaw(students, teachers, now)
    : llqaCachedFor(
        teachers,
        "clock",
        [students, Array.isArray(students) ? students.length : -1, Array.isArray(teachers) ? teachers.length : -1, Math.floor(Date.now() / 300000)],
        () => llqaClockReportRaw(students, teachers),
      );
const llqaClockReportRaw = (students, teachers, now) => {
  const B = LLQABooking;
  const n = now || new Date();
  const ix = B.indexCells(teachers || []);
  const out = [];
  // v66: the next clock change and each family time's Pakistan slot are the
  // same for every student in a time zone — worked out once per zone / time
  const nextByTz = new Map();
  const pkMemo = new Map();
  const toPk = (day, time, tz, d) => {
    const k = day + "|" + time + "|" + tz + "|" + d.getTime();
    if (!pkMemo.has(k)) pkMemo.set(k, B.toPkt(day, time, tz, d));
    const v = pkMemo.get(k);
    return v ? { ...v } : v;
  };
  (students || []).forEach((s) => {
    if (!s || s.status === "quit") return;
    const tz = B.timezoneFor(s.country, s.state) || s.tz; // v98: the place first, as everywhere
    if (!tz || !Array.isArray(s.schedule) || !s.schedule.length) return;
    const cells = B.cellsFromIndex(ix, s);
    if (!cells.length) return;
    if (!nextByTz.has(tz)) nextByTz.set(tz, llqaNextChange(tz, n));
    const next = nextByTz.get(tz);
    const rows = [];
    s.schedule.forEach((r, ri) => {
      if (!r || !r.day || !r.time || !r.pktSlot) return;
      const cell = cells.find((c) => c.day === r.day && c.slot === r.pktSlot && (!r.teacher || c.teacher === r.teacher));
      if (!cell) return;
      const nowPk = toPk(r.day, r.time, tz, n);
      if (!nowPk) return;
      const t = (teachers || []).find((x) => x.id === cell.teacherId);
      if (nowPk.slot !== r.pktSlot) {
        const fam = B.pktDayOf(r.day, r.pktSlot, tz, n).famTime;
        const info = B.slotInfo(t, nowPk.rowDay, nowPk.slot, s, nowPk.pktDay);
        rows.push({ ri, row: r, cell, kind: "moved", needSlot: nowPk.slot, needPk: nowPk, famNow: fam, free: info.state === "free", why: B.reasonText(info) });
      } else if (next) {
        const after = toPk(r.day, r.time, tz, new Date(next.date.getTime() + 2 * 3600000));
        if (after && after.slot !== r.pktSlot) {
          const fam = B.pktDayOf(r.day, r.pktSlot, tz, new Date(next.date.getTime() + 2 * 3600000)).famTime;
          const info = B.slotInfo(t, after.rowDay, after.slot, s, after.pktDay);
          rows.push({ ri, row: r, cell, kind: "upcoming", date: next.date, needSlot: after.slot, needPk: after, famAfter: fam, free: info.state === "free", why: B.reasonText(info) });
        }
      }
    });
    if (rows.length) out.push({ s, tz, zone: llqaZoneLabel(tz), next, rows });
  });
  return out;
};

/* ---------- clock changes: fix everything in one step (v65.1) ---------- */
// Moves every class whose family time drifted (a change already happened)
// to the Pakistan slot that keeps the family's usual time. All students move
// together, so chains work (A moves into B's old slot while B moves on). A
// student moves only if all their drifted classes can; the rest are left for
// a decision (the new slot is taken, outside the shift, or wanted twice).
// when (v98): the moment it is worked out for (a coming change), else now
const llqaClockFix = (entries, teachers, when) => {
  const B = LLQABooking;
  let cand = (entries || [])
    .map((e) => ({ e, rows: (e.rows || []).filter((x) => x.kind === "moved") }))
    .filter((x) => x.rows.length);
  const skipped = [];
  let freed = teachers || [];
  for (let round = 0; round < 200; round++) {
    freed = B.release(teachers || [], cand.flatMap((x) => x.rows.map((r) => r.cell)));
    const want = new Map();
    const bad = new Map();
    cand.forEach((x, i) => {
      x.rows.forEach((r) => {
        const t = freed.find((tt) => tt.id === r.cell.teacherId);
        const info = B.slotInfo(t, r.needPk.rowDay, r.needPk.slot, undefined, r.needPk.pktDay, when);
        // v98: wanted twice: the same real time (two families' rows can be two days), or the same place in the Timetable (their
        // Saturday morning in Sydney and their Saturday evening in Texas): the second one was written over the first
        const keys = [r.cell.teacherId + "|at|" + r.needPk.pktDay + "|" + r.needPk.slot, r.cell.teacherId + "|in|" + r.needPk.rowDay + "|" + r.needPk.slot];
        const two = keys.find((k) => want.has(k) && want.get(k) !== i);
        if (info.state !== "free") {
          if (!bad.has(i)) bad.set(i, B.fmt12(r.needSlot) + " PKT is " + B.reasonText(info));
        } else if (two) {
          const why = two.includes("|at|") ? "two classes need " + B.fmt12(r.needSlot) + " PKT with " + r.cell.teacher : "two classes need one place in " + r.cell.teacher + "'s Timetable (" + r.needPk.rowDay + " " + B.fmt12(r.needSlot) + " PKT)";
          bad.set(i, why);
          bad.set(want.get(two), why);
        } else keys.forEach((k) => want.set(k, i));
      });
    });
    if (!bad.size) break;
    cand.forEach((x, i) => {
      if (bad.has(i)) skipped.push({ s: x.e.s, why: bad.get(i) });
    });
    cand = cand.filter((_, i) => !bad.has(i));
  }
  const rowsAll = cand.flatMap((x) => x.rows);
  const next = !rowsAll.length
    ? teachers || []
    : freed.map((t) => {
        const mine = rowsAll.filter((r) => r.cell.teacherId === t.id);
        if (!mine.length) return t;
        const sch = JSON.parse(JSON.stringify(t._ttSchedule || {}));
        mine.forEach((r) => {
          if (!sch[r.needPk.rowDay]) sch[r.needPk.rowDay] = {};
          sch[r.needPk.rowDay][r.needPk.slot] = { ...r.cell.cell }; // same class, new Pakistan slot
        });
        return { ...t, _ttSchedule: sch };
      });
  const moved = cand.map((x) => ({
    s: x.e.s,
    zone: x.e.zone,
    rows: x.rows.map((r) => ({
      ri: r.ri,
      day: r.row.day,
      time: r.row.time,
      teacherId: r.cell.teacherId,
      teacher: r.cell.teacher,
      from: r.row.pktSlot,
      fromDay: r.row.pktDay || "",
      to: r.needPk.slot,
      toDay: r.needPk.pktDay,
    })),
  }));
  return { teachers: next, moved, skipped };
};
const llqaRunSig = (run) =>
  run ? JSON.stringify([(run.moved || []).map((m) => m.sid), (run.skipped || []).map((k) => k.sid + ":" + k.why)]) : "";
// Applies the fix and keeps a record of it (settings/automation.lastRun).
const llqaClockApply = (entries, opt) => {
  const ctx = LLQAApp.ctx;
  const o = opt || {};
  const before = ctx.teachers || [];
  const res = llqaClockFix(entries, before);
  if (res.moved.length) {
    ctx.setTeachers(res.teachers);
    const fixSched = llqaClockRows(res.moved);
    ctx.setStudents((prev) => (prev || []).map(fixSched));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster(res.moved.map((m) => fixSched(m.s)));
    llqaWaitCheck(before, res.teachers);
  }
  const run = {
    at: new Date().toISOString(),
    by: llqaByName(), // v67.3
    auto: !!o.auto,
    moved: res.moved.map((m) => ({ sid: m.s.id, name: m.s.name || "", zone: m.zone || "", rows: m.rows })),
    skipped: res.skipped.map((k) => ({ sid: k.s.id, name: k.s.name || "", why: k.why })),
  };
  const last = ctx.automation && ctx.automation.lastRun;
  // nothing new (same students still waiting for a decision): don't re-save
  if (!run.moved.length && llqaRunSig(run) === llqaRunSig(last && { moved: [], skipped: last.skipped })) return { ...run, same: true };
  if ((run.moved.length || run.skipped.length) && typeof ctx.setAutomation === "function")
    ctx.setAutomation((prev) => ({ ...(prev || {}), lastRun: run }));
  return run;
};
const llqaRunText = (run) => {
  if (!run) return "";
  const n = (run.moved || []).reduce((a, m) => a + m.rows.length, 0);
  const zones = [...new Set((run.moved || []).map((m) => m.zone).filter(Boolean))].join(", ");
  return (
    (n ? "Moved " + n + " class" + (n === 1 ? "" : "es") + " for " + run.moved.length + " student" + (run.moved.length === 1 ? "" : "s") + (zones ? " (" + zones + ")" : "") + " so families keep their usual time." : "No class could move by itself.") +
    ((run.skipped || []).length ? " " + run.skipped.length + " need a decision (the new time is taken)." : "")
  );
};
// One WhatsApp per teacher listing their moved classes (old → new PKT).
const llqaTeacherMoveItems = (run) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const byT = new Map();
  (run && run.moved ? run.moved : []).forEach((m) =>
    m.rows.forEach((r) => {
      const k = String(r.teacherId);
      if (!byT.has(k)) byT.set(k, []);
      byT.get(k).push("• " + m.name + " (" + r.day + " " + B.timeLabel(r.time) + " family time): " + (r.fromDay ? r.fromDay + " " : "") + B.fmt12(r.from) + " → " + (r.toDay ? r.toDay + " " : "") + B.fmt12(r.to) + " PKT");
    }),
  );
  return [...byT.entries()].map(([tid, lines]) => {
    const t = (ctx.teachers || []).find((x) => String(x.id) === tid) || {};
    return {
      student: { name: t.name || "Teacher", parent: t.name || "", phone: t.phone || "", country: "Pakistan" },
      template: "teacherMoves",
      extra: { name: t.name || "", moves: lines.join("\n") },
    };
  });
};
const llqaFamilyKeptItems = (run) => (run && run.moved ? run.moved : []).map((m) => ({ studentId: m.sid, template: "clockKept" }));
// Automatic fixing (on unless turned off): only for the admin side, only on
// cloud data fully loaded with nothing waiting to send, and only when there
// is something new to do.
const llqaClockAutoRun = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage()) return null;
  if ((ctx.automation || {}).clockAuto === false) return null;
  try {
    if (typeof LLQACloud !== "undefined" && LLQACloud.ready && (!LLQACloud.ready("students") || !LLQACloud.ready("teachers") || !LLQACloud.ready("doc:settings/automation"))) return null;
    const st = typeof LLQASync !== "undefined" && LLQASync.get ? LLQASync.get() : null;
    if (st && st.mode === "cloud" && (st.pending || st.sending)) return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  } catch (e) {
    return null;
  }
  const rep = llqaClockReport(ctx.students, ctx.teachers).filter((r) => r.rows.some((x) => x.kind === "moved"));
  if (!rep.length) return null;
  const run = llqaClockApply(rep, { auto: true });
  if (run && !run.same && (run.moved.length || run.skipped.length))
    llqaToast({ kind: "clockFixed", key: "clockFixed", run, text: "🕐 Clocks changed. " + llqaRunText(run) });
  return run;
};
// A week before a change: remind the admin once per session. v98: three weeks before when some classes can't move by
// themselves (their new time belongs to another class or is outside the shift): there is time to ask those families
const llqaClockSoon = (now) => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage()) return null;
  const n = now || new Date();
  const near = (d) => llqaClockReport(ctx.students, ctx.teachers, n).filter(
    (r) => r.next && r.rows.some((x) => x.kind === "upcoming") && r.next.date.getTime() - n.getTime() < d * 86400000,
  );
  const auto = (ctx.automation || {}).clockAuto !== false;
  let soon = near(7), stuck = [];
  const later = near(21);
  if (auto && later.length) {
    stuck = llqaClockStuck(later.map((r) => r.next.date).sort((a, b) => a - b)[0]);
    if (!soon.length && stuck.length) soon = later;
  }
  if (!soon.length) return null;
  const first = soon.map((r) => r.next.date).sort((a, b) => a - b)[0];
  const zones = [...new Set(soon.map((r) => r.zone))].join(", ");
  return {
    kind: "clockSoon",
    key: "clockSoon",
    text:
      "🕐 Clocks change on " + first.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + " (" + zones + "): " +
      soon.length + " student" + (soon.length === 1 ? "" : "s") + " affected. " +
      (auto
        ? stuck.length
          ? (stuck.length < soon.length ? "The others move by themselves; " : "") + stuck.length + " can't keep " + (stuck.length === 1 ? "its" : "their") + " time and need a decision: " + stuck.slice(0, 4).map((k) => k.s.name + " (" + k.why + ")").join("; ") + (stuck.length > 4 ? " and " + (stuck.length - 4) + " more" : "") + ". Ask these families now."
          : "Automatic fixing is on — their classes move after the change so families keep their time."
        : "Automatic fixing is off — fix them in Sales → Clock Changes after the change."),
  };
};
// v98: the students whose classes will not move by themselves at a coming change (all moves of that day worked out together)
const llqaClockStuck = (day) => {
  const a = llqaClockAhead(day.getTime() + 2 * 3600000);
  return a ? a.skipped : [];
};

/* ============================================================
   v65 — Part 2: pop-ups (message, send queue, reschedule, convert,
   quit, log class), notices, and the Add Student enrollment choice.
   ============================================================ */
const llqaPill = (text, col, bg, key, wrap) =>
  React.createElement(
    "span",
    {
      key,
      style: {
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 10,
        fontSize: 10,
        fontWeight: 700,
        color: col || c.textSec,
        background: bg || c.bgDeep,
        border: "1px solid " + llqaAlpha((col || c.border), "33"),
        whiteSpace: wrap ? "normal" : "nowrap",
      },
    },
    llqaIconize(text, { size: 11, keep: true, gap: 4 }), // v69: line icon, not emoji
  );
const llqaMini = (label, onClick, opt) => {
  const o = opt || {};
  const col = o.tone === "danger" ? c.danger : o.tone === "success" ? c.success : o.tone === "warn" ? c.warn : o.tone === "accent" ? c.accent : c.textSec;
  // v68: a solid button uses the button version of its colour and the text that reads on it
  const fill = o.tone === "danger" ? c.dangerFill : o.tone === "success" ? c.successFill : o.tone === "warn" ? c.warnFill : o.tone === "accent" ? c.gradientPrimary : c.textSec;
  const onFill = o.tone === "danger" ? c.dangerText : o.tone === "success" ? c.successText : o.tone === "warn" ? c.warnText : o.tone === "accent" ? c.accentText : c.bg;
  // v69: a leading emoji becomes a line icon drawn in the button's own colour (same on every computer)
  const isz = o.big ? 13 : 12;
  const kids = o.icon
    ? [React.createElement(llqaIcon(o.icon), { key: "ico", size: isz, "aria-hidden": true, "data-icon": o.icon, style: { marginRight: label ? 5 : 0, verticalAlign: "-2px" } }), label]
    : llqaIconize(label, { size: isz, keep: true, gap: 5 });
  const iconOnly = Array.isArray(kids) && !kids[1];
  return React.createElement(
    "button",
    {
      key: o.key || label,
      type: "button",
      title: o.title || "",
      "aria-label": iconOnly ? o.title || undefined : undefined,
      disabled: !!o.disabled,
      onClick: (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        if (!o.disabled) onClick();
      },
      style: {
        padding: o.big ? "8px 14px" : "5px 9px",
        borderRadius: 7,
        border: "1px solid " + (o.solid ? "transparent" : llqaAlpha(col, "55")),
        background: o.solid ? fill : "transparent",
        color: o.solid ? onFill : col,
        boxShadow: o.solid && !o.disabled ? "0 4px 12px -6px " + llqaAlpha(o.tone === "accent" ? c.accentFill : fill, "99") : "none",
        fontSize: o.big ? 12 : 11,
        fontWeight: 700,
        cursor: o.disabled ? "not-allowed" : "pointer",
        opacity: o.disabled ? 0.45 : 1,
        whiteSpace: o.wrap ? "normal" : "nowrap", // v103: wrap: a long one goes on in the next line
      },
    },
    kids,
  );
};
const llqaShell = (title, sub, body, footer, opt) => {
  const o = opt || {};
  return React.createElement(
    "div",
    {
      style: {
        position: "fixed",
        inset: 0,
        zIndex: o.z || 1200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,.65)",
        backdropFilter: "blur(4px)",
      },
    },
    React.createElement(
      "div",
      {
        role: "dialog", "aria-modal": "true", "aria-label": typeof title === "string" ? llqaStripEmoji(title) : undefined, // v95: every window says what it is
        ...(o.attrs || {}),
        style: {
          background: "linear-gradient(" + c.bgCard + ", " + c.bgCard + "), " + c.bg,
          border: "1px solid " + c.border,
          borderRadius: 14,
          padding: 22,
          width: o.width || 540,
          maxWidth: "94vw",
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: c.shadow3d,
        },
      },
      React.createElement(
        "div",
        { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12 } },
        React.createElement(
          "div",
          null,
          React.createElement("h3", { style: { color: c.text, fontSize: 16, margin: 0 } }, llqaIconize(title, { size: 17, color: c.accent, keep: true, gap: 8 })),
          sub ? React.createElement("div", { style: { color: c.textSec, fontSize: 11, marginTop: 3 } }, sub) : null,
        ),
        o.onClose
          ? React.createElement(
              "button",
              { type: "button", onClick: o.onClose, title: "Close", style: { background: "none", border: "none", color: c.textSec, cursor: "pointer", fontSize: 18, lineHeight: 1 } },
              "✕",
            )
          : null,
      ),
      body,
      footer
        ? React.createElement("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14, flexWrap: "wrap" } }, footer)
        : null,
    ),
  );
};
const llqaTextStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  background: "var(--input-bg, " + c.bgDeep + ")",
  border: "1px solid " + c.border,
  borderRadius: 8,
  color: c.text,
  fontSize: 12,
  lineHeight: 1.5,
  fontFamily: "inherit",
  resize: "vertical",
};
const llqaFindStudent = (id) =>
  id == null
    ? null
    : (LLQAApp.ctx.students || []).find((x) => String(x.id) === String(id)) ||
      (LLQAApp.ctx.salesMasterData || []).find((x) => String(x.id) === String(id)) ||
      null;

/* ---------- one message ---------- */
const LLQAMessageModal = ({ studentId, student, template, extra, msgKey, onSent, onClose }) => {
  const ctx = LLQAApp.ctx;
  const s = student || llqaFindStudent(studentId) || {};
  const first = template || llqaSuggest(s, ctx.messageLog);
  const [tpl, setTpl] = useState(first);
  const [text, setText] = useState(() => llqaFill(llqaTplText(first, ctx.messaging), s, extra, ctx.messaging));
  const [phone, setPhone] = useState(s.phone || "");
  const [note, setNote] = useState("");
  const digits = llqaPhone(phone, s.country);
  const pick = (k) => {
    setTpl(k);
    setText(llqaFill(llqaTplText(k, ctx.messaging), s, extra, ctx.messaging));
  };
  // v66: an Autopilot message carries its key, so it isn't suggested again
  const meta = {
    studentId: s.id != null ? s.id : null,
    name: s.name || "",
    template: tpl,
    ...(extra && extra.waitId ? { waitId: extra.waitId } : {}),
    ...(msgKey && tpl === first ? { key: msgKey } : {}),
  };
  const last = s.id != null ? llqaLastMsg(ctx.messageLog, s.id) : null;
  // v95: only the messages whose every word is known for this family (a clock change needs its new time …)
  const offered = React.useMemo(
    () => LLQA_TEMPLATES.filter((x) => !x[3] && !llqaBlanks(llqaFill(llqaTplText(x[0], ctx.messaging), s, extra, ctx.messaging)).length).map((x) => x[0]),
    [s, extra, ctx.messaging],
  );
  const copy = async () => setNote((await llqaCopyText(text)) ? "✓ Message copied" : "Copy not available — select the text and copy it."); // v93
  return llqaShell(
    "💬 Message — " + (s.parent || s.name || "family"),
    (s.name ? "Student: " + llqaStuName(s) + " · " : "") + (last ? "Last message: " + llqaTplName(last.template) + " " + llqaAgo(last.at) : "No message sent from the CRM yet"),
    React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        { style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 } },
        LLQA_TEMPLATES.filter((x) => offered.includes(x[0]) || x[0] === tpl || x[0] === first).map(([k, name]) =>
          llqaMini(name, () => pick(k), { key: k, tone: tpl === k ? "accent" : undefined, solid: tpl === k }),
        ),
      ),
      React.createElement(Inp, {
        label: "WhatsApp / phone number",
        value: phone,
        onChange: setPhone,
        placeholder: "e.g. +1 555 010 1234",
      }),
      React.createElement(
        "div",
        { style: { fontSize: 11, marginTop: -6, marginBottom: 10, color: digits ? c.success : c.danger } },
        digits
          ? "✓ Will message +" + digits
          : phone
            ? llqaLabel("⚠ Can't tell the country code — type the number with + and the country code.")
            : llqaLabel("⚠ No number saved for this family."),
      ),
      React.createElement("textarea", {
        value: text,
        onChange: (e) => setText(e.target.value),
        rows: 9,
        style: llqaTextStyle,
      }),
      llqaBlankNote(text),
      note ? React.createElement("div", { style: { color: c.success, fontSize: 11, marginTop: 6 } }, note) : null,
      React.createElement(
        "div",
        { style: { color: c.textMuted, fontSize: 10, marginTop: 6 } },
        "WhatsApp opens with this message ready — you press Send there. Each message is recorded in Sales → Contacts.",
      ),
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("📋 Copy", copy, { key: "cp", big: true }),
      llqaMini("📞 Call", () => llqaCall(digits, meta), { key: "call", big: true, disabled: !digits }),
      llqaMini("💬 Open WhatsApp", () => {
        if (llqaWhatsApp(digits, text, meta)) {
          if (onSent) onSent(text);
          onClose();
        }
      }, { key: "wa", big: true, solid: true, tone: "success", disabled: !digits || !text.trim() || llqaBlanks(text).length > 0 }),
    ],
    { onClose, width: 600 },
  );
};

/* ---------- many messages, one click each ---------- */
const LLQASendQueue = ({ items, title, onClose }) => {
  const ctx = LLQAApp.ctx;
  const list = items || [];
  const [i, setI] = useState(0);
  const [opened, setOpened] = useState(0);
  const [edit, setEdit] = useState({});
  const it = list[i];
  if (!it)
    return llqaShell(
      "✓ Done",
      title || "",
      React.createElement("div", { style: { color: c.text, fontSize: 13 } }, opened + " of " + list.length + " WhatsApp message" + (list.length === 1 ? "" : "s") + " opened."),
      [llqaMini("Close", onClose, { key: "c", big: true, solid: true, tone: "accent" })],
      { onClose },
    );
  const s = it.student || llqaFindStudent(it.studentId) || {};
  const text = edit[i] != null ? edit[i] : llqaFill(llqaTplText(it.template, ctx.messaging), s, it.extra, ctx.messaging);
  const digits = llqaPhone(s.phone, s.country);
  const next = () => setI(i + 1);
  return llqaShell(
    "💬 " + (title || "Send messages") + " — " + (i + 1) + " of " + list.length,
    [s.parent, s.name && s.name !== s.parent ? s.name : "", llqaTplName(it.template)].filter(Boolean).join(" · "),
    React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        { style: { fontSize: 11, marginBottom: 8, color: digits ? c.success : c.danger } },
        digits ? "To +" + digits : llqaLabel("⚠ No usable number for this family — skip, or fix the number in their record."),
      ),
      React.createElement("textarea", {
        value: text,
        onChange: (e) => setEdit({ ...edit, [i]: e.target.value }),
        rows: 8,
        style: llqaTextStyle,
      }),
      llqaBlankNote(text),
    ),
    [
      llqaMini("Stop", onClose, { key: "x", big: true }),
      llqaMini("Skip →", next, { key: "s", big: true }),
      // v66: Autopilot items can be marked done when sent another way
      it.key
        ? llqaMini("✓ Already sent", () => {
            llqaPilotDone({ ...it, student: s });
            next();
          }, { key: "d", big: true, title: "Sent another way — don't suggest it again" })
        : null,
      llqaMini("💬 Open WhatsApp & next", () => {
        if (llqaWhatsApp(digits, text, { studentId: s.id != null ? s.id : null, name: s.name || "", template: it.template, ...(it.key ? { key: it.key } : {}) })) setOpened(opened + 1);
        next();
      }, { key: "go", big: true, solid: true, tone: "success", disabled: !digits || llqaBlanks(text).length > 0 }),
    ],
    { onClose, width: 600 },
  );
};

/* ---------- reschedule: move classes in one step ---------- */
const LLQARescheduleModal = ({ studentId, want, onDone, onClose }) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const s = llqaFindStudent(studentId);
  const [pf, setPf] = useState(() => {
    const st = s || {};
    const rows = B.scheduleOf(st)
      .filter((r) => r.day && r.time)
      .map((r, k) => ({ id: k + 1, day: r.day, time: r.time, teacher: r.teacher && r.teacher !== "Unassigned" ? r.teacher : "" }));
    return {
      name: st.name, parent: st.parent, phone: st.phone, email: st.email, age: st.age, gender: st.gender,
      country: st.country, state: st.state, course: st.course,
      specificSubject: Array.isArray(st.specificSubject) ? st.specificSubject : [],
      notes: st.notes,
      schedule: rows.length ? rows : [{ id: 1, day: "Mon", time: "", teacher: "" }],
    };
  });
  // v99: the class the family's wish takes the place of: the one on that day, or the only one (it stands in the form at once);
  // with several to choose from there is a button for each
  const swap = (id) =>
    setPf((p) => ({ ...p, schedule: p.schedule.map((r) => (r.id === id ? { ...r, day: want.day, time: want.time } : r)) }));
  const wishOn = !!want && (pf.schedule || []).some((r) => r.day === want.day && r.time === want.time);
  React.useEffect(() => {
    if (!s || !want || !want.day || !want.time || wishOn) return;
    const rows = (pf.schedule || []).filter((r) => r.day && r.time), same = rows.filter((r) => r.day === want.day);
    const one = same.length === 1 ? same[0] : rows.length === 1 ? rows[0] : null;
    if (one) swap(one.id);
  }, []);
  if (!s)
    return llqaShell("Student not found", "", React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "This student is no longer in the list."), [llqaMini("Close", onClose, { big: true })], { onClose });
  const save = () => {
    const teachers = ctx.teachers || [];
    const isQ = pf.course !== "Subject";
    const rows = Array.isArray(pf.schedule) ? pf.schedule : [];
    const pl = B.plan({ rows, country: pf.country, state: pf.state, teachers, isQuran: isQ, master: isQ ? (rows[0] && rows[0].teacher) || "" : "", own: s, fit: (t) => llqaTeacherMisfit(t, pf.course, pf.specificSubject) });
    if (pl.problems.length) {
      llqaSay("Not saved — please fix the classes first:\n\n• " + pl.problems.join("\n• "), pl.at);
      return;
    }
    if (!pl.items.length && !confirm("No class time is chosen. Remove all of " + s.name + "'s classes from the Timetable?")) return;
    // v98: only for the times that are new
    const was = new Set(B.scheduleOf(s).map((r) => r.day + "|" + r.time + "|" + r.teacher));
    const next = llqaMeetsOk(pl.items.filter((it) => !was.has(it.day + "|" + it.time + "|" + it.teacher)), s, pl.tz);
    if (!next) return;
    const oldCells = B.studentCells(teachers, s);
    // v99: nothing changed: said, and the family's request stays open (it said "classes updated: none booked" and closed it)
    if (pl.items.length && pl.items.length === was.size && pl.items.every((it) => was.has(it.day + "|" + it.time + "|" + it.teacher) && oldCells.some((x) => x.day === it.day && x.slot === it.slot && x.teacher === it.teacher))) {
      alert("Nothing is changed yet: these are the classes " + s.name + " has now." + (want && !wishOn ? " The family asked for " + want.day + " " + B.timeLabel(want.time) + "." : ""));
      return;
    }
    const res = B.rebook(teachers, oldCells, pl.items, { ...s, sub: isQ ? "" : llqaSubjects(s) || "Subject" });
    if (!res.ok) {
      alert("Not saved — the Timetable changed while this was open:\n\n• " + res.problems.join("\n• "));
      return;
    }
    const fields = {
      schedule: pl.items.map((it) => ({ day: it.day, time: it.time, teacher: it.teacher, pktDay: it.pktDay, pktSlot: it.slot })),
      time: pl.items.map((it) => it.day + "|" + it.time).join(", "),
      teacher: pl.items.length ? pl.items[0].teacher : "Unassigned", // v93: no classes, no teacher (it kept the old one)
      hoursPerWeek: pl.items.length ? String(pl.items.length * 0.5) : "",
      tz: pl.tz || s.tz || "",
    };
    ctx.setTeachers(res.teachers);
    ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
    llqaWaitCheck(teachers, res.teachers);
    if (onDone) onDone({ ...s, ...fields });
    onClose();
    next();
    llqaToast({
      kind: "moved",
      key: "moved-" + s.id,
      student: { ...s, ...fields },
      studentId: s.id,
      text:
        "✓ " + s.name + "'s classes updated: " +
        (res.added.length ? res.added.length + " booked" : "none booked") +
        (res.freed.length ? ", " + res.freed.length + " freed" : "") + ". Tell the family the new times?",
    });
  };
  const cur = llqaClasses(s);
  return llqaShell(
    "📅 Change classes — " + llqaStuName(s),
    "The student's current classes count as free here, so you can keep or move any of them. Saving frees the old slots and books the new ones in one step.",
    React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        { style: { background: c.bgDeep, borderRadius: 8, padding: "8px 10px", fontSize: 11, color: c.textSec } },
        React.createElement("b", { style: { color: c.text } }, "Now: "),
        cur.length ? cur.map((r) => r.day + " " + r.local + (r.pkt ? " → " + r.pkt : "") + " · " + r.teacher).join("  |  ") : "no classes booked",
        want
          ? React.createElement(
              "div",
              { style: { marginTop: 4, color: c.accent, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } },
              React.createElement("span", null, "Family asked for: " + want.day + " " + B.timeLabel(want.time) + (wishOn ? " — it is in the form below" : "")),
              wishOn || !want.day || !want.time ? null : (pf.schedule || []).filter((r) => r.day && r.time).map((r) => llqaMini("in place of " + r.day + " " + B.timeLabel(r.time), () => swap(r.id), { key: "w" + r.id, tone: "accent" })),
            )
          : null,
      ),
      React.createElement(LLQAScheduleBuilder, { pf, setPf, appTeachers: ctx.teachers || [], own: s }),
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("✓ Save new classes", save, { key: "ok", big: true, solid: true, tone: "accent" }),
    ],
    { onClose, width: 720 },
  );
};

/* ---------- trial → paid ---------- */
const LLQAConvertModal = ({ studentId, onClose }) => {
  const ctx = LLQAApp.ctx;
  const s = llqaFindStudent(studentId) || {};
  const [f, setF] = useState({
    fee_amount: s.fee_amount || "",
    currency: s.currency || "USD",
    classType: !s.classType || s.classType === "Trial" ? "Regular" : s.classType,
    received: false,
    gateway: "Bank Transfer",
  });
  const save = () => {
    // v100: deleted, or gone, on another computer while this window was open (a payment of nobody was recorded)
    if (s.id == null || !(ctx.students || []).some((x) => x && String(x.id) === String(s.id))) return alert(LLQA_GONE_TEXT);
    if (s.status === "quit") return alert(s.name + " is marked as quit" + (s.qDate ? " since " + llqaDateLabel(s.qDate) : "") + ". Bring them back first (Students, Re-enroll), then enroll them.");
    // v93: no fee written: the payment that was ticked was dropped without a word, and no bill is ever made
    if (!(Number(f.fee_amount) > 0)) {
      if (f.received) return llqaSay("Write the fee amount first: the payment can't be recorded without it.", ["Fee amount"]);
      if (!confirm(s.name + " has no fee amount, so no bill is made for them. Enroll them anyway?")) return;
    }
    const fields = {
      fee: "paid",
      trial: "",
      classType: f.classType,
      fee_amount: f.fee_amount,
      currency: f.currency,
      ...llqaFamFields(f, s), // v95
      convertedAt: s.convertedAt || todayPK(),
      trialOutcome: "converted",
      ...(llqaInTrial(s) && llqaIsDay(s.billStart) && s.billStart < todayPK() ? { billStart: "" } : {}), // v100: (left in the trial and came back: billed from that day, not from enrolling)
    };
    ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
    // v66: the first month's payment goes into the fee cycle straight away
    const paidNow = f.received && Number(f.fee_amount) > 0
      ? llqaRecordPayment({ ...s, ...fields }, { id: "enr-" + s.id + "-" + todayPK(), /* v100: once, also when two people enroll the child in the same seconds */ amount: f.fee_amount, currency: f.currency, gateway: f.gateway, month: fields.convertedAt.slice(0, 7) })
      : null;
    onClose();
    llqaToast({ kind: "info", ttl: 6000, text: "✓ " + s.name + " is now a paid student." + (paidNow ? " First month's fee recorded (" + paidNow.amount + " " + paidNow.currency + ")." : "") });
  };
  const info = llqaTrialInfo(s);
  return llqaShell(
    "✓ Enroll " + (s.name || "") + " as paid",
    "Trial: " + info.done + " of " + llqaMany(info.target, "class") + (info.start ? " · started " + info.start : ""),
    React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0 10px" } },
        React.createElement(Inp, { label: "Fee amount", type: "number", value: f.fee_amount, onChange: (v) => setF({ ...f, fee_amount: v }) }),
        React.createElement(Inp, { label: "Currency", value: f.currency, onChange: (v) => setF({ ...f, currency: v }), options: LLQA_FEE_CURRENCIES }),
        React.createElement(Inp, { label: "Class type", value: f.classType, onChange: (v) => setF({ ...f, classType: v }), options: ["Regular", "Premium", "Saudi", "Group"] }),
      ),
      React.createElement(LLQAFamOffer, { f: { ...s, ...f }, set: (x) => setF({ ...f, fee_amount: x.fee_amount, currency: x.currency, _feeFull: x._feeFull }) }), // v95
      React.createElement(
        "label",
        { style: { display: "flex", gap: 8, alignItems: "center", color: c.text, fontSize: 12, cursor: "pointer", marginTop: 2 } },
        React.createElement("input", { type: "checkbox", checked: f.received, onChange: (e) => setF({ ...f, received: e.target.checked }) }),
        "First month's fee received now (records the payment in the fee cycle)",
      ),
      f.received
        ? React.createElement("div", { style: { maxWidth: 240, marginTop: 8 } },
            React.createElement(Inp, { label: "Paid by", value: f.gateway, onChange: (v) => setF({ ...f, gateway: v }), options: LLQA_GATEWAYS }))
        : React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 6 } }, "The monthly fee will be due on day " + llqaBillDay({ ...s, convertedAt: s.convertedAt || todayPK() }) + " of each month (change it in Sales → Fee Cycle)."),
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("✓ Enroll as paid", save, { key: "ok", big: true, solid: true, tone: "success" }),
    ],
    { onClose, width: 520 },
  );
};

/* ---------- quit (frees the Timetable slots) ---------- */
const LLQA_QUIT_REASONS = ["No response", "Fee / price", "Class timing", "Not interested", "Moved to another academy", "Other"];
const LLQAQuitModal = ({ studentId, onClose }) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const s = llqaFindStudent(studentId) || {};
  const cells = B.studentCells(ctx.teachers || [], s);
  const [f, setF] = useState({ reason: "No response", note: "", free: cells.length > 0 });
  const save = () => {
    if (s.id == null || !(ctx.students || []).some((x) => x && String(x.id) === String(s.id))) return alert(LLQA_GONE_TEXT); // v100
    if (s.status === "quit") return onClose(), llqaToast({ kind: "info", ttl: 9000, text: s.name + " is marked as quit already" + (s.qReason ? ": " + s.qReason : "") + ". Nothing was changed." });
    const why = f.reason + (f.note.trim() ? " — " + f.note.trim() : "");
    const fields = {
      status: "quit",
      qDate: todayPK(),
      qReason: why,
      trialOutcome: llqaInTrial(s) ? "quit" : s.trialOutcome || "",
      notes: s.notes ? s.notes + " | Quit: " + why : "Quit: " + why,
    };
    ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
    if (f.free && cells.length) {
      const next = B.release(ctx.teachers || [], cells);
      ctx.setTeachers(next);
      llqaWaitCheck(ctx.teachers || [], next);
    }
    const rest = llqaStudentGoneRest(s, "The student has left the academy."); // v93: make-ups and cover planned for them, open class requests
    onClose();
    llqaToast({ kind: "info", ttl: rest ? 9000 : 6000, text: "Marked " + s.name + " as quit" + (f.free && cells.length ? " · " + cells.length + " slot(s) freed" : "") + (rest ? " · cancelled: " + rest : "") + "." });
  };
  return llqaShell(
    "✕ Mark " + llqaStuName(s) + " as quit",
    cells.length ? "Booked: " + B.cellsText(cells).split("\n").join(" · ") : "No Timetable classes booked.",
    React.createElement(
      "div",
      null,
      React.createElement(Inp, { label: "Reason", value: f.reason, onChange: (v) => setF({ ...f, reason: v }), options: LLQA_QUIT_REASONS }),
      React.createElement(Inp, { label: "Note (optional)", value: f.note, onChange: (v) => setF({ ...f, note: v }) }),
      cells.length
        ? React.createElement(
            "label",
            { style: { display: "flex", gap: 8, alignItems: "center", color: c.text, fontSize: 12, cursor: "pointer" } },
            React.createElement("input", { type: "checkbox", checked: f.free, onChange: (e) => setF({ ...f, free: e.target.checked }) }),
            "Free the " + cells.length + " Timetable slot(s) so other students can book them",
          )
        : null,
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("Mark as quit", save, { key: "ok", big: true, solid: true, tone: "danger" }),
    ],
    { onClose, width: 520 },
  );
};

/* ---------- log a class (from Today's classes) ---------- */
// v73: the one log window (date and class, the class's own record, quick save)
const LLQALogHost = ({ info, onClose }) => React.createElement(LLQALogClassModal, { info, onClose: info && info.back ? () => llqaOpen(info.back, {}) : onClose });

/* ---------- notices (bottom-right) ---------- */
// v66: a new notice shows for 12 seconds, then folds into the "🔔 N notices"
// button (so notices never sit on top of the page's buttons); nothing is lost.
const LLQA_FRESH_MS = 12000;
// v69: the icon for a notice, from the emoji its text starts with (bell when there is none)
const llqaNoticeIcon = (text) => {
  const m = LLQA_EMOJI_LEAD.exec(String(text || ""));
  return (m && LLQA_EMOJI_ICON[m[1].replace(/\uFE0F/g, "")]) || "bell";
};
const LLQAToasts = () => {
  const now = Date.now();
  const all = LLQAUI.toasts;
  // v67: a sticky notice (a new version is out) stays on screen until acted on
  const fresh = all.filter((t) => t.sticky || now - (t.at || 0) < LLQA_FRESH_MS);
  const list = LLQAUI.open ? all : [...fresh.filter((t) => t.sticky), ...fresh.filter((t) => !t.sticky).slice(-2)];
  const rest = all.length - list.length;
  useEffect(() => {
    const waits = fresh.map((t) => LLQA_FRESH_MS - (now - (t.at || 0))).filter((ms) => ms > 0);
    if (!waits.length) return undefined;
    const tm = setTimeout(llqaUIChanged, Math.min(...waits) + 60);
    return () => clearTimeout(tm);
  });
  const col = { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 };
  return React.createElement(
    "div",
    { style: { position: "fixed", right: 16, bottom: 16, zIndex: 1250, ...col, width: 360, maxWidth: "calc(100vw - 32px)", pointerEvents: "none" } },
    // v93: opened, the list scrolls (the first ones were above the screen)
    React.createElement("div", { key: "list", style: { ...col, width: "100%", ...(LLQAUI.open ? { maxHeight: "calc((100vh / var(--llqaZoom, 1)) - 84px)", overflowY: "auto", overscrollBehavior: "contain", pointerEvents: "auto" } : {}) } }, list.map((t) =>
      React.createElement(
        "div",
        {
          key: t.id,
          className: t.ttl || t.sticky || LLQAUI.open ? undefined : "llqa-note", // v95: waits while a window is open (it lay on the window's buttons)
          style: {
            background: "linear-gradient(" + c.bgCard + ", " + c.bgCard + "), " + c.bg,
            border: "1px solid " + c.border, // v69: calm frame, strong shadow
            borderRadius: 12,
            padding: "12px 12px 10px",
            boxShadow: "var(--liftShadow), " + c.shadow3d,
            width: "100%",
            boxSizing: "border-box",
            pointerEvents: "auto",
            ...(t.key === "last-look" && llqaIsPhone() && !LLQAUI.open ? { position: "fixed", top: 10, left: 12, right: 12, width: "auto" } : {}), // v103: “Not saved” lay on the window's Save on a phone
          },
        },
        // v69: an icon tile for the kind of notice, then the words (no leading emoji)
        React.createElement(
          "div",
          { style: { display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 8 } },
          React.createElement(
            "span",
            { style: { width: 26, height: 26, borderRadius: 8, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: t.key === "last-look" ? c.dangerBg : c.accentBg, boxShadow: "inset 0 0 0 1px " + llqaAlpha(t.key === "last-look" ? c.danger : c.accent, "33") } },
            React.createElement(llqaIcon(llqaNoticeIcon(t.text)), { size: 14, color: t.key === "last-look" ? c.danger : c.accent }),
          ),
          React.createElement("div", { style: { fontSize: 12, color: c.text, lineHeight: 1.45, flex: 1, minWidth: 0, paddingTop: 3, whiteSpace: /\n/.test(t.text) ? "pre-line" : undefined } }, llqaStripEmoji(t.text)),
        ),
        React.createElement(
          "div",
          { style: { display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" } },
          t.kind === "trialComplete"
            ? [
                llqaMini("💬 Fee message", () => {
                  llqaDismiss(t.id);
                  llqaOpen("message", { studentId: t.studentId, template: "trialComplete" });
                }, { key: "m", tone: "success" }),
                llqaMini("Trial Pipeline", () => {
                  llqaDismiss(t.id);
                  llqaGo("sales", "pipeline");
                }, { key: "p", tone: "accent" }),
              ]
            : null,
          t.kind === "welcome"
            ? llqaMini(t.template === "portalIntro" ? "💬 Send portal intro" : "💬 Send welcome", () => {
                llqaDismiss(t.id);
                llqaOpen("message", {
                  studentId: t.studentId,
                  student: t.student,
                  template: t.template || "welcome",
                  msgKey: (t.template === "portalIntro" ? "intro:" : "welcome:") + t.studentId,
                });
              }, { key: "w", tone: "success" })
            : null,
          t.kind === "moved"
            ? llqaMini("💬 Tell the family", () => {
                llqaDismiss(t.id);
                llqaOpen("message", { studentId: t.studentId, student: t.student, template: "newTimes" });
              }, { key: "mv", tone: "success" })
            : null,
          t.kind === "clockFixed"
            ? [
                (t.run && t.run.moved && t.run.moved.length)
                  ? llqaMini("💬 Tell teachers", () => {
                      llqaDismiss(t.id);
                      llqaOpen("queue", { title: "Moved classes — teachers", items: llqaTeacherMoveItems(t.run) });
                    }, { key: "tt", tone: "success" })
                  : null,
                llqaMini("Review", () => {
                  llqaDismiss(t.id);
                  llqaGo("sales", "clock");
                }, { key: "rv", tone: "accent" }),
              ]
            : null,
          t.kind === "clockSoon"
            ? llqaMini("Clock Changes", () => {
                llqaDismiss(t.id);
                llqaGo("sales", "clock");
              }, { key: "cs", tone: "accent" })
            : null,
          t.kind === "waitlist"
            ? llqaMini("Open Waitlist", () => {
                llqaDismiss(t.id);
                llqaGo("sales", "waitlist");
              }, { key: "wl", tone: "accent" })
            : null,
          // v66
          t.kind === "covers"
            ? [
                llqaMini("💬 Tell substitutes", () => {
                  llqaDismiss(t.id);
                  llqaOpen("queue", { title: "Cover classes — substitutes", items: llqaCoverTeacherItems(t.covers) });
                }, { key: "ts", tone: "success" }),
                llqaMini("💬 Tell families", () => {
                  llqaDismiss(t.id);
                  llqaOpen("queue", { title: "Teacher on leave — families", items: llqaCoverFamilyItems(t.covers) });
                }, { key: "tf", tone: "success" }),
                llqaMini("Review", () => {
                  llqaDismiss(t.id);
                  llqaGo("timetable", "leavecover");
                }, { key: "rv", tone: "accent" }),
              ]
            : null,
          t.kind === "leaveAsk"
            ? [
                llqaMini("✓ Paid leave", () => {
                  llqaDismiss(t.id);
                  llqaApproveTeacherLeave(t.leaveId, "paid");
                }, { key: "ap", tone: "success", title: "Approve as paid leave" }),
                llqaMini("Unpaid", () => {
                  llqaDismiss(t.id);
                  llqaApproveTeacherLeave(t.leaveId, "unpaid");
                }, { key: "au", tone: "warn", title: "Approve as unpaid leave (the absent amount is cut)" }), // v76
                llqaMini("Leave Mgmt", () => {
                  llqaDismiss(t.id);
                  llqaGo("teachers", "leave");
                }, { key: "lm", tone: "accent" }),
              ]
            : null,
          t.kind === "leaveCover"
            ? llqaMini("Leave Cover", () => {
                llqaDismiss(t.id);
                llqaGo("timetable", "leavecover");
              }, { key: "lc", tone: "accent" })
            : null,
          t.kind === "fees"
            ? llqaMini("Fee Cycle", () => {
                llqaDismiss(t.id);
                llqaGo("sales", "fees");
              }, { key: "fc", tone: "accent" })
            : null,
          t.kind === "request" || t.kind === "decision"
            ? llqaMini("Open Requests", () => {
                llqaDismiss(t.id);
                llqaGo("sales", "requests");
              }, { key: "rq", tone: "accent" })
            : null,
          t.kind === "pilot"
            ? llqaMini("Open Autopilot", () => {
                llqaDismiss(t.id);
                llqaGo("sales", "autopilot");
              }, { key: "ap", tone: "accent" })
            : null,
          t.kind === "leaveEnded"
            ? [
                llqaMini("✓ Back to active", () => {
                  llqaDismiss(t.id);
                  llqaResumeStudents(t.ids);
                }, { key: "ra", tone: "success" }),
                llqaMini("Students", () => {
                  llqaDismiss(t.id);
                  llqaGo("students");
                }, { key: "st", tone: "accent" }),
              ]
            : null,
          // v67: any notice can carry its own buttons
          Array.isArray(t.actions)
            ? t.actions.map((a, i) =>
                llqaMini(a.label, () => {
                  llqaDismiss(t.id);
                  a.run();
                }, { key: "ac" + i, tone: a.tone || "accent" }),
              )
            : null,
          llqaMini("✕", () => llqaDismiss(t.id), { key: "x", title: "Dismiss" }),
        ),
      ),
    )),
    rest > 0 || (LLQAUI.open && all.length)
      ? React.createElement("div", { key: "bar", style: { display: "flex", gap: 8 } },
          LLQAUI.open && all.length > 3
            ? React.createElement("button", { key: "all", type: "button", onClick: () => llqaConfirm("Close all " + all.length + " notices?", () => { LLQAUI.toasts = LLQAUI.toasts.filter((x) => x.sticky); LLQAUI.open = false; llqaUIChanged(); }, { yes: "Close all", title: "Notices" }), style: { pointerEvents: "auto", padding: "7px 12px", borderRadius: 18, border: "1px solid " + c.border, background: c.bgCard, color: c.textSec, fontSize: 12, fontWeight: 700, cursor: "pointer", boxShadow: c.shadow3d } }, "Close all")
            : null,
          React.createElement(
          "button",
          {
            key: "bell",
            type: "button",
            onClick: () => {
              LLQAUI.open = !LLQAUI.open;
              llqaUIChanged();
            },
            style: {
              pointerEvents: "auto",
              padding: "7px 12px",
              borderRadius: 18,
              border: "1px solid " + llqaAlpha(c.accent, "88"),
              background: c.bgCard,
              color: c.accent,
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: c.shadow3d,
            },
          },
          LLQAUI.open
            ? "Hide notices"
            : [React.createElement(llqaIcon("bell"), { key: "b", size: 13, color: c.accent, style: { marginRight: 6, verticalAlign: "-2px" } }), rest + " notice" + (rest === 1 ? "" : "s")], // v69
        ))
      : null,
  );
};

/* ---------- automatic work while the CRM is open (admin side) ---------- */
// Each job waits while earlier changes are still being saved, so when one job
// saves something the others run on the next check (a few seconds later).
// Returns true when a quick re-check is worth it.
const llqaClockTick = (state) => {
  let again = false;
  if (LLQAUI.stale) return false; // v67: a newer version is published — this tab leaves the work to it
  const job = (fn) => {
    if (firebaseConfig && !llqaIsStaffSignIn()) return; // v81: a teacher's or a family's computer has only their own records
    try {
      if (fn()) again = true;
    } catch (e) {}
  };
  // v67.2: each job only for people who can open its page
  const sales = llqaCanOpen("sales");
  // v67.3: while the 24/7 runner is alive it does the saving work; this tab
  // shows what it did (once) and the read-only notices
  const runnerUp = !LLQA_RUNNER && llqaRunnerAlive();
  if (sales && !runnerUp)
    job(() => {
      const run = llqaClockAutoRun();
      return run && !run.same && ((run.moved || []).length || (run.skipped || []).length);
    });
  try {
    if (!state.soon && sales) {
      const soon = llqaClockSoon();
      if (soon) {
        state.soon = true;
        llqaToast(soon);
      }
    }
  } catch (e) {}
  // v66: read-only notices first (leave ended, today's follow-ups), then the
  // jobs that save: teacher leave → cover, fee cycle → Fee Status
  try {
    // v73.1: a leave that is over ends by itself (the job below); the office hears who is back
    if (llqaCanOpen("students") && llqaCanManage() && LLQAApp.ctx.user && llqaReadyFor(["students"])) {
      const back = llqaBackFromLeave();
      const sig = back.map((s) => s.id).join(",");
      if (back.length && state.lvback !== sig) {
        state.lvback = sig;
        llqaToast({
          kind: "info",
          key: "lvback",
          text: "🏖 Back from leave — classes start again: " + back.slice(0, 5).map((s) => s.name + " (leave to " + llqaDateLabel(llqaAddDays(s.lvBackAt, -1)) + ")").join(", ") + (back.length > 5 ? " and " + (back.length - 5) + " more" : "") + ".",
          actions: [{ label: "Students", run: () => llqaGo("students") }],
        });
      }
    }
    if (!state.pilot && sales && llqaCanManage() && LLQAApp.ctx.user && llqaReadyFor(["students", "messageLog", "dailyProgress"])) {
      state.pilot = true;
      const due = llqaAutopilot();
      if (due.length)
        llqaToast({ kind: "pilot", key: "pilot", text: "🤖 " + due.length + " follow-up message" + (due.length === 1 ? " is" : "s are") + " due today (" + [...new Set(due.map((x) => llqaTplName(x.template)))].slice(0, 3).join(", ") + ")." });
    }
  } catch (e) {}
  // v73.1: classes with nothing logged — a teacher hears of each one (when they sign in, and 40 minutes after a
  // class began); team leads and the office get the list of the last days by teacher, once a day
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && u.role !== "parent" && llqaReadyFor(LLQA_UNLOG_NEEDS)) {
      const list = llqaUnlogged(u);
      const seen = state.unlog || (state.unlog = new Set());
      const day = todayPK();
      if (list.length && (u.role === "teacher" ? list.some((x) => !seen.has(x.key)) : state.unlogDay !== day)) {
        state.unlogDay = day;
        llqaToast(llqaUnloggedToast(list, u));
      }
      list.forEach((x) => seen.add(x.key));
    }
  } catch (e) {}
  // v74: a moved student's handover (SPS) — the new teacher reads it when they sign in; the office, once a day
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && u.role !== "parent" && llqaReadyFor(["shifts", "students", "teachers"])) {
      const hs = llqaHandovers(u);
      const sig = hs.map((x) => x.r.id).join(",");
      const day = todayPK();
      if (hs.length && (u.role === "teacher" ? state.hand !== sig : state.handDay !== day)) {
        state.hand = sig;
        state.handDay = day;
        llqaToast(llqaHandoverToast(hs, u));
      }
    }
  } catch (e) {}
  // v76: absences — a team lead hears of their own teachers marked absent by the CRM; a teacher, of their unpaid days
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && (u.role === "teacher" || u.role === "teamlead") && llqaReadyFor(["teachers"]) && llqaAttReady()) {
      const day = todayPK();
      if (u.role === "teacher") {
        const mine = llqaMyAbsents(u, day);
        const sig = mine.map((h) => h.date + ":" + (h.fine || 0)).join(",");
        if (mine.length && state.myAbs !== sig) {
          state.myAbs = sig;
          llqaToast(llqaMyAbsentToast(mine));
        }
      } else {
        const list = llqaLeadAbsents(u, day);
        const sig = list.map((x) => x.t.id + ":" + x.date).join(",");
        if (list.length && state.leadAbs !== sig) {
          state.leadAbs = sig;
          llqaToast(llqaLeadAbsentToast(list));
        }
      }
    }
  } catch (e) {}
  // v75: payroll — the office hears once a day of salaries to approve or pay; a teacher, of their salary paid
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && u.role !== "parent" && llqaReadyFor(["teachers", "doc:data/payrollHistory"])) {
      const day = todayPK();
      if (u.role !== "teacher" && llqaCanOpen("payroll") && state.payDay !== day) { // (v99: a teacher's own: LLQAHost, at once)
        state.payDay = day;
        const list = llqaPayChase(day);
        if (list.length) llqaToast(llqaPayToast(list, day));
      }
    }
  } catch (e) {}
  // v78: HR — a teacher hears of their own lateness warning, a team lead of their teachers'; the office once a day of
  // students still booked with a teacher who is leaving, probation ending, scores waiting for an admin
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && u.role !== "parent" && llqaReadyFor(["teachers"])) {
      const day = todayPK();
      if (u.role === "teacher") {
        const w = llqaMyWarn(u, day);
        if (w && state.myWarn !== w.id) {
          state.myWarn = w.id;
          llqaToast(llqaMyWarnToast(w));
        }
      } else if (u.role === "teamlead") {
        const list = llqaLeadWarns(u, day);
        const sig = list.map((x) => x.t.id + ":" + x.days.join("")).join(",");
        if (list.length && state.leadWarn !== sig) {
          state.leadWarn = sig;
          llqaToast({ ...llqaWarnToast(list), key: "latewarn-lead", text: "⚠ Your team — lateness warning: " + list.map(llqaWarnName).join(", ") + "." });
        }
      } else if (llqaCanManage()) {
        // v93: each notice once a day, as soon as its lists have come (one list late at the first look, and all of them
        // were skipped for the day)
        const once = (k, ok, fn) => {
          if (state[k] === day || !ok()) return;
          state[k] = day;
          fn();
        };
        // v93: a class that could not follow the family's clock (the new time is taken) was said once, on the day of the
        // change, and stayed at the wrong time: said every day until somebody chooses
        once("dayClock", () => sales && !again && llqaReadyFor(["students", "doc:settings/automation"]), () => {
          if (LLQAUI.toasts.some((x) => x.kind === "clockFixed" && x.run && (x.run.skipped || []).length)) return;
          const on = new Set((LLQAApp.ctx.teachers || []).filter((x) => LLQABooking.isActive(x)).map((x) => String(x.id)));
          const left = llqaClockReport(LLQAApp.ctx.students, LLQAApp.ctx.teachers)
            .map((r) => ({ s: r.s, rows: r.rows.filter((x) => x.kind === "moved" && on.has(String(x.cell.teacherId))) }))
            .filter((r) => r.rows.length);
          if (left.length)
            llqaToast({
              kind: "info",
              key: "clockLeft",
              text: "🕐 Still at the old time after a clock change: " + left.slice(0, 4).map((r) => r.s.name + " (" + r.rows.map((x) => x.row.day + " " + LLQABooking.timeLabel(x.row.time)).join(", ") + ")").join("; ") + (left.length > 4 ? " and " + (left.length - 4) + " more" : "") + ". " + ((LLQAApp.ctx.automation || {}).clockAuto === false ? "Automatic fixing is off." : "The new time is taken.") + " Choose what to do for each family.",
              actions: [{ label: "Clock Changes", run: () => llqaGo("sales", "clock") }],
            });
        });
        once("dayLeavers", () => llqaCanOpen("shifting") && llqaReadyFor(["students"]), () => {
          const lv = llqaLeavers(day);
          if (lv.length) llqaToast(llqaLeaverToast(lv, day));
        });
        once("dayTwins", () => llqaCanOpen("students") && llqaReadyFor(["students", "doc:settings/automation"]), () => {
          const tw = llqaTwins();
          if (tw.length) llqaToast(llqaTwinToast(tw));
        });
        once("dayProb", () => llqaCanOpen("teachers") && llqaUserCan(u, "Manage Teachers"), () => {
          const pr = llqaProbDue(day);
          if (pr.length) llqaToast(llqaProbToast(pr, day));
        });
        once("dayScores", () => llqaCanScore(u) && llqaReadyFor(["doc:data/payrollHistory"]) && llqaAttReady(), () => {
          const ym = llqaPrevYm(day.slice(0, 7));
          const pc = llqaPerfToConfirm(ym);
          if (pc.length)
            llqaToast({ kind: "info", key: "perfconfirm", text: "⭐ " + llqaYmName(ym) + ": " + pc.length + " teacher" + (pc.length === 1 ? "'s" : "s'") + " performance score" + (pc.length === 1 ? " waits" : "s wait") + " for an admin to confirm — their performance bonus is held until then.", actions: [{ label: "Performance", run: () => llqaGo("teachers", "perf") }] });
        });
      }
    }
  } catch (e) {}
  // v80: training — the office hears once a day what to do; a teacher of their training today or tomorrow
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && u.role !== "parent" && llqaReadyFor(["teachers", "trainingPrograms"])) {
      const day = todayPK();
      const tn = llqaTrainNotice(u, day);
      if (tn && state.trainSig !== tn.sig) {
        state.trainSig = tn.sig;
        llqaToast(tn.toast);
      }
    }
  } catch (e) {}
  // v77: bills — the office hears once a day of bills due soon and overdue
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && llqaCanOpen("ap") && llqaCanManage() && llqaReadyFor(["apLiabilities"])) {
      const day = todayPK();
      if (state.billDay !== day) {
        state.billDay = day;
        const x = llqaApDue(day);
        if (x.soon.length || x.late.length) llqaToast(llqaApToast(x));
      }
    }
  } catch (e) {}
  // v84: a month closed (its summary, once on each computer); a target behind its pace (from the 10th, once a day)
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && llqaCanOpen("reports") && llqaReadyFor(["doc:data/reports", "students", "arPayments"])) llqaRepNotices(state);
  } catch (e) {}
  try {
    if (LLQAApp.ctx.user) llqaNoTwice(); // v93
  } catch (e) {}
  // v83: purchase requests to approve (as they come); the person's own requests approved or rejected
  try {
    const u = LLQAApp.ctx.user;
    if (u && !LLQA_RUNNER && llqaCanOpen("procurement") && llqaReadyFor(["procPurchases"])) llqaProcNotices(state);
  } catch (e) {}
  try {
    llqaOfficeRun(state); // v95: who isn't in, new students, yesterday in one look, sign-ins never used
  } catch (e) {}
  if (!runnerUp) {
    if (llqaCanOpen("students")) job(llqaLeaveStartRun);
    if (llqaCanOpen("students")) job(llqaLeaveEndRun); // v73.1
    if (llqaCanOpen("payroll")) job(llqaSalaryDueRun); // v75
    if (llqaCanOpen("payroll")) job(llqaPayDueRun); // v78: a pay change (per class / monthly) whose day has come
    if (llqaCanOpen("training")) job(llqaTrainRun); // v80: training sessions move on by themselves; onboarding
    if (llqaCanOpen("attendance")) job(llqaWarnRun); // v78: lateness warnings
    if (llqaCanOpen("payroll")) job(llqaPayCloseRun); // v75
    if (llqaCanOpen("attendance")) job(llqaAbsentRun); // v76: closing time with no sign-in → absent (unpaid), or the leave covering the day
    if (llqaCanOpen("timetable")) job(llqaCoverRunAuto);
    if (sales) job(llqaFeeRunAuto);
    if (llqaCanOpen("ap")) job(llqaApRepeatRun); // v77: the next repeating bill
    if (llqaCanOpen("procurement")) job(llqaProcAutoRun); // v83: an item at its reorder point asks for its reorder
    if (llqaCanOpen("reports")) job(llqaRepCloseRun); // v84: on the 1st last month is closed
  } else
    try {
      llqaRunnerNews();
    } catch (e) {}
  try {
    if (!again && llqaClashWatch(state) === null) again = true; // v98: two classes at one time
  } catch (e) {}
  // v93: a class of a teacher on leave that nobody takes (once for each class, again on the next day)
  try {
    if (!LLQA_RUNNER && !again && llqaCanOpen("timetable") && llqaCanManage() && llqaReadyFor(LLQA_COVER_NEEDS)) {
      const day = todayPK();
      if (state.lackDay !== day) {
        state.lackDay = day;
        state.lack = new Set();
      }
      const list = llqaCoverLack();
      if (list.some((x) => !state.lack.has(x.id))) llqaToast(llqaCoverLackToast(list));
      list.forEach((x) => state.lack.add(x.id));
    }
  } catch (e) {}
  if (LLQA_RUNNER)
    try {
      llqaRunnerBeat();
    } catch (e) {}
  try {
    const st = typeof LLQASync !== "undefined" && LLQASync.get ? LLQASync.get() : null;
    if (st && st.mode === "cloud" && (st.pending || st.sending)) again = true;
  } catch (e) {}
  return again;
};
// A teacher asked for leave: how many classes it touches, approve in one click.
const llqaLeaveAskToast = (l) => {
  const ctx = LLQAApp.ctx;
  const t = (ctx.teachers || []).find((x) => String(x.id) === String(l.teacherId)) || { id: l.teacherId, name: l.teacherName };
  const load = llqaTeacherClasses(t, l.from, l.to);
  return {
    kind: "leaveAsk",
    key: "lv-" + l.id,
    leaveId: l.id,
    text: "🏖 " + (l.teacherName || "A teacher") + " asked for " + (l.type || "leave") + " " + llqaRangeLabel(l.from, l.to) + (l.halfDay ? " (half day)" : "") + (l.reason ? " — " + l.reason : "") + " · " + load.text + " affected." + llqaLeaveAskBal(t, l), // v78: the year's days left
  };
};
// Back to active (as the Students page's Resume does).
const llqaResumeStudents = (ids) => {
  const ctx = LLQAApp.ctx;
  const set = new Set((ids || []).map(String));
  if (!set.size) return;
  const fields = { status: "active", lvType: "", lvFrom: "", lvTo: "" };
  (ctx.students || []).filter((x) => x && set.has(String(x.id)) && x.status === "leave" && x.lvFrom).forEach((x) => !LLQABooking.childOther(x).some((y) => set.has(String(y.id))) && llqaLeaveOther(x, fields)); // v93: the child's other course
  ctx.setStudents((prev) => (prev || []).map((x) => (set.has(String(x.id)) && x.status === "leave" ? { ...x, ...fields } : x)));
  if (typeof ctx.upsertSalesMaster === "function")
    ctx.upsertSalesMaster((ctx.students || []).filter((x) => set.has(String(x.id))).map((x) => ({ ...x, ...fields })));
  llqaToast({ kind: "info", ttl: 6000, text: "✓ " + set.size + " student" + (set.size === 1 ? " is" : "s are") + " active again." });
};
// New parent requests, and parents' answers to approval requests, show up
// as notices for the admin while the CRM is open.
const llqaDecisionToast = (r) => ({ kind: "decision", key: "dec-" + r.id, text: (r.status === "approved" ? "✅ " : "✕ ") + (r.parent || "The parent") + " " + (r.status === "approved" ? "approved" : "declined") + ": " + llqaReqText(r) + (r.reply ? " — “" + r.reply + "”" : "") });
const llqaRequestEvents = (list, leaves) => {
  const out = [];
  (list || []).forEach((r) => {
    if (!r || !r.id) return;
    if (r.createdBy === "parent") out.push({ id: r.id + ":new", r, kind: "request" });
    if (r.type === "proposal" && r.decidedBy === "parent" && r.status !== "pending") out.push({ id: r.id + ":" + r.status, r, kind: "decision" });
  });
  // teachers asking for leave from their login
  (leaves || []).forEach((l) => {
    if (l && l.requestedBy === "teacher" && String(l.status || "pending") === "pending") out.push({ id: "lv:" + l.id, l, kind: "leaveAsk" });
  });
  return out;
};
/* ---------- host: renders whichever pop-up is open ---------- */
const LLQAHost = () => {
  const [, bump] = useState(0);
  const seen = React.useRef(null);
  // v67.2: who is signed in — a new person starts with no notices or pop-ups
  // from the one before (shared office computers)
  // (kept outside the component: it is not on screen while nobody is signed in)
  const u0 = LLQAApp.ctx.user;
  const userKey = u0 ? u0.role + ":" + (u0.name || "") + ":" + (u0.teacherId || "") : "";
  if (LLQAUI.who !== userKey) {
    if (LLQAUI.who !== undefined) {
      seen.current = null;
      LLQAUI.toasts = [];
      LLQAUI.open = false;
      LLQAUI.modal = null;
    }
    LLQAUI.who = userKey;
  }
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    LLQAUI.subs.add(f);
    return () => LLQAUI.subs.delete(f);
  }, []);
  // v81.4: after a new version was loaded (the same page, a short notice); this sign-in's timing
  useEffect(() => llqaUpdAfter(), [userKey]);
  // v67.3: a notice when an inquiry arrives from the website (through the runner)
  const leadSeen = React.useRef(null);
  useEffect(() => {
    const ctx = LLQAApp.ctx;
    if (LLQA_RUNNER || !ctx.user || !llqaCanOpen("sales") || typeof llqaLeads !== "function") {
      leadSeen.current = null;
      return;
    }
    try {
      if (typeof LLQACloud !== "undefined" && LLQACloud.ready && !LLQACloud.ready("leads")) return;
    } catch (e) {
      return;
    }
    const web = llqaLeads().filter((l) => l && l.createdBy && l.createdBy === l.source);
    if (!leadSeen.current) {
      leadSeen.current = new Set(web.map((l) => l.id));
      return;
    }
    web.forEach((l) => {
      if (leadSeen.current.has(l.id)) return;
      leadSeen.current.add(l.id);
      llqaToast({
        kind: "info",
        key: "lead-" + l.id,
        text: "🎯 New inquiry (" + (l.source || "Website") + "): " + [l.parent, l.name].filter(Boolean).join(" · ") + (l.phone ? " · " + l.phone : "") + " — follow up today.",
        actions: [{ label: "Open Leads", run: () => llqaGo("sales", "leads"), tone: "success" }],
      });
    });
  });
  // v80: a new message from a family — the office and the child's teacher hear at once
  const msgSig = React.useRef(null);
  useEffect(() => {
    try {
      const u = LLQAApp.ctx.user;
      const mn = u && !LLQA_RUNNER ? llqaMsgNotice(u) : null;
      const sig = mn ? mn.sig : "";
      if (sig && sig !== msgSig.current) llqaToast(mn.toast);
      msgSig.current = sig;
    } catch (e) {}
  });
  // v99: a teacher hears of their salary the moment the office marks it paid (it was looked at every 5 minutes)
  const paySig = React.useRef(null);
  useEffect(() => {
    try {
      const u = LLQAApp.ctx.user;
      if (!u || u.role !== "teacher") return void (paySig.current = null);
      if (!llqaReadyFor(["teachers", "doc:data/payrollHistory"])) return;
      const fresh = llqaMyPayFresh(u, todayPK());
      const sig = fresh.map((r) => r.month + r.paidDate).join(",");
      if (fresh.length && sig !== paySig.current) llqaToast(llqaMyPayToast(fresh));
      paySig.current = sig;
    } catch (e) {}
  });
  // v66: watch parent requests (runs after every App update)
  useEffect(() => {
    const ctx = LLQAApp.ctx;
    if (!ctx.user || !llqaCanManage()) {
      seen.current = null;
      return;
    }
    try {
      if (typeof LLQACloud !== "undefined" && LLQACloud.ready && (!LLQACloud.ready("parentRequests") || !LLQACloud.ready("leaves"))) return;
    } catch (e) {
      return;
    }
    // v67.2: parent requests live in Sales, teacher leave asks in Teachers
    const ev = llqaRequestEvents(ctx.parentRequests, ctx.leaves).filter((e) => (e.kind === "leaveAsk" ? llqaCanOpen("teachers") || llqaCanOpen("timetable") : llqaCanOpen("sales")));
    const fresh = llqaCanOpen("sales") ? (ctx.parentRequests || []).filter((r) => r && r.fresh) : []; // v93: answers no office computer has closed yet
    if (!seen.current) {
      seen.current = new Set(ev.map((e) => e.id));
      if (fresh.length) {
        // v93: given while no office computer was open (they were never told)
        if (fresh.length < 4) fresh.forEach((r) => llqaToast(llqaDecisionToast(r)));
        else llqaToast({ kind: "decision", key: "dec-many", text: "📨 " + fresh.length + " families answered an offer: " + fresh.filter((r) => r.status === "approved").length + " approved, " + fresh.filter((r) => r.status === "declined").length + " declined." });
        llqaReqsClose();
      }
      const waiting = llqaCanOpen("sales") ? llqaPendingRequests(ctx.parentRequests).length : 0;
      if (waiting)
        llqaToast({ kind: "request", key: "req-waiting", text: "📨 " + waiting + " parent request" + (waiting === 1 ? " is" : "s are") + " waiting for an answer." });
      ev.filter((e) => e.kind === "leaveAsk").forEach((e) => llqaToast(llqaLeaveAskToast(e.l)));
      return;
    }
    ev.forEach((e) => {
      if (seen.current.has(e.id)) return;
      seen.current.add(e.id);
      if (e.kind === "leaveAsk") {
        llqaToast(llqaLeaveAskToast(e.l));
        return;
      }
      const r = e.r;
      llqaToast(e.kind === "request" ? { kind: "request", key: "req-" + r.id, text: "📨 " + (r.parent || "A parent") + " (" + (r.student || "student") + "): " + (LLQA_REQ_KINDS[r.type] || "Request") + " — " + llqaReqText(r) } : llqaDecisionToast(r));
    });
    if (fresh.length) llqaReqsClose();
    // v99: decided on another computer, or taken back by the teacher: the notice with its buttons goes here too
    (LLQAUI.toasts || []).forEach((t) => {
      if (t.kind === "leaveAsk") {
        const l = (ctx.leaves || []).find((x) => x && String(x.id) === String(t.leaveId));
        if (l && (l.status || "pending") === "pending") return;
        llqaDismiss(t.id);
        if (l && l.status === "cancelled") llqaToast({ kind: "info", key: "lvback-" + l.id, ttl: 20000, text: "🏖 " + (l.teacherName || "A teacher") + " took back the leave request for " + llqaRangeLabel(l.from, l.to) + "." });
      } else if (t.kind === "request" && /^req-/.test(t.key || "") && t.key !== "req-waiting") {
        const r = (ctx.parentRequests || []).find((x) => x && "req-" + x.id === t.key);
        if (!r || r.status !== "pending") llqaDismiss(t.id);
      }
    });
    // v100: “Take back” and “Approve” in the same seconds: the approval was written over it, so the teacher came to work and
    // the CRM had them on leave with a substitute. Taken back is taken back; the substitute goes again by itself
    const late = llqaCanManage() && typeof ctx.setLeaves === "function" ? (ctx.leaves || []).filter((l) => l && !l._syn && l.cancelledAt && l.status && l.status !== "cancelled") : [];
    if (late.length) {
      const ids = new Set(late.map((l) => String(l.id)));
      ctx.setLeaves((prev) => (prev || []).map((x) => (x && ids.has(String(x.id)) && x.status !== "cancelled" ? { ...x, status: "cancelled" } : x)));
      late.forEach((l) => llqaToast({ kind: "info", key: "lvback-" + l.id, ttl: 60000, text: "🏖 " + (l.teacherName || "A teacher") + " took back the leave request for " + llqaRangeLabel(l.from, l.to) + " in the moment it was " + l.status + ". It is cancelled: they teach on these days." }));
    }
  });
  // v98: two classes at one time: looked for a moment after every change of the classes (this computer's or another's)
  const clashState = React.useRef(null);
  useEffect(() => {
    if (LLQA_RUNNER || !LLQAApp.ctx.user) return undefined;
    let n = 0, tm = null;
    const look = () => {
      tm = null;
      let r = [];
      try {
        r = llqaClashWatch(clashState.current || (clashState.current = {}));
      } catch (e) {}
      if (r === null && ++n < 20) tm = setTimeout(look, 3000);
    };
    tm = setTimeout(look, 2500);
    return () => clearTimeout(tm);
  }, [userKey, LLQAApp.ctx.teachers, LLQAApp.ctx.covers, LLQAApp.ctx.makeups, LLQAApp.ctx.leaves]);
  useEffect(() => {
    // first check once the cloud data has settled, then every 5 minutes;
    // after a job saved something, the others get a quick re-check (v66)
    const state = { soon: false };
    let quick = null;
    let quickN = 0;
    const tick = () => {
      if (quick) clearTimeout(quick);
      quick = null;
      if (llqaClockTick(state) && quickN < 6) {
        quickN++;
        quick = setTimeout(tick, 8000);
      } else quickN = 0;
    };
    const first = setTimeout(tick, 15000);
    // v81.4: new versions are watched for by llqaUpdStart (every 2 minutes, the sign-in screen too)
    const again = setInterval(() => {
      quickN = 0;
      tick();
    }, LLQA_RUNNER ? 2 * 60 * 1000 : 5 * 60 * 1000); // v67.3: the runner checks every 2 minutes
    clashState.current = state;
    return () => {
      clearTimeout(first);
      clearInterval(again);
      if (quick) clearTimeout(quick);
    };
  }, [userKey]); // v67.2: restarts (fresh) when someone else signs in
  const m = LLQAUI.modal;
  const k = m && m.kind;
  const d = (m && m.data) || {};
  return React.createElement(
    "div",
    null,
    k === "message" ? React.createElement(LLQAMessageModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "queue" ? React.createElement(LLQASendQueue, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "reschedule" ? React.createElement(LLQARescheduleModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "convert" ? React.createElement(LLQAConvertModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "quit" ? React.createElement(LLQAQuitModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "log" ? React.createElement(LLQALogHost, { key: m.key, info: d, onClose: llqaClose }) : null,
    k === "unlogged" ? React.createElement(LLQAUnloggedWin, { key: m.key, onClose: llqaClose }) : null,
    k === "shiftNew" ? React.createElement(LLQAShiftNewWin, { key: m.key, onClose: llqaClose }) : null,
    k === "handover" ? React.createElement(LLQAHandoverWin, { key: m.key, onClose: llqaClose }) : null,
    k === "mypay" ? React.createElement(LLQAMyPayWin, { key: m.key, data: m.data, onClose: llqaClose }) : null,
    k === "leaveday" ? React.createElement(LLQALeaveDayWin, { key: m.key, data: m.data, onClose: llqaClose }) : null,
    k === "extramark" ? React.createElement(LLQAExtraMarkWin, { key: m.key, data: m.data, onClose: llqaClose }) : null,
    k === "holiday" ? React.createElement(LLQAHolidayWin, { key: m.key, data: m.data, onClose: llqaClose }) : null,
    // v66
    k === "payment" ? React.createElement(LLQAPaymentModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "logRequest" ? React.createElement(LLQALogRequestModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "ask" ? React.createElement(LLQAAskModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "billing" ? React.createElement(LLQABillingModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    k === "teacherLeave" ? React.createElement(LLQATeacherLeaveModal, { key: m.key, ...d, onClose: llqaClose }) : null,
    // v94: a code before a change — above any other window
    LLQAUI.code ? React.createElement(LLQACodeWin, { key: LLQAUI.code.key, why: LLQAUI.code.why, done: LLQAUI.code.done }) : null,
    // v67
    k && typeof LLQA_MODALS3 !== "undefined" && LLQA_MODALS3[k] ? React.createElement(LLQA_MODALS3[k], { key: m.key, ...d, onClose: llqaClose }) : null,
    LLQAUI.toasts.length ? React.createElement(LLQAToasts, null) : null,
  );
};

/* ---------- Add Student: trial or direct (paid) enrollment ---------- */
const LLQAEnrollToggle = ({ pf, setPf }) => {
  const trial = pf.fee === "trial";
  const paid = pf.fee === "paid";
  const opt = (on, title, sub, onClick, key) =>
    React.createElement(
      "button",
      {
        key,
        type: "button",
        onClick,
        style: {
          flex: 1,
          padding: "9px 12px",
          borderRadius: 8,
          border: "1px solid " + (on ? c.accent : c.border),
          background: on ? c.accentBg : "transparent",
          color: on ? c.accent : c.textSec,
          cursor: "pointer",
          textAlign: "left",
        },
      },
      React.createElement("div", { style: { fontSize: 12, fontWeight: 700 } }, llqaIconize(title, { size: 13, keep: true })),
      React.createElement("div", { style: { fontSize: 10, marginTop: 2, color: on ? c.accent : c.textMuted } }, sub), // v68: readable (was faded)
    );
  return React.createElement(
    "div",
    { style: { marginBottom: 12 } },
    React.createElement(
      "div",
      { style: { color: c.textSec, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 } },
      "Enrollment",
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8 } },
      opt(trial, "🧪 Trial classes", "Fee Status 'trial' · Timetable shows red until paid", () => setPf({ ...pf, fee: "trial", trialTarget: pf.trialTarget || 3 }), "t"),
      opt(paid, "✅ Direct enrollment", "Fee Status 'paid' · no trial", () => setPf({ ...pf, fee: "paid" }), "p"),
    ),
    trial
      ? React.createElement(
          "div",
          { style: { marginTop: 8, maxWidth: 220 } },
          React.createElement(Inp, {
            label: "Trial classes before the fee",
            type: "number",
            value: String(pf.trialTarget || 3),
            onChange: (v) => setPf({ ...pf, trialTarget: Math.max(1, Math.min(20, parseInt(v, 10) || 3)) }),
          }),
        )
      : null,
    !trial && !paid
      ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 6 } }, "Fee Status is '" + (pf.fee || "—") + "' (set below).")
      : null,
    // v66: a registration date in the past = a family from before the CRM
    !pf.editingId && pf.dor && (llqaDays(pf.dor, todayPK()) || 0) > 14
      ? React.createElement(
          "div",
          { style: { marginTop: 8, padding: "7px 10px", borderRadius: 8, background: c.bgDeep, color: c.textSec, fontSize: 11, lineHeight: 1.45 } },
          llqaLabel("📅 Registered " + llqaDateYear(pf.dor) + " — saved as an existing student: they get the Parent Portal intro (not a welcome or first-class message), and the fee cycle starts from their next due day; earlier months count as settled."),
        )
      : null,
  );
};

/* ============================================================
   v65 — Part 3: screens. Sales: Trial Pipeline, Contacts &
   Messages, Waitlist, Clock Changes. Timetable: Today's Classes.
   Dashboard: today & follow-ups.
   ============================================================ */
const LLQA_SALES_TABS = { pipeline: 1, contacts: 1, waitlist: 1, clock: 1, autopilot: 1, fees: 1, requests: 1 };
const llqaCard = (kids, opt) =>
  React.createElement(
    "div",
    {
      key: opt && opt.key,
      style: {
        background: c.bgCard,
        border: "1px solid " + ((opt && opt.border) || c.border),
        borderRadius: 10,
        padding: "12px 14px",
        marginBottom: (opt && opt.mb) != null ? opt.mb : 10,
        ...((opt && opt.style) || {}),
      },
    },
    kids,
  );
const llqaH = (text, sub) =>
  React.createElement(
    "div",
    { style: { margin: "4px 0 10px" } },
    React.createElement("div", { style: { color: c.text, fontSize: 14, fontWeight: 700 } }, llqaIconize(text, { size: 15, color: c.accent, keep: true, gap: 7 })),
    sub ? React.createElement("div", { style: { color: c.textSec, fontSize: 11, marginTop: 2 } }, sub) : null,
  );
const llqaSearch = (value, onChange, placeholder) =>
  React.createElement("input", {
    value,
    onChange: (e) => onChange(e.target.value),
    placeholder: placeholder || "Search…",
    style: {
      flex: 1,
      minWidth: 200,
      padding: "8px 12px",
      background: c.bgDeep,
      border: "1px solid " + c.border,
      borderRadius: 8,
      color: c.text,
      fontSize: 12,
    },
  });
const llqaChips = (items, value, onPick) =>
  React.createElement(
    "div",
    { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
    items.map(([k, label, n]) =>
      React.createElement(
        "button",
        {
          key: k,
          type: "button",
          onClick: () => onPick(k),
          style: {
            padding: "6px 11px",
            borderRadius: 14,
            border: "1px solid " + (value === k ? c.accent : c.border),
            background: value === k ? c.accentBg : "transparent",
            color: value === k ? c.accent : c.textSec,
            fontSize: 11,
            fontWeight: 600,
            cursor: "pointer",
          },
        },
        llqaIconize(label + (n != null ? " (" + n + ")" : ""), { size: 12, keep: true, gap: 5 }), // v69: line icon, not emoji
      ),
    ),
  );
const llqaStat = (label, value, sub, col, key) =>
  React.createElement(
    "div",
    { key: key || label, style: { flex: "1 1 140px", background: c.bgCard, border: "1px solid " + c.border, borderRadius: 10, padding: "10px 12px" } },
    React.createElement("div", { style: { color: c.textSec, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 } }, label),
    React.createElement("div", { style: { color: col || c.text, fontSize: 20, fontWeight: 800, marginTop: 2 } }, value),
    sub ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 2 } }, sub) : null,
  );
// How many things need action on a Sales tab (shown on the tab).
const llqaTabBadge = (k) => {
  const ctx = LLQAApp.ctx;
  try {
    if (k === "pipeline")
      return (ctx.students || []).filter((s) => s.status !== "quit" && llqaTrialInfo(s).stage === "complete").length;
    if (k === "waitlist") return llqaWaitingFree(ctx.waitlist, ctx.teachers).length;
    if (k === "clock") return llqaClockReport(ctx.students, ctx.teachers).filter((r) => r.rows.some((x) => x.kind === "moved")).length;
    // v66
    if (k === "autopilot") return llqaAutopilot().length;
    if (k === "fees")
      return llqaCached("feeBadge", [ctx.students, ctx.arPayments, ctx.rewards, ctx.appSettings, todayPK(), llqaLen(ctx.students), llqaLen(ctx.arPayments)], () =>
        (ctx.students || []).filter((s) => (llqaFeeCycle(s, ctx.arPayments) || {}).status === "overdue").length,
      );
    if (k === "requests") return llqaPendingRequests(ctx.parentRequests).length;
    // v67
    if (k === "leads") return llqaLeadStats().due;
    if (k === "winback") return llqaReferralRewards().filter((x) => x.state === "earned").length;
  } catch (e) {}
  return 0;
};
const LLQASalesTab = (props) =>
  props.tab === "pipeline"
    ? React.createElement(LLQAPipelineTab, props)
    : props.tab === "contacts"
      ? React.createElement(LLQAContactsTab, props)
      : props.tab === "waitlist"
        ? React.createElement(LLQAWaitlistTab, props)
        : props.tab === "clock"
          ? React.createElement(LLQAClockTab, props)
          : props.tab === "autopilot"
            ? React.createElement(LLQAAutopilotTab, props)
            : props.tab === "fees"
              ? React.createElement(LLQAFeeCycleTab, props)
              : props.tab === "requests"
                ? React.createElement(LLQARequestsTab, props)
                : React.createElement(LLQASalesTab3, props); // v67

/* ---------- Trial Pipeline ---------- */
const LLQATrialCard = ({ x, ctx }) => {
  const s = x.s;
  const info = x.info;
  const B = LLQABooking;
  const pct = Math.min(100, Math.round((info.done / info.target) * 100));
  const last = llqaLastMsg(ctx.messageLog, s.id);
  const next = llqaNextClass(s);
  const digits = llqaPhone(s.phone, s.country);
  const sug = info.stage === "complete" ? "trialComplete" : !llqaLastMsg(ctx.messageLog, s.id, "welcome") ? "welcome" : "trialFollowUp";
  return llqaCard(
    [
      React.createElement(
        "div",
        { key: "h", style: { display: "flex", justifyContent: "space-between", gap: 6, alignItems: "flex-start" } },
        React.createElement(
          "div",
          { style: { minWidth: 0 } },
          React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 700 } }, s.name),
          React.createElement(
            "div",
            { style: { color: c.textSec, fontSize: 11, marginTop: 1 } },
            (s.parent || "—") + " · " + (s.course || "") + (llqaSubjects(s) ? " · " + llqaSubjects(s) : ""),
          ),
        ),
        llqaPill(info.done + "/" + info.target, info.stage === "complete" ? c.warn : c.danger, null, "p"),
      ),
      React.createElement(
        "div",
        { key: "bar", style: { height: 5, background: c.bgDeep, borderRadius: 3, margin: "8px 0 6px", overflow: "hidden" } },
        React.createElement("div", { style: { width: pct + "%", height: "100%", background: info.stage === "complete" ? c.warn : c.accent } }),
      ),
      React.createElement(
        "div",
        { key: "m", style: { color: c.textMuted, fontSize: 10, lineHeight: 1.6 } },
        // v69: a trial that starts later reads "Starts tomorrow" / "Starts in 3 days" (was "Started -1 days ago")
        (info.days == null ? "No start date" : info.days < 0 ? "Starts " + (info.days === -1 ? "tomorrow" : "in " + -info.days + " days") : "Started " + (info.days === 0 ? "today" : info.days + " day" + (info.days === 1 ? "" : "s") + " ago")) +
          (s.lastDate ? " · last class " + (info.sinceLast === 0 ? "today" : info.sinceLast + "d ago") : info.done ? "" : " · no class yet") +
          (next ? " · next " + next : "") +
          " · " + llqaTeacherText(s, "no teacher"),
        React.createElement("br", null),
        last ? llqaLabel("💬 " + llqaTplName(last.template) + " " + llqaAgo(last.at)) : llqaLabel("💬 No message yet"),
      ),
      React.createElement(
        "div",
        { key: "a", style: { display: "flex", gap: 5, flexWrap: "wrap", marginTop: 8 } },
        llqaMini("💬", () => llqaOpen("message", { studentId: s.id, template: sug }), { key: "msg", tone: "success", title: "Message: " + llqaTplName(sug), disabled: !digits }),
        llqaMini("📞", () => llqaCall(digits, { studentId: s.id, name: s.name }), { key: "call", title: "Call", disabled: !digits }),
        llqaMini("✓ Paid", () => llqaOpen("convert", { studentId: s.id }), { key: "cv", tone: "success", title: "Enroll as paid" }),
        llqaMini("+1 class", () => {
          const n = llqaTrialTarget(s) + 1;
          ctx.setStudents((prev) => (prev || []).map((y) => (String(y.id) === String(s.id) ? { ...y, trialTarget: n } : y)));
          if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, trialTarget: n }]);
        }, { key: "ext", title: "Extend the trial by one class" }),
        llqaMini("📅", () => llqaOpen("reschedule", { studentId: s.id }), { key: "rs", title: "Change classes" }),
        llqaMini("✕ Quit", () => llqaOpen("quit", { studentId: s.id }), { key: "q", tone: "danger" }),
      ),
    ],
    { key: s.id, border: info.stage === "complete" ? llqaAlpha(c.warn, "88") : info.stalled ? llqaAlpha(c.danger, "66") : c.border, mb: 8 },
  );
};
const LLQAPipelineTab = (props) => {
  const ctx = llqaCtx(props);
  const [q, setQ] = useState("");
  const today = todayPK();
  const everyone = ctx.students || [];
  const trials = everyone
    .filter((s) => s && s.status !== "quit")
    .map((s) => ({ s, info: llqaTrialInfo(s, { today, arPayments: ctx.arPayments }) }))
    .filter((x) => x.info.active);
  const ql = q.trim().toLowerCase();
  const shown = trials.filter((x) => !ql || [x.s.name, x.s.parent, x.s.phone, x.s.teacher, llqaTeacherText(x.s, ""), x.s.course].some((v) => String(v || "").toLowerCase().includes(ql)));
  const cols = [
    ["new", "🆕 Not started", "No class attended yet", (x) => x.info.stage === "new" && !x.info.stalled],
    ["active", "📚 In trial", "Attending trial classes", (x) => x.info.stage === "active" && !x.info.stalled],
    ["complete", "💰 Trial done — collect fee", "Send the fee message, then mark as paid", (x) => x.info.stage === "complete"],
    ["stalled", "⚠ Needs follow-up", "No class for 7+ days, or 10+ days and not finished", (x) => x.info.stalled && x.info.stage !== "complete"],
  ];
  const inWin = (d, n) => {
    const k = d ? llqaDays(d, today) : null;
    return k != null && k >= 0 && k <= n;
  };
  const conv90 = everyone.filter((s) => s.trialStart && inWin(s.convertedAt, 90));
  const quit90 = everyone.filter((s) => s.trialStart && s.trialOutcome === "quit" && inWin(s.qDate, 90));
  const conv30 = everyone.filter((s) => s.trialStart && inWin(s.convertedAt, 30));
  const rate = conv90.length + quit90.length ? Math.round((conv90.length / (conv90.length + quit90.length)) * 100) + "%" : "—";
  const avg = conv90.length
    ? Math.round(conv90.reduce((a, s) => a + Math.max(0, llqaDays(s.trialStart, s.convertedAt) || 0), 0) / conv90.length) + " days"
    : "—";
  const complete = trials.filter((x) => x.info.stage === "complete");
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Active trials", trials.length, "on trial now", trials.length ? c.accent : c.text),
      llqaStat("Collect fee", complete.length, "trial classes done", complete.length ? c.warn : c.text),
      llqaStat("Need follow-up", trials.filter((x) => x.info.stalled).length, "quiet or slow", trials.some((x) => x.info.stalled) ? c.danger : c.text),
      llqaStat("Converted (30 days)", conv30.length, "trial → paid", conv30.length ? c.success : c.text),
      llqaStat("Conversion rate", rate, "last 90 days: paid ÷ (paid + quit)"),
      llqaStat("Days to convert", avg, "average, last 90 days"),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" } },
      llqaSearch(q, setQ, "Search trial students…"),
      complete.length
        ? llqaMini("💬 Fee message to all " + complete.length, () =>
            llqaOpen("queue", { title: "Trial done — fee", items: complete.map((x) => ({ studentId: x.s.id, template: "trialComplete" })) }),
          { tone: "success", big: true })
        : null,
    ),
    trials.length === 0
      ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "No students on trial. New students added from Sales start as trials (Fee Status 'trial')."))
      : React.createElement(
          "div",
          { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, alignItems: "start" } },
          cols.map(([k, title, sub, test]) => {
            const list = shown.filter(test);
            return React.createElement(
              "div",
              { key: k, style: { background: c.bgDeep, borderRadius: 12, padding: 10, minHeight: 80 } },
              React.createElement(
                "div",
                { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 2 } },
                React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 700 } }, llqaIconize(title, { size: 13, keep: true, gap: 6 })), // v69: line icon
                React.createElement("div", { style: { color: c.textSec, fontSize: 11, fontWeight: 700 } }, list.length),
              ),
              React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginBottom: 8 } }, sub),
              list.length
                ? list.map((x) => React.createElement(LLQATrialCard, { key: x.s.id, x, ctx }))
                : React.createElement("div", { style: { color: c.textMuted, fontSize: 11, padding: "8px 2px" } }, "—"),
            );
          }),
        ),
  );
};

/* ---------- Contacts & Messages ---------- */
const LLQATemplateEditor = ({ onClose }) => {
  const ctx = LLQAApp.ctx;
  const m = ctx.messaging || {};
  const [d, setD] = useState(() => {
    const t = {};
    LLQA_TEMPLATES.forEach(([k]) => {
      t[k] = llqaTplText(k, m);
    });
    return llqaFormOpen({ academy: m.academy || "", portalLink: m.portalLink || "", dialer: m.dialer || "", templates: t });
  });
  const save = () => {
    // v93: only what was changed here; a template changed on another computer meanwhile stays
    const now = {};
    LLQA_TEMPLATES.forEach(([k]) => (now[k] = llqaTplText(k, m)));
    const g = llqaFormNow(d, { academy: m.academy || "", portalLink: m.portalLink || "", dialer: m.dialer || "" });
    const tx = llqaFormNow({ ...d.templates, [LLQA_OPEN]: d[LLQA_OPEN].templates }, now);
    const own = {};
    LLQA_TEMPLATES.forEach(([k, , def]) => {
      const v = String(tx[k] || "");
      if (v.trim() && v !== def) own[k] = v;
    });
    if (typeof ctx.setMessaging === "function")
      ctx.setMessaging((prev) => ({ ...(prev || {}), academy: g.academy.trim(), portalLink: g.portalLink.trim(), dialer: g.dialer.trim(), templates: own }));
    onClose();
    llqaToast({ kind: "info", ttl: 5000, text: "✓ Message templates saved." });
  };
  return llqaCard(
    [
      llqaH("⚙ Message templates & links", "Placeholders: {parent} {student} {teacher} {schedule} {zone} {nextClass} {portalLink} {portalId} {academy} {trialDone} {trialTarget} {fee} {date} {classes} {present} {pct} {lesson} {holiday} {holidayDates} {resume} — cover, receipt and approval messages also fill {cover} {time} {amount} {month} {proposal} {approvalLink} {request} {decision}"),
      React.createElement(
        "div",
        { key: "f", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0 12px" } },
        React.createElement(Inp, { label: "Academy name", value: d.academy, placeholder: "Let's Learn Quran Academy", onChange: (v) => setD({ ...d, academy: v }) }),
        React.createElement(Inp, { label: "Parent Portal link", value: d.portalLink, placeholder: llqaPortalLink({}), onChange: (v) => setD({ ...d, portalLink: v }) }),
        React.createElement(Inp, { label: "Dialer call link (optional)", value: d.dialer, placeholder: "https://your-dialer/call?to={phone}", onChange: (v) => setD({ ...d, dialer: v }) }),
      ),
      React.createElement(
        "div",
        { key: "dh", style: { color: c.textMuted, fontSize: 10, marginTop: -6, marginBottom: 10 } },
        "Dialer link: when set, 📞 opens your academy dialer with the number in place of {phone}. Empty = the computer's phone app.",
      ),
      LLQA_TEMPLATES.map(([k, name, def]) =>
        React.createElement(
          "div",
          { key: k, style: { marginBottom: 10 } },
          React.createElement(
            "div",
            { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 } },
            React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 700 } }, name),
            d.templates[k] !== def ? llqaMini("Reset", () => setD({ ...d, templates: { ...d.templates, [k]: def } }), { key: "r" }) : null,
          ),
          React.createElement("textarea", {
            value: d.templates[k],
            onChange: (e) => setD({ ...d, templates: { ...d.templates, [k]: e.target.value } }),
            rows: 4,
            style: llqaTextStyle,
          }),
        ),
      ),
      React.createElement(
        "div",
        { key: "b", style: { display: "flex", justifyContent: "flex-end", gap: 8 } },
        llqaMini("Cancel", onClose, { big: true, key: "c" }),
        llqaMini("✓ Save templates", save, { big: true, solid: true, tone: "accent", key: "s" }),
      ),
    ],
    { border: llqaAlpha(c.accent, "55") },
  );
};
const LLQAContactsTab = (props) => {
  const ctx = llqaCtx(props);
  const [q, setQ] = useState("");
  const [f, setF] = useState("all");
  const [tpl, setTpl] = useState(false);
  const today = todayPK();
  const B = LLQABooking;
  const todayIds = new Set(
    llqaClassesOn(today, ctx.teachers, ctx.students, ctx.dailyProgress)
      .filter((it) => it.stu)
      .map((it) => String(it.stu.id)),
  );
  const rows = (ctx.students || [])
    .filter((s) => s && s.status !== "quit")
    .map((s) => {
      const info = llqaTrialInfo(s, { today, arPayments: ctx.arPayments });
      const tz = B.timezoneFor(s.country, s.state) || s.tz;
      return {
        s,
        info,
        tz,
        digits: llqaPhone(s.phone, s.country),
        last: llqaLastMsg(ctx.messageLog, s.id),
        welcomed: !!llqaLastMsg(ctx.messageLog, s.id, "welcome"),
        feeDue: s.fee === "overdue" || s.fee === "partial",
        today: todayIds.has(String(s.id)),
        sug: llqaSuggest(s, ctx.messageLog),
      };
    });
  const FILTERS = [
    ["all", "All", () => true],
    ["new", "Welcome not sent", (r) => !r.welcomed],
    ["trial", "On trial", (r) => r.info.active],
    ["complete", "Trial done — fee", (r) => r.info.stage === "complete"],
    ["fee", "Fee overdue / partial", (r) => r.feeDue],
    ["today", "Class today", (r) => r.today],
    ["nonumber", "No usable number", (r) => !r.digits],
  ];
  const test = (FILTERS.find((x) => x[0] === f) || FILTERS[0])[2];
  const ql = q.trim().toLowerCase();
  const shown = rows.filter(
    (r) => test(r) && (!ql || [r.s.name, r.s.parent, r.s.phone, r.s.code, r.s.teacher, llqaTeacherText(r.s, ""), r.s.country, r.s.state].some((v) => String(v || "").toLowerCase().includes(ql))),
  );
  const tplFor = (r) => (f === "today" ? "classReminder" : f === "new" ? "welcome" : r.sug);
  const sendable = shown.filter((r) => r.digits);
  const recent = [...(ctx.messageLog || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12);
  const th = (t) => React.createElement("th", { key: t, style: { textAlign: "left", padding: "8px 10px", color: c.textSec, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4, borderBottom: "1px solid " + c.border } }, t);
  const td = (kids, k, st) => React.createElement("td", { key: k, style: { padding: "8px 10px", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), fontSize: 12, color: c.text, verticalAlign: "top", ...(st || {}) } }, kids);
  return React.createElement(
    "div",
    null,
    tpl ? React.createElement(LLQATemplateEditor, { onClose: () => setTpl(false) }) : null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10, alignItems: "center" } },
      llqaSearch(q, setQ, "Search name, parent, phone, code, teacher…"),
      sendable.length
        ? llqaMini("💬 Message these " + sendable.length, () =>
            llqaOpen("queue", {
              title: (FILTERS.find((x) => x[0] === f) || FILTERS[0])[1],
              items: sendable.map((r) => ({ studentId: r.s.id, template: tplFor(r) })),
            }),
          { big: true, tone: "success" })
        : null,
      !tpl && llqaCanManage() ? llqaMini("⚙ Templates & dialer", () => setTpl(true), { big: true }) : null,
    ),
    React.createElement("div", { style: { marginBottom: 12 } }, llqaChips(FILTERS.map(([k, l, t]) => [k, l, rows.filter(t).length]), f, setF)),
    llqaCard(
      shown.length === 0
        ? React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, rows.length ? "No family in this filter." : "No families to contact yet. Students' families show here with the right message for each.") // v70
        : React.createElement(
            "div",
            { style: { overflowX: "auto" } },
            React.createElement(
              "table",
              { style: { width: "100%", borderCollapse: "collapse" } },
              React.createElement("thead", null, React.createElement("tr", null, ["Student", "Parent & number", "Family's time now", "Status", "Last message", ""].map(th))),
              React.createElement(
                "tbody",
                null,
                shown.map((r) => {
                  const s = r.s;
                  const pills = [];
                  if (r.info.active) pills.push(llqaPill(r.info.stage === "complete" ? "Trial done " + r.info.done + "/" + r.info.target : "Trial " + r.info.done + "/" + r.info.target, r.info.stage === "complete" ? c.warn : c.danger, null, "t"));
                  if (r.info.stalled) pills.push(llqaPill("Follow up", c.danger, null, "st"));
                  if (r.feeDue) pills.push(llqaPill("Fee " + s.fee, c.warn, null, "f"));
                  if (r.today) pills.push(llqaPill("Class today", c.accent, null, "td"));
                  if (!r.welcomed) pills.push(llqaPill("No welcome", c.textSec, null, "w"));
                  return React.createElement(
                    "tr",
                    { key: s.id },
                    td([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, s.name), React.createElement("div", { key: "c", style: { color: c.textMuted, fontSize: 10 } }, [s.code, s.course, llqaTeacherText(s, "")].filter(Boolean).join(" · "))], "a"),
                    td([
                      React.createElement("div", { key: "p" }, s.parent || "—"),
                      React.createElement("div", { key: "ph", style: { fontSize: 10, color: r.digits ? c.textSec : c.danger } }, r.digits ? "+" + r.digits : s.phone ? llqaLabel("⚠ " + s.phone + " (add country code)") : llqaLabel("⚠ no number")),
                    ], "b"),
                    td([React.createElement("div", { key: "t" }, llqaLocalNow(r.tz) || "—"), React.createElement("div", { key: "z", style: { color: c.textMuted, fontSize: 10 } }, llqaZoneLabel(r.tz))], "c"),
                    td(React.createElement("div", { style: { display: "flex", gap: 4, flexWrap: "wrap" } }, pills.length ? pills : llqaPill("Active", c.success)), "d"),
                    td(r.last ? [React.createElement("div", { key: "l" }, llqaTplName(r.last.template) + (r.last.channel !== "whatsapp" && r.last.template ? " (" + r.last.channel + ")" : "")), React.createElement("div", { key: "a", style: { color: c.textMuted, fontSize: 10 } }, llqaAgo(r.last.at))] : React.createElement("span", { style: { color: c.textMuted } }, "—"), "e"),
                    td(
                      React.createElement(
                        "div",
                        { style: { display: "flex", gap: 5, justifyContent: "flex-end" } },
                        llqaMini("💬 " + llqaTplName(tplFor(r)), () => llqaOpen("message", { studentId: s.id, template: tplFor(r) }), { key: "m", tone: "success", disabled: !r.digits }),
                        llqaMini("📞", () => llqaCall(r.digits, { studentId: s.id, name: s.name }), { key: "c", disabled: !r.digits, title: "Call" }),
                      ),
                      "f",
                      { whiteSpace: "nowrap" },
                    ),
                  );
                }),
              ),
            ),
          ),
    ),
    recent.length
      ? llqaCard([
          llqaH("Recent messages & calls", "Recorded from this CRM (" + (ctx.messageLog || []).length + " in total)"),
          ...recent.map((m) =>
            React.createElement(
              "div",
              { key: m.id, style: { display: "flex", justifyContent: "space-between", gap: 10, fontSize: 11, padding: "5px 0", borderBottom: "1px solid " + llqaAlpha(c.border, "55"), color: c.textSec } },
              React.createElement("span", null, llqaLabel((m.channel === "whatsapp" ? "💬 " : "📞 ") + (m.name || "—") + (m.template ? " · " + llqaTplName(m.template) : ""))),
              React.createElement("span", null, llqaAgo(m.at) + (m.by ? " · " + m.by : "")),
            ),
          ),
        ])
      : null,
  );
};

/* ---------- Waitlist ---------- */
const LLQAWaitlistTab = (props) => {
  const ctx = llqaCtx(props);
  const B = LLQABooking;
  const [hist, setHist] = useState(false);
  const [add, setAdd] = useState(null);
  const list = (ctx.waitlist || []).filter(Boolean);
  const waiting = list.filter((w) => w.status === "waiting").sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const rows = waiting.map((w) => ({ w, m: llqaWaitMatch(w, ctx.teachers) }));
  const setW = (id, patch) => ctx.setWaitlist((prev) => (prev || []).map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const book = (w, m) => {
    if (w.studentId != null && w.studentId !== "" && llqaFindStudent(w.studentId)) {
      llqaOpen("reschedule", { studentId: w.studentId, want: { day: w.wantDay, time: w.wantTime } });
      return;
    }
    if (typeof props.openAdd !== "function") return;
    const teacher = m.preferred ? w.teacher : m.free[0] || "";
    props.openAdd({
      name: w.name, parent: w.parent, phone: w.phone || "", email: w.email || "", age: w.age || "", gender: w.gender || "",
      family: "", country: w.country || "USA", state: w.state || "", course: w.course || "Quran",
      specificSubject: Array.isArray(w.specificSubject) ? w.specificSubject : [],
      teacher: "", fee: "trial", trialTarget: 3, time: "", dor: todayPK(), hoursPerWeek: "", classType: "Regular",
      fee_amount: "", currency: LLQA_COUNTRY_CUR[w.country] || "USD", notes: w.notes || "",
      schedule: [{ id: 1, day: w.wantDay, time: w.wantTime, teacher }],
      _waitId: w.id,
    });
  };
  // v100: a waiting family's wish can be changed (another day or hour, the number); one removed by mistake put back; one who is a
  // student by now (added without “Book now”) is named, or they stood under “Free now” for ever
  const isNow = (w) => {
    if (w.studentId != null && w.studentId !== "") return null;
    const k = llqaNameKey(w.name), d = llqaPhone(w.phone, w.country);
    return k ? (ctx.students || []).find((s) => s && s.status !== "quit" && llqaNameKey(s.name) === k && (d ? llqaPhone(s.phone, s.country) === d : llqaNameKey(s.parent) === llqaNameKey(w.parent))) || null : null;
  };
  const saveAdd = () => {
    if (add.id) {
      const cur = list.find((x) => x.id === add.id);
      if (!cur || cur.status !== "waiting") return alert("This family is no longer waiting. Nothing was saved.");
      if (!llqaClean(add.name) || !llqaClean(add.parent)) return llqaSay("Write the student's and the parent's names.", ["Student name", "Parent name"]);
      const odd = llqaReachBad(add, cur, "Phone / WhatsApp"); // v103
      if (odd) return llqaSay(odd);
      if (waiting.some((x) => x.id !== add.id && llqaNameKey(x.name) === llqaNameKey(add.name) && x.wantDay === add.wantDay && x.wantTime === add.wantTime)) return llqaSay(add.name + " is already waiting for " + add.wantDay + " " + B.timeLabel(add.wantTime) + ".", ["Wanted time"]);
      const { id, ...x } = add;
      setW(id, { name: llqaClean(x.name), parent: llqaClean(x.parent), phone: x.phone || "", country: x.country || "USA", state: x.state || "", tz: B.timezoneFor(x.country, x.state) || "", course: x.course || "Quran", wantDay: x.wantDay, wantTime: x.wantTime, notes: x.notes || "", ...(x.course === "Subject" ? {} : { specificSubject: [] }) });
      setAdd(null);
      llqaToast({ kind: "info", ttl: 6000, text: "✓ " + llqaClean(x.name) + " waits for " + x.wantDay + " " + B.timeLabel(x.wantTime) + " now." });
      return;
    }
    const r = { day: add.wantDay, time: add.wantTime, teacher: "" };
    const msg = llqaAddWaitlist({ ...add }, r, null);
    if (!/^⏳ Added/.test(msg)) return llqaSay(msg);
    alert(msg);
    setAdd(null);
  };
  const states = (typeof COUNTRY_STATES !== "undefined" && add && COUNTRY_STATES[add.country]) || [];
  const form = add
      ? llqaCard([
          add.id ? llqaH("Change what " + (list.find((x) => x.id === add.id) || add).name + " waits for") : llqaH("Add a family to the waitlist", "Or use “Waitlist” in the Add Student form when a time is full."),
          React.createElement(
            "div",
            { key: "g", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0 10px" } },
            React.createElement(Inp, { label: "Student name *", value: add.name, onChange: (v) => setAdd({ ...add, name: v }) }),
            React.createElement(Inp, { label: "Parent name *", value: add.parent, onChange: (v) => setAdd({ ...add, parent: v }) }),
            React.createElement(Inp, { label: "Phone / WhatsApp", hint: llqaPhoneHint(add.phone, add.country), value: add.phone, onChange: (v) => setAdd({ ...add, phone: v }) }),
            React.createElement(Inp, { label: "Country", value: add.country, onChange: (v) => setAdd({ ...add, country: v, state: "" }), options: LLQA_COUNTRIES }), // v95
            states.length
              ? React.createElement(Inp, { label: "State / Province", value: add.state, onChange: (v) => setAdd({ ...add, state: v }), options: ["", ...states] })
              : React.createElement(Inp, { ...llqaCityBox(add.country, add.state), value: add.state, onChange: (v) => setAdd({ ...add, state: v }) }),
            React.createElement(Inp, { label: "Course", value: add.course, onChange: (v) => setAdd({ ...add, course: v }), options: ["Quran", "Noorani Qaida", "Quran-Memo", "Saudi Quran", "Subject"] }),
            React.createElement(Inp, { label: "Wanted day", value: add.wantDay, onChange: (v) => setAdd({ ...add, wantDay: v }), options: B.DAYS }),
            React.createElement(Inp, { label: "Wanted time (family's clock)", value: add.wantTime, onChange: (v) => setAdd({ ...add, wantTime: v }), options: B.timesFor(B.timezoneFor(add.country, add.state)).map((t) => ({ value: t, label: B.timeLabel(t) })) }),
          ),
          React.createElement(Inp, { key: "n", label: "Notes", value: add.notes, onChange: (v) => setAdd({ ...add, notes: v }) }),
          React.createElement(
            "div",
            { key: "b", style: { display: "flex", justifyContent: "flex-end", gap: 8 } },
            llqaMini("Cancel", () => setAdd(null), { big: true, key: "c" }),
            llqaMini(add.id ? "✓ Save" : "⏳ Add to waitlist", saveAdd, { big: true, solid: true, tone: "accent", key: "s" }),
          ),
        ])
      : null;
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Waiting", waiting.length, "families"),
      llqaStat("Free now", rows.filter((r) => r.m.free.length).length, "can be booked today", rows.some((r) => r.m.free.length) ? c.success : c.text),
      llqaStat("Booked from waitlist", list.filter((w) => w.status === "booked").length, "all time", list.some((w) => w.status === "booked") ? c.accent : c.text),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" } },
      !add
        ? llqaMini("＋ Add a family", () => setAdd({ name: "", parent: "", phone: "", country: "USA", state: "", course: "Quran", wantDay: "Mon", wantTime: "0500 PM", notes: "" }), { big: true, tone: "accent" })
        : null,
      llqaMini(hist ? "Hide history" : "Show history", () => setHist(!hist), { big: true }),
    ),
    add && !(add.id && rows.some((r) => r.w.id === add.id)) ? form : null,
    rows.length === 0
      ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "No families waiting. When a wanted time is full in the Add Student form, use “Waitlist” there — they'll show here and you'll be told when the time frees up."))
      : rows.map(({ w, m }) => {
          if (add && add.id === w.id) return React.createElement("div", { key: w.id }, form); // (changed where it stands)
          const free = m.free.length > 0;
          const alt = !free && m.tz
            ? B.nearestFree({ day: w.wantDay, time: w.wantTime, tz: m.tz, teachers: ctx.teachers, filter: llqaDeptOk(w.course, w.specificSubject), take: 3, child: { ...w, id: w.studentId }, warn: (t, x) => llqaMeets(t, x.day, x.time, m.tz, { ...w, id: w.studentId }).length > 0 }) // v98
            : [];
          const digits = llqaPhone(w.phone, w.country);
          const asStudent = { ...w, id: w.studentId, tz: m.tz };
          return llqaCard(
            [
              React.createElement(
                "div",
                { key: "h", style: { display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" } },
                React.createElement(
                  "div",
                  null,
                  React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 700 } }, w.name + (w.studentId != null && w.studentId !== "" ? " (current student)" : "")),
                  React.createElement(
                    "div",
                    { style: { color: c.textSec, fontSize: 11 } },
                    (w.parent || "") + (digits ? " · +" + digits : w.phone ? " · " + w.phone : "") + " · " + (w.course || "") + (Array.isArray(w.specificSubject) && w.specificSubject.length ? " · " + w.specificSubject.join(", ") : ""),
                  ),
                  React.createElement(
                    "div",
                    { style: { color: c.text, fontSize: 12, marginTop: 4 } },
                    "Wants " + w.wantDay + " " + B.timeLabel(w.wantTime) + " (" + (llqaZoneLabel(m.tz) || "?") + ")" + (m.pk ? " → " + B.pktLabel(m.pk) : "") + (w.teacher ? " · prefers " + w.teacher : ""),
                  ),
                  React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 2 } }, "Added " + llqaAgo(w.createdAt) + (w.notes ? " · " + w.notes : "")),
                ),
                React.createElement(
                  "div",
                  { style: { textAlign: "right" } },
                  free
                    ? llqaPill("✅ Free now with " + m.free.slice(0, 3).join(", ") + (m.free.length > 3 ? " +" + (m.free.length - 3) : ""), c.success, c.successBg, undefined, true)
                    : llqaPill("Still full", c.textSec),
                  !free && alt.length
                    ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 4 } }, "Closest free: " + alt.map((a) => (a.warn ? "⚠ " : "") + (a.day !== w.wantDay ? a.day + " " : "") + B.timeLabel(a.time) + " · " + a.teacher).join(" | "))
                    : null,
                ),
              ),
              React.createElement(
                "div",
                { key: "a", style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 } },
                isNow(w) ? llqaMini("✓ Is a student now", () => { llqaWaitDone(w.id, isNow(w).id); llqaToast({ kind: "info", ttl: 6000, text: "✓ " + w.name + " is off the waitlist: a student already." }); }, { key: "is", tone: "accent", solid: true, title: "Added in Students without “Book now”: takes them off this list" }) : null, // v100
                llqaMini(free ? "✓ Book now" : "Book anyway…", () => book(w, m), { key: "b", tone: free ? "success" : undefined, solid: free && !isNow(w) }),
                llqaMini("💬 Tell the family", () => llqaOpen("message", { student: asStudent, template: free ? "slotFree" : "custom", extra: { wantTime: w.wantDay + " " + B.timeLabel(w.wantTime), waitId: w.id } }), { key: "m", disabled: !digits }),
                llqaMini("✎ Change", () => setAdd({ id: w.id, name: w.name || "", parent: w.parent || "", phone: w.phone || "", country: w.country || "USA", state: w.state || "", course: w.course || "Quran", wantDay: w.wantDay || "Mon", wantTime: w.wantTime || "0500 PM", notes: w.notes || "" }), { key: "ch" }), // v100
                llqaMini("✕ Remove", () => {
                  if (confirm("Remove " + w.name + " from the waitlist?")) setW(w.id, { status: "cancelled", closedAt: new Date().toISOString() });
                }, { key: "r", tone: "danger" }),
              ),
            ],
            { key: w.id, border: free ? llqaAlpha(c.success, "88") : c.border },
          );
        }),
    hist
      ? llqaCard([
          llqaH("History"),
          ...list
            .filter((w) => w.status !== "waiting")
            .map((w) =>
              React.createElement(
                "div",
                { key: w.id, style: { display: "flex", justifyContent: "space-between", gap: 10, fontSize: 11, color: c.textSec, padding: "4px 0", borderBottom: "1px solid " + llqaAlpha(c.border, "55") } },
                React.createElement("span", null, w.name + " · " + w.wantDay + " " + B.timeLabel(w.wantTime)),
                React.createElement("span", { style: { display: "flex", gap: 8, alignItems: "center" } }, (w.status === "booked" ? "✓ booked " + llqaAgo(w.bookedAt) : "removed " + llqaAgo(w.closedAt) + (w.why ? " · " + w.why : "")), w.status === "cancelled" && !w.why ? llqaMini("↩ Put back", () => setW(w.id, { status: "waiting", closedAt: "" }), { key: "bk" }) : null),
              ),
            ),
        ])
      : null,
  );
};

/* ---------- Clock Changes ---------- */
const llqaChangeLabel = (cc, tz) => {
  if (!cc) return "";
  try {
    return cc.date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: tz });
  } catch (e) {
    return cc.date.toDateString();
  }
};
// Keep the Pakistan time: the family's class time changes instead.
const llqaClockKeep = (entry) => {
  const ctx = LLQAApp.ctx;
  const s = entry.s;
  const moving = entry.rows.filter((x) => x.kind === "moved");
  if (!moving.length) return "";
  const toTm = (fam) => String(fam || "").replace(":", "");
  // v93: a class around midnight would fall on another day for the family (the day was left as it was: almost a day wrong)
  const min = (t) => { const m = String(t || "").replace(":", "").match(/^(\d{1,2})(\d{2}) (AM|PM)$/); return m ? (Number(m[1]) % 12) * 60 + Number(m[2]) + (m[3] === "PM" ? 720 : 0) : 0; };
  const over = moving.find((x) => Math.abs(min(x.famNow) - min(x.row.time)) > 720);
  if (over) return s.name + "'s " + over.row.day + " " + LLQABooking.timeLabel(over.row.time) + " class would now be on another day for the family (" + over.famNow + "). Use “Other time / teacher” to choose the day.";
  const sched = s.schedule.map((r, i) => {
    const mv = moving.find((x) => x.ri === i);
    return mv && mv.famNow ? { ...r, time: toTm(mv.famNow) } : r;
  });
  const time = sched.filter((r) => r.day && r.time).map((r) => r.day + "|" + r.time).join(", ");
  ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, schedule: sched, time } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, schedule: sched, time }]);
  // the Timetable cells show the family's time too
  const suffix = (t) => (/ USA$/.test(t) ? " USA" : / CA$/.test(t) ? " CA" : "");
  ctx.setTeachers((prev) =>
    (prev || []).map((t) => {
      const mine = moving.filter((x) => x.cell.teacherId === t.id);
      if (!mine.length || !t._ttSchedule) return t;
      const sch = JSON.parse(JSON.stringify(t._ttSchedule));
      mine.forEach((x) => {
        const cl = sch[x.cell.day] && sch[x.cell.day][x.cell.slot];
        if (cl && typeof cl === "object") cl.t = toTm(x.famNow) + suffix(String(cl.t || ""));
      });
      return { ...t, _ttSchedule: sch };
    }),
  );  return "";
};
const LLQAClockTab = (props) => {
  const ctx = llqaCtx(props);
  const B = LLQABooking;
  const [msg, setMsg] = useState("");
  const report = llqaClockReport(ctx.students, ctx.teachers);
  const moved = report.filter((r) => r.rows.some((x) => x.kind === "moved"));
  const upcoming = report.filter((r) => r.rows.some((x) => x.kind === "upcoming"));
  const automation = ctx.automation || {};
  const auto = automation.clockAuto !== false;
  const last = automation.lastRun || null;
  const manage = llqaCanManage();
  const setAuto = (on) => {
    if (typeof ctx.setAutomation === "function") ctx.setAutomation((prev) => ({ ...(prev || {}), clockAuto: on }));
  };
  // v98: free after the change, with all the other moves of that day (it looked at the Timetable of today: a slot whose
  // class moves away at the same change was "taken")
  const stuckOn = new Map();
  const willMove = (e) => {
    const k = e.next.date.getTime();
    if (!stuckOn.has(k)) stuckOn.set(k, new Map(llqaClockStuck(e.next.date).map((x) => [String(x.s.id), x.why])));
    return stuckOn.get(k).get(String(e.s.id)) || "";
  };
  // one click: every family keeps its usual time (all students together)
  const fix = (list) => {
    const run = llqaClockApply(list, { auto: false });
    setMsg(
      run.moved.length
        ? "✓ " + llqaRunText(run)
        : "Nothing could move: " + run.skipped.map((k) => k.name + " — " + k.why).join(" | "),
    );
  };
  const zones = {};
  (ctx.students || []).forEach((s) => {
    if (!s || s.status === "quit") return;
    const tz = B.timezoneFor(s.country, s.state) || s.tz; // v98
    if (tz) zones[tz] = (zones[tz] || 0) + 1;
  });
  const zoneCards = Object.keys(zones)
    .sort()
    .map((tz) => {
      const cc = llqaNextChange(tz);
      const recent = llqaRecentChange(tz);
      const shift = cc ? (cc.after - cc.before) / 60 : 0;
      return React.createElement(
        "div",
        { key: tz, style: { flex: "1 1 200px", background: c.bgCard, border: "1px solid " + c.border, borderRadius: 10, padding: "10px 12px" } },
        React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 700 } }, llqaZoneLabel(tz) + " · " + zones[tz] + " famil" + (zones[tz] === 1 ? "y" : "ies")),
        React.createElement(
          "div",
          { style: { color: c.textSec, fontSize: 11, marginTop: 3 } },
          cc ? "Next change: " + llqaChangeLabel(cc, tz) + " (clocks " + (shift > 0 ? "forward" : "back") + " " + Math.abs(shift) + "h)" : "No clock change in the next 8 months",
        ),
        recent ? React.createElement("div", { style: { color: c.warn, fontSize: 10, marginTop: 2 } }, "Changed on " + llqaChangeLabel(recent, tz)) : null,
      );
    });
  const rowText = (x) =>
    x.kind === "moved"
      ? x.row.day + " " + B.timeLabel(x.row.time) + " (family) was booked at " + B.fmt12(x.row.pktSlot) + " PKT, which is now " + x.famNow + " for them. Keeping " + B.timeLabel(x.row.time) + " needs " + B.fmt12(x.needSlot) + " PKT — " + (x.free ? "✓ free with " + x.cell.teacher : "✗ " + x.why)
      : x.row.day + " " + B.timeLabel(x.row.time) + " (family) at " + B.fmt12(x.row.pktSlot) + " PKT becomes " + x.famAfter + " for them. Keeping " + B.timeLabel(x.row.time) + " will need " + B.fmt12(x.needSlot) + " PKT — " + (x.free ? "✓ free then" : "✗ " + x.why);
  const movedClasses = moved.reduce((a, e) => a + e.rows.filter((x) => x.kind === "moved").length, 0);
  const section = (title, sub, list, kind) =>
    llqaCard([
      llqaH(title, sub),
      ...list.map((e) => {
        const why = kind === "upcoming" ? willMove(e) : "";
        const mine = e.rows.filter((x) => x.kind === kind).map((x) => (kind === "upcoming" ? { ...x, free: !why, why } : x));
        const first = mine[0];
        const extra =
          kind === "moved" ? { newTime: first.famNow } : { changeDate: llqaChangeLabel(e.next, e.tz), newTime: first.famAfter };
        return React.createElement(
          "div",
          { key: e.s.id, style: { padding: "10px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66") } },
          React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 700 } }, e.s.name + " · " + e.zone + (kind === "upcoming" ? " · " + llqaChangeLabel(e.next, e.tz) : "")),
          ...mine.map((x, k) => React.createElement("div", { key: k, style: { color: x.free ? c.textSec : c.warn, fontSize: 11, marginTop: 3 } }, "• " + rowText(x))),
          React.createElement(
            "div",
            { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 } },
            kind === "moved" && manage
              ? [
                  llqaMini("Keep family time — move class", () => fix([e]), { key: "mv", tone: "success" }),
                  llqaMini("Keep Pakistan time", () => {
                    const no = llqaClockKeep(e);
                    setMsg(no ? "⚠ " + no : "✓ " + e.s.name + "'s family time updated to " + first.famNow + ".");
                  }, { key: "kp" }),
                  llqaMini("📅 Other time / teacher", () => llqaOpen("reschedule", { studentId: e.s.id }), { key: "rs" }),
                ]
              : why && manage
                ? llqaMini("📅 Other time / teacher", () => llqaOpen("reschedule", { studentId: e.s.id }), { key: "rs", tone: "warn" }) // v98
                : null,
            manage
              ? llqaMini("💬 Tell the family", () => llqaOpen("message", { studentId: e.s.id, template: kind === "moved" ? "clockChanged" : "clockChange", extra }), { key: "m", disabled: !llqaPhone(e.s.phone, e.s.country) })
              : null,
          ),
        );
      }),
    ]);
  const lastWhen = last
    ? (() => {
        try {
          return new Date(last.at).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " PKT";
        } catch (e) {
          return last.at;
        }
      })()
    : "";
  const teacherItems = last ? llqaTeacherMoveItems(last) : [];
  return React.createElement(
    "div",
    null,
    llqaCard(
      React.createElement(
        "div",
        { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" } },
        React.createElement(
          "div",
          { style: { flex: "1 1 400px" } },
          React.createElement("div", { style: { color: c.text, fontSize: 14, fontWeight: 700 } }, llqaLabel("🤖 Automatic fixing — " + (auto ? "ON" : "OFF"))),
          React.createElement(
            "div",
            { style: { color: c.textSec, fontSize: 11, marginTop: 3, lineHeight: 1.5 } },
            auto
              ? "After every clock change (USA, Canada, UK, Europe, Australia…), each family's classes move by themselves so the family keeps its usual time — only when the same teacher is free at the new Pakistan time. It runs the first time an admin opens the CRM after the change, then shows what moved, with a button to message the teachers. A week before a change you get a reminder; three weeks before, when some classes can't keep their time."
              : "Classes are not moved by themselves. After a clock change, use “Fix all now” below — or turn this on.",
          ),
        ),
        manage ? llqaMini(auto ? "Turn off" : "Turn on", () => setAuto(!auto), { big: true, tone: "success", solid: !auto }) : null,
      ),
      { border: auto ? llqaAlpha(c.success, "66") : c.border },
    ),
    React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } }, zoneCards.length ? zoneCards : llqaStat("Families", 0, "no students with a time zone yet")),
    msg ? llqaCard(React.createElement("div", { style: { color: /^✓/.test(msg) ? c.success : c.warn, fontSize: 12 } }, msg)) : null,
    last
      ? llqaCard([
          llqaH("Last fix: " + lastWhen + (last.auto ? " · automatic" : last.by ? " · by " + last.by : ""), llqaRunText(last)),
          ...(last.skipped || []).map((k, i) =>
            React.createElement("div", { key: "sk" + i, style: { color: c.warn, fontSize: 11, marginBottom: 3 } }, "• " + k.name + " — " + k.why),
          ),
          React.createElement(
            "div",
            { key: "b", style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 } },
            manage && teacherItems.length
              ? llqaMini("💬 Tell teachers (" + teacherItems.length + ")", () => llqaOpen("queue", { title: "Moved classes — teachers", items: teacherItems }), { key: "t", tone: "success", big: true })
              : null,
            manage && (last.moved || []).length
              ? llqaMini("💬 Confirm to families (" + last.moved.length + ") — optional", () => llqaOpen("queue", { title: "Time kept — families", items: llqaFamilyKeptItems(last) }), { key: "f", big: true })
              : null,
          ),
        ])
      : null,
    moved.length
      ? React.createElement(
          "div",
          null,
          manage
            ? React.createElement(
                "div",
                { style: { marginBottom: 8 } },
                llqaMini("✓ Fix all now — keep every family's usual time (" + movedClasses + " class" + (movedClasses === 1 ? "" : "es") + ")", () => fix(moved), { big: true, solid: true, tone: "success" }),
              )
            : null,
          section("⚠ Clocks already changed — " + moved.length + " student(s)", "Pakistan has no clock change, so these classes stayed on their Pakistan slot and the family's time moved. “Fix all now” moves them all at once (chains included); anything whose new slot is taken is listed for a decision.", moved, "moved"),
        )
      : null,
    upcoming.length
      ? section("🕐 Coming up — " + upcoming.length + " student(s)", auto ? (upcoming.some(willMove) ? "Automatic fixing is on: these move by themselves after the change, except the ones marked ✗: their new time is another student's or outside the shift. Choose another time or teacher with those families before the change." : "Automatic fixing is on: these move by themselves after the change. You can tell the families now.") : "After the change these move to the list above, where one click fixes them all.", upcoming, "upcoming")
      : null,
    !moved.length && !upcoming.length
      ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "✓ Every booked class matches the family's time, and no change in the next 8 months affects them."))
      : null,
  );
};

/* ---------- Timetable: Today's Classes ---------- */
const LLQATodayClasses = (props) => {
  const ctx = llqaCtx(props);
  const B = LLQABooking;
  const today = todayPK();
  const [date, setDate] = useLLQADay(); // v100: goes on to the next day at midnight
  const [f, setF] = useState("all");
  const [tf, setTf] = useState("all");
  const [pick, setPick] = useState(null);
  const manage = llqaCanManage();
  const u = LLQAApp.ctx.user || {};
  const isT = u.role === "teacher";
  const nowMin = llqaNowPkMin();
  // v66: a teacher also sees the classes they cover for someone on leave
  const raw = llqaClassesOn(date, isT ? LLQAApp.ctx.teachers || [] : props.teachers || ctx.teachers, isT ? LLQAApp.ctx.students || [] : ctx.students, ctx.dailyProgress);
  const mine = (it) => String(it.teacherId) === String(u.teacherId) || (it.covered && String(it.cover.coverId) === String(u.teacherId));
  const all = (isT ? raw.filter(mine) : raw).map((it) => ({
    ...it,
    st: llqaClassState(it, date, nowMin),
    trial: it.stu ? llqaTrialInfo(it.stu, { today: date, arPayments: ctx.arPayments }) : null,
  }));
  const teachersList = [...new Set(all.flatMap((it) => (it.covered ? [it.teacher, it.by] : [it.teacher])))].sort();
  const byT = all.filter((it) => tf === "all" || it.teacher === tf || it.by === tf);
  const FILTERS = [
    ["all", "All", () => true],
    ["missing", "⚠ Not logged", (it) => it.st.k === "missing"],
    ["cover", "🔁 Needs cover", (it) => it.st.k === "cover"],
    ["upcoming", "Upcoming", (it) => it.st.k === "upcoming" || it.st.k === "now"],
    ["done", "Logged", (it) => it.st.k === "logged" || it.st.k === "absent" || it.st.k === "excused"],
    ["trial", "Trials", (it) => it.trial && it.trial.active],
  ];
  const shown = byT.filter((FILTERS.find((x) => x[0] === f) || FILTERS[0])[2]);
  const upcomingStu = [];
  byT.forEach((it) => {
    if ((it.st.k === "upcoming" || it.st.k === "now") && it.stu && llqaPhone(it.stu.phone, it.stu.country) && !upcomingStu.some((x) => x.id === it.stu.id))
      upcomingStu.push(it.stu);
  });
  const needCover = byT.filter((it) => it.st.k === "cover");
  const dayCovers = raw.filter((it) => it.cover && (it.off || it.covered)).map((it) => it.cover); // v98: of classes still there (a moved class's old substitute was told to come)
  const hol = llqaHolidayOn(date);
  const coverAll = () => {
    const res = llqaPlanCovers([date], false);
    if (res.recs.length) llqaSaveCovers(res.recs);
    llqaToast(
      res.recs.length
        ? { kind: "covers", key: "covers", covers: res.recs, text: "🔁 " + res.recs.length + " class" + (res.recs.length === 1 ? "" : "es") + " given to substitutes" + (res.missing.length ? " · " + res.missing.length + " have no free teacher (mark them off or pick another time)" : "") + "." }
        : { kind: "info", ttl: 7000, text: "No free teacher for " + res.missing.length + " class" + (res.missing.length === 1 ? "" : "es") + " at those times." },
    );
  };
  const dayBtn = (label, d) => llqaMini(label, () => setDate(d), { key: label, tone: date === d ? "accent" : undefined, solid: date === d });
  const th = (t) => React.createElement("th", { key: t, style: { textAlign: "left", padding: "8px 10px", color: c.textSec, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4, borderBottom: "1px solid " + c.border } }, t);
  const td = (kids, k, st) => React.createElement("td", { key: k, style: { padding: "8px 10px", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), fontSize: 12, color: c.text, verticalAlign: "middle", ...(st || {}) } }, kids);
  const coverSelect = (it) => {
    const opts = llqaCoverOptions(it, date, raw);
    return React.createElement(
      LLQASelect, // v70: the CRM's own list
      {
        key: "cs",
        value: "",
        onClick: (e) => e.stopPropagation(),
        onChange: (e) => {
          const t = opts.find((o) => String(o.t.id) === e.target.value);
          if (t) {
            llqaAssignCover(it, date, t.t, false);
            setPick(null);
          }
        },
        style: { padding: "4px 6px", background: c.bgDeep, border: "1px solid " + llqaAlpha((opts.length ? c.accent : c.danger), "88"), borderRadius: 6, color: c.text, fontSize: 11, maxWidth: 210 },
      },
      React.createElement("option", { value: "" }, opts.length ? "🔁 Choose substitute (" + opts.length + " free)…" : "No teacher free then"),
      opts.map((o) =>
        React.createElement("option", { key: o.t.id, value: String(o.t.id) }, (o.pref ? "★ " : "") + o.t.name + " · " + (o.t.gender || "—") + " · " + llqaMany(o.load.booked, "class") + "/wk"),
      ),
    );
  };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaMini("◀", () => setDate(llqaAddDays(date, -1)), { key: "p", title: "Previous day" }),
      dayBtn("Yesterday", llqaAddDays(today, -1)),
      dayBtn("Today", today),
      dayBtn("Tomorrow", llqaAddDays(today, 1)),
      llqaMini("▶", () => setDate(llqaAddDays(date, 1)), { key: "n", title: "Next day" }),
      React.createElement("input", {
        type: "date",
        value: date,
        onChange: (e) => e.target.value && setDate(e.target.value),
        style: { padding: "5px 8px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 7, color: c.text, fontSize: 11 },
      }),
      React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 700, marginLeft: 6 } }, llqaDateLabel(date) + " · Pakistan time"),
      // v66: a teacher asks for leave here; the admin approves with one click
      isT ? llqaMini("🏖 Request leave", () => llqaOpen("teacherLeave", {}), { key: "rl", big: true, tone: "accent" }) : null,
      isT ? llqaMini("💰 My pay", () => llqaOpen("mypay", {}), { key: "mp", big: true }) : null, // v99: every payslip, at any time (only a notice opened it, for 10 days)
      isT ? llqaMini("🎓 My training", () => llqaOpen("myTrain", {}), { key: "mt", big: true }) : null, // v80
      isT ? llqaMini("💬 Parent messages" + llqaMsgCountText(u), () => llqaOpen("famMsgs", {}), { key: "pm", big: true }) : null, // v80
    ),
    isT ? llqaMyLeaves(u) : null,
    hol
      ? llqaCard(
          React.createElement(
            "div",
            { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" } },
            React.createElement(
              "div",
              { style: { color: c.text, fontSize: 13 } },
              React.createElement("b", null, llqaLabel(((hol.kind || "holiday") === "ramadan" ? "🌙 " : "🗓 ") + (hol.name || "Holiday"))),
              " · " + llqaRangeLabel(hol.from, hol.to) + " · " + ((hol.kind || "holiday") === "holiday" ? "academy closed — no classes" : "classes run as usual") + (hol.note ? " · " + hol.note : ""),
            ),
            manage ? llqaMini("🗓 Holidays", () => llqaGo("timetable", "holidays"), { key: "h", tone: "accent" }) : null,
          ),
          { border: llqaAlpha(((hol.kind || "holiday") === "holiday" ? c.warn : c.accent), "88") },
        )
      : null,
    llqaUnlogBanner(u), // v73.1
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 } },
      llqaStat("Classes", byT.length, tf === "all" ? (isT ? "yours" : "all teachers") : tf),
      llqaStat("Logged", byT.filter((it) => ["logged", "absent", "excused"].includes(it.st.k)).length, "attendance saved", byT.some((it) => ["logged", "absent", "excused"].includes(it.st.k)) ? c.success : c.text),
      llqaStat("Not logged", byT.filter((it) => it.st.k === "missing").length, "time passed, nothing saved", byT.some((it) => it.st.k === "missing") ? c.danger : c.text),
      llqaStat("Upcoming", byT.filter((it) => it.st.k === "upcoming" || it.st.k === "now").length, date === today ? "later today" : ""),
      needCover.length || byT.some((it) => it.covered)
        ? llqaStat("Teacher on leave", needCover.length ? needCover.length + " need cover" : "all covered", byT.filter((it) => it.covered).length + " covered · " + byT.filter((it) => it.off).length + " off", needCover.length ? c.danger : c.success, "lv")
        : llqaStat("Trial classes", byT.filter((it) => it.trial && it.trial.active).length, "red in the Timetable", byT.some((it) => it.trial && it.trial.active) ? c.danger : c.text),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10, alignItems: "center" } },
      llqaChips(FILTERS.filter((x) => x[0] !== "cover" || needCover.length).map(([k, l, t]) => [k, l, byT.filter(t).length]), f, setF),
      teachersList.length > 1
        ? React.createElement(
            LLQASelect, // v70: the CRM's own list
            {
              value: tf,
              onChange: (e) => setTf(e.target.value),
              style: { padding: "6px 8px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 7, color: c.text, fontSize: 11 },
            },
            React.createElement("option", { value: "all" }, "All teachers"),
            teachersList.map((t) => React.createElement("option", { key: t, value: t }, t)),
          )
        : null,
      manage && needCover.length && date >= today
        ? llqaMini("🔁 Cover all " + needCover.length, coverAll, { big: true, tone: "danger", solid: true, key: "ca", title: "Give each class to the best free teacher" })
        : null,
      manage && dayCovers.length
        ? llqaMini("💬 Tell substitutes", () => llqaOpen("queue", { title: "Cover classes — substitutes", items: llqaCoverTeacherItems(dayCovers) }), { big: true, tone: "success", key: "ts" })
        : null,
      manage && dayCovers.some((x) => x.sid != null)
        ? llqaMini("💬 Tell families", () => llqaOpen("queue", { title: "Teacher on leave — families", items: llqaCoverFamilyItems(dayCovers) }), { big: true, tone: "success", key: "tf" })
        : null,
      manage && upcomingStu.length
        ? llqaMini("💬 Remind " + upcomingStu.length + " famil" + (upcomingStu.length === 1 ? "y" : "ies"), () =>
            llqaOpen("queue", { title: "Class reminders", items: upcomingStu.map((s) => ({ studentId: s.id, template: "classReminder" })) }),
          { big: true, tone: "success", key: "rm" })
        : null,
    ),
    llqaCard(
      shown.length === 0
        ? React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, all.length ? "No classes match this filter." : "No classes booked on " + llqaDateLabel(date) + ".")
        : React.createElement(
            "div",
            { style: { overflowX: "auto" } },
            React.createElement(
              "table",
              { style: { width: "100%", borderCollapse: "collapse" } },
              React.createElement("thead", null, React.createElement("tr", null, ["Pakistan", "Family's time", "Student", "Teacher", "Status", ""].map(th))),
              React.createElement(
                "tbody",
                null,
                shown.map((it) => {
                  const s = it.stu;
                  const digits = s ? llqaPhone(s.phone, s.country) : "";
                  const sub = it.cell.c + (it.cell.sub ? " · " + it.cell.sub : "");
                  const canLog = !!s && date <= today && it.st.k !== "holiday" && it.st.k !== "off" && llqaMyClass(it, u); // v99: (a teacher: not one a substitute takes)
                  const tplK = it.st.k === "missing" || it.st.k === "absent" ? "missedClass" : "classReminder";
                  const future = date >= today;
                  const showPick = manage && future && !it.entry && (it.st.k === "cover" || pick === it.key);
                  return React.createElement(
                    "tr",
                    { key: it.key },
                    td(React.createElement("b", null, B.fmt12(it.slot)), "t", { whiteSpace: "nowrap" }),
                    td([
                      React.createElement("div", { key: "f" }, it.famTime ? it.rowDay + " " + it.famTime : "—"),
                      React.createElement("div", { key: "z", style: { color: c.textMuted, fontSize: 10 } }, llqaZoneLabel(it.tz)),
                    ], "f", { whiteSpace: "nowrap" }),
                    td([
                      React.createElement("div", { key: "n", style: { fontWeight: 700 } }, it.cell.s + (s ? "" : " ⚠")),
                      React.createElement(
                        "div",
                        { key: "c", style: { color: c.textMuted, fontSize: 10, display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" } },
                        sub,
                        it.trial && it.trial.active
                          ? llqaPill(it.trial.stage === "complete" ? "Trial done" : "Trial " + it.trial.done + "/" + it.trial.target, it.trial.stage === "complete" ? c.warn : c.danger, null, "tr")
                          : null,
                        s ? null : llqaPill("not linked to a student", c.warn, null, "nl"),
                        it.makeup ? llqaPill("🧩 Make-up" + (it.makeup.missedDate ? " for " + llqaDateLabel(it.makeup.missedDate) : ""), c.accent, null, "mk") : null,
                      ),
                    ], "s"),
                    td([
                      React.createElement("div", { key: "b", style: { fontWeight: it.covered ? 700 : 400, color: it.covered ? c.accent : c.text } }, it.by),
                      it.covered ? React.createElement("div", { key: "f", style: { color: c.textMuted, fontSize: 10 } }, llqaLabel("🔁 covering for " + it.teacher)) : null,
                      it.tLeave && !it.covered ? React.createElement("div", { key: "l" }, llqaPill((it.kept ? "takes it · " : "on leave · ") + (it.tLeave.status || "pending") + (it.tLeave.halfDay ? " · half day" : ""), it.kept ? c.success : it.tLeave.status === "approved" ? c.warn : c.textSec, null, "lv")) : null,
                    ], "te"),
                    td([React.createElement("span", { key: "s", style: { color: it.st.col, fontWeight: 700, fontSize: 11 } }, it.st.text), llqaClsExtra(it, date) ? React.createElement("span", { key: "x", title: "An extra class — paid at the extra class rate once logged", style: { marginLeft: 6, fontSize: 9, fontWeight: 800, letterSpacing: 0.4, color: c.accent, border: "1px solid " + llqaAlpha(c.accent, "66"), borderRadius: 4, padding: "0 4px" } }, "EXTRA") : null], "st", { whiteSpace: "nowrap" }), // v76
                    td(
                      React.createElement(
                        "div",
                        { style: { display: "flex", gap: 5, justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap" } },
                        showPick ? coverSelect(it) : null,
                        manage && future && !it.entry && it.st.k === "cover" ? llqaMini("✓ Teacher takes it", () => llqaKeepTeacher(it, date), { key: "kp", title: "The usual teacher takes this class (e.g. half-day leave)" }) : null,
                        manage && future && !it.entry && it.st.k === "cover" ? llqaMini("Class off", () => llqaClassOff(it, date), { key: "off", title: "No class that day (tell the family)" }) : null,
                        manage && future && !it.entry && (it.covered || it.off || it.kept) ? llqaMini("↺", () => llqaUncover(it, date), { key: "un", title: it.covered ? "Remove the substitute" : it.kept ? "Teacher can't take it after all — needs cover" : "Class back on — needs a teacher" }) : null,
                        manage && future && !it.entry && !it.tLeave && !it.covered && !it.off && it.st.k !== "holiday" && pick !== it.key
                          ? llqaMini("🔁", () => setPick(it.key), { key: "pk", title: "Teacher can't take this class — choose a substitute" })
                          : null,
                        // v73: one tap marks the class (P / L / A / E); the full log keeps the lesson, page and behaviour
                        canLog && it.st.k !== "cover" ? llqaMarkBtns(it, date, it.entry ? it.entry.attended : "", "qm") : null,
                        canLog && it.st.k !== "cover"
                          ? llqaMini(it.entry ? "✍ Edit log" : "✍ Log", () =>
                              llqaOpen("log", { studentId: s.id, studentName: it.cell.s, teacherName: it.by, teacherId: llqaClsWho(it).teacherId, cell: it.cell, day: it.rowDay, slot: it.slot, date, makeupId: it.makeup ? it.makeup.id : undefined }),
                            { key: "l", tone: it.st.k === "missing" ? "danger" : "accent", solid: it.st.k === "missing" })
                          : null,
                        manage && s ? llqaMini("💬", () => llqaOpen("message", { studentId: s.id, template: tplK, extra: { date: llqaDateLabel(date) } }), { key: "m", disabled: !digits, title: llqaTplName(tplK) }) : null,
                        manage && s ? llqaMini("📞", () => llqaCall(digits, { studentId: s.id, name: s.name }), { key: "c", disabled: !digits, title: "Call" }) : null,
                      ),
                      "a",
                      { whiteSpace: "nowrap" },
                    ),
                  );
                }),
              ),
            ),
          ),
    ),
  );
};

/* ---------- Dashboard: today & follow-ups ---------- */
// v68: one card style for every Dashboard card. A card that needs you gets a soft
// tint, a coloured edge and its number in that colour (all readable in both themes).
const llqaDashCard = (key, icon, title, value, sub, alert, go) =>
  React.createElement(
    "div",
    {
      key,
      onClick: go,
      role: "button",
      tabIndex: 0,
      className: "hover-lift",
      onKeyDown: (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (go) go();
        }
      },
      style: {
        cursor: "pointer",
        position: "relative",
        overflow: "hidden",
        minWidth: 0,
        background: alert ? "linear-gradient(180deg, " + llqaAlpha(alert, "1a") + ", " + llqaAlpha(alert, "00") + " 70%), " + c.bgCard : c.bgCard,
        border: "1px solid " + (alert ? llqaAlpha(alert, "59") : c.border),
        boxShadow: c.shadow3d,
        borderRadius: 12,
        padding: "11px 13px 12px",
      },
    },
    alert ? React.createElement("div", { style: { position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: "0 3px 3px 0", background: alert } }) : null,
    React.createElement(
      "div",
      { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 } },
      // v69: a line icon (in the card's colour when it needs you) instead of the emoji
      React.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 6, color: c.textSec, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, minWidth: 0 } },
        React.createElement(llqaIcon(LLQA_EMOJI_ICON[String(icon).replace(/\uFE0F/g, "")] || "layout-grid"), { size: 13, color: alert || c.textSec, style: { flexShrink: 0 } }),
        title,
      ),
      React.createElement("div", { style: { color: c.textMuted, fontSize: 11 } }, "→"),
    ),
    React.createElement("div", { style: { color: alert || c.text, fontSize: 22, fontWeight: 800, marginTop: 3, letterSpacing: -0.2 } }, value),
    React.createElement("div", { style: { color: c.textSec, fontSize: 10.5, marginTop: 2, lineHeight: 1.4 } }, sub), // v69: readable on a coloured card
  );
const LLQADashCards = (props) => {
  const ctx = llqaCtx(props);
  if (!llqaCanManage()) return null;
  // v67.2: only cards for pages this person can open
  const sales = llqaCanOpen("sales");
  const tt = llqaCanOpen("timetable");
  const today = todayPK();
  const nowMin = llqaNowPkMin();
  const clsAll = llqaClassesOn(today, ctx.teachers, ctx.students, ctx.dailyProgress);
  const cls = clsAll.map((it) => llqaClassState(it, today, nowMin).k);
  const logged = cls.filter((k) => k === "logged" || k === "absent" || k === "excused").length;
  const missing = cls.filter((k) => k === "missing").length;
  const live = (ctx.students || []).filter((s) => s && s.status !== "quit");
  const infos = live.map((s) => llqaTrialInfo(s, { today, arPayments: ctx.arPayments }));
  const active = infos.filter((i) => i.active).length;
  const complete = infos.filter((i) => i.stage === "complete").length;
  const stalled = infos.filter((i) => i.stalled && i.stage !== "complete").length;
  const feeDue = live.filter((s) => s.fee === "overdue" || s.fee === "partial").length;
  const waiting = (ctx.waitlist || []).filter((w) => w && w.status === "waiting");
  const freeNow = llqaWaitingFree(waiting, ctx.teachers).length;
  const clock = llqaClockReport(ctx.students, ctx.teachers);
  const movedN = clock.filter((r) => r.rows.some((x) => x.kind === "moved")).length;
  const up = clock.filter((r) => r.rows.some((x) => x.kind === "upcoming"));
  const firstUp = up.length ? up.map((r) => r.next).filter(Boolean).sort((a, b) => a.date - b.date)[0] : null;
  // v66
  const pilot = llqaAutopilot({ today });
  const risky = llqaRiskList(live, ctx.dailyProgress, today);
  const highRisk = risky.filter((x) => x.r.level === "high").length;
  const cycles = live.map((s) => llqaFeeCycle(s, ctx.arPayments, today)).filter(Boolean);
  const feeOver = cycles.filter((x) => x.status === "overdue").length;
  const feeDueNow = cycles.filter((x) => x.status === "due" || x.status === "partial").length;
  const tomorrow = llqaAddDays(today, 1);
  const needCover = [today, tomorrow].reduce(
    (a, d) => a + (d === today ? clsAll : llqaClassesOn(d, ctx.teachers, ctx.students, ctx.dailyProgress)).filter(llqaNoCover).length, // v93: not the ones the teacher takes after all
    0,
  );
  const reqWaiting = llqaPendingRequests(ctx.parentRequests).length;
  const askWaiting = (ctx.parentRequests || []).filter((r) => r && r.type === "proposal" && r.status === "pending").length;
  const holNow = llqaHolidayOn(today) || llqaHolidayOn(tomorrow);
  const holNext = llqaCalendar().filter((d) => (d.to || d.from) >= today).sort((a, b) => String(a.from).localeCompare(String(b.from)))[0];
  const card = llqaDashCard; // v68: one card style for the whole Dashboard
  return React.createElement(
    "div",
    { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10, marginBottom: 16 } }, // v68: 5 per row on a laptop
    tt && card("today", "📋", "Today's classes", cls.length, logged + " logged · " + missing + " not logged", missing ? c.danger : null, () => llqaGo("timetable", "today")),
    sales && card("trials", "🧪", "Trials", active, complete + " fee due · " + stalled + " need follow-up", complete ? c.warn : stalled ? c.danger : null, () => llqaGo("sales", "pipeline")),
    sales && card("follow", "💬", "Follow-ups", complete + feeDue + stalled, complete + " trial fee · " + feeDue + " fee due · " + stalled + " quiet", complete + feeDue ? c.warn : null, () => llqaGo("sales", "contacts")),
    sales && card("wait", "⏳", "Waitlist", waiting.length, freeNow ? freeNow + " can be booked now" : "none free yet", freeNow ? c.success : null, () => llqaGo("sales", "waitlist")),
    sales &&
    card(
      "clock",
      "🕐",
      "Clock changes",
      movedN + up.length,
      (movedN ? movedN + " to fix now" : firstUp ? up.length + " before " + firstUp.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" }) : "nothing coming up") +
        ((ctx.automation || {}).clockAuto !== false ? " · auto ✓" : " · auto off"),
      movedN ? c.danger : null,
      () => llqaGo("sales", "clock"),
    ),
    // v66
    sales && card("pilot", "🤖", "Autopilot", pilot.length, pilot.length ? "follow-up messages due today" : "nothing due — all sent", pilot.length ? c.booked : null, () => llqaGo("sales", "autopilot")),
    sales && card("risk", "⚠", "At-risk students", highRisk, risky.length - highRisk + " more to watch", highRisk ? c.danger : null, () => llqaGo("sales", "autopilot")),
    sales && card("fees", "💰", "Fee cycle", feeOver, feeOver + " overdue · " + feeDueNow + " due now" + ((ctx.automation || {}).feeAuto !== false ? " · auto ✓" : " · auto off"), feeOver ? c.danger : feeDueNow ? c.warn : null, () => llqaGo("sales", "fees")),
    tt && card("cover", "🔁", "Leave cover", needCover, needCover ? "classes need a substitute (today/tomorrow)" : "no teacher away without cover", needCover ? c.danger : null, () => llqaGo("timetable", "leavecover")),
    sales && card("req", "📨", "Parent requests", reqWaiting, askWaiting + " proposal" + (askWaiting === 1 ? "" : "s") + " awaiting parent approval", reqWaiting ? c.warn : null, () => llqaGo("sales", "requests")),
    tt &&
    card(
      "hol",
      holNow && (holNow.kind || "holiday") === "ramadan" ? "🌙" : "🗓",
      "Holidays",
      holNow ? holNow.name || "Holiday" : holNext ? llqaDateLabel(holNext.from) : "—",
      holNow ? (llqaHolidayOn(today) ? "today" : "tomorrow") + " · " + ((holNow.kind || "holiday") === "holiday" ? "no classes" : "classes run") : holNext ? holNext.name || "next holiday" : "none planned — add Eid / Ramadan dates",
      holNow && (holNow.kind || "holiday") === "holiday" ? c.warn : null,
      () => llqaGo("timetable", "holidays"),
    ),
    ...llqaDashCards3Items(), // v68: the v67 cards sit in the same grid, same style
  );
};

/* ============================================================
   v66 — Part 4: holidays & Ramadan, teacher leave → cover,
   at-risk radar, follow-up autopilot, monthly fee cycle, teacher
   scorecards, parent requests & approvals. Logic only.
   ============================================================ */

/* ---------- fast lookups (rebuilt only when that list changes) ---------- */
const llqaMemo = (fn) => {
  const cache = new WeakMap();
  return (list) => {
    if (!Array.isArray(list)) return fn([]);
    let v = cache.get(list);
    // (also rebuilt if the same list grew or shrank in place)
    if (!v || v.n !== list.length) {
      v = { n: list.length, v: fn(list) };
      cache.set(list, v);
    }
    return v.v;
  };
};
// A result reused while every dependency is the very same value (lists are
// replaced, never changed in place, when data changes); kept per owner object.
const llqaCacheRoot = {};
const llqaCacheOwners = new WeakMap();
const llqaCachedFor = (owner, key, deps, fn) => {
  let m;
  if (owner && typeof owner === "object") {
    m = llqaCacheOwners.get(owner);
    if (!m) {
      m = new Map();
      llqaCacheOwners.set(owner, m);
    }
  } else {
    m = llqaCacheRoot.m || (llqaCacheRoot.m = new Map());
  }
  const hit = m.get(key);
  if (hit && hit.deps.length === deps.length && hit.deps.every((d, i) => d === deps[i])) return hit.v;
  const v = fn();
  m.delete(key);
  m.set(key, { deps, v });
  if (m.size > 80) m.delete(m.keys().next().value);
  return v;
};
// v100: each result names every list and setting it is made from (after the grace days were changed in Settings, the fee
// pages kept the old "overdue"; the salaries on the Payables page stood still while classes were logged)
const llqaCached = (key, deps, fn) => llqaCachedFor(null, key, deps, fn);
const llqaLen = (a) => (Array.isArray(a) ? a.length : -1);
// Today's Pakistan date, worked out at most every 15 seconds (it is asked
// for once per student and per class on busy screens).
const llqaTodayMemo = { at: 0, v: "" };
const llqaToday = () => {
  const n = Date.now();
  if (!llqaTodayMemo.v || Math.abs(n - llqaTodayMemo.at) > 15000) {
    llqaTodayMemo.v = todayPK();
    llqaTodayMemo.at = n;
  }
  return llqaTodayMemo.v;
};
// Class records per student (newest first), per "student|date" (the first of the day) and — v73 — per
// "student|date|time" (one record per class).
const llqaDpIndex = llqaMemo((dp) => {
  const byStu = new Map();
  const byKey = new Map();
  const bySlot = new Map();
  dp.forEach((p) => {
    if (!p || p.studentId == null) return;
    const k = String(p.studentId);
    if (!byStu.has(k)) byStu.set(k, []);
    byStu.get(k).push(p);
    const kk = k + "|" + p.date;
    if (!byKey.has(kk)) byKey.set(kk, p);
    const ks = kk + "|" + String(p.slot || "");
    if (!bySlot.has(ks) || llqaIsClsKey(p.id)) bySlot.set(ks, p);
  });
  byStu.forEach((a) => a.sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.slot || "").localeCompare(String(x.slot || ""))));
  return { byStu, byKey, bySlot };
});
const llqaDpOf = (dp, sid) => llqaDpIndex(dp).byStu.get(String(sid)) || [];
// Message log per student, and every message key already used.
const llqaLogIndex = llqaMemo((log) => {
  const byStu = new Map();
  const keys = new Set();
  log.forEach((m) => {
    if (!m) return;
    if (m.key) keys.add(m.key);
    if (m.studentId == null) return;
    const k = String(m.studentId);
    if (!byStu.has(k)) byStu.set(k, []);
    byStu.get(k).push(m);
  });
  return { byStu, keys };
});
// Payments per student.
const llqaPayIndex = llqaMemo((pays) => {
  const m = new Map();
  pays.forEach((p) => {
    if (!p || p.studentId == null || p.type === "other") return; // v77: other income never pays a fee
    const k = String(p.studentId);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(p);
  });
  return m;
});
const llqaLoadCache = new WeakMap();
const llqaLoadOf = (t) => {
  let v = llqaLoadCache.get(t);
  if (!v) {
    v = LLQABooking.countLoad(t);
    llqaLoadCache.set(t, v);
  }
  return v;
};
// Cloud lists loaded in this session, nothing waiting to send, online.
const llqaReadyFor = (names) => {
  try {
    if (typeof LLQACloud !== "undefined" && LLQACloud.ready && names.some((n) => !LLQACloud.ready(n))) return false;
    if (names.includes("dailyProgress") && typeof llqaClsReady === "function" && !llqaClsReady()) return false; // v73: the class records too
    const st = typeof LLQASync !== "undefined" && LLQASync.get ? LLQASync.get() : null;
    if (st && st.mode === "cloud" && (st.pending || st.sending)) return false;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  } catch (e) {
    return false;
  }
  return true;
};
const llqaRangeLabel = (from, to) =>
  !from ? "" : !to || to === from ? llqaDateLabel(from) : llqaDateLabel(from) + " – " + llqaDateLabel(to);
const llqaMonthAddMemo = new Map();
const llqaMonthAdd = (ym, n) => {
  const k = ym + "|" + n;
  let v = llqaMonthAddMemo.get(k);
  if (v === undefined) {
    if (llqaMonthAddMemo.size > 20000) llqaMonthAddMemo.clear();
    v = llqaMonthAddRaw(ym, n);
    llqaMonthAddMemo.set(k, v);
  }
  return v;
};
const llqaMonthAddRaw = (ym, n) => {
  const [y, m] = String(ym).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1, 12)).toISOString().slice(0, 7);
};
// v93: that many months after a day, on the same day of the month (the last day in a shorter month: 30 Nov + 3 = 28 Feb)
const llqaMonthsOn = (d, n) => {
  const ym = llqaMonthAdd(String(d).slice(0, 7), n);
  return ym + "-" + String(Math.min(llqaYmDays(ym), Number(String(d).slice(8, 10)) || 1)).padStart(2, "0");
};
const llqaMonthLabelMemo = new Map();
const llqaMonthLabel = (ym) => {
  let v = llqaMonthLabelMemo.get(ym);
  if (v === undefined) {
    if (llqaMonthLabelMemo.size > 5000) llqaMonthLabelMemo.clear();
    v = llqaMonthLabelRaw(ym);
    llqaMonthLabelMemo.set(ym, v);
  }
  return v;
};
const llqaMonthLabelRaw = (ym) => {
  try {
    const x = new Date(ym + "-15T12:00:00Z");
    return isNaN(x) ? (ym ? String(ym) : "—") : x.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  } catch (e) {
    return ym;
  }
};
// The Pakistan date of a saved time (times are saved in UTC).
// the day in Pakistan of a time stamp (v100: used for every "by … on …": in the night shift, midnight to 5 AM, the day before stood there)
const llqaAtDayMemo = new Map();
const llqaAtDay = (iso) => {
  if (!iso) return "";
  let v = llqaAtDayMemo.get(iso);
  if (v === undefined) {
    const d = new Date(iso);
    v = isNaN(d.getTime()) ? String(iso).slice(0, 10) : todayPK(d);
    if (llqaAtDayMemo.size > 20000) llqaAtDayMemo.clear();
    llqaAtDayMemo.set(iso, v);
  }
  return v;
};
const llqaUid = (p) => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Timetable cells store the family time as "0500 PM USA"; show "05:00 PM USA".
const llqaCellTime = (t) =>
  String(t == null ? "" : t).replace(/\b(\d{1,2})(\d{2})(\s*[AP]M)\b/i, (m, h, mm, ap) => String(h).padStart(2, "0") + ":" + mm + ap.toUpperCase());

/* ---------- holidays & Ramadan (settings/calendar) ---------- */
const LLQA_DAY_KINDS = [
  ["holiday", "Holiday — no classes"],
  ["ramadan", "Ramadan — classes run"],
  ["notice", "Notice only — classes run"],
];
const llqaCalendar = () => {
  const cal = LLQAApp.ctx.calendar || {};
  return (Array.isArray(cal.days) ? cal.days : []).filter((d) => d && d.from);
};
// kind "holiday" = no classes; "ramadan" / "notice" = classes run as usual
const llqaHolidayOn = (date, kind) =>
  llqaCalendar().find((d) => d.from <= date && (d.to || d.from) >= date && (!kind || (d.kind || "holiday") === kind)) || null;
const llqaNextHoliday = (today) =>
  llqaCalendar()
    .filter((d) => (d.kind || "holiday") === "holiday" && (d.to || d.from) >= today)
    .sort((a, b) => String(a.from).localeCompare(String(b.from)))[0] || null;
// How many closed (holiday) days fall between two dates, overlaps counted once.
const llqaClosedDays = (from, to) => {
  const parts = llqaCalendar()
    .filter((d) => (d.kind || "holiday") === "holiday")
    .map((d) => [d.from > from ? d.from : from, (d.to || d.from) < to ? d.to || d.from : to])
    .filter(([a, b]) => a <= b)
    .sort((x, y) => String(x[0]).localeCompare(String(y[0])));
  let n = 0;
  let end = "";
  parts.forEach(([a, b]) => {
    const start = end && a <= end ? llqaAddDays(end, 1) : a;
    if (start <= b) n += (llqaDays(start, b) || 0) + 1;
    if (!end || b > end) end = b;
  });
  return n;
};
const llqaDatesIn = (from, to, max) => {
  const out = [];
  for (let d = from; d <= (to || from) && out.length < (max || 62); d = llqaAddDays(d, 1)) out.push(d);
  return out;
};

/* ---------- teacher leave → cover ---------- */
// v99: a request that is refused, or that the teacher took back, is no leave
const llqaLvDead = (l) => ["rejected", "cancelled"].includes(String((l && l.status) || "pending"));
// A teacher's leave on a date (pending or approved; never rejected).
const llqaLeaveOn = (teacher, date) => {
  if (!teacher) return null;
  return (
    (LLQAApp.ctx.leaves || []).find(
      (l) =>
        l &&
        l.from &&
        ((l.teacherId != null && l.teacherId !== "" && String(l.teacherId) === String(teacher.id)) || (!!l.teacherName && l.teacherName === teacher.name)) &&
        l.from <= date &&
        (l.to || l.from) >= date &&
        !llqaLvDead(l),
    ) || null
  );
};
// v99: the leave a substitute was given for. A family's and a substitute's computer know it from their view ("syn_…"): it was
// never the same there, so the family read "the academy will confirm" and the substitute did not see the class at all
const llqaSameLeave = (l, id) => String(l.id).replace(/^syn_/, "") === String(id).replace(/^syn_/, "");
const llqaCoverKey = (date, teacherId, rowDay, slot, mk) => "c_" + date + "_" + teacherId + "_" + rowDay + "_" + String(slot).replace(":", "") + (mk ? "_" + mk : ""); // v98: a make-up has its own
const llqaCoverIndex = llqaMemo((covers) => new Map(covers.filter((x) => x && x.id).map((x) => [x.id, x])));
// v98: sid: the student of this class, mk: the make-up it is. A record is for one class: "class off" for one student turned the
// make-up off that another one had got in that free time, and stayed for the student who got the slot afterwards
const llqaCoverOn = (date, teacherId, rowDay, slot, sid, mk) => {
  const ix = llqaCoverIndex(LLQAApp.ctx.covers), has = (v) => v != null && v !== "";
  const own = mk ? ix.get(llqaCoverKey(date, teacherId, rowDay, slot, mk)) : null;
  if (own) return own;
  const rec = ix.get(llqaCoverKey(date, teacherId, rowDay, slot)) || null;
  return rec && has(rec.sid) && has(sid) && String(rec.sid) !== String(sid) ? null : rec;
};
// Teachers who can take one class on one date: free then in their Timetable
// (inside their shift), not teaching or covering another class at that time,
// not on leave, and suitable for the course. The substitute named on the leave
// form comes first, then the usual teacher's gender, then the lighter week.
const llqaCoverOptions = (it, date, dayItems) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const all = llqaTeachersOn(date); // v98: the Timetable of that date
  const orig = all.find((t) => String(t.id) === String(it.teacherId)) || { id: it.teacherId, name: it.teacher };
  const subs = llqaClassSubs(String(it.cell.sub || "").split(",").map((x) => x.trim()).filter(Boolean), orig); // v93: a Math teacher doesn't cover the English class of a student who learns both
  const ok = llqaDeptOk(it.cell.c === "Subject" ? "Subject" : "Quran", subs);
  const items = dayItems || llqaClassesOn(date, ctx.teachers || [], ctx.students, ctx.dailyProgress);
  const busy = new Set();
  items.forEach((x) => {
    if (x.slot !== it.slot || x.key === it.key) return;
    if (x.covered) busy.add(String(x.cover.coverId));
    else if (!x.off && !x.holiday) busy.add(String(x.teacherId));
  });
  const leave = it.tLeave || llqaLeaveOn(orig, date);
  const want = leave && leave.substitute ? String(leave.substitute).trim().toLowerCase() : "";
  return all
    .filter((t) => t && String(t.id) !== String(it.teacherId) && B.isActive(t) && ok(t) && !busy.has(String(t.id)) && !llqaLeaveOn(t, date))
    .filter((t) => B.slotInfo(t, it.rowDay, it.slot, undefined, it.pktDay || llqaWeekday(date), new Date(llqaDayStart(date) + llqaSlotMin(it.slot) * 60000)).state === "free")
    .map((t) => ({
      t,
      load: llqaLoadOf(t),
      pref: !!want && (String(t.name || "").trim().toLowerCase() === want || String(t.code || "").trim().toLowerCase() === want),
      same: !!orig.gender && t.gender === orig.gender,
    }))
    .sort((a, b) => b.pref - a.pref || b.same - a.same || a.load.booked - b.load.booked || String(a.t.name).localeCompare(String(b.t.name)));
};
const llqaCoverRecord = (it, date, patch) => {
  const u = LLQAApp.ctx.user || {};
  return {
    id: llqaCoverKey(date, it.teacherId, it.rowDay, it.slot, it.makeup && it.makeup.id),
    ...(it.makeup ? { makeupId: it.makeup.id } : {}),
    date,
    rowDay: it.rowDay,
    slot: it.slot,
    famTime: it.famTime || "",
    tz: it.tz || "",
    teacherId: it.teacherId,
    teacher: it.teacher,
    coverId: null,
    cover: "",
    cancelled: false,
    sid: it.cell && it.cell.sid != null && it.cell.sid !== "" ? it.cell.sid : it.stu ? it.stu.id : null,
    leaveId: it.tLeave && it.tLeave.id != null ? it.tLeave.id : null, // ignored if that leave is cancelled
    keep: false,
    student: (it.cell && it.cell.s) || "",
    course: (it.cell && it.cell.c) || "",
    by: typeof llqaByName === "function" ? llqaByName() : u.name || u.role || "", // v67.3
    at: new Date().toISOString(),
    auto: false,
    ...(patch || {}),
  };
};
// Saves cover decisions (a substitute, class off, or "needs cover" again).
const llqaSaveCovers = (recs) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setCovers !== "function" || !recs.length) return false;
  const ids = new Set(recs.map((r) => r.id));
  ctx.setCovers((prev) => [...(prev || []).filter((x) => !ids.has(x.id)), ...recs]);
  return true;
};
const llqaAssignCover = (it, date, t, auto) => {
  // v98: the list was made when the page was drawn: a class booked with this teacher since then
  if (!llqaCoverOptions(it, date).some((o) => String(o.t.id) === String(t.id))) {
    llqaToast({ kind: "info", ttl: 9000, text: "⛔ " + t.name + " is no longer free on " + llqaDateLabel(date) + " at " + LLQABooking.fmt12(it.slot) + " PKT. Choose another substitute." });
    return null;
  }
  return llqaSaveCovers([llqaCoverRecord(it, date, { coverId: t.id, cover: t.name, auto: !!auto })]) ? t.name : null;
};
const llqaClassOff = (it, date) => llqaSaveCovers([llqaCoverRecord(it, date, { cancelled: true })]);
// The usual teacher takes this class after all (e.g. a half-day leave).
const llqaKeepTeacher = (it, date) => !llqaBackTaken(it, date) && llqaSaveCovers([llqaCoverRecord(it, date, { keep: true })]);
// "Needs cover" again — kept as a record so automatic cover leaves it to you.
const llqaUncover = (it, date) => !(it.off && !it.tLeave && llqaBackTaken(it, date)) && llqaSaveCovers([llqaCoverRecord(it, date, { manual: true })]);
// v98: a class that was off comes back, or the teacher takes it after all: their time can belong to a make-up by now
const llqaBackTaken = (it, date) => {
  const ctx = LLQAApp.ctx || {}, tid = String(it.teacherId);
  const hit = llqaClassesOn(date, ctx.teachers || [], ctx.students, ctx.dailyProgress).find((x) => x.key !== it.key && x.slot === it.slot && llqaTaker(x) === tid);
  if (hit) llqaToast({ kind: "info", ttl: 12000, text: "⛔ " + (it.teacher || "This teacher") + " has " + llqaSingleName(hit) + " at that time now (" + llqaDateLabel(date) + " " + LLQABooking.fmt12(it.slot) + " PKT). Choose a substitute, or move that class first." });
  return !!hit;
};
// Every class on these dates whose teacher is on leave and that has no
// decision yet gets the best free teacher (one class per teacher per time).
const llqaPlanCovers = (dates, onlyApproved) => {
  const ctx = LLQAApp.ctx;
  const recs = [];
  const missing = [];
  (dates || []).forEach((date) => {
    if (llqaHolidayOn(date, "holiday")) return;
    const items = llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress);
    items.forEach((it) => {
      // v98: a substitute the CRM chose who has another class at that time by now: another one is chosen
      const twice = it.covered && it.cover.auto && !recs.some((r) => r.date === date && r.was === String(it.cover.coverId) && r.slot === it.slot) &&
        items.some((x) => x !== it && x.slot === it.slot && llqaTaker(x) === String(it.cover.coverId));
      if (!it.tLeave || (it.covered && !twice) || it.off || it.kept || it.onLeave || it.quit || it.entry) return;
      // automatic cover never changes a decision already made (unless its
      // substitute is now on leave too); "Cover all" covers every open class
      if (onlyApproved && it.cover && !it.subAway && !twice) return;
      if (onlyApproved && (String(it.tLeave.status) !== "approved" || it.tLeave.halfDay)) return;
      const taken = new Set(recs.filter((r) => r.date === date && r.slot === it.slot).map((r) => String(r.coverId)));
      const opt = llqaCoverOptions(it, date, items).find((o) => !taken.has(String(o.t.id)));
      if (opt) recs.push({ ...llqaCoverRecord(it, date, { coverId: opt.t.id, cover: opt.t.name, auto: !!onlyApproved }), ...(twice ? { was: String(it.cover.coverId) } : {}) });
      else if (!twice) missing.push({ date, it });
    });
  });
  return { recs: recs.map(({ was, ...r }) => r), missing };
};
const llqaCoverDates = (n) => {
  const t = todayPK();
  return llqaDatesIn(t, llqaAddDays(t, (n || 2) - 1));
};
const LLQA_COVER_NEEDS = ["teachers", "students", "leaves", "covers", "doc:settings/automation", "doc:settings/calendar"];
// Automatic cover (on unless turned off): approved leave, today and tomorrow.
const llqaCoverRunAuto = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage()) return null;
  if ((ctx.automation || {}).coverAuto === false) return null;
  if (!llqaReadyFor(LLQA_COVER_NEEDS)) return null;
  const res = llqaPlanCovers(llqaCoverDates(2), true);
  if (!res.recs.length) return null;
  llqaSaveCovers(res.recs);
  llqaToast({
    kind: "covers",
    key: "covers",
    covers: res.recs,
    text:
      "🔁 Teacher on leave: " + res.recs.length + " class" + (res.recs.length === 1 ? "" : "es") + " given to a substitute automatically" +
      (res.missing.length ? " · " + res.missing.length + " still need a teacher" : "") + ". Tell the substitutes and families?",
  });
  return res;
};
// v93: classes of today (still to come) and tomorrow whose teacher is on approved leave and that nobody takes: no teacher
// is free then, a half-day leave, a decision taken back, or automatic cover is off. The office was told only of the
// classes that did get a substitute
const llqaCoverLack = () => {
  const ctx = LLQAApp.ctx || {}, days = llqaCoverDates(2), now = llqaNowPkMin();
  const soon = new Set((ctx.automation || {}).coverAuto !== false ? llqaPlanCovers(days, true).recs.map((r) => r.id) : []);
  const out = [];
  days.forEach((date, i) =>
    llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((it) => {
      if (!llqaNoCover(it) || String(it.tLeave.status) !== "approved" || (!i && it.min < now)) return;
      const id = llqaCoverKey(date, it.teacherId, it.rowDay, it.slot, it.makeup && it.makeup.id);
      if (!soon.has(id)) out.push({ id, date, it });
    }),
  );
  return out;
};
const llqaCoverLackToast = (list) => ({
  kind: "leaveCover",
  key: "coverLack",
  text:
    "⚠ Teacher on leave, and nobody takes the class yet: " +
    list.slice(0, 4).map(({ date, it }) => llqaDateLabel(date) + " " + LLQABooking.fmt12(it.slot) + " " + ((it.stu && it.stu.name) || (it.cell && it.cell.s) || "") + " (" + (it.teacher || "") + ")").join("; ") +
    (list.length > 4 ? " and " + (list.length - 4) + " more" : "") + ". Choose a substitute, or turn the class off.",
});
// WhatsApp per substitute listing the classes they take.
const llqaCoverTeacherItems = (covers) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const by = new Map();
  (covers || []).filter((x) => x && x.coverId != null && x.coverId !== "").forEach((x) => {
    const k = String(x.coverId);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(x);
  });
  return [...by.entries()].map(([tid, list]) => {
    const t = (ctx.teachers || []).find((y) => String(y.id) === tid) || { name: list[0].cover };
    const lines = list
      .sort((a, b) => String(a.date + a.slot).localeCompare(String(b.date + b.slot)))
      .map((x) => "• " + llqaDateLabel(x.date) + " " + B.fmt12(x.slot) + " PKT — " + x.student + (x.course ? " (" + x.course + ")" : "") + ", for " + x.teacher);
    return {
      student: { name: t.name || "Teacher", parent: t.name || "", phone: t.phone || "", country: "Pakistan" },
      template: "coverTeacher",
      extra: { name: t.name || "", moves: lines.join("\n") },
    };
  });
};
const llqaCoverFamilyItems = (covers) =>
  (covers || [])
    .filter((x) => x && x.sid != null && (x.cancelled || (x.coverId != null && x.coverId !== "")))
    .map((x) => ({
      studentId: x.sid,
      template: x.cancelled ? "classOff" : "coverFamily",
      key: (x.cancelled ? "off:" : "cov:") + x.id,
      extra: {
        date: llqaDateLabel(x.date),
        cover: x.cover || "",
        teacherName: x.teacher || "",
        time: [x.famTime ? x.rowDay + " " + x.famTime : "", x.tz ? llqaZoneLabel(x.tz) + " time" : ""].filter(Boolean).join(" "),
      },
    }));
// A teacher's classes in a date range: their own, and the ones they cover
// for someone else (those need a new substitute if this teacher is away).
const llqaTeacherClasses = (t, from, to) => {
  const ctx = LLQAApp.ctx;
  let own = 0;
  let covering = 0;
  llqaDatesIn(from, to || from, 62).forEach((d) => {
    if (llqaHolidayOn(d, "holiday")) return;
    own += llqaClassesOn(d, [t], ctx.students, ctx.dailyProgress).filter((it) => !it.onLeave && !it.quit).length;
    covering += llqaClassesOn(d, ctx.teachers || [], ctx.students, ctx.dailyProgress).filter((it) => it.covered && String(it.cover.coverId) === String(t.id) && !it.onLeave && !it.quit).length; // v98: classes still there
  });
  return { own, covering, text: own + " class" + (own === 1 ? "" : "es") + (covering ? " + " + covering + " they cover for others" : "") };
};
// After a leave is approved: what it means for the Timetable.
const llqaLeaveApproved = (leave) => {
  if (!leave || !leave.from) return;
  const ctx = LLQAApp.ctx;
  const t = (ctx.teachers || []).find((x) => String(x.id) === String(leave.teacherId) || x.name === leave.teacherName);
  if (!t) return;
  const load = llqaTeacherClasses(t, leave.from, leave.to);
  const n = load.own + load.covering;
  llqaToast({
    kind: "leaveCover",
    key: "leave-" + leave.id,
    text:
      "✓ Leave approved for " + t.name + " (" + llqaRangeLabel(leave.from, leave.to) + "): " + load.text + " in that time." +
      (!n
        ? ""
        : leave.halfDay
          ? " Half-day leave: for each class choose a substitute or “Teacher takes it” in Leave Cover."
          : (ctx.automation || {}).coverAuto !== false
            ? " Today's and tomorrow's get a substitute automatically; plan the rest in Leave Cover."
            : " Choose substitutes in Leave Cover."),
  });
  if (n && !leave.halfDay) llqaCoverSoon(0);
};
// v102: the approval itself (or what else was changed just before) can still be on its way after these 2.5 seconds: the
// automatic substitute was left for the next look, up to 5 minutes later. It is tried again until the saves are through
const llqaCoverSoon = (n) =>
  setTimeout(() => (n < 60 && LLQAApp.ctx.user && !llqaReadyFor(LLQA_COVER_NEEDS) ? llqaCoverSoon(n + 1) : llqaCoverRunAuto()), n ? 1000 : 2500);

/* ---------- monthly fee cycle ---------- */
// v95: Settings → Fees & Pricing → Grace Period (it was always 5)
const llqaFeeGrace = () => {
  const v = parseInt((((LLQAApp.ctx || {}).appSettings) || {}).gracePeriod, 10);
  return v >= 0 && v <= 28 ? v : 5;
};
// A payment counts for the month it was recorded for (Fee Cycle saves it),
// otherwise for the month it was paid in.
const llqaPayMonth = (p) => String((p && (p.month || p.paidDate)) || "").slice(0, 7);
// A family that was with the academy before being added to the CRM: the
// registration date is more than 2 weeks before the day they were added
// (or marked so). No welcome / first-class messages, and fees start from the
// next due day after they were added — earlier months were settled outside.
const llqaExisting = (s) =>
  !!s &&
  (s.existing === true ||
    (s.existing !== false && !!s.addedAt && !!s.dor && (llqaDays(String(s.dor).slice(0, 10), String(s.addedAt).slice(0, 10)) || 0) > 14));
// Due day of the month: set by hand, else the day they started paying.
const llqaBillDay = (s) =>
  Math.min(28, Math.max(1, parseInt(s && s.billDay, 10) || parseInt(String((s && (s.billStart || s.convertedAt || s.dor)) || "").slice(8, 10), 10) || 1));
// First day of billing (never during the trial).
const llqaFeeStart = (s) => {
  if (!s) return "";
  const own = String(s.billStart || s.convertedAt || "").slice(0, 10);
  if (own) return own;
  const dor = String(s.dor || "").slice(0, 10);
  if (!llqaExisting(s)) return dor;
  const added = String(s.addedAt).slice(0, 10);
  const dd = String(llqaBillDay(s)).padStart(2, "0");
  const here = added.slice(0, 7) + "-" + dd;
  return here > added ? here : llqaMonthAdd(added.slice(0, 7), 1) + "-" + dd;
};
// v100: a new fee counts from the next bill. The months that were out when it changed keep the fee they had (an unpaid
// December took January's price, and a month paid before the CRM kept each payment's fee owed the difference):
// feeWas [{ to: "2026-12", amt: 40, by, at }] — the months up to `to` cost `amt`
const llqaFeeThen = (s) => {
  const l = (Array.isArray(s && s.feeWas) ? s.feeWas : []).filter((w) => w && /^\d{4}-\d{2}$/.test(String(w.to || "")) && Number(w.amt) > 0).sort((a, b) => (a.to < b.to ? -1 : 1));
  return (ym) => {
    const w = l.find((x) => ym <= x.to);
    return w ? Number(w.amt) : 0;
  };
};
// what to keep when the fee of a student changes: { feeWas, entry, open } or null (no bill is out yet; or the first bill is
// new and nothing was paid: a fee written wrongly is put right)
const llqaFeeKeep = (s) => {
  const ctx = LLQAApp.ctx || {}, today = todayPK();
  const cy = llqaFeeCycle(s, ctx.arPayments, today);
  if (!cy || !cy.current || !cy.months.length) return null;
  const paid = cy.months.some((m) => (m.pays || []).length);
  if (!paid && cy.start >= llqaAddDays(today, -14)) return null;
  const was = Array.isArray(s.feeWas) ? s.feeWas : [], to = cy.current.ym;
  const open = cy.months.filter((m) => m.left > 0).reverse().map((m) => ({ ym: m.ym, fee: Math.round((m.fee + (m.off || 0)) * 100) / 100 }));
  if (was.some((w) => w && w.to === to)) return { feeWas: was, entry: null, open, to };
  const entry = { to, amt: Number(s.fee_amount) || 0, by: llqaPayActor(), at: new Date().toISOString() };
  return { feeWas: [...was, entry].slice(-24), entry, open, to };
};
const llqaFeeKeptNotice = (stu, k, cur) => {
  if (!k || !k.open.length) return;
  const one = k.open.length === 1, same = k.open.every((m) => m.fee === k.open[0].fee);
  llqaToast({
    kind: "info",
    key: "feewas-" + stu.id,
    ttl: 60000,
    text: "💰 " + stu.name + "'s fee is " + stu.fee_amount + " " + cur + " from " + llqaMonthLabel(llqaMonthAdd(k.to, 1)) + ". " + k.open.map((m) => llqaMonthLabel(m.ym) + (same ? "" : " (" + m.fee + ")")).join(", ") + (one ? " is out already and stays" : " are out already and stay") + (same ? " at " + k.open[0].fee + " " + cur : " as they are") + ".",
    actions: k.entry ? [{ label: "Change " + (one ? "it" : "them") + " to " + stu.fee_amount + " too", run: () => llqaStuPatch(llqaFindStudent(stu.id) || stu, { feeWas: ((llqaFindStudent(stu.id) || {}).feeWas || []).filter((w) => w && w.at !== k.entry.at) }) }] : [],
  });
};
// One paying student's fee, month by month (newest first, up to 12 months):
// each month is due on the bill day; unpaid 5 days after = overdue; earlier
// unpaid months stay owed.
// v77: opt.until — a family who left: only the bills that fell due by then (their fees while with the academy)
const llqaFeeCycle = (s, pays, today, opt) => {
  const until = opt && opt.until ? String(opt.until).slice(0, 10) : "";
  const amt = Number(s && s.fee_amount) || 0;
  if (!s || amt <= 0 || llqaInTrial(s) || (s.status === "quit" && !until) || s.fee === "n/a") return null;
  const t = today || llqaToday();
  const start = llqaFeeStart(s) || t;
  const startM = start.slice(0, 7);
  const day = llqaBillDay(s);
  const cur = s.currency || "USD";
  const then = llqaFeeThen(s); // v100
  const mine = llqaPayIndex(pays).get(String(s.id)) || [];
  // v100: they left and came back: the bills of the time before (up to the day they left) stay, the months away are not billed
  const past = (Array.isArray(s.billPast) ? s.billPast : []).filter((p) => p && llqaIsDay(p.start) && llqaIsDay(p.to) && p.start <= p.to && p.start < start).sort((a, b) => b.start.localeCompare(a.start));
  const pastDue = (p, ym) => {
    const d = ym + "-" + String(Math.min(28, Math.max(1, parseInt(p.day, 10) || 1))).padStart(2, "0");
    return ym === p.start.slice(0, 7) && d < p.start ? p.start : d;
  };
  const firstM = past.reduce((m, p) => (p.start.slice(0, 7) < m ? p.start.slice(0, 7) : m), startM);
  const wasBilled = (ym) => ym >= startM || past.some((p) => ym >= p.start.slice(0, 7) && pastDue(p, ym) <= p.to);
  const dueOf = (ym) => {
    const d = ym + "-" + String(day).padStart(2, "0");
    return ym === startM && d < start ? start : d;
  };
  // the newest bill that is out (a bill is out a week before its due date)
  let curM = t.slice(0, 7);
  if (llqaAddDays(dueOf(curM), -7) > t) curM = llqaMonthAdd(curM, -1);
  if (until) while (curM >= startM && dueOf(curM) > until) curM = llqaMonthAdd(curM, -1); // v77
  const ahead = { amt, cur, day, start, status: "upcoming", months: [], owed: [], current: null, due: dueOf(startM), left: 0 };
  // the bills so far (the newest 12), oldest first
  const bills = [];
  for (let ym = curM, k = 0; ym >= startM && k < 12; ym = llqaMonthAdd(ym, -1), k++)
    bills.unshift({ ym, due: dueOf(ym), paid: 0, fee: 0, other: false, pays: [] });
  past.forEach((p) => {
    const last = p.to.slice(0, 7), first = p.start.slice(0, 7);
    for (let ym = last < startM ? last : llqaMonthAdd(startM, -1); ym >= first && bills.length < 12; ym = llqaMonthAdd(ym, -1))
      if (pastDue(p, ym) <= p.to && !(bills.length && ym >= bills[0].ym)) bills.unshift({ ym, due: pastDue(p, ym), paid: 0, fee: 0, other: false, pays: [] });
  });
  if (!bills.length) return ahead;
  // v66.2: which bill a payment pays.
  // - Saved for a month (Fee Cycle, enrolling): that month.
  // - Otherwise (Accounts Receivable, imports): the oldest bill still open that
  //   was out when it was paid — a fee paid a few days late, in the next
  //   calendar month, still pays the month it was for, and arrears are paid
  //   oldest first. Paid before any open bill was out = paid in advance.
  // Anything above a bill's fee carries on to the next open bill.
  // The fee of a bill is what it was when its first payment was recorded (a
  // later fee change doesn't reopen a month already paid), else today's fee.
  // v67: referral rewards come off that month's bill
  const offs = typeof llqaRewardOff === "function" ? llqaRewardOff(s.id) : null;
  const offOf = (ym) => (offs && offs.get(ym)) || 0;
  const feeOf = (b) => Math.max(0, Math.round(((b.fee || then(b.ym) || amt) - offOf(b.ym)) * 100) / 100);
  // v77: fees written off settle what is still unpaid on a month (a payment after all shrinks the write-off)
  const woMap = llqaWoOf(s);
  const woOf = (b) => Math.max(0, Math.min(woMap.get(b.ym) || 0, feeOf(b) - b.paid));
  const isFull = (b) => b.other || b.paid + woOf(b) >= feeOf(b) - 0.005;
  const put = (b, p, v) => {
    if (!b.fee) b.fee = then(b.ym) || Number(p.feeAmount) || 0;
    b.paid += v;
    if (!b.pays.includes(p)) b.pays.push(p);
  };
  const spend = (p, from, amount) => {
    if (p.currency && p.currency !== cur) {
      // another currency: can't compare amounts, so it pays that one bill
      bills[from].other = true;
      if (!bills[from].pays.includes(p)) bills[from].pays.push(p);
      return;
    }
    let left = amount != null ? amount : Number(p.amount) || 0;
    for (let i = from; i < bills.length && left > 0.005; i++) {
      const b = bills[i];
      if (isFull(b) && i !== from) continue;
      if (!b.fee) b.fee = then(b.ym) || (i === from ? Number(p.feeFor) : 0) || Number(p.feeAmount) || 0;
      const take = i === bills.length - 1 ? left : Math.min(left, Math.max(0, feeOf(b) - b.paid));
      if (take <= 0.005) continue;
      put(b, p, take);
      left -= take;
    }
    if (left > 0.005) put(bills[bills.length - 1], p, left); // paid ahead of the bills so far
  };
  const byDate = mine
    .slice()
    .sort((a, b) => String(a.paidDate || "").localeCompare(String(b.paidDate || "")) || String(a.id).localeCompare(String(b.id)));
  const firstOut = llqaAddDays(bills[0].due, -7);
  byDate.forEach((p) => {
    if (!p.month) return;
    const m0 = String(p.month).slice(0, 7), i = bills.findIndex((b) => b.ym === m0);
    if (i >= 0) return spend(p, i);
    // v100: paid ahead for a month they were away then: the next bill after it is paid with it
    const nx = m0 > bills[0].ym && !wasBilled(m0) ? bills.findIndex((b) => b.ym > m0) : -1;
    if (nx >= 0) return spend(p, nx);
    // v95: paid for several months at once (a year), and its first month is older than the 12 shown: the rest of it still
    // pays the months after (a family who paid a year ahead would have "owed" eleven months from the thirteenth on)
    if (m0 >= bills[0].ym || (p.currency && p.currency !== cur)) return;
    let left = Number(p.amount) || 0;
    for (let ym = m0; ym < bills[0].ym && left > 0.005; ym = llqaMonthAdd(ym, 1)) if (wasBilled(ym)) left -= Math.max(0, (then(ym) || (ym === m0 ? Number(p.feeFor) : 0) || Number(p.feeAmount) || amt) - offOf(ym));
    if (left > 0.005) spend(p, 0, left);
  });
  byDate.forEach((p) => {
    if (p.month) return;
    const d = String(p.paidDate || "").slice(0, 10);
    // paid before the oldest bill shown was out, while older bills exist: it paid one of those
    if (bills[0].ym > firstM && d && d < firstOut) return;
    const open = bills.map((b, i) => i).filter((i) => !isFull(bills[i]));
    if (!open.length) return spend(p, bills.length - 1);
    const out = open.filter((i) => !d || llqaAddDays(bills[i].due, -7) <= d);
    spend(p, out.length ? out[0] : open[0]);
  });
  const months = bills.reverse().map((b) => {
    const fee = feeOf(b);
    const over = llqaAddDays(b.due, llqaFeeGrace());
    const paid = Math.round(b.paid * 100) / 100;
    const wo = Math.round(woOf(b) * 100) / 100; // v77
    const full = b.other || paid + wo >= fee - 0.005;
    const state = full ? "paid" : t >= over ? "overdue" : paid > 0 ? "partial" : t < b.due ? "upcoming" : "due";
    return { ym: b.ym, due: b.due, over, paid, fee, off: offOf(b.ym), wo, left: full ? 0 : Math.round((fee - paid - wo) * 100) / 100, state, pays: b.pays };
  });
  const current = months[0];
  const owed = months.filter((m) => m.state === "overdue");
  if (curM < startM && !months.some((m) => m.left > 0)) return ahead; // v100: nothing open from before
  return {
    amt, cur, day, start, months, current, owed,
    status: owed.length ? "overdue" : current.state,
    due: current.due,
    left: Math.round(months.reduce((a, m) => a + m.left, 0) * 100) / 100,
  };
};
// The month a new payment should go to: the oldest one not fully paid.
const llqaFeeNextMonth = (cy) => {
  if (!cy || !cy.months.length) return (cy && cy.start ? cy.start : todayPK()).slice(0, 7);
  const open = cy.months.filter((m) => m.left > 0);
  return open.length ? open[open.length - 1].ym : llqaMonthAdd(cy.current.ym, 1);
};
// Fee Status that matches the cycle (paid = in good standing).
const llqaFeeTarget = (cy) => (!cy ? null : cy.status === "overdue" ? "overdue" : cy.status === "partial" ? "partial" : "paid");
const LLQA_FEE_AUTO_SET = ["paid", "overdue", "partial"];
// Automatic Fee Status (on unless turned off). A status someone changed by hand
// after the automation set it is left alone for the rest of that month.
const llqaFeeRunAuto = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage()) return null;
  if ((ctx.automation || {}).feeAuto === false) return null;
  if (!llqaReadyFor(["students", "arPayments", "doc:settings/automation"])) return null;
  const today = todayPK();
  const changes = [];
  (ctx.students || []).forEach((s) => {
    if (!s || !LLQA_FEE_AUTO_SET.includes(s.fee)) return;
    const cy = llqaFeeCycle(s, ctx.arPayments, today);
    const want = llqaFeeTarget(cy);
    if (!want || want === s.fee) return;
    const m = cy && cy.current ? cy.current.ym : today.slice(0, 7);
    const lock = s.feeAuto;
    if (lock && lock.v !== s.fee && lock.m === m) return;
    changes.push({ s, to: want, m });
  });
  if (!changes.length) return null;
  const at = new Date().toISOString();
  const byId = new Map(changes.map((x) => [String(x.s.id), x]));
  const upd = (x) => {
    const ch = byId.get(String(x.id));
    return ch ? { ...x, fee: ch.to, feeAuto: { v: ch.to, m: ch.m, at } } : x;
  };
  ctx.setStudents((prev) => (prev || []).map(upd));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster(changes.map((x) => upd(x.s)));
  const n = (k) => changes.filter((x) => x.to === k).length;
  if (!llqaSetOn("notifyFeeOverdue")) return changes; // v95: Settings → Notifications → Fee Overdue Alert
  llqaToast({
    kind: "fees",
    key: "fees",
    text:
      "💰 Fee Status updated from the fee cycle: " +
      [n("overdue") && n("overdue") + " overdue", n("partial") && n("partial") + " partly paid", n("paid") && n("paid") + " back to paid"].filter(Boolean).join(", ") +
      " (" + changes.slice(0, 4).map((x) => x.s.name).join(", ") + (changes.length > 4 ? "…" : "") + ").",
  });
  return changes;
};
const llqaRecordPayment = (s, f) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setArPayments !== "function" || !s) return null;
  const rec = {
    id: f.id || llqaNewNum(),
    studentId: s.id,
    studentName: s.name || "",
    parent: s.parent || "",
    course: s.course || "",
    amount: Math.round((Number(f.amount) || 0) * 100) / 100,
    currency: f.currency || s.currency || "USD",
    paidDate: f.paidDate || todayPK(),
    month: f.month || String(f.paidDate || todayPK()).slice(0, 7),
    gateway: f.gateway || "Bank Transfer",
    receipt: f.receipt || "",
    type: "regular",
    notes: f.notes || "",
    source: "fee-cycle",
    ...(f.twinOk ? { twinOk: true } : {}),
    feeAmount: Number(s.fee_amount) || 0, // the monthly fee when this was paid
    ...(llqaFeeThen(s)(String(f.month || f.paidDate || todayPK()).slice(0, 7)) ? { feeFor: llqaFeeThen(s)(String(f.month || f.paidDate || todayPK()).slice(0, 7)) } : {}), // v100: and of its month, when that one was another
    ...llqaPayStamp(f.currency || s.currency || "USD", f.paidDate || todayPK(), f.pkrReceived), // v77: receipt, who, when, rate
  };
  ctx.setArPayments((prev) => ((prev || []).some((p) => p && String(p.id) === String(rec.id)) ? prev : [...(prev || []), rec]));
  // Fee Status follows straight away (the automatic check would do it later)
  const after = llqaFeeCycle(s, [...(ctx.arPayments || []), rec]);
  const want = llqaFeeTarget(after);
  if (want && want !== s.fee && LLQA_FEE_AUTO_SET.includes(s.fee) && (ctx.automation || {}).feeAuto !== false) {
    const fields = { fee: want, feeAuto: { v: want, m: after && after.current ? after.current.ym : rec.month, at: new Date().toISOString() } };
    ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  }
  return rec;
};

/* ---------- at-risk radar ---------- */
const llqaRisk = (s, dp, today) => {
  if (!s || s.status === "quit" || s.status === "leave") return null;
  if (llqaClsLoading(dp)) return null; // v73: not before this computer's class records have come from the cloud
  const t = today || llqaToday();
  const mine = llqaDpOf(dp, s.id).filter((p) => p.date <= t);
  const reasons = [];
  let score = 0;
  const last4 = mine.slice(0, 4);
  const abs = last4.filter((p) => /^absent/i.test(String(p.attended || ""))).length;
  if (abs >= 2) {
    score += 40;
    reasons.push(abs + " absent in the last " + last4.length + " classes");
  }
  const booked = LLQABooking.scheduleOf(s).length > 0;
  const lastDay = mine[0] ? mine[0].date : s.lastDate || "";
  if (booked && lastDay) {
    let gap = llqaDays(lastDay, t) || 0;
    // closed days (holidays) in between don't count as silence
    if (gap >= 10) gap -= llqaClosedDays(llqaAddDays(lastDay, 1), t);
    if (gap >= 10) {
      score += 35;
      reasons.push("no class logged for " + gap + " days");
    }
  }
  // v73: the last 30 days, from the class records (was a running total kept on the student)
  const m30 = llqaAttCount(mine.filter((p) => p.date > llqaAddDays(t, -30)));
  const total = m30.classes;
  const att = m30.pct == null ? NaN : m30.pct;
  if (total >= 5 && !isNaN(att) && att < 70) {
    score += 25;
    reasons.push("attendance " + att + "% in 30 days");
  }
  const info = llqaTrialInfo(s, { today: t });
  if (info.stalled) {
    score += 30;
    reasons.push("trial not moving (" + info.done + "/" + info.target + ")");
  }
  if (s.fee === "overdue") {
    score += 20;
    reasons.push("fee overdue");
  }
  if (!score) return null;
  const level = score >= 50 ? "high" : score >= 25 ? "medium" : "low";
  const action =
    abs >= 2 || reasons.some((r) => /no class/.test(r))
      ? "Message the family; offer another time or teacher"
      : info.stalled
        ? "Follow up on the trial"
        : s.fee === "overdue"
          ? "Send a fee reminder"
          : "Check in with the family";
  return { score, level, reasons, action, abs, lastDay };
};
const llqaRiskList = (students, dp, today) => {
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  return llqaCachedFor(students, "risk", [dp, t, ctx.calendar, ctx.arPayments, llqaLen(students), llqaLen(dp), llqaLen(ctx.arPayments)], () =>
    (students || [])
      .map((s) => ({ s, r: llqaRisk(s, dp, t) }))
      .filter((x) => x.r)
      .sort((a, b) => b.r.score - a.r.score || String(a.s.name).localeCompare(String(b.s.name))),
  );
};

/* ---------- follow-up autopilot: every message due today ---------- */
const llqaMonthStats = (s, dp, today) => {
  const since = llqaAddDays(today, -30);
  const mine = llqaDpOf(dp, s.id).filter((p) => p.date > since && p.date <= today);
  const n = llqaAttCount(mine); // v73: an excused class is not held against the student
  return { classes: mine.length, present: n.attended, pct: n.pct };
};
// Each item has a key; once a message with that key is in the log (sent or
// marked done) it never comes back. One message per family at a time, most
// urgent first.
const llqaAutopilot = (opt) => {
  const o = opt || {};
  const c0 = { ...LLQAApp.ctx, ...o };
  const t = o.today || todayPK();
  if (Object.keys(o).some((k) => k !== "today")) return llqaAutopilotRaw(o);
  return llqaCached(
    "pilot",
    [c0.students, c0.dailyProgress, c0.messageLog, c0.arPayments, c0.covers, c0.calendar, c0.rewards, c0.automation, c0.appSettings, c0.teachers, c0.leaves, c0.makeups, t, llqaLen(c0.students), llqaLen(c0.dailyProgress), llqaLen(c0.messageLog), llqaLen(c0.arPayments), llqaLen(c0.covers), llqaLen(c0.rewards)],
    () => llqaAutopilotRaw(o),
  );
};
const llqaAutopilotRaw = (opt) => {
  const ctx = { ...LLQAApp.ctx, ...(opt || {}) };
  const today = ctx.today || todayPK();
  const logx = llqaLogIndex(ctx.messageLog);
  const dp = ctx.dailyProgress || [];
  const out = [];
  const add = (s, template, key, reason, extra, prio) => {
    if (!logx.keys.has(key)) out.push({ studentId: s.id, student: s, template, key, reason, extra: extra || null, prio: prio == null ? 5 : prio });
  };
  const last = (sid, tpl) => llqaLastMsg(ctx.messageLog, sid, tpl);
  const byId = new Map((ctx.students || []).map((s) => [String(s.id), s]));
  // substitute / class off: today and tomorrow
  (ctx.covers || []).forEach((x) => {
    if (!x || x.sid == null || x.date < today || x.date > llqaAddDays(today, 1)) return;
    const s = byId.get(String(x.sid));
    if (!s || s.status === "quit") return;
    const it = llqaCoverFamilyItems([x])[0];
    if (it) add(s, it.template, it.key, (x.cancelled ? "Class off " : x.cover + " teaches ") + llqaDateLabel(x.date) + " (" + x.teacher + " on leave)", it.extra, 0);
  });
  const soon = llqaCalendar().filter((d) => d.from > today && d.from <= llqaAddDays(today, 3) && (d.kind || "holiday") !== "notice");
  (ctx.students || []).forEach((s) => {
    if (!s || s.status === "quit") return;
    const away = s.status === "leave";
    const info = llqaTrialInfo(s, { today, arPayments: ctx.arPayments });
    const booked = LLQABooking.scheduleOf(s).length > 0;
    const mine = llqaDpOf(dp, s.id);
    const old = llqaExisting(s);
    // welcome only for a new family (added in the last 2 weeks, at most one class so far);
    // a family that was with the academy before the CRM gets the Parent Portal intro instead
    const isNew = !old && ((s.dor && llqaDays(s.dor, today) != null && llqaDays(s.dor, today) <= 14) || Math.max(mine.filter((p) => llqaIsAtt(p.attended)).length, parseInt(s.attended, 10) || 0) <= 1); // v73: the class records (and the count kept on the student, for classes older than the months loaded)
    if (!away && isNew && !last(s.id, "welcome")) add(s, "welcome", "welcome:" + s.id, "New family — class times and Parent ID", null, 1);
    if (!away && old && !last(s.id, "portalIntro") && !last(s.id, "welcome"))
      add(s, "portalIntro", "intro:" + s.id, "Family from before the CRM — Parent Portal and Parent ID", null, 4);
    const first = mine.length ? mine[mine.length - 1] : null;
    if (!away && !old && first && first.date <= today && llqaDays(first.date, today) <= 7 && !last(s.id, "firstClass"))
      add(s, "firstClass", "first:" + s.id, "First class on " + llqaDateLabel(first.date) + " — ask how it went", null, 3);
    if (info.stage === "complete") {
      add(s, "trialComplete", "trialdone:" + s.id, "Trial classes done (" + info.done + "/" + info.target + ") — fee message", null, 1);
      const sent = last(s.id, "trialComplete");
      if (sent && llqaDays(llqaAtDay(sent.at), today) >= 2)
        add(s, "feeDue", "trialfee2:" + s.id, "Fee message sent " + llqaAgo(sent.at) + ", not enrolled yet", null, 2);
    }
    // v73.1: leave over — classes start again
    if (!away && booked && s.lvBackAt && s.lvBackAt <= today && llqaDays(s.lvBackAt, today) <= 2)
      add(s, "classReminder", "lvback:" + s.id + ":" + s.lvBackAt, "Back from leave — classes start again", null, 2);
    // v74: a week after a move to another teacher, ask the family how it is going
    if (!away && booked) {
      const sh = llqaShiftFb(s, today);
      if (sh) add(s, "shiftFeedback", "shfb:" + sh.id, "With " + sh.toT + " since " + llqaDateLabel(sh.date) + " — ask how it is going", { teacher: sh.toT }, 3);
    }
    if (!away)
      mine
        .filter((p) => /^absent/i.test(String(p.attended || "")) && p.date <= today && llqaDays(p.date, today) <= 2)
        .forEach((p) => add(s, "missedClass", "miss:" + s.id + ":" + p.date, "Absent on " + llqaDateLabel(p.date), { date: llqaDateLabel(p.date) }, 2));
    // v67: step-by-step reminders — each stage once, by days since the oldest unpaid bill fell due
    const cy = llqaFeeCycle(s, ctx.arPayments, today);
    const fs = cy && cy.current ? llqaFeeStage(s, cy, today) : null;
    // v77: an admin stopped the reminders, or the family gave a date (they wait; on the day, one reminder)
    const chase = cy ? llqaChaseNow(s, today) : null;
    if (chase && chase.promiseDue && !s.feeHold && cy.months.some((m) => m.left > 0 && m.due <= today))
      add(s, "feePromise", chase.key, "Promised to pay by " + llqaDateLabel(chase.promise.date) + ": " + llqaOwedText(cy), { fee: llqaOwedText(cy), promise: llqaDateLabel(chase.promise.date) }, 1);
    if (fs && !s.feeHold && !(chase && chase.hold)) {
      add(s, fs.tpl, fs.key,
        fs.name + " (" + (fs.days ? fs.days + " day" + (fs.days === 1 ? "" : "s") + " since " : "due ") + llqaDateLabel(fs.oldest.due) + "): " + fs.owed + " " + cy.cur,
        { fee: llqaFeeText(fs, cy), deadline: llqaDateLabel(llqaAddDays(today, 3)), stage: fs.n }, fs.n >= 2 ? 1 : 2);
    }
    if (booked && !away)
      soon.forEach((d) =>
        add(s, (d.kind || "holiday") === "ramadan" ? "ramadanNotice" : "holidayNotice", "hol:" + d.id + ":" + s.id,
          (d.name || "Holiday") + " from " + llqaDateLabel(d.from),
          { holiday: d.name || "the holiday", holidayDates: llqaRangeLabel(d.from, d.to), resume: llqaDateLabel(llqaAddDays(d.to || d.from, 1)) }, 2),
      );
    const enrolled = s.convertedAt || (!llqaInTrial(s) && s.fee !== "trial" ? s.dor : "");
    const lastRep = last(s.id, "monthlyReport");
    if (!away && !llqaInTrial(s) && enrolled && llqaDays(enrolled, today) >= 30 && (!lastRep || llqaDays(llqaAtDay(lastRep.at), today) >= 30)) {
      const st = llqaMonthStats(s, dp, today);
      if (st.classes > 0)
        add(s, "monthlyReport", "report:" + s.id + ":" + today.slice(0, 7), "Monthly report (" + llqaMany(st.classes, "class") + ", " + (st.pct == null ? "—" : st.pct + "% attended") + ")", null, 4);
    }
    const risk = llqaRisk(s, dp, today);
    const lastCheck = last(s.id, "checkIn");
    if (risk && risk.level === "high" && (!lastCheck || llqaDays(llqaAtDay(lastCheck.at), today) >= 7))
      add(s, "checkIn", "risk:" + s.id + ":" + today, "At risk: " + risk.reasons.join(", "), null, 1);
  });
  // v67: win-back for families who left, thank-yous for referral rewards
  if (typeof llqaPilotMore === "function") llqaPilotMore(ctx, today, add, last);
  out.sort((a, b) => a.prio - b.prio || String(a.student.name).localeCompare(String(b.student.name)));
  // one message per family a day: brothers and sisters share a number
  const seen = new Set();
  return out.filter((x) => {
    const k = llqaPhone(x.student.phone, x.student.country) || "s" + x.studentId;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
// Marks an item handled without sending from here (sent another way).
const llqaPilotDone = (it, how) =>
  llqaLogMsg({ channel: how || "manual", studentId: it.studentId, name: (it.student && it.student.name) || "", template: it.template, key: it.key, text: "" });

/* ---------- teacher scorecards ---------- */
const llqaMonthDates = (month, today) =>
  llqaDatesIn(month + "-01", month < today.slice(0, 7) ? llqaAddDays(llqaMonthAdd(month, 1) + "-01", -1) : today, 31);
const llqaScorecards = (month, opt) => {
  const o = opt || {};
  const c0 = { ...LLQAApp.ctx, ...o };
  const t = o.today || todayPK();
  if (Object.keys(o).some((k) => k !== "today")) return llqaScorecardsRaw(month, o);
  return llqaCached(
    "score:" + month,
    [c0.teachers, c0.students, c0.dailyProgress, c0.leaves, c0.covers, c0.calendar, c0.makeups, t, Math.floor(llqaNowPkMin() / 10), llqaLen(c0.students), llqaLen(c0.dailyProgress), llqaLen(c0.covers)],
    () => llqaScorecardsRaw(month, o),
  );
};
const llqaScorecardsRaw = (month, opt) => {
  const ctx = { ...LLQAApp.ctx, ...(opt || {}) };
  const today = ctx.today || todayPK();
  const rows = new Map();
  const row = (name) => {
    if (!rows.has(name))
      rows.set(name, { name, scheduled: 0, logged: 0, onTime: 0, present: 0, absent: 0, covered: 0, trials: 0, converted: 0, lostTrials: 0, lost: 0, students: 0, leaveDays: 0, trialIds: [], wonIds: [], lostIds: [] });
    return rows.get(name);
  };
  const tByName = new Map();
  (ctx.teachers || []).filter((t) => LLQABooking.isActive(t)).forEach((t) => {
    row(t.name);
    tByName.set(t.name, t);
  });
  const leaveDays = new Set();
  const nowMin = ctx.nowMin != null ? ctx.nowMin : llqaNowPkMin();
  if (month <= today.slice(0, 7))
    llqaMonthDates(month, today).forEach((date) => {
      if (llqaHolidayOn(date, "holiday")) return;
      llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((it) => {
        if (it.onLeave || it.quit || it.off) return;
        // today: only classes that should be over (40 minutes after the start)
        if (date === today && !it.entry && it.min + 40 > nowMin) return;
        if (it.tLeave && !it.covered) {
          leaveDays.add(it.teacher + "|" + date);
          return;
        }
        const r = row(it.by);
        r.scheduled++;
        if (it.covered) r.covered++;
        if (it.entry) {
          r.logged++;
          const at = llqaAtDay(it.entry.createdAt || it.entry.updatedAt || it.entry.timestamp || "");
          const late = at ? llqaDays(date, at) : null;
          // saved the same day or the next (night classes); older records have no time
          if (late == null || late <= 1) r.onTime++;
          if (/^(present|late)/i.test(String(it.entry.attended || ""))) r.present++;
          else if (/^absent/i.test(String(it.entry.attended || ""))) r.absent++;
        }
      });
    });
  leaveDays.forEach((k) => {
    const name = k.slice(0, k.lastIndexOf("|"));
    if (rows.has(name)) rows.get(name).leaveDays++;
  });
  (ctx.students || []).forEach((s) => {
    // v93: a subject student counts for each of their teachers (the page's totals count the student once, by the ids)
    llqaTeachersOf(s).forEach((name) => {
      const r = rows.get(name);
      if (!r) return;
      const id = String(s.id);
      if (s.status !== "quit") r.students++;
      if (String(s.convertedAt || "").slice(0, 7) === month && s.trialOutcome === "converted") {
        r.trials++;
        r.converted++;
        r.trialIds.push(id);
        r.wonIds.push(id);
      } else if (s.status === "quit" && String(s.qDate || "").slice(0, 7) === month && s.trialOutcome === "quit") {
        r.trials++;
        r.lostTrials++;
        r.trialIds.push(id);
      }
      if (s.status === "quit" && String(s.qDate || "").slice(0, 7) === month) {
        r.lost++;
        r.lostIds.push(id);
      }
    });
  });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  return [...rows.values()]
    .map((r) => {
      const loggedPct = pct(r.logged, r.scheduled);
      const onTimePct = pct(r.onTime, r.logged);
      const attPct = pct(r.present, r.present + r.absent);
      const convPct = pct(r.converted, r.trials);
      const parts = [[loggedPct, 40], [onTimePct, 20], [attPct, 20], [convPct, 20]].filter((p) => p[0] != null);
      const w = parts.reduce((a, p) => a + p[1], 0);
      const score = w && r.scheduled ? Math.round(parts.reduce((a, p) => a + p[0] * p[1], 0) / w) : null;
      const t = tByName.get(r.name) || {};
      return { ...r, teamLead: t.teamLead || "", code: t.code || "", loggedPct, onTimePct, attPct, convPct, score };
    })
    .sort((a, b) => (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) || b.scheduled - a.scheduled || String(a.name).localeCompare(String(b.name)));
};

/* ---------- parent requests & approvals ---------- */
const LLQA_REQ_KINDS = { leave: "Leave", time: "Change class time", message: "Message", proposal: "Approval asked", payment: "Payment sent" }; // v80: payment
const LLQA_REQ_SOURCES = { portal: "Parent Portal", whatsapp: "WhatsApp", call: "Phone call", dialer: "Dialer", academy: "Academy" };
const llqaApprovalLink = (s, reqId) => {
  const base = llqaPortalLink(LLQAApp.ctx.messaging);
  if (!s || !s.parentId) return base;
  return base + (base.includes("?") ? "&" : "?") + "parent=" + encodeURIComponent(s.parentId) + (reqId ? "&req=" + encodeURIComponent(reqId) : "");
};
// An approval link opens the Parent Portal for that family (…?parent=P-XXXX).
const llqaLinkParent = () => {
  try {
    return String(new URLSearchParams(window.location.search).get("parent") || "").trim().toUpperCase();
  } catch (e) {
    return "";
  }
};
const llqaLinkRequest = () => {
  try {
    return String(new URLSearchParams(window.location.search).get("req") || "");
  } catch (e) {
    return "";
  }
};
const llqaReqText = (r) => {
  const B = LLQABooking;
  if (!r) return "";
  if (r.type === "leave") return "Leave " + llqaRangeLabel(r.from, r.to) + (r.text ? " — " + r.text : "");
  if (r.type === "payment") return "Paid " + r.amount + " " + (r.currency || "") + " on " + llqaDateLabel(r.paidDate) + (r.gateway ? " · " + r.gateway : "") + (r.reference ? " · ref " + r.reference : "") + (r.proof ? " · proof " + r.proof : "") + (r.text ? " — " + r.text : ""); // v80
  if (r.type === "time") return "Class time → " + [r.wantDay, r.wantTime ? B.timeLabel(r.wantTime) : ""].filter(Boolean).join(" ") + (r.text ? " — " + r.text : "");
  return r.text || "";
};
const llqaAddRequest = (s, data) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setParentRequests !== "function" || !s) return null;
  const u = ctx.user || {};
  const rec = {
    id: llqaUid("r"),
    studentId: s.id,
    student: s.name || "",
    parentId: s.parentId || "",
    parent: s.parent || "",
    status: "pending",
    source: u.role === "parent" ? "portal" : "academy",
    createdAt: new Date().toISOString(),
    createdBy: u.role === "parent" ? "parent" : u.name || u.role || "",
    ...data,
  };
  ctx.setParentRequests((prev) => [...(prev || []), rec]);
  return rec;
};
// v93: a family's answer to an offer. The cloud lets a family write on a request only while it waits (its status is the
// office's), so since v81 their Approve or Decline was refused: their screen said done, the office never heard. The answer
// is written beside the status now, every screen reads it as the answer, and an office computer closes the request with it.
const llqaReqNow = (r) =>
  r && r.type === "proposal" && r.status === "pending" && (r.answer === "approved" || r.answer === "declined") ? { ...r, status: r.answer, decidedBy: "parent", decidedAt: r.answeredAt || "", fresh: true } : r;
const llqaReqsNow = llqaMemo((list) => (list.some((r) => llqaReqNow(r) !== r) ? list.map(llqaReqNow) : list));
const llqaReqsClose = () =>
  LLQAApp.ctx.setParentRequests((prev) =>
    (prev || []).map((r) => {
      const n = llqaReqNow(r);
      if (n === r) return r;
      const { fresh, ...rest } = n;
      return rest;
    }),
  );
const llqaDecide = (id, patch) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setParentRequests !== "function") return;
  const u = ctx.user || {};
  if (u.role === "parent") {
    ctx.setParentRequests((prev) => (prev || []).map((r) => (r.id === id ? { ...r, answer: patch.status, reply: patch.reply || "", answeredAt: new Date().toISOString() } : r)));
    return;
  }
  ctx.setParentRequests((prev) =>
    (prev || []).map((r) =>
      r.id === id ? { ...r, ...patch, decidedAt: new Date().toISOString(), decidedBy: u.name || u.role || "" } : r,
    ),
  );
};
// v99: the classes of a student between two of the family's days (their Wednesday evening is Thursday morning in Pakistan):
// [{ famDate, famTime, date, slot }]; without a last day: the first week of it
const llqaLeaveClasses = (s, from, to) => {
  const ctx = LLQAApp.ctx || {};
  if (!s || !llqaIsDay(from) || (to && (!llqaIsDay(to) || to < from))) return [];
  const end = to || llqaAddDays(from, 6), out = [];
  llqaDatesIn(llqaAddDays(from, -1), llqaAddDays(end, 1), 100).forEach((d) =>
    llqaClassesOn(d, ctx.teachers || [], ctx.students || [], ctx.dailyProgress).forEach((it) => {
      if (!it.stu || String(it.stu.id) !== String(s.id) || it.quit) return;
      const fam = it.makeup && it.makeup.famDate ? it.makeup.famDate : llqaFamDate(d, it.rowDay);
      if (fam >= from && fam <= end) out.push({ famDate: fam, famTime: it.famTime, date: d, slot: it.slot, min: it.min });
    }),
  );
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.min - b.min);
};
const llqaLeaveClsText = (s, from, to, fam) => {
  const l = llqaLeaveClasses(s, from, to);
  if (!llqaIsDay(from)) return "";
  if (!l.length) return (to ? "No class falls in these days." : "No class in the first week.") + (fam ? "" : " The days are the family's own.");
  const one = (x) => llqaDateLabel(x.famDate) + (x.famTime ? " " + x.famTime : "") + (fam || !x.famTime ? "" : " (" + (x.date === x.famDate ? "" : llqaDateLabel(x.date) + " ") + LLQABooking.fmt12(x.slot) + " in Pakistan)");
  return (to ? llqaMany(l.length, "class") + " off: " : "Off until they are back, first: ") + l.slice(0, 4).map(one).join(", ") + (l.length > 4 ? " and " + (l.length - 4) + " more" : "") + ".";
};
// Approving a leave request puts the student on leave for those dates (the
// same fields the Students page uses).
const llqaApproveLeave = (r, reply) => {
  const ctx = LLQAApp.ctx;
  const s = llqaFindStudent(r.studentId);
  if (!s) return false;
  // a leave that starts later is scheduled: the student stays active until the first day
  const later = r.from > llqaFamToday(s); // v99: the family's days
  const lv = { from: r.from, to: r.to || r.from, type: "Parent request", reason: r.text || "Parent request" };
  ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...llqaLvPut(x, lv) } : x))); // v100: next to a leave they have already
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...llqaLvPut(s, lv) }]);
  llqaLeaveOther(s, { lvType: lv.type, lvFrom: lv.from, lvTo: lv.to, lvReason: lv.reason, lvPlanned: later, ...(later ? {} : { status: "leave" }) }); // v93: the child's other course
  llqaDecide(r.id, { status: "approved", reply: reply || "" });
  return true;
};
// Scheduled leave starts on its first day (admin side, once the students have loaded).
const llqaLeaveStartRun = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage() || !llqaReadyFor(["students"])) return null;
  const now = Date.now(), day = new Map(); // v99: today where each family lives
  const today = (x) => day.get(String(x.id)) || day.set(String(x.id), llqaFamToday(x, now)).get(String(x.id));
  const due = (ctx.students || []).filter((s) => s && s.lvPlanned && s.lvFrom && s.status !== "quit" && s.lvFrom <= today(s));
  if (!due.length) return null;
  const upd = (x) => {
    if (!x || !x.lvPlanned || !x.lvFrom || x.status === "quit" || x.lvFrom > today(x)) return x;
    // already over (nobody opened the CRM during it): just clear the plan
    return x.lvTo && x.lvTo < today(x) ? { ...x, lvPlanned: false } : { ...x, status: "leave", lvPlanned: false };
  };
  ctx.setStudents((prev) => (prev || []).map(upd));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster(due.map(upd));
  const started = due.filter((x) => !(x.lvTo && x.lvTo < today(x)));
  if (started.length)
    llqaToast({ kind: "info", ttl: 12000, text: "🏖 Leave starts today for " + started.map((x) => x.name + " (to " + llqaDateLabel(x.lvTo || x.lvFrom) + ")").join(", ") + "." });
  return due;
};
// Requests that need the academy (proposals wait for the parent instead).
const llqaPendingRequests = (list) => (list || []).filter((r) => r && r.status === "pending" && r.type !== "proposal");

/* ---------- v66.2: the Timetable's grid tools keep each student's record right ---------- */
// The student a booked cell belongs to (by id when the booking has one, else name + parent; v93: at = where it stands,
// {teacher, day, slot}, tells two students of one name apart).
const llqaCellStudent = (cell, at) => LLQABooking.ownerOf(cell, at);
// A student's saved classes (only the ones with a day and a time).
const llqaRowsOf = (s) =>
  Array.isArray(s.schedule) && s.schedule.length
    ? s.schedule.filter((r) => r && r.day && r.time).map((r) => ({ ...r, teacher: r.teacher || s.teacher }))
    : LLQABooking.scheduleOf(s).filter((r) => r.day && r.time);
// The record fields that follow from a list of classes.
const llqaClassFields = (rows) => ({
  schedule: rows.map((r) => ({ day: r.day, time: r.time, teacher: r.teacher, pktDay: r.pktDay || "", pktSlot: r.pktSlot || "" })),
  time: rows.map((r) => r.day + "|" + r.time).join(", "),
  teacher: rows.length ? rows[0].teacher : "Unassigned",
  hoursPerWeek: rows.length ? String(rows.length * 0.5) : "",
});
// The record after one class (teacher + Timetable day + slot) is taken off:
// { fields, row }, or null when that cell isn't one of the student's saved
// classes. (A Timetable row is the family's day; before / after a clock
// change the same class can sit on either slot.)
const llqaWithoutClass = (s, teacherName, rowDay, slot) => {
  const B = LLQABooking;
  const tz = B.timezoneFor(s.country, s.state) || s.tz || "";
  if (!tz) return null;
  const rows = llqaRowsOf(s);
  const i = rows.findIndex((r) => r.teacher === teacherName && r.day === rowDay && B.pktOptions(r.day, r.time, tz).some((o) => o.slot === slot));
  if (i < 0) return null;
  return { fields: llqaClassFields(rows.filter((r, j) => j !== i)), row: rows[i] };
};
const llqaSaveClasses = (s, fields, teachers, text) => {
  const ctx = LLQAApp.ctx;
  if (teachers) ctx.setTeachers(llqaOnto(ctx.teachers, teachers)); // v98
  ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  if (text) llqaToast({ kind: "moved", key: "moved-" + s.id, student: { ...s, ...fields }, studentId: s.id, text });
};
const llqaWeekText = (n) => (n ? n + " class" + (n === 1 ? "" : "es") + " a week" : "no classes left");
// Mark as Free on a student's class: only that class leaves their record.
const llqaClassFreed = (cell, teacherName, rowDay, slot) => {
  const s = llqaCellStudent(cell, { teacher: teacherName, day: rowDay, slot });
  if (!s) return null;
  const w = llqaWithoutClass(s, teacherName, rowDay, slot);
  if (!w) return null;
  const n = w.fields.schedule.length;
  llqaSaveClasses(s, w.fields, null,
    "✓ " + s.name + "'s " + rowDay + " " + LLQABooking.timeLabel(w.row.time) + " class is removed — " + llqaWeekText(n) + (n ? " now" : "") + ". Tell the family?");
  return w.fields;
};
// Plan one more class for a student at a Timetable cell, on a teachers list.
// → { teachers, rows, it } or { error }
const llqaPlanClassAt = (teachers, s, rows, teacher, rowDay, slot) => {
  const B = LLQABooking;
  const tz = B.timezoneFor(s.country, s.state) || s.tz || "";
  if (!tz) return { error: "No time zone for " + s.name + " — set their State / Province first." };
  const fam = B.pktDayOf(rowDay, slot, tz).famTime;
  const time = String(fam || "").replace(":", "");
  if (!time) return { error: "Can't work out " + s.name + "'s time for that slot." };
  const isQ = s.course !== "Subject";
  const master = isQ && rows.length ? rows[0].teacher : "";
  if (isQ && master && master !== teacher.name)
    return {
      error:
        s.name + "'s Quran classes are with " + master + ". A Quran student keeps one teacher, so this class can't go to " + teacher.name +
        ".\n\nTo move all of their classes to " + teacher.name + ", use “Change classes”.",
    };
  if (rows.some((r) => r.day === rowDay && r.time === time)) return { error: s.name + " already has a class on " + rowDay + " at " + B.timeLabel(time) + "." };
  const why = rows.some((r) => r.teacher === teacher.name) ? "" : llqaTeacherMisfit(teacher, s.course, s.specificSubject); // v93
  if (why) return { error: teacher.name + " " + why + " — " + s.name + (isQ ? "'s course is " + s.course + "." : " learns " + (llqaSubjects(s) || "a subject") + ".") };
  const pl = B.plan({ rows: [{ day: rowDay, time, teacher: teacher.name }], country: s.country, state: s.state, teachers, isQuran: isQ, master: isQ ? teacher.name : "", own: s });
  if (pl.problems.length) return { error: pl.problems.join("\n") };
  const it = pl.items[0];
  if (!it || String(it.teacherId) !== String(teacher.id) || it.rowDay !== rowDay || it.slot !== slot)
    return { error: "That cell doesn't match " + s.name + "'s time zone — use “Change classes”." };
  const res = B.book(teachers, [it], { ...s, sub: isQ ? "" : llqaSubjects(s) || "Subject" });
  if (!res.ok) return { error: res.problems.join("\n") };
  return { teachers: res.teachers, it, rows: [...rows, { day: it.day, time: it.time, teacher: it.teacher, pktDay: it.pktDay, pktSlot: it.slot }] };
};
// The CRM teacher record behind a Timetable teacher.
const llqaAppTeacher = (tt) => {
  const id = tt && (tt._appId != null ? tt._appId : tt._overlayAppId);
  return id == null ? null : (LLQAApp.ctx.teachers || []).find((t) => String(t.id) === String(id)) || null;
};
// Paste / drag a student's class onto a cell: book it for the student.
// Returns an error message, or "" when done.
const llqaPasteClass = (s, clip, tt, rowDay, slot, existing) => {
  if (existing && typeof existing === "object" && existing.s) {
    if (LLQABooking.sameStudent(existing, s)) return "";
    return "That slot already has " + existing.s + "'s class. Free it first (Mark as Free), or paste on a free slot.";
  }
  const at = llqaAppTeacher(tt);
  if (!at) return (tt && tt.name ? tt.name : "This teacher") + " isn't saved as a teacher in the CRM yet (HR → Teachers), so a student's class can't be booked here.";
  const p = llqaPlanClassAt(LLQAApp.ctx.teachers || [], s, llqaRowsOf(s), at, rowDay, slot);
  if (p.error) return p.error;
  const next = llqaMeetsOk([p.it], s, LLQABooking.timezoneFor(s.country, s.state) || s.tz); // v98
  if (!next) return "";
  let teachers = p.teachers;
  // keep the class's notes / flags
  if (Array.isArray(clip.f) && clip.f.length)
    teachers = teachers.map((t) => {
      if (String(t.id) !== String(at.id)) return t;
      const sch = { ...t._ttSchedule, [rowDay]: { ...(t._ttSchedule[rowDay] || {}) } };
      sch[rowDay][slot] = { ...sch[rowDay][slot], f: clip.f.slice() };
      return { ...t, _ttSchedule: sch };
    });
  const f = llqaClassFields(p.rows);
  llqaSaveClasses(s, f, teachers.filter((t) => String(t.id) === String(at.id)),
    "✓ " + s.name + " now also has " + rowDay + " " + LLQABooking.timeLabel(p.it.time) + " with " + at.name + " — " + llqaWeekText(f.schedule.length) + ". Tell the family?");
  next();
  return "";
};
// Copy Monday → Tue–Fri: only free slots are filled. A student's Monday class
// is booked for that student on the other days (their record follows); other
// Monday entries are copied as they are. Classes already booked stay.
// Returns false (cancelled) / null (not a CRM teacher) / a summary.
const llqaCopyMonday = (tt) => {
  const B = LLQABooking;
  const ctx = LLQAApp.ctx;
  const at = llqaAppTeacher(tt);
  if (!at) return null;
  const mon = (tt.schedule && tt.schedule.Mon) || {};
  const days = ["Tue", "Wed", "Thu", "Fri"];
  const isBooked = (v) => !!(v && typeof v === "object" && v.s);
  const isFree = (v) => v === undefined || v === null || v === "" || v === "F";
  const plan = [];
  let kept = 0;
  Object.keys(mon).forEach((slot) => {
    const v = mon[slot];
    if (isFree(v)) return;
    days.forEach((d) => {
      const cur = tt.schedule[d] ? tt.schedule[d][slot] : undefined;
      if (isBooked(cur)) {
        if (!(isBooked(v) && cur.s === v.s && String(cur.l || "") === String(v.l || ""))) kept++;
        return;
      }
      if (!isFree(cur) && !isBooked(v)) return; // same kind of mark already there
      if (!isFree(cur)) {
        kept++;
        return;
      }
      plan.push({ d, slot, v });
    });
  });
  const kids = new Map();
  plan.forEach((x) => {
    const s = isBooked(x.v) ? llqaCellStudent(x.v, { teacher: at.name, day: "Mon", slot: x.slot }) : null;
    if (s) {
      if (!kids.has(String(s.id))) kids.set(String(s.id), { s, cells: [] });
      kids.get(String(s.id)).cells.push(x);
    }
  });
  const plain = plan.filter((x) => !(isBooked(x.v) && llqaCellStudent(x.v)));
  const nAdd = [...kids.values()].reduce((a, k) => a + k.cells.length, 0);
  if (!plan.length) {
    alert("Nothing to copy: every Tue–Fri slot that Monday uses is already the same or booked." + (kept ? "\n\n" + kept + " booked slot(s) were left as they are." : ""));
    return false;
  }
  if (
    !confirm(
      "Copy Monday to Tue–Fri for " + at.name + "?\n\n" +
        "• Only free slots are filled — classes already booked on Tue–Fri stay as they are" + (kept ? " (" + kept + " slot" + (kept === 1 ? "" : "s") + ")" : "") + ".\n" +
        (kids.size
          ? "• " + kids.size + " student" + (kids.size === 1 ? "" : "s") + " get" + (kids.size === 1 ? "s" : "") + " " + nAdd + " more class" + (nAdd === 1 ? "" : "es") + " (" +
            [...kids.values()].map((k) => k.s.name + " +" + k.cells.length).join(", ") + "); their class lists are updated.\n"
          : "") +
        (plain.length ? "• " + plain.length + " other entr" + (plain.length === 1 ? "y is" : "ies are") + " copied as they are.\n" : "") +
        // v98
        llqaMeetsLines([...kids.values()].flatMap(({ s, cells }) => {
          const tz = B.timezoneFor(s.country, s.state) || s.tz;
          return tz ? cells.map((x) => ({ t: at, day: x.d, time: String(B.pktDayOf(x.d, x.slot, tz).famTime || "").replace(":", ""), tz, stu: s })) : [];
        })),
    )
  )
    return false;
  let teachers = ctx.teachers || [];
  const done = [];
  const skipped = [];
  kids.forEach(({ s, cells }) => {
    let rows = llqaRowsOf(s);
    let added = 0;
    cells.forEach((x) => {
      const p = llqaPlanClassAt(teachers, s, rows, at, x.d, x.slot);
      if (p.error) {
        skipped.push(s.name + " " + x.d + ": " + p.error.split("\n")[0]);
        return;
      }
      teachers = p.teachers;
      rows = p.rows;
      added++;
    });
    if (added) done.push({ s, fields: llqaClassFields(rows), added });
  });
  if (plain.length)
    teachers = teachers.map((t) => {
      if (String(t.id) !== String(at.id)) return t;
      const sch = JSON.parse(JSON.stringify(t._ttSchedule || tt.schedule || {}));
      plain.forEach((x) => {
        if (!sch[x.d]) sch[x.d] = {};
        if (!isFree(sch[x.d][x.slot])) return;
        const v = isBooked(x.v) ? { ...x.v } : x.v;
        // v98: a name-only class at the same real time as one in the row of another day
        const tz = isBooked(v) ? B.cellTz(v) : null;
        if (tz && B.clashOf({ ...t, _ttSchedule: sch }, x.d, x.slot, B.pktDayOf(x.d, x.slot, tz).pktDay)) return skipped.push(v.s + " " + x.d + ": " + B.fmt12(x.slot) + " PKT is another student's time");
        if (isBooked(v)) {
          delete v.sid; // not a current student: a plain copy, not linked to anyone
          delete v.day;
        }
        sch[x.d][x.slot] = v;
      });
      return { ...t, _ttSchedule: sch };
    });
  const mine = teachers.filter((t) => String(t.id) === String(at.id));
  if (done.length) done.forEach((x, i) => llqaSaveClasses(x.s, x.fields, i === 0 ? mine : null, ""));
  else ctx.setTeachers(llqaOnto(ctx.teachers, mine)); // v98
  const nDone = done.reduce((a, x) => a + x.added, 0);
  llqaToast({
    kind: done.length === 1 ? "moved" : "info",
    key: "copymon-" + at.id,
    ttl: 15000,
    ...(done.length === 1 ? { student: { ...done[0].s, ...done[0].fields }, studentId: done[0].s.id } : {}),
    text:
      "✓ Monday copied to Tue–Fri for " + at.name + ": " +
      [nDone && nDone + " class" + (nDone === 1 ? "" : "es") + " booked for " + done.map((x) => x.s.name).join(", "), plain.length && plain.length + " other entr" + (plain.length === 1 ? "y" : "ies") + " copied", kept && kept + " booked slot" + (kept === 1 ? "" : "s") + " kept"]
        .filter(Boolean)
        .join(", ") + "." +
      (skipped.length ? " Not booked: " + skipped.join("; ") + "." : "") +
      (done.length > 1 ? " Tell the families their new times (Contacts & Messages)." : ""),
  });
  return { booked: nDone, students: done.length, plain: plain.length, kept, skipped };
};

/* ---------- v66.2: teachers added in the CRM count everywhere the Timetable does ---------- */
// One shift's teachers exactly as the Timetable grid lists them: the built-in
// list (with saved changes) and every teacher added in the CRM for that shift.
// (Export and Smart Finder read only the built-in list, which is empty.)
const llqaShiftTeachers = (sh, all) => { // v100: all: the teachers of subjects too (the grid is Quran's; Subjects has its own)
  const sd = TT_DATA[sh];
  if (!sd) return [];
  const app = LLQAApp.ctx.teachers || [];
  const base = sd.teachers || [];
  const codes = new Set(base.map((t) => t.code));
  const days = llqaShiftDays(sh);
  const empty = () => {
    const o = {};
    days.forEach((d) => {
      o[d] = {};
      sd.slots.forEach((s) => {
        o[d][s] = "F";
      });
    });
    return o;
  };
  const over = {};
  app.forEach((at) => {
    if (at && at._ttSchedule && at.code) over[at.code] = at;
  });
  return [
    ...base.map((bt) => {
      const ov = over[bt.code];
      if (!ov) return bt;
      const sch = JSON.parse(JSON.stringify(bt.schedule || {}));
      Object.keys(ov._ttSchedule).forEach((d) => {
        sch[d] = { ...(sch[d] || {}), ...ov._ttSchedule[d] };
      });
      return { ...bt, schedule: sch };
    }),
    ...app
      .filter(
        (t) =>
          t && !codes.has(t.code) &&
          (LLQABooking.isActive(t) || llqaTeacherBooked(t).length > 0) && // v93: who left is listed only while classes are booked with them
          (all || !t.department || t.department === "Quran" || t.department === "Both") &&
          (llqaHasShift(t, sh) || (!t.shift && sh === "Night")),
      )
      .map((t, i) => ({ sno: base.length + i + 1, name: t.name, code: t.code || "", location: t.location || "IBA", lead: t.teamLead || t.lead || "", schedule: t._ttSchedule || empty(), _left: !LLQABooking.isActive(t), subs: (t.department === "Subject" || t.department === "Both") && Array.isArray(t.subjects) ? t.subjects.join(", ") : "" })),
  ];
};

/* ============================================================
   v66 — Part 5: screens. Timetable: Leave Cover, Holidays,
   Scorecards. Sales: Autopilot (+ at-risk radar), Fee Cycle,
   Requests. Parent Portal: Requests & approvals.
   ============================================================ */
const LLQA_GATEWAYS = ["Bank Transfer", "Credit/Debit Card", "PayPal", "Stripe", "Wise", "Zelle", "Cash", "Western Union", "Other"];
const llqaTh = (t) =>
  React.createElement("th", { key: t, style: { textAlign: "left", padding: "8px 10px", color: c.textSec, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4, borderBottom: "1px solid " + c.border, whiteSpace: "nowrap" } }, t);
const llqaTd = (kids, k, st) =>
  React.createElement("td", { key: k, style: { padding: "8px 10px", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), fontSize: 12, color: c.text, verticalAlign: "middle", ...(st || {}) } }, kids);
const llqaTable = (heads, rows) =>
  React.createElement(
    "div",
    { style: { overflowX: "auto" } },
    React.createElement(
      "table",
      { style: { width: "100%", borderCollapse: "collapse" } },
      React.createElement("thead", null, React.createElement("tr", null, heads.map(llqaTh))),
      React.createElement("tbody", null, rows),
    ),
  );
const llqaSmall = (text, col, key) => React.createElement("div", { key, style: { color: col || c.textMuted, fontSize: 10, marginTop: 2 } }, llqaIconize(text, { size: 11, keep: true, gap: 4 }));
const llqaSelectStyle = { padding: "5px 8px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 7, color: c.text, fontSize: 11 };
const llqaSel = (value, onChange, options, opt) =>
  React.createElement(
    LLQASelect, // v70: the CRM's own list
    { key: (opt && opt.key) || "sel", value, onChange: (e) => onChange(e.target.value), onClick: (e) => e.stopPropagation(), title: (opt && opt.title) || "", disabled: !!(opt && opt.disabled), style: { ...llqaSelectStyle, ...((opt && opt.style) || {}) } },
    options.map((o) => (Array.isArray(o) ? React.createElement("option", { key: o[0], value: o[0] }, o[1]) : React.createElement("option", { key: o, value: o }, o))),
  );
// On/off card for one automation (saved in settings/automation; on by default).
const llqaAutoSwitch = (key, title, onText, offText) => {
  const ctx = LLQAApp.ctx;
  const on = (ctx.automation || {})[key] !== false;
  const manage = llqaCanManage();
  return llqaCard(
    React.createElement(
      "div",
      { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" } },
      React.createElement(
        "div",
        { style: { flex: "1 1 400px" } },
        React.createElement("div", { style: { color: c.text, fontSize: 14, fontWeight: 700 } }, llqaLabel("🤖 " + title + " — " + (on ? "ON" : "OFF"))),
        React.createElement("div", { style: { color: c.textSec, fontSize: 11, marginTop: 3, lineHeight: 1.5 } }, on ? onText : offText),
      ),
      manage
        ? llqaMini(on ? "Turn off" : "Turn on", () => {
            if (typeof ctx.setAutomation === "function") ctx.setAutomation((prev) => ({ ...(prev || {}), [key]: !on }));
          }, { big: true, tone: "success", solid: !on, key: "sw" })
        : null,
    ),
    { border: on ? llqaAlpha(c.success, "66") : c.border, key: "sw-" + key },
  );
};

/* ---------- record a fee payment ---------- */
// v77: one window to record a fee payment — from Sales, Accounts Receivable, the Finance page, a family's recovery —
// for a family with the academy or one who left owing. The month is the oldest one still owed; a receipt number is
// given; the same payment twice is caught; a foreign payment keeps the rate of its day (or the PKR that reached you).
const LLQAPaymentModal = ({ studentId, month, prefill, reqId, onClose }) => { // v80: a family's "I've paid" fills it in
  const ctx = LLQAApp.ctx;
  const [sid, setSid] = useState(studentId != null && studentId !== "" ? String(studentId) : "");
  const s = (sid && llqaFindStudent(sid)) || null;
  const gone = !!s && s.status === "quit";
  const cy = !s ? null : gone ? llqaFeeGone(s) : llqaFeeCycle(s, ctx.arPayments);
  const months = cy ? cy.months.slice().reverse() : [];
  const firstOf = () => {
    if (month) return month;
    if (!cy) return todayPK().slice(0, 7);
    const open = months.filter((m) => m.left > 0);
    if (open.length) return open[0].ym;
    const wo = months.filter((m) => m.wo > 0);
    if (wo.length) return wo[0].ym; // written off, paid after all
    return gone && months.length ? months[months.length - 1].ym : llqaFeeNextMonth(cy);
  };
  const blank = (m0) => {
    const info = cy ? cy.months.find((m) => m.ym === m0) : null;
    const amt = cy ? cy.amt : Number(s && s.fee_amount) || 0;
    return { amount: String(info ? info.left || info.wo || amt : amt || ""), currency: (cy && cy.cur) || (s && s.currency) || "USD", month: m0, paidDate: todayPK(), gateway: "Bank Transfer", receipt: "", pkrReceived: "", notes: "", tell: true };
  };
  const [f, setF] = useState(() => ({ ...blank(firstOf()), ...(prefill || {}) }));
  const [dupeOk, setDupeOk] = useState(false);
  const pickFamily = (v) => {
    setSid(v);
    const x = v ? llqaFindStudent(v) : null;
    const c2 = !x ? null : x.status === "quit" ? llqaFeeGone(x) : llqaFeeCycle(x, ctx.arPayments);
    const ms = c2 ? c2.months.slice().reverse() : [];
    const open = ms.filter((m) => m.left > 0);
    const m0 = open.length ? open[0].ym : c2 ? llqaFeeNextMonth(c2) : todayPK().slice(0, 7);
    const info = c2 ? c2.months.find((m) => m.ym === m0) : null;
    const amt = c2 ? c2.amt : Number(x && x.fee_amount) || 0;
    setF({ ...f, amount: String(info ? info.left || amt : amt || ""), currency: (c2 && c2.cur) || (x && x.currency) || "USD", month: m0 });
    setDupeOk(false);
  };
  const opts = [];
  const seen = new Set();
  const addM = (ym) => {
    if (!ym || seen.has(ym)) return;
    seen.add(ym);
    const m = cy ? cy.months.find((x) => x.ym === ym) : null;
    opts.push({ value: ym, label: llqaMonthLabel(ym) + (m ? (m.left > 0 ? " — " + m.left + " " + (cy.cur || "") + " left" : m.wo > 0 ? " — written off" : " — paid") : "") });
  };
  months.forEach((m) => addM(m.ym));
  addM(f.month);
  if (!gone) {
    const base = cy && cy.current ? cy.current.ym : todayPK().slice(0, 7);
    addM(llqaMonthAdd(base, 1));
    addM(llqaMonthAdd(base, 2));
  }
  // families with the academy, then families who left owing
  const fams = studentId != null && studentId !== ""
    ? []
    : [
        ...(ctx.students || []).filter((x) => x && x.status !== "quit").sort((a, b) => String(a.name).localeCompare(String(b.name))).map((x) => ({ value: String(x.id), label: llqaStuName(x) + (x.parent ? " — " + x.parent : "") + (x.code ? " (" + x.code + ")" : "") })),
        ...(ctx.students || []).filter((x) => x && x.status === "quit" && llqaFeeLeft(x)).sort((a, b) => String(a.name).localeCompare(String(b.name))).map((x) => ({ value: String(x.id), label: llqaStuName(x) + (x.parent ? " — " + x.parent : "") + " (left, owes " + llqaOwedText(llqaFeeLeft(x)) + ")" })),
      ];
  const digits = s ? llqaPhone(s.phone, s.country) : "";
  const foreign = llqaCurOf(f.currency) !== "PKR";
  // v71: the hint shows what the amount is at your rate
  const rx = llqaToPKR(Number(f.amount) || 0, f.currency, llqaRates(ctx.appSettings));
  const rateHint = rx.how === "rate" ? "at your rate: " + llqaPKR(rx.pkr) : "no " + llqaCurOf(f.currency) + " rate set";
  const dupe = s && Number(f.amount) > 0 ? llqaPayDupe(f, s.id) : null;
  // v95: a year paid at once costs 11 months, the 12th is free (Settings → Fees & Pricing → Annual Payment Discount)
  const year = cy && !gone && cy.amt > 0 && llqaSetOn("annualDiscount") && typeof ctx.setRewards === "function" ? { sum: Math.round(cy.amt * 1100) / 100, to: llqaMonthLabel(llqaMonthAdd(f.month, 11)) } : null;
  const save = () => {
    const miss = llqaNeed([[!s, "Family", "Choose the family."], [!(Number(f.amount) > 0), "Amount received", "Enter the amount received."]]);
    if (miss) return llqaSay(miss);
    if (dupe && !dupeOk) {
      setDupeOk(true);
      return;
    }
    // v100: a family's “I've paid” stands on every office computer: two people who confirmed it in the same seconds recorded
    // the money twice. It is one payment now (its number comes from the request), and one answered meanwhile is said
    const q = reqId ? (LLQAApp.ctx.parentRequests || []).find((r) => r && r.id === reqId) : null;
    if (q && (q.status || "pending") !== "pending") {
      alert("This was answered already" + (q.decidedBy ? " by " + q.decidedBy : "") + " (" + q.status + "). Nothing was saved.");
      return;
    }
    const { _year, id: _id, ...pay } = f;
    if (reqId) pay.id = "rq-" + reqId;
    if (dupe) pay.twinOk = true; // v101: "Save anyway"
    const yr = !!year && _year && Number(f.amount) === year.sum && f.currency === cy.cur; // v95
    const rec = llqaRecordPayment(s, yr ? { ...pay, notes: [pay.notes, "A whole year: 12 months for 11"].filter(Boolean).join(" · ") } : pay);
    if (rec && yr) ctx.setRewards((prev) => [...(prev || []), { id: "yr-" + rec.id, kind: "year", referrerId: s.id, referrer: s.name || "", amount: cy.amt, currency: cy.cur, month: llqaMonthAdd(rec.month, 11), status: "applied", at: new Date().toISOString(), by: llqaPayActor() }]);
    if (rec && reqId) llqaDecide(reqId, { status: "approved", reply: "Payment confirmed" + (rec.receiptNo ? " — receipt " + rec.receiptNo : ""), receiptNo: rec.receiptNo || "", payId: rec.id }); // v80
    if (!rec) {
      alert("Payments can't be saved from here.");
      return;
    }
    onClose();
    const amountTxt = rec.amount + " " + rec.currency + (rec.receiptNo ? " (receipt " + rec.receiptNo + ")" : "");
    if (f.tell && digits) llqaOpen("message", { studentId: s.id, template: "feeReceipt", extra: { amount: amountTxt, month: llqaMonthLabel(rec.month) } });
    else
      llqaToast({
        kind: "info",
        ttl: 9000,
        text: "✓ Payment recorded: " + rec.amount + " " + rec.currency + " for " + llqaMonthLabel(rec.month) + " (" + s.name + ")" + (rec.receiptNo ? " — receipt " + rec.receiptNo : "") + ".",
        actions: digits ? [{ label: "Send receipt", run: () => llqaOpen("message", { studentId: s.id, template: "feeReceipt", extra: { amount: amountTxt, month: llqaMonthLabel(rec.month) } }) }] : [],
      });
  };
  const head = !s
    ? "Choose the family, then the amount and the month it pays."
    : (s.parent ? s.parent + " · " : "") +
      (gone ? "Left " + llqaDateLabel(String(s.qDate).slice(0, 10)) + " · " : "") +
      (cy ? "Fee " + cy.amt + " " + cy.cur + " a month, due on day " + cy.day + (cy.left ? " · " + cy.left + " " + cy.cur + " owed now" : " · nothing owed") : "No monthly fee set for this student");
  return llqaShell(
    "💰 Record payment" + (s ? " — " + llqaStuName(s) : ""),
    head,
    React.createElement(
      "div",
      null,
      fams.length ? React.createElement(Inp, { label: "Family *", value: sid, onChange: pickFamily, options: fams }) : null,
      React.createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 10px" } },
        React.createElement(Inp, { label: "Amount received *", type: "number", value: f.amount, onChange: (v) => (setF({ ...f, amount: v }), setDupeOk(false)) }),
        React.createElement(Inp, { label: "Currency", value: f.currency, onChange: (v) => setF({ ...f, currency: v }), options: ["USD", "CAD", "GBP", "EUR", "AED", "AUD", "SAR", "PKR"] }),
        React.createElement(Inp, { label: "For month", value: f.month, onChange: (v) => setF({ ...f, month: v }), options: opts }),
        React.createElement(Inp, { label: "Date received", type: "date", value: f.paidDate, onChange: (v) => (setF({ ...f, paidDate: v }), setDupeOk(false)) }),
        React.createElement(Inp, { label: "Paid by", value: f.gateway, onChange: (v) => setF({ ...f, gateway: v }), options: LLQA_GATEWAYS }),
        React.createElement(Inp, { label: "Bank / gateway reference (optional)", value: f.receipt, onChange: (v) => (setF({ ...f, receipt: v }), setDupeOk(false)) }),
        foreign ? React.createElement(Inp, { label: "PKR received (optional)", type: "number", value: f.pkrReceived, onChange: (v) => setF({ ...f, pkrReceived: v }), placeholder: rateHint }) : null,
      ),
      year
        ? React.createElement(
            "div",
            { style: { marginBottom: 10, fontSize: 12, color: c.textSec } },
            f._year && Number(f.amount) === year.sum
              ? "✓ A whole year for 11 months: paid to " + year.to + ", the last month is free."
              : llqaMini("They pay a whole year: " + llqaNum(year.sum) + " " + cy.cur + " (12 months for 11)", () => (setF({ ...f, amount: String(year.sum), currency: cy.cur, _year: true }), setDupeOk(false)), { key: "y", tone: "accent" }),
          )
        : null,
      React.createElement(Inp, { label: "Note (optional)", value: f.notes, onChange: (v) => setF({ ...f, notes: v }) }),
      dupe
        ? React.createElement(
            "div",
            { style: { background: c.warnBg, border: "1px solid " + llqaAlpha(c.warn, "55"), borderRadius: 8, padding: "8px 10px", color: c.warn, fontSize: 12, marginBottom: 10 } },
            llqaLabel("⚠ Already saved? " + llqaAmt(dupe.amount, dupe.currency) + " from " + (dupe.studentName || dupe.payer || "this family") + " on " + llqaDateLabel(dupe.paidDate) + (dupe.receiptNo ? " (" + dupe.receiptNo + ")" : "") + (dupe.receipt ? ", reference " + dupe.receipt : "") + ". " + (dupeOk ? "Press Save again to save it as another payment." : "Check before saving.")),
          )
        : null,
      React.createElement(
        "label",
        { style: { display: "flex", gap: 8, alignItems: "center", color: digits ? c.text : c.textMuted, fontSize: 12, cursor: "pointer" } },
        React.createElement("input", { type: "checkbox", checked: f.tell && !!digits, disabled: !digits, onChange: (e) => setF({ ...f, tell: e.target.checked }) }),
        !s ? "Then send a thank-you / receipt on WhatsApp" : digits ? "Then send a thank-you / receipt on WhatsApp" : "No usable WhatsApp number for this family",
      ),
      React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 8 } }, "Saved in Accounts Receivable with a receipt number; the Fee Status, the Parent Portal and the Finance page follow by themselves."),
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini(dupe && dupeOk ? "✓ Save anyway" : "✓ Save payment", save, { key: "ok", big: true, solid: true, tone: "success" }),
    ],
    { onClose, width: 640 },
  );
};

/* ---------- log a request that came by WhatsApp / a call ---------- */
const llqaStudentOptions = () =>
  (LLQAApp.ctx.students || [])
    .filter((s) => s && s.status !== "quit")
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((s) => ({ value: String(s.id), label: llqaStuName(s) + (s.parent ? " — " + s.parent : "") + (s.code ? " (" + s.code + ")" : "") }));
const LLQALogRequestModal = ({ studentId, source, onClose }) => {
  const B = LLQABooking;
  const [f, setF] = useState({
    sid: studentId != null ? String(studentId) : "",
    source: source || "whatsapp",
    type: "leave",
    from: llqaFamToday(llqaFindStudent(studentId)), // v99: today where the family lives
    to: llqaFamToday(llqaFindStudent(studentId)),
    wantDay: "Mon",
    wantTime: "0500 PM",
    text: "",
  });
  const s = llqaFindStudent(f.sid);
  const choose = (v) => {
    const a = llqaFamToday(s), b = llqaFamToday(llqaFindStudent(v));
    setF({ ...f, sid: v, ...(f.from === a && f.to === a ? { from: b, to: b } : {}) });
  };
  const save = () => {
    const miss = llqaNeed([[!s, "Student", "Choose the student."], [f.type === "message" && !f.text.trim(), "What the parent said", "Write what the parent asked.", "what the parent said"]]);
    if (miss) return llqaSay(miss);
    if (f.type === "leave" && (!f.from || (f.to && f.to < f.from))) return llqaSay("Check the leave dates.", ["From", "To"]);
    const data = { type: f.type, source: f.source, text: f.text.trim() };
    if (f.type === "leave") Object.assign(data, { from: f.from, to: f.to || f.from });
    if (f.type === "time") Object.assign(data, { wantDay: f.wantDay, wantTime: f.wantTime });
    const rec = llqaAddRequest(s, data);
    onClose();
    if (rec) llqaToast({ kind: "info", ttl: 6000, text: "✓ Request logged for " + s.name + " (" + LLQA_REQ_SOURCES[f.source] + "). It's in Sales → Requests." });
  };
  return llqaShell(
    "📨 Log a parent request",
    "For requests that came by WhatsApp, a phone call or the dialer — so everything is answered in one place.",
    React.createElement(
      "div",
      null,
      React.createElement(Inp, { label: "Student *", value: f.sid, onChange: choose, options: llqaStudentOptions() }),
      React.createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" } },
        React.createElement(Inp, { label: "Came by", value: f.source, onChange: (v) => setF({ ...f, source: v }), options: [{ value: "whatsapp", label: "WhatsApp" }, { value: "call", label: "Phone call" }, { value: "dialer", label: "Dialer" }] }),
        React.createElement(Inp, { label: "Request", value: f.type, onChange: (v) => setF({ ...f, type: v }), options: [{ value: "leave", label: "Leave" }, { value: "time", label: "Change class time" }, { value: "message", label: "Other / message" }] }),
      ),
      f.type === "leave"
        ? React.createElement(
            "div",
            { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" } },
            React.createElement(Inp, { label: "From", type: "date", value: f.from, onChange: (v) => setF({ ...f, from: v, to: f.to && f.to < v ? v : f.to }) }),
            React.createElement(Inp, { label: "To", type: "date", value: f.to, onChange: (v) => setF({ ...f, to: v }) }),
            s ? React.createElement("div", { style: { gridColumn: "1 / -1", color: c.textSec, fontSize: 11, lineHeight: 1.5, margin: "-2px 0 10px" } }, llqaLeaveClsText(s, f.from, f.to || f.from)) : null, // v99
          )
        : null,
      f.type === "time"
        ? React.createElement(
            "div",
            { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" } },
            React.createElement(Inp, { label: "Day wanted (family's day)", value: f.wantDay, onChange: (v) => setF({ ...f, wantDay: v }), options: B.DAYS }),
            React.createElement(Inp, { label: "Time wanted (family's time)", value: f.wantTime, onChange: (v) => setF({ ...f, wantTime: v }), options: B.TIMES.map((t) => ({ value: t, label: B.timeLabel(t) })) }),
          )
        : null,
      React.createElement("textarea", { value: f.text, onChange: (e) => setF({ ...f, text: e.target.value }), rows: 3, placeholder: f.type === "leave" ? "Reason (optional)" : "What the parent said", style: llqaTextStyle }),
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("✓ Log request", save, { key: "ok", big: true, solid: true, tone: "accent" }),
    ],
    { onClose, width: 560 },
  );
};

/* ---------- ask a parent to approve something (WhatsApp link) ---------- */
const LLQA_ASK_IDEAS = [
  ["time", "New class time", "We'd like to move {student}'s class to a new time: ___ (your time). Is that okay for you?"],
  ["teacher", "Change of teacher", "We'd like {student} to continue with a new teacher, ___, at the same time. Is that okay for you?"],
  ["makeup", "Make-up class", "We can arrange a make-up class for {student} on ___ at ___ (your time). Is that okay for you?"],
  ["fee", "Fee change", "From next month, {student}'s fee will be ___ per month. Do you agree?"],
];
const LLQAAskModal = ({ studentId, text, onClose }) => {
  const [sid, setSid] = useState(studentId != null ? String(studentId) : "");
  const [t, setT] = useState(text || "");
  const s = llqaFindStudent(sid);
  const send = () => {
    const miss = llqaNeed([[!s, "Student", "Choose the student."], [!t.trim() || /___/.test(t), "What should the parent approve?", t.trim() ? "Fill in the blanks (___) in the message first." : "Write what the parent should approve.", "the message"]]);
    if (miss) return llqaSay(miss);
    const rec = llqaAddRequest(s, { type: "proposal", text: t.trim(), source: "academy" });
    if (!rec) return;
    onClose();
    llqaOpen("message", {
      studentId: s.id,
      template: "approvalAsk",
      msgKey: "ask:" + rec.id,
      extra: { proposal: t.trim(), approvalLink: llqaApprovalLink(s, rec.id) },
    });
  };
  return llqaShell(
    "✉ Ask a parent to approve",
    "The parent gets a WhatsApp with a link. It opens their Parent Portal, where they tap Approve or Decline — you see the answer here at once. If they just reply on WhatsApp, mark it yourself.",
    React.createElement(
      "div",
      null,
      React.createElement(Inp, { label: "Student *", value: sid, onChange: setSid, options: llqaStudentOptions() }),
      s && !s.parentId
        ? React.createElement("div", { style: { color: c.warn, fontSize: 11, marginTop: -6, marginBottom: 8 } }, llqaLabel("⚠ This family has no Parent ID yet, so the link can't open their portal — they can still reply on WhatsApp."))
        : null,
      React.createElement(
        "div",
        { style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 } },
        LLQA_ASK_IDEAS.map(([k, label, tx]) => llqaMini(label, () => setT(tx.split("{student}").join(s ? s.name : "your child")), { key: k })),
      ),
      React.createElement("textarea", { value: t, onChange: (e) => setT(e.target.value), rows: 4, placeholder: "What should the parent approve?", style: llqaTextStyle }),
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("💬 Create & open WhatsApp", send, { key: "ok", big: true, solid: true, tone: "success" }),
    ],
    { onClose, width: 600 },
  );
};

/* ---------- Timetable: Leave Cover ---------- */
const LLQALeaveCoverTab = (props) => {
  const ctx = llqaCtx(props);
  const today = todayPK();
  const [days, setDays] = useState(14);
  const manage = llqaCanManage();
  const end = llqaAddDays(today, days - 1);
  const tById = new Map((ctx.teachers || []).map((t) => [String(t.id), t]));
  const leaves = (ctx.leaves || [])
    .filter((l) => l && l.from && (l.to || l.from) >= today && l.from <= end && !llqaLvDead(l))
    .sort((a, b) => String(a.from).localeCompare(String(b.from)));
  const cache = new Map();
  const itemsOn = (d) => {
    if (!cache.has(d)) cache.set(d, llqaClassesOn(d, ctx.teachers, ctx.students, ctx.dailyProgress));
    return cache.get(d);
  };
  const isT = (l, it) => (l.teacherId != null && l.teacherId !== "" ? String(it.teacherId) === String(l.teacherId) : it.teacher === l.teacherName);
  const blocks = leaves.map((l) => {
    const t = tById.get(String(l.teacherId)) || (ctx.teachers || []).find((x) => x.name === l.teacherName) || { name: l.teacherName };
    const dates = llqaDatesIn(l.from < today ? today : l.from, (l.to || l.from) > end ? end : l.to || l.from);
    const rows = [];
    dates.forEach((d) => {
      if (llqaHolidayOn(d, "holiday")) return;
      itemsOn(d)
        .filter((it) => isT(l, it) && !it.onLeave && !it.quit)
        .forEach((it) => rows.push({ d, it, st: llqaClassState(it, d) }));
    });
    return { l, t, rows };
  });
  const allRows = blocks.flatMap((b) => b.rows);
  const need = allRows.filter((r) => r.st.k === "cover");
  const covered = allRows.filter((r) => r.it.covered);
  const off = allRows.filter((r) => r.it.off);
  const coverDates = [...new Set(need.map((r) => r.d))];
  const doCover = (dates) => {
    const res = llqaPlanCovers(dates, false);
    if (res.recs.length) llqaSaveCovers(res.recs);
    llqaToast(
      res.recs.length
        ? { kind: "covers", key: "covers", covers: res.recs, text: "🔁 " + res.recs.length + " class" + (res.recs.length === 1 ? "" : "es") + " given to substitutes" + (res.missing.length ? " · " + res.missing.length + " have no free teacher then" : "") + "." }
        : { kind: "info", ttl: 7000, text: "No free teacher for those classes — mark them off, or move them with “Change classes”." },
    );
  };
  const decided = (rows) => rows.map((r) => r.it.cover).filter((x) => x && (x.cancelled || (x.coverId != null && x.coverId !== "")));
  const coverSelect = (r) => {
    const opts = llqaCoverOptions(r.it, r.d, itemsOn(r.d));
    return React.createElement(
      LLQASelect, // v70: the CRM's own list
      {
        key: "cs",
        value: "",
        onChange: (e) => {
          const o = opts.find((x) => String(x.t.id) === e.target.value);
          if (o) llqaAssignCover(r.it, r.d, o.t, false);
        },
        style: { ...llqaSelectStyle, border: "1px solid " + llqaAlpha((opts.length ? c.accent : c.danger), "88"), maxWidth: 230 },
      },
      React.createElement("option", { value: "" }, r.it.covered ? "Change substitute…" : opts.length ? "🔁 Choose substitute (" + opts.length + " free)…" : "No teacher free then"),
      opts.map((o) => React.createElement("option", { key: o.t.id, value: String(o.t.id) }, (o.pref ? "★ " : "") + o.t.name + " · " + (o.t.gender || "—") + " · " + llqaMany(o.load.booked, "class") + "/wk")),
    );
  };
  return React.createElement(
    "div",
    null,
    llqaAutoSwitch(
      "coverAuto",
      "Automatic cover",
      "When a teacher's leave is approved, each of their classes today and tomorrow is given to the best free teacher (free at that time in their Timetable, same course, the substitute named on the leave form first, then the same gender, then the lighter week). You get a notice with buttons to message the substitutes and the families. Anything you decide yourself is never changed.",
      "Nothing is assigned by itself — choose substitutes below or use “Cover all”.",
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Teachers on leave", new Set(blocks.map((b) => b.t.name)).size, "in the next " + days + " days"),
      llqaStat("Need a substitute", need.length, "classes", need.length ? c.danger : c.text),
      llqaStat("Covered", covered.length, "classes", covered.length ? c.success : c.text),
      llqaStat("Class off", off.length, "families told separately"),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" } },
      llqaChips([[7, "Next 7 days"], [14, "14 days"], [30, "30 days"]].map(([k, l]) => [k, l]), days, setDays),
      manage && need.length ? llqaMini("🔁 Cover all " + need.length, () => doCover(coverDates), { big: true, solid: true, tone: "danger", key: "ca" }) : null,
      manage ? llqaMini("＋ Add leave (HR → Teachers)", () => llqaGo("teachers", "leave"), { big: true, key: "add" }) : null,
    ),
    blocks.length === 0
      ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "✓ No teacher leave in the next " + days + " days. Leaves added in HR → Teachers → Leave show here with every class they affect."))
      : null,
    ...blocks.map((b) => {
      const l = b.l;
      const bNeed = b.rows.filter((r) => r.st.k === "cover");
      const dec = decided(b.rows);
      return llqaCard(
        [
          React.createElement(
            "div",
            { key: "h", style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap", marginBottom: 8 } },
            React.createElement(
              "div",
              null,
              React.createElement("div", { style: { color: c.text, fontSize: 14, fontWeight: 700 } }, b.t.name + " · " + (l.type || "Leave") + (l.halfDay ? " (half day)" : "")),
              llqaSmall(llqaRangeLabel(l.from, l.to) + " · " + b.rows.length + " class" + (b.rows.length === 1 ? "" : "es") + " in this window" + (l.substitute ? " · substitute on the form: " + l.substitute : "") + (l.reason ? " · " + l.reason : ""), c.textSec, "s"),
            ),
            React.createElement(
              "div",
              { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" } },
              llqaPill((l.status || "pending") + (l.status === "approved" && l.pay ? " · " + l.pay : ""), l.status === "approved" ? c.success : c.warn, null, "st"), // v76
              manage && bNeed.length ? llqaMini("🔁 Cover all " + bNeed.length, () => doCover([...new Set(bNeed.map((r) => r.d))]), { key: "c", tone: "danger" }) : null,
              manage && dec.some((x) => x.coverId != null) ? llqaMini("💬 Tell substitutes", () => llqaOpen("queue", { title: "Cover classes — substitutes", items: llqaCoverTeacherItems(dec) }), { key: "ts", tone: "success" }) : null,
              manage && dec.some((x) => x.sid != null) ? llqaMini("💬 Tell families", () => llqaOpen("queue", { title: b.t.name + " on leave — families", items: llqaCoverFamilyItems(dec) }), { key: "tf", tone: "success" }) : null,
            ),
          ),
          l.status !== "approved"
            ? React.createElement("div", { key: "p", style: { color: c.warn, fontSize: 11, marginBottom: 6 } }, "Pending approval — automatic cover starts once it's approved in HR → Teachers → Leave.")
            : l.halfDay
              ? React.createElement("div", { key: "h", style: { color: c.warn, fontSize: 11, marginBottom: 6 } }, "Half-day leave — not covered automatically: for each class choose a substitute, or “Teacher takes it”.")
              : null,
          b.rows.length
            ? React.createElement(
                "div",
                { key: "t" },
                llqaTable(
                  ["Date", "Pakistan", "Family's time", "Student", "Status", "Substitute"],
                  b.rows.map((r) => {
                    const it = r.it;
                    return React.createElement(
                      "tr",
                      { key: r.d + it.key },
                      llqaTd(llqaDateLabel(r.d), "d", { whiteSpace: "nowrap" }),
                      llqaTd(React.createElement("b", null, LLQABooking.fmt12(it.slot)), "p", { whiteSpace: "nowrap" }),
                      llqaTd([React.createElement("div", { key: "f" }, it.famTime ? it.rowDay + " " + it.famTime : "—"), llqaSmall(llqaZoneLabel(it.tz), null, "z")], "f", { whiteSpace: "nowrap" }),
                      llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, it.cell.s), llqaSmall(it.cell.c + (it.cell.sub ? " · " + it.cell.sub : ""), null, "c")], "s"),
                      llqaTd(
                        React.createElement(
                          "span",
                          { style: { color: it.covered || it.kept ? c.success : r.st.col, fontWeight: 700, fontSize: 11 } },
                          it.covered ? "✓ " + it.by + (it.cover.auto ? " (auto)" : "") : it.kept ? "✓ " + it.teacher + " takes it" : r.st.text,
                        ),
                        "st",
                        { whiteSpace: "nowrap" },
                      ),
                      llqaTd(
                        manage && !it.entry && r.d >= today
                          ? React.createElement(
                              "div",
                              { style: { display: "flex", gap: 5, alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap" } },
                              it.off || it.kept ? null : coverSelect(r),
                              !it.off && !it.covered && !it.kept ? llqaMini("✓ Teacher takes it", () => llqaKeepTeacher(it, r.d), { key: "k", title: "The usual teacher takes this class (e.g. half-day leave)" }) : null,
                              !it.off && !it.covered && !it.kept ? llqaMini("Class off", () => llqaClassOff(it, r.d), { key: "o" }) : null,
                              it.covered || it.off || it.kept ? llqaMini("↺", () => llqaUncover(it, r.d), { key: "u", title: it.covered ? "Remove the substitute" : it.kept ? "Needs cover after all" : "Class back on — needs a teacher" }) : null,
                            )
                          : it.entry
                            ? llqaSmall("logged", c.success)
                            : null,
                        "a",
                      ),
                    );
                  }),
                ),
              )
            : React.createElement("div", { key: "e", style: { color: c.textSec, fontSize: 12 } }, "No classes booked for " + b.t.name + " on these days."),
        ],
        { key: String(l.id), border: bNeed.length ? llqaAlpha(c.danger, "66") : c.border },
      );
    }),
  );
};

/* ---------- Timetable: Holidays & Ramadan ---------- */
const LLQA_HOLIDAY_NAMES = ["Eid ul Fitr", "Eid ul Adha", "Ramadan", "14 August", "Academy holiday"];
const LLQAHolidaysTab = (props) => {
  const ctx = llqaCtx(props);
  const today = todayPK();
  const manage = llqaCanManage();
  const blank = { name: "", from: today, to: today, kind: "holiday", note: "" };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState("");
  const [past, setPast] = useState(false);
  const list = llqaCalendar().slice().sort((a, b) => String(a.from).localeCompare(String(b.from)));
  const upcoming = list.filter((d) => (d.to || d.from) >= today);
  const done = list.filter((d) => (d.to || d.from) < today).reverse();
  const save = () => {
    if (!String(f.name).trim()) {
      setMsg(llqaBad("Give it a name (e.g. Eid ul Fitr).", ["Name"]));
      return;
    }
    if (!f.from || (f.to && f.to < f.from)) {
      setMsg(llqaBad("Check the dates — the last day can't be before the first.", ["First day", "Last day"]));
      return;
    }
    if (typeof ctx.setCalendar !== "function") {
      setMsg("The calendar can't be saved here.");
      return;
    }
    {
      const clash = llqaCalClash(f); // v79
      if (clash) {
        setMsg(llqaBad(llqaCalClashText(clash)));
        return;
      }
    }
    const u = ctx.user || {};
    const rec = { id: llqaUid("h"), name: String(f.name).trim(), from: f.from, to: f.to || f.from, kind: f.kind, note: String(f.note || "").trim(), at: new Date().toISOString(), by: u.name || u.role || "" };
    const turn = llqaHolTurn(null, rec); // v100
    ctx.setCalendar((prev) => ({ ...(prev || {}), days: [...((prev && prev.days) || []), rec] }));
    const back = llqaHolidayApply(turn.add, rec.name);
    setF({ ...blank });
    setMsg("✓ Added " + rec.name + " (" + llqaRangeLabel(rec.from, rec.to) + ")." + llqaHolSaid(back) + (rec.kind === "holiday" ? " Today's Classes, the at-risk radar and the scorecards skip these days, and families get a notice 3 days before in Autopilot." : ""));
  };
  const del = llqaCalRemove; // v100
  const affected = (d) => {
    const fams = new Map();
    const tchs = new Map();
    let n = 0;
    llqaDatesIn(d.from, d.to || d.from, 40).forEach((date) =>
      llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((it) => {
        if (it.onLeave || it.quit) return;
        n++;
        if (it.stu) fams.set(String(it.stu.id), it.stu);
        const t = (ctx.teachers || []).find((x) => String(x.id) === String(it.teacherId));
        if (t) tchs.set(String(t.id), t);
      }),
    );
    return { n, fams: [...fams.values()], tchs: [...tchs.values()] };
  };
  const extra = (d) => ({ holiday: d.name || "the holiday", holidayDates: llqaRangeLabel(d.from, d.to), resume: llqaDateLabel(llqaAddDays(d.to || d.from, 1)) });
  const row = (d, old) => {
    const a = old ? null : affected(d);
    const kind = d.kind || "holiday";
    const tpl = kind === "ramadan" ? "ramadanNotice" : "holidayNotice";
    return React.createElement(
      "div",
      { key: d.id, style: { padding: "10px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), opacity: old ? 0.6 : 1 } },
      React.createElement(
        "div",
        { style: { display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" } },
        React.createElement(
          "div",
          null,
          React.createElement("div", { style: { color: c.text, fontSize: 13, fontWeight: 700 } }, llqaLabel((kind === "ramadan" ? "🌙 " : kind === "notice" ? "📣 " : "🗓 ") + (d.name || "Holiday") + " · " + llqaRangeLabel(d.from, d.to))),
          llqaSmall(
            (LLQA_DAY_KINDS.find((k) => k[0] === kind) || LLQA_DAY_KINDS[0])[1] + (a ? " · " + a.n + " class" + (a.n === 1 ? "" : "es") + " booked in these days · " + a.fams.length + " famil" + (a.fams.length === 1 ? "y" : "ies") : "") + (d.note ? " · " + d.note : ""),
            c.textSec,
            "s",
          ),
        ),
        React.createElement(
          "div",
          { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
          manage && a && a.fams.length && kind !== "notice"
            ? llqaMini("💬 Tell families (" + a.fams.length + ")", () => llqaOpen("queue", { title: d.name || "Holiday", items: a.fams.map((s) => ({ studentId: s.id, template: tpl, key: "hol:" + d.id + ":" + s.id, extra: extra(d) })) }), { key: "f", tone: "success" })
            : null,
          manage && a && a.tchs.length && kind === "holiday"
            ? llqaMini("💬 Tell teachers (" + a.tchs.length + ")", () =>
                llqaOpen("queue", {
                  title: (d.name || "Holiday") + " — teachers",
                  items: a.tchs.map((t) => ({ student: { name: t.name, parent: t.name, phone: t.phone || "", country: "Pakistan" }, template: "holidayTeachers", extra: { name: t.name, ...extra(d) } })),
                }), { key: "t", tone: "success" })
            : null,
          manage && d.id ? llqaMini("Edit", () => llqaOpen("holiday", { id: d.id }), { key: "e", title: "Change the name, dates or type" }) : null, // v76
          manage ? llqaMini("✕", () => del(d), { key: "x", tone: "danger", title: "Delete" }) : null,
        ),
      ),
    );
  };
  return React.createElement(
    "div",
    null,
    manage
      ? llqaCard([
          llqaH("🗓 Add a holiday, Ramadan or notice", "Holiday = academy closed (no classes). Ramadan / notice = classes run; families get a message. Eid dates depend on the moon — add or change them once announced."),
          React.createElement(
            "div",
            { key: "q", style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 } },
            LLQA_HOLIDAY_NAMES.map((n) => llqaMini(n, () => setF({ ...f, name: n, kind: n === "Ramadan" ? "ramadan" : f.kind === "ramadan" ? "holiday" : f.kind }), { key: n, tone: f.name === n ? "accent" : undefined })),
          ),
          React.createElement(
            "div",
            { key: "f", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 10px" } },
            React.createElement(Inp, { label: "Name *", value: f.name, onChange: (v) => setF({ ...f, name: v }), placeholder: "e.g. Eid ul Fitr" }),
            React.createElement(Inp, { label: "First day", type: "date", value: f.from, onChange: (v) => setF({ ...f, from: v, to: !f.to || f.to < v ? v : f.to }) }),
            React.createElement(Inp, { label: "Last day", type: "date", value: f.to, onChange: (v) => setF({ ...f, to: v }) }),
            React.createElement(Inp, { label: "Type", value: f.kind, onChange: (v) => setF({ ...f, kind: v }), options: LLQA_DAY_KINDS.map(([k, l]) => ({ value: k, label: l })) }),
          ),
          React.createElement(Inp, { key: "n", label: "Note for the team (optional)", value: f.note, onChange: (v) => setF({ ...f, note: v }) }),
          React.createElement(
            "div",
            { key: "b", style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
            llqaMini("＋ Add to calendar", save, { big: true, solid: true, tone: "accent", key: "s" }),
            msg ? React.createElement("span", { key: "m", style: { color: /^✓/.test(msg) ? c.success : c.warn, fontSize: 11 } }, msg) : null,
          ),
        ])
      : null,
    llqaCard([
      llqaH("Coming up", upcoming.length ? upcoming.length + " entr" + (upcoming.length === 1 ? "y" : "ies") : "Nothing planned yet"),
      ...upcoming.map((d) => row(d, false)),
    ]),
    done.length
      ? llqaCard([
          React.createElement(
            "div",
            { key: "h", style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
            React.createElement("div", { style: { color: c.textSec, fontSize: 12, fontWeight: 700 } }, "Past (" + done.length + ")"),
            llqaMini(past ? "Hide" : "Show", () => setPast(!past), { key: "t" }),
          ),
          ...(past ? done.map((d) => row(d, true)) : []),
        ])
      : null,
  );
};

/* ---------- Timetable: teacher scorecards ---------- */
const LLQAScorecardsTab = (props) => {
  const ctx = llqaCtx(props);
  const today = todayPK();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [lead, setLead] = useState("all");
  const months = [0, 1, 2, 3, 4, 5].map((k) => llqaMonthAdd(today.slice(0, 7), -k));
  const all = llqaScorecards(month, { today });
  const leads = [...new Set(all.map((r) => r.teamLead).filter(Boolean))].sort();
  const rows = all.filter((r) => lead === "all" || r.teamLead === lead);
  const once = (k) => new Set(rows.flatMap((r) => r[k])).size; // v93: a student with two teachers is one student
  const tot = { sch: rows.reduce((a, r) => a + r.scheduled, 0), log: rows.reduce((a, r) => a + r.logged, 0), conv: once("wonIds"), tri: once("trialIds"), lost: once("lostIds") };
  const pc = (v) => (v == null ? "—" : v + "%");
  const col = (v) => (v == null ? c.textMuted : v >= 90 ? c.success : v >= 70 ? c.warn : c.danger);
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaSel(month, setMonth, months.map((m) => [m, llqaMonthLabel(m) + (m === today.slice(0, 7) ? " (so far)" : "")]), { key: "m" }),
      leads.length ? llqaSel(lead, setLead, [["all", "All team leads"], ...leads.map((x) => [x, "Team: " + x])], { key: "l" }) : null,
      React.createElement("div", { style: { color: c.textMuted, fontSize: 11 } }, "Score = classes logged 40% · logged on time 20% · student attendance 20% · trials won 20% (parts with no data are left out)."),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Classes", tot.sch, "scheduled up to today (no holidays, no leave)"),
      llqaStat("Logged", pc(tot.sch ? Math.round((tot.log / tot.sch) * 100) : null), tot.log + " of " + tot.sch, col(tot.sch ? Math.round((tot.log / tot.sch) * 100) : null)),
      llqaStat("Trials won", tot.conv + " / " + tot.tri, "this month"),
      llqaStat("Students lost", tot.lost, "quit this month", tot.lost ? c.danger : c.text),
    ),
    llqaCard(
      rows.length
        ? llqaTable(
            ["#", "Teacher", "Score", "Classes", "Logged", "On time", "Attendance", "Trials won", "Lost", "Students", "Covers", "Leave days"],
            rows.map((r, i) =>
              React.createElement(
                "tr",
                { key: r.name },
                llqaTd(r.score == null ? "—" : i + 1, "i"),
                llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, r.name), llqaSmall([r.code, r.teamLead && "Team " + r.teamLead].filter(Boolean).join(" · "), null, "c")], "n"),
                llqaTd(React.createElement("span", { style: { fontSize: 16, fontWeight: 800, color: col(r.score) } }, r.score == null ? "—" : r.score), "s"),
                llqaTd(r.scheduled, "sc"),
                llqaTd(React.createElement("span", { style: { color: col(r.loggedPct), fontWeight: 700 } }, pc(r.loggedPct) + (r.scheduled ? " (" + r.logged + ")" : "")), "lg"),
                llqaTd(React.createElement("span", { style: { color: col(r.onTimePct) } }, pc(r.onTimePct)), "ot"),
                llqaTd(React.createElement("span", { style: { color: col(r.attPct) } }, pc(r.attPct)), "at"),
                llqaTd(r.trials ? r.converted + " / " + r.trials : "—", "tr"),
                llqaTd(React.createElement("span", { style: { color: r.lost ? c.danger : c.text } }, r.lost), "lo"),
                llqaTd(r.students, "st"),
                llqaTd(r.covered || "—", "cv"),
                llqaTd(r.leaveDays || "—", "lv"),
              ),
            ),
          )
        : React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "No active teachers."),
    ),
    React.createElement("div", { style: { color: c.textMuted, fontSize: 10 } }, "Classes come from the Timetable for each day (a cover counts for the teacher who took it). Logged = attendance saved for that class; on time = saved the same day or the next. Attendance = present or late out of logged classes. Trials won = trials enrolled as paid this month; lost = students who quit this month."),
  );
};

/* ---------- Sales: Autopilot + at-risk radar ---------- */
const LLQAAutopilotTab = (props) => {
  const ctx = llqaCtx(props);
  const today = todayPK();
  const risky = llqaRiskList((ctx.students || []).filter((s) => s && s.status !== "quit"), ctx.dailyProgress, today);
  const [lv, setLv] = useState(() => (risky.some((x) => x.r.level === "high") ? "high" : "all"));
  const [kind, setKind] = useState("all");
  const items = llqaAutopilot({ today });
  const kinds = [...new Set(items.map((x) => x.template))];
  const shown = items.filter((x) => kind === "all" || x.template === kind);
  const sendable = shown.filter((x) => llqaPhone(x.student.phone, x.student.country));
  const sentToday = (ctx.messageLog || []).filter((m) => m && m.key && llqaAtDay(m.at) === today).length;
  const riskShown = risky.filter((x) => lv === "all" || x.r.level === lv);
  const lvCol = { high: c.danger, medium: c.warn, low: c.textSec };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Due today", items.length, "one message per family", items.length ? c.accent : c.text),
      llqaStat("Handled today", sentToday, "sent or marked done"),
      llqaStat("At risk", risky.filter((x) => x.r.level === "high").length, risky.length + " to watch in total", risky.some((x) => x.r.level === "high") ? c.danger : c.text),
    ),
    llqaCard([
      llqaH("🤖 Today's follow-ups", "Worked out from trials, classes, absences, the fee cycle, holidays and leave cover. A message never comes back once it's sent or marked done."),
      React.createElement(
        "div",
        { key: "b", style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
        llqaChips([["all", "All", items.length], ...kinds.map((k) => [k, llqaTplName(k), items.filter((x) => x.template === k).length])], kind, setKind),
        sendable.length
          ? llqaMini("💬 Send " + sendable.length + " — one click each", () =>
              llqaOpen("queue", { title: "Autopilot", items: sendable.map((x) => ({ studentId: x.studentId, student: x.student, template: x.template, key: x.key, extra: x.extra })) }),
            { big: true, solid: true, tone: "success", key: "all" })
          : null,
      ),
      shown.length === 0
        ? React.createElement("div", { key: "e", style: { color: c.success, fontSize: 12 } }, "✓ Nothing due — every follow-up for today is done.")
        : React.createElement(
            "div",
            { key: "t" },
            llqaTable(
              ["Family", "Message", "Why", ""],
              shown.map((x) => {
                const s = x.student;
                const digits = llqaPhone(s.phone, s.country);
                return React.createElement(
                  "tr",
                  { key: x.key },
                  llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, llqaStuName(s)), llqaSmall((s.parent || "—") + (digits ? " · +" + digits : " · ⚠ no usable number"), digits ? null : c.danger, "p")], "a"),
                  llqaTd(llqaPill(llqaTplName(x.template), x.prio <= 1 ? c.danger : x.prio <= 2 ? c.warn : c.accent), "b"),
                  llqaTd(x.reason, "c", { color: c.textSec, fontSize: 11 }),
                  llqaTd(
                    React.createElement(
                      "div",
                      { style: { display: "flex", gap: 5, justifyContent: "flex-end" } },
                      llqaMini("💬 Send", () => llqaOpen("message", { studentId: s.id, student: s, template: x.template, extra: x.extra, msgKey: x.key }), { key: "s", tone: "success", disabled: !digits }),
                      llqaMini("📞", () => llqaCall(digits, { studentId: s.id, name: s.name, template: x.template, key: x.key }), { key: "c", disabled: !digits, title: "Call (counts as done)" }),
                      llqaMini("✓ Done", () => llqaPilotDone(x), { key: "d", title: "Handled another way — don't suggest it again" }),
                    ),
                    "d",
                    { whiteSpace: "nowrap" },
                  ),
                );
              }),
            ),
          ),
    ]),
    llqaCard([
      llqaH("⚠ At-risk radar", "Students who may leave: absences, no class logged for 10+ days (holidays don't count), attendance under 70%, a trial that isn't moving, or fee overdue."),
      React.createElement(
        "div",
        { key: "c", style: { marginBottom: 10 } },
        llqaChips([["high", "High", risky.filter((x) => x.r.level === "high").length], ["medium", "Medium", risky.filter((x) => x.r.level === "medium").length], ["low", "Low", risky.filter((x) => x.r.level === "low").length], ["all", "All", risky.length]], lv, setLv),
      ),
      riskShown.length === 0
        ? React.createElement("div", { key: "e", style: { color: c.success, fontSize: 12 } }, "✓ No students at this level.")
        : React.createElement(
            "div",
            { key: "t" },
            llqaTable(
              ["Student", "Risk", "Why", "Last class", "Suggested", ""],
              riskShown.map(({ s, r }) => {
                const digits = llqaPhone(s.phone, s.country);
                return React.createElement(
                  "tr",
                  { key: s.id },
                  llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, llqaStuName(s)), llqaSmall([s.parent, llqaTeacherText(s, "")].filter(Boolean).join(" · "), null, "p")], "a"),
                  llqaTd(llqaPill(r.level + " · " + r.score, lvCol[r.level]), "b"),
                  llqaTd(r.reasons.join(" · "), "c", { color: c.textSec, fontSize: 11 }),
                  llqaTd(r.lastDay ? llqaDateLabel(r.lastDay) : "—", "d", { whiteSpace: "nowrap" }),
                  llqaTd(r.action, "e", { color: c.textSec, fontSize: 11 }),
                  llqaTd(
                    React.createElement(
                      "div",
                      { style: { display: "flex", gap: 5, justifyContent: "flex-end" } },
                      llqaMini("💬", () => llqaOpen("message", { studentId: s.id, template: r.reasons.some((x) => /fee/.test(x)) && r.reasons.length === 1 ? "feeDue" : "checkIn" }), { key: "m", tone: "success", disabled: !digits, title: "Message" }),
                      llqaMini("📞", () => llqaCall(digits, { studentId: s.id, name: s.name }), { key: "c", disabled: !digits, title: "Call" }),
                      llqaMini("📅", () => llqaOpen("reschedule", { studentId: s.id }), { key: "r", title: "Change classes" }),
                    ),
                    "f",
                    { whiteSpace: "nowrap" },
                  ),
                );
              }),
            ),
          ),
    ]),
  );
};

/* ---------- Sales: Fee Cycle ---------- */
const LLQA_FEE_STATES = {
  overdue: ["Overdue", "danger"],
  due: ["Due", "warn"],
  partial: ["Part paid", "warn"],
  upcoming: ["Upcoming", "textSec"],
  paid: ["Paid", "success"],
};
const LLQAFeeCycleTab = (props) => {
  const ctx = llqaCtx(props);
  const today = todayPK();
  const [f, setF] = useState("all");
  const [q, setQ] = useState("");
  const live = (ctx.students || []).filter((s) => s && s.status !== "quit");
  const rows = live.map((s) => ({ s, cy: llqaFeeCycle(s, ctx.arPayments, today) })).filter((x) => x.cy);
  const noFee = live.filter((s) => !llqaInTrial(s) && !(Number(s.fee_amount) > 0) && s.fee !== "n/a").length;
  const sum = (list, pick) => {
    const by = {};
    list.forEach((x) => {
      const v = pick(x);
      if (v > 0) by[x.cy.cur] = Math.round(((by[x.cy.cur] || 0) + v) * 100) / 100;
    });
    const ks = Object.keys(by);
    return ks.length ? ks.map((k) => by[k] + " " + k).join(" · ") : "0";
  };
  const month = today.slice(0, 7);
  const collected = sum(rows, (x) => x.cy.months.filter((m) => m.ym === month).reduce((a, m) => a + m.paid, 0));
  const ql = q.trim().toLowerCase();
  const FILT = [
    ["all", "All", () => true],
    ["overdue", "Overdue", (x) => x.cy.status === "overdue"],
    ["due", "Due now", (x) => x.cy.status === "due"],
    ["partial", "Part paid", (x) => x.cy.status === "partial"],
    ["upcoming", "Upcoming", (x) => x.cy.status === "upcoming"],
    ["paid", "Paid", (x) => x.cy.status === "paid"],
  ];
  const test = (FILT.find((x) => x[0] === f) || FILT[0])[2];
  const order = { overdue: 0, due: 1, partial: 2, upcoming: 3, paid: 4 };
  const shown = rows
    .filter((x) => test(x) && (!ql || [x.s.name, x.s.parent, x.s.code, x.s.phone].some((v) => String(v || "").toLowerCase().includes(ql))))
    .sort((a, b) => order[a.cy.status] - order[b.cy.status] || String(a.cy.due).localeCompare(String(b.cy.due)));
  // v67: Remind sends what is due now — not a stage already sent, not a family on fee hold
  const sentKeys = llqaLogIndex(ctx.messageLog).keys;
  const remind = shown.filter((x) => {
    if (!(x.cy.status === "overdue" || x.cy.status === "due" || x.cy.status === "partial") || !llqaPhone(x.s.phone, x.s.country) || x.s.feeHold || llqaChaseHeld(x.s, today)) return false; // v77: stopped, or a pay-by date
    const fs = typeof llqaFeeStage === "function" ? llqaFeeStage(x.s, x.cy, today) : null;
    return !fs || !sentKeys.has(fs.key);
  });
  const setDay = (s, v) => {
    const d = Math.min(28, Math.max(1, parseInt(v, 10) || 1));
    const fields = { billDay: d };
    ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  };
  const feeTxt = (x) => {
    const cy = x.cy;
    if (cy.owed.length) return { fee: cy.owed.reduce((a, m) => a + m.left, 0) + " " + cy.cur + " (" + cy.owed.map((m) => llqaMonthLabel(m.ym)).reverse().join(", ") + ")" };
    if (cy.current) return { fee: cy.current.left + " " + cy.cur + " for " + llqaMonthLabel(cy.current.ym) + " (due " + llqaDateLabel(cy.current.due) + ")" };
    return null;
  };
  const stPill = (st) => {
    const d = LLQA_FEE_STATES[st] || [st, "textSec"];
    return llqaPill(d[0], c[d[1]]);
  };
  return React.createElement(
    "div",
    null,
    llqaAutoSwitch(
      "feeAuto",
      "Automatic Fee Status",
      "Each paying student's fee is due every month on their due day (the day they enrolled, up to the 28th). Unpaid " + llqaFeeGrace() + " days after the due day, the Fee Status becomes “overdue”; a part payment makes it “partial”; once the month is paid it goes back to “paid”. Payments recorded here or in Accounts Receivable count. If you change a Fee Status by hand, it's left alone for that month.",
      "Fee Status is not changed by itself. The cycle below still shows who owes what, and Autopilot still suggests reminders.",
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Overdue", rows.filter((x) => x.cy.status === "overdue").length, sum(rows.filter((x) => x.cy.status === "overdue"), (x) => x.cy.owed.reduce((a, m) => a + m.left, 0)), rows.some((x) => x.cy.status === "overdue") ? c.danger : c.text),
      llqaStat("Due now", rows.filter((x) => x.cy.status === "due" || x.cy.status === "partial").length, "within the " + llqaFeeGrace() + " grace days", rows.some((x) => x.cy.status === "due") ? c.warn : c.text),
      llqaStat("Collected — " + llqaMonthLabel(month), collected, "for this month's fees", c.success),
      llqaStat("Paying students", rows.length, noFee ? noFee + " without a fee amount" : "all have a fee amount", noFee ? c.warn : c.text),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaSearch(q, setQ, "Search name, parent, code, phone…"),
      remind.length
        ? llqaMini("💬 Remind " + remind.length, () =>
            llqaOpen("queue", {
              title: "Fee reminders",
              // v67: each family gets the message of their stage (once per stage)
              items: remind.map((x) => {
                const fs = llqaFeeStage(x.s, x.cy, today);
                return fs
                  ? { studentId: x.s.id, student: x.s, template: fs.tpl, extra: { fee: llqaFeeText(fs, x.cy), deadline: llqaDateLabel(llqaAddDays(today, 3)) }, key: fs.key }
                  : { studentId: x.s.id, student: x.s, template: "feeDue", extra: feeTxt(x) };
              }),
            }),
          { big: true, tone: "success", key: "r" })
        : null,
    ),
    React.createElement("div", { style: { marginBottom: 10 } }, llqaChips(FILT.map(([k, l, t]) => [k, l, rows.filter(t).length]), f, setF)),
    llqaCard(
      shown.length === 0
        ? React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, rows.length ? "No student in this filter." : "No paying students with a fee amount yet. Trials join the cycle when they're enrolled as paid.")
        : llqaTable(
            ["Student", "Fee", "Due day", "Latest bill", "Owed", "Status", ""],
            shown.map((x) => {
              const s = x.s;
              const cy = x.cy;
              const digits = llqaPhone(s.phone, s.country);
              const cur = cy.current;
              const fs = llqaFeeStage(s, cy, today); // v67
              const sentN = fs ? llqaFeeStageSent(s, fs.oldest.ym) : 0;
              // v67: referral rewards — on a bill, or waiting for the next one
              const offMap = typeof llqaRewardOff === "function" ? llqaRewardOff(s.id) : null;
              const oldestYm = cy.months.length ? cy.months[cy.months.length - 1].ym : "";
              const offs = offMap ? [...offMap.entries()].filter(([ym, v]) => v > 0 && ym >= oldestYm).sort((a, b) => a[0].localeCompare(b[0])).map(([ym, off]) => ({ ym, off })) : cy.months.filter((m) => m.off > 0);
              return React.createElement(
                "tr",
                { key: s.id },
                llqaTd([
                  React.createElement("div", { key: "n", style: { fontWeight: 700 } }, llqaStuName(s)),
                  llqaSmall([s.parent, s.code].filter(Boolean).join(" · ") + " · billed from " + llqaDateLabel(cy.start) + (llqaExisting(s) ? " (joined before the CRM)" : ""), null, "p"),
                  llqaCanManage() ? React.createElement("div", { key: "b", style: { marginTop: 3 } }, llqaMini("⚙ Billing", () => llqaOpen("billing", { studentId: s.id }), { key: "bs", title: "Due day and the first billed day" })) : null,
                ], "a"),
                llqaTd(cy.amt + " " + cy.cur, "b", { whiteSpace: "nowrap" }),
                llqaTd(
                  llqaCanManage()
                    ? llqaSel(String(cy.day), (v) => setDay(s, v), Array.from({ length: 28 }, (_, i) => [String(i + 1), "Day " + (i + 1)]), { key: "dd", title: "Fee due on this day each month" })
                    : "Day " + cy.day,
                  "c",
                ),
                llqaTd(
                  cur
                    ? [React.createElement("div", { key: "m" }, llqaMonthLabel(cur.ym) + " · due " + llqaDateLabel(cur.due)), llqaSmall(cur.paid ? "paid " + cur.paid + " " + cy.cur : "nothing paid yet", cur.paid ? c.success : null, "p")]
                    : "starts " + llqaDateLabel(cy.due),
                  "d",
                ),
                llqaTd(
                  cy.left
                    ? [React.createElement("div", { key: "l", style: { fontWeight: 700, color: cy.owed.length ? c.danger : c.text } }, cy.left + " " + cy.cur), cy.owed.length ? llqaSmall("overdue: " + cy.owed.map((m) => llqaMonthLabel(m.ym)).reverse().join(", "), c.danger, "o") : null, offs.length ? llqaSmall("🎁 " + offs.map((m) => m.off + " off " + llqaMonthLabel(m.ym)).join(", "), c.success, "rw") : null]
                    : [React.createElement("span", { key: "d", style: { color: c.success } }, "—"), offs.length ? llqaSmall("🎁 " + offs.map((m) => m.off + " off " + llqaMonthLabel(m.ym)).join(", "), c.success, "rw") : null],
                  "e",
                ),
                llqaTd([
                  stPill(cy.status),
                  s.fee !== llqaFeeTarget(cy) && LLQA_FEE_AUTO_SET.includes(s.fee) ? llqaSmall("Fee Status now: " + s.fee, c.warn, "fs") : null,
                  // v67: reminder stage and what was sent
                  fs ? llqaSmall("Reminder " + fs.n + " of 4 · " + fs.name + (sentN ? " · #" + sentN + " sent" : " · not sent yet"), fs.n >= 3 ? c.danger : c.warn, "st") : null,
                  s.feeHold ? llqaSmall("⏸ classes paused (fee hold)", c.danger, "fh") : null,
                ], "f"),
                llqaTd(
                  React.createElement(
                    "div",
                    { style: { display: "flex", gap: 5, justifyContent: "flex-end" } },
                    llqaMini("💰 Record", () => llqaOpen("payment", { studentId: s.id }), { key: "p", tone: "success" }),
                    cy.left
                      ? llqaMini("💬", () => llqaOpen("message", fs ? { studentId: s.id, template: fs.tpl, extra: { fee: llqaFeeText(fs, cy), deadline: llqaDateLabel(llqaAddDays(today, 3)) }, msgKey: fs.key } : { studentId: s.id, template: "feeDue", extra: feeTxt(x) }), { key: "m", disabled: !digits, title: fs ? "Reminder " + fs.n + ": " + fs.name : "Fee reminder" })
                      : null,
                    // v67: final stage — pause classes until paid; resume once paid
                    llqaCanManage() && fs && fs.n >= 4 && !s.feeHold
                      ? llqaMini("⏸ Pause", () => {
                          if (confirm("Pause " + s.name + "'s classes until the fee is paid? The student goes on leave (Fee hold); the class times stay booked.")) llqaFeeHold(s);
                        }, { key: "h", tone: "danger", title: "Final notice sent: pause classes until paid" })
                      : null,
                    llqaCanManage() && s.feeHold
                      ? llqaMini("Resume", () => llqaFeeResume(s), { icon: "play", key: "rs", tone: cy.status === "overdue" ? undefined : "success", title: cy.status === "overdue" ? "Still overdue — resume anyway" : "Paid — resume classes" })
                      : null,
                    llqaMini("📞", () => llqaCall(digits, { studentId: s.id, name: s.name }), { key: "c", disabled: !digits, title: "Call" }),
                  ),
                  "g",
                  { whiteSpace: "nowrap" },
                ),
              );
            }),
          ),
    ),
  );
};

/* ---------- Sales: parent requests & approvals ---------- */
const LLQARequestsTab = (props) => {
  const ctx = llqaCtx(props);
  const [f, setF] = useState("open");
  const [reply, setReply] = useState({});
  const list = (ctx.parentRequests || []).filter(Boolean).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const FILT = [
    ["open", "Waiting for you", (r) => r.status === "pending" && r.type !== "proposal"],
    ["asked", "Waiting for parents", (r) => r.status === "pending" && r.type === "proposal"],
    ["answered", "Answered by parents", (r) => r.type === "proposal" && r.status !== "pending"],
    ["done", "Done", (r) => r.status !== "pending" && r.type !== "proposal"],
    ["all", "All", () => true],
  ];
  const shown = list.filter((FILT.find((x) => x[0] === f) || FILT[0])[2]);
  const answer = (r, decision) => {
    const s = llqaFindStudent(r.studentId);
    if (!s) return;
    llqaOpen("message", { studentId: s.id, template: "requestReply", extra: { request: (LLQA_REQ_KINDS[r.type] || "request").toLowerCase() + (r.type === "leave" ? " " + llqaRangeLabel(r.from, r.to) : ""), decision } });
  };
  const decide = (r, status, how) => {
    const note = String(reply[r.id] || "").trim();
    if (r.type === "leave" && status === "approved") {
      if (!llqaApproveLeave(r, note)) {
        alert("This student is no longer in the list.");
        return;
      }
    } else llqaDecide(r.id, { status, reply: note });
    if (how !== false)
      answer(r, (status === "approved" ? (r.type === "leave" ? "approved — no classes " + llqaRangeLabel(r.from, r.to) + ", and they continue as usual after that" : "done") : "we're sorry, we can't arrange this") + (note ? ". " + note : ""));
  };
  const card = (r) => {
    const s = llqaFindStudent(r.studentId);
    const digits = s ? llqaPhone(s.phone, s.country) : "";
    const open = r.status === "pending";
    const col = r.status === "approved" ? c.success : r.status === "declined" ? c.danger : r.type === "proposal" ? c.accent : c.warn;
    return llqaCard(
      [
        React.createElement(
          "div",
          { key: "h", style: { display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" } },
          React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } },
              llqaPill(LLQA_REQ_KINDS[r.type] || r.type, col, null, "k"),
              React.createElement("b", { key: "n", style: { color: c.text, fontSize: 13 } }, r.student + (r.parent ? " — " + r.parent : "")),
              llqaPill(LLQA_REQ_SOURCES[r.source] || r.source || "—", c.textSec, null, "s"),
            ),
            React.createElement("div", { style: { color: c.text, fontSize: 12, marginTop: 6, whiteSpace: "pre-wrap" } }, llqaReqText(r)),
            open && r.type === "leave" && s ? llqaSmall(llqaLeaveClsText(s, r.from, r.to || r.from), c.textSec, "lc") : null, // v99
            llqaSmall(
              (r.type === "proposal" ? "Asked " : "Received ") + llqaAgo(r.createdAt) + (r.createdBy && r.createdBy !== "parent" ? " · by " + r.createdBy : "") +
                (!open ? " · " + r.status + (r.decidedBy ? " by " + (r.decidedBy === "parent" ? "the parent" : r.decidedBy) : "") + " " + llqaAgo(r.decidedAt) : "") +
                (r.reply ? " · “" + r.reply + "”" : ""),
              null,
              "m",
            ),
          ),
          React.createElement("div", { style: { color: col, fontSize: 11, fontWeight: 700 } }, open ? (r.type === "proposal" ? "Waiting for the parent" : "Waiting for you") : r.status === "approved" ? "✓ Approved" : r.status === "declined" ? "✕ Declined" : "✓ Done"),
        ),
        open && r.type !== "proposal"
          ? React.createElement("input", {
              key: "r",
              value: reply[r.id] || "",
              onChange: (e) => setReply({ ...reply, [r.id]: e.target.value }),
              placeholder: "Note for the parent (optional) — shown in their portal",
              style: { ...llqaSelectStyle, width: "100%", boxSizing: "border-box", marginTop: 8, padding: "7px 10px" },
            })
          : null,
        React.createElement(
          "div",
          { key: "b", style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 } },
          open && r.type === "leave" ? llqaMini("✓ Approve leave", () => decide(r, "approved"), { key: "a", tone: "success", solid: true }) : null,
          open && r.type === "time" && s
            ? llqaMini("📅 Change classes", () =>
                llqaOpen("reschedule", {
                  studentId: s.id,
                  want: r.wantDay && r.wantTime ? { day: r.wantDay, time: r.wantTime } : null,
                  onDone: () => llqaDecide(r.id, { status: "approved", reply: String(reply[r.id] || "").trim() }),
                }),
              { key: "t", tone: "success", solid: true })
            : null,
          open && r.type === "payment" && s // v80: the office checks the bank, then records it (receipt) or says it hasn't arrived
            ? llqaMini("✓ Confirm payment", () => llqaOpen("payment", { studentId: s.id, month: r.month, reqId: r.id, prefill: { amount: String(r.amount || ""), currency: r.currency || s.currency || "USD", paidDate: r.paidDate || todayPK(), gateway: r.gateway || "Bank Transfer", receipt: r.reference || "", notes: [r.proof ? "proof " + r.proof : "", r.text || ""].filter(Boolean).join(" · ") } }), { key: "cp", tone: "success", solid: true })
            : null,
          open && (r.type === "message" || r.type === "time") ? llqaMini("✓ Done", () => decide(r, "approved", false), { key: "d", tone: "success" }) : null,
          open && r.type !== "proposal" ? llqaMini("✕ Decline", () => decide(r, "declined"), { key: "x", tone: "danger" }) : null,
          open && r.type === "proposal" && s
            ? llqaMini("🔗 Send the link again", () =>
                llqaOpen("message", { studentId: s.id, template: "approvalAsk", extra: { proposal: r.text, approvalLink: llqaApprovalLink(s, r.id) } }), { key: "l" })
            : null,
          open && r.type === "proposal" ? llqaMini("✓ Parent agreed (replied)", () => llqaDecide(r.id, { status: "approved", reply: "agreed on WhatsApp / call" }), { key: "pa", tone: "success" }) : null,
          open && r.type === "proposal" ? llqaMini("✕ Parent said no", () => llqaDecide(r.id, { status: "declined", reply: "declined on WhatsApp / call" }), { key: "pd", tone: "danger" }) : null,
          s ? llqaMini("💬", () => llqaOpen("message", { studentId: s.id, template: "custom" }), { key: "m", disabled: !digits, title: "Message" }) : null,
          s ? llqaMini("📞", () => llqaCall(digits, { studentId: s.id, name: s.name }), { key: "c", disabled: !digits, title: "Call" }) : null,
          !s ? llqaSmall("Student no longer in the list", c.warn, "ns") : null,
        ),
      ],
      { key: r.id, border: open ? llqaAlpha(col, "66") : c.border },
    );
  };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaMini("＋ Log a request (WhatsApp / call)", () => llqaOpen("logRequest", {}), { big: true, tone: "accent", key: "l" }),
      llqaMini("✉ Ask a parent to approve", () => llqaOpen("ask", {}), { big: true, tone: "success", key: "a" }),
      React.createElement("div", { style: { color: c.textMuted, fontSize: 11 } }, "Parents can also send requests themselves in the Parent Portal → Requests."),
    ),
    React.createElement("div", { style: { marginBottom: 10 } }, llqaChips(FILT.map(([k, l, t]) => [k, l, list.filter(t).length]), f, setF)),
    shown.length === 0 ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, list.length ? "No request in this filter." : "No requests yet. Requests that parents send from the Parent Portal, and the ones you log, show here.")) : null, // v70
    ...shown.map(card),
  );
};

/* ---------- Parent Portal: requests & approvals ---------- */
const LLQAParentRequests = ({ stu, user }) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const isParent = user && user.role === "parent";
  const kids = isParent ? (ctx.students || []).filter((s) => s && s.parentId && String(s.parentId).toUpperCase() === String(user.parentId || "").toUpperCase() && s.status !== "quit") : stu ? [stu] : [];
  const [sid, setSid] = useState(stu ? String(stu.id) : kids[0] ? String(kids[0].id) : "");
  const [type, setType] = useState("leave");
  const [f, setF] = useState(() => {
    const d = llqaFamToday(stu || kids[0]); // v99: today where they live
    return { from: d, to: d, wantDay: "Mon", wantTime: "0500 PM", text: "" };
  });
  const [note, setNote] = useState({});
  const [msg, setMsg] = useState("");
  const s = kids.find((k) => String(k.id) === sid) || stu;
  const ids = new Set(kids.map((k) => String(k.id)));
  if (stu) ids.add(String(stu.id));
  const mine = (ctx.parentRequests || []).filter((r) => r && ids.has(String(r.studentId))).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const asks = mine.filter((r) => r.type === "proposal" && r.status === "pending");
  const linkReq = llqaLinkRequest();
  const send = () => {
    if (!s) return;
    if (type === "leave" && (!f.from || (f.to && f.to < f.from))) {
      setMsg(llqaBad("Please check the dates.", ["From", "To"]));
      return;
    }
    if (type === "message" && !f.text.trim()) {
      setMsg(llqaBad("Please write your message.", ["Your message"]));
      return;
    }
    const data = { type, text: f.text.trim(), source: isParent ? "portal" : "academy" };
    if (type === "leave") Object.assign(data, { from: f.from, to: f.to || f.from });
    if (type === "time") Object.assign(data, { wantDay: f.wantDay, wantTime: f.wantTime });
    const rec = llqaAddRequest(s, data);
    if (rec) {
      setF({ ...f, text: "" });
      setMsg("✓ Sent to the academy. You'll see the answer here.");
    } else setMsg("Couldn't send — please try again or message the academy on WhatsApp.");
  };
  const box = (kids2, opt) => llqaCard(kids2, opt);
  const status = (r) =>
    r.status === "pending" ? ["Waiting", c.warn] : r.status === "approved" ? [r.type === "proposal" ? "You approved" : "Approved", c.success] : r.status === "declined" ? [r.type === "proposal" ? "You declined" : "Declined", c.danger] : [r.status, c.textSec];
  return React.createElement(
    "div",
    null,
    asks.length
      ? box(
          [
            llqaH("✋ Needs your approval", "The academy asked you about the following. Tap Approve or Decline."),
            ...asks.map((r) =>
              React.createElement(
                "div",
                { key: r.id, style: { padding: "10px 12px", border: "1px solid " + (r.id === linkReq ? c.accent : c.border), borderRadius: 10, marginBottom: 8, background: r.id === linkReq ? c.accentBg : "transparent" } },
                React.createElement("div", { style: { color: c.textSec, fontSize: 11, marginBottom: 4 } }, r.student + " · " + llqaAgo(r.createdAt)),
                React.createElement("div", { style: { color: c.text, fontSize: 13, whiteSpace: "pre-wrap", marginBottom: 8 } }, r.text),
                React.createElement("input", {
                  value: note[r.id] || "",
                  onChange: (e) => setNote({ ...note, [r.id]: e.target.value }),
                  placeholder: "Add a note (optional)",
                  style: { ...llqaSelectStyle, width: "100%", boxSizing: "border-box", marginBottom: 8, padding: "7px 10px" },
                }),
                React.createElement(
                  "div",
                  { style: { display: "flex", gap: 8 } },
                  llqaMini("✓ Approve", () => llqaDecide(r.id, { status: "approved", reply: String(note[r.id] || "").trim() }), { key: "a", big: true, solid: true, tone: "success" }),
                  llqaMini("✕ Decline", () => llqaDecide(r.id, { status: "declined", reply: String(note[r.id] || "").trim() }), { key: "d", big: true, tone: "danger" }),
                ),
              ),
            ),
          ],
          { border: llqaAlpha(c.accent, "88"), key: "asks" },
        )
      : null,
    box(
      [
        llqaH("📨 Send a request to the academy", "Leave, a different class time, or anything else."),
        kids.length > 1
          ? React.createElement("div", { key: "k", style: { maxWidth: 320 } }, React.createElement(Inp, { label: "For", value: sid, onChange: setSid, options: kids.map((k) => ({ value: String(k.id), label: llqaStuName(k) })) }))
          : null,
        React.createElement(
          "div",
          { key: "t", style: { marginBottom: 10 } },
          llqaChips([["leave", "🏖 Leave"], ["time", "🕐 Change class time"], ["message", "✉ Other"]], type, (k) => {
            setType(k);
            setMsg("");
          }),
        ),
        type === "leave"
          ? React.createElement(
              "div",
              { key: "l", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 10px" } },
              React.createElement(Inp, { label: "From", type: "date", value: f.from, onChange: (v) => setF({ ...f, from: v, to: f.to && f.to < v ? v : f.to }) }),
              React.createElement(Inp, { label: "To", type: "date", value: f.to, onChange: (v) => setF({ ...f, to: v }) }),
              s ? React.createElement("div", { key: "lc", style: { gridColumn: "1 / -1", color: c.textSec, fontSize: 12, marginBottom: 8 } }, llqaLeaveClsText(s, f.from, f.to || f.from, true)) : null, // v99
            )
          : null,
        type === "time"
          ? React.createElement(
              "div",
              { key: "w", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 10px" } },
              React.createElement(Inp, { label: "Day (your day)", value: f.wantDay, onChange: (v) => setF({ ...f, wantDay: v }), options: B.DAYS }),
              React.createElement(Inp, { label: "Time (your time)", value: f.wantTime, onChange: (v) => setF({ ...f, wantTime: v }), options: B.TIMES.map((t) => ({ value: t, label: B.timeLabel(t) })) }),
            )
          : null,
        React.createElement("textarea", {
          key: "x",
          value: f.text,
          onChange: (e) => setF({ ...f, text: e.target.value }),
          rows: 3,
          placeholder: type === "leave" ? "Reason (optional)" : type === "time" ? "Anything else we should know (optional)" : "Your message",
          style: llqaTextStyle,
        }),
        React.createElement(
          "div",
          { key: "b", style: { display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" } },
          llqaMini("Send request", send, { big: true, solid: true, tone: "accent", key: "s" }),
          msg ? React.createElement("span", { key: "m", style: { color: /^✓/.test(msg) ? c.success : c.warn, fontSize: 12 } }, msg) : null,
        ),
      ],
      { key: "new" },
    ),
    box(
      [
        llqaH("Your requests", mine.length ? "" : "Nothing yet."),
        ...mine
          .filter((r) => r.type !== "proposal" || r.status !== "pending")
          .map((r) => {
            const [label, col] = status(r);
            return React.createElement(
              "div",
              { key: r.id, style: { display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid " + llqaAlpha(c.border, "55") } },
              React.createElement(
                "div",
                null,
                React.createElement("div", { style: { color: c.text, fontSize: 12 } }, r.type === "proposal" ? "Academy asked: " + r.text : r.type === "message" ? "Message: " + r.text : llqaReqText(r)),
                React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 2 } }, r.student + " · " + llqaAgo(r.createdAt) + (r.reply ? " · “" + r.reply + "”" : "")),
              ),
              React.createElement("div", { style: { color: col, fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" } }, label),
            );
          }),
      ],
      { key: "hist" },
    ),
  );
};

// Approval requests from the academy waiting for this family.
const llqaParentAskCount = (stu, user) => {
  const ctx = LLQAApp.ctx;
  const pid = user && user.role === "parent" ? String(user.parentId || "").toUpperCase() : "";
  const ids = new Set(
    (ctx.students || []).filter((s) => s && (pid ? String(s.parentId || "").toUpperCase() === pid : stu && String(s.id) === String(stu.id))).map((s) => String(s.id)),
  );
  if (stu) ids.add(String(stu.id));
  return (ctx.parentRequests || []).filter((r) => r && r.type === "proposal" && r.status === "pending" && ids.has(String(r.studentId))).length;
};
const llqaParentAskBanner = (stu, user, tab, open) => {
  const n = llqaParentAskCount(stu, user);
  if (!n || tab === "requests") return null;
  return React.createElement(
    "div",
    {
      key: "llqa-ask",
      onClick: open,
      style: { cursor: "pointer", background: c.accentBg, border: "1px solid " + c.accent, borderRadius: 10, padding: "10px 14px", marginBottom: 12, color: c.text, fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 },
    },
    React.createElement("span", null, llqaLabel("✋ The academy is asking for your approval (" + n + "). ")),
    React.createElement("b", { style: { color: c.accent } }, "Open →"),
  );
};

/* ---------- billing settings for one student ---------- */
const LLQABillingModal = ({ studentId, onClose }) => {
  const ctx = LLQAApp.ctx;
  const s = llqaFindStudent(studentId) || {};
  const [f, setF] = useState({ day: String(llqaBillDay(s)), start: llqaFeeStart(s) || todayPK() });
  const preview = llqaFeeCycle({ ...s, billDay: parseInt(f.day, 10), billStart: f.start }, ctx.arPayments);
  const save = () => {
    if (!f.start) {
      llqaSay("Choose the first billed day.", ["First billed day"]);
      return;
    }
    const fields = { billDay: Math.min(28, Math.max(1, parseInt(f.day, 10) || 1)), billStart: f.start };
    ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
    onClose();
    llqaToast({ kind: "info", ttl: 6000, text: "✓ Billing for " + s.name + ": due on day " + fields.billDay + " each month, from " + llqaDateLabel(fields.billStart) + "." });
  };
  return llqaShell(
    "⚙ Billing — " + llqaStuName(s),
    (s.fee_amount ? s.fee_amount + " " + (s.currency || "USD") + " a month" + llqaFamNote(s) + " · " : "") + (llqaExisting(s) ? "Joined before the CRM (registered " + llqaDateYear(s.dor) + ")" : "Registered " + llqaDateYear(s.dor)),
    React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" } },
        React.createElement(Inp, { label: "Due day each month", value: f.day, onChange: (v) => setF({ ...f, day: v }), options: Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: "Day " + (i + 1) })) }),
        React.createElement(Inp, { label: "First billed day *", type: "date", value: f.start, onChange: (v) => setF({ ...f, start: v }) }),
      ),
      React.createElement(
        "div",
        { style: { color: c.textSec, fontSize: 11, lineHeight: 1.5 } },
        "Months before the first billed day are never asked for. ",
        preview
          ? "With this: " + (preview.current ? "latest bill " + llqaMonthLabel(preview.current.ym) + " (due " + llqaDateLabel(preview.current.due) + ") — " + (LLQA_FEE_STATES[preview.status] || [preview.status])[0].toLowerCase() + (preview.left ? ", " + preview.left + " " + preview.cur + " owed" : "") : "first bill on " + llqaDateLabel(preview.due)) + "."
          : "This student has no monthly fee set, or is in trial.",
      ),
      // v100: the fees of before a change, and the way to put today's fee on those months too
      (Array.isArray(s.feeWas) && s.feeWas.length)
        ? React.createElement(
            "div",
            { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12, color: c.text, fontSize: 12 } },
            React.createElement("span", null, "Earlier fee: " + s.feeWas.slice().sort((a, b) => (a.to < b.to ? 1 : -1)).slice(0, 4).map((w) => w.amt + " " + (s.currency || "USD") + " until " + llqaMonthLabel(w.to)).join(" · ")),
            llqaMini("Use " + s.fee_amount + " for these months too", () => llqaConfirm("Every month still unpaid costs " + s.fee_amount + " " + (s.currency || "USD") + " then, the ones of before the change too. Paid months stay paid.", () => llqaStuPatch(llqaFindStudent(s.id) || s, { feeWas: [] }), { yes: "Yes, today's fee", title: "Billing — " + s.name }), { key: "fw" }),
          )
        : null,
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("✓ Save", save, { key: "ok", big: true, solid: true, tone: "accent" }),
    ],
    { onClose, width: 520 },
  );
};

/* ---------- teachers ask for leave (Today's Classes, teacher login) ---------- */
// v99: one request of their own; while it waits it can be taken back
const llqaTLeaveRow = (l) =>
  React.createElement(
    "div",
    { key: String(l.id), style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 12, color: c.text, padding: "5px 0", flexWrap: "wrap" } },
    React.createElement("span", null, (l.type || "Leave") + " · " + llqaRangeLabel(l.from, l.to) + (l.halfDay ? " (half day)" : "") + (l.reason ? " · " + l.reason : "")),
    React.createElement(
      "span",
      { style: { display: "flex", gap: 6, alignItems: "center" } },
      llqaPill((l.status === "pending" || !l.status ? "waiting for the office" : l.status === "rejected" ? "not approved" : l.status === "cancelled" ? "cancelled by the office" : l.status) + (l.status === "approved" && l.pay ? " · " + l.pay : ""), l.status === "approved" ? c.success : l.status === "rejected" ? c.danger : l.status === "cancelled" ? c.textSec : c.warn, null, "s"), // v76
      (l.status || "pending") === "pending" && !((llqaAttView() || {})[String(l.teacherId)] || []).some((h) => h && String(h.leaveId || "") === String(l.id)) // (a day of it already in the attendance: the office's)
        ? llqaMini("Take back", () =>
            llqaConfirm("Take back this request (" + (l.type || "leave") + ", " + llqaRangeLabel(l.from, l.to) + ")?", () => {
              const ctx = LLQAApp.ctx;
              if (typeof ctx.setLeaves !== "function") return;
              ctx.setLeaves((prev) => (prev || []).map((x) => (x && String(x.id) === String(l.id) && (x.status || "pending") === "pending" ? { ...x, status: "cancelled", cancelledBy: "teacher", cancelledAt: new Date().toISOString() } : x)));
              llqaToast({ kind: "info", ttl: 6000, text: "✓ Your request is taken back. The office sees it too." });
            }, { yes: "Take back", title: "Leave" }),
          { key: "tb", tone: "warn" })
        : null,
    ),
  );
const llqaMyLeaves = (u) => {
  const today = todayPK();
  const mine = (LLQAApp.ctx.leaves || [])
    .filter((l) => l && !l._syn && String(l.teacherId) === String(u.teacherId) && (l.status !== "cancelled" || (l.cancelledBy && l.cancelledBy !== "teacher")) && (l.to || l.from) >= llqaAddDays(today, -7))
    .sort((a, b) => String(a.from).localeCompare(String(b.from)));
  if (!mine.length) return null;
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { color: c.textSec, fontSize: 11, fontWeight: 700, marginBottom: 4 } }, "Your leave"),
      ...mine.map(llqaTLeaveRow),
    ],
    { key: "myleave" },
  );
};
const LLQATeacherLeaveModal = ({ onClose }) => {
  const ctx = LLQAApp.ctx;
  const u = ctx.user || {};
  const types = typeof LEAVE_TYPES !== "undefined" ? LEAVE_TYPES : ["Sick Leave", "Casual Leave", "Annual Leave", "Emergency Leave"];
  const [f, setF] = useState({ type: types[0], from: todayPK(), to: todayPK(), halfDay: false, reason: "", contact: "" });
  const t = (ctx.teachers || []).find((x) => String(x.id) === String(u.teacherId)) || { id: u.teacherId, name: u.name };
  let n = 0;
  if (f.from && (!f.to || f.to >= f.from))
    llqaDatesIn(f.from, f.to || f.from, 31).forEach((d) => {
      if (!llqaHolidayOn(d, "holiday")) n += llqaClassesOn(d, [t], ctx.students, ctx.dailyProgress).filter((it) => !it.onLeave && !it.quit).length;
    });
  const send = () => {
    if (!f.from || (f.to && f.to < f.from)) {
      llqaSay("Please check the dates — the last day can't be before the first.", ["From", "To"]); // v79: a notice, not a browser pop-up
      return;
    }
    {
      // v79: days they already asked for (or have) are refused
      const bad = llqaLeaveCheck(t.id, "You", f).replace(/^You already has /, "You already have ");
      if (bad) {
        llqaSay(bad, ["From", "To"]);
        return;
      }
    }
    if (typeof ctx.setLeaves !== "function") {
      alert("Leave can't be requested from here.");
      return;
    }
    const days = f.halfDay ? 0.5 : (llqaDays(f.from, f.to || f.from) || 0) + 1;
    const rec = {
      id: llqaNewNum(),
      teacherId: t.id,
      teacherName: t.name || u.name || "",
      type: f.type,
      from: f.from,
      to: f.to || f.from,
      days,
      reason: f.reason.trim(),
      status: "pending",
      halfDay: !!f.halfDay,
      contact: f.contact.trim(),
      substitute: "",
      docUrl: "",
      requestedBy: "teacher",
      requestedAt: new Date().toISOString(),
    };
    ctx.setLeaves((prev) => [...(prev || []), rec]);
    onClose();
    llqaToast({ kind: "info", ttl: 7000, text: "✓ Leave request sent (" + llqaRangeLabel(rec.from, rec.to) + "). You'll see it approved here; your classes will be given to a substitute." });
  };
  return llqaShell(
    "🏖 Request leave",
    (t.name || "") + " · the admin is told at once and approves with one click",
    React.createElement(
      "div",
      null,
      React.createElement(Inp, { label: "Type", value: f.type, onChange: (v) => setF({ ...f, type: v }), options: types }),
      React.createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" } },
        React.createElement(Inp, { label: "From", type: "date", value: f.from, onChange: (v) => setF({ ...f, from: v, to: !f.to || f.to < v ? v : f.to }) }),
        React.createElement(Inp, { label: "To", type: "date", value: f.to, onChange: (v) => setF({ ...f, to: v }) }),
      ),
      React.createElement(
        "label",
        { style: { display: "flex", gap: 8, alignItems: "center", color: c.text, fontSize: 12, cursor: "pointer", marginBottom: 10 } },
        React.createElement("input", { type: "checkbox", checked: f.halfDay, onChange: (e) => setF({ ...f, halfDay: e.target.checked }) }),
        "Half day only",
      ),
      React.createElement(Inp, { label: "Reason", value: f.reason, onChange: (v) => setF({ ...f, reason: v }) }),
      React.createElement(Inp, { label: "Contact while away (optional)", value: f.contact, onChange: (v) => setF({ ...f, contact: v }) }),
      React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 600, marginBottom: 6 } }, "Your paid leave this year: " + llqaLeaveBalText(t, (f.from || todayPK()).slice(0, 4))), // v78
      React.createElement("div", { style: { color: c.textSec, fontSize: 11 } }, n + " of your class" + (n === 1 ? "" : "es") + " fall in these days. Paid or unpaid is decided when it's approved."), // v76
    ),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("Send request", send, { key: "ok", big: true, solid: true, tone: "accent" }),
    ],
    { onClose, width: 480 },
  );
};
// One-click approve from the admin's notice (as the Leave Mgmt ✓ does).
const llqaApproveTeacherLeave = (id, pay) => {
  // v76: approved as paid or unpaid leave (the paid-leave limit is checked; days already marked follow it)
  const e = llqaLeaveDecide(id, "approved", pay === "unpaid" ? "unpaid" : "paid");
  if (e && e !== "cancel") llqaToast({ kind: "info", text: e });
  return !e;
};

/* ============================================================
   v67 — Part 6: logic. Timetable: make-up classes, teachers'
   daily schedules, smart teacher matching, capacity heatmap.
   Sales: leads & follow-ups, revenue & churn, step-by-step fee
   reminders, win-back and referral rewards. A tab running an
   older version stops its automatic work.
   ============================================================ */
// Settings (settings/automation) with their defaults.
const LLQA_V67_DEFAULTS = {
  makeupPolicy: { teacherLeave: true, excused: true, absent: false, holiday: false },
  makeupDays: 14,
  feeStages: [0, 5, 12, 20],
  winback: [14, 45, 90],
  winbackOffer: "",
  referralReward: 10,
  fx: {},
};
const llqaOpt = (k) => {
  const a = LLQAApp.ctx.automation || {};
  return a[k] != null ? a[k] : LLQA_V67_DEFAULTS[k];
};
const llqaSetOpt = (patch) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setAutomation !== "function") return false;
  ctx.setAutomation((prev) => ({ ...(prev || {}), ...patch }));
  return true;
};
const llqaPad2 = (n) => String(n).padStart(2, "0");
const llqaHm = (min) => llqaPad2(Math.floor(min / 60)) + ":" + llqaPad2(min % 60);
// "0500 PM" (as saved in schedules) from minutes after midnight
const llqaUsTime = (min) => {
  const h = Math.floor(min / 60);
  let dh = h % 12;
  if (dh === 0) dh = 12;
  return llqaPad2(dh) + llqaPad2(min % 60) + " " + (h >= 12 ? "PM" : "AM");
};
const llqaZoneShort = (tz) => {
  const z = llqaZoneLabel(tz) || "";
  return z ? z + " time" : "family time";
};

/* ---------- message templates (v67) ---------- */
(() => {
  const fam = [
    ["makeupBooked", "Make-up class booked",
      "Assalamu Alaikum {parent}, {student}'s make-up class is booked for {makeupWhen} ({zone} time) with {teacher}. JazakAllah Khair!", "ctx"],
    ["feeOverdue", "Fee reminder — overdue",
      "Assalamu Alaikum {parent}, a reminder that {student}'s fee ({fee}) is now overdue. Please send it when you can and let us know. JazakAllah Khair!"],
    ["feeFirm", "Fee reminder — second notice",
      "Assalamu Alaikum {parent}, {student}'s fee ({fee}) is still unpaid. Please clear it this week so classes continue without a break. If anything is difficult, just reply and we'll work it out together. JazakAllah Khair!"],
    ["feeFinal", "Fee reminder — final notice",
      "Assalamu Alaikum {parent}, this is a final reminder: {student}'s fee ({fee}) is unpaid. If it isn't cleared by {deadline}, classes will be paused until it is. Please reply if you need help. JazakAllah Khair!"],
    ["winBack1", "Win-back — we miss you",
      "Assalamu Alaikum {parent}, we miss {student} at {academy}! If the timing or anything else didn't suit you, reply and we'll find a better fit. JazakAllah Khair!"],
    ["winBack2", "Win-back — offer",
      "Assalamu Alaikum {parent}, we'd love to have {student} back. {offer}Reply and we'll book a time that suits you. JazakAllah Khair!"],
    ["winBack3", "Win-back — last check-in",
      "Assalamu Alaikum {parent}, checking in one last time — {student} is always welcome back at {academy}. Reply anytime and we'll set it up. JazakAllah Khair!"],
    ["referralThanks", "Referral reward — thank you",
      "Assalamu Alaikum {parent}, JazakAllah Khair for referring {referred} to {academy}! As a thank-you, {reward} comes off {student}'s next fee.", "ctx"],
    ["leadWelcome", "New inquiry — welcome",
      "Assalamu Alaikum {parent}, thank you for your interest in {academy}! We offer a free trial with a qualified teacher at a time that suits you. Which days and times work best for {student}?", "ctx"],
    ["leadFollowUp", "Inquiry — follow-up",
      "Assalamu Alaikum {parent}, following up about {student}'s classes at {academy}. Shall we book the free trial? Just reply with a day and time that suit you.", "ctx"],
  ];
  const staff = [
    ["teacherDay", "Teachers — your classes",
      "Assalamu Alaikum {name}, your classes for {day} (Pakistan time):\n{classes}\n\nJazakAllah Khair!", "staff"],
    ["makeupTeacher", "Teachers — make-up class",
      "Assalamu Alaikum {name}, a make-up class is booked with you: {makeupPkt} (Pakistan time) — {student}. It is in your Today's Classes. JazakAllah Khair!", "staff"],
  ];
  const have = new Set(LLQA_TEMPLATES.map((x) => x[0]));
  const at = LLQA_TEMPLATES.findIndex((x) => x[0] === "custom");
  LLQA_TEMPLATES.splice(at < 0 ? LLQA_TEMPLATES.length : at, 0, ...fam.filter((x) => !have.has(x[0])));
  staff.filter((x) => !have.has(x[0])).forEach((x) => LLQA_TEMPLATES.push(x));
})();

/* ---------- make-up classes ---------- */
const LLQA_MAKEUP_WHY = { teacherLeave: "Teacher on leave", excused: "Excused absence", absent: "Absent", holiday: "Holiday", other: "Arranged" };
const llqaMakeups = () => (LLQAApp.ctx.makeups || []).filter((m) => m && m.id);
const llqaMakeupPolicy = () => ({ ...LLQA_V67_DEFAULTS.makeupPolicy, ...((LLQAApp.ctx.automation || {}).makeupPolicy || {}) });
// Why a class is owed as a make-up (null = not owed).
const llqaMissedWhy = (it, pol) => {
  if (!it || !it.stu || it.quit || it.onLeave || it.makeup) return null;
  if (it.holiday) return pol.holiday ? "holiday" : null;
  if (it.off || (it.tLeave && !it.covered && !it.kept && !it.entry)) return pol.teacherLeave ? "teacherLeave" : null;
  const a = String((it.entry && it.entry.attended) || "").toLowerCase();
  if (a === "excused") return pol.excused ? "excused" : null;
  if (a === "absent") return pol.absent ? "absent" : null;
  return null;
};
// Classes owed as make-ups: the last 2 weeks (and classes already set "off"
// for the next 2 days), minus those booked, done or waived.
const llqaMakeupOwed = (today) => {
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  return llqaCached(
    "owed:" + t,
    [ctx.teachers, ctx.students, ctx.dailyProgress, ctx.covers, ctx.leaves, ctx.calendar, ctx.makeups, ctx.automation, llqaLen(ctx.dailyProgress), llqaLen(ctx.covers), llqaLen(ctx.makeups)],
    () => {
      const pol = llqaMakeupPolicy();
      const back = Math.max(1, Math.min(60, Number(llqaOpt("makeupDays")) || 14));
      const taken = new Set(llqaMakeups().map((m) => m.missedKey).filter(Boolean));
      const out = [];
      llqaDatesIn(llqaAddDays(t, -back), llqaAddDays(t, 2)).forEach((date) => {
        const ahead = date >= t;
        llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((it) => {
          if (ahead && !it.off) return; // later classes: only those already set "class off"
          const why = llqaMissedWhy(it, pol);
          if (!why) return;
          const key = date + "|" + it.key;
          if (taken.has(key)) return;
          out.push({ key, date, it, why, stu: it.stu });
        });
      });
      return out.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.it.min - b.it.min);
    },
  );
};
// Teachers busy at each slot of a Pakistan date: their own classes (unless
// covered by someone else, off, a holiday, or the student is away), the
// classes they cover, and make-ups.
const llqaBusyIndex = (date) => {
  const ctx = LLQAApp.ctx;
  return llqaCached(
    "busy:" + date,
    [ctx.teachers, ctx.students, ctx.dailyProgress, ctx.covers, ctx.makeups, ctx.leaves, ctx.calendar, llqaLen(ctx.makeups), llqaLen(ctx.covers), llqaClockAuto(), Math.floor(Date.now() / 1800000)],
    () => {
      const busy = new Set();
      llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((x) => {
        if (x.holiday || x.off || x.onLeave || x.quit) return;
        if (x.covered) busy.add(String(x.cover.coverId) + "|" + x.slot);
        else busy.add(String(x.teacherId) + "|" + x.slot);
      });
      return busy;
    },
  );
};
// The family's date, Timetable row (their weekday) and clock for a Pakistan date + slot.
const llqaFamAt = (date, slot, tz) => {
  const B = LLQABooking;
  const diff = 300 - B.offsetAt(tz, new Date(llqaDayStart(date) + llqaSlotMin(slot) * 60000)); // v98: at that time (it was the clock at noon)
  const famMin0 = llqaSlotMin(slot) - diff;
  const back = famMin0 < 0 ? -1 : famMin0 >= 1440 ? 1 : 0;
  const famMin = ((famMin0 % 1440) + 1440) % 1440;
  const famDate = llqaAddDays(date, back);
  return { famDate, rowDay: llqaWeekday(famDate), famMin, famTime: B.fmt12(llqaHm(famMin)), time: llqaUsTime(famMin) };
};
// Times for a make-up: the next week, inside the teacher's own Timetable
// (shift days and slots), when they are free, not on leave, not a holiday,
// on a day the student has no class, between 8 AM and 9:30 PM for the family,
// closest to the usual class time; the usual teacher first.
const llqaMakeupOptions = (stu, opt) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  const o = opt || {};
  const today = o.today || todayPK();
  const tz = (stu && (B.timezoneFor(stu.country, stu.state) || stu.tz)) || "";
  if (!stu) return { error: "Student not found.", list: [] };
  if (!tz) return { error: "No time zone for " + stu.name + " — set their State / Province first.", list: [] };
  const rows = llqaRowsOf(stu);
  const usual = rows.map((r) => parseUSTime(r.time)).filter(Boolean).map((p) => p.hour * 60 + p.minute);
  // v93: the usual teacher is the one of the missed class; without one, any of the student's teachers (a subject student can have several)
  const names = llqaTeachersOf(stu);
  const was = (o.missed && o.missed.it && o.missed.it.teacher) || "";
  const mine = names.includes(was) ? [was] : names;
  const own = llqaAnd(mine, "or");
  const subs = Array.isArray(stu.specificSubject) ? stu.specificSubject : [];
  const ok = llqaDeptOk(stu.course === "Subject" ? "Subject" : "Quran", mine.length === 1 ? llqaClassSubs(subs, (ctx.teachers || []).find((t) => t && t.name === mine[0])) : subs);
  const pool = (ctx.teachers || []).filter((t) => t && B.isActive(t) && (mine.includes(t.name) || ok(t)) && (o.anyTeacher || !mine.length || mine.includes(t.name)));
  const nowMin = o.nowMin != null ? o.nowMin : llqaNowPkMin();
  const all = [];
  for (let k = 0; k <= (o.days || 7); k++) {
    const date = llqaAddDays(today, k);
    if (llqaHolidayOn(date, "holiday")) continue;
    const day = llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress);
    // one class a day for a student (one class log a day); v98: the make-up that is being moved doesn't count
    if (day.some((x) => x.stu && String(x.stu.id) === String(stu.id) && !x.off && !x.holiday && !(o.moving && x.makeup && x.makeup.id === o.moving))) continue;
    // v93: nor at the time of the same child's other class (Quran and a subject: two records)
    const other = new Set(B.childOther(stu).map((x) => String(x.id)));
    const taken = new Set(other.size ? day.filter((x) => x.stu && other.has(String(x.stu.id)) && !x.off && !x.holiday).map((x) => x.slot) : []);
    const busy = llqaBusyIndex(date);
    const then = new Map(llqaTeachersOn(date).map((t) => [String(t.id), t])); // v98: the Timetable of that date
    pool.forEach((t) => {
      if (llqaLeaveOn(t, date)) return;
      const seen = new Set();
      B.shiftsOf(t).forEach((sh) =>
        TT_DATA[sh].slots.forEach((slot) => {
          if (seen.has(slot)) return;
          seen.add(slot);
          if (k === 0 && llqaSlotMin(slot) <= nowMin + 60) return; // today: at least an hour ahead
          if (busy.has(String(t.id) + "|" + slot) || taken.has(slot)) return;
          const f = llqaFamAt(date, slot, tz);
          if (f.famMin < 480 || f.famMin > 1290) return;
          if (!B.inShift(t, f.rowDay, slot)) return; // not a working slot
          const cell = B.rawCell(then.get(String(t.id)) || t, f.rowDay, slot); // v98: nothing written there is free (a shift ticked later was never offered)
          if (typeof cell === "string" && cell && cell !== "F") return;
          const dist = usual.length ? Math.min(...usual.map((u) => Math.abs(u - f.famMin))) : 0;
          all.push({ date, slot, t, f, dist, own: mine.includes(t.name), tz });
        }),
      );
    });
  }
  all.sort((a, b) => b.own - a.own || a.dist - b.dist || String(a.date).localeCompare(String(b.date)) || a.slot.localeCompare(b.slot));
  // the best time on each day first, then the rest — a choice of days, not a wall of times
  const pick = [];
  const days = new Set();
  all.forEach((x) => {
    if (pick.length < 6 && !days.has(x.date)) {
      days.add(x.date);
      pick.push(x);
    }
  });
  all.forEach((x) => {
    if (pick.length < (o.max || 10) && !pick.includes(x)) pick.push(x);
  });
  return { list: pick.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.slot.localeCompare(b.slot)), own, tz };
};
const llqaMakeupWhen = (m) => (m ? llqaDateLabel(m.famDate || m.date) + " at " + (m.famTime || "") : "");
const llqaMakeupPkt = (m) => (m ? llqaDateLabel(m.date) + " " + LLQABooking.fmt12(m.slot) : "");
// Book a make-up (checked again first: the Timetable may have changed).
const llqaBookMakeup = (stu, x, missed, note) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setMakeups !== "function") return { error: "Make-ups can't be saved here." };
  if (!stu || !x) return { error: "Pick a time first." };
  if (llqaBusyIndex(x.date).has(String(x.t.id) + "|" + x.slot)) return { error: x.t.name + " is no longer free then — pick another time." };
  if (llqaLeaveOn(x.t, x.date)) return { error: x.t.name + " is on leave that day." };
  // v100: the missed class stands on every office computer: two people arranged a make-up each, and the child had two
  const key = missed ? String(missed.key || "") : "", pre = "mk-" + key.replace(/[^\w-]+/g, "_").slice(0, 120) + "-";
  const has = key ? (ctx.makeups || []).find((m) => m && m.status === "booked" && m.missedKey === key && String(m.id) !== String(missed.moving || "")) : null;
  if (has) return { error: "This class has its make-up already: " + llqaMakeupWhen(has) + " with " + has.teacher + (has.by ? " (arranged by " + has.by + ")" : "") + "." };
  const u = ctx.user || {};
  const rec = {
    id: key ? pre + (1 + Math.max(-1, ...(ctx.makeups || []).filter((m) => m && String(m.id).startsWith(pre)).map((m) => Number(String(m.id).slice(pre.length)) || 0))) : llqaUid("mk"),
    sid: stu.id,
    student: stu.name || "",
    parent: stu.parent || "",
    course: stu.course || "",
    country: stu.country || "",
    state: stu.state || "",
    teacherId: x.t.id,
    teacher: x.t.name,
    date: x.date,
    slot: x.slot,
    rowDay: x.f.rowDay,
    famDate: x.f.famDate,
    famTime: x.f.famTime,
    time: x.f.time,
    tz: x.tz || stu.tz || "",
    status: "booked",
    reason: missed ? missed.why : "other",
    missedDate: missed ? missed.date : "",
    missedKey: missed ? missed.key : "",
    note: note || "",
    by: u.name || u.role || "",
    at: new Date().toISOString(),
  };
  // v93: pressed twice: once
  const same = (m) => m && m.status === "booked" && m.date === rec.date && m.slot === rec.slot && (String(m.sid) === String(rec.sid) || String(m.teacherId) === String(rec.teacherId));
  ctx.setMakeups((prev) => ((prev || []).some(same) ? prev : [...(prev || []), rec]));
  return { rec };
};
const llqaSetMakeup = (id, patch) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setMakeups !== "function") return false;
  ctx.setMakeups((prev) => (prev || []).map((m) => (m && m.id === id ? { ...m, ...patch } : m)));
  return true;
};
// Not owed after all (e.g. the family didn't want one): never suggested again.
const llqaWaiveMissed = (missed, why) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setMakeups !== "function" || !missed) return false;
  const u = ctx.user || {};
  const s = missed.stu || {};
  const id = "mkw-" + String(missed.key).replace(/[^\w-]/g, "_"); // v93: one entry for one missed class, whoever presses it, however often
  ctx.setMakeups((prev) => [
    ...(prev || []).filter((m) => !(m && m.id === id)),
    { id, sid: s.id, student: s.name || "", status: "waived", reason: missed.why, missedDate: missed.date, missedKey: missed.key, note: why || "", by: u.name || u.role || "", at: new Date().toISOString() },
  ]);
  return true;
};
// booked → done (class logged) / not logged (date passed) / upcoming
const llqaMakeupState = (m, today) => {
  if (!m) return "";
  if (m.status !== "booked") return m.status;
  const t = today || todayPK();
  const logged = llqaClsEntry(llqaDpIndex(LLQAApp.ctx.dailyProgress), m.sid, m.date, m.slot); // v73: that class, not any class of the day
  if (logged) return String(logged.attended || "").toLowerCase() === "absent" ? "absent" : "done";
  return m.date < t ? "missing" : m.date === t ? "today" : "upcoming";
};
// Make-up classes as entries of a day's class list (same shape as Timetable classes).
const llqaMakeupItems = (date, tById, byId, dpx, holiday) =>
  ((LLQAApp.ctx && LLQAApp.ctx.makeups) || [])
    .filter((m) => m && m.status === "booked" && m.date === date)
    .map((m) => {
      const stu = byId.get(String(m.sid)) || null;
      const t = tById.get(String(m.teacherId)) || { id: m.teacherId, name: m.teacher };
      const tLeave = llqaLeaveOn(t, date);
      const rec = llqaCoverOn(date, m.teacherId, m.rowDay, m.slot, m.sid, m.id);
      const stale = !!rec && rec.leaveId != null && rec.leaveId !== "" && !(tLeave && llqaSameLeave(tLeave, rec.leaveId));
      const cover = stale ? null : rec;
      const hasSub = !!(cover && cover.coverId != null && cover.coverId !== "");
      const subAway = hasSub && !!llqaLeaveOn(tById.get(String(cover.coverId)) || { id: cover.coverId, name: cover.cover }, date);
      const country = (stu && stu.country) || m.country || "";
      const onLeave = llqaStuAwayOn(stu, m.famDate || llqaFamDate(date, m.rowDay)); // v73.1; v99: the family's own days
      return {
        key: "mk|" + m.id,
        teacherId: m.teacherId,
        teacher: m.teacher,
        rowDay: m.rowDay,
        slot: m.slot,
        min: llqaSlotMin(m.slot),
        cell: {
          s: m.student || (stu && stu.name) || "",
          a: stu ? String(parseInt(stu.age, 10) || "") : "",
          c: m.course || (stu && stu.course) || "",
          sub: (m.course || (stu && stu.course)) === "Subject" ? llqaSubjects(stu) : "", // v93: a cover for a make-up knows the subject too
          l: m.parent || (stu && stu.parent) || "",
          t: (m.time || "") + (country === "USA" ? " USA" : country === "Canada" ? " CA" : ""),
          country,
          state: (stu && stu.state) || m.state || "",
          phone: (stu && stu.phone) || "",
          f: [],
          sid: m.sid,
          day: m.rowDay,
        },
        tz: m.tz || "",
        famTime: m.famTime || "",
        stu,
        entry: stu ? llqaClsEntry(dpx, stu.id, date, m.slot) : null, // v73
        onLeave,
        quit: !!stu && stu.status === "quit",
        tLeave,
        cover,
        covered: hasSub && !subAway,
        subAway,
        off: !!(cover && cover.cancelled),
        kept: !!(cover && cover.keep),
        holiday,
        by: hasSub && !subAway ? (tById.get(String(cover.coverId)) || {}).name || cover.cover : m.teacher,
        makeup: m,
      };
    });

/* ---------- v98: two classes at one time ---------- */
// A teacher with two students, or a child with two teachers, at the same real time. Every booking window refuses it in the
// weekly Timetable. It still came about from the single classes (a make-up, a substitute's class) on a time that got a weekly
// class afterwards, and from two computers in the same moment, and nobody was told. Now the windows say it before the class
// is booked, and every office computer looks at the coming classes and says what is left.

// who takes a class on its date: a teacher's id, "" (nobody yet), null (no class that day)
const llqaTaker = (it) => (it.holiday || it.off || it.onLeave || it.quit ? null : it.covered ? String(it.cover.coverId) : (it.tLeave && !it.kept) || it.left ? "" : String(it.teacherId));
// one child, also with two records (Quran and a subject)
const llqaKidKey = (it) => {
  const s = it.stu, cell = it.cell || {}, n = llqaNameKey((s && s.name) || cell.s), p = llqaNameKey((s && s.parent) || cell.l);
  return n && p ? n + "|" + p : s && s.id != null ? "#" + s.id : "";
};
const llqaSingleName = (it) => ((it.stu && it.stu.name) || it.cell.s || "a student") + "'s " + (it.makeup ? "make-up class" : it.covered ? "class (as the substitute for " + it.teacher + ")" : "class");
// the single classes from today on: make-ups and substitutes' classes, each with the teacher who really takes it
const llqaSingles = () => {
  const ctx = LLQAApp.ctx || {}, today = llqaToday();
  return llqaCached("singles", [ctx.teachers, ctx.students, ctx.covers, ctx.makeups, ctx.leaves, ctx.calendar, today, llqaClockAuto()], () => {
    const dates = new Set();
    (ctx.makeups || []).forEach((m) => m && m.status === "booked" && m.date >= today && dates.add(m.date));
    (ctx.covers || []).forEach((x) => x && x.date >= today && !x.cancelled && x.coverId != null && x.coverId !== "" && dates.add(x.date));
    return [...dates].sort().slice(0, 90).flatMap((date) =>
      llqaClassesOn(date, ctx.teachers || [], ctx.students || [], ctx.dailyProgress)
        .filter((it) => (it.makeup || it.covered) && llqaTaker(it))
        .map((it) => ({ date, slot: it.slot, tid: llqaTaker(it), kid: llqaKidKey(it), it })),
    );
  });
};
const llqaDayShort = (d) => llqaDateLabel(d).replace(/^\w+,? /, ""); // "14 Mar"
const llqaIsOver = (date, it) => date < llqaToday() || (date === llqaToday() && it.min + 30 <= llqaNowPkMin());
// What a weekly class at this time (the family's day and clock) would meet: [{k, short, text}]
// "single": the teacher has a single class then on one date · "child": the child has one · "later": the time is free only
// until a clock change
const llqaMeets = (t, day, time, tz, stu) => {
  const B = LLQABooking, out = [];
  if (!t || !tz || !day || !time) return out;
  const id = stu ? (stu.editingId != null ? stu.editingId : stu.id) : null;
  const kid = stu ? llqaKidKey({ stu: { id, name: stu.name, parent: stu.parent } }) : "";
  llqaSingles().forEach((x) => {
    const sameT = x.tid === String(t.id), sameK = !!kid && x.kid === kid;
    if ((!sameT && !sameK) || llqaIsOver(x.date, x.it)) return;
    const pk = B.toPkt(day, time, tz, new Date(llqaDayStart(x.date) + llqaSlotMin(x.slot) * 60000)); // where the class is on that date
    if (!pk || pk.slot !== x.slot || pk.pktDay !== llqaWeekday(x.date)) return;
    out.push({
      k: sameK ? "child" : "single", date: x.date, it: x.it,
      short: "not on " + llqaDayShort(x.date) + " (" + (x.it.makeup ? "make-up" : "substitute") + ")",
      text: llqaDateLabel(x.date) + " " + B.fmt12(x.slot) + " PKT: " + (sameK ? "the child already has a make-up or a class with a substitute (" + x.it.by + ")" : t.name + " already has " + llqaSingleName(x.it)),
    });
  });
  const l = B.laterClash(t, day, time, tz, stu && id != null ? { id, name: stu.name, parent: stu.parent } : null);
  if (l) {
    const from = todayPK(l.date), to = l.until ? llqaAddDays(todayPK(l.until), -1) : "", brief = l.weeks < 6; // the USA changes two or three weeks before the UK
    const his = l.off ? "outside " + t.name + "'s shift" : "the time of " + l.who + "'s class with " + t.name;
    out.push({
      k: "later", date: l.date, off: !!l.off, brief,
      short: (brief ? "not " + llqaDayShort(from) + " – " + llqaDayShort(to) : "free until " + llqaDayShort(from)) + (l.off ? (brief ? " (outside the shift)" : ", then outside the shift") : brief ? " (" + l.who + ")" : ", then " + l.who),
      text: "from " + llqaDateLabel(from) + (to ? " to " + llqaDateLabel(to) : "") + " (clocks change in " + llqaZoneLabel(l.zone) + ") this class would be at " + B.fmt12(l.slot) + " PKT, " + his +
        (brief ? ". For these " + (l.weeks === 1 ? "days" : l.weeks + " weeks") + " it stays at its old Pakistan time, an hour off for the family, unless you change it" : ""),
    });
  }
  return out;
};
// before a weekly class goes on a date that already has a single class: asks. items: [{day, time, teacher}]
// → null (not booked), or what to do after saving: the window that moves the make-up comes next
const llqaMeetsOk = (items, stu, tz) => {
  const B = LLQABooking, list = (LLQAApp.ctx || {}).teachers || [];
  const l = (items || []).flatMap((it) => llqaMeets(B.byName(list, it.teacher), it.day, it.time, tz, stu)).filter((x) => x.k !== "later");
  if (!l.length) return () => {};
  const mk = l.filter((x) => x.it.makeup).map((x) => x.it.makeup);
  if (
    !confirm(
      "This time is free in the weekly Timetable, but not on every date:\n\n" + l.slice(0, 6).map((x) => "• " + x.text).join("\n") + (l.length > 6 ? "\n• and " + (l.length - 6) + " more" : "") +
        "\n\nOne of the two must move for that day. Book the weekly class?" + (mk.length === 1 ? " The window to move the make-up opens next." : " You get a notice with a button for each."),
    )
  )
    return null;
  return () => {
    if (mk.length === 1) setTimeout(() => !LLQAUI.modal && llqaOpen("makeup", { studentId: mk[0].sid, moving: mk[0] }), 900);
  };
};
// the same for many classes at once (all students of a teacher, Copy Monday): lines for the question before it is done.
// list: [{t, day, time, tz, stu}]
const llqaMeetsLines = (list) => {
  const l = (list || []).flatMap((x) => llqaMeets(x.t, x.day, x.time, x.tz, x.stu).map((m) => ({ ...m, name: (x.stu && x.stu.name) || "" })));
  const one = l.filter((x) => x.k !== "later"), later = l.filter((x) => x.k === "later");
  return (
    (one.length ? "• ⚠ Not on every date (you will get a notice with a button for each):\n" + one.slice(0, 5).map((x) => "    " + x.text + " (" + x.name + ")").join("\n") + (one.length > 5 ? "\n    and " + (one.length - 5) + " more" : "") + "\n" : "") +
    (later.length ? "• ⚠ " + llqaMany(later.length, "class", "classes") + " will need a new time after a clock change: " + later.slice(0, 4).map((x) => x.name + " (" + x.short + ")").join("; ") + (later.length > 4 ? " and " + (later.length - 4) + " more" : "") + ".\n" : "")
  );
};
// brothers and sisters with a class at the same time (many families want that, others share one device)
const llqaKinAt = (p, pk) => {
  const B = LLQABooking, n = llqaNameKey(p && p.name);
  return !pk ? [] : llqaFamilyOf(p, (LLQAApp.ctx || {}).students).filter((s) => llqaNameKey(s.name) !== n).filter((s) => {
    const tz = B.timezoneFor(s.country, s.state) || s.tz;
    return tz && llqaRowsOf(s).some((r) => { const k = B.toPkt(r.day, r.time, tz); return k && k.pktDay === pk.pktDay && k.slot === pk.slot; });
  });
};

// Every double booking that is there: every week, or on a coming date with a single class.
// → [{key, who, date ("" = every week), slot, sides: [{sid, name, how, teacher, it}], text}]
const llqaClashes = () => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking, out = new Map();
  const add = (who, date, day, slot, sides) => {
    const when = (date ? llqaDateLabel(date) : "Every " + day) + " " + B.fmt12(slot) + " PKT";
    const side = (x) => x.name + " (" + (x.how === "weekly" ? "weekly class" : x.how) + (who === "child" ? " with " + x.teacher : "") + ")";
    const key = who + "|" + (date || day) + "|" + slot + "|" + sides.map((x) => (x.sid || x.name) + x.how + x.teacher).sort().join("|");
    if (!out.has(key))
      out.set(key, { key, who, date, slot, sides, text: when + ": " + (who === "teacher" ? sides[0].teacher + " has two classes: " + sides.map(side).join(" and ") : sides[0].name + " has two classes: " + sides.map((x) => (x.how === "weekly" ? "weekly" : x.how) + " with " + x.teacher).join(" and ")) + "." });
  };
  B.doubles(ctx.teachers || [], ctx.students || []).forEach((x) =>
    add(x.who, "", x.pktDay, x.slot, x.cells.slice(0, 2).map((y) => ({ sid: y.cell.sid, name: y.cell.s, how: "weekly", teacher: y.teacher }))));
  const side = (it) => ({ sid: it.stu ? it.stu.id : it.cell.sid, name: (it.stu && it.stu.name) || it.cell.s, how: it.makeup ? "make-up" : it.covered ? "substitute class" : "weekly", teacher: it.by, it });
  llqaSingles().forEach((x) => {
    if (llqaIsOver(x.date, x.it)) return;
    llqaClassesOn(x.date, ctx.teachers || [], ctx.students || [], ctx.dailyProgress).forEach((y) => {
      if (y === x.it || y.key === x.it.key || y.slot !== x.slot) return;
      const w = llqaTaker(y);
      if (w === null) return;
      const kid = !!x.kid && llqaKidKey(y) === x.kid;
      if (kid) add("child", x.date, "", x.slot, [side(x.it), side(y)]);
      else if (w && w === x.tid) add("teacher", x.date, "", x.slot, [side(x.it), side(y)]);
    });
  });
  return [...out.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.slot).localeCompare(b.slot));
};
// what can be done about one, one button a class
const llqaClashActs = (x) => {
  const two = (y) => String(y.name || "").split(" ").slice(0, 2).join(" ");
  return x.sides.map((y) => {
    const first = x.sides.some((z) => z !== y && z.name !== y.name && two(z) === two(y)) ? y.name : two(y);
    if (y.it && y.it.makeup) return { label: "Move " + first + "'s make-up", run: () => llqaOpen("makeup", { studentId: y.it.makeup.sid, moving: y.it.makeup }) };
    if (y.it && y.it.covered) {
      const o = llqaCoverOptions(y.it, x.date)[0];
      return o
        ? { label: "Give " + first + " to " + o.t.name, run: () => {
            if (llqaAssignCover(y.it, x.date, o.t, false)) llqaToast({ kind: "covers", key: "covers", covers: [llqaCoverRecord(y.it, x.date, { coverId: o.t.id, cover: o.t.name })], text: "🔁 " + o.t.name + " takes " + y.name + "'s class on " + llqaDateLabel(x.date) + ". Tell the substitute and the family?" });
          } }
        : { label: "Leave Cover", run: () => llqaGo("timetable", "leavecover") };
    }
    return y.sid != null && y.sid !== "" && llqaFindStudent(y.sid) ? { label: "Change " + first + "'s classes", run: () => llqaOpen("reschedule", { studentId: y.sid }) } : null;
  }).filter(Boolean);
};
// The notices follow what is there: a solved one goes away by itself, one that was closed comes back the next day.
const llqaClashWatch = (state) => {
  const ctx = LLQAApp.ctx || {};
  if (LLQA_RUNNER || !ctx.user || !llqaCanManage() || !llqaCanOpen("timetable") || (firebaseConfig && !llqaIsStaffSignIn())) return [];
  if (!llqaReadyFor(["teachers", "students", "covers", "makeups", "leaves", "doc:settings/calendar"])) return null; // not all there, or something is still being saved
  const list = llqaClashes(), day = llqaToday();
  if (state.clashDay !== day) {
    state.clashDay = day;
    state.clash = new Set();
  }
  const keys = new Set(list.map((x) => "clash-" + x.key));
  const gone = LLQAUI.toasts.filter((t) => t.kind === "clash" && t.key !== "clash-many" && !keys.has(t.key));
  if (gone.length || (LLQAUI.toasts.some((t) => t.key === "clash-many") && list.length < 4)) {
    LLQAUI.toasts = LLQAUI.toasts.filter((t) => !gone.includes(t) && !(t.key === "clash-many" && list.length < 4));
    llqaUIChanged();
  }
  const fresh = list.filter((x) => !state.clash.has(x.key));
  fresh.forEach((x) => state.clash.add(x.key));
  if (!fresh.length) return list;
  if (list.length > 3) {
    LLQAUI.toasts = LLQAUI.toasts.filter((t) => t.kind !== "clash");
    llqaToast({ kind: "clash", key: "clash-many", sticky: true, text: "⛔ " + list.length + " double bookings. " + list.slice(0, 3).map((x) => x.text).join(" ") + " One class of each must move.", actions: [{ label: "Show all", run: () => llqaGo("sales", "health"), tone: "danger" }] });
  } else
    fresh.forEach((x) =>
      llqaToast({
        kind: "clash", key: "clash-" + x.key, sticky: true, text: "⛔ " + x.text + " One of the two must move.",
        // a window opened from here and closed without a change: said again after ten minutes
        actions: llqaClashActs(x).map((a) => ({ ...a, run: () => { setTimeout(() => state.clash && state.clash.delete(x.key), 600000); a.run(); } })),
      }),
    );
  return list;
};

/* ---------- teachers' daily schedule ---------- */
// Each teacher's classes on a Pakistan date: their own, the ones they cover,
// make-ups. Not: holidays, classes off, students away, classes someone else
// covers. Classes still needing a teacher are listed apart.
const llqaTeacherDay = (date) => {
  const ctx = LLQAApp.ctx;
  const items = llqaClassesOn(date, ctx.teachers, ctx.students, ctx.dailyProgress);
  const tById = new Map((ctx.teachers || []).map((t) => [String(t.id), t]));
  const holiday = llqaHolidayOn(date, "holiday");
  const by = new Map();
  const needs = [];
  const add = (t, row) => {
    const k = String(t.id);
    if (!by.has(k)) by.set(k, { t, rows: [] });
    by.get(k).rows.push(row);
  };
  if (!holiday)
    items.forEach((it) => {
      if (it.quit || it.onLeave || it.off) return;
      const base = {
        date,
        min: it.min,
        slot: it.slot,
        student: it.cell.s,
        course: (it.cell.c || "") + (it.cell.sub ? " · " + it.cell.sub : ""),
        fam: it.famTime ? it.famTime + " " + llqaZoneShort(it.tz) : "",
        it,
      };
      if (it.covered) {
        const sub = tById.get(String(it.cover.coverId)) || { id: it.cover.coverId, name: it.cover.cover };
        add(sub, { ...base, kind: "cover", note: "cover for " + it.teacher });
        return;
      }
      if (it.tLeave && !it.kept) {
        needs.push(base);
        return;
      }
      const t = tById.get(String(it.teacherId)) || { id: it.teacherId, name: it.teacher };
      add(t, { ...base, kind: it.makeup ? "makeup" : "own", note: it.makeup ? "make-up" : "" });
    });
  const list = [...by.values()]
    .map((x) => ({ ...x, date, rows: x.rows.sort((a, b) => a.min - b.min) }))
    .sort((a, b) => a.rows[0].min - b.rows[0].min || String(a.t.name).localeCompare(String(b.t.name)));
  return { date, holiday, list, needs };
};
// Each teacher's next classes: from now for 24 hours. In the afternoon a Night
// teacher gets tonight's classes (tomorrow's Pakistan date), not last night's.
const llqaTeacherNext = (nowMin) => {
  const today = todayPK();
  const now = nowMin != null ? nowMin : llqaNowPkMin();
  const tomorrow = llqaAddDays(today, 1);
  const a = llqaTeacherDay(today);
  const b = llqaTeacherDay(tomorrow);
  const by = new Map();
  const put = (day, keep) =>
    day.list.forEach((x) => {
      const rows = x.rows.filter((r) => keep(r.min));
      if (!rows.length) return;
      const k = String(x.t.id);
      if (!by.has(k)) by.set(k, { t: x.t, rows: [] });
      by.get(k).rows.push(...rows);
    });
  put(a, (m) => m >= now);
  put(b, (m) => m < now);
  const at = (r) => r.date + " " + llqaHm(r.min);
  const list = [...by.values()]
    .map((x) => ({ ...x, date: x.rows[0].date }))
    .sort((p, q) => at(p.rows[0]).localeCompare(at(q.rows[0])) || String(p.t.name).localeCompare(String(q.t.name)));
  const needs = [...a.needs.filter((r) => r.min >= now), ...b.needs.filter((r) => r.min < now)];
  return { date: today, next: true, from: now, holiday: a.holiday && b.holiday ? a.holiday : null, list, needs };
};
const llqaRowDates = (rows) => [...new Set((rows || []).map((r) => r.date).filter(Boolean))];
// One line per class; classes on two Pakistan dates (the next 24 hours) carry their date.
const llqaDayLines = (rows) => {
  const multi = llqaRowDates(rows).length > 1;
  return rows
    .map((r) => "• " + (multi ? llqaDateLabel(r.date) + " " : "") + LLQABooking.fmt12(r.slot) + " — " + r.student + (r.course ? " (" + r.course + ")" : "") + (r.fam ? " · " + r.fam : "") + (r.note ? " — " + r.note : ""))
    .join("\n");
};
// "Tue 3 Nov" — for night classes (before 8 AM) also the night it is;
// "Tue 3 Nov – Wed 4 Nov" when the classes are on two dates.
const llqaDayTitle = (date, rows) => {
  const ds = llqaRowDates(rows);
  if (ds.length > 1) return llqaDateLabel(ds[0]) + " – " + llqaDateLabel(ds[ds.length - 1]);
  const d = ds[0] || date;
  return rows && rows.length && rows[0].min < 480
    ? llqaDateLabel(d) + " (the night of " + llqaDateLabel(llqaAddDays(d, -1)).split(" ")[0] + "→" + llqaDateLabel(d).split(" ")[0] + ")"
    : llqaDateLabel(d);
};
const llqaDayKey = (t, date) => "tday:" + t.id + ":" + date;
// The WhatsApp queue for a day (a date, or llqaTeacherNext()): one message a
// teacher, never twice (key = teacher + Pakistan date of their first class).
const llqaTeacherDayItems = (dateOrDay, only) => {
  const logx = llqaLogIndex(LLQAApp.ctx.messageLog);
  const day = dateOrDay && typeof dateOrDay === "object" ? dateOrDay : llqaTeacherDay(dateOrDay);
  return day.list
    .filter((x) => (!only || only.includes(String(x.t.id))) && !logx.keys.has(llqaDayKey(x.t, x.date)))
    .map((x) => llqaTeacherDayItem(x));
};
const llqaTeacherDayItem = (x, again) => ({
  student: { name: x.t.name || "Teacher", parent: x.t.name || "", phone: x.t.phone || "", country: "Pakistan" },
  template: "teacherDay",
  key: again ? undefined : llqaDayKey(x.t, x.date),
  extra: { name: x.t.name || "", day: llqaDayTitle(x.date, x.rows), classes: llqaDayLines(x.rows) },
});

/* ---------- smart teacher matching ---------- */
// Asked-for teacher gender: the form's choice, else the notes / flags
// ("female teacher", "female only").
const llqaWantGender = (p) => {
  if (!p) return "";
  if (p.teacherGender === "Female" || p.teacherGender === "Male") return p.teacherGender;
  const txt = [p.notes, ...(Array.isArray(p.f) ? p.f : [])].filter(Boolean).join(" ").toLowerCase();
  if (/female\s*(teacher|only|ustadha)|lady teacher|\bustadha\b/.test(txt)) return "Female";
  if (/(^|[^e])male\s*(teacher|only)/.test(txt)) return "Male";
  return "";
};
// Brothers and sisters: same Parent ID, WhatsApp number or family group.
const llqaFamilyOf = (p, students) => {
  if (!p) return [];
  const me = String(p.editingId != null ? p.editingId : p.id != null ? p.id : "");
  const digits = llqaPhone(p.phone, p.country);
  return (students || []).filter(
    (s) =>
      s && s.status !== "quit" && String(s.id) !== me &&
      ((p.parentId && s.parentId === p.parentId) || (digits && llqaPhone(s.phone, s.country) === digits) || (p.family && s.family && s.family === p.family)),
  );
};
// 0–100 with the reasons: asked gender, teaches a brother / sister, already
// their teacher, last month's scorecard, a lighter timetable, leave coming up.
const llqaMatchScore = (t, p, o) => {
  const ctx = LLQAApp.ctx;
  const today = todayPK();
  const reasons = [];
  let score = 50;
  const want = llqaWantGender(p);
  if (want) {
    if (t.gender === want) {
      score += 20;
      reasons.push(want.toLowerCase() + " teacher, as asked");
    } else {
      score -= 40;
      reasons.push("not the " + want.toLowerCase() + " teacher asked for");
    }
  }
  const sib = ((o && o.family) || []).find((s) => llqaTeachesStu(t, s));
  if (sib) {
    score += 15;
    reasons.push("teaches " + sib.name);
  }
  if (o && (o.current || []).includes(t.name)) {
    score += 10;
    reasons.push("already the teacher");
  }
  // last month's scorecard counts, but no more than a lighter week does
  const sc = o && o.scores ? o.scores.get(t.name) : null;
  if (sc != null) {
    score += Math.max(-10, Math.min(10, Math.round((sc - 70) / 3)));
    reasons.push("scorecard " + sc);
  }
  const load = llqaLoadOf(t).booked;
  score += Math.max(-10, Math.round(10 - load / 4));
  reasons.push(load + " class" + (load === 1 ? "" : "es") + " a week");
  // v95: Settings → Academic → Max Students per Teacher
  const max = llqaMaxStu(), have = max ? llqaStuCount(t, p && p.editingId != null ? p.editingId : p && p.id) : 0;
  if (max && have >= max) {
    score -= 30;
    reasons.push(have + " students, your maximum is " + max);
  }
  // v98: free now, but not at every time of the year, or not on every date
  const meets = o && o.tz ? (o.rows || []).flatMap((r) => llqaMeets(t, r.day, r.time, o.tz, o.own || p)) : [];
  const later = meets.find((x) => x.k === "later"), once = meets.find((x) => x.k === "single");
  if (later) {
    score -= later.brief ? 4 : 15;
    reasons.push(later.short);
  }
  if (once) {
    score -= 5;
    reasons.push(once.short);
  }
  const soon = llqaAddDays(today, 14);
  const lv = (ctx.leaves || []).find(
    (l) =>
      l && l.from && !llqaLvDead(l) &&
      ((l.teacherId != null && String(l.teacherId) === String(t.id)) || l.teacherName === t.name) &&
      (l.to || l.from) >= today && l.from <= soon,
  );
  if (lv) {
    score -= 10;
    reasons.push("on leave " + llqaRangeLabel(lv.from, lv.to || lv.from));
  }
  return { score: Math.max(0, Math.min(100, score)), reasons };
};
// Teachers free for every slot, best match first (lighter week breaks ties).
const llqaRankSmart = (teachers, items, opts, p) => {
  const B = LLQABooking;
  const ctx = LLQAApp.ctx;
  const ranked = B.rankTeachers(teachers, items, opts);
  if (!ranked.length) return ranked;
  let scores = new Map();
  try {
    const month = llqaMonthAdd(todayPK().slice(0, 7), -1);
    // a few classes say little: only teachers with 4+ classes last month
    scores = new Map(llqaScorecards(month).filter((r) => r.score != null && r.scheduled >= 4).map((r) => [r.name, r.score]));
  } catch (e) {}
  const family = llqaFamilyOf(p || {}, ctx.students);
  const cur = p && p.editingId != null ? llqaFindStudent(p.editingId) : opts && opts.own ? opts.own : null;
  const current = cur ? llqaTeachersOf(cur) : [];
  const tz = p ? B.timezoneFor(p.country, p.state) : "";
  const wanted = (p && Array.isArray(p.schedule) ? p.schedule : []).filter((r) => r && r.day && r.time);
  // the rows this list is for (a subject student has one list a row)
  const rows = tz ? wanted.filter((r) => { const k = B.toPkt(r.day, r.time, tz); return k && (items || []).some((x) => x && x.rowDay === k.rowDay && x.slot === k.slot); }) : [];
  return ranked
    .map((x) => ({ ...x, ...llqaMatchScore(x.t, p || {}, { scores, family, current, tz, rows, own: cur }) }))
    .sort((a, b) => b.score - a.score || a.load.booked - b.load.booked || String(a.t.name).localeCompare(String(b.t.name)));
};

/* ---------- capacity heatmap ---------- */
const LLQA_ZONES = [
  ["America/New_York", "New York"],
  ["America/Chicago", "Chicago"],
  ["America/Los_Angeles", "Los Angeles"],
  ["America/Toronto", "Toronto"],
  ["Europe/London", "London"],
  ["Australia/Sydney", "Sydney"],
  ["Asia/Dubai", "Dubai"],
];
// For one shift: free teachers and bookings at every day and slot, and the
// waitlist families who want that time.
const llqaCapacity = (sh) => {
  const ctx = LLQAApp.ctx;
  const B = LLQABooking;
  return llqaCached("cap:" + sh, [ctx.teachers, ctx.waitlist, llqaLen(ctx.teachers), llqaLen(ctx.waitlist)], () => {
    const sd = TT_DATA[sh];
    if (!sd) return null;
    const days = llqaShiftDays(sh);
    const byCode = new Map((ctx.teachers || []).map((t) => [t.code, t]));
    const list = llqaShiftTeachers(sh).filter((t) => {
      const a = byCode.get(t.code);
      return !a || B.isActive(a);
    });
    const cells = {};
    let free = 0;
    let booked = 0;
    days.forEach((d) =>
      sd.slots.forEach((s) => {
        const c0 = { free: [], booked: 0 };
        list.forEach((t) => {
          const v = (t.schedule[d] || {})[s];
          if (v === undefined || v === "F") c0.free.push(t.name);
          else if (v && typeof v === "object" && v.s) c0.booked++;
        });
        free += c0.free.length;
        booked += c0.booked;
        cells[d + "|" + s] = c0;
      }),
    );
    const demand = {};
    (ctx.waitlist || []).forEach((w) => {
      if (!w || w.status !== "waiting") return;
      const m = llqaWaitMatch(w, ctx.teachers);
      if (!m.pk || !days.includes(m.pk.rowDay) || !sd.slots.includes(m.pk.slot)) return;
      const k = m.pk.rowDay + "|" + m.pk.slot;
      demand[k] = (demand[k] || 0) + 1;
    });
    return { sh, days, slots: sd.slots, cells, demand, teachers: list.length, free, booked };
  });
};
// Family-friendly times with the most free teachers, for one family time zone.
const llqaBestTimes = (cap, tz, n) => {
  if (!cap) return [];
  const B = LLQABooking;
  const ref = new Date();
  const diff = B.offsetAt("Asia/Karachi", ref) - B.offsetAt(tz, ref);
  const out = [];
  cap.days.forEach((d) =>
    cap.slots.forEach((s) => {
      const c0 = cap.cells[d + "|" + s];
      if (!c0 || !c0.free.length) return;
      const fam = (((llqaSlotMin(s) - diff) % 1440) + 1440) % 1440;
      const weekend = d === "Sat" || d === "Sun";
      if (weekend ? fam < 540 || fam > 1200 : fam < 900 || fam > 1260) return; // 9 AM–8 PM weekends, 3–9 PM weekdays
      out.push({ day: d, slot: s, fam, famTime: B.fmt12(llqaHm(fam)), free: c0.free.length });
    }),
  );
  return out.sort((a, b) => b.free - a.free || a.fam - b.fam).slice(0, n || 6);
};

/* ---------- leads & follow-ups ---------- */
const LLQA_LEAD_SOURCES = ["Website", "WhatsApp", "Facebook", "Instagram", "Google", "Referral", "Phone call", "Walk-in", "Other"];
const LLQA_LEAD_STAGES = [
  ["new", "New"],
  ["contacted", "Contacted"],
  ["trial", "Trial booked"],
  ["won", "Enrolled"],
  ["lost", "Lost"],
];
const LLQA_LEAD_LOST = ["No reply", "Price / fee", "Timing", "Chose another academy", "Not ready yet", "Other"];
const llqaLeads = () => (LLQAApp.ctx.leads || []).filter((l) => l && l.id);
// The status follows the student once the trial is booked.
const llqaLeadStatus = (l) => {
  if (!l) return "new";
  if (l.status === "lost") return "lost";
  if (l.studentId != null && l.studentId !== "") {
    const s = llqaFindStudent(l.studentId);
    if (s) {
      const paid = !llqaInTrial(s) && !!(s.fee === "paid" || s.fee === "overdue" || s.fee === "partial" || s.convertedAt);
      // v100: a family that enrolled and left months later was won (they were counted as a lost lead: “Conversion” fell with everybody who left)
      if (s.status === "quit") return paid && s.trialOutcome !== "quit" ? "won" : "lost";
      return paid ? "won" : "trial";
    }
    if (l.status === "won" || l.status === "trial") return l.status;
  }
  return l.status === "contacted" ? "contacted" : "new";
};
const llqaLeadDue = (l, today) => {
  const st = llqaLeadStatus(l);
  return (st === "new" || st === "contacted") && (!l.next || l.next <= (today || todayPK()));
};
const llqaLeadAsStudent = (l) => ({
  id: "lead:" + l.id,
  name: l.name || "your child",
  parent: l.parent || "",
  phone: l.phone || "",
  country: l.country || "",
  state: l.state || "",
  course: l.course || "Quran",
});
// (an edited lead keeps its place in the list)
const llqaSaveLead = (lead) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setLeads !== "function" || !lead) return null;
  const u = ctx.user || {};
  // v100: named after the number and the day: the same call written down on two computers in the same seconds is one lead
  const dg = lead.id ? "" : llqaPhone(lead.phone, lead.country), id0 = dg ? "ld-" + dg + "-" + todayPK() : "";
  const rec = lead.id ? { ...lead } : { ...lead, id: id0 && !(ctx.leads || []).some((x) => x && x.id === id0) ? id0 : llqaUid("ld"), createdAt: new Date().toISOString(), createdBy: lead.createdBy || (typeof llqaByName === "function" ? llqaByName() : u.name || u.role || ""), status: lead.status || "new", log: lead.log || [] };
  ctx.setLeads((prev) => ((prev || []).some((x) => x && x.id === rec.id) ? prev.map((x) => (x && x.id === rec.id ? { ...x, ...rec } : x)) : [...(prev || []), rec]));
  return rec;
};
const llqaLeadNote = (l, text, next, outcome) => {
  if (!l) return null;
  const u = LLQAApp.ctx.user || {};
  const entry = { at: new Date().toISOString(), by: u.name || u.role || "", text: [outcome, text].filter(Boolean).join(" — ") };
  return llqaSaveLead({ ...l, status: l.status === "new" || !l.status ? "contacted" : l.status, next: next || l.next || "", log: [...(Array.isArray(l.log) ? l.log : []), entry], lastAt: entry.at });
};
// v67.3: an inquiry from the website (posted to the 24/7 runner) becomes a lead,
// due today. The same WhatsApp number already open as a lead gets a note
// instead of a second lead; a number that is already a family is marked.
const llqaIntakeLast = new Map(); // phone → [its lead, when]
const llqaLeadIntake = (x) => {
  const ctx = LLQAApp.ctx;
  if (!x || typeof ctx.setLeads !== "function") return { error: "not ready" };
  try {
    if (typeof LLQACloud !== "undefined" && LLQACloud.ready && (!LLQACloud.ready("leads") || !LLQACloud.ready("students"))) return { error: "not ready" };
  } catch (e) {}
  const today = todayPK();
  const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n || 120);
  const lead = {
    name: clean(x.name),
    parent: clean(x.parent),
    phone: clean(x.phone, 40),
    email: clean(x.email, 120),
    country: llqaCountryOf(clean(x.country, 40)) || "USA", // v93: "United States" is the list's USA
    state: llqaStateOf(llqaCountryOf(clean(x.country, 40)) || "USA", clean(x.state, 60)),
    course: /subject/i.test(String(x.course || "")) ? "Subject" : "Quran",
    source: clean(x.source, 30) || "Website",
    referredBy: clean(x.referredBy),
    wantDay: LLQABooking.DAYS.includes(String(x.wantDay || "")) ? String(x.wantDay) : "",
    wantTime: /^\d{4} (AM|PM)$/.test(String(x.wantTime || "")) ? String(x.wantTime) : "",
    notes: clean(x.message || x.notes, 1000),
    next: today,
  };
  if (!lead.phone || (!lead.name && !lead.parent)) return { error: "name and phone needed" };
  const digits = llqaPhone(lead.phone, lead.country);
  const open = digits ? llqaLeads().find((l) => /^(new|contacted)$/.test(llqaLeadStatus(l)) && llqaPhone(l.phone, l.country) === digits) : null;
  if (open) {
    const saved = llqaLeadNote(open, "New inquiry again (" + lead.source + ")" + (lead.notes ? ": " + lead.notes : ""), today, "");
    return { ok: true, id: saved ? saved.id : open.id, duplicate: true };
  }
  // v93: the form sent twice in a row (the first is not on the list yet)
  const twice = digits ? llqaIntakeLast.get(digits) : null;
  if (twice && Date.now() - twice[1] < 60000) return { ok: true, id: twice[0], duplicate: true };
  const fam = digits ? (ctx.students || []).find((s) => s && llqaPhone(s.phone, s.country) === digits) : null;
  const rec = llqaSaveLead({ ...lead, status: "new", createdBy: lead.source, notes: (fam ? "Already a family: " + fam.name + (fam.status === "quit" ? " (left)" : "") + ". " : "") + lead.notes });
  if (rec && digits) llqaIntakeLast.set(digits, [rec.id, Date.now()]);
  return rec ? { ok: true, id: rec.id, duplicate: false, family: fam ? fam.name : "" } : { error: "not saved" };
};
const llqaLeadLost = (l, reason) => llqaSaveLead({ ...l, status: "lost", lostReason: reason || "Other", lostAt: todayPK() });
// v100: back on the list (marked lost by mistake, or the family calls again; also when the trial's student was deleted)
const llqaLeadAgain = (l, why) => llqaLeadNote({ ...l, status: "contacted", lostReason: "", lostAt: "", studentId: "", bookedAt: "" }, "", todayPK(), why || "Opened again");
const llqaLeadDelete = (l) => {
  const ctx = LLQAApp.ctx;
  if (!l || typeof ctx.setLeads !== "function" || !llqaCanManage()) return false;
  ctx.setLeads((prev) => (prev || []).filter((x) => !x || x.id !== l.id));
  return true;
};
// the student of a trial booked from a lead was deleted: the lead goes on (it stood under “Trial booked” for ever)
const llqaLeadFree = (s) => {
  const ctx = LLQAApp.ctx, mine = (l) => l && l.studentId != null && l.studentId !== "" && String(l.studentId) === String(s.id) && l.status !== "lost";
  if (typeof ctx.setLeads !== "function" || !(ctx.leads || []).some(mine)) return 0;
  const paid = !llqaInTrial(s) && !!s.convertedAt, at = new Date().toISOString(), by = (ctx.user && (ctx.user.name || ctx.user.role)) || "";
  const gone = !paid && s.status === "quit" ? { status: "lost", lostReason: s.qReason || "Other", lostAt: s.qDate || todayPK() } : null; // (the trial was over)
  ctx.setLeads((prev) => (prev || []).map((l) => (!mine(l) ? l : paid ? { ...l, status: "won" } : gone ? { ...l, ...gone } : { ...l, status: "contacted", studentId: "", bookedAt: "", next: todayPK(), lastAt: at, log: [...(Array.isArray(l.log) ? l.log : []), { at, by, text: "The student of the trial was deleted: open again" }] })));
  return paid || gone ? 0 : 1;
};
// a family of the academy with this number: “name (left)”, or ""
const llqaPhoneFam = (phone, country) => {
  const d = llqaPhone(phone, country), ctx = LLQAApp.ctx;
  if (!d) return "";
  const m = llqaCached("phoneFam", [ctx.students, llqaLen(ctx.students)], () => {
    const r = new Map();
    (ctx.students || []).forEach((s) => { const k = s && llqaPhone(s.phone, s.country); if (k) r.set(k, [...(r.get(k) || []), s]); });
    return r;
  });
  return (m.get(d) || []).slice(0, 3).map((s) => s.name + (s.status === "quit" ? " (left)" : "")).join(", ");
};
// Add Student filled in from a lead (the form books the trial).
const llqaLeadForm = (l) => {
  const rows = l.wantDay && l.wantTime ? [{ id: 1, day: l.wantDay, time: l.wantTime, teacher: "" }] : [{ id: 1, day: "Mon", time: "", teacher: "" }];
  return {
    name: l.name || "",
    age: l.age || "",
    gender: l.gender || "",
    parent: l.parent || "",
    country: l.country || "USA",
    state: l.state || "",
    course: l.course || "Quran",
    specificSubject: [],
    teacher: "",
    fee: "trial",
    time: "",
    dor: todayPK(),
    phone: l.phone || "",
    email: l.email || "",
    hoursPerWeek: "",
    classType: "Trial",
    fee_amount: "",
    currency: LLQA_COUNTRY_CUR[l.country] || "USD", // v93: a family in Canada pays in CAD
    notes: l.notes || "",
    family: "",
    referredBy: l.source === "Referral" ? l.referredBy || "" : "",
    schedule: rows,
    _leadId: l.id,
  };
};
// Called after Add Student saved a student made from a lead.
const llqaLeadBooked = (leadId, stu) => {
  const l = llqaLeads().find((x) => x.id === leadId);
  if (!l || !stu) return null;
  return llqaSaveLead({ ...l, status: "trial", studentId: stu.id, bookedAt: todayPK() });
};
const llqaLeadStats = (today) => {
  const t = today || todayPK();
  const all = llqaLeads();
  const st = all.map((l) => llqaLeadStatus(l));
  const since = (d, n) => !!d && String(d).slice(0, 10) >= llqaAddDays(t, -n);
  const won90 = all.filter((l, i) => st[i] === "won" && since(l.bookedAt || l.createdAt, 90)).length;
  const lost90 = all.filter((l, i) => st[i] === "lost" && since(l.lostAt || l.createdAt, 90)).length;
  return {
    open: st.filter((x) => x === "new" || x === "contacted").length,
    due: all.filter((l) => llqaLeadDue(l, t)).length,
    week: all.filter((l) => since(l.createdAt, 7)).length,
    trial: st.filter((x) => x === "trial").length,
    rate: won90 + lost90 ? Math.round((won90 / (won90 + lost90)) * 100) : null,
  };
};

/* ---------- revenue & churn ---------- */
const llqaPaidOn = (s) => (s && s.convertedAt ? String(s.convertedAt).slice(0, 10) : s && !llqaInTrial(s) && s.fee !== "trial" ? String(s.billStart || s.dor || "").slice(0, 10) : "");
// Every month (last n): fees billed and collected per currency, new students,
// quits, churn, trial results; this month's expected fees and what is owed.
const llqaRevenue = (n) => {
  const ctx = LLQAApp.ctx;
  const today = todayPK();
  return llqaCached("rev:" + (n || 6), [ctx.students, ctx.arPayments, ctx.rewards, ctx.appSettings, today, llqaLen(ctx.students), llqaLen(ctx.arPayments)], () => {
    const cur = today.slice(0, 7);
    const yms = [];
    for (let i = (n || 6) - 1; i >= 0; i--) yms.push(llqaMonthAdd(cur, -i));
    const M = new Map(yms.map((ym) => [ym, { ym, billed: {}, collected: {}, newPaid: 0, quits: 0, quitPaid: 0, reasons: {}, trialsWon: 0, trialsLost: 0, startActive: 0 }]));
    const addTo = (o, k, v) => {
      o[k] = Math.round(((o[k] || 0) + v) * 100) / 100;
    };
    const students = ctx.students || [];
    const pays = ctx.arPayments || [];
    const owed = {};
    const expected = {};
    let paying = 0;
    let trials = 0;
    students.forEach((s) => {
      if (!s) return;
      const curcy = s.currency || "USD";
      const quit = s.status === "quit";
      const qd = quit ? String(s.qDate || "").slice(0, 10) : "";
      // bills: a student who left is billed up to the day they left
      const cy = !quit ? llqaFeeCycle(s, pays, today) : llqaIsDay(qd) ? llqaFeeCycle(s, pays, today, { until: qd }) : null; // v100: the same bills as Recovery's (one due after they left was counted here)
      if (cy) {
        cy.months.forEach((m) => {
          const row = M.get(m.ym);
          if (row) addTo(row.billed, cy.cur, m.fee);
        });
        if (!quit && cy.left > 0) addTo(owed, cy.cur, cy.left);
      }
      if (!quit && llqaInTrial(s)) trials++;
      if (!quit && !llqaInTrial(s) && Number(s.fee_amount) > 0 && s.fee !== "n/a") {
        paying++;
        addTo(expected, curcy, Number(s.fee_amount));
      }
      const start = llqaPaidOn(s);
      if (start && !llqaExisting(s)) {
        const row = M.get(start.slice(0, 7));
        if (row) row.newPaid++;
      }
      if (quit && qd) {
        const row = M.get(qd.slice(0, 7));
        if (row) {
          row.quits++;
          if (start && start < qd) row.quitPaid++;
          const r = s.qReason || "Not given";
          row.reasons[r] = (row.reasons[r] || 0) + 1;
          if (s.trialOutcome === "quit") row.trialsLost++;
        }
      }
      if (s.convertedAt && s.trialOutcome === "converted") {
        const row = M.get(String(s.convertedAt).slice(0, 7));
        if (row) row.trialsWon++;
      }
      // paying at the start of each month (for churn)
      yms.forEach((ym) => {
        const first = ym + "-01";
        if (start && start < first && (!qd || qd >= first)) M.get(ym).startActive++;
      });
    });
    pays.forEach((p) => {
      if (!p || p.type === "reward" || p.type === "other") return; // v77: other income isn't a fee
      const row = M.get(String(p.paidDate || "").slice(0, 7));
      if (row) addTo(row.collected, p.currency || "USD", Number(p.amount) || 0);
    });
    const months = yms.map((ym) => {
      const r = M.get(ym);
      return { ...r, churn: r.startActive ? Math.round((r.quitPaid / r.startActive) * 1000) / 10 : null, conv: r.trialsWon + r.trialsLost ? Math.round((r.trialsWon / (r.trialsWon + r.trialsLost)) * 100) : null };
    });
    return { months, owed, expected, paying, trials, cur };
  });
};
// One total in USD when a rate is set for every currency (rates are the admin's).
const llqaToUsd = (byCur, fx) => {
  const rates = { USD: 1, ...(fx || llqaOpt("fx") || {}) };
  let sum = 0;
  for (const [k, v] of Object.entries(byCur || {})) {
    const r = Number(rates[k]);
    if (!(r > 0)) return null;
    sum += v * r;
  }
  return Math.round(sum);
};
const llqaMoney = (byCur) =>
  Object.entries(byCur || {})
    .filter(([, v]) => v)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + k)
    .join(" · ") || "0";

/* ---------- step-by-step fee reminders ---------- */
const LLQA_FEE_TPL = ["feeDue", "feeOverdue", "feeFirm", "feeFinal"];
const LLQA_FEE_STAGE_NAME = ["Due", "Overdue", "Second notice", "Final notice"];
const llqaFeeStages = () => {
  const s = llqaOpt("feeStages");
  const v = Array.isArray(s) && s.length === 4 ? s.map((x) => Math.max(0, parseInt(x, 10) || 0)) : LLQA_V67_DEFAULTS.feeStages;
  return v.map((x, i) => (i && x <= v[i - 1] ? v[i - 1] + 1 : x));
};
// Where a family is: days since the oldest unpaid bill fell due → stage 1–4.
const llqaFeeStage = (s, cy, today) => {
  const t = today || todayPK();
  if (!s || !cy || !cy.months || !cy.months.length) return null;
  const open = cy.months.filter((m) => m.left > 0 && m.due <= t);
  if (!open.length) return null;
  const oldest = open[open.length - 1];
  const days = llqaDays(oldest.due, t) || 0;
  let n = 0;
  llqaFeeStages().forEach((d, i) => {
    if (days >= d) n = i + 1;
  });
  if (!n) return null;
  const owed = Math.round(open.reduce((a, m) => a + m.left, 0) * 100) / 100;
  return { n, tpl: LLQA_FEE_TPL[n - 1], name: LLQA_FEE_STAGE_NAME[n - 1], days, oldest, owed, open, key: "fee:" + s.id + ":" + oldest.ym + ":s" + n };
};
// "95 USD (Sep 2026, Oct 2026)" / "45 USD for Nov 2026"
const llqaFeeText = (fs, cy) =>
  fs.owed + " " + cy.cur + (fs.open.length > 1 ? " (" + fs.open.map((m) => llqaMonthLabel(m.ym)).reverse().join(", ") + ")" : " for " + llqaMonthLabel(fs.oldest.ym));
// The last stage already sent for that bill (0 = none).
const llqaFeeStageSent = (s, ym) => {
  const keys = llqaLogIndex(LLQAApp.ctx.messageLog).keys;
  for (let n = 4; n >= 1; n--) if (keys.has("fee:" + s.id + ":" + ym + ":s" + n)) return n;
  return 0;
};
// Final stage: pause classes until the fee is paid (slots stay booked).
// The family's own leave (current or planned) is kept and comes back on resume.
const LLQA_LV_KEEP = ["status", "lvType", "lvFrom", "lvTo", "lvReason", "lvPlanned"];
const llqaFeeHold = (s) => {
  const ctx = LLQAApp.ctx;
  if (!s || typeof ctx.setStudents !== "function") return false;
  const prev = {};
  LLQA_LV_KEEP.forEach((k) => {
    prev[k] = s[k] == null ? "" : s[k];
  });
  const fields = { status: "leave", lvType: "Fee hold", lvFrom: llqaFamToday(s), lvTo: "", lvReason: "Fee unpaid", feeHold: true, lvPlanned: false, feeHoldPrev: s.feeHold ? s.feeHoldPrev || null : prev };
  ctx.setStudents((list) => (list || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  return true;
};
const llqaFeeResume = (s) => {
  const ctx = LLQAApp.ctx;
  if (!s || typeof ctx.setStudents !== "function") return false;
  const today = llqaFamToday(s);
  const p = s.feeHoldPrev && typeof s.feeHoldPrev === "object" ? s.feeHoldPrev : null;
  const none = { status: "active", lvType: "", lvFrom: "", lvTo: "", lvReason: "", lvPlanned: false };
  const back =
    p && p.status === "leave" && (!p.lvTo || p.lvTo >= today)
      ? { status: "leave", lvType: p.lvType || "", lvFrom: p.lvFrom || "", lvTo: p.lvTo || "", lvReason: p.lvReason || "", lvPlanned: false }
      : p && p.lvPlanned && p.lvFrom && (p.lvTo || p.lvFrom) >= today
        ? { status: "active", lvType: p.lvType || "", lvFrom: p.lvFrom, lvTo: p.lvTo || "", lvReason: p.lvReason || "", lvPlanned: true }
        : none;
  const fields = { ...back, feeHold: false, feeHoldPrev: null };
  ctx.setStudents((list) => (list || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  return true;
};

/* ---------- win-back ---------- */
const llqaWinbackDays = () => {
  const s = llqaOpt("winback");
  const v = Array.isArray(s) && s.length === 3 ? s.map((x) => Math.max(1, parseInt(x, 10) || 1)) : LLQA_V67_DEFAULTS.winback;
  return v.map((x, i) => (i && x <= v[i - 1] ? v[i - 1] + 1 : x));
};
// v93: a child who left one course and still learns the other (two records) has not left: "we miss Zaid" is not for them
const llqaChildHere = llqaMemo((students) => {
  const m = new Map();
  students.forEach((x) => x && x.status !== "quit" && x.parent && m.set(llqaNameKey(x.name) + "|" + llqaNameKey(x.parent), x));
  return m;
});
const llqaStillHere = (s) => (s && s.parent && llqaChildHere((LLQAApp.ctx || {}).students || []).get(llqaNameKey(s.name) + "|" + llqaNameKey(s.parent))) || null;
// Which win-back message is due for a family who left (null = none).
const llqaWinbackDue = (s, today) => {
  if (!s || s.status !== "quit" || !s.qDate || s.noWinback || llqaStillHere(s)) return null;
  const days = llqaDays(String(s.qDate).slice(0, 10), today || todayPK());
  if (days == null || days < 0) return null;
  const st = llqaWinbackDays();
  if (days > st[2] + 30) return null; // stop a month after the last one
  let n = 0;
  st.forEach((d, i) => {
    if (days >= d) n = i + 1;
  });
  if (!n) return null;
  return { n, tpl: "winBack" + n, key: "winback:" + s.id + ":" + n, days };
};
const llqaWinbackOffer = () => {
  const o = String(llqaOpt("winbackOffer") || "").trim();
  return o ? o.replace(/\s*$/, "") + " " : "";
};
// A family coming back: active again, billed from today (not for the months away).
// v100: what they still owed when they left stays on their bill (it was gone the moment they came back); back within a week
// (or "quit" pressed by mistake): the fees go on as before; a trial goes on as a trial; reminders stopped for a family that
// left are on again
const LLQA_BACK_SOON = 7;
const llqaBackPlan = (s, today) => {
  const q = String((s && s.qDate) || "").slice(0, 10), away = llqaIsDay(q) ? llqaDays(q, today) : null;
  const trial = llqaInTrial(s), soon = away != null && away >= 0 && away <= LLQA_BACK_SOON;
  return { q, trial, soon, owed: trial || soon ? null : llqaFeeLeft(s, today) }; // (soon: their bills simply go on)
};
// what is said before and after: "Their fees go on as before…"
const llqaBackText = (s) => {
  const p = llqaBackPlan(s, todayPK());
  return (
    (p.trial ? "Their trial goes on." : !(Number(s.fee_amount) > 0) ? "" : p.soon ? "Their fees go on as before (due on day " + llqaBillDay(s) + ")." : "Fees start from today, not for the months away.") +
    (p.owed ? " They still owe " + llqaOwedText(p.owed) + " from before; it stays on their bill." : "")
  ).trim();
};
const llqaWinbackReturn = (s) => {
  const ctx = LLQAApp.ctx;
  if (!s || typeof ctx.setStudents !== "function") return false;
  const today = todayPK(), p = llqaBackPlan(s, today), start = llqaFeeStart(s), ch = llqaChase(s);
  const fields = {
    status: "active", returnedAt: today, wonBack: p.soon ? !!s.wonBack : true, qDate: "", qReason: s.qReason ? "(returned) " + s.qReason : "",
    ...(p.trial ? { trialOutcome: "" } : p.soon ? {} : {
      billStart: today,
      ...(llqaIsDay(start) && llqaIsDay(p.q) && start <= p.q ? { billPast: [...(Array.isArray(s.billPast) ? s.billPast : []), { start, to: p.q, day: llqaBillDay(s) }].slice(-6) } : {}),
    }),
    ...(ch.stop ? { feeChase: { ...ch, stop: null }, feeChaseLog: llqaChaseLog(s, "Back with the academy: fee reminders on again") } : {}),
  };
  ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  if (p.owed) {
    const said = llqaOwedText(p.owed);
    setTimeout(() => llqaToast({ kind: "info", key: "backowe-" + s.id, ttl: 30000, text: "💸 " + s.name + " still owes " + said + " from before they left. It stays on their bill.", actions: llqaCanChase() ? [{ label: "Pay later or write off", run: () => llqaOpen("chase", { studentId: s.id }) }] : [] }), 600);
  }
  return true;
};
const llqaNoWinback = (s, on) => {
  const ctx = LLQAApp.ctx;
  if (!s || typeof ctx.setStudents !== "function") return false;
  ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, noWinback: !!on } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, noWinback: !!on }]);
  return true;
};

/* ---------- referral rewards ---------- */
// Discounts applied to a student's bills: month → amount.
const llqaRewardIndex = llqaMemo((rewards) => {
  const m = new Map();
  rewards.forEach((r) => {
    if (!r || r.status !== "applied" || r.referrerId == null || !r.month) return;
    const k = String(r.referrerId);
    if (!m.has(k)) m.set(k, new Map());
    const mm = m.get(k);
    mm.set(r.month, Math.round(((mm.get(r.month) || 0) + (Number(r.amount) || 0)) * 100) / 100);
  });
  return m;
});
// v95: the free month of a year paid at once counts only while that payment stands (removed, or corrected to less: owed)
const llqaYearMemo = { r: null, p: null, out: null };
const llqaRewardsNow = () => {
  const r = LLQAApp.ctx.rewards || [], p = LLQAApp.ctx.arPayments || [];
  if (llqaYearMemo.r !== r || llqaYearMemo.p !== p) {
    let out = r;
    if (r.some((x) => x && x.kind === "year")) {
      const amt = new Map(p.filter(Boolean).map((x) => ["yr-" + x.id, Number(x.amount) || 0]));
      out = r.filter((x) => !x || x.kind !== "year" || (amt.get(String(x.id)) || 0) >= 11 * (Number(x.amount) || 0) - 0.01);
    }
    Object.assign(llqaYearMemo, { r, p, out });
  }
  return llqaYearMemo.out;
};
const llqaRewardOff = (sid) => llqaRewardIndex(llqaRewardsNow()).get(String(sid)) || null;
// The family who referred: the linked student, else a student or parent whose
// full name is "Referred by" or appears in it — one family only (a suggestion
// to confirm before the reward is given).
const llqaGuessReferrer = (r) => {
  const ctx = LLQAApp.ctx;
  if (!r) return null;
  if (r.referrerId != null && r.referrerId !== "") return llqaFindStudent(r.referrerId);
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();
  const by = norm(r.referredBy);
  if (!by) return null;
  const pool = (ctx.students || []).filter((s) => s && s.status !== "quit" && String(s.id) !== String(r.studentId));
  const exact = pool.filter((s) => norm(s.name) === by || norm(s.parent) === by);
  // "Mrs. Khan (Aisha)", "Aisha Khan's mother": a full name (2+ words) inside the text
  const inText = (n) => n.split(" ").length >= 2 && (" " + by + " ").includes(" " + n + " ");
  const hits = exact.length ? exact : pool.filter((s) => inText(norm(s.name)) || inText(norm(s.parent)));
  // one family only (brothers and sisters share the reward); paying student first
  const fams = new Set(hits.map((s) => String(s.parentId || llqaPhone(s.phone, s.country) || s.id)));
  if (fams.size !== 1) return null;
  return hits.find((s) => !llqaInTrial(s) && Number(s.fee_amount) > 0) || hits[0];
};
// Every referral that became a student, with where its reward stands.
const llqaReferralRewards = () => {
  const ctx = LLQAApp.ctx;
  const rewards = (ctx.rewards || []).filter((x) => x && x.referralId);
  const payIx = llqaPayIndex(ctx.arPayments);
  return (ctx.salesReferrals || [])
    .filter((r) => r && r.studentId != null && r.studentId !== "")
    .map((r) => {
      const referred = llqaFindStudent(r.studentId);
      const referrer = llqaGuessReferrer(r);
      const paying = !!referred && !llqaInTrial(referred) && (payIx.get(String(referred.id)) || []).length > 0;
      const rec = rewards.find((x) => x.referralId === r.id) || null;
      return { r, referred, referrer, linked: r.referrerId != null && r.referrerId !== "", paying, rec, state: rec ? rec.status : paying ? (referrer ? "earned" : "noReferrer") : "waiting" };
    });
};
// Apply a reward: it comes off the referrer's next bill that isn't paid.
const llqaApplyReward = (x, amount) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setRewards !== "function" || !x || !x.referrer) return null;
  const s = x.referrer;
  const cy = llqaFeeCycle(s, ctx.arPayments);
  const month = cy ? llqaFeeNextMonth(cy) : todayPK().slice(0, 7);
  const u = ctx.user || {};
  if ((ctx.rewards || []).some((r) => r && String(r.referralId) === String(x.r.id))) return null; // given already
  const rec = {
    id: "rw-" + String(x.r.id).replace(/[^\w-]/g, "_"), // v93: one reward for one referral (pressed twice, or by two offices, it came off the fee twice)
    referralId: x.r.id,
    referrerId: s.id,
    referrer: s.name || "",
    referredId: x.referred ? x.referred.id : x.r.studentId,
    referred: x.referred ? x.referred.name : x.r.studentName || "",
    amount: Math.round((Number(amount != null ? amount : llqaOpt("referralReward")) || 0) * 100) / 100,
    currency: s.currency || "USD",
    month,
    status: "applied",
    at: new Date().toISOString(),
    by: u.name || u.role || "",
  };
  if (!(rec.amount > 0)) return null;
  ctx.setRewards((prev) => ((prev || []).some((r) => r && r.id === rec.id) ? prev : [...(prev || []), rec]));
  if (!x.linked && typeof ctx.setSalesReferrals === "function")
    ctx.setSalesReferrals((prev) => (prev || []).map((r) => (r.id === x.r.id ? { ...r, referrerId: s.id } : r)));
  return rec;
};
const llqaLinkReferrer = (ref, stuId) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setSalesReferrals !== "function" || !ref) return false;
  ctx.setSalesReferrals((prev) => (prev || []).map((r) => (r.id === ref.id ? { ...r, referrerId: stuId } : r)));
  return true;
};

/* ---------- Autopilot additions (v67) ---------- */
// Family messages added to the day's follow-ups: fee reminder stages,
// win-back, referral thank-yous.
const llqaPilotMore = (ctx, today, add, last) => {
  (ctx.students || []).forEach((s) => {
    if (!s) return;
    // v77: a family who left owing fees — reminded until they pay (win-back waits until then)
    const lf = s.status === "quit" ? llqaFeeLeft(s, today) : null;
    const lfd = lf ? llqaLeftDue(s, lf, today) : null;
    if (lfd) add(s, lfd.tpl, lfd.key, lfd.reason, lfd.extra, 2);
    // win-back waits while the CRM chases the fees (not when the chasing is off, or an admin stopped it for them)
    const chasing = !!lf && llqaOpt("leftChase") !== false && !llqaChase(s).stop;
    const wb = chasing ? null : llqaWinbackDue(s, today);
    if (wb) add(s, wb.tpl, wb.key, "Left " + llqaDateLabel(String(s.qDate).slice(0, 10)) + (s.qReason ? " (" + s.qReason + ")" : "") + " — win-back " + wb.n + " of 3", { offer: llqaWinbackOffer() }, 3);
  });
  (ctx.rewards || []).forEach((r) => {
    if (!r || r.status !== "applied" || r.referrerId == null || r.kind === "year") return; // v95: the free month of a year's payment isn't a referral
    const s = llqaFindStudent(r.referrerId);
    if (!s || s.status === "quit") return;
    add(s, "referralThanks", "refthanks:" + r.id, "Referral reward: " + r.amount + " " + r.currency + " off " + llqaMonthLabel(r.month) + " for referring " + r.referred, { referred: r.referred || "", reward: r.amount + " " + r.currency }, 3);
  });
};

/* ---------- an older version stops its automatic work; v81.4: a new version loads by itself ---------- */
// Every 2 minutes, when the CRM comes back on screen and on the sign-in screen too (v67 checked only while someone was
// signed in, every 5 minutes): is a newer CRM published? Then this tab stops its automatic work (two versions never
// fight over the same records). On the sign-in screen the new version loads by itself (not while someone types). While
// someone is signed in it never reloads by itself — a reload signs them out (the academy keeps it so): the notice
// stays until Reload now, and after signing in again they are back on the same page.
const LLQA_UPD = Object.assign({ first: 15000, every: 2 * 60 * 1000, quietOut: 10000, quietHidden: 5000, retry: 5000 }, (typeof window !== "undefined" && window.__LLQA_UPD_FAST) || {});
const llqaUpd = { ver: "", busyAt: Date.now(), last: 0, timer: null, on: false };
const llqaUpdSafe = () => {
  try {
    const ctx = typeof LLQAApp !== "undefined" ? LLQAApp.ctx : null;
    const user = ctx && ctx.user;
    const st = typeof LLQAAuth !== "undefined" ? LLQAAuth.get().status : "off";
    if (user) return false; // signed in: a reload would sign them out — the notice waits for Reload now
    if (st === "in" || st === "checking") return false; // in the middle of a sign-in (or its steps)
    if (typeof LLQASync !== "undefined") {
      const s = LLQASync.get();
      if (s.pending || s.sending) return false; // changes not in the cloud yet
    }
    if (LLQAUI.modal) return false;
    const a = document.activeElement;
    if (a && a !== document.body && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return false; // a box being typed in
    // a pop-up (a form, a window) over the page: what covers the middle of the screen sits in a fixed layer
    for (let el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2); el && el !== document.body; el = el.parentElement)
      if (getComputedStyle(el).position === "fixed") return false;
    const quiet = Date.now() - llqaUpd.busyAt;
    return quiet > (document.hidden ? LLQA_UPD.quietHidden : LLQA_UPD.quietOut);
  } catch (e) {
    return false;
  }
};
const llqaUpdReload = () => {
  try {
    sessionStorage.setItem("llqa_updated", llqaUpd.ver);
    const ctx = LLQAApp.ctx;
    if (ctx && ctx.user && ctx.page) sessionStorage.setItem("llqa_upd_page", ctx.page);
  } catch (e) {}
  try {
    LLQAPending.flush(); // anything not sent yet stays on this computer and goes after the reload
  } catch (e) {}
  window.location.replace(window.location.pathname + "?fresh=" + Date.now()); // v82: the new page from the network (sw.js), not this computer's
};
const llqaUpdTry = () => {
  if (llqaUpd.timer) clearTimeout(llqaUpd.timer);
  llqaUpd.timer = null;
  if (!llqaUpd.ver) return;
  // v67.3: the 24/7 runner has nobody to ask — it reloads by itself
  if (typeof LLQA_RUNNER !== "undefined" && LLQA_RUNNER) return void (llqaUpd.timer = setTimeout(llqaUpdReload, 5000));
  if (llqaUpdSafe()) return llqaUpdReload();
  const ctx = typeof LLQAApp !== "undefined" ? LLQAApp.ctx : null;
  if (ctx && ctx.user && !(LLQAUI.toasts || []).some((t) => t.key === "update"))
    llqaToast({
      kind: "update",
      key: "update",
      sticky: true,
      text: "⬆ A new version of the CRM is ready (" + llqaUpd.ver + "). Reload to use it — you'll sign in again and come back to this page. This tab has stopped its automatic work until then.",
      actions: [{ label: "⟳ Reload now", run: () => llqaUpdReload(), tone: "success" }],
    });
  llqaUpd.timer = setTimeout(llqaUpdTry, LLQA_UPD.retry);
};
const llqaVersionCheck = (force) => {
  try {
    const mine = window.__LLQA_VERSION__ || "";
    if (!mine) return;
    if (llqaUpd.ver) return llqaUpdTry();
    const now = Date.now();
    if (!force && now - llqaUpd.last < 20000) return;
    llqaUpd.last = now;
    fetch(window.location.pathname + "?vc=" + now, { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : ""))
      .then((html) => {
        const m = /__LLQA_VERSION__\s*=\s*"([^"]+)"/.exec(html || "");
        if (!m || m[1] === mine || llqaUpd.ver) return;
        llqaUpd.ver = m[1];
        LLQAUI.stale = m[1];
        llqaUIChanged();
        llqaUpdTry();
      })
      .catch(() => {});
  } catch (e) {}
};
// started once by the App (the sign-in screen included)
const llqaUpdStart = () => {
  if (llqaUpd.on) return;
  llqaUpd.on = true;
  try {
    const busy = () => {
      llqaUpd.busyAt = Date.now();
    };
    ["keydown", "mousedown", "touchstart", "wheel", "input"].forEach((ev) => window.addEventListener(ev, busy, { capture: true, passive: true }));
    setTimeout(() => llqaVersionCheck(true), LLQA_UPD.first);
    setInterval(() => llqaVersionCheck(true), LLQA_UPD.every);
    document.addEventListener("visibilitychange", () => (document.hidden ? llqaUpd.ver && llqaUpdTry() : llqaVersionCheck()));
    window.addEventListener("focus", () => llqaVersionCheck());
    window.addEventListener("online", () => llqaVersionCheck(true));
  } catch (e) {}
};
// after a new version was loaded: back on the page it was reloaded from, and a short notice; then this sign-in's timing
const llqaUpdAfter = () => {
  try {
    const ctx = LLQAApp.ctx;
    if (!ctx || !ctx.user) return;
    const v = sessionStorage.getItem("llqa_updated");
    if (v) {
      const pg = sessionStorage.getItem("llqa_upd_page");
      sessionStorage.removeItem("llqa_updated");
      sessionStorage.removeItem("llqa_upd_page");
      if (pg && (ctx.pages || []).includes(pg) && ctx.setPage) ctx.setPage(pg);
      llqaToast({ kind: "update", key: "updated", ttl: 8000, text: "✓ Updated to " + v + "." });
    }
  } catch (e) {}
  llqaSignReport();
};
// v81.4: how long this sign-in took on this computer, part by part — kept for the last 10, shown to the Super Admin
const llqaSignReport = () => {
  const T = llqaSignT;
  if (!T || T.done || T.screen == null) return;
  T.done = true;
  const ctx = LLQAApp.ctx;
  const role = ctx && ctx.user ? ctx.user.role : "";
  const lists = role === "superadmin" ? ["students", "teachers"] : ["doc:settings/preferences"];
  const t1 = Date.now();
  const wait = () => {
    let ready = true;
    try {
      ready = lists.every((l) => (role === "superadmin" && LLQACloud.shown && T.quick == null ? LLQACloud.shown(l) : LLQACloud.ready(l))); // v82: an instant sign-in waits for the live lists
    } catch (e) {}
    if (!ready && Date.now() - t1 < 30000) return void setTimeout(wait, 100);
    llqaSignMark("data");
    const s = (a, b) => (T[a] != null && T[b] != null ? ((T[a] - T[b]) / 1000).toFixed(1) + " s" : "—");
    try {
      const all = JSON.parse(localStorage.getItem("llqa_signin_times") || "[]");
      all.push({ at: T.at, role, name: T.name, quick: T.quick, pw: T.pw, auth: T.auth, acct: T.acct, seed: T.seed, person: T.person, screen: T.screen, data: T.data });
      localStorage.setItem("llqa_signin_times", JSON.stringify(all.slice(-10)));
    } catch (e) {}
    if (role === "superadmin" && (T.quick != null ? T.screen : T.data) - T.t00 >= 4000)
      // v81.5: each moment after Sign In — where the time went shows itself (v95: only when it took 4 seconds or more)
      if (T.quick != null)
        llqaToast({ kind: "update", key: "signin-time", text: "⏱ This sign-in took " + s("screen", "t00") + " on this computer — opened from its locked copy; Google confirmed the password at " + s(T.pw != null ? "pw" : "acct", "t00") + " and the live data came at " + s("data", "t00") + "." });
      else llqaToast({ kind: "update", key: "signin-time", text: "⏱ This sign-in took " + s("data", "t00") + " on this computer: Google confirmed the password at " + s(T.pw != null ? "pw" : "auth", "t00") + " · your account and the academy's lists were in at " + s(T.seed != null && T.seed > (T.acct || 0) ? "seed" : "acct", "t00") + " · the screen at " + s("screen", "t00") + "." });
  };
  wait();
};

/* ============================================================
   v67 — Part 7: screens. Timetable: Make-ups, Teacher Day,
   Capacity. Sales: Leads, Revenue & churn, Win-back &
   referrals. Pop-ups: make-up finder, lead form, lead note.
   ============================================================ */
const llqaCheck = (on, label, onClick, key, disabled) =>
  React.createElement(
    "label",
    { key: key || label, style: { display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12, color: c.text, cursor: disabled ? "default" : "pointer", marginRight: 14 } },
    React.createElement("input", { type: "checkbox", checked: !!on, disabled: !!disabled, onChange: onClick }),
    label,
  );
const llqaInput = (value, onChange, opt) =>
  React.createElement("input", {
    key: (opt && opt.key) || "in",
    type: (opt && opt.type) || "text",
    value: value == null ? "" : value,
    placeholder: (opt && opt.placeholder) || "",
    onChange: (e) => onChange(e.target.value),
    style: { padding: "6px 8px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 7, color: c.text, fontSize: 12, width: (opt && opt.width) || 90, ...((opt && opt.style) || {}) },
  });
const llqaRow = (kids, key) => React.createElement("div", { key, style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } }, kids);

/* ---------- Timetable: Make-ups ---------- */
const LLQA_MK_STATE = {
  upcoming: ["Upcoming", "accent"],
  today: ["Today", "success"],
  done: ["✓ Done", "success"],
  absent: ["✗ Absent", "danger"],
  missing: ["⚠ Not logged", "danger"],
  cancelled: ["Cancelled", "textSec"],
  waived: ["Not needed", "textSec"],
};
const llqaTellMakeup = (m) => {
  const s = llqaFindStudent(m.sid);
  llqaOpen("message", { studentId: m.sid, student: s || undefined, template: "makeupBooked", extra: { makeupWhen: llqaMakeupWhen(m), teacher: m.teacher }, msgKey: "mk:" + m.id });
};
const llqaTellMakeupTeacher = (m) => {
  const t = (LLQAApp.ctx.teachers || []).find((x) => String(x.id) === String(m.teacherId)) || { name: m.teacher };
  llqaOpen("queue", {
    title: "Make-up — teacher",
    items: [{ student: { name: t.name, parent: t.name, phone: t.phone || "", country: "Pakistan" }, template: "makeupTeacher", key: "mkt:" + m.id, extra: { name: t.name, makeupPkt: llqaMakeupPkt(m), student: m.student } }],
  });
};
const LLQAMakeupTab = () => {
  const ctx = LLQAApp.ctx;
  const today = todayPK();
  const manage = llqaCanManage();
  const [f, setF] = useState("owed");
  const [q, setQ] = useState("");
  const owed = llqaMakeupOwed(today);
  const all = llqaMakeups().filter((m) => m.status === "booked" || m.status === "cancelled");
  const booked = all.filter((m) => m.status === "booked").sort((a, b) => String(a.date + a.slot).localeCompare(String(b.date + b.slot)));
  const ahead = booked.filter((m) => m.date >= today);
  const past = booked.filter((m) => m.date < today).reverse();
  const pol = llqaMakeupPolicy();
  const ql = q.trim().toLowerCase();
  const hit = (txt) => !ql || String(txt || "").toLowerCase().includes(ql);
  const month = today.slice(0, 7);
  const doneMonth = past.filter((m) => m.date.slice(0, 7) === month && llqaMakeupState(m, today) === "done").length;
  const notLogged = past.filter((m) => llqaMakeupState(m, today) === "missing").length;
  const togg = (k) => manage && llqaSetOpt({ makeupPolicy: { ...pol, [k]: !pol[k] } });
  const owedRows = owed.filter((x) => hit(x.stu && x.stu.name) || hit(x.it.teacher));
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Owed", owed.length, "missed classes to make up", owed.length ? c.warn : c.text),
      llqaStat("Booked ahead", ahead.length, ahead.filter((m) => m.date === today).length + " today"),
      llqaStat("Done — " + llqaMonthLabel(month), doneMonth, "make-ups taught and logged", c.success),
      llqaStat("Not logged", notLogged, "past make-ups without a class log", notLogged ? c.danger : c.text),
    ),
    llqaCard([
      llqaH("🧩 When is a make-up owed?", "Missed classes from the last " + llqaMany(Number(llqaOpt("makeupDays")) || 14, "day") + " show up here by themselves. A make-up is a one-time class on a set date: it appears in Today's Classes and the teacher's day, and it is never booked over another class."),
      React.createElement(
        "div",
        { key: "p" },
        llqaCheck(pol.teacherLeave, "Teacher on leave / class off", () => togg("teacherLeave"), "tl", !manage),
        llqaCheck(pol.excused, "Excused absence", () => togg("excused"), "ex", !manage),
        llqaCheck(pol.absent, "Absent (not excused)", () => togg("absent"), "ab", !manage),
        llqaCheck(pol.holiday, "Holidays", () => togg("holiday"), "ho", !manage),
      ),
    ]),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaChips([["owed", "Owed", owed.length], ["ahead", "Booked", ahead.length], ["past", "Past", past.length + all.filter((m) => m.status === "cancelled").length]], f, setF),
      llqaSearch(q, setQ, "Search student or teacher…"),
      manage ? llqaMini("＋ Arrange a make-up", () => llqaOpen("makeup", {}), { big: true, tone: "accent", key: "add" }) : null,
    ),
    f === "owed"
      ? llqaCard(
          owedRows.length === 0
            ? React.createElement("div", { style: { color: c.success, fontSize: 12 } }, "✓ No make-ups owed.")
            : llqaTable(
                ["Student", "Missed class", "Why", ""],
                owedRows.map((x) =>
                  React.createElement(
                    "tr",
                    { key: x.key },
                    llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, x.stu.name), llqaSmall(x.stu.parent || "", null, "p")], "a"),
                    llqaTd([React.createElement("div", { key: "d" }, llqaDateLabel(x.date) + " · " + LLQABooking.fmt12(x.it.slot) + " PKT"), llqaSmall((x.it.famTime ? x.it.rowDay + " " + x.it.famTime + " family time · " : "") + x.it.teacher, null, "t")], "b"),
                    llqaTd(llqaPill(LLQA_MAKEUP_WHY[x.why] || x.why, x.why === "teacherLeave" ? c.warn : c.accent), "c"),
                    llqaTd(
                      manage
                        ? React.createElement(
                            "div",
                            { style: { display: "flex", gap: 5, justifyContent: "flex-end" } },
                            llqaMini("🧩 Find a time", () => llqaOpen("makeup", { studentId: x.stu.id, missed: x }), { key: "f", tone: "success" }),
                            llqaMini("Not needed", () => llqaWaiveMissed(x, "Not needed"), { key: "w", title: "Never suggest a make-up for this class" }),
                          )
                        : null,
                      "d",
                      { whiteSpace: "nowrap" },
                    ),
                  ),
                ),
              ),
        )
      : llqaCard(
          (() => {
            const list = (f === "ahead" ? ahead : [...past, ...all.filter((m) => m.status === "cancelled")]).filter((m) => hit(m.student) || hit(m.teacher));
            if (!list.length) return React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, f === "ahead" ? "No make-ups booked ahead." : "No past make-ups.");
            return llqaTable(
              ["Student", "When (family)", "Pakistan time · teacher", "For", "", ""],
              list.map((m) => {
                const st = llqaMakeupState(m, today);
                const d = LLQA_MK_STATE[st] || [st, "textSec"];
                return React.createElement(
                  "tr",
                  { key: m.id },
                  llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, m.student), llqaSmall(m.parent || "", null, "p")], "a"),
                  llqaTd(llqaMakeupWhen(m) + " " + llqaZoneShort(m.tz), "b"),
                  llqaTd([React.createElement("div", { key: "p" }, llqaMakeupPkt(m)), llqaSmall(m.teacher, null, "t")], "c"),
                  llqaTd([llqaPill(LLQA_MAKEUP_WHY[m.reason] || "Arranged", c.textSec, null, "w"), m.missedDate ? llqaSmall("missed " + llqaDateLabel(m.missedDate), null, "md") : null], "d"),
                  llqaTd(llqaPill(d[0], c[d[1]]), "e"),
                  llqaTd(
                    m.status === "booked" && manage
                      ? React.createElement(
                          "div",
                          { style: { display: "flex", gap: 5, justifyContent: "flex-end" } },
                          llqaMini("💬 Family", () => llqaTellMakeup(m), { key: "fm" }),
                          llqaMini("💬 Teacher", () => llqaTellMakeupTeacher(m), { key: "tm" }),
                          llqaMakeupExtraBtn(m), // v76: a make-up as an extra class
                          m.date >= today ? llqaMini("📅 Move", () => llqaOpen("makeup", { studentId: m.sid, moving: m }), { key: "mv", title: "Another day or time; the old one is cancelled in the same step" }) : null, // v98
                          m.date >= today
                            ? llqaMini("✕ Cancel", () => {
                                if (confirm("Cancel " + m.student + "'s make-up on " + llqaMakeupWhen(m) + "? The missed class shows as owed again.")) llqaSetMakeup(m.id, { status: "cancelled", cancelledAt: new Date().toISOString(), missedKey: "" });
                              }, { key: "x" })
                            : null,
                        )
                      : null,
                    "f",
                    { whiteSpace: "nowrap" },
                  ),
                );
              }),
            );
          })(),
        ),
  );
};
// Pop-up: pick a time for a make-up (for a missed class, or arranged by hand).
// moving (v98): the make-up that gets another time; the old one is cancelled in the same step
const LLQAMakeupModal = ({ studentId, missed: missed0, moving, onClose }) => {
  const missed = missed0 || (moving && moving.missedDate ? { why: moving.reason, date: moving.missedDate, key: moving.missedKey, moving: moving.id } : null);
  const ctx = LLQAApp.ctx;
  const [sid, setSid] = useState(studentId != null ? String(studentId) : "");
  const [anyT, setAnyT] = useState(false);
  const [sel, setSel] = useState(-1);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const s = sid ? llqaFindStudent(sid) : null;
  const res = s ? llqaMakeupOptions(s, { anyTeacher: anyT, missed: missed0 || null, moving: moving ? moving.id : "" }) : { list: [] };
  const opts = (ctx.students || []).filter((x) => x && x.status !== "quit" && llqaRowsOf(x).length).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const book = () => {
    const x = res.list[sel];
    if (!s || !x) {
      setErr(llqaBad(s ? "Pick a time first." : "Choose the student.", [s ? "Times" : "Student"]));
      return;
    }
    const r = llqaBookMakeup(s, x, missed || null, note);
    if (r.error) {
      setErr(llqaBad(r.error));
      return;
    }
    if (moving) llqaSetMakeup(moving.id, { status: "cancelled", cancelledAt: new Date().toISOString(), missedKey: "", movedTo: r.rec.id });
    onClose();
    const m = r.rec;
    llqaToast({
      kind: "makeup",
      key: "mk-" + m.id,
      text: (moving ? "🧩 Make-up moved: " : "🧩 Make-up booked: ") + m.student + " — " + llqaMakeupWhen(m) + " " + llqaZoneShort(m.tz) + " with " + m.teacher + " (" + llqaMakeupPkt(m) + " PKT).",
      actions: [
        { label: "💬 Tell the family", run: () => llqaTellMakeup(m), tone: "success" },
        { label: "💬 Tell " + m.teacher, run: () => llqaTellMakeupTeacher(m) },
      ],
    });
  };
  return llqaShell(
    "🧩 Make-up class" + (s ? " — " + s.name : ""),
    (moving ? "Now: " + llqaMakeupWhen(moving) + " " + llqaZoneShort(moving.tz) + " with " + moving.teacher + ". Choose the new time; the old one is cancelled. " : "") +
      (missed ? "For the class missed on " + llqaDateLabel(missed.date) + " (" + (LLQA_MAKEUP_WHY[missed.why] || missed.why) + ")." : "A one-time class on a date you choose."),
    React.createElement(
      "div",
      null,
      studentId == null
        ? React.createElement(Inp, { label: "Student *", value: sid, onChange: (v) => { setSid(v); setSel(-1); setErr(""); }, options: opts.map((x) => ({ value: String(x.id), label: llqaStuName(x) + (x.teacher ? " — " + llqaTeacherText(x) : "") })) })
        : null,
      s
        ? React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 } },
              React.createElement("div", { style: { color: c.textSec, fontSize: 11 } }, "Usual: " + (llqaRowsOf(s).map((r) => r.day + " " + LLQABooking.timeLabel(r.time)).join(", ") || "—") + " · " + (res.own || "no teacher yet")),
              llqaCheck(anyT, "Any free teacher (not only " + (res.own || "the usual one") + ")", () => { setAnyT(!anyT); setSel(-1); }, "any"),
            ),
            res.error
              ? React.createElement("div", { style: { color: c.danger, fontSize: 12 } }, res.error)
              : res.list.length === 0
                ? React.createElement("div", { style: { color: c.warn, fontSize: 12 } }, "No free time in the next week" + (anyT ? "." : " with " + (res.own || "the usual teacher") + " — tick “Any free teacher”."))
                : React.createElement(
                    "div",
                    { "data-llqa-group": "Times", style: { display: "flex", flexDirection: "column", gap: 6, maxHeight: 320, overflowY: "auto" } },
                    res.list.map((x, i) =>
                      React.createElement(
                        "button",
                        {
                          key: x.date + x.slot + x.t.id,
                          type: "button",
                          onClick: () => {
                            setSel(i);
                            setErr("");
                          },
                          style: { textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "1px solid " + (sel === i ? c.accent : c.border), background: sel === i ? c.accentBg : c.bgDeep, color: c.text, cursor: "pointer", fontSize: 12 },
                        },
                        React.createElement("b", null, llqaDateLabel(x.f.famDate) + " · " + x.f.famTime),
                        " " + llqaZoneShort(x.tz) + " — " + llqaDateLabel(x.date) + " " + LLQABooking.fmt12(x.slot) + " PKT · " + x.t.name + (x.own ? " (usual teacher)" : ""),
                      ),
                    ),
                  ),
            React.createElement("div", { style: { marginTop: 10 } }, React.createElement(Inp, { label: "Note (optional)", value: note, onChange: setNote })),
          )
        : React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "Choose the student."),
      err ? React.createElement("div", { style: { color: c.danger, fontSize: 12, marginTop: 8 } }, err) : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini(moving ? "✓ Move make-up" : "✓ Book make-up", book, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 640 },
  );
};

/* ---------- Timetable: each teacher's day ---------- */
const LLQATeacherDayTab = () => {
  const ctx = LLQAApp.ctx;
  const today = todayPK();
  const manage = llqaCanManage();
  // "next" = the next 24 hours (today's remaining classes and tonight's)
  const [date, setDate] = useState("next");
  const [open, setOpen] = useState({});
  const next = date === "next";
  const day = next ? llqaTeacherNext() : llqaTeacherDay(date);
  const logx = llqaLogIndex(ctx.messageLog);
  const unsent = day.list.filter((x) => !logx.keys.has(llqaDayKey(x.t, x.date)));
  const sendable = unsent.filter((x) => llqaPhone(x.t.phone, "Pakistan"));
  const classes = day.list.reduce((a, x) => a + x.rows.length, 0);
  const title = next ? "Next 24 hours — from " + LLQABooking.fmt12(llqaHm(day.from)) + " today (Pakistan time)" : llqaDateLabel(date) + " · Pakistan time";
  const when = (r) => (next && r.date !== today ? llqaDateLabel(r.date) + " " : "") + LLQABooking.fmt12(r.slot);
  const base = next ? today : date;
  const printAll = () => {
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return;
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
    w.document.write(
      "<html><head><title>Teachers — " + esc(title) + "</title><style>body{font-family:sans-serif;font-size:12px}h2{margin:16px 0 4px}td{padding:3px 8px;border-bottom:1px solid #ddd}</style></head><body><h1>Classes — " + esc(title) + "</h1>" +
        day.list.map((x) => "<h2>" + esc(x.t.name) + "</h2><table>" + x.rows.map((r) => "<tr><td>" + esc(when(r)) + "</td><td>" + esc(r.student) + "</td><td>" + esc(r.course) + "</td><td>" + esc(r.fam) + "</td><td>" + esc(r.note) + "</td></tr>").join("") + "</table>").join("") +
        "</body></html>",
    );
    w.document.close();
    w.focus();
    w.print();
  };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaMini("⏭ Next 24 h", () => setDate("next"), { key: "nx", tone: next ? "accent" : undefined, solid: next, title: "Today's remaining classes and tonight's" }),
      llqaMini("◀", () => setDate(llqaAddDays(base, -1)), { key: "p", title: "Previous day" }),
      llqaMini("Today", () => setDate(today), { key: "t", tone: date === today ? "accent" : undefined, solid: date === today }),
      llqaMini("Tomorrow", () => setDate(llqaAddDays(today, 1)), { key: "tm", tone: date === llqaAddDays(today, 1) ? "accent" : undefined, solid: date === llqaAddDays(today, 1) }),
      llqaMini("▶", () => setDate(llqaAddDays(base, 1)), { key: "n", title: "Next day" }),
      React.createElement("div", { key: "d", style: { color: c.text, fontSize: 13, fontWeight: 700, marginLeft: 6 } }, title),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Teachers working", day.list.length, llqaMany(classes, "class")),
      llqaStat("Schedules not sent", unsent.length, unsent.length - sendable.length ? unsent.length - sendable.length + " without a usable number" : "by WhatsApp, one click each", unsent.length ? c.warn : c.success),
      llqaStat("Covers", day.list.reduce((a, x) => a + x.rows.filter((r) => r.kind === "cover").length, 0), "classes taken for a teacher on leave"),
      llqaStat("Need a teacher", day.needs.length, "teacher on leave, no cover yet", day.needs.length ? c.danger : c.text),
    ),
    day.holiday
      ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, llqaLabel("🗓 " + (day.holiday.name || "Holiday") + " — the academy is closed, no classes.")))
      : null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 } },
      manage && sendable.length ? llqaMini("💬 Send " + sendable.length + " schedule" + (sendable.length === 1 ? "" : "s") + " — one click each", () => llqaOpen("queue", { title: "Teachers' schedules — " + (next ? "next 24 hours" : llqaDateLabel(date)), items: llqaTeacherDayItems(day) }), { big: true, solid: true, tone: "success", key: "s" }) : null,
      day.list.length ? llqaMini("⎙ Print all", printAll, { big: true, key: "pr" }) : null,
      day.needs.length ? llqaMini("🔁 Leave Cover", () => llqaGo("timetable", "leavecover"), { big: true, key: "lc", tone: "warn" }) : null,
    ),
    day.needs.length
      ? llqaCard([
          llqaH("⚠ Still need a teacher", "These classes are not in anyone's day yet."),
          React.createElement("div", { key: "l", style: { fontSize: 12, color: c.danger, whiteSpace: "pre-wrap" } }, day.needs.map((r) => "• " + when(r) + " — " + r.student + " (" + r.it.teacher + " on leave)").join("\n")),
        ])
      : null,
    day.list.length === 0 && !day.holiday
      ? llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "No classes on this day."))
      : day.list.map((x) => {
          const sent = logx.keys.has(llqaDayKey(x.t, x.date));
          const isOpen = open[x.t.id] != null ? open[x.t.id] : day.list.length <= 6;
          return llqaCard(
            [
              React.createElement(
                "div",
                { key: "h", style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", cursor: "pointer" }, onClick: () => setOpen({ ...open, [x.t.id]: !isOpen }) },
                React.createElement(
                  "div",
                  null,
                  React.createElement("span", { style: { fontWeight: 800, color: c.text, fontSize: 13 } }, (isOpen ? "▾ " : "▸ ") + x.t.name),
                  React.createElement("span", { style: { color: c.textSec, fontSize: 11, marginLeft: 8 } }, x.rows.length + " class" + (x.rows.length === 1 ? "" : "es") + " · " + when(x.rows[0]) + "–" + when(x.rows[x.rows.length - 1])),
                ),
                React.createElement(
                  "div",
                  { style: { display: "flex", gap: 5 }, onClick: (e) => e.stopPropagation() },
                  sent ? llqaPill("✓ sent", c.success, null, "ok") : null,
                  manage
                    ? llqaMini(sent ? "💬 Send again" : "💬 Send", () =>
                        llqaOpen("queue", {
                          title: "Schedule — " + x.t.name,
                          items: [llqaTeacherDayItem(x, sent)],
                        }),
                      { key: "s", tone: "success", disabled: !llqaPhone(x.t.phone, "Pakistan") })
                    : null,
                ),
              ),
              isOpen
                ? React.createElement(
                    "div",
                    { key: "t", style: { marginTop: 8 } },
                    llqaTable(
                      ["Pakistan time", "Student", "Family time", ""],
                      x.rows.map((r, i) =>
                        React.createElement(
                          "tr",
                          { key: i },
                          llqaTd(when(r), "a", { whiteSpace: "nowrap", fontWeight: 700 }),
                          llqaTd([React.createElement("div", { key: "n" }, r.student), llqaSmall(r.course, null, "c")], "b"),
                          llqaTd(r.fam || "—", "c"),
                          llqaTd(r.kind === "cover" ? llqaPill("🔁 " + r.note, c.accent) : r.kind === "makeup" ? llqaPill("🧩 make-up", c.accent) : null, "d"),
                        ),
                      ),
                    ),
                  )
                : null,
            ],
            { key: x.t.id },
          );
        }),
  );
};

/* ---------- Timetable: capacity heatmap ---------- */
const LLQACapacityTab = (props) => {
  const B = LLQABooking;
  const [sh, setSh] = useState((props && props.shift) || "Night");
  const [cell, setCell] = useState(null);
  const cap = llqaCapacity(sh);
  if (!cap) return null;
  const max = Math.max(1, ...Object.values(cap.cells).map((x) => x.free.length));
  const tone = (n) => (n === 0 ? "danger" : n <= Math.max(1, Math.round(max * 0.25)) ? "warn" : "success");
  const col = (n) => c[tone(n)];
  const total = cap.free + cap.booked;
  const pick = cell ? cap.cells[cell] : null;
  const [pd, ps] = cell ? cell.split("|") : [];
  const rowsByHour = cap.slots.map((s) => {
    const n = cap.days.reduce((a, d) => a + cap.cells[d + "|" + s].free.length, 0);
    return { s, n };
  });
  const busiest = rowsByHour.slice().sort((a, b) => a.n - b.n || a.s.localeCompare(b.s)).slice(0, 3);
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaChips(Object.keys(TT_DATA).map((k) => [k, k]), sh, (k) => {
        setSh(k);
        setCell(null);
      }),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Teachers", cap.teachers, sh + " shift"),
      llqaStat("Booked", total ? Math.round((cap.booked / total) * 100) + "%" : "—", cap.booked + " of " + total + " teacher-slots a week"),
      llqaStat("Free teacher-slots", cap.free, "a week, to sell", cap.free ? c.success : c.danger),
      llqaStat("Waiting families", Object.values(cap.demand).reduce((a, n) => a + n, 0), "want a time in this shift", Object.keys(cap.demand).length ? c.warn : c.text),
    ),
    !cap.teachers ? llqaNoTeachers(sh) : llqaCard([ // v70: no red wall of zeros for a shift with no teachers
      llqaH("🌡 Free teachers at each time", "Number = teachers free then (Pakistan time, every week). Red = full · amber = nearly full · green = room. The hourglass shows families on the waitlist for that time. Click a time to see who is free."),
      React.createElement(
        "div",
        { key: "g", style: { overflowX: "auto" } },
        React.createElement(
          "table",
          { style: { borderCollapse: "separate", borderSpacing: 3, fontSize: 11 } },
          React.createElement(
            "thead",
            null,
            React.createElement("tr", null, React.createElement("th", { style: { color: c.textSec, fontWeight: 600, padding: 4 } }, ""), cap.slots.map((s) => React.createElement("th", { key: s, style: { color: c.textSec, fontWeight: 600, padding: "4px 2px", whiteSpace: "nowrap", fontSize: 10 } }, B.fmt12(s).replace(":00", "").replace(" ", "")))),
          ),
          React.createElement(
            "tbody",
            null,
            cap.days.map((d) =>
              React.createElement(
                "tr",
                { key: d },
                React.createElement("td", { style: { color: c.text, fontWeight: 700, padding: "4px 6px" } }, d),
                cap.slots.map((s) => {
                  const k = d + "|" + s;
                  const x = cap.cells[k];
                  const dem = cap.demand[k] || 0;
                  const n = x.free.length;
                  return React.createElement(
                    "td",
                    {
                      key: s,
                      title: d + " " + B.fmt12(s) + " PKT — " + n + " free" + (dem ? " · " + dem + " waiting" : ""),
                      onClick: () => setCell(cell === k ? null : k),
                      style: {
                        minWidth: 34,
                        height: 30,
                        textAlign: "center",
                        cursor: "pointer",
                        borderRadius: 5,
                        color: llqaTextOn(tone(n), n === 0 ? 70 : Math.round(30 + (60 * n) / max)), // v68: readable on every shade
                        fontWeight: 800,
                        background: "color-mix(in srgb, " + col(n) + " " + (n === 0 ? 70 : Math.round(30 + (60 * n) / max)) + "%, transparent)",
                        outline: cell === k ? "2px solid " + c.text : dem ? "2px solid " + c.warn : "none",
                      },
                    },
                    n,
                    dem ? React.createElement("div", { style: { fontSize: 9, fontWeight: 700 } }, llqaLabel("⏳" + dem)) : null,
                  );
                }),
              ),
            ),
          ),
        ),
      ),
      pick
        ? React.createElement(
            "div",
            { key: "c", style: { marginTop: 10, fontSize: 12, color: c.text } },
            React.createElement("b", null, pd + " " + B.fmt12(ps) + " PKT: "),
            pick.free.length ? pick.free.join(", ") + " free" : "everyone is booked",
            React.createElement(
              "div",
              { style: { color: c.textSec, fontSize: 11, marginTop: 4 } },
              "Family time: " + LLQA_ZONES.map(([tz, n]) => n + " " + B.fmt12(llqaHm(((llqaSlotMin(ps) - (B.offsetAt("Asia/Karachi", new Date()) - B.offsetAt(tz, new Date()))) % 1440 + 1440) % 1440))).join(" · "),
            ),
          )
        : null,
      React.createElement("div", { key: "b", style: { color: c.textSec, fontSize: 11, marginTop: 8 } }, "Fullest hours: " + busiest.map((x) => B.fmt12(x.s) + " (" + x.n + " free)").join(", ")),
    ]),
    !cap.teachers ? null : llqaCard([
      llqaH("🎯 Best times to offer new families", "Family-friendly hours (3–9 PM on weekdays, 9 AM–8 PM at weekends, their own clock) with the most free teachers in this shift."),
      React.createElement(
        "div",
        { key: "z", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 8 } },
        LLQA_ZONES.map(([tz, n]) => {
          const best = llqaBestTimes(cap, tz, 5);
          return React.createElement(
            "div",
            { key: tz, style: { background: c.bgDeep, borderRadius: 8, padding: "8px 10px" } },
            React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 12 } }, n),
            best.length
              ? best.map((x, i) => React.createElement("div", { key: i, style: { fontSize: 11, color: c.textSec } }, x.day + " " + x.famTime + " — " + x.free + " free"))
              : React.createElement("div", { style: { fontSize: 11, color: c.textMuted } }, "No family-friendly time in this shift"),
          );
        }),
      ),
    ]),
  );
};

/* ---------- Sales: leads ---------- */
const LLQA_LEAD_COL = { new: "accent", contacted: "warn", trial: "purple", won: "success", lost: "textSec" };
const LLQALeadsTab = (props) => {
  const ctx = LLQAApp.ctx;
  const today = todayPK();
  const manage = llqaCanManage();
  const [f, setF] = useState("due");
  const [q, setQ] = useState("");
  const leads = llqaLeads();
  const st = new Map(leads.map((l) => [l.id, llqaLeadStatus(l)]));
  const stats = llqaLeadStats(today);
  const ql = q.trim().toLowerCase();
  const FILT = [
    ["due", "Follow up today", (l) => llqaLeadDue(l, today)],
    ["new", "New", (l) => st.get(l.id) === "new"],
    ["contacted", "Contacted", (l) => st.get(l.id) === "contacted"],
    ["trial", "Trial booked", (l) => st.get(l.id) === "trial"],
    ["won", "Enrolled", (l) => st.get(l.id) === "won"],
    ["lost", "Lost", (l) => st.get(l.id) === "lost"],
    ["all", "All", () => true],
  ];
  const test = (FILT.find((x) => x[0] === f) || FILT[0])[2];
  const shown = leads
    .filter((l) => test(l) && (!ql || [l.name, l.parent, l.phone, l.email, l.source, l.country, l.state].some((v) => String(v || "").toLowerCase().includes(ql))))
    .sort((a, b) => String(a.next || "9999").localeCompare(String(b.next || "9999")) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const due = leads.filter((l) => llqaLeadDue(l, today));
  const dueSend = due.filter((l) => llqaPhone(l.phone, l.country));
  const book = (l) => {
    if (typeof props.openAdd === "function") props.openAdd(llqaLeadForm(l));
  };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Follow up today", stats.due, "new or contacted, follow-up date reached", stats.due ? c.warn : c.success),
      llqaStat("Open leads", stats.open, stats.week + " new this week"),
      llqaStat("Trial booked", stats.trial, "waiting to enrol"),
      llqaStat("Conversion", stats.rate == null ? "—" : stats.rate + "%", "enrolled ÷ (enrolled + lost), 90 days", c.success),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } },
      llqaSearch(q, setQ, "Search name, parent, phone, source…"),
      manage ? llqaMini("＋ New lead", () => llqaOpen("lead", {}), { big: true, solid: true, tone: "accent", key: "n" }) : null,
      manage && dueSend.length
        ? llqaMini("💬 Follow up " + dueSend.length + " — one click each", () =>
            llqaOpen("queue", {
              title: "Leads — follow-ups",
              items: dueSend.map((l) => ({ student: llqaLeadAsStudent(l), template: st.get(l.id) === "new" ? "leadWelcome" : "leadFollowUp", key: "lead:" + l.id + ":" + today })),
            }),
          { big: true, tone: "success", key: "q" })
        : null,
    ),
    React.createElement("div", { style: { marginBottom: 10 } }, llqaChips(FILT.map(([k, l, t]) => [k, l, leads.filter(t).length]), f, setF)),
    llqaCard(
      shown.length === 0
        ? React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, leads.length ? "No lead in this filter." : "No leads yet. Add every inquiry here (website, WhatsApp, calls): the CRM reminds you to follow up until it becomes a trial — or you mark it lost.")
        : llqaTable(
            ["Lead", "Source", "Status", "Next follow-up", "Last note", ""],
            shown.map((l) => {
              const s0 = st.get(l.id);
              const digits = llqaPhone(l.phone, l.country);
              const last = (Array.isArray(l.log) ? l.log : [])[(l.log || []).length - 1];
              const late = llqaLeadDue(l, today) && l.next && l.next < today;
              const kid = l.studentId != null && l.studentId !== "" ? llqaFindStudent(l.studentId) : null; // v100
              const fam = s0 === "new" || s0 === "contacted" ? llqaPhoneFam(l.phone, l.country) : "";
              const why = s0 === "lost" ? l.lostReason || (kid && kid.status === "quit" ? kid.qReason : "") : s0 === "won" && kid && kid.status === "quit" ? "left" + (kid.qDate ? " " + llqaDateLabel(kid.qDate) : "") + (kid.qReason ? ": " + kid.qReason : "") : "";
              return React.createElement(
                "tr",
                { key: l.id },
                llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, (l.name || "—") + (l.parent ? " · " + l.parent : "")), llqaSmall((digits ? "+" + digits : l.phone || "no phone") + " · " + [l.state, l.country].filter(Boolean).join(", ") + " · " + (l.course || "Quran") + " · added " + llqaDateLabel(llqaAtDay(l.createdAt)), digits ? null : c.warn, "p")], "a"),
                llqaTd(l.source || "—", "b"),
                llqaTd([llqaPill((LLQA_LEAD_STAGES.find((x) => x[0] === s0) || [s0, s0])[1], c[LLQA_LEAD_COL[s0]] || c.textSec, null, "s"), why ? llqaSmall(why, null, "r") : fam ? llqaSmall("already a family: " + fam, c.warn, "r") : null], "c"),
                llqaTd(s0 === "new" || s0 === "contacted" ? React.createElement("span", { style: { color: late ? c.danger : llqaLeadDue(l, today) ? c.warn : c.text, fontWeight: late ? 700 : 400 } }, l.next ? llqaDateLabel(l.next) + (late ? " · late" : "") : "today") : "—", "d", { whiteSpace: "nowrap" }),
                llqaTd(last ? [React.createElement("div", { key: "t", style: { fontSize: 11 } }, last.text || "—"), llqaSmall(llqaAgo(last.at) + (last.by ? " · " + last.by : ""), null, "w")] : React.createElement("span", { style: { color: c.textMuted, fontSize: 11 } }, "—"), "e", { maxWidth: 260 }),
                llqaTd(
                  manage
                    ? React.createElement(
                        "div",
                        { style: { display: "flex", gap: 4, justifyContent: "flex-end", flexWrap: "wrap" } },
                        llqaMini("💬", () => llqaOpen("message", { student: llqaLeadAsStudent(l), template: s0 === "new" ? "leadWelcome" : "leadFollowUp", msgKey: "lead:" + l.id + ":" + today }), { key: "m", disabled: !digits, title: "WhatsApp" }),
                        llqaMini("📞", () => llqaCall(digits, { name: l.name || "", template: "call", key: "leadcall:" + l.id + ":" + today }), { key: "c", disabled: !digits, title: "Call" }),
                        s0 === "new" || s0 === "contacted" ? llqaMini("✍ Note", () => llqaOpen("leadNote", { leadId: l.id }), { key: "n", tone: "accent" }) : null,
                        s0 === "new" || s0 === "contacted" ? llqaMini("➜ Book trial", () => book(l), { key: "b", tone: "success", title: "Add Student opens filled in" }) : null,
                        s0 === "trial" && l.studentId != null ? llqaMini("Trial Pipeline", () => llqaGo("sales", "pipeline"), { key: "tp" }) : null,
                        s0 === "lost" && !kid ? llqaMini("↩ Open again", () => { llqaLeadAgain(l); llqaToast({ kind: "info", ttl: 6000, text: "✓ " + (l.parent || l.name) + " is an open lead again, follow-up today." }); }, { key: "ag", tone: "accent" }) : null, // v100
                        llqaMini("Edit", () => llqaOpen("lead", { leadId: l.id }), { key: "e" }),
                      )
                    : null,
                  "f",
                  { whiteSpace: "nowrap" },
                ),
              );
            }),
          ),
    ),
  );
};
const LLQALeadModal = ({ leadId, onClose }) => {
  const old = leadId ? llqaLeads().find((l) => l.id === leadId) : null;
  const today = todayPK();
  const st0 = old ? llqaLeadStatus(old) : "new", kid0 = old && old.studentId != null && old.studentId !== "" ? llqaFindStudent(old.studentId) : null; // v100
  const [lost, setLost] = useState(false);
  const [f, setF] = useState(() => ({ name: "", parent: "", phone: "", email: "", country: "USA", state: "", course: "Quran", source: "WhatsApp", referredBy: "", wantDay: "", wantTime: "", next: today, notes: "", ...(old ? llqaFormOpen(old) : {}) }));
  const [err, setErr] = useState("");
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const states = (typeof COUNTRY_STATES !== "undefined" && COUNTRY_STATES[f.country]) || [];
  const save = () => {
    if (leadId && !old) return setErr(LLQA_GONE_TEXT);
    const g = llqaFormNow(f, old); // v93: a follow-up note written on another computer meanwhile stays
    if (!String(g.parent || "").trim() && !String(g.name || "").trim()) {
      const t = "Enter the parent's or the student's name.";
      setErr(llqaBad(t, [["Student name", t, true], ["Parent / guardian", t, true]]));
      return;
    }
    if (!String(g.phone || "").trim()) {
      setErr(llqaBad("Enter a phone / WhatsApp number — follow-ups need it.", ["Phone / WhatsApp"]));
      return;
    }
    const odd = llqaReachBad(g, old, "Phone / WhatsApp"); // v103
    if (odd) return setErr(llqaBad(odd));
    const dupe = llqaLeadDupe({ ...g, id: old ? old.id : undefined }); // v79
    if (dupe) {
      setErr(llqaBad("This number is already " + (llqaLeadStatus(dupe) === "trial" ? "a lead with a trial booked: " : "an open lead: ") + (dupe.parent || dupe.name || "a family") + (dupe.next ? " (follow-up " + llqaDateLabel(dupe.next) + ")" : "") + ". Add a note to that lead instead.", ["Phone / WhatsApp"]));
      return;
    }
    const rec = llqaSaveLead({ ...g, status: old ? old.status : "new" });
    if (!rec) {
      setErr("Leads can't be saved here.");
      return;
    }
    onClose();
    const fam = old ? "" : llqaPhoneFam(rec.phone, rec.country); // v100
    if (!old) llqaToast({ kind: "info", ttl: fam ? 15000 : 8000, text: "✓ Lead saved: " + (rec.parent || rec.name) + ". Follow-up " + (rec.next && rec.next > today ? llqaDateLabel(rec.next) : "today") + "." + (fam ? " This number is already a family of the academy: " + fam + "." : ""), actions: llqaPhone(rec.phone, rec.country) ? [{ label: "💬 Welcome message", run: () => llqaOpen("message", { student: llqaLeadAsStudent(rec), template: "leadWelcome", msgKey: "lead:" + rec.id + ":" + today }), tone: "success" }] : [] });
  };
  return llqaShell(
    old ? "Edit lead" : "🎯 New lead",
    "An inquiry before the trial. When the trial is booked (➜ Book trial), it follows the student by itself.",
    React.createElement(
      "div",
      { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0 10px" } },
      React.createElement(Inp, { label: "Student name", value: f.name, onChange: set("name") }),
      React.createElement(Inp, { label: "Parent / guardian", value: f.parent, onChange: set("parent") }),
      React.createElement(Inp, { label: "Phone / WhatsApp *", hint: llqaPhoneHint(f.phone, f.country), value: f.phone, onChange: set("phone"), placeholder: "+1 555 010 1234" }),
      React.createElement(Inp, { label: "Email", value: f.email, onChange: set("email") }),
      React.createElement(Inp, { label: "Country", value: f.country, onChange: (v) => setF({ ...f, country: v, state: "" }), options: LLQA_COUNTRIES }), // v95
      states.length ? React.createElement(Inp, { label: "State / Province", value: f.state, onChange: set("state"), options: states }) : React.createElement(Inp, { ...llqaCityBox(f.country, f.state), value: f.state, onChange: set("state") }),
      React.createElement(Inp, { label: "Course", value: f.course, onChange: set("course"), options: ["Quran", "Subject"] }),
      React.createElement(Inp, { label: "Source", value: f.source, onChange: set("source"), options: LLQA_LEAD_SOURCES }),
      f.source === "Referral" ? React.createElement(Inp, { label: "Referred by", value: f.referredBy, onChange: set("referredBy") }) : null,
      React.createElement(Inp, { label: "Wanted day", value: f.wantDay, onChange: set("wantDay"), options: ["", ...LLQABooking.DAYS] }),
      React.createElement(Inp, { label: "Wanted time (their clock)", value: f.wantTime, onChange: set("wantTime"), options: ["", ...LLQABooking.TIMES].map((t) => ({ value: t, label: t ? LLQABooking.timeLabel(t) : "—" })) }),
      React.createElement(Inp, { label: "Next follow-up", type: "date", value: f.next, onChange: set("next") }),
      React.createElement("div", { style: { gridColumn: "1 / -1" } }, React.createElement(Inp, { label: "Notes", value: f.notes, onChange: set("notes") })),
      lost
        ? React.createElement(
            "div",
            { style: { gridColumn: "1 / -1", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", margin: "2px 0 8px" } },
            React.createElement("span", { style: { color: c.textSec, fontSize: 12 } }, "Why was it lost?"),
            LLQA_LEAD_LOST.map((r) => llqaMini(r, () => { llqaLeadLost(old, r); onClose(); llqaToast({ kind: "info", ttl: 6000, text: "✓ " + (old.parent || old.name) + " is marked lost: " + r + "." }); }, { key: r, tone: "danger" })),
          )
        : null,
      err ? React.createElement("div", { style: { gridColumn: "1 / -1", color: c.danger, fontSize: 12 } }, err) : null,
    ),
    [
      // v100: an entry made by mistake can go (it could only be marked lost, and lowered “Conversion”)
      old && llqaCanManage() && (st0 === "new" || st0 === "contacted" || (st0 === "lost" && !kid0))
        ? llqaMini("🗑 Delete", () => llqaConfirm("Delete this lead? Use it for an entry made by mistake; a family that said no is “Mark lost”.", () => { llqaLeadDelete(old); onClose(); llqaToast({ kind: "info", ttl: 6000, text: "✓ The lead " + (old.parent || old.name) + " is deleted." }); }, { yes: "Delete", title: "Delete the lead", danger: true }), { key: "del", big: true, tone: "danger" })
        : null,
      old && (st0 === "new" || st0 === "contacted") ? llqaMini("Mark lost…", () => setLost(!lost), { key: "l", big: true }) : null,
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("✓ Save lead", save, { key: "ok", big: true, solid: true, tone: "success" }),
    ],
    { onClose, width: 680 },
  );
};
const LLQALeadNoteModal = ({ leadId, onClose }) => {
  const l = llqaLeads().find((x) => x.id === leadId);
  const today = todayPK();
  const [out, setOut] = useState("No answer");
  const [text, setText] = useState("");
  const [next, setNext] = useState(llqaAddDays(today, 1));
  if (!l) return llqaShell("Lead not found", "", null, [llqaMini("Close", onClose, { key: "c", big: true })], { onClose });
  const save = () => {
    const saved = llqaLeadNote(l, text, out === "Not interested" ? "" : next, out);
    if (saved && out === "Not interested") llqaLeadLost(saved, text.trim() || "Not interested");
    onClose();
  };
  return llqaShell(
    "✍ Follow-up — " + (l.parent || l.name),
    (Array.isArray(l.log) && l.log.length ? l.log.length + " earlier note" + (l.log.length === 1 ? "" : "s") + " · last " + llqaAgo(l.log[l.log.length - 1].at) : "First contact") + (l.phone ? " · " + l.phone : ""),
    React.createElement(
      "div",
      null,
      React.createElement("div", { style: { marginBottom: 8 } }, llqaChips(["No answer", "Interested", "Call back later", "Not interested"].map((x) => [x, x]), out, setOut)),
      React.createElement("textarea", { value: text, onChange: (e) => setText(e.target.value), rows: 3, placeholder: "What was said (optional)", style: llqaTextStyle }),
      out !== "Not interested"
        ? React.createElement(
            "div",
            { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 8 } },
            React.createElement("span", { style: { color: c.textSec, fontSize: 11 } }, "Next follow-up:"),
            [1, 2, 7].map((n) => llqaMini("+" + n + " day" + (n === 1 ? "" : "s"), () => setNext(llqaAddDays(today, n)), { key: "d" + n, tone: next === llqaAddDays(today, n) ? "accent" : undefined, solid: next === llqaAddDays(today, n) })),
            llqaInput(next, setNext, { type: "date", width: 150, key: "dt" }),
          )
        : React.createElement("div", { style: { color: c.textSec, fontSize: 11, marginTop: 8 } }, "Saving marks the lead lost."),
      Array.isArray(l.log) && l.log.length
        ? React.createElement("div", { style: { marginTop: 10, maxHeight: 140, overflowY: "auto", fontSize: 11, color: c.textSec } }, l.log.slice().reverse().map((e, i) => React.createElement("div", { key: i }, llqaDateLabel(llqaAtDay(e.at)) + " — " + e.text)))
        : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("✓ Save", save, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 560 },
  );
};

/* ---------- Sales: revenue & churn ---------- */
const llqaBars = (data, w, h) => {
  // data: [{ label, a, b }] — two bars per month (billed, collected)
  const max = Math.max(1, ...data.flatMap((d) => [d.a || 0, d.b || 0]));
  const bw = Math.max(8, Math.floor(w / data.length / 3));
  return React.createElement(
    "svg",
    { width: "100%", viewBox: "0 0 " + w + " " + (h + 20), style: { maxWidth: w, display: "block" } },
    data.map((d, i) => {
      const x = i * (w / data.length) + 6;
      const ha = Math.round(((d.a || 0) / max) * h);
      const hb = Math.round(((d.b || 0) / max) * h);
      return React.createElement(
        "g",
        { key: i },
        React.createElement("rect", { x, y: h - ha, width: bw, height: ha, rx: 2, fill: "var(--booked)", opacity: 0.55 }), // v70: never a status colour
        React.createElement("rect", { x: x + bw + 2, y: h - hb, width: bw, height: hb, rx: 2, fill: "var(--success)" }),
        React.createElement("text", { x: x + bw, y: h + 14, textAnchor: "middle", fontSize: 10, fill: "var(--textSec)" }, d.label),
      );
    }),
  );
};
const LLQARevenueTab = () => {
  const ctx = LLQAApp.ctx;
  const manage = llqaCanManage();
  const rev = llqaRevenue(6);
  const fx = llqaUsdRates(ctx.appSettings) || llqaOpt("fx") || {}; // v71: one set of rates (Settings → Payment Gateways), older Autopilot rates only until that has a USD rate
  const [edit, setEdit] = useState(false);
  const [rates, setRates] = useState(() => ({ ...fx }));
  const cur = rev.months[rev.months.length - 1];
  const curs = [...new Set(rev.months.flatMap((m) => [...Object.keys(m.billed), ...Object.keys(m.collected)]).concat(Object.keys(rev.expected)))].filter((k) => k !== "USD").sort();
  const usd = (o) => llqaToUsd(o, fx);
  const one = (o) => (usd(o) != null && Object.keys(o).length > 1 ? "≈ " + usd(o).toLocaleString("en-US") + " USD" : llqaMoney(o));
  const quitReasons = {};
  rev.months.forEach((m) => Object.entries(m.reasons).forEach(([r, n]) => (quitReasons[r] = (quitReasons[r] || 0) + n)));
  // by teacher: active paying students and monthly fees
  let shared = 0;
  const byT = new Map();
  (ctx.students || []).forEach((s) => {
    if (!s || s.status === "quit" || llqaInTrial(s) || !(Number(s.fee_amount) > 0)) return;
    // v93: with several teachers the fee is shared by the number of classes
    const names = llqaTeachersOf(s);
    if (names.length > 1) shared++;
    const cls = names.map((t) => (Array.isArray(s.schedule) ? s.schedule : []).filter((r) => r && llqaLow(r.teacher) === llqaLow(t)).length);
    const sum = cls.reduce((a, n) => a + n, 0);
    (names.length ? names : ["Unassigned"]).forEach((t, i) => {
      if (!byT.has(t)) byT.set(t, { n: 0, fees: {} });
      const r = byT.get(t);
      r.n++;
      r.fees[s.currency || "USD"] = Math.round(((r.fees[s.currency || "USD"] || 0) + Number(s.fee_amount) * (names.length > 1 && sum ? cls[i] / sum : 1)) * 100) / 100;
    });
  });
  const chart = usd ? rev.months.map((m) => ({ label: llqaMonthLabel(m.ym).split(" ")[0].slice(0, 3), a: usd(m.billed), b: usd(m.collected) })) : null;
  const chartOk = chart && chart.every((d) => d.a != null && d.b != null);
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Expected a month", one(rev.expected), rev.paying + " paying students"),
      llqaStat("Collected — " + llqaMonthLabel(cur.ym), one(cur.collected), "billed " + one(cur.billed), c.success),
      llqaStat("Owed now", one(rev.owed), "due and overdue, every month", Object.keys(rev.owed).length ? c.warn : c.text),
      llqaStat("Churn — " + llqaMonthLabel(cur.ym), cur.churn == null ? "—" : cur.churn + "%", cur.quitPaid + " paying student" + (cur.quitPaid === 1 ? "" : "s") + " left of " + cur.startActive, cur.churn ? c.danger : c.text),
      llqaStat("Trials", rev.trials, cur.conv == null ? "none finished this month" : cur.conv + "% enrolled this month"),
    ),
    llqaCard([
      llqaH("📈 Billed and collected, month by month", "Billed = fee bills due that month (the fee cycle). Collected = payments received that month (Fee Cycle and Accounts Receivable). " + (curs.length ? "Other currencies count in USD with your rates." : "")),
      chartOk && !chart.some((d) => d.a || d.b)
        ? React.createElement("div", { key: "ch0", style: { fontSize: 12, color: c.textSec, padding: "10px 0" } }, "No bills or payments in the last 6 months yet.") // v70
        : chartOk
        ? React.createElement("div", { key: "ch" }, llqaBars(chart, 560, 120), React.createElement("div", { style: { marginTop: 6, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" } }, llqaLegend([["Billed", "color-mix(in srgb, var(--booked) 55%, transparent)"], ["Collected", c.success]]), React.createElement("span", { style: { fontSize: 10.5, color: c.textSec } }, "Amounts in USD")))
        : React.createElement("div", { key: "nc", style: { fontSize: 11, color: c.warn } }, "Set a rate to USD for " + curs.filter((k) => !(Number(fx[k]) > 0)).join(", ") + " to see one chart (amounts per currency are below)."),
      React.createElement(
        "div",
        { key: "t", style: { marginTop: 10 } },
        llqaTable(
          ["Month", "Billed", "Collected", "New paying", "Left", "Churn", "Trials enrolled"],
          rev.months
            .slice()
            .reverse()
            .map((m) =>
              React.createElement(
                "tr",
                { key: m.ym },
                llqaTd(llqaMonthLabel(m.ym), "a", { fontWeight: 700 }),
                llqaTd(llqaMoney(m.billed), "b"),
                llqaTd(llqaMoney(m.collected), "c", { color: c.success }),
                llqaTd(String(m.newPaid), "d"),
                llqaTd(String(m.quits), "e", { color: m.quits ? c.danger : c.text }),
                llqaTd(m.churn == null ? "—" : m.churn + "%", "f"),
                llqaTd(m.conv == null ? "—" : m.conv + "% (" + m.trialsWon + " of " + (m.trialsWon + m.trialsLost) + ")", "g"),
              ),
            ),
        ),
      ),
      manage
        ? React.createElement(
            "div",
            { key: "fx", style: { marginTop: 10, fontSize: 11, color: c.textSec } },
            llqaRow([ // v71: the rates live in one place for the whole CRM
              (() => {
                const pk = llqaRates(ctx.appSettings);
                const ks = Object.keys(pk);
                return ks.length ? "Rates (Settings → Payment Gateways): " + ks.map((k) => "1 " + k + " = " + pk[k] + " PKR").join(" · ") : "No exchange rates set yet (Settings → Payment Gateways).";
              })(),
              llqaMini("Change rates", () => llqaOpenSettings("payments"), { key: "e" }),
            ], "r"),
          )
        : null,
    ]),
    React.createElement(
      "div",
      { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 10 } },
      llqaCard([
        llqaH("Why families left (6 months)", ""),
        Object.keys(quitReasons).length
          ? React.createElement("div", { key: "r", style: { fontSize: 12 } }, Object.entries(quitReasons).sort((a, b) => b[1] - a[1]).map(([r, n]) => React.createElement("div", { key: r, style: { display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px solid " + c.border } }, React.createElement("span", null, r), React.createElement("b", null, n))))
          : React.createElement("div", { key: "n", style: { fontSize: 12, color: c.success } }, "✓ Nobody left."),
      ], { key: "q" }),
      llqaCard([
        llqaH("Paying students by teacher", shared ? "A student with several teachers counts for each of them; the fee is shared by the number of classes." : ""),
        byT.size
          ? llqaTable(["Teacher", "Students", "Fees a month"], [...byT.entries()].sort((a, b) => b[1].n - a[1].n).map(([t, r]) => React.createElement("tr", { key: t }, llqaTd(t, "a"), llqaTd(String(r.n), "b"), llqaTd(llqaMoney(r.fees), "c"))))
          : React.createElement("div", { key: "n", style: { fontSize: 12, color: c.textSec } }, "No paying students yet."),
      ], { key: "t" }),
    ),
  );
};

/* ---------- Sales: win-back & referral rewards ---------- */
const LLQAWinbackTab = () => {
  const ctx = LLQAApp.ctx;
  const today = todayPK();
  const manage = llqaCanManage();
  const [days, setDays] = useState(() => llqaWinbackDays().map(String));
  const [offer, setOffer] = useState(() => String(llqaOpt("winbackOffer") || ""));
  const [amt, setAmt] = useState(() => String(llqaOpt("referralReward")));
  const logx = llqaLogIndex(ctx.messageLog);
  const left = (ctx.students || [])
    .filter((s) => s && s.status === "quit" && s.qDate && (llqaDays(String(s.qDate).slice(0, 10), today) || 0) <= 180)
    .sort((a, b) => String(b.qDate).localeCompare(String(a.qDate)));
  const back = (ctx.students || []).filter((s) => s && s.wonBack && s.status !== "quit");
  const refs = llqaReferralRewards();
  const earned = refs.filter((x) => x.state === "earned");
  const saveSet = () => {
    llqaSetOpt({ winback: days.map((x) => parseInt(x, 10) || 1), winbackOffer: offer, referralReward: Number(amt) || 0 });
    llqaToast({ kind: "info", ttl: 5000, text: "✓ Win-back and referral settings saved." });
  };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Left (6 months)", left.length, left.filter((s) => !s.noWinback).length + " to win back"),
      llqaStat("Came back", back.length, "families won back", back.length ? c.success : c.text),
      llqaStat("Referral rewards to give", earned.length, "referred families now paying", earned.length ? c.warn : c.text),
      llqaStat("Rewards given", (ctx.rewards || []).filter((r) => r && r.status === "applied" && r.kind !== "year").length, "off a referrer's fee"),
    ),
    manage
      ? llqaCard([
          llqaH("⚙ Settings", "Win-back messages go out by themselves through Autopilot, " + days.join(", ") + " days after a family leaves (not if marked “don't contact”). A referral reward comes off the referring family's next unpaid bill."),
          llqaRow(
            [
              "Win-back after (days):",
              ...days.map((d, i) => llqaInput(d, (v) => setDays(days.map((x, j) => (j === i ? v : x))), { key: "d" + i, width: 55, type: "number" })),
              "Offer in the 2nd message:",
              llqaInput(offer, setOffer, { key: "o", width: 260, placeholder: "e.g. The first week back is free." }),
              "Referral reward:",
              llqaInput(amt, setAmt, { key: "a", width: 70, type: "number" }),
              "(in the referrer's currency)",
              llqaMini("✓ Save", saveSet, { key: "s", tone: "success", solid: true }),
            ],
            "s",
          ),
        ])
      : null,
    llqaCard([
      llqaH("↩ Families who left", "Win-back messages are suggested in Autopilot when due. “Re-enroll” makes the student active again (billed from today) and opens “Change classes” to book times."),
      left.length === 0
        ? React.createElement("div", { key: "e", style: { color: c.success, fontSize: 12 } }, "✓ Nobody left in the last 6 months.")
        : llqaTable(
            ["Student", "Left", "Why", "Win-back sent", ""],
            left.map((s) => {
              const wb = llqaWinbackDue(s, today);
              const sent = [1, 2, 3].filter((n) => logx.keys.has("winback:" + s.id + ":" + n));
              const digits = llqaPhone(s.phone, s.country);
              return React.createElement(
                "tr",
                { key: s.id },
                llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, s.name), llqaSmall(s.parent || "", null, "p")], "a"),
                llqaTd(llqaDateLabel(String(s.qDate).slice(0, 10)) + " · " + llqaDays(String(s.qDate).slice(0, 10), today) + "d ago", "b", { whiteSpace: "nowrap" }),
                llqaTd(s.qReason || "—", "c"),
                llqaTd(s.noWinback ? llqaPill("don't contact", c.textSec) : llqaStillHere(s) ? llqaPill("still learns " + llqaCourseOf(llqaStillHere(s)), c.success) : [sent.length ? sent.map((n) => "#" + n).join(" ") + " sent" : "none yet", wb && !sent.includes(wb.n) ? llqaSmall("#" + wb.n + " due now", c.warn, "d") : null], "d"),
                llqaTd(
                  manage
                    ? React.createElement(
                        "div",
                        { style: { display: "flex", gap: 4, justifyContent: "flex-end", flexWrap: "wrap" } },
                        llqaMini("💬", () => llqaOpen("message", { studentId: s.id, student: s, template: wb ? wb.tpl : "winBack1", extra: { offer: llqaWinbackOffer() }, msgKey: wb ? wb.key : undefined }), { key: "m", disabled: !digits || s.noWinback, title: "Win-back message" }),
                        llqaMini("↩ Re-enroll", () => {
                          if (!confirm(("Make " + s.name + " active again? " + llqaBackText(s) + " Their old class times are booked again if they are still free; if not, you choose new ones.").replace(/ +/g, " "))) return;
                          llqaWinbackReturn(s);
                          setTimeout(() => llqaToast({ kind: "info", key: "back-" + s.id, ttl: 15000, text: "✓ " + s.name + " is active again. " + llqaStudentBack(s.id), actions: [{ label: "Change classes", run: () => llqaOpen("reschedule", { studentId: s.id }) }] }), 300); // v93
                        }, { key: "r", tone: "success" }),
                        llqaMini(s.noWinback ? "Contact again" : "Don't contact", () => llqaNoWinback(s, !s.noWinback), { key: "x" }),
                      )
                    : null,
                  "e",
                  { whiteSpace: "nowrap" },
                ),
              );
            }),
          ),
    ]),
    llqaCard([
      llqaH("🎁 Referral rewards", "A reward is earned when a referred family becomes a paying student (enrolled and paid). The referrer is the student linked on the referral, or a student / parent whose name matches “Referred by” — confirm it before giving the reward."),
      refs.length === 0
        ? React.createElement("div", { key: "e", style: { color: c.textSec, fontSize: 12 } }, "No referrals have become students yet (References → enroll a referral).")
        : llqaTable(
            ["Referred", "Referred by", "Reward", ""],
            refs.map((x) => {
              const opts = (ctx.students || []).filter((s) => s && s.status !== "quit" && String(s.id) !== String(x.r.studentId)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
              return React.createElement(
                "tr",
                { key: x.r.id },
                llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, x.referred ? x.referred.name : x.r.studentName || "—"), llqaSmall(x.paying ? "paying" : x.referred && llqaInTrial(x.referred) ? "on trial" : "not paying yet", x.paying ? c.success : null, "p")], "a"),
                llqaTd([
                  React.createElement("div", { key: "t" }, x.r.referredBy || "—"),
                  manage && x.state !== "applied"
                    ? llqaSel(x.r.referrerId != null ? String(x.r.referrerId) : x.referrer ? String(x.referrer.id) : "", (v) => llqaLinkReferrer(x.r, v ? parseInt(v, 10) || v : ""), [["", "— link the referring student —"], ...opts.map((s) => [String(s.id), s.name + (s.parent ? " (" + s.parent + ")" : "")])], { key: "ln", style: { marginTop: 4, maxWidth: 240 } })
                    : x.referrer
                      ? llqaSmall(x.referrer.name, null, "rn")
                      : null,
                  !x.linked && x.referrer && x.state !== "applied" ? llqaSmall("matched by name — check it", c.warn, "g") : null,
                ], "b"),
                llqaTd(x.rec ? [llqaPill("✓ " + x.rec.amount + " " + x.rec.currency + " off " + llqaMonthLabel(x.rec.month), c.success, null, "a")] : x.state === "earned" ? llqaPill("earned", c.warn) : x.state === "noReferrer" ? llqaPill("link the referrer", c.warn) : llqaPill("when they pay", c.textSec), "c"),
                llqaTd(
                  manage && x.state === "earned"
                    ? llqaMini("🎁 Give " + (Number(llqaOpt("referralReward")) || 0) + " " + ((x.referrer && x.referrer.currency) || "USD") + " off", () => {
                        const rec = llqaApplyReward(x);
                        if (rec) llqaToast({ kind: "info", ttl: 10000, text: "🎁 " + rec.amount + " " + rec.currency + " off " + llqaMonthLabel(rec.month) + " for " + rec.referrer + ". Autopilot will suggest the thank-you message." });
                      }, { key: "g", tone: "success" })
                    : null,
                  "d",
                  { whiteSpace: "nowrap" },
                ),
              );
            }),
          ),
    ]),
  );
};

/* ---------- Sales tab dispatch, pop-ups, dashboard (v67) ---------- */
Object.assign(LLQA_SALES_TABS, { leads: 1, revenue: 1, winback: 1 });
const LLQASalesTab3 = (props) =>
  props.tab === "leads" ? React.createElement(LLQALeadsTab, props) : props.tab === "revenue" ? React.createElement(LLQARevenueTab, props) : props.tab === "winback" ? React.createElement(LLQAWinbackTab, props) : null;
const LLQA_MODALS3 = { makeup: LLQAMakeupModal, lead: LLQALeadModal, leadNote: LLQALeadNoteModal, addStudent: (p) => React.createElement(LLQAAddStudentWin, p), restore: LLQARestoreWin, templates: LLQATemplateEditor, offClasses: LLQAOffWin }; // v93: + Add Student from a free slot
// More cards on the Dashboard: make-ups owed, schedules to send, leads due.
const LLQADashCards3 = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage()) return null;
  // v67.3: the 24/7 runner's status
  const age = llqaRunnerAge();
  const rInfo = ctx.runnerInfo || {};
  const runnerLine =
    age == null
      ? null
      : React.createElement(
          "div",
          { key: "rn", style: { flexBasis: "100%", fontSize: 11, color: llqaRunnerAlive() ? c.success : c.danger } },
          llqaRunnerAlive()
            ? llqaLabel("🤖 24/7 runner online — last check " + llqaAgo(rInfo.at) + (rInfo.saveError ? " · ⚠ save problem: " + rInfo.saveError : "") + " · your tab leaves the automatic work to it")
            : llqaLabel("⚠ 24/7 runner offline since " + llqaAgo(rInfo.at) + " — this tab does the automatic work while it is down"),
        );
  // v68: the cards themselves go into the main card grid (llqaDashCards3Items); this keeps the runner line
  return runnerLine ? React.createElement("div", { style: { marginBottom: 14 } }, runnerLine) : null;
};
// v68: Leads, Make-ups and Teachers' day — same card style, same grid as the other Dashboard cards
const llqaDashCards3Items = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage()) return [];
  const today = todayPK();
  const owed = llqaMakeupOwed(today).length;
  const logx = llqaLogIndex(ctx.messageLog);
  const tday = llqaTeacherNext().list.filter((x) => !logx.keys.has(llqaDayKey(x.t, x.date))).length;
  const ls = llqaLeadStats(today);
  return [
    llqaCanOpen("sales") && llqaDashCard("leads", "🎯", "Leads", ls.due, ls.due ? "follow-ups due today" : ls.open + " open leads", ls.due ? c.warn : null, () => llqaGo("sales", "leads")),
    llqaCanOpen("timetable") && llqaDashCard("makeups", "🧩", "Make-ups", owed, owed ? "missed classes to make up" : "nothing owed", owed ? c.warn : null, () => llqaGo("timetable", "makeup")),
    llqaCanOpen("procurement") && llqaProcDashCard(), // v83
    llqaCanOpen("timetable") && llqaDashCard("tday", "🧑‍🏫", "Teachers' day", tday, tday ? "schedules not sent — next 24 hours" : "all sent (or no classes)", tday ? c.booked : null, () => llqaGo("timetable", "teacherday")),
  ].filter(Boolean);
};

/* ---------- v68: Dashboard — every number comes from the CRM's own records ----------
   Replaces the old sample figures ("Rs 0", "0/0", a fixed activity list) and the
   charts that were never connected. Each part shows only for people who can open
   the page it comes from. */
// v69: "Good morning" / "Good afternoon" / "Good evening" by the computer's own clock
const llqaGreeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
// v97: a name that is only the role ("super admin") is not said as a name ("Good morning, super"); "mohsin" → "Mohsin"
const llqaFirstName = () => {
  const n = String(((LLQAApp.ctx && LLQAApp.ctx.user) || {}).name || "").trim();
  if (/^(super[\s_-]*admin(istrator)?|admin(istrator)?|owner|super|office|crm)$/i.test(n)) return "";
  const f = n.split(/\s+/)[0] || "";
  return f.charAt(0).toUpperCase() + f.slice(1);
};
// v97: the profit as a share of the revenue. In a month that has just begun the salaries are many times the revenue, and
// "margin -25641.2%" says nothing
const llqaMarginText = (m) => (m == null || !isFinite(m) ? "" : m < -100 ? "costs more than twice the revenue" : "margin " + m + "%");
const llqaMarginPct = (m) => (m == null || !isFinite(m) ? "\u2014" : m < -100 ? "under \u2212100%" : m + "%");
const llqaShortMonth = (ym) => {
  const [y, m] = String(ym).split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 15)).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
};
const llqaNum = (v) => (Number(v) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const llqaDayLabel = (d, today) => {
  if (!d) return "";
  if (d === today) return "today";
  if (d === llqaAddDays(today, -1)) return "yesterday";
  return llqaDateLabel(d);
};
// when something happened: "12 min ago" for times, "today" / "3 Nov" for dates
const llqaWhen = (ev, today) => (ev.iso ? llqaAgo(ev.iso) : llqaDayLabel(ev.date, today));

// a figure with its label, an icon in the figure's colour and one line of detail
const llqaStatTile = (t) =>
  React.createElement(
    "div",
    {
      key: t.key,
      role: t.go ? "button" : undefined,
      tabIndex: t.go ? 0 : undefined,
      className: t.go ? "hover-lift" : undefined,
      title: t.title || undefined,
      onClick: t.go,
      onKeyDown: (e) => { if (t.go && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); t.go(); } },
      style: { cursor: t.go ? "pointer" : "default", position: "relative", overflow: "hidden", minWidth: 0, background: c.bgCard, backdropFilter: "blur(16px)", boxShadow: c.shadow3d, border: "1px solid " + c.border, borderRadius: 12, padding: "14px 16px 13px" },
    },
    React.createElement("div", { style: { position: "absolute", left: 0, right: 0, top: 0, height: 3, background: "linear-gradient(90deg, " + t.tone + ", " + llqaAlpha(t.tone, "00") + " 85%)" } }),
    React.createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 10 } },
      React.createElement(
        "div",
        { style: { width: 32, height: 32, borderRadius: 9, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: llqaAlpha(t.tone, "22"), boxShadow: "inset 0 0 0 1px " + llqaAlpha(t.tone, "38") } },
        React.createElement(t.icon, { size: 16, color: t.tone }),
      ),
      React.createElement("div", { style: { color: c.textSec, fontSize: 11, fontWeight: 600, lineHeight: 1.3 } }, t.label),
    ),
    React.createElement("div", { style: { color: c.text, fontSize: t.small ? 18 : 24, fontWeight: 800, letterSpacing: -0.3, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, t.value),
    React.createElement("div", { style: { color: c.textMuted, fontSize: 10.5, marginTop: 4, lineHeight: 1.4 } }, t.sub),
  );

const llqaPanel = (key, title, sub, body, right) =>
  React.createElement(
    "div",
    { key, style: { minWidth: 0, background: c.bgCard, backdropFilter: "blur(16px)", boxShadow: c.shadow3d, border: "1px solid " + c.border, borderRadius: 14, padding: "16px 18px" } },
    React.createElement(
      "div",
      { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 14 } },
      React.createElement(
        "div",
        { style: { minWidth: 0 } },
        React.createElement("div", { style: { color: c.text, fontSize: 13.5, fontWeight: 700 } }, title),
        sub ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10.5, marginTop: 3, lineHeight: 1.4 } }, sub) : null,
      ),
      right || null,
    ),
    body,
  );

const llqaEmpty = (icon, text) =>
  React.createElement(
    "div",
    { style: { padding: "22px 14px", textAlign: "center", color: c.textMuted, fontSize: 11.5, lineHeight: 1.5, border: "1px dashed " + c.border, borderRadius: 10, background: c.bgDeep } },
    React.createElement(
      "div",
      { style: { width: 38, height: 38, borderRadius: 19, margin: "0 auto 8px", display: "flex", alignItems: "center", justifyContent: "center", background: c.bgHover, boxShadow: "inset 0 0 0 1px " + c.border } },
      React.createElement(llqaIcon(LLQA_EMOJI_ICON[String(icon).replace(/\uFE0F/g, "")] || "layout-grid"), { size: 18, color: c.textSec }), // v69: line icon
    ),
    text,
  );

const llqaLegend = (items) =>
  React.createElement(
    "div",
    { style: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" } },
    items.map(([label, col]) =>
      React.createElement(
        "span",
        { key: label, style: { display: "inline-flex", alignItems: "center", gap: 6, color: c.textSec, fontSize: 10.5, fontWeight: 600 } },
        React.createElement("span", { style: { width: 10, height: 10, borderRadius: 3, background: col, flexShrink: 0 } }),
        label,
      ),
    ),
  );

// columns over the months: one colour, the newest month in full, value on its cap, rest in the tooltip
const llqaColumns = (o) => {
  const max = Math.max(1, ...o.data.map((d) => d.value || 0));
  const H = o.height || 110;
  const n = o.data.length;
  return React.createElement(
    "div",
    { role: "img", "aria-label": o.aria || "" },
    React.createElement(
      "div",
      { style: { display: "flex", alignItems: "flex-end", gap: 6, height: H + 20, borderBottom: "1px solid " + c.border } },
      o.data.map((d, i) => {
        const last = i === n - 1;
        const h = d.value ? Math.max(3, Math.round((d.value / max) * H)) : 0;
        return React.createElement(
          "div",
          { key: d.key, title: d.title, style: { flex: 1, minWidth: 0, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end" } },
          (last || d.value === max) && d.value ? React.createElement("div", { style: { color: c.text, fontSize: 10.5, fontWeight: 700, marginBottom: 4, whiteSpace: "nowrap" } }, o.fmt ? o.fmt(d.value) : d.value) : null,
          React.createElement("div", { style: { width: "70%", maxWidth: 24, height: h, borderRadius: "4px 4px 0 0", background: last ? o.tone : llqaAlpha(o.tone, "73") } }),
        );
      }),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 6, paddingTop: 6 } },
      o.data.map((d, i) =>
        React.createElement("div", { key: d.key, style: { flex: 1, minWidth: 0, textAlign: "center", fontSize: 10, color: i === n - 1 ? c.textSec : c.textMuted, fontWeight: i === n - 1 ? 700 : 500 } }, d.label),
      ),
    ),
  );
};

// joined (up) and left (down) per month around one line
const llqaUpDown = (rows, upCol, downCol) => {
  const max = Math.max(1, ...rows.flatMap((r) => [r.up, r.down]));
  const H = 56;
  const n = rows.length;
  const half = (r, i, up) => {
    const v = up ? r.up : r.down;
    const h = v ? Math.max(3, Math.round((v / max) * H)) : 0;
    const last = i === n - 1;
    return React.createElement(
      "div",
      { key: r.key, title: r.title, style: { flex: 1, minWidth: 0, height: H + 16, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: up ? "flex-end" : "flex-start" } },
      up && (last || v === max) && v ? React.createElement("div", { style: { color: c.text, fontSize: 10.5, fontWeight: 700, marginBottom: 3 } }, "+" + v) : null,
      React.createElement("div", { style: { width: "70%", maxWidth: 24, height: h, borderRadius: up ? "4px 4px 0 0" : "0 0 4px 4px", background: up ? (last ? upCol : llqaAlpha(upCol, "73")) : last ? downCol : llqaAlpha(downCol, "73") } }),
      !up && (last || v === max) && v ? React.createElement("div", { style: { color: c.text, fontSize: 10.5, fontWeight: 700, marginTop: 3 } }, "−" + v) : null,
    );
  };
  return React.createElement(
    "div",
    { role: "img", "aria-label": rows.map((r) => r.title).join("; ") },
    React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "flex-end" } }, rows.map((r, i) => half(r, i, true))),
    React.createElement("div", { style: { height: 1, background: c.border } }),
    React.createElement("div", { style: { display: "flex", gap: 6 } }, rows.map((r, i) => half(r, i, false))),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 6, paddingTop: 2 } },
      rows.map((r, i) => React.createElement("div", { key: r.key, style: { flex: 1, textAlign: "center", fontSize: 10, color: i === n - 1 ? c.textSec : c.textMuted, fontWeight: i === n - 1 ? 700 : 500 } }, r.label)),
    ),
  );
};

// parts of one whole, largest first: one colour, a thin bar each
const llqaRanked = (rows, tone, total) =>
  React.createElement(
    "div",
    null,
    rows.map((r) =>
      React.createElement(
        "div",
        { key: r.label, title: r.label + ": " + r.value + (total ? " (" + Math.round((r.value / total) * 100) + "%)" : ""), style: { marginBottom: 11 } },
        React.createElement(
          "div",
          { style: { display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11.5, marginBottom: 5 } },
          React.createElement("span", { style: { color: c.text, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, r.label),
          React.createElement(
            "span",
            { style: { color: c.textSec, fontWeight: 700, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" } },
            r.value,
            total ? React.createElement("span", { style: { color: c.textMuted, fontWeight: 500 } }, "  ·  " + Math.round((r.value / total) * 100) + "%") : null,
          ),
        ),
        React.createElement(
          "div",
          { style: { height: 8, borderRadius: 4, background: llqaAlpha(tone, "1f"), overflow: "hidden" } },
          React.createElement("div", { style: { width: Math.max(2, (r.value / Math.max(1, rows[0].value)) * 100) + "%", height: "100%", borderRadius: 4, background: tone } }),
        ),
      ),
    ),
  );

// a list row: icon in its colour, what happened, detail, when / link
const llqaFeedRow = (key, icon, tone, title, detail, right, go, last) =>
  React.createElement(
    "div",
    {
      key,
      onClick: go,
      role: go ? "button" : undefined,
      tabIndex: go ? 0 : undefined,
      onKeyDown: (e) => { if (go && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(); } },
      style: { display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0", borderBottom: last ? "none" : "1px solid " + c.border, cursor: go ? "pointer" : "default" },
    },
    React.createElement(
      "div",
      { style: { width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: llqaAlpha(tone, "22"), boxShadow: "inset 0 0 0 1px " + llqaAlpha(tone, "33") } },
      React.createElement(llqaIcon(LLQA_EMOJI_ICON[String(icon).replace(/\uFE0F/g, "")] || "bell"), { size: 15, color: tone }), // v69: line icon
    ),
    React.createElement(
      "div",
      { style: { flex: 1, minWidth: 0 } },
      React.createElement("div", { style: { color: c.text, fontSize: 11.5, fontWeight: 600, lineHeight: 1.35 } }, title),
      detail ? React.createElement("div", { style: { color: c.textSec, fontSize: 10.5, marginTop: 2, lineHeight: 1.4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, detail) : null,
    ),
    right ? React.createElement("div", { style: { color: go ? c.accent : c.textMuted, fontSize: 10.5, fontWeight: go ? 700 : 500, whiteSpace: "nowrap", flexShrink: 0, paddingTop: 1 } }, right) : null,
  );

const LLQADashBody = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user) return null;
  const go = (page, tab) => () => llqaGo(page, tab);
  const can = llqaCanOpen;
  const today = todayPK();
  const students = (ctx.students || []).filter(Boolean);
  const teachers = (ctx.teachers || []).filter(Boolean);
  const activeT = teachers.filter((t) => t.status === "active" || t.status === "new");
  const activeS = students.filter((s) => s.status === "active");
  const live = students.filter((s) => s.status !== "quit");
  const onLeave = students.filter((s) => s.status === "leave").length;
  const money = can("ar") || can("sales") || can("finance");

  /* ---- figures ---- */
  const tiles = [];
  if (can("students")) {
    const byC = {};
    activeS.forEach((s) => { const k = s.country || "Other"; byC[k] = (byC[k] || 0) + 1; });
    const top = Object.entries(byC).sort((a, b) => b[1] - a[1]);
    tiles.push({
      key: "stu", icon: BookOpen, tone: c.success, label: "Active students", value: activeS.length,
      sub: activeS.length ? top.slice(0, 3).map(([k, v]) => k + " " + v).join(" · ") + (top.length > 3 ? " · +" + (top.length - 3) + " more" : "") + (onLeave ? " · " + onLeave + " on leave" : "") : "no active students yet",
      go: go("students"),
    });
  }
  if (can("teachers")) {
    const m = activeT.filter((t) => t.gender === "Male").length;
    const ib = activeT.filter((t) => t.location === "IBA").length;
    tiles.push({ key: "tch", icon: Users, tone: c.accent, label: "Teachers", value: activeT.length, sub: activeT.length ? m + " male · " + (activeT.length - m) + " female · " + ib + " at IBA" : "no active teachers yet", go: go("teachers") });
  }
  if (can("timetable")) {
    let free = 0, total = 0;
    activeT.forEach((t) => { const r = computeFree(t); free += r.free; total += r.total; });
    tiles.push({ key: "free", icon: Clock, tone: c.warn, label: "Free slots", value: free.toLocaleString("en-US"), sub: total ? Math.round(((total - free) / total) * 100) + "% of " + total.toLocaleString("en-US") + " weekly slots booked" : "no timetable yet", go: go("timetable") });
  }
  let rev = null;
  if (money) {
    rev = llqaRevenue(6);
    const now = rev.months[rev.months.length - 1];
    const parts = Object.entries(now.collected).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
    const nPays = (ctx.arPayments || []).filter((p) => p && p.type !== "reward" && String(p.paidDate || "").slice(0, 7) === rev.cur).length;
    tiles.push({
      key: "fees", icon: DollarSign, tone: c.success, small: parts.length > 0,
      label: "Fees received · " + llqaShortMonth(rev.cur),
      value: parts.length ? llqaNum(parts[0][1]) + " " + parts[0][0] : "—",
      sub: parts.length ? (parts.length > 1 ? "+ " + parts.slice(1).map(([k, v]) => llqaNum(v) + " " + k).join(" · ") + " · " : "") + nPays + " payment" + (nPays === 1 ? "" : "s") : "nothing recorded this month yet",
      go: go(can("ar") ? "ar" : "sales", can("ar") ? undefined : "fees"),
    });
  }
  if (can("payroll")) {
    const sal = activeT.reduce((a, t) => a + (Number(t.salary) || 0), 0);
    const withSal = activeT.filter((t) => Number(t.salary) > 0).length;
    tiles.push({ key: "pay", icon: CreditCard, tone: c.cyan, label: "Monthly salaries", small: sal >= 1e6, value: sal ? "Rs " + sal.toLocaleString("en-US") : "—", sub: sal ? withSal + " teacher" + (withSal === 1 ? "" : "s") + " · before bonuses & fines" : "no salaries entered yet", go: go("payroll") });
  }
  if (can("attendance")) {
    const hist = ctx.attendanceHistory || {};
    let present = 0, late = 0, away = 0, marked = 0;
    activeT.forEach((t) => {
      const r = (Array.isArray(hist[t.id]) ? hist[t.id] : []).find((h) => h && h.date === today);
      if (!r) return;
      marked++;
      if (r.status === "Present" || r.status === "Half Day") present++;
      else if (r.status === "Late") late++;
      else if (r.status === "On Leave" || r.status === "Absent") away++;
    });
    tiles.push({
      key: "att", icon: Check, tone: c.purple, label: "Teachers in today", value: present + late + " / " + activeT.length,
      sub: activeT.length ? (activeT.length - marked) + " not marked" + (late ? " · " + late + " late" : "") + (away ? " · " + away + " away" : "") : "no teachers yet",
      go: go("attendance"),
    });
  }

  /* ---- fees over 6 months: one chart per currency (amounts in different currencies never share an axis) ---- */
  let feesPanel = null;
  if (money && rev) {
    const curs = {};
    rev.months.forEach((m) => Object.entries(m.collected).forEach(([k, v]) => { if (v) curs[k] = (curs[k] || 0) + v; }));
    const order = Object.entries(curs).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const shown = order.slice(0, 3);
    const rest = order.slice(3);
    const body = !order.length
      ? llqaEmpty("💳", "No fee payments recorded in the last 6 months. Payments you record in Accounts Receivable or the Fee Cycle show here, month by month.")
      : React.createElement(
          "div",
          null,
          React.createElement(
            "div",
            { style: { display: "grid", gridTemplateColumns: "repeat(" + shown.length + ", minmax(0, 1fr))", gap: 18 } },
            shown.map((k) =>
              React.createElement(
                "div",
                { key: k, style: { minWidth: 0 } },
                React.createElement(
                  "div",
                  { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, gap: 6 } },
                  React.createElement("span", { style: { color: c.text, fontSize: 12, fontWeight: 800 } }, k),
                  React.createElement("span", { style: { color: c.textMuted, fontSize: 10 } }, llqaNum(curs[k]) + " in 6 months"),
                ),
                llqaColumns({
                  height: 92,
                  tone: c.booked, // v70: money received never in a warning colour
                  fmt: (v) => llqaNum(v),
                  aria: "Fees received in " + k + " per month",
                  data: rev.months.map((m) => ({ key: m.ym, label: llqaShortMonth(m.ym), value: m.collected[k] || 0, title: llqaShortMonth(m.ym) + " " + m.ym.slice(0, 4) + ": " + llqaNum(m.collected[k] || 0) + " " + k })),
                }),
              ),
            ),
          ),
          rest.length ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10.5, marginTop: 10 } }, "Also received: " + rest.map((k) => llqaNum(curs[k]) + " " + k).join(" · ")) : null,
        );
    const exp = Object.keys(rev.expected || {}).length ? llqaMoney(rev.expected) : "none yet";
    feesPanel = llqaPanel("fees", "Fees received", "Last 6 months, by the month paid · monthly fees of paying students: " + exp, body);
  }

  /* ---- students by course (active) ---- */
  let coursePanel = null;
  if (can("students")) {
    const by = {};
    activeS.forEach((s) => {
      const subj = Array.isArray(s.specificSubject) ? s.specificSubject.filter(Boolean).join(", ") : String(s.specificSubject || "").trim();
      const k = (s.course || "Other") + (s.course === "Subject" && subj ? " · " + subj : "");
      by[k] = (by[k] || 0) + 1;
    });
    const rows = Object.entries(by).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
    const top = rows.slice(0, 6);
    if (rows.length > 6) top.push({ label: "Other (" + (rows.length - 6) + ")", value: rows.slice(6).reduce((a, r) => a + r.value, 0) });
    coursePanel = llqaPanel("course", "Students by course", activeS.length + " active students", rows.length ? llqaRanked(top, c.success, activeS.length) : llqaEmpty("📚", "No active students yet."));
  }

  /* ---- joined and left, 6 months ---- */
  let flowPanel = null;
  if (can("students") || can("sales")) {
    const r6 = rev || llqaRevenue(6);
    const rows = r6.months.map((m) => ({ key: m.ym, label: llqaShortMonth(m.ym), up: m.newPaid, down: m.quits, title: llqaShortMonth(m.ym) + ": " + m.newPaid + " joined (paying) · " + m.quits + " left" }));
    const joined = rows.reduce((a, r) => a + r.up, 0), left = rows.reduce((a, r) => a + r.down, 0);
    flowPanel = llqaPanel(
      "flow",
      "Students joined and left",
      "Last 6 months · joined = started paying · " + (joined - left >= 0 ? "+" : "−") + Math.abs(joined - left) + " overall",
      joined + left ? llqaUpDown(rows, c.booked, c.danger) : llqaEmpty("📈", "No students joined or left in the last 6 months."), // v70: joined never looks like "left"
      llqaLegend([["Joined", c.booked], ["Left", c.danger]]),
    );
  }

  /* ---- the teaching team ---- */
  let teamPanel = null;
  if (can("teachers")) {
    const parts = [
      ["Male · IBA", activeT.filter((t) => t.gender === "Male" && t.location === "IBA").length, c.accentFill],
      ["Male · WFH", activeT.filter((t) => t.gender === "Male" && t.location === "WFH").length, llqaAlpha(c.accentFill, "8c")],
      ["Female · IBA", activeT.filter((t) => t.gender === "Female" && t.location === "IBA").length, c.seriesBFill], // v70: never the same colour as Male
      ["Female · WFH", activeT.filter((t) => t.gender === "Female" && t.location === "WFH").length, llqaAlpha(c.seriesBFill, "8c")],
    ];
    const other = activeT.length - parts.reduce((a, p) => a + p[1], 0);
    if (other > 0) parts.push(["Other", other, c.textMuted]);
    const n = activeT.length;
    teamPanel = llqaPanel(
      "team",
      "Teaching team",
      n + " active teacher" + (n === 1 ? "" : "s"),
      n
        ? React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              { role: "img", "aria-label": parts.map((p) => p[0] + " " + p[1]).join(", "), style: { display: "flex", gap: 2, height: 12, marginBottom: 14 } },
              parts.filter((p) => p[1] > 0).map((p) => React.createElement("div", { key: p[0], title: p[0] + ": " + p[1], style: { flex: p[1], background: p[2], borderRadius: 6 } })),
            ),
            parts.map((p, i) =>
              React.createElement(
                "div",
                { key: p[0], style: { display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: i < parts.length - 1 ? "1px solid " + c.border : "none" } },
                React.createElement("span", { style: { width: 10, height: 10, borderRadius: 3, background: p[2], flexShrink: 0 } }),
                React.createElement("span", { style: { flex: 1, color: c.text, fontSize: 11.5, fontWeight: 600 } }, p[0]),
                React.createElement("span", { style: { color: c.textSec, fontSize: 11.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" } }, p[1]),
                React.createElement("span", { style: { color: c.textMuted, fontSize: 10.5, width: 38, textAlign: "right", fontVariantNumeric: "tabular-nums" } }, Math.round((p[1] / n) * 100) + "%"),
              ),
            ),
          )
        : llqaEmpty("🧑‍🏫", "No active teachers yet."),
    );
  }

  /* ---- needs attention: the actual families, teachers and requests ---- */
  const todo = [];
  if (can("sales")) {
    live.forEach((s) => {
      const cy = llqaFeeCycle(s, ctx.arPayments, today);
      if (cy && cy.status === "overdue") {
        const amt = Math.round(cy.owed.reduce((a, m) => a + m.left, 0) * 100) / 100;
        todo.push({ k: "fee" + s.id, rank: 0, icon: "💰", tone: c.danger, title: (s.name || "Student") + " — fee overdue", detail: llqaNum(amt) + " " + cy.cur + " · " + cy.owed.length + " month" + (cy.owed.length === 1 ? "" : "s") + (s.parent ? " · " + s.parent : ""), go: go("sales", "fees") });
      }
    });
  }
  if (can("teachers"))
    (ctx.leaves || []).filter((l) => l && l.status === "pending").forEach((l) =>
      todo.push({ k: "lv" + l.id, rank: 1, icon: "🏖", tone: c.warn, title: (l.teacherName || "A teacher") + " asked for " + (l.type || "leave"), detail: (l.from === l.to || !l.to ? llqaDateLabel(l.from) : llqaDateLabel(l.from) + " – " + llqaDateLabel(l.to)) + (l.reason ? " · " + l.reason : ""), go: go("teachers", "leave") }),
    );
  if (can("sales")) {
    llqaPendingRequests(ctx.parentRequests).forEach((r) =>
      todo.push({ k: "rq" + r.id, rank: 2, icon: "📨", tone: c.warn, title: (r.parent || "A parent") + " — " + (r.type === "leave" ? "leave request" : r.type === "time" ? "class time change" : "request"), detail: (r.student || "") + (r.text ? " · " + r.text : ""), go: go("sales", "requests") }),
    );
    live.forEach((s) => {
      const i = llqaTrialInfo(s, { today, arPayments: ctx.arPayments });
      if (i.active && i.stage === "complete") todo.push({ k: "tr" + s.id, rank: 3, icon: "🧪", tone: c.accent, title: (s.name || "Student") + " finished the trial", detail: i.done + "/" + llqaMany(i.target, "class") + " · send the fee message", go: go("sales", "pipeline") });
    });
    (ctx.leads || []).filter((l) => l && (l.status === "new" || l.status === "contacted") && l.next && l.next <= today).forEach((l) =>
      todo.push({ k: "ld" + l.id, rank: 4, icon: "🎯", tone: c.accent, title: (l.name || l.parent || "Lead") + " — follow-up due", detail: (l.source ? l.source + " · " : "") + (l.course || "") + (l.next < today ? " · since " + llqaDateLabel(l.next) : ""), go: go("sales", "leads") }),
    );
  }
  todo.sort((a, b) => a.rank - b.rank);
  const todoShown = todo.slice(0, 6);
  const todoPanel = llqaPanel(
    "todo",
    "Needs attention",
    todo.length ? todo.length + " item" + (todo.length === 1 ? "" : "s") + " · most urgent first" : "nothing waiting",
    todo.length
      ? React.createElement(
          "div",
          null,
          todoShown.map((t, i) => llqaFeedRow(t.k, t.icon, t.tone, t.title, t.detail, "Open →", t.go, i === todoShown.length - 1)),
          todo.length > todoShown.length ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10.5, paddingTop: 8 } }, "+ " + (todo.length - todoShown.length) + " more in the cards above") : null,
        )
      : llqaEmpty("✅", "Nothing needs you right now."),
  );

  /* ---- recent activity: what really happened, newest first ---- */
  const ev = [];
  if (money)
    (ctx.arPayments || []).forEach((p) => {
      if (!p || p.type === "reward" || !p.paidDate) return;
      ev.push({ k: "p" + p.id, date: String(p.paidDate).slice(0, 10), iso: p.postedAt && llqaAtDay(p.postedAt) === String(p.paidDate).slice(0, 10) ? p.postedAt : null, icon: "💰", tone: c.success, title: "Payment received", detail: (p.studentName || p.parent || "") + " · " + llqaNum(p.amount) + " " + (p.currency || "USD") + (p.gateway ? " · " + p.gateway : "") });
    });
  if (can("sales"))
    (ctx.messageLog || []).forEach((m) => {
      if (!m || !m.at) return;
      ev.push({ k: "m" + m.id, date: llqaAtDay(m.at), iso: m.at, icon: m.channel === "email" ? "✉️" : "💬", tone: c.cyan, title: "Message sent — " + llqaTplName(m.template || "custom"), detail: (m.name || "") + (m.by ? " · by " + m.by : "") });
    });
  if (can("students"))
    students.forEach((s) => {
      const d = String(s.addedAt || "").slice(0, 10);
      if (!d) return;
      ev.push({ k: "s" + s.id, date: d, iso: String(s.addedAt).length > 10 ? s.addedAt : null, icon: "🎓", tone: c.purple, title: "New student added", detail: (s.name || "") + " · " + (s.course || "") + (llqaInTrial(s) ? " · trial" : "") });
    });
  if (can("teachers"))
    (ctx.leaves || []).forEach((l) => {
      const at = l && (l.createdAt || (llqaNumMs(l.id) ? new Date(llqaNumMs(l.id)).toISOString() : null));
      if (!at) return;
      ev.push({ k: "l" + l.id, date: llqaAtDay(at), iso: at, icon: "🏖", tone: c.warn, title: "Leave request — " + (l.teacherName || ""), detail: (l.type || "Leave") + " · " + llqaDateLabel(l.from) + (l.to && l.to !== l.from ? " – " + llqaDateLabel(l.to) : "") + " · " + (l.status || "") });
    });
  if (can("sales")) {
    (ctx.parentRequests || []).forEach((r) => {
      if (!r || !r.createdAt || r.type === "proposal") return;
      ev.push({ k: "r" + r.id, date: llqaAtDay(r.createdAt), iso: r.createdAt, icon: "📨", tone: c.warn, title: "Parent request — " + (r.parent || ""), detail: (r.student || "") + " · " + (r.type || "") + " · " + (r.status || "") });
    });
    (ctx.leads || []).forEach((l) => {
      if (!l || !l.createdAt) return;
      ev.push({ k: "d" + l.id, date: llqaAtDay(l.createdAt), iso: l.createdAt, icon: "🎯", tone: c.accent, title: "New lead — " + (l.name || l.parent || ""), detail: (l.source || "") + (l.course ? " · " + l.course : "") + (l.country ? " · " + l.country : "") });
    });
  }
  const stamp = (e) => (e.iso ? Date.parse(e.iso) : Date.parse(e.date + "T23:59:59Z")) || 0;
  ev.sort((a, b) => stamp(b) - stamp(a));
  const evShown = ev.slice(0, 7);
  const actPanel = llqaPanel(
    "act",
    "Recent activity",
    ev.length ? "Payments, messages, new students, leave and requests" : "",
    evShown.length
      ? React.createElement("div", null, evShown.map((e, i) => llqaFeedRow(e.k, e.icon, e.tone, e.title, e.detail, llqaWhen(e, today), null, i === evShown.length - 1)))
      : llqaEmpty("🕊", "No activity recorded yet."),
  );

  const grid = (cols, kids, key) => {
    const list = kids.filter(Boolean);
    if (!list.length) return null;
    return React.createElement("div", { key, className: "llqa-dash-grid", style: { display: "grid", gridTemplateColumns: list.length === 1 ? "1fr" : cols, gap: 14, marginBottom: 14 } }, list);
  };
  return React.createElement(
    "div",
    null,
    tiles.length
      ? React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 12, marginBottom: 16 } }, tiles.map(llqaStatTile))
      : null,
    grid("minmax(0, 2fr) minmax(0, 1fr)", [feesPanel, coursePanel], "g1"),
    grid("minmax(0, 1.4fr) minmax(0, 1fr)", [flowPanel, teamPanel], "g2"),
    grid("minmax(0, 1fr) minmax(0, 1fr)", [todoPanel, actPanel], "g3"),
  );
};

// the most common countries in a list of students: "USA, UK, Canada +2"
const llqaTopCountries = (list, n) => {
  const k = n || 3;
  const by = {};
  (list || []).forEach((s) => { if (s && s.country) by[s.country] = (by[s.country] || 0) + 1; });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]);
  return top.slice(0, k).map(([name]) => name).join(", ") + (top.length > k ? " +" + (top.length - k) : "") || "—";
};

/* ============================================================
   v77 — Finance, all connected. Accounts Receivable on the fee
   cycle (the same as Sales, Fee Status and the Parent Portal);
   families who left owing stay owed and are reminded until they
   pay, an admin stops it, or writes it off; a date the family
   gives holds the reminders until then. Receipts, who did what,
   removed payments kept. Accounts Payable: payments on each bill,
   bills that repeat, reminders, salaries from Payroll. The Finance
   page: money in and out, P&L, cash flow and the next days.
   ============================================================ */
Object.assign(LLQA_V67_DEFAULTS, {
  leftChase: true, // remind families who left owing
  leftEvery: 14, // every n days
  billRemind: 3, // bills: tell the office n days before they are due
  billAhead: 7, // repeating bills: the next one appears n days before it is due
  receiptPrefix: "LLQA-R",
  budgets: {}, // category → a month's budget (PKR)
  cashStart: null, // { date, amount } the money in hand on a day (Cash Flow starts there)
});
const llqaR2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
// the line icons for the money buttons and notes (v69: a leading emoji becomes a line icon)
Object.assign(LLQA_EMOJI_ICON, { "💸": "hand-coins", "🧾": "receipt", "🗑": "trash-2", "⬇": "download", "⎙": "printer", "↺": "undo-2" }); // ("✖" stays a sign: other screens start text with it)
// who may stop or resume a family's reminders, set the date they gave, write fees off, put back a removed payment
const llqaCanChase = (u) => {
  const x = u || (LLQAApp.ctx || {}).user;
  return !!x && (x.role === "superadmin" || llqaUserCan(x, "Fee Recovery"));
};
const llqaStuPatch = (s, fields) => {
  const ctx = LLQAApp.ctx;
  if (!s || typeof ctx.setStudents !== "function") return false;
  ctx.setStudents((prev) => (prev || []).map((x) => (String(x.id) === String(s.id) ? { ...x, ...fields } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields }]);
  return true;
};

/* ---------- fees written off, families who left owing ---------- */
// the amounts written off a family's bills: month → amount
const llqaWoOf = (s) => {
  const m = new Map();
  (Array.isArray(s && s.feeWo) ? s.feeWo : []).forEach((w) => {
    if (w && w.ym && Number(w.amt) > 0) m.set(String(w.ym), llqaR2((m.get(String(w.ym)) || 0) + Number(w.amt)));
  });
  return m;
};
// a family who left: their bills up to the day they left (the ones that fell due while they were with the academy)
const llqaFeeGone = (s, today) => {
  if (!s || s.status !== "quit" || !llqaIsDay(String(s.qDate || "").slice(0, 10))) return null;
  return llqaFeeCycle(s, (LLQAApp.ctx || {}).arPayments, today || todayPK(), { until: String(s.qDate).slice(0, 10) });
};
// …with something still owed (null = nothing)
const llqaFeeLeft = (s, today) => {
  const cy = llqaFeeGone(s, today);
  return cy && cy.left > 0 ? cy : null;
};
// every family's fee cycle: with the academy, or who left (billed up to the day they left)
const llqaAllCycles = (today) => {
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  return llqaCached("v77cy", [ctx.students, ctx.arPayments, ctx.rewards, ctx.appSettings, t, llqaLen(ctx.students), llqaLen(ctx.arPayments)], () =>
    (ctx.students || [])
      .map((s) => {
        if (!s) return null;
        const gone = s.status === "quit";
        const cy = gone ? llqaFeeGone(s, t) : llqaFeeCycle(s, ctx.arPayments, t);
        return cy ? { s, cy, gone } : null;
      })
      .filter(Boolean),
  );
};

/* ---------- a family's reminders: stopped, or waiting for the date they gave ---------- */
const llqaChase = (s) => (s && s.feeChase && typeof s.feeChase === "object" ? s.feeChase : {});
// hold: no fee reminders today. promiseDue: the date the family gave has come (one reminder, up to a week)
const llqaChaseNow = (s, today) => {
  const t = today || todayPK();
  const ch = llqaChase(s);
  if (ch.stop) return { hold: true, stop: ch.stop };
  const p = ch.promise && llqaIsDay(ch.promise.date) ? ch.promise : null;
  if (p && p.date > t) return { hold: true, promise: p };
  if (p && (llqaDays(p.date, t) || 0) <= 7) return { hold: false, promise: p, promiseDue: true, key: "fee:promise:" + s.id + ":" + p.date };
  return { hold: false, promise: p };
};
const llqaChaseHeld = (s, today) => llqaChaseNow(s, today).hold;
// what the family owes, for a message: "95 USD (Sep 2026, Oct 2026)"
const llqaOwedText = (cy) => {
  const open = (cy && cy.months ? cy.months : []).filter((m) => m.left > 0);
  const owed = llqaR2(open.reduce((a, m) => a + m.left, 0));
  return owed + " " + ((cy && cy.cur) || "") + (open.length ? " (" + open.map((m) => llqaMonthLabel(m.ym)).reverse().join(", ") + ")" : "");
};
const llqaLeftEvery = () => Math.max(3, parseInt(llqaOpt("leftEvery"), 10) || 14);
// a family who left owing: the reminder due today (the date they gave; else every n days from 3 days after leaving)
const llqaLeftDue = (s, cy, today) => {
  if (!s || !cy || !(cy.left > 0) || llqaOpt("leftChase") === false) return null;
  const t = today || todayPK();
  const ch = llqaChaseNow(s, t);
  const fee = llqaOwedText(cy);
  if (ch.promiseDue) return { tpl: "feePromise", key: ch.key, reason: "Promised to pay by " + llqaDateLabel(ch.promise.date) + ": " + fee, extra: { fee, promise: llqaDateLabel(ch.promise.date) } };
  if (ch.hold) return null;
  const days = llqaDays(String(s.qDate).slice(0, 10), t);
  if (days == null || days < 3) return null;
  const n = Math.floor((days - 3) / llqaLeftEvery()) + 1;
  return { tpl: "feeLeft", key: "feeleft:" + s.id + ":" + n, n, reason: "Left " + llqaDateLabel(String(s.qDate).slice(0, 10)) + " owing " + fee + " — reminder " + n, extra: { fee } };
};
const llqaChaseLog = (s, what) => [...(Array.isArray(s && s.feeChaseLog) ? s.feeChaseLog : []), { at: new Date().toISOString(), by: llqaPayActor(), what }].slice(-30);
const llqaChaseStop = (s, why) => {
  if (!llqaCanChase() || !s) return false;
  const w = String(why || "").trim();
  return llqaStuPatch(s, { feeChase: { ...llqaChase(s), stop: { by: llqaPayActor(), at: new Date().toISOString(), why: w } }, feeChaseLog: llqaChaseLog(s, "Fee reminders stopped" + (w ? " — " + w : "")) });
};
const llqaChaseResume = (s) => {
  if (!llqaCanChase() || !s) return false;
  return llqaStuPatch(s, { feeChase: { ...llqaChase(s), stop: null }, feeChaseLog: llqaChaseLog(s, "Fee reminders on again") });
};
const llqaChasePromise = (s, date, note) => {
  if (!llqaCanChase() || !s) return false;
  const d = llqaIsDay(date) ? date : "";
  const n = String(note || "").trim();
  return llqaStuPatch(s, {
    feeChase: { ...llqaChase(s), promise: d ? { date: d, by: llqaPayActor(), at: new Date().toISOString(), note: n } : null },
    feeChaseLog: llqaChaseLog(s, d ? "Will pay by " + llqaDateLabel(d) + (n ? " — " + n : "") : "Pay-by date cleared"),
  });
};
// every month still owed is written off at what is left on it
const llqaChaseWriteOff = (s, cy, why) => {
  if (!llqaCanChase() || !s || !cy) return false;
  const w = String(why || "").trim();
  const at = new Date().toISOString();
  const by = llqaPayActor();
  const add = cy.months.filter((m) => m.left > 0).map((m) => ({ ym: m.ym, amt: llqaR2(m.left), cur: cy.cur, by, at, why: w }));
  if (!add.length) return false;
  return llqaStuPatch(s, {
    feeWo: [...(Array.isArray(s.feeWo) ? s.feeWo : []), ...add],
    feeChase: { ...llqaChase(s), promise: null },
    feeChaseLog: llqaChaseLog(s, "Written off: " + llqaOwedText(cy) + (w ? " — " + w : "")),
  });
};
const llqaChaseUndoWo = (s) => {
  if (!llqaCanChase() || !s || !(Array.isArray(s.feeWo) && s.feeWo.length)) return false;
  const was = llqaR2(s.feeWo.reduce((a, w) => a + (Number(w.amt) || 0), 0));
  return llqaStuPatch(s, { feeWo: [], feeChaseLog: llqaChaseLog(s, "Write-off undone (" + was + " " + (s.feeWo[0].cur || s.currency || "") + " owed again)") });
};
// a family's reminders in words (lists, windows)
const llqaChaseText = (s, today) => {
  const ch = llqaChaseNow(s, today);
  if (ch.stop) return "Reminders stopped by " + (ch.stop.by || "an admin") + (ch.stop.why ? " — " + ch.stop.why : "");
  if (ch.promise && ch.hold) return "Will pay by " + llqaDateLabel(ch.promise.date) + " (reminders wait)";
  if (ch.promiseDue) return "Pay-by date " + llqaDateLabel(ch.promise.date) + " has come";
  return "";
};

/* ---------- payments: receipts, who and when, the rate of the day, removed ones kept ---------- */
const llqaFinDoc = () => ((LLQAApp.ctx && LLQAApp.ctx.finance) || {});
const llqaSetFin = (fn) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setFinance !== "function") return false;
  ctx.setFinance((prev) => fn(prev && typeof prev === "object" ? prev : {}));
  return true;
};
const llqaReceiptPrefix = () => String(llqaOpt("receiptPrefix") || "LLQA-R").trim().replace(/\s+/g, "-") || "LLQA-R";
// the next receipt number of that year: LLQA-R-2026-0001
const llqaNextReceipt = (date, list) => {
  const pre = llqaReceiptPrefix() + "-" + String(date || todayPK()).slice(0, 4) + "-";
  let n = 0;
  [...(list || (LLQAApp.ctx || {}).arPayments || []), ...(llqaFinDoc().arRemoved || [])].forEach((p) => {
    const r = String((p && p.receiptNo) || "");
    if (r.startsWith(pre)) n = Math.max(n, parseInt(r.slice(pre.length), 10) || 0);
  });
  return pre + String(n + 1).padStart(4, "0");
};
// the fields every payment saved from v77 carries
const llqaPayStamp = (cur, paidDate, got) => {
  const cu = llqaCurOf(cur);
  const rate = cu !== "PKR" ? Number(llqaRates((LLQAApp.ctx || {}).appSettings)[cu]) || 0 : 0;
  const recv = cu !== "PKR" && Number(got) > 0 ? Math.round(Number(got)) : 0;
  setTimeout(llqaNoTwice, 6000); // v93
  return {
    receiptNo: llqaNextReceipt(paidDate),
    postedBy: llqaPayActor(),
    postedAt: new Date().toISOString(),
    ...(recv ? { pkrReceived: recv } : rate > 0 ? { pkrRate: rate } : {}),
  };
};
// a payment in PKR: the PKR that reached you, else the rate of its day, else today's rate
const llqaFinRates = () => llqaRates((LLQAApp.ctx || {}).appSettings);
const llqaPayPKR = (p, R) => llqaToPKR(p.amount, p.currency || "USD", R || llqaFinRates(), p.pkrReceived, p.pkrRate);
const llqaPayPick = (p) => ({ amount: p.amount, currency: p.currency, fallback: "USD", received: p.pkrReceived, rate: p.pkrRate });
// the same payment twice? same family, amount and day — or the same bank reference
const llqaPayDupe = (f, sid) => {
  const pays = (LLQAApp.ctx || {}).arPayments || [];
  const ref = String(f.receipt || "").trim().toLowerCase();
  return (
    pays.find((p) => p && sid != null && String(p.studentId) === String(sid) && Math.abs((Number(p.amount) || 0) - (Number(f.amount) || 0)) < 0.005 && String(p.paidDate) === String(f.paidDate)) ||
    (ref ? pays.find((p) => p && String(p.receipt || "").trim().toLowerCase() === ref) : null) ||
    null
  );
};
const LLQA_INCOME_TYPES = ["Registration fee", "Certificate fee", "Books & materials", "Donation", "Other"];
// income that isn't a monthly fee (registration, certificates, donations…): counted as money in, never against a fee
const llqaRecordIncome = (f) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setArPayments !== "function") return null;
  const s = f.studentId != null && f.studentId !== "" ? llqaFindStudent(f.studentId) : null;
  const paidDate = f.paidDate || todayPK();
  const cur = f.currency || "PKR";
  const rec = {
    id: llqaNewNum(),
    type: "other",
    category: f.category || "Other",
    payer: String(f.payer || (s && (s.parent || s.name)) || "").trim(),
    studentId: s ? s.id : null,
    studentName: s ? s.name : String(f.payer || "").trim(),
    parent: s ? s.parent || "" : "",
    amount: llqaR2(f.amount),
    currency: cur,
    paidDate,
    gateway: f.gateway || "Bank Transfer",
    receipt: f.receipt || "",
    notes: f.notes || "",
    source: "income",
    ...(f.twinOk ? { twinOk: true } : {}),
    ...llqaPayStamp(cur, paidDate, f.pkrReceived),
  };
  ctx.setArPayments((prev) => [...(prev || []), rec]);
  return rec;
};
const llqaPayEdit = (p, patch) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setArPayments !== "function" || !p) return false;
  const keep = ["amount", "currency", "paidDate", "month", "gateway", "receipt", "notes", "pkrReceived", "category", "payer"];
  const was = {};
  keep.forEach((k) => {
    if (patch[k] !== undefined && String(patch[k]) !== String(p[k] == null ? "" : p[k])) was[k] = p[k] == null ? "" : p[k];
  });
  if (!Object.keys(was).length) return true;
  const edit = { by: llqaPayActor(), at: new Date().toISOString(), was };
  ctx.setArPayments((prev) => (prev || []).map((x) => (x && x.id === p.id ? { ...x, ...patch, editedBy: edit.by, editedAt: edit.at, edits: [...(Array.isArray(x.edits) ? x.edits : []), edit].slice(-10) } : x)));
  return true;
};
// removed with a reason, kept (Accounts Receivable → Payment Posting Sheet → Removed), and can be put back
const llqaPayRemove = (p, why) => {
  const ctx = LLQAApp.ctx;
  const w = String(why || "").trim();
  if (typeof ctx.setArPayments !== "function" || !p || !w) return false;
  const gone = { ...p, removedBy: llqaPayActor(), removedAt: new Date().toISOString(), removedWhy: w };
  if (!llqaSetFin((d) => ({ ...d, arRemoved: [...(Array.isArray(d.arRemoved) ? d.arRemoved : []), gone].slice(-500) }))) return false;
  ctx.setArPayments((prev) => (prev || []).filter((x) => !(x && x.id === p.id)));
  return true;
};
const llqaPayRestore = (r) => {
  const ctx = LLQAApp.ctx;
  if (!llqaCanChase() || typeof ctx.setArPayments !== "function" || !r) return false;
  const back = { ...r };
  ["removedBy", "removedAt", "removedWhy"].forEach((k) => delete back[k]);
  back.restoredBy = llqaPayActor();
  back.restoredAt = new Date().toISOString();
  if (!llqaSetFin((d) => ({ ...d, arRemoved: (Array.isArray(d.arRemoved) ? d.arRemoved : []).filter((x) => !(x && x.id === r.id && x.removedAt === r.removedAt)) }))) return false;
  ctx.setArPayments((prev) => [...(prev || []).filter((x) => !(x && x.id === r.id)), back]);
  return true;
};
// payments that cleared a bill already overdue when they came in (recovery), or saved as recovery
const llqaRecoveryIds = (today) => {
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  return llqaCached("v77rec", [ctx.students, ctx.arPayments, ctx.rewards, ctx.appSettings, t], () => {
    const ids = new Set();
    (ctx.arPayments || []).forEach((p) => p && p.type === "recovery" && ids.add(p.id));
    llqaAllCycles(t).forEach(({ cy }) =>
      cy.months.forEach((m) => (m.pays || []).forEach((p) => {
        if (p && String(p.paidDate || "") >= m.over) ids.add(p.id);
      })),
    );
    return ids;
  });
};
// which months a payment paid ("Sep 2026, Oct 2026")
const llqaPayFor = (p, today) => {
  if (!p || p.type === "other") return "";
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  const map = llqaCached("v77for", [ctx.students, ctx.arPayments, ctx.rewards, ctx.appSettings, t], () => {
    const m = new Map();
    llqaAllCycles(t).forEach(({ cy }) =>
      cy.months.forEach((b) => (b.pays || []).forEach((x) => {
        if (!x) return;
        const k = x.id;
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(b.ym);
      })),
    );
    return m;
  });
  const yms = [...new Set(map.get(p.id) || [])].sort();
  return yms.length ? yms.map(llqaMonthLabel).join(", ") : p.month ? llqaMonthLabel(String(p.month).slice(0, 7)) : "";
};

/* ---------- Accounts Payable: payments on a bill, repeating bills, salaries from Payroll ---------- */
const LLQA_AP_METHODS = ["Bank Transfer", "Cash", "Cheque", "Credit Card", "JazzCash", "EasyPaisa", "Auto-pay", "Online", "Other"];
const LLQA_AP_REPEAT = { month: 1, quarter: 3, year: 12 };
const LLQA_AP_REPEAT_NAME = { month: "Every month", quarter: "Every 3 months", year: "Every year" };
// what has been paid on a bill: its payments (v77), else the paid amount / status kept before
const llqaApPaid = (l) => {
  if (!l) return 0;
  if (Array.isArray(l.pays) && l.pays.length) return llqaR2(l.pays.reduce((a, p) => a + (Number(p && p.amount) || 0), 0));
  return l.status === "paid" ? Number(l.amount) || 0 : l.status === "partial" ? Number(l.paidAmount) || 0 : 0;
};
const llqaApLeft = (l) => Math.max(0, llqaR2((Number(l && l.amount) || 0) - llqaApPaid(l)));
const llqaApState = (l, today) => {
  const t = today || todayPK();
  const amt = Number(l && l.amount) || 0;
  const paid = llqaApPaid(l);
  if (amt > 0 && paid >= amt - 0.005) return "paid";
  if (llqaIsDay(l && l.dueDate) && l.dueDate < t) return "overdue";
  return paid > 0 ? "partial" : "unpaid";
};
const LLQA_AP_STATES = { paid: ["Paid", "success"], partial: ["Part paid", "warn"], unpaid: ["Unpaid", "textSec"], overdue: ["Overdue", "danger"] };
// the fields older screens and reports read (status, paid amount, paid date) follow the payments
const llqaApSync = (l) => {
  if (!l || !(Array.isArray(l.pays) && l.pays.length)) return l;
  const paid = llqaApPaid(l);
  const amt = Number(l.amount) || 0;
  const last = l.pays.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
  return { ...l, paidAmount: paid, status: amt > 0 && paid >= amt - 0.005 ? "paid" : paid > 0 ? "partial" : "unpaid", paidDate: last ? last.date : "" };
};
const llqaApSave = (bill) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setApLiabilities !== "function" || !bill) return null;
  const by = llqaPayActor();
  const at = new Date().toISOString();
  let out = null;
  if (bill.id != null && (ctx.apLiabilities || []).some((x) => x && x.id === bill.id)) {
    ctx.setApLiabilities((prev) => (prev || []).map((x) => (x && x.id === bill.id ? (out = llqaApSync({ ...x, ...bill, editedBy: by, editedAt: at })) : x)));
  } else {
    out = llqaApSync({ pays: [], ...bill, id: bill.id != null ? bill.id : llqaUid("ap"), createdBy: by, createdAt: at });
    ctx.setApLiabilities((prev) => [...(prev || []), out]);
  }
  return out;
};
const llqaApPay = (l, f) => {
  const ctx = LLQAApp.ctx;
  const amt = llqaR2(f && f.amount);
  if (typeof ctx.setApLiabilities !== "function" || !l || !(amt > 0)) return null;
  // v100: named after the payments the bill had, the amount and the day: two people who paid it in the same seconds make one
  // payment, two different payments stay two
  const day = llqaIsDay(f.date) ? f.date : todayPK(), pid = "bp-" + l.id + "-" + (l.pays || []).length + "-" + Math.round(amt * 100) + "-" + day.replace(/-/g, "");
  const pay = { id: pid + ((l.pays || []).some((p) => p && p.id === pid) ? llqaUid("x") : ""), date: day, amount: amt, method: f.method || "Bank Transfer", ref: String(f.ref || "").trim(), note: String(f.note || "").trim(), by: llqaPayActor(), at: new Date().toISOString() };
  const cur = llqaCurOf(l.currency), rate = Number(llqaFinRates()[cur]) || 0; // v100
  if (cur !== "PKR") Object.assign(pay, Number(f.pkr) > 0 ? { pkrPaid: llqaR2(f.pkr) } : rate > 0 ? { pkrRate: rate } : {});
  ctx.setApLiabilities((prev) =>
    (prev || []).map((x) => {
      if (!(x && x.id === l.id)) return x;
      // a bill paid before v77 (a paid amount, no payments): that amount becomes its first payment
      const had = Array.isArray(x.pays) && x.pays.length ? x.pays : llqaApPaid(x) > 0 ? [{ id: llqaUid("bp"), date: x.paidDate || x.dueDate || pay.date, amount: llqaApPaid(x), method: "", ref: "", by: "", at: "", before: true }] : [];
      return had.some((p) => p && p.id === pay.id) ? x : llqaApSync({ ...x, pays: [...had, pay] });
    }),
  );
  return pay;
};
const llqaApUnpay = (l, payId) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setApLiabilities !== "function" || !l) return false;
  ctx.setApLiabilities((prev) =>
    (prev || []).map((x) => {
      if (!(x && x.id === l.id)) return x;
      const pays = (x.pays || []).filter((p) => p.id !== payId);
      const y = { ...x, pays, editedBy: llqaPayActor(), editedAt: new Date().toISOString() };
      return pays.length ? llqaApSync(y) : { ...y, paidAmount: 0, status: "unpaid", paidDate: "" }; // v83: the last payment undone — nothing paid
    }),
  );
  return true;
};
const llqaApApprove = (l) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setApLiabilities !== "function" || !l || !llqaCanManage()) return false;
  ctx.setApLiabilities((prev) => (prev || []).map((x) => (x && x.id === l.id ? { ...x, approvedBy: llqaPayActor(), approvedAt: new Date().toISOString() } : x)));
  return true;
};
const llqaApRemove = (l, why, stop) => {
  const ctx = LLQAApp.ctx;
  const w = String(why || "").trim();
  if (typeof ctx.setApLiabilities !== "function" || !l || !w) return false;
  const gone = { ...l, removedBy: llqaPayActor(), removedAt: new Date().toISOString(), removedWhy: w };
  if (!llqaSetFin((d) => ({ ...d, apRemoved: [...(Array.isArray(d.apRemoved) ? d.apRemoved : []), gone].slice(-500) }))) return false;
  ctx.setApLiabilities((prev) => (prev || []).filter((x) => !(x && x.id === l.id)).map((x) => (stop && x && x.repeat && llqaApSid(x) === llqaApSid(l) ? { ...x, repeat: null } : x))); // v100: stop: no more of this bill
  return true;
};
const llqaApRestore = (r) => {
  const ctx = LLQAApp.ctx;
  if (!llqaCanManage() || typeof ctx.setApLiabilities !== "function" || !r) return false;
  const back = { ...r };
  ["removedBy", "removedAt", "removedWhy"].forEach((k) => delete back[k]);
  if (!llqaSetFin((d) => ({ ...d, apRemoved: (Array.isArray(d.apRemoved) ? d.apRemoved : []).filter((x) => !(x && x.id === r.id && x.removedAt === r.removedAt)) }))) return false;
  ctx.setApLiabilities((prev) => [...(prev || []).filter((x) => !(x && x.id === r.id)), back]);
  return true;
};
// a vendor's details, kept once (phone, bank, account)
const llqaApVendor = (name) => ((llqaFinDoc().vendors || {})[String(name || "").trim().toLowerCase()] || null);
const llqaApSetVendor = (name, info) => {
  const k = String(name || "").trim().toLowerCase();
  if (!k) return false;
  return llqaSetFin((d) => ({ ...d, vendors: { ...(d.vendors || {}), [k]: { ...((d.vendors || {})[k] || {}), ...info, name: String(name).trim(), by: llqaPayActor(), at: new Date().toISOString() } } })); // v83: merged
};
// the due date after this one, on the same day of the month (the last day in a shorter month)
const llqaApNextDue = (l) => {
  const m = LLQA_AP_REPEAT[l && l.repeat && l.repeat.every];
  if (!m || !llqaIsDay(l.dueDate)) return "";
  const ym = llqaMonthAdd(l.dueDate.slice(0, 7), m);
  const day = Math.min(llqaYmDays(ym), Math.max(1, parseInt(l.repeat.day, 10) || parseInt(l.dueDate.slice(8, 10), 10) || 1));
  return ym + "-" + String(day).padStart(2, "0");
};
// the newest bill of each repeating series (a series stops when its newest bill no longer repeats)
const llqaApSeries = (bills) => {
  const by = new Map();
  (bills || []).forEach((l) => {
    if (!l || !(l.seriesId != null || l.repeat)) return;
    const k = String(l.seriesId != null ? l.seriesId : l.id);
    const cur = by.get(k);
    if (!cur || String(l.dueDate || "") > String(cur.dueDate || "")) by.set(k, l);
  });
  return by;
};
// the bills of the series still to come up to a day (not created yet)
// v100: one that was removed is not made again (it was back a minute later, so a repeating bill could never be removed)
const llqaApSid = (l) => String(l && l.seriesId != null ? l.seriesId : (l || {}).id);
const llqaApUpcoming = (bills, until) => {
  const out = [];
  const gone = new Set((llqaFinDoc().apRemoved || []).filter((x) => x && x.dueDate).map((x) => llqaApSid(x) + "|" + x.dueDate));
  llqaApSeries(bills).forEach((l, k) => {
    if (!l.repeat || !LLQA_AP_REPEAT[l.repeat.every]) return;
    let prev = l;
    const sid = l.seriesId != null ? l.seriesId : l.id;
    for (let i = 0; i < 36; i++) {
      const next = llqaApNextDue(prev);
      if (!next || next > until || (l.repeat.until && next > l.repeat.until)) break;
      if (!gone.has(k + "|" + next)) out.push({ k, sid, from: l, dueDate: next });
      prev = { ...prev, dueDate: next };
    }
  });
  return out;
};
// the clock's job: the next bill of each repeating series appears (Settings → Finance: n days before it is due)
const llqaApRepeatRun = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaCanManage() || typeof ctx.setApLiabilities !== "function" || !llqaReadyFor(["apLiabilities"])) return false;
  const today = todayPK();
  const ahead = Math.max(0, parseInt(llqaOpt("billAhead"), 10) || 0);
  const bills = ctx.apLiabilities || [];
  const have = new Set(bills.map((b) => b && String(b.seriesId != null ? b.seriesId : b.id) + "|" + b.dueDate));
  const at = new Date().toISOString();
  const add = llqaApUpcoming(bills, llqaAddDays(today, ahead))
    .filter((x) => !have.has(x.k + "|" + x.dueDate))
    .map((x) => ({
      // the same id on every computer: two admins' screens adding it at the same time save one bill, not two
      id: "aprep_" + String(x.k).replace(/[^A-Za-z0-9_-]/g, "") + "_" + x.dueDate,
      seriesId: x.sid,
      vendor: x.from.vendor || "",
      category: x.from.category || "Other",
      amount: Number(x.from.amount) || 0,
      currency: x.from.currency || "PKR",
      dueDate: x.dueDate,
      reference: "",
      notes: "",
      repeat: { ...x.from.repeat },
      estimate: !!x.from.repeat.varies,
      pays: [],
      status: "unpaid",
      paidAmount: 0,
      paidDate: "",
      auto: true,
      createdBy: llqaByName() || "CRM",
      createdAt: at,
    }));
  if (!add.length) return false;
  ctx.setApLiabilities((prev) => {
    const now = new Set((prev || []).map((b) => b && String(b.seriesId != null ? b.seriesId : b.id) + "|" + b.dueDate));
    return [...(prev || []), ...add.filter((a) => !now.has(String(a.seriesId) + "|" + a.dueDate))];
  });
  llqaToast({
    kind: "info",
    key: "aprepeat",
    text: "🧾 Repeating bills added: " + add.slice(0, 4).map((a) => a.vendor + " " + llqaAmt(a.amount, a.currency) + " due " + llqaDateLabel(a.dueDate) + (a.estimate ? " (amount to confirm)" : "")).join(", ") + (add.length > 4 ? " and " + (add.length - 4) + " more" : "") + ".",
    actions: [{ label: "Accounts Payable", run: () => llqaGo("ap") }],
  });
  return true;
};
// each month's teachers' salaries from Payroll, as one bill (Payroll approves and pays them)
const llqaApPayroll = (today) => {
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  if (typeof llqaPayMonthState !== "function") return [];
  return llqaCached("v77appay", [ctx.teachers, ctx.payrollHistory, ctx.attendanceHistory, ctx.qcViolations, ctx.appSettings, ctx.dailyProgress, ctx.students, ctx.makeups, ctx.covers, ctx.leaves, ctx.calendar, t], () => {
    const out = [];
    for (let ym = LLQA_PAY_FROM; ym <= t.slice(0, 7); ym = llqaMonthAdd(ym, 1)) {
      let st = null;
      try {
        st = llqaPayMonthState(ym);
      } catch (e) {
        st = null;
      }
      if (!st) continue;
      const rows = st.rows.filter((x) => x.r && Number(x.r.net) > 0);
      if (!rows.length) continue;
      const amount = llqaR2(rows.reduce((a, x) => a + Number(x.r.net), 0));
      const pays = rows.filter((x) => x.r.status === "paid").map((x) => ({ id: "pr:" + ym + ":" + x.t.id, date: x.r.paidDate || st.due, amount: llqaR2(x.r.net), method: x.r.paymentMethod || "", ref: x.t.name, by: x.r.paidBy || "", at: x.r.paidAt || "" }));
      out.push({
        id: "payroll:" + ym,
        payroll: true,
        ym,
        vendor: "Teachers' salaries (Payroll)",
        category: "Salaries",
        amount,
        cost: llqaR2(st.rows.reduce((a, x) => a + Math.max(0, (Number(x.r && x.r.net) || 0) + (Number(x.r && x.r.advance) || 0)), 0)), // v100: what the month's work cost (an advance taken from it was paid before)
        currency: "PKR",
        dueDate: st.due,
        pays,
        teachers: rows.length,
        toApprove: st.toApprove.length,
        toPay: st.toPay.length,
        estimate: st.toApprove.length > 0,
        notes: llqaMonthLabel(ym) + " · " + rows.length + " teacher" + (rows.length === 1 ? "" : "s"),
      });
    }
    return out;
  });
};
// v100: salary advances are money that left on the day they were given (Finance never had them: the pay they are taken from is
// smaller, so the month looked cheaper). back: with what was paid back in cash
const llqaApAdvances = (back) =>
  llqaLoans((LLQAApp.ctx || {}).payrollHistory).map((L) => {
    const cash = back ? (Array.isArray(L.cash) ? L.cash : []).filter((x) => x && Number(x.amount) > 0) : [], ref = L.teacher || "";
    const given = llqaIsDay(L.given) ? L.given : L.start + "-01";
    return {
      id: "advance:" + L.id, payroll: true, advance: true, vendor: "Salary advances (Payroll)", category: "Salary advances",
      amount: llqaR2(Number(L.amount) - cash.reduce((a, x) => a + Number(x.amount), 0)), currency: "PKR", dueDate: given, notes: ref,
      pays: [{ id: "ad:" + L.id, date: given, amount: Number(L.amount), method: "", ref, by: L.by || "", at: L.at || "" }, ...cash.map((x) => ({ id: "adb:" + L.id + x.id, date: x.date, amount: -Number(x.amount), method: "Paid back in cash", ref, by: x.by || "", at: x.at || "" }))],
    };
  });
// every bill: the ones typed in Accounts Payable, the salaries from Payroll and the advances
const llqaApAll = (today) => [...((LLQAApp.ctx || {}).apLiabilities || []).filter(Boolean), ...llqaApPayroll(today), ...llqaApAdvances(true)];
// bills to pay soon and overdue (not salaries: Payroll tells about those)
const llqaApDue = (today) => {
  const t = today || todayPK();
  const d = Math.max(0, parseInt(llqaOpt("billRemind"), 10) || 0);
  const list = ((LLQAApp.ctx || {}).apLiabilities || []).filter((l) => l && llqaApLeft(l) > 0 && llqaIsDay(l.dueDate) && l.dueDate <= llqaAddDays(t, d));
  return { soon: list.filter((l) => l.dueDate >= t).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), late: list.filter((l) => l.dueDate < t).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) };
};
const llqaApToast = (x) => {
  const nm = (l) => l.vendor + " " + llqaAmt(llqaApLeft(l), l.currency || "PKR") + " (" + (l.dueDate < todayPK() ? "was due " : "due ") + llqaDateLabel(l.dueDate) + ")";
  const parts = [];
  if (x.late.length) parts.push(x.late.length + " overdue: " + x.late.slice(0, 3).map(nm).join(", ") + (x.late.length > 3 ? "…" : ""));
  if (x.soon.length) parts.push(x.soon.length + " due soon: " + x.soon.slice(0, 3).map(nm).join(", ") + (x.soon.length > 3 ? "…" : ""));
  return { kind: "bills", key: "bills", text: "🧾 Bills to pay — " + parts.join(" · ") + ".", actions: [{ label: "Accounts Payable", run: () => llqaGo("ap") }] };
};

/* ---------- the Finance page: money in and out, what is owed, P&L, the next days ---------- */
const llqaApPKR = (l, n, R) => llqaToPKR(n, l.currency || "PKR", R || llqaFinRates()).pkr;
// v100: a bill paid in dollars keeps the rupees that left the bank, or the rate of that day, like the fees received do: a new
// rate in Settings changed the expenses of every month before
const llqaBpPKR = (l, p, R) => llqaToPKR(p.amount, l.currency || "PKR", R || llqaFinRates(), p.pkrPaid, p.pkrRate);
const llqaApPaidPKR = (l, R) => (Array.isArray(l.pays) && l.pays.length ? l.pays.reduce((a, p) => a + (p ? llqaBpPKR(l, p, R).pkr : 0), 0) : llqaApPKR(l, llqaApPaid(l), R));
const llqaApCostPKR = (l, R) => (llqaCurOf(l.currency) === "PKR" || !(Array.isArray(l.pays) && l.pays.length) ? llqaApPKR(l, l.amount, R) : llqaApPaidPKR(l, R) + llqaApPKR(l, llqaApLeft(l), R));
// a month's fee in rupees: what was paid of it as it came in, the rest at your rate
const llqaMonthPKR = (m, cur, R) => {
  const all = llqaToPKR(m.fee, cur, R), ps = (m.pays || []).filter((p) => p && Number(p.amount) > 0 && llqaCurOf(p.currency, "USD") === llqaCurOf(cur, "USD"));
  const paid = Math.min(Number(m.paid) || 0, Number(m.fee) || 0), sum = ps.reduce((a, p) => a + Number(p.amount), 0);
  if (all.how === "pkr" || !(paid > 0) || !(sum > 0)) return all;
  const rest = llqaToPKR(m.fee - paid, cur, R);
  return { ...rest, how: m.fee - paid > 0.005 ? rest.how : "rate", pkr: (ps.reduce((a, p) => a + llqaPayPKR(p, R).pkr, 0) / sum) * paid + rest.pkr };
};
// money in and out in a month (by the day it moved), in PKR
const llqaFinCash = (ym) => {
  const ctx = LLQAApp.ctx;
  const R = llqaFinRates();
  const inM = (d) => String(d || "").slice(0, 7) === ym;
  const pays = (ctx.arPayments || []).filter((p) => p && inM(p.paidDate));
  const fees = llqaSumPKR(pays.filter((p) => p.type !== "other"), R, llqaPayPick);
  const other = {};
  pays.filter((p) => p.type === "other").forEach((p) => (other[p.category || "Other"] = (other[p.category || "Other"] || 0) + llqaPayPKR(p, R).pkr));
  const out = {};
  let missing = 0;
  llqaApAll().forEach((l) =>
    (l.pays || []).forEach((p) => {
      if (!p || !inM(p.date)) return;
      const x = llqaBpPKR(l, p, R);
      if (x.how === "missing") missing++;
      out[l.category || "Other"] = (out[l.category || "Other"] || 0) + x.pkr;
    }),
  );
  // bills paid before v77 (no payments kept): their paid amount on the day they were paid
  (ctx.apLiabilities || []).forEach((l) => {
    if (!l || (Array.isArray(l.pays) && l.pays.length) || !inM(l.paidDate) || !(llqaApPaid(l) > 0)) return;
    out[l.category || "Other"] = (out[l.category || "Other"] || 0) + llqaApPKR(l, llqaApPaid(l), R);
  });
  const inOther = Object.values(other).reduce((a, v) => a + v, 0);
  const outAll = Object.values(out).reduce((a, v) => a + v, 0);
  return { ym, fees, inFees: fees.pkr, other, inOther, inAll: fees.pkr + inOther, out, outAll, net: fees.pkr + inOther - outAll, missing };
};
// what a month earned and cost: fees billed for it (+ other income), salaries for it, bills due in it, fees written off
const llqaFinPnl = (ym) => {
  const ctx = LLQAApp.ctx;
  const R = llqaFinRates();
  const t = todayPK();
  let fees = 0;
  let missing = 0;
  let wo = 0;
  llqaAllCycles(t).forEach(({ cy }) =>
    cy.months.forEach((m) => {
      if (m.ym !== ym) return;
      const x = llqaMonthPKR(m, cy.cur, R); // v100
      if (x.how === "missing") missing++;
      fees += x.pkr;
    }),
  );
  (ctx.students || []).forEach((s) =>
    (Array.isArray(s && s.feeWo) ? s.feeWo : []).forEach((w) => {
      if (llqaAtDay(w.at).slice(0, 7) === ym) wo += llqaToPKR(w.amt, w.cur || s.currency || "USD", R).pkr;
    }),
  );
  const cash = llqaFinCash(ym);
  const cost = {};
  (ctx.apLiabilities || []).forEach((l) => {
    if (!l || String(l.dueDate || "").slice(0, 7) !== ym) return;
    cost[l.category || "Other"] = (cost[l.category || "Other"] || 0) + llqaApCostPKR(l, R);
  });
  const pr = llqaApPayroll(t).find((x) => x.ym === ym);
  // before Payroll ran (v75), or nothing in Payroll: the basic salaries of the teachers working — only for a month the
  // CRM has money for (a month from before the academy used it would show a loss it never made)
  const active = fees > 0 || cash.inAll > 0 || cash.outAll > 0 || Object.keys(cost).length > 0;
  const salaries = pr ? pr.cost : active ? (ctx.teachers || []).filter((x) => x && x.status !== "resigned" && x.status !== "terminated").reduce((a, x) => a + (Number(x.salary) || 0), 0) : 0;
  const revenue = fees + cash.inOther;
  const costAll = salaries + Object.values(cost).reduce((a, v) => a + v, 0) + wo;
  return { ym, fees, other: cash.other, revenue, salaries, salariesEst: !pr || pr.estimate, cost, wo, costAll, net: revenue - costAll, margin: revenue > 0 ? Math.round(((revenue - costAll) / revenue) * 1000) / 10 : null, missing };
};
// what families owe the academy today (with the academy, or who left), by how late
const llqaFinOwed = (today) => {
  const t = today || todayPK();
  const R = llqaFinRates();
  const rows = [];
  llqaAllCycles(t).forEach(({ s, cy, gone }) => {
    const open = cy.months.filter((m) => m.left > 0 && m.due <= t);
    if (!open.length) return;
    const left = llqaR2(open.reduce((a, m) => a + m.left, 0));
    const oldest = open[open.length - 1];
    const days = llqaDays(oldest.due, t) || 0;
    const x = llqaToPKR(left, cy.cur, R);
    rows.push({ s, cy, gone, open, left, cur: cy.cur, pkr: x.pkr, missing: x.how === "missing", oldest, days, overdue: open.some((m) => m.state === "overdue"), bucket: days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3 });
  });
  const buckets = [0, 0, 0, 0];
  rows.forEach((r) => (buckets[r.bucket] += r.pkr));
  return { rows: rows.sort((a, b) => b.days - a.days || b.pkr - a.pkr), buckets, total: buckets.reduce((a, v) => a + v, 0) };
};
const LLQA_AGE_NAMES = ["1–30 days", "31–60 days", "61–90 days", "Over 90 days"];
// the days ahead: fees falling due, bills due (and repeating ones still to come), salaries due
const llqaFinAhead = (days, today) => {
  const ctx = LLQAApp.ctx;
  const t = today || todayPK();
  const end = llqaAddDays(t, days);
  const R = llqaFinRates();
  const fees = [];
  llqaAllCycles(t).forEach(({ s, cy, gone }) => {
    if (gone) return;
    cy.months.forEach((m) => {
      if (m.left > 0 && m.due > t && m.due <= end) fees.push({ s, date: m.due, amount: m.left, cur: cy.cur });
    });
    for (let k = 0; k <= Math.ceil(days / 28) + 1; k++) {
      const ym = llqaMonthAdd(t.slice(0, 7), k);
      if (cy.months.some((m) => m.ym === ym)) continue;
      const due = ym + "-" + String(Math.min(cy.day, llqaYmDays(ym))).padStart(2, "0");
      if (due > t && due <= end && due >= cy.start) fees.push({ s, date: due, amount: cy.amt, cur: cy.cur });
    }
  });
  const bills = (ctx.apLiabilities || []).filter((l) => l && llqaApLeft(l) > 0 && llqaIsDay(l.dueDate) && l.dueDate > t && l.dueDate <= end).map((l) => ({ l, date: l.dueDate, amount: llqaApLeft(l), cur: l.currency || "PKR", what: l.vendor }));
  llqaApUpcoming(ctx.apLiabilities || [], end).forEach((x) => {
    if (x.dueDate > t && !(ctx.apLiabilities || []).some((b) => b && String(b.seriesId != null ? b.seriesId : b.id) === x.k && b.dueDate === x.dueDate))
      bills.push({ l: x.from, date: x.dueDate, amount: Number(x.from.amount) || 0, cur: x.from.currency || "PKR", what: x.from.vendor, projected: true });
  });
  const pr = llqaApPayroll(t);
  const salaries = pr.filter((p) => llqaApLeft(p) > 0 && p.dueDate > t && p.dueDate <= end).map((p) => ({ date: p.dueDate, amount: llqaApLeft(p), cur: "PKR", what: "Salaries " + llqaMonthLabel(p.ym), estimate: p.estimate }));
  // months after the ones Payroll has: the last month's salaries again
  const lastPr = pr[pr.length - 1];
  if (lastPr)
    for (let k = 1; k <= Math.ceil(days / 28) + 1; k++) {
      const ym = llqaMonthAdd(lastPr.ym, k);
      const due = typeof llqaPayDue === "function" ? llqaPayDue(ym, ctx.appSettings) : "";
      if (due && due > t && due <= end) salaries.push({ date: due, amount: lastPr.amount, cur: "PKR", what: "Salaries " + llqaMonthLabel(ym), estimate: true });
    }
  const pk = (list) => list.reduce((a, x) => a + llqaToPKR(x.amount, x.cur, R).pkr, 0);
  const inPKR = pk(fees);
  const outPKR = pk(bills) + pk(salaries);
  return { days, end, fees: fees.sort((a, b) => a.date.localeCompare(b.date)), bills: bills.sort((a, b) => a.date.localeCompare(b.date)), salaries: salaries.sort((a, b) => a.date.localeCompare(b.date)), inPKR, outPKR, net: inPKR - outPKR };
};
// money in hand: the amount set on a day (Settings → Finance) + what came in − what went out since
const llqaFinPosition = (today) => {
  const cs = llqaOpt("cashStart");
  if (!cs || !llqaIsDay(cs.date) || !(Number(cs.amount) >= 0 || Number(cs.amount) < 0)) return null;
  const t = today || todayPK();
  const ctx = LLQAApp.ctx;
  const R = llqaFinRates();
  const inR = (d) => String(d || "") >= cs.date && String(d || "") <= t;
  let inn = 0;
  let out = 0;
  (ctx.arPayments || []).forEach((p) => p && inR(p.paidDate) && (inn += llqaPayPKR(p, R).pkr));
  llqaApAll(t).forEach((l) => (l.pays || []).forEach((p) => p && inR(p.date) && (out += llqaBpPKR(l, p, R).pkr)));
  (ctx.apLiabilities || []).forEach((l) => {
    if (l && !(Array.isArray(l.pays) && l.pays.length) && inR(l.paidDate)) out += llqaApPKR(l, llqaApPaid(l), R);
  });
  return { from: cs.date, start: Number(cs.amount) || 0, inn, out, now: (Number(cs.amount) || 0) + inn - out };
};
// the months shown on the Finance page (the last n, oldest first)
const llqaFinMonths = (n, today) => {
  const cur = (today || todayPK()).slice(0, 7);
  const out = [];
  for (let i = (n || 6) - 1; i >= 0; i--) out.push(llqaMonthAdd(cur, -i));
  return out;
};
// a CSV download
const llqaCsv = (name, rows) => {
  const safe = (v) => {
    const s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = rows.map((r) => r.map(safe).join(",")).join("\n");
  try {
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 500);
  } catch (e) {}
  return csv;
};

/* ---------- messages ---------- */
(() => {
  const fam = [
    ["feeLeft", "Fees still owed — after leaving",
      "Assalamu Alaikum {parent}, a reminder that {student}'s fees of {fee} are still outstanding from the time with {academy}. Please send them when you can, or reply with a date that suits you. JazakAllah Khair!"],
    ["feePromise", "Fee — the date you gave",
      "Assalamu Alaikum {parent}, as agreed, {student}'s fee ({fee}) is due by {promise}. Please send it when you can and let us know. JazakAllah Khair!"],
    ["feeInvoice", "Fee invoice",
      "Assalamu Alaikum {parent}, {student}'s fee invoice {invoice} for {month}: {fee}, due {due}. JazakAllah Khair!", "ctx"],
  ];
  const have = new Set(LLQA_TEMPLATES.map((x) => x[0]));
  const at = LLQA_TEMPLATES.findIndex((x) => x[0] === "custom");
  LLQA_TEMPLATES.splice(at < 0 ? LLQA_TEMPLATES.length : at, 0, ...fam.filter((x) => !have.has(x[0])));
})();

/* ---------- v77 windows: other income, a family's fee recovery, a payment's corrections, removing with a reason,
   bills (add, pay, vendor), an invoice, Settings → Finance ---------- */
const llqaV77Box = (kids, col) => React.createElement("div", { role: col === c.danger ? "alert" : undefined, style: { background: llqaAlpha(col || c.accent, "12"), border: "1px solid " + llqaAlpha(col || c.accent, "44"), borderRadius: 8, padding: "8px 10px", fontSize: 12, color: c.text, marginBottom: 10 } }, kids);
const llqaV77Grid = (kids) => React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 10px" } }, kids);

// v100: the same bill or the same income entered again went in twice without a word (a fee payment asks since v69): the one
// that is there is shown, and Save has to be pressed once more
const llqaSameText = (a, b) => llqaClean(a).toLowerCase() === llqaClean(b).toLowerCase();
const llqaIncomeTwin = (f) => {
  const amt = llqaR2(f.amount), s = f.studentId ? llqaFindStudent(f.studentId) : null, who = String(f.payer || (s && (s.parent || s.name)) || "");
  if (!(amt > 0) || !llqaClean(who)) return null;
  return (LLQAApp.ctx.arPayments || []).find((p) => p && p.type === "other" && p.category === f.category && llqaR2(p.amount) === amt && (p.currency || "PKR") === f.currency && p.paidDate === f.paidDate && String(p.studentId == null ? "" : p.studentId) === String(f.studentId || "") && llqaSameText(p.payer, who)) || null;
};
const llqaBillTwin = (f) => {
  const amt = llqaR2(f.amount);
  if (!(amt > 0) || !llqaClean(f.vendor)) return null;
  return (LLQAApp.ctx.apLiabilities || []).find((l) => l && llqaSameText(l.vendor, f.vendor) && llqaR2(l.amount) === amt && (l.currency || "PKR") === f.currency && String(l.dueDate || "") === String(f.dueDate || "") && llqaSameText(l.reference, f.reference)) || null;
};
const llqaTwinBox = (what, asked) => llqaV77Box("⚠ Already entered? " + what + ". " + (asked ? "Press Save again to save it a second time." : "Check before saving."), c.warn);
// income that isn't a monthly fee
const LLQAIncomeWin = ({ onClose }) => {
  const ctx = LLQAApp.ctx;
  const [f, setF] = useState({ category: LLQA_INCOME_TYPES[0], payer: "", studentId: "", amount: "", currency: "PKR", paidDate: todayPK(), gateway: "Bank Transfer", receipt: "", pkrReceived: "", notes: "" });
  const [sure, setSure] = useState("");
  const twin = llqaIncomeTwin(f); // v100
  const stu = [{ value: "", label: "— none —" }, ...(ctx.students || []).filter((x) => x && x.status !== "quit").sort((a, b) => String(a.name).localeCompare(String(b.name))).map((x) => ({ value: String(x.id), label: llqaStuName(x) + (x.parent ? " — " + x.parent : "") }))];
  const save = () => {
    const miss = llqaNeed([[!f.studentId && !String(f.payer).trim(), ["Received from", "~Student (optional)"], "Enter who paid, or choose the student."], [!(Number(f.amount) > 0), "Amount received", "Enter the amount received."]]); // v103: all at once
    if (miss) return llqaSay(miss);
    if (twin && sure !== twin.id) return setSure(twin.id);
    const rec = llqaRecordIncome(twin ? { ...f, twinOk: true } : f);
    if (!rec) return alert("Income can't be saved from here.");
    onClose();
    llqaToast({ kind: "info", ttl: 8000, text: "✓ " + rec.category + " recorded: " + llqaAmt(rec.amount, rec.currency) + " from " + (rec.payer || rec.studentName) + " — receipt " + rec.receiptNo + "." });
  };
  return llqaShell(
    "➕ Other income",
    "Registration and certificate fees, books, donations — money in that isn't a monthly fee (it never counts against a fee).",
    React.createElement(
      "div",
      null,
      llqaV77Grid([
        React.createElement(Inp, { key: "t", label: "Type", value: f.category, onChange: (v) => setF({ ...f, category: v }), options: LLQA_INCOME_TYPES }),
        React.createElement(Inp, { key: "p", label: "Received from", value: f.payer, onChange: (v) => setF({ ...f, payer: v }), placeholder: "Name" }),
        React.createElement(Inp, { key: "s", label: "Student (optional)", value: f.studentId, onChange: (v) => setF({ ...f, studentId: v }), options: stu }),
        React.createElement(Inp, { key: "a", label: "Amount received *", type: "number", value: f.amount, onChange: (v) => setF({ ...f, amount: v }) }),
        React.createElement(Inp, { key: "c", label: "Currency", value: f.currency, onChange: (v) => setF({ ...f, currency: v }), options: ["PKR", "USD", "CAD", "GBP", "EUR", "AED", "AUD", "SAR"] }),
        React.createElement(Inp, { key: "d", label: "Date received", type: "date", value: f.paidDate, onChange: (v) => setF({ ...f, paidDate: v }) }),
        React.createElement(Inp, { key: "g", label: "Paid by", value: f.gateway, onChange: (v) => setF({ ...f, gateway: v }), options: LLQA_GATEWAYS }),
        React.createElement(Inp, { key: "r", label: "Reference (optional)", value: f.receipt, onChange: (v) => setF({ ...f, receipt: v }) }),
        llqaCurOf(f.currency) !== "PKR" ? React.createElement(Inp, { key: "k", label: "PKR received (optional)", type: "number", value: f.pkrReceived, onChange: (v) => setF({ ...f, pkrReceived: v }) }) : null,
      ]),
      React.createElement(Inp, { label: "Note (optional)", value: f.notes, onChange: (v) => setF({ ...f, notes: v }) }),
      twin ? llqaTwinBox(twin.category + " " + llqaAmt(twin.amount, twin.currency) + " from " + (twin.payer || twin.studentName || "") + " on " + llqaDateLabel(twin.paidDate) + (twin.receiptNo ? " (" + twin.receiptNo + ")" : ""), sure === twin.id) : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini(twin && sure === twin.id ? "✓ Save anyway" : "✓ Save income", save, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 640 },
  );
};

// a family's fees owed: the date they gave, stop / resume reminders, write off, history
const LLQAChaseWin = ({ studentId, onClose }) => {
  const ctx = LLQAApp.ctx;
  const s = llqaFindStudent(studentId);
  const today = todayPK();
  const [date, setDate] = useState(() => (s && llqaChase(s).promise ? llqaChase(s).promise.date : llqaAddDays(today, 7)));
  const [note, setNote] = useState("");
  const [why, setWhy] = useState("");
  const [woWhy, setWoWhy] = useState(""); // v93: its own box (what was typed under "Stop" stood here too)
  if (!s) return llqaShell("Fee recovery", "This family is no longer in the CRM.", null, [llqaMini("Close", onClose, { key: "x", big: true })], { onClose });
  const gone = s.status === "quit";
  const cy = gone ? llqaFeeGone(s, today) : llqaFeeCycle(s, ctx.arPayments, today);
  const ch = llqaChase(s);
  const can = llqaCanChase();
  const open = cy ? cy.months.filter((m) => m.left > 0) : [];
  const wo = Array.isArray(s.feeWo) ? s.feeWo : [];
  const fs = !gone && cy ? llqaFeeStage(s, cy, today) : null;
  const lf = gone && cy ? llqaLeftDue(s, cy, today) : null;
  const remind = () => {
    onClose();
    const extra = { fee: llqaOwedText(cy), deadline: llqaDateLabel(llqaAddDays(today, 3)), promise: ch.promise ? llqaDateLabel(ch.promise.date) : "" };
    const tpl = lf ? lf.tpl : fs ? fs.tpl : gone ? "feeLeft" : "feeOverdue";
    llqaOpen("message", { studentId: s.id, template: tpl, extra: lf ? lf.extra : fs ? { ...extra, fee: llqaFeeText(fs, cy) } : extra, msgKey: lf ? lf.key : fs ? fs.key : undefined });
  };
  const done = (ok, txt) => {
    if (!ok) return alert("Only an admin, or a role given \"Fee Recovery\", can do this.");
    llqaToast({ kind: "info", ttl: 6000, text: "✓ " + txt });
    onClose();
  };
  const sec = (title, kids) => React.createElement("div", { key: title, style: { borderTop: "1px solid " + c.border, paddingTop: 10, marginTop: 10 } }, React.createElement("div", { style: { fontWeight: 700, fontSize: 12, marginBottom: 6, color: c.text } }, llqaIconize(title, { size: 13, keep: true, gap: 6 })), kids);
  const hist = (Array.isArray(s.feeChaseLog) ? s.feeChaseLog : []).slice().reverse();
  return llqaShell(
    "💸 Fees owed — " + llqaStuName(s),
    (s.parent ? s.parent + " · " : "") + (gone ? "Left " + llqaDateLabel(String(s.qDate).slice(0, 10)) + (s.qReason ? " (" + s.qReason + ")" : "") : "With the academy") + (llqaPhone(s.phone, s.country) ? " · " + s.phone : ""),
    React.createElement(
      "div",
      null,
      llqaV77Box(
        open.length
          ? [React.createElement("div", { key: "o", style: { fontWeight: 700 } }, "Owed: " + llqaOwedText(cy)), llqaSmall(open.map((m) => llqaMonthLabel(m.ym) + " — " + m.left + " " + cy.cur + " left of " + m.fee + " (due " + llqaDateLabel(m.due) + ")").join(" · "), null, "m")]
          : [React.createElement("div", { key: "o", style: { fontWeight: 700 } }, "Nothing owed now."), wo.length ? llqaSmall("Written off: " + wo.map((w) => llqaMonthLabel(w.ym) + " " + w.amt + " " + (w.cur || "")).join(", "), null, "w") : null],
        open.length ? c.warn : c.success,
      ),
      llqaChaseText(s, today) ? llqaV77Box(llqaChaseText(s, today), c.accent) : null,
      React.createElement(
        "div",
        { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
        llqaMini("💰 Record payment", () => llqaOpen("payment", { studentId: s.id }), { key: "pay", big: true, tone: "success" }),
        open.length && llqaPhone(s.phone, s.country) ? llqaMini("💬 Send a reminder now", remind, { key: "rem", big: true }) : null,
      ),
      can && open.length
        ? sec("📅 Will pay by a date (reminders wait until then, then one reminder that day)", [
            llqaV77Grid([
              React.createElement(Inp, { key: "d", label: "Will pay by", type: "date", value: date, onChange: setDate }),
              React.createElement(Inp, { key: "n", label: "Note (optional)", value: note, onChange: setNote, placeholder: "What the family said" }),
            ]),
            React.createElement(
              "div",
              { key: "b", style: { display: "flex", gap: 8 } },
              llqaMini("✓ Save date", () => (llqaIsDay(date) && date >= today ? done(llqaChasePromise(s, date, note), s.name + " will pay by " + llqaDateLabel(date) + " — reminders wait until then.") : llqaSay("Choose today or a later date.", ["Will pay by"])), { key: "ok", tone: "accent", solid: true }),
              ch.promise ? llqaMini("Clear the date", () => done(llqaChasePromise(s, ""), "Pay-by date cleared for " + s.name + "."), { key: "cl" }) : null,
            ),
          ])
        : null,
      can && (open.length || ch.stop)
        ? sec(ch.stop ? "▶ Reminders are stopped" : "⏸ Stop the reminders (an admin decides)", [
            ch.stop
              ? llqaMini("▶ Turn reminders on again", () => done(llqaChaseResume(s), "Reminders on again for " + s.name + "."), { key: "on", tone: "success" })
              : React.createElement(
                  "div",
                  { key: "st" },
                  React.createElement(Inp, { label: "Why (optional)", value: why, onChange: setWhy, placeholder: "e.g. paying in person, family emergency" }),
                  llqaMini("⏸ Stop reminders", () => done(llqaChaseStop(s, why), "Reminders stopped for " + s.name + "."), { key: "stop", tone: "warn" }),
                ),
          ])
        : null,
      can && open.length
        ? sec("✖ Write off what is owed", [
            React.createElement(Inp, { key: "w", label: "Reason (needed)", value: woWhy, onChange: setWoWhy, placeholder: "e.g. family can't pay, agreed with the admin" }),
            llqaMini("✖ Write off " + llqaOwedText(cy), () => (String(woWhy).trim() ? done(llqaChaseWriteOff(s, cy, woWhy), "Written off for " + s.name + ": " + llqaOwedText(cy) + ".") : llqaSay("Write the reason first.", ["Reason (needed)"])), { key: "wo", tone: "danger", wrap: true }),
            llqaSmall("Reminders stop. If the family pays later, record it against the month: the write-off shrinks by what was paid.", null, "h"),
          ])
        : null,
      can && wo.length ? sec("↺ Fees written off before", [llqaMini("↺ Undo the write-off (owed again)", () => done(llqaChaseUndoWo(s), "Write-off undone for " + s.name + "."), { key: "un" })]) : null,
      hist.length ? sec("History", hist.slice(0, 8).map((h, i) => llqaSmall(llqaDateLabel(llqaAtDay(h.at)) + " · " + (h.by || "") + " — " + h.what, null, "h" + i))) : null,
      !can ? llqaSmall("Only an admin, or a role given \"Fee Recovery\", can set a date, stop reminders or write fees off.", null, "na") : null,
    ),
    [llqaMini("Close", onClose, { key: "x", big: true })],
    { onClose, width: 640 },
  );
};

// correct a payment (each change kept with who and when)
const LLQAPayEditWin = ({ payId, onClose }) => {
  const ctx = LLQAApp.ctx;
  const p = (ctx.arPayments || []).find((x) => x && String(x.id) === String(payId));
  const formOf = (x) => ({ amount: String(x.amount), currency: x.currency || "USD", paidDate: x.paidDate || "", month: String(x.month || "").slice(0, 7), gateway: x.gateway || "Bank Transfer", receipt: x.receipt || "", pkrReceived: x.pkrReceived ? String(x.pkrReceived) : "", notes: x.notes || "", category: x.category || "", payer: x.payer || "" });
  const [f, setF] = useState(() => (p ? llqaFormOpen(formOf(p)) : {}));
  if (!p) return llqaShell("Payment", "This payment is no longer here.", null, [llqaMini("Close", onClose, { key: "x", big: true })], { onClose });
  const other = p.type === "other";
  const save = () => {
    const g = llqaFormNow(f, formOf(p)); // v93
    const miss = llqaNeed([[!(Number(g.amount) > 0), "Amount", "Enter the amount."], [!llqaIsDay(g.paidDate), "Date received", "Choose the day it was received."]]);
    if (miss) return llqaSay(miss); // v100: emptied, it was in no month's income any more
    const patch = { amount: llqaR2(g.amount), currency: g.currency, paidDate: g.paidDate, gateway: g.gateway, receipt: g.receipt, notes: g.notes, pkrReceived: llqaCurOf(g.currency) !== "PKR" && Number(g.pkrReceived) > 0 ? Math.round(Number(g.pkrReceived)) : "" };
    if (!other && /^\d{4}-\d{2}$/.test(g.month)) patch.month = g.month;
    if (other) Object.assign(patch, { category: g.category, payer: g.payer });
    llqaPayEdit(p, patch);
    onClose();
    llqaToast({ kind: "info", ttl: 5000, text: "✓ Payment " + (p.receiptNo || "") + " corrected." });
  };
  const edits = (Array.isArray(p.edits) ? p.edits : []).slice().reverse();
  return llqaShell(
    "✎ Correct a payment" + (p.receiptNo ? " — " + p.receiptNo : ""),
    (p.studentName || p.payer || "") + " · posted " + (p.postedBy ? "by " + p.postedBy + " " : "") + (p.postedAt ? llqaDateLabel(llqaAtDay(p.postedAt)) : ""),
    React.createElement(
      "div",
      null,
      llqaV77Grid([
        other ? React.createElement(Inp, { key: "t", label: "Type", value: f.category, onChange: (v) => setF({ ...f, category: v }), options: LLQA_INCOME_TYPES }) : null,
        other ? React.createElement(Inp, { key: "p", label: "Received from", value: f.payer, onChange: (v) => setF({ ...f, payer: v }) }) : null,
        React.createElement(Inp, { key: "a", label: "Amount *", type: "number", value: f.amount, onChange: (v) => setF({ ...f, amount: v }) }),
        React.createElement(Inp, { key: "c", label: "Currency", value: f.currency, onChange: (v) => setF({ ...f, currency: v }), options: ["USD", "CAD", "GBP", "EUR", "AED", "AUD", "SAR", "PKR"] }),
        React.createElement(Inp, { key: "d", label: "Date received *", type: "date", value: f.paidDate, onChange: (v) => setF({ ...f, paidDate: v }) }),
        !other ? React.createElement(Inp, { key: "m", label: "For month", type: "month", value: f.month, onChange: (v) => setF({ ...f, month: v }) }) : null,
        React.createElement(Inp, { key: "g", label: "Paid by", value: f.gateway, onChange: (v) => setF({ ...f, gateway: v }), options: LLQA_GATEWAYS }),
        React.createElement(Inp, { key: "r", label: "Bank / gateway reference", value: f.receipt, onChange: (v) => setF({ ...f, receipt: v }) }),
        llqaCurOf(f.currency) !== "PKR" ? React.createElement(Inp, { key: "k", label: "PKR received (optional)", type: "number", value: f.pkrReceived, onChange: (v) => setF({ ...f, pkrReceived: v }) }) : null,
      ]),
      React.createElement(Inp, { label: "Note", value: f.notes, onChange: (v) => setF({ ...f, notes: v }) }),
      edits.length ? React.createElement("div", { style: { marginTop: 6 } }, edits.slice(0, 6).map((e, i) => llqaSmall(llqaDateLabel(llqaAtDay(e.at)) + " · " + (e.by || "") + " changed " + Object.keys(e.was || {}).map((k) => k + " (was " + e.was[k] + ")").join(", "), null, "e" + i))) : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("✓ Save changes", save, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 640 },
  );
};

// remove a payment or a bill: the reason is kept with it, and it can be put back
const LLQARemoveWin = ({ kind, id, onClose }) => {
  const ctx = LLQAApp.ctx;
  const [why, setWhy] = useState("");
  const [stop, setStop] = useState(""); // v100
  const bill = kind === "bill";
  const x = bill ? (ctx.apLiabilities || []).find((l) => l && String(l.id) === String(id)) : (ctx.arPayments || []).find((p) => p && String(p.id) === String(id));
  if (!x) return llqaShell("Remove", "Already removed.", null, [llqaMini("Close", onClose, { key: "x", big: true })], { onClose });
  const what = bill ? x.vendor + " — " + llqaAmt(x.amount, x.currency || "PKR") + (x.dueDate ? " due " + llqaDateLabel(x.dueDate) : "") : (x.studentName || x.payer || "") + " — " + llqaAmt(x.amount, x.currency || "USD") + " on " + llqaDateLabel(x.paidDate) + (x.receiptNo ? " (" + x.receiptNo + ")" : "");
  const series = bill && !!(llqaApSeries((ctx.apLiabilities || []).filter((l) => l && llqaApSid(l) === llqaApSid(x))).get(llqaApSid(x)) || {}).repeat; // v100
  const go = () => {
    const miss = llqaNeed([[!String(why).trim(), "Why is it removed?", "Write why it is removed.", "why it is removed"], [series && !stop, "This bill repeats", "Choose what happens with the next ones.", "what happens with the next ones"]]);
    if (miss) return llqaSay(miss);
    const ok = bill ? llqaApRemove(x, why, series && stop === "stop") : llqaPayRemove(x, why);
    if (!ok) return alert("It can't be removed from here.");
    onClose();
    llqaToast({ kind: "info", ttl: 7000, text: "🗑 Removed: " + what + ". Kept under Removed with the reason; an admin can put it back." });
  };
  return llqaShell(
    "🗑 Remove " + (bill ? "a bill" : "a payment"),
    what,
    React.createElement("div", null, React.createElement(Inp, { label: "Why is it removed? (kept with it) *", value: why, onChange: setWhy, placeholder: bill ? "e.g. entered twice, cancelled" : "e.g. entered twice, payment bounced" }), series ? React.createElement(Inp, { label: "This bill repeats: and the next ones?", value: stop, onChange: setStop, options: [{ value: "", label: "Choose…" }, { value: "one", label: "Only this one is removed, the next ones still come" }, { value: "stop", label: "Stop it: no more of these bills" }] }) : null, llqaSmall(bill ? "The bill leaves Accounts Payable and the Finance page." : "The payment leaves the family's fees: the months it paid are owed again.", null, "h")),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("🗑 Remove", go, { key: "ok", big: true, solid: true, tone: "danger" })],
    { onClose, width: 560 },
  );
};

// add or change a bill
const LLQA_AP_CATS = ["Salaries", "Rent", "Utilities", "Software/SaaS", "Marketing", "Equipment", "Internet/Telecom", "Bank/Fees", "Taxes", "Vendor Services", "Supplies", "Other"]; // v83: + Supplies (bought for stock)
const LLQAApBillWin = ({ billId, paid, onClose }) => {
  const ctx = LLQAApp.ctx;
  const l = billId != null ? (ctx.apLiabilities || []).find((x) => x && String(x.id) === String(billId)) : null;
  const formOf = (b) => ({ vendor: b.vendor || "", category: b.category || "Other", amount: String(b.amount || ""), currency: b.currency || "PKR", dueDate: b.dueDate || "", repeat: (b.repeat || {}).every || "", varies: !!(b.repeat || {}).varies, until: (b.repeat || {}).until || "", reference: b.reference || "", notes: b.notes || "" });
  const [f, setF] = useState(() => ({
    ...(l ? llqaFormOpen(formOf(l)) : { ...formOf({}), category: "Vendor Services", dueDate: todayPK() }),
    paidNow: !l && !!paid,
    method: "Bank Transfer",
  }));
  const vendors = [...new Set((ctx.apLiabilities || []).map((x) => x && String(x.vendor || "").trim()).filter(Boolean))].sort();
  const [sure, setSure] = useState("");
  const twin = l ? null : llqaBillTwin(f); // v100
  const save = () => {
    if (billId != null && !l) return alert(LLQA_GONE_TEXT);
    const g = llqaFormNow(f, l && formOf(l)); // v93
    const miss = llqaNeed([[!String(g.vendor).trim(), "Vendor / payee", "Enter the vendor / payee."], [!(Number(g.amount) > 0), "Amount", "Enter the amount."]]); // v103: both at once
    if (miss) return llqaSay(miss);
    if (g.repeat && !llqaIsDay(g.dueDate)) return llqaSay("A repeating bill needs its due date.", ["Due date"]);
    if (twin && sure !== twin.id) return setSure(twin.id);
    const bill = {
      ...(l || {}),
      vendor: String(g.vendor).trim(),
      category: g.category,
      amount: llqaR2(g.amount),
      currency: g.currency,
      dueDate: g.dueDate,
      repeat: g.repeat ? { every: g.repeat, day: (l && l.repeat && l.dueDate === g.dueDate && l.repeat.day) || parseInt(String(g.dueDate).slice(8, 10), 10) || 1, /* v93: a bill of the 31st stays on the 31st when February's is edited */ varies: !!g.varies, until: llqaIsDay(g.until) ? g.until : "" } : null,
      estimate: false,
      reference: g.reference,
      notes: g.notes,
    };
    const out = llqaApSave(bill);
    if (!out) return alert("Bills can't be saved from here.");
    if (!l && g.paidNow) llqaApPay(out, { amount: out.amount, date: llqaIsDay(g.dueDate) && g.dueDate <= todayPK() ? g.dueDate : todayPK(), method: g.method });
    onClose();
    llqaToast({ kind: "info", ttl: 6000, text: "✓ Bill " + (l ? "updated" : "added") + ": " + bill.vendor + " " + llqaAmt(bill.amount, bill.currency) + (bill.repeat ? " — " + LLQA_AP_REPEAT_NAME[bill.repeat.every].toLowerCase() + ", the next one appears by itself" : "") + (g.paidNow && !l ? " (paid)" : "") + "." });
  };
  return llqaShell(
    l ? "✎ Edit bill" : "🧾 Add a bill",
    l && l.estimate ? "The amount was copied from the last bill — enter this time's amount." : "Rent, internet, software, electricity… A repeating bill brings the next one by itself.",
    React.createElement(
      "div",
      null,
      llqaV77Grid([
        React.createElement(Inp, { key: "v", label: "Vendor / payee *", value: f.vendor, onChange: (v) => setF({ ...f, vendor: v }), placeholder: vendors.slice(0, 3).join(", ") || "e.g. landlord, PTCL" }),
        React.createElement(Inp, { key: "c", label: "Category", value: f.category, onChange: (v) => setF({ ...f, category: v }), options: LLQA_AP_CATS }),
        React.createElement(Inp, { key: "a", label: "Amount *", type: "number", value: f.amount, onChange: (v) => setF({ ...f, amount: v }) }),
        React.createElement(Inp, { key: "u", label: "Currency", value: f.currency, onChange: (v) => setF({ ...f, currency: v }), options: ["PKR", "USD", "CAD", "GBP", "EUR", "AED", "AUD", "SAR"] }),
        React.createElement(Inp, { key: "d", label: "Due date", type: "date", value: f.dueDate, onChange: (v) => setF({ ...f, dueDate: v }) }),
        React.createElement(Inp, { key: "r", label: "Repeats", value: f.repeat, onChange: (v) => setF({ ...f, repeat: v }), options: [{ value: "", label: "Doesn't repeat" }, ...Object.keys(LLQA_AP_REPEAT).map((k) => ({ value: k, label: LLQA_AP_REPEAT_NAME[k] }))] }),
        f.repeat ? React.createElement(Inp, { key: "e", label: "Ends on (optional)", type: "date", value: f.until, onChange: (v) => setF({ ...f, until: v }) }) : null,
        React.createElement(Inp, { key: "f", label: "Reference (optional)", value: f.reference, onChange: (v) => setF({ ...f, reference: v }) }),
      ]),
      f.repeat
        ? React.createElement(
            "label",
            { style: { display: "flex", gap: 8, alignItems: "center", color: c.text, fontSize: 12, cursor: "pointer", marginBottom: 10 } },
            React.createElement("input", { type: "checkbox", checked: f.varies, onChange: (e) => setF({ ...f, varies: e.target.checked }) }),
            "The amount changes each time (electricity…): the next bill copies this amount and asks you to confirm it",
          )
        : null,
      React.createElement(Inp, { label: "Note (optional)", value: f.notes, onChange: (v) => setF({ ...f, notes: v }) }),
      f.category === "Salaries" ? llqaSmall("Teachers' salaries come from Payroll by themselves — use this for staff who aren't in Payroll.", c.warn, "sal") : null,
      !l
        ? React.createElement(
            "div",
            { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 6 } },
            React.createElement("label", { style: { display: "flex", gap: 8, alignItems: "center", color: c.text, fontSize: 12, cursor: "pointer" } }, React.createElement("input", { type: "checkbox", checked: f.paidNow, onChange: (e) => setF({ ...f, paidNow: e.target.checked }) }), "Already paid (an expense)"),
            f.paidNow ? llqaSel(f.method, (v) => setF({ ...f, method: v }), LLQA_AP_METHODS, { key: "m", title: "Paid by" }) : null,
          )
        : null,
      twin ? React.createElement("div", { style: { marginTop: 10 } }, llqaTwinBox(twin.vendor + " " + llqaAmt(twin.amount, twin.currency) + (twin.dueDate ? ", due " + llqaDateLabel(twin.dueDate) : "") + (llqaApLeft(twin) > 0 ? "" : " (paid)"), sure === twin.id)) : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini(twin && sure === twin.id ? "✓ Save anyway" : "✓ Save bill", save, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 680 },
  );
};

// pay a bill (all or part); the payments so far; the vendor's bank details
const LLQAApPayWin = ({ billId, onClose }) => {
  const ctx = LLQAApp.ctx;
  const l = (ctx.apLiabilities || []).find((x) => x && String(x.id) === String(billId));
  const [f, setF] = useState(() => ({ amount: l ? String(llqaApLeft(l) || "") : "", date: todayPK(), method: "Bank Transfer", ref: "", note: "", pkr: "" }));
  if (!l) return llqaShell("Pay a bill", "This bill is no longer here.", null, [llqaMini("Close", onClose, { key: "x", big: true })], { onClose });
  const vd = llqaApVendor(l.vendor);
  const pays = (Array.isArray(l.pays) ? l.pays : []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const go = () => {
    if (!(Number(f.amount) > 0)) return llqaSay("Enter the amount paid.", ["Amount paid"]);
    // v100: paid on another computer while this window was open: said with who and when
    const by = llqaApLeft(l) > 0.005 ? null : (l.pays || []).slice(-1)[0];
    if (Number(f.amount) > llqaApLeft(l) + 0.005 && !confirm(by ? "This bill is paid already" + (by.by ? " (by " + by.by + ", " + llqaDateLabel(by.date) + ")" : "") + ". Save another payment anyway?" : "That is more than is left on the bill (" + llqaAmt(llqaApLeft(l), l.currency) + "). Save it anyway?")) return;
    llqaApPay(l, f);
    onClose();
    llqaToast({ kind: "info", ttl: 6000, text: "✓ Paid " + llqaAmt(f.amount, l.currency || "PKR") + " to " + l.vendor + "." });
  };
  return llqaShell(
    "💳 Pay — " + l.vendor,
    (l.category || "") + " · " + llqaAmt(l.amount, l.currency || "PKR") + (l.dueDate ? " · due " + llqaDateLabel(l.dueDate) : "") + " · " + llqaAmt(llqaApLeft(l), l.currency || "PKR") + " left",
    React.createElement(
      "div",
      null,
      vd && (vd.bank || vd.account || vd.phone) ? llqaV77Box([vd.bank ? "💳 " + vd.bank + " " : "", vd.account ? "· " + vd.account + " " : "", vd.title ? "· " + vd.title + " " : "", vd.phone ? "· 📞 " + vd.phone : ""].join(""), c.accent) : null,
      l.estimate ? llqaV77Box("The amount was copied from the last bill — check it (Edit) before paying.", c.warn) : null,
      llqaV77Grid([
        React.createElement(Inp, { key: "a", label: "Amount paid *", type: "number", value: f.amount, onChange: (v) => setF({ ...f, amount: v }) }),
        React.createElement(Inp, { key: "d", label: "Date paid", type: "date", value: f.date, onChange: (v) => setF({ ...f, date: v }) }),
        React.createElement(Inp, { key: "m", label: "Paid by", value: f.method, onChange: (v) => setF({ ...f, method: v }), options: LLQA_AP_METHODS }),
        React.createElement(Inp, { key: "r", label: "Reference (optional)", value: f.ref, onChange: (v) => setF({ ...f, ref: v }), placeholder: "Transaction / cheque no." }),
        llqaCurOf(l.currency) !== "PKR" ? React.createElement(Inp, { key: "k", label: "Rupees that left the bank (optional)", type: "number", value: f.pkr, onChange: (v) => setF({ ...f, pkr: v }), placeholder: llqaFinRates()[llqaCurOf(l.currency)] ? "At your rate: " + llqaPKR((Number(f.amount) || 0) * llqaFinRates()[llqaCurOf(l.currency)]) : "No rate for " + llqaCurOf(l.currency) + " in Settings" }) : null,
      ]),
      React.createElement(Inp, { label: "Note (optional)", value: f.note, onChange: (v) => setF({ ...f, note: v }) }),
      pays.length
        ? React.createElement(
            "div",
            null,
            React.createElement("div", { style: { fontWeight: 700, fontSize: 12, margin: "6px 0" } }, "Paid so far"),
            pays.map((p) =>
              React.createElement(
                "div",
                { key: p.id, style: { display: "flex", gap: 8, alignItems: "center", fontSize: 12, padding: "3px 0" } },
                React.createElement("span", { style: { flex: 1 } }, llqaDateLabel(p.date) + " · " + llqaAmt(p.amount, l.currency || "PKR") + (p.method ? " · " + p.method : "") + (p.ref ? " · " + p.ref : "") + (p.by ? " · by " + p.by : p.before ? " · (before)" : "")),
                llqaCanManage() && !p.before ? llqaMini("Undo", () => confirm("Undo this payment of " + llqaAmt(p.amount, l.currency || "PKR") + "?") && (llqaApUnpay(l, p.id), onClose()), { key: "u" }) : null,
              ),
            ),
          )
        : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("✓ Save payment", go, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 600 },
  );
};

// a vendor's details, kept once
const LLQAApVendorWin = ({ name, onClose }) => {
  const vd = llqaApVendor(name) || {};
  const [f, setF] = useState({ phone: vd.phone || "", bank: vd.bank || "", title: vd.title || "", account: vd.account || "", notes: vd.notes || "" });
  const save = () => {
    if (!llqaApSetVendor(name, f)) return alert("Vendor details can't be saved from here.");
    onClose();
    llqaToast({ kind: "info", ttl: 5000, text: "✓ Details saved for " + name + "." });
  };
  return llqaShell(
    "📋 " + name,
    "Kept once and shown when you pay this vendor.",
    llqaV77Grid([
      React.createElement(Inp, { key: "p", label: "Phone", value: f.phone, onChange: (v) => setF({ ...f, phone: v }) }),
      React.createElement(Inp, { key: "b", label: "Bank", value: f.bank, onChange: (v) => setF({ ...f, bank: v }), placeholder: "e.g. Faysal Bank" }),
      React.createElement(Inp, { key: "t", label: "Account title", value: f.title, onChange: (v) => setF({ ...f, title: v }) }),
      React.createElement(Inp, { key: "a", label: "Account no. / IBAN", value: f.account, onChange: (v) => setF({ ...f, account: v }) }),
      React.createElement(Inp, { key: "n", label: "Note", value: f.notes, onChange: (v) => setF({ ...f, notes: v }) }),
    ]),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("✓ Save details", save, { key: "ok", big: true, solid: true, tone: "success" })],
    { onClose, width: 600 },
  );
};

// a family's invoice for a month: view, print, send on WhatsApp
const llqaInvNo = (s, ym) => "INV-" + String(ym).replace("-", "") + "-" + String((s && (s.code || s.id)) || "").replace(/[^A-Za-z0-9]/g, "");
const llqaAcademy = () => {
  const a = ((LLQAApp.ctx || {}).appSettings || {});
  return a.academyName || a.orgName || a.name || "Let's Learn Quran Academy";
};
/* v97: the academy's own details (Settings → Academy Profile) on what is printed for families, teachers and suppliers. They
   were kept but printed nowhere, and the invoice named an e-mail address nobody had set. The numbers the first version
   came with were only examples: they count as empty */
const LLQA_ACAD_SAMPLE = { whatsapp: "+92 300 0000000", regNumber: "LLQA-2021-3847", ntnNumber: "7823456-9", facebook: "facebook.com/llqa", instagram: "instagram.com/llqa", youtube: "youtube.com/@llqa" };
const llqaAcadSample = (k, v) => !!LLQA_ACAD_SAMPLE[k] && String(v || "").trim() === LLQA_ACAD_SAMPLE[k];
const llqaAcadHint = (k, v) => (llqaAcadSample(k, v) ? { ok: false, text: "This is an example from the first version, not yours. It is never printed. Write your own, or empty the box." } : null);
const llqaAcadSet = (set) => set || (LLQAApp.ctx || {}).appSettings || {};
const llqaAcadVal = (k, set) => {
  const v = String(llqaAcadSet(set)[k] || "").trim();
  return llqaAcadSample(k, v) ? "" : v;
};
// what the office switched off there ("On receipts, invoices and payslips") stays off the paper
const llqaAcadOff = (set) => (Array.isArray(llqaAcadSet(set).printOff) ? llqaAcadSet(set).printOff : []);
const llqaAcadOut = (k, set) => (llqaAcadOff(set).includes(k) ? "" : llqaAcadVal(k, set));
// "Phone … · WhatsApp … · mail · website"
const llqaAcadReach = (set, noSite) => {
  const ph = llqaAcadOut("phone", set), wa = llqaAcadOut("whatsapp", set), one = ph && wa && ph.replace(/\D/g, "") === wa.replace(/\D/g, "");
  return [ph ? (one ? "Phone and WhatsApp " : "Phone ") + ph : "", wa && !one ? "WhatsApp " + wa : "", llqaAcadOut("email", set), noSite ? "" : llqaAcadOut("website", set).replace(/^https?:\/\//i, "").replace(/\/+$/, "")].filter(Boolean).join(" · ");
};
const llqaAcadIds = (set) => [["Registration No. ", "regNumber"], ["NTN ", "ntnNumber"]].filter(([, k]) => llqaAcadOut(k, set)).map(([l, k]) => l + llqaAcadOut(k, set)).join(" · ");
const llqaAcadLines = (set) => [llqaAcadOut("address", set), llqaAcadReach(set), llqaAcadIds(set)].filter(Boolean);
// the foot of a printed page
const llqaAcadFoot = () => {
  const l = llqaAcadLines();
  return l.length ? "<div class='acad' style='margin-top:32px;padding-top:10px;border-top:1px solid #ddd;color:#555;font-size:11.5px;line-height:1.6;text-align:center'><b>" + escHTML(llqaAcademy()) + "</b><br>" + l.map(escHTML).join("<br>") + "</div>" : "";
};
const llqaAcadLogoUrl = (set) => (llqaAcadOff(set).includes("logoDataUrl") ? "" : llqaAcadSet(set).logoDataUrl || "");
/* Settings → Academy Profile → On receipts, invoices and payslips: what is written there is printed by itself; each detail
   can be switched off, and the paper is shown as it will be */
const LLQA_ACAD_PRINT = [["logoDataUrl", "Logo"], ["address", "Address"], ["phone", "Phone"], ["whatsapp", "WhatsApp"], ["email", "Email"], ["website", "Website"], ["regNumber", "Registration No."], ["ntnNumber", "NTN"]];
const LLQAAcadPrint = ({ settings, update }) => {
  const off = llqaAcadOff(settings), lines = llqaAcadLines(settings), logo = llqaAcadLogoUrl(settings);
  return React.createElement(
    React.Fragment,
    null,
    React.createElement("div", { style: { color: c.textSec, fontSize: 12, lineHeight: 1.5, margin: "6px 0 14px" } }, "What you write above is printed by itself on receipts, invoices, payslips, certificates, progress reports and purchase orders. Change a number above and the next one printed has it. Switch off what should not be printed."),
    React.createElement(
      "div",
      { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "12px 14px", marginBottom: 16 } },
      LLQA_ACAD_PRINT.map(([k, label]) => {
        const has = !!llqaAcadVal(k, settings);
        return React.createElement(
          "div",
          { key: k, style: { display: "flex", alignItems: "center", gap: 10, opacity: has ? 1 : 0.65 } },
          React.createElement(Toggle, { size: "sm", value: has && !off.includes(k), disabled: !has, label: "Print: " + label, onChange: (v) => update("printOff", v ? off.filter((x) => x !== k) : [...off.filter((x) => x !== k), k]) }),
          React.createElement(
            "div",
            { style: { minWidth: 0 } },
            React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 600 } }, label),
            has ? null : React.createElement("div", { style: { color: c.textSec, fontSize: 10.5 } }, llqaAcadSample(k, settings[k]) ? "still the example" : k === "logoDataUrl" ? "no logo yet" : "nothing written"),
          ),
        );
      }),
    ),
    React.createElement(
      "div",
      { "data-llqa": "paper", style: { background: "#ffffff", border: "1px solid " + c.border, borderRadius: 8, padding: "18px 20px", textAlign: "center", color: "#444", fontSize: 11.5, lineHeight: 1.6, overflowWrap: "anywhere" } },
      logo ? React.createElement("img", { src: logo, alt: "", style: { maxHeight: 48, maxWidth: 200, objectFit: "contain", display: "block", margin: "0 auto 8px" } }) : null,
      React.createElement("b", { style: { color: "#111" } }, settings.academyName || "Let's Learn Quran Academy"),
      lines.map((l, i) => React.createElement("div", { key: i }, l)),
    ),
  );
};
const llqaAcadLogo = (mid) => {
  const u = llqaAcadLogoUrl();
  return u ? "<img alt='' src='" + escHTML(u) + "' style='max-height:56px;max-width:220px;object-fit:contain;display:block;margin:0 " + (mid ? "auto" : "0") + " 12px'>" : "";
};
const LLQAInvoiceWin = ({ studentId, ym, onClose }) => {
  const ctx = LLQAApp.ctx;
  const s = llqaFindStudent(studentId);
  const cy = !s ? null : s.status === "quit" ? llqaFeeGone(s) : llqaFeeCycle(s, ctx.arPayments);
  const m = cy ? cy.months.find((x) => x.ym === ym) : null;
  if (!s || !m) return llqaShell("Invoice", "No bill for that month.", null, [llqaMini("Close", onClose, { key: "x", big: true })], { onClose });
  const no = llqaInvNo(s, ym);
  const st = m.left === 0 && m.wo > 0 && m.paid < m.fee ? "Written off" : (LLQA_FEE_STATES[m.state] || [m.state])[0];
  const lines = [
    ["Invoice", no],
    ["Bill to", s.parent || s.name],
    ["Student", s.name + (s.code ? " (" + s.code + ")" : "")],
    ["Course", llqaCourseOf(s)],
    ["Month", llqaMonthLabel(ym)],
    ["Due", llqaDateLabel(m.due)],
    ["Fee", m.fee + " " + cy.cur + (m.off ? " (after " + m.off + " " + cy.cur + " referral reward)" : "")],
    ["Paid", m.paid + " " + cy.cur + ((m.pays || []).length ? " — " + m.pays.map((p) => llqaDateLabel(p.paidDate) + (p.receiptNo ? " " + p.receiptNo : "")).join(", ") : "")],
    ...(m.wo ? [["Written off", m.wo + " " + cy.cur]] : []),
    ["Balance", m.left + " " + cy.cur],
    ["Status", st],
  ];
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const esc = (t) => String(t).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
    w.document.write("<html><head><title>" + esc(no) + "</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111}h1{font-size:20px;margin:0 0 4px}table{border-collapse:collapse;margin-top:18px;width:100%;max-width:560px}td{padding:7px 10px;border-bottom:1px solid #ddd;font-size:13px}td:first-child{color:#555;width:140px}</style></head><body>" + llqaAcadLogo() + "<h1>" + esc(llqaAcademy()) + "</h1><div>Fee invoice</div><table>" + lines.map((r) => "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>").join("") + "</table>" + llqaAcadFoot() + "</body></html>");
    w.document.close();
    if (w.print) w.print();
  };
  const send = () => {
    onClose();
    llqaOpen("message", { studentId: s.id, template: "feeInvoice", extra: { invoice: no, month: llqaMonthLabel(ym), fee: (m.left || m.fee) + " " + cy.cur, due: llqaDateLabel(m.due) } });
  };
  return llqaShell(
    "🧾 " + no,
    llqaAcademy() + " · fee invoice",
    llqaTable(["", ""], lines.map((r) => React.createElement("tr", { key: r[0] }, llqaTd(r[0], "a", { color: c.textSec, width: 140 }), llqaTd(r[1], "b", { fontWeight: r[0] === "Balance" ? 700 : 400 })))),
    [
      llqaMini("Close", onClose, { key: "x", big: true }),
      llqaMini("⎙ Print / PDF", print, { key: "p", big: true }),
      llqaPhone(s.phone, s.country) ? llqaMini("💬 Send on WhatsApp", send, { key: "w", big: true, solid: true, tone: "success" }) : null,
    ],
    { onClose, width: 600 },
  );
};

// Settings → Finance
const LLQAFinSettings = () => {
  const ctx = LLQAApp.ctx;
  const can = llqaCanManage();
  const a = ctx.automation || {};
  const get = (k) => (a[k] != null ? a[k] : LLQA_V67_DEFAULTS[k]);
  const [budget, setBudget] = useState(() => ({ ...(get("budgets") || {}) }));
  const cs = get("cashStart") || {};
  const [cash, setCash] = useState({ date: cs.date || todayPK(), amount: cs.amount != null ? String(cs.amount) : "" });
  const set = (patch) => (can ? llqaSetOpt(patch) : alert("Only an admin can change these."));
  const row = (label, sub, ctl, k) =>
    React.createElement(
      "div",
      { key: k, style: { display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
      React.createElement("div", { style: { flex: "1 1 260px" } }, React.createElement("div", { style: { fontSize: 12, fontWeight: 600, color: c.text } }, label), sub ? llqaSmall(sub, null, "s") : null),
      ctl,
    );
  const num = (k, v, min, label) =>
    React.createElement(LLQANum, { key: k, type: "number", "aria-label": label, min, value: v, disabled: !can, onChange: (e) => set({ [k]: Math.max(min, parseInt(e.target.value, 10) || 0) }), style: { ...llqaSelectStyle, width: 80 } });
  const onOff = (k, label) =>
    llqaMini(get(k) !== false ? "On" : "Off", () => set({ [k]: get(k) === false }), { key: k, tone: get(k) !== false ? "success" : undefined, solid: get(k) !== false, title: label });
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      SettingCard,
      { title: "Fees owed — families who left", icon: AlertTriangle },
      row("Keep reminding families who left owing fees", "Their fees stay in Accounts Receivable → Monthly Recovery Record until paid. An admin can stop it for a family, set the date they will pay, or write the fees off.", onOff("leftChase", "Keep reminding families who left owing"), "lc"),
      row("Remind them every", "Days between reminders (the first comes 3 days after they left).", React.createElement("span", { key: "le" }, num("leftEvery", get("leftEvery"), 3, "Days between reminders"), " days"), "le"),
    ),
    React.createElement(
      SettingCard,
      { title: "Bills to pay", icon: Receipt },
      row("Tell the office about a bill", "Days before it is due (and every day once it is overdue), once a day.", React.createElement("span", { key: "br" }, num("billRemind", get("billRemind"), 0, "Days before a bill is due"), " days before"), "br"),
      row("A repeating bill's next one appears", "Days before it is due (rent, internet, software…).", React.createElement("span", { key: "ba" }, num("billAhead", get("billAhead"), 0, "Days before a repeating bill"), " days before"), "ba"),
    ),
    React.createElement(
      SettingCard,
      { title: "Receipts and cash", icon: DollarSign },
      row("Receipt numbers start with", "Each payment gets the next number of its year, e.g. " + llqaReceiptPrefix() + "-" + todayPK().slice(0, 4) + "-0001.", React.createElement("input", { key: "rp", "aria-label": "Receipt number prefix", value: get("receiptPrefix") || "", disabled: !can, onChange: (e) => set({ receiptPrefix: e.target.value.slice(0, 16) }), style: { ...llqaSelectStyle, width: 120 } }), "rp"),
      row(
        "Money in hand on a day",
        "The Finance page's Cash Flow starts from it: this amount + money in − money out since.",
        React.createElement(
          "span",
          { key: "cs", style: { display: "flex", gap: 6, alignItems: "center" } },
          React.createElement("input", { type: "date", "aria-label": "Cash in hand on", value: cash.date, disabled: !can, onChange: (e) => setCash({ ...cash, date: e.target.value }), style: llqaSelectStyle }),
          React.createElement(LLQANum, { type: "number", "aria-label": "Cash in hand (PKR)", value: cash.amount, disabled: !can, placeholder: "PKR", onChange: (e) => setCash({ ...cash, amount: e.target.value }), style: { ...llqaSelectStyle, width: 110 } }),
          llqaMini("Save", () => (llqaIsDay(cash.date) && cash.amount !== "" ? set({ cashStart: { date: cash.date, amount: Number(cash.amount) || 0 } }) : set({ cashStart: null })), { key: "s" }),
        ),
        "cs",
      ),
    ),
    React.createElement(
      SettingCard,
      { title: "Monthly budgets (PKR)", icon: BarChart3 },
      React.createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "6px 12px" } },
        LLQA_AP_CATS.map((k) =>
          React.createElement(
            "label",
            { key: k, style: { fontSize: 11, color: c.textSec, display: "flex", flexDirection: "column", gap: 3 } },
            k,
            React.createElement(LLQANum, { type: "number", "aria-label": "Budget " + k, value: budget[k] != null ? budget[k] : "", disabled: !can, onChange: (e) => setBudget({ ...budget, [k]: e.target.value }), style: llqaSelectStyle }),
          ),
        ),
      ),
      React.createElement("div", { style: { marginTop: 8 } }, llqaMini("✓ Save budgets", () => set({ budgets: Object.fromEntries(Object.entries(budget).filter(([, v]) => Number(v) > 0).map(([k2, v]) => [k2, Number(v)])) }), { key: "sb", tone: "success", solid: true, disabled: !can })),
      llqaSmall("The Finance page shows each month's spending against these (Expenses → Budget vs actual).", null, "h"),
    ),
  );
};

Object.assign(LLQA_MODALS3, { income: LLQAIncomeWin, chase: LLQAChaseWin, payEdit: LLQAPayEditWin, remove: LLQARemoveWin, apBill: LLQAApBillWin, apPay: LLQAApPayWin, apVendor: LLQAApVendorWin, invoice: LLQAInvoiceWin });

// v77: Monthly Reports — money paid on the bills typed in Accounts Payable in a month (PKR); salaries come from Payroll
const llqaApPaidIn = (ym, R, bills) => {
  let n = 0;
  (bills || ((LLQAApp.ctx || {}).apLiabilities) || []).forEach((l) => {
    if (!l) return;
    if (Array.isArray(l.pays) && l.pays.length) l.pays.forEach((p) => p && String(p.date || "").slice(0, 7) === ym && (n += llqaBpPKR(l, p, R).pkr));
    else if (String(l.paidDate || "").slice(0, 7) === ym && llqaApPaid(l) > 0) n += llqaToPKR(llqaApPaid(l), l.currency || "PKR", R || llqaFinRates()).pkr;
  });
  return n;
};
// a month's teachers' salaries: from Payroll (November 2026 on), else (before it, or nothing in Payroll) the basic salaries
const llqaRepSalaries = (ym, teachers) => {
  const pr = llqaApPayroll().find((x) => x.ym === ym);
  if (pr) return pr.cost; // v100
  return (teachers || []).reduce((a, t) => a + (t && !llqaPayBefore(t, ym) ? Number(t.salary) || 0 : 0), 0); // v95: not for the months before they were brought into the CRM
};


/* ============================================================
   v78 — HR, end to end. A teacher paid by the class (rates, the classes taken, a student who didn't come); the
   monthly performance score and the bonuses (Settings → HR & Attendance); leave balances by year; a leaving
   teacher's students; hiring to joining, probation; lateness warnings; Payroll's numbers in Attendance.
   ============================================================ */

/* ---------- pay type: a monthly salary, or paid for each class taken ---------- */
const LLQA_PAY_TYPES = [["month", "Monthly salary"], ["class", "Per class"]];
// every change is kept on the teacher (payHist: from, type, rate, rateS, prevType, prevRate, prevRateS, reason, by, at)
const llqaPayHist = (t) =>
  (Array.isArray(t && t.payHist) ? t.payHist : [])
    .filter((h) => h && llqaIsDay(h.from) && (h.type === "class" || h.type === "month"))
    .slice()
    .sort((a, b) => (a.from !== b.from ? (a.from < b.from ? -1 : 1) : String(a.at || "") < String(b.at || "") ? -1 : 1));
// what the record says now (a teacher with no change kept)
const llqaPayNow = (t) => ({ type: t && t.payType === "class" ? "class" : "month", rate: Math.max(0, Math.round(Number(t && t.classRate) || 0)), rateS: Math.max(0, Math.round(Number(t && t.classRateS) || 0)) });
// the pay in force on a day: the last change from that day or before; before the first change, what it replaced
const llqaPayTypeOn = (t, day) => {
  const h = llqaPayHist(t);
  if (!h.length) return llqaPayNow(t);
  let cur = { type: h[0].prevType === "class" ? "class" : "month", rate: Number(h[0].prevRate) || 0, rateS: Number(h[0].prevRateS) || 0 };
  for (const x of h) if (x.from <= day) cur = { type: x.type, rate: Number(x.rate) || 0, rateS: Number(x.rateS) || 0 };
  return cur;
};
const llqaIsPerClass = (t, day) => !!t && llqaPayTypeOn(t, day || todayPK()).type === "class";
const llqaSamePay = (a, b) => a.type === b.type && (a.type !== "class" || (Number(a.rate) === Number(b.rate) && Number(a.rateS || 0) === Number(b.rateS || 0)));
const llqaPayRateText = (p) => llqaRs(p.rate) + " a class" + (p.rateS && p.rateS !== p.rate ? " · subject " + llqaRs(p.rateS) : "");
// paid by the class on any day of month ym
const llqaPerClassIn = (t, ym) => {
  if (!t) return false;
  const first = ym + "-01", last = ym + "-" + String(llqaYmDays(ym)).padStart(2, "0");
  if (llqaPayTypeOn(t, first).type === "class" || llqaPayTypeOn(t, last).type === "class") return true;
  return llqaPayHist(t).some((h) => h.type === "class" && h.from >= first && h.from <= last);
};
// a change kept from a day (what it replaced is kept with it)
const llqaPayEntry = (t, next, from, reason) => {
  const prev = llqaPayTypeOn(t, llqaAddDays(from, -1));
  const cls = next.type === "class";
  return {
    from,
    type: cls ? "class" : "month",
    rate: cls ? Math.max(0, Math.round(Number(next.rate) || 0)) : 0,
    rateS: cls ? Math.max(0, Math.round(Number(next.rateS) || 0)) : 0,
    prevType: prev.type,
    prevRate: prev.rate,
    prevRateS: prev.rateS,
    reason: String(reason || "").trim(),
    by: llqaPayActor(),
    at: new Date().toISOString(),
  };
};
// Payroll → Revise pay: a monthly salary or a rate per class, from a day, with the reason
const llqaPayRevise = (t, f) => {
  const ctx = LLQAApp.ctx || {};
  if (!t) return "Choose the teacher.";
  const cls = f.type === "class";
  const miss = llqaNeed([
    [cls && !(Math.round(Number(f.rate)) > 0), "Rate per class", "Enter the rate for one class."],
    [!cls && !(Math.round(Number(f.newSalary)) > 0), "New salary", "Enter the new salary."],
    [!llqaIsDay(f.effective), "Effective from", "Choose the day it starts from."],
    [!String(f.reason || "").trim(), "Reason", "Write the reason."],
  ]);
  if (miss) return miss;
  if (typeof ctx.setTeachers !== "function") return "Not ready yet — try again in a moment.";
  const before = llqaPayTypeOn(t, f.effective);
  if (cls) {
    const next = { type: "class", rate: Math.round(Number(f.rate)), rateS: Math.round(Number(f.rateS)) || 0 };
    if (llqaSamePay(before, next)) return llqaAt("That is already their pay from that day.", ["Rate per class"]);
    const entry = llqaPayEntry(t, next, f.effective, f.reason);
    ctx.setTeachers((prev) => (prev || []).map((x) => (x && String(x.id) === String(t.id) ? llqaPaySync({ ...x, payHist: [...(Array.isArray(x.payHist) ? x.payHist : []), entry] }) : x)));
    return "";
  }
  // a monthly salary (back from per class, or a new salary)
  const amount = Math.round(Number(f.newSalary));
  if (before.type === "month") return llqaSalaryRevise(t, f);
  const entry = llqaPayEntry(t, { type: "month" }, f.effective, f.reason);
  const sal = { from: f.effective, amount, prev: llqaSalaryOn(t, llqaAddDays(f.effective, -1)), reason: String(f.reason).trim(), by: llqaPayActor(), at: entry.at };
  ctx.setTeachers((prev) =>
    (prev || []).map((x) => {
      if (!x || String(x.id) !== String(t.id)) return x;
      const y = { ...x, payHist: [...(Array.isArray(x.payHist) ? x.payHist : []), entry], salHist: [...(Array.isArray(x.salHist) ? x.salHist : []), sal] };
      const now = llqaSalaryOn(y, todayPK());
      return llqaPaySync(now !== (Number(x.salary) || 0) ? { ...y, salary: now } : y);
    }),
  );
  return "";
};
// the record's own fields follow the pay in force today (the Teachers list and form read them)
const llqaPaySync = (t) => {
  if (!t || !llqaPayHist(t).length) return t;
  const p = llqaPayTypeOn(t, todayPK());
  if (llqaSamePay(llqaPayNow(t), p)) return t;
  return { ...t, payType: p.type, classRate: p.type === "class" ? p.rate : t.classRate || 0, classRateS: p.type === "class" ? p.rateS : t.classRateS || 0 };
};
// the clock: a pay change whose day has come is put on the record (as salary changes are)
const llqaPayDueRun = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || !llqaReadyFor(["teachers"]) || typeof ctx.setTeachers !== "function") return null;
  const due = (ctx.teachers || []).filter((t) => t && llqaPaySync(t) !== t);
  if (!due.length) return null;
  const ids = new Set(due.map((t) => String(t.id)));
  ctx.setTeachers((prev) => (prev || []).map((x) => (x && ids.has(String(x.id)) ? llqaPaySync(x) : x)));
  return due;
};
// a Teachers form change: kept from the 1st of this month (after any change already in force), as a salary is
// (what it replaced comes from the record before the change: a teacher with no change kept had only its fields)
const llqaPayFormChange = (p, x, today) => {
  if (!p || !x) return x;
  const pf = llqaPayNow(p), xf = llqaPayNow(x);
  if (llqaSamePay(pf, xf)) return x;
  if (llqaSamePay(llqaPayTypeOn(p, today), xf)) return x;
  const first = today.slice(0, 7) + "-01";
  const last = llqaPayHist(p).filter((h) => h.from <= today).map((h) => h.from).pop() || "";
  const from = last > first ? last : first;
  return { ...x, payHist: [...(Array.isArray(p.payHist) ? p.payHist : []), llqaPayEntry(p, xf, from, "Changed in Teachers")] };
};
// what a teacher earns, in a few words (the Teachers list, the form)
const llqaPayShort = (t, day) => {
  const p = llqaPayTypeOn(t, day || todayPK());
  return p.type === "class" ? llqaPayRateText(p) : "Rs " + (Number(llqaSalaryOn(t, day || todayPK())) || Number(t && t.salary) || 0).toLocaleString("en-US");
};

/* ---------- the classes of a month, once: who took each, logged or not, paid by the class ---------- */
// by teacher id: due / logged (days that are over), held / noShow / excused, and the classes paid by the class
const LLQAMw = new Map();
const llqaMonthWalk = (ym, x) => {
  const ctx = x || LLQAApp.ctx || {};
  const today = todayPK();
  const deps = [ctx.teachers, ctx.students, ctx.dailyProgress, ctx.makeups, ctx.covers, ctx.leaves, ctx.calendar, today];
  const hit = LLQAMw.get(ym);
  if (hit && hit.deps.length === deps.length && hit.deps.every((d, i) => d === deps[i])) return hit.v;
  const out = new Map();
  const tById = new Map((ctx.teachers || []).filter(Boolean).map((t) => [String(t.id), t]));
  const last = ym + "-" + String(llqaYmDays(ym)).padStart(2, "0");
  const end = last < today ? last : today;
  const get = (k) => {
    let o = out.get(k);
    if (!o) out.set(k, (o = { due: 0, logged: 0, held: 0, noShow: 0, excused: 0, cls: [] }));
    return o;
  };
  for (let d = ym + "-01", i = 0; d <= end && i < 31; d = llqaAddDays(d, 1), i++) {
    let items = [];
    try {
      items = llqaClassesOn(d, ctx.teachers || [], ctx.students || [], ctx.dailyProgress || []);
    } catch (e) {
      items = [];
    }
    items.forEach((it) => {
      const who = String(llqaClsWho(it).teacherId);
      const o = get(who);
      const a = String((it.entry && it.entry.attended) || "").toLowerCase();
      if (d < today) {
        if (it.entry) {
          o.due++;
          o.logged++;
        } else if (!(it.onLeave || it.quit || it.holiday || it.off || it.left || (it.tLeave && !it.covered && !it.kept))) o.due++;
      }
      if (!it.entry) return;
      const held = a === "present" || a === "late";
      if (held) o.held++;
      else if (a === "absent") o.noShow++;
      else if (a === "excused") o.excused++;
      if (!held && a !== "absent") return;
      const t = tById.get(who);
      if (!t || llqaPayTypeOn(t, d).type !== "class") return;
      o.cls.push({ date: d, slot: it.slot, student: (it.cell && it.cell.s) || "", sub: llqaClsSubject(it), noShow: !held });
    });
  }
  // v95: a class that was not in the Timetable, for a teacher paid by the class
  llqaOffClasses(ym, ctx).forEach((q) => {
    if (q.state !== "yes" || llqaPayTypeOn(q.t, q.p.date).type !== "class") return;
    get(String(q.t.id)).cls.push({ date: q.p.date, slot: "", student: (q.s && q.s.name) || "", sub: q.sub, noShow: false });
  });
  if (LLQAMw.size > 24) LLQAMw.clear();
  LLQAMw.set(ym, { deps, v: out });
  return out;
};
// a student who didn't come (the class logged Absent): the part of the rate paid (Settings → HR & Attendance)
const LLQA_NOSHOW = [["full", "The full rate"], ["half", "Half the rate"], ["none", "Nothing"]];
const llqaNoShowPart = (set) => {
  const v = String((set || {}).noShowPay || "full");
  return v === "half" ? 0.5 : v === "none" ? 0 : 1;
};
// the pay for the classes taken: each at the rate of its day (a subject class at the subject rate)
const llqaClassPay = (t, ym, walk, set) => {
  const o = walk && walk.get(String(t.id));
  const part = llqaNoShowPart(set);
  let n = 0, ns = 0, nn = 0, nsn = 0, amount = 0;
  ((o && o.cls) || []).forEach((k) => {
    const p = llqaPayTypeOn(t, k.date);
    const r = k.sub ? p.rateS || p.rate : p.rate;
    if (k.sub) k.noShow ? nsn++ : ns++;
    else k.noShow ? nn++ : n++;
    amount += r * (k.noShow ? part : 1);
  });
  const last = ym + "-" + String(llqaYmDays(ym)).padStart(2, "0");
  const today = todayPK();
  const p = llqaPayTypeOn(t, last < today ? last : today);
  return { n, ns, nn, nsn, part, rate: p.rate, rateS: p.rateS || p.rate, amount: Math.round(amount) };
};
// in the pay from November 2026 (as extra classes), for a teacher paid by the class that month
const llqaClassFor = (t, ym, o) => (ym >= LLQA_PAY_FROM && llqaPerClassIn(t, ym) ? llqaClassPay(t, ym, (o && o.walk) || llqaMonthWalk(ym, o && o.ctx), (o && o.set) || (LLQAApp.ctx || {}).appSettings) : null);
const llqaClassText = (x) => {
  if (!x) return "";
  const all = x.n + x.ns + x.nn + x.nsn;
  if (!all) return "Classes taken: none yet" + (x.rate ? " (" + llqaRs(x.rate) + " a class)" : " — no rate per class set");
  const parts = [x.n ? x.n + " × " + llqaRs(x.rate) : "", x.ns ? x.ns + " subject × " + llqaRs(x.rateS) : ""].filter(Boolean);
  const ns = x.nn + x.nsn;
  return "Classes taken: " + (parts.join(" + ") || "0") + (ns ? " · " + ns + " student" + (ns === 1 ? "" : "s") + " didn't come (" + (x.part === 1 ? "full rate" : x.part === 0.5 ? "half rate" : "not paid") + ")" : "") + " = " + llqaRs(x.amount);
};

/* ---------- the monthly performance score ---------- */
const LLQA_FB_POS = ["Excellent Teaching", "Highly Professional", "Engaging and Supportive", "Always Punctual"];
const LLQA_FB_NEG = ["Teacher is Often Late", "Needs More Engaging Classes", "Communication Needs Improvement"];
const LLQA_PERF_W = { att: 25, ontime: 20, logs: 25, parents: 15, qc: 15 };
const LLQA_PERF_NAMES = { att: "Attendance", ontime: "On time", logs: "Classes logged", parents: "Parents' feedback", qc: "Quality control" };
// attendance, memoised (the same documents → the same view)
const LLQAAvm = { deps: null, v: null };
const llqaAttViewM = () => {
  let deps;
  try {
    deps = [LLQAAtt.legacy, ...LLQAAtt.paths.map((p) => LLQACloud.doc(p, {}).data)];
  } catch (e) {
    return llqaAttView();
  }
  if (LLQAAvm.deps && LLQAAvm.deps.length === deps.length && LLQAAvm.deps.every((d, i) => d === deps[i])) return LLQAAvm.v;
  LLQAAvm.deps = deps;
  LLQAAvm.v = llqaAttView();
  return LLQAAvm.v;
};
// one teacher's month: each part 0–100 (null: nothing to go on); the score is their weighted average (a part with
// nothing is left out); enough: 5 office days or 10 classes that are over
const llqaPerfRaw = (t, ym, ctx, att, walk) => {
  const set = ctx.appSettings || {};
  const r = llqaFineRules(set);
  const tid = String(t.id);
  const today = todayPK();
  const last = ym + "-" + String(llqaYmDays(ym)).padStart(2, "0");
  const upto = last < today ? last : llqaAddDays(today, -1);
  const recs = (att[tid] || []).filter((h) => h && llqaIsDay(h.date) && h.date.startsWith(ym) && h.date <= upto && !h.offDay);
  let worked = 0, missed = 0, onTime = 0, lateDays = 0, lateMin = 0, full = 0;
  recs.forEach((h) => {
    const st = String(h.status || "");
    if (st === "Present" || st === "Late") {
      worked++;
      full++;
      const lm = Math.max(0, (Number(h.lateMin) || 0) - r.grace);
      if (lm > 0) {
        lateDays++;
        lateMin += lm;
      }
      if (lm <= 0 && !(Number(h.earlyMin) > 0) && !(Number(h.awayMin) > 0)) onTime++;
    } else if (st === "Half Day") {
      worked += 0.5;
      missed += 0.5;
    } else if (st === "Absent" || st === "Missed Class" || (st === "On Leave" && h.paid === false)) missed++;
  });
  const parts = {};
  parts.att = worked + missed > 0 ? (100 * worked) / (worked + missed) : null;
  parts.ontime = full > 0 ? (100 * onTime) / full : null;
  const mw = walk.get(tid);
  parts.logs = mw && mw.due > 0 ? (100 * mw.logged) / mw.due : null;
  const from90 = llqaAddDays(last, -89);
  const nm = String(t.name || "").trim().toLowerCase();
  let pos = 0, neg = 0;
  (ctx.teacherFeedback || []).forEach((f) => {
    if (!f || String(f.teacherName || "").trim().toLowerCase() !== nm) return;
    const d = llqaAtDay(f.createdAt || f.date);
    if (!(d >= from90 && d <= last)) return;
    if (Number(f.rating) >= 4) pos++; // v80: the monthly rating
    else if (Number(f.rating) > 0 && Number(f.rating) <= 2) neg++;
    else if (Number(f.rating) === 3) return;
    else if (LLQA_FB_POS.includes(f.text)) pos++;
    else if (LLQA_FB_NEG.includes(f.text)) neg++;
  });
  parts.parents = pos + neg > 0 ? (100 * pos) / (pos + neg) : null;
  const qcAll = (ctx.qcViolations || []).filter(Boolean);
  let qcN = 0;
  qcAll.forEach((v) => {
    if (!String(v.date || "").startsWith(ym) || v.status === "Waived") return;
    if (v.teacherId != null && v.teacherId !== "" ? String(v.teacherId) === tid : v.teacher === t.name) qcN++;
  });
  parts.qc = qcAll.length ? Math.max(0, 100 - 25 * qcN) : null; // only when Quality Control is used at all
  let sw = 0, sum = 0;
  Object.keys(LLQA_PERF_W).forEach((k) => {
    if (parts[k] != null) {
      sw += LLQA_PERF_W[k];
      sum += LLQA_PERF_W[k] * parts[k];
    }
  });
  const enough = full + missed >= 5 || !!(mw && mw.due >= 10);
  const score = sw > 0 ? sum / sw : null;
  return {
    ym,
    tid,
    parts,
    score: score == null ? null : Math.round(score),
    rating: enough && score != null ? Math.round(score / 2) / 10 : null,
    enough,
    n: { worked: full, missed, onTime, lateDays, lateMin, due: mw ? mw.due : 0, logged: mw ? mw.logged : 0, pos, neg, qcN },
  };
};
// every teacher's month, worked out once per data change
const LLQAPm = new Map();
const llqaPerfMonth = (ym, x) => {
  const ctx = x || LLQAApp.ctx || {};
  const att = llqaAttViewM();
  const walk = llqaMonthWalk(ym, ctx);
  const deps = [ctx.teachers, att, walk, ctx.teacherFeedback, ctx.qcViolations, ctx.appSettings, todayPK()];
  const hit = LLQAPm.get(ym);
  if (hit && hit.deps.length === deps.length && hit.deps.every((d, i) => d === deps[i])) return hit.v;
  const out = new Map();
  (ctx.teachers || []).forEach((t) => {
    if (t && t.id != null) out.set(String(t.id), llqaPerfRaw(t, ym, ctx, att, walk));
  });
  if (LLQAPm.size > 12) LLQAPm.clear();
  LLQAPm.set(ym, { deps, v: out });
  return out;
};
// an admin's word on a month (payrollHistory._perf["<id>_<ym>"]): rating (their score instead), bonus ("none" or an
// amount), confirmed (the score stands — when Settings ask for it), reason, by, at
const llqaPerfOv = (tid, ym) => ((((LLQAApp.ctx || {}).payrollHistory || {})._perf || {})[String(tid) + "_" + ym]) || null;
// the bonus rules (Settings → HR & Attendance → Bonuses): [from, amount] steps; the defaults are the amounts before
const LLQA_BONUS_DEF = {
  ten: [[1, 1000], [2, 2000], [3, 3000]],
  perf: [[4.0, 1000], [4.2, 2000], [4.5, 3000]],
  stu: [[8, 1000], [12, 2000]],
};
const llqaBonusRules = (set) => {
  const b = (set || {}).bonusRules || {};
  const tiers = (k) =>
    (Array.isArray(b[k]) && b[k].length ? b[k] : LLQA_BONUS_DEF[k])
      .filter((x) => x && x[0] !== "" && x[0] != null) // v93: a step left empty is no step
      .map((x) => [Number(x && x[0]) || 0, Math.max(0, Math.round(Number(x && x[1]) || 0))])
      .sort((p, q) => p[0] - q[0]);
  return { perfMode: ["auto", "confirm", "off"].includes(b.perfMode) ? b.perfMode : "auto", perClass: b.perClass !== false, ten: tiers("ten"), perf: tiers("perf"), stu: tiers("stu") };
};
const llqaTierAmt = (v, tiers) => {
  let a = 0;
  (tiers || []).forEach(([min, amt]) => {
    if (Number(v) >= min) a = amt;
  });
  return a;
};
// a teacher's month: the score (an admin's own, else the CRM's, else a rating kept on the record before v78) and the
// performance bonus it pays, with why
const llqaPerfFor = (t, ym) => {
  const ctx = LLQAApp.ctx || {};
  const raw = (t && llqaPerfMonth(ym).get(String(t.id))) || null;
  const ov = t ? llqaPerfOv(t.id, ym) : null;
  const R = llqaBonusRules(ctx.appSettings);
  const auto = raw && raw.enough ? raw.rating : null;
  const legacy = t ? (Number(t.perfRating) > 0 ? Number(t.perfRating) : Number(t.rating) || 0) : 0;
  const own = ov && ov.rating != null && ov.rating !== "" && Number(ov.rating) >= 0 ? Math.min(5, Number(ov.rating)) : null;
  const rating = own != null ? own : auto != null ? auto : legacy > 0 ? legacy : null;
  let bonus = 0, why = "", set = false;
  if (ov && ov.bonus === "none") why = "not given — " + (ov.by || "an admin");
  else if (ov && ov.bonus != null && ov.bonus !== "" && Number(ov.bonus) >= 0) {
    bonus = Math.round(Number(ov.bonus));
    set = true;
    why = "set by " + (ov.by || "an admin");
  } else if (R.perfMode === "off") why = "off in Settings";
  else if (R.perfMode === "confirm" && !(ov && ov.confirmed)) why = rating != null && llqaTierAmt(rating, R.perf) > 0 ? "waiting for an admin to confirm" : "";
  else bonus = rating != null ? llqaTierAmt(rating, R.perf) : 0;
  return { raw, auto, rating, own, ov, bonus, set, why, mode: R.perfMode };
};
// the score to show for a teacher now: this month once there is enough, else last month
const llqaPerfLatest = (t) => {
  if (!t) return null;
  const ym = todayPK().slice(0, 7);
  try {
    const a = llqaPerfFor(t, ym);
    if (a.own != null || a.auto != null) return a.rating;
    const b = llqaPerfFor(t, llqaPrevYm(ym));
    return b.rating;
  } catch (e) {
    return Number(t.perfRating) > 0 ? Number(t.perfRating) : null;
  }
};
const llqaCanScore = (u) => llqaUserCan(u || (LLQAApp.ctx || {}).user, "Edit Scores & Bonuses");
// an admin sets (or clears) a month's score / bonus / confirmation; an approved or paid month keeps its numbers
const llqaPerfSet = (tid, ym, patch) => {
  const ctx = LLQAApp.ctx || {};
  if (!llqaCanScore()) return 'Only an admin, or a role given "Edit Scores & Bonuses", changes a score or bonus.';
  if (typeof ctx.setPayrollHistory !== "function") return "Not ready yet — try again in a moment.";
  const lock = (((ctx.payrollHistory || {})[tid]) || []).find((r) => r && r.month === ym && (r.status === "approved" || r.status === "paid"));
  if (lock) return llqaYmName(ym) + "'s pay is already " + lock.status + " — put it back to pending in Payroll first.";
  if (patch && !String(patch.reason || "").trim() && ("rating" in patch || "bonus" in patch)) return llqaAt("Write the reason.", ["Reason"]); // v93: always (a score or a bonus set by hand was kept without it)
  const k = String(tid) + "_" + ym;
  ctx.setPayrollHistory((prev) => {
    const all = { ...(((prev || {})._perf) || {}) };
    if (patch === null) delete all[k];
    else all[k] = { ...(all[k] || {}), ...patch, by: llqaPayActor(), at: new Date().toISOString() };
    return { ...(prev || {}), _perf: all };
  });
  return "";
};
// the months whose scores wait for an admin (Settings: an admin confirms), last month first
const llqaPerfToConfirm = (ym) => {
  const ctx = LLQAApp.ctx || {};
  if (llqaBonusRules(ctx.appSettings).perfMode !== "confirm") return [];
  return (ctx.teachers || []).filter((t) => t && !llqaTeacherGone(t) && llqaPerfFor(t, ym).why === "waiting for an admin to confirm");
};

/* ---------- leave balances: a year's paid leave by type (Settings → Leave Allocation) ---------- */
// Sick Leave uses the sick days; every other paid leave the annual days (Maternity and Unpaid are not counted)
const llqaLeaveBucket = (type) => {
  const s = String(type || "Annual Leave");
  if (/unpaid/i.test(s) || /maternity/i.test(s)) return "";
  return /sick/i.test(s) ? "sick" : "annual";
};
const LLQA_BUCKET_NAME = { annual: "Annual", sick: "Sick" };
// the days for year y: a teacher who joined that year gets the months left (to the half day)
const llqaLeaveAlloc = (t, y, bucket, set) => {
  const s = set || (LLQAApp.ctx || {}).appSettings || {};
  const full = Math.max(0, Number(bucket === "sick" ? (s.sickLeave != null && s.sickLeave !== "" ? s.sickLeave : 10) : s.annualLeave != null && s.annualLeave !== "" ? s.annualLeave : 14) || 0);
  const j = t && llqaIsDay(t.joinDate) ? t.joinDate : "";
  if (!j || j.slice(0, 4) < String(y)) return full;
  if (j.slice(0, 4) > String(y)) return 0;
  const months = 12 - Number(j.slice(5, 7)) + 1;
  return Math.round((full * months * 2) / 12) / 2;
};
// paid leave taken in year y: days marked paid leave (a half day is ½) and approved paid leave not marked yet
const llqaLeaveUsed = (t, y, bucket, skip) => {
  const ctx = LLQAApp.ctx || {};
  const set = ctx.appSettings || {};
  const not = new Set(skip || []);
  const yy = String(y) + "-";
  const typeOf = new Map((ctx.leaves || []).filter(Boolean).map((l) => [String(l.id), l.type]));
  const recs = (llqaAttViewM()[String(t.id)] || []).filter((h) => h && String(h.date || "").startsWith(yy) && !not.has(h.date));
  const have = new Set(recs.map((h) => h.date));
  let n = 0;
  recs.forEach((h) => {
    if (h.status !== "On Leave" || h.paid === false) return;
    if (llqaLeaveBucket(h.leaveType || typeOf.get(String(h.leaveId || "")) || "Annual Leave") !== bucket) return;
    n += h.halfDay ? 0.5 : 1;
  });
  (ctx.leaves || []).forEach((l) => {
    if (!l || l.status !== "approved" || l.pay === "unpaid" || String(l.teacherId) !== String(t.id) || !llqaIsDay(l.from) || llqaLeaveBucket(l.type) !== bucket) return;
    llqaDatesIn(l.from, l.to || l.from, 62).forEach((d) => {
      if (d.startsWith(yy) && !have.has(d) && !not.has(d) && llqaWorkDay(t, d, set).ok) n += l.halfDay ? 0.5 : 1;
    });
  });
  return n;
};
const llqaLeaveLeft = (t, y, bucket, skip) => {
  const alloc = llqaLeaveAlloc(t, y, bucket);
  const used = llqaLeaveUsed(t, y, bucket, skip);
  return { alloc, used, left: Math.max(0, alloc - used) };
};
const llqaLeaveBalText = (t, y) => {
  const a = llqaLeaveLeft(t, y, "annual"), s = llqaLeaveLeft(t, y, "sick");
  return "Annual " + a.left + " of " + a.alloc + " left · Sick " + s.left + " of " + s.alloc + " left (" + y + ")";
};
// paid leave over the year's days: {} when within them; { block } for all but an admin; { warn } for an admin
const llqaLeaveYearCheck = (user, t, dates, half, type) => {
  const bucket = llqaLeaveBucket(type);
  if (!bucket || !t) return {};
  const byY = {};
  (dates || []).forEach((d) => {
    const y = String(d).slice(0, 4);
    byY[y] = (byY[y] || 0) + (half ? 0.5 : 1);
  });
  for (const y of Object.keys(byY)) {
    const b = llqaLeaveLeft(t, y, bucket, dates);
    if (b.used + byY[y] > b.alloc) {
      const txt = (t.name || "This teacher") + " has " + b.left + " " + LLQA_BUCKET_NAME[bucket].toLowerCase() + " leave day" + (b.left === 1 ? "" : "s") + " left in " + y + " (" + b.alloc + " a year) and this is " + byY[y];
      return llqaCanMarkAll(user) ? { warn: txt + ". Give it as paid leave anyway?" } : { block: txt + ". Only an admin can give more paid leave — approve it as unpaid, or ask an admin." };
    }
  }
  return {};
};

/* ---------- a teacher who leaves: their students are moved ---------- */
// resigned or terminated with students still booked with them: left already, or leaving in the next 30 days
const llqaLeavers = (today) => {
  const ctx = LLQAApp.ctx || {};
  const counts = llqaPayCounts(ctx.teachers || []);
  const soon = llqaAddDays(today, 30);
  return (ctx.teachers || [])
    .filter((t) => t && (llqaTeacherGone(t) || t.status === "quit") && (!llqaIsDay(t.leftOn) || t.leftOn <= soon))
    .map((t) => ({ t, n: counts.get(String(t.id)) || 0, on: llqaIsDay(t.leftOn) ? t.leftOn : "" }))
    .filter((x) => x.n > 0)
    .sort((a, b) => String(a.on).localeCompare(String(b.on)));
};
const llqaLeaverText = (x, today) =>
  x.t.name + " (" + (!x.on ? "left" : x.on < today ? "left " + llqaDayMon(x.on) : x.on === today ? "leaves today" : "leaves " + llqaDayMon(x.on)) + " · " + x.n + " student" + (x.n === 1 ? "" : "s") + ")";
const llqaLeaverToast = (list, today) => ({
  kind: "info",
  key: "leavers",
  text: "📦 Students still booked with a teacher who is leaving: " + list.slice(0, 4).map((x) => llqaLeaverText(x, today)).join(", ") + (list.length > 4 ? " and " + (list.length - 4) + " more" : "") + ". Move them to other teachers so no class is missed.",
  actions: [{ label: "Move " + list[0].t.name.split(" ").slice(-1)[0] + "'s students", run: () => llqaShiftBulk(list[0].t.name) }],
});
// Class Shifting opens its "move every student of a teacher" window for them
const LLQAShiftWant = { from: "" };
const llqaShiftBulk = (name) => {
  LLQAShiftWant.from = String(name || "");
  llqaGo("shifting");
  setTimeout(() => window.dispatchEvent(new Event("llqa-want")), 0); // Class Shifting already open
};
const llqaShiftTake = () => {
  const w = LLQAShiftWant.from;
  LLQAShiftWant.from = "";
  return w;
};

/* ---------- hiring to joining, and probation ---------- */
// Teachers opens "Add Teacher" with what HR has (name, CNIC, bank, joining date)
const LLQATeachWant = { add: null };
const llqaTeachAddFrom = (h) => {
  LLQATeachWant.add = h || null;
  llqaGo("teachers", "list");
  setTimeout(() => window.dispatchEvent(new Event("llqa-want")), 0); // Teachers already open
};
const llqaTeachTake = () => {
  const w = LLQATeachWant.add;
  LLQATeachWant.add = null;
  return w;
};
// a candidate marked Hired comes into New Hiring (once)
const llqaHireAdd = (rec) => {
  const ctx = LLQAApp.ctx || {};
  if (!rec || rec.decision !== "Hired" || typeof ctx.setHrHiring !== "function") return false;
  if ((ctx.hrHiring || []).some((h) => h && String(h.interviewId || "") === String(rec.id))) return false;
  ctx.setHrHiring((prev) => {
    const list = prev || [];
    if (list.some((h) => h && String(h.interviewId || "") === String(rec.id))) return list;
    return [...list, { id: "iv-" + rec.id, /* v100: once, also when two people mark the candidate in the same seconds */ name: rec.name, position: rec.roleApplied || "Quran Teacher", offerDate: todayPK(), joiningDate: "", cnic: "", bankDetails: "", docsSubmitted: false, stage: "Offer Sent", interviewId: rec.id }];
  });
  llqaToast({ kind: "info", ttl: 7000, text: "✓ " + rec.name + " is hired — added to HR → New Hiring (Offer Sent)." });
  return true;
};
// a new hire's teacher record is linked back (stage Active)
const llqaHireLink = (hireId, teacherId) => {
  const ctx = LLQAApp.ctx || {};
  if (hireId == null || hireId === "" || typeof ctx.setHrHiring !== "function") return;
  ctx.setHrHiring((prev) => (prev || []).map((h) => (h && String(h.id) === String(hireId) ? { ...h, teacherId, stage: "Active", joinedOn: todayPK() } : h)));
};
// probation (Settings, months; 0 = none): a teacher whose status is "new" until it ends
const llqaProbMonths = (set) => {
  const v = (set || (LLQAApp.ctx || {}).appSettings || {}).probationMonths;
  return v === "" || v == null || !(Number(v) >= 0) ? 3 : Math.min(24, Math.floor(Number(v)));
};
const llqaProbEnd = (t) => {
  if (!t) return "";
  if (llqaIsDay(t.probationTo)) return llqaMonthsOn(t.probationTo, 0); // v93: "30 Feb" saved by an older version is the 28th
  const m = llqaProbMonths();
  if (!m || !llqaIsDay(t.joinDate)) return "";
  return llqaMonthsOn(t.joinDate, m); // v93: a real day (joined 30 Nov, 3 months: 28 Feb, not "30 Feb")
};
// status "new" with probation over or ending in 7 days
const llqaProbDue = (today) => {
  const ctx = LLQAApp.ctx || {};
  if (!llqaProbMonths()) return [];
  const soon = llqaAddDays(today, 7);
  return (ctx.teachers || [])
    .filter((t) => t && t.status === "new")
    .map((t) => ({ t, end: llqaProbEnd(t) }))
    .filter((x) => llqaIsDay(x.end) && x.end <= soon)
    .sort((a, b) => a.end.localeCompare(b.end));
};
const llqaProbToast = (list, today) => ({
  kind: "info",
  key: "probation",
  text: "🎓 Probation " + (list.some((x) => x.end <= today) ? "over" : "ending") + ": " + list.slice(0, 4).map((x) => x.t.name + " (" + (x.end <= today ? "ended " : "ends ") + llqaDayMon(x.end) + ")").join(", ") + (list.length > 4 ? " and " + (list.length - 4) + " more" : "") + ". Confirm them, or give more time.",
  actions: [{ label: "Review", run: () => llqaOpen("probation", {}) }],
});
const llqaProbDecide = (t, how) => {
  const ctx = LLQAApp.ctx || {};
  if (!llqaUserCan(ctx.user, "Manage Teachers")) return 'Only an admin, or a role given "Manage Teachers", confirms a teacher.';
  if (typeof ctx.setTeachers !== "function") return "Not ready yet — try again in a moment.";
  if (how === "confirm" && llqaOnbBlock(t)) return llqaOnbBlock(t); // v80
  const who = llqaPayActor(), at = new Date().toISOString();
  ctx.setTeachers((prev) =>
    (prev || []).map((x) => {
      if (!x || String(x.id) !== String(t.id)) return x;
      if (how === "confirm") return { ...x, status: "active", confirmedOn: todayPK(), confirmedBy: who };
      const base = llqaProbEnd(x) > todayPK() ? llqaProbEnd(x) : todayPK();
      return { ...x, probationTo: llqaMonthsOn(base, 1), probationBy: who, probationAt: at };
    }),
  );
  return "";
};

/* ---------- lateness warnings ---------- */
// Settings: late days in 14 days that bring a warning (0 = off); a second within 60 days is the final one
const llqaWarnRules = (set) => {
  const v = (set || (LLQAApp.ctx || {}).appSettings || {}).lateWarnDays;
  return { n: v === "" || v == null || !(Number(v) >= 0) ? 3 : Math.min(14, Math.floor(Number(v))), win: 14, final: 60 };
};
// a teacher's late days (after the free minutes; a late fine let off with a reason doesn't count) from..to
const llqaLateDays = (t, from, to, att, set) => {
  const r = llqaFineRules(set || (LLQAApp.ctx || {}).appSettings);
  return ((att || llqaAttViewM())[String(t.id)] || [])
    .filter((h) => h && llqaIsDay(h.date) && h.date >= from && h.date <= to && !h.offDay && (h.status === "Present" || h.status === "Late"))
    .filter((h) => Math.max(0, (Number(h.lateMin) || 0) - r.grace) > 0 && !(h.reasons && h.reasons.late && h.reasons.late.decision === "waive"))
    .map((h) => h.date)
    .sort();
};
const llqaWarns = (t) => (Array.isArray(t && t.warnings) ? t.warnings.filter((w) => w && llqaIsDay(w.date)) : []);
// who has a warning due today: the late days in the last 14 days, and no warning in those 14 days
const llqaWarnDue = (today) => {
  const ctx = LLQAApp.ctx || {};
  const W = llqaWarnRules(ctx.appSettings);
  if (!W.n) return [];
  const att = llqaAttViewM();
  const from = llqaAddDays(today, -(W.win - 1));
  return (ctx.teachers || [])
    .filter((t) => t && t.id != null && !llqaTeacherGone(t) && t.status !== "quit")
    .map((t) => {
      const days = llqaLateDays(t, from, today, att, ctx.appSettings);
      if (days.length < W.n) return null;
      const ws = llqaWarns(t);
      if (ws.some((w) => w.date >= from)) return null;
      const final = ws.some((w) => w.date >= llqaAddDays(today, -W.final));
      return { t, days, level: final ? 2 : 1 };
    })
    .filter(Boolean);
};
// the clock (an admin's screen): the warning is kept on the teacher; the office hears at once
const llqaWarnRun = () => {
  const ctx = LLQAApp.ctx || {};
  const u = ctx.user;
  if (!u || u.role === "teacher" || u.role === "parent" || !(u.role === "superadmin" || llqaCanMarkAll(u))) return false;
  if (!llqaReadyFor(["teachers", "doc:settings/preferences"]) || !llqaAttReady() || typeof ctx.setTeachers !== "function") return false;
  const today = todayPK();
  const due = llqaWarnDue(today);
  if (!due.length) return false;
  const at = new Date().toISOString();
  const by = new Map(due.map((x) => [String(x.t.id), x]));
  ctx.setTeachers((prev) =>
    (prev || []).map((t) => {
      const x = t && by.get(String(t.id));
      if (!x || llqaWarns(t).some((w) => w.date >= llqaAddDays(today, -(llqaWarnRules(ctx.appSettings).win - 1)))) return t;
      return { ...t, warnings: [...llqaWarns(t), { id: "late-" + today, date: today, kind: "late", level: x.level, days: x.days, by: "CRM", at }].slice(-30) };
    }),
  );
  llqaToast(llqaWarnToast(due));
  return true;
};
const llqaWarnName = (x) => x.t.name + " (" + x.days.length + " late days" + (x.level === 2 ? " · final warning" : "") + ")";
const llqaWarnToast = (due) => ({
  kind: "absent",
  key: "latewarn",
  text: "⚠ Lateness warning given: " + due.slice(0, 4).map(llqaWarnName).join(", ") + (due.length > 4 ? " and " + (due.length - 4) + " more" : "") + ". The teacher and their team lead see it when they sign in.",
  actions: [{ label: "Attendance", run: () => llqaGo("attendance", "patterns") }],
});
// a teacher's own warning (the last 7 days), and a team lead's teachers' (today and yesterday)
const llqaMyWarn = (u, today) => {
  const t = ((LLQAApp.ctx || {}).teachers || []).find((x) => x && String(x.id) === llqaTeacherIdOf(u));
  return llqaWarns(t).filter((w) => w.date >= llqaAddDays(today, -6)).pop() || null;
};
const llqaMyWarnToast = (w) => ({
  kind: "absent",
  key: "latewarn-mine",
  text: "⚠ " + (w.level === 2 ? "Final warning" : "Warning") + ": you were late on " + (w.days || []).length + " days in two weeks (" + (w.days || []).map(llqaDayMon).join(", ") + "). Please be on time" + (w.level === 2 ? " — the office will review this." : "; another within 60 days is a final warning."),
});
const llqaLeadWarns = (u, today) => {
  const y = llqaAddDays(today, -1);
  const out = [];
  ((LLQAApp.ctx || {}).teachers || []).forEach((t) => {
    if (!llqaIsLeadOf(u, t)) return;
    llqaWarns(t).forEach((w) => {
      if (w.date === today || w.date === y) out.push({ t, days: w.days || [], level: w.level });
    });
  });
  return out;
};

/* ---------- Attendance → HR Records: the pay is Payroll's own ---------- */
const llqaHrPayMap = (ym) => {
  const m = new Map();
  try {
    llqaPayMonthState(ym).rows.forEach((x) => m.set(String(x.t.id), Math.round(Number(x.r.net) || 0)));
  } catch (e) {}
  return m;
};

/* ---------- a question in the CRM's own window (instead of the browser's) ---------- */
const llqaConfirm = (text, onYes, opt) => llqaOpen("confirm", { text, onYes, ...(opt || {}) });
// a form's own error / note, kept in the form while it is open and never saved with it
const llqaFormClean = (f) => {
  const { _err, _dupOk, _hireId, ...rest } = f || {};
  return rest;
};


/* ---------- v78: the screens ---------- */
// a leave request's notice: what is left of the year's days of that type
const llqaLeaveAskBal = (t, l) => {
  const b = llqaLeaveBucket(l && l.type);
  if (!b || !t || !l || !llqaIsDay(l.from)) return "";
  const y = l.from.slice(0, 4);
  const x = llqaLeaveLeft(t, y, b);
  return " " + LLQA_BUCKET_NAME[b] + " leave left in " + y + ": " + x.left + " of " + x.alloc + ".";
};
const llqaPct = (v) => (v == null ? "—" : Math.round(v) + "%");
const llqaStarCol = (r) => (r >= 4.5 ? c.success : r >= 3.5 ? c.warn : c.danger);
// the Teachers list: the score, and a teacher on probation
const llqaRatingCell = (r) => (r != null && r > 0 ? React.createElement("span", { style: { color: llqaStarCol(r), fontWeight: 600 } }, r.toFixed(1), "★") : "—");
const llqaTeachStatusNote = (t) => {
  if (!t) return null;
  if (t.status === "new" && llqaProbEnd(t)) return llqaSmall("probation to " + llqaDayMon(llqaProbEnd(t)), llqaProbEnd(t) <= todayPK() ? c.warn : c.textSec, "pb");
  if ((llqaTeacherGone(t) || t.status === "quit") && llqaIsDay(t.leftOn)) return llqaSmall((t.leftOn < todayPK() ? "left " : "leaves ") + llqaDayMon(t.leftOn), c.textSec, "lo");
  return null;
};
// the teacher's detail: this month's score once there is enough, else last month's
const llqaPerfRows = (t) => {
  const ym = todayPK().slice(0, 7);
  let pf = llqaPerfFor(t, ym);
  if (pf.own == null && pf.auto == null) pf = llqaPerfFor(t, llqaPrevYm(ym));
  const p = (pf.raw && pf.raw.parts) || {};
  const r = pf.rating;
  const col = (v, good) => (v == null ? c.textSec : v >= good ? c.success : c.warn);
  return [
    ["Score", r != null ? r.toFixed(1) + "★" : "—", r != null ? llqaStarCol(r) : c.textSec],
    ["Classes logged", llqaPct(p.logs), col(p.logs, 95)],
    ["Parents' feedback", llqaPct(p.parents), col(p.parents, 80)],
    ["Attendance", llqaPct(p.att), col(p.att, 96)],
  ];
};

/* the Teachers form: pay type, then the salary or the rates */
const LLQAPayFields = ({ form, setForm, edit, orig }) => {
  const cls = form.payType === "class";
  const today = todayPK();
  const before = edit && orig ? llqaPayTypeOn(orig, today) : null;
  const now = { type: cls ? "class" : "month", rate: Math.round(Number(form.classRate) || 0), rateS: Math.round(Number(form.classRateS) || 0) };
  const changed = !!(before && !llqaSamePay(before, now));
  const first = today.slice(0, 7) + "-01";
  const last = orig ? llqaPayHist(orig).filter((h) => h.from <= today).map((h) => h.from).pop() || "" : "";
  const from = last > first ? last : first;
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(Inp, { key: "pt", label: "Pay type *", value: cls ? "class" : "month", onChange: (v) => setForm({ ...form, payType: v === "class" ? "class" : "month" }), options: LLQA_PAY_TYPES.map(([value, label]) => ({ value, label })) }),
    cls
      ? React.createElement(Inp, { key: "cr", label: "Rate per class (Rs) *", value: form.classRate || "", onChange: (v) => setForm({ ...form, classRate: v }), type: "number", placeholder: "e.g. 400" })
      : React.createElement(Inp, { key: "sal", label: "Salary *", value: form.salary || "", onChange: (v) => setForm({ ...form, salary: v }), type: "number" }),
    cls ? React.createElement(Inp, { key: "crs", label: "Rate per subject class (Rs)", value: form.classRateS || "", onChange: (v) => setForm({ ...form, classRateS: v }), type: "number", placeholder: "the same rate if empty" }) : null,
    cls || changed
      ? React.createElement(
          "div",
          { key: "pn", "data-llqa": "pay-note", style: { gridColumn: "1 / -1", fontSize: 11, lineHeight: 1.5, color: changed ? c.warn : c.textSec, margin: "-4px 0 12px" } },
          cls ? "Paid for each class they take (logged Present or Late). A class where the student didn't come is paid as Settings → HR & Attendance say. Sign-in, fines, leave and bonuses work as for everyone. " : "",
          changed ? "The new pay counts from " + llqaDayMon(from) + " (the 1st of this month). For another day, use Payroll → Revise pay." : "",
        )
      : null,
  );
};
// the Teachers form's pay fields from the pay in force today
const llqaPayFormOf = (t) => {
  const p = llqaPayTypeOn(t, todayPK());
  return { payType: p.type, classRate: p.type === "class" && p.rate ? String(p.rate) : "", classRateS: p.type === "class" && p.rateS ? String(p.rateS) : "" };
};

/* Payroll → Revise pay: a monthly salary or a rate per class, from a day */
const LLQAPayReviseWin = ({ t, onClose }) => {
  const today = todayPK();
  const cur = llqaPayTypeOn(t, today);
  const [f, setF] = useState({ type: cur.type, newSalary: String(llqaSalaryOn(t, today) || t.salary || ""), rate: cur.rate ? String(cur.rate) : "", rateS: cur.rateS ? String(cur.rateS) : "", effective: today.slice(0, 7) + "-01", reason: "" });
  const [err, setErr] = useState("");
  const cls = f.type === "class";
  const curText = cur.type === "class" ? llqaPayRateText(cur) : llqaRs(llqaSalaryOn(t, today)) + " a month";
  const diff = !cls && cur.type === "month" ? Math.round(Number(f.newSalary) || 0) - llqaSalaryOn(t, today) : null;
  const save = () => {
    const e = llqaPayRevise(t, f);
    if (e) return setErr(llqaBad(e));
    onClose();
    llqaToast({ kind: "info", ttl: 6000, text: "✓ " + t.name + "'s pay is changed from " + llqaDayMon(f.effective) + "." });
  };
  return llqaShell(
    "Revise pay",
    t.name + " · now " + curText,
    React.createElement(
      "div",
      null,
      React.createElement(Inp, { label: "Pay type", value: f.type, onChange: (v) => setF({ ...f, type: v === "class" ? "class" : "month" }), options: LLQA_PAY_TYPES.map(([value, label]) => ({ value, label })) }),
      cls
        ? React.createElement(
            "div",
            { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" } },
            React.createElement(Inp, { label: "Rate per class (Rs) *", value: f.rate, onChange: (v) => setF({ ...f, rate: v }), type: "number" }),
            React.createElement(Inp, { label: "Rate per subject class (Rs)", value: f.rateS, onChange: (v) => setF({ ...f, rateS: v }), type: "number", placeholder: "the same rate if empty" }),
          )
        : React.createElement(Inp, { label: "New salary (PKR) *", value: f.newSalary, onChange: (v) => setF({ ...f, newSalary: v }), type: "number" }),
      React.createElement(Inp, { label: "Effective from *", value: f.effective, onChange: (v) => setF({ ...f, effective: v }), type: "date" }),
      React.createElement(Inp, { label: "Reason *", value: f.reason, onChange: (v) => setF({ ...f, reason: v }), placeholder: "Annual increment / Promotion / Moved to per class…" }),
      diff != null && diff !== 0 ? llqaSmall("Change: " + (diff > 0 ? "+" : "−") + llqaRs(Math.abs(diff)) + " a month", diff > 0 ? c.success : c.danger, "df") : null,
      err ? llqaV77Box(err, c.danger) : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("Save the new pay", save, { key: "ok", big: true, solid: true, tone: "accent" })],
    { onClose, width: 480 },
  );
};

/* My pay: a teacher paid by the class sees this month so far */
const LLQAMyClassPay = ({ t }) => {
  const ym = todayPK().slice(0, 7);
  if (!t || !llqaPerClassIn(t, ym) || ym < LLQA_PAY_FROM) return null;
  const x = llqaClassPay(t, ym, llqaMonthWalk(ym), (LLQAApp.ctx || {}).appSettings);
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { color: c.textSec, fontSize: 11, fontWeight: 700 } }, llqaYmName(ym) + " so far"),
      React.createElement("div", { key: "v", style: { color: c.text, fontSize: 15, fontWeight: 800, margin: "2px 0" } }, llqaRs(x.amount)),
      llqaSmall(llqaClassText(x), null, "t"),
      llqaSmall("Your pay is final once the office approves the month (fines and advances are taken then).", null, "n"),
    ],
    { key: "mycls" },
  );
};

/* Teachers → Performance: the month's scores, worked out from the CRM's own records */
const LLQAPerfTab = ({ teachers }) => {
  const ctx = LLQAApp.ctx || {};
  const today = todayPK();
  const cur = today.slice(0, 7), prev = llqaPrevYm(cur);
  const [ym, setYm] = useState(Number(today.slice(8, 10)) <= 7 ? prev : cur);
  const [q, setQ] = useState("");
  const R = llqaBonusRules(ctx.appSettings);
  const can = llqaCanScore();
  const list = (teachers || []).filter((t) => t && (!q || String(t.name || "").toLowerCase().includes(q.toLowerCase())));
  const rows = list.map((t) => ({ t, pf: llqaPerfFor(t, ym), was: llqaPerfFor(t, llqaPrevYm(ym)) })).sort((a, b) => (b.pf.rating == null ? -1 : b.pf.rating) - (a.pf.rating == null ? -1 : a.pf.rating));
  const rated = rows.filter((x) => x.pf.rating != null);
  const avg = rated.length ? rated.reduce((s, x) => s + x.pf.rating, 0) / rated.length : null;
  const bonusSum = rows.reduce((s, x) => s + (x.pf.bonus || 0), 0);
  const low = rated.filter((x) => x.pf.rating < 3.5);
  const waiting = rows.filter((x) => x.pf.why === "waiting for an admin to confirm");
  const months = [[cur, llqaYmName(cur) + " (so far)"], [prev, llqaYmName(prev)], [llqaPrevYm(prev), llqaYmName(llqaPrevYm(prev))]];
  const part = (pf, k) => {
    const v = pf.raw && pf.raw.parts ? pf.raw.parts[k] : null;
    return React.createElement("span", { style: { color: v == null ? c.textSec : v >= 90 ? c.success : v >= 75 ? c.warn : c.danger, fontWeight: 600 } }, llqaPct(v));
  };
  const trend = (x) => {
    if (x.pf.rating == null || x.was.rating == null) return null;
    const d = Math.round((x.pf.rating - x.was.rating) * 10) / 10;
    return d ? llqaSmall((d > 0 ? "▲ from " : "▼ from ") + x.was.rating.toFixed(1) + " in " + llqaYmName(llqaPrevYm(ym)).split(" ")[0], d > 0 ? c.success : c.danger, "tr") : null;
  };
  const modeText = R.perfMode === "off" ? "The performance bonus is off (Settings → HR & Attendance)." : R.perfMode === "confirm" ? "An admin confirms each score before its bonus is paid (Settings → HR & Attendance)." : "The performance bonus follows the score by itself (Settings → HR & Attendance).";
  return React.createElement(
    "div",
    { "data-llqa": "perf-tab" },
    llqaH("⭐ Performance — " + llqaYmName(ym), "Worked out by the CRM from attendance, being on time, classes logged, parents' feedback and quality control. " + modeText),
    React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 } }, llqaChips(months, ym, setYm), llqaSearch(q, setQ, "Search teacher...")),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Average score", avg == null ? "—" : avg.toFixed(1) + "★", rated.length + " of " + rows.length + " scored", avg == null ? null : llqaStarCol(avg), "avg"),
      llqaStat("Performance bonuses", llqaRs(bonusSum), llqaMany(rows.filter((x) => x.pf.bonus > 0).length, "teacher"), c.success, "bon"),
      llqaStat("Below 3.5", String(low.length), low.length ? low.slice(0, 2).map((x) => x.t.name).join(", ") + (low.length > 2 ? "…" : "") : "nobody", low.length ? c.danger : c.success, "low"),
      R.perfMode === "confirm" ? llqaStat("To confirm", String(waiting.length), "scores waiting for an admin", waiting.length ? c.warn : c.success, "wt") : null,
    ),
    !rows.length
      ? llqaEmptyState({ key: "perf-none", icon: "star", title: "No teachers", text: "Active teachers show here with their month's score." })
      : llqaTable(
          ["Teacher", "Score", "Attendance", "On time", "Classes logged", "Parents", "QC", "Performance bonus", ""],
          rows.map((x) => {
            const pf = x.pf, n = (pf.raw && pf.raw.n) || {};
            return React.createElement(
              "tr",
              { key: x.t.id },
              llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 700 } }, x.t.name), llqaSmall((x.t.code || "") + (pf.raw && !pf.raw.enough ? " · not enough days yet" : ""), null, "c")], "t"),
              llqaTd([llqaRatingCell(pf.rating), pf.own != null ? llqaSmall("set by " + ((pf.ov && pf.ov.by) || "an admin") + (pf.auto != null ? " (CRM: " + pf.auto.toFixed(1) + ")" : ""), c.accent, "o") : null, trend(x)], "s"),
              llqaTd([part(pf, "att"), llqaSmall(n.missed ? n.missed + " day" + (n.missed === 1 ? "" : "s") + " missed" : n.worked ? n.worked + " days" : "", null, "m")], "a"),
              llqaTd([part(pf, "ontime"), llqaSmall(n.lateDays ? n.lateDays + " late (" + n.lateMin + " min)" : "", null, "l")], "o"),
              llqaTd([part(pf, "logs"), llqaSmall(n.due ? n.logged + " of " + n.due : "", null, "g")], "g"),
              llqaTd([part(pf, "parents"), llqaSmall(n.pos + n.neg ? n.pos + " good · " + n.neg + " not" : "", null, "p")], "p"),
              llqaTd([part(pf, "qc"), llqaSmall(n.qcN ? n.qcN + " issue" + (n.qcN === 1 ? "" : "s") : "", null, "q")], "q"),
              llqaTd([React.createElement("div", { key: "b", style: { fontWeight: 700, color: pf.bonus ? c.success : c.textSec } }, pf.bonus ? llqaRs(pf.bonus) : "—"), pf.why ? llqaSmall(pf.why, pf.why.startsWith("waiting") ? c.warn : null, "w") : null], "b"),
              llqaTd(
                can
                  ? [
                      R.perfMode === "confirm" && pf.why === "waiting for an admin to confirm" ? llqaMini("✓ Confirm", () => { const e = llqaPerfSet(x.t.id, ym, { confirmed: true }); if (e) llqaToast({ kind: "info", text: e }); }, { key: "c", tone: "success" }) : null,
                      llqaMini("Edit", () => llqaOpen("perfEdit", { tid: x.t.id, ym }), { key: "e" }),
                    ]
                  : null,
                "x",
                { whiteSpace: "nowrap" },
              ),
            );
          }),
        ),
    React.createElement(
      "div",
      { style: { color: c.textSec, fontSize: 11, marginTop: 10, lineHeight: 1.6 } },
      "How the score is made: attendance " + LLQA_PERF_W.att + "%, on time " + LLQA_PERF_W.ontime + "%, classes logged " + LLQA_PERF_W.logs + "%, parents' feedback (the last 90 days) " + LLQA_PERF_W.parents + "%, quality control " + LLQA_PERF_W.qc + "% (each issue −25). A part with nothing to go on is left out. Score = 5 × the result; a teacher needs 5 office days or 10 classes in the month. The bonus: " + R.perf.map(([m, a]) => m.toFixed(1) + "+ → " + llqaRs(a)).join(", ") + ".",
    ),
  );
};
// an admin's own score / bonus for a month (or back to the CRM's), with the reason
const LLQAPerfEditWin = ({ tid, ym, onClose }) => {
  const ctx = LLQAApp.ctx || {};
  const t = (ctx.teachers || []).find((x) => x && String(x.id) === String(tid)) || { id: tid, name: "" };
  const pf = llqaPerfFor(t, ym);
  const ov = pf.ov || {};
  const [f, setF] = useState({ rating: ov.rating != null && ov.rating !== "" ? String(ov.rating) : "", bonus: ov.bonus === "none" ? "none" : ov.bonus != null && ov.bonus !== "" ? "amount" : "rule", amount: ov.bonus != null && ov.bonus !== "none" ? String(ov.bonus) : "", reason: ov.reason || "" });
  const [err, setErr] = useState("");
  const save = () => {
    const r = f.rating === "" ? "" : Number(f.rating);
    if (r !== "" && !(r >= 0 && r <= 5)) return setErr(llqaBad("A score is from 0 to 5.", ["Their score"]));
    if (f.bonus === "amount" && !(Number(f.amount) >= 0 && String(f.amount).trim() !== "")) return setErr(llqaBad("Enter the bonus amount.", ["Bonus amount"]));
    const patch = { rating: r === "" ? "" : Math.round(r * 10) / 10, bonus: f.bonus === "none" ? "none" : f.bonus === "amount" ? Math.round(Number(f.amount)) : "", confirmed: f.bonus !== "rule" || r !== "" ? true : !!ov.confirmed, reason: f.reason.trim() };
    const e = llqaPerfSet(tid, ym, patch);
    if (e) return setErr(llqaBad(e));
    onClose();
  };
  const reset = () => {
    const e = llqaPerfSet(tid, ym, null);
    if (e) return setErr(e);
    onClose();
  };
  return llqaShell(
    "Score and bonus — " + llqaYmName(ym),
    t.name + " · the CRM's score " + (pf.auto != null ? pf.auto.toFixed(1) + "★" : "— (not enough days yet)"),
    React.createElement(
      "div",
      null,
      React.createElement(Inp, { label: "Their score (0–5; empty = the CRM's)", value: f.rating, onChange: (v) => setF({ ...f, rating: v }), type: "number", placeholder: pf.auto != null ? pf.auto.toFixed(1) : "" }),
      React.createElement(Inp, {
        label: "Performance bonus",
        value: f.bonus,
        onChange: (v) => setF({ ...f, bonus: v || "rule" }),
        options: [
          { value: "rule", label: "As the score gives (" + llqaRs(llqaTierAmt(f.rating !== "" ? Number(f.rating) : pf.auto || 0, llqaBonusRules(ctx.appSettings).perf)) + ")" },
          { value: "amount", label: "An amount I set" },
          { value: "none", label: "Don't give it this month" },
        ],
      }),
      f.bonus === "amount" ? React.createElement(Inp, { label: "Bonus amount (Rs)", value: f.amount, onChange: (v) => setF({ ...f, amount: v }), type: "number" }) : null,
      React.createElement(Inp, { label: "Reason *", value: f.reason, onChange: (v) => setF({ ...f, reason: v }), placeholder: "e.g. extra classes during exams / repeated complaints" }),
      llqaSmall("Kept with who and when. A month whose pay is approved or paid keeps its numbers.", null, "k"),
      err ? llqaV77Box(err, c.danger) : null,
    ),
    [
      pf.ov ? llqaMini("Back to the CRM's", reset, { key: "r", big: true }) : null,
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini("Save", save, { key: "ok", big: true, solid: true, tone: "accent" }),
    ].filter(Boolean),
    { onClose, width: 480 },
  );
};

/* Teachers → Leave Mgmt: the year's paid leave for each teacher */
const LLQALeaveBalances = ({ teachers }) => {
  const y = todayPK().slice(0, 4);
  const [open, setOpen] = useState(false);
  const rows = (teachers || []).filter((t) => t && !llqaTeacherGone(t)).map((t) => ({ t, a: llqaLeaveLeft(t, y, "annual"), s: llqaLeaveLeft(t, y, "sick") }));
  const out = rows.filter((x) => x.a.left <= 0 || x.s.left <= 0);
  const cell = (b) => React.createElement("span", { style: { fontWeight: 700, color: b.left <= 0 ? c.danger : b.left <= 2 ? c.warn : c.success } }, b.left + " left", React.createElement("span", { style: { color: c.textSec, fontWeight: 400 } }, " · " + b.used + " used of " + b.alloc));
  return llqaCard(
    [
      React.createElement(
        "div",
        { key: "h", style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" } },
        React.createElement("div", null, React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Paid leave left — " + y), llqaSmall("From Settings → Leave Allocation (" + llqaLeaveAlloc({}, y, "annual") + " annual, " + llqaLeaveAlloc({}, y, "sick") + " sick a year; a teacher who joined this year gets the months left). Used: days marked paid leave and approved paid leave. It starts again each January." + (out.length ? " " + out.length + " teacher" + (out.length === 1 ? " has" : "s have") + " none left of one type." : ""), out.length ? c.warn : null, "s")),
        llqaMini(open ? "Hide" : "Show all (" + rows.length + ")", () => setOpen(!open), { key: "o" }),
      ),
      open
        ? llqaTable(
            ["Teacher", "Annual leave", "Sick leave"],
            rows.map((x) => React.createElement("tr", { key: x.t.id }, llqaTd(x.t.name, "n"), llqaTd(cell(x.a), "a"), llqaTd(cell(x.s), "s"))),
          )
        : null,
    ],
    { key: "lvbal" },
  );
};

/* Settings → HR & Attendance: per-class pay, bonuses, probation and lateness warnings */
const LLQAHrSettings = ({ settings, update }) => {
  const s = settings || {};
  const R = llqaBonusRules(s);
  const can = llqaUserCan((LLQAApp.ctx || {}).user, "Edit Settings");
  const row = (label, sub, ctl, k) =>
    React.createElement(
      "div",
      { key: k, style: { display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
      React.createElement("div", { style: { flex: "1 1 260px" } }, React.createElement("div", { style: { fontSize: 12, fontWeight: 600, color: c.text } }, label), sub ? llqaSmall(sub, null, "s") : null),
      ctl,
    );
  const inp = (v, on, label, w, step) => React.createElement(LLQANum, { type: "number", min: 0, step: step || 1, "aria-label": label, value: v == null ? "" : v, disabled: !can, onChange: (e) => on(e.target.value), style: { ...llqaSelectStyle, width: w || 90 } });
  // v93: the steps stay where they are while they are typed (put in order after every key, "20" went into two rows)
  const rowsOf = (k) => { const b = (s.bonusRules || {})[k]; return (Array.isArray(b) && b.length ? b : LLQA_BONUS_DEF[k]).map((x) => [x && x[0], x && x[1]]); };
  const setTier = (k, i, j, v) => {
    const next = rowsOf(k);
    next[i][j] = v === "" ? "" : Number(v);
    update("bonusRules", { ...(s.bonusRules || {}), [k]: next });
  };
  const setB = (patch) => update("bonusRules", { ...(s.bonusRules || {}), ...patch });
  const tierRow = (k, i, minLabel, unit, step) =>
    React.createElement(
      "span",
      { key: k + i, style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: c.text } },
      inp(rowsOf(k)[i][0], (v) => setTier(k, i, 0, v), minLabel + " " + (i + 1), 64, step),
      unit + " → Rs",
      inp(rowsOf(k)[i][1], (v) => setTier(k, i, 1, v), "Amount " + minLabel.toLowerCase() + " " + (i + 1), 90),
    );
  // (the words between: "4.0 or more → Rs", "2 years → Rs", "8 students → Rs")
  const tiers = (k, minLabel, unit, step) => React.createElement("div", { key: k, style: { display: "flex", gap: 14, flexWrap: "wrap" } }, rowsOf(k).map((_, i) => tierRow(k, i, minLabel, unit, step)));
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      SettingCard,
      { title: "Teachers paid by the class", icon: CreditCard },
      row(
        "A student didn't come",
        "The teacher logged the class with the student Absent: what they are paid for it. (Excused — told before — isn't paid; the make-up class is.)",
        llqaSel(String(s.noShowPay || "full"), (v) => (can ? update("noShowPay", v) : null), LLQA_NOSHOW, { key: "ns", title: "A student didn't come" }),
        "ns",
      ),
      row("Bonuses for teachers paid by the class", "Years with the academy, performance and students, as for monthly teachers.", llqaMini(R.perClass ? "On" : "Off", () => (can ? setB({ perClass: !R.perClass }) : null), { key: "pc", tone: R.perClass ? "success" : undefined, solid: R.perClass, title: "Bonuses for teachers paid by the class" }), "pc"),
    ),
    React.createElement(
      SettingCard,
      { title: "Bonuses", icon: Award },
      row(
        "Performance bonus",
        "From the month's score (Teachers → Performance). An admin can always set a teacher's own score or bonus for a month, or not give it.",
        llqaSel(R.perfMode, (v) => (can ? setB({ perfMode: v }) : null), [["auto", "Automatic"], ["confirm", "An admin confirms each score"], ["off", "Off"]], { key: "pm", title: "Performance bonus" }),
        "pm",
      ),
      row("Score → bonus", "The highest step reached is paid.", tiers("perf", "Score", "or more", 0.1), "pt"),
      row("Years with the academy → bonus", "Counted on the month's last day.", tiers("ten", "Years", "years", 1), "tt"),
      row("Students booked → bonus", "Students in the Timetable when the month closes.", tiers("stu", "Students", "students", 1), "st"),
      row("Back to the amounts before", "1 / 2 / 3 years: Rs 1,000 / 2,000 / 3,000 · score 4.0 / 4.2 / 4.5: Rs 1,000 / 2,000 / 3,000 · 8 / 12 students: Rs 1,000 / 2,000.", llqaMini("Reset amounts", () => (can ? update("bonusRules", { perfMode: R.perfMode, perClass: R.perClass }) : null), { key: "rs" }), "rs"),
    ),
    React.createElement(
      SettingCard,
      { title: "Probation and lateness warnings", icon: UserCheck },
      row("Probation for a new teacher", "Months from the join date while their status is \"new\" (0 = none). The office is told a week before it ends: confirm them, or give another month.", React.createElement("span", { key: "pb", style: { fontSize: 12, color: c.text } }, inp(llqaProbMonths(s), (v) => update("probationMonths", v === "" ? "" : Math.max(0, Math.floor(Number(v)))), "Probation months", 64), " months"), "pb"),
      row("Lateness warning after", "Late days in 14 days (after the free minutes; a late fine let off with a reason doesn't count). 0 = off. The teacher and their team lead are told; a second warning within 60 days is the final one.", React.createElement("span", { key: "lw", style: { fontSize: 12, color: c.text } }, inp(llqaWarnRules(s).n, (v) => update("lateWarnDays", v === "" ? "" : Math.max(0, Math.floor(Number(v)))), "Late days for a warning", 64), " late days"), "lw"),
    ),
  );
};

/* the CRM's own question window */
const LLQAConfirmWin = ({ text, onYes, yes, title, danger, onClose }) =>
  llqaShell(
    title || "Are you sure?",
    "",
    React.createElement("div", { style: { color: c.text, fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" } }, text),
    [
      llqaMini("Cancel", onClose, { key: "x", big: true }),
      llqaMini(yes || "Yes", () => {
        onClose();
        if (typeof onYes === "function") onYes();
      }, { key: "ok", big: true, solid: true, tone: danger ? "danger" : "accent" }),
    ],
    { onClose, width: 440 },
  );

// v100: a teacher's leave: paid or unpaid, its last day (back early, or longer), refused after all, or cancelled
const LLQALeaveEditWin = ({ id, how: how0, to: to0, onClose }) => {
  const ctx = LLQAApp.ctx || {};
  const l = (ctx.leaves || []).find((x) => x && String(x.id) === String(id)) || null;
  const [how, setHow] = useState(how0 || (l && l.status === "approved" && l.pay === "unpaid" ? "unpaid" : l && l.status === "rejected" ? "rejected" : "paid"));
  const [to, setTo] = useState(to0 || (l ? l.to || l.from : ""));
  const [err, setErr] = useState("");
  const close = [llqaMini("Close", onClose, { key: "x", big: true })];
  if (!l || l.status === "cancelled") return llqaShell("Leave", l ? "This leave is cancelled." : "That request isn't there any more.", null, close, { onClose, width: 480 });
  const ok = how === "paid" || how === "unpaid", end = l.to || l.from, last = ok ? to : "";
  // the days of it that are in the attendance already and will count as absent
  const lost = ((llqaAttView() || {})[String(l.teacherId)] || []).filter((h) => h && h.status === "On Leave" && String(h.leaveId || "") === String(l.id) && !llqaPayLock(String(l.teacherId), h.date) && (!ok || (llqaIsDay(last) && h.date > last))).map((h) => h.date).sort();
  const save = () => {
    const e = llqaLeaveChange(l.id, { how, to });
    if (e === "cancel") return;
    if (e) return setErr(llqaBad(e));
    onClose();
  };
  return llqaShell(
    "Leave of " + (l.teacherName || "a teacher"),
    (l.type || "Leave") + " · " + llqaRangeLabel(l.from, end) + (l.halfDay ? " (half day)" : "") + " · " + (l.status === "approved" ? "approved" + (l.pay ? ", " + l.pay : "") : l.status === "rejected" ? "not approved" : "waiting for approval"),
    React.createElement(
      "div",
      null,
      React.createElement(Inp, {
        label: "Decision", value: how, onChange: (v) => (setHow(v), setErr("")),
        options: [{ value: "paid", label: "Paid leave" }, { value: "unpaid", label: "Unpaid leave (the absent amount is cut)" }, { value: "rejected", label: "Not approved" }, { value: "cancelled", label: "Cancelled, not needed any more" }],
      }),
      ok ? React.createElement(Inp, { label: "Last day of the leave", type: "date", value: to, onChange: (v) => (setTo(v), setErr("")), hint: { ok: true, text: "Back early? Put the last day they were away. Their classes after it are theirs again." } }) : null,
      lost.length ? llqaV77Box(llqaMany(lost.length, "day") + " already in the attendance as this leave (" + lost.slice(0, 5).map(llqaDayMon).join(", ") + (lost.length > 5 ? "…" : "") + ") will count as absent, unpaid. If they did come, correct the day in Attendance → Calendar View.", c.warn) : null,
      err ? llqaV77Box(err, c.danger) : null,
    ),
    [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("Save", save, { key: "ok", big: true, solid: true, tone: "accent" })],
    { onClose, width: 480 },
  );
};

/* probation: confirm a teacher, or give another month */
const LLQAProbWin = ({ onClose }) => {
  const today = todayPK();
  const list = llqaProbDue(today);
  const [msg, setMsg] = useState("");
  const act = (t, how) => {
    const e = llqaProbDecide(t, how);
    setMsg(e || (how === "confirm" ? "✓ " + t.name + " is confirmed (active)." : "✓ " + t.name + "'s probation is a month longer."));
  };
  return llqaShell(
    "🎓 Probation",
    "New teachers whose probation is over or ends within a week (Settings → HR & Attendance: " + llqaMany(llqaProbMonths(), "month") + ").",
    React.createElement(
      "div",
      null,
      !list.length ? React.createElement("div", { style: { color: c.textSec, fontSize: 13 } }, "Nobody's probation is ending.") : null,
      list.map((x) =>
        React.createElement(
          "div",
          { key: x.t.id, style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, borderTop: "1px solid " + llqaAlpha(c.border, "88"), padding: "9px 0", flexWrap: "wrap" } },
          React.createElement("div", null, React.createElement("b", { style: { color: c.text, fontSize: 13 } }, x.t.name), llqaSmall("joined " + (llqaIsDay(x.t.joinDate) ? llqaDayMon(x.t.joinDate) : "—") + " · probation " + (x.end <= today ? "ended " : "ends ") + llqaDayMon(x.end) + (llqaPerfLatest(x.t) != null ? " · score " + llqaPerfLatest(x.t).toFixed(1) + "★" : ""), x.end <= today ? c.warn : null, "s")),
          React.createElement("span", { style: { display: "flex", gap: 6 } }, llqaMini("✓ Confirm", () => act(x.t, "confirm"), { key: "c", tone: "success" }), llqaMini("+1 month", () => act(x.t, "extend"), { key: "e" })),
        ),
      ),
      msg ? llqaSmall(msg, msg.startsWith("✓") ? c.success : c.danger, "m") : null,
    ),
    [llqaMini("Close", onClose, { key: "x", big: true, solid: true, tone: "accent" })],
    { onClose, width: 560 },
  );
};

/* Attendance → Patterns & Alerts: lateness warnings given (the last 90 days) */
const LLQAWarnCard = ({ teachers }) => {
  const today = todayPK();
  const from = llqaAddDays(today, -89);
  const W = llqaWarnRules();
  const can = llqaCanMarkAll((LLQAApp.ctx || {}).user);
  const list = [];
  (teachers || []).forEach((t) => llqaWarns(t).forEach((w) => w.date >= from && list.push({ t, w })));
  list.sort((a, b) => String(b.w.date).localeCompare(String(a.w.date)));
  const remove = (t, w) =>
    llqaConfirm("Take back the lateness warning of " + llqaDayMon(w.date) + " for " + t.name + "?", () => {
      const ctx = LLQAApp.ctx || {};
      if (typeof ctx.setTeachers === "function") ctx.setTeachers((prev) => (prev || []).map((x) => (x && String(x.id) === String(t.id) ? { ...x, warnings: llqaWarns(x).filter((y) => y.id !== w.id) } : x)));
    }, { yes: "Take it back", title: "Lateness warning" });
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Lateness warnings (the last 90 days)"),
      llqaSmall(W.n ? "Given by the CRM at " + W.n + " late days in 14 days; a second within 60 days is the final warning (Settings → HR & Attendance)." : "Off in Settings → HR & Attendance.", null, "s"),
      !list.length
        ? React.createElement("div", { key: "e", style: { color: c.textSec, fontSize: 12, padding: "8px 0" } }, "No warnings given.")
        : llqaTable(
            ["Teacher", "Given", "Late days", ""],
            list.map(({ t, w }) =>
              React.createElement(
                "tr",
                { key: t.id + w.id },
                llqaTd([React.createElement("div", { key: "n", style: { fontWeight: 600 } }, t.name), llqaSmall(t.teamLead || "", null, "l")], "n"),
                llqaTd([llqaPill(w.level === 2 ? "Final warning" : "Warning", w.level === 2 ? c.danger : c.warn, null, "p"), llqaSmall(llqaDayMon(w.date) + " · " + (w.by || "CRM"), null, "d")], "g"),
                llqaTd((w.days || []).map(llqaDayMon).join(", "), "d"),
                llqaTd(can ? llqaMini("Take back", () => remove(t, w), { key: "r" }) : null, "x"),
              ),
            ),
          ),
    ],
    { key: "warns" },
  );
};

/* the payslip: the classes taken (and, on the printed one, the extra classes) */
const llqaSlipClassLabel = (x) => {
  const parts = [x.n ? x.n + " × Rs " + Number(x.rate || 0).toLocaleString("en-US") : "", x.ns ? x.ns + " subject × Rs " + Number(x.rateS || 0).toLocaleString("en-US") : ""].filter(Boolean);
  const ns = x.nn + x.nsn;
  return "Classes taken (" + (parts.join(" + ") || "none") + (ns ? " · " + ns + " student" + (ns === 1 ? "" : "s") + " didn't come, " + (x.part === 1 ? "full rate" : x.part === 0.5 ? "half rate" : "not paid") : "") + ")";
};
const llqaSlipClassRows = (p) => (p && p.classes ? [[llqaSlipClassLabel(p.classes), "+Rs " + Math.round(Number(p.classes.amount) || 0).toLocaleString("en-US")]] : []);
const llqaSlipHtml = (p) => {
  const rows = [];
  const x = p && p.extraClasses;
  if (x && x.amount > 0) rows.push(["Extra classes (" + x.n + " × Rs " + Number(x.rate || 0).toLocaleString("en-US") + ")", "+Rs " + Number(x.amount).toLocaleString("en-US")]);
  if (x && x.amountS > 0) rows.push(["Subject extra classes (" + x.ns + " × Rs " + Number(x.rateS || 0).toLocaleString("en-US") + ")", "+Rs " + Number(x.amountS).toLocaleString("en-US")]);
  llqaSlipClassRows(p).forEach((r) => rows.push(r));
  return rows.map(([l, v]) => '<div class="row"><span class="row-label">' + l + '</span><span class="row-val earn-val">' + v + "</span></div>").join("");
};

Object.assign(LLQA_MODALS3, { leaveEdit: LLQALeaveEditWin, confirm: LLQAConfirmWin, probation: LLQAProbWin, perfEdit: LLQAPerfEditWin });


/* ============================================================
   v79 — the same thing twice is refused: a teacher's leave on days they already have leave, an open lead's number
   again, a holiday on days already in the calendar, a teacher's code changed to another teacher's.
   ============================================================ */
// a teacher's leave (waiting or approved) that shares a day with from..to
const llqaLeaveClash = (teacherId, from, to, skipId) =>
  (((LLQAApp.ctx || {}).leaves) || []).find(
    (l) => l && String(l.teacherId) === String(teacherId) && (l.status === "pending" || l.status === "approved") && String(l.id) !== String(skipId == null ? "" : skipId) && llqaIsDay(l.from) && l.from <= (to || from) && (l.to || l.from) >= from,
  ) || null;
// a leave request's own check: "" or what is wrong
const llqaLeaveCheck = (teacherId, name, f) => {
  if (!f.type) return llqaAt("Choose the leave type.", ["Type"]);
  if (!llqaIsDay(f.from)) return llqaAt("Choose the first day.", ["From"]);
  if (f.to && (!llqaIsDay(f.to) || f.to < f.from)) return llqaAt("The last day can't be before the first.", ["From", "To"]);
  const c = llqaLeaveClash(teacherId, f.from, f.to || f.from);
  return c ? (name || "This teacher") + " already has " + (c.type || "leave") + " " + llqaRangeLabel(c.from, c.to || c.from) + " (" + (c.status === "approved" ? "approved" : "waiting for approval") + "). Change that request, or pick other days." : "";
};
// an open lead (new or contacted) with the same WhatsApp number
const llqaLeadDupe = (f) => {
  const d = llqaPhone(f.phone, f.country);
  if (!d) return null;
  return llqaLeads().find((l) => l && l.id !== f.id && /^(new|contacted|trial)$/.test(llqaLeadStatus(l)) && llqaPhone(l.phone, l.country) === d) || null; // v100: a trial booked too
};
// a calendar entry of the same kind that shares a day with from..to
const llqaCalClash = (f, skipId) => llqaCalendar().find((d) => d && d.id !== skipId && (d.kind || "holiday") === (f.kind || "holiday") && llqaIsDay(d.from) && d.from <= (f.to || f.from) && (d.to || d.from) >= f.from) || null;
const llqaCalClashText = (d) => llqaAt("Those days are already in the calendar: " + (d.name || "a holiday") + " (" + llqaRangeLabel(d.from, d.to || d.from) + "). Change that one, or pick other days.", ["First day", "Last day"]);


/* ============================================================
   v80 — Training & Dev end to end: people are teachers (by id), a session has its hours and its clashes, the day
   moves it on by itself, a pass mark, required training with renewals, onboarding for new teachers (probation waits
   for it), reminders, certificates, My training. Parents Portal: every child of a family, the coming classes in the
   family's own time, messages that reach the office and the child's teacher, "I've paid", receipts, monthly reports,
   a monthly rating.
   ============================================================ */

/* ---------- Training & Dev: settings and people ---------- */
const LLQA_TRAIN_DEF = { passMark: 70, onboardBlock: true, rules: [{ id: "onb", category: "Onboarding", who: "new", every: 0 }] };
const LLQA_TRAIN_WHO = { new: "New teachers (on probation)", all: "All teachers", quran: "Quran teachers", subject: "Subject teachers" };
const llqaTrainSet = (set) => {
  const s = ((set || (LLQAApp.ctx || {}).appSettings || {}).training) || {};
  const pm = Number(s.passMark);
  return {
    passMark: s.passMark === "" || s.passMark == null || !(pm >= 0) ? LLQA_TRAIN_DEF.passMark : Math.min(100, pm),
    onboardBlock: s.onboardBlock == null ? LLQA_TRAIN_DEF.onboardBlock : !!s.onboardBlock,
    rules: Array.isArray(s.rules) ? s.rules.filter((r) => r && r.category) : LLQA_TRAIN_DEF.rules,
  };
};
// who changes training: an admin, a team lead given the page, a role given "Manage Training"
const llqaCanTrain = (u) => {
  const x = u || (LLQAApp.ctx || {}).user;
  return !!x && (x.role === "superadmin" || x.role === "teamlead" || llqaUserCan(x, "Manage Training"));
};
const llqaTrainProgs = () => (((LLQAApp.ctx || {}).trainingPrograms) || []).filter((p) => p && p.id != null);
const llqaTrainLive = (p) => !!p && p.status !== "Cancelled";
const llqaTrainOpen = (a) => !!a && (!a.status || a.status === "Enrolled");
const llqaTrainActive = (t) => !!t && !llqaTeacherGone(t) && t.status !== "quit";
const llqaLow = (v) => String(v == null ? "" : v).trim().toLowerCase();
// a person on a program is this teacher (by id; by name only for an old record without one)
const llqaAttIs = (a, t) => !!a && !!t && (a.teacherId != null && a.teacherId !== "" ? String(a.teacherId) === String(t.id) : llqaLow(a.name) === llqaLow(t.name));
const llqaAttT = (a) => (a && a.teacherId != null && a.teacherId !== "" ? (((LLQAApp.ctx || {}).teachers) || []).find((t) => t && String(t.id) === String(a.teacherId)) || null : null);
const llqaAttName = (a) => {
  const t = llqaAttT(a);
  return (t && t.name) || (a && a.name) || "—";
};
const llqaTrainOf = (t) => {
  const out = [];
  llqaTrainProgs().forEach((p) => (p.attendees || []).forEach((a) => llqaAttIs(a, t) && out.push({ p, a })));
  return out.sort((x, y) => String(x.p.date || "").localeCompare(String(y.p.date || "")));
};
// the last training of that category this teacher completed
const llqaTrainDone = (t, cat) => llqaTrainOf(t).filter((x) => llqaTrainLive(x.p) && x.a.status === "Completed" && (!cat || x.p.category === cat)).pop() || null;
const llqaRuleFor = (r, t) => {
  if (!llqaTrainActive(t)) return false;
  if (r.who === "new") return t.status === "new";
  if (r.who === "quran") return !t.department || t.department === "Quran" || t.department === "Both";
  if (r.who === "subject") return t.department === "Subject" || t.department === "Both";
  return true;
};
// each required training for this teacher: done (until when), due within 30 days, overdue, or never done
const llqaTrainReq = (t, today) => {
  const d = today || todayPK();
  return llqaTrainSet()
    .rules.filter((r) => llqaRuleFor(r, t))
    .map((r) => {
      const last = llqaTrainDone(t, r.category);
      const every = Math.max(0, Math.floor(Number(r.every) || 0));
      const ld = last ? String(last.p.date || "") : "";
      const until = last && every && llqaIsDay(ld) ? llqaMonthsOn(ld, every) : "";
      const state = !last ? "missing" : !every ? "ok" : until < d ? "overdue" : until <= llqaAddDays(d, 30) ? "due" : "ok";
      return { rule: r, last, until, state };
    });
};
const llqaHmMin = (s) => {
  const m = String(s || "").match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const llqaHmText = (s) => {
  const v = llqaHmMin(s);
  return v == null ? "" : LLQABooking.fmt12(String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0"));
};
const llqaTrainHours = (p) => {
  const a = llqaHmMin(p && p.start), b = llqaHmMin(p && p.end);
  return a != null && b != null && b > a ? Math.round(((b - a) / 60) * 4) / 4 : null;
};
const llqaTrainWhenText = (p) =>
  (llqaIsDay(p.date) ? llqaDateLabel(p.date) : "No date") + (p.start ? " · " + llqaHmText(p.start) + (p.end ? "–" + llqaHmText(p.end) : "") + " PKT" : "");
// the next session of that category (strict: not started yet)
const llqaTrainNext = (cat, today, strict) => {
  const d = today || todayPK();
  return (
    llqaTrainProgs()
      .filter((p) => p.category === cat && llqaTrainLive(p) && (p.status === "Scheduled" || !p.status || (!strict && p.status === "In Progress")) && llqaIsDay(p.date) && (strict ? p.date > d || (p.date === d && (!p.start || llqaHmMin(p.start) > llqaNowPkMin())) : p.date >= d))
      .sort((a, b) => String(a.date + (a.start || "")).localeCompare(String(b.date + (b.start || ""))))[0] || null
  );
};
/* onboarding: the rule for new teachers; probation waits for it (Settings → Training) */
const llqaOnbCat = () => {
  const r = llqaTrainSet().rules.find((x) => x.who === "new");
  return r ? r.category : "";
};
const llqaNeedsOnb = (t) => {
  const cat = llqaOnbCat();
  return !!cat && !!t && t.status === "new" && llqaTrainActive(t) && !llqaTrainDone(t, cat);
};
// can this teacher's probation be confirmed? "" or why not
const llqaOnbBlock = (t) => {
  if (!llqaTrainSet().onboardBlock || !llqaNeedsOnb(t)) return "";
  const cat = llqaOnbCat();
  const nx = llqaTrainNext(cat);
  const on = nx && (nx.attendees || []).some((a) => llqaAttIs(a, t));
  return (
    t.name + " hasn't completed " + cat + " yet" +
    (nx ? " (" + (on ? "booked on" : "next session") + " " + llqaTrainWhenText(nx) + ")" : " and no " + cat + " session is scheduled") +
    ". Probation is confirmed once it's marked Completed in Training & Dev; until then it can only be extended."
  );
};
/* scores, certificates */
const llqaScoreStatus = (a, v) => {
  if (v === "" || v == null || isNaN(Number(v)) || (a && a.status === "Absent")) return a ? a.status : "Enrolled";
  return Number(v) >= llqaTrainSet().passMark ? "Completed" : "Failed";
};
const llqaCertMax = (yr, list) => {
  let m = 0;
  (list || llqaTrainProgs()).forEach((p) =>
    ((p && p.attendees) || []).forEach((a) => {
      const r = String((a && a.certNo) || "").match(/^LLQA-TC-(\d{4})-(\d+)$/);
      if (r && r[1] === yr) m = Math.max(m, Number(r[2]));
    }),
  );
  return m;
};
// a certificate number for each person who completed it (once)
const llqaCertAssign = (p, others) => {
  const yr = String((llqaIsDay(p.date) ? p.date : todayPK())).slice(0, 4);
  let n = Math.max(llqaCertMax(yr, others), llqaCertMax(yr, [p]));
  return (p.attendees || []).map((a) => (a && a.status === "Completed" && !a.certNo ? { ...a, certNo: "LLQA-TC-" + yr + "-" + String(++n).padStart(4, "0") } : a));
};
/* the program form: what is wrong, and what is saved */
const llqaTrainCheck = (f) => {
  if (!String(f.topic || "").trim()) return llqaAt("Write the training topic.", ["Topic"]);
  if (f.date && !llqaIsDay(f.date)) return llqaAt("Check the date.", ["Date"]);
  if ((f.start && llqaHmMin(f.start) == null) || (f.end && llqaHmMin(f.end) == null)) return llqaAt("Check the times.", ["Starts (PKT)", "Ends (PKT)"]);
  if (f.start && f.end && llqaHmMin(f.end) <= llqaHmMin(f.start)) return llqaAt("The session can't end before it starts.", ["Starts (PKT)", "Ends (PKT)"]);
  if (f.end && !f.start) return llqaAt("Add the time it starts.", ["Starts (PKT)"]);
  return "";
};
const llqaTrainPrep = (f, old) => {
  const ctx = LLQAApp.ctx || {};
  const today = todayPK();
  const tl = (ctx.teachers || []).filter((t) => t && llqaTrainActive(t));
  const hrs = llqaTrainHours(f);
  // a typed name that is a teacher is linked to them
  let att = (f.attendees || []).map((a) => {
    if (!a || (a.teacherId != null && a.teacherId !== "")) return a;
    const t = tl.find((x) => llqaLow(x.name) === llqaLow(a.name));
    return t ? { ...a, teacherId: t.id, name: t.name } : a;
  });
  // a teacher the CRM added (onboarding) and an admin took off isn't added again
  const kept = new Set(att.filter((a) => a && a.teacherId != null).map((a) => String(a.teacherId)));
  const off = new Set((f.autoOff || []).map(String));
  ((old && old.attendees) || []).forEach((a) => a && a.auto && a.teacherId != null && !kept.has(String(a.teacherId)) && off.add(String(a.teacherId)));
  att.forEach((a) => a && a.teacherId != null && off.delete(String(a.teacherId)));
  let rec = { ...f, attendees: att, duration: hrs != null ? hrs : Number(f.duration || 0), autoOff: [...off] };
  if (!off.size) delete rec.autoOff;
  // everyone marked after its day → Completed
  if (rec.status !== "Cancelled" && att.length && att.every((a) => !llqaTrainOpen(a)) && llqaIsDay(rec.date) && rec.date <= today && rec.status !== "Completed")
    rec = { ...rec, status: "Completed", completedAt: new Date().toISOString() };
  const others = llqaTrainProgs().filter((p) => String(p.id) !== String(rec.id));
  rec.attendees = llqaCertAssign(rec, others);
  return rec;
};
/* the classes the attendees (and a trainer who teaches here) have during the session */
const llqaTrainClash = (p) => {
  const ctx = LLQAApp.ctx || {};
  const a = llqaHmMin(p.start), b = llqaHmMin(p.end);
  if (!llqaIsDay(p.date) || a == null) return [];
  const end = b != null && b > a ? b : a + 60;
  const ids = new Set((p.attendees || []).filter((x) => x && x.teacherId != null && x.teacherId !== "").map((x) => String(x.teacherId)));
  const tr = (ctx.teachers || []).find((t) => t && p.trainer && llqaLow(t.name) === llqaLow(p.trainer));
  if (tr) ids.add(String(tr.id));
  if (!ids.size) return [];
  const by = new Map();
  llqaClassesOn(p.date, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((it) => {
    if (!it.stu || it.holiday || it.off || it.onLeave || it.quit) return;
    const who = it.covered && it.cover && it.cover.coverId != null ? String(it.cover.coverId) : String(it.teacherId);
    if (!ids.has(who) || !(it.min < end && it.min + 30 > a)) return;
    if (!by.has(who)) by.set(who, []);
    by.get(who).push(it);
  });
  return [...by.entries()].map(([tid, list]) => ({ t: (ctx.teachers || []).find((x) => String(x.id) === tid) || { id: tid, name: list[0].teacher }, list, trainer: !!tr && String(tr.id) === tid }));
};
/* the clock (someone who manages training): a session on its day is In Progress; one whose people are all marked is
   Completed; a new teacher who needs onboarding joins the next onboarding session (unless an admin took them off) */
const llqaTrainRun = () => {
  const ctx = LLQAApp.ctx || {};
  if (typeof ctx.setTrainingPrograms !== "function" || !llqaCanTrain(ctx.user) || !llqaReadyFor(["trainingPrograms", "teachers"])) return false;
  const today = todayPK();
  const nowMin = llqaNowPkMin();
  const changes = new Map();
  const get = (p) => changes.get(String(p.id)) || p;
  const put = (p) => changes.set(String(p.id), p);
  let finished = false;
  llqaTrainProgs().forEach((p) => {
    if (!llqaTrainLive(p) || !llqaIsDay(p.date)) return;
    if ((p.status === "Scheduled" || !p.status) && (p.date < today || (p.date === today && (!p.start || nowMin >= llqaHmMin(p.start)))))
      put({ ...get(p), status: "In Progress", autoAt: new Date().toISOString() });
    const q = get(p);
    if (!finished && q.status === "In Progress" && (q.attendees || []).length && (q.attendees || []).every((a) => !llqaTrainOpen(a)) && q.date <= today) {
      finished = true; // one at a time, so certificate numbers never meet
      put({ ...q, status: "Completed", completedAt: new Date().toISOString(), attendees: llqaCertAssign(q, llqaTrainProgs().filter((x) => String(x.id) !== String(q.id))) });
    }
  });
  const cat = llqaOnbCat();
  if (cat)
    (ctx.teachers || []).forEach((t) => {
      if (!llqaNeedsOnb(t)) return;
      const on = llqaTrainProgs().some((p) => {
        const q = get(p);
        return q.category === cat && llqaTrainLive(q) && q.status !== "Completed" && (q.attendees || []).some((a) => llqaAttIs(a, t) && llqaTrainOpen(a));
      });
      if (on) return;
      const nx = llqaTrainNext(cat, today, true);
      if (!nx) return;
      const q = get(nx);
      if ((q.autoOff || []).map(String).includes(String(t.id))) return;
      put({ ...q, attendees: [...(q.attendees || []), { name: t.name, teacherId: t.id, status: "Enrolled", score: "", auto: "onboarding", addedAt: new Date().toISOString() }] });
    });
  if (!changes.size) return false;
  ctx.setTrainingPrograms((prev) => (prev || []).map((p) => (p && changes.has(String(p.id)) ? changes.get(String(p.id)) : p)));
  return true;
};
/* what the office should do (once a day): mark who attended, sessions today/tomorrow, onboarding with no session,
   required training due */
const llqaTrainTodo = (today) => {
  const d = today || todayPK();
  const ctx = LLQAApp.ctx || {};
  const progs = llqaTrainProgs().filter((p) => llqaTrainLive(p) && p.status !== "Completed" && llqaIsDay(p.date));
  const ended = progs.filter((p) => p.date < d && (!(p.attendees || []).length || (p.attendees || []).some(llqaTrainOpen)));
  const soon = progs.filter((p) => p.date === d || p.date === llqaAddDays(d, 1)).sort((a, b) => String(a.date + (a.start || "")).localeCompare(String(b.date + (b.start || ""))));
  const cat = llqaOnbCat();
  const onb = (ctx.teachers || []).filter((t) => llqaNeedsOnb(t));
  const onbNone = cat && onb.length && !llqaTrainNext(cat, d, true) ? onb : [];
  const due = [];
  (ctx.teachers || []).forEach((t) => llqaTrainReq(t, d).forEach((x) => x.rule.who !== "new" && x.state !== "ok" && due.push({ t, ...x })));
  return { ended, soon, onb, onbNone, due, cat };
};
const llqaPeople = (n) => n + (n === 1 ? " person" : " people");
const llqaTrainTodoParts = (x, today) => {
  const d = today || todayPK();
  const parts = [];
  if (x.ended.length) parts.push("mark who attended: " + x.ended.slice(0, 2).map((p) => (p.topic || "a session") + " (" + llqaDayMon(p.date) + ")").join(", ") + (x.ended.length > 2 ? " +" + (x.ended.length - 2) : ""));
  if (x.soon.length) parts.push(x.soon.slice(0, 2).map((p) => (p.date === d ? "today" : "tomorrow") + ": " + (p.topic || "a session") + (p.start ? " " + llqaHmText(p.start) : "") + " (" + llqaPeople((p.attendees || []).filter(llqaTrainOpen).length) + ")").join(", "));
  if (x.onbNone.length) parts.push(x.onbNone.length + " new teacher" + (x.onbNone.length === 1 ? " needs" : "s need") + " " + x.cat + " — no session is scheduled");
  if (x.due.length) {
    const by = {};
    x.due.forEach((y) => (by[y.rule.category] = (by[y.rule.category] || 0) + 1));
    parts.push(Object.entries(by).map(([k, n]) => k + ": " + n + " due").join(", "));
  }
  return parts;
};
const llqaTrainToast = (x, today) => {
  const parts = llqaTrainTodoParts(x, today);
  if (!parts.length) return null;
  const acts = [{ label: "Open Training & Dev", run: () => llqaGo("training") }];
  const p = x.soon.find((y) => llqaTrainRemindItems(y).length);
  if (p) acts.push({ label: "Remind the people on it", run: () => llqaOpen("queue", { title: "Training reminder — " + (p.topic || ""), items: llqaTrainRemindItems(p) }) });
  return { kind: "info", key: "training", text: "🎓 Training — " + parts.join(" · ") + ".", actions: acts };
};
// WhatsApp reminders to the people still enrolled (a tap each)
const llqaTrainRemindItems = (p) =>
  (p.attendees || [])
    .filter(llqaTrainOpen)
    .map((a) => {
      const t = llqaAttT(a);
      return t && t.phone
        ? { student: { name: t.name, parent: t.name, phone: t.phone, country: "Pakistan" }, template: "trainingReminder", extra: { name: t.name, topic: p.topic || "", when: llqaTrainWhenText(p), place: p.place || "the academy" } }
        : null;
    })
    .filter(Boolean);
/* a teacher's own: training today or tomorrow */
const llqaMeT = (u) => (((LLQAApp.ctx || {}).teachers) || []).find((t) => t && String(t.id) === llqaTeacherIdOf(u)) || null;
const llqaMyTrainSoon = (u, today) => {
  const t = llqaMeT(u);
  const d = today || todayPK();
  if (!t) return [];
  return llqaTrainOf(t).filter((x) => llqaTrainLive(x.p) && x.p.status !== "Completed" && llqaTrainOpen(x.a) && (x.p.date === d || x.p.date === llqaAddDays(d, 1)));
};
const llqaTrainNotice = (u, day) => {
  if (!u || u.role === "parent") return null;
  if (u.role === "teacher") {
    const list = llqaMyTrainSoon(u, day);
    if (!list.length) return null;
    const x = list[0];
    return {
      sig: "t:" + day + ":" + list.map((y) => y.p.id).join(","),
      toast: { kind: "info", key: "mytrain", text: "🎓 Training " + (x.p.date === day ? "today" : "tomorrow") + ": " + (x.p.topic || "a session") + (x.p.start ? " at " + llqaHmText(x.p.start) + " PKT" : "") + (x.p.place ? " · " + x.p.place : "") + (list.length > 1 ? " (+" + (list.length - 1) + " more)" : ""), actions: [{ label: "My training", run: () => llqaOpen("myTrain", {}) }] },
    };
  }
  if (!llqaCanOpen("training") || !llqaCanTrain(u) || !llqaReadyFor(["trainingPrograms"])) return null;
  const toast = llqaTrainToast(llqaTrainTodo(day), day);
  return toast ? { sig: "o:" + day, toast } : null;
};
/* printing (certificates, receipts, reports) */
// v97: with the academy's details at the foot; own = the office's own report, without them
const llqaPrintDoc = (title, body, own) => {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.write(
    "<!DOCTYPE html><html><head><meta charset='utf-8'><title>" + escHTML(title) + "</title><style>body{font-family:Arial,Helvetica,sans-serif;color:#111;padding:32px;max-width:760px;margin:auto}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px}table{border-collapse:collapse;width:100%;margin-top:10px}td,th{padding:7px 9px;border-bottom:1px solid #ddd;font-size:13px;text-align:left;vertical-align:top}th{color:#555;font-weight:600}.muted{color:#666;font-size:12px}.cert{border:6px double #926f18;padding:40px;text-align:center}.cert h1{font-size:30px;color:#926f18;margin:10px 0}.cert .name{font-size:26px;font-weight:700;margin:18px 0 6px}</style></head><body>" +
      body +
      (own ? "" : llqaAcadFoot()) +
      "</body></html>",
  );
  w.document.close();
  try {
    w.focus();
    if (w.print) w.print();
  } catch (e) {}
  return true;
};
const llqaCertPrint = (p, a) =>
  llqaPrintDoc(
    a.certNo || "Certificate",
    "<div class='cert'>" + llqaAcadLogo(true) + "<div class='muted'>" + escHTML(llqaAcademy()) + "</div><h1>Certificate of Completion</h1><div>This is to certify that</div><div class='name'>" + escHTML(llqaAttName(a)) + "</div><div>has completed</div><h2>" + escHTML(p.topic || "") + "</h2><div class='muted'>" +
      escHTML([p.category, llqaIsDay(p.date) ? llqaDateLabel(p.date) : "", Number(p.duration) ? llqaMany(p.duration, "hour") : "", a.score !== "" && a.score != null ? "score " + a.score + "%" : "", p.trainer ? "trainer " + p.trainer : ""].filter(Boolean).join(" · ")) +
      "</div><p class='muted' style='margin-top:30px'>Certificate " + escHTML(a.certNo || "") + "</p></div>",
  );

/* ---------- Parents Portal ---------- */
const LLQA_MSG_FROM = "2026-11-17"; // messages from before v80 count as read
// every child of the signed-in family (the ones still with the academy first)
const llqaFamKids = (all, u) => {
  const pid = String((u && u.parentId) || "").toUpperCase();
  if (!pid) return [];
  const mine = (all || []).filter((s) => s && String(s.parentId || "").toUpperCase() === pid);
  const live = mine.filter((s) => s.status !== "quit");
  return (live.length ? live : mine).slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
};
const llqaFamKidPick = (kids) => {
  try {
    const v = sessionStorage.getItem("llqaKid");
    if (v && kids.some((k) => String(k.id) === v)) return v;
  } catch (e) {}
  return kids[0] ? String(kids[0].id) : "";
};
const llqaFamKidKeep = (id) => {
  try {
    sessionStorage.setItem("llqaKid", String(id));
  } catch (e) {}
};
// the child's teachers (a subject student can have one per class)
const llqaStuTNames = (s) => {
  const out = new Set();
  if (!s) return out;
  if (s.teacher) out.add(llqaLow(s.teacher));
  (Array.isArray(s.schedule) ? s.schedule : []).forEach((r) => r && r.teacher && out.add(llqaLow(r.teacher)));
  return out;
};
const llqaTeachesStu = (t, s) => !!t && llqaStuTNames(s).has(llqaLow(t.name));
/* messages: a thread per child between the family, the office and the child's teacher */
const llqaNotesOf = (sid) => (((LLQAApp.ctx || {}).parentNotes) || []).filter((n) => n && String(n.studentId) === String(sid)).sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
const llqaMsgRole = (u) => (!u ? "" : u.role === "parent" ? "parent" : u.role === "teacher" ? "teacher" : "office");
const llqaMsgUnread = (n, role) =>
  !!n &&
  String(n.createdAt || "") >= LLQA_MSG_FROM &&
  (role === "parent" ? n.authorRole !== "parent" && !n.seenParent : role === "office" ? n.authorRole === "parent" && !n.seenOffice : role === "teacher" ? n.authorRole === "parent" && !n.seenTeacher : false);
const llqaMsgUnreadOf = (sid, role) => llqaNotesOf(sid).filter((n) => llqaMsgUnread(n, role)).length;
const llqaMsgSeen = (sid, role) => {
  const ctx = LLQAApp.ctx || {};
  if (typeof ctx.setParentNotes !== "function" || !role) return;
  const k = role === "parent" ? "seenParent" : role === "office" ? "seenOffice" : "seenTeacher";
  const ids = new Set(llqaNotesOf(sid).filter((n) => llqaMsgUnread(n, role)).map((n) => String(n.id)));
  if (!ids.size) return;
  const at = new Date().toISOString();
  ctx.setParentNotes((prev) => (prev || []).map((n) => (n && ids.has(String(n.id)) ? { ...n, [k]: at } : n)));
};
const llqaMsgAuthor = (n) => (n.authorRole === "parent" ? n.author || "Parent" : n.authorRole === "teacher" ? (n.author || "Teacher") + " (teacher)" : (n.author && n.author !== "Admin" ? n.author + " — " : "") + llqaAcademy());
const llqaMsgPost = (s, text, u) => {
  const ctx = LLQAApp.ctx || {};
  const body = String(text || "").trim();
  if (typeof ctx.setParentNotes !== "function" || !s || !body) return null;
  const role = llqaMsgRole(u);
  const t = role === "teacher" ? llqaMeT(u) : null;
  if (role === "teacher" && !llqaTeachesStu(t, s)) return null;
  const at = new Date().toISOString();
  const rec = {
    id: llqaNewNum(),
    studentId: s.id,
    teacherName: s.teacher,
    author: role === "parent" ? (u && u.name) || "Parent" : role === "teacher" ? (t && t.name) || (u && u.name) || "Teacher" : (u && u.name) || "Admin",
    authorRole: role === "office" ? "admin" : role,
    text: body,
    createdAt: at,
  };
  if (role === "parent") rec.seenParent = at;
  else if (role === "teacher") {
    rec.seenTeacher = at;
    rec.teacherId = t ? t.id : null;
  } else rec.seenOffice = at;
  ctx.setParentNotes((prev) => [rec, ...(prev || [])]);
  return rec;
};
// the threads this viewer sees (the office: every family; a teacher: their students), unread first
const llqaMsgInbox = (u) => {
  const ctx = LLQAApp.ctx || {};
  const role = llqaMsgRole(u);
  const me = role === "teacher" ? llqaMeT(u) : null;
  const by = new Map();
  (ctx.parentNotes || []).forEach((n) => {
    if (!n || n.studentId == null) return;
    const k = String(n.studentId);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(n);
  });
  const out = [];
  by.forEach((list, sid) => {
    const s = llqaFindStudent(sid);
    if (!s || (role === "teacher" && !llqaTeachesStu(me, s))) return;
    const last = list.slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
    out.push({ s, unread: list.filter((n) => llqaMsgUnread(n, role)).length, last, n: list.length });
  });
  return out.sort((a, b) => (b.unread > 0 ? 1 : 0) - (a.unread > 0 ? 1 : 0) || String(b.last.createdAt || "").localeCompare(String(a.last.createdAt || "")));
};
const llqaMsgNotice = (u) => {
  const role = llqaMsgRole(u);
  if (!role || role === "parent" || !llqaReadyFor(["parentNotes"])) return null;
  if (role === "office" && !(llqaCanOpen("parent") || llqaCanOpen("sales"))) return null;
  const list = llqaMsgInbox(u).filter((x) => x.unread);
  if (!list.length) return null;
  const n = list.reduce((a, x) => a + x.unread, 0);
  const prev = (x) => {
    const p = llqaNotesOf(x.s.id).filter((y) => llqaMsgUnread(y, role)).pop();
    const t = p ? String(p.text || "").replace(/\s+/g, " ") : "";
    return x.s.name + (t ? ": “" + (t.length > 60 ? t.slice(0, 57) + "…" : t) + "”" : "");
  };
  return {
    sig: list.map((x) => x.s.id + ":" + x.unread).join(","),
    toast: { kind: "info", key: "parentmsg", text: "💬 " + n + " new message" + (n === 1 ? "" : "s") + " from " + (list.length === 1 ? "a parent" : list.length + " families") + " — " + list.slice(0, 2).map(prev).join(" · ") + (list.length > 2 ? " +" + (list.length - 2) : ""), actions: [{ label: "Open messages", run: () => llqaOpen("famMsgs", { studentId: list[0].s.id }) }] },
  };
};
/* the coming classes in the family's own time (the next week), with holidays, cover teachers, make-ups, leave */
const llqaFamUpcoming = (s, days) => {
  const ctx = LLQAApp.ctx || {};
  if (!s) return [];
  const today = todayPK();
  const now = Date.now();
  const out = [];
  for (let i = -1; i <= (days || 7); i++) {
    const d = llqaAddDays(today, i);
    llqaClassesOn(d, ctx.teachers, ctx.students, ctx.dailyProgress).forEach((it) => {
      if (!it.stu || String(it.stu.id) !== String(s.id)) return;
      const at = Date.parse(d + "T00:00:00+05:00") + it.min * 60000;
      if (at + 40 * 60000 < now) return; // over
      out.push({ ...it, date: d, at, famDate: llqaFamDate(d, it.rowDay) });
    });
  }
  return out.sort((a, b) => a.at - b.at);
};
const llqaFamClassText = (it) => {
  if (it.entry) {
    const a = llqaLow(it.entry.attended);
    return [a === "absent" ? "Marked absent" : a === "excused" ? "Excused" : "✓ Attended", c.success];
  }
  if (it.holiday && (it.holiday.kind || "holiday") === "holiday") return ["🗓 " + (it.holiday.name || "Holiday") + " — no class", c.textSec];
  if (it.onLeave) return ["On leave — no class", c.textSec];
  if (it.off) return ["No class — the teacher is on leave", c.warn];
  if (it.left && !it.covered) return ["The academy will confirm the teacher", c.warn];
  if (it.tLeave && it.covered) return ["With " + (it.by || "another teacher") + " (substitute)", c.accent];
  if (it.tLeave && !it.kept) return ["Teacher on leave — the academy will confirm", c.warn];
  if (String(it.key || "").startsWith("mk|")) return ["Make-up class", c.accent];
  return ["", c.textSec];
};
// the teacher who takes it (a substitute's own link)
const llqaFamJoin = (it) => {
  const ctx = LLQAApp.ctx || {};
  const id = it.covered && it.cover && it.cover.coverId != null ? it.cover.coverId : it.teacherId;
  const t = (ctx.teachers || []).find((x) => x && String(x.id) === String(id));
  const z = t && String(t.zoom || "").trim();
  return z && /^https?:\/\//i.test(z) ? z : "";
};
/* fees: receipts, "I've paid", how to pay */
const llqaFamPays = (s) =>
  (((LLQAApp.ctx || {}).arPayments) || [])
    .filter((p) => p && s && String(p.studentId) === String(s.id) && p.type !== "other" && !p.removed && !p.deleted)
    .sort((a, b) => String(b.paidDate || "").localeCompare(String(a.paidDate || "")));
const llqaFamPayReqs = (s) => (((LLQAApp.ctx || {}).parentRequests) || []).filter((r) => r && s && r.type === "payment" && String(r.studentId) === String(s.id)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
const llqaFamPayInfo = () => String((((LLQAApp.ctx || {}).appSettings) || {}).familyPayInfo || "").trim();
const llqaFamPaidCheck = (s, f) => {
  const miss = llqaNeed([[!(Number(f.amount) > 0), "Amount paid", "Enter the amount you paid."], [!llqaIsDay(f.paidDate), "Day you paid", "Choose the day you paid."]]);
  if (miss) return miss;
  if (f.paidDate > llqaFamToday(s) && f.paidDate > todayPK()) return llqaAt("The day you paid can't be in the future.", ["Day you paid"]); // v99: in Sydney it is tomorrow already
  const dup = llqaFamPayReqs(s).find((r) => r.status === "pending" && Number(r.amount) === Number(f.amount) && r.paidDate === f.paidDate);
  if (dup) return llqaAt("You already told us about this payment (" + llqaDateLabel(f.paidDate) + "). The academy will confirm it.", ["Amount paid"]);
  return "";
};
const llqaReceiptPrint = (s, p) =>
  llqaPrintDoc(
    p.receiptNo || "Receipt",
    llqaAcadLogo() + "<h1>" + escHTML(llqaAcademy()) + "</h1><div class='muted'>Payment receipt</div><table>" +
      [
        ["Receipt", p.receiptNo || "—"],
        ["Received from", (s && s.parent) || ""],
        ["Student", (s && s.name) || p.studentName || ""],
        ["For", p.month ? llqaMonthLabel(String(p.month).slice(0, 7)) : ""],
        ["Amount", p.amount + " " + (p.currency || "")],
        ["Date received", llqaIsDay(p.paidDate) ? llqaDateLabel(p.paidDate) : ""],
        ["Paid by", p.gateway || ""],
        ["Reference", p.receipt || ""],
      ]
        .filter((r) => r[1])
        .map((r) => "<tr><th>" + escHTML(r[0]) + "</th><td>" + escHTML(r[1]) + "</td></tr>")
        .join("") +
      "</table><p class='muted' style='margin-top:24px'>Thank you. JazakAllah Khair.</p>",
  );
/* monthly reports (the family's own months) */
const llqaFamMonth = (s, ym) => {
  const ctx = LLQAApp.ctx || {};
  const list = llqaDpOf(ctx.dailyProgress, s.id).filter((p) => String(p.famDate || p.date || "").slice(0, 7) === ym).sort((a, b) => String(a.famDate || a.date).localeCompare(String(b.famDate || b.date)));
  const n = llqaAttCount(list);
  const lessons = [];
  list.forEach((p) => {
    const l = String(p.lesson || "").trim();
    if (l && lessons[lessons.length - 1] !== l) lessons.push(l);
  });
  const pages = list.reduce((a, p) => a + (Number(p.pages) > 0 ? Number(p.pages) : 0), 0);
  const notes = list.filter((p) => String(p.notes || "").trim()).map((p) => ({ date: p.famDate || p.date, text: String(p.notes).trim() })).slice(-3);
  const behavior = {};
  list.forEach((p) => p.behavior && (behavior[p.behavior] = (behavior[p.behavior] || 0) + 1));
  const teachers = [...new Set(list.map((p) => {
    const t = (ctx.teachers || []).find((x) => x && String(x.id) === String(p.teacherId));
    return t ? t.name : "";
  }).filter(Boolean))];
  return { ym, list, ...n, lessons, pages, notes, behavior, teachers };
};
const llqaFamMonths = (s) => {
  const ctx = LLQAApp.ctx || {};
  const set = new Set();
  llqaDpOf(ctx.dailyProgress, s.id).forEach((p) => {
    const m = String(p.famDate || p.date || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
  });
  set.add(todayPK().slice(0, 7));
  return [...set].sort().reverse().slice(0, 12);
};
const llqaFamReportPrint = (s, r) =>
  llqaPrintDoc(
    s.name + " — " + llqaMonthLabel(r.ym),
    llqaAcadLogo() + "<h1>" + escHTML(s.name) + " — " + escHTML(llqaMonthLabel(r.ym)) + "</h1><div class='muted'>" + escHTML(llqaAcademy()) + " · monthly progress report" + (r.teachers.length ? " · teacher " + escHTML(r.teachers.join(", ")) : "") + "</div><table>" +
      [
        ["Classes", r.classes + (r.pct == null ? "" : " · attended " + r.attended + " (" + r.pct + "%)")],
        ["Late / absent / excused", r.late + " / " + r.absent + " / " + r.excused],
        ["Lessons", r.lessons.length ? r.lessons.slice(-6).join(" → ") : "—"],
        ["Pages read", r.pages || "—"],
        ["Behavior", Object.entries(r.behavior).map(([k, v]) => k + " ×" + v).join(", ") || "—"],
      ]
        .map((x) => "<tr><th>" + escHTML(x[0]) + "</th><td>" + escHTML(x[1]) + "</td></tr>")
        .join("") +
      "</table>" +
      (r.notes.length ? "<h2>Teacher's notes</h2>" + r.notes.map((x) => "<p><span class='muted'>" + escHTML(llqaDateLabel(x.date)) + "</span><br>" + escHTML(x.text) + "</p>").join("") : ""),
  );
/* the monthly rating (feeds the teacher's score: 4–5 stars good, 1–2 not) */
// v93: name = one of several teachers of a subject student (each is rated; it all went to the first one)
const llqaFamRated = (s, ym, name) => (((LLQAApp.ctx || {}).teacherFeedback) || []).find((f) => f && String(f.studentId) === String(s.id) && f.month === ym && Number(f.rating) > 0 && (!name || llqaLow(f.teacherName) === llqaLow(name))) || null;
// v99: a rating as stars, and what was written with it (without a comment its text is the stars themselves)
const llqaStars = (n) => "★".repeat(Math.max(0, Math.min(5, Math.round(Number(n) || 0)))) + "☆".repeat(5 - Math.max(0, Math.min(5, Math.round(Number(n) || 0))));
const llqaFbText = (f) => (Number(f && f.rating) > 0 && /^★/.test(String(f.text || "")) ? (f.month ? "Rating for " + llqaMonthLabel(f.month) : "Rating") : String((f && f.text) || ""));
const llqaFamRateDue = (s, today, name) => {
  const d = today || todayPK();
  const ym = d.slice(0, 7);
  if (!s || s.status === "quit" || llqaFamRated(s, ym, name)) return false;
  const t = name ? ((LLQAApp.ctx || {}).teachers || []).find((x) => x && llqaLow(x.name) === llqaLow(name)) : null;
  const n = llqaDpOf(((LLQAApp.ctx || {}).dailyProgress), s.id).filter((p) => String(p.famDate || p.date || "").slice(0, 7) === ym && llqaLow(p.attended) !== "absent" && (!t || String(p.teacherId) === String(t.id))).length;
  return n >= 4 || (Number(d.slice(8, 10)) >= 20 && n >= 1);
};
const llqaFamRate = (s, stars, text, u, name) => {
  const ctx = LLQAApp.ctx || {};
  const r = Math.max(1, Math.min(5, Math.round(Number(stars) || 0)));
  if (typeof ctx.setTeacherFeedback !== "function" || !s || !(Number(stars) > 0)) return null;
  const ym = todayPK().slice(0, 7);
  if (llqaFamRated(s, ym, name)) return null;
  const rec = { id: llqaNewNum(), studentId: s.id, teacherName: name || llqaTeachersOf(s)[0] || s.teacher, author: "Parent of " + s.name, text: String(text || "").trim() || "★".repeat(r) + "☆".repeat(5 - r) + " for " + llqaMonthLabel(ym), rating: r, month: ym, createdAt: new Date().toISOString() };
  ctx.setTeacherFeedback((prev) => [rec, ...(prev || [])]);
  return rec;
};


/* ---------- v80: Training & Dev screens ---------- */
// the program form's extra part: what is wrong, add teachers from the list (and the ones due), classes it clashes with
const LLQATrainFormExtra = ({ form, setForm, teachers }) => {
  const [pick, setPick] = useState("");
  const att = form.attendees || [];
  const has = (t) => att.some((a) => llqaAttIs(a, t));
  const free = (teachers || []).filter((t) => t && llqaTrainActive(t) && !has(t)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const addMany = (list) => {
    const add = list.filter((t) => !has(t)).map((t) => ({ name: t.name, teacherId: t.id, status: "Enrolled", score: "" }));
    if (add.length) setForm({ ...form, _err: "", attendees: [...att, ...add] });
  };
  const cat = form.category || "";
  const onb = llqaOnbCat();
  const dueT = (teachers || []).filter((t) => !has(t) && llqaTrainReq(t).some((x) => x.rule.category === cat && x.state !== "ok"));
  const clash = llqaTrainClash(form);
  return React.createElement(
    "div",
    { style: { marginTop: 6 } },
    form._err ? llqaV77Box(form._err, c.danger) : null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", margin: "6px 0" } },
      React.createElement(
        LLQASelect,
        { value: pick, onChange: (e) => setPick(e.target.value), "aria-label": "Add a teacher", title: "Add a teacher", style: { ...llqaSelectStyle, minWidth: 220 } },
        React.createElement("option", { value: "" }, free.length ? "Add a teacher…" : "Every teacher is on it"),
        free.map((t) => React.createElement("option", { key: t.id, value: String(t.id) }, t.name + (t.status === "new" ? " · on probation" : ""))),
      ),
      llqaMini("+ Add", () => {
        const t = free.find((x) => String(x.id) === pick);
        if (t) addMany([t]);
        setPick("");
      }, { key: "a", tone: "accent", disabled: !pick }),
      dueT.length ? llqaMini("+ " + dueT.length + " due for " + cat, () => addMany(dueT), { key: "d", tone: "success", title: "Teachers whose required " + cat + " is due, overdue or not done (Settings → Training)" }) : null,
      cat === onb && !dueT.length ? llqaSmall("New teachers who need " + onb + " are added to the next session by the CRM.", null, "o") : null,
    ),
    clash.length
      ? llqaV77Box(
          "⚠ At that time: " + clash.map((x) => x.t.name + (x.trainer ? " (trainer)" : "") + " has " + x.list.length + " class" + (x.list.length === 1 ? "" : "es") + " (" + x.list.slice(0, 3).map((it) => LLQABooking.fmt12(it.slot)).join(", ") + (x.list.length > 3 ? "…" : "") + ")").join(" · ") + ". Choose another time, or arrange cover in Today's Classes.",
          c.warn,
        )
      : null,
  );
};
// the Date column: the day, the hours, and "mark who attended" once it's over
const llqaTrainWhen = (p) => {
  const late = llqaTrainLive(p) && p.status !== "Completed" && llqaIsDay(p.date) && p.date < todayPK() && (!(p.attendees || []).length || (p.attendees || []).some(llqaTrainOpen));
  return React.createElement(
    "div",
    null,
    React.createElement("div", null, p.date || "—"),
    p.start ? React.createElement("div", { style: { fontSize: 10, color: c.textMuted } }, llqaHmText(p.start) + (p.end ? "–" + llqaHmText(p.end) : "") + " PKT") : null,
    late ? llqaPill("Mark who attended", c.warn, null, "m") : null,
  );
};
// Programs: what to do now
const LLQATrainTodoCard = ({ canEdit, onOpen }) => {
  const x = llqaTrainTodo();
  const parts = llqaTrainTodoParts(x);
  if (!parts.length) return null;
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { fontWeight: 700, color: c.text, fontSize: 13 } }, llqaLabel("🎓 To do")),
      ...x.ended.slice(0, 5).map((p) =>
        React.createElement(
          "div",
          { key: "e" + p.id, style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
          React.createElement("span", { style: { fontSize: 12, color: c.text } }, (p.topic || "A session") + " · " + llqaTrainWhenText(p) + " — " + ((p.attendees || []).length ? (p.attendees || []).filter(llqaTrainOpen).length + " not marked yet" : "nobody on it")),
          canEdit ? llqaMini("Mark who attended", () => onOpen(p), { key: "o", tone: "warn" }) : null,
        ),
      ),
      ...x.soon.slice(0, 4).map((p) =>
        React.createElement(
          "div",
          { key: "s" + p.id, style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
          React.createElement("span", { style: { fontSize: 12, color: c.text } }, (p.date === todayPK() ? "Today: " : "Tomorrow: ") + (p.topic || "A session") + (p.start ? " · " + llqaHmText(p.start) : "") + (p.place ? " · " + p.place : "") + " · " + llqaPeople((p.attendees || []).filter(llqaTrainOpen).length)),
          canEdit && llqaTrainRemindItems(p).length ? llqaMini("💬 Remind them", () => llqaOpen("queue", { title: "Training reminder — " + (p.topic || ""), items: llqaTrainRemindItems(p) }), { key: "r", tone: "success" }) : null,
        ),
      ),
      x.onbNone.length ? llqaSmall("⚠ " + x.onbNone.map((t) => t.name).join(", ") + " need" + (x.onbNone.length === 1 ? "s" : "") + " " + x.cat + " and no session is scheduled — create one and they're added by themselves.", c.warn, "n") : null,
      x.due.length ? llqaSmall(llqaTrainTodoParts({ ended: [], soon: [], onbNone: [], due: x.due }).join(" · ") + " — see Skills Matrix.", c.textSec, "d") : null,
    ],
    { key: "todo", border: llqaAlpha(c.warn, "66") },
  );
};
// Skills Matrix: each teacher's required training (Settings → Training)
const LLQATrainReqCard = ({ teachers }) => {
  const S = llqaTrainSet();
  const list = (teachers || []).filter((t) => t && llqaTrainActive(t)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const rows = list.map((t) => ({ t, req: llqaTrainReq(t) })).filter((x) => x.req.length);
  const col = { ok: c.success, due: c.warn, overdue: c.danger, missing: c.danger };
  const word = (x) => (x.state === "missing" ? "not done" : x.state === "ok" ? "✓ " + (x.until ? "until " + llqaDayMon(x.until) : llqaDayMon(x.last.p.date)) : (x.state === "due" ? "due " : "overdue since ") + llqaDayMon(x.until));
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Required training"),
      llqaSmall(S.rules.length ? S.rules.map((r) => r.category + " — " + (LLQA_TRAIN_WHO[r.who] || r.who) + (Number(r.every) ? ", every " + llqaMany(r.every, "month") : ", once")).join(" · ") + " (Settings → HR & Attendance → Training)." : "No required training is set (Settings → HR & Attendance → Training).", null, "s"),
      rows.length
        ? llqaTable(
            ["Teacher", "Required"],
            rows.map((x) =>
              React.createElement(
                "tr",
                { key: x.t.id },
                llqaTd(x.t.name + (x.t.status === "new" ? " (probation)" : ""), "n"),
                llqaTd(React.createElement("span", { style: { display: "inline-flex", gap: 6, flexWrap: "wrap" } }, x.req.map((y, i) => llqaPill(y.rule.category + ": " + word(y), col[y.state], null, "r" + i))), "r"),
              ),
            ),
          )
        : llqaSmall("Nobody has required training right now.", null, "e"),
    ],
    { key: "req" },
  );
};
// the attendee row's certificate (once completed and saved)
const llqaCertBtn = (form, a) =>
  a && a.status === "Completed" && a.certNo ? llqaMini("🖨", () => llqaCertPrint(form, a), { key: "cert", title: "Print the certificate " + a.certNo }) : null;
const llqaTrainWho = (a) => (a.teacherId == null || a.teacherId === "" ? " · not a teacher" : "") + (a.auto ? " · added for onboarding" : "") + (a.certNo ? " · " + a.certNo : "");
// a teacher's own training (v99: in its window, and as the page "My training")
const llqaMyTrainBody = (t) => {
  const today = todayPK();
  const mine = t ? llqaTrainOf(t).filter((x) => llqaTrainLive(x.p)) : [];
  const coming = mine.filter((x) => x.p.status !== "Completed" && llqaTrainOpen(x.a) && (!llqaIsDay(x.p.date) || x.p.date >= today));
  const done = mine.filter((x) => !coming.includes(x)).reverse();
  const req = t ? llqaTrainReq(t) : [];
  const blk = t ? llqaOnbBlock(t) : "";
  const row = (x, i, k) =>
    React.createElement(
      "div",
      { key: k + i, style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "8px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
      React.createElement(
        "div",
        null,
        React.createElement("b", { style: { color: c.text, fontSize: 13 } }, x.p.topic || "Training"),
        llqaSmall([x.p.category, llqaTrainWhenText(x.p), x.p.place, x.p.trainer ? "trainer " + x.p.trainer : ""].filter(Boolean).join(" · "), null, "w"),
        x.p.materials && /^https?:\/\//i.test(x.p.materials) ? React.createElement("a", { href: x.p.materials, target: "_blank", rel: "noopener noreferrer", style: { color: c.cyan, fontSize: 11 } }, "Materials") : null,
      ),
      React.createElement(
        "span",
        { style: { display: "flex", gap: 6, alignItems: "center" } },
        llqaPill(x.a.status || "Enrolled", x.a.status === "Completed" ? c.success : x.a.status === "Failed" || x.a.status === "Absent" ? c.danger : c.accent, null, "s"),
        x.a.score !== "" && x.a.score != null ? llqaPill(x.a.score + "%", c.textSec, null, "sc") : null,
        llqaCertBtn(x.p, x.a),
      ),
    );
  return React.createElement(
      "div",
      null,
      blk ? llqaV77Box("⚠ " + blk, c.warn) : null,
      req.length ? React.createElement("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", margin: "6px 0 10px" } }, req.map((y, i) => llqaPill(y.rule.category + ": " + (y.state === "ok" ? "✓ done" : y.state === "missing" ? "needed" : y.state === "due" ? "due " + llqaDayMon(y.until) : "overdue"), y.state === "ok" ? c.success : y.state === "due" ? c.warn : c.danger, null, "q" + i))) : null,
      React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 12, marginTop: 6 } }, "Coming up"),
      coming.length ? coming.map((x, i) => row(x, i, "c")) : llqaSmall("No training booked for you.", null, "nc"),
      React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 12, marginTop: 12 } }, "Done"),
      done.length ? done.map((x, i) => row(x, i, "d")) : llqaSmall("Nothing yet.", null, "nd"),
    );
};
const LLQAMyTrainWin = ({ onClose }) => {
  const t = llqaMeT((LLQAApp.ctx || {}).user);
  return llqaShell(
    "🎓 My training",
    t ? t.name : "Your teacher record isn't linked to this sign-in.",
    llqaMyTrainBody(t),
    [llqaMini("Close", onClose, { key: "x", big: true, solid: true, tone: "accent" })],
    { onClose, width: 620 },
  );
};
// Settings → HR & Attendance: training
const LLQATrainSettings = ({ settings, update }) => {
  const s = (settings || {}).training || {};
  const S = llqaTrainSet(settings);
  const can = llqaUserCan((LLQAApp.ctx || {}).user, "Edit Settings");
  const put = (patch) => update("training", { passMark: S.passMark, onboardBlock: S.onboardBlock, rules: S.rules, ...s, ...patch });
  const setRule = (i, patch) => put({ rules: S.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const CATS = ["Onboarding", "Tajweed & Recitation", "Teaching Pedagogy", "Technology/Tools", "Compliance & Policy", "Soft Skills", "Curriculum", "Other"];
  const sel = (v, on, opts, label) => React.createElement(LLQASelect, { value: v, onChange: (e) => on(e.target.value), disabled: !can, "aria-label": label, title: label, style: llqaSelectStyle }, opts.map(([k, l]) => React.createElement("option", { key: k, value: k }, l)));
  return React.createElement(
    SettingCard,
    { title: "Training", icon: Award, color: c.purple },
    React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        { style: { display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
        React.createElement("div", null, React.createElement("div", { style: { fontSize: 12, fontWeight: 600, color: c.text } }, "Pass mark"), llqaSmall("A score at or above it marks the person Completed (with a certificate); below it, Failed.", null, "s")),
        React.createElement("span", { style: { fontSize: 12, color: c.text } }, React.createElement(LLQANum, { type: "number", min: 0, max: 100, "aria-label": "Pass mark", disabled: !can, value: s.passMark != null ? s.passMark : S.passMark, onChange: (e) => put({ passMark: e.target.value }), style: { ...llqaSelectStyle, width: 70 } }), " %"),
      ),
      React.createElement(
        "div",
        { style: { display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
        React.createElement("div", { style: { flex: "1 1 260px" } }, React.createElement("div", { style: { fontSize: 12, fontWeight: 600, color: c.text } }, "Probation waits for onboarding"), llqaSmall("A new teacher is confirmed only after completing the training required for new teachers; until then probation can only be extended.", null, "s")),
        React.createElement(Toggle, { value: S.onboardBlock, onChange: (v) => can && put({ onboardBlock: v }) }),
      ),
      React.createElement("div", { style: { fontSize: 12, fontWeight: 600, color: c.text, marginTop: 10 } }, "Required training"),
      llqaSmall("Who needs it and how often. The rule for new teachers enrolls each one in the next session by itself.", null, "rs"),
      S.rules.map((r, i) =>
        React.createElement(
          "div",
          { key: r.id || i, style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: "6px 0" } },
          sel(r.category, (v) => setRule(i, { category: v }), CATS.map((x) => [x, x]), "Training " + (i + 1)),
          sel(r.who || "all", (v) => setRule(i, { who: v }), Object.entries(LLQA_TRAIN_WHO), "Who " + (i + 1)),
          sel(String(Number(r.every) || 0), (v) => setRule(i, { every: Number(v) }), [["0", "once"], ["6", "every 6 months"], ["12", "every year"], ["24", "every 2 years"]], "How often " + (i + 1)),
          can ? llqaMini("Remove", () => put({ rules: S.rules.filter((_, j) => j !== i) }), { key: "x", tone: "danger" }) : null,
        ),
      ),
      can ? llqaMini("+ Add a required training", () => put({ rules: [...S.rules, { id: llqaUid("tr"), category: "Tajweed & Recitation", who: "quran", every: 12 }] }), { key: "add", tone: "accent" }) : null,
    ),
  );
};

/* ---------- v80: Parents Portal screens ---------- */
// a family with several children: one button each (a dot for unread messages)
const llqaKidBar = (kids, stu, pick) =>
  (kids || []).length > 1
    ? React.createElement(
        "div",
        { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 12 } },
        React.createElement("span", { key: "l", style: { color: c.textSec, fontSize: 11, fontWeight: 600 } }, "Your children:"),
        kids.map((k) => {
          const on = stu && String(k.id) === String(stu.id);
          const n = llqaMsgUnreadOf(k.id, "parent");
          return React.createElement(
            "button",
            { key: k.id, type: "button", onClick: () => pick(String(k.id)), "aria-pressed": on, style: { padding: "7px 14px", borderRadius: 16, border: "1px solid " + (on ? "transparent" : c.border), background: on ? c.accentFill : "transparent", color: on ? c.accentText : c.text, fontSize: 12, fontWeight: 600, cursor: "pointer" } },
            llqaStuName(k) + (n ? " · " + n + " new" : ""), // v93: one child in two courses
          );
        }),
      )
    : null;
const llqaFamMsgLabel = (stu, user) => {
  const n = stu ? llqaMsgUnreadOf(stu.id, llqaMsgRole(user)) : 0;
  return "Messages" + (n ? " · " + n + " new" : "");
};
// the coming classes, in the family's own time
const LLQAFamClasses = ({ stu }) => {
  const list = llqaFamUpcoming(stu, 7).slice(0, 8);
  const today = todayPK();
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Coming classes (your time)"),
      !list.length
        ? llqaSmall(stu.status === "quit" ? "No classes — enrollment ended." : "No classes in the next week.", null, "e")
        : list.map((it) => {
            const [txt, col] = llqaFamClassText(it);
            const z = llqaFamJoin(it);
            const soon = it.at - Date.now() < 30 * 60000 && it.at + 40 * 60000 > Date.now();
            const noClass = (it.holiday && (it.holiday.kind || "holiday") === "holiday") || it.onLeave || it.off;
            return React.createElement(
              "div",
              { key: it.key + it.date, style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "7px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } },
              React.createElement(
                "div",
                null,
                React.createElement("b", { style: { color: c.text, fontSize: 12 } }, llqaDateLabel(it.famDate) + " · " + (it.famTime || LLQABooking.fmt12(it.slot) + " PKT")),
                llqaSmall("Teacher " + (it.covered ? it.by : it.teacher) + (it.cell && it.cell.c ? " · " + ((it.cell.c === "Subject" && it.cell.sub) || it.cell.c) : ""), null, "t"),
              ),
              React.createElement(
                "span",
                { style: { display: "flex", gap: 6, alignItems: "center" } },
                txt ? llqaPill(txt, col, null, "s") : null,
                z && !noClass && soon ? React.createElement("a", { key: "j", href: z, target: "_blank", rel: "noopener noreferrer", style: { padding: "5px 12px", borderRadius: 7, background: c.successFill, color: c.successText, fontSize: 11, fontWeight: 700, textDecoration: "none" } }, "Join class") : null,
              ),
            );
          }),
      list.some((it) => llqaFamJoin(it)) ? llqaSmall("The Join button shows here 30 minutes before each class.", null, "z") : null,
    ],
    { key: "famcls" },
  );
};
// messages about the child: the family, the office and the child's teacher
const LLQAFamMsgs = ({ stu, user }) => {
  const ctx = LLQAApp.ctx || {};
  const role = llqaMsgRole(user);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const list = llqaNotesOf(stu.id);
  const unread = list.filter((n) => llqaMsgUnread(n, role)).length;
  useEffect(() => {
    if (unread) llqaMsgSeen(stu.id, role);
  }, [stu.id, unread, role]);
  const send = () => {
    const rec = llqaMsgPost(stu, text, user);
    if (!rec) return setMsg(String(text || "").trim() ? "Messages can't be sent from here." : llqaBad("Write the message first.", ["Message"]));
    setText("");
    setMsg("✓ Sent" + (role === "parent" ? " — the academy" + (llqaTeachersOf(stu).length > 1 ? ", " : " and ") + (llqaAnd(llqaTeachersOf(stu)) || "the teacher") + " will see it." : "."));
  };
  const del = (n) =>
    llqaConfirm("Delete this message?", () => {
      if (typeof ctx.setParentNotes === "function") ctx.setParentNotes((prev) => (prev || []).filter((x) => !(x && x.id === n.id)));
    }, { yes: "Delete", title: "Messages" });
  const canDel = (n) => (role === "parent" ? n.authorRole === "parent" : role === "office");
  const digits = llqaPhone(stu.phone, stu.country);
  const tell = () => llqaOpen("message", { studentId: stu.id, template: "portalReply" });
  const lastMine = list.length && list[list.length - 1].authorRole !== "parent";
  return React.createElement(
    "div",
    null,
    llqaCard(
      [
        React.createElement("div", { key: "h", style: { color: c.textSec, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 } }, role === "parent" ? "Write to the academy" + (llqaTeachersOf(stu).length > 1 ? ", " : " and ") + (llqaAnd(llqaTeachersOf(stu)) || "the teacher") : "Write to the family"),
        React.createElement("textarea", {
          key: "t",
          value: text,
          onChange: (e) => setText(e.target.value),
          "aria-label": "Message",
          rows: 3,
          placeholder: role === "parent" ? "A question or something the teacher should know…" : "Your reply — the family sees it in their portal",
          style: { width: "100%", padding: "10px 12px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 6, color: c.text, fontSize: 12, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical", marginTop: 6 },
        }),
        React.createElement(
          "div",
          { key: "b", style: { display: "flex", justifyContent: "space-between", gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "center" } },
          msg ? llqaSmall(msg, msg.startsWith("✓") ? c.success : c.danger, "m") : React.createElement("span", { key: "sp" }),
          React.createElement(
            "span",
            { style: { display: "flex", gap: 6 } },
            role === "office" && lastMine && digits ? llqaMini("💬 Tell the family on WhatsApp", tell, { key: "w", title: "A WhatsApp message that there's a reply in their portal" }) : null,
            llqaMini("Send", send, { key: "s", tone: "accent", solid: true, big: true }),
          ),
        ),
      ],
      { key: "w" },
    ),
    !list.length
      ? llqaSmall("No messages yet.", null, "e")
      : list
          .slice()
          .reverse()
          .map((n) =>
            llqaCard(
              [
                React.createElement(
                  "div",
                  { key: "h", style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" } },
                  React.createElement(
                    "div",
                    null,
                    React.createElement("strong", { style: { color: n.authorRole === "parent" ? c.cyan : n.authorRole === "teacher" ? c.success : c.purple, fontSize: 11 } }, llqaMsgAuthor(n)),
                    React.createElement("span", { style: { color: c.textMuted, fontSize: 9, marginLeft: 8 } }, n.createdAt ? new Date(n.createdAt).toLocaleString() : ""),
                    llqaMsgUnread(n, role) ? llqaPill("new", c.accent, null, "n") : null,
                  ),
                  canDel(n) ? llqaMini("Delete", () => del(n), { key: "d", tone: "danger" }) : null,
                ),
                React.createElement("div", { key: "t", style: { color: c.text, fontSize: 12, lineHeight: 1.5, whiteSpace: "pre-wrap", marginTop: 4 } }, n.text),
              ],
              { key: n.id },
            ),
          ),
  );
};
// the office's and a teacher's messages from families: the list, and the thread of the one chosen
const LLQAFamMsgsWin = ({ studentId, onClose }) => {
  const u = (LLQAApp.ctx || {}).user;
  const role = llqaMsgRole(u);
  const box = llqaMsgInbox(u);
  const [sid, setSid] = useState(studentId != null && studentId !== "" ? String(studentId) : box[0] ? String(box[0].s.id) : "");
  const s = sid ? llqaFindStudent(sid) : null;
  const okS = s && (role !== "teacher" || llqaTeachesStu(llqaMeT(u), s));
  return llqaShell(
    "💬 Messages from families",
    role === "teacher" ? "Your students' parents. The office sees these too." : "Every family's messages — the child's teacher sees them as well.",
    React.createElement(
      "div",
      { style: { display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" } },
      React.createElement(
        "div",
        { style: { flex: "1 1 200px", maxWidth: 260 } },
        !box.length ? llqaSmall("No messages yet.", null, "e") : null,
        box.map((x) =>
          React.createElement(
            "button",
            { key: x.s.id, type: "button", onClick: () => setSid(String(x.s.id)), "aria-pressed": String(x.s.id) === sid, style: { display: "block", width: "100%", textAlign: "left", padding: "8px 10px", marginBottom: 6, borderRadius: 8, border: "1px solid " + (String(x.s.id) === sid ? c.accent : c.border), background: String(x.s.id) === sid ? llqaAlpha(c.accent, "14") : "transparent", color: c.text, cursor: "pointer" } },
            React.createElement("div", { style: { fontSize: 12, fontWeight: 700 } }, llqaStuName(x.s) + (x.unread ? " · " + x.unread + " new" : "")),
            React.createElement("div", { style: { fontSize: 10, color: c.textMuted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, (x.s.parent || "") + " · " + llqaAgo(x.last.createdAt)),
          ),
        ),
      ),
      React.createElement("div", { style: { flex: "2 1 320px", minWidth: 0 } }, okS ? React.createElement(LLQAFamMsgs, { key: s.id, stu: s, user: u }) : llqaSmall(box.length ? "Choose a family." : "", null, "c")),
    ),
    [
      role === "office" && llqaCanOpen("parent") && okS ? llqaMini("Open their portal", () => { onClose(); llqaGo("parent"); }, { key: "p" }) : null,
      llqaMini("Close", onClose, { key: "x", big: true, solid: true, tone: "accent" }),
    ],
    { onClose, width: 860 },
  );
};
const llqaFamInboxBtn = () => {
  const u = (LLQAApp.ctx || {}).user;
  const n = llqaMsgInbox(u).reduce((a, x) => a + x.unread, 0);
  return llqaMini("💬 All messages" + (n ? " · " + n + " new" : ""), () => llqaOpen("famMsgs", {}), { key: "inbox", tone: n ? "accent" : undefined });
};
// fees: how to pay, "I've paid" (the office confirms it), receipts
const LLQAFamPay = ({ stu, user }) => {
  const ctx = LLQAApp.ctx || {};
  const isParent = user && user.role === "parent";
  const cy = stu.status === "quit" ? llqaFeeGone(stu) : llqaFeeCycle(stu, ctx.arPayments); // v100: one who left can still owe
  const due = cy ? cy.months.filter((m) => m.left > 0).slice(-1)[0] || null : null;
  const blank = () => ({ amount: due ? String(due.left) : String((cy && cy.amt) || stu.fee_amount || ""), currency: (cy && cy.cur) || stu.currency || "USD", paidDate: llqaFamToday(stu), gateway: "Bank Transfer", reference: "", proof: "", text: "" });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState("");
  const info = llqaFamPayInfo();
  const pays = llqaFamPays(stu);
  const reqs = llqaFamPayReqs(stu);
  const send = () => {
    const bad = llqaFamPaidCheck(stu, f);
    if (bad) return setMsg(llqaBad(bad));
    const r = llqaAddRequest(stu, { type: "payment", amount: llqaR2(f.amount), currency: f.currency, paidDate: f.paidDate, gateway: f.gateway, reference: String(f.reference || "").trim(), proof: String(f.proof || "").trim(), text: String(f.text || "").trim(), month: due ? due.ym : cy ? llqaFeeNextMonth(cy) : todayPK().slice(0, 7) });
    if (!r) return setMsg("This can't be sent from here.");
    setOpen(false);
    setF(blank());
    setMsg("✓ Thank you — the academy will confirm it and your receipt will show here.");
  };
  const stCol = { pending: c.warn, approved: c.success, declined: c.danger };
  return React.createElement(
    "div",
    { style: { marginBottom: 14 } },
    llqaCard(
      [
        React.createElement("div", { key: "h", style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" } },
          React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Paying the fee"),
          isParent && !open ? llqaMini("💵 I've paid", () => { setOpen(true); setMsg(""); }, { key: "p", tone: "success", solid: true }) : null,
        ),
        info ? React.createElement("div", { key: "i", style: { color: c.text, fontSize: 12, whiteSpace: "pre-wrap", marginTop: 6 } }, info) : llqaSmall(isParent ? "Ask the academy how to pay." : "Families see your payment details here once they're in Settings → Payments.", null, "i"),
        open
          ? React.createElement(
              "div",
              { key: "f", style: { marginTop: 10 } },
              llqaV77Grid([
                React.createElement(Inp, { key: "a", label: "Amount paid *", type: "number", value: f.amount, onChange: (v) => setF({ ...f, amount: v }) }),
                React.createElement(Inp, { key: "c", label: "Currency", value: f.currency, onChange: (v) => setF({ ...f, currency: v }), options: ["USD", "CAD", "GBP", "EUR", "AED", "AUD", "SAR", "PKR"] }),
                React.createElement(Inp, { key: "d", label: "Day you paid *", type: "date", value: f.paidDate, onChange: (v) => setF({ ...f, paidDate: v }) }),
                React.createElement(Inp, { key: "g", label: "Paid by", value: f.gateway, onChange: (v) => setF({ ...f, gateway: v }), options: LLQA_GATEWAYS }),
                React.createElement(Inp, { key: "r", label: "Reference / transaction no.", value: f.reference, onChange: (v) => setF({ ...f, reference: v }) }),
                React.createElement(Inp, { key: "l", label: "Link to the proof (optional)", value: f.proof, onChange: (v) => setF({ ...f, proof: v }), placeholder: "https://…" }),
              ]),
              React.createElement(Inp, { label: "Note (optional)", value: f.text, onChange: (v) => setF({ ...f, text: v }) }),
              React.createElement("div", { style: { display: "flex", gap: 6, justifyContent: "flex-end" } }, llqaMini("Cancel", () => { setOpen(false); setMsg(""); }, { key: "x" }), llqaMini("Send to the academy", send, { key: "s", tone: "success", solid: true, big: true })),
            )
          : null,
        msg ? llqaSmall(msg, msg.startsWith("✓") ? c.success : c.danger, "m") : null,
        reqs.length
          ? React.createElement(
              "div",
              { key: "q", style: { marginTop: 8 } },
              reqs.slice(0, 5).map((r) =>
                React.createElement(
                  "div",
                  { key: r.id, style: { display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap", fontSize: 12, color: c.text } },
                  React.createElement("span", null, r.amount + " " + (r.currency || "") + " paid " + llqaDateLabel(r.paidDate) + (r.reference ? " · ref " + r.reference : "")),
                  llqaPill(r.status === "approved" ? "✓ Confirmed" + (r.receiptNo ? " — " + r.receiptNo : "") : r.status === "declined" ? "Not received" + (r.reply ? ": " + r.reply : "") : "Waiting for the academy", stCol[r.status] || c.textSec, null, "s"),
                ),
              ),
            )
          : null,
      ],
      { key: "pay" },
    ),
    llqaCard(
      [
        React.createElement("div", { key: "h", style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Receipts"),
        !pays.length
          ? llqaSmall("No payments yet.", null, "e")
          : llqaTable(
              ["Receipt", "For", "Amount", "Received", ""],
              pays.slice(0, 24).map((p) =>
                React.createElement(
                  "tr",
                  { key: p.id },
                  llqaTd(p.receiptNo || "—", "r"),
                  llqaTd(p.month ? llqaMonthLabel(String(p.month).slice(0, 7)) : "—", "m"),
                  llqaTd(p.amount + " " + (p.currency || ""), "a"),
                  llqaTd(llqaIsDay(p.paidDate) ? llqaDateLabel(p.paidDate) : "—", "d"),
                  llqaTd(llqaMini("🖨 Receipt", () => llqaReceiptPrint(stu, p), { key: "p" }), "b"),
                ),
              ),
            ),
      ],
      { key: "rec" },
    ),
  );
};
// monthly reports
const LLQAFamReports = ({ stu }) => {
  const months = llqaFamMonths(stu);
  const [ym, setYm] = useState(months[0] || todayPK().slice(0, 7));
  const r = llqaFamMonth(stu, ym);
  const line = (k, v) => React.createElement("tr", { key: k }, llqaTd(k, "k", { color: c.textSec, width: 170 }), llqaTd(v, "v"));
  return llqaCard(
    [
      React.createElement(
        "div",
        { key: "h", style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" } },
        React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "Monthly report"),
        React.createElement(
          "span",
          { style: { display: "flex", gap: 6, alignItems: "center" } },
          React.createElement(LLQASelect, { value: ym, onChange: (e) => setYm(e.target.value), "aria-label": "Month", title: "Month", style: llqaSelectStyle }, months.map((m) => React.createElement("option", { key: m, value: m }, llqaMonthLabel(m) + (m === todayPK().slice(0, 7) ? " (so far)" : "")))),
          r.classes ? llqaMini("🖨 Print", () => llqaFamReportPrint(stu, r), { key: "p" }) : null,
        ),
      ),
      !r.classes
        ? llqaSmall("No classes recorded in " + llqaMonthLabel(ym) + ".", null, "e")
        : llqaTable(
            ["", ""],
            [
              line("Classes", r.classes + (r.pct == null ? "" : " · attended " + r.attended + " (" + r.pct + "%)")),
              line("Late / absent / excused", r.late + " / " + r.absent + " / " + r.excused),
              line("Lessons", r.lessons.length ? r.lessons.slice(-6).join(" → ") : "—"),
              line("Pages read", r.pages || "—"),
              line("Behavior", Object.entries(r.behavior).map(([k, v]) => k + " ×" + v).join(", ") || "—"),
              line(r.teachers.length > 1 ? "Teachers" : "Teacher", r.teachers.join(", ") || llqaTeacherText(stu)),
              ...r.notes.map((x, i) => line(i ? "" : "Teacher's notes", llqaDateLabel(x.date) + " — " + x.text)),
            ],
          ),
    ],
    { key: "rep" },
  );
};
// the month's rating (a family, once a month, after a few classes)
const LLQAFamRate = ({ stu, user }) => {
  const names = llqaTeachersOf(stu);
  return names.length > 1
    ? React.createElement(React.Fragment, null, names.map((n) => React.createElement(LLQAFamRateOne, { key: n, stu, user, name: n })))
    : React.createElement(LLQAFamRateOne, { stu, user });
};
const LLQAFamRateOne = ({ stu, user, name }) => {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [done, setDone] = useState("");
  const ym = todayPK().slice(0, 7);
  const had = llqaFamRated(stu, ym, name);
  if (!(user && user.role === "parent")) return null;
  if (had || done) return llqaSmall("✓ Thank you — you rated " + (name ? name + " for " : "") + llqaMonthLabel(ym) + " " + "★".repeat(Number((had && had.rating) || done)) + ".", c.success, "rated");
  if (!llqaFamRateDue(stu, "", name)) return null;
  const send = () => {
    if (!stars) return llqaSay("Tap the stars first: 1 to 5.", ["Rating"]);
    const r = llqaFamRate(stu, stars, text, user, name);
    if (r) setDone(String(r.rating));
  };
  return llqaCard(
    [
      React.createElement("div", { key: "h", style: { fontWeight: 700, color: c.text, fontSize: 13 } }, "How were " + stu.name + "'s classes" + (name ? " with " + name : "") + " in " + llqaMonthLabel(ym) + "?"),
      React.createElement(
        "div",
        { key: "s", role: "radiogroup", "aria-label": "Rating" + (name ? " for " + name : ""), "data-llqa-group": "Rating", style: { display: "flex", gap: 4, margin: "8px 0" } },
        [1, 2, 3, 4, 5].map((n) =>
          React.createElement("button", { key: n, type: "button", role: "radio", "aria-checked": stars === n, "aria-label": n + " star" + (n === 1 ? "" : "s"), onClick: () => setStars(n), style: { fontSize: 24, lineHeight: 1, background: "none", border: "none", cursor: "pointer", color: n <= stars ? c.warn : c.textMuted, padding: 2 } }, n <= stars ? "★" : "☆"),
        ),
      ),
      React.createElement("input", { key: "t", value: text, onChange: (e) => setText(e.target.value), "aria-label": "Comment (optional)", placeholder: "Anything to add? (optional)", style: { ...llqaSelectStyle, width: "100%", boxSizing: "border-box", padding: "7px 10px" } }),
      React.createElement("div", { key: "b", style: { display: "flex", justifyContent: "flex-end", marginTop: 8 } }, llqaMini("Send rating", send, { key: "s", tone: "accent", solid: true })),
    ],
    { key: "rate", border: llqaAlpha(c.accent, "66") },
  );
};
// Settings → Payments: what families see under "Paying the fee"
const LLQAFamPaySettings = ({ settings, update }) => {
  const may = llqaUserCan((LLQAApp.ctx || {}).user, "Edit Settings");
  // v94: an admin who wants a code before these are changed opens them with one
  const me = llqaAcct();
  const locked = llqaCodeOn(me, "bank");
  const [unlocked, setUnlocked] = React.useState(false);
  const can = may && (!locked || unlocked);
  return React.createElement(
    SettingCard,
    { title: "How families pay (Parents Portal)", icon: CreditCard, color: c.success },
    React.createElement(
      "div",
      null,
      llqaSmall("Shown to families with their invoices, next to “I've paid”: the bank, account title, account no. / IBAN, or another way to pay.", null, "s"),
      may && locked && !unlocked ? React.createElement("div", { key: "lk", style: { marginTop: 8 } }, llqaMini("Change these (asks for a code)", async () => { if (await llqaCodeFor("bank", "changing the payment details")) setUnlocked(true); }, { key: "u", tone: "accent" })) : null, // v94
      React.createElement("textarea", { value: (settings || {}).familyPayInfo || "", disabled: !can, rows: 4, "aria-label": "Payment details for families", placeholder: "e.g. Faysal Bank · Let's Learn Quran Academy · IBAN PK00 FAYS 0000 0000 0000 0000", onChange: (e) => update("familyPayInfo", e.target.value), style: { width: "100%", boxSizing: "border-box", marginTop: 8, padding: "8px 10px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 6, color: c.text, fontSize: 12, fontFamily: "inherit" } }),
    ),
  );
};
Object.assign(LLQA_MODALS3, { famMsgs: LLQAFamMsgsWin, myTrain: LLQAMyTrainWin });
const llqaTrainNoEdit = () => llqaToast({ kind: "info", ttl: 6000, text: "Only an admin, a team lead, or a role given \u201CManage Training\u201D changes training." });
const llqaMsgCountText = (u) => {
  const n = llqaMsgInbox(u).reduce((a, x) => a + x.unread, 0);
  return n ? " · " + n + " new" : "";
};


/* ---------- v81: the sign-in screen ---------- */
// the names on the sign-in screen (people with a sign-in) and the academy's logo — readable before signing in
const llqaDirLoad = async () => {
  if (!initFirebase()) return {};
  // v81.2: straight from the cloud first (one request); the database link only if that fails
  try {
    return (await llqaRestGet("public/directory")) || {};
  } catch (e) {}
  for (let i = 0; i < 3; i++) {
    try {
      const s = await fb.db.collection("public").doc("directory").get();
      return s.exists ? s.data() || {} : {};
    } catch (e) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return {};
};
const llqaLoginBrand = (set0, dir) => (dir && dir.brand ? { ...(set0 || {}), ...dir.brand } : set0 || {});
const llqaDirTeachers = (dir) => ((dir && dir.teachers) || []).map((x) => ({ id: x.id, name: x.name || "", code: x.code || "", location: x.location || "IBA", key: x.key }));
const llqaDirRoles = (dir) => {
  const m = new Map();
  ((dir && dir.staff) || []).forEach((x) => {
    const r = x.role || "Staff";
    if (!m.has(r)) m.set(r, { name: r, people: [], permissions: {} });
    m.get(r).people.push({ key: x.key, name: x.name || "" });
  });
  return Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name));
};
// which sign-in a role's form means, with what it asks for
const llqaLoginPlan = (role, st) => {
  const v = st.v81 || {};
  const pinBad = (x) => !/^\d{6}$/.test(String(x || ""));
  // v94: with an email (or a login name): whose it is comes with the sign-in
  if (role === "mail") {
    const w = st.who || {};
    if (!st.pwd) return { error: "Enter your password." };
    return { key: w.kind === "mail" && w.key ? w.key : "mail", secret: st.pwd, what: "password", mail: w.kind === "mail" ? w.mail : "", login: w.kind === "login" ? w.name : "", none: "Wrong email or password." };
  }
  if (role === "superadmin") {
    if (!st.pwd) return { error: "Enter the password." };
    return { key: v.who && v.who !== "owner" ? v.who : "owner", secret: st.pwd, what: "password", none: "The Super Admin sign-in isn't set up yet." };
  }
  if (role === "teamlead") {
    const x = ((st.dir && st.dir.teamLeads) || []).find((y) => y.name === st.tlName);
    if (!x) return { error: "Choose your name." };
    if (!v.secret) return { error: "Enter your password." };
    return { key: x.key, secret: v.secret, what: "password", none: "There's no sign-in for this name yet — ask the Super Admin." };
  }
  if (role === "teacher") {
    const x = llqaDirTeachers(st.dir).find((y) => String(y.id) === String(st.teacherId));
    if (!x) return { error: "Choose your name." };
    if (pinBad(v.secret)) return { error: "The PIN is 6 digits." };
    return { key: x.key, secret: v.secret, what: "PIN", none: "There's no sign-in for this name yet — ask the office for your PIN." };
  }
  if (role === "parent") {
    const pid = llqaPidUp(st.parentIdInput);
    if (!pid) return { error: "Please enter your Parent ID." };
    if (pinBad(v.secret)) return { error: "Enter the 6-digit PIN the academy sent you." };
    return { key: llqaLoginKey("parent", pid), secret: v.secret, what: "PIN", none: "There's no sign-in for this Parent ID yet — ask the academy for your PIN." };
  }
  if (!v.stKey) return { error: "Choose your name." };
  if (!v.secret) return { error: "Enter your password." };
  return { key: v.stKey, secret: v.secret, what: "password", none: "There's no sign-in for this name yet — ask the Super Admin." };
};
// v81.2: the sign-in name of the person being chosen (the password or PIN is not needed for that)
const llqaLoginKeyFor = (role, st) => {
  const pin = role === "teacher" || role === "parent";
  const p = llqaLoginPlan(role, { ...st, pwd: "x", v81: { ...(st.v81 || {}), secret: pin ? "000000" : "x" } });
  return (p && p.key) || "";
};
// the person the CRM worked with before (made from the account and, for a teacher or a family, their own records)
const llqaUserFromAcct = async (a) => {
  if (!a) return null;
  const get = async (coll, id) => {
    try {
      // v81.4: straight from the cloud with this person's sign-in, one request — the database link (started only
      // after the sign-in) had to start first and held the sign-in up; the link is used if this can't get through
      try {
        const u = fb.auth && fb.auth.currentUser;
        if (u) return await llqaRestGet(coll + "/" + encodeURIComponent(String(id)), await u.getIdToken());
      } catch (e) {
        if (/permission/.test(String((e && e.code) || ""))) return null;
      }
      const s = await fb.db.collection(coll).doc(String(id)).get();
      return s.exists ? s.data() || {} : null;
    } catch (e) {
      return null;
    }
  };
  if (a.role === "superadmin") return { role: "superadmin", name: a.name || "Super Admin", display: "Super Admin", location: "IBA" };
  if (a.role === "teamlead") return { role: "teamlead", name: a.name, display: "Team Lead — " + a.name, location: "IBA" };
  if (a.role === "teacher") {
    // v92: their own record comes from their view (a teacher's computer no longer reads the teachers' records);
    // a brand-new teacher whose view isn't written yet signs in with the sign-in's own name
    const v = (await get("views", a.view || "t-" + a.tid)) || {};
    const t = (v.cards || []).find((c) => c && String(c.id) === String(a.tid)) || (a.tid != null && a.name ? { id: a.tid, name: a.name } : null);
    if (!t) return null;
    const id = t.id != null ? t.id : a.tid;
    return { role: "teacher", id, name: t.name || a.name, display: "Teacher — " + (t.name || a.name), teacherId: id, teacherCode: t.code, location: t.location };
  }
  if (a.role === "parent") {
    const v = (await get("views", "p-" + a.pid)) || {};
    let kid = null;
    const sids = v.sids || [];
    const got = await Promise.all(sids.map((sid) => get("students", sid))); // v81.4: all at once (one after another before)
    sids.forEach((sid, i) => {
      const s = got[i];
      if (!kid && s && s.status !== "quit") kid = { ...s, id: s.id != null ? s.id : sid };
    });
    return { role: "parent", name: (kid && kid.parent) || a.name || "Parent", display: "Parent of " + ((kid && kid.name) || a.pid), parentId: a.pid, studentId: kid ? kid.id : null, studentName: kid ? kid.name : "", location: "USA" };
  }
  if (a.role === "staff") {
    let role = null;
    try {
      const q = await fb.db.collection("customRoles").where("name", "==", String(a.roleName || "")).get();
      role = q.docs[0] ? q.docs[0].data() : null;
    } catch (e) {}
    if (!role) return null;
    return { role: "custom:" + a.roleName, name: a.name, display: a.roleName + " — " + a.name, location: "IBA", customPermissions: role.permissions || {}, customRoleName: a.roleName };
  }
  return null;
};
const llqaFieldStyle = { width: "100%", padding: "10px 12px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 6, color: c.text, fontSize: 13, outline: "none", boxSizing: "border-box" };
const llqaSignLabel = (t) => React.createElement("label", { style: { display: "block", color: c.textSec, fontSize: 10, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 } }, t);
// v81.1: an eye button shows what was typed (and hides it again)
const LLQAEyeOff = (() => {
  try {
    window.__ICONS__["eye-off"] =
      window.__ICONS__["eye-off"] ||
      '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" /> <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /> <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /> <path d="m2 2 20 20" />';
  } catch (e) {}
  return makeIcon("eye-off");
})();
const LLQASecretField = ({ label, pin, value, onChange, onEnter }) => {
  const [show, setShow] = React.useState(false);
  const what = (show ? "Hide " : "Show ") + (pin ? "PIN" : "password");
  return React.createElement(
    "div",
    { style: { marginBottom: 12 } },
    llqaSignLabel(label),
    React.createElement(
      "div",
      { style: { display: "flex", alignItems: "stretch" } },
      React.createElement("input", {
        type: show ? "text" : "password",
        value: value || "",
        "aria-label": label,
        autoComplete: pin ? "off" : "current-password",
        inputMode: pin ? "numeric" : undefined,
        maxLength: pin ? 6 : 128,
        placeholder: pin ? "6-digit PIN" : "Password",
        spellCheck: false,
        onChange: (e) => onChange(pin ? String(e.target.value).replace(/\D/g, "").slice(0, 6) : e.target.value),
        onKeyDown: (e) => {
          if (e.key === "Enter" && onEnter) onEnter();
        },
        style: { ...llqaFieldStyle, flex: 1, minWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0, letterSpacing: pin ? 3 : 0 },
      }),
      React.createElement(
        "button",
        {
          type: "button",
          "aria-label": what,
          "aria-pressed": show,
          title: what,
          onClick: () => setShow(!show),
          style: { flex: "0 0 40px", display: "flex", alignItems: "center", justifyContent: "center", background: c.bgInput, border: "1px solid " + c.border, borderLeft: "none", borderTopRightRadius: 6, borderBottomRightRadius: 6, color: c.textSec, cursor: "pointer", padding: 0 },
        },
        React.createElement(show ? LLQAEyeOff : Eye, { size: 16 }),
      ),
    ),
  );
};
// a staff member signing in with a temporary password sets their own first
const LLQANewPassScreen = ({ v81, v81Set, error, onSave, onBack }) =>
  React.createElement(
    "div",
    { style: { minHeight: "100vh", background: c.bg, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "var(--font)" } },
    React.createElement(
      "div",
      { style: { width: "100%", maxWidth: 420, background: c.bgCard, border: "1px solid " + c.border, borderRadius: 14, padding: 24, boxShadow: c.shadow3d } },
      React.createElement("h3", { style: { color: c.text, fontSize: 15, margin: "0 0 6px", fontWeight: 700 } }, "Set your own password"),
      llqaSmall("You signed in with a temporary password. Choose your own now — only you will know it.", null, "i"),
      React.createElement("div", { style: { height: 12 } }),
      React.createElement(LLQASecretField, { label: "New password", value: v81.secret, onChange: (v) => v81Set({ secret: v }) }),
      React.createElement(LLQASecretField, { label: "The same password again", value: v81.secret2, onChange: (v) => v81Set({ secret2: v }), onEnter: onSave }),
      error ? React.createElement("div", { style: { color: c.danger, fontSize: 11, marginBottom: 10 } }, error) : null,
      React.createElement(Btn, { onClick: onSave, icon: Shield }, v81.busy ? "Saving…" : "Save and continue"),
      React.createElement("div", { style: { textAlign: "center", marginTop: 10 } }, React.createElement("button", { type: "button", onClick: onBack, style: { background: "none", border: "none", color: c.textSec, fontSize: 11, cursor: "pointer" } }, "Cancel and sign out")),
    ),
  );

/* ---------- v81: Settings → Sign-ins ---------- */
const LLQA_ACCT_KINDS = [
  ["parent", "Families"],
  ["teacher", "Teachers"],
  ["teamlead", "Team leads"],
  ["staff", "Staff (custom roles)"],
  ["superadmin", "Admins"],
];
// v91: a teacher by their code (what they type to sign in), not the record's inner number
const llqaAcctKeyLabel = (a) => {
  if (a.role === "teacher") {
    const t = ((LLQAApp.ctx && LLQAApp.ctx.teachers) || []).find((x) => x && a.tid != null && String(x.id) === String(a.tid));
    return t && t.code ? "Teacher code " + t.code : "Teacher " + (a.tid != null ? a.tid : "");
  }
  return a.role === "parent" ? a.pid || "" : a.role === "staff" ? a.roleName || "" : a.key === "owner" ? "owner" : "";
};
// a WhatsApp message with the sign-in (a family: their child's number; a teacher: theirs)
const llqaAcctSendItems = (a, pin) => {
  const ctx = LLQAApp.ctx || {};
  if (a.role === "parent") {
    const kid = (ctx.students || []).find((s) => s && llqaPidUp(s.parentId) === llqaPidUp(a.pid) && s.status !== "quit") || (ctx.students || []).find((s) => s && llqaPidUp(s.parentId) === llqaPidUp(a.pid));
    return kid ? [{ studentId: kid.id, template: "portalPin", extra: { pin } }] : [];
  }
  if (a.role === "teacher") {
    const t = (ctx.teachers || []).find((x) => x && String(x.id) === String(a.tid));
    return t ? [{ student: { name: t.name, parent: t.name, phone: t.phone || "", country: "Pakistan" }, template: "teacherPin", extra: { name: t.name, pin } }] : [];
  }
  const l = a.role === "teamlead" ? (ctx.teamLeads || []).find((x) => x && String(x.id) === String(a.tlid)) : null;
  return [{ student: { name: a.name, parent: a.name, phone: (l && l.phone) || "", country: "Pakistan" }, template: "staffPass", extra: { name: a.name, pin, role: a.role === "teamlead" ? "Team Lead Portal" : a.role === "staff" ? (a.roleName || "your role") + " (Custom)" : "Super Admin" } }];
};
const llqaAcctSend = (a, pin) => {
  const items = llqaAcctSendItems(a, pin);
  if (!items.length) return llqaToast({ kind: "warn", ttl: 8000, text: "No number to send it to — give the " + (llqaIsPinRole(a.role) ? "PIN" : "password") + " in person: " + pin });
  llqaOpen("queue", { title: "Sign-in — " + (a.name || a.key), items });
};
const llqaAcctMadeNotice = (spec, secret) => {
  const a = { ...spec, pid: spec.pid };
  const what = llqaIsPinRole(spec.role) ? "PIN " + secret : "temporary password " + secret;
  const who = spec.role === "parent" ? "the " + (spec.name || "family") + " family (" + spec.pid + ")" : spec.name;
  llqaToast({ kind: "info", key: "acct:" + spec.key, text: "🔑 Sign-in made for " + who + " — " + what + ".", actions: [{ label: "Send on WhatsApp", run: () => llqaAcctSend(a, secret) }, { label: "Sign-ins", run: () => llqaOpenSettings("users") }] });
};
const LLQASignInSettings = () => {
  const ctx = LLQAApp.ctx || {};
  const me = llqaAcct();
  const admin = !!me && me.role === "superadmin";
  const [more, setMore] = React.useState(60); // v100
  const [kind, setKind] = React.useState("parent");
  const [q, setQ] = React.useState("");
  const [show, setShow] = React.useState({});
  const [busy, setBusy] = React.useState("");
  const [add, setAdd] = React.useState(null); // {kind: "staff" | "admin", name, role}
  const [mine, setMine] = React.useState(null); // {old, n1, n2, msg}
  if (!me) return null;
  const pins = new Map((ctx.accountPins || []).filter((p) => p && p.id).map((p) => [String(p.id), p]));
  const all = (ctx.accounts || []).filter((a) => a && a.key && !a.spare); // v94.2: the emergency sign-in stands only in the owner's My Account
  const list = all
    .filter((a) => a.role === kind)
    .filter((a) => !q || (String(a.name) + " " + llqaAcctKeyLabel(a)).toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => String(x.name).localeCompare(String(y.name)));
  const missing = llqaAcctWant(ctx).length;
  const roles = (ctx.customRoles || []).map((r) => r && r.name).filter(Boolean);
  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy("");
    }
  };
  const reset = (a) =>
    run(a.key, async () => {
      if (a.role === "superadmin" && !(await llqaCodeFor("admins", "a new password for " + (a.name || "an admin")))) return; // v94
      const r = await llqaResetSecret(a.key);
      if (!r.ok) return llqaToast({ kind: "warn", ttl: 9000, text: r.error });
      llqaToast({ kind: "info", key: "acct:" + a.key, text: "🔑 New " + (llqaIsPinRole(a.role) ? "PIN" : "temporary password") + " for " + a.name + ": " + r.secret + (r.replaced ? " (the old sign-in no longer works)." : "."), actions: [{ label: "Send on WhatsApp", run: () => llqaAcctSend(a, r.secret) }] });
    });
  // v100: “Yes” in the question did nothing: the CRM's question calls back, it was waited for as an answer, so nobody's
  // sign-in could be switched off here
  const onoff = (a) => {
    const off = a.active !== false;
    const go = () =>
      run(a.key, async () => {
        if (a.role === "superadmin" && !(await llqaCodeFor("admins", (off ? "switching off " : "switching on ") + (a.name || "an admin")))) return; // v94
        const r = await llqaAcctActive(a.id, !off);
        if (!r.ok) return llqaToast({ kind: "warn", ttl: 9000, text: r.error });
        llqaToast({ kind: "info", ttl: 7000, text: "✓ " + (a.name || a.key) + "'s sign-in is switched " + (off ? "off: they can't sign in any more." : "on again.") });
      });
    if (!off) return go();
    llqaConfirm("Switch off " + a.name + "'s sign-in? They can't sign in until it's switched on again.", go, { yes: "Switch off", title: "Switch off a sign-in", danger: true });
  };
  const make = () =>
    run("add", async () => {
      const name = String((add && add.name) || "").trim();
      if (!name) return llqaToast({ kind: "warn", ttl: 6000, text: "Write the person's name." });
      const isAdmin = add.kind === "admin", isLead = add.kind === "teamlead";
      if (!isAdmin && !isLead && !add.role) return llqaToast({ kind: "warn", ttl: 6000, text: "Choose their role." });
      const key = llqaLoginKey(isAdmin ? "admin" : isLead ? "teamlead" : "staff", name);
      if (isAdmin && !(await llqaCodeFor("admins", "a new admin"))) return; // v94
      const spec = isAdmin ? { key, role: "superadmin", name } : isLead ? { key, role: "teamlead", name } : { key, role: "staff", name, roleName: add.role };
      const r = await llqaMakeAccount(spec);
      if (!r.ok) return llqaToast({ kind: "warn", ttl: 9000, text: r.error === "already" ? name + " already has a sign-in." : r.error });
      setAdd(null);
      llqaAcctMadeNotice(spec, r.secret);
    });
  const saveMine = async () => {
    if (!mine) return;
    const isPin = llqaIsPinRole(me.role);
    const bad = llqaPassProblem(mine.n1, isPin);
    if (bad) return setMine({ ...mine, msg: bad });
    if (mine.n1 !== mine.n2) return setMine({ ...mine, msg: "The two passwords are not the same." });
    const r = await llqaChangeOwnSecret(mine.old, mine.n1);
    if (!r.ok) return setMine({ ...mine, msg: r.error });
    setMine(null);
    llqaToast({ kind: "info", ttl: 6000, text: "✓ Your password is changed." });
  };
  const cell = (k, v, st) => React.createElement("td", { key: k, style: { padding: "7px 8px", borderBottom: "1px solid " + llqaAlpha(c.border, "55"), fontSize: 12, color: c.text, verticalAlign: "middle", ...(st || {}) } }, v);
  const field = (label, val, on, type) => React.createElement("input", { type: type || "text", value: val || "", "aria-label": label, placeholder: label, onChange: (e) => on(e.target.value), style: { ...llqaSelectStyle, minWidth: 150 } });
  return React.createElement(
    SettingCard,
    { title: "Sign-ins", icon: Shield, color: c.purple },
    llqaSmall("Everyone signs in with their own account: families and teachers with a 6-digit PIN, staff with a password. A teacher's or a family's computer loads only their own students. New teachers and families get a sign-in by themselves.", null, "about"),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "10px 0" } },
      React.createElement(LLQASelect, { value: kind, title: "Show", onChange: (e) => setKind(e.target.value), style: llqaSelectStyle }, LLQA_ACCT_KINDS.map(([k, l]) => React.createElement("option", { key: k, value: k }, l + " (" + all.filter((a) => a.role === k).length + ")"))),
      field("Search", q, setQ),
      missing ? React.createElement("span", { key: "miss", style: { fontSize: 11, color: c.warn } }, missing + " without a sign-in yet — made in a few seconds") : null,
      admin ? llqaMini("+ Team lead", () => setAdd({ kind: "teamlead", name: "" }), { key: "at" }) : null,
      admin ? llqaMini("+ Staff sign-in", () => setAdd({ kind: "staff", name: "", role: roles[0] || "" }), { key: "as" }) : null,
      admin ? llqaMini("+ Admin", () => setAdd({ kind: "admin", name: "" }), { key: "aa" }) : null,
      admin ? llqaMini("My Account", () => llqaOpenAccount(), { key: "cm" }) : llqaMini("Change my password", () => setMine({ old: "", n1: "", n2: "", msg: "" }), { key: "cm" }), // v94: an admin's own things are there
    ),
    add
      ? React.createElement(
          "div",
          { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: 10, border: "1px solid " + c.border, borderRadius: 8, marginBottom: 10 } },
          React.createElement("span", { key: "t", style: { fontSize: 12, fontWeight: 600, color: c.text } }, add.kind === "admin" ? "New admin" : add.kind === "teamlead" ? "New team lead" : "New staff sign-in"),
          field("Name", add.name, (v) => setAdd({ ...add, name: v })),
          add.kind === "staff"
            ? roles.length
              ? React.createElement(LLQASelect, { key: "r", value: add.role, title: "Role", onChange: (e) => setAdd({ ...add, role: e.target.value }), style: llqaSelectStyle }, roles.map((r) => React.createElement("option", { key: r, value: r }, r)))
              : llqaSmall("Make a custom role first (Settings → Roles).", c.warn, "nr")
            : null,
          llqaMini(busy === "add" ? "Making…" : "Make the sign-in", make, { key: "go", tone: "accent", disabled: busy === "add" }),
          llqaMini("Cancel", () => setAdd(null), { key: "x" }),
        )
      : null,
    mine
      ? React.createElement(
          "div",
          { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: 10, border: "1px solid " + c.border, borderRadius: 8, marginBottom: 10 } },
          field("Current password", mine.old, (v) => setMine({ ...mine, old: v }), "password"),
          field("New password", mine.n1, (v) => setMine({ ...mine, n1: v }), "password"),
          field("The same again", mine.n2, (v) => setMine({ ...mine, n2: v }), "password"),
          llqaMini("Save", saveMine, { key: "s", tone: "accent" }),
          llqaMini("Cancel", () => setMine(null), { key: "x" }),
          mine.msg ? llqaSmall(mine.msg, c.danger, "e") : null,
        )
      : null,
    React.createElement(
      "div",
      { style: { overflowX: "auto" } },
      React.createElement(
        "table",
        { style: { width: "100%", borderCollapse: "collapse" } },
        React.createElement("thead", null, React.createElement("tr", null, ["Name", "Sign-in", "PIN / password", "Status", ""].map((h) => React.createElement("th", { key: h, style: { textAlign: "left", fontSize: 10, color: c.textSec, padding: "6px 8px", textTransform: "uppercase", letterSpacing: 0.5 } }, h)))),
        React.createElement(
          "tbody",
          null,
          list.slice(0, more).map((a) => {
            const p = pins.get(String(a.id));
            const pin = p && p.pin ? String(p.pin) : "";
            const canPin = llqaIsPinRole(a.role) || admin;
            const isOwner = a.key === "owner";
            return React.createElement(
              "tr",
              { key: a.id },
              cell("n", a.name || "—"),
              cell("k", llqaAcctKeyLabel(a), { color: c.textSec }),
              cell(
                "p",
                !canPin || !pin
                  ? React.createElement("span", { style: { color: c.textMuted } }, isOwner || !llqaIsPinRole(a.role) ? (a.mustChange ? "temporary" : "their own") : "—")
                  : show[a.id]
                    ? React.createElement("span", { style: { fontFamily: "monospace", letterSpacing: 1 } }, pin)
                    : llqaMini("Show", () => setShow({ ...show, [a.id]: true }), { key: "sh" }),
              ),
              cell("s", a.active === false ? React.createElement("span", { style: { color: c.danger } }, "Switched off") : a.mustChange ? "Not used yet" : "Active"),
              cell(
                "a",
                React.createElement(
                  "div",
                  { style: { display: "flex", gap: 4, flexWrap: "wrap" } },
                  canPin && pin && a.active !== false ? llqaMini("Send", () => llqaAcctSend(a, pin), { key: "se", title: "Send it on WhatsApp" }) : null,
                  !isOwner && (llqaIsPinRole(a.role) || admin) ? llqaMini(busy === a.key ? "…" : llqaIsPinRole(a.role) ? "New PIN" : "New password", () => reset(a), { key: "re", disabled: busy === a.key }) : null,
                  admin && !isOwner ? llqaMini(a.active === false ? "Switch on" : "Switch off", () => onoff(a), { key: "of", tone: a.active === false ? "success" : "danger" }) : null,
                ),
              ),
            );
          }),
        ),
      ),
      list.length > more ? React.createElement("div", { key: "more", style: { display: "flex", gap: 8, alignItems: "center", marginTop: 8 } }, llqaMini("Show " + Math.min(60, list.length - more) + " more", () => setMore(more + 60), { key: "b" }), llqaSmall("Showing " + more + " of " + list.length + ". Search finds someone at once.", null, "t")) : null, // v100
      !list.length ? llqaSmall("None yet.", null, "none") : null,
    ),
  );
};

/* ============================================================
   v84 — Monthly Reports: the month on one page, closed by itself
   The Month Report puts a month's money (profit and loss, cash), students, teachers and classes, sales, procurement,
   what families owe and quality on one page, each number against last month, the same month last year and the
   targets. On the 1st the Autopilot closes the month before: its numbers are kept as they were (a later change to
   the records shows as "changed since it was closed"), and whoever can open the reports is told the summary. From the
   10th a target behind its pace is said once a day. Print / PDF and a CSV for Excel. 12-month trends.
   The earlier reports (Executive Overview … Leave Report) stay as they were.
   ============================================================ */
const llqaRepDoc = () => ((LLQAApp.ctx && LLQAApp.ctx.reportsDoc) || {});
const llqaRepSetDoc = (fn) => {
  const ctx = LLQAApp.ctx;
  if (typeof ctx.setReportsDoc !== "function") return false;
  ctx.setReportsDoc((prev) => fn(prev && typeof prev === "object" ? prev : {}));
  return true;
};
const LLQA_REP_TARGETS = [
  ["revenue", "Revenue (PKR)"],
  ["collected", "Money collected (PKR)"],
  ["net", "Net profit (PKR)"],
  ["newStudents", "New paying students"],
  ["collectionRate", "Collection rate, at least (%)"],
  ["churnMax", "Churn, at most (%)"],
];
// the targets for a month: the standing ones, with that month's own on top
const llqaRepTargets = (ym) => {
  const d = llqaRepDoc();
  const base = d.targets && typeof d.targets === "object" ? d.targets : {};
  const own = ((d.targetsByMonth || {})[ym]) || {};
  const out = {};
  LLQA_REP_TARGETS.forEach(([k]) => {
    const v = own[k] != null && own[k] !== "" ? own[k] : base[k];
    if (v != null && v !== "" && Number.isFinite(Number(v))) out[k] = Number(v);
  });
  return out;
};
const llqaRepYmNum = (ym) => parseInt(String(ym).slice(0, 4), 10) * 12 + parseInt(String(ym).slice(5, 7), 10) - 1;
const llqaRepMonthEnd = (ym) => llqaAddDays(llqaMonthAdd(ym, 1) + "-01", -1);
const llqaRepSafe = (fn, dflt) => {
  try {
    return fn();
  } catch (e) {
    return dflt;
  }
};
// everything one month's report shows — from the CRM's own records, money in PKR at your rates
const llqaRepMonth = (ym) => {
  const ctx = LLQAApp.ctx || {};
  const today = todayPK();
  const cur = today.slice(0, 7);
  const partial = ym === cur;
  const end = partial ? today : llqaRepMonthEnd(ym);
  const inM = (d) => llqaAtDay(d).slice(0, 7) === ym; // v100: a lead of 2 AM on the 1st is this month's
  const R = llqaFinRates();
  const back = llqaRepYmNum(cur) - llqaRepYmNum(ym);
  const out = { ym, end, partial, at: new Date().toISOString() };
  // money
  out.money = llqaRepSafe(() => {
    const pnl = llqaFinPnl(ym);
    const cash = llqaFinCash(ym);
    const other = Object.values(pnl.other || {}).reduce((a, v) => a + v, 0);
    return {
      revenue: Math.round(pnl.revenue),
      fees: Math.round(pnl.fees),
      other: Math.round(other),
      otherBy: pnl.other || {},
      salaries: Math.round(pnl.salaries),
      salariesEst: !!pnl.salariesEst,
      bills: Math.round(Object.values(pnl.cost || {}).reduce((a, v) => a + v, 0)),
      billsBy: pnl.cost || {},
      wo: Math.round(pnl.wo || 0),
      costs: Math.round(pnl.costAll),
      net: Math.round(pnl.net),
      margin: pnl.margin,
      cashIn: Math.round(cash.inAll),
      cashFees: Math.round(cash.inFees),
      cashOut: Math.round(cash.outAll),
      cashOutBy: cash.out || {},
      cashNet: Math.round(cash.net),
      rate: pnl.fees > 0 ? Math.round((cash.inFees / pnl.fees) * 1000) / 10 : null,
      missing: (pnl.missing || 0) + (cash.missing || 0),
    };
  }, null);
  // students (paying at the start, new paying, quits, churn, trials)
  out.students = llqaRepSafe(() => {
    if (back < 0 || back > 23) return null;
    const rv = llqaRevenue(Math.min(24, back + 1));
    const r = (rv.months || []).find((x) => x.ym === ym);
    if (!r) return null;
    const reasons = Object.entries(r.reasons || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => ({ k, n })); // (no list inside a list: Firestore refuses it)
    return { start: r.startActive, new: r.newPaid, quits: r.quits, quitPaid: r.quitPaid, end: Math.max(0, r.startActive + r.newPaid - r.quitPaid), churn: r.churn, won: r.trialsWon, lost: r.trialsLost, conv: r.conv, reasons, admitted: (ctx.students || []).filter((s) => s && inM(s.dor)).length };
  }, null);
  // teachers and classes
  out.teachers = llqaRepSafe(() => {
    const T = (ctx.teachers || []).filter(Boolean);
    const gone = (t) => llqaTeacherGone(t) || t.status === "quit";
    const working = T.filter((t) => (!llqaIsDay(t.joinDate) || t.joinDate <= end) && !(gone(t) && (!llqaIsDay(t.leftOn) || t.leftOn <= end)));
    const loaded = typeof llqaClsReady !== "function" || llqaClsReady(ym);
    let cls = null;
    if (loaded) {
      const rows = (llqaScorecards(ym) || []).filter((x) => x && x.scheduled > 0);
      const sum = (k) => rows.reduce((a, x) => a + (Number(x[k]) || 0), 0);
      const sch = sum("scheduled");
      const byPct = rows.slice().sort((a, b) => (b.loggedPct || 0) - (a.loggedPct || 0));
      cls = { scheduled: sch, logged: sum("logged"), absent: sum("absent"), covered: sum("covered"), leaveDays: sum("leaveDays"), pct: sch ? Math.round((sum("logged") / sch) * 100) : null, top: byPct.slice(0, 3).map((x) => ({ name: x.name, pct: x.loggedPct == null ? null : x.loggedPct })), low: byPct.length > 3 ? byPct.slice(-3).reverse().map((x) => ({ name: x.name, pct: x.loggedPct == null ? null : x.loggedPct })) : [] };
    }
    return { working: working.length, joined: T.filter((t) => inM(t.joinDate)).length, left: T.filter((t) => gone(t) && inM(t.leftOn)).length, cls };
  }, null);
  // sales (the Leads list)
  out.sales = llqaRepSafe(() => {
    const L = llqaLeads();
    const made = L.filter((l) => inM(l.createdAt));
    const st = (l) => llqaLeadStatus(l);
    const won = L.filter((l) => st(l) === "won" && inM(l.bookedAt || l.createdAt)).length;
    const lost = L.filter((l) => st(l) === "lost" && inM(l.lostAt || l.createdAt)).length;
    const by = {};
    made.forEach((l) => (by[l.source || "Other"] = (by[l.source || "Other"] || 0) + 1));
    return { leads: made.length, won, lost, rate: won + lost ? Math.round((won / (won + lost)) * 100) : null, bySource: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ k, n })) };
  }, null);
  // procurement (v83)
  out.procurement = llqaRepSafe(() => {
    if (typeof llqaPoMonth !== "function") return null;
    const P = (ctx.procPurchases || []).filter(Boolean);
    const by = {};
    let spend = 0;
    P.filter((p) => LLQA_PO_SPENT.includes(p.status) && llqaPoMonth(p) === ym).forEach((p) => {
      const v = llqaPoPKR(p, R) || 0;
      spend += v;
      by[p.category || "Other"] = (by[p.category || "Other"] || 0) + v;
    });
    const d = llqaProcDash();
    return { spend: Math.round(spend), byCat: Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, v: Math.round(v) })), received: P.filter((p) => p.status === "Received" && inM(p.receivedDate)).length, open: partial ? d.open + d.waiting : null, low: partial ? d.low : null };
  }, null);
  // what families owe the academy (today's ages: kept as they were when the month closes)
  out.owed = partial || ym === llqaMonthAdd(cur, -1) ? llqaRepSafe(() => {
    const o = llqaFinOwed(today);
    return { total: Math.round(o.total), buckets: o.buckets.map((v) => Math.round(v)), families: o.rows.length };
  }, null) : null;
  out.payables = partial || ym === llqaMonthAdd(cur, -1) ? llqaRepSafe(() => Math.round((ctx.apLiabilities || []).filter(Boolean).reduce((a, l) => a + (llqaToPKR(llqaApLeft(l), l.currency || "PKR", R).pkr || 0), 0)), null) : null;
  out.qc = llqaRepSafe(() => {
    const Q = (ctx.qcViolations || []).filter((v) => v && inM(v.date));
    return { cases: Q.length, fines: Q.reduce((a, v) => a + (Number(v.fine) || 0), 0) };
  }, null);
  return out;
};
// a closed month's numbers as they were kept; any other month from the records now
const llqaRepClosed = (ym) => ((llqaRepDoc().closes || {})[ym]) || null;
const llqaRepGet = (ym) => {
  const c0 = llqaRepClosed(ym);
  return c0 && c0.data ? c0.data : llqaRepMonth(ym);
};
// the numbers that differ between what was kept and the records now
const llqaRepChanged = (ym) => {
  const c0 = llqaRepClosed(ym);
  if (!c0 || !c0.data || !c0.data.money) return [];
  const now = llqaRepMonth(ym);
  const out = [];
  const cmp = (label, a, b, money) => {
    if (a == null || b == null) return;
    if (Math.abs(Number(a) - Number(b)) > (money ? Math.max(1, Math.abs(Number(a)) * 0.001) : 0)) out.push({ label, was: a, now: b, money });
  };
  cmp("Revenue", c0.data.money.revenue, now.money && now.money.revenue, true);
  cmp("Costs", c0.data.money.costs, now.money && now.money.costs, true);
  cmp("Money in", c0.data.money.cashIn, now.money && now.money.cashIn, true);
  cmp("Money out", c0.data.money.cashOut, now.money && now.money.cashOut, true);
  if (c0.data.students && now.students) {
    cmp("New paying students", c0.data.students.new, now.students.new);
    cmp("Quits", c0.data.students.quits, now.students.quits);
  }
  return out;
};
// what is kept is plain data: no undefined, no NaN (Firestore refuses them)
const llqaRepPlain = (x) => JSON.parse(JSON.stringify(x));
const llqaRepTrim = (closes) => {
  const keys = Object.keys(closes || {}).sort();
  const keep = keys.slice(-36);
  const out = {};
  keep.forEach((k) => (out[k] = closes[k]));
  return out;
};
// close a month: its numbers kept as they are now
const llqaRepClose = (ym, by) => {
  if (!llqaIsDay(ym + "-01") || ym >= todayPK().slice(0, 7)) return { ok: false, why: "Only a month that has ended is closed." };
  const data = llqaRepPlain(llqaRepMonth(ym));
  const ok = llqaRepSetDoc((d) => ({ ...d, closes: llqaRepTrim({ ...(d.closes || {}), [ym]: { at: new Date().toISOString(), by: by || llqaPayActor(), data } }) }));
  return ok ? { ok: true, data } : { ok: false, why: "The report can't be saved from here." };
};
// the Autopilot: on the 1st (or the first time after it) last month is closed — once, the same on every computer
const llqaRepCloseRun = () => {
  const ctx = LLQAApp.ctx;
  if (!ctx.user || typeof ctx.setReportsDoc !== "function") return false;
  if (llqaRepDoc().autoClose === false) return false;
  if (!llqaReadyFor(["students", "teachers", "arPayments", "apLiabilities", "leads", "procPurchases", "procInventory", "doc:data/finance", "doc:data/reports", "doc:data/payrollHistory", "dailyProgress"])) return false;
  const ym = llqaMonthAdd(todayPK().slice(0, 7), -1);
  if (llqaRepClosed(ym)) return false;
  // v95: nobody was in the CRM yet that month (the whole academy brought in on the 25th: "November closed, net Rs -673,000")
  if (![...(ctx.students || []), ...(ctx.teachers || [])].some((x) => x && (!llqaIsDay(String(x.addedAt || "").slice(0, 10)) || String(x.addedAt).slice(0, 7) <= ym))) return false;
  const m = llqaRepPlain(llqaRepMonth(ym));
  // a month from before the academy used the CRM (nothing in it) is not closed
  const any = (m.money && (m.money.revenue || m.money.cashIn || m.money.cashOut || m.money.bills)) || (m.students && (m.students.start || m.students.new || m.students.quits));
  if (!any) return false;
  return llqaRepSetDoc((d) => ((d.closes || {})[ym] ? d : { ...d, closes: llqaRepTrim({ ...(d.closes || {}), [ym]: { at: new Date().toISOString(), by: "Autopilot", data: m } }) }));
};
const llqaRepPct = (a, b) => (a == null || b == null || !Number(b) ? null : Math.round(((Number(a) - Number(b)) / Math.abs(Number(b))) * 1000) / 10);
const llqaRepDelta = (a, b, money) => {
  if (a == null || b == null) return "";
  const d = Number(a) - Number(b);
  if (!d) return "same";
  const p = llqaRepPct(a, b);
  return (d > 0 ? "▲ " : "▼ ") + (money ? llqaPKR(Math.abs(d)) : Math.abs(Math.round(d * 10) / 10)) + (p != null && money ? " (" + Math.abs(p) + "%)" : "");
};
// the summary said when a month closes (once on each computer)
const llqaRepSummary = (ym, m, prev) => {
  const mm = m.money || {};
  const pm = (prev && prev.money) || {};
  const st = m.students || {};
  const parts = [];
  if (mm.revenue != null) parts.push("revenue " + llqaPKR(mm.revenue) + (pm.revenue ? " (" + llqaRepDelta(mm.revenue, pm.revenue, true).replace(/ \(.*\)$/, "") + " on " + llqaMonthLabel(llqaMonthAdd(ym, -1)).slice(0, 3) + ")" : ""));
  if (mm.net != null) parts.push("net " + llqaPKR(mm.net) + (mm.margin != null ? " (" + llqaMarginText(mm.margin) + ")" : ""));
  if (mm.cashIn != null) parts.push("collected " + llqaPKR(mm.cashIn) + (mm.rate != null ? " (" + mm.rate + "% of billed)" : ""));
  if (st.new != null) parts.push("+" + st.new + " new paying, " + st.quits + " quit" + (st.churn != null ? " (churn " + st.churn + "%)" : ""));
  return "📈 " + llqaMonthLabel(ym) + " closed — " + parts.join(", ") + ".";
};
const llqaRepNotices = (state) => {
  const ctx = LLQAApp.ctx;
  const ym = llqaMonthAdd(todayPK().slice(0, 7), -1);
  const c0 = llqaRepClosed(ym);
  if (c0 && c0.data) {
    let seen = "";
    try {
      seen = localStorage.getItem("llqa_rep_seen_v1") || "";
    } catch (e) {}
    if (seen !== ym && state.repSeen !== ym && llqaDays(llqaAtDay(c0.at), todayPK()) <= 7) {
      state.repSeen = ym;
      try {
        localStorage.setItem("llqa_rep_seen_v1", ym);
      } catch (e) {}
      llqaToast({ kind: "info", key: "rep-close", text: llqaRepSummary(ym, c0.data, llqaRepGet(llqaMonthAdd(ym, -1))), actions: [{ label: "Open the report", run: () => llqaRepOpen(ym) }] });
    }
  }
  // a target behind its pace (from the 10th, once a day)
  const t = todayPK();
  const day = Number(t.slice(8, 10));
  if (day >= 10 && state.repPace !== t) {
    state.repPace = t;
    const cur = t.slice(0, 7);
    const tg = llqaRepTargets(cur);
    const m = llqaRepMonth(cur);
    const share = day / llqaYmDays(cur);
    const behind = [];
    if (tg.collected > 0 && m.money && m.money.cashIn < tg.collected * share * 0.85) behind.push("collected " + llqaPKR(m.money.cashIn) + " of " + llqaPKR(tg.collected));
    if (tg.newStudents > 0 && m.students && m.students.new < Math.floor(tg.newStudents * share * 0.85)) behind.push(m.students.new + " of " + tg.newStudents + " new paying students");
    if (behind.length) llqaToast({ kind: "info", key: "rep-pace", ttl: 30000, text: "🎯 " + llqaMonthLabel(cur) + " is behind its targets with " + llqaMany(llqaYmDays(cur) - day, "day") + " left: " + behind.join("; ") + ".", actions: [{ label: "Month Report", run: () => llqaRepOpen(cur) }] });
  }
  return ctx;
};
const llqaRepOpen = (ym) => {
  LLQAApp.repMonth = ym;
  if (typeof LLQAApp.repMonthSub === "function") LLQAApp.repMonthSub(ym);
  llqaGo("reports", "month");
};

/* ---------- the views ---------- */
const llqaRepRow = (label, a, b, opt) => {
  const o = opt || {};
  const f = (v) => (v == null ? "—" : o.money ? llqaPKR(v) : o.pct ? llqaMarginPct(v) : String(v));
  const far = o.pct && (Number(a) < -100 || Number(b) < -100); // v97
  return React.createElement(
    "tr",
    { key: o.key || label },
    llqaTd(React.createElement("span", { style: { fontWeight: o.bold ? 800 : 500, color: c.text, paddingLeft: o.indent ? 14 : 0 } }, label), "l"),
    llqaTd(React.createElement("span", { style: { fontWeight: o.bold ? 800 : 600, color: o.col || c.text, whiteSpace: "nowrap" } }, f(a)), "a", { textAlign: "right" }),
    llqaTd(f(b), "b", { textAlign: "right", color: c.textSec, whiteSpace: "nowrap" }),
    llqaTd(React.createElement("span", { style: { color: a == null || b == null || Number(a) === Number(b) ? c.textMuted : (Number(a) > Number(b)) === !o.lowGood ? c.success : c.danger, whiteSpace: "nowrap", fontSize: 11 } }, a == null || b == null || far ? "" : llqaRepDelta(a, b, o.money)), "d", { textAlign: "right" }),
  );
};
const llqaRepTable = (rows, ymA, ymB) => llqaTable(["", llqaMonthLabel(ymA), llqaMonthLabel(ymB), "Change"], rows.filter(Boolean));
const llqaRepKpi = (key, label, value, sub, opt) => {
  const o = opt || {};
  return React.createElement(
    "div",
    { key, style: { flex: "1 1 170px", background: c.bgCard, border: "1px solid " + (o.alert ? llqaAlpha(o.alert, "66") : c.border), borderRadius: 10, padding: "10px 12px", minWidth: 0 } },
    React.createElement("div", { style: { color: c.textSec, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 } }, label),
    React.createElement("div", { style: { color: o.col || c.text, fontSize: 20, fontWeight: 800, marginTop: 2 } }, value),
    sub ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 2 } }, sub) : null,
    o.target != null
      ? React.createElement(
          "div",
          { style: { marginTop: 6 } },
          React.createElement("div", { style: { height: 5, background: c.bgDeep, borderRadius: 3 } }, React.createElement("div", { style: { width: Math.max(0, Math.min(100, o.target)) + "%", height: 5, borderRadius: 3, background: o.target >= 100 ? c.success : o.target >= o.pace ? c.accent : c.warn } })),
          React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 3 } }, o.targetText),
        )
      : null,
  );
};
const LLQARepMonthView = ({ month }) => {
  const ctx = LLQAApp.ctx || {};
  const [err, setErr] = useState("");
  const ym = month || todayPK().slice(0, 7);
  const cur = todayPK().slice(0, 7);
  const prevYm = llqaMonthAdd(ym, -1);
  const lyYm = llqaMonthAdd(ym, -12);
  React.useEffect(() => {
    // older months' class records load on request
    if (typeof ctx.clsNeed === "function" && ym < llqaMonthAdd(cur, -1)) ctx.clsNeed(ym);
  }, [ym]);
  const closed = llqaRepClosed(ym);
  const m = llqaRepGet(ym);
  const p = llqaRepGet(prevYm);
  const ly = llqaRepSafe(() => llqaRepGet(lyYm), null);
  const lyAny = ly && ly.money && (ly.money.revenue || ly.money.cashIn);
  const tg = llqaRepTargets(ym);
  const changed = closed ? llqaRepChanged(ym) : [];
  const boss = !!ctx.user && ctx.user.role === "superadmin";
  const share = ym === cur ? Number(todayPK().slice(8, 10)) / llqaYmDays(ym) : 1;
  const M = m.money || {};
  const PM = (p && p.money) || {};
  const S = m.students || null;
  const PS = (p && p.students) || {};
  const T = m.teachers || null;
  const vs = (a, b, money) => (b != null && a != null ? llqaRepDelta(a, b, money).replace(/ \(.*\)$/, "") + " on " + llqaMonthLabel(prevYm).slice(0, 3) : "");
  const lyv = (a, b, money) => (lyAny && a != null && b != null ? llqaRepDelta(a, b, money).replace(/ \(.*\)$/, "") + " on " + llqaMonthLabel(lyYm) : "");
  const tgt = (k, v, money, max) => {
    if (!(tg[k] > 0) || v == null) return {};
    const pct = max ? (v <= tg[k] ? 100 : Math.round((tg[k] / v) * 100)) : Math.round((v / tg[k]) * 100);
    const what = k === "newStudents" ? "target " + tg[k] + " new" : k === "churnMax" ? "target at most " + tg[k] + "%" : k === "collectionRate" ? "target " + tg[k] + "% collected" : "target " + llqaPKR(tg[k]);
    return { target: pct, pace: Math.round(share * 100), targetText: what + " · " + pct + "%" + (ym === cur && !max ? (pct >= Math.round(share * 100) ? " · on pace" : " · behind pace") : "") };
  };
  const closeNow = (again) => {
    const r = llqaRepClose(ym);
    if (!r.ok) return setErr(r.why);
    setErr("");
    llqaToast({ kind: "info", ttl: 6000, text: "✓ " + llqaMonthLabel(ym) + (again ? " closed again with today's numbers." : " closed — its numbers are kept as they are now.") });
  };
  const status = ym > cur ? "A month still to come" : ym === cur ? "In progress — to " + llqaDateLabel(todayPK()) : closed ? "Closed " + (llqaDateLabel(llqaAtDay(closed.at)) || "") + " by " + (closed.by || "—") : "Not closed yet";
  const kpis = [
    llqaRepKpi("rev", "Revenue", M.revenue == null ? "—" : llqaPKR(M.revenue), [vs(M.revenue, PM.revenue, true), lyv(M.revenue, ly && ly.money && ly.money.revenue, true)].filter(Boolean).join(" · ") || "fees billed for the month + other income", tgt("revenue", M.revenue, true)),
    llqaRepKpi("in", "Collected", M.cashIn == null ? "—" : llqaPKR(M.cashIn), [M.rate != null ? M.rate + "% of the month's fees" : "", vs(M.cashIn, PM.cashIn, true)].filter(Boolean).join(" · "), tg.collected > 0 ? tgt("collected", M.cashIn, true) : tgt("collectionRate", M.rate)),
    llqaRepKpi("cost", "Costs", M.costs == null ? "—" : llqaPKR(M.costs), (M.salariesEst ? "salaries estimated · " : "") + vs(M.costs, PM.costs, true)),
    llqaRepKpi("net", "Net profit", M.net == null ? "—" : llqaPKR(M.net), [llqaMarginText(M.margin), vs(M.net, PM.net, true)].filter(Boolean).join(" · "), { col: M.net < 0 ? c.danger : null, ...tgt("net", M.net, true) }),
    S ? llqaRepKpi("stu", "Paying students", S.end, "started with " + S.start + " · +" + S.new + " new · −" + S.quitPaid + " left", tgt("newStudents", S.new)) : null,
    S ? llqaRepKpi("churn", "Churn", S.churn == null ? "—" : S.churn + "%", S.quits + " quit" + (PS.churn != null ? " · " + llqaRepDelta(S.churn, PS.churn) + " pts on " + llqaMonthLabel(prevYm).slice(0, 3) : ""), { col: tg.churnMax > 0 && S.churn > tg.churnMax ? c.danger : null, ...tgt("churnMax", S.churn, false, true) }) : null,
    m.sales ? llqaRepKpi("sales", "Leads", m.sales.leads, m.sales.won + " won · " + m.sales.lost + " lost" + (m.sales.rate != null ? " · " + m.sales.rate + "% won" : "")) : null,
    T && T.cls ? llqaRepKpi("cls", "Classes logged", T.cls.pct == null ? "—" : T.cls.pct + "%", T.cls.logged + " of " + T.cls.scheduled + " · " + T.cls.covered + " covered") : null,
    m.procurement ? llqaRepKpi("proc", "Procurement spend", llqaPKR(m.procurement.spend), m.procurement.received + " order" + (m.procurement.received === 1 ? "" : "s") + " received") : null,
    m.owed ? llqaRepKpi("owed", "Owed by families", llqaPKR(m.owed.total), m.owed.families + " famil" + (m.owed.families === 1 ? "y" : "ies") + (m.owed.buckets[3] ? " · " + llqaPKR(m.owed.buckets[3]) + " over 90 days" : ""), { alert: m.owed.buckets[3] ? c.danger : null }) : null,
  ].filter(Boolean);
  const sec = (key, title, kids) => llqaCard([React.createElement("div", { key: "h", style: { fontWeight: 800, color: c.text, marginBottom: 8 } }, title), ...kids], { key });
  const money = (label, a, b, o) => llqaRepRow(label, a, b, { money: true, ...(o || {}) });
  const cats = [...new Set([...Object.keys(M.billsBy || {}), ...Object.keys(PM.billsBy || {})])];
  const outCats = [...new Set([...Object.keys(M.cashOutBy || {}), ...Object.keys(PM.cashOutBy || {})])];
  const othCats = [...new Set([...Object.keys(M.otherBy || {}), ...Object.keys(PM.otherBy || {})])];
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      React.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
        llqaMini("◀", () => llqaRepOpen(prevYm), { key: "p", title: "The month before" }),
        React.createElement("span", { style: { fontWeight: 800, color: c.text, fontSize: 15 } }, llqaMonthLabel(ym)),
        ym < cur ? llqaMini("▶", () => llqaRepOpen(llqaMonthAdd(ym, 1)), { key: "n", title: "The month after" }) : null,
        llqaPill(status, closed ? c.success : ym === cur ? c.accent : c.textSec, null, "st"),
        changed.length ? llqaPill("changed since it was closed", c.warn, null, "ch") : null,
      ),
      React.createElement(
        "div",
        { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
        llqaMini("🖨 Print / PDF", () => llqaRepPrint(ym), { key: "pr", big: true }),
        llqaMini("⬇ Export", () => llqaRepCsv(ym), { key: "ex", big: true }),
        boss && ym < cur && !closed ? llqaMini("Close the month", () => closeNow(false), { key: "cl", big: true, solid: true, tone: "accent" }) : null,
        boss && closed && changed.length ? llqaMini("Close again with today's numbers", () => closeNow(true), { key: "rc", big: true }) : null,
      ),
    ),
    err ? React.createElement("div", { style: { color: c.danger, fontSize: 12, marginBottom: 8 } }, err) : null,
    changed.length
      ? llqaCard(React.createElement("div", { style: { fontSize: 12, color: c.text } }, "Changed in the records since " + llqaMonthLabel(ym) + " was closed: " + changed.map((x) => x.label + " " + (x.money ? llqaPKR(x.was) + " → " + llqaPKR(x.now) : x.was + " → " + x.now)).join(" · ") + ". The report shows the numbers as closed" + (boss ? "; “Close again” keeps today's." : ".")), { border: c.warn, key: "chg" })
      : null,
    React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 } }, kpis),
    React.createElement(
      "div",
      { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: 12 } },
      sec("pnl", "Profit and loss", [
        llqaRepTable(
          [
            money("Fees billed for the month", M.fees, PM.fees),
            ...othCats.map((k) => money(k, (M.otherBy || {})[k] || 0, (PM.otherBy || {})[k] || 0, { indent: true, key: "o" + k })),
            money("Revenue", M.revenue, PM.revenue, { bold: true }),
            money("Salaries" + (M.salariesEst ? " (estimated)" : ""), M.salaries, PM.salaries, { lowGood: true }),
            ...cats.map((k) => money(k, (M.billsBy || {})[k] || 0, (PM.billsBy || {})[k] || 0, { indent: true, lowGood: true, key: "c" + k })),
            M.wo || PM.wo ? money("Fees written off", M.wo, PM.wo, { lowGood: true }) : null,
            money("Costs", M.costs, PM.costs, { bold: true, lowGood: true }),
            money("Net profit", M.net, PM.net, { bold: true, col: M.net < 0 ? c.danger : c.success }),
            llqaRepRow("Margin", M.margin, PM.margin, { pct: true }),
          ],
          ym,
          prevYm,
        ),
        M.missing ? llqaSmall(M.missing + " amount" + (M.missing === 1 ? "" : "s") + " in a currency with no rate are left out (Settings → Payment Gateways).", c.warn, "miss") : null,
      ]),
      sec("cash", "Cash — money in and out", [
        llqaRepTable(
          [
            money("Fees received", M.cashFees, PM.cashFees),
            money("Money in", M.cashIn, PM.cashIn, { bold: true }),
            ...outCats.map((k) => money(k, (M.cashOutBy || {})[k] || 0, (PM.cashOutBy || {})[k] || 0, { indent: true, lowGood: true, key: "x" + k })),
            money("Money out", M.cashOut, PM.cashOut, { bold: true, lowGood: true }),
            money("Net cash", M.cashNet, PM.cashNet, { bold: true, col: M.cashNet < 0 ? c.danger : c.success }),
            llqaRepRow("Collection rate (of fees billed)", M.rate, PM.rate, { pct: true }),
          ],
          ym,
          prevYm,
        ),
      ]),
      S
        ? sec("stu", "Students", [
            llqaRepTable(
              [
                llqaRepRow("Paying at the start", S.start, PS.start),
                llqaRepRow("New paying", S.new, PS.new),
                llqaRepRow("Admitted (any course)", S.admitted, PS.admitted),
                llqaRepRow("Quit", S.quits, PS.quits, { lowGood: true }),
                llqaRepRow("Paying at the end", S.end, PS.end, { bold: true }),
                llqaRepRow("Churn", S.churn, PS.churn, { pct: true, lowGood: true }),
                llqaRepRow("Trials won", S.won, PS.won),
                llqaRepRow("Trials lost", S.lost, PS.lost, { lowGood: true }),
              ],
              ym,
              prevYm,
            ),
            S.reasons && S.reasons.length ? llqaSmall("Why they left: " + S.reasons.map((x) => x.k + " (" + x.n + ")").join(", "), null, "rs") : null,
          ])
        : null,
      T
        ? sec("tch", "Teachers and classes", [
            llqaRepTable(
              [
                llqaRepRow("Teachers working", T.working, p && p.teachers ? p.teachers.working : null),
                llqaRepRow("Joined", T.joined, p && p.teachers ? p.teachers.joined : null),
                llqaRepRow("Left", T.left, p && p.teachers ? p.teachers.left : null, { lowGood: true }),
                T.cls ? llqaRepRow("Classes scheduled", T.cls.scheduled, p && p.teachers && p.teachers.cls ? p.teachers.cls.scheduled : null) : null,
                T.cls ? llqaRepRow("Classes logged", T.cls.pct, p && p.teachers && p.teachers.cls ? p.teachers.cls.pct : null, { pct: true }) : null,
                T.cls ? llqaRepRow("Student absences", T.cls.absent, p && p.teachers && p.teachers.cls ? p.teachers.cls.absent : null, { lowGood: true }) : null,
                T.cls ? llqaRepRow("Covered by a substitute", T.cls.covered, p && p.teachers && p.teachers.cls ? p.teachers.cls.covered : null) : null,
                T.cls ? llqaRepRow("Teachers' leave days", T.cls.leaveDays, p && p.teachers && p.teachers.cls ? p.teachers.cls.leaveDays : null, { lowGood: true }) : null,
              ],
              ym,
              prevYm,
            ),
            T.cls && T.cls.top.length ? llqaSmall("Most classes logged: " + T.cls.top.map((x) => x.name + " " + (x.pct == null ? "—" : x.pct + "%")).join(", ") + (T.cls.low.length ? " · fewest: " + T.cls.low.map((x) => x.name + " " + (x.pct == null ? "—" : x.pct + "%")).join(", ") : ""), null, "tl") : !T.cls ? llqaSmall("This month's class records are loading…", null, "ld") : null,
          ])
        : null,
      m.sales
        ? sec("sales", "Sales (Leads)", [
            llqaRepTable(
              [
                llqaRepRow("New leads", m.sales.leads, p && p.sales ? p.sales.leads : null),
                llqaRepRow("Won", m.sales.won, p && p.sales ? p.sales.won : null),
                llqaRepRow("Lost", m.sales.lost, p && p.sales ? p.sales.lost : null, { lowGood: true }),
                llqaRepRow("Won of those decided", m.sales.rate, p && p.sales ? p.sales.rate : null, { pct: true }),
              ],
              ym,
              prevYm,
            ),
            m.sales.bySource.length ? llqaSmall("Where they came from: " + m.sales.bySource.map((x) => x.k + " " + x.n).join(", "), null, "src") : null,
          ])
        : null,
      m.procurement
        ? sec("proc", "Procurement", [
            llqaRepTable([money("Spend (approved and further)", m.procurement.spend, p && p.procurement ? p.procurement.spend : null, { lowGood: true }), ...m.procurement.byCat.map((x) => money(x.k, x.v, p && p.procurement ? ((p.procurement.byCat || []).find((y) => y && y.k === x.k) || { v: 0 }).v : null, { indent: true, lowGood: true, key: "p" + x.k })), llqaRepRow("Orders received", m.procurement.received, p && p.procurement ? p.procurement.received : null)], ym, prevYm),
            m.procurement.open != null ? llqaSmall("Now: " + m.procurement.open + " request" + (m.procurement.open === 1 ? "" : "s") + " and orders open · " + m.procurement.low + " item" + (m.procurement.low === 1 ? "" : "s") + " low on stock", null, "now") : null,
          ])
        : null,
      m.owed
        ? sec("owed", "Owed by families" + (closed ? " (when it was closed)" : " (today)"), [
            llqaTable(["How late", "Owed"], LLQA_AGE_NAMES.map((n, i) => React.createElement("tr", { key: n }, llqaTd(n, "n"), llqaTd(React.createElement("span", { style: { fontWeight: 700, color: i === 3 && m.owed.buckets[i] ? c.danger : c.text } }, llqaPKR(m.owed.buckets[i])), "v", { textAlign: "right" })))),
            llqaSmall("Total " + llqaPKR(m.owed.total) + " · " + m.owed.families + " famil" + (m.owed.families === 1 ? "y" : "ies") + (m.payables != null ? " · the academy owes its vendors " + llqaPKR(m.payables) : ""), null, "t"),
          ])
        : null,
      m.qc ? sec("qc", "Quality", [llqaRepTable([llqaRepRow("Cases", m.qc.cases, p && p.qc ? p.qc.cases : null, { lowGood: true }), llqaRepRow("Fines", m.qc.fines, p && p.qc ? p.qc.fines : null, { money: true })], ym, prevYm)]) : null,
    ),
    React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 6 } }, "Money in PKR at your rates (Settings → Payment Gateways) · revenue is the fees billed for the month (+ other income); money in is what was received in it · " + (closed ? "closed numbers are kept as they were" : ym === cur ? "the month closes by itself on the 1st" : "closed by the Autopilot on the 1st when it has records")),
  );
};
// 12 months to the month chosen
const LLQARepTrendsView = ({ month }) => {
  const ym = month || todayPK().slice(0, 7);
  const yms = [];
  for (let i = 11; i >= 0; i--) yms.push(llqaMonthAdd(ym, -i));
  const cur = todayPK().slice(0, 7);
  const rows = yms.filter((x) => x <= cur).map((x) => {
    const m = llqaRepGet(x);
    const M = m.money || {};
    const S = m.students || {};
    return { ym: x, closed: !!llqaRepClosed(x), revenue: M.revenue, costs: M.costs, net: M.net, margin: M.margin, cashIn: M.cashIn, rate: M.rate, start: S.start, new: S.new, quits: S.quits, churn: S.churn, end: S.end };
  });
  const maxV = Math.max(1, ...rows.map((r) => Math.max(Math.abs(r.revenue || 0), Math.abs(r.costs || 0))));
  const bar = (v, col) => React.createElement("div", { style: { height: 6, borderRadius: 3, background: col, width: Math.round((Math.abs(v || 0) / maxV) * 100) + "%", minWidth: v ? 2 : 0 } });
  const sumOf = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 } },
      llqaStat("Revenue, 12 months", llqaPKR(sumOf("revenue")), null, null, "r"),
      llqaStat("Net profit, 12 months", llqaPKR(sumOf("net")), sumOf("revenue") > 0 ? llqaMarginText(Math.round((sumOf("net") / sumOf("revenue")) * 1000) / 10) : null, sumOf("net") < 0 ? c.danger : null, "n"),
      llqaStat("Collected, 12 months", llqaPKR(sumOf("cashIn")), null, null, "c"),
      llqaStat("New paying · quit", sumOf("new") + " · " + sumOf("quits"), null, null, "s"),
    ),
    llqaCard(
      [
        React.createElement("div", { key: "h", style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8, flexWrap: "wrap" } }, React.createElement("span", { style: { fontWeight: 800, color: c.text } }, "Month by month"), llqaMini("⬇ Export", () => llqaCsv("Monthly-Trends-" + ym + ".csv", [["Month", "Revenue (PKR)", "Costs (PKR)", "Net (PKR)", "Margin %", "Collected (PKR)", "Collection rate %", "Paying at start", "New paying", "Quit", "Churn %", "Paying at end", "Closed"], ...rows.map((r) => [r.ym, r.revenue, r.costs, r.net, r.margin, r.cashIn, r.rate, r.start, r.new, r.quits, r.churn, r.end, r.closed ? "yes" : ""])]), { key: "x" })),
        llqaTable(
          ["Month", "Revenue / costs", "Net", "Collected", "Students", "Churn"],
          rows.slice().reverse().map((r) =>
            React.createElement(
              "tr",
              { key: r.ym },
              llqaTd([React.createElement("div", { key: "m", style: { fontWeight: 700, color: c.text, cursor: "pointer" }, onClick: () => llqaRepOpen(r.ym) }, llqaMonthLabel(r.ym)), r.closed ? llqaSmall("closed", c.success, "c") : r.ym === cur ? llqaSmall("in progress", c.accent, "p") : null], "m"),
              llqaTd(React.createElement("div", { style: { minWidth: 160 } }, React.createElement("div", { style: { fontSize: 11, color: c.text } }, llqaPKR(r.revenue) + " / " + llqaPKR(r.costs)), bar(r.revenue, c.accent), React.createElement("div", { style: { height: 3 } }), bar(r.costs, c.warn)), "r"),
              llqaTd(React.createElement("span", { style: { fontWeight: 700, color: (r.net || 0) < 0 ? c.danger : c.success, whiteSpace: "nowrap" } }, llqaPKR(r.net) + (r.margin != null ? " · " + llqaMarginPct(r.margin) : "")), "n"),
              llqaTd(llqaPKR(r.cashIn) + (r.rate != null ? " · " + r.rate + "%" : ""), "c", { whiteSpace: "nowrap" }),
              llqaTd(r.start == null ? "—" : r.start + " → " + r.end + " (+" + r.new + " / −" + r.quits + ")", "s", { whiteSpace: "nowrap" }),
              llqaTd(r.churn == null ? "—" : r.churn + "%", "ch"),
            ),
          ),
        ),
      ],
      { key: "t" },
    ),
  );
};
const LLQARepTargetsView = ({ month }) => {
  const ctx = LLQAApp.ctx || {};
  const ym = month || todayPK().slice(0, 7);
  const boss = !!ctx.user && ctx.user.role === "superadmin";
  const d = llqaRepDoc();
  const [f, setF] = useState(null);
  const [err, setErr] = useState("");
  const base = d.targets || {};
  const own = (d.targetsByMonth || {})[ym] || {};
  const form = f || { base: Object.fromEntries(LLQA_REP_TARGETS.map(([k]) => [k, base[k] != null ? String(base[k]) : ""])), own: Object.fromEntries(LLQA_REP_TARGETS.map(([k]) => [k, own[k] != null ? String(own[k]) : ""])), autoClose: d.autoClose !== false };
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null && Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)]));
  const save = () => {
    if (!boss) return;
    const ok = llqaRepSetDoc((x) => ({ ...x, targets: clean(form.base), targetsByMonth: { ...(x.targetsByMonth || {}), [ym]: clean(form.own) }, autoClose: !!form.autoClose, targetsBy: llqaPayActor(), targetsAt: new Date().toISOString() }));
    if (!ok) return setErr("The targets can't be saved from here.");
    setF(null);
    setErr("");
    llqaToast({ kind: "info", ttl: 5000, text: "✓ Targets saved." });
  };
  const closes = Object.entries(d.closes || {}).sort((a, b) => b[0].localeCompare(a[0]));
  const tg = llqaRepTargets(ym);
  return React.createElement(
    "div",
    null,
    boss
      ? llqaCard(
          [
            React.createElement("div", { key: "h", style: { fontWeight: 800, color: c.text, marginBottom: 6 } }, "Targets"),
            llqaSmall("Every month's targets, and " + llqaMonthLabel(ym) + "'s own where they differ (empty: the standing one). The Month Report shows each number against its target; from the 10th a target behind its pace is said once a day.", null, "x"),
            React.createElement(
              "div",
              { key: "g", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0 10px", marginTop: 10 } },
              ...LLQA_REP_TARGETS.flatMap(([k, label]) => [
                React.createElement(Inp, { key: k + "b", label: label + " — every month", type: "number", value: form.base[k], onChange: (v) => setF({ ...form, base: { ...form.base, [k]: v } }) }),
                React.createElement(Inp, { key: k + "o", label: label + " — " + llqaMonthLabel(ym) + " only", type: "number", value: form.own[k], onChange: (v) => setF({ ...form, own: { ...form.own, [k]: v } }) }),
              ]),
            ),
            React.createElement("label", { key: "a", style: { display: "flex", gap: 8, alignItems: "center", color: c.text, fontSize: 12, margin: "4px 0 12px" } }, React.createElement("input", { type: "checkbox", checked: !!form.autoClose, onChange: (e) => setF({ ...form, autoClose: e.target.checked }) }), "Close each month by itself on the 1st (its numbers kept as they were) and tell the summary"),
            err ? React.createElement("div", { key: "e", style: { color: c.danger, fontSize: 12, marginBottom: 8 } }, err) : null,
            React.createElement("div", { key: "b", style: { display: "flex", gap: 8 } }, llqaMini("✓ Save targets", save, { key: "s", big: true, solid: true, tone: "success" }), f ? llqaMini("Cancel", () => setF(null), { key: "x", big: true }) : null),
          ],
          { key: "t" },
        )
      : llqaCard(React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "The Super Admin sets the targets. " + llqaMonthLabel(ym) + ": " + (Object.keys(tg).length ? LLQA_REP_TARGETS.filter(([k]) => tg[k] != null).map(([k, l]) => l + " " + tg[k]).join(" · ") : "none set") + "."), { key: "t" }),
    llqaCard(
      [
        React.createElement("div", { key: "h", style: { fontWeight: 800, color: c.text, marginBottom: 8 } }, "Closed months"),
        closes.length
          ? React.createElement(
              "div",
              { key: "t" },
              llqaTable(
                ["Month", "Closed", "Revenue", "Net", "Collected", ""],
                closes.map(([k, v]) => {
                  const M = (v && v.data && v.data.money) || {};
                  return React.createElement(
                    "tr",
                    { key: k },
                    llqaTd(React.createElement("span", { style: { fontWeight: 700, color: c.text } }, llqaMonthLabel(k)), "m"),
                    llqaTd((llqaDateLabel(llqaAtDay(v.at)) || "—") + " · " + (v.by || "—"), "c"),
                    llqaTd(llqaPKR(M.revenue), "r"),
                    llqaTd(llqaPKR(M.net), "n"),
                    llqaTd(llqaPKR(M.cashIn), "i"),
                    llqaTd(llqaMini("Open", () => llqaRepOpen(k), { key: "o" }), "a"),
                  );
                }),
              ),
            )
          : React.createElement("div", { key: "e", style: { color: c.textSec, fontSize: 12 } }, "No month closed yet — the Autopilot closes last month on the 1st (when it has records); the Super Admin can close an ended month from its Month Report."),
      ],
      { key: "c" },
    ),
  );
};
// the report printed (or saved as PDF from the print window)
const llqaRepPrint = (ym) => {
  const m = llqaRepGet(ym);
  const p = llqaRepGet(llqaMonthAdd(ym, -1));
  const closed = llqaRepClosed(ym);
  const tg = llqaRepTargets(ym);
  const M = m.money || {};
  const PM = (p && p.money) || {};
  const f = (v, money, pct) => (v == null ? "—" : money ? llqaPKR(v) : pct ? llqaMarginPct(v) : String(v));
  const row = (label, a, b, money, pct, bold) => "<tr><td>" + (bold ? "<b>" : "") + escHTML(label) + (bold ? "</b>" : "") + "</td><td style='text-align:right'>" + escHTML(f(a, money, pct)) + "</td><td style='text-align:right'>" + escHTML(f(b, money, pct)) + "</td><td style='text-align:right'>" + escHTML(a == null || b == null || (pct && (a < -100 || b < -100)) ? "" : llqaRepDelta(a, b, money)) + "</td></tr>";
  const table = (title, rows) => "<h2>" + escHTML(title) + "</h2><table><thead><tr><th></th><th style='text-align:right'>" + escHTML(llqaMonthLabel(ym)) + "</th><th style='text-align:right'>" + escHTML(llqaMonthLabel(llqaMonthAdd(ym, -1))) + "</th><th style='text-align:right'>Change</th></tr></thead><tbody>" + rows.join("") + "</tbody></table>";
  const S = m.students;
  const PS = (p && p.students) || {};
  const T = m.teachers;
  const PT = (p && p.teachers) || {};
  const html =
    "<div class='muted'>" + escHTML(llqaAcademy()) + "</div><h1>Monthly Report — " + escHTML(llqaMonthLabel(ym)) + "</h1>" +
    "<div class='muted'>" + escHTML(m.partial ? "In progress, to " + (llqaDateLabel(m.end) || m.end) : closed ? "Closed " + (llqaDateLabel(llqaAtDay(closed.at)) || "") + " by " + (closed.by || "") : "Not closed") + " · money in PKR at the academy's rates</div>" +
    table("Profit and loss", [row("Fees billed for the month", M.fees, PM.fees, true), row("Other income", M.other, PM.other, true), row("Revenue", M.revenue, PM.revenue, true, false, true), row("Salaries" + (M.salariesEst ? " (estimated)" : ""), M.salaries, PM.salaries, true), row("Bills", M.bills, PM.bills, true), row("Fees written off", M.wo, PM.wo, true), row("Costs", M.costs, PM.costs, true, false, true), row("Net profit", M.net, PM.net, true, false, true), row("Margin", M.margin, PM.margin, false, true)]) +
    table("Cash", [row("Fees received", M.cashFees, PM.cashFees, true), row("Money in", M.cashIn, PM.cashIn, true, false, true), row("Money out", M.cashOut, PM.cashOut, true, false, true), row("Net cash", M.cashNet, PM.cashNet, true, false, true), row("Collection rate (of fees billed)", M.rate, PM.rate, false, true)]) +
    (S ? table("Students", [row("Paying at the start", S.start, PS.start), row("New paying", S.new, PS.new), row("Quit", S.quits, PS.quits), row("Paying at the end", S.end, PS.end, false, false, true), row("Churn", S.churn, PS.churn, false, true), row("Trials won", S.won, PS.won), row("Trials lost", S.lost, PS.lost)]) : "") +
    (T ? table("Teachers and classes", [row("Teachers working", T.working, PT.working), row("Joined", T.joined, PT.joined), row("Left", T.left, PT.left), ...(T.cls ? [row("Classes scheduled", T.cls.scheduled, PT.cls && PT.cls.scheduled), row("Classes logged", T.cls.pct, PT.cls && PT.cls.pct, false, true), row("Covered by a substitute", T.cls.covered, PT.cls && PT.cls.covered)] : [])]) : "") +
    (m.sales ? table("Sales (Leads)", [row("New leads", m.sales.leads, p && p.sales && p.sales.leads), row("Won", m.sales.won, p && p.sales && p.sales.won), row("Lost", m.sales.lost, p && p.sales && p.sales.lost)]) : "") +
    (m.procurement ? table("Procurement", [row("Spend", m.procurement.spend, p && p.procurement && p.procurement.spend, true), row("Orders received", m.procurement.received, p && p.procurement && p.procurement.received)]) : "") +
    (m.owed ? "<h2>Owed by families</h2><table><tbody>" + LLQA_AGE_NAMES.map((n, i) => "<tr><td>" + escHTML(n) + "</td><td style='text-align:right'>" + escHTML(llqaPKR(m.owed.buckets[i])) + "</td></tr>").join("") + "<tr><td><b>Total</b></td><td style='text-align:right'><b>" + escHTML(llqaPKR(m.owed.total)) + "</b></td></tr></tbody></table>" : "") +
    (Object.keys(tg).length ? "<h2>Targets</h2><table><tbody>" + LLQA_REP_TARGETS.filter(([k]) => tg[k] != null).map(([k, l]) => "<tr><td>" + escHTML(l) + "</td><td style='text-align:right'>" + escHTML(String(tg[k])) + "</td></tr>").join("") + "</tbody></table>" : "") +
    "<p class='muted' style='margin-top:24px'>Printed " + escHTML(llqaDateLabel(todayPK()) || todayPK()) + " by " + escHTML(llqaPayActor()) + "</p>";
  return llqaPrintDoc("Monthly Report " + llqaMonthLabel(ym), html, true);
};
// the report as a CSV (opens in Excel)
const llqaRepCsv = (ym) => {
  const m = llqaRepGet(ym);
  const p = llqaRepGet(llqaMonthAdd(ym, -1));
  const rows = [["Section", "Item", llqaMonthLabel(ym), llqaMonthLabel(llqaMonthAdd(ym, -1))]];
  const add = (sec, obj, pobj, keys) => keys.forEach(([k, label]) => rows.push([sec, label, obj ? obj[k] : "", pobj ? pobj[k] : ""]));
  add("Money (PKR)", m.money, p && p.money, [["fees", "Fees billed"], ["other", "Other income"], ["revenue", "Revenue"], ["salaries", "Salaries"], ["bills", "Bills"], ["wo", "Fees written off"], ["costs", "Costs"], ["net", "Net profit"], ["margin", "Margin %"], ["cashFees", "Fees received"], ["cashIn", "Money in"], ["cashOut", "Money out"], ["cashNet", "Net cash"], ["rate", "Collection rate %"]]);
  Object.entries((m.money && m.money.billsBy) || {}).forEach(([k, v]) => rows.push(["Bills by category (PKR)", k, Math.round(v), Math.round(((p && p.money && p.money.billsBy) || {})[k] || 0)]));
  add("Students", m.students, p && p.students, [["start", "Paying at the start"], ["new", "New paying"], ["admitted", "Admitted"], ["quits", "Quit"], ["end", "Paying at the end"], ["churn", "Churn %"], ["won", "Trials won"], ["lost", "Trials lost"]]);
  add("Teachers", m.teachers, p && p.teachers, [["working", "Working"], ["joined", "Joined"], ["left", "Left"]]);
  if (m.teachers && m.teachers.cls) add("Classes", m.teachers.cls, p && p.teachers && p.teachers.cls, [["scheduled", "Scheduled"], ["logged", "Logged"], ["pct", "Logged %"], ["absent", "Student absences"], ["covered", "Covered"], ["leaveDays", "Teachers' leave days"]]);
  add("Sales", m.sales, p && p.sales, [["leads", "New leads"], ["won", "Won"], ["lost", "Lost"], ["rate", "Won %"]]);
  add("Procurement", m.procurement, p && p.procurement, [["spend", "Spend (PKR)"], ["received", "Orders received"]]);
  if (m.owed) LLQA_AGE_NAMES.forEach((n, i) => rows.push(["Owed by families (PKR)", n, m.owed.buckets[i], ""]));
  add("Quality", m.qc, p && p.qc, [["cases", "Cases"], ["fines", "Fines"]]);
  return llqaCsv("Monthly-Report-" + ym + ".csv", rows);
};
