const StudentsMod = ({
  user,
  teacherFeedback,
  teachers: appTeachers,
  setTeachers: setAppTeachers,
  students: propStudents,
  setStudents: propSetStudents,
  dailyProgress,
  setDailyProgress,
}) => {
  const office = llqaCanManage(); // v93: a teacher sees their students and logs progress; records, leave and quit are the office's
  const sts = propStudents || [];
  const setSts = propSetStudents || (() => {});
  const [tab, setTab] = useState("list");
  const [search, setSearch] = useState("");
  const [fSt, setFSt] = useState("all");
  const [fFee, setFFee] = useState("all");
  const [fFam, setFFam] = useState("all");
  const [modal, setModal] = useState(null);
  const [pf, setPf] = useState({});
  const canAdd =
    !user ||
    user.role === "superadmin" ||
    user.role === "teamlead" ||
    (user.role &&
      user.role.indexOf("custom:") === 0 &&
      user.customPermissions &&
      user.customPermissions["Manage Students"]);
  const act = sts.filter((s) => s.status === "active");
  const onLv = sts.filter((s) => s.status === "leave");
  const qt = sts.filter((s) => s.status === "quit");
  const od = sts.filter((s) => s.fee === "overdue");
  const fd = useMemo(() => {
    let d = sts;
    if (fSt !== "all") d = d.filter((s) => s.status === fSt);
    if (fFee !== "all") d = d.filter((s) => s.fee === fFee);
    if (fFam !== "all") d = d.filter((s) => (s.family || "") === fFam);
    if (search)
      d = d.filter((s) =>
        [s.name, s.parent, s.teacher, llqaTeacherText(s, ""), s.state, s.course, s.family].some((v) =>
          (v || "").toLowerCase().includes(search.toLowerCase()),
        ),
      );
    return d;
  }, [sts, search, fSt, fFee, fFam]);
  const sg = useMemo(() => {
    const g = {};
    act.forEach((s) => {
      g[s.state] = (g[s.state] || 0) + 1;
    });
    return Object.entries(g)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [sts]);
  const oV = (s) =>
    setModal({
      type: "view",
      data: s,
    });
  // v73: the one log window (day, class, page reached, lesson …)
  const oP = (s) => llqaOpen("log", { studentId: s.id, studentName: s.name, date: todayPK(), source: "students" });
  // v100: leave that is planned: seen, its days changed, or cancelled (once saved it could not be found on any page, and the
  // classes were off on those days although the family had stayed at home). at: -1 the first one, 0, 1 … the ones after it
  const plan = sts
    .filter((s) => s && s.status !== "quit")
    .flatMap((s) => {
      const a = llqaLvSpan(s);
      return [...(a && a.planned ? [{ s, at: -1, from: a.from, to: a.to, type: a.type, reason: s.lvReason || "" }] : []), ...llqaLvMoreOf(s).map((m, i) => ({ s, at: i, from: m.from, to: m.to || "", type: m.type, reason: m.reason || "" }))].filter((x) => (x.to || LLQA_LV_OPEN) >= llqaFamToday(s));
    })
    .sort((a, b) => a.from.localeCompare(b.from));
  const cancelLv = (x) => {
    const hits = (y) => [...(y.lvPlanned && y.status !== "leave" && y.lvFrom === x.from && (y.lvTo || "") === x.to ? [-1] : []), ...llqaLvMoreOf(y).map((m, i) => (m.from === x.from && (m.to || "") === x.to ? i : null)).filter((i) => i != null)];
    const all = [x.s, ...LLQABooking.childOther(x.s).filter((y) => hits(y).length)]; // the child's other course went away with it
    llqaConfirm("Cancel the leave of " + x.s.name + (all.length > 1 ? " (" + llqaAnd(all.map(llqaCourseOf)) + ")" : "") + ", " + llqaRangeLabel(x.from, x.to) + (x.to ? "" : " on") + "? Their classes run on those days as usual.", () => {
      all.forEach((y0) => {
        const y = llqaFindStudent(y0.id) || y0, at = hits(y);
        if (at.length) llqaStuPatch(y, at[0] === -1 ? { lvPlanned: false, lvType: "", lvFrom: "", lvTo: "", lvReason: "" } : { lvMore: llqaLvMoreOf(y).filter((m, i) => i !== at[0]) });
      });
      llqaToast({ kind: "info", ttl: 7000, text: "✓ " + x.s.name + "'s leave is cancelled. Their classes run as usual." });
    }, { yes: "Cancel the leave", title: "Planned leave", danger: true });
  };
  // a new leave, or (x) one to change: {at, from, to, type, reason}
  const oL = (s, x) => {
    setPf({
      id: s.id,
      lvType: x ? x.type : "",
      lvFrom: x && x.from ? x.from : llqaFamToday(s), // v99: today where the family lives
      lvTo: x ? x.to : "",
      lvReason: x ? x.reason : "",
      _was: x ? { at: x.at, from: x.from, to: x.to } : null,
    });
    setModal({
      type: "applyLv",
      data: s,
    });
  };
  // v93: the one "quit" window (the reason, and their Timetable slots are freed) — this page kept them booked
  const oQ = (s) => llqaOpen("quit", { studentId: s.id });
  const saveLv = () => {
    // v93: what is missing is said; a leave that starts later is planned (the student stays active until its first day)
    const bad = !pf.lvType || !pf.lvFrom ? "Choose the leave type and the first day." : !llqaIsDay(pf.lvFrom) || (pf.lvTo && !llqaIsDay(pf.lvTo)) ? "Check the dates." : pf.lvTo && pf.lvTo < pf.lvFrom ? "The last day is before the first day." : "";
    if (bad) return llqaSay(bad, !pf.lvType || !pf.lvFrom ? ["Leave Type", "From"] : ["From", "Last day"]);
    const later = pf.lvFrom > llqaFamToday(modal.data); // v99
    const lv = { from: pf.lvFrom, to: pf.lvTo, type: pf.lvType, reason: pf.lvReason }, was = pf._was || null;
    llqaLeaveOther(modal.data, { ...(later ? {} : { status: "leave" }), lvPlanned: later, lvType: pf.lvType, lvFrom: pf.lvFrom, lvTo: pf.lvTo, lvReason: pf.lvReason }, was); // v93: the child's other course
    setSts((prev) =>
      (prev || []).map((s) =>
        s.id === modal.data.id
          ? {
              ...s,
              ...llqaLvPut(s, lv, was ? llqaLvAt(s, was.from) : undefined), // v100: next to the leave they have, or in place of the one that is changed
              fu1: "",
              fu2: "",
              notes: was ? s.notes || "" : (s.notes ? s.notes + " | " : "") + pf.lvType,
            }
          : s,
      ),
    );
    setModal(null);
  };
  // v93: back from leave; a student who quit gets their classes back when the slots are still free, else new times
  const resume = (id) => {
    const s = sts.find((x) => x.id === id);
    if (s && s.status === "quit") {
      const fee = llqaBackPlan(s, todayPK()).owed ? "" : llqaBackText(s); // v100: (what they owe has its own notice)
      llqaWinbackReturn(s);
      setTimeout(() => {
        const t = llqaStudentBack(id);
        llqaToast({ kind: "info", key: "back-" + id, ttl: 15000, text: ("✓ " + s.name + " is active again. " + t + " " + fee).trim(), actions: [{ label: "Change classes", run: () => llqaOpen("reschedule", { studentId: id }) }] });
      }, 300);
      return;
    }
    llqaResumeStudents([id]);
  };
  const oAdd = () => {
    setPf({
      name: "",
      age: "",
      gender: "",
      parent: "",
      country: "USA",
      state: "",
      course: "Quran",
      teacher: "",
      fee: "paid",
      time: "",
      dor: todayPK(),
      phone: "",
      email: "",
      hoursPerWeek: "",
      classType: "Regular",
      fee_amount: "",
      currency: "USD",
      notes: "",
      family: "",
    });
    setModal({
      type: "addNew",
    });
  };
  const oAddSibling = (existing) => {
    setPf({
      name: "",
      age: "",
      gender: "",
      parent: existing.parent || "",
      country: existing.country || "USA",
      state: existing.state || "",
      course: "Quran",
      teacher: existing.teacher || "",
      fee: "paid",
      time: "",
      dor: todayPK(),
      phone: existing.phone || "",
      email: existing.email || "",
      hoursPerWeek: "",
      classType: "Regular",
      fee_amount: "",
      currency: existing.currency || "USD",
      notes: "",
      family: existing.family || existing.parent + " Family",
      _siblingOf: existing.id,
    });
    setModal({
      type: "addNew",
    });
  };
  // v93: adding and editing go through the shared rules (people.js), the same as Sales
  const saveNew = () => {
    const res = pf.editingId ? llqaStudentEdit(pf.editingId, pf) : llqaStudentAdd(pf, {});
    if (res.error) llqaSay(res.error);
    if (res.ok) setModal(null);
  };
  const oES = (s) => {
    setPf(llqaFormOpen({
      editingId: s.id,
      name: s.name || "",
      age: s.age || "",
      gender: s.gender || "",
      parent: s.parent || "",
      family: s.family || "",
      country: s.country || "USA",
      state: s.state || "",
      course: s.course || "Quran",
      teacher: s.teacher || "",
      fee: s.fee || "paid",
      time: s.time || "",
      dor: s.dor || todayPK(),
      phone: s.phone || "",
      email: s.email || "",
      hoursPerWeek: s.hoursPerWeek || "",
      classType: s.classType || "Regular",
      fee_amount: s.fee_amount || "",
      currency: s.currency || "USD",
      notes: s.notes || "",
      // v64.5: fields Edit used to drop, and the classes for the read-only view
      code: s.code || "",
      referredBy: s.referredBy || "",
      specificSubject: Array.isArray(s.specificSubject) ? s.specificSubject : [],
      schedule: Array.isArray(s.schedule) ? s.schedule : undefined,
      tz: s.tz || "",
      parentId: s.parentId || "",
      trialStart: s.trialStart || "",
      trialTarget: s.trialTarget || "",
      convertedAt: s.convertedAt || "",
    }));
    setModal({
      type: "addNew",
    });
  };
  const fc = (f) =>
    f === "paid"
      ? "success"
      : f === "overdue"
        ? "danger"
        : f === "partial"
          ? "warn"
          : "accent";
  const sc2 = (s) =>
    s === "active"
      ? "success"
      : s === "leave"
        ? "warn"
        : s === "quit"
          ? "danger"
          : "accent";
  // v73: the page reached, in the student's own book (Qaida / Quran); null = not known yet
  const pp = (s) => llqaProgressPct(s);
  const bc = (b) =>
    b === "Excellent"
      ? c.success
      : b === "Good"
        ? c.accent
        : b === "Needs Improvement"
          ? c.warn
          : b === "Restless/Distracted" || b === "Disruptive"
            ? c.danger
            : c.textSec;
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
        act.length,
        " active \xB7 ",
        onLv.length,
        " on leave \xB7 ",
        qt.length,
        " quit \xB7 ",
        od.length,
        " fee overdue",
      ),
      canAdd &&
        React.createElement(
          "div",
          { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
          llqaCanImport("students") ? React.createElement(Btn, { icon: Upload, variant: "outline", onClick: () => llqaOpen("importPeople", { kind: "students" }) }, "Import") : null, // v95
          React.createElement(
            Btn,
            {
              icon: Plus,
              onClick: oAdd,
            },
            "Add Student",
          ),
        ),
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
        icon: GraduationCap,
        label: "Active",
        value: act.length,
        color: c.success,
      }),
      React.createElement(SC, {
        icon: Globe,
        label: "Countries",
        value: [...new Set(sts.map((s) => s.country))].length,
        sub: llqaTopCountries(sts), // v68: the real countries (was a fixed "USA, CA, UK")
        color: c.accent,
      }),
      React.createElement(SC, {
        icon: AlertTriangle,
        label: "Fee Overdue",
        value: od.length,
        color: c.danger,
      }),
      React.createElement(SC, {
        icon: Coffee,
        label: "On Leave",
        value: onLv.length,
        color: c.warn,
      }),
      React.createElement(SC, {
        icon: TrendingUp,
        label: "Avg Attend",
        value: llqaAvgAtt(act), // v73: the last 30 days, from the class records
        sub: "last 30 days",
        color: c.purple,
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
          marginBottom: 14,
          width: "fit-content",
          flexWrap: "wrap", // v97: on a phone the last tab was outside the page
        },
      },
      [
        ["list", "Student List"],
        ["progress", "Daily Progress"],
        ["attendance", "Attendance"],
        ["monthlySheet", "Monthly Sheet"],
        ["leaves", "Leaves & Quits"],
      ].map(([k, l]) =>
        React.createElement(
          "button",
          {
            key: k,
            onClick: () => setTab(k),
            style: {
              padding: "7px 16px",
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
    tab === "list" &&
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
              placeholder: "Search student, parent, teacher, state...",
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
              value: fSt,
              onChange: (e) => setFSt(e.target.value),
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
              "All Status",
            ),
            React.createElement(
              "option",
              {
                value: "active",
              },
              "Active",
            ),
            React.createElement(
              "option",
              {
                value: "leave",
              },
              "On Leave",
            ),
            React.createElement(
              "option",
              {
                value: "quit",
              },
              "Quit",
            ),
          ),
          React.createElement(
            NativeSelectWrapper,
            {
              value: fFee,
              onChange: (e) => setFFee(e.target.value),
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
              "All Fees",
            ),
            React.createElement(
              "option",
              {
                value: "paid",
              },
              "Paid",
            ),
            React.createElement(
              "option",
              {
                value: "overdue",
              },
              "Overdue",
            ),
          ),
          React.createElement(
            NativeSelectWrapper,
            {
              value: fFam,
              onChange: (e) => setFFam(e.target.value),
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
              "All Families",
            ),
            [...new Set(sts.map((s) => s.family).filter(Boolean))]
              .sort()
              .map((fn) =>
                React.createElement(
                  "option",
                  {
                    key: fn,
                    value: fn,
                  },
                  fn,
                ),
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
                fontSize: 11,
              },
            },
            React.createElement(
              "thead",
              null,
              React.createElement(
                "tr",
                null,
                [
                  "Student",
                  "Age",
                  "Course",
                  "Teacher",
                  "State",
                  "Progress",
                  "Behavior",
                  "Fee",
                  "Status",
                  "",
                ].map((h) =>
                  React.createElement(
                    "th",
                    {
                      key: h,
                      style: {
                        padding: "9px 8px",
                        textAlign: "left",
                        color: c.textSec,
                        fontWeight: 600,
                        fontSize: 9,
                        textTransform: "uppercase",
                        borderBottom: "1px solid " + c.border,
                        background: c.bgDeep,
                        whiteSpace: "nowrap",
                      },
                    },
                    h,
                  ),
                ),
              ),
            ),
            React.createElement(
              "tbody",
              null,
              !fd.length && llqaEmptyRow(sts.length ? "No student matches this search or filter" : "No students yet", sts.length ? "Clear the search or pick another filter." : "Students added in Sales (\u201cAdd Student\u201d) show here."), // v70
              fd.map((s, i) =>
                React.createElement(
                  "tr",
                  {
                    key: s.id,
                    style: {
                      borderBottom: "1px solid " + c.border,
                      background: i % 2 ? llqaAlpha(c.bgDeep, "88") : "transparent",
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                        fontWeight: 600,
                      },
                    },
                    s.name,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                        color: c.textSec,
                      },
                    },
                    s.age || "—",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    React.createElement(Badge, {
                      text:
                        (s.course || "—").length > 14
                          ? (s.course || "—").substring(0, 12) + ".."
                          : s.course || "—",
                      color: (s.course || "").includes("Quaida")
                        ? "purple"
                        : (s.course || "").includes("Memo")
                          ? "cyan"
                          : "accent",
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                        color: c.textSec,
                        fontSize: 10,
                      },
                    },
                    llqaTeacherShort(s),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                        color: c.textSec,
                        fontSize: 10,
                      },
                    },
                    s.state,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                        },
                      },
                      React.createElement(PBar, {
                        value: pp(s) || 0, // v73: "—" until a page is logged
                        color:
                          pp(s) == null
                            ? c.border
                            : pp(s) >= 80
                              ? c.success
                              : pp(s) >= 40
                                ? c.accent
                                : c.warn,
                      }),
                      React.createElement(
                        "span",
                        {
                          style: {
                            fontSize: 9,
                            color: c.textSec,
                          },
                        },
                        llqaPctText(pp(s)),
                      ),
                    ),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    s.lB && s.lastDate // v73: only once a class was logged (a new student is not "Good" yet)
                      ? React.createElement(
                          "span",
                          {
                            style: {
                              fontSize: 9,
                              color: bc(s.lB),
                              fontWeight: 600,
                            },
                          },
                          s.lB,
                        )
                      : "—",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    React.createElement(Badge, {
                      text: s.fee,
                      color: fc(s.fee),
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    React.createElement(Badge, {
                      text: s.status,
                      color: sc2(s.status),
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                        whiteSpace: "nowrap",
                      },
                    },
                    React.createElement(
                      "button",
                      {
                        onClick: () => oV(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.accent,
                        },
                        title: "View Details",
                      },
                      React.createElement(Eye, {
                        size: 13,
                      }),
                    ),
                    (office ? React.createElement(
                      "button",
                      {
                        onClick: () => oES(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.purple,
                        },
                        title: "Edit Student",
                      },
                      React.createElement(UserCheck, {
                        size: 13,
                      }),
                    ) : null),
                    (office ? React.createElement(
                      "button",
                      {
                        onClick: () => oAddSibling(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.cyan,
                        },
                        title: "Add Sibling (same family info)",
                      },
                      React.createElement(UserPlus, {
                        size: 13,
                      }),
                    ) : null),
                    React.createElement(
                      "button",
                      {
                        onClick: () => oP(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.success,
                        },
                        title: "Log Progress",
                      },
                      React.createElement(Edit2, {
                        size: 13,
                      }),
                    ),
                    s.status === "active" &&
                      (office ? React.createElement(
                        "button",
                        {
                          onClick: () => oL(s),
                          style: {
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 3,
                            color: c.warn,
                          },
                          title: "Apply Leave",
                        },
                        React.createElement(Coffee, {
                          size: 13,
                        }),
                      ) : null),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    tab === "progress" &&
      React.createElement(LLQADailyProgress, { students: act, bc: bc, onLog: oP }), // v73: today's classes and the latest lessons
    tab === "attendance" &&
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
                padding: 18,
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
              "Attendance — last 30 days", // v73
            ),
            React.createElement(
              ResponsiveContainer,
              {
                width: "100%",
                height: 200,
              },
              React.createElement(
                BarChart,
                {
                  data: llqaAttBuckets(act).data, // v73: each student's last 30 days, from the class records
                },
                React.createElement(CartesianGrid, {
                  strokeDasharray: "3 3",
                  stroke: c.border,
                }),
                React.createElement(XAxis, {
                  dataKey: "r",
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
                    dataKey: "n",
                    radius: [4, 4, 0, 0],
                  },
                  [c.success, c.accent, c.warn, c.warn, c.danger].map(
                    (col, i) =>
                      React.createElement(Cell, {
                        key: i,
                        fill: col,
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
                  margin: "0 0 10px",
                  fontSize: 13,
                  fontWeight: 600,
                },
              },
              "Students by State",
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
              sg.map(([st, cnt]) =>
                React.createElement(
                  "div",
                  {
                    key: st,
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      background: c.bgDeep,
                      borderRadius: 6,
                      padding: "6px 10px",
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
                    st,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.accent,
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
        React.createElement(LLQAQuickMark, { students: act }), // v73: today's classes, each marked on its own
      ),
    tab === "monthlySheet" &&
      React.createElement(MonthlyAttendanceGrid, {
        students: sts,
        setStudents: setSts,
      }),
    tab === "leaves" &&
      React.createElement(
        React.Fragment,
        null,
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
            icon: Coffee,
            label: "On Leave",
            value: onLv.length,
            color: c.warn,
          }),
          React.createElement(SC, {
            icon: UserX,
            label: "Quit",
            value: qt.length,
            color: c.danger,
          }),
          React.createElement(SC, {
            icon: Users,
            label: "Active",
            value: act.length,
            color: c.success,
          }),
        ),
        plan.length > 0 &&
          React.createElement(
            "div",
            { style: { marginBottom: 14 } },
            React.createElement("h4", { style: { color: c.text, fontSize: 13, margin: "0 0 10px", fontWeight: 600 } }, "Planned leave (", plan.length, ")"),
            React.createElement(
              "div",
              { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 10 } },
              plan.map((x) => ({ x, s: x.s })).map(({ x, s }) =>
                React.createElement(
                  "div",
                  { key: s.id + "|" + x.at, style: { background: c.bgCard, border: "1px solid " + llqaAlpha(c.accent, "44"), borderRadius: 8, padding: "12px 14px" } },
                  React.createElement("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 6 } }, React.createElement("span", { style: { color: c.text, fontWeight: 600, fontSize: 12 } }, s.name), React.createElement(Badge, { text: x.type || "Leave", color: "accent" })),
                  React.createElement("div", { style: { fontSize: 11, color: c.text, marginBottom: 3 } }, llqaRangeLabel(x.from, x.to) + (x.to ? "" : " on, no last day"), React.createElement("span", { style: { color: c.textSec } }, " (their days)")),
                  React.createElement("div", { style: { fontSize: 10, color: c.textSec, marginBottom: 6 } }, llqaTeacherText(s, "") + " · " + llqaCourseOf(s) + (x.reason ? " · " + x.reason : "")),
                  office ? React.createElement("div", { style: { display: "flex", gap: 6 } }, llqaMini("Change the days", () => oL(s, x), { key: "c", tone: "accent" }), llqaMini("Cancel the leave", () => cancelLv(x), { key: "x", tone: "danger" })) : null,
                ),
              ),
            ),
          ),
        onLv.length > 0 &&
          React.createElement(
            "div",
            {
              style: {
                marginBottom: 14,
              },
            },
            React.createElement(
              "h4",
              {
                style: {
                  color: c.text,
                  fontSize: 13,
                  margin: "0 0 10px",
                  fontWeight: 600,
                },
              },
              "On Leave (",
              onLv.length,
              ")",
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
              onLv.map((s) =>
                React.createElement(
                  "div",
                  {
                    key: s.id,
                    style: {
                      background: c.bgCard,
                      border: "1px solid " + llqaAlpha(c.warn, "44"),
                      borderRadius: 8,
                      padding: "12px 14px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 6,
                      },
                    },
                    React.createElement(
                      "span",
                      {
                        style: {
                          color: c.text,
                          fontWeight: 600,
                          fontSize: 12,
                        },
                      },
                      s.name,
                      " (",
                      s.age,
                      ")",
                    ),
                    React.createElement(Badge, {
                      text: s.lvType || "On Leave",
                      color: "warn",
                    }),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontSize: 10,
                        color: c.textSec,
                        marginBottom: 3,
                      },
                    },
                    "Teacher: ",
                    llqaTeacherText(s, ""),
                    " \xB7 ",
                    s.course,
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontSize: 10,
                        color: c.textSec,
                        marginBottom: 3,
                      },
                    },
                    "From (their days): ",
                    React.createElement(
                      "span",
                      {
                        style: {
                          color: c.warn,
                        },
                      },
                      s.lvFrom || "—",
                    ),
                    " \u2192 To: ",
                    React.createElement(
                      "span",
                      {
                        style: {
                          color: c.warn,
                        },
                      },
                      s.lvTo || "TBD",
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontSize: 10,
                        color: c.textSec,
                        marginBottom: 3,
                      },
                    },
                    "Reason: ",
                    s.lvReason || s.notes || "Not specified",
                  ),
                  s.fu1 &&
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 9,
                          color: c.cyan,
                          marginBottom: 2,
                        },
                      },
                      "Follow-up 1: ",
                      s.fu1,
                    ),
                  s.fu2 &&
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 9,
                          color: c.cyan,
                          marginBottom: 4,
                        },
                      },
                      "Follow-up 2: ",
                      s.fu2,
                    ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        gap: 6,
                        marginTop: 4,
                      },
                    },
                    office && !s.feeHold && s.lvType !== "Fee hold" ? llqaMini("Change the days", () => oL(s, { at: -1, from: s.lvFrom || "", to: s.lvTo || "", type: s.lvType || "", reason: s.lvReason || "" }), { key: "ch", title: "Another first or last day" }) : null, // v100
                    (office ? React.createElement(
                      "button",
                      {
                        onClick: () => resume(s.id),
                        style: {
                          background: c.successBg,
                          border: "1px solid " + llqaAlpha(c.success, "44"),
                          borderRadius: 5,
                          cursor: "pointer",
                          padding: "4px 10px",
                          color: c.success,
                          fontSize: 10,
                          fontWeight: 600,
                        },
                      },
                      "Resume",
                    ) : null),
                    (office ? React.createElement(
                      "button",
                      {
                        onClick: () => oQ(s),
                        style: {
                          background: c.dangerBg,
                          border: "1px solid " + llqaAlpha(c.danger, "44"),
                          borderRadius: 5,
                          cursor: "pointer",
                          padding: "4px 10px",
                          color: c.danger,
                          fontSize: 10,
                          fontWeight: 600,
                        },
                      },
                      "Mark Quit",
                    ) : null),
                  ),
                ),
              ),
            ),
          ),
        qt.length > 0 &&
          React.createElement(
            "div",
            null,
            React.createElement(
              "h4",
              {
                style: {
                  color: c.text,
                  fontSize: 13,
                  margin: "0 0 10px",
                  fontWeight: 600,
                },
              },
              "Quit (",
              qt.length,
              ")",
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
                    fontSize: 11,
                  },
                },
                React.createElement(
                  "thead",
                  null,
                  React.createElement(
                    "tr",
                    null,
                    [
                      "Student",
                      "Parent",
                      "Course",
                      "Teacher",
                      "Date",
                      "Reason",
                      "",
                    ].map((h) =>
                      React.createElement(
                        "th",
                        {
                          key: h,
                          style: {
                            padding: "9px 8px",
                            textAlign: "left",
                            color: c.textSec,
                            fontWeight: 600,
                            fontSize: 9,
                            textTransform: "uppercase",
                            borderBottom: "1px solid " + c.border,
                            background: c.bgDeep,
                          },
                        },
                        h,
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  "tbody",
                  null,
                  qt.map((s, i) =>
                    React.createElement(
                      "tr",
                      {
                        key: s.id,
                        style: {
                          borderBottom: "1px solid " + c.border,
                          background: i % 2 ? llqaAlpha(c.bgDeep, "88") : "transparent",
                        },
                      },
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            fontWeight: 600,
                          },
                        },
                        React.createElement("div", null, s.name),
                        s.family
                          ? React.createElement(
                              "div",
                              {
                                style: {
                                  display: "inline-block",
                                  fontSize: 9,
                                  padding: "1px 6px",
                                  borderRadius: 8,
                                  background: c.accentBg,
                                  color: c.accent,
                                  marginTop: 3,
                                  fontWeight: 500,
                                },
                              },
                              llqaLabel("\uD83D\uDC65 " + s.family),
                            )
                          : null,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            color: c.textSec,
                            fontSize: 10,
                          },
                        },
                        s.parent,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                          },
                        },
                        React.createElement(Badge, {
                          text: s.course,
                          color: "accent",
                        }),
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            color: c.textSec,
                            fontSize: 10,
                          },
                        },
                        llqaTeacherText(s, ""),
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            color: c.danger,
                          },
                        },
                        s.qDate || s.lastDate,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            color: c.textSec,
                          },
                        },
                        s.qReason || s.notes,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                          },
                        },
                        (office ? React.createElement(
                          "button",
                          {
                            onClick: () => resume(s.id),
                            style: {
                              background: c.successBg,
                              border: "1px solid " + llqaAlpha(c.success, "44"),
                              borderRadius: 4,
                              cursor: "pointer",
                              padding: "3px 8px",
                              color: c.success,
                              fontSize: 9,
                              fontWeight: 600,
                            },
                          },
                          "Re-enroll",
                        ) : null),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ),
    modal &&
      modal.type === "view" &&
      React.createElement(StudentDetailC, {
        s: modal.data,
        onClose: () => setModal(null),
        teacherFeedback: teacherFeedback,
        onP: () => {
          const s = modal.data;
          setModal(null);
          oP(s);
        },
        pp: pp,
        bc: bc,
      }),
    modal &&
      modal.type === "applyLv" &&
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
              width: 440,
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
              pf._was ? "Change the leave \u2014 " : "Apply Leave \u2014 ",
              modal.data.name,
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
          React.createElement(Inp, {
            label: "Leave Type *",
            value: pf.lvType || "",
            onChange: (v) =>
              setPf({
                ...pf,
                lvType: v,
              }),
            options: SLEAVE,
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
              label: "From *",
              value: pf.lvFrom || "",
              onChange: (v) =>
                setPf({
                  ...pf,
                  lvFrom: v,
                }),
              type: "date",
            }),
            React.createElement(Inp, {
              label: "Last day", // v99: (it said "Return", and the class of that day was off too)
              value: pf.lvTo || "",
              onChange: (v) =>
                setPf({
                  ...pf,
                  lvTo: v,
                }),
              type: "date",
            }),
          ),
          // v99: the leave counts on the family's own days: which classes that is
          React.createElement("div", { style: { color: c.textSec, fontSize: 11, lineHeight: 1.5, margin: "-2px 0 12px" } }, llqaLeaveClsText(modal.data, pf.lvFrom, pf.lvTo)),
          React.createElement(Inp, {
            label: "Reason",
            value: pf.lvReason || "",
            onChange: (v) =>
              setPf({
                ...pf,
                lvReason: v,
              }),
            placeholder: "Reason for leave...",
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
                onClick: saveLv,
                icon: Coffee,
              },
              "Apply Leave",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "addNew" &&
      React.createElement(StudentFormModal, {
        pf: pf,
        setPf: setPf,
        sts: sts,
        appTeachers: appTeachers,
        onSave: saveNew,
        onClose: () => setModal(null),
      }),
  );
};
