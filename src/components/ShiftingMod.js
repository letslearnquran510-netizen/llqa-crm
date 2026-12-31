const ShiftingMod = ({
  teachers,
  setTeachers,
  students,
  setStudents,
  teamLeads,
  shifts: propShifts,
  setShifts: propSetShifts,
}) => {
  const office = llqaCanManage(); // v93: a teacher sees the moves of their students; the office makes and follows them up
  const shifts = propShifts || [];
  const setShifts = propSetShifts || (() => {});
  const [tab, setTab] = useState("list");
  const [search, setSearch] = useState("");
  const [fReason, setFReason] = useState("all");
  const [fSps, setFSps] = useState("all");
  const [fDate, setFDate] = useState("all");
  const [modal, setModal] = useState(null);
  const [f, setF] = useState({});
  React.useEffect(() => {
    // v78: a teacher who is leaving — their students to move
    const go = () => {
      const w = llqaShiftTake();
      if (!w) return;
      setF({ fromT: "", bulkFromT: w, reason: "Teacher Resigned", date: todayPK() });
      setModal({ type: "bulk" });
    };
    go();
    window.addEventListener("llqa-want", go);
    return () => window.removeEventListener("llqa-want", go);
  }, []);
  const today = new Date();
  const filtered = useMemo(() => {
    let d = shifts;
    if (search)
      d = d.filter((s) =>
        [s.student, s.lead, s.fromT, s.toT, s.reason].some((v) =>
          String(v).toLowerCase().includes(search.toLowerCase()),
        ),
      );
    if (fReason !== "all")
      d = d.filter((s) =>
        llqaTxt(s.reason).toLowerCase().includes(fReason.toLowerCase()),
      );
    if (fSps !== "all")
      d = d.filter((s) => (fSps === "yes" ? s.sps === "yes" || s.sps === "na" : s.sps !== "yes" && s.sps !== "na")); // v74: Not Required is done
    if (fDate === "week")
      d = d.filter(
        (s) => (today - new Date(s.date)) / (1000 * 60 * 60 * 24) <= 7,
      );
    if (fDate === "month")
      d = d.filter(
        (s) => (today - new Date(s.date)) / (1000 * 60 * 60 * 24) <= 30,
      );
    if (fDate === "year")
      d = d.filter(
        (s) => (today - new Date(s.date)) / (1000 * 60 * 60 * 24) <= 365,
      );
    return d.slice().sort((a, b) => llqaTxt(b.date).localeCompare(llqaTxt(a.date)));
  }, [shifts, search, fReason, fSps, fDate]);
  const stats = useMemo(() => {
    const last30 = shifts.filter(
      (s) => (today - new Date(s.date)) / (1000 * 60 * 60 * 24) <= 30,
    );
    const last7 = shifts.filter(
      (s) => (today - new Date(s.date)) / (1000 * 60 * 60 * 24) <= 7,
    );
    const pendingSps = shifts.filter((s) => s.sps !== "yes" && s.sps !== "na").length; // v74
    const pendingFb = shifts.filter((s) => !s.feedback).length;
    return {
      total: shifts.length,
      last30: last30.length,
      last7: last7.length,
      pendingSps,
      pendingFb,
    };
  }, [shifts]);
  const rc = useMemo(() => {
    const g = {};
    shifts.forEach((s) => {
      const why = String(s.reason || "");
      const k = why.includes("Resign")
        ? "Resignation"
        : why.includes("Terminated") || why.includes("Fired")
          ? "Terminated"
          : why.includes("Leave") || why.includes("sick")
            ? "Leave/Sick"
            : why.includes("Ramadan")
              ? "Ramadan"
              : why.includes("Time")
                ? "Time Change"
                : why.includes("Parent") || why.includes("Request")
                  ? "Parent Req"
                  : "Other";
      g[k] = (g[k] || 0) + 1;
    });
    return Object.entries(g).sort((a, b) => b[1] - a[1]);
  }, [shifts]);
  const tT = useMemo(() => {
    const out = {},
      inn = {};
    // v93: a change of time only is not a student given away and received; a move of two teachers' classes counts for each
    shifts.forEach((s) => {
      const a = String(s.fromT || "").split(", ").filter(Boolean), b = String(s.toT || "").split(", ").filter(Boolean);
      a.filter((x) => !b.includes(x)).forEach((x) => (out[x] = (out[x] || 0) + 1));
      b.filter((x) => !a.includes(x)).forEach((x) => (inn[x] = (inn[x] || 0) + 1));
    });
    return {
      top_out: Object.entries(out)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
      top_in: Object.entries(inn)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
    };
  }, [shifts]);
  const monthly = useMemo(() => {
    const g = {};
    shifts.forEach((s) => {
      const m = String(s.date || "").substring(0, 7);
      g[m] = (g[m] || 0) + 1;
    });
    return Object.entries(g)
      .sort()
      .slice(-12)
      .map(([m, n]) => ({
        month: llqaYmName(m).slice(0, 3) + " " + m.slice(2, 4), // v100
        count: n,
      }));
  }, [shifts]);
  // v74: the move goes through Change classes (the booking engine); the record is written by itself with the reason
  const oNew = () => llqaOpen("shiftNew", {});
  const oEdit = (s) => {
    setF(llqaFormOpen(s));
    setModal({
      type: "edit",
      data: s,
    });
  };
  const oView = (s) =>
    setModal({
      type: "view",
      data: s,
    });
  const oDel = (s) =>
    setModal({
      type: "delete",
      data: s,
    });
  const oBulk = () => {
    setF({
      fromT: "",
      reason: "",
      date: todayPK(),
    });
    setModal({
      type: "bulk",
    });
  };
  // v93: a move the CRM recorded itself says what happened in the Timetable (what was typed over it was dropped when saving)
  const locked = modal && modal.type === "edit" && modal.data && modal.data.auto ? "The CRM recorded this move from the Timetable: the student, the teachers and the times stay as they are." : "";
  const save = () => {
    // v103: the day and the reason have a * too, and were saved empty (not asked for a move the CRM recorded by itself)
    const miss = llqaNeed([[!locked && !llqaIsDay(f.date), "Shifting Date", "Choose the day of the move."], [!f.student, "Student Name", "Write the student's name."], [!f.fromT, "Current Teacher", "Choose the teacher before."], [!f.toT, "New Teacher", "Choose the new teacher."], [!locked && !f.reason, "Reason", "Choose the reason."]]);
    if (miss) return llqaSay(miss); // v100: Save did nothing, without a word
    // v74: classes are moved with Change classes and Move students; this window edits the record only. (v93: the code from
    // before that, which moved classes by the student's name, is gone.)
    // v93: only what was changed; a handover already conveyed stays conveyed (any edit put it back to "Pending")
    const sps = (v) => (v === "Conveyed" || v === "yes" ? "yes" : v === "Not Required" || v === "na" ? "na" : "no");
    if (!shifts.some((s) => s.id === modal.data.id)) return alert(LLQA_GONE_TEXT);
    setShifts((prev) =>
      (prev || []).map((s) => {
        if (s.id !== modal.data.id) return s;
        const g = llqaFormNow(f, s);
        return { ...s, ...g, ...(s.auto ? { student: s.student, fromT: s.fromT, toT: s.toT, fromTime: s.fromTime, toTime: s.toTime } : {}), sps: sps(g.sps) };
      }),
    );
    setModal(null);
  };
  const del = () => {
    // v74: deleting a record never moves classes
    setShifts(shifts.filter((s) => s.id !== modal.data.id));
    setModal(null);
  };
  // v100: newest first ("Recent" showed the oldest 25 once there were more), and the rest on request
  const [moreN, setMoreN] = useState(24);
  const newest = useMemo(() => shifts.slice().sort((a, b) => llqaTxt(b.date).localeCompare(llqaTxt(a.date)) || (Number(b.id) || 0) - (Number(a.id) || 0)), [shifts]);
  const moreBtn = (n) => (n > moreN ? React.createElement("div", { key: "more", style: { margin: "10px 0" } }, llqaMini("Show " + Math.min(24, n - moreN) + " more of " + n, () => setMoreN(moreN + 24), { key: "b", big: true })) : null);
  const markSps = (id) =>
    setShifts(
      shifts.map((s) =>
        s.id === id
          ? {
              ...s,
              sps: "yes",
            }
          : s,
      ),
    );
  const markFb = (id, fb) =>
    setShifts(
      shifts.map((s) =>
        s.id === id
          ? {
              ...s,
              feedback: fb,
            }
          : s,
      ),
    );
  const rColor = (why) =>
    llqaTxt(why).includes("Resign") || llqaTxt(why).includes("Terminated") || llqaTxt(why).includes("Fired")
      ? "danger"
      : llqaTxt(why).includes("Ramadan")
        ? "purple"
        : llqaTxt(why).includes("Leave") || llqaTxt(why).includes("sick")
          ? "warn"
          : llqaTxt(why).includes("Parent") || llqaTxt(why).includes("Request")
            ? "accent"
            : "cyan";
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
        stats.total,
        " total shifts \xB7 ",
        stats.last30,
        " last month \xB7 ",
        stats.pendingSps,
        " SPS pending",
      ),
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            gap: 8,
          },
        },
        (office ? React.createElement(
          Btn,
          {
            icon: Plus,
            onClick: oNew,
          },
          "New Shift",
        ) : null),
        (office ? React.createElement(
          Btn,
          {
            variant: "outline",
            icon: ArrowRightLeft,
            onClick: oBulk,
          },
          "Bulk Shift",
        ) : null),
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
        icon: ArrowRightLeft,
        label: "Total Shifts",
        value: stats.total,
        color: c.accent,
      }),
      React.createElement(SC, {
        icon: TrendingUp,
        label: "Last 30 Days",
        value: stats.last30,
        color: c.success,
      }),
      React.createElement(SC, {
        icon: Clock,
        label: "Last 7 Days",
        value: stats.last7,
        color: c.cyan,
      }),
      React.createElement(SC, {
        icon: AlertTriangle,
        label: "SPS Pending",
        value: stats.pendingSps,
        color: c.warn,
      }),
      React.createElement(SC, {
        icon: Coffee,
        label: "Feedback Pending",
        value: stats.pendingFb,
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
        ["list", "Shift Registry"],
        ["analytics", "Analytics"],
        ["pending", "SPS & Feedback"],
        ["timeline", "Timeline"],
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
              placeholder: "Search student, teacher, lead, reason...",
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
              value: fDate,
              onChange: (e) => setFDate(e.target.value),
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
              "All Dates",
            ),
            React.createElement(
              "option",
              {
                value: "week",
              },
              "Last 7 days",
            ),
            React.createElement(
              "option",
              {
                value: "month",
              },
              "Last 30 days",
            ),
            React.createElement(
              "option",
              {
                value: "year",
              },
              "Last year",
            ),
          ),
          React.createElement(
            NativeSelectWrapper,
            {
              value: fReason,
              onChange: (e) => setFReason(e.target.value),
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
              "All Reasons",
            ),
            React.createElement(
              "option",
              {
                value: "Resign",
              },
              "Resignations",
            ),
            React.createElement(
              "option",
              {
                value: "Ramadan",
              },
              "Ramadan",
            ),
            React.createElement(
              "option",
              {
                value: "Time",
              },
              "Time Change",
            ),
            React.createElement(
              "option",
              {
                value: "Parent",
              },
              "Parent Request",
            ),
            React.createElement(
              "option",
              {
                value: "Leave",
              },
              "Leave/Sick",
            ),
          ),
          React.createElement(
            NativeSelectWrapper,
            {
              value: fSps,
              onChange: (e) => setFSps(e.target.value),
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
              "All SPS",
            ),
            React.createElement(
              "option",
              {
                value: "yes",
              },
              "Conveyed",
            ),
            React.createElement(
              "option",
              {
                value: "no",
              },
              "Pending",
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
                  "Date",
                  "Student",
                  "Lead",
                  "Transfer",
                  "Reason",
                  "SPS",
                  "Feedback",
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
              !filtered.length && llqaEmptyRow(shifts.length ? "No class shift matches this search or filter" : "No class shifts yet", shifts.length ? "Clear the search or pick other filters." : "When a student moves to another teacher or time (\u201cNew Shift\u201d), it is recorded here with the reason."), // v70
              filtered.map((s, i) =>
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
                        color: c.accent,
                        fontSize: 10,
                        whiteSpace: "nowrap",
                      },
                    },
                    s.date,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                        fontWeight: 600,
                      },
                    },
                    s.student,
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 9,
                          color: c.textSec,
                        },
                      },
                      s.lead,
                    ),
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
                    s.fromLead,
                    " \u2192 ",
                    s.toLead,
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
                          fontSize: 10,
                        },
                      },
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.danger,
                            fontWeight: 600,
                          },
                        },
                        s.fromT,
                      ),
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.textMuted,
                            fontSize: 9,
                          },
                        },
                        llqaTimeText(s.fromTime) || s.fromTime, // v99: readable ("Tue|0530 PM")
                      ),
                      React.createElement(ArrowRightLeft, {
                        size: 10,
                        color: c.accent,
                      }),
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.success,
                            fontWeight: 600,
                          },
                        },
                        s.toT,
                      ),
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.textMuted,
                            fontSize: 9,
                          },
                        },
                        llqaTimeText(s.toTime) || s.toTime, // v99: readable ("Tue|0530 PM")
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
                    React.createElement(Badge, {
                      text:
                        llqaTxt(s.reason).length > 20
                          ? s.reason.substring(0, 18) + ".."
                          : llqaTxt(s.reason),
                      color: rColor(s.reason),
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    s.sps === "yes"
                      ? React.createElement(Badge, {
                          text: "Conveyed",
                          color: "success",
                        })
                      : (office ? React.createElement(
                          "button",
                          {
                            onClick: () => markSps(s.id),
                            style: {
                              background: c.warnBg,
                              border: "1px solid " + llqaAlpha(c.warn, "44"),
                              borderRadius: 4,
                              cursor: "pointer",
                              padding: "3px 6px",
                              color: c.warn,
                              fontSize: 9,
                              fontWeight: 600,
                            },
                          },
                          "Mark Done",
                        ) : null),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px",
                      },
                    },
                    s.feedback
                      ? React.createElement(Badge, {
                          text:
                            s.feedback.length > 15
                              ? s.feedback.substring(0, 13) + ".."
                              : s.feedback,
                          color:
                            s.feedback.includes("Satisfied") &&
                            !s.feedback.includes("Not")
                              ? "success"
                              : s.feedback.includes("Not")
                                ? "danger"
                                : "warn",
                        })
                      : React.createElement(
                          "span",
                          {
                            style: {
                              color: c.textMuted,
                              fontSize: 9,
                            },
                          },
                          "\u2014",
                        ),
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
                        title: "View",
                        onClick: () => oView(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.accent,
                        },
                      },
                      React.createElement(Eye, {
                        size: 13,
                      }),
                    ),
                    (office ? React.createElement(
                      "button",
                      {
                        title: "Edit",
                        onClick: () => oEdit(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.warn,
                        },
                      },
                      React.createElement(Edit2, {
                        size: 13,
                      }),
                    ) : null),
                    (office ? React.createElement(
                      "button",
                      {
                        title: "Delete",
                        onClick: () => oDel(s),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.danger,
                        },
                      },
                      React.createElement(Trash2, {
                        size: 13,
                      }),
                    ) : null),
                  ),
                ),
              ),
            ),
          ),
        ),
        React.createElement(
          "p",
          {
            style: {
              color: c.textMuted,
              fontSize: 10,
              marginTop: 6,
            },
          },
          "Showing ",
          filtered.length,
          " of ",
          shifts.length,
          " shifts",
        ),
      ),
    tab === "analytics" && !shifts.length && llqaEmptyState({ key: "shifts-none", icon: "arrow-right-left", title: "No class shifts yet", text: "When a student moves to another teacher or time (\u201cNew Shift\u201d), it is recorded here with the reason. The analytics, SPS and feedback lists and the timeline are built from those records." }), // v70
    tab === "analytics" && shifts.length > 0 &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "2fr 1fr",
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
              "Monthly Shift Volume (Last 12 months)",
            ),
            React.createElement(
              ResponsiveContainer,
              {
                width: "100%",
                height: 220,
              },
              React.createElement(
                AreaChart,
                {
                  data: monthly,
                },
                React.createElement(CartesianGrid, {
                  strokeDasharray: "3 3",
                  stroke: c.border,
                }),
                React.createElement(XAxis, {
                  dataKey: "month",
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
                React.createElement(Area, {
                  type: "monotone",
                  dataKey: "count",
                  stroke: c.accent,
                  fill: c.accentBg,
                  strokeWidth: 2,
                }),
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
              "Reason Breakdown",
            ),
            React.createElement(
              ResponsiveContainer,
              {
                width: "100%",
                height: 220,
              },
              React.createElement(
                PieChart,
                null,
                React.createElement(
                  Pie,
                  {
                    data: rc.map(([k, v]) => ({
                      name: k,
                      value: v,
                    })),
                    cx: "50%",
                    cy: "50%",
                    outerRadius: 70,
                    innerRadius: 38,
                    dataKey: "value",
                    label: ({ name, percent }) =>
                      name + " " + (percent * 100).toFixed(0) + "%",
                    fontSize: 8,
                  },
                  rc.map((_, i) =>
                    React.createElement(Cell, {
                      key: i,
                      fill: CC[i % CC.length],
                    }),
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
              "Top Losing Teachers (Students Transferred Away)",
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
              tT.top_out.map(([name, cnt], i) =>
                React.createElement(
                  "div",
                  {
                    key: i,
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
                    name,
                  ),
                  React.createElement(PBar, {
                    value: cnt,
                    max: tT.top_out[0][1],
                    color: c.danger,
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.danger,
                        fontSize: 11,
                        fontWeight: 700,
                        minWidth: 20,
                        textAlign: "right",
                      },
                    },
                    cnt,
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
              "Top Receiving Teachers (Students Transferred To)",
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
              tT.top_in.map(([name, cnt], i) =>
                React.createElement(
                  "div",
                  {
                    key: i,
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
                    name,
                  ),
                  React.createElement(PBar, {
                    value: cnt,
                    max: tT.top_in[0][1],
                    color: c.success,
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.success,
                        fontSize: 11,
                        fontWeight: 700,
                        minWidth: 20,
                        textAlign: "right",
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
    tab === "pending" && !shifts.length && llqaEmptyState({ key: "shifts-none", icon: "arrow-right-left", title: "No class shifts yet", text: "When a student moves to another teacher or time (\u201cNew Shift\u201d), it is recorded here with the reason. The analytics, SPS and feedback lists and the timeline are built from those records." }), // v70
    tab === "pending" && shifts.length > 0 &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "div",
          {
            style: {
              marginBottom: 16,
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
            "SPS Pending (",
            shifts.filter((s) => s.sps !== "yes" && s.sps !== "na").length, // v74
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
            newest
              .filter((s) => s.sps !== "yes" && s.sps !== "na") // v74
              .slice(0, moreN)
              .map((s) =>
                React.createElement(
                  "div",
                  {
                    key: s.id,
                    style: {
                      background: c.bgCard,
                      border: "1px solid " + llqaAlpha(c.warn, "44"),
                      borderRadius: 8,
                      padding: "10px 12px",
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
                          fontWeight: 600,
                          fontSize: 12,
                        },
                      },
                      s.student,
                    ),
                    React.createElement(
                      "span",
                      {
                        style: {
                          color: c.textMuted,
                          fontSize: 10,
                        },
                      },
                      s.date,
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontSize: 10,
                        color: c.textSec,
                        marginBottom: 4,
                      },
                    },
                    "Lead: ",
                    s.lead,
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
                    React.createElement(
                      "span",
                      {
                        style: {
                          color: c.danger,
                        },
                      },
                      s.fromT,
                    ),
                    " \u2192 ",
                    React.createElement(
                      "span",
                      {
                        style: {
                          color: c.success,
                        },
                      },
                      s.toT,
                    ),
                  ),
                  (office ? React.createElement(
                    "button",
                    {
                      onClick: () => markSps(s.id),
                      style: {
                        background: c.successBg,
                        border: "1px solid " + llqaAlpha(c.success, "44"),
                        borderRadius: 5,
                        cursor: "pointer",
                        padding: "4px 10px",
                        color: c.success,
                        fontSize: 10,
                        fontWeight: 600,
                        width: "100%",
                      },
                    },
                    "Mark SPS Conveyed",
                  ) : null),
                ),
              ),
          ),
          moreBtn(newest.filter((x) => x.sps !== "yes" && x.sps !== "na").length), // v100
        ),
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
            "Awaiting Feedback (",
            shifts.filter((s) => !s.feedback || s.feedback === "Pending")
              .length,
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
                  ["Date", "Student", "From", "To", "Quick Action"].map((h) =>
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
                llqaEmptyRow("No feedback waiting", "Class shifts still waiting for the parent\u2019s feedback show here."), // v70: shows only when the table is empty
                newest
                  .filter((s) => !s.feedback || s.feedback === "Pending")
                  .slice(0, moreN)
                  .map((s, i) =>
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
                            color: c.accent,
                            fontSize: 10,
                          },
                        },
                        s.date,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            fontWeight: 600,
                          },
                        },
                        s.student,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            color: c.danger,
                            fontSize: 10,
                          },
                        },
                        s.fromT,
                      ),
                      React.createElement(
                        "td",
                        {
                          style: {
                            padding: "8px",
                            color: c.success,
                            fontSize: 10,
                          },
                        },
                        s.toT,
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
                              gap: 3,
                            },
                          },
                          (office ? React.createElement(
                            "button",
                            {
                              onClick: () => markFb(s.id, "Satisfied"),
                              style: {
                                background: c.successBg,
                                border: "1px solid " + llqaAlpha(c.success, "44"),
                                borderRadius: 4,
                                cursor: "pointer",
                                padding: "3px 6px",
                                color: c.success,
                                fontSize: 9,
                                fontWeight: 600,
                              },
                            },
                            "Satisfied",
                          ) : null),
                          (office ? React.createElement(
                            "button",
                            {
                              onClick: () => markFb(s.id, "Not Satisfied"),
                              style: {
                                background: c.dangerBg,
                                border: "1px solid " + llqaAlpha(c.danger, "44"),
                                borderRadius: 4,
                                cursor: "pointer",
                                padding: "3px 6px",
                                color: c.danger,
                                fontSize: 9,
                                fontWeight: 600,
                              },
                            },
                            "Not Satisfied",
                          ) : null),
                          (office ? React.createElement(
                            "button",
                            {
                              onClick: () => markFb(s.id, "On Hold"),
                              style: {
                                background: c.warnBg,
                                border: "1px solid " + llqaAlpha(c.warn, "44"),
                                borderRadius: 4,
                                cursor: "pointer",
                                padding: "3px 6px",
                                color: c.warn,
                                fontSize: 9,
                                fontWeight: 600,
                              },
                            },
                            "On Hold",
                          ) : null),
                        ),
                      ),
                    ),
                  ),
              ),
            ),
          ),
          moreBtn(newest.filter((x) => !x.feedback || x.feedback === "Pending").length), // v100
        ),
      ),
    tab === "timeline" && !shifts.length && llqaEmptyState({ key: "shifts-none", icon: "arrow-right-left", title: "No class shifts yet", text: "When a student moves to another teacher or time (\u201cNew Shift\u201d), it is recorded here with the reason. The analytics, SPS and feedback lists and the timeline are built from those records." }), // v70
    tab === "timeline" && shifts.length > 0 &&
      React.createElement(
        React.Fragment,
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
          "Recent Shift Timeline",
        ),
        React.createElement(
          "div",
          {
            style: {
              position: "relative",
              paddingLeft: 22,
            },
          },
          React.createElement("div", {
            style: {
              position: "absolute",
              left: 7,
              top: 5,
              bottom: 5,
              width: 2,
              background: c.border,
            },
          }),
          newest.slice(0, moreN).map((s, i) =>
            React.createElement(
              "div",
              {
                key: s.id,
                style: {
                  position: "relative",
                  marginBottom: 14,
                },
              },
              React.createElement("div", {
                style: {
                  position: "absolute",
                  left: -21,
                  top: 6,
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  background:
                    rColor(s.reason) === "danger"
                      ? c.danger
                      : rColor(s.reason) === "warn"
                        ? c.warn
                        : c.accent,
                  border: "3px solid " + c.bg,
                },
              }),
              React.createElement(
                "div",
                {
                  style: {
                    background: c.bgCard,
                    backdropFilter: "blur(16px)",
                    boxShadow: c.shadow3d,
                    border: "1px solid " + c.border,
                    borderRadius: 8,
                    padding: "10px 14px",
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
                        fontWeight: 600,
                        fontSize: 12,
                      },
                    },
                    s.student,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textMuted,
                        fontSize: 10,
                      },
                    },
                    s.date,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      marginBottom: 3,
                      fontSize: 11,
                    },
                  },
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.danger,
                        fontWeight: 600,
                      },
                    },
                    s.fromT,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textMuted,
                        fontSize: 9,
                      },
                    },
                    "(",
                    llqaTimeText(s.fromTime) || s.fromTime, // v99: readable ("Tue|0530 PM")
                    ")",
                  ),
                  React.createElement(ArrowRightLeft, {
                    size: 12,
                    color: c.accent,
                  }),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.success,
                        fontWeight: 600,
                      },
                    },
                    s.toT,
                  ),
                  React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textMuted,
                        fontSize: 9,
                      },
                    },
                    "(",
                    llqaTimeText(s.toTime) || s.toTime, // v99: readable ("Tue|0530 PM")
                    ")",
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: 10,
                      color: c.textSec,
                    },
                  },
                  "Parent: ",
                  s.lead,
                  " \xB7 ",
                  s.fromLead,
                  " \u2192 ",
                  s.toLead,
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 6,
                      marginTop: 5,
                      flexWrap: "wrap",
                    },
                  },
                  React.createElement(Badge, {
                    text:
                      llqaTxt(s.reason).length > 25
                        ? s.reason.substring(0, 23) + ".."
                        : llqaTxt(s.reason),
                    color: rColor(s.reason),
                  }),
                  s.sps === "yes" &&
                    React.createElement(Badge, {
                      text: "SPS \u2713",
                      color: "success",
                    }),
                  s.feedback &&
                    React.createElement(Badge, {
                      text: s.feedback,
                      color:
                        s.feedback.includes("Satisfied") &&
                        !s.feedback.includes("Not")
                          ? "success"
                          : s.feedback.includes("Not")
                            ? "danger"
                            : "warn",
                    }),
                ),
              ),
            ),
          ),
        ),
        moreBtn(newest.length), // v100
      ),
    modal &&
      (modal.type === "new" || modal.type === "edit") &&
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
              modal.type === "new" ? "New Class Shift" : "Edit Shift",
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
            locked ? locked + " Use “Change classes” to move classes." : "Record a class transfer from one teacher to another. Both teachers and time slots required.",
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
              label: "Shifting Date *",
              value: f.date || "",
              onChange: (v) =>
                setF({
                  ...f,
                  date: v,
                }),
              type: "date",
            }),
            React.createElement(Inp, {
              label: "Parent / Lead",
              value: f.lead || "",
              onChange: (v) =>
                setF({
                  ...f,
                  lead: v,
                }),
              placeholder: "Parent/guardian name",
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
                  letterSpacing: 0.5,
                },
              },
              "Student Name * \u2014 " +
                (students || []).filter((s) => s.status !== "quit").length +
                " available",
            ),
            React.createElement("input", {
              list: "stuShiftOptions",
              disabled: !!locked,
              title: locked || undefined,
              value: f.student || "",
              onChange: (e) => {
                const v = e.target.value;
                const matched = (students || []).find(
                  (s) => (s.name || "").toLowerCase() === v.toLowerCase(),
                );
                if (matched) {
                  setF({
                    ...f,
                    student: v,
                    lead: matched.parent || f.lead || "",
                    fromT: matched.teacher || f.fromT || "",
                    fromTime: matched.time || f.fromTime || "",
                    fromLead: (() => {
                      const tt = (teachers || []).find(
                        (t) => t.name === matched.teacher,
                      );
                      return tt
                        ? tt.teamLead || f.fromLead || ""
                        : f.fromLead || "";
                    })(),
                  });
                } else {
                  setF({
                    ...f,
                    student: v,
                  });
                }
              },
              placeholder: "Type or pick student",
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
                id: "stuShiftOptions",
              },
              (students || [])
                .filter((s) => s.status !== "quit")
                .map((s) =>
                  React.createElement("option", {
                    key: s.id,
                    value: s.name,
                    label:
                      s.name +
                      (s.parent ? " (parent: " + s.parent + ")" : "") +
                      " \u2014 " +
                      (s.teacher || "unassigned") +
                      (s.time ? " \u00B7 " + s.time : ""),
                  }),
                ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                background: c.dangerBg,
                borderRadius: 8,
                padding: "6px 10px",
                marginBottom: 8,
                color: c.danger,
                fontSize: 10,
                fontWeight: 600,
              },
            },
            "FROM (Current Teacher)",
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
                "Current Teacher *",
              ),
              React.createElement(
                NativeSelectWrapper,
                {
                  disabled: !!locked,
                  title: locked,
                  value: f.fromT || "",
                  onChange: (e) => {
                    const v = e.target.value;
                    const tt = (teachers || []).find((t) => t.name === v);
                    setF({
                      ...f,
                      fromT: v,
                      fromLead: tt
                        ? tt.teamLead || f.fromLead || ""
                        : f.fromLead || "",
                    });
                  },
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
                },
                React.createElement(
                  "option",
                  {
                    value: "",
                  },
                  "-- Select Current Teacher --",
                ),
                (teachers || [])
                  .filter(
                    (t) =>
                      t.status !== "resigned" &&
                      t.status !== "quit" &&
                      t.status !== "terminated",
                  )
                  .map((t) => {
                    const cf = computeFree(t);
                    const booked = cf.total - cf.free;
                    return React.createElement(
                      "option",
                      {
                        key: t.id,
                        value: t.name,
                      },
                      t.name +
                        " \u2014 " +
                        booked +
                        " booked" +
                        (t.location ? " (" + t.location + ")" : ""),
                    );
                  }),
              ),
            ),
            React.createElement(Inp, {
              label: "Current Time",
              disabled: locked,
              value: f.fromTime || "",
              onChange: (v) =>
                setF({
                  ...f,
                  fromTime: v,
                }),
              placeholder: "e.g. 0400 PM",
            }),
            React.createElement(Inp, {
              label: "Current Lead",
              value: f.fromLead || "",
              onChange: (v) =>
                setF({
                  ...f,
                  fromLead: v,
                }),
              options: ["ALL", ...(teamLeads || []).map((tl) => tl.name)],
            }),
          ),
          React.createElement(
            "div",
            {
              style: {
                background: c.successBg,
                borderRadius: 8,
                padding: "6px 10px",
                marginBottom: 8,
                color: c.success,
                fontSize: 10,
                fontWeight: 600,
              },
            },
            "TO (New Teacher)",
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
                "New Teacher *",
              ),
              React.createElement(
                NativeSelectWrapper,
                {
                  disabled: !!locked,
                  title: locked,
                  value: f.toT || "",
                  onChange: (e) => {
                    const v = e.target.value;
                    const tt = (teachers || []).find((t) => t.name === v);
                    setF({
                      ...f,
                      toT: v,
                      toLead: tt
                        ? tt.teamLead || f.toLead || ""
                        : f.toLead || "",
                    });
                  },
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
                },
                React.createElement(
                  "option",
                  {
                    value: "",
                  },
                  "-- Select New Teacher --",
                ),
                (teachers || [])
                  .filter(
                    (t) =>
                      t.status !== "resigned" &&
                      t.status !== "quit" &&
                      t.status !== "terminated",
                  )
                  .slice()
                  .sort((a, b) => computeFree(b).free - computeFree(a).free)
                  .map((t) => {
                    const cf = computeFree(t);
                    return React.createElement(
                      "option",
                      {
                        key: t.id,
                        value: t.name,
                      },
                      t.name +
                        " \u2014 " +
                        cf.free +
                        " free slots" +
                        (t.location ? " (" + t.location + ")" : ""),
                    );
                  }),
              ),
            ),
            (() => {
              if (locked) return React.createElement(Inp, { label: "New Time", value: f.toTime || "", onChange: () => {}, disabled: locked });
              if (!f.toT)
                return React.createElement(Inp, {
                  label: "New Time",
                  value: f.toTime || "",
                  onChange: (v) =>
                    setF({
                      ...f,
                      toTime: v,
                    }),
                  placeholder: "Pick New Teacher first",
                });
              const toTeacher = (teachers || []).find((t) => t.name === f.toT);
              if (!toTeacher)
                return React.createElement(Inp, {
                  label: "New Time",
                  value: f.toTime || "",
                  onChange: (v) =>
                    setF({
                      ...f,
                      toTime: v,
                    }),
                  placeholder: "e.g. 0430 PM",
                });
              // v93: every shift the teacher works (a teacher on two shifts had "no free slots")
              const allFreeOpts = LLQABooking.freeSlots(toTeacher).map((x) => ({ value: x.day + "|" + x.slot, label: x.day + " \u00B7 " + to12h(x.slot) + " PKT" }));
              if (allFreeOpts.length === 0) {
                return React.createElement(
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
                    "New Time",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        padding: "10px 12px",
                        background: c.warnBg,
                        border: "1px solid " + llqaAlpha(c.warn, "55"),
                        borderRadius: 6,
                        color: c.warn,
                        fontSize: 11,
                      },
                    },
                    llqaLabel("\u26A0 " +
                      f.toT +
                      " has no free slots. Pick a different New Teacher."),
                  ),
                );
              }
              return React.createElement(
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
                  "New Time \u2014 " +
                    allFreeOpts.length +
                    " free slot" +
                    (allFreeOpts.length === 1 ? "" : "s"),
                ),
                React.createElement(
                  NativeSelectWrapper,
                  {
                    value: f.toTime || "",
                    onChange: (e) =>
                      setF({
                        ...f,
                        toTime: e.target.value,
                      }),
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
                  },
                  React.createElement(
                    "option",
                    {
                      value: "",
                    },
                    "-- Select Free Slot --",
                  ),
                  allFreeOpts.map((o) =>
                    React.createElement(
                      "option",
                      {
                        key: o.value,
                        value: o.value,
                      },
                      o.label,
                    ),
                  ),
                ),
              );
            })(),
            React.createElement(Inp, {
              label: "New Lead",
              value: f.toLead || "",
              onChange: (v) =>
                setF({
                  ...f,
                  toLead: v,
                }),
              options: ["ALL", ...(teamLeads || []).map((tl) => tl.name)],
            }),
          ),
          React.createElement(Inp, {
            label: locked ? "Reason" : "Reason *",
            value: f.reason || "",
            onChange: (v) =>
              setF({
                ...f,
                reason: v,
              }),
            options: SHIFT_REASONS,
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
              label: "SPS Status",
              value: f.sps === "yes" ? "Conveyed" : f.sps === "na" ? "Not Required" : f.sps === "no" ? "Pending" : f.sps || "", // v74
              onChange: (v) =>
                setF({
                  ...f,
                  sps: v,
                }),
              options: SPS_OPTS,
            }),
            React.createElement(Inp, {
              label: "Feedback",
              value: f.feedback || "",
              onChange: (v) =>
                setF({
                  ...f,
                  feedback: v,
                }),
              options: FEEDBACK_OPTS,
            }),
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
                onClick: () => setModal(null),
              },
              "Cancel",
            ),
            React.createElement(
              Btn,
              {
                onClick: save,
                icon: Check,
              },
              modal.type === "new" ? "Create Shift" : "Save Changes",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "view" &&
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
              width: 540,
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
              "Shift Details",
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
                  marginBottom: 6,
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
                "Student",
              ),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.text,
                    fontSize: 13,
                    fontWeight: 600,
                  },
                },
                modal.data.student,
              ),
            ),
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
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                  },
                },
                "Parent / Lead",
              ),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.text,
                    fontSize: 12,
                  },
                },
                modal.data.lead,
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
                "Date",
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
                modal.data.date,
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "1fr auto 1fr",
                gap: 10,
                alignItems: "center",
                marginBottom: 12,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  background: c.dangerBg,
                  border: "1px solid " + llqaAlpha(c.danger, "44"),
                  borderRadius: 8,
                  padding: "10px 12px",
                  textAlign: "center",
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
                "From",
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.danger,
                    fontSize: 14,
                    fontWeight: 700,
                  },
                },
                modal.data.fromT,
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
                llqaTimeText(modal.data.fromTime) || modal.data.fromTime, // v99: readable ("Tue|0530 PM")
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textMuted,
                    fontSize: 9,
                    marginTop: 2,
                  },
                },
                "Lead: ",
                modal.data.fromLead,
              ),
            ),
            React.createElement(ArrowRightLeft, {
              size: 24,
              color: c.accent,
            }),
            React.createElement(
              "div",
              {
                style: {
                  background: c.successBg,
                  border: "1px solid " + llqaAlpha(c.success, "44"),
                  borderRadius: 8,
                  padding: "10px 12px",
                  textAlign: "center",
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
                "To",
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.success,
                    fontSize: 14,
                    fontWeight: 700,
                  },
                },
                modal.data.toT,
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
                llqaTimeText(modal.data.toTime) || modal.data.toTime, // v99: readable ("Tue|0530 PM")
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textMuted,
                    fontSize: 9,
                    marginTop: 2,
                  },
                },
                "Lead: ",
                modal.data.toLead,
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                background: c.bgDeep,
                borderRadius: 8,
                padding: "10px 12px",
                marginBottom: 10,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  color: c.textSec,
                  fontSize: 9,
                  textTransform: "uppercase",
                  marginBottom: 4,
                },
              },
              "Reason",
            ),
            React.createElement(
              "div",
              {
                style: {
                  color: c.text,
                  fontSize: 12,
                },
              },
              modal.data.reason || "Not specified",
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
            React.createElement(
              "div",
              {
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
                "SPS",
              ),
              React.createElement(Badge, {
                text: modal.data.sps === "yes" ? "Conveyed" : modal.data.sps === "na" ? "Not Required" : "Pending", // v74
                color: modal.data.sps === "yes" ? "success" : "warn",
              }),
            ),
            React.createElement(
              "div",
              {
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
                "Feedback",
              ),
              modal.data.feedback
                ? React.createElement(Badge, {
                    text: modal.data.feedback,
                    color:
                      modal.data.feedback.includes("Satisfied") &&
                      !modal.data.feedback.includes("Not")
                        ? "success"
                        : modal.data.feedback.includes("Not")
                          ? "danger"
                          : "warn",
                  })
                : React.createElement(
                    "span",
                    {
                      style: {
                        color: c.textMuted,
                        fontSize: 10,
                      },
                    },
                    "None",
                  ),
            ),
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
                onClick: () => setModal(null),
              },
              "Close",
            ),
            (office ? React.createElement(
              Btn,
              {
                onClick: () => {
                  const d = modal.data;
                  setModal(null);
                  oEdit(d);
                },
                icon: Edit2,
              },
              "Edit",
            ) : null),
          ),
        ),
      ),
    modal &&
      modal.type === "delete" &&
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
              width: 400,
              textAlign: "center",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                width: 48,
                height: 48,
                borderRadius: 12,
                background: c.dangerBg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 12px",
              },
            },
            React.createElement(Trash2, {
              size: 22,
              color: c.danger,
            }),
          ),
          React.createElement(
            "h3",
            {
              style: {
                color: c.text,
                fontSize: 16,
                margin: "0 0 6px",
              },
            },
            "Delete Shift Record?",
          ),
          React.createElement(
            "p",
            {
              style: {
                color: c.textSec,
                fontSize: 12,
                margin: "0 0 16px",
              },
            },
            "Remove shift record for ",
            React.createElement(
              "strong",
              {
                style: {
                  color: c.text,
                },
              },
              modal.data.student,
            ),
            "? This is a historical record and cannot be recovered. The student's classes and the Timetable stay as they are.",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "center",
                gap: 10,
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
                variant: "danger",
                icon: Trash2,
                onClick: del,
              },
              "Delete",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "bulk" &&
      (() => {
        // v93: what the move will do, from the booking engine: every shift, student by student (see llqaBulkPlan)
        const plan = llqaCached("bulk:" + f.bulkFromT + ">" + f.bulkToT, [teachers, LLQAApp.ctx.students, LLQAApp.ctx.makeups, LLQAApp.ctx.covers, LLQAApp.ctx.leaves, LLQAApp.ctx.calendar], () => llqaBulkPlan(f.bulkFromT, f.bulkToT));
        const staying = new Map(plan.failed.map((x) => [String(x.s.id), x.why]));
        const fromBookings = f.bulkFromT ? plan.cells : [];
        const going = fromBookings.filter((b) => b.stu && !staying.has(String(b.stu.id))).length;
        // v74: through the booking engine — each student's classes go to the new teacher at the family's same times,
        // nothing is overwritten; a class the new teacher can't take is listed; every move is recorded with the reason
        const doBulkShift = () => {
          if (!f.bulkFromT || !f.bulkToT || !f.reason) {
            llqaSay("Please fill From Teacher, To Teacher, and Reason.", ["From Teacher", "To Teacher", "Reason"]);
            return;
          }
          if (f.bulkFromT === f.bulkToT) {
            llqaSay("From Teacher and To Teacher must be different.", ["To Teacher"]);
            return;
          }
          if (!going) {
            // v103: (the button was grey, without a word)
            const any = fromBookings.some((b) => b.stu);
            llqaSay(any ? f.bulkToT + " can't take any of these classes. The reasons stand beside them." : f.bulkFromT + " has no student classes to move.", [any ? "To Teacher" : "From Teacher"]);
            return;
          }
          if (llqaBulkMove(f.bulkFromT, f.bulkToT, { reason: f.reason, sps: f.sps, feedback: f.feedback, date: f.date })) setModal(null);
        };
        return React.createElement(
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
                width: 640,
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
                "Bulk Shift \u2014 Transfer Entire Class Load",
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
                  background: c.warnBg,
                  borderRadius: 8,
                  padding: "8px 12px",
                  marginBottom: 12,
                  color: c.warn,
                  fontSize: 11,
                  lineHeight: 1.5,
                },
              },
              "Use when a teacher resigns or leaves. ALL their booked classes will transfer to the new teacher in one operation. A student the new teacher can't take at the same times stays where they are; the list below says why.",
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "0 14px",
                  marginBottom: 12,
                },
              },
              React.createElement(
                "div",
                null,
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
                  "From Teacher (being replaced) *",
                ),
                React.createElement(
                  NativeSelectWrapper,
                  {
                    value: f.bulkFromT || "",
                    onChange: (e) =>
                      setF({
                        ...f,
                        bulkFromT: e.target.value,
                      }),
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
                  },
                  React.createElement(
                    "option",
                    {
                      value: "",
                    },
                    "-- Select From Teacher --",
                  ),
                  (teachers || []) // v78: a teacher who left with classes still booked is here too
                    .map((t) => {
                      let booked = 0; // v93: counted in the Timetable (a teacher who left counts no slots: they were missing here)
                      LLQABooking.eachBooked([t], () => booked++);
                      if (booked === 0) return null;
                      return React.createElement(
                        "option",
                        {
                          key: t.id,
                          value: t.name,
                        },
                        t.name +
                          " \u2014 " +
                          booked +
                          " booked" +
                          (t.location ? " (" + t.location + ")" : "") +
                          (t.status === "resigned" || t.status === "quit" || t.status === "terminated" ? " \u2014 left" : ""),
                      );
                    })
                    .filter(Boolean),
                ),
              ),
              React.createElement(
                "div",
                null,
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
                  "To Teacher (replacement) *",
                ),
                React.createElement(
                  NativeSelectWrapper,
                  {
                    value: f.bulkToT || "",
                    onChange: (e) =>
                      setF({
                        ...f,
                        bulkToT: e.target.value,
                      }),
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
                  },
                  React.createElement(
                    "option",
                    {
                      value: "",
                    },
                    "-- Select To Teacher --",
                  ),
                  (teachers || [])
                    .filter(
                      (t) =>
                        t.status !== "resigned" &&
                        t.status !== "quit" &&
                        t.status !== "terminated" &&
                        t.name !== f.bulkFromT,
                    )
                    .slice()
                    .sort((a, b) => computeFree(b).free - computeFree(a).free)
                    .map((t) => {
                      const cf = computeFree(t);
                      return React.createElement(
                        "option",
                        {
                          key: t.id,
                          value: t.name,
                        },
                        t.name +
                          " \u2014 " +
                          cf.free +
                          " free slots" +
                          (t.location ? " (" + t.location + ")" : ""),
                      );
                    }),
                ),
              ),
            ),
            f.bulkFromT &&
              React.createElement(
                "div",
                {
                  style: {
                    background: c.bgDeep,
                    borderRadius: 8,
                    padding: 10,
                    marginBottom: 12,
                    maxHeight: 200,
                    overflowY: "auto",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.text,
                      fontSize: 11,
                      fontWeight: 700,
                      marginBottom: 6,
                    },
                  },
                  "Classes to transfer (" + going + (going < fromBookings.length ? " of " + fromBookings.length : "") + ")",
                  fromBookings.length === 0
                    ? React.createElement(
                        "span",
                        {
                          style: {
                            color: c.textSec,
                            fontWeight: 400,
                            marginLeft: 6,
                          },
                        },
                        "\u2014 no booked classes",
                      )
                    : null,
                ),
                fromBookings.length > 0 &&
                  React.createElement(
                    "table",
                    {
                      style: {
                        width: "100%",
                        fontSize: 10,
                        borderCollapse: "collapse",
                      },
                    },
                    React.createElement(
                      "thead",
                      null,
                      React.createElement(
                        "tr",
                        {
                          style: {
                            color: c.textSec,
                            borderBottom: "1px solid " + c.border,
                          },
                        },
                        ["DAY", "PKT SLOT", "STUDENT", "COURSE", "STATUS"].map(
                          (h) =>
                            React.createElement(
                              "th",
                              {
                                key: h,
                                style: {
                                  padding: "4px 6px",
                                  textAlign: "left",
                                  fontWeight: 600,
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
                      fromBookings.map((b, i) => {
                        const why = !b.stu ? "a name only, not a student in Students: move it by hand" : staying.get(String(b.stu.id)) || "";
                        return React.createElement(
                          "tr",
                          {
                            key: i,
                            style: {
                              color: c.text,
                              borderBottom: "1px solid " + llqaAlpha(c.border, "55"),
                            },
                          },
                          React.createElement(
                            "td",
                            {
                              style: {
                                padding: "4px 6px",
                              },
                            },
                            b.day,
                          ),
                          React.createElement(
                            "td",
                            {
                              style: {
                                padding: "4px 6px",
                              },
                            },
                            to12h(b.slot),
                          ),
                          React.createElement(
                            "td",
                            {
                              style: {
                                padding: "4px 6px",
                                fontWeight: 600,
                              },
                            },
                            b.cell.s,
                            b.cell.a ? " (" + b.cell.a + ")" : "",
                          ),
                          React.createElement(
                            "td",
                            {
                              style: {
                                padding: "4px 6px",
                                color: c.textSec,
                              },
                            },
                            b.cell.c || "\u2014",
                          ),
                          React.createElement(
                            "td",
                            {
                              style: {
                                padding: "4px 6px",
                              },
                            },
                            why
                              ? React.createElement(
                                  "span",
                                  {
                                    title: why,
                                    style: {
                                      color: c.danger,
                                      fontWeight: 700,
                                    },
                                  },
                                  llqaLabel("\u26A0 Stays: "),
                                  React.createElement("span", { style: { fontWeight: 400 } }, why),
                                )
                              : f.bulkToT
                                ? React.createElement(
                                    "span",
                                    {
                                      style: {
                                        color: c.success,
                                        fontWeight: 600,
                                      },
                                    },
                                    "\u2713 OK",
                                  )
                                : "\u2014",
                          ),
                        );
                      }),
                    ),
                  ),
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
                label: "Reason *",
                value: f.reason || "",
                onChange: (v) =>
                  setF({
                    ...f,
                    reason: v,
                  }),
                options: [
                  "Teacher Resigned",
                  "Teacher Terminated",
                  "Teacher on Leave",
                  "Teacher Sick Leave",
                  "Other",
                ],
              }),
              React.createElement(Inp, {
                label: "SPS Status",
                value: f.sps || "Pending",
                onChange: (v) =>
                  setF({
                    ...f,
                    sps: v,
                  }),
                options: ["Pending", "Conveyed"],
              }),
              React.createElement(Inp, {
                label: "Feedback",
                value: f.feedback || "Pending",
                onChange: (v) =>
                  setF({
                    ...f,
                    feedback: v,
                  }),
                options: ["Pending", "Positive", "Negative", "Neutral"],
              }),
            ),
            React.createElement(Inp, {
              label: "Effective Date",
              value: f.date || "",
              onChange: (v) =>
                setF({
                  ...f,
                  date: v,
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
                  marginTop: 12,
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
                  onClick: doBulkShift,
                  icon: ArrowRightLeft,
                },
                "Transfer " + (going ? going + " " : "") + "Class" + (going === 1 ? "" : "es"),
              ),
            ),
          ),
        );
      })(),
  );
};
