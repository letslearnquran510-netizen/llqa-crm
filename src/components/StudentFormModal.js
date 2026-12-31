/* Smart Schedule Builder (v64) — every choice is checked live against the
   Timetable through LLQABooking, so a taken or duplicate slot can't be picked. */
// v65: own = the student being rescheduled (their classes count as free).
const LLQAScheduleBuilder = ({ pf, setPf, appTeachers, own }) => {
  const B = LLQABooking;
  const [notice, setNotice] = useState("");
  const tz = B.timezoneFor(pf.country, pf.state);
  // v93: opened from a free slot of the Timetable: its class time on the family's clock, once their place is known
  useEffect(() => {
    const w = pf._slot;
    const rows0 = Array.isArray(pf.schedule) ? pf.schedule : [];
    if (!tz || !w || rows0.some((r) => r && r.time && !r._slot)) return;
    const time = String(B.pktDayOf(w.day, w.slot, tz).famTime || "").replace(":", "");
    if (!time) return;
    setPf({ ...pf, schedule: [{ id: 1, day: w.day, time, teacher: w.teacher, _slot: true }], teacher: w.teacher, time: w.day + "|" + time, hoursPerWeek: "0.5" });
  }, [tz]);
  const box = (bg, col, kids) =>
    React.createElement(
      "div",
      {
        style: {
          margin: "10px 0",
          padding: "10px 12px",
          background: bg,
          border: "1px solid " + llqaAlpha(col, "44"),
          borderRadius: 8,
          color: col,
          fontSize: 12,
          lineHeight: 1.5,
        },
      },
      llqaLabel(kids), // v69: line icon, not emoji
    );
  // v64.5: editing an existing student shows the classes but doesn't change
  // them here — Class Shifting moves classes and keeps the Timetable right.
  if (pf.editingId) {
    return React.createElement(
      "div",
      { style: { marginTop: 16 } },
      React.createElement(
        "div",
        { style: { color: c.text, fontSize: 13, fontWeight: 700, marginBottom: 8 } },
        llqaLabel("📅 Classes"),
      ),
      React.createElement(LLQAClassList, { s: pf }),
      llqaCanManage()
        ? React.createElement(
            "button",
            {
              type: "button",
              onClick: () =>
                llqaOpen("reschedule", {
                  studentId: pf.editingId,
                  // keep this form in step, so saving it doesn't undo the move
                  onDone: (u) =>
                    setPf({ ...pf, schedule: u.schedule, time: u.time, teacher: u.teacher, hoursPerWeek: u.hoursPerWeek, tz: u.tz }),
                }),
              style: { marginTop: 4, padding: "8px 14px", borderRadius: 8, border: "1px solid " + c.accent, background: c.accentBg, color: c.accent, fontSize: 12, fontWeight: 700, cursor: "pointer" },
            },
            llqaLabel("📅 Change classes (day, time or teacher)"),
          )
        : null,
      box(
        c.accentBg,
        c.accent,
        "Change classes moves them in the Timetable in one step: the old slots are freed and the new ones booked. Everything else can be edited here.",
      ),
    );
  }
  if (!tz) {
    return box(
      c.warnBg,
      c.warn,
      pf.country === "Other"
        ? "ℹ Type the family's city above (the nearest big one, for example Nairobi) so class times can be converted to Pakistan time."
        : "ℹ Select the State / Province above first — the student's timezone is needed to show correct Pakistan times and free teachers.",
    );
  }
  const isQuran = pf.course !== "Subject";
  const teachers = appTeachers || [];
  const rows =
    Array.isArray(pf.schedule) && pf.schedule.length
      ? pf.schedule
      : [{ id: 1, day: "Mon", time: "", teacher: "" }];
  const master = isQuran ? (rows[0] && rows[0].teacher) || "" : "";
  const subs = Array.isArray(pf.specificSubject) ? pf.specificSubject : [];
  const deptOk = (t) => !llqaTeacherMisfit(t, isQuran ? "Quran" : "Subject", subs); // v93: one rule everywhere
  const findT = (name) => B.byName(teachers, name);
  const ownT = own ? B.scheduleOf(own).map((r) => r.teacher) : [];
  // v93: why this teacher can't be kept here (another course or subject was chosen after them)
  const misfit = (name) => (name && !ownT.includes(name) && findT(name) ? llqaTeacherMisfit(findT(name), isQuran ? "Quran" : "Subject", subs) : "");
  const conv = (r) => (r && r.day && r.time ? B.toPkt(r.day, r.time, tz) : null);
  const isFreeFor = (name, r) => {
    const pk = conv(r);
    return !pk || B.slotInfo(findT(name), pk.rowDay, pk.slot, own, pk.pktDay).state === "free";
  };

  // Every change goes through commit(): it keeps the old fields the rest of
  // the CRM reads (teacher, time, hoursPerWeek) and drops a teacher who is no
  // longer free, with a visible notice instead of a silent double booking.
  const commit = (newRows, msg) => {
    let out = newRows.map((r) => ({ ...r }));
    let note = msg || "";
    if (isQuran) {
      const m = (out[0] && out[0].teacher) || "";
      const bad = m ? out.filter((r) => !isFreeFor(m, r)) : [];
      if (bad.length) {
        note =
          m +
          " is not free at " +
          bad.map((r) => r.day + " " + B.timeLabel(r.time)).join(", ") +
          " — teacher cleared. Choose from the list (only free teachers are shown).";
        out = out.map((r) => ({ ...r, teacher: "" }));
      } else out = out.map((r) => ({ ...r, teacher: m }));
    } else {
      out = out.map((r) => {
        if (!r.teacher || isFreeFor(r.teacher, r)) return r;
        note =
          r.teacher +
          " is not free at " +
          r.day +
          " " +
          B.timeLabel(r.time) +
          " — teacher cleared for that row.";
        return { ...r, teacher: "" };
      });
    }
    const valid = out.filter((r) => r.day && r.time);
    setNotice(note);
    setPf({
      ...pf,
      schedule: out,
      teacher: (out[0] && out[0].teacher) || "Unassigned",
      time: valid.map((r) => r.day + "|" + r.time).join(", "),
      hoursPerWeek: valid.length ? String(valid.length * 0.5) : "",
    });
  };
  // A change that makes a row repeat another row's day + time (for example
  // switching row 2's day to Mon while it holds 1:00 PM) clears that row's
  // time at once, so the form can never hold the same class twice.
  const setRow = (i, patch) => {
    const next = rows.map((r, j) => (j === i ? { ...r, ...patch } : r));
    const r = next[i];
    const dup =
      r && r.day && r.time
        ? next.findIndex((x, j) => j !== i && x.day === r.day && x.time === r.time)
        : -1;
    if (dup >= 0) {
      next[i] = { ...r, time: "" };
      commit(
        next,
        "⛔ " + r.day + " " + B.timeLabel(r.time) + " is already in row " + (dup + 1) +
          " — time cleared for row " + (i + 1) + ". Pick another time.",
      );
      return;
    }
    commit(next);
  };
  const removeRow = (i) => commit(rows.filter((_, j) => j !== i));
  const addRow = () => {
    const last = rows[rows.length - 1] || {};
    const time = last.time || "";
    let day = null;
    if (last.day) {
      for (let k = 1; k <= 7; k++) {
        const d = B.DAYS[(B.DAYS.indexOf(last.day) + k) % 7];
        const dup = rows.some((r) => r.day === d && r.time === time);
        const ok = !time || ((!master || isFreeFor(master, { day: d, time })) && !kidBusy(conv({ day: d, time }))); // v98: nor the child's other class
        if (!dup && ok) {
          day = d;
          break;
        }
      }
    }
    if (day) {
      commit([...rows, { id: Date.now(), day, time, teacher: isQuran ? master : "" }]);
      return;
    }
    // No other free day at this time: add the row without a time, never a copy.
    const next = last.day ? B.DAYS[(B.DAYS.indexOf(last.day) + 1) % 7] : "Mon";
    commit(
      [...rows, { id: Date.now(), day: next, time: "", teacher: isQuran ? master : "" }],
      time
        ? "No other day is free at " + B.timeLabel(time) + (master ? " for " + master : "") +
            " — choose a day and time for the new row."
        : "",
    );
  };
  const PATTERNS = [
    ["Mon–Fri", ["Mon", "Tue", "Wed", "Thu", "Fri"]],
    ["Mon · Wed · Fri", ["Mon", "Wed", "Fri"]],
    ["Tue · Thu", ["Tue", "Thu"]],
    ["Sat · Sun", ["Sat", "Sun"]],
  ];
  const applyPattern = (days) => {
    const time = (rows.find((r) => r.time) || {}).time || "";
    commit(
      days.map((d, i) => ({
        id: Date.now() + i,
        day: d,
        time,
        teacher: isQuran ? master : "",
      })),
    );
  };

  const freeCount = (day, tm) => {
    const pk = B.toPkt(day, tm, tz);
    return pk
      ? teachers.filter(
          (t) => deptOk(t) && B.slotInfo(t, pk.rowDay, pk.slot, own, pk.pktDay).state === "free",
        ).length
      : 0;
  };
  // v98: the same child's other course at that time (Quran and a subject are two records)
  const others = B.childOther({ ...(own || {}), ...pf, id: own ? own.id : pf.id });
  const kidBusy = (pk) => {
    const hit = pk && others.length ? B.childBusy(others, pk) : null;
    return hit ? (hit.x.course === "Subject" ? llqaSubjects(hit.x) || "Subject" : hit.x.course || "Quran") : "";
  };
  const timeOptions = (r, i) => [
    { value: "", label: "-- Select Time --" },
    ...B.timesFor(tz).map((tm) => {
      const pk = B.toPkt(r.day, tm, tz);
      const label = B.timeLabel(tm) + "  →  " + B.pktLabel(pk);
      const dup = rows.findIndex((x, j) => j !== i && x.day === r.day && x.time === tm);
      if (dup >= 0)
        return { value: tm, label: label + "  ·  already in row " + (dup + 1), disabled: true };
      const tName = isQuran ? master : r.teacher;
      if (tName) {
        const info = B.slotInfo(findT(tName), pk.rowDay, pk.slot, own, pk.pktDay);
        if (info.state !== "free")
          return {
            value: tm,
            label:
              label +
              "  ·  " +
              (info.state === "booked"
                ? info.box ? "place taken (" + info.who + ", " + info.box + ")" : "busy (" + info.who + ")"
                : info.state === "offshift"
                  ? "off shift"
                  : "unavailable"),
            disabled: true,
          };
        const kid = kidBusy(pk);
        if (kid) return { value: tm, label: label + "  ·  the child's " + kid + " class", disabled: true };
        const m = llqaMeets(findT(tName), r.day, tm, tz, own || pf)[0]; // v98: free now, but not on every date, or only until a clock change
        return { value: tm, label: label + "  ·  " + (m ? (m.k === "later" && !m.brief ? "⚠ " + m.short : "⚠ free, " + m.short) : "free") };
      }
      const kid = kidBusy(pk);
      if (kid) return { value: tm, label: label + "  ·  the child's " + kid + " class", disabled: true }; // v98: said only when saving
      const n = freeCount(r.day, tm);
      return {
        value: tm,
        label: label + "  ·  " + (n ? n + " teacher" + (n === 1 ? "" : "s") + " free" : "no teacher free"),
      };
    }),
  ];
  const rowStatus = (r, i) => {
    if (!r.time) return { col: c.textMuted, text: "Pick a time" };
    const pk = conv(r);
    if (!pk) return { col: c.danger, text: "Time not understood" };
    const where =
      "→ " + B.pktLabel(pk) + (pk.pktDay !== r.day ? " · " + pk.pktDay + " in Pakistan" : "");
    const dup = rows.findIndex((x, j) => j < i && x.day === r.day && x.time === r.time);
    if (dup >= 0) return { col: c.danger, text: where + " · ⛔ same as row " + (dup + 1) };
    const tName = isQuran ? master : r.teacher;
    if (!tName) return { col: c.warn, text: where + " · pick a teacher" };
    const info = B.slotInfo(findT(tName), pk.rowDay, pk.slot, own, pk.pktDay);
    if (misfit(tName)) return { col: c.danger, text: where + " · ⛔ " + tName + " " + misfit(tName) + " — pick another teacher" }; // v93
    if (info.state !== "free") return { col: c.danger, text: where + " · ⛔ " + B.reasonText(info) };
    // v98
    if (kidBusy(pk)) return { col: c.danger, text: where + " · ⛔ the child has the " + kidBusy(pk) + " class then" };
    const m = llqaMeets(findT(tName), r.day, r.time, tz, own || pf);
    if (m.length) return { col: c.success, text: where + " · ✓ free with " + tName + " now", warn: m.map((x) => x.text) };
    const kin = llqaKinAt(own ? { ...own, ...pf } : pf, pk).map((s) => s.name);
    return { col: c.success, text: where + " · ✓ free with " + tName + (kin.length ? " · " + llqaAnd(kin) + " (same family) " + (kin.length === 1 ? "has" : "have") + " a class then too" : "") };
  };

  const items = rows.map(conv).filter(Boolean);
  // v67: best match first (asked teacher gender, siblings' teacher, scorecard, lighter week, leave coming up)
  const rank = (its) => (typeof llqaRankSmart === "function" ? llqaRankSmart(teachers, its, { filter: deptOk, own }, pf) : B.rankTeachers(teachers, its, { filter: deptOk, own }));
  const why = (x) => (x && x.reasons ? " — match " + x.score + ": " + x.reasons.join(", ") : " (lightest timetable that is free for every slot)");
  const ranked = isQuran ? rank(items) : [];
  const noShift = teachers.filter(
    (t) =>
      t.status !== "resigned" &&
      t.status !== "quit" &&
      t.status !== "terminated" &&
      deptOk(t) &&
      B.shiftsOf(t).length === 0,
  );
  const autoAssign = () => {
    if (isQuran) {
      if (!ranked.length) {
        setNotice("No teacher is free for every chosen slot — change a day or time.");
        return;
      }
      commit(rows.map((r) => ({ ...r, teacher: ranked[0].t.name })), "✨ Best match: " + ranked[0].t.name + why(ranked[0]) + ".");
      return;
    }
    commit(
      rows.map((r) => {
        const pk = conv(r);
        const best = pk ? rank([pk])[0] : null;
        return best ? { ...r, teacher: best.t.name } : r;
      }),
      "✨ Best free teacher picked for each slot.",
    );
  };
  const pl = B.plan({ rows, country: pf.country, state: pf.state, teachers, isQuran, master, own, child: pf, fit: (t) => llqaTeacherMisfit(t, isQuran ? "Quran" : "Subject", subs) });
  const valid = rows.filter((r) => r.day && r.time);
  const meets = valid.some((r) => llqaMeets(findT(isQuran ? master : r.teacher), r.day, r.time, tz, own || pf).length); // v98
  const cc = valid.length ? B.clockChange(tz) : null;
  let dstText = "";
  if (cc) {
    const r0 = valid[0];
    const now = B.toPkt(r0.day, r0.time, tz);
    const later = B.toPkt(r0.day, r0.time, tz, new Date(cc.date.getTime() + 3600000));
    if (now && later && now.slot !== later.slot) {
      let when = "";
      try {
        when = cc.date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz });
      } catch (e) {
        when = cc.date.toDateString();
      }
      dstText =
        "🕐 The student's clocks change on " + when + ". This booking uses today's Pakistan time: " +
        r0.day + " " + B.timeLabel(r0.time) + " = " + B.pktLabel(now) + ". From " + when + ", " +
        B.timeLabel(r0.time) + " for the student = " + B.pktLabel(later) +
        (valid.length > 1 ? " (all " + valid.length + " classes shift the same way)" : "") +
        ". " + (llqaClockAuto()
          ? "The CRM moves " + (valid.length > 1 ? "these classes" : "this class") + " by itself then, so the family keeps its time" + (rows.some((r) => r.day && r.time && llqaMeets(findT(isQuran ? master : r.teacher), r.day, r.time, tz, own || pf).some((x) => x.k === "later")) ? ", except where a warning is shown above: choose another time or teacher, or you will have to decide then." : ".")
          : "Classes are not moved by themselves (automatic fixing is off): use Sales → Clock Changes after the change.");
    }
  }
  const chip = (label, onClick, active) =>
    React.createElement(
      "button",
      {
        key: label,
        type: "button",
        onClick,
        style: {
          padding: "5px 10px",
          borderRadius: 14,
          border: "1px solid " + (active ? c.accent : c.border),
          background: active ? c.accentBg : "transparent",
          color: active ? c.accent : c.textSec,
          fontSize: 11,
          fontWeight: 600,
          cursor: "pointer",
        },
      },
      llqaIconize(label, { size: 12, keep: true, gap: 5 }), // v69: line icon, not emoji
    );
  const patternActive = (days) =>
    valid.length === days.length && days.every((d) => valid.some((r) => r.day === d));

  return React.createElement(
    "div",
    { style: { marginTop: 16 } },
    React.createElement(
      "div",
      { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 } },
      React.createElement("h4", { style: { color: c.text, margin: 0, fontSize: 14, fontWeight: 700 } }, llqaLabel("📅 Smart Schedule Builder")),
      React.createElement(
        "div",
        { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
        // v67: the family's wish for the teacher, used by the matching
        React.createElement(
          LLQASelect, // v70: the CRM's own list
          {
            key: "tg",
            value: pf.teacherGender || "",
            title: "Teacher the family asked for",
            onChange: (e) => setPf({ ...pf, teacherGender: e.target.value }),
            style: { padding: "5px 8px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 14, color: c.text, fontSize: 11 },
          },
          React.createElement("option", { value: "" }, "Teacher: any"),
          React.createElement("option", { value: "Female" }, "Teacher: female"),
          React.createElement("option", { value: "Male" }, "Teacher: male"),
        ),
        chip("✨ Auto-assign best teacher", autoAssign, false),
        chip("+ Add Slot", addRow, false),
      ),
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 10 } },
      React.createElement("span", { style: { color: c.textMuted, fontSize: 11 } }, "Quick days:"),
      PATTERNS.map(([label, days]) => chip(label, () => applyPattern(days), patternActive(days))),
    ),
    rows.map((r, i) => {
      const st = rowStatus(r, i);
      const pk = conv(r);
      const rowTeachers =
        !isQuran && pk
          ? rank([pk]).map((x, k) => ({
              value: x.t.name,
              label: (k === 0 ? "★ " : "") + x.t.name + " — " + (x.score != null ? "match " + x.score + " · " : "") + x.load.booked + " booked",
            }))
          : [];
      if (!isQuran && r.teacher && !rowTeachers.some((o) => o.value === r.teacher))
        rowTeachers.unshift({ value: r.teacher, label: r.teacher + " (" + (misfit(r.teacher) || "not free") + ")", disabled: true });
      return React.createElement(
        "div",
        { key: r.id || i, style: { background: c.bgCard, border: "1px solid " + c.border, borderRadius: 8, padding: "10px 10px 6px", marginBottom: 8 } },
        React.createElement(
          "div",
          // v91: columns that can shrink, so a long time or teacher name never pushes the row past the window
          // v98: on a phone the time gets a line of its own (only "05:0…" could be read)
          { className: "llqa-slotrow", style: { display: "grid", gridTemplateColumns: isQuran ? "minmax(86px,110px) minmax(0,1fr) auto" : "minmax(86px,110px) minmax(0,1fr) minmax(0,1fr) auto", gap: 8, alignItems: "end" } },
          React.createElement("div", { style: { minWidth: 0 } }, React.createElement(Inp, { label: "Day", value: r.day, onChange: (v) => setRow(i, { day: v }), options: B.DAYS, selectStyle: { minWidth: 0, width: "100%" } })),
          React.createElement("div", { style: { minWidth: 0 } }, React.createElement(Inp, { label: "Time (student's local time)", value: r.time, onChange: (v) => setRow(i, { time: v }), options: timeOptions(r, i), selectStyle: { minWidth: 0, width: "100%" } })),
          !isQuran &&
            React.createElement(
              "div",
              { style: { minWidth: 0 } },
              React.createElement(Inp, {
                label: "Teacher",
                value: r.teacher || "",
                onChange: (v) => setRow(i, { teacher: v }),
                options: [{ value: "", label: pk ? "-- Select Teacher --" : "-- Pick a time first --" }, ...rowTeachers],
                selectStyle: { minWidth: 0, width: "100%" },
              }),
            ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: () => removeRow(i),
              disabled: rows.length <= 1,
              title: rows.length <= 1 ? "At least one row" : "Remove this slot",
              style: { marginBottom: 12, height: 34, padding: "0 10px", borderRadius: 6, border: "1px solid " + c.border, background: "transparent", color: rows.length <= 1 ? c.textMuted : c.danger, cursor: rows.length <= 1 ? "not-allowed" : "pointer", fontWeight: 700 },
            },
            "✕",
          ),
        ),
        React.createElement("div", { style: { color: st.col, fontSize: 11, marginTop: -4, marginBottom: 2 } }, st.text),
        (st.warn || []).map((x, k) => React.createElement("div", { key: "w" + k, style: { color: c.warn, fontSize: 11, marginBottom: 2 } }, llqaLabel("⚠ " + x.charAt(0).toUpperCase() + x.slice(1) + "."))), // v98
        // v65: nobody free at this time → closest free times + waitlist
        pk && r.day && r.time && freeCount(r.day, r.time) === 0
          ? (() => {
              const sug = B.nearestFree({
                day: r.day,
                time: r.time,
                tz,
                teachers,
                filter: deptOk,
                own,
                take: 5,
                avoid: rows.filter((x, j) => j !== i),
                child: { ...(own || {}), ...pf, id: own ? own.id : pf.id }, // v98
                warn: (t, x) => llqaMeets(t, x.day, x.time, tz, own || pf).length > 0,
              });
              return React.createElement(
                "div",
                { style: { marginTop: 6, padding: "8px 10px", background: c.bgDeep, borderRadius: 8 } },
                React.createElement(
                  "div",
                  { style: { color: c.textSec, fontSize: 11, marginBottom: 6 } },
                  "No teacher is free at " + r.day + " " + B.timeLabel(r.time) + (sug.length ? "." : " or within 3 hours."),
                  llqaShiftGap(r.day, pk.slot, teachers, deptOk), // v96
                  sug.length ? " Closest free times:" : "",
                ),
                React.createElement(
                  "div",
                  { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                  sug.map((sg, k) =>
                    chip(
                      (sg.warn ? "⚠ " : "") + (sg.day !== r.day ? sg.day + " " : "") + B.timeLabel(sg.time) + " · " + sg.teacher,
                      () => setRow(i, { day: sg.day, time: sg.time, teacher: isQuran ? sg.teacher : sg.teacher }),
                      false,
                    ),
                  ),
                  llqaCanManage()
                    ? chip(
                        "⏳ Waitlist " + r.day + " " + B.timeLabel(r.time),
                        () => {
                          const m = llqaAddWaitlist(pf, r, own);
                          setNotice(/^⏳ Added/.test(m) ? m : llqaBad(m)); // v103
                        },
                        false,
                      )
                    : null,
                ),
              );
            })()
          : null,
      );
    }),
    isQuran &&
      React.createElement(Inp, {
        label: "Master Assigned Teacher (Quran rule — one teacher for every slot)",
        value: master,
        onChange: (v) => commit(rows.map((r) => ({ ...r, teacher: v }))),
        options: [
          { value: "", label: ranked.length ? "-- Select Master Teacher (" + ranked.length + " free for every slot) --" : "-- No teacher is free for every slot --" },
          ...ranked.map((x, k) => ({
            value: x.t.name,
            label: (k === 0 ? "★ " : "") + x.t.name + " — " + (x.score != null ? "match " + x.score + " · " : "") + x.load.booked + " booked · " + x.load.free + " free" + (x.t.location ? " (" + x.t.location + ")" : ""),
          })),
        ],
      }),
    isQuran && noShift.length > 0 &&
      React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: -6, marginBottom: 8 } },
        noShift.length + " teacher(s) hidden because no shift of the Timetable is set for them: " + noShift.map((t) => t.name).join(", ")),
    notice ? box(c.warnBg, c.warn, notice) : null,
    valid.length === 0
      ? box(c.bgDeep, c.textSec, "No class time yet — you can still save the student and book later.")
      : pl.problems.length
        ? box(c.dangerBg, c.danger, [
            React.createElement("div", { key: "h", style: { fontWeight: 700, marginBottom: 4 } }, llqaLabel("⛔ Fix before saving:")),
            ...pl.problems.map((p, k) => React.createElement("div", { key: k }, "• " + p)),
          ])
        : box(meets ? c.warnBg : c.successBg, meets ? c.warn : c.success,
            "✓ Ready: " + valid.length + " class" + (valid.length === 1 ? "" : "es") + " a week · " +
              valid.length * 0.5 + " hrs/week" + (isQuran && master ? " with " + master : "") + (meets ? " — all slots are free now, but see the warning above." : " — all slots free.")),
    dstText ? box(c.accentBg, c.accent, dstText) : null,
  );
};

const StudentFormModal = ({ pf, setPf, sts, appTeachers, onSave, onClose }) =>
  React.createElement(
    "div",
    {
      role: "dialog",
      "aria-modal": "true",
      style: {
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,.65)",
        backdropFilter: "blur(4px)",
        padding: 20,
        overflowY: "auto",
      },
    },
    React.createElement(
      "div",
      {
        style: {
          background: c.bgCard,
          border: "1px solid " + llqaAlpha(c.success, "66"),
          borderRadius: 14,
          padding: 24,
          width: 520,
          maxHeight: "90vh",
          overflowY: "auto",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 14,
            paddingBottom: 10,
            borderBottom: "1px solid " + c.border,
          },
        },
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: 8,
            },
          },
          React.createElement(UserPlus, {
            size: 18,
            color: c.success,
          }),
          React.createElement(
            "h3",
            {
              style: {
                color: c.text,
                fontSize: 16,
                margin: 0,
                fontWeight: 700,
              },
            },
            pf.editingId ? "Edit Student" : "Add New Student",
          ),
        ),
        React.createElement(
          "button",
          {
            title: "Close",
            onClick: onClose,
            style: {
              background: "none",
              border: "none",
              cursor: "pointer",
              color: c.textSec,
            },
          },
          React.createElement(X, {
            size: 18,
          }),
        ),
      ),
      React.createElement(
        "div",
        {
          style: {
            background: c.successBg,
            borderRadius: 8,
            padding: "8px 12px",
            marginBottom: 12,
            color: c.success,
            fontSize: 10,
          },
        },
        "Fill student details \xB7 All fields with * are required",
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "2fr 1fr 1fr",
            gap: "0 14px",
          },
        },
        React.createElement(Inp, {
          label: "Student Name *",
          value: pf.name || "",
          onChange: (v) =>
            setPf({
              ...pf,
              name: v,
            }),
          placeholder: "e.g. Ahmed Khan",
        }),
        React.createElement(Inp, {
          label: "Age",
          value: pf.age || "",
          onChange: (v) =>
            setPf({
              ...pf,
              age: v,
            }),
          type: "number",
          placeholder: "e.g. 10",
        }),
        React.createElement(Inp, {
          label: "Code",
          value: pf.code || "",
          onChange: (v) =>
            setPf({
              ...pf,
              code: v,
            }),
          placeholder: "e.g. S-1001",
        }),
      ),
      React.createElement(Inp, {
        label: "Parent / Guardian Name *",
        value: pf.parent || "",
        onChange: (v) =>
          setPf({
            ...pf,
            parent: v,
          }),
        placeholder: "Father or Mother's name",
      }),
      (() => {
        if (!pf.name || !pf.name.trim()) return null;
        const twin = llqaStudentTwin(pf, sts, pf.editingId); // v93: the rule used when saving (spaces, capitals; also when editing)
        const exact = llqaNameKey(pf.parent) ? twin.same : null;
        const nameOnly = twin.name;
        if (!exact && twin.both && llqaNameKey(pf.parent) && !pf.editingId)
          return React.createElement(
            "div",
            { style: { marginTop: -8, marginBottom: 10, fontSize: 10, color: c.accent } },
            "The same child as " + twin.both.name + " in " + llqaCourseOf(twin.both) + " (teacher: " + llqaTeacherText(twin.both) + "). Saving adds " + (llqaKind(pf) === "subject" ? "their subject classes" : "their Quran classes") + " as a second record with the same Parent ID.",
          );
        if (exact) {
          return React.createElement(
            "div",
            {
              style: {
                marginTop: -8,
                marginBottom: 10,
                padding: "6px 10px",
                background: c.dangerBg || "rgba(239,68,68,0.12)",
                border: "1px solid " + llqaAlpha((c.danger || "#ef4444"), "55"),
                borderRadius: 6,
                color: c.danger || "#ef4444",
                fontSize: 10,
                display: "flex",
                alignItems: "center",
                gap: 6,
              },
            },
            React.createElement(AlertTriangle, {
              size: 12,
            }),
            "\u2716 Student exists with same Name + Parent (teacher: " +
              llqaTeacherText(exact) +
              ")",
          );
        }
        if (nameOnly) {
          return React.createElement(
            "div",
            {
              style: {
                marginTop: -8,
                marginBottom: 10,
                padding: "6px 10px",
                background: c.warnBg || "rgba(245,158,11,0.12)",
                border: "1px solid " + llqaAlpha((c.warn || "#f59e0b"), "55"),
                borderRadius: 6,
                color: c.warn || "#f59e0b",
                fontSize: 10,
                display: "flex",
                alignItems: "center",
                gap: 6,
              },
            },
            React.createElement(AlertTriangle, {
              size: 12,
            }),
            "Name exists (parent: " +
              (nameOnly.parent || "—") +
              "). Different person? Use distinct parent name.",
          );
        }
        return null;
      })(),
      React.createElement(
        "div",
        {
          style: {
            marginBottom: 12,
          },
        },
        React.createElement(
          "label",
          {
            style: {
              display: "block",
              color: c.textSec,
              fontSize: 10,
              marginBottom: 4,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: 0.5,
            },
          },
          "Family Group (optional — for siblings)",
        ),
        React.createElement("input", {
          list: "familyOptions",
          value: pf.family || "",
          onChange: (e) => {
            const v = e.target.value;
            const existingSibling = sts.find(
              (s) =>
                (s.family || "").toLowerCase() === v.toLowerCase() &&
                v.trim() !== "",
            );
            if (existingSibling && !pf.parent) {
              setPf({
                ...pf,
                family: v,
                parent: existingSibling.parent,
                country: existingSibling.country,
                state: existingSibling.state,
                phone: existingSibling.phone,
                email: existingSibling.email,
                teacher: existingSibling.teacher,
              });
            } else {
              setPf({
                ...pf,
                family: v,
              });
            }
          },
          placeholder:
            "e.g. Chowdhury Family, Khan Brothers — type new or pick existing",
          style: {
            width: "100%",
            padding: "8px 10px",
            background: c.bgInput,
            border: "1px solid " + c.border,
            borderRadius: 6,
            color: c.text,
            fontSize: 12,
            outline: "none",
            boxSizing: "border-box",
          },
        }),
        React.createElement(
          "datalist",
          {
            id: "familyOptions",
          },
          [...new Set(sts.map((s) => s.family).filter(Boolean))]
            .sort()
            .map((fn) =>
              React.createElement("option", {
                key: fn,
                value: fn,
              }),
            ),
        ),
        (() => {
          // v93: whose group it is; two families with one group name shared a Parent ID and saw each other's children
          const kin = sts.filter((s) => s && String(s.id) !== String(pf.editingId || "") && llqaClean(pf.family) && llqaNameKey(s.family) === llqaNameKey(pf.family));
          if (!kin.length) return null;
          const ask = !pf.editingId && !pf._siblingOf && llqaClean(pf.parent) && llqaKinOf(pf, [kin]).ask;
          return React.createElement(
            "div",
            { style: { fontSize: 10, color: ask ? c.warn : c.success, marginTop: 4 } },
            ask
              ? "⚠ This is the group of " + ask.name + " (parent " + (ask.parent || "—") + "). Another family? Write another group name."
              : "✓ Brother or sister of " + llqaFew(kin.map((s) => s.name), 5),
          );
        })(),
      ),
      React.createElement(
        "div",
        {
          style: {
            marginBottom: 12,
          },
        },
        React.createElement(
          "label",
          {
            style: {
              display: "block",
              color: c.textSec,
              fontSize: 10,
              marginBottom: 4,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: 0.5,
            },
          },
          "Reference / Referred By (optional)",
        ),
        React.createElement("input", {
          value: pf.referredBy || "",
          onChange: (e) =>
            setPf({
              ...pf,
              referredBy: e.target.value,
            }),
          placeholder:
            "Who referred this student? — auto-logs to Sales → References",
          style: {
            width: "100%",
            padding: "8px 10px",
            background: c.bgInput,
            border: "1px solid " + c.border,
            borderRadius: 6,
            color: c.text,
            fontSize: 12,
            outline: "none",
            boxSizing: "border-box",
          },
        }),
        pf.referredBy &&
          pf.referredBy.trim() &&
          React.createElement(
            "div",
            {
              style: {
                fontSize: 10,
                color: c.purple,
                marginTop: 4,
              },
            },
            "✓ Will appear in Sales → References as an enrolled referral",
          ),
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0 14px",
          },
        },
        React.createElement(Inp, {
          label: "Country",
          value: pf.country || "",
          onChange: (v) =>
            setPf({
              ...pf,
              country: v,
              state: llqaStateKeep(v, pf.state), // v93
              // v91: the currency follows the country while it is still the old country's own (or not set)
              ...(!pf.currency || pf.currency === (LLQA_COUNTRY_CUR[pf.country] || "USD") ? { currency: LLQA_COUNTRY_CUR[v] || pf.currency || "USD" } : {}),
            }),
          options: [...new Set([...LLQA_COUNTRIES, ...(pf.country ? [pf.country] : [])])],
        }),
        pf.country && !(COUNTRY_STATES[pf.country] || []).length
          ? React.createElement(Inp, {
              ...llqaCityBox(pf.country, pf.state), // v95
              value: pf.state || "",
              onChange: (v) =>
                setPf({
                  ...pf,
                  state: v,
                }),
            })
          : React.createElement(Inp, {
              label: "State / Province",
              value: pf.state || "",
              onChange: (v) =>
                setPf({
                  ...pf,
                  state: v,
                }),
              options: llqaStateOpts(pf.country, pf.state),
            }),
      ),
      // --- SMART SCHEDULE BUILDER START ---
      React.createElement(
        "div",
        {
          style: {
            background: c.bgDeep,
            border: "1px solid " + c.border,
            borderRadius: 12,
            padding: 16,
            marginBottom: 16,
            marginTop: 16,
          },
        },
        React.createElement(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns:
                pf.course === "Other (Custom)" ? "1fr 1fr" : "1fr",
              gap: "0 14px",
            },
          },
          React.createElement(Inp, {
            label: "Course *",
            value: pf.course || "",
            // v93: the days and times stay; between a Quran course and Subject the teacher is chosen again (editing: the
            // classes are never touched here — it used to leave the student "Unassigned" with their classes still booked)
            onChange: (v) => {
              const swap = (v === "Subject") !== (pf.course === "Subject");
              const rows = Array.isArray(pf.schedule) ? pf.schedule : [];
              setPf({
                ...pf,
                course: v,
                customCourse: v === "Other (Custom)" ? pf.customCourse || "" : "",
                ...(swap && !pf.editingId ? { schedule: rows.map((r) => ({ ...r, teacher: "" })), teacher: "" } : {}),
                specificSubject: v === "Subject" ? pf.specificSubject || [] : [],
              });
            },
            options: [
              ...new Set([
                "Quran",
                "EN-Quaida",
                "Quran with Tajweed",
                "Quran-Memo",
                "Saudi Quran",
                "Quran+Memo+Islamic Ed",
                "Eng/Noorani Quaida",
                "Subject",
                ...(pf.course ? [pf.course] : []), // v93: a custom course being edited is in the list
                "Other (Custom)",
              ]),
            ],
          }),
          pf.course === "Subject" &&
            React.createElement(CustomMultiSelect, {
              label: "Specific Subjects *",
              value: pf.specificSubject || [],
              onChange: (v) =>
                setPf({
                  ...pf,
                  specificSubject: v,
                }),
              options:
                typeof ALL_SUBJECTS !== "undefined"
                  ? ALL_SUBJECTS
                  : ["Math", "English", "Science"],
              placeholder: "Select subjects...",
            }),
          pf.course === "Other (Custom)" &&
            React.createElement(Inp, {
              label: "Custom Course Name *",
              value: pf.customCourse || "",
              onChange: (v) =>
                setPf({
                  ...pf,
                  customCourse: v,
                }),
              placeholder: "e.g. Hifz Revision, Tafseer Class",
            }),
        ),

        React.createElement(LLQAScheduleBuilder, {
          pf: pf,
          setPf: setPf,
          appTeachers: appTeachers,
        }),
        // --- SMART SCHEDULE BUILDER END ---
        React.createElement(Inp, {
          label: "Date of Registration",
          value: pf.dor || "",
          onChange: (v) =>
            setPf({
              ...pf,
              dor: v,
            }),
          type: "date",
        }),
        React.createElement(LLQAEnrollToggle, { pf, setPf }), // v65
        React.createElement(Inp, {
          label: "Fee Status",
          value: pf.fee || "",
          onChange: (v) =>
            setPf({
              ...pf,
              fee: v,
            }),
          options: ["paid", "overdue", "partial", "trial"],
        }),
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0 14px",
          },
        },
        React.createElement(Inp, {
          label: "Gender",
          value: pf.gender || "",
          onChange: (v) =>
            setPf({
              ...pf,
              gender: v,
            }),
          options: ["", "Male", "Female"],
        }),
        React.createElement(Inp, {
          label: "Class Type",
          value: pf.classType || "Regular",
          onChange: (v) =>
            setPf({
              ...pf,
              classType: v,
            }),
          options: ["Regular", "Trial", "Premium", "Saudi", "Group"],
        }),
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0 14px",
          },
        },
        React.createElement(Inp, {
          label: "Phone / WhatsApp",
          hint: llqaPhoneHint(pf.phone, pf.country), // v95
          value: pf.phone || "",
          onChange: (v) =>
            setPf({
              ...pf,
              phone: v,
            }),
          placeholder: "+1 ...",
        }),
        React.createElement(Inp, {
          label: "Email",
          value: pf.email || "",
          onChange: (v) =>
            setPf({
              ...pf,
              email: v,
            }),
          type: "email",
          placeholder: "parent@email.com",
        }),
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: "0 14px",
          },
        },
        React.createElement(Inp, {
          label: "Hours per Week",
          disabled: !!(pf.editingId && Array.isArray(pf.schedule) && pf.schedule.length), // v93: half an hour a class
          value: pf.hoursPerWeek || "",
          onChange: (v) =>
            setPf({
              ...pf,
              hoursPerWeek: v,
            }),
          placeholder: "Auto (0.5 hr/slot)",
        }),
        React.createElement(
          "div",
          null,
          React.createElement(Inp, {
            label: "Fee Amount",
            value: pf.fee_amount || "",
            onChange: (v) =>
              setPf({
                ...pf,
                fee_amount: v,
              }),
            type: "number",
            placeholder: "45",
          }),
          // v93: the course's usual fee (Settings → Fees & Pricing), with one click
          !String(pf.fee_amount || "").trim() && llqaUsualFee(pf.course)
            ? React.createElement("div", { style: { marginTop: -6, marginBottom: 8 } }, llqaMini("Usual: " + llqaUsualFee(pf.course).amount + " " + llqaUsualFee(pf.course).currency, () => setPf({ ...pf, fee_amount: llqaUsualFee(pf.course).amount, currency: llqaUsualFee(pf.course).currency }), { key: "uf", tone: "accent" }))
            : null,
          pf.editingId ? null : React.createElement(LLQAFamOffer, { f: pf, set: setPf }), // v95: brothers and sisters
        ),
        React.createElement(Inp, {
          label: "Currency",
          value: pf.currency || "USD",
          onChange: (v) =>
            setPf({
              ...pf,
              currency: v,
            }),
          options: LLQA_FEE_CURRENCIES,
        }),
      ),
      React.createElement(Inp, {
        label: "Notes / Special Requirements",
        value: pf.notes || "",
        onChange: (v) =>
          setPf({
            ...pf,
            notes: v,
          }),
        placeholder: "e.g. Needs female teacher, Weekend only, Has dyslexia",
      }),
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 14,
            paddingTop: 14,
            borderTop: "1px solid " + c.border,
          },
        },
        React.createElement(
          Btn,
          {
            variant: "outline",
            onClick: onClose,
          },
          "Cancel",
        ),
        React.createElement(
          Btn,
          {
            onClick: onSave,
            icon: pf.editingId ? Check : UserPlus,
          },
          pf.editingId ? "Save Changes" : "Add Student", // v93 (it said "Add Student" when editing)
        ),
      ),
    ),
  );
