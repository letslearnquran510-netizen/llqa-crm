/* ============================================================
   v99 — a teacher's own version of the office's pages. Settings → Roles & Permissions could open the Dashboard, Teachers,
   Payroll, Accounts Receivable and Training for a teacher; they got the office's page with one person's numbers in it and
   buttons that could not work. Now each shows what is theirs: My day, My record, My pay, Fees of my students, My training.
   ============================================================ */
const LLQA_T_NAMES = { dashboard: "My day", teachers: "My record", payroll: "My pay", ar: "Fees of my students", training: "My training", parent: "Families" };
// what a teacher sees on each page (under the page's name in Settings → Roles & Permissions)
const LLQA_T_HINT = {
  dashboard: "My day: today's classes, what is not logged, messages",
  teachers: "My record: their details, leave, score and parents' feedback",
  operations: "the pages below",
  timetable: "their own Timetable and Today's Classes",
  students: "their own students, without phone and email",
  shifting: "moves of their own students",
  subjects: "their own subject classes",
  attendance: "their own attendance and fines",
  payroll: "My pay: their payslips",
  ar: "Fees of their students (to look at only)",
  parent: "Families: their students' progress and messages",
  training: "My training: their sessions and certificates",
};
// nothing is open for this person
const llqaNoPages = (user) =>
  llqaCard(
    llqaEmptyState({
      icon: "lock",
      title: "No page is open for you yet",
      text: "The Super Admin chooses which pages " + (user && user.role === "teacher" ? "teachers" : user && user.role === "teamlead" ? "team leads" : "you") + " can open, in Settings → Roles & Permissions. As soon as one is switched on it shows here by itself.",
    }),
    { key: "nopage" },
  );
const llqaTHead = (title, sub, right) =>
  React.createElement(
    "div",
    { key: "head", style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 } },
    React.createElement(
      "div",
      { style: { minWidth: 0 } },
      React.createElement("p", { style: { margin: 0, color: c.text, fontSize: 16, fontWeight: 700 } }, title),
      sub ? React.createElement("p", { style: { margin: "2px 0 0", color: c.textSec, fontSize: 11 } }, sub) : null,
    ),
    right ? React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } }, right) : null,
  );
const llqaTLine = (kids, key) =>
  React.createElement("div", { key, style: { display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", padding: "8px 0", borderTop: "1px solid " + llqaAlpha(c.border, "66"), flexWrap: "wrap" } }, kids);
const llqaTTitle = (text, sub) =>
  React.createElement("div", { key: "t", style: { marginBottom: 6 } }, React.createElement("div", { style: { fontWeight: 700, color: c.text, fontSize: 13 } }, text), sub ? llqaSmall(sub, c.textSec, "s") : null);
const llqaTLogBtn = (it, date) =>
  llqaMini(it.entry ? "✍ Edit log" : "✍ Log", () =>
    llqaOpen("log", { studentId: it.stu.id, studentName: it.cell.s, teacherName: it.by, teacherId: llqaClsWho(it).teacherId, cell: it.cell, day: it.rowDay, slot: it.slot, date, makeupId: it.makeup ? it.makeup.id : undefined, source: "timetable" }),
  { key: "l", tone: it.st && it.st.k === "missing" ? "danger" : "accent", solid: !!(it.st && it.st.k === "missing") });
// a teacher's own classes on a day (the ones they cover too, not the ones somebody else takes for them)
const llqaTClasses = (u, date) => {
  const ctx = LLQAApp.ctx || {}, me = llqaTeacherIdOf(u), nowMin = llqaNowPkMin();
  return llqaClassesOn(date, ctx.teachers || [], ctx.students || [], ctx.dailyProgress)
    .filter((it) => String(it.teacherId) === me || (it.covered && String(it.cover.coverId) === me))
    .map((it) => ({ ...it, st: llqaClassState(it, date, nowMin) }));
};
// this month's days in the attendance: { present, late, absent, leave, half, fines }
const llqaTAtt = (id, ym) => {
  const o = { present: 0, late: 0, absent: 0, leave: 0, half: 0, fines: 0 };
  ((llqaAttView() || {})[String(id)] || []).filter((h) => h && String(h.date || "").slice(0, 7) === ym).forEach((h) => {
    const s = String(h.status || "").toLowerCase();
    if (s === "present") o.present++;
    else if (s === "late") o.late++;
    else if (s === "absent") o.absent++;
    else if (/leave/.test(s)) o.leave++;
    else if (/half/.test(s)) o.half++;
    o.fines += Number(h.fine) || 0;
  });
  return o;
};
const llqaTZoom = (t) => {
  const z = String((t && t.zoom) || "").trim();
  return /^https?:\/\//i.test(z) ? z : "";
};
const llqaTLink = (href, text, key) =>
  React.createElement("a", { key, href, target: "_blank", rel: "noopener noreferrer", style: { display: "inline-flex", alignItems: "center", padding: "8px 14px", borderRadius: 7, background: c.successFill, color: c.successText, fontSize: 12, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" } }, text);

/* ---------- My day (Dashboard) ---------- */
const LLQATDay = ({ user, students }) => {
  const ctx = LLQAApp.ctx || {};
  const t = llqaMeT(user);
  const today = todayPK(), ym = today.slice(0, 7), nowMin = llqaNowPkMin();
  const list = llqaTClasses(user, today);
  const me = llqaTeacherIdOf(user);
  const on = (it) => !["holiday", "leave", "off", "noteacher"].includes(it.st.k) && !(it.covered && String(it.cover.coverId) !== me) && !(it.tLeave && !it.kept && !it.covered); // (theirs to teach: not one a substitute takes)
  const live = list.filter(on);
  const done = live.filter((it) => ["logged", "absent", "excused"].includes(it.st.k)).length;
  const late = llqaUnlogReady() ? llqaUnlogged(user) : [];
  // the next class: today's, else the first one of the coming week
  let next = null;
  for (let i = 0; i < 8 && !next; i++) {
    const d = llqaAddDays(today, i);
    const it = (i ? llqaTClasses(user, d) : list).filter(on).find((x) => i || x.min + 30 > nowMin);
    if (it) next = { it, d };
  }
  const mins = next && next.d === today ? next.it.min - nowMin : null;
  const zoom = llqaTZoom(t);
  const att = t ? llqaTAtt(t.id, ym) : null;
  const score = t ? llqaPerfLatest(t) : null;
  const msgs = llqaMsgInbox(user).reduce((a, x) => a + x.unread, 0);
  const kids = (students || []).filter((s) => s && s.status !== "quit");
  const away = kids.filter((s) => s.status === "leave").length;
  const soon = [
    ...(ctx.leaves || []).filter((l) => l && String(l.teacherId) === llqaTeacherIdOf(user) && l.status === "approved" && !l._syn && (l.to || l.from) >= today).map((l) => ({ d: l.from, text: "🏖 Your leave: " + (l.type || "Leave") + " · " + llqaRangeLabel(l.from, l.to) + (l.halfDay ? " (half day)" : "") })),
    ...(t ? llqaTrainOf(t).filter((x) => llqaTrainLive(x.p) && x.p.status !== "Completed" && llqaIsDay(x.p.date) && x.p.date >= today).map((x) => ({ d: x.p.date, text: "🎓 " + (x.p.topic || "Training") + " · " + llqaTrainWhenText(x.p) + (x.p.place ? " · " + x.p.place : "") })) : []),
    ...(((ctx.calendar || {}).days) || []).filter((h) => h && llqaIsDay(h.from) && (h.to || h.from) >= today && h.from <= llqaAddDays(today, 30)).map((h) => ({ d: h.from, text: ((h.kind || "holiday") === "ramadan" ? "🌙 " : "🗓 ") + (h.name || "Holiday") + " · " + llqaRangeLabel(h.from, h.to || h.from) + ((h.kind || "holiday") === "holiday" ? " · no classes" : "") })),
  ].sort((a, b) => String(a.d).localeCompare(String(b.d))).slice(0, 6);
  const go = (k) => llqaGo("timetable", k);
  return React.createElement(
    "div",
    null,
    llqaTHead(
      llqaGreeting() + (llqaFirstName() ? ", " + llqaFirstName() : ""),
      new Date(today + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) + " · your day, Pakistan time",
      [
        llqaCanOpen("timetable") ? llqaMini("📅 Today's classes", () => go("today"), { key: "tc", big: true, tone: "accent", solid: true }) : null,
        llqaMini("🏖 Request leave", () => llqaOpen("teacherLeave", {}), { key: "rl", big: true }),
        llqaMini("💰 My pay", () => llqaOpen("mypay", {}), { key: "mp", big: true }),
        llqaMini("💬 Parent messages" + llqaMsgCountText(user), () => llqaOpen("famMsgs", {}), { key: "pm", big: true, tone: msgs ? "accent" : undefined }),
      ],
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      llqaStat("Classes today", live.length, live.length ? done + " logged · " + (live.length - done) + " to go" : "no class today"),
      llqaStat("Not logged", late.length, late.length ? "of the last " + LLQA_UNLOG_DAYS + " days" : "everything is logged", late.length ? c.danger : c.success),
      llqaStat("My students", kids.length, away ? away + " on leave" : "all active"),
      att ? llqaStat("Attendance · " + llqaYmName(ym).slice(0, 3), att.present + att.late, [att.late && att.late + " late", att.absent && att.absent + " absent", att.leave && att.leave + " on leave", att.fines && "fines " + llqaRs(att.fines)].filter(Boolean).join(" · ") || "days present", att.absent || att.late ? c.warn : c.text) : null,
      llqaStat("My score", score == null ? "—" : Number(score).toFixed(1) + " / 5", score == null ? "after more classes" : "this month, else last month"),
    ),
    next
      ? llqaCard(
          React.createElement(
            "div",
            { style: { display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" } },
            React.createElement(
              "div",
              null,
              React.createElement("div", { style: { color: c.textSec, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 } }, mins != null && mins <= 0 ? "Now" : "Next class"),
              React.createElement("div", { style: { color: c.text, fontSize: 15, fontWeight: 700, marginTop: 3 } }, next.it.cell.s + " · " + (next.d === today ? "" : llqaDateLabel(next.d) + " ") + LLQABooking.fmt12(next.it.slot)),
              llqaSmall([mins != null && mins > 0 ? "in " + (mins >= 60 ? Math.floor(mins / 60) + " h " + (mins % 60) + " min" : mins + " min") : "", next.it.famTime ? "family's time " + next.it.rowDay + " " + next.it.famTime : "", next.it.cell.sub || next.it.cell.c, next.it.covered ? "you cover for " + next.it.teacher : ""].filter(Boolean).join(" · "), c.textSec, "s"),
            ),
            zoom && mins != null && mins <= 30 ? llqaTLink(zoom, "Start class", "z") : null,
          ),
          { key: "next", border: llqaAlpha(c.accent, "66") },
        )
      : null,
    llqaCard(
      [
        llqaTTitle("Today", list.length ? "" : "No class is booked for you today."),
        ...list.map((it) =>
          llqaTLine(
            [
              React.createElement(
                "div",
                { key: "a", style: { minWidth: 0 } },
                React.createElement("b", { style: { color: c.text, fontSize: 12 } }, LLQABooking.fmt12(it.slot) + " · " + it.cell.s),
                llqaSmall([(it.cell.c || "") + (it.cell.sub ? " · " + it.cell.sub : ""), it.famTime ? "family " + it.rowDay + " " + it.famTime : "", it.covered ? (String(it.cover.coverId) === me ? "you cover for " + it.teacher : "taken by " + it.by) : ""].filter(Boolean).join(" · "), null, "s"),
              ),
              React.createElement(
                "span",
                { key: "b", style: { display: "flex", gap: 6, alignItems: "center" } },
                React.createElement("span", { key: "s", style: { color: it.st.col, fontWeight: 700, fontSize: 11 } }, it.st.text),
                it.stu && on(it) && it.st.k !== "cover" ? llqaTLogBtn(it, today) : null,
              ),
            ],
            it.key,
          ),
        ),
      ],
      { key: "today" },
    ),
    late.length
      ? llqaCard(
          [
            llqaTTitle("Not logged yet", "A class counts only when it is logged."),
            ...late.slice(0, 6).map((x) =>
              llqaTLine([React.createElement("span", { key: "a", style: { fontSize: 12, color: c.text } }, llqaUnlogWhen(x) + " · " + x.it.cell.s), llqaTLogBtn({ ...x.it, st: { k: "missing" } }, x.date)], x.key),
            ),
            late.length > 6 ? llqaTLine(llqaMini("See all " + late.length, () => llqaOpen("unlogged", {}), { key: "all" }), "more") : null,
          ],
          { key: "late", border: llqaAlpha(c.danger, "66") },
        )
      : null,
    soon.length ? llqaCard([llqaTTitle("Coming up"), ...soon.map((x, i) => llqaTLine(React.createElement("span", { style: { fontSize: 12, color: c.text } }, llqaLabel(x.text)), "s" + i))], { key: "soon" }) : null,
  );
};

/* ---------- My record (Teachers) ---------- */
const LLQATRecord = ({ user, teacherFeedback }) => {
  const [tab, setTab] = useState("me");
  const ctx = LLQAApp.ctx || {};
  const t = llqaMeT(user);
  if (!t) return llqaCard(llqaSmall("Your teacher record is loading…", c.textSec, "l"));
  const off = llqaOffice(t, ctx.appSettings);
  const zoom = llqaTZoom(t);
  const pay = llqaPayTypeOn(t, todayPK());
  const fb = (teacherFeedback || []).filter((f) => f && llqaLow(f.teacherName) === llqaLow(t.name)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const rows = [
    ["Name", t.name],
    ["Teacher code", t.code],
    ["Department", [t.department, (Array.isArray(t.subjects) ? t.subjects : []).join(", ")].filter(Boolean).join(" · ")],
    ["Shift", [String(t.shift || "").split(",").map((x) => x.trim()).filter(Boolean).join(", "), "office hours " + llqaHm12(off.start) + "–" + llqaHm12(off.end)].filter(Boolean).join(" · ")],
    ["Works", t.location === "WFH" ? "from home" : t.location === "IBA" ? "at the academy" : t.location],
    ["Team lead", llqaLeadOf(t)],
    ["Joined", llqaIsDay(t.joinDate) ? llqaDateYear(t.joinDate) : ""],
    ["Pay", pay.type === "class" ? llqaPayRateText(pay) : llqaRs(llqaSalaryOn(t, todayPK()) || t.salary) + " a month"],
    ["Bank account", t.bank || t.bankDetails],
    ["Phone", t.phone],
    ["Emergency contact", t.emergency || t.emergencyContact],
  ].filter((r) => r[1]);
  const mine = (ctx.leaves || []).filter((l) => l && !l._syn && String(l.teacherId) === String(t.id)).sort((a, b) => String(b.from).localeCompare(String(a.from)));
  const TABS = [["me", "My details"], ["leave", "My leave", mine.length], ["score", "My score"], ["fb", "Parents' feedback", fb.length]];
  return React.createElement(
    "div",
    null,
    llqaTHead(t.name, "Your own record. Something isn't right? Tell the office; only they can change it.", [llqaMini("🏖 Request leave", () => llqaOpen("teacherLeave", {}), { key: "rl", big: true, tone: "accent", solid: true }), zoom ? llqaTLink(zoom, "My Zoom link", "z") : null]),
    React.createElement("div", { style: { marginBottom: 12 } }, llqaChips(TABS, tab, setTab)),
    tab === "me"
      ? llqaCard(
          React.createElement("table", { style: { width: "100%", borderCollapse: "collapse" } }, React.createElement("tbody", null, rows.map((r) => React.createElement("tr", { key: r[0] }, llqaTd(r[0], "k", { color: c.textSec, width: 170 }), llqaTd(String(r[1]), "v"))))),
          { key: "me" },
        )
      : null,
    tab === "leave"
      ? llqaCard(
          [
            llqaTTitle("My leave", llqaLeaveBalText(t, todayPK().slice(0, 4))),
            !mine.length ? llqaSmall("No leave asked for yet.", null, "n") : null,
            ...mine.slice(0, 40).map((l) => llqaTLeaveRow(l)),
          ],
          { key: "leave" },
        )
      : null,
    tab === "score"
      ? llqaCard(
          [
            llqaTTitle("My score", llqaYmName(todayPK().slice(0, 7)) + ", from the CRM's own records. It moves with every class, sign-in and rating."),
            React.createElement("div", { key: "n", style: { fontSize: 26, fontWeight: 800, color: c.text, margin: "4px 0 8px" } }, llqaPerfLatest(t) == null ? "—" : Number(llqaPerfLatest(t)).toFixed(1) + " / 5"),
            ...llqaPerfRows(t).map(([l, v, col], i) => llqaTLine([React.createElement("span", { key: "l", style: { fontSize: 12, color: c.text } }, l), React.createElement("b", { key: "v", style: { fontSize: 12, color: col || c.text } }, v)], "p" + i)),
          ],
          { key: "score" },
        )
      : null,
    tab === "fb"
      ? llqaCard(
          [
            llqaTTitle("Parents' feedback"),
            !fb.length ? llqaSmall("Nothing yet. Families rate their classes once a month in their portal.", null, "n") : null,
            ...fb.slice(0, 60).map((f) =>
              llqaTLine(
                [
                  React.createElement("div", { key: "a", style: { minWidth: 0, flex: "1 1 260px" } }, React.createElement("div", { style: { fontSize: 12, color: c.text } }, llqaFbText(f)), llqaSmall((f.author || "") + " · " + llqaWhenText(f.createdAt), null, "w")),
                  Number(f.rating) > 0 ? React.createElement("span", { key: "s", title: f.rating + " of 5", style: { color: c.warn, fontSize: 13, whiteSpace: "nowrap" } }, llqaStars(f.rating)) : null,
                ],
                f.id,
              ),
            ),
          ],
          { key: "fb" },
        )
      : null,
  );
};

/* ---------- My pay (Payroll) ---------- */
const LLQATPay = ({ user }) => {
  const t = llqaMeT(user);
  const today = todayPK(), ym = today.slice(0, 7);
  const list = llqaMyPay(user);
  const pay = t ? llqaPayTypeOn(t, today) : null;
  const att = t ? llqaTAtt(t.id, ym) : null;
  return React.createElement(
    "div",
    null,
    llqaTHead("My pay", "The months the office has approved or paid, with their payslips."),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
      pay ? llqaStat("Your pay", pay.type === "class" ? llqaRs(pay.rate) : llqaRs(llqaSalaryOn(t, today) || t.salary), pay.type === "class" ? "for each class" + (pay.rateS && pay.rateS !== pay.rate ? " · subject " + llqaRs(pay.rateS) : "") : "a month") : null,
      llqaStat("Last salary paid", list.some((r) => r.status === "paid") ? llqaRs(list.find((r) => r.status === "paid").net) : "—", list.some((r) => r.status === "paid") ? llqaYmName(list.find((r) => r.status === "paid").month) : "none yet"),
      att ? llqaStat("Fines · " + llqaYmName(ym).slice(0, 3), llqaRs(att.fines), att.fines ? "see Attendance for each one" : "none so far", att.fines ? c.warn : c.success) : null,
    ),
    llqaCard(
      list.length
        ? llqaTable(
            ["Month", "Status", "Net pay", ""],
            list.map((r) =>
              React.createElement(
                "tr",
                { key: r.month },
                llqaTd(React.createElement("b", null, llqaYmName(r.month)), "m"),
                llqaTd(llqaPill(r.status === "paid" ? "✓ Paid" + (llqaIsDay(r.paidDate) ? " " + llqaDayMon(r.paidDate) : "") : "Approved, not paid yet", r.status === "paid" ? c.success : c.accent, null, "s"), "s"),
                llqaTd(llqaRs(r.net), "n"),
                llqaTd(llqaMini("Payslip", () => llqaOpen("mypay", { month: r.month }), { key: "p", tone: "accent" }), "p", { textAlign: "right" }),
              ),
            ),
          )
        : llqaSmall("No month is approved yet. Your payslip shows here as soon as the office approves it.", c.textSec, "n"),
      { key: "months" },
    ),
  );
};

/* ---------- Fees of my students (Accounts Receivable): to look at only ---------- */
const LLQATFees = ({ students, arPayments }) => {
  const [f, setF] = useState("all");
  const list = (students || [])
    .filter((s) => s && s.status !== "quit")
    .map((s) => ({ s, cy: llqaFeeCycle(s, arPayments) }))
    .sort((a, b) => String(a.s.name).localeCompare(String(b.s.name)));
  const st = (x) => (llqaInTrial(x.s) ? "trial" : x.cy ? x.cy.status : "none");
  const last = (s) => llqaFamPays(s)[0] || null;
  const FILT = [["all", "All"], ["overdue", "Overdue"], ["due", "Due"], ["paid", "Paid"]].map(([k, l]) => [k, l, list.filter((x) => k === "all" || st(x) === k || (k === "due" && st(x) === "partial")).length]);
  const shown = list.filter((x) => f === "all" || st(x) === f || (f === "due" && st(x) === "partial"));
  return React.createElement(
    "div",
    null,
    llqaTHead("Fees of my students", "To look at only: the office receives and records every payment."),
    React.createElement("div", { style: { marginBottom: 12 } }, llqaChips(FILT, f, setF)),
    llqaCard(
      shown.length
        ? llqaTable(
            ["Student", "Monthly fee", "Status", "Still open", "Last payment"],
            shown.map((x) => {
              const [w, col] = st(x) === "trial" ? ["Trial", "textSec"] : st(x) === "none" ? ["No fee", "textSec"] : LLQA_FEE_STATES[st(x)] || [st(x), "textSec"];
              const p = last(x.s);
              return React.createElement(
                "tr",
                { key: x.s.id },
                llqaTd([React.createElement("b", { key: "n" }, x.s.name), llqaSmall(x.s.parent || "", null, "p")], "n"),
                llqaTd(x.cy ? x.cy.amt + " " + (x.cy.cur || "") : "—", "f"),
                llqaTd(llqaPill(w, c[col] || c.textSec, null, "s"), "s"),
                llqaTd(x.cy && x.cy.left > 0 ? x.cy.left + " " + (x.cy.cur || "") + (x.cy.owed && x.cy.owed.length > 1 ? " · " + x.cy.owed.length + " months" : "") : "—", "o"),
                llqaTd(p ? llqaDateLabel(p.paidDate) + " · " + p.amount + " " + (p.currency || "") : "—", "l"),
              );
            }),
          )
        : llqaSmall(list.length ? "No student in this filter." : "You have no students yet.", c.textSec, "n"),
      { key: "fees" },
    ),
  );
};

/* ---------- My training ---------- */
const LLQATTrain = ({ user }) => {
  const t = llqaMeT(user);
  return React.createElement("div", null, llqaTHead("My training", t ? "Your sessions, results and certificates." : "Your teacher record is loading…"), llqaCard(llqaMyTrainBody(t), { key: "tr" }));
};
const LLQA_T_PAGES = { dashboard: LLQATDay, teachers: LLQATRecord, payroll: LLQATPay, ar: LLQATFees, training: LLQATTrain };
