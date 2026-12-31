/* ============================================================
   v93 — one set of rules for teachers and students
   Every form, page and automation that adds, edits, links, moves or removes a person goes through here, so a teacher,
   a student, the Timetable and the sign-ins can't say different things.
   ============================================================ */

/* ---------- what is typed in a form ---------- */
// one space between words, none around them, no invisible marks
const llqaClean = (v) =>
  String(v == null ? "" : v)
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
// the same name however it is typed ("  zz ALI ", "Zz Ali")
const llqaNameKey = (v) => {
  let s = llqaClean(v);
  try {
    s = s.normalize("NFC");
  } catch (e) {}
  return s.toLowerCase();
};
const llqaPhoneBad = (v, what) => {
  const s = llqaClean(v);
  if (!s) return "";
  const n = (s.match(/\p{Nd}/gu) || []).length;
  return n >= 7 ? "" : (what || "Phone") + ": “" + s.slice(0, 30) + "” isn't a phone number. Write it with the country code, for example +92 300 1234567.";
};
// "0000000" typed because there is none: families are matched by their number, so all of those became one family
const llqaPhoneFake = (v) => (/(\d)\1{6}$/.test(String(llqaPhone(v, "") || v || "").replace(/\D/g, "")) ? "Phone / WhatsApp: “" + llqaClean(v) + "” isn't a real number. Leave it empty when there is none." : "");
const llqaMailBad = (v) => {
  const s = llqaClean(v);
  return !s || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? "" : "Email: “" + s.slice(0, 40) + "” isn't an email address.";
};
// v103: the phone and the email of a person ("" when right, or as they were before)
const llqaReachBad = (r, was, tel) => (was && llqaClean(was.phone) === llqaClean(r.phone) ? "" : llqaPhoneBad(r.phone, tel)) || (was && llqaClean(was.email) === llqaClean(r.email) ? "" : llqaMailBad(r.email));
// a date typed by hand can be the year 0202 or 20266
const llqaDayBad = (v, what, from, to, why) => {
  const s = String(v || "");
  if (!s) return "";
  if (!llqaIsDay(s) || s < from) return what + ": check the year (" + (s || "—") + ").";
  return to && s > to ? what + ": " + llqaDateYear(s) + " is " + (why || "too far ahead") + "." : "";
};

/* ---------- teacher and course ---------- */
// "" when this teacher can teach this course (and one of these subjects), else why not
const llqaTeacherMisfit = (t, course, subs) => {
  if (!t) return "";
  const dep = t.department || "Quran";
  if (course === "Subject") {
    if (dep === "Quran") return "teaches Quran, not subjects";
    const want = (Array.isArray(subs) ? subs : String(subs || "").split(",")).map((x) => llqaClean(x)).filter(Boolean);
    return !want.length || want.some((x) => (t.subjects || []).includes(x)) ? "" : "doesn't teach " + want.join(" or ");
  }
  return dep === "Subject" ? "teaches subjects, not Quran" : "";
};
// how one booked class is named to a person: "Mon 4:00 AM PKT (Zaid Rahman)"
const llqaCellName = (x) => x.day + " " + LLQABooking.fmt12(x.slot) + " PKT (" + ((x.cell && x.cell.s) || "?") + ")";
const llqaFew = (list, n) => list.slice(0, n || 4).join(", ") + (list.length > (n || 4) ? " and " + (list.length - (n || 4)) + " more" : "");

/* ---------- the teacher form ---------- */
const llqaTeacherRec = (f) => {
  const dep = f.department || "Quran";
  const r = { ...f, department: dep, subjects: dep === "Quran" ? [] : Array.isArray(f.subjects) ? f.subjects : [] };
  ["name", "code", "teamLead", "phone", "emergencyContact", "email", "cnic", "accountNo"].forEach((k) => {
    if (r[k] != null) r[k] = llqaClean(r[k]);
  });
  if (r.zoom != null) r.zoom = llqaLinkFull(r.zoom); // v103: with its https://
  return r;
};
// what a change to the teacher would leave behind: classes outside the new hours, students of a course or subject they
// would no longer teach
const llqaTeacherLoss = (was, now) => {
  const B = LLQABooking;
  const out = { shift: [], fit: [] };
  B.eachBooked([was], (x) => {
    if (B.inShift(was, x.day, x.slot) && !B.inShift(now, x.day, x.slot)) out.shift.push(x);
    const s = llqaCellStudent(x.cell, x);
    if (s && !llqaTeacherMisfit(was, s.course, s.specificSubject) && llqaTeacherMisfit(now, s.course, s.specificSubject) && !out.fit.some((y) => String(y.id) === String(s.id))) out.fit.push(s);
  });
  return out;
};
// v98: one person with two teacher records could get two students at one moment (the Timetable is kept per record). The
// same CNIC, or the same phone number (one that more than three teachers have is the office's) → {t, what} or null
const llqaTeacherSame = (r, teachers, was) => {
  const others = (teachers || []).filter((t) => t && !llqaTeacherGone(t) && !(was && String(t.id) === String(was.id)));
  const no = (t) => { const d = String(t.cnic || "").replace(/\D/g, ""); return d.length >= 9 ? d : ""; }, tel = (t) => llqaPhone(t.phone, "Pakistan");
  const hit = (f, what) => { const v = f(r), l = v && (!was || f(was) !== v) ? others.filter((t) => f(t) === v) : []; return l.length && l.length < 4 ? { t: l[0], what } : null; };
  return hit(no, "CNIC") || hit(tel, "phone number");
};
const llqaTeacherSameAsk = (r, x) =>
  "Is " + r.name + " already here? " + x.t.name + " (code " + (x.t.code || "—") + ") has the same " + x.what + ".\n\n" +
  "One person needs one record: with two records the CRM can't see that they are busy, and two students could get the same time." +
  (x.t.department !== r.department ? " A teacher of Quran and of subjects has Department “Both” on the one record." : "") +
  "\n\nOK = they are two people, save it.\nCancel = go back.";
// what is wrong with the form: {err} (and a changed name to tell two teachers apart), or {rec} ready to save
const llqaTeacherCheck = (f, teachers, was) => {
  const r = llqaTeacherRec(f);
  const today = todayPK();
  const others = (teachers || []).filter((t) => t && !(was && String(t.id) === String(was.id)));
  const need = [
    ["name", "Name"], ["code", "Code"], ["gender", "Gender"], ["location", "Location"], ["teamLead", "Team Lead"], ["status", "Status"], ["shift", "Shift"], ["joinDate", "Join Date"],
    r.payType === "class" ? ["classRate", "Rate per class"] : ["salary", "Salary"], // v78
    ["phone", "Phone"], ["emergencyContact", "Emergency Contact"],
  ].filter(([k]) => llqaClean(r[k]) === "").map((x) => x[1]);
  if (r.department !== "Quran" && !r.subjects.length) need.push("Specific Subjects");
  if (need.length) return { err: "Fill in: " + need.join(", ") + "." };
  if (r.payType === "class" && !(Number(r.classRate) > 0)) return { err: llqaAt("Enter the rate for one class (Rs).", ["Rate per class"]) };
  if (r.payType !== "class" && !(Number(r.salary) >= 0)) return { err: "Salary: write a number of rupees, not below zero." };
  const code = others.find((t) => llqaNameKey(t.code) === llqaNameKey(r.code));
  if (code) return { err: llqaAt('The code "' + r.code + '" is already ' + code.name + "'s — choose another code.", ["Code"]) };
  // classes, sign-ins and history are linked by the teacher's name: two teachers never share one
  const twin = others.find((t) => llqaNameKey(t.name) === llqaNameKey(r.name));
  if (twin) {
    let name = r.name + " " + r.code;
    for (let i = 2; others.some((t) => llqaNameKey(t.name) === llqaNameKey(name)); i++) name = r.name + " " + r.code + "-" + i;
    return {
      name,
      err: llqaAt('A teacher named "' + r.name + '" already exists (code ' + (twin.code || "—") + ", " + (twin.status || "active") + '). Students are linked by the teacher\'s name, so the name here was changed to "' + name + '" to keep the two apart. Change it if you like, then press ' + (was ? "Save" : "Add") + " again.", [["Name", "Another teacher has this name. Change it if you like."]]),
    };
  }
  const bad =
    llqaPhoneBad(r.phone) || llqaPhoneBad(r.emergencyContact, "Emergency Contact") || llqaMailBad(r.email) ||
    (was && was.joinDate === r.joinDate ? "" : llqaDayBad(r.joinDate, "Join Date", "1990-01-01", llqaAddDays(today, 180))) ||
    (was && was.dob === r.dob ? "" : llqaDayBad(r.dob, "Date of Birth", "1920-01-01", today, "in the future")) ||
    ((r.status === "resigned" || r.status === "terminated") && llqaIsDay(r.leftOn) && llqaIsDay(r.joinDate) && r.leftOn < r.joinDate ? "Leaving date: it is before the join date." : "");
  if (bad) return { err: bad };
  if (was) {
    const loss = llqaTeacherLoss(was, { ...was, ...r });
    if (loss.shift.length)
      return { err: llqaAt(loss.shift.length + " class" + (loss.shift.length === 1 ? " is" : "es are") + " booked outside these shifts: " + llqaFew(loss.shift.map(llqaCellName)) + ". Move them first (Class Shifting, or Change classes on the student), or keep that shift ticked.", ["Shift"]) };
    if (loss.fit.length)
      return { err: llqaAt(llqaFew(loss.fit.map((s) => s.name)) + (loss.fit.length === 1 ? " learns " : " learn ") + "with " + was.name + " and would no longer fit (" + llqaTeacherMisfit({ ...was, ...r }, loss.fit[0].course, loss.fit[0].specificSubject) + "). Move them to another teacher first.", [was.department !== r.department ? "Department" : "Specific Subjects"]) };
  }
  return { rec: r };
};
// v96: why nobody is free: nobody of this department works that shift yet → what to do, else ""
const llqaShiftGap = (rowDay, slot, teachers, ok) => {
  const sh = llqaShiftFor(rowDay, slot);
  if (!sh || (teachers || []).some((t) => t && LLQABooking.isActive(t) && (!ok || ok(t)) && LLQABooking.shiftsOf(t).includes(sh))) return "";
  return " It is the " + sh + " shift (" + llqaShiftHours(sh) + " in Pakistan) and no " + (ok ? "suitable " : "") + "teacher works it yet: tick it under Shifts in HR → Teachers.";
};
// the numbers and defaults of a new teacher's record (the form and the import of v95)
const llqaTeacherMake = (rec, now) => ({
  ...rec,
  payType: now.payType === "class" ? "class" : "month", // v78
  classRate: Math.round(Number(now.classRate)) || 0,
  classRateS: Math.round(Number(now.classRateS)) || 0,
  salary: Number(now.salary) || 0,
  students: now.students || 0,
  freeSlots: now.freeSlots || 16,
  totalSlots: 16,
  leaveBalance: now.leaveBalance || Number(((LLQAApp.ctx && LLQAApp.ctx.appSettings) || {}).annualLeave) || 14, // v72: Settings → Leave Allocation
  leaveTaken: now.leaveTaken || 0,
  perfRating: now.perfRating || 0,
  classCompletion: now.classCompletion || 0,
  studentSatisfaction: now.studentSatisfaction || 0,
  attendanceRate: now.attendanceRate || 0,
});
// the next S/No (after a teacher was deleted, "how many + 1" was a number already in use)
const llqaNextSno = (teachers) => (teachers || []).reduce((m, t) => Math.max(m, Number(t && t.sno) || 0), 0) + 1;

// a team lead's name: their sign-in is made from its letters a–z and numbers, so "Ali Khan" and "Ali-Khan", or any two
// names in Urdu letters, would be one sign-in (the second person silently got none). → what is wrong, or ""
const llqaLeadNameBad = (name, list, id) => {
  const n = llqaClean(name), key = (v) => llqaLoginKey("teamlead", v);
  if (!n) return llqaAt("Name is required.", ["Name"]);
  const others = (list || []).filter((t) => t && t.name && String(t.id) !== String(id));
  if (others.some((t) => llqaNameKey(t.name) === llqaNameKey(n))) return llqaAt("A team lead with this name already exists.", ["Name"]);
  if (!/[a-z0-9]/i.test(n)) return llqaAt("Write the name in English letters: the team lead's sign-in is made from it.", ["Name"]);
  const x = others.find((t) => key(t.name) === key(n));
  return x ? llqaAt("“" + n + "” and “" + x.name + "” would have the same sign-in. Write the name differently, for example with a middle name.", ["Name"]) : "";
};

/* ---------- a teacher's or a team lead's name was changed ---------- */
// everything that names the teacher follows: the students and their classes, moves, leave, cover, make-ups, quality,
// ratings (records that hold the teacher's number are matched by it)
const llqaTeacherRenamed = (t, from, to) => {
  const ctx = LLQAApp.ctx || {};
  if (!t || !from || !to || from === to) return 0;
  const B = LLQABooking;
  const twin = (ctx.teachers || []).some((x) => x && String(x.id) !== String(t.id) && x.name === from); // two teachers had this name
  const has = new Set();
  B.eachBooked([t], (x) => has.add(String(x.cell.sid != null && x.cell.sid !== "" ? x.cell.sid : llqaNameKey(x.cell.s)) + "|" + x.day + "|" + x.slot));
  let n = 0;
  const fix = (s) => {
    if (!s) return s;
    const tz = B.timezoneFor(s.country, s.state) || s.tz || "";
    const mine = (r) => {
      if ((r.teacher || s.teacher) !== from) return false;
      if (!twin) return true;
      return !!tz && r.day && r.time && B.pktOptions(r.day, r.time, tz).some((o) => has.has(String(s.id) + "|" + o.rowDay + "|" + o.slot) || has.has(llqaNameKey(s.name) + "|" + o.rowDay + "|" + o.slot));
    };
    const rows = Array.isArray(s.schedule) ? s.schedule : [];
    const next = rows.map((r) => (r && mine(r) ? { ...r, teacher: to } : r));
    const hit = next.some((r, i) => r !== rows[i]);
    const top = s.teacher === from && (rows.length ? hit : !twin);
    // the classes kept for past days (scores and reports are by the teacher's name)
    const old = (x) => x && x.teacher === from && (x.teacherId == null || x.teacherId === "" ? !twin : String(x.teacherId) === String(t.id));
    const past = Array.isArray(s.clsHist) && s.clsHist.some((h) => h && Array.isArray(h.cells) && h.cells.some(old)) ? s.clsHist.map((h) => (h && Array.isArray(h.cells) ? { ...h, cells: h.cells.map((x) => (old(x) ? { ...x, teacher: to } : x)) } : h)) : null;
    if (!hit && !top && !past) return s;
    if (hit || top) n++;
    return { ...s, ...(top ? { teacher: to } : {}), ...(hit ? { schedule: next } : {}), ...(past ? { clsHist: past } : {}) };
  };
  if (typeof ctx.setStudents === "function") llqaWithRename([[from, to]], () => ctx.setStudents((prev) => (prev || []).map(fix)));
  const swap = (set, f) => typeof set === "function" && set((prev) => {
    let ch = false;
    const out = (prev || []).map((r) => {
      const x = r && f(r);
      if (x && x !== r) ch = true;
      return x || r;
    });
    return ch ? out : prev;
  });
  const id = String(t.id), none = (v) => v == null || v === "";
  const its = (r, k) => (none(r.teacherId) ? !twin && r[k] === from : String(r.teacherId) === id) && !!r[k] && r[k] !== to; // by the number; records from before v77 have the name only
  if (!twin) {
    const rows = (l) => (Array.isArray(l) && l.some((x) => x && x.teacher === from) ? l.map((x) => (x && x.teacher === from ? { ...x, teacher: to } : x)) : l);
    const names = (v) => (v === from ? to : String(v || "").includes(", ") ? String(v).split(", ").map((x) => (x === from ? to : x)).join(", ") : v); // "A, B": the classes of two teachers moved together
    swap(ctx.setShifts, (r) => {
      const a = rows(r.from), z = rows(r.to), f = names(r.fromT), g = names(r.toT);
      return f !== r.fromT || g !== r.toT || a !== r.from || z !== r.to ? { ...r, ...(f !== r.fromT ? { fromT: f } : {}), ...(g !== r.toT ? { toT: g } : {}), ...(a !== r.from ? { from: a } : {}), ...(z !== r.to ? { to: z } : {}) } : r;
    });
    swap(ctx.setTeacherFeedback, (r) => (r.teacherName === from ? { ...r, teacherName: to } : r));
    swap(ctx.setParentNotes, (r) => (r.teacherName === from ? { ...r, teacherName: to } : r));
    swap(ctx.setWaitlist, (r) => (r.teacher === from ? { ...r, teacher: to } : r)); // the teacher a waiting family asked for
  }
  swap(ctx.setLeaves, (r) => (its(r, "teacherName") ? { ...r, teacherName: to } : r));
  swap(ctx.setCovers, (r) => (String(r.teacherId) === id || String(r.coverId) === id ? { ...r, ...(String(r.teacherId) === id && r.teacher ? { teacher: to } : {}), ...(String(r.coverId) === id && r.cover ? { cover: to } : {}) } : r));
  swap(ctx.setQcViolations, (r) => (its(r, "teacher") ? { ...r, teacher: to } : r));
  swap(ctx.setMakeups, (r) => (its(r, "teacher") ? { ...r, teacher: to } : r));
  swap(ctx.setTrainingPrograms, (r) => (Array.isArray(r.attendees) && r.attendees.some((x) => x && its(x, "name")) ? { ...r, attendees: r.attendees.map((x) => (x && its(x, "name") ? { ...x, name: to } : x)) } : r));
  swap(ctx.setProcInventory, (r) => (r.issuedToId === "t:" + id && r.issuedTo && r.issuedTo !== to ? { ...r, issuedTo: to } : r));
  return n;
};
// saving the Teachers form
const llqaTeacherSaved = (was, now) => {
  if (!was || !now || was.name === now.name) return;
  const n = llqaTeacherRenamed({ ...was, ...now }, was.name, now.name);
  llqaToast({ kind: "info", key: "renamed-" + was.id, ttl: 12000, text: "✓ " + was.name + " is now " + now.name + (n ? " — " + n + " student" + (n === 1 ? "" : "s") + " and their classes follow" : "") + "." });
};
// two weekday shifts and no office hours of their own: only the first shift's hours count, so a sign-in for the other one alone
// is an absence with its fine. Said when the teacher is saved (it stood only in Settings)
const llqaTwoShiftNote = (was, now) => {
  const two = (t) => (t && !llqaTeacherGone(t) && !llqaOkHours(t.officeStart, t.officeEnd) ? llqaShiftsOf(t).filter((k) => !llqaWkShift(k)) : []);
  const l = two(now);
  if (l.length < 2 || (was && two(was).join() === l.join())) return;
  const o = llqaOffice({ ...now, shift: l[0] }, (LLQAApp.ctx || {}).appSettings);
  llqaToast({
    kind: "info", key: "twoshift-" + now.id, ttl: 30000,
    text: "⏱ " + now.name + " works " + llqaAnd(l) + ", but only the " + l[0] + " hours (" + llqaHm12(o.start) + " – " + llqaHm12(o.end) + ") count for attendance: signing in only for the other shift is marked absent and fined. Give them office hours of their own in Settings → HR & Attendance.",
    actions: [{ label: "Set their hours", run: () => llqaOpenSettings("hr"), tone: "success" }],
  });
};
/* ---------- a child who learns Quran and a subject has two records, and goes away once ---------- */
// The leave of one is offered for the other (else those classes went on: "not logged", absences and messages to a family on
// holiday), and so is the early return. fields = what the first record got; was: the days this leave had before (changed)
const llqaLeaveOther = (s, fields, was) => {
  const ctx = LLQAApp.ctx || {};
  if (!s || !fields || typeof ctx.setStudents !== "function") return;
  const back = fields.status === "active" && !fields.lvPlanned;
  LLQABooking.childOther(s)
    .filter((x) => llqaKind(x) !== llqaKind(s) && !x.feeHold && x.lvType !== "Fee hold" && llqaRowsSafe(x).length)
    .forEach((x) => {
      const a = llqaLvSpan(x);
      // v100: all the leave it has; the same leave there, its days changed here; nothing to ask when it is away then already
      const all = [...(a && a.from ? [{ ...a, at: -1 }] : []), ...llqaLvMoreOf(x).map((m, i) => ({ ...m, at: i }))];
      const same = !back && was ? all.find((m) => m.from === was.from && (m.to || "") === (was.to || "")) || null : null;
      if (back ? !(x.status === "leave" && a && a.from === (s.lvFrom || "")) : all.some((m) => m.from <= fields.lvFrom && (m.to || LLQA_LV_OPEN) >= (fields.lvTo || LLQA_LV_OPEN) && !(same && m.at === same.at)) || (same && same.from === fields.lvFrom && (same.to || "") === (fields.lvTo || ""))) return;
      const put = () => {
        const ok = (y) => y && String(y.id) === String(x.id) && y.status !== "quit";
        const put1 = (y) => (back ? { ...y, ...fields } : { ...y, ...llqaLvPut(y, { from: fields.lvFrom, to: fields.lvTo, type: fields.lvType, reason: fields.lvReason }, same ? same.at : undefined) });
        ctx.setStudents((prev) => (prev || []).map((y) => (ok(y) ? put1(y) : y)));
        const now = (LLQAApp.ctx.students || []).find(ok);
        if (now && typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([put1(now)]);
        llqaToast({ kind: "info", ttl: 8000, text: "✓ " + x.name + " — " + llqaCourseOf(x) + ": " + (back ? "active again." : "the same leave.") });
      };
      llqaToast({
        kind: "info", key: "lvother-" + x.id, ttl: 60000,
        text: back
          ? "🏖 " + x.name + " is still on leave in " + llqaCourseOf(x) + (a.to ? " (to " + llqaDateLabel(a.to) + ")" : "") + "."
          : same
          ? "🏖 " + x.name + "'s " + llqaCourseOf(x) + " classes still have the old days (" + llqaRangeLabel(same.from, same.to || "") + "). Put the new ones there too?"
          : "🏖 " + x.name + " also learns " + llqaCourseOf(x) + " with " + llqaAnd(llqaTeachersOf(x)) + ". Those classes go on: put the same leave there (" + llqaRangeLabel(fields.lvFrom, fields.lvTo || "") + (fields.lvTo ? "" : ", no last day yet") + ")?",
        actions: [{ label: back ? "Back there too" : same ? "Same days there" : "Same leave there", run: put, tone: "success" }],
      });
    });
};
// deleting a teacher: not while students are booked with them
const llqaTeacherBooked = (t) => {
  const kids = new Map();
  if (t)
    LLQABooking.eachBooked([t], (x) => {
      const s = llqaCellStudent(x.cell, x);
      kids.set(s ? "i" + s.id : "n" + llqaNameKey(x.cell.s), s ? s.name : x.cell.s);
    });
  return [...kids.values()];
};

/* ---------- where a family lives ---------- */
// v95: countries with one clock are known by themselves (their city is optional); "Other": the nearest big city sets the clock
const LLQA_COUNTRIES = ["USA", "Canada", "UK", "UAE", "Australia", "Saudi Arabia", "Qatar", "Kuwait", "Bahrain", "Oman", "Ireland", "Germany", "France", "Netherlands", "Belgium", "Norway", "Sweden", "Denmark", "Finland", "Switzerland", "Austria", "Italy", "Spain", "Portugal", "Greece", "Turkey", "New Zealand", "Malaysia", "Singapore", "South Africa", "Egypt", "Pakistan", "India", "Bangladesh", "Other"];
// "United States", "uk", "England" → the list's own name
const llqaCountryOf = (v) => {
  const t = llqaClean(v), k = t.toLowerCase().replace(/\./g, "");
  const map = { us: "USA", usa: "USA", america: "USA", "united states": "USA", "united states of america": "USA", uk: "UK", gb: "UK", england: "UK", britain: "UK", "great britain": "UK", "united kingdom": "UK", uae: "UAE", emirates: "UAE", "united arab emirates": "UAE", ksa: "Saudi Arabia", saudi: "Saudi Arabia", holland: "Netherlands", "the netherlands": "Netherlands", nz: "New Zealand", "republic of ireland": "Ireland", "türkiye": "Turkey", turkiye: "Turkey" };
  return map[k] || LLQA_COUNTRIES.find((x) => x.toLowerCase() === k) || t;
};
// the state in the list's own spelling ("texas" → "Texas")
const llqaStateOf = (country, state) => {
  const t = llqaClean(state);
  return (COUNTRY_STATES[country] || []).find((x) => x.toLowerCase() === t.toLowerCase()) || t;
};
// v93: another country's state is not kept when the country is changed: "Canada" with "Texas" still behind it showed an
// empty State box, and the class times were worked out with Texas's clock
const llqaStateKeep = (country, state) => ((COUNTRY_STATES[country] || []).includes(state) ? state : "");
// v95: a country without a list of states: the city box, and what the CRM makes of it
const llqaCityBox = (country, state) => {
  const own = LLQABooking.timezoneFor(country, "");
  const tz = own || LLQABooking.timezoneFor(country, state);
  return {
    label: own ? "City (optional)" : "City (sets the time zone)",
    placeholder: own ? "e.g. " + llqaZoneLabel(own) : "Nearest big city, e.g. Nairobi",
    hint: tz ? { ok: true, text: "✓ Clock of " + llqaZoneLabel(tz) } : { ok: false, text: String(state || "").trim() ? "⚠ This city isn't known: type the nearest big city." : "⚠ Needed: class times are worked out from it." },
  };
};
// the choices of a State box: a value that isn't in the list is shown too, not hidden
const llqaStateOpts = (country, state) => [...new Set(["", ...(COUNTRY_STATES[country || "USA"] || []), ...(state ? [state] : [])])];

/* ---------- the student form ---------- */
const llqaStudentRec = (f) => {
  const r = { ...f };
  ["name", "parent", "family", "phone", "email", "code", "referredBy", "customCourse", "course", "country", "state"].forEach((k) => {
    if (r[k] != null) r[k] = llqaClean(r[k]);
  });
  if (r.country) r.country = llqaCountryOf(r.country);
  if (r.state) r.state = llqaStateOf(r.country, r.state);
  if (r.course === "Other (Custom)" && r.customCourse) r.course = r.customCourse;
  if (/^subject$/i.test(r.course || "")) r.course = "Subject";
  const subs = Array.isArray(r.specificSubject) ? r.specificSubject : String(r.specificSubject || "").split(",");
  const known = typeof ALL_SUBJECTS !== "undefined" ? ALL_SUBJECTS : [];
  r.specificSubject = r.course === "Subject" ? [...new Set(subs.map((x) => llqaClean(x)).filter(Boolean).map((x) => known.find((k) => k.toLowerCase() === x.toLowerCase()) || x))] : [];
  r.notes = r.notes == null ? "" : String(r.notes).trim();
  return r;
};
// "" when the form can be saved
const llqaStudentBad = (r, was) => {
  const need = [["name", "Student Name"], ["parent", "Parent / Guardian Name"], ["course", "Course"]].filter(([k]) => !r[k]).map((x) => x[1]);
  if (r.course === "Other (Custom)") need.push("Custom Course Name");
  if (r.course === "Subject" && !r.specificSubject.length) need.push("Specific Subjects");
  if (need.length) return "Fill in: " + need.join(", ") + ".";
  const num = (v) => (v === "" || v == null ? null : Number(v));
  const same = (k) => was && String(was[k] == null ? "" : was[k]) === String(r[k] == null ? "" : r[k]);
  const states = COUNTRY_STATES[r.country] || [];
  if (r.state && states.length && !states.includes(r.state) && !(same("state") && same("country"))) return llqaAt("“" + r.state + "” is not a state or province of " + r.country + ". Choose it from the list.", ["State / Province"]);
  const age = num(r.age);
  if (!same("age") && age !== null && !(age >= 0 && age <= 100)) return "Age: write a number of years (up to 100), or leave it empty.";
  const fee = num(r.fee_amount);
  if (!same("fee_amount") && fee !== null && !(fee >= 0 && fee <= 1000000)) return "Fee Amount: write the monthly fee as a number (not below zero), or leave it empty.";
  return (
    (same("phone") ? "" : llqaPhoneBad(r.phone, "Phone / WhatsApp") || llqaPhoneFake(r.phone)) ||
    (same("email") ? "" : llqaMailBad(r.email)) ||
    (same("dor") ? "" : llqaDayBad(r.dor, "Date of Registration", "2000-01-01", llqaAddDays(todayPK(), 62)))
  );
};
// the two kinds of course. A child who learns Quran and a subject has two records in one family, each with its own
// teacher, classes, fee and log (before v93 the second was refused, and the office had to invent another parent name)
const llqaKind = (s) => (llqaNameKey(s && s.course) === "subject" ? "subject" : "quran");
const llqaCourseOf = (s) => (llqaKind(s) === "subject" ? llqaSubjects(s) || "Subject" : (s && s.course) || "Quran");
// the name in lists and messages: a child with two records has the course after it, "Zaid Khan (Math)"
const llqaStuName = (s) => {
  if (!s) return "";
  const key = (x) => llqaNameKey(x.name) + "|" + llqaNameKey(x.parent), all = (LLQAApp.ctx || {}).students;
  const n = llqaCached("v93stuNames", [all], () => {
    const m = new Map();
    (all || []).forEach((x) => x && m.set(key(x), (m.get(key(x)) || 0) + 1));
    return m;
  });
  return (s.name || "") + (n.get(key(s)) > 1 ? " (" + llqaCourseOf(s) + ")" : "");
};
// a student already in the list: {same} (name, parent and kind of course), {both} (the same child in the other kind) or
// {name} (the name only)
const llqaStudentTwin = (r, list, id) => {
  const n = llqaNameKey(r.name), p = llqaNameKey(r.parent), k = llqaKind(r);
  const hits = (list || []).filter((s) => s && String(s.id) !== String(id) && llqaNameKey(s.name) === n);
  const mine = hits.filter((s) => llqaNameKey(s.parent) === p).sort((a, b) => (a.status === "quit") - (b.status === "quit"));
  const same = mine.find((s) => llqaKind(s) === k) || null;
  return { same, both: same ? null : mine[0] || null, name: hits[0] || null };
};
const llqaBothAsk = (r, x) =>
  "“" + x.name + "” (parent " + (x.parent || "—") + ") is a student already: " + llqaCourseOf(x) + (llqaTeachersOf(x).length ? " with " + llqaAnd(llqaTeachersOf(x)) : "") + (x.status === "quit" ? " (quit)" : "") + ".\n\n" +
  "OK = the same child also starts " + llqaCourseOf(r) + ": a second record with its own teacher, classes and fee. The parents see both with one Parent ID.\nCancel = go back.";
const llqaTwinText = (r, x) => '⚠ This student already exists.\n\n"' + r.name + '" with parent/lead "' + r.parent + '" is already in the system (' + llqaCourseOf(x) + ")" + (x.status === "quit" ? " (quit" + (x.qDate ? " on " + llqaDateYear(x.qDate) : "") + ") — bring them back instead: Students → Resume, or Sales → Win-back" : "") + ".\n\nIf this is a different person, please update the parent/lead name to distinguish them.";
const llqaTwinAsk = (r, x) => {
  const cc = (y) => llqaPhone(y.phone, y.country);
  return (
    '⚠ A student with the name "' + r.name + '" already exists (parent: ' + (x.parent || "—") + ", teacher: " + llqaTeacherText(x) + ")." +
    (cc(r) && cc(r) === cc(x) ? "\n\nThey also have the SAME phone number — this looks like the same child." : "") +
    "\n\nClick OK to save anyway (different person with same name), or Cancel to go back."
  );
};
// a student's code that another child has already (it is typed by hand): asked, so two children never share one unseen
const llqaCodeAsk = (r, list, id) => {
  const k = llqaNameKey(r.code), same = (x) => llqaNameKey(x.name) === llqaNameKey(r.name) && llqaNameKey(x.parent) === llqaNameKey(r.parent);
  const x = k && (list || []).find((s) => s && String(s.id) !== String(id) && s.status !== "quit" && llqaNameKey(s.code) === k && !same(s));
  return !x || confirm("The student code “" + r.code + "” is already " + x.name + "'s (parent " + (x.parent || "—") + ").\n\nOK = save with the same code anyway.\nCancel = go back and write another code.");
};
// a brother or sister shares the family's Parent ID (v67): the same WhatsApp number, or the same family group. v93: the
// name of a group alone ("Khan Family") can be two families, and one Parent ID shows each the other's children: unless
// the parent's name agrees too, the person is asked. → {sib} | {ask: a student of that group} | {}
const llqaKinOf = (r, lists) => {
  const digits = llqaPhone(r.phone, r.country), fam = llqaNameKey(r.family), par = llqaNameKey(r.parent);
  const all = lists.flat().filter((x) => x && x.parentId);
  const tel = (x) => llqaPhone(x.phone, x.country);
  const one = digits && all.find((x) => tel(x) === digits);
  if (one) return { sib: one };
  const same = fam ? all.filter((x) => llqaNameKey(x.family) === fam) : [];
  if (!same.length) return {};
  const sure = same.filter((x) => par && llqaNameKey(x.parent) === par && !(digits && tel(x)));
  return sure.length && new Set(sure.map((x) => llqaPidUp(x.parentId))).size === 1 ? { sib: sure[0] } : { ask: sure[0] || same[0] };
};
const llqaFamilyAsk = (r, x) =>
  "“" + r.family + "” is already the family group of " + x.name + " (parent " + (x.parent || "—") + (x.phone ? ", " + x.phone : "") + ").\n\nIs " + r.name + " from the same family?\n\n" +
  "OK = the same family: one Parent ID, and the parents see all these children in their portal.\n";
// the record of a new student, from a checked form and its booking plan (one place: the forms, and the import of v95)
const llqaStudentMake = (r, pl, o) => {
  const B = LLQABooking, today = todayPK(), both = o.twin && o.twin.both, rows = Array.isArray(r.schedule) ? r.schedule : [];
  const trial = llqaInTrial(r);
  const fields = llqaClassFields(pl.items.map((it) => ({ day: it.day, time: it.time, teacher: it.teacher, pktDay: it.pktDay, pktSlot: it.slot })));
  const named = !pl.items.length && r.teacher && r.teacher !== "Unassigned" && rows[0] && rows[0].teacher === r.teacher ? r.teacher : ""; // chosen without a time
  return {
    id: B.nextStudentId([o.list, o.master, ...(o.more || [])], o.teachers),
    name: r.name, code: r.code || "", age: parseInt(r.age) || 0, gender: r.gender || "", parent: r.parent, family: r.family || (both && both.family) || "",
    country: r.country || "USA", state: r.state || "", course: r.course,
    ...fields,
    teacher: pl.items.length ? fields.teacher : named || "Unassigned",
    hoursPerWeek: pl.items.length ? fields.hoursPerWeek : r.hoursPerWeek || "",
    fee: r.fee || "trial", dor: r.dor || today, phone: r.phone || (both && both.phone) || "", email: r.email || (both && both.email) || "", classType: r.classType || "Regular",
    fee_amount: r.fee_amount || "", currency: r.currency || "USD", status: "active",
    page: 0, qaida: 0, attended: 0, totalClasses: 0, attendance: 100, lastLesson: "", lastDate: "", lB: "Good", lP: "Satisfactory", lH: "Not Assigned", lR: "N/A", lT: "N/A",
    notes: r.notes, referredBy: r.referredBy || "", specificSubject: r.specificSubject,
    trial: trial ? "trial" : "", trialStart: trial ? r.dor || today : "", trialTarget: trial ? llqaTrialTarget(r) : "", // v65
    tz: pl.tz || "", addedAt: today, teacherGender: r.teacherGender || "", // v66, v67
    addedBy: llqaPayActor(), ...llqaFamFields(r), // v95: who added them (the admins hear of it), the family discount
    parentId: (((o.kin || {}).sib || (o.kin || {}).ask) || {}).parentId || B.newParentId([...o.list, ...o.master]),
  };
};
const llqaPlanProblem = (list, at) => llqaAt("Student NOT saved — please fix the class schedule first:\n\n• " + list.join("\n• "), at || []);
// a new student, from any page: checked, booked in the Timetable (every class or none) and saved in one step
// → {error} | {cancelled} | {ok, student}. o: {refId, waitId, leadId}
let llqaAddBusy = 0;
const llqaStudentAdd = (form, o) => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking, today = todayPK(), opt = o || {};
  if (Date.now() - llqaAddBusy < 700) return { cancelled: true }; // the button pressed twice
  if (typeof ctx.setStudents !== "function") return { error: "Not ready yet — try again in a moment." };
  if (!llqaCanManage()) return { error: llqaOfficeOnly() };
  const r = llqaStudentRec(form);
  const bad = llqaStudentBad(r);
  if (bad) return { error: bad };
  const list = ctx.students || [], master = ctx.salesMasterData || [], teachers = ctx.teachers || [];
  // "Add sibling": the brother or sister it was opened from. One family has one Parent ID and one family group (without
  // a phone number the new child got another Parent ID, and the parents a second sign-in)
  const sib = form._siblingOf != null ? list.find((x) => x && String(x.id) === String(form._siblingOf)) : null;
  const twin = llqaStudentTwin(r, list);
  if (twin.same) return { error: llqaAt(llqaTwinText(r, twin.same), [["Student Name|Name", "This student is in the list already."]]) };
  if (twin.both ? !confirm(llqaBothAsk(r, twin.both)) : twin.name && !confirm(llqaTwinAsk(r, twin.name))) return { cancelled: true };
  if (!llqaCodeAsk(r, list)) return { cancelled: true };
  const base = sib || twin.both; // whose family it is
  const kin = base ? { sib: base } : llqaKinOf(r, [list, master]);
  if (kin.ask && !confirm(llqaFamilyAsk(r, kin.ask) + "Cancel = another family: go back and write another group name (for example “" + r.family + " – " + r.parent + "”).")) return { cancelled: true };
  const isQ = r.course !== "Subject";
  const rows = Array.isArray(r.schedule) ? r.schedule : [];
  const pl = B.plan({
    rows, country: r.country, state: r.state, teachers, isQuran: isQ, master: isQ ? (rows[0] && rows[0].teacher) || "" : "", child: r,
    fit: (t) => llqaTeacherMisfit(t, r.course, r.specificSubject),
  });
  if (pl.problems.length) return { error: llqaPlanProblem(pl.problems, pl.at) };
  const next2 = llqaMeetsOk(pl.items, r, pl.tz); // v98: a make-up or a substitute's class on one of the dates
  if (!next2) return { cancelled: true };
  const stu = llqaStudentMake(r, pl, { list, master, teachers, twin, kin, more: [lsRead("students", []), lsRead("salesMasterData", [])] });
  const sibNew = base && ((stu.family && !base.family) || !base.parentId) ? { family: base.family || stu.family, parentId: base.parentId || stu.parentId } : null;
  let next = null;
  if (pl.items.length) {
    if (typeof ctx.setTeachers !== "function") return { error: "Student NOT saved — the Timetable is still loading. Please try again in a moment." };
    const res = B.book(teachers, pl.items, { ...stu, sub: isQ ? "" : llqaSubjects(stu) || "Subject" });
    if (!res.ok) return { error: "Student NOT saved — the Timetable changed while the form was open:\n\n• " + res.problems.join("\n• ") };
    next = res.teachers;
  }
  llqaAddBusy = Date.now();
  // v81.1: the referral first, from the latest list (see the App's own referrals for students "referred by")
  if (opt.refId != null && typeof ctx.setSalesReferrals === "function")
    ctx.setSalesReferrals((prev) => (prev || []).map((x) => (x && x.id === opt.refId ? { ...x, status: "Enrolled", studentId: stu.id, enrolledDate: today } : x)));
  ctx.setStudents((prev) => [...(prev || []).map((x) => (sibNew && x && String(x.id) === String(base.id) ? { ...x, ...sibNew } : x)), stu]);
  if (opt.waitId) llqaWaitDone(opt.waitId, stu.id); // v65: booked from the waitlist
  if (opt.leadId && typeof llqaLeadBooked === "function") llqaLeadBooked(opt.leadId, stu); // v67: the lead follows this student
  if (next) ctx.setTeachers(next);
  const fam = list.filter((x) => x && x.parentId && llqaPidUp(x.parentId) === llqaPidUp(stu.parentId));
  const shares = fam.filter((x) => x !== twin.both).map((x) => x.name); // v93: said, so a wrong family is seen
  if (base || kin.ask) llqaFamKeep([...fam, stu]); // a person said it is one family: the daily check doesn't ask again
  setTimeout(() => alert(B.bookingSummary(stu.name, pl.items, stu.parentId) + (twin.both ? "\n\nTheir " + llqaCourseOf(twin.both) + " record stays as it is; both have this ID." : "") + (shares.length ? "\n\nThe same family as " + llqaFew(shares, 6) + ": they share this ID." : "")), 0);
  // v65: one click to send the welcome message (class times + Parent ID); v66: a family from before the CRM gets the
  // Parent Portal intro instead
  const old = llqaExisting(stu);
  next2();
  llqaToast({
    kind: "welcome", key: "welcome-" + stu.id, studentId: stu.id, student: stu, template: old ? "portalIntro" : "welcome",
    text: old
      ? "✓ " + stu.name + " added as an existing student (registered " + llqaDateYear(stu.dor) + "). Send the Parent Portal intro with their Parent ID?"
      : "✓ " + stu.name + " added. Send the welcome message with the class times and Parent ID?",
  });
  return { ok: true, student: stu };
};

/* ---------- editing a student ---------- */
const llqaRowsText = (rows) => rows.map((r) => r.day + " " + LLQABooking.timeLabel(r.time)).join(", ");
// the student's classes when the family's time zone changes. → {items, tz} to book, {keep: tz} nothing to move,
// {error}, or {cancelled}
const llqaZoneChange = (s, now, teachers) => {
  const B = LLQABooking;
  const rows = llqaRowsOf(s);
  const z0 = B.timezoneFor(s.country, s.state) || s.tz || "", z1 = B.timezoneFor(now.country, now.state) || "";
  if (!rows.length) return { keep: z1 };
  if (!z1) return { error: llqaAt("Choose the State / Province: " + s.name + "'s class times need the family's time zone.", ["State / Province|State"]) };
  const slots = (z) => rows.map((r) => { const k = B.toPkt(r.day, r.time, z); return k ? k.rowDay + k.slot + k.pktDay : ""; }).join();
  if (!z0 || z0 === z1 || slots(z0) === slots(z1)) return { keep: z1 };
  const isQ = now.course !== "Subject";
  const plan = (list) => B.plan({ rows: list, country: now.country, state: now.state, teachers, isQuran: isQ, master: isQ ? list[0].teacher : "", own: s });
  const where = now.state || now.country;
  // the same clock time for the family
  const a = plan(rows);
  // the same moment in Pakistan, as the family's clock shows it in the new place
  const pk = B.offsetAt("Asia/Karachi", new Date()) - B.offsetAt(z1, new Date());
  const there = rows.map((r) => {
    const k = B.toPkt(r.day, r.time, z0);
    if (!k) return r;
    const [h, m] = k.slot.split(":").map(Number);
    const v = h * 60 + m - pk, w = ((v % 1440) + 1440) % 1440;
    const hh = Math.floor(w / 60) % 12 || 12;
    return { ...r, day: B.DAYS[(((B.DAYS.indexOf(k.pktDay) + Math.floor(v / 1440)) % 7) + 7) % 7], time: String(hh).padStart(2, "0") + String(w % 60).padStart(2, "0") + " " + (w >= 720 ? "PM" : "AM") };
  });
  const b = plan(there);
  const who = [...new Set(rows.map((r) => r.teacher))].join(" and ");
  const pkText = (pl) => pl.items.map((it) => it.pktDay + " " + B.fmt12(it.slot)).join(", ");
  const okA = !a.problems.length, okB = !b.problems.length;
  if (okA) {
    if (confirm(s.name + " moves to " + where + ".\n\nOK = keep the family's times (" + llqaRowsText(rows) + "). In Pakistan they become " + pkText(a) + " — " + who + " is free then, the Timetable is moved." + (okB ? "\n\nCancel = keep the Pakistan times instead (the family's times become " + llqaRowsText(there) + ")." : "\n\nCancel = go back without saving."))) return { items: a.items, tz: z1 };
    return okB ? { items: b.items, tz: z1 } : { cancelled: true };
  }
  if (okB) {
    if (confirm(s.name + " moves to " + where + ".\n\nAt the family's same times (" + llqaRowsText(rows) + ") the class can't stay with " + who + ":\n• " + a.problems.join("\n• ") + "\n\nOK = keep the Pakistan times: the family's times become " + llqaRowsText(there) + ".\nCancel = go back (use Change classes to pick new times first).")) return { items: b.items, tz: z1 };
    return { cancelled: true };
  }
  return { error: llqaAt("In " + where + " " + s.name + "'s classes don't fit " + who + "'s hours:\n• " + a.problems.join("\n• ") + "\n\nPress “Change classes” and choose the new times or teacher, then change the place.", [[now.state !== s.state ? "State / Province|State|Country" : "Country", "The classes don't fit the teacher's hours there."]]) };
};
// the fields a trial keeps (one rule for both pages)
const llqaTrialFields = (was, r) => {
  const t = llqaInTrial(r), today = todayPK();
  const won = llqaInTrial(was) && r.fee === "paid" && !t;
  return {
    trial: t ? "trial" : "",
    trialStart: t ? was.trialStart || r.trialStart || today : was.trialStart || "",
    trialTarget: t ? llqaTrialTarget({ ...was, ...r }) : r.trialTarget || was.trialTarget || "",
    convertedAt: won ? was.convertedAt || today : was.convertedAt || "",
    trialOutcome: won ? "converted" : was.trialOutcome || "",
  };
};
// v93: a student's referral (Sales → References) follows their record: the name, and who referred them (the reward went
// by the old name). "Referred by" cleared: the referral the CRM made by itself goes, unless a reward was given for it
const llqaRefFollow = (s, now) => {
  const ctx = LLQAApp.ctx || {}, t = (v) => llqaClean(v), id = String(s.id);
  if (typeof ctx.setSalesReferrals !== "function") return;
  const mine = (r) => r && r.studentId != null && String(r.studentId) === id;
  const by = t(now.referredBy), moved = by !== t(s.referredBy), named = t(now.name) !== t(s.name);
  if ((!moved && !named) || !(ctx.salesReferrals || []).some(mine)) return;
  const paid = new Set((ctx.rewards || []).filter(Boolean).map((x) => String(x.referralId)));
  ctx.setSalesReferrals((prev) =>
    (prev || [])
      .filter((r) => !(mine(r) && moved && !by && r._auto && !paid.has(String(r.id))))
      .map((r) => (!mine(r) ? r : { ...r, ...(named ? { studentName: now.name } : {}), ...(moved && by ? { referredBy: now.referredBy, referrerId: "" } : {}) })),
  );
};
// v93: a child's or a parent's new name follows in every record that has the child's number: payments, moves, leave cover,
// make-ups, requests, ratings, the message log, rewards (a search by the new name found none of them)
const llqaNamesFollow = (was, now) => {
  const ctx = LLQAApp.ctx || {}, id = String(was.id), t = llqaClean;
  const kid = t(now.name) && t(now.name) !== t(was.name), par = t(now.parent) && t(was.parent) && t(now.parent) !== t(was.parent);
  if (!kid && !par) return;
  const swap = (set, key, kidIn, parentIn) => {
    if (typeof set !== "function") return;
    set((prev) => {
      let any = false;
      const out = (prev || []).map((r) => {
        if (!r || r[key] == null || String(r[key]) !== id) return r;
        const n = {};
        if (par) (parentIn || []).forEach((f) => { if (t(r[f]) === t(was.parent)) n[f] = now.parent; });
        if (kid) kidIn.forEach((f) => { if (t(r[f]) === t(was.name)) n[f] = now.name; else if (r[f] === "Parent of " + was.name) n[f] = "Parent of " + now.name; });
        if (!Object.keys(n).length) return r;
        any = true;
        return { ...r, ...n };
      });
      return any ? out : prev;
    });
  };
  swap(ctx.setArPayments, "studentId", ["studentName"], ["parent", "payer"]);
  swap(ctx.setShifts, "studentId", ["student"], ["lead"]);
  swap(ctx.setCovers, "sid", ["student"]);
  swap(ctx.setMakeups, "sid", ["student"], ["parent"]);
  swap(ctx.setParentRequests, "studentId", ["student"], ["parent"]);
  swap(ctx.setTeacherFeedback, "studentId", ["author"], ["author"]);
  swap(ctx.setParentNotes, "studentId", ["author"], ["author"]);
  swap(ctx.setMessageLog, "studentId", ["name"]);
  swap(ctx.setWaitlist, "studentId", ["name"], ["parent"]);
  swap(ctx.setLeads, "studentId", ["name"], ["parent"]);
  swap(ctx.setRewards, "referredId", ["referred"]);
  swap(ctx.setRewards, "referrerId", ["referrer"]);
  swap(ctx.setSalesReferrals, "referrerId", ["referrer"], ["referrer"]);
};
// v93: the same child's other record (Quran and a subject): the name, the parent, the contact and the place follow
const llqaChildFollow = (was, now) => {
  const eq = (a, b) => llqaClean(a) === llqaClean(b), place = !eq(was.country, now.country) || !eq(was.state, now.state);
  LLQABooking.childOther(was).filter((x) => llqaKind(x) !== llqaKind(was)).forEach((x, i) => {
    const f = {};
    ["name", "parent"].forEach((k) => { if (!eq(was[k], now[k])) f[k] = now[k]; });
    ["phone", "email", "gender", "age", "family"].forEach((k) => { if (!eq(was[k], now[k]) && !eq(x[k], now[k]) && (eq(x[k], was[k]) || !llqaClean(x[k]))) f[k] = now[k]; });
    if (place && eq(x.country, was.country) && eq(x.state, was.state)) Object.assign(f, { country: now.country, state: now.state });
    const what = Object.keys(f);
    if (!what.length) return;
    setTimeout(() => {
      const cur = llqaFindStudent(x.id), res = cur && llqaStudentEdit(x.id, { ...cur, ...f }, true);
      if (res && res.error) alert("Not changed in " + x.name + "'s " + llqaCourseOf(x) + " record:\n\n" + res.error);
      else if (res) llqaToast({ kind: "info", key: "both-" + x.id, ttl: 12000, text: (res.ok ? "✓ Also changed in " : "Not changed in ") + now.name + "'s " + llqaCourseOf(x) + " record: " + what.join(", ") + "." });
    }, 150 * (i + 1));
  });
};
// saving Edit Student (Students and Sales): what was cleared is cleared, the classes stay unless the change can't keep
// them — then the person is asked. → {error} | {cancelled} | {ok, student}
const llqaStudentEdit = (id, form, second) => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking;
  const s = (ctx.students || []).find((x) => x && String(x.id) === String(id));
  if (!s) return { error: "This student is no longer in the list." };
  if (!llqaCanManage()) return { error: llqaOfficeOnly() };
  const r = llqaStudentRec(llqaFormNow(form, s)); // v93: what wasn't touched in the window is as it is now
  const bad = llqaStudentBad(r, s);
  if (bad) return { error: bad };
  if (llqaNameKey(r.name) !== llqaNameKey(s.name) || llqaNameKey(r.parent) !== llqaNameKey(s.parent) || llqaKind(r) !== llqaKind(s)) {
    const twin = llqaStudentTwin(r, ctx.students, id);
    if (twin.same) return { error: llqaAt(llqaTwinText(r, twin.same), [["Student Name|Name", "This student is in the list already."]]) };
    if (!twin.both && twin.name && llqaNameKey(r.name) !== llqaNameKey(s.name) && !confirm(llqaTwinAsk(r, twin.name))) return { cancelled: true };
  }
  if (llqaNameKey(r.code) !== llqaNameKey(s.code) && !llqaCodeAsk(r, ctx.students, id)) return { cancelled: true };
  const has = (k) => Object.prototype.hasOwnProperty.call(form, k);
  const pick = {};
  ["name", "gender", "parent", "family", "country", "state", "course", "fee", "phone", "email", "classType", "fee_amount", "currency", "notes", "code", "referredBy", "status"].forEach((k) => {
    if (has(k) && r[k] !== undefined) pick[k] = r[k] == null ? "" : r[k];
  });
  if (has("age")) pick.age = parseInt(r.age) || 0;
  if (has("dor")) pick.dor = r.dor || s.dor || todayPK();
  pick.country = pick.country || s.country || "USA";
  pick.specificSubject = r.specificSubject;
  const next = { ...s, ...pick, ...llqaTrialFields(s, r) };
  const teachers = ctx.teachers || [];
  const cells = B.studentCells(teachers, s);
  const rows = llqaRowsOf(s);
  let list = null, fields = {}, after = null;
  // the teacher can't teach the new course or subject
  const misfit = rows.length ? [...new Set(rows.map((x) => x.teacher))].map((n) => { const t = teachers.find((x) => x && x.name === n); const w = t && !llqaTeacherMisfit(t, s.course, s.specificSubject) && llqaTeacherMisfit(t, next.course, next.specificSubject); return w ? n + " " + w : ""; }).filter(Boolean) : [];
  if (misfit.length) {
    if (!confirm(misfit.join("; ") + ".\n\nOK = save, free " + s.name + "'s " + rows.length + " class" + (rows.length === 1 ? "" : "es") + " (" + llqaRowsText(rows) + ") and choose a new teacher now.\nCancel = go back.")) return { cancelled: true };
    list = B.release(teachers, cells);
    fields = llqaClassFields([]);
    after = () => llqaOpen("reschedule", { studentId: s.id });
  } else {
    const zone = next.country !== s.country || next.state !== s.state ? llqaZoneChange(s, next, teachers) : null;
    if (zone && (zone.error || zone.cancelled)) return zone;
    if (zone) next.tz = zone.tz || zone.keep || "";
    if (zone && zone.items) {
      const res = B.rebook(teachers, cells, zone.items, { ...next, sub: next.course === "Subject" ? llqaSubjects(next) || "Subject" : "" });
      if (!res.ok) return { error: "Not saved — the Timetable changed while the form was open:\n\n• " + res.problems.join("\n• ") };
      list = res.teachers;
      fields = llqaClassFields(zone.items.map((it) => ({ day: it.day, time: it.time, teacher: it.teacher, pktDay: it.pktDay, pktSlot: it.slot })));
    } else if (cells.length && ["name", "parent", "age", "course", "country", "state", "phone", "gender", "family", "specificSubject"].some((k) => llqaStable(next[k] == null ? "" : next[k]) !== llqaStable(s[k] == null ? "" : s[k]))) list = B.updateCells(teachers, cells, next, true);
  }
  // the hours follow the classes; typed by hand only while there are none
  if (!rows.length && has("hoursPerWeek")) fields.hoursPerWeek = r.hoursPerWeek || "";
  const saved = { ...pick, ...llqaTrialFields(s, r), ...(next.tz !== undefined ? { tz: next.tz } : {}), ...fields };
  if (s.famPct && pick.fee_amount !== undefined && Number(pick.fee_amount) !== Number(s.fee_amount)) Object.assign(saved, { famPct: "", feeFull: "" }); // v95: another fee now
  // v100: a new fee counts from the next bill; the ones already out keep theirs
  const cur0 = s.currency || "USD";
  const kept = pick.fee_amount !== undefined && Number(pick.fee_amount) > 0 && Number(s.fee_amount) > 0 && Number(pick.fee_amount) !== Number(s.fee_amount) && (pick.currency || cur0) === cur0 ? llqaFeeKeep(s) : null;
  if (kept) saved.feeWas = kept.feeWas;
  // another currency: the earlier fees were in the old one; every month still open costs the new fee, and it is said
  const curNow = pick.currency || cur0, money = curNow !== cur0 && Number(s.fee_amount) > 0 ? llqaFeeCycle(s, ctx.arPayments) : null;
  if (curNow !== cur0) saved.feeWas = [];
  if (list) ctx.setTeachers(list);
  ctx.setStudents((prev) => (prev || []).map((x) => (x && String(x.id) === String(id) ? { ...x, ...saved } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...saved }]);
  if (kept) llqaFeeKeptNotice({ ...s, ...saved }, kept, cur0);
  if (money && money.left > 0) {
    const open = money.months.filter((m) => m.left > 0).reverse();
    llqaToast({ kind: "info", key: "feecur-" + s.id, ttl: 60000, text: "💱 " + (saved.name || s.name) + " pays in " + curNow + " now. Still open from before: " + llqaOwedText(money) + ". " + (open.length === 1 ? "That month costs " : "Each of these months costs ") + (saved.fee_amount || s.fee_amount) + " " + curNow + " from now on. Was part of one paid already? Check it in Fee Cycle.", actions: [{ label: "Fee Cycle", run: () => llqaGo("sales", "fees") }] });
  }
  llqaRefFollow(s, { ...s, ...saved });
  llqaNamesFollow(s, { ...s, ...saved });
  if (list && typeof llqaWaitCheck === "function" && (misfit.length || fields.schedule)) llqaWaitCheck(teachers, list);
  if (after) setTimeout(after, 0);
  if (!second) llqaChildFollow(s, { ...s, ...saved });
  return { ok: true, student: { ...s, ...saved } };
};
// a student who quit or was deleted: the make-ups and cover planned for them from today are cancelled (the teacher was
// still told to teach them), and what the family asked about classes is closed. A payment the family reported stays
// open: the office must still look at it. → what was closed, in words
const llqaStudentGoneRest = (s, why) => {
  const ctx = LLQAApp.ctx || {}, id = String(s.id), today = todayPK(), at = new Date().toISOString();
  const by = (ctx.user && (ctx.user.name || ctx.user.role)) || "";
  const mk = (m) => m && m.status === "booked" && String(m.sid) === id && String(m.date) >= today;
  const cv = (x) => x && x.sid != null && String(x.sid) === id && String(x.date) >= today;
  const rq = (r) => r && r.status === "pending" && String(r.studentId) === id && (r.type === "leave" || r.type === "time" || r.type === "proposal");
  const n = (list, f) => (list || []).filter(f).length;
  const wt = (w) => w && w.status === "waiting" && w.studentId != null && w.studentId !== "" && String(w.studentId) === id; // v100: still “can be booked now”
  const a = n(ctx.makeups, mk), b = n(ctx.covers, cv), d = n(ctx.parentRequests, rq), e = n(ctx.waitlist, wt);
  if (e && typeof ctx.setWaitlist === "function") ctx.setWaitlist((prev) => (prev || []).map((w) => (wt(w) ? { ...w, status: "cancelled", closedAt: at, why } : w)));
  if (a && typeof ctx.setMakeups === "function") ctx.setMakeups((prev) => (prev || []).map((m) => (mk(m) ? { ...m, status: "cancelled", cancelledAt: at, missedKey: "" } : m)));
  if (b && typeof ctx.setCovers === "function") ctx.setCovers((prev) => (prev || []).filter((x) => !cv(x)));
  if (d && typeof ctx.setParentRequests === "function") ctx.setParentRequests((prev) => (prev || []).map((r) => (rq(r) ? { ...r, status: "declined", reply: why, decidedAt: at, decidedBy: by } : r)));
  return [a ? a + " make-up class" + (a === 1 ? "" : "es") : "", b ? b + " cover class" + (b === 1 ? "" : "es") : "", d ? d + " open request" + (d === 1 ? "" : "s") : "", e ? llqaMany(e, "waiting time") : ""].filter(Boolean).join(", ");
};
// removing a student: their slots are freed (both pages), payments and class records stay in the reports
const llqaStudentRemove = (id, noAsk, list, joined) => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking;
  const s = (ctx.students || []).find((x) => x && String(x.id) === String(id));
  if (!s || (!llqaCanManage() && llqaOfficeOnly())) return false;
  const teachers = list || ctx.teachers || [];
  const cells = B.studentCells(teachers, s);
  if (!noAsk && !confirm("Delete " + s.name + " from the students?" + (cells.length ? "\n\nTheir " + cells.length + " class" + (cells.length === 1 ? "" : "es") + " in the Timetable will be freed:\n" + B.cellsText(cells) : "") + "\n\nIf the family has stopped, “Quit” keeps their history and lets you win them back.")) return false;
  if (cells.length || list) {
    const freed = B.release(teachers, cells);
    ctx.setTeachers(freed);
    llqaWaitCheck(teachers, freed); // v65: tell the admin if a waiting family fits
  }
  llqaStudentGoneRest(s, "No longer a student.");
  if (!joined && llqaLeadFree(s)) llqaToast({ kind: "info", key: "leadfree-" + id, ttl: 12000, text: "🎯 The trial of " + s.name + " came from a lead: it is open again under Sales, Leads.", actions: [{ label: "Leads", run: () => llqaGo("sales", "leads") }] }); // v100
  ctx.setStudents((prev) => (prev || []).filter((x) => x && String(x.id) !== String(id)));
  return true;
};
// a student who quit comes back: their old classes are booked again when every slot is still free, else new times are
// chosen. Shared by Students → Resume and Sales → Win-back
const llqaStudentBack = (id) => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking;
  const s = llqaFindStudent(id);
  if (!s) return "";
  const teachers = ctx.teachers || [];
  const rows = llqaRowsOf(s);
  const cells = B.studentCells(teachers, s);
  if (!rows.length) return "Choose their classes with Change classes.";
  const isQ = s.course !== "Subject";
  const pl = B.plan({ rows, country: s.country, state: s.state, teachers, isQuran: isQ, master: isQ ? rows[0].teacher : "", own: s, fit: (t) => llqaTeacherMisfit(t, s.course, s.specificSubject) });
  const put = (fields, list) => {
    if (list) ctx.setTeachers(list);
    ctx.setStudents((prev) => (prev || []).map((x) => (x && String(x.id) === String(id) ? { ...x, ...fields } : x)));
    if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster([{ ...s, ...fields, status: "active" }]);
  };
  if (!pl.problems.length) {
    const res = B.rebook(teachers, cells, pl.items, { ...s, sub: isQ ? "" : llqaSubjects(s) || "Subject" });
    if (res.ok) {
      put({ ...llqaClassFields(pl.items.map((it) => ({ day: it.day, time: it.time, teacher: it.teacher, pktDay: it.pktDay, pktSlot: it.slot }))), tz: pl.tz || s.tz || "" }, res.teachers);
      return "Their classes are booked again: " + llqaRowsText(rows) + " with " + rows[0].teacher + ".";
    }
  }
  // not free any more: nothing half-booked is kept
  put(llqaClassFields([]), cells.length ? B.release(teachers, cells) : null);
  setTimeout(() => llqaOpen("reschedule", { studentId: id }), 0);
  return "Their old times are taken (" + llqaRowsText(rows) + ") — choose new ones.";
};

/* ---------- v93: in the CRM twice ---------- */
// The forms refuse a second copy. Two offices adding the same child in the same moment, or records from before, can still
// leave one, and one Parent ID can stand on two families. Found on every staff computer, once a day in the notices.
// → [{key, kind: "student" | "teacher" | "family", why, list}]
// the children of one Parent ID, parted where neither the parent's name nor the phone number joins them
const llqaFamParts = (g) => {
  let parts = [];
  g.filter((x) => llqaNameKey(x.parent)).forEach((x) => {
    const p = llqaNameKey(x.parent), t = llqaPhone(x.phone, x.country);
    const hit = parts.filter((y) => y.p.has(p) || (t && y.t.has(t)));
    parts = parts.filter((y) => !hit.includes(y));
    parts.push({ list: [...hit.flatMap((y) => y.list), x], p: new Set([...hit.flatMap((y) => [...y.p]), p]), t: new Set([...hit.flatMap((y) => [...y.t]), ...(t ? [t] : [])]) });
  });
  return parts;
};
const llqaFamKey = (g) => "family:" + llqaPidUp(g[0].parentId) + ":" + [...new Set(g.map((x) => llqaNameKey(x.parent)).filter(Boolean))].sort().join("|");
const llqaTwinOk = (key) => llqaSetOpt({ twinsOk: [...new Set([...((LLQAApp.ctx.automation || {}).twinsOk || []), key])].slice(-200) });
const llqaFamKeep = (g) => {
  if (llqaFamParts(g).length > 1 && !((LLQAApp.ctx.automation || {}).twinsOk || []).includes(llqaFamKey(g))) llqaTwinOk(llqaFamKey(g));
};
const llqaTwins = () => {
  const ctx = LLQAApp.ctx || {};
  return llqaCached("v93twins", [ctx.students, ctx.teachers, ctx.automation], () => {
    const out = [], done = new Set((ctx.automation || {}).twinsOk || []);
    const groups = (list, keyOf) => {
      const m = new Map();
      list.forEach((x) => { const k = keyOf(x); if (k) m.set(k, (m.get(k) || []).concat(x)); });
      return [...m.values()].filter((g) => g.length > 1);
    };
    const add = (kind, why, list) => {
      const key = kind === "family" ? llqaFamKey(list) : kind + ":" + list.map((x) => String(x.id)).sort().join(",");
      if (done.has(key)) return;
      done.add(key);
      out.push({ key, kind, why, list });
    };
    const kids = (ctx.students || []).filter((s) => s && s.status !== "quit" && llqaNameKey(s.name));
    const tel = (s) => llqaPhone(s.phone, s.country);
    groups(kids, (s) => llqaNameKey(s.name) + "|" + llqaNameKey(s.parent) + "|" + llqaKind(s)).forEach((g) => add("student", "the same name and parent", g));
    groups(kids, (s) => (tel(s) ? llqaNameKey(s.name) + "|" + tel(s) + "|" + llqaKind(s) : "")).forEach((g) => add("student", "the same name and phone number", g));
    const ts = (ctx.teachers || []).filter((t) => t && !llqaTeacherGone(t));
    groups(ts, (t) => llqaNameKey(t.code)).forEach((g) => add("teacher", "the same code", g));
    groups(ts, (t) => llqaNameKey(t.name)).forEach((g) => add("teacher", "the same name", g));
    // v98: one person as two teachers could be booked twice at one moment
    groups(ts, (t) => { const d = String(t.cnic || "").replace(/\D/g, ""); return d.length >= 9 ? d : ""; }).forEach((g) => add("teacher", "the same CNIC — one person needs one record, or two students can get the same time", g));
    groups(ts, (t) => llqaPhone(t.phone, "Pakistan")).filter((g) => g.length < 4).forEach((g) => add("teacher", "the same phone number — if it is one person, keep one record, or two students can get the same time", g));
    groups(kids, (s) => llqaPidUp(s.parentId)).forEach((g) => {
      const parts = llqaFamParts(g);
      if (parts.length > 1) add("family", "one Parent ID (" + g[0].parentId + ") for " + llqaFew(parts.map((y) => y.list[0].parent), 4).replace(/, ([^,]+)$/, " and $1"), g);
    });
    return out;
  });
};
const llqaTwinToast = (list) => ({
  kind: "info", key: "twins",
  text: "👥 Check these: " + list.slice(0, 3).map((x) => llqaFew([...new Set(x.list.map((y) => y.name))], 3) + " (" + x.why + ")").join("; ") + (list.length > 3 ? " and " + (list.length - 3) + " more" : "") + ".",
  actions: [{ label: "Review", run: () => llqaOpen("twins", {}) }],
});
// what hangs on a student. The copy with the booked classes stays: its payments, logs and messages follow by themselves,
// classes don't (they are freed); then the one with the most payments and logs, then the older one
const llqaTwinHas = (s) => {
  const ctx = LLQAApp.ctx || {};
  return { rows: llqaRowsOf(s), pays: (ctx.arPayments || []).filter((p) => p && String(p.studentId) === String(s.id)).length, logs: llqaDpOf(ctx.dailyProgress || [], s.id).length };
};
const llqaTwinKeep = (list) => {
  const n = (s) => { const h = llqaTwinHas(s); return (s.status === "quit" ? 0 : 1e9) + h.rows.length * 1e6 + h.pays * 1000 + h.logs * 10; };
  return list.slice().sort((a, b) => n(b) - n(a) || String(a.addedAt || a.dor || "").localeCompare(String(b.addedAt || b.dor || "")))[0];
};
// the other copy goes: what was kept under its number (payments, class logs, messages, requests, the referral) goes to
// the one that stays; its own classes are freed. Classes typed by name only that are in neither record stay, as theirs
const llqaTwinDrop = (s, keep) => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking, h = llqaTwinHas(s), id = String(s.id);
  if (!llqaCanManage()) return llqaOfficeOnly();
  const n = [h.pays ? h.pays + " payment" + (h.pays === 1 ? "" : "s") : "", h.logs ? h.logs + " logged class" + (h.logs === 1 ? "" : "es") : ""].filter(Boolean).join(" and ");
  if (!confirm("Delete this copy of " + s.name + "? The other one stays (" + (keep.teacher || "no teacher") + ", " + (llqaRowsText(llqaRowsOf(keep)) || "no classes yet") + ")." + (h.rows.length ? "\n\nThis copy's classes in the Timetable are freed: " + llqaRowsText(h.rows) + "." : "") + (n ? "\n\nIts " + n + " go to the one that stays." : ""))) return "";
  const mine = (x) => x && x.studentId != null && String(x.studentId) === id;
  const to = (x) => ({ ...x, studentId: keep.id, ...(x.studentName ? { studentName: keep.name } : {}) });
  ["setArPayments", "setParentNotes", "setParentRequests", "setTeacherFeedback", "setShifts", "setLeads", "setWaitlist"].forEach((k) => {
    if (typeof ctx[k] === "function") ctx[k]((prev) => ((prev || []).some(mine) ? prev.map((x) => (mine(x) ? to(x) : x)) : prev));
  });
  if (h.logs && typeof ctx.setDailyProgress === "function") {
    const at = (p) => p.date + "|" + (p.slot || ""), has = new Set(llqaDpOf(ctx.dailyProgress || [], keep.id).map(at));
    ctx.setDailyProgress((prev) => (prev || []).flatMap((p) => (!mine(p) ? [p] : has.has(at(p)) ? [] : [{ ...to(p), id: undefined }])));
  }
  if (typeof ctx.setSalesReferrals === "function") {
    const paid = new Set((ctx.rewards || []).filter(Boolean).map((x) => String(x.referralId)));
    ctx.setSalesReferrals((prev) => {
      const list = prev || [];
      if (!list.some(mine)) return prev;
      return list.some((x) => x && String(x.studentId) === String(keep.id)) ? list.filter((x) => !mine(x) || paid.has(String(x.id))) : list.map((x) => (mine(x) ? to(x) : x));
    });
  }
  const loose = B.studentCells(ctx.teachers || [], s).filter((x) => (x.cell.sid == null || x.cell.sid === "") && !B.hasClass(s, x));
  llqaStudentRemove(s.id, true, loose.length ? B.updateCells(ctx.teachers || [], loose, keep) : null, true);
  return "";
};
// one Parent ID on two families: this parent's children get their own (the sign-in and its PIN are made by themselves)
const llqaFamilySplit = (s, list) => {
  const ctx = LLQAApp.ctx || {};
  if (!llqaCanManage()) return llqaOfficeOnly();
  const mine = (llqaFamParts(list).find((y) => y.list.includes(s)) || { list: [s] }).list, ids = new Set(mine.map((x) => String(x.id)));
  if (mine.length === list.length) return "All of them have this parent's name or number.";
  const pid = LLQABooking.newParentId([...(ctx.students || []), ...(ctx.salesMasterData || [])]);
  if (!confirm(llqaFew(mine.map((x) => x.name), 6) + " get their own Parent ID (" + pid + ") and a new PIN; " + llqaFew(list.filter((x) => !ids.has(String(x.id))).map((x) => x.name), 6) + " keep " + s.parentId + ".\n\nSend the new ID and PIN to " + (s.parent || "the parent") + " after this (Settings → Users & Team → Sign-ins).")) return "";
  const shared = new Set(list.filter((x) => !ids.has(String(x.id))).map((x) => llqaNameKey(x.family)));
  const f = (x) => ({ parentId: pid, ...(x.family && shared.has(llqaNameKey(x.family)) ? { family: llqaClean(x.family) + " – " + llqaClean(s.parent) } : {}) });
  ctx.setStudents((prev) => (prev || []).map((x) => (x && ids.has(String(x.id)) ? { ...x, ...f(x) } : x)));
  if (typeof ctx.upsertSalesMaster === "function") ctx.upsertSalesMaster(mine.map((x) => ({ ...x, ...f(x) })));
  return "";
};
const LLQATwinsWin = ({ onClose }) => {
  const list = llqaTwins();
  const line = (s, txt, btn) =>
    React.createElement(
      "div",
      { key: s.id, style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "7px 0" } },
      React.createElement("div", null, React.createElement("b", { style: { color: c.text, fontSize: 13 } }, s.name), llqaSmall(txt, null, "t")),
      btn,
    );
  const kid = (s) => {
    const h = llqaTwinHas(s);
    return [s.parent || "no parent", s.phone, s.teacher, llqaRowsText(h.rows) || "no classes", h.pays + " payment" + (h.pays === 1 ? "" : "s"), h.logs + " logged class" + (h.logs === 1 ? "" : "es"), llqaIsDay(s.addedAt) ? "added " + llqaDateLabel(s.addedAt) : ""].filter(Boolean).join(" · ");
  };
  return llqaShell(
    "👥 In the CRM twice?",
    "Records that look like the same person, and Parent IDs that stand on two families. Nothing is changed until you choose.",
    React.createElement(
      "div",
      null,
      !list.length ? React.createElement("div", { style: { color: c.success, fontSize: 13, fontWeight: 700, padding: "10px 0" } }, "✓ Nobody is in twice.") : null,
      list.map((x) => {
        const keep = x.kind === "student" ? llqaTwinKeep(x.list) : null;
        return React.createElement(
          "div",
          { key: x.key, style: { borderTop: "1px solid " + llqaAlpha(c.border, "88"), padding: "10px 0" } },
          React.createElement(
            "div",
            { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 } },
            React.createElement("div", { style: { color: c.warn, fontSize: 12, fontWeight: 700 } }, (x.kind === "teacher" ? "Teachers: " : x.kind === "family" ? "Family: " : "Students: ") + x.why),
            llqaMini("It's fine", () => llqaTwinOk(x.key), { key: "ok", title: "Leave them as they are, and don't show this again" }),
          ),
          x.list.map((s) =>
            x.kind === "teacher"
              ? line(s, "code " + (s.code || "—") + " · " + [s.phone, s.shift, llqaMany(llqaTeacherBooked(s).length, "student")].filter(Boolean).join(" · "), llqaMini("Open Teachers", () => { onClose(); llqaGo("teachers", "list"); }, { key: "o", title: "Change the code or the name with Edit" }))
              : x.kind === "family"
                ? line(s, kid(s), llqaMini("Own Parent ID", () => { const e = llqaFamilySplit(s, x.list); if (e) alert(e); }, { key: "o", tone: "accent" }))
                : line(s, kid(s), s === keep ? llqaPill("stays", c.success, null, "k") : llqaMini("Delete this copy", () => llqaTwinDrop(s, keep), { key: "d", tone: "danger" })),
          ),
        );
      }),
    ),
    [llqaMini("Close", onClose, { key: "x", big: true, solid: true, tone: "accent" })],
    { onClose, width: 720 },
  );
};
Object.assign(LLQA_MODALS3, { twins: LLQATwinsWin });
// v101: the same payment saved by two people in the same moment (neither had the other's yet, so nobody was asked "Already
// saved?"): both count, and the next month looks paid. The office is asked; nothing is taken out by itself
const llqaPayTold = new Set();
let llqaPayWait = null;
const llqaPayTwins = () => {
  const ctx = LLQAApp.ctx || {};
  if (LLQA_RUNNER || typeof ctx.setArPayments !== "function" || !llqaCanChase()) return;
  const later = () => {
    if (!llqaPayWait) llqaPayWait = setTimeout(() => ((llqaPayWait = null), llqaPayTwins()), 3500);
  };
  if (!llqaReadyFor(["arPayments"])) return later(); // something is on its way (the new receipt number above)
  const from = new Date(Date.now() - 3 * 864e5).toISOString(), by = new Map();
  (ctx.arPayments || []).forEach((p) => {
    if (!p || !(String(p.postedAt || "") >= from) || !(Number(p.amount) > 0)) return;
    const k = [p.type, p.studentId == null ? p.payer : p.studentId, p.month || p.category || "", p.currency, Number(p.amount).toFixed(2), p.paidDate].join("|");
    by.set(k, (by.get(k) || []).concat(p));
  });
  const open = new Set();
  by.forEach((g) => {
    if (g.length < 2) return;
    g.sort((a, b) => String(a.postedAt).localeCompare(String(b.postedAt)) || String(a.id).localeCompare(String(b.id)));
    g.forEach((b, i) => {
      const a = g[i - 1];
      if (!a || b.twinOk || Date.parse(b.postedAt) - Date.parse(a.postedAt) > 90000) return;
      const key = "paytwin-" + b.id;
      open.add(key);
      if (llqaPayTold.has(key)) return;
      llqaPayTold.add(key);
      const no = (p) => (p.receiptNo || "no receipt number") + " by " + (p.postedBy || "someone");
      llqaToast({
        kind: "fees", key, sticky: true,
        text: "\u26A0 The same payment was saved twice in the same moment: " + llqaAmt(b.amount, b.currency) + " from " + (b.studentName || b.payer || "a family") + (b.month ? " for " + llqaMonthLabel(b.month) : "") + " (" + no(a) + ", " + no(b) + "). Is it one payment?",
        actions: [
          { label: "One payment: take " + (b.receiptNo || "the second") + " out", run: () => llqaPayRemove((LLQAApp.ctx.arPayments || []).find((x) => x && x.id === b.id), "The same payment saved twice in the same moment") },
          { label: "Both came in", run: () => LLQAApp.ctx.setArPayments((prev) => (prev || []).map((x) => (x && x.id === b.id ? { ...x, twinOk: true } : x))) },
        ],
      });
    });
  });
  // answered (here or on another computer): the question goes
  const asked = LLQAUI.toasts.filter((x) => /^paytwin-/.test(x.key || ""));
  asked.filter((x) => !open.has(x.key)).forEach((x) => llqaDismiss(x.id));
  if (asked.some((x) => open.has(x.key))) later();
};
// Two offices that save in the same second take the same next number (a receipt, a purchase order). The later one gets
// a new number within seconds, and the office is told. Only what is new (three days); every computer finds the same answer
const llqaNoTwice = () => {
  const ctx = LLQAApp.ctx || {}, told = [];
  if (!ctx.user || !llqaCanManage()) return 0;
  const run = (coll, key, at, next, set, free) => {
    if (typeof set !== "function" || !llqaReadyFor([coll])) return;
    const from = llqaAddDays(todayPK(), -3), by = new Map();
    (ctx[coll] || []).forEach((p) => p && p[key] && by.set(p[key], (by.get(p[key]) || []).concat(p)));
    const first = (a, b) => at(a).localeCompare(at(b)) || String(a.id).localeCompare(String(b.id));
    const late = [...by.values()].flatMap((g) => (g.length > 1 ? g.sort(first).slice(1) : [])).filter((p) => at(p).slice(0, 10) >= from && free(p)).sort(first);
    if (!late.length) return;
    let list = ctx[coll];
    const now = new Map();
    late.forEach((p) => {
      const no = next(list, p);
      now.set(String(p.id), { was: p[key], no });
      list = list.map((x) => (x === p ? { ...x, [key]: no } : x));
    });
    set((prev) => (prev || []).map((x) => { const n = x && now.get(String(x.id)); return n && x[key] === n.was ? { ...x, [key]: n.no } : x; }));
    late.forEach((p) => told.push({ p, ...now.get(String(p.id)) }));
  };
  run("arPayments", "receiptNo", (p) => String(p.postedAt || ""), (l, p) => llqaNextReceipt(p.paidDate, l), ctx.setArPayments, () => true);
  told.forEach(({ p, was, no }) => // the family's own request that names the receipt
    typeof ctx.setParentRequests === "function" && (ctx.parentRequests || []).some((r) => r && r.receiptNo === was && String(r.studentId) === String(p.studentId)) &&
      ctx.setParentRequests((prev) => (prev || []).map((r) => (r && r.receiptNo === was && String(r.studentId) === String(p.studentId) ? { ...r, receiptNo: no, reply: String(r.reply || "").replace(was, no) } : r))));
  run("procPurchases", "poNum", (p) => String(p.requestedAt || ""), (l) => llqaPoNext(l), ctx.setProcPurchases, (p) => p.status !== "Received");
  const sent = told.slice();
  // a teacher's S/No in the list (their number is made of the moment they were added)
  run("teachers", "sno", (t) => (llqaNumMs(t.id) ? new Date(llqaNumMs(t.id)).toISOString() : ""), (l) => llqaNextSno(l), ctx.setTeachers, () => true);
  llqaPayTwins();
  if (sent.length)
    llqaToast({ kind: "info", key: "numbers", ttl: 30000, text: "🧾 Two computers gave the same number in the same moment. Now: " + sent.slice(0, 4).map((x) => x.no + " — " + (x.p.studentName || x.p.payer || x.p.vendor || "") + " (was " + x.was + ")").join("; ") + ". If it was sent already, send it again." });
  return told.length;
};

/* ---------- v98: single slots of the Timetable ---------- */
// Only these slots are written, on the newest Timetable. The page wrote the whole week back as it was when its window was
// opened: what another computer had booked with this teacher meanwhile was wiped out. list: [[day, slot, value], …]
const llqaPutSlots = (teacherId, list) =>
  LLQAApp.ctx.setTeachers((prev) =>
    (prev || []).map((t) => {
      if (!t || String(t.id) !== String(teacherId)) return t;
      const sch = { ...(t._ttSchedule || LLQABooking.seedSchedule(t)) };
      list.forEach(([d, s, v]) => (sch[d] = { ...(sch[d] || {}), [s]: v }));
      return { ...t, _ttSchedule: sch };
    }),
  );
const llqaSlotNow = (teacherId, day, slot) => {
  const t = (LLQAApp.ctx.teachers || []).find((x) => x && String(x.id) === String(teacherId));
  const v = t ? LLQABooking.rawCell(t, day, slot) : undefined;
  return v === undefined || v === null || v === "" ? "F" : v;
};
// "" while the slot still holds what the window shows (seen), else what to say
const llqaSlotStill = (teacherId, day, slot, seen) => {
  const now = llqaSlotNow(teacherId, day, slot), was = seen === undefined || seen === null || seen === "" ? "F" : seen;
  const full = (v) => !!(v && typeof v === "object" && v.s);
  if (full(now) && full(was) ? LLQAPatch.sameClass(now, was) : !full(now) && !full(was) && now === was) return "";
  return "This slot was changed meanwhile (on another computer): it is now " + (full(now) ? now.s + "'s class" : now === "N" ? "marked No Class" : "free") + ". Nothing was changed.";
};

// v100: the family's time of a class booked by name only is a time ("asdf" was saved, and stood on the Timetable)
const llqaFamTimeBad = (t, was) => {
  const x = llqaClean(t);
  return !x || x === llqaClean(was) || /\b(0?[1-9]|1[0-2])(:?[0-5]\d)?\s*[AP]M\b|\b([01]?\d|2[0-3]):[0-5]\d\b/i.test(x) ? "" : "Family's time: write it like 5:00 PM, or leave it empty.";
};
/* ---------- booking a slot from the Timetable or Subjects ---------- */
// one class for a student of Students at this slot → "" or what is wrong. o: {note: "ADHD, …", gr: the grade, replace: the
// slot holds a name only (not a student of Students) and becomes this student's class}
// v100: a class in a subject the student's record does not have yet: the record gets it too (the family went on reading the
// old subject, and a substitute was looked for by it). The fields to add, or {}
const llqaSubToo = (s, sub) => {
  const w = llqaClean(sub), has = (Array.isArray(s && s.specificSubject) ? s.specificSubject : [(s || {}).specificSubject]).map((x) => llqaClean(x)).filter(Boolean);
  return s && s.course === "Subject" && w && !has.some((x) => x.toLowerCase() === w.toLowerCase()) ? { specificSubject: [...has, w] } : {};
};
const llqaBookFor = (sid, teacherId, rowDay, slot, o) => {
  const { note, gr, replace, seen } = o || {};
  const sub = llqaClean((o || {}).sub); // v100: the subject chosen for this class (the box showed it, and the class got all of the student's)
  const ctx = LLQAApp.ctx || {};
  const s = (ctx.students || []).find((x) => x && String(x.id) === String(sid));
  if (!s) return "That student is no longer in the list.";
  if (!llqaCanManage()) return llqaOfficeOnly();
  if (s.status === "quit") return s.name + " has quit. Bring them back first (Students → Resume).";
  const at = (ctx.teachers || []).find((t) => t && String(t.id) === String(teacherId));
  if (!at) return "This teacher isn't saved in the CRM.";
  const moved = replace ? llqaSlotStill(at.id, rowDay, slot, seen) : ""; // v98: not a class booked there meanwhile
  if (moved) return moved;
  const list = replace ? LLQABooking.release(ctx.teachers || [], [{ teacherId: at.id, day: rowDay, slot }]) : ctx.teachers || [];
  const p = llqaPlanClassAt(list, s, llqaRowsSafe(s), list.find((t) => t && String(t.id) === String(teacherId)), rowDay, slot);
  if (p.error) return p.error;
  const next = llqaMeetsOk([p.it], s, LLQABooking.timezoneFor(s.country, s.state) || s.tz); // v98
  if (!next) return "Not booked. Choose another slot, or move the single class first.";
  const fields = { ...llqaClassFields(p.rows), ...llqaSubToo(s, sub) };
  let mine = p.teachers.filter((t) => String(t.id) === String(at.id));
  const marks = String(note || "").split(",").map((x) => llqaClean(x)).filter(Boolean);
  if (marks.length || gr || sub) mine = mine.map((t) => ({ ...t, _ttSchedule: { ...t._ttSchedule, [rowDay]: { ...t._ttSchedule[rowDay], [slot]: { ...t._ttSchedule[rowDay][slot], ...(marks.length ? { f: marks } : {}), ...(gr ? { gr } : {}), ...(sub ? { sub } : {}) } } } }));
  llqaSaveClasses(s, fields, mine,
    "✓ " + s.name + " now has " + rowDay + " " + LLQABooking.timeLabel(p.it.time) + (s.course === "Subject" ? " (" + (sub || llqaSubjects(s) || "Subject") + ")" : "") + " with " + at.name + " — " + llqaWeekText(fields.schedule.length) + ". Tell the family?");
  next();
  return "";
};
// the students who can take a class in this window (a Quran page: every course but Subject)
const llqaBookable = (subject) =>
  ((LLQAApp.ctx && LLQAApp.ctx.students) || []).filter((s) => s && s.status !== "quit" && (s.course === "Subject") === !!subject).sort((a, b) => String(a.name).localeCompare(String(b.name)));
// "Student from Students": choosing one books the class as theirs. f: {sid, s}; onPick(student | null)
const LLQAStudentPick = ({ f, subject, teacher, day, slot, onPick, onNew }) => {
  const B = LLQABooking;
  const list = llqaBookable(subject);
  const typed = !f.sid && llqaNameKey(f.s) ? list.filter((s) => llqaNameKey(s.name) === llqaNameKey(f.s)) : [];
  const s = f.sid ? list.find((x) => String(x.id) === String(f.sid)) : null;
  const tz = s ? B.timezoneFor(s.country, s.state) || s.tz || "" : "";
  const bad = s && teacher ? llqaTeacherMisfit(teacher, s.course, s.specificSubject) : "";
  const with0 = s && !subject && teacher ? (llqaRowsSafe(s)[0] || {}).teacher || "" : ""; // a Quran student keeps one teacher
  return React.createElement(
    "div",
    { style: { marginBottom: 12 } },
    React.createElement("div", { style: { color: c.textSec, fontSize: 11, fontWeight: 600, marginBottom: 4 } }, "Student from Students (recommended)"),
    React.createElement(
      LLQASelect,
      {
        value: f.sid ? String(f.sid) : "", "aria-label": "Student from Students", title: "Student from Students",
        onChange: (e) => onPick(list.find((x) => String(x.id) === e.target.value) || null),
        style: { padding: "7px 10px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 6, color: c.text, fontSize: 12, width: "100%" },
      },
      [React.createElement("option", { key: "", value: "" }, "Name only — not linked (no attendance, logs or fees)"), ...list.map((x) => React.createElement("option", { key: x.id, value: String(x.id) }, x.name + " — " + (subject ? llqaSubjects(x) || "Subject" : x.course) + (llqaTeachersOf(x).length ? " · " + llqaTeacherText(x) : " · no teacher yet")))],
    ),
    s && !bad && tz && with0 && with0 !== teacher.name
      ? React.createElement("div", { style: { color: c.warn, fontSize: 11, marginTop: 4, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
          s.name + "'s Quran classes are with " + with0 + ". A Quran student keeps one teacher.",
          llqaMini("📅 Change classes", () => llqaOpen("reschedule", { studentId: s.id }), { key: "rc", tone: "accent" }))
      : s
      ? React.createElement("div", { style: { color: bad || !tz ? c.danger : c.success, fontSize: 11, marginTop: 4 } },
          bad ? (teacher.name || "This teacher") + " " + bad + "." : !tz ? "No time zone for " + s.name + " — set their State / Province first." : !day || !slot ? "Choose the day and the time." : "✓ " + s.name + "'s own class: " + day + " " + B.pktDayOf(day, slot, tz).famTime + " for the family. Attendance, class logs, fees and the parent portal follow.")
      : typed.length
        ? React.createElement("div", { style: { color: c.warn, fontSize: 11, marginTop: 4, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
            typed.length === 1 ? typed[0].name + " is in Students (parent " + (typed[0].parent || "—") + ")." : typed.length + " students have this name — choose one from the list.",
            typed.length === 1 ? llqaMini("Book as theirs", () => onPick(typed[0]), { key: "lk", tone: "accent" }) : null)
        : null,
    onNew ? React.createElement("div", { style: { marginTop: 6 } }, llqaMini("＋ New student in this slot", onNew, { key: "nw", tone: "success" })) : null,
  );
};
// Add Student from anywhere (the Timetable's and Subjects' free slots): the teacher is chosen; the class time follows
// once the family's place is known
const LLQAAddStudentWin = ({ want, onClose }) => {
  const ctx = LLQAApp.ctx || {};
  const w = want || {};
  const [pf, setPf] = useState({ name: "", age: "", gender: "", parent: "", country: "USA", state: "", course: w.subject ? "Subject" : "Quran", teacher: "", fee: "paid", time: "", dor: todayPK(), phone: "", email: "", hoursPerWeek: "", classType: "Regular", fee_amount: "", currency: "USD", notes: "", family: "", specificSubject: [], _slot: w.slot ? w : null, ...(w.pf || {}) });
  const save = () => {
    const res = llqaStudentAdd(pf, {});
    if (res.error) return llqaSay(res.error);
    if (res.ok) onClose();
  };
  return React.createElement(StudentFormModal, { pf, setPf, sts: ctx.students || [], appTeachers: ctx.teachers || [], onSave: save, onClose });
};
// the details of a booked class, from the student's own record when it is linked
const llqaCellDetails = (cell) => {
  const s = llqaCellStudent(cell) || null;
  const v = cell || {};
  return {
    stu: s,
    parent: (s && s.parent) || v.p || v.l || "",
    state: (s ? [s.state, s.country] : [v.st || v.state, v.country]).filter(Boolean).join(", "),
    dor: (s && s.dor) || v.dor || "",
    grade: v.gr || v.grade || "",
    phone: (s && s.phone) || v.phone || "",
  };
};

/* ---------- a slot another computer booked first ---------- */
// (called by the saving layer) the other class stays; the class that was not booked leaves this student's record and the
// person is asked for another time — it used to stay in the record as if it were booked
const llqaSlotsLost = (tid, list) => {
  const ctx = LLQAApp.ctx || {}, B = LLQABooking;
  const t = (ctx.teachers || []).find((x) => x && String(x.id) === String(tid));
  const kids = new Map();
  list.forEach((l) => {
    const s = llqaCellStudent(l.mine);
    const k = s ? String(s.id) : "n" + llqaNameKey(l.mine.s);
    if (!kids.has(k)) kids.set(k, { s, name: l.mine.s, cells: [] });
    kids.get(k).cells.push(l);
  });
  kids.forEach(({ s, name, cells }) => {
    let rec = s;
    if (s && t) {
      cells.forEach((l) => {
        const w = llqaWithoutClass(rec, t.name, l.day, l.slot);
        if (w) rec = { ...rec, ...w.fields };
      });
      if (rec !== s) llqaSaveClasses(s, llqaClassFields(llqaRowsOf(rec)), null, "");
    }
    const text = cells.map((l) => l.day + " " + B.fmt12(l.slot) + " PKT" + (l.theirs === "N" ? " (marked No Class)" : " (" + (((l.by || l.theirs) && (l.by || l.theirs).s) || "another student") + ")")).join(", ");
    llqaToast({
      kind: "info", key: "lost-" + tid + "-" + (s ? s.id : name), sticky: true,
      text: "⛔ Not booked for " + name + ": another computer took the slot with " + ((t && t.name) || "this teacher") + " a moment before — " + text + "." + (s ? " Choose another time." : ""),
      actions: s ? [{ label: "Choose another time", run: () => llqaOpen("reschedule", { studentId: s.id }) }] : [],
    });
  });
};

/* ---------- v101: two people change the same student in the same moment ---------- */
// A student's classes stand in two places: box by box in the teachers' Timetables, and as one list in the student's record.
// Two computers saving in the same second (or one that was without internet) both kept their boxes, and the list was the
// later one's: the student was booked with two teachers at the same time, or had a class their record did not know. The
// computer that booked a box looks after it. Everything saved and the class still not in the record: the box is given back
// when the record has another teacher or another class at that time, else the class is written into the record
const LLQAMine = (() => {
  const all = new Map(); // "teacher|day|slot" → {tid, day, slot, sid, is (the box as it was booked), at, miss (since when it is not in the record)}
  const did = []; // what was put right
  const YOUNG = 60000, OLD = 12 * 3600000;
  let tm = null;
  const plan = () => {
    if (tm || !all.size) return;
    let young = false;
    all.forEach((e) => (young = young || e.miss > 0 || Date.now() - e.at < YOUNG));
    tm = setTimeout(look, young ? 2500 : 30000);
  };
  // ops: what this computer is saving in the Timetables
  const book = (ops) => {
    if (!llqaIsStaffSignIn()) return;
    (ops || []).forEach((o) => {
      if (!o || !LLQAPatch.is(o.doc)) return;
      o.doc.e.forEach((en) => {
        if (!LLQAPatch.isCell(en.p)) return;
        const k = o.id + "|" + en.p[1] + "|" + en.p[2], v = en.x ? null : en.v;
        all.delete(k);
        if (LLQAPatch.booked(v) && v.sid != null && v.sid !== "") all.set(k, { tid: String(o.id), day: en.p[1], slot: en.p[2], sid: String(v.sid), is: llqaStable(v), at: Date.now(), miss: 0 });
      });
    });
    while (all.size > 2000) all.delete(all.keys().next().value);
    if (tm) clearTimeout(tm);
    tm = null;
    plan();
  };
  const look = () => {
    tm = null;
    try {
      const ctx = LLQAApp.ctx || {}, B = LLQABooking, now = Date.now();
      if (!llqaIsStaffSignIn() || LLQAUI.stale) return all.clear();
      const T = new Map((ctx.teachers || []).filter(Boolean).map((t) => [String(t.id), t])), S = new Map((ctx.students || []).filter(Boolean).map((s) => [String(s.id), s]));
      const waitT = LLQAPending.get("teachers") || {}, waitS = LLQAPending.get("students") || {};
      const sure = !LLQASync.get().sending && LLQACloud.ready("teachers") && LLQACloud.ready("students");
      const names = new Set([...T.values()].map((t) => t.name));
      const off = new Map(); // student → their boxes that the record does not have
      const lost = new Map(); // teacher → boxes written over by somebody else
      all.forEach((e, k) => {
        const t = T.get(e.tid), s = S.get(e.sid), v = t && B.rawCell(t, e.day, e.slot);
        // v102: another student stands in the box, and the record still has the class (written over by a computer with an old
        // version, or by another program: the CRM itself asks before it writes). Said and corrected like a slot taken first
        if (LLQAPatch.booked(v) && String(v.sid) !== e.sid && s && s.status !== "quit" && now - e.at <= OLD && llqaWithoutClass(s, t.name, e.day, e.slot)) {
          if (!sure || waitT[e.tid] !== undefined || waitS[e.sid] !== undefined) return void (e.miss = 0);
          if (!e.miss) e.miss = now;
          if (now - e.miss < 7000) return;
          lost.set(e.tid, (lost.get(e.tid) || []).concat({ mine: JSON.parse(e.is), theirs: v, day: e.day, slot: e.slot }));
          return void all.delete(k);
        }
        // the box is somebody else's by now, or was changed on purpose: nothing to look after
        if (!LLQAPatch.booked(v) || String(v.sid) !== e.sid || now - e.at > OLD || (now - e.at > YOUNG && llqaStable(v) !== e.is)) return all.delete(k);
        const here = !!s && s.status !== "quit", tz = here ? B.timezoneFor(s.country, s.state) || s.tz || "" : "";
        if ((here && !tz) || (s && !here && now - e.at > YOUNG)) return all.delete(k); // (a student who quits may keep the times: the office chooses)
        if (!sure || waitT[e.tid] !== undefined || waitS[e.sid] !== undefined) return void (e.miss = 0); // not everything is saved yet
        if (here && B.hasClass(s, { teacher: t.name, day: e.day, slot: e.slot })) return void (e.miss = 0);
        if (here && llqaRowsSafe(s).some((r) => !names.has(r.teacher))) return void (e.miss = 0); // a teacher is just being renamed
        if (!e.miss) e.miss = now;
        if (now - e.miss < 7000) return;
        if (!off.has(e.sid)) off.set(e.sid, []);
        off.get(e.sid).push({ ...e, k, t, tz, name: v.s, pktDay: here ? B.pktDayOf(e.day, e.slot, tz).pktDay : "" });
      });
      off.forEach((l, sid) => right(S.get(sid), l));
      lost.forEach((l, tid) => llqaSlotsLost(tid, l));
    } catch (e) {
      console.error("The classes booked here could not be looked after:", e);
    }
    plan();
  };
  // s: the student as the record has them (none: deleted on another computer), l: their boxes that are not in it
  const right = (s, l) => {
    const ctx = LLQAApp.ctx, B = LLQABooking, left = !s || s.status === "quit", rows = left ? [] : llqaRowsSafe(s);
    const there = (e) => rows.some((r) => B.pktOptions(r.day, r.time, e.tz).some((o) => o.slot === e.slot && o.pktDay === e.pktDay));
    const back = l.filter((e) => !rows.length || there(e) || (s.course !== "Subject" && rows.some((r) => r.teacher !== e.t.name))), add = l.filter((e) => !back.includes(e));
    const fam = (e) => String(B.pktDayOf(e.day, e.slot, e.tz).famTime || "");
    l.forEach((e) => all.delete(e.k));
    if (back.length) ctx.setTeachers((p) => B.release(p, back.map((e) => ({ teacherId: e.t.id, day: e.day, slot: e.slot }))));
    if (add.length) {
      add.forEach((e) => all.set(e.k, { tid: e.tid, day: e.day, slot: e.slot, sid: e.sid, is: e.is, at: Date.now(), miss: 0 })); // (looked after further on)
      llqaSaveClasses(s, llqaClassFields([...rows, ...add.map((e) => ({ day: e.day, time: fam(e).replace(":", ""), teacher: e.t.name, pktDay: e.pktDay, pktSlot: e.slot }))]), null, "");
    }
    did.push({ sid: l[0].sid, back: back.length, add: add.length, at: Date.now() });
    const out = back.map((e) => (left ? e.day + " " + B.fmt12(e.slot) + " PKT" : e.day + " " + fam(e)) + " with " + e.t.name).join(", ");
    llqaToast({
      kind: "info", key: "both-" + l[0].sid, ...(back.length ? { sticky: true } : { ttl: 12000 }),
      text: left
        ? "\u26A0 " + l[0].name + (s ? " quit" : " was deleted") + " on another computer in the same moment. The class booked here is taken out again: " + out + "."
        : back.length
          ? "\u26A0 " + s.name + "'s classes were changed on two computers in the same moment. " + (rows.length ? "What stays: " + rows.map((r) => r.day + " " + B.timeLabel(r.time) + " with " + r.teacher).join(", ") : "No class stays") + ". Taken out again: " + out + "."
          : s.name + "'s classes were changed on two computers in the same moment. All of them stand now: " + llqaWeekText(rows.length + add.length) + ".",
      actions: back.length && !left ? [{ label: "Change classes", run: () => llqaOpen("reschedule", { studentId: s.id }) }] : [],
    });
  };
  return { book, look, all, did };
})();

/* ---------- the check that runs by itself ---------- */
// staff computers, every few minutes: records that name a teacher who was renamed before v93 take the teacher's name
// today; hours and times follow the classes
const llqaPeopleFix = (students, teachers) => {
  const B = LLQABooking;
  const names = new Set((teachers || []).filter(Boolean).map((t) => t.name));
  const ix = B.indexCells(teachers || []);
  const out = new Map();
  (students || []).forEach((s) => {
    if (!s || s.status === "quit") return;
    const rows = Array.isArray(s.schedule) ? s.schedule.filter((r) => r && r.day && r.time) : [];
    if (!rows.length) return;
    const f = {};
    const tz = B.timezoneFor(s.country, s.state) || s.tz || "";
    let next = rows;
    const cells = B.cellsFromIndex(ix, s);
    if (!cells.length) return; // nothing booked: Booking Health in Sales shows it to a person
    if (tz && rows.some((r) => !names.has(r.teacher || s.teacher))) {
      next = rows.map((r) => {
        if (names.has(r.teacher || s.teacher)) return r;
        const hit = cells.find((x) => B.pktOptions(r.day, r.time, tz).some((o) => o.rowDay === x.day && o.slot === x.slot));
        return hit ? { ...r, teacher: hit.teacher } : r;
      });
      if (next.some((r, i) => r !== rows[i])) f.schedule = next;
    }
    const first = next[0].teacher || s.teacher;
    if (names.has(first) && s.teacher !== first) f.teacher = first;
    const time = next.map((r) => r.day + "|" + r.time).join(", ");
    if (String(s.time || "") !== time) f.time = time;
    if (String(s.hoursPerWeek || "") !== String(rows.length * 0.5)) f.hoursPerWeek = String(rows.length * 0.5);
    if (Object.keys(f).length) out.set(String(s.id), f);
  });
  return out;
};
let llqaPeopleAt = 0;
const llqaPeopleRun = () => {
  const ctx = LLQAApp.ctx || {};
  if (!llqaIsStaffSignIn() || Date.now() - llqaPeopleAt < 120000 || typeof ctx.setStudents !== "function") return 0;
  if (!["students", "teachers"].every((n) => LLQACloud.ready(n)) || !(ctx.teachers || []).length) return 0;
  llqaPeopleAt = Date.now();
  const fix = llqaPeopleFix(ctx.students, ctx.teachers);
  const names = [];
  (ctx.students || []).forEach((s) => {
    const to = s && (fix.get(String(s.id)) || {}).schedule;
    if (to) to.forEach((r, i) => names.push([(s.schedule[i] || {}).teacher || s.teacher, r.teacher]));
  });
  if (fix.size) llqaWithRename(names, () => ctx.setStudents((prev) => (prev || []).map((x) => (x && fix.has(String(x.id)) ? { ...x, ...fix.get(String(x.id)) } : x))));
  return fix.size;
};
// what a sign-in should be: {uid: {active?, name?, offBy?}} (the Super Admin's computer changes sign-ins)
const llqaAcctFollowPlan = (ctx, today) => {
  const out = new Map();
  const T = new Map((ctx.teachers || []).filter(Boolean).map((t) => [String(t.id), t]));
  const F = new Map();
  (ctx.students || []).forEach((s) => {
    const p = llqaPidUp(s && s.parentId);
    if (p && !F.has(p)) F.set(p, s);
  });
  const L = new Map((ctx.teamLeads || []).filter(Boolean).map((l) => [String(l.id), l]));
  const under = new Set((ctx.teachers || []).filter((t) => t && !llqaTeacherGone(t) && llqaLeadOf(t)).map((t) => llqaNameKey(llqaLeadOf(t))));
  (ctx.accounts || []).forEach((a) => {
    if (!a || !a.id || !["teacher", "parent", "teamlead"].includes(a.role)) return;
    let ok = true, name = "";
    if (a.role === "teacher") {
      const t = T.get(String(a.tid));
      ok = !!t && (!llqaTeacherGone(t) || (llqaIsDay(t.leftOn) && t.leftOn >= today)); // to the end of their last day
      name = (t && t.name) || "";
    } else if (a.role === "parent") {
      const s = F.get(llqaPidUp(a.pid));
      ok = !!s;
      name = (s && s.parent) || "";
    } else {
      const l = a.tlid != null && a.tlid !== "" ? L.get(String(a.tlid)) : (ctx.teamLeads || []).find((x) => x && llqaLoginKey("teamlead", x.name) === a.key);
      const own = l && llqaLoginKey("teamlead", l.name) === a.key;
      // (before v93 a new team lead could get the number of one who was removed: that one's sign-in is not theirs)
      const other = l && !own && (ctx.accounts || []).some((x) => x && x !== a && x.role === "teamlead" && x.active !== false && x.key === llqaLoginKey("teamlead", l.name));
      ok = (!!l && !other && (a.active !== false || own || llqaNameKey(a.name) === llqaNameKey(l.name))) || under.has(llqaNameKey(a.name));
      name = (l && !other && llqaClean(l.name)) || "";
    }
    const f = {};
    if (!ok && a.active !== false) Object.assign(f, { active: false, offBy: "auto" });
    else if (ok && a.active === false && a.offBy === "auto") Object.assign(f, { active: true, offBy: "" });
    if (ok && name && a.name !== name) f.name = name;
    if (Object.keys(f).length) out.set(String(a.id), f);
  });
  return out;
};
// v93: a custom role was renamed: the sign-ins of the people who have it follow at once (the role is found by its name,
// so nobody with it could sign in any more)
const llqaRolePeople = (name) => ((LLQAApp.ctx || {}).accounts || []).filter((a) => a && a.role === "staff" && llqaNameKey(a.roleName) === llqaNameKey(name));
const llqaRoleRenamed = (from, to) => {
  const mine = llqaRolePeople(from);
  if (!mine.length || !fb.db) return;
  const b = fb.db.batch();
  mine.forEach((a) => b.set(fb.db.collection("accounts").doc(String(a.id)), { roleName: to }, { merge: true }));
  b.commit().then(
    () => {
      llqaDirSoon(1500);
      llqaToast({ kind: "info", key: "role-renamed", ttl: 9000, text: "✓ " + mine.length + " sign-in" + (mine.length === 1 ? "" : "s") + " moved to the role “" + to + "”." });
    },
    (e) => llqaToast({ kind: "info", key: "role-renamed", ttl: 20000, text: "⚠ The people with the role “" + from + "” still have the old name and can't sign in: " + llqaAuthMsg(e) + " Open the role and save its name again." }),
  );
};
let llqaFollowSeen = "";
const llqaAcctFollowRun = () => {
  const ctx = LLQAApp.ctx || {}, me = llqaAcct();
  if (!me || me.role !== "superadmin" || (typeof LLQAUI !== "undefined" && LLQAUI.stale)) return 0;
  if (!["accounts", "teachers", "students", "teamLeads"].every((n) => LLQACloud.ready(n))) return 0;
  const plan = llqaAcctFollowPlan(ctx, todayPK());
  // only what is still so at the next round (a list being restored or replaced says nothing yet)
  const sig = llqaStable([...plan.entries()]);
  if (!plan.size || sig !== llqaFollowSeen) {
    llqaFollowSeen = sig;
    return 0;
  }
  const b = fb.db.batch();
  [...plan.entries()].slice(0, 400).forEach(([uid, f]) => b.set(fb.db.collection("accounts").doc(uid), f, { merge: true }));
  llqaFollowSeen = "";
  b.commit().then(() => llqaDirSoon(1500), () => {});
  return plan.size;
};
