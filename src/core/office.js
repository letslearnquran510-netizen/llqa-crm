/* ============================================================
   v95 — what the CRM tells the office by itself, and what several switches in Settings really do now:
   teachers who haven't signed in or came late, new students added by somebody else, yesterday in one look, notices on
   the desktop, the family discount, the most students a teacher should have.
   ============================================================ */
const llqaSetOn = (k) => (((LLQAApp.ctx || {}).appSettings) || {})[k] !== false;
const llqaLsGet = (k, d) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v == null ? d : v;
  } catch (e) {
    return d;
  }
};
const llqaLsPut = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
};

/* ---------- who isn't in ---------- */
const LLQA_NOTIN_MIN = 10; // minutes after the start
// the teachers of this person (all, or a team lead's own) whose office day is on now → {no: not signed in, late: came late}
const llqaNotIn = (u, nowMs) => {
  const ctx = LLQAApp.ctx || {}, set = ctx.appSettings || {}, view = llqaAttView();
  const out = { no: [], late: [], back: [] };
  (ctx.teachers || []).forEach((t) => {
    if (!t || t.id == null || (u.role === "teamlead" && !llqaIsLeadOf(u, t))) return;
    const { o, od } = llqaOfficeDayAt(t, set, nowMs);
    if (!od || od.after < 0 || od.after > od.len) return;
    if (llqaTeacherGone(t) && !(llqaIsDay(t.leftOn) && t.leftOn >= od.date)) return;
    const recs = view[String(t.id)] || [], rec = recs.find((h) => h && h.date === od.date);
    if (rec) {
      if (rec.status === "Late" && Number(rec.lateMin) > 0 && !rec.offDay) out.late.push({ t, date: od.date, min: Number(rec.lateMin), at: rec.checkIn });
      // v100: at work on a day of their approved leave: their classes are with substitutes
      const lv = llqaHm2m(rec.checkIn) != null && !llqaIsLeaveDay(rec) ? llqaLeaveOn(t, od.date) : null;
      if (lv && lv.status === "approved" && !lv.halfDay && !lv._syn) out.back.push({ t, date: od.date, lv });
      return;
    }
    if (od.after < LLQA_NOTIN_MIN || (llqaIsDay(t.joinDate) && t.joinDate > od.date) || llqaShiftChg(t, od.date)) return;
    if (!llqaFirstIn(t, recs) || !llqaWorkDay(t, od.date, set).ok || llqaLeaveOn(t, od.date)) return;
    out.no.push({ t, date: od.date, min: od.after, o });
  });
  return out;
};
const llqaTeacherWa = (t, text) => {
  const digits = t && t.phone ? llqaPhone(t.phone, "Pakistan") : "";
  if (!digits) return llqaToast({ kind: "info", ttl: 7000, text: "No phone number for " + ((t && t.name) || "this teacher") + " — add it in Teachers." });
  llqaWhatsApp(digits, text, { kind: "teacher", teacherId: t.id, name: t.name });
};
const llqaNotInRun = (state, nowMs) => {
  const u = LLQAApp.ctx.user;
  if (!u || !(u.role === "superadmin" || u.role === "teamlead" || llqaCanMarkAll(u))) return;
  if (!llqaReadyFor(["teachers", "leaves", "doc:settings/preferences", "doc:settings/calendar"]) || !llqaAttReady()) return;
  const seen = state.notIn || (state.notIn = new Set());
  const { no, late, back } = llqaNotIn(u, nowMs || llqaNowMs());
  back.filter((x) => !seen.has("b" + x.lv.id + ":" + x.date) && llqaCanMarkLeave(u, x.t, null)).forEach((x) => {
    seen.add("b" + x.lv.id + ":" + x.date);
    llqaToast({
      kind: "notin", key: "back-" + x.lv.id,
      text: "👋 " + x.t.name + " signed in, but is on leave until " + llqaDateLabel(x.lv.to || x.lv.from) + ". Their classes are with substitutes until you end the leave.",
      actions: [{ label: "End the leave…", run: () => llqaOpen("leaveEdit", x.lv.from >= x.date ? { id: x.lv.id, how: "cancelled" } : { id: x.lv.id, how: x.lv.pay === "unpaid" ? "unpaid" : "paid", to: llqaAddDays(x.date, -1) }) }],
    });
  });
  const team = u.role === "teamlead" ? "Your team — " : "";
  const say = (list, k, on, make) => {
    const key = (x) => k + x.t.id + ":" + x.date;
    const fresh = on && list.some((x) => !seen.has(key(x)));
    list.forEach((x) => seen.add(key(x)));
    if (fresh) llqaToast(make(list));
  };
  say(no, "n", llqaSetOn("notifyAttendance"), (l) => ({
    kind: "notin", key: "notin",
    text: "⏰ " + (team ? team + "not" : "Not") + " signed in yet: " + l.slice(0, 5).map((x) => x.t.name + " (" + x.o.shift + ", since " + llqaHm12(x.o.start) + ")").join(", ") + (l.length > 5 ? " and " + (l.length - 5) + " more" : "") + ".",
    actions: [
      ...(l.length === 1 ? [{ label: "WhatsApp", tone: "success", run: () => llqaTeacherWa(l[0].t, "Assalamu alaikum " + l[0].t.name + ", your shift started at " + llqaHm12(l[0].o.start) + " and you haven't signed in to the CRM yet. Is everything all right?") }] : []),
      ...(llqaCanOpen("attendance") ? [{ label: "Attendance", run: () => llqaGo("attendance") }] : []),
    ],
  }));
  say(late, "l", llqaSetOn("notifyTeacherLate"), (l) => ({
    kind: "late", key: "late",
    text: "🕐 " + (team ? team + "came" : "Came") + " late: " + l.slice(0, 5).map((x) => x.t.name + " " + x.min + " min (" + llqaHm12(x.at) + ")").join(", ") + (l.length > 5 ? " and " + (l.length - 5) + " more" : "") + ".",
    actions: llqaCanOpen("attendance") ? [{ label: "Attendance", run: () => llqaGo("attendance") }] : [],
  }));
};
// teachers with a sign-in who have never used it, from the day after they were added (nobody marks them absent until then)
const llqaNeverIn = (today) => {
  const ctx = LLQAApp.ctx || {}, view = llqaAttView();
  const have = new Set((ctx.accounts || []).filter((a) => a && a.role === "teacher" && a.active !== false).map((a) => String(a.tid != null ? a.tid : "")));
  return (ctx.teachers || []).filter((t) => t && !llqaTeacherGone(t) && have.has(String(t.id)) && llqaIsDay(t.addedAt) && t.addedAt < today && !(llqaIsDay(t.joinDate) && t.joinDate >= today) && !llqaFirstIn(t, view[String(t.id)]));
};

/* ---------- a new student added by somebody else ---------- */
const llqaNewStuRun = () => {
  const ctx = LLQAApp.ctx || {}, u = ctx.user;
  if (!u || u.role !== "superadmin" || !llqaSetOn("notifyNewEnroll") || !llqaReadyFor(["students", "doc:settings/preferences"])) return;
  const me = llqaPayActor(), from = llqaAddDays(todayPK(), -1);
  const list = (ctx.students || []).filter((s) => s && s.status !== "quit" && s.addedBy && s.addedBy !== me && String(s.addedAt || "") >= from);
  const was = llqaLsGet("llqa_new_seen", []), seen = new Set(Array.isArray(was) ? was : []);
  const fresh = list.filter((s) => !seen.has(String(s.id)));
  if (!fresh.length) return;
  llqaLsPut("llqa_new_seen", list.map((s) => String(s.id)));
  const by = [...new Set(fresh.map((s) => s.addedBy))].join(", ");
  llqaToast({
    kind: "newstu", key: "newstu",
    text: fresh.length === 1
      ? "🆕 New student: " + fresh[0].name + " — " + llqaCourseOf(fresh[0]) + (fresh[0].teacher && fresh[0].teacher !== "Unassigned" ? " with " + fresh[0].teacher : ", no classes yet") + (llqaInTrial(fresh[0]) ? ", trial" : "") + ". Added by " + by + "."
      : "🆕 " + fresh.length + " new students: " + llqaFew(fresh.map((s) => s.name), 5) + ". Added by " + by + ".",
    actions: [{ label: "Students", run: () => llqaGo("students") }],
  });
};

/* ---------- a day in one look ---------- */
const llqaDayLook = (date) => {
  const ctx = LLQAApp.ctx || {}, today = todayPK(), teachers = ctx.teachers || [], students = (ctx.students || []).filter(Boolean);
  const nowMin = llqaNowPkMin();
  const c0 = { total: 0, held: 0, absent: 0, excused: 0, missing: [], none: [], ahead: 0 };
  llqaClassesOn(date, teachers, students, ctx.dailyProgress || []).forEach((it) => {
    if (!it || !it.stu) return;
    const from = llqaStuFrom(it.stu);
    if (from && date < from) return;
    const k = llqaClassState(it, date, nowMin).k;
    if (["leave", "quit", "holiday", "off"].includes(k)) return;
    c0.total++;
    if (k === "logged") c0.held++;
    else if (k === "absent") c0.absent++;
    else if (k === "excused") c0.excused++;
    else if (k === "missing") c0.missing.push(it);
    else if (k === "upcoming" || k === "now") c0.ahead++;
    else c0.none.push(it); // no teacher took it
  });
  const view = llqaAttView(), tt = { in: 0, late: [], absent: [], leave: [], fines: 0 };
  teachers.forEach((t) => {
    const r = t && (view[String(t.id)] || []).find((h) => h && h.date === date);
    if (!r) return;
    if (r.status === "Present" || r.status === "Late" || r.status === "Half Day") tt.in++;
    if (r.status === "Late") tt.late.push(t.name + " " + (Number(r.lateMin) || 0) + " min");
    if (r.status === "Absent") tt.absent.push(t.name);
    if (r.status === "On Leave") tt.leave.push(t.name);
    tt.fines += Number(r.fine) || 0;
  });
  const on = (v) => String(v || "").slice(0, 10) === date;
  const pays = (ctx.arPayments || []).filter((p) => p && on(p.paidDate) && Number(p.amount) > 0), byCur = {};
  pays.forEach((p) => (byCur[p.currency || "USD"] = (byCur[p.currency || "USD"] || 0) + Number(p.amount)));
  const names = (f) => students.filter(f).map((s) => s.name);
  const look = {
    date, cls: c0, teachers: tt, pays: { n: pays.length, byCur },
    added: names((s) => s.addedAt === date && s.status !== "quit"),
    paying: names((s) => on(s.convertedAt)),
    left: names((s) => s.status === "quit" && on(s.qDate)),
    leads: (ctx.leads || []).filter((l) => l && Date.parse(l.createdAt) > 0 && llqaPkDate(Date.parse(l.createdAt)) === date).length,
    cases: (ctx.qcViolations || []).filter((v) => v && on(v.date)).length,
  };
  // what waits now
  const wait = [], put = (n, one, many, go) => n && wait.push([n + " " + (n === 1 ? one : many), go]);
  const owed = {};
  let over = 0;
  if (llqaCanOpen("sales") || llqaCanOpen("ar"))
    students.forEach((s) => {
      const cy = s.status === "quit" ? null : llqaFeeCycle(s, ctx.arPayments, today);
      if (!cy || !cy.owed.length) return;
      over++;
      owed[cy.cur] = (owed[cy.cur] || 0) + cy.owed.reduce((a, m) => a + m.left, 0);
    });
  if (over) wait.push([over + " famil" + (over === 1 ? "y owes" : "ies owe") + " " + llqaMoney(owed), ["sales", "fees"]]);
  put((ctx.parentRequests || []).filter((r) => r && r.status === "pending").length, "request of a family", "requests of families", ["sales", "requests"]);
  put((ctx.leaves || []).filter((l) => l && String(l.status || "pending") === "pending").length, "leave request of a teacher", "leave requests of teachers", ["teachers", "leave"]);
  if (llqaCanOpen("sales") && llqaCanManage())
    try {
      put(llqaAutopilot().length, "follow-up message is due", "follow-up messages are due", ["sales", "autopilot"]);
    } catch (e) {}
  look.wait = wait;
  look.todayCls = date === today ? null : llqaClassesOn(today, teachers, students, ctx.dailyProgress || []).filter((it) => it && it.stu && !it.onLeave && !it.quit && !it.holiday && !it.off).length;
  look.empty = !c0.total && !tt.in && !tt.absent.length && !pays.length && !look.added.length && !look.paying.length && !look.left.length && !look.leads;
  return look;
};
// [heading, [lines]] — the same words on screen, on paper and on WhatsApp
const llqaDayLines95 = (x) => {
  const few = (l, n) => llqaFew(l, n || 6), k = x.cls, T = x.teachers;
  const byT = new Map();
  k.missing.forEach((it) => byT.set(it.by || it.teacher, (byT.get(it.by || it.teacher) || 0) + 1));
  return [
    ["Classes", !k.total ? ["No classes on this day."] : [
      k.held + " of " + k.total + " held" + (k.ahead ? ", " + k.ahead + " still to come" : ""),
      k.absent ? k.absent + " student" + (k.absent === 1 ? " was" : "s were") + " absent" + (k.excused ? ", " + k.excused + " excused" : "") : k.excused ? k.excused + " excused" : "",
      k.missing.length ? k.missing.length + " not logged: " + few([...byT].sort((a, b) => b[1] - a[1]).map(([n, v]) => n + " " + v)) : "",
      k.none.length ? k.none.length + " without a teacher: " + few(k.none.map((it) => it.stu.name)) : "",
    ]],
    ["Teachers", !T.in && !T.absent.length && !T.leave.length ? ["Nothing in attendance."] : [
      T.in + " signed in" + (T.late.length ? ", " + T.late.length + " late: " + few(T.late) : ""),
      T.absent.length ? T.absent.length + " absent: " + few(T.absent) : "",
      T.leave.length ? T.leave.length + " on leave: " + few(T.leave) : "",
      T.fines ? "Fines " + llqaRs(T.fines) : "",
    ]],
    ["Students", [
      x.added.length ? x.added.length + " new: " + few(x.added) : "",
      x.paying.length ? x.paying.length + " became paying: " + few(x.paying) : "",
      x.left.length ? x.left.length + " left: " + few(x.left) : "",
      x.leads ? x.leads + " new lead" + (x.leads === 1 ? "" : "s") : "",
      x.cases ? x.cases + " quality case" + (x.cases === 1 ? "" : "s") : "",
    ]],
    ["Fees received", [x.pays.n ? llqaMoney(x.pays.byCur) + " (" + x.pays.n + " payment" + (x.pays.n === 1 ? "" : "s") + ")" : "None recorded."]],
    ["Waiting now", [x.todayCls != null ? x.todayCls + " class" + (x.todayCls === 1 ? "" : "es") + " today" : "", ...x.wait.map((w) => w[0])]],
  ].map(([h, l]) => [h, l.filter(Boolean)]).filter(([, l]) => l.length);
};
const llqaDayName95 = (d) => {
  try {
    return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  } catch (e) {
    return d;
  }
};
const LLQADayLookWin = ({ date, onClose }) => {
  const today = todayPK();
  const [d, setD] = useState(llqaIsDay(date) ? date : llqaAddDays(today, -1));
  const [copied, setCopied] = useState(false);
  if (!llqaCanOpen("reports")) return llqaShell("The day in one look", "", React.createElement("div", { style: { color: c.text, fontSize: 13 } }, "This is for the people who can open Monthly Reports."), [llqaMini("Close", onClose, { key: "c", big: true })], { onClose, width: 420 }); // it shows the fees
  const x = llqaDayLook(d), lines = llqaDayLines95(x);
  const text = () => llqaAcademy() + "\n" + llqaDayName95(d) + "\n\n" + lines.map(([h, l]) => "*" + h + "*\n" + l.map((t) => "• " + t).join("\n")).join("\n\n");
  const print = () =>
    llqaPrintDoc("Day report " + d, "<div class='muted'>" + escHTML(llqaAcademy()) + "</div><h1>" + escHTML(llqaDayName95(d)) + "</h1>" + lines.map(([h, l]) => "<h2>" + escHTML(h) + "</h2><ul>" + l.map((t) => "<li>" + escHTML(t) + "</li>").join("") + "</ul>").join("") + "<p class='muted'>Printed " + escHTML(llqaDateLabel(today) || today) + " by " + escHTML(llqaPayActor()) + "</p>", true);
  const go = (to) => () => (onClose(), llqaGo(to[0], to[1]));
  return llqaShell(
    "The day in one look",
    llqaDayName95(d) + (d === today ? " (so far)" : ""),
    React.createElement(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: 12 } },
      React.createElement(
        "div",
        { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } },
        llqaMini("‹ Day before", () => setD(llqaAddDays(d, -1)), { key: "b" }),
        llqaMini("Next day ›", () => setD(llqaAddDays(d, 1)), { key: "n", disabled: d >= today }),
        d !== today ? llqaMini("Today so far", () => setD(today), { key: "t" }) : null,
      ),
      lines.map(([h, l]) =>
        React.createElement(
          "div",
          { key: h, style: { background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 10, padding: "10px 12px" } },
          React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 700, marginBottom: 4 } }, h),
          l.map((t, i) => {
            const w = h === "Waiting now" ? x.wait.find((y) => y[0] === t) : null;
            return React.createElement(
              "div",
              { key: i, style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", color: c.textSec, fontSize: 12.5, lineHeight: 1.6 } },
              React.createElement("span", null, t),
              w && llqaCanOpen(w[1][0]) ? llqaMini("Open", go(w[1]), { key: "o" }) : null,
            );
          }),
        ),
      ),
    ),
    [
      llqaMini("Print", print, { key: "p", big: true }),
      llqaMini(copied ? "✓ Copied" : "Copy", async () => (await llqaCopyText(text()), setCopied(true), setTimeout(() => setCopied(false), 2000)), { key: "c", big: true }),
      llqaMini("Send on WhatsApp", () => {
        try {
          window.open("https://wa.me/?text=" + encodeURIComponent(text()), "_blank", "noopener");
        } catch (e) {}
      }, { key: "w", big: true, tone: "success", solid: true, title: "WhatsApp opens with the text; you choose who gets it" }),
    ],
    { onClose, width: 560 },
  );
};
Object.assign(LLQA_MODALS3, { daylook: LLQADayLookWin });
LLQA_OFFICE_WINS.add("daylook");
// each morning (once a day on each computer): yesterday, to the people who see the reports
const llqaDayLookRun = () => {
  const ctx = LLQAApp.ctx || {}, u = ctx.user;
  if (!u || !llqaCanManage() || !llqaCanOpen("reports") || !llqaSetOn("notifyDailyReport")) return;
  const today = todayPK(), key = "llqa_day_look";
  if (llqaLsGet(key, "") === today) return;
  if (!llqaReadyFor(["students", "teachers", "arPayments", "leaves", "parentRequests", "leads", "doc:settings/preferences", "doc:settings/calendar"]) || !llqaAttReady() || !llqaClsReady()) return;
  llqaLsPut(key, today);
  const d = llqaAddDays(today, -1), x = llqaDayLook(d);
  if (x.empty) return;
  const k = x.cls, T = x.teachers;
  llqaToast({
    kind: "daylook", key: "daylook",
    text: "📋 Yesterday: " + [
      k.total ? k.held + " of " + k.total + " classes held" : "", k.missing.length ? k.missing.length + " not logged" : "", T.late.length ? T.late.length + " teacher" + (T.late.length === 1 ? "" : "s") + " late" : "", T.absent.length ? T.absent.length + " absent" : "",
      x.added.length ? x.added.length + " new student" + (x.added.length === 1 ? "" : "s") : "", x.left.length ? x.left.length + " left" : "", x.pays.n ? llqaMoney(x.pays.byCur) + " received" : "",
    ].filter(Boolean).join(" · ") + ".",
    actions: [{ label: "See the day", run: () => llqaOpen("daylook", { date: d }) }],
  });
};

/* ---------- notices on the desktop ---------- */
// The CRM is often behind other windows. When this computer allows it, a notice that needs somebody also shows as a
// notice of Windows / macOS; nothing goes through any other service
const LLQADesk = {
  can: () => typeof window !== "undefined" && "Notification" in window,
  on: () => LLQADesk.can() && Notification.permission === "granted" && llqaLsGet("llqa_desk", false) === true,
  show: (text, tag) => {
    try {
      const n = new Notification("LLQA CRM", { body: llqaStripEmoji(String(text || "")).slice(0, 240), tag: "llqa-" + (tag || Date.now()) });
      n.onclick = () => {
        try {
          window.focus();
          n.close();
        } catch (e) {}
      };
      return true;
    } catch (e) {
      return false;
    }
  },
  // short confirmations ("✓ Saved") are for the person at the screen; the rest only while the CRM isn't in front
  push: (t) => {
    if (!t || (t.ttl && !t.desk) || !LLQADesk.on() || !llqaSetOn("pushEnabled") || !(document.hidden || !document.hasFocus())) return;
    LLQADesk.show(t.text, t.key || t.kind);
  },
  allow: async () => {
    if (!LLQADesk.can()) return "This browser has no desktop notices.";
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (p !== "granted") return "The browser refused. Press the lock next to the address, allow Notifications, and try again.";
    llqaLsPut("llqa_desk", true);
    LLQADesk.show("Notices of the CRM will show here.", "test");
    return "";
  },
};
const LLQADeskRow = () => {
  const [, again] = useState(0);
  const [err, setErr] = useState("");
  const on = LLQADesk.on();
  return React.createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 } },
    on
      ? llqaMini("On here — switch off", () => (llqaLsPut("llqa_desk", false), again((n) => n + 1)), { key: "f" })
      : llqaMini("Allow on this computer", async () => (setErr(await LLQADesk.allow()), again((n) => n + 1)), { key: "a", tone: "accent" }),
    err ? React.createElement("div", { role: "alert", style: { color: c.danger, fontSize: 10, maxWidth: 220, textAlign: "right" } }, err) : null,
  );
};

/* ---------- the family discount (Settings → Fees & Pricing) ---------- */
const llqaFamPct = (n) => {
  const s = (LLQAApp.ctx || {}).appSettings || {}, num = (v, d) => (v === "" || v == null || !(Number(v) >= 0) ? d : Math.min(90, Number(v)));
  if (n >= 3 && s.familyDiscount3 !== false) return num(s.familyDiscount3Pct, 15);
  return n >= 2 && s.familyDiscount2 !== false ? num(s.familyDiscount2Pct, 10) : 0;
};
// for a fee being typed: {n children of this family, pct, full, fee} — or null
const llqaFamOffer = (f) => {
  const ctx = LLQAApp.ctx || {}, list = ctx.students || [];
  const sib = f && f._siblingOf != null ? list.find((s) => s && String(s.id) === String(f._siblingOf)) : null;
  const fam = new Map(llqaFamilyOf(sib ? { ...f, phone: f.phone || sib.phone, country: f.country || sib.country, parentId: sib.parentId } : f, list).map((s) => [llqaNameKey(s.name), s]));
  if (sib) fam.set(llqaNameKey(sib.name), sib);
  fam.delete(llqaNameKey(f && f.name)); // the same child's other course isn't another child
  const n = fam.size + 1, pct = llqaFamPct(n);
  if (n < 2 || !pct) return null;
  const u = llqaUsualFee(f.course), full = Number(f._feeFull) || Number(f.fee_amount) || Number(u && u.amount) || 0;
  if (!(full > 0)) return { n, pct, full: 0, fee: 0 };
  return { n, pct, full, fee: Math.round(full * (100 - pct)) / 100, currency: String(f.fee_amount || "").trim() ? f.currency : (u && u.currency) || f.currency };
};
// what is kept with the student: the full fee and the discount, while the discounted fee is the one saved
const llqaFamFields = (f, was) => {
  const full = Number(f && f._feeFull) || 0, fee = Number(f && f.fee_amount) || 0;
  if (full > fee && fee > 0) return { feeFull: full, famPct: Math.round((1 - fee / full) * 100) };
  return was && was.famPct && fee !== Number(was.fee_amount) ? { feeFull: "", famPct: "" } : {};
};
const llqaFamNote = (s) => (s && s.famPct && s.feeFull ? " (" + s.famPct + "% family discount, full fee " + s.feeFull + ")" : "");
const LLQAFamOffer = ({ f, set }) => {
  const x = llqaFamOffer(f);
  if (!x) return null;
  const line = (kids) => React.createElement("div", { style: { marginTop: -6, marginBottom: 8, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", color: c.textSec, fontSize: 11 } }, kids);
  const who = x.n + " children in this family";
  if (!x.full) return line("Family discount " + x.pct + "% (" + who + "): type the full fee first.");
  if (Number(f._feeFull) > 0 && Number(f.fee_amount) === x.fee) return line(["✓ " + x.pct + "% family discount: " + x.full + " → " + x.fee + " " + (f.currency || ""), llqaMini("Undo", () => set({ ...f, fee_amount: String(x.full), _feeFull: "" }), { key: "u" })]);
  return line([llqaMini("Family discount " + x.pct + "%: " + x.fee + " " + (x.currency || ""), () => set({ ...f, fee_amount: String(x.fee), currency: x.currency || f.currency, _feeFull: String(x.full) }), { key: "d", tone: "success", title: who }), React.createElement("span", { key: "w" }, who)]);
};

/* ---------- the most students one teacher should have (Settings → Academic) ---------- */
const llqaMaxStu = () => Math.max(0, parseInt((((LLQAApp.ctx || {}).appSettings) || {}).maxStudentsPerTeacher, 10) || 0);
const llqaStuCount = (t, except) => {
  const ids = new Set(), quit = new Set(((LLQAApp.ctx || {}).students || []).filter((s) => s && s.status === "quit").map((s) => String(s.id)));
  llqaBookedList((LLQAApp.ctx || {}).teachers || []).forEach((b) => {
    if (String(b.teacherId) !== String(t.id) || !b.cell || !b.cell.s) return;
    const id = b.cell.sid != null && b.cell.sid !== "" ? String(b.cell.sid) : llqaNameKey(b.cell.s);
    if (id !== String(except == null ? "" : except) && !quit.has(id)) ids.add(id);
  });
  return ids.size;
};

/* ---------- the first steps (the Dashboard of an academy that has just begun) ---------- */
const LLQAStartCard = () => {
  const ctx = LLQAApp.ctx || {}, s = ctx.appSettings || {};
  const [off, setOff] = useState(() => llqaLsGet("llqa_start_off", false) === true);
  if (off || !ctx.user || ctx.user.role !== "superadmin" || !["teachers", "students", "doc:settings/preferences"].every((n) => LLQACloud.ready(n))) return null;
  const T = (ctx.teachers || []).length, S = (ctx.students || []).length, inn = (ctx.teachers || []).filter((t) => t && llqaIsDay(t.firstIn)).length;
  if (T && S && inn) return null;
  const fees = Object.values(s.courseFees || {}).some((f) => f && Number(f.amount) > 0), rates = Object.keys(llqaRates(s)).length > 0;
  const steps = [
    [T > 0, "Teachers", T ? T + " in the CRM" : "Bring in your list from Excel or Google Sheets, or add them one by one.", [["Import", () => llqaOpen("importPeople", { kind: "teachers" })], ["Add one", () => llqaGo("teachers")]]],
    [S > 0, "Students", S ? S + " in the CRM" : "After the teachers: their classes go into the Timetable, brothers and sisters share a Parent ID.", [["Import", () => llqaOpen("importPeople", { kind: "students" })], ["Add one", () => llqaGo("students")]]],
    [inn > 0, "Sign-ins", inn ? inn + " teacher" + (inn === 1 ? " has" : "s have") + " signed in" : "Each teacher and family gets a PIN by itself. Send it to them.", [["Open", () => llqaOpenSettings("users")]]],
    [fees && rates, "Fees and rates", "The usual fee of each course, and what a dollar or a pound is in rupees.", [["Course fees", () => llqaOpenSettings("pricing")], ["Rates", () => llqaOpenSettings()]]],
    // v97: the examples of the first version are not the academy's own numbers
    [!!(s.academyName && (llqaAcadVal("phone") || llqaAcadVal("whatsapp"))) && !["whatsapp", "regNumber", "ntnNumber"].some((k) => llqaAcadSample(k, s[k])), "The academy's details", ["whatsapp", "regNumber", "ntnNumber"].some((k) => llqaAcadSample(k, s[k])) ? "Some numbers there are still examples. Write your own: they are printed on receipts, invoices and payslips." : "The name, address and numbers printed on receipts, invoices and payslips.", [["Open", () => llqaOpenSettings("profile")]]],
  ];
  return llqaCard(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(
        "div",
        { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 } },
        React.createElement("div", { style: { color: c.text, fontSize: 14, fontWeight: 700 } }, "First steps"),
        llqaMini("Hide", () => (llqaLsPut("llqa_start_off", true), setOff(true)), { key: "h" }),
      ),
      steps.map(([done, name, text, go], i) =>
        React.createElement(
          "div",
          { key: name, style: { display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderTop: i ? "1px solid " + llqaAlpha(c.border, "88") : "none", flexWrap: "wrap" } },
          React.createElement("span", { "aria-label": done ? "done" : "to do", style: { width: 22, height: 22, borderRadius: 11, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "1.5px solid " + (done ? c.success : c.border), color: done ? c.success : c.textSec, fontSize: 11, fontWeight: 700 } }, done ? "✓" : i + 1),
          React.createElement("div", { style: { flex: "1 1 200px", minWidth: 0 } }, React.createElement("div", { style: { color: c.text, fontSize: 12.5, fontWeight: 600 } }, name), React.createElement("div", { style: { color: c.textSec, fontSize: 11.5, lineHeight: 1.45 } }, text)),
          React.createElement("div", { style: { display: "flex", gap: 6 } }, go.map(([l, fn], j) => llqaMini(l, fn, { key: l, tone: !done && !j ? "accent" : undefined, solid: !done && !j && steps.findIndex((x) => !x[0]) === i }))),
        ),
      ),
    ),
    { mb: 14 },
  );
};

/* ---------- the clock ---------- */
const llqaOfficeRun = (state) => {
  const u = LLQAApp.ctx.user;
  if (!u || LLQA_RUNNER || u.role === "teacher" || u.role === "parent") return;
  const run = (fn) => {
    try {
      fn();
    } catch (e) {}
  };
  run(() => llqaNotInRun(state));
  run(llqaNewStuRun);
  run(llqaDayLookRun);
  run(() => {
    const day = todayPK();
    if (u.role !== "superadmin" || state.neverDay === day || !llqaReadyFor(["teachers", "accounts"]) || !llqaAttReady()) return;
    state.neverDay = day;
    const l = llqaNeverIn(day);
    if (l.length)
      llqaToast({
        kind: "neverin", key: "neverin",
        text: "🔑 " + l.length + " teacher" + (l.length === 1 ? " has" : "s have") + " never signed in: " + llqaFew(l.map((t) => t.name), 5) + ". Send them their PIN. Until their first sign-in they are not marked absent.",
        actions: [{ label: "Sign-ins", run: () => llqaOpenSettings("users") }],
      });
  });
};
