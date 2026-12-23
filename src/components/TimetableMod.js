const TimetableMod = ({
  user,
  teachers: appTeachers,
  setTeachers: setAppTeachers,
  students,
  setStudents,
  dailyProgress,
  setDailyProgress,
  arPayments,
}) => {
  const office = llqaCanManage(); // v93: a teacher sees their timetable and logs classes; booking is the office's
  // v65: one trial rule for the Timetable and Subjects screens (trial classes per student)
  const ttStage = (cell) => llqaTrialStage(cell, students, arPayments);
  const [logProgressModal, setLogProgressModal] = useState(null);
  const [progressForm, setProgressForm] = useState({
    attended: "present",
    lesson: "",
    pages: "",
    behavior: "Good",
    performance: "Satisfactory",
    homework: "Completed",
    notes: "",
  });
  const [shift, setShift] = useState("Night");
  const [mode, setMode] = useState(() => llqaTakeTab("timetable", "individual"));
  useEffect(() => llqaOnTab("timetable", setMode), []); // v65
  const [teacherIdx, setTeacherIdx] = useState(0);
  const [search, setSearch] = useState("");
  const [selectedDay, setSelectedDay] = useState("Mon");
  const [cellModal, setCellModal] = useState(null);
  const [bookModal, setBookModal] = useState(null);
  const [bookForm, setBookForm] = useState({
    s: "",
    a: "",
    c: "Quran",
    l: "",
    t: "",
    notes: "",
    country: "USA",
    state: "",
    gender: "Any",
  });
  const [, forceRender] = useState(0);
  const [quickBook, setQuickBook] = useState(null);
  const persistTeacherSchedule = (t) => {
    if (!setAppTeachers || !appTeachers) return;
    if (!t || !String(t.name || "").trim() || t.name === "\u2014") return; // v70: never save the empty "—" placeholder as a teacher
    if (t._isNew && t._appId) {
      setAppTeachers(
        appTeachers.map((at) =>
          at.id === t._appId
            ? {
                ...at,
                _ttSchedule: t.schedule,
              }
            : at,
        ),
      );
      return;
    }
    if (t._overlayAppId) {
      setAppTeachers(
        appTeachers.map((at) =>
          at.id === t._overlayAppId
            ? {
                ...at,
                _ttSchedule: t.schedule,
              }
            : at,
        ),
      );
      return;
    }
    // v93: the Timetable never makes a teacher (a row that is not a teacher of Teachers used to be saved as a new one)
  };
  const [qbTeacher, setQbTeacher] = useState(0);
  const [qbDay, setQbDay] = useState("Mon");
  const [cellFilter, setCellFilter] = useState("all");
  const [studentSearch, setStudentSearch] = useState("");
  const exportTimetable = () => {
    const rows = [
      [
        "Teacher",
        "Code",
        "Location",
        "S/No",
        "Lead",
        "Day",
        "Time Slot (PKT)",
        "Student",
        "Age",
        "Course",
        "Parent/Lead",
        "USA Time",
        "Flags",
      ],
    ];
    const shiftD = TT_DATA[shift];
    // v66.2: every teacher in this shift's grid (the built-in list alone is empty)
    teachers.forEach((t) => {
      const daysToExport =
        shift === "Weekend"
          ? ["Sat", "Sun"]
          : ["Mon", "Tue", "Wed", "Thu", "Fri"];
      daysToExport.forEach((day) => {
        const sched = t.schedule[day] || {};
        shiftD.slots.forEach((slot) => {
          const cell = sched[slot] === undefined ? "F" : sched[slot]; // v66.2: shown as FREE in the grid
          if (cell && cell.s) {
            rows.push([
              t.name,
              t.code,
              t.location || "",
              t.sno || "",
              t.lead || "",
              day,
              slot,
              cell.s,
              cell.a || "",
              cell.c || "",
              cell.l || "",
              llqaCellTime(cell.t),
              (cell.f || []).join("; "),
            ]);
          } else if (cell === "F") {
            rows.push([
              t.name,
              t.code,
              t.location || "",
              t.sno || "",
              t.lead || "",
              day,
              slot,
              "FREE",
              "",
              "",
              "",
              "",
              "",
            ]);
          }
        });
      });
    });
    const csv = rows
      .map((r) =>
        r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(","),
      )
      .join("\n");
    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "LLQA_Timetable_" + shift + "_" + todayPK() + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  const openQuickBook = () => {
    setQbTeacher(0);
    setQbDay(shift === "Weekend" ? "Sat" : "Mon"); // v66.2
    setBookForm({
      s: "",
      a: "",
      c: "Quran",
      l: "",
      t: "",
      notes: "",
    });
    setQuickBook({
      step: 1,
    });
  };
  // v93: a student of Students is booked as theirs (their record, attendance, logs and fees follow); a name alone only on
  // a slot that is free by the Timetable's rules. What is missing is said in the window.
  const saveBooking = () => {
    const bT = bookModal.teacher;
    const bD = bookModal.day;
    const bS = bookModal.slot;
    const say = (m) => setBookForm({ ...bookForm, _err: m });
    const at = llqaAppTeacher(bT);
    if (bookForm.sid) {
      if (!at) return say(bT.name + " isn't saved as a teacher in the CRM yet (HR → Teachers).");
      const err = llqaBookFor(bookForm.sid, at.id, bD, bS, { note: bookForm.notes, replace: !!bookModal.editing });
      if (err) return say(err);
      setBookModal(null);
      forceRender((n) => n + 1);
      return;
    }
    const need = [[bookForm.s, "Student Name"], [bookForm.c, "Course"]].filter(([v]) => !llqaClean(v)).map((x) => x[1]);
    if (need.length) return say("Fill in: " + need.join(", ") + ".");
    const name = llqaClean(bookForm.s);
    if (!bookModal.editing && at) {
      const info = LLQABooking.slotInfo(at, bD, bS);
      if (info.state !== "free") return say("That slot is " + LLQABooking.reasonText(info) + ".");
    }
    const conflicts = teachers
      .filter((o) => o.code !== bT.code)
      .filter((o) => {
        const x = o.schedule && o.schedule[bD] && o.schedule[bD][bS];
        return x && typeof x === "object" && llqaNameKey(x.s) === llqaNameKey(name);
      })
      .map((o) => o.name);
    if (
      conflicts.length > 0 &&
      !confirm(
        '\u26A0 CONFLICT DETECTED!\n\nStudent "' + name + '" is already booked at this same time (' + bD + " " + bS + ") with:\n\n• " + conflicts.join("\n• ") +
          "\n\nThis would create a double-booking. Continue anyway?",
      )
    )
      return;
    if (!bT.schedule[bD]) bT.schedule[bD] = {};
    // v66.2: editing a booking keeps its link to the student (v93: whatever it holds that this form doesn't show)
    const _prev = bookModal.editing ? bT.schedule[bD][bS] : null;
    const notes = String(bookForm.notes || "").split(",").map((x) => llqaClean(x)).filter(Boolean);
    bT.schedule[bD][bS] = bookForm.own
      ? { ..._prev, f: notes }
      : {
          ...(_prev && typeof _prev === "object" ? _prev : {}),
          s: name,
          a: bookForm.a || "",
          c: llqaClean(bookForm.c) || "Quran",
          l: llqaClean(bookForm.l),
          t: bookForm.t || "",
          country: bookForm.country || "USA",
          state: llqaClean(bookForm.state),
          gender: bookForm.gender || "Any",
          phone: llqaClean(bookForm.phone),
          family: bookForm.family || "",
          f: notes,
        };
    persistTeacherSchedule(bT);
    setBookModal(null);
    forceRender((n) => n + 1);
  };
  const [clipboard, setClipboard] = useState(null);
  const copyCell = (cell) => {
    setClipboard({
      ...cell,
    });
    setCellModal(null);
  };
  const pasteCell = (targetTeacher, targetDay, targetSlot, existingCell) => {
    if (!clipboard) return;
    // v66.2: a student's class pasted or dragged onto a cell is booked for that
    // student (their record and the Timetable stay the same) — same time zone
    // rules and checks as Add Student
    const _stu = !clipboard._free ? llqaCellStudent(clipboard) : null;
    if (_stu) {
      const err = llqaPasteClass(_stu, clipboard, targetTeacher, targetDay, targetSlot, existingCell);
      if (err) alert(err);
      return;
    }
    // a copy never replaces a student's class (their record would still list it)
    if (!clipboard._free && existingCell && typeof existingCell === "object" && existingCell.s && llqaCellStudent(existingCell)) {
      alert("That slot has " + existingCell.s + "'s class. Free it first (Mark as Free), or paste on a free slot.");
      return;
    }
    const doIt = () => {
      // v66.2: a free cell dropped on a booking frees it like Mark as Free
      if (clipboard._free) {
        markCellAsFree(targetTeacher, targetDay, targetSlot);
        return;
      }
      if (!targetTeacher.schedule[targetDay])
        targetTeacher.schedule[targetDay] = {};
      const _copy = { ...clipboard };
      delete _copy.sid; // not one of the current students: a plain copy
      delete _copy.day;
      targetTeacher.schedule[targetDay][targetSlot] = _copy;
      persistTeacherSchedule(targetTeacher);
      forceRender((n) => n + 1);
    };
    if (
      existingCell &&
      typeof existingCell === "object" &&
      existingCell.s &&
      existingCell.s !== clipboard.s
    ) {
      if (
        confirm(
          'This slot already has "' +
            existingCell.s +
            '" booked.\n\nReplace it with "' +
            clipboard.s +
            '"?',
        )
      )
        doIt();
    } else doIt();
  };
  const cancelClipboard = () => setClipboard(null);
  // v66.2: Monday goes to the FREE slots of Tue–Fri; classes booked there stay,
  // and a student's Monday class is booked for that student on the other days
  const copyMonToWeekdays = (targetTeacher) => {
    const monSched = targetTeacher.schedule && targetTeacher.schedule.Mon;
    if (!monSched) {
      alert("Monday has no schedule to copy.");
      return;
    }
    const done = llqaCopyMonday(targetTeacher);
    if (done !== null) {
      forceRender((n) => n + 1);
      return;
    }
    // a teacher only in the built-in list: copy into free slots only
    if (!confirm("Copy Monday to the free slots of Tue–Fri for " + targetTeacher.name + "?\n\nSlots already booked stay as they are.")) return;
    let n = 0;
    ["Tue", "Wed", "Thu", "Fri"].forEach((d) => {
      if (!targetTeacher.schedule[d]) targetTeacher.schedule[d] = {};
      Object.keys(monSched).forEach((s) => {
        const cur = targetTeacher.schedule[d][s];
        const v = monSched[s];
        if ((cur === undefined || cur === null || cur === "" || cur === "F") && v && v !== "F") {
          const c2 = typeof v === "object" ? { ...v } : v;
          if (typeof c2 === "object") {
            delete c2.sid;
            delete c2.day;
          }
          targetTeacher.schedule[d][s] = c2;
          n++;
        }
      });
    });
    persistTeacherSchedule(targetTeacher);
    forceRender((n) => n + 1);
    alert("Copied to " + n + " free slot" + (n === 1 ? "" : "s") + " on Tue–Fri for " + targetTeacher.name + ".");
  };
  const printSchedule = (targetTeacher) => {
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return;
    const days =
      shift === "Weekend"
        ? ["Sat", "Sun"]
        : ["Mon", "Tue", "Wed", "Thu", "Fri"];
    const slts = shiftData.slots;
    const tName = escHTML(targetTeacher.name);
    let html =
      "<html><head><title>" +
      tName +
      " Schedule</title><style>body{font-family:sans-serif;padding:20px}h1{margin-bottom:6px}.sub{color:#666;margin-bottom:18px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #aaa;padding:6px 8px;font-size:11px;text-align:left;vertical-align:top}th{background:#eee}.free{color:#0a0}.booked{background:#f0f4ff}@media print{body{padding:0}}</style></head><body>";
    html +=
      "<h1>" +
      tName +
      "</h1><div class=sub>Code: " +
      escHTML(targetTeacher.code) +
      " \u00B7 " +
      escHTML(targetTeacher.location || "") +
      " \u00B7 " +
      escHTML(shift) +
      " Shift \u00B7 Lead: " +
      escHTML(targetTeacher.lead || "-") +
      "</div>";
    html += "<table><thead><tr><th>Day</th>";
    slts.forEach((s) => {
      html += "<th>" + escHTML(to12h(s)) + "</th>";
    });
    html += "</tr></thead><tbody>";
    days.forEach((d) => {
      html += "<tr><th>" + escHTML(d) + "</th>";
      slts.forEach((s) => {
        const cell =
          targetTeacher.schedule &&
          targetTeacher.schedule[d] &&
          targetTeacher.schedule[d][s];
        if (cell && typeof cell === "object" && cell.s) {
          html +=
            "<td class=booked><b>" +
            escHTML(cell.s) +
            "</b>" +
            (cell.a ? " (" + escHTML(cell.a) + ")" : "") +
            "<br><small>" +
            escHTML(cell.c || "") +
            "</small><br><small>" +
            escHTML(llqaCellTime(cell.t)) +
            "</small></td>";
        } else if (cell === "F") {
          html += "<td class=free>FREE</td>";
        } else {
          html += "<td>—</td>";
        }
      });
      html += "</tr>";
    });
    html +=
      '</tbody></table><div style="margin-top:14px;font-size:10px;color:#999">Generated ' +
      new Date().toLocaleString() +
      " \u00B7 LLQA CRM</div>";
    html +=
      "<script>window.onload=function(){window.print();}<\/script></body></html>";
    w.document.write(html);
    w.document.close();
  };
  const markCellAsFree = (targetTeacher, targetDay, targetSlot) => {
    if (!targetTeacher.schedule[targetDay])
      targetTeacher.schedule[targetDay] = {};
    const oldCell = targetTeacher.schedule[targetDay][targetSlot];
    targetTeacher.schedule[targetDay][targetSlot] = "F";
    persistTeacherSchedule(targetTeacher);
    // v66.2: only that class leaves the student's record (their other classes and
    // teacher stay); was: teacher "Unassigned" for every class, freed one kept
    llqaClassFreed(oldCell, targetTeacher.name, targetDay, targetSlot);
    forceRender((n) => n + 1);
  };
  const days =
    shift === "Weekend" ? ["Sat", "Sun"] : ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const shiftData = TT_DATA[shift];
  const slots = shiftData.slots;
  const baseTeachers = shiftData.teachers;
  const existingCodes = new Set(baseTeachers.map((t) => t.code));
  const daysAll =
    shift === "Weekend" ? ["Sat", "Sun"] : ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const emptySchedule = () => {
    const sch = {};
    daysAll.forEach((d) => {
      sch[d] = {};
      slots.forEach((s) => {
        sch[d][s] = "F";
      });
    });
    return sch;
  };
  // v93: a teacher who left stays on the Timetable only while classes are booked with them (their free slots counted as free)
  const onTT = (t) => LLQABooking.isActive(t) || llqaTeacherBooked(t).length > 0;
  const extras = (appTeachers || [])
    .filter(
      (t) =>
        onTT(t) &&
        !existingCodes.has(t.code) &&
        (!t.department ||
          t.department === "Quran" ||
          t.department === "Both") &&
        ((t.shift || "").includes(shift) || (!t.shift && shift === "Night")),
    )
    .map((t, i) => ({
      sno: baseTeachers.length + i + 1, // v70: every teacher was "#1" / "S/No: 1"
      name: t.name,
      code: t.code || "",
      location: t.location || "IBA",
      lead: t.teamLead || t.lead || "",
      schedule: t._ttSchedule || emptySchedule(),
      _isNew: true,
      _appId: t.id,
      _left: !LLQABooking.isActive(t), // v93
    }));
  const overlayMap = {};
  (appTeachers || []).forEach((at) => {
    if (at._ttSchedule && at.code) overlayMap[at.code] = at;
  });
  const mergedBase = baseTeachers.map((bt) => {
    const ov = overlayMap[bt.code];
    if (!ov) return bt;
    const newSched = JSON.parse(JSON.stringify(bt.schedule || {}));
    Object.keys(ov._ttSchedule).forEach((d) => {
      if (!newSched[d]) newSched[d] = {};
      Object.keys(ov._ttSchedule[d]).forEach((s) => {
        newSched[d][s] = ov._ttSchedule[d][s];
      });
    });
    return {
      ...bt,
      schedule: newSched,
      _overlayAppId: ov.id,
    };
  });
  const _mN = String((user && user.name) || "")
    .trim()
    .toLowerCase();
  const _mC = String(
    (appTeachers && appTeachers[0] && appTeachers[0].code) || "",
  ).trim();
  const teachers =
    user && user.role === "teacher" && _mN
      ? [...mergedBase, ...extras].filter(
          (t) =>
            String(t.name || "")
              .trim()
              .toLowerCase() === _mN ||
            (t.code && _mC && String(t.code).trim() === _mC),
        )
      : [...mergedBase, ...extras];
  const filteredTeachers = teachers.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.code.includes(search),
  );
  const currentTeacher = teachers[teacherIdx] ||
    teachers[0] || {
      name: (appTeachers && appTeachers[0] && appTeachers[0].name) || "\u2014",
      code: (appTeachers && appTeachers[0] && appTeachers[0].code) || "",
      schedule: {},
      lead: "",
      location: "IBA",
      sno: 1,
    };
  const shiftStats = useMemo(() => {
    let booked = 0,
      free = 0,
      noClass = 0;
    const uniq = new Set(); // v64.5: each student once
    const perTeacher = teachers.map((t) => {
      let tb = 0,
        tf = 0;
      days.forEach((d) => {
        const sched = t.schedule[d] || {};
        slots.forEach((s) => {
          const cell = sched[s] === undefined || sched[s] === null || sched[s] === "" ? "F" : sched[s]; // v93: a slot never written is free, as the grid shows it
          if (cell === "F") {
            if (t._left) return; // v93: nobody can be booked there
            free++;
            tf++;
          } else if (cell === "N") {
            noClass++;
          } else if (cell && cell.s) {
            booked++;
            tb++;
            uniq.add(
              cell.sid != null && cell.sid !== ""
                ? "id:" + cell.sid
                : "n:" + String(cell.s).trim().toLowerCase() + "|" + String(cell.l || "").trim().toLowerCase(),
            );
          }
        });
      });
      return {
        name: t.name,
        code: t.code,
        booked: tb,
        free: tf,
        utilization: tb + tf > 0 ? Math.round((tb / (tb + tf)) * 100) : 0,
      };
    });
    return {
      booked,
      students: uniq.size,
      free,
      noClass,
      perTeacher,
    };
  }, [shift, teachers, slots]);
  const busiest = [...shiftStats.perTeacher]
    .sort((a, b) => b.booked - a.booked)
    .slice(0, 5);
  const mostAvailable = [...shiftStats.perTeacher]
    .filter((t) => t.free > 0)
    .sort((a, b) => b.free - a.free)
    .slice(0, 5);
  const getCellColor = (cell) => {
    if (!cell) return "transparent";
    if (cell === "F") return c.successBg;
    if (cell === "N") return c.bgDeep;
    if (cell && cell.s) {
      var _ts = ttStage(cell);
      if (_ts) return _ts.bg;
      if (cell.f && cell.f.length > 0) return c.warnBg;
      return c.bookedBg; // v70
    }
    return "transparent";
  };
  const getCellBorder = (cell) => {
    if (!cell) return `1px solid ${c.border}`;
    if (cell === "F") return `1px solid ${llqaAlpha(c.success, "44")}`;
    if (cell === "N") return `1px dashed ${c.textMuted}`;
    if (cell && cell.s) {
      var _tb = ttStage(cell); // v68: the trial stage shows as a solid border (its fill is pale so names stay readable)
      if (_tb) return "1.5px solid " + _tb.bd;
      if (cell.f && cell.f.length > 0) return `1px solid ${c.warn}`;
      return "1px solid " + llqaAlpha(c.booked, "44"); // v70
    }
    return `1px solid ${c.border}`;
  };
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
          flexWrap: "wrap",
          gap: 8,
        },
      },
      React.createElement(
        "p",
        {
          style: {
            margin: 0,
            color: c.textSec,
            fontSize: 12,
          },
        },
        teachers.length,
        teachers.length === 1 ? " teacher \u00B7 " : " teachers \u00B7 ", // v70
        slots.length,
        shift === "Weekend" ? " slots a day \u00B7 Sat-Sun schedule" : " slots a day \u00B7 Mon-Fri schedule", // v70: the Weekend shift runs Sat\u2013Sun
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            gap: 8,
          },
        },
        React.createElement(
          Btn,
          {
            variant: "outline",
            icon: Download,
            onClick: exportTimetable,
          },
          "Export",
        ),
        (office ? React.createElement(
          Btn,
          {
            icon: Plus,
            onClick: openQuickBook,
          },
          "Book Slot",
        ) : null),
      ),
    ),
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 2,
          background: c.bgDeep,
          borderRadius: 8,
          padding: 3,
          marginBottom: 12,
          width: "fit-content",
        },
      },
      ["Morning", "Evening", "Night", "Weekend"].map((sh) => {
        const st = TT_DATA[sh];
        return React.createElement(
          "button",
          {
            key: sh,
            onClick: () => {
              setShift(sh);
              setTeacherIdx(0);
            },
            style: {
              padding: "8px 18px",
              borderRadius: 6,
              border:
                shift === sh
                  ? "1px solid transparent"
                  : "1px solid " + c.border,
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 500,
              background: shift === sh ? c.accentFill : "transparent",
              color: shift === sh ? c.accentText : c.textSec,
              display: "flex",
              alignItems: "center",
              gap: 6,
            },
          },
          sh,
          " (",
          // v64.5: teachers added in the CRM count too (same rule as the list)
          st.teachers.length +
            (appTeachers || []).filter(
              (t) =>
                !st.teachers.some((b) => b.code === t.code) &&
                onTT(t) &&
                (!t.department || t.department === "Quran" || t.department === "Both") &&
                ((t.shift || "").includes(sh) || (!t.shift && sh === "Night")),
            ).length,
          ")",
          React.createElement(
            "span",
            {
              style: {
                fontSize: 9,
                opacity: 1, // v68 (was 0.7: unreadable on the selected shift)
                fontWeight: 600,
              },
            },
            st.slots[0],
            "-",
            st.slots[st.slots.length - 1],
          ),
        );
      }),
    ),
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 14,
        },
      },
      React.createElement(SC, {
        icon: Users,
        label: shift + " Teachers",
        value: teachers.length,
        color: c.accent,
      }),
      React.createElement(SC, {
        icon: BookOpen,
        label: "Booked Slots",
        value: shiftStats.booked,
        sub: "Active classes",
        color: c.success,
      }),
      React.createElement(SC, {
        icon: Clock,
        label: "Free Slots",
        value: shiftStats.free,
        sub: "Available for enrollment",
        color: c.warn,
      }),
      React.createElement(SC, {
        icon: TrendingUp,
        label: "Utilization",
        value:
          Math.round(
            (shiftStats.booked / (shiftStats.booked + shiftStats.free || 1)) *
              100,
          ) + "%",
        color:
          shiftStats.booked / (shiftStats.booked + shiftStats.free || 1) >= 0.85
            ? c.danger
            : c.purple,
      }),
      React.createElement(SC, {
        icon: GraduationCap,
        label: "Unique Students",
        value: shiftStats.students,
        sub: "Across " + llqaMany(teachers.length, "teacher"),
        color: c.cyan,
      }),
    ),
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 2,
          background: c.bgDeep,
          borderRadius: 8,
          padding: 3,
          marginBottom: 12,
          width: "fit-content",
          maxWidth: "100%",
          flexWrap: "wrap", // v66
        },
      },
      [
        ["individual", "Individual Teacher"],
        ["overview", "All Teachers Overview"],
        ["smartfinder", "Smart Finder"],
        ["analytics", "Analytics"],
        ["today", "📋 Today's Classes"], // v65
        ["leavecover", "🔁 Leave Cover"], // v66
        ["holidays", "🗓 Holidays"],
        ["scorecards", "🏆 Scorecards"],
        ["makeup", "🧩 Make-ups"], // v67
        ["teacherday", "🧑‍🏫 Teacher Day"],
        ["capacity", "🌡 Capacity"],
      ]
        .filter(
          (tb) => !(user && user.role === "teacher") || tb[0] === "individual" || tb[0] === "today",
        )
        .map(([k, l]) =>
          React.createElement(
            "button",
            {
              key: k,
              onClick: () => setMode(k),
              style: {
                padding: "7px 16px",
                borderRadius: 6,
                border:
                  mode === k
                    ? "1px solid transparent"
                    : "1px solid " + c.border,
                cursor: "pointer",
                fontSize: 11,
                fontWeight: 500,
                background: mode === k ? c.accentFill : "transparent",
                color: mode === k ? c.accentText : c.textSec,
              },
            },
            llqaTabContent(k, l), // v69: an icon per view (no emoji)
          ),
        ),
    ),
    mode === "individual" && teachers.length === 0 && llqaNoTeachers(shift), // v70
    mode === "individual" && teachers.length > 0 &&
      React.createElement(
        "div",
        null,
        clipboard &&
          React.createElement(
            "div",
            {
              style: {
                position: "fixed",
                bottom: 20,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 2000,
                maxWidth: "94%",
                background: c.bgCard,
                backdropFilter: "blur(10px)",
                border: "2px dashed " + c.warn,
                borderRadius: 10,
                padding: "10px 16px",
                boxShadow: "0 10px 34px rgba(0,0,0,.55)",
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                animation: "pulse 2s ease-in-out infinite",
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flex: "1 1 auto",
                  minWidth: 200,
                },
              },
              React.createElement(
                "span",
                {
                  style: {
                    fontSize: 18,
                  },
                },
                llqaLabel("\uD83D\uDCCB"),
              ),
              React.createElement(
                "div",
                null,
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.warn,
                      fontSize: 12,
                      fontWeight: 700,
                    },
                  },
                  "Class copied: ",
                  clipboard.s || "Booking",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                      marginTop: 2,
                    },
                  },
                  "Click any cell to paste here. Drag any cell (booked or free) to copy.",
                ),
              ),
            ),
            React.createElement(
              "button",
              {
                onClick: cancelClipboard,
                style: {
                  background: c.bgDeep,
                  border: "1px solid " + c.border,
                  borderRadius: 6,
                  padding: "6px 12px",
                  color: c.text,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                },
              },
              "Cancel paste",
            ),
          ),
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 10,
              marginBottom: 12,
              flexWrap: "wrap",
              alignItems: "center",
            },
          },
          React.createElement(
            "button",
            {
              title: "Previous teacher",
              onClick: () => setTeacherIdx(Math.max(0, teacherIdx - 1)),
              disabled: teacherIdx === 0,
              style: {
                background: "none",
                border: "1px solid " + c.border,
                borderRadius: 6,
                cursor: teacherIdx === 0 ? "not-allowed" : "pointer",
                padding: "7px 10px",
                color: teacherIdx === 0 ? c.textMuted : c.accent,
                opacity: teacherIdx === 0 ? 0.4 : 1,
              },
            },
            React.createElement(ChevronLeft, {
              size: 14,
            }),
          ),
          React.createElement(SearchableSelect, {
            value: teacherIdx,
            onChange: (val) => setTeacherIdx(parseInt(val)),
            options: filteredTeachers.map((t) => {
              const realIdx = teachers.findIndex(
                (x) => x.code === t.code && x.name === t.name,
              );
              return {
                value: realIdx,
                label:
                  "#" +
                  t.sno +
                  " " +
                  t.name +
                  " (" +
                  t.code +
                  ") - " +
                  t.location,
              };
            }),
            placeholder: "Select teacher...",
            style: {
              minWidth: 280,
              flex: 1,
            },
          }),
          React.createElement(
            "button",
            {
              title: "Next teacher",
              onClick: () =>
                setTeacherIdx(Math.min(teachers.length - 1, teacherIdx + 1)),
              disabled: teacherIdx >= teachers.length - 1,
              style: {
                background: "none",
                border: "1px solid " + c.border,
                borderRadius: 6,
                cursor:
                  teacherIdx >= teachers.length - 1 ? "not-allowed" : "pointer",
                padding: "7px 10px",
                color:
                  teacherIdx >= teachers.length - 1 ? c.textMuted : c.accent,
                opacity: teacherIdx >= teachers.length - 1 ? 0.4 : 1,
              },
            },
            React.createElement(ChevronRight, {
              size: 14,
            }),
          ),
          React.createElement(
            "span",
            {
              style: {
                color: c.textSec,
                fontSize: 11,
              },
            },
            teacherIdx + 1,
            "/",
            teachers.length,
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                gap: 6,
                alignItems: "center",
                marginLeft: "auto",
                flexWrap: "wrap",
              },
            },
            React.createElement("input", {
              value: studentSearch,
              onChange: (e) => setStudentSearch(e.target.value),
              placeholder: "Find a student\u2026",
              style: {
                padding: "6px 10px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 6,
                color: c.text,
                fontSize: 11,
                outline: "none",
                width: 160,
              },
            }),
            ["all", "booked", "free"].map((f) =>
              React.createElement(
                "button",
                {
                  key: f,
                  onClick: () => setCellFilter(f),
                  style: {
                    padding: "5px 10px",
                    background: cellFilter === f ? c.accentBg : c.bgDeep,
                    border:
                      "1px solid " + (cellFilter === f ? c.accent : c.border),
                    borderRadius: 5,
                    cursor: "pointer",
                    color: cellFilter === f ? c.accent : c.textSec,
                    fontSize: 10,
                    fontWeight: 600,
                    textTransform: "capitalize",
                  },
                },
                f,
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 14,
              flexWrap: "wrap",
              alignItems: "center",
              margin: "10px 0 2px",
              padding: "7px 12px",
              background: c.bgDeep,
              borderRadius: 8,
              fontSize: 10,
              color: c.textSec,
            },
          },
          React.createElement(
            "span",
            {
              style: {
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: 0.5,
                color: c.textSec,
              },
            },
            "Trial pipeline:",
          ),
          [
            ["Trial \u00B7 new (<3 classes)", c.danger],
            ["Trial passed \u00B7 awaiting payment", c.warn],
            ["Active \u00B7 paid", c.booked], // v70
          ].map((p, pi) =>
            React.createElement(
              "span",
              {
                key: pi,
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                },
              },
              React.createElement("span", {
                style: {
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  background: p[1],
                  display: "inline-block",
                },
              }),
              p[0],
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 10,
              padding: "12px 16px",
              marginBottom: 12,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            },
          },
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 12,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  width: 40,
                  height: 40,
                  borderRadius: 8,
                  background:
                    "linear-gradient(135deg," + c.accentFill + "," + c.cyanFill + ")",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                  fontWeight: 700,
                  color: c.accentText,
                },
              },
              currentTeacher.name[0],
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "h3",
                {
                  style: {
                    color: c.text,
                    fontSize: 14,
                    margin: 0,
                    fontWeight: 600,
                  },
                },
                currentTeacher.name,
              ),
              React.createElement(
                "p",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 11,
                    margin: "2px 0 0",
                  },
                },
                "Code: ",
                currentTeacher.code,
                " \u00B7 S/No: ", // v70
                currentTeacher.sno,
                " \u00B7 Lead: ",
                currentTeacher.lead || "—",
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                alignItems: "center", // v70
              },
            },
            React.createElement(Badge, {
              text: currentTeacher.location || "IBA",
              color: "cyan",
            }),
            React.createElement(Badge, {
              text: shift + " Shift",
              color: "purple",
            }),
            React.createElement(Badge, {
              text: ((shiftStats.perTeacher[teacherIdx] || {}).booked || 0) + " booked", // v70
              color: "success",
            }),
            React.createElement(Badge, {
              text: ((shiftStats.perTeacher[teacherIdx] || {}).free || 0) + " free", // v70
              color: "warn",
            }),
            shift !== "Weekend"
              ? (office ? React.createElement(
                  "button",
                  {
                    onClick: () => copyMonToWeekdays(currentTeacher),
                    title: "Copy Monday\u2019s schedule to Tue-Fri",
                    style: {
                      display: "inline-flex", alignItems: "center", gap: 5, // v70
                      padding: "5px 11px",
                      background: c.cyanBg,
                      border: "1px solid " + llqaAlpha(c.cyan, "66"),
                      borderRadius: 5,
                      color: c.cyan,
                      cursor: "pointer",
                      fontSize: 10,
                      fontWeight: 600,
                    },
                  },
                  React.createElement(llqaIcon("copy"), { size: 12, "aria-hidden": true }),
                  "Copy Mon \u2192 Weekdays", // v70: "Wkdays" written out
                ) : null)
              : null,
            React.createElement(
              "button",
              {
                onClick: () => printSchedule(currentTeacher),
                title: "Print this teacher\u2019s schedule",
                style: {
                  display: "inline-flex", alignItems: "center", gap: 5, // v70
                  padding: "5px 11px",
                  background: c.bgDeep,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.textSec,
                  cursor: "pointer",
                  fontSize: 10,
                  fontWeight: 600,
                },
              },
              React.createElement(llqaIcon("printer"), { size: 12, "aria-hidden": true }),
              "Print",
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              overflowX: "auto",
              borderRadius: 10,
              border: "1px solid " + c.border,
            },
          },
          React.createElement(
            "table",
            {
              style: {
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 10,
              },
            },
            React.createElement(
              "thead",
              null,
              React.createElement(
                "tr",
                null,
                React.createElement(
                  "th",
                  {
                    style: {
                      padding: "10px 8px",
                      background: c.bgDeep,
                      color: c.textSec,
                      fontSize: 10,
                      textTransform: "uppercase",
                      borderBottom: "1px solid " + c.border,
                      position: "sticky",
                      left: 0,
                      zIndex: 2,
                      minWidth: 50,
                    },
                  },
                  "Day",
                ),
                slots.map((s) =>
                  React.createElement(
                    "th",
                    {
                      key: s,
                      style: {
                        padding: "12px 6px",
                        background: c.cyanBg,
                        color: c.text,
                        fontWeight: 700,
                        fontSize: 12,
                        letterSpacing: 0.3,
                        borderBottom: "2px solid " + c.cyan,
                        whiteSpace: "nowrap",
                        minWidth: 140,
                      },
                    },
                    to12h(s),
                  ),
                ),
              ),
            ),
            React.createElement(
              "tbody",
              null,
              days.map((day) =>
                React.createElement(
                  "tr",
                  {
                    key: day,
                    style: {
                      borderBottom: "1px solid " + c.border,
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "12px 14px",
                        fontWeight: 800,
                        fontSize: 13,
                        color: c.text,
                        background: c.accentBg,
                        position: "sticky",
                        left: 0,
                        zIndex: 1,
                        textAlign: "center",
                        letterSpacing: 0.8,
                        borderRight: "3px solid " + c.accent,
                        minWidth: 60,
                        textTransform: "uppercase",
                      },
                    },
                    day,
                  ),
                  slots.map((slot) => {
                    const cell = currentTeacher.schedule[day]?.[slot] || "F";
                    return React.createElement(
                      "td",
                      {
                        key: slot,
                        style: {
                          padding: 4,
                          verticalAlign: "top",
                          minWidth: 140,
                          border: "1px solid " + llqaAlpha(c.border, "44"),
                        },
                      },
                      React.createElement(
                        "div",
                        {
                          draggable: office && (!!(cell && cell.s) || cell === "F"),
                          onDragStart:
                            office && ((cell && cell.s) || cell === "F")
                              ? (e) => {
                                  setClipboard(
                                    cell && cell.s
                                      ? {
                                          ...cell,
                                        }
                                      : {
                                          _free: true,
                                          s: "FREE slot",
                                        },
                                  );
                                  if (e.dataTransfer)
                                    e.dataTransfer.effectAllowed = "copy";
                                }
                              : undefined,
                          onDragOver: clipboard
                            ? (e) => {
                                e.preventDefault();
                                if (e.dataTransfer)
                                  e.dataTransfer.dropEffect = "copy";
                              }
                            : undefined,
                          onDrop: clipboard
                            ? (e) => {
                                e.preventDefault();
                                pasteCell(currentTeacher, day, slot, cell);
                              }
                            : undefined,
                          onClick: () => {
                            if (clipboard) {
                              pasteCell(currentTeacher, day, slot, cell);
                              return;
                            }
                            if (cell && cell.s) {
                              setCellModal({
                                teacher: currentTeacher,
                                day,
                                slot,
                                cell,
                              });
                            } else if (office && (cell === "F" || cell === "N" || !cell)) {
                              setBookForm({
                                s: "",
                                a: "",
                                c: "Quran",
                                l: "",
                                t: "",
                                notes: "",
                              });
                              setBookModal({
                                teacher: currentTeacher,
                                day,
                                slot,
                              });
                            }
                          },
                          style: {
                            background: getCellColor(cell),
                            border: (() => {
                              const m =
                                studentSearch &&
                                cell &&
                                cell.s &&
                                String(cell.s)
                                  .toLowerCase()
                                  .includes(studentSearch.toLowerCase());
                              return m
                                ? "2px solid " + c.warn
                                : getCellBorder(cell);
                            })(),
                            borderRadius: 5,
                            padding: "7px 8px",
                            fontSize: 11,
                            lineHeight: 1.4,
                            minHeight: 78,
                            cursor:
                              (cell && cell.s) || cell === "F" || !cell
                                ? "pointer"
                                : "default",
                            transition: "all .15s",
                            opacity:
                              (cellFilter === "booked" && !(cell && cell.s)) ||
                              (cellFilter === "free" && cell && cell.s)
                                ? 0.25
                                : 1,
                            boxShadow:
                              studentSearch &&
                              cell &&
                              cell.s &&
                              String(cell.s)
                                .toLowerCase()
                                .includes(studentSearch.toLowerCase())
                                ? "0 0 8px " + llqaAlpha(c.warn, "99")
                                : "none",
                          },
                        },
                        cell === "F" &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.success,
                                textAlign: "center",
                                padding: "10px 0",
                                fontSize: 13,
                                fontWeight: 700,
                                letterSpacing: 0.3,
                              },
                            },
                            React.createElement("div", null, "FREE"),
                            React.createElement(
                              "div",
                              {
                                style: {
                                  fontSize: 9,
                                  color: c.success, // v68: full strength (was faded)
                                  marginTop: 3,
                                  fontWeight: 500,
                                },
                              },
                              office ? "Click to book" : "",
                            ),
                          ),
                        cell === "N" &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                textAlign: "center",
                                padding: "12px 0",
                                fontSize: 11,
                                fontWeight: 500,
                              },
                            },
                            "No Class",
                          ),
                        !cell &&
                          day === "Mon" &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                textAlign: "center",
                                padding: "10px 0",
                                fontSize: 14,
                                fontWeight: 600,
                              },
                            },
                            React.createElement("div", null, "\u2014"),
                            React.createElement(
                              "div",
                              {
                                style: {
                                  fontSize: 9,
                                  marginTop: 3,
                                  color: c.accent, // v68: full strength
                                  fontWeight: 500,
                                },
                              },
                              office ? "Click to book" : "",
                            ),
                          ),
                        !cell &&
                          day !== "Mon" &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                textAlign: "center",
                                padding: "8px 0",
                                fontSize: 10,
                                opacity: 0.85,
                              },
                            },
                            React.createElement("div", null, "Same as Mon"),
                            React.createElement(
                              "div",
                              {
                                style: {
                                  fontSize: 9,
                                  marginTop: 3,
                                  color: c.accent, // v68: full strength
                                  fontWeight: 500,
                                },
                              },
                              "Click to edit",
                            ),
                          ),
                        cell &&
                          cell.s &&
                          React.createElement(
                            "div",
                            null,
                            llqaCellBadge(currentTeacher, day, cell), // v76: EXTRA on a class that counts as extra
                            cell.s !== "Self" && cell.l
                              ? React.createElement(
                                  "div",
                                  {
                                    style: {
                                      color: c.textSec, // v70
                                      fontWeight: 700,
                                      fontSize: 12,
                                      marginBottom: 2,
                                      lineHeight: 1.25,
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 5,
                                    },
                                  },
                                  (() => {
                                    const sc = {
                                      Florida: "#3b82f6",
                                      Texas: "#ef4444",
                                      California: "#10b981",
                                      "New York": "#f59e0b",
                                      Pennsylvania: "#8b5cf6",
                                      Virginia: "#06b6d4",
                                      Georgia: "#ec4899",
                                      Toronto: "#10b981",
                                      Alberta: "#f97316",
                                    };
                                    const _cs = cell.state || cell.l || "";
                                    const k = Object.keys(sc).find((x) =>
                                      String(_cs).includes(x),
                                    );
                                    return k
                                      ? React.createElement("span", {
                                          style: {
                                            width: 7,
                                            height: 7,
                                            borderRadius: "50%",
                                            background: sc[k],
                                            flexShrink: 0,
                                            boxShadow: "0 0 4px " + sc[k],
                                          },
                                        })
                                      : null;
                                  })(),
                                  cell.l,
                                )
                              : null,
                            cell.family
                              ? React.createElement(
                                  "div",
                                  {
                                    style: {
                                      display: "inline-block",
                                      fontSize: 9,
                                      padding: "1px 6px",
                                      borderRadius: 8,
                                      background: c.bgCard, // v68: a clear tag on any cell colour
                                      color: c.cyan,
                                      marginBottom: 3,
                                      fontWeight: 600,
                                      border: "1px solid " + llqaAlpha(c.cyan, "44"),
                                    },
                                  },
                                  llqaLabel("\uD83D\uDC65 " + cell.family),
                                )
                              : null,
                            React.createElement(
                              "div",
                              {
                                style: {
                                  color: c.text,
                                  fontWeight: 700,
                                  fontSize: 13,
                                  marginBottom: 3,
                                  lineHeight: 1.25,
                                },
                              },
                              cell.s,
                              cell.a ? " (" + cell.a + ")" : "",
                            ),
                            React.createElement(
                              "div",
                              {
                                style: {
                                  color: c.textSec,
                                  fontSize: 11,
                                  marginBottom: 2,
                                  fontWeight: 500,
                                },
                              },
                              cell.c + (cell.sub ? " · " + cell.sub : ""),
                            ),
                            cell.s === "Self" && cell.l
                              ? React.createElement(
                                  "div",
                                  {
                                    style: {
                                      color: c.accent,
                                      fontSize: 11,
                                      fontWeight: 500,
                                      marginBottom: 1,
                                    },
                                  },
                                  cell.l,
                                )
                              : null,
                            React.createElement(
                              "div",
                              {
                                style: {
                                  color: c.textSec,
                                  fontSize: 11,
                                  fontWeight: 500,
                                },
                              },
                              llqaCellTime(cell.t), // v66 · v69: readable on tinted cells
                            ),
                            cell.f &&
                              cell.f.length > 0 &&
                              React.createElement(
                                "div",
                                {
                                  style: {
                                    marginTop: 3,
                                    display: "flex",
                                    gap: 2,
                                    flexWrap: "wrap",
                                  },
                                },
                                cell.f.map((flag, fi) => {
                                  const fc =
                                    flag.includes("Don't") ||
                                    flag.includes("ADHD")
                                      ? [c.dangerBg, c.danger]
                                      : flag.includes("Female")
                                        ? [c.purpleBg, c.purple]
                                        : flag.includes("Ramadan") ||
                                            flag.includes("Leave")
                                          ? [c.warnBg, c.warn]
                                          : flag.includes("Camera") ||
                                              flag.includes("15-min")
                                            ? [c.cyanBg, c.cyan]
                                            : [c.warnBg, c.warn];
                                  return React.createElement(
                                    "span",
                                    {
                                      key: fi,
                                      style: {
                                        fontSize: 9,
                                        padding: "2px 6px",
                                        borderRadius: 4,
                                        background: fc[0],
                                        color: fc[1],
                                        fontWeight: 600,
                                      },
                                    },
                                    flag,
                                  );
                                }),
                              ),
                          ),
                      ),
                    );
                  }),
                ),
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              marginTop: 10,
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              fontSize: 10,
            },
          },
          [
            ["Booked", c.bookedBg, c.booked], // v70
            ["Free", c.successBg, c.success],
            ["Special Note", c.warnBg, c.warn],
            ["No Class", c.bgDeep, c.textMuted],
            ["Same as Mon", "transparent", c.textMuted],
          ].map(([l, bg, col]) =>
            React.createElement(
              "div",
              {
                key: l,
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                },
              },
              React.createElement("div", {
                style: {
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  background: bg,
                  border: "1px solid " + llqaAlpha(col, "44"),
                },
              }),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.textSec,
                  },
                },
                l,
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                color: c.textMuted,
                fontSize: 9,
                marginLeft: 10,
                padding: "2px 8px",
                background: c.bgDeep,
                borderRadius: 4,
              },
            },
            "Tip: Tue-Fri slots without changes inherit Monday schedule",
          ),
        ),
      ),
    mode === "overview" &&
      React.createElement(
        "div",
        null,
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 10,
              marginBottom: 12,
              alignItems: "center",
              flexWrap: "wrap",
            },
          },
          React.createElement(
            "span",
            {
              style: {
                color: c.textSec,
                fontSize: 12,
              },
            },
            "Day:",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                gap: 2,
                background: c.bgDeep,
                borderRadius: 6,
                padding: 2,
              },
            },
            days.map((d) =>
              React.createElement(
                "button",
                {
                  key: d,
                  onClick: () => setSelectedDay(d),
                  style: {
                    padding: "6px 14px",
                    borderRadius: 4,
                    border: "none",
                    cursor: "pointer",
                    fontSize: 11,
                    fontWeight: 500,
                    background: selectedDay === d ? c.accentFill : "transparent",
                    color: selectedDay === d ? c.accentText : c.textSec,
                  },
                },
                d,
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                flex: 1,
                position: "relative",
                minWidth: 200,
              },
            },
            React.createElement(Search, {
              size: 14,
              style: {
                position: "absolute",
                left: 10,
                top: 9,
                color: c.textMuted,
              },
            }),
            React.createElement("input", {
              value: search,
              onChange: (e) => setSearch(e.target.value),
              placeholder: "Filter teachers...",
              style: {
                width: "100%",
                padding: "8px 12px 8px 30px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 7,
                color: c.text,
                fontSize: 12,
                outline: "none",
                boxSizing: "border-box",
              },
            }),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              overflowX: "auto",
              borderRadius: 10,
              border: "1px solid " + c.border,
            },
          },
          React.createElement(
            "table",
            {
              style: {
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 10,
              },
            },
            React.createElement(
              "thead",
              null,
              React.createElement(
                "tr",
                null,
                React.createElement(
                  "th",
                  {
                    style: {
                      padding: "10px 8px",
                      background: c.bgDeep,
                      color: c.textSec,
                      fontSize: 10,
                      textTransform: "uppercase",
                      borderBottom: "1px solid " + c.border,
                      position: "sticky",
                      left: 0,
                      zIndex: 2,
                      minWidth: 170,
                    },
                  },
                  "Teacher",
                ),
                slots.map((s) =>
                  React.createElement(
                    "th",
                    {
                      key: s,
                      style: {
                        padding: "10px 4px",
                        background: c.bgDeep,
                        color: c.text,
                        fontWeight: 600,
                        fontSize: 9,
                        borderBottom: "1px solid " + c.border,
                        whiteSpace: "nowrap",
                        minWidth: 70,
                      },
                    },
                    s,
                  ),
                ),
              ),
            ),
            React.createElement(
              "tbody",
              null,
              !filteredTeachers.length && llqaEmptyRow(teachers.length ? "No teacher matches this filter" : "No teachers in the " + shift + " shift yet", teachers.length ? "Clear the filter to see every teacher." : "Add a teacher in HR → Teachers and choose the " + shift + " shift."), // v70
              filteredTeachers.map((t, i) =>
                React.createElement(
                  "tr",
                  {
                    key: t.code + t.name,
                    style: {
                      borderBottom: "1px solid " + c.border,
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "6px 8px",
                        background: c.bgDeep,
                        position: "sticky",
                        left: 0,
                        zIndex: 1,
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontWeight: 600,
                          color: c.text,
                          fontSize: 10,
                        },
                      },
                      t.name,
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 9,
                          color: c.textSec,
                        },
                      },
                      t.code,
                      " \u00B7 ", // v70
                      t.location,
                    ),
                  ),
                  slots.map((slot) => {
                    const cell = t.schedule[selectedDay]?.[slot] || "F";
                    const isBooked = cell && cell.s;
                    const isFree = cell === "F";
                    const hasFlag = isBooked && cell.f && cell.f.length > 0;
                    return React.createElement(
                      "td",
                      {
                        key: slot,
                        style: {
                          padding: 3,
                          verticalAlign: "middle",
                          minWidth: 70,
                          border: "1px solid " + llqaAlpha(c.border, "44"),
                        },
                      },
                      React.createElement(
                        "div",
                        {
                          onClick: () => {
                            if (isBooked) {
                              setCellModal({
                                teacher: t,
                                day: selectedDay,
                                slot,
                                cell,
                              });
                            } else if (office && (isFree || !cell)) {
                              setBookForm({
                                s: "",
                                a: "",
                                c: "Quran",
                                l: "",
                                t: "",
                                notes: "",
                              });
                              setBookModal({
                                teacher: t,
                                day: selectedDay,
                                slot,
                              });
                            }
                          },
                          title: isBooked
                            ? cell.s + " (" + cell.a + ") - " + cell.c + (cell.sub ? " · " + cell.sub : "")
                            : isFree
                              ? office ? "Click to book this slot" : "Free"
                              : "",
                          style: {
                            background: hasFlag
                              ? c.warnBg
                              : isBooked
                                ? (ttStage(cell) || {}).bg || c.bookedBg
                                : isFree
                                  ? c.successBg
                                  : "transparent",
                            border: hasFlag
                              ? "1px solid " + c.warn
                              : isBooked
                                ? "1px solid " +
                                  ((ttStage(cell) || {}).bd || llqaAlpha(c.booked, "66"))
                                : isFree
                                  ? "1px solid " + llqaAlpha(c.success, "44")
                                  : "1px solid " + c.border,
                            borderRadius: 4,
                            padding: "4px 4px",
                            fontSize: 9,
                            minHeight: 28,
                            cursor:
                              isBooked || isFree || !cell
                                ? "pointer"
                                : "default",
                            textAlign: "center",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                          },
                        },
                        isBooked && cell.s !== "Self" && cell.l
                          ? React.createElement(
                              "div",
                              {
                                style: {
                                  color: c.textSec, // v69: readable on every stage colour
                                  fontWeight: 600,
                                  fontSize: 9,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                },
                              },
                              cell.l,
                            )
                          : null,
                        isBooked &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.text,
                                fontWeight: 600,
                                fontSize: 9,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              },
                            },
                            cell.s,
                          ),
                        isBooked &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textSec,
                                fontSize: 9,
                              },
                            },
                            cell.a ? "(" + cell.a + ")" : "",
                          ),
                        isFree &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.success,
                                fontSize: 9,
                                fontWeight: 600,
                              },
                            },
                            "FREE",
                          ),
                        !cell &&
                          selectedDay === "Mon" &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                fontSize: 9,
                              },
                            },
                            "\u2014",
                          ),
                        !cell &&
                          selectedDay !== "Mon" &&
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                fontSize: 9,
                                opacity: 0.7,
                              },
                            },
                            "= Mon",
                          ),
                      ),
                    );
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
    mode === "analytics" && teachers.length === 0 && llqaNoTeachers(shift), // v70
    mode === "analytics" && teachers.length > 0 &&
      React.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 14,
          },
        },
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 12,
              padding: 18,
              gridColumn: "span 2",
            },
          },
          React.createElement(
            "h4",
            {
              style: {
                color: c.text,
                margin: "0 0 12px",
                fontSize: 13,
                fontWeight: 600,
              },
            },
            "Utilization by Teacher (",
            shift,
            " Shift)",
          ),
          React.createElement(
            ResponsiveContainer,
            {
              width: "100%",
              height: 220,
            },
            React.createElement(
              BarChart,
              {
                data: shiftStats.perTeacher
                  .slice(0, 20)
                  .sort((a, b) => b.utilization - a.utilization),
                layout: "vertical",
              },
              React.createElement(CartesianGrid, {
                strokeDasharray: "3 3",
                stroke: c.border,
              }),
              React.createElement(XAxis, {
                type: "number",
                domain: [0, 100],
                stroke: c.textMuted,
                fontSize: 10,
                tickFormatter: (v) => v + "%",
              }),
              React.createElement(YAxis, {
                type: "category",
                dataKey: "name",
                stroke: c.textMuted,
                fontSize: 9,
                width: 110,
              }),
              React.createElement(Tooltip, {
                contentStyle: {
                  background: c.bgCard,
                  backdropFilter: "blur(16px)",
                  boxShadow: c.shadow3d,
                  border: "1px solid " + c.border,
                  borderRadius: 8,
                  fontSize: 11,
                  color: c.text,
                },
                formatter: (v) => v + "%",
              }),
              React.createElement(
                Bar,
                {
                  dataKey: "utilization",
                  radius: [0, 4, 4, 0],
                },
                shiftStats.perTeacher
                  .slice(0, 20)
                  .sort((a, b) => b.utilization - a.utilization)
                  .map((entry, i) =>
                    React.createElement(Cell, {
                      key: i,
                      fill:
                        entry.utilization >= 90
                          ? c.danger
                          : entry.utilization >= 70
                            ? c.warn
                            : entry.utilization >= 40
                              ? c.booked // v70
                              : c.success,
                    }),
                  ),
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 12,
              padding: 18,
            },
          },
          React.createElement(
            "h4",
            {
              style: {
                color: c.text,
                margin: "0 0 12px",
                fontSize: 13,
                fontWeight: 600,
              },
            },
            "Busiest Teachers (",
            shift,
            ")",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: 6,
              },
            },
            busiest.map((t, i) =>
              React.createElement(
                "div",
                {
                  key: t.code + i,
                  style: {
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background: c.bgDeep,
                    borderRadius: 6,
                    padding: "8px 12px",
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
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textMuted,
                        fontSize: 10,
                        fontWeight: 700,
                        width: 18,
                      },
                    },
                    "#",
                    i + 1,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.text,
                        fontSize: 12,
                        fontWeight: 500,
                      },
                    },
                    t.name,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    },
                  },
                  React.createElement(PBar, {
                    value: t.booked,
                    max: 80,
                    color: c.accent,
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.accent,
                        fontSize: 11,
                        fontWeight: 700,
                        minWidth: 25,
                        textAlign: "right",
                      },
                    },
                    t.booked,
                  ),
                ),
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 12,
              padding: 18,
            },
          },
          React.createElement(
            "h4",
            {
              style: {
                color: c.text,
                margin: "0 0 12px",
                fontSize: 13,
                fontWeight: 600,
              },
            },
            "Most Available (",
            shift,
            ")",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: 6,
              },
            },
            mostAvailable.map((t, i) =>
              React.createElement(
                "div",
                {
                  key: t.code + i,
                  style: {
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background: c.bgDeep,
                    borderRadius: 6,
                    padding: "8px 12px",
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
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textMuted,
                        fontSize: 10,
                        fontWeight: 700,
                        width: 18,
                      },
                    },
                    "#",
                    i + 1,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.text,
                        fontSize: 12,
                        fontWeight: 500,
                      },
                    },
                    t.name,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    },
                  },
                  React.createElement(PBar, {
                    value: t.free,
                    max: 80,
                    color: c.success,
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.success,
                        fontSize: 11,
                        fontWeight: 700,
                        minWidth: 25,
                        textAlign: "right",
                      },
                    },
                    t.free,
                  ),
                ),
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 12,
              padding: 18,
              gridColumn: "span 2",
            },
          },
          React.createElement(
            "h4",
            {
              style: {
                color: c.text,
                margin: "0 0 12px",
                fontSize: 13,
                fontWeight: 600,
              },
            },
            "Slot Utilization by Teacher",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))",
                gap: 10,
              },
            },
            shiftStats.perTeacher.map((t, i) =>
              React.createElement(
                "div",
                {
                  key: t.code + i,
                  style: {
                    background: c.bgDeep,
                    borderRadius: 6,
                    padding: "8px 12px",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: 4,
                    },
                  },
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.text,
                        fontSize: 11,
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      },
                    },
                    t.name,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color:
                          t.utilization >= 90
                            ? c.danger
                            : t.utilization >= 70
                              ? c.warn
                              : c.success,
                        fontSize: 11,
                        fontWeight: 700,
                      },
                    },
                    t.utilization,
                    "%",
                  ),
                ),
                React.createElement(PBar, {
                  value: t.utilization,
                  color:
                    t.utilization >= 90
                      ? c.danger
                      : t.utilization >= 70
                        ? c.warn
                        : c.success,
                }),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      marginTop: 3,
                      fontSize: 9,
                      color: c.textSec,
                    },
                  },
                  React.createElement("span", null, "Booked: ", t.booked),
                  React.createElement("span", null, "Free: ", t.free),
                ),
              ),
            ),
          ),
        ),
      ),
    mode === "smartfinder" && React.createElement(SmartFinder, null),
    mode === "today" &&
      React.createElement(LLQATodayClasses, { teachers: appTeachers, students, dailyProgress, arPayments }),
    // v66
    mode === "leavecover" && !(user && user.role === "teacher") && React.createElement(LLQALeaveCoverTab, null),
    mode === "holidays" && !(user && user.role === "teacher") && React.createElement(LLQAHolidaysTab, null),
    mode === "scorecards" && !(user && user.role === "teacher") && React.createElement(LLQAScorecardsTab, null),
    // v67
    mode === "makeup" && !(user && user.role === "teacher") && React.createElement(LLQAMakeupTab, null),
    mode === "teacherday" && !(user && user.role === "teacher") && React.createElement(LLQATeacherDayTab, null),
    mode === "capacity" && !(user && user.role === "teacher") && React.createElement(LLQACapacityTab, { shift }),
    quickBook &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1002,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,.4)",
            backdropFilter: "blur(8px)",
            backdropFilter: "blur(6px)",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 24,
              width: 560,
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
              },
            },
            React.createElement(
              "h3",
              {
                style: {
                  color: c.text,
                  fontSize: 16,
                  margin: 0,
                },
              },
              quickBook.step === 1
                ? "Book Slot — Select Slot"
                : "Book Slot — Student Details",
            ),
            React.createElement(
              "button",
              {
                title: "Close",
                onClick: () => setQuickBook(null),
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
          quickBook.step === 1 && teachers.length === 0 && React.createElement(React.Fragment, null, llqaNoTeachers(shift, true), React.createElement("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: 14 } }, React.createElement(Btn, { variant: "secondary", onClick: () => setQuickBook(null) }, "Close"))), // v70
          quickBook.step === 1 && teachers.length > 0 &&
            React.createElement(
              React.Fragment,
              null,
              React.createElement(
                "div",
                {
                  style: {
                    background: c.accentBg,
                    borderRadius: 8,
                    padding: "10px 14px",
                    marginBottom: 14,
                    border: "1px solid " + llqaAlpha(c.accent, "44"),
                    color: c.accent,
                    fontSize: 11,
                  },
                },
                "Select a teacher, day, and free time slot to book a new class in the ",
                shift,
                " shift.",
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
                    },
                  },
                  "Teacher",
                ),
                React.createElement(SearchableSelect, {
                  value: qbTeacher,
                  onChange: (val) => setQbTeacher(parseInt(val)),
                  options: teachers.map((t, i) => ({
                    value: i,
                    label:
                      "#" +
                      t.sno +
                      " " +
                      t.name +
                      " (" +
                      t.code +
                      ") - " +
                      (t.location || "IBA"),
                  })),
                  placeholder: "Select teacher...",
                  style: {
                    width: "100%",
                  },
                }),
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
                    },
                  },
                  "Day",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 4,
                      flexWrap: "wrap",
                    },
                  },
                  (shift === "Weekend" ? ["Sat", "Sun"] : ["Mon", "Tue", "Wed", "Thu", "Fri"]).map((d) => // v66.2: the shift's days only
                    React.createElement(
                      "button",
                      {
                        key: d,
                        onClick: () => setQbDay(d),
                        style: {
                          padding: "8px 16px",
                          borderRadius: 6,
                          border: "none",
                          cursor: "pointer",
                          fontSize: 12,
                          fontWeight: 500,
                          background: qbDay === d ? c.accentFill : c.bgDeep,
                          color: qbDay === d ? c.accentText : c.textSec,
                        },
                      },
                      d,
                    ),
                  ),
                ),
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
                      marginBottom: 6,
                      fontWeight: 600,
                      textTransform: "uppercase",
                    },
                  },
                  "Available Slots (",
                  qbDay,
                  ")",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill,minmax(90px,1fr))",
                      gap: 6,
                      maxHeight: 200,
                      overflowY: "auto",
                      padding: 4,
                    },
                  },
                  slots.map((slot) => {
                    const cell =
                      teachers[qbTeacher]?.schedule[qbDay]?.[slot] || "F";
                    const isFree = cell === "F";
                    const isEmpty =
                      !cell && qbDay === (shift === "Weekend" ? "Sat" : "Mon");
                    const isBooked = cell && cell.s;
                    return React.createElement(
                      "button",
                      {
                        key: slot,
                        disabled: isBooked,
                        onClick: () => {
                          if (isFree || isEmpty) {
                            setBookForm({
                              s: "",
                              a: "",
                              c: "Quran",
                              l: "",
                              t: "",
                              notes: "",
                            });
                            setBookModal({
                              teacher: teachers[qbTeacher],
                              day: qbDay,
                              slot: slot,
                            });
                            setQuickBook(null);
                          }
                        },
                        style: {
                          padding: "8px 6px",
                          borderRadius: 6,
                          border: isFree
                            ? "2px solid " + c.success
                            : isEmpty
                              ? "2px dashed " + c.textMuted
                              : isBooked
                                ? "1px solid " + c.border
                                : "1px solid " + c.border,
                          cursor: isBooked ? "not-allowed" : "pointer",
                          background: isFree
                            ? c.successBg
                            : isEmpty
                              ? "transparent"
                              : isBooked
                                ? c.accentBg
                                : c.bgDeep,
                          opacity: isBooked ? 0.5 : 1,
                          textAlign: "center",
                        },
                      },
                      React.createElement(
                        "div",
                        {
                          style: {
                            fontSize: 11,
                            fontWeight: 600,
                            color: isFree
                              ? c.success
                              : isEmpty
                                ? c.textMuted
                                : isBooked
                                  ? c.text
                                  : c.textSec,
                          },
                        },
                        slot,
                      ),
                      React.createElement(
                        "div",
                        {
                          style: {
                            fontSize: 9,
                            color: isFree
                              ? c.success
                              : isBooked
                                ? c.accent
                                : c.textMuted,
                            marginTop: 2,
                          },
                        },
                        isFree
                          ? "FREE"
                          : isEmpty
                            ? "Empty"
                            : isBooked
                              ? cell.s.length > 8
                                ? cell.s.substring(0, 8) + "…"
                                : cell.s
                              : "—",
                      ),
                    );
                  }),
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 8,
                    marginTop: 10,
                  },
                },
                React.createElement(
                  Btn,
                  {
                    variant: "outline",
                    onClick: () => setQuickBook(null),
                  },
                  "Cancel",
                ),
              ),
            ),
        ),
      ),
    bookModal &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1001,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,.4)",
            backdropFilter: "blur(8px)",
            backdropFilter: "blur(6px)",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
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
              },
            },
            React.createElement(
              "h3",
              {
                style: {
                  color: c.text,
                  fontSize: 16,
                  margin: 0,
                },
              },
              bookModal.editing ? "Edit Booking" : "Book Class Slot",
            ),
            React.createElement(
              "button",
              {
                title: "Close",
                onClick: () => setBookModal(null),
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
                background: bookModal.editing ? c.purpleBg : c.successBg,
                borderRadius: 8,
                padding: "10px 14px",
                marginBottom: 14,
                border:
                  "1px solid " +
                  llqaAlpha((bookModal.editing ? c.purple : c.success), "44"),
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  color: bookModal.editing ? c.purple : c.success,
                  fontSize: 13,
                  fontWeight: 700,
                },
              },
              bookModal.editing
                ? "BOOKED CLASS · EDITING"
                : "FREE SLOT · NEW BOOKING",
            ),
            React.createElement(
              "div",
              {
                style: {
                  color: c.text,
                  fontSize: 11,
                  marginTop: 3,
                },
              },
              "Teacher: ",
              bookModal.teacher.name,
              " (",
              bookModal.teacher.code,
              ")",
            ),
            React.createElement(
              "div",
              {
                style: {
                  color: c.textSec,
                  fontSize: 11,
                  marginTop: 2,
                },
              },
              bookModal.day,
              " · ",
              bookModal.slot,
              " PKT · ",
              shift,
              " Shift",
            ),
          ),
          // v93: the student is chosen from Students (typing a name never linked it: their record said "no classes")
          bookForm._err ? llqaV77Box(bookForm._err, c.danger) : null,
          bookForm.own
            ? llqaV77Box([
                React.createElement("div", { key: "t" }, bookForm.own.name + " is a student in Students" + (bookForm.own.parent ? " (parent " + bookForm.own.parent + ")" : "") + ". Here you change only this class's notes; their details are in Students."),
                React.createElement("div", { key: "b", style: { marginTop: 6 } }, llqaMini("📅 Change classes (day, time or teacher)", () => { const id = bookForm.own.id; setBookModal(null); llqaOpen("reschedule", { studentId: id }); }, { key: "cc", tone: "accent" })),
              ])
            : React.createElement(LLQAStudentPick, {
                f: bookForm, subject: false, teacher: llqaAppTeacher(bookModal.teacher), day: bookModal.day, slot: bookModal.slot,
                onPick: (s) => setBookForm(s ? { ...bookForm, _err: "", sid: s.id, s: s.name, a: s.age || "", l: s.parent || "", c: s.course || "Quran", country: s.country || "USA", state: s.state || "", gender: s.gender || "Any", phone: s.phone || "", family: s.family || "", t: (LLQABooking.pktDayOf(bookModal.day, bookModal.slot, LLQABooking.timezoneFor(s.country, s.state) || s.tz || "").famTime || "").replace(":", "") } : { ...bookForm, _err: "", sid: "" }),
                onNew: bookModal.editing ? null : () => { const w = { teacher: bookModal.teacher.name, day: bookModal.day, slot: bookModal.slot, pf: { name: llqaClean(bookForm.s), parent: llqaClean(bookForm.l), age: bookForm.a || "", phone: bookForm.phone || "", ...(bookForm.state ? { country: bookForm.country || "USA", state: bookForm.state } : {}) } }; setBookModal(null); llqaOpen("addStudent", { want: w }); },
              }),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "2fr 1fr",
                gap: "0 14px",
              },
            },
            React.createElement(Inp, {
              label: "Student Name *",
              disabled: !!(bookForm.own || bookForm.sid),
              value: bookForm.s || "",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  s: v,
                }),
              placeholder: "Enter student name",
            }),
            React.createElement(Inp, {
              label: "Age",
              disabled: !!(bookForm.own || bookForm.sid),
              value: bookForm.a || "",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  a: v,
                }),
              type: "number",
              placeholder: "Age",
            }),
          ),
          React.createElement(Inp, {
            label: "Parent / Lead",
            disabled: !!(bookForm.own || bookForm.sid),
            value: bookForm.l || "",
            onChange: (v) =>
              setBookForm({
                ...bookForm,
                l: v,
              }),
            placeholder: "e.g. Ibrahim Ghaleb C/O...",
          }),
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
              label: "Course *",
              disabled: !!(bookForm.own || bookForm.sid),
              value: bookForm.c || "",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  c: v,
                }),
              placeholder: "e.g. Quran, EN-Quaida",
            }),
            React.createElement(Inp, {
              label: "Family's time (Pakistan time auto-shown)",
              disabled: !!(bookForm.own || bookForm.sid),
              value: bookForm.t || "",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  t: v,
                }),
              placeholder: "e.g. 0500 PM USA",
            }),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "1fr 1.5fr",
                gap: "0 14px",
              },
            },
            bookForm.own || bookForm.sid ? null : React.createElement(Inp, {
              label: "Country",
              value: bookForm.country || "USA",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  country: v,
                  state: "",
                }),
              options: ["USA", "Canada", "UK", "UAE", "Australia", "Other"],
            }),
            bookForm.own || bookForm.sid ? null : bookForm.country === "Other"
              ? React.createElement(Inp, {
                  label: "State / Region",
                  value: bookForm.state || "",
                  onChange: (v) =>
                    setBookForm({
                      ...bookForm,
                      state: v,
                    }),
                  placeholder: "Enter state / region",
                })
              : React.createElement(Inp, {
                  label: "State / Province (auto-detects USA timezone)",
                  value: bookForm.state || "",
                  onChange: (v) =>
                    setBookForm({
                      ...bookForm,
                      state: v,
                    }),
                  options: [
                    "",
                    ...(COUNTRY_STATES[bookForm.country || "USA"] || []),
                  ],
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
            bookForm.own || bookForm.sid ? null : React.createElement(Inp, {
              label: "Student Gender",
              value: bookForm.gender || "Any",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  gender: v,
                }),
              options: ["Any", "Male", "Female"],
            }),
            React.createElement(Inp, {
              label: "Phone / WhatsApp (optional)",
              disabled: !!(bookForm.own || bookForm.sid),
              value: bookForm.phone || "",
              onChange: (v) =>
                setBookForm({
                  ...bookForm,
                  phone: v,
                }),
              placeholder: "+1 ...",
            }),
          ),
          React.createElement(Inp, {
            label: "Special Notes / Flags (comma separated)",
            value: bookForm.notes || "",
            onChange: (v) =>
              setBookForm({
                ...bookForm,
                notes: v,
              }),
            placeholder: "e.g. ADHD, Female Only Teacher, Don't Change Teacher",
          }),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                marginTop: 12,
                flexWrap: "wrap",
              },
            },
            // v93: only for a slot that isn't free already (No Class, or a booking being edited)
            !bookModal.editing && ((bookModal.teacher.schedule || {})[bookModal.day] || {})[bookModal.slot] !== "N" ? React.createElement("span", null) : React.createElement(
              Btn,
              {
                variant: "outline",
                icon: CheckCircle,
                onClick: () => {
                  if (bookModal) {
                    markCellAsFree(
                      bookModal.teacher,
                      bookModal.day,
                      bookModal.slot,
                    );
                    setBookModal(null);
                  }
                },
              },
              "Mark as Free",
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  gap: 8,
                },
              },
              React.createElement(
                Btn,
                {
                  variant: "outline",
                  onClick: () => setBookModal(null),
                },
                "Cancel",
              ),
              React.createElement(
                Btn,
                {
                  onClick: saveBooking,
                  icon: Check,
                },
                bookModal.editing ? "Update Booking" : "Book Class",
              ),
            ),
          ),
        ),
      ),
    // v64.5: the "Log Today's Class" form (the button existed, the form never showed)
    logProgressModal &&
      React.createElement(LLQALogClassModal, { info: logProgressModal, onClose: () => setLogProgressModal(null) }), // v73
    cellModal &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1000,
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
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 24,
              width: 480,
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
              },
            },
            React.createElement(
              "h3",
              {
                style: {
                  color: c.text,
                  fontSize: 16,
                  margin: 0,
                },
              },
              "Class Details",
            ),
            React.createElement(
              "button",
              {
                title: "Close",
                onClick: () => setCellModal(null),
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
                background: c.bgDeep,
                borderRadius: 8,
                padding: 14,
                marginBottom: 12,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 8,
                },
              },
              React.createElement(
                "span",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                  },
                },
                "Teacher",
              ),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.text,
                    fontSize: 12,
                    fontWeight: 600,
                  },
                },
                cellModal.teacher.name,
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 8,
                },
              },
              React.createElement(
                "span",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                  },
                },
                "Day / Time (PKT)",
              ),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.accent,
                    fontSize: 12,
                    fontWeight: 600,
                  },
                },
                cellModal.day,
                " \xB7 ",
                cellModal.slot,
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                },
              },
              React.createElement(
                "span",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                  },
                },
                "USA Time",
              ),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.text,
                    fontSize: 12,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  },
                },
                llqaCellTime(cellModal.cell.t), // v66
                (() => {
                  const _state =
                    cellModal.cell.state ||
                    (cellModal.cell.s === "Self"
                      ? cellModal.cell.l
                      : (
                          initStudents.find(
                            (x) =>
                              x.name &&
                              cellModal.cell.s &&
                              x.name.toLowerCase() ===
                                String(cellModal.cell.s).toLowerCase(),
                          ) || {}
                        ).state || cellModal.cell.l);
                  const _pk = toPakTime(cellModal.cell.t, _state);
                  return _pk
                    ? React.createElement(
                        "span",
                        {
                          style: {
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            background: c.warnBg || "rgba(245,158,11,0.12)",
                            color: c.warn,
                            padding: "3px 9px",
                            borderRadius: 12,
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: 0.2,
                            border: "1px solid " + (llqaAlpha(c.warn, "33")),
                          },
                        },
                        "\uD83C\uDDF5\uD83C\uDDF0",
                        React.createElement(
                          "span",
                          {
                            style: {
                              opacity: 0.75,
                              fontWeight: 500,
                              fontSize: 9,
                            },
                          },
                          "PK",
                        ),
                        _pk,
                      )
                    : null;
                })(),
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                marginBottom: 12,
              },
            },
            [
              cellModal.cell.s !== "Self"
                ? ["Parent / Lead", cellModal.cell.l]
                : null,
              [
                "Student",
                cellModal.cell.s +
                  (cellModal.cell.a ? " (" + cellModal.cell.a + "y)" : ""),
              ],
              ["Course", cellModal.cell.c + (cellModal.cell.sub ? " · " + cellModal.cell.sub : "")],
              cellModal.cell.family
                ? ["Family Group", cellModal.cell.family]
                : null,
              cellModal.cell.s === "Self"
                ? ["Parent / Lead", cellModal.cell.l]
                : null,
              ["USA Time", llqaCellTime(cellModal.cell.t) || "Not set"],
              [
                "Pakistan Time",
                (() => {
                  const _state =
                    cellModal.cell.state ||
                    (cellModal.cell.s === "Self"
                      ? cellModal.cell.l
                      : (
                          initStudents.find(
                            (x) =>
                              x.name &&
                              cellModal.cell.s &&
                              x.name.toLowerCase() ===
                                String(cellModal.cell.s).toLowerCase(),
                          ) || {}
                        ).state || cellModal.cell.l);
                  const _pk = toPakTime(cellModal.cell.t, _state);
                  return _pk
                    ? React.createElement(
                        "span",
                        {
                          style: {
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            color: c.warn,
                            fontWeight: 700,
                          },
                        },
                        React.createElement(
                          "span",
                          {
                            style: {
                              fontSize: 13,
                            },
                          },
                          "\uD83C\uDDF5\uD83C\uDDF0",
                        ),
                        _pk,
                      )
                    : "\u2014";
                })(),
              ],
              ["Shift", shift],
              ["Code", cellModal.teacher.code],
              cellModal.cell.country
                ? ["Country", cellModal.cell.country]
                : null,
              cellModal.cell.state
                ? ["State / Province", cellModal.cell.state]
                : null,
              cellModal.cell.gender && cellModal.cell.gender !== "Any"
                ? ["Gender Pref", cellModal.cell.gender]
                : null,
              cellModal.cell.phone ? ["Phone", cellModal.cell.phone] : null,
            ]
              .filter(Boolean)
              .map(([l, v]) =>
                React.createElement(
                  "div",
                  {
                    key: l,
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "8px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                        textTransform: "uppercase",
                        marginBottom: 3,
                      },
                    },
                    l,
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.text,
                        fontSize: 11,
                        fontWeight: 500,
                      },
                    },
                    v || "—",
                  ),
                ),
              ),
          ),
          cellModal.cell.f &&
            cellModal.cell.f.length > 0 &&
            React.createElement(
              "div",
              {
                style: {
                  marginBottom: 12,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                    marginBottom: 5,
                  },
                },
                "Special Notes",
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 6,
                    flexWrap: "wrap",
                  },
                },
                cellModal.cell.f.map((fl, i) =>
                  React.createElement(Badge, {
                    key: i,
                    text: fl,
                    color:
                      fl.includes("Don't") || fl.includes("ADHD")
                        ? "danger"
                        : fl.includes("Female")
                          ? "purple"
                          : fl.includes("Ramadan") || fl.includes("Leave")
                            ? "warn"
                            : fl.includes("Camera") || fl.includes("15-min")
                              ? "cyan"
                              : "accent",
                  }),
                ),
              ),
            ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                flexWrap: "wrap",
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                },
              },
              (office ? React.createElement(
                Btn,
                {
                  variant: "outline",
                  icon: Package,
                  onClick: () => copyCell(cellModal.cell),
                },
                "Copy",
              ) : null),
              React.createElement(
                Btn,
                {
                  variant: "outline",
                  icon: CheckCircle,
                  onClick: () => {
                    // v64.5: the student by id when the booking has one
                    const stu =
                      cellModal.cell.sid != null && cellModal.cell.sid !== ""
                        ? (students || []).find((s) => String(s.id) === String(cellModal.cell.sid))
                        : (students || []).find(
                            (s) =>
                              (s.name || "").toLowerCase().trim() ===
                              (cellModal.cell.s || "").toLowerCase().trim(),
                          );
                    setProgressForm({
                      attended: "present",
                      lesson: (stu && stu.lastLesson) || "",
                      pages: "",
                      // v64.5: start from the student's last values, like Log Progress
                      behavior: (stu && stu.lB) || "Good",
                      performance: (stu && stu.lP) || "Satisfactory",
                      homework: (stu && stu.lH) || "Not Assigned",
                      recitation: (stu && stu.lR) || "N/A",
                      tajweed: (stu && stu.lT) || "N/A",
                      notes: "",
                    });
                    setLogProgressModal({
                      cell: cellModal.cell,
                      teacherName: cellModal.teacher.name,
                      // v73: the teacher's id in the app (the Timetable's rows keep it as _appId / _overlayAppId)
                      teacherId: cellModal.teacher._appId || cellModal.teacher._overlayAppId || cellModal.teacher.id || "",
                      studentId: stu ? stu.id : null,
                      studentName: cellModal.cell.s || "",
                      day: cellModal.day,
                      slot: cellModal.slot,
                      // v73: the day this class last took place (it logged "today" even for Monday's class on a Wednesday)
                      date: llqaLastClassDate(cellModal.teacher._appId || cellModal.teacher._overlayAppId || cellModal.teacher.id, cellModal.day, cellModal.slot, null, cellModal.teacher.name),
                      source: "timetable",
                    });
                    setCellModal(null);
                  },
                  style: {
                    padding: "8px 14px",
                    background: c.cyanFill,
                    border: "none",
                    borderRadius: 6,
                    color: c.cyanText,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                  },
                },
                "\u270D Log Class", // v73: the day it last took place
              ),
              // v65: move this student's classes / message the family
              llqaCanManage() && cellModal.cell.sid != null && cellModal.cell.sid !== "" &&
                React.createElement(Btn, { variant: "outline", onClick: () => { const id = cellModal.cell.sid; setCellModal(null); llqaOpen("reschedule", { studentId: id }); } }, "📅 Change classes"),
              llqaCanManage() && cellModal.cell.sid != null && cellModal.cell.sid !== "" &&
                React.createElement(Btn, { variant: "outline", onClick: () => { const id = cellModal.cell.sid; setCellModal(null); llqaOpen("message", { studentId: id }); } }, "💬 Message"),
              React.createElement(LLQAExtraBtn, { t: cellModal.teacher, day: cellModal.day, slot: cellModal.slot, cell: cellModal.cell, onDone: () => setCellModal(null) }), // v76: Mark as Extra / Regular
              (office ? React.createElement(
                Btn,
                {
                  variant: "danger",
                  icon: X,
                  onClick: () => {
                    if (confirm("Remove this booking and mark slot as Free?")) {
                      markCellAsFree(
                        cellModal.teacher,
                        cellModal.day,
                        cellModal.slot,
                      );
                      setCellModal(null);
                    }
                  },
                },
                "Mark as Free",
              ) : null),
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  gap: 8,
                },
              },
              React.createElement(
                Btn,
                {
                  variant: "outline",
                  onClick: () => setCellModal(null),
                },
                "Close",
              ),
              (office ? React.createElement(
                Btn,
                {
                  icon: Edit2,
                  onClick: () => {
                    setBookForm({
                      s: cellModal.cell.s || "",
                      a: cellModal.cell.a || "",
                      c: cellModal.cell.c || "Quran",
                      l: cellModal.cell.l || "",
                      t: cellModal.cell.t || "",
                      country: cellModal.cell.country || "USA",
                      state: cellModal.cell.state || "",
                      gender: cellModal.cell.gender || "Any",
                      phone: cellModal.cell.phone || "",
                      notes: (cellModal.cell.f || []).join(", "),
                      family: cellModal.cell.family || "",
                      own: llqaCellStudent(cellModal.cell, { teacher: cellModal.teacher.name, day: cellModal.day, slot: cellModal.slot }), // v93: a student of Students
                    });
                    setBookModal({
                      teacher: cellModal.teacher,
                      day: cellModal.day,
                      slot: cellModal.slot,
                      editing: true,
                    });
                    setCellModal(null);
                  },
                },
                "Edit Booking",
              ) : null),
            ),
          ),
        ),
      ),
  );
};
