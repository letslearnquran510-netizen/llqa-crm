const SubjectsMod = ({
  teachers: appTeachers,
  setTeachers: setAppTeachers,
}) => {
  const office = llqaCanManage(); // v93: a teacher looks and logs; booking is the office's
  const teachers = (appTeachers || [])
    // v93: a teacher who left is shown only while classes are still booked with them (to move)
    .filter((t) => (t.department === "Subject" || t.department === "Both") && (LLQABooking.isActive(t) || llqaTeacherBooked(t).length > 0))
    .map((t, i) => {
      const mapped = {
        ...t,
        sno: i + 1,
        subjects: t.subjects || [], // v93: none set is shown as none (it said "every subject", and the student form offered them for none)
        grades: t.grades || "", // v70: a grade range is not set in HR
        rating: llqaPerfLatest(t) || 0, // v78: the CRM's score // v74: HR's rating first (an old copy was saved on the teacher) // v70: HR keeps it as perfRating
        mon: {},
        tue: {},
        wed: {},
        thu: {},
        fri: {},
        sat: {},
        sun: {},
      };
      if (t._ttSchedule) {
        const daysMap = {
          Mon: "mon",
          Tue: "tue",
          Wed: "wed",
          Thu: "thu",
          Fri: "fri",
          Sat: "sat",
          Sun: "sun",
        };
        for (const capDay in daysMap) {
          if (t._ttSchedule[capDay]) {
            const lowerDay = daysMap[capDay];
            mapped[lowerDay] = {};
            for (const timeStr in t._ttSchedule[capDay]) {
              const timeVal = t._ttSchedule[capDay][timeStr];
              if (timeVal && timeVal !== "F") {
                const idx = SUBJ_SLOTS.indexOf(timeStr);
                if (idx !== -1) {
                  mapped[lowerDay][idx + 4] = timeVal;
                }
              }
            }
          }
        }
      }
      return mapped;
    });

  const CAP = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
  const hmOf = (slotIdx) => SUBJ_SLOTS[parseInt(slotIdx) - 4];
  // v93: what a slot is by the Timetable's own rules (free, booked, offshift, noclass, inactive)
  const infoOf = (t, day, slotIdx) => LLQABooking.slotInfo(t, CAP[day], hmOf(slotIdx));
  // v93: one slot is written, on the newest Timetable (the whole week used to be written back from this screen)
  const putCell = (t, day, slotIdx, v) => llqaPutSlots(t.id, [[CAP[day], hmOf(slotIdx), v]]); // v98: the Timetable's own
  const stillThere = (t, day, slotIdx, seen) => llqaSlotStill(t.id, CAP[day], hmOf(slotIdx), seen); // v98
  // v98: a name-only class at the same real time as one in the row of another day
  const infoFor = (t, day, slotIdx, cell) => {
    const tz = LLQABooking.cellTz(cell);
    return LLQABooking.slotInfo(t, CAP[day], hmOf(slotIdx), null, tz ? LLQABooking.pktDayOf(CAP[day], hmOf(slotIdx), tz).pktDay : "");
  };
  const [tab, setTab] = useState("directory");
  const [teacherIdx, setTeacherIdx] = useState(0);
  const [selDay, setSelDay] = useState("mon");
  const [search, setSearch] = useState("");
  const [fSubj, setFSubj] = useState("all");
  const [fGrade, setFGrade] = useState("all");
  const [fLoc, setFLoc] = useState("all");
  const [onlyFree, setOnlyFree] = useState(false);
  const [cellModal, setCellModal] = useState(null);
  const [modal, setModal] = useState(null);
  const [f, setF] = useState({});
  const [cmp1, setCmp1] = useState(0);
  const [cmp2, setCmp2] = useState(1);
  const [subjShift, setSubjShift] = useState("weekday");
  const days =
    subjShift === "weekend"
      ? [
          ["sat", "Sat"],
          ["sun", "Sun"],
        ]
      : [
          ["mon", "Mon"],
          ["tue", "Tue"],
          ["wed", "Wed"],
          ["thu", "Thu"],
          ["fri", "Fri"],
        ];
  const filtered = useMemo(() => {
    let d = teachers;
    if (search)
      d = d.filter(
        (t) =>
          llqaTxt(t.name).toLowerCase().includes(search.toLowerCase()) ||
          llqaTxt(t.code).includes(search) ||
          t.subjects.some((s) =>
            s.toLowerCase().includes(search.toLowerCase()),
          ),
      );
    if (fSubj !== "all") d = d.filter((t) => t.subjects.includes(fSubj));
    if (fGrade !== "all") {
      d = d.filter((t) => {
        if (!t.grades) return true; // v70: no range set = not limited (this crashed the page)
        const [gFrom, gTo] = String(t.grades).split("-");
        return (
          ALL_GRADES.indexOf(fGrade) >= ALL_GRADES.indexOf(gFrom) &&
          ALL_GRADES.indexOf(fGrade) <= ALL_GRADES.indexOf(gTo)
        );
      });
    }
    if (fLoc !== "all") d = d.filter((t) => t.location === fLoc);
    return d;
  }, [teachers, search, fSubj, fGrade, fLoc]);
  const stats = useMemo(() => {
    let totalB = 0,
      totalF = 0,
      subjCount = {},
      gradeCount = {},
      stateCount = {};
    teachers.forEach((t) => {
      ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].forEach((d) => {
        for (let i = 4; i < 52; i++) {
          const cell = t[d] ? t[d][i] : null;
          if (cell && typeof cell === "object") {
            totalB++;
            const sk = cell.sub || cell.c || "No subject", gk = cell.gr || cell.grade || "not set", stk = cell.st || cell.state || "Not set"; // v70: classes booked in Sales keep state / course, not st / gr
            subjCount[sk] = (subjCount[sk] || 0) + 1;
            gradeCount[gk] = (gradeCount[gk] || 0) + 1;
            stateCount[stk] = (stateCount[stk] || 0) + 1;
          }
        }
      });
    });
    const totalPossible = teachers.reduce((a, t) => a + llqaSubjCap(t).avail, 0); // v74
    totalF = teachers.reduce((a, t) => a + llqaSubjCap(t).free, 0);
    return {
      booked: totalB,
      free: totalF,
      util: Math.round((totalB / (totalPossible || 1)) * 100),
      subjCount: Object.entries(subjCount).sort((a, b) => b[1] - a[1]),
      gradeCount: Object.entries(gradeCount).sort(
        (a, b) => ALL_GRADES.indexOf(a[0]) - ALL_GRADES.indexOf(b[0]),
      ),
      stateCount: Object.entries(stateCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
    };
  }, [teachers]);
  const teacherLoad = (t) => llqaSubjCap(t); // v74: the teacher's office hours on working days (was 24 hours × 7 days)
  const freeSlotsForSubject = (subj, day = "mon") => llqaSubjFree(teachers, subj, day); // v74: office hours, least busy first, family times
  const curT = teachers[teacherIdx] || teachers[0];
  // v93: the hours this teacher works on these days (and any hour that still holds a class)
  const curCols = new Set(!curT ? [] : SUBJ_SLOTS.map((_, i) => i).filter((i) => days.some(([d]) => infoOf(curT, d, i + 4).state !== "offshift" || (curT[d] && curT[d][i + 4] && typeof curT[d][i + 4] === "object"))));
  const [clipboard, setClipboard] = useState(null);
  const copyCell = (cell) => {
    setClipboard({
      ...cell,
    });
    setCellModal(null);
  };
  const cancelClipboard = () => setClipboard(null);
  // v93: a student's class is booked for the student (their record, attendance and fees follow), the same as on the
  // Timetable; a name-only entry is copied to a free slot only
  const pasteCell = (teacher, day, slotIdx) => {
    if (!clipboard) return;
    const stu = llqaCellStudent(clipboard);
    const err = stu
      ? llqaPasteClass(stu, clipboard, { name: teacher.name, _appId: teacher.id }, CAP[day], hmOf(slotIdx), (teacher[day] || {})[slotIdx])
      : (() => {
          const { sid, day: d0, ...copy } = clipboard;
          const info = infoFor(teacher, day, slotIdx, copy);
          if (info.state !== "free") return "That slot is " + LLQABooking.reasonText(info) + ".";
          putCell(teacher, day, slotIdx, copy);
          return "";
        })();
    if (err) alert(err);
  };
  const markFree = (teacher, day, slotIdx) => {
    const cell = (teacher[day] || {})[slotIdx];
    const moved = stillThere(teacher, day, slotIdx, cell);
    if (moved) return alert(moved); // v98
    putCell(teacher, day, slotIdx, "F");
    llqaClassFreed(cell, teacher.name, CAP[day], hmOf(slotIdx)); // v93: that class leaves the student's record too
    setCellModal(null);
  };
  const editBooking = () => {
    const { teacher, day, slotIdx, cell } = cellModal;
    const d = llqaCellDetails(cell);
    setF({
      teacherId: teacher.id,
      day,
      slotIdx,
      editing: true,
      own: d.stu, // v93: a student of Students: their details are in Students; here only this class's subject and grade
      seen: cell, // v98
      s: cell.s || "",
      a: cell.a || "",
      p: d.parent,
      sub: cell.sub || "",
      gr: d.grade,
      st: cell.st || cell.state || "",
      t: cell.t || "",
      country: cell.country || "USA",
      gender: cell.gender || "Any",
      phone: cell.phone || "",
      family: cell.family || "",
      dor: d.dor || todayPK(),
    });
    setCellModal(null);
    setModal({
      type: "assign",
    });
  };
  const cellD = cellModal && cellModal.cell ? llqaCellDetails(cellModal.cell) : null; // v93: the student's own record
  const openCell = (teacher, day, slotIdx, cell) =>
    setCellModal({
      teacher,
      day,
      slotIdx,
      cell,
    });
  const openAssign = (teacher, day, slotIdx, pick) => {
    setF({
      teacherId: teacher.id,
      day,
      slotIdx,
      pick: !!pick, // v93: the button at the top asks for the teacher, the day and the time
      s: "",
      a: "",
      p: "",
      sub: "",
      gr: "",
      st: "",
      t: "",
      dor: todayPK(),
    });
    setModal({
      type: "assign",
    });
  };
  const saveAssign = () => {
    const t = teachers.find((x) => x.id === f.teacherId);
    const say = (m, at) => setF({ ...f, _err: llqaBad(m, at) });
    if (!t || !f.day || !hmOf(f.slotIdx)) return say("Choose the teacher, the day and the time.", ["Teacher", "Day", "Free time"]);
    const cell = (t[f.day] || {})[f.slotIdx];
    const moved = f.editing ? stillThere(t, f.day, f.slotIdx, f.seen) : ""; // v98: another class was put there meanwhile
    if (moved) return say(moved);
    const done = () => {
      setModal(null);
      setCellModal(null);
    };
    // v100: the subject the teacher does not teach is said (a new class, or another subject for one that is there)
    const full = teachers.find((x) => x.id === f.teacherId), odd = f.sub && f.sub !== (f.editing && cell && cell.sub) ? llqaTeacherMisfit(full, "Subject", f.sub) : "";
    if (odd) return say(full.name + " " + odd + ".", ["Subject"]);
    // v74: a student from Students is booked by the Timetable rules, so the class is theirs
    if (f.sid) {
      const err = llqaBookFor(f.sid, t.id, CAP[f.day], hmOf(f.slotIdx), { gr: f.gr, sub: f.sub, replace: f.editing, seen: f.seen });
      return err ? say(err) : done();
    }
    const need = [[f.s, "Student Name"], [f.sub, "Subject"]].filter(([v]) => !llqaClean(v)).map((x) => x[1]);
    if (need.length) return say("Fill in: " + need.join(", ") + ".");
    const badTime = f.own ? "" : llqaFamTimeBad(f.t, cell && cell.t); // v100
    if (badTime) return say(badTime);
    if (f.editing && f.own) {
      putCell(t, f.day, f.slotIdx, { ...cell, sub: f.sub, gr: f.gr || "" });
      const too = llqaSubToo(f.own, f.sub); // v100
      if (too.specificSubject) {
        llqaStuPatch(f.own, too);
        llqaToast({ kind: "info", ttl: 7000, text: "✓ " + f.sub + " is now one of " + f.own.name + "'s subjects." });
      }
      return done();
    }
    if (!f.editing) {
      const info = infoFor(t, f.day, f.slotIdx, { s: f.s, country: f.country || "USA", state: llqaClean(f.st) });
      if (info.state !== "free") return say("That slot is " + LLQABooking.reasonText(info) + ".");
    }
    putCell(t, f.day, f.slotIdx, {
      ...(f.editing && cell && typeof cell === "object" ? cell : {}),
      s: llqaClean(f.s),
      a: parseInt(f.a) || 0,
      p: llqaClean(f.p),
      l: llqaClean(f.p),
      c: "Subject",
      sub: f.sub,
      gr: f.gr || "",
      st: llqaClean(f.st),
      state: llqaClean(f.st),
      t: f.t || "",
      country: f.country || "USA",
      gender: f.gender || "Any",
      phone: f.phone || "",
      family: f.family || "",
      dor: f.dor || "",
      f: (cell && cell.f) || [],
    });
    done();
  };
  const rColor = (sub) =>
    sub === "Math"
      ? c.accent
      : sub === "English"
        ? c.purple
        : sub === "Biology"
          ? c.success
          : sub === "Chemistry"
            ? c.warn
            : sub === "Physics"
              ? c.cyan
              : sub === "Coding"
                ? c.danger
                : c.textSec;
  return React.createElement(
    "div",
    null,
    clipboard &&
      React.createElement(
        "div",
        {
          style: {
            background: c.warnBg,
            border: "2px dashed " + c.warn,
            borderRadius: 8,
            padding: "10px 14px",
            marginBottom: 12,
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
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
              "Click any free cell to paste here. You can also drag from a booked cell to copy.",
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
        " subject teachers \xB7 ",
        stats.booked,
        " booked classes \xB7 ",
        stats.free,
        " free slots \xB7 ",
        subjShift === "weekend" ? "Sat-Sun schedule" : "Mon-Fri schedule",
      ),
      (office ? React.createElement(
        Btn,
        {
          icon: Plus,
          disabled: !teachers.length, // v70: nothing to assign to yet (the button threw an error)
          onClick: () => teachers.length && openAssign(tab === "individual" && curT ? curT : teachers[0], "", "", true), // v93
        },
        "Assign Class",
      ) : null),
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
        label: (subjShift === "weekend" ? "Weekend" : "Weekday") + " Teachers",
        value: teachers.length,
        sub: teachers.length ? teachers.filter((t) => t.location === "WFH").length + " WFH \xB7 " + teachers.filter((t) => t.location !== "WFH").length + " IBA" : "none yet", // v70: was a fixed "7 WFH \xB7 1 IBA"
        color: c.accent,
      }),
      React.createElement(SC, {
        icon: BookOpen,
        label: "Booked Classes",
        value: stats.booked,
        color: c.success,
      }),
      React.createElement(SC, {
        icon: Clock,
        label: "Free Slots",
        value: stats.free,
        sub: "Available",
        color: c.warn,
      }),
      React.createElement(SC, {
        icon: TrendingUp,
        label: "Utilization",
        value: stats.util + "%",
        color: c.purple,
      }),
      React.createElement(SC, {
        icon: GraduationCap,
        label: "Subjects",
        value: ALL_SUBJECTS.length,
        sub: "Grades I-X",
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
          flexWrap: "wrap", // v97: on a phone the last tab was outside the page
        },
      },
      [
        ["weekday", "Weekday (Mon-Fri)"],
        ["weekend", "Weekend (Sat-Sun)"],
      ].map(([k, l]) =>
        React.createElement(
          "button",
          {
            key: k,
            onClick: () => setSubjShift(k),
            style: {
              padding: "8px 18px",
              borderRadius: 6,
              border:
                subjShift === k
                  ? "1px solid transparent"
                  : "1px solid " + c.border,
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 500,
              background: subjShift === k ? c.accentFill : "transparent",
              color: subjShift === k ? c.accentText : c.textSec,
              display: "flex",
              alignItems: "center",
              gap: 6,
            },
          },
          l,
          React.createElement(
            "span",
            {
              style: {
                fontSize: 9,
                fontWeight: 600, // v68: readable (was faded to 0.7)
              },
            },
            k === "weekday" ? "Mon–Fri" : "Sat–Sun", // v74: each teacher's own hours apply
          ),
        ),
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
          marginBottom: 14,
          width: "fit-content",
          flexWrap: "wrap",
        },
      },
      [
        ["directory", "Directory"],
        ["individual", "Individual"],
        ["overview", "Overview"],
        ["finder", "Free Slot Finder"],
        ["compare", "Compare"],
        ["analytics", "Analytics"],
      ].map(([k, l]) =>
        React.createElement(
          "button",
          {
            key: k,
            onClick: () => setTab(k),
            style: {
              padding: "7px 14px",
              borderRadius: 6,
              border:
                tab === k ? "1px solid transparent" : "1px solid " + c.border,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 500,
              background: tab === k ? c.accentFill : "transparent",
              color: tab === k ? c.accentText : c.textSec,
            },
          },
          l,
        ),
      ),
    ),
    tab === "directory" &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 8,
              marginBottom: 12,
              flexWrap: "wrap",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                position: "relative",
                flex: 1,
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
              placeholder: "Search name, code, subject...",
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
          React.createElement(
            NativeSelectWrapper,
            {
              value: fSubj,
              onChange: (e) => setFSubj(e.target.value),
              style: {
                padding: "8px 10px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 7,
                color: c.text,
                fontSize: 11,
              },
            },
            React.createElement(
              "option",
              {
                value: "all",
              },
              "All Subjects",
            ),
            ALL_SUBJECTS.map((s) =>
              React.createElement(
                "option",
                {
                  key: s,
                  value: s,
                },
                s,
              ),
            ),
          ),
          React.createElement(
            NativeSelectWrapper,
            {
              value: fGrade,
              onChange: (e) => setFGrade(e.target.value),
              style: {
                padding: "8px 10px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 7,
                color: c.text,
                fontSize: 11,
              },
            },
            React.createElement(
              "option",
              {
                value: "all",
              },
              "All Grades",
            ),
            ALL_GRADES.map((g) =>
              React.createElement(
                "option",
                {
                  key: g,
                  value: g,
                },
                "Grade ",
                g,
              ),
            ),
          ),
          React.createElement(
            NativeSelectWrapper,
            {
              value: fLoc,
              onChange: (e) => setFLoc(e.target.value),
              style: {
                padding: "8px 10px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 7,
                color: c.text,
                fontSize: 11,
              },
            },
            React.createElement(
              "option",
              {
                value: "all",
              },
              "All Locations",
            ),
            React.createElement(
              "option",
              {
                value: "WFH",
              },
              "WFH",
            ),
            React.createElement(
              "option",
              {
                value: "IBA",
              },
              "IBA",
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill,minmax(320px,1fr))",
              gap: 10,
            },
          },
          !filtered.length && llqaEmptyState({ icon: "book-open", title: "No subject teachers to show", text: "Add a teacher with the Subject department in HR \u2192 Teachers, or clear the filters above.", style: { gridColumn: "1 / -1" } }), // v70
          filtered.map((t) => {
            const l = teacherLoad(t);
            return React.createElement(
              "div",
              {
                key: t.id,
                style: {
                  background: c.bgCard,
                  backdropFilter: "blur(16px)",
                  boxShadow: c.shadow3d,
                  border: "1px solid " + c.border,
                  borderRadius: 10,
                  padding: 14,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: 8,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 10,
                      alignItems: "center",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        width: 36,
                        height: 36,
                        borderRadius: 8,
                        background:
                          "linear-gradient(135deg," +
                          c.purpleFill +
                          "," +
                          c.cyanFill +
                          ")",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        fontWeight: 700,
                        color: c.purpleText,
                      },
                    },
                    llqaTxt(t.name).replace("Ms. ", "")[0],
                  ),
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.text,
                          fontSize: 12,
                          fontWeight: 700,
                        },
                      },
                      t.name,
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 10,
                        },
                      },
                      "Code ",
                      t.code,
                      " \xB7 ",
                      t.location,
                    ),
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      textAlign: "right",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.warn,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    t.rating || "\u2014", // v70: no rating yet
                    t.rating ? "\u2605" : "",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Rating",
                  ),
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 4,
                    flexWrap: "wrap",
                    marginBottom: 8,
                  },
                },
                t.subjects.length ? null : React.createElement("span", { key: "none", style: { fontSize: 10, color: c.danger, fontWeight: 600 } }, "No subjects set — choose them in HR → Teachers"), // v93
                t.subjects.map((s) =>
                  React.createElement(
                    "span",
                    {
                      key: s,
                      style: {
                        fontSize: 9,
                        padding: "2px 6px",
                        borderRadius: 3,
                        background: llqaAlpha(rColor(s), "20"),
                        color: rColor(s),
                        fontWeight: 600,
                      },
                    },
                    s,
                  ),
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 10,
                    color: c.textSec,
                    marginBottom: 6,
                  },
                },
                "Grades: ",
                React.createElement(
                  "span",
                  {
                    style: {
                      color: c.accent,
                      fontWeight: 600,
                    },
                  },
                  t.grades || "Any", // v70
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 8,
                  },
                },
                React.createElement(PBar, {
                  value: l.util,
                  color:
                    l.util >= 90
                      ? c.danger
                      : l.util >= 70
                        ? c.warn
                        : l.util >= 30
                          ? c.accent
                          : c.success,
                }),
                React.createElement(
                  "span",
                  {
                    style: {
                      fontSize: 10,
                      color: c.textSec,
                      whiteSpace: "nowrap",
                    },
                  },
                  l.booked,
                  "/",
                  l.booked + l.free,
                  " (",
                  l.util,
                  "%)",
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 6,
                  },
                },
                React.createElement(
                  "button",
                  {
                    onClick: () => {
                      setTeacherIdx(teachers.findIndex((x) => x.id === t.id));
                      setTab("individual");
                    },
                    style: {
                      flex: 1,
                      background: c.accentFill,
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 5,
                      cursor: "pointer",
                      padding: "5px 8px",
                      color: c.accentText,
                      fontSize: 10,
                      fontWeight: 600,
                    },
                  },
                  "View Schedule",
                ),
                React.createElement(
                  "button",
                  {
                    onClick: () => {
                      if (t.phone)
                        window.location.href =
                          "tel:" + llqaTxt(t.phone).replace(/[^0-9+]/g, "");
                      else
                        alert("Phone number not available for this teacher.");
                    },
                    style: {
                      background: c.bgDeep,
                      border: "1px solid " + c.border,
                      borderRadius: 5,
                      cursor: "pointer",
                      padding: "5px 8px",
                      color: c.textSec,
                      fontSize: 10,
                    },
                  },
                  "Phone",
                ),
              ),
            );
          }),
        ),
      ),
    tab === "individual" && !teachers.length && llqaEmptyState({ key: "subj-none", icon: "book-open", title: teachers.length ? "Individual needs two subject teachers" : "No subject teachers yet", text: "Add a teacher in HR \u2192 Teachers with the Subject (or Both) department. Their classes and free times show here." }), // v70
    tab === "individual" && teachers.length > 0 &&
      React.createElement(
        React.Fragment,
        null,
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
          React.createElement(
            NativeSelectWrapper,
            {
              value: teacherIdx,
              onChange: (e) => setTeacherIdx(parseInt(e.target.value)),
              style: {
                padding: "8px 12px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 7,
                color: c.text,
                fontSize: 12,
                minWidth: 300,
                flex: 1,
              },
            },
            teachers.map((t, i) =>
              React.createElement(
                "option",
                {
                  key: i,
                  value: i,
                },
                "#",
                t.sno,
                " ",
                t.name,
                " (",
                t.code,
                ") - ",
                t.subjects.join(", "),
              ),
            ),
          ),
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
        ),
        curT &&
          React.createElement(
            React.Fragment,
            null,
            React.createElement(
              "div",
              {
                style: {
                  background: c.bgCard,
                  backdropFilter: "blur(16px)",
                  boxShadow: c.shadow3d,
                  border: "1px solid " + c.border,
                  borderRadius: 10,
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
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                  },
                },
                React.createElement(
                  "div",
                  null,
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.text,
                        fontSize: 15,
                        fontWeight: 700,
                      },
                    },
                    curT.name,
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 11,
                        marginTop: 3,
                      },
                    },
                    "Code ",
                    curT.code,
                    " \xB7 ",
                    curT.location,
                    curT.grades ? " \xB7 Grades " + curT.grades : "", // v93
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        gap: 4,
                        flexWrap: "wrap",
                        marginTop: 6,
                      },
                    },
                    curT.subjects.map((s) =>
                      React.createElement(
                        "span",
                        {
                          key: s,
                          style: {
                            fontSize: 9,
                            padding: "2px 7px",
                            borderRadius: 3,
                            background: llqaAlpha(rColor(s), "20"),
                            color: rColor(s),
                            fontWeight: 600,
                          },
                        },
                        s,
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 12,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        textAlign: "center",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.success,
                          fontSize: 16,
                          fontWeight: 700,
                        },
                      },
                      teacherLoad(curT).booked,
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 9,
                        },
                      },
                      "Booked",
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        textAlign: "center",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.warn,
                          fontSize: 16,
                          fontWeight: 700,
                        },
                      },
                      teacherLoad(curT).free,
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 9,
                        },
                      },
                      "Free",
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        textAlign: "center",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.purple,
                          fontSize: 16,
                          fontWeight: 700,
                        },
                      },
                      teacherLoad(curT).util,
                      "%",
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 9,
                        },
                      },
                      "Util",
                    ),
                  ),
                ),
              ),
            ),
            // v93: an empty grid says why
            curT && !curCols.size ? React.createElement("div", { style: { color: c.warn, fontSize: 12, padding: 16, border: "1px dashed " + c.border, borderRadius: 8 } }, curT.name + " has no working hours on these days. Their shifts are set in Teachers → Edit.") : null,
            React.createElement(
              "div",
              {
                style: {
                  overflowX: "auto",
                  border: "1px solid " + c.border,
                  borderRadius: 8,
                  ...(curCols.size ? {} : { display: "none" }),
                },
              },
              React.createElement(
                "table",
                {
                  style: {
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 9,
                    minWidth: 1400,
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
                          padding: "6px 8px",
                          background: c.bgDeep,
                          borderBottom: "1px solid " + c.border,
                          borderRight: "2px solid " + c.border,
                          color: c.textSec,
                          fontSize: 10,
                          fontWeight: 800,
                          textTransform: "uppercase",
                          textAlign: "center",
                          minWidth: 60,
                          position: "sticky",
                          left: 0,
                          zIndex: 4,
                        },
                      },
                      "Day",
                    ),
                    SUBJ_SLOTS.map((slot, i) => !curCols.has(i) ? null :
                      React.createElement(
                        "th",
                        {
                          key: i,
                          style: {
                            padding: "10px 4px",
                            background: i >= 24 ? c.purpleBg : c.cyanBg,
                            borderBottom:
                              "2px solid " + (i >= 24 ? c.purple : c.cyan),
                            color: c.text,
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: 0.2,
                            minWidth: 70,
                          },
                        },
                        to12h(slot),
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  "tbody",
                  null,
                  days.map(([dkey, dlabel]) =>
                    React.createElement(
                      "tr",
                      {
                        key: dkey,
                      },
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "4px 8px",
                            background: c.bgInput,
                            borderRight: "2px solid " + c.border,
                            color: c.accent,
                            fontSize: 11,
                            fontWeight: 800,
                            textTransform: "uppercase",
                            letterSpacing: 1,
                            textAlign: "center",
                            position: "sticky",
                            left: 0,
                            zIndex: 3,
                            minWidth: 60,
                          },
                        },
                        dlabel,
                      ),
                      SUBJ_SLOTS.map((_, i) => {
                        if (!curCols.has(i)) return null;
                        const slotIdx = i + 4;
                        const cell = (curT[dkey] || {})[slotIdx];
                        const isBooked = cell && typeof cell === "object";
                        const shut = isBooked ? "" : { offshift: "Off shift", noclass: "No class", inactive: "Left" }[infoOf(curT, dkey, slotIdx).state] || ""; // v93: it said FREE
                        if (shut) return React.createElement("td", { key: i, title: shut, style: { padding: 4, border: "1px solid " + c.border, background: c.bgDeep, color: c.textMuted, fontSize: 9, textAlign: "center", minWidth: 110 } }, shut);
                        const hasClipboard = !!clipboard;
                        return React.createElement(
                          "td",
                          {
                            key: i,
                            draggable: office && isBooked,
                            onDragStart: office && isBooked
                              ? (e) => {
                                  e.dataTransfer.setData("text/plain", "cell");
                                  setClipboard({
                                    ...cell,
                                  });
                                }
                              : undefined,
                            onDragOver:
                              hasClipboard && !isBooked
                                ? (e) => e.preventDefault()
                                : undefined,
                            onDrop:
                              hasClipboard && !isBooked
                                ? (e) => {
                                    e.preventDefault();
                                    pasteCell(curT, dkey, slotIdx);
                                    setClipboard(null);
                                  }
                                : undefined,
                            onClick: () => {
                              if (hasClipboard && !isBooked) {
                                pasteCell(curT, dkey, slotIdx);
                                setClipboard(null);
                                return;
                              }
                              if (isBooked) {
                                openCell(curT, dkey, slotIdx, cell);
                              } else if (office) {
                                openAssign(curT, dkey, slotIdx);
                              }
                            },
                            style: {
                              padding: "4px",
                              border:
                                "1px solid " +
                                (isBooked && llqaTrialStage(cell) ? llqaTrialStage(cell).bd : hasClipboard && !isBooked ? c.warn : c.border),
                              background: isBooked
                                ? (llqaTrialStage(cell) || {}).bg || llqaAlpha(rColor(cell.sub), "15")
                                : hasClipboard && !isBooked
                                  ? c.warnBg
                                  : c.bgCard,
                              cursor: "pointer",
                              verticalAlign: "top",
                              minWidth: 110,
                              maxWidth: 130,
                            },
                          },
                          isBooked
                            ? React.createElement(
                                "div",
                                null,
                                cell.p || cell.l
                                  ? React.createElement(
                                      "div",
                                      {
                                        style: {
                                          color: c.purple,
                                          fontSize: 10,
                                          fontWeight: 600,
                                          marginBottom: 2,
                                          display: "flex",
                                          alignItems: "center",
                                          gap: 4,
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
                                        const _cs = cell.st || cell.state || "";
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
                                      cell.p || cell.l,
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
                                          background: llqaAlpha(c.cyan, "22"),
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
                                      fontSize: 12,
                                      marginBottom: 2,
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
                                      color: rColor(cell.sub),
                                      fontSize: 10,
                                      marginBottom: 1,
                                      fontWeight: 600,
                                    },
                                  },
                                  cell.sub || cell.c || "",
                                  cell.gr ? " G." + cell.gr : "",
                                ),
                                cell.st || cell.state
                                  ? React.createElement(
                                      "div",
                                      {
                                        style: {
                                          color: c.textSec,
                                          fontSize: 9,
                                          marginBottom: 1,
                                        },
                                      },
                                      String(cell.st || cell.state).substring(0, 16),
                                    )
                                  : null,
                                cell.t
                                  ? React.createElement(
                                      "div",
                                      {
                                        style: {
                                          color: c.textMuted,
                                          fontSize: 10,
                                          fontWeight: 500,
                                        },
                                      },
                                      llqaCellTime(cell.t), // v66
                                    )
                                  : null,
                              )
                            : React.createElement(
                                "div",
                                {
                                  style: {
                                    textAlign: "center",
                                    color: hasClipboard ? c.warn : c.success,
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: "10px 0",
                                    letterSpacing: 0.3,
                                  },
                                },
                                hasClipboard ? "\u2193 Paste here" : "FREE",
                                React.createElement(
                                  "div",
                                  {
                                    style: {
                                      color: c.textMuted,
                                      fontSize: 9,
                                      fontWeight: 400,
                                      marginTop: 2,
                                    },
                                  },
                                  hasClipboard || !office ? "" : "Click to book",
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
                  marginTop: 8,
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  fontSize: 9,
                },
              },
              ALL_SUBJECTS.map((s) =>
                React.createElement(
                  "div",
                  {
                    key: s,
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    },
                  },
                  React.createElement("div", {
                    style: {
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: llqaAlpha(rColor(s), "33"),
                      border: "1px solid " + rColor(s),
                    },
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textSec,
                      },
                    },
                    s,
                  ),
                ),
              ),
            ),
          ),
      ),
    tab === "overview" &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 6,
              marginBottom: 10,
              flexWrap: "wrap",
              alignItems: "center",
            },
          },
          React.createElement(
            "span",
            {
              style: {
                color: c.textSec,
                fontSize: 11,
              },
            },
            "Day:",
          ),
          days.map(([k, l]) =>
            React.createElement(
              "button",
              {
                key: k,
                onClick: () => setSelDay(k),
                style: {
                  padding: "5px 12px",
                  borderRadius: 5,
                  border: "none",
                  cursor: "pointer",
                  fontSize: 10,
                  fontWeight: 600,
                  background: selDay === k ? c.accentFill : c.bgDeep,
                  color: selDay === k ? c.accentText : c.textSec,
                },
              },
              l,
            ),
          ),
          React.createElement(
            "label",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 4,
                marginLeft: 10,
                cursor: "pointer",
              },
            },
            React.createElement("input", {
              type: "checkbox",
              checked: onlyFree,
              onChange: (e) => setOnlyFree(e.target.checked),
            }),
            React.createElement(
              "span",
              {
                style: {
                  color: c.textSec,
                  fontSize: 10,
                },
              },
              "Show only free slots",
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              overflowX: "auto",
              border: "1px solid " + c.border,
              borderRadius: 8,
            },
          },
          React.createElement(
            "table",
            {
              style: {
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 9,
                minWidth: 1400,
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
                      padding: "6px 4px",
                      background: c.bgDeep,
                      borderBottom: "1px solid " + c.border,
                      color: c.textSec,
                      fontSize: 9,
                      textAlign: "left",
                      minWidth: 140,
                      position: "sticky",
                      left: 0,
                      zIndex: 2,
                    },
                  },
                  "Teacher",
                ),
                SUBJ_SLOTS.map((slot, i) =>
                  React.createElement(
                    "th",
                    {
                      key: i,
                      style: {
                        padding: "8px 3px",
                        background: i >= 24 ? c.purpleBg : c.cyanBg,
                        borderBottom:
                          "2px solid " + (i >= 24 ? c.purple : c.cyan),
                        color: c.text,
                        fontSize: 10,
                        fontWeight: 700,
                        minWidth: 60,
                      },
                    },
                    to12h(slot),
                  ),
                ),
              ),
            ),
            React.createElement(
              "tbody",
              null,
              llqaEmptyRow("No subject teachers yet", "Teachers with the Subject (or Both) department show here with their week."), // v70: shows only when the table is empty
              teachers.map((t) =>
                React.createElement(
                  "tr",
                  {
                    key: t.id,
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "4px 6px",
                        background: c.bgDeep,
                        borderRight: "1px solid " + c.border,
                        color: c.text,
                        fontSize: 10,
                        fontWeight: 600,
                        position: "sticky",
                        left: 0,
                        zIndex: 1,
                      },
                    },
                    React.createElement(
                      "div",
                      null,
                      llqaTxt(t.name).replace("Ms. ", ""),
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 9,
                          color: c.textSec,
                        },
                      },
                      t.subjects.slice(0, 2).join(", "),
                      t.subjects.length > 2 ? "+" : "",
                    ),
                  ),
                  SUBJ_SLOTS.map((_, i) => {
                    const slotIdx = i + 4;
                    const cell = t[selDay][slotIdx];
                    const isBooked = cell && typeof cell === "object";
                    const shut = isBooked ? "" : { offshift: "Off shift", noclass: "No class", inactive: "Left" }[infoOf(t, selDay, slotIdx).state] || ""; // v93
                    if (shut) return React.createElement("td", { key: i, title: shut, style: { padding: 3, border: "1px solid " + c.border, background: c.bgDeep, color: c.textMuted, fontSize: 9, textAlign: "center", minWidth: 60 } }, shut === "No class" ? "N" : "–");
                    if (onlyFree && isBooked)
                      return React.createElement("td", {
                        key: i,
                        style: {
                          padding: "3px",
                          border: "1px solid " + c.border,
                          background: c.bgDeep,
                          minWidth: 60,
                        },
                      });
                    return React.createElement(
                      "td",
                      {
                        key: i,
                        onClick: () =>
                          isBooked
                            ? openCell(t, selDay, slotIdx, cell)
                            : office && openAssign(t, selDay, slotIdx),
                        style: {
                          padding: "3px",
                          border: "1px solid " + (isBooked && llqaTrialStage(cell) ? llqaTrialStage(cell).bd : c.border),
                          background: isBooked
                            ? (llqaTrialStage(cell) || {}).bg || llqaAlpha(rColor(cell.sub), "15")
                            : c.bgCard,
                          cursor: "pointer",
                          verticalAlign: "top",
                          minWidth: 60,
                          maxWidth: 60,
                        },
                      },
                      isBooked
                        ? React.createElement(
                            "div",
                            null,
                            React.createElement(
                              "div",
                              {
                                style: {
                                  fontSize: 9,
                                  color: rColor(cell.sub),
                                  fontWeight: 700,
                                },
                              },
                              cell.s.substring(0, 8),
                            ),
                            React.createElement(
                              "div",
                              {
                                style: {
                                  fontSize: 9,
                                  color: c.text,
                                },
                              },
                              String(cell.sub || cell.c || "").substring(0, 8), // v93: a Quran class of a teacher of both stopped this page
                              cell.gr ? " G." + cell.gr : "",
                            ),
                          )
                        : React.createElement(
                            "div",
                            {
                              style: {
                                textAlign: "center",
                                color: c.success,
                                fontSize: 9,
                                fontWeight: 600,
                              },
                            },
                            "F",
                          ),
                    );
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
    tab === "finder" &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 10,
              padding: 14,
              marginBottom: 12,
            },
          },
          React.createElement(
            "h4",
            {
              style: {
                color: c.text,
                margin: "0 0 10px",
                fontSize: 13,
                fontWeight: 600,
              },
            },
            "Find Free Slots",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                alignItems: "flex-end",
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  flex: "1 1 200px",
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
                "Subject Needed",
              ),
              React.createElement(
                NativeSelectWrapper,
                {
                  value: fSubj,
                  onChange: (e) => setFSubj(e.target.value),
                  style: {
                    width: "100%",
                    padding: "8px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 6,
                    color: c.text,
                    fontSize: 12,
                    boxSizing: "border-box",
                  },
                },
                React.createElement(
                  "option",
                  {
                    value: "all",
                  },
                  "Any Subject",
                ),
                ALL_SUBJECTS.map((s) =>
                  React.createElement(
                    "option",
                    {
                      key: s,
                      value: s,
                    },
                    s,
                  ),
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  flex: "1 1 150px",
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
                NativeSelectWrapper,
                {
                  value: selDay,
                  onChange: (e) => setSelDay(e.target.value),
                  style: {
                    width: "100%",
                    padding: "8px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 6,
                    color: c.text,
                    fontSize: 12,
                    boxSizing: "border-box",
                  },
                },
                days.map(([k, l]) =>
                  React.createElement(
                    "option",
                    {
                      key: k,
                      value: k,
                    },
                    l,
                  ),
                ),
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                color: c.accent,
                fontSize: 11,
                marginTop: 10,
              },
            },
            "Found ",
            (() => { const n = freeSlotsForSubject(fSubj, selDay).length; return n + " free slot" + (n === 1 ? "" : "s") + (n > 60 ? " — the first 60 are shown (choose a subject to narrow it)" : ""); })(), // v93: the real number
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))",
              gap: 8,
            },
          },
          freeSlotsForSubject(fSubj, selDay).slice(0, 60).map((fs, i) =>
            React.createElement(
              "div",
              {
                key: i,
                style: {
                  background: c.bgCard,
                  border: "1px solid " + llqaAlpha(c.success, "44"),
                  borderRadius: 8,
                  padding: "10px 12px",
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.success,
                    fontSize: 13,
                    fontWeight: 700,
                  },
                },
                fs.time,
                fs.fam ? React.createElement("div", { style: { color: c.textSec, fontSize: 10, fontWeight: 500, marginTop: 2 } }, fs.fam) : null,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.text,
                    fontSize: 11,
                    marginTop: 4,
                    fontWeight: 600,
                  },
                },
                fs.teacher,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                  },
                },
                "Code ",
                fs.code,
                fs.note ? " · " + fs.note : "",
              ),
              (office ? React.createElement(
                "button",
                {
                  onClick: () =>
                    openAssign(
                      teachers.find((t) => t.id === fs.id),
                      selDay,
                      fs.slotIdx,
                    ),
                  style: {
                    width: "100%",
                    marginTop: 6,
                    background: c.successBg,
                    border: "1px solid " + llqaAlpha(c.success, "44"),
                    borderRadius: 5,
                    cursor: "pointer",
                    padding: "4px 8px",
                    color: c.success,
                    fontSize: 10,
                    fontWeight: 600,
                  },
                },
                "Book Slot",
              ) : null),
            ),
          ),
        ),
      ),
    tab === "compare" && teachers.length < 2 && llqaEmptyState({ key: "subj-none", icon: "book-open", title: teachers.length ? "Compare needs two subject teachers" : "No subject teachers yet", text: "Add a teacher in HR \u2192 Teachers with the Subject (or Both) department. Their classes and free times show here." }), // v70: this crashed with no teachers
    tab === "compare" && teachers.length >= 2 &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 14,
              marginBottom: 14,
            },
          },
          [
            [cmp1, setCmp1, "Teacher A"],
            [cmp2, setCmp2, "Teacher B"],
          ].map(([ci, setCi, l], idx) => {
            const t = teachers[ci] ||
              teachers[0] || {
                subjects: [],
                rating: 0,
                mon: {},
                tue: {},
                wed: {},
                thu: {},
                fri: {},
                sat: {},
                sun: {},
              };
            const ld = teacherLoad(t);
            return React.createElement(
              "div",
              {
                key: idx,
                style: {
                  background: c.bgCard,
                  backdropFilter: "blur(16px)",
                  boxShadow: c.shadow3d,
                  border: "1px solid " + c.border,
                  borderRadius: 10,
                  padding: 14,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                    fontWeight: 600,
                    marginBottom: 6,
                  },
                },
                l,
              ),
              React.createElement(
                NativeSelectWrapper,
                {
                  value: ci,
                  onChange: (e) => setCi(parseInt(e.target.value)),
                  style: {
                    width: "100%",
                    padding: "8px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 6,
                    color: c.text,
                    fontSize: 12,
                    marginBottom: 10,
                    boxSizing: "border-box",
                  },
                },
                teachers.map((tt, i) =>
                  React.createElement(
                    "option",
                    {
                      key: i,
                      value: i,
                    },
                    tt.name,
                  ),
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.text,
                    fontSize: 14,
                    fontWeight: 700,
                    marginBottom: 6,
                  },
                },
                t.name,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 4,
                    flexWrap: "wrap",
                    marginBottom: 8,
                  },
                },
                t.subjects.length ? null : React.createElement("span", { key: "none", style: { fontSize: 10, color: c.danger, fontWeight: 600 } }, "No subjects set — choose them in HR → Teachers"), // v93
                t.subjects.map((s) =>
                  React.createElement(
                    "span",
                    {
                      key: s,
                      style: {
                        fontSize: 9,
                        padding: "2px 6px",
                        borderRadius: 3,
                        background: llqaAlpha(rColor(s), "20"),
                        color: rColor(s),
                        fontWeight: 600,
                      },
                    },
                    s,
                  ),
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 6,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Grades",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.accent,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    t.grades || "Any", // v70
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Location",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.text,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    t.location,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Rating",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.warn,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    t.rating || "\u2014", // v70: no rating yet
                    t.rating ? "\u2605" : "",
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Utilization",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: ld.util >= 70 ? c.danger : c.success,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    ld.util,
                    "%",
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Booked",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.success,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    ld.booked,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                      },
                    },
                    "Free",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.warn,
                        fontSize: 12,
                        fontWeight: 700,
                      },
                    },
                    ld.free,
                  ),
                ),
              ),
            );
          }),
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
              padding: 14,
            },
          },
          React.createElement(
            "h4",
            {
              style: {
                color: c.text,
                margin: "0 0 10px",
                fontSize: 13,
                fontWeight: 600,
              },
            },
            "Head-to-head Comparison",
          ),
          [
            [
              "Subjects Taught",
              (teachers[cmp1] || teachers[0] || { subjects: [] }).subjects
                .length,
              (teachers[cmp2] || teachers[0] || { subjects: [] }).subjects
                .length,
              c.accent,
            ],
            [
              "Utilization %",
              teacherLoad(
                teachers[cmp1] ||
                  teachers[0] || {
                    mon: {},
                    tue: {},
                    wed: {},
                    thu: {},
                    fri: {},
                    sat: {},
                    sun: {},
                  },
              ).util,
              teacherLoad(
                teachers[cmp2] ||
                  teachers[0] || {
                    mon: {},
                    tue: {},
                    wed: {},
                    thu: {},
                    fri: {},
                    sat: {},
                    sun: {},
                  },
              ).util,
              c.purple,
            ],
            [
              "Booked Classes",
              teacherLoad(
                teachers[cmp1] ||
                  teachers[0] || {
                    mon: {},
                    tue: {},
                    wed: {},
                    thu: {},
                    fri: {},
                    sat: {},
                    sun: {},
                  },
              ).booked,
              teacherLoad(
                teachers[cmp2] ||
                  teachers[0] || {
                    mon: {},
                    tue: {},
                    wed: {},
                    thu: {},
                    fri: {},
                    sat: {},
                    sun: {},
                  },
              ).booked,
              c.success,
            ],
            [
              "Free Slots",
              teacherLoad(
                teachers[cmp1] ||
                  teachers[0] || {
                    mon: {},
                    tue: {},
                    wed: {},
                    thu: {},
                    fri: {},
                    sat: {},
                    sun: {},
                  },
              ).free,
              teacherLoad(
                teachers[cmp2] ||
                  teachers[0] || {
                    mon: {},
                    tue: {},
                    wed: {},
                    thu: {},
                    fri: {},
                    sat: {},
                    sun: {},
                  },
              ).free,
              c.warn,
            ],
            [
              "Rating × 10",
              ((teachers[cmp1] || {}).rating || 0) * 10, // v70: was NaN
              ((teachers[cmp2] || {}).rating || 0) * 10,
              c.cyan,
            ],
          ].map(([metric, v1, v2, col]) =>
            React.createElement(
              "div",
              {
                key: metric,
                style: {
                  marginBottom: 10,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    justifyContent: "space-between",
                    color: c.textSec,
                    fontSize: 10,
                    marginBottom: 3,
                  },
                },
                React.createElement("span", null, v1),
                React.createElement(
                  "span",
                  {
                    style: {
                      color: c.text,
                      fontWeight: 600,
                    },
                  },
                  metric,
                ),
                React.createElement("span", null, v2),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 2,
                    alignItems: "center",
                  },
                },
                React.createElement("div", {
                  style: {
                    flex: v1,
                    height: 6,
                    background: col,
                    borderRadius: "3px 0 0 3px",
                    minWidth: 2,
                  },
                }),
                React.createElement("div", {
                  style: {
                    flex: v2,
                    height: 6,
                    background: llqaAlpha(col, "66"),
                    borderRadius: "0 3px 3px 0",
                    minWidth: 2,
                  },
                }),
              ),
            ),
          ),
        ),
      ),
    tab === "analytics" && !teachers.length && llqaEmptyState({ key: "subj-none", icon: "book-open", title: teachers.length ? "Analytics needs two subject teachers" : "No subject teachers yet", text: "Add a teacher in HR \u2192 Teachers with the Subject (or Both) department. Their classes and free times show here." }), // v70
    tab === "analytics" && teachers.length > 0 &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 14,
              marginBottom: 14,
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
                padding: 16,
              },
            },
            React.createElement(
              "h4",
              {
                style: {
                  color: c.text,
                  margin: "0 0 10px",
                  fontSize: 13,
                  fontWeight: 600,
                },
              },
              "Classes per Subject",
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
                  data: stats.subjCount.map(([k, v]) => ({
                    name: k,
                    count: v,
                  })),
                },
                React.createElement(CartesianGrid, {
                  strokeDasharray: "3 3",
                  stroke: c.border,
                }),
                React.createElement(XAxis, {
                  dataKey: "name",
                  stroke: c.textMuted,
                  fontSize: 10,
                }),
                React.createElement(YAxis, {
                  stroke: c.textMuted,
                  fontSize: 10,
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
                }),
                React.createElement(
                  Bar,
                  {
                    dataKey: "count",
                    radius: [4, 4, 0, 0],
                  },
                  stats.subjCount.map(([k], i) =>
                    React.createElement(Cell, {
                      key: i,
                      fill: rColor(k),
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
                padding: 16,
              },
            },
            React.createElement(
              "h4",
              {
                style: {
                  color: c.text,
                  margin: "0 0 10px",
                  fontSize: 13,
                  fontWeight: 600,
                },
              },
              "Distribution by Grade",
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
                  data: stats.gradeCount.map(([k, v]) => ({
                    name: k === "not set" ? "Grade not set" : "Grade " + k, // v70
                    count: v,
                  })),
                },
                React.createElement(CartesianGrid, {
                  strokeDasharray: "3 3",
                  stroke: c.border,
                }),
                React.createElement(XAxis, {
                  dataKey: "name",
                  stroke: c.textMuted,
                  fontSize: 10,
                }),
                React.createElement(YAxis, {
                  stroke: c.textMuted,
                  fontSize: 10,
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
                }),
                React.createElement(Bar, {
                  dataKey: "count",
                  fill: c.purple,
                  radius: [4, 4, 0, 0],
                }),
              ),
            ),
          ),
        ),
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
                padding: 16,
              },
            },
            React.createElement(
              "h4",
              {
                style: {
                  color: c.text,
                  margin: "0 0 10px",
                  fontSize: 13,
                  fontWeight: 600,
                },
              },
              "Teacher Utilization",
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                },
              },
              teachers.map((t) => {
                const l = teacherLoad(t);
                return React.createElement(
                  "div",
                  {
                    key: t.id,
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
                    },
                  },
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.text,
                        fontSize: 11,
                        flex: 1,
                        minWidth: 100,
                      },
                    },
                    llqaTxt(t.name).replace("Ms. ", ""),
                  ),
                  React.createElement(PBar, {
                    value: l.util,
                    color:
                      l.util >= 90
                        ? c.danger
                        : l.util >= 70
                          ? c.warn
                          : l.util >= 30
                            ? c.accent
                            : c.success,
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 10,
                        minWidth: 50,
                        textAlign: "right",
                      },
                    },
                    l.booked,
                    "/",
                    l.booked + l.free,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.accent,
                        fontSize: 10,
                        fontWeight: 700,
                        minWidth: 35,
                        textAlign: "right",
                      },
                    },
                    l.util,
                    "%",
                  ),
                );
              }),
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
                padding: 16,
              },
            },
            React.createElement(
              "h4",
              {
                style: {
                  color: c.text,
                  margin: "0 0 10px",
                  fontSize: 13,
                  fontWeight: 600,
                },
              },
              "Top States",
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                },
              },
              stats.stateCount.map(([st, cnt], i) =>
                React.createElement(
                  "div",
                  {
                    key: st,
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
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
                        fontSize: 11,
                        flex: 1,
                      },
                    },
                    st,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.accent,
                        fontSize: 11,
                        fontWeight: 700,
                      },
                    },
                    cnt,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    cellModal &&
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
              width: 500,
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
                background: llqaAlpha(rColor(cellModal.cell.sub), "15"),
                borderRadius: 8,
                padding: "10px 12px",
                marginBottom: 12,
                border: "1px solid " + llqaAlpha(rColor(cellModal.cell.sub), "44"),
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  color: rColor(cellModal.cell.sub),
                  fontSize: 18,
                  fontWeight: 700,
                },
              },
              cellModal.cell.s,
              cellModal.cell.a ? " (" + cellModal.cell.a + "y)" : "",
            ),
            React.createElement(
              "div",
              {
                style: {
                  color: c.text,
                  fontSize: 12,
                  marginTop: 3,
                },
              },
              cellModal.cell.sub || cellModal.cell.c || "",
              cellModal.cell.gr ? " \xB7 Grade " + cellModal.cell.gr : "",
              cellD && !cellD.stu ? React.createElement("div", { style: { color: c.warn, fontSize: 11, marginTop: 4 } }, "Name only — not a student in Students (no attendance, logs or fees). Edit Booking links it.") : null, // v93
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginBottom: 10,
              },
            },
            [
              ["Teacher", cellModal.teacher.name],
              ["Code", cellModal.teacher.code],
              [
                "Family's day / Time",
                cellModal.day.toUpperCase() +
                  " " +
                  SUBJ_SLOTS[cellModal.slotIdx - 4] +
                  " PKT",
              ],
              ["Family's time", llqaCellTime(cellModal.cell.t) || "—"], // v93: not only the USA
              [
                "Pakistan Time",
                (() => {
                  const _pk = llqaCellPk({ ...cellModal.cell, state: cellModal.cell.state || cellModal.cell.st }, llqaSubjDayKey(cellModal.day), SUBJ_SLOTS[cellModal.slotIdx - 4]); // v93: from the place in the Timetable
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
                          "🇵🇰",
                        ),
                        _pk,
                      )
                    : "—";
                })(),
              ],
              ["Parent/Lead", cellD && cellD.parent],
              ["State", cellD && cellD.state],
              ["DOR", cellD && cellD.dor ? llqaDateYear(cellD.dor) : "—"],
              ["Grade", cellModal.cell.gr],
            ].map(([l, v]) =>
              React.createElement(
                "div",
                {
                  key: l,
                  style: {
                    background: c.bgDeep,
                    borderRadius: 6,
                    padding: "7px 10px",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 9,
                      textTransform: "uppercase",
                      marginBottom: 2,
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
            React.createElement(LLQAExtraBtn, { t: cellModal.teacher, day: llqaSubjDayKey(cellModal.day), slot: SUBJ_SLOTS[parseInt(cellModal.slotIdx) - 4], cell: cellModal.cell, onDone: () => setCellModal(null) }), // v76
            (office ? React.createElement(
              Btn,
              {
                variant: "outline",
                icon: CheckCircle,
                onClick: () =>
                  markFree(cellModal.teacher, cellModal.day, cellModal.slotIdx),
              },
              "Mark as Free",
            ) : null),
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
                onClick: editBooking,
              },
              "Edit Booking",
            ) : null),
          ),
        ),
      ),
    modal &&
      modal.type === "assign" &&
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
              f.editing ? "Edit Subject Class" : "Assign Subject Class",
            ),
            React.createElement(
              "button",
              {
                title: "Close",
                onClick: () => setModal(null),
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
                background: c.accentBg,
                borderRadius: 8,
                padding: "8px 12px",
                marginBottom: 12,
                color: c.accent,
                fontSize: 11,
              },
            },
            f.pick ? "Choose the teacher, the day and a free time, then the student." : ["Teacher: ", (teachers.find((t) => t.id === f.teacherId) || {}).name, " \xB7 ", (f.day || "").toUpperCase(), " ", hmOf(f.slotIdx), " PKT"],
          ),
          // v93: the button at the top used to open the first teacher, Monday, 8:00 — and book over whoever was there
          f.pick
            ? React.createElement(
                "div",
                { style: { display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: "0 10px" } },
                React.createElement(Inp, { label: "Teacher *", value: String(f.teacherId || ""), onChange: (v) => setF({ ...f, teacherId: (teachers.find((t) => String(t.id) === v) || {}).id, slotIdx: "" }), options: teachers.map((t) => ({ value: String(t.id), label: t.name + (t.subjects.length ? " — " + t.subjects.join(", ") : "") })), selectStyle: { minWidth: 0, width: "100%" } }),
                React.createElement(Inp, { label: "Day *", value: f.day || "", onChange: (v) => setF({ ...f, day: v, slotIdx: "" }), options: Object.keys(CAP).map((k) => ({ value: k, label: CAP[k] })), selectStyle: { minWidth: 0, width: "100%" } }),
                React.createElement(Inp, {
                  label: "Free time *", value: String(f.slotIdx || ""), onChange: (v) => setF({ ...f, slotIdx: Number(v) || "" }),
                  options: (() => {
                    const t = teachers.find((x) => x.id === f.teacherId);
                    if (!t || !f.day) return [{ value: "", label: "Choose a day first" }];
                    const free = SUBJ_SLOTS.map((hm, i) => ({ hm, i: i + 4 })).filter((x) => infoOf(t, f.day, x.i).state === "free");
                    return free.length ? free.map((x) => ({ value: String(x.i), label: to12h(x.hm) + " PKT" })) : [{ value: "", label: "Nothing free that day" }];
                  })(),
                  selectStyle: { minWidth: 0, width: "100%" },
                }),
              )
            : null,
          f._err ? llqaV77Box(f._err, c.danger) : null,
          f.own
            ? llqaV77Box([
                React.createElement("div", { key: "t" }, f.own.name + " is a student in Students" + (f.own.parent ? " (parent " + f.own.parent + ")" : "") + ". Here you change only this class's subject and grade; their details are in Students."),
                React.createElement("div", { key: "b", style: { marginTop: 6 } }, llqaMini("📅 Change classes (day, time or teacher)", () => { const id = f.own.id; setModal(null); llqaOpen("reschedule", { studentId: id }); }, { key: "cc", tone: "accent" })),
              ])
            : null,
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "2fr 1fr",
                gap: "0 14px",
              },
            },
            // v74; v93: also when editing a name-only entry (it becomes the student's class), and a new student from here
            !f.own
              ? React.createElement(
                  "div",
                  { style: { gridColumn: "1 / -1" } },
                  React.createElement(LLQAStudentPick, {
                    f, subject: true, teacher: teachers.find((t) => t.id === f.teacherId), day: CAP[f.day] || "", slot: hmOf(f.slotIdx) || "",
                    onPick: (s) => setF(s ? { ...f, _err: "", sid: s.id, s: s.name, a: s.age || "", p: s.parent || "", st: s.state || "", country: s.country || "USA", gender: s.gender || "Any", phone: s.phone || "", family: s.family || "", sub: llqaSubjects(s) || f.sub || "" } : { ...f, _err: "", sid: "" }),
                    onNew: !f.editing && f.day && hmOf(f.slotIdx) ? () => { const t = teachers.find((x) => x.id === f.teacherId); setModal(null); llqaOpen("addStudent", { want: { subject: true, teacher: t.name, day: CAP[f.day], slot: hmOf(f.slotIdx), pf: { name: llqaClean(f.s), parent: llqaClean(f.p), age: f.a || "", specificSubject: f.sub ? [f.sub] : (t.subjects || []).slice(0, 1) } } }); } : null,
                  }),
                )
              : null,
            React.createElement(Inp, {
              label: "Student Name *",
              disabled: !!(f.own || f.sid),
              value: f.s || "",
              onChange: (v) =>
                setF({
                  ...f,
                  s: v,
                }),
              placeholder: "Student name",
            }),
            React.createElement(Inp, {
              label: "Age",
              disabled: !!(f.own || f.sid),
              value: f.a || "",
              onChange: (v) =>
                setF({
                  ...f,
                  a: v,
                }),
              type: "number",
              placeholder: "Age",
            }),
          ),
          React.createElement(Inp, {
            label: "Parent / Guardian",
            disabled: !!(f.own || f.sid),
            value: f.p || "",
            onChange: (v) =>
              setF({
                ...f,
                p: v,
              }),
            placeholder: "e.g. Ahmed Khan",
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
              label: "Subject *",
              value: f.sub || "",
              onChange: (v) =>
                setF({
                  ...f,
                  sub: v,
                }),
              options: [...new Set([...ALL_SUBJECTS, ...(f.sub ? [f.sub] : [])])], // v93: "Math, English" stays as it is
            }),
            React.createElement(Inp, {
              label: "Grade",
              value: f.gr || "",
              onChange: (v) =>
                setF({
                  ...f,
                  gr: v,
                }),
              options: ALL_GRADES,
            }),
          ),
          f.own || f.sid ? null : React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0 14px",
              },
            },
            React.createElement(Inp, {
              label: "State / Country",
              disabled: !!(f.own || f.sid),
              value: f.st || "",
              onChange: (v) =>
                setF({
                  ...f,
                  st: v,
                }),
              placeholder: "e.g. Texas",
            }),
            React.createElement(Inp, {
              label: "Family's time (Pakistan time auto-shown)",
              disabled: !!(f.own || f.sid),
              value: f.t || "",
              onChange: (v) =>
                setF({
                  ...f,
                  t: v,
                }),
              placeholder: "e.g. 5:00 PM",
            }),
          ),
          f.own || f.sid ? null : React.createElement(Inp, {
            label: "Date of Registration",
            value: f.dor || "",
            onChange: (v) =>
              setF({
                ...f,
                dor: v,
              }),
            type: "date",
          }),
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
                onClick: () => setModal(null),
              },
              "Cancel",
            ),
            React.createElement(
              Btn,
              {
                onClick: saveAssign,
                icon: Check,
              },
              f.editing ? "Save" : "Assign Class", // v93
            ),
          ),
        ),
      ),
  );
};
