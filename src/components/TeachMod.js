const TeachMod = ({
  teacherFeedback,
  teachers,
  setTeachers,
  leaves,
  setLeaves,
  teamLeads,
}) => {
  const [tab, setTab] = useState("All");
  const [st, setSt] = useState(() => llqaTakeTab("teachers", "list"));
  useEffect(() => llqaOnTab("teachers", setSt), []); // v66
  const [search, setSearch] = useState("");
  const [fs, setFs] = useState("all");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  React.useEffect(() => {
    // v78: a new hire from HR comes in with their name, CNIC, bank and joining date (status "new": on probation)
    const go = () => {
      const h = llqaTeachTake();
      if (!h) return;
      setSt("list");
      oA();
      setForm((f) => ({ ...f, name: h.name || "", cnic: h.cnic || "", bank: h.bankDetails || "", joinDate: llqaIsDay(h.joiningDate) ? h.joiningDate : todayPK(), status: "new", _hireId: h.id }));
    };
    go();
    window.addEventListener("llqa-want", go);
    return () => window.removeEventListener("llqa-want", go);
  }, []);
  const cats = {
    All: teachers,
    "Male IBA": teachers.filter(
      (t) => t.gender === "Male" && t.location === "IBA",
    ),
    "Male WFH": teachers.filter(
      (t) => t.gender === "Male" && t.location === "WFH",
    ),
    "Female IBA": teachers.filter(
      (t) => t.gender === "Female" && t.location === "IBA",
    ),
    "Female WFH": teachers.filter(
      (t) => t.gender === "Female" && t.location === "WFH",
    ),
    Resigned: teachers.filter(
      (t) => t.status === "resigned" || t.status === "terminated",
    ),
  };
  const at = teachers.filter(
    (t) => t.status === "active" || t.status === "new",
  );
  const fd = useMemo(() => {
    let d = cats[tab] || teachers;
    if (fs !== "all") d = d.filter((t) => t.status === fs);
    if (search)
      d = d.filter((t) =>
        Object.values(t).some((v) =>
          String(v).toLowerCase().includes(search.toLowerCase()),
        ),
      );
    return d;
  }, [tab, search, fs, teachers]);
  const pd = useMemo(
    () =>
      at
        .filter((t) => t.perfRating > 0)
        .sort((a, b) => b.perfRating - a.perfRating)
        .slice(0, 10)
        .map((t) => ({
          name: llqaTxt(t.name).split(" ").pop(),
          rating: t.perfRating,
          completion: t.classCompletion,
        })),
    [teachers],
  );
  const oA = () => {
    setForm({
      name: "",
      code: "",
      gender: "Male",
      location: "IBA",
      shift: "Night",
      teamLead: (teamLeads || []).length === 1 ? teamLeads[0].name : "", // v91: no made-up default — the only lead, else chosen
      joinDate: "",
      dob: "",
      salary: "",
      phone: "",
      emergencyContact: "",
      email: "",
      cnic: "",
      address: "",
      bank: "",
      accountNo: "",
      qualification: "",
      specialization: "",
      languages: "Urdu, English",
      notes: "",
      status: "active",
      payType: "month", // v78: a monthly salary, or paid by the class
      classRate: "",
      classRateS: "",
    });
    setModal({
      type: "add",
    });
  };
  const oE = (t) => {
    setForm(llqaFormOpen({
      ...t,
      salary: String(t.salary),
      ...llqaPayFormOf(t), // v78: the pay in force today
    }));
    setModal({
      type: "edit",
      data: t,
    });
  };
  const oV = (t) =>
    setModal({
      type: "view",
      data: t,
    });
  const oZ = (t) => {
    setForm({
      zoom: t.zoom || "",
    });
    setModal({
      type: "zoomEdit",
      data: t,
    });
  };
  const sZ = () => {
    setTeachers(
      teachers.map((x) =>
        x.id === modal.data.id
          ? {
              ...x,
              zoom: (form.zoom || "").trim(),
            }
          : x,
      ),
    );
    setModal(null);
  };
  const oD = (t) =>
    setModal({
      type: "delete",
      data: t,
    });
  const oL = (t) => {
    setForm({
      teacherId: t.id,
      teacherName: t.name,
      type: "",
      from: "",
      to: "",
      days: "",
      reason: "",
      status: "pending",
      halfDay: false,
      contact: "",
      substitute: "",
      docUrl: "",
    });
    setModal({
      type: "leave",
      data: t,
    });
  };
  const sv = () => {
    // v93: one check for adding and editing (llqaTeacherCheck): a code and a name are one teacher's only, the subjects a
    // subject teacher takes, numbers and dates that make sense, no class left outside the shifts or the subjects
    const was = modal.type === "edit" ? teachers.find((x) => x.id === modal.data.id) || null : null;
    const now = llqaFormNow(form, was); // v93: what wasn't touched in the window (the Timetable too) is as it is now
    const chk = modal.type === "edit" && !was ? { err: LLQA_GONE_TEXT } : llqaTeacherCheck(now, teachers, was);
    if (chk.err) {
      setForm({ ...form, ...(chk.name ? { name: chk.name } : {}), _err: llqaBad(chk.err) }); // v78: said in the form, not a browser pop-up
      return;
    }
    // v98: the same person as a second record
    const same = llqaTeacherSame(chk.rec, teachers, was);
    if (same && !confirm(llqaTeacherSameAsk(chk.rec, same))) return;
    // v80: a teacher on probation is made active once onboarding is completed (Settings → Training)
    if (was && was.status === "new" && now.status === "active" && llqaOnbBlock(was)) {
      setForm({ ...form, _err: llqaBad(llqaOnbBlock(was), ["Status"]) });
      return;
    }
    const t = llqaTeacherMake(llqaFormClean(chk.rec), now); // v78: the form's own notes are not saved
    if (modal.type === "add") {
      t.id = llqaNewNum(); // v93: two office computers never give the same number
      t.sno = llqaNextSno(teachers);
      setTeachers((prev) => [...(prev || []), t]);
    } else setTeachers((prev) => (prev || []).map((x) => (x.id === was.id ? { ...x, ...t, ...(x._ttSchedule ? { _ttSchedule: x._ttSchedule } : {}) } : x)));
    if (was) llqaTeacherSaved(was, { ...was, ...t }); // v93: a new name goes to their students, classes and records
    llqaTwoShiftNote(was, { ...(was || {}), ...t }); // v93
    if (was && llqaTeacherGone(was) && !llqaTeacherGone(t) && llqaIsDay(was.leftOn) && was.leftOn < llqaAddDays(todayPK(), -1)) {
      // v100: said, so that a wrong leaving date is noticed before the pay
      llqaToast({ kind: "info", key: "backt-" + was.id, ttl: 20000, text: "👋 " + t.name + " is back. " + llqaRangeLabel(llqaAddDays(was.leftOn, 1), llqaAddDays(todayPK(), -1)) + ": away, not paid. If they worked then, press Edit and “They worked then”." });
    }
    if (modal.type === "add" && form._hireId != null) llqaHireLink(form._hireId, t.id); // v78: HR's new hire is now a teacher
    if ((t.status === "resigned" || t.status === "terminated") && !(modal.type === "edit" && llqaTeacherGone(modal.data))) {
      // v78: a teacher leaving with students booked — move them
      const n = llqaPayCounts(teachers).get(String(modal.type === "edit" ? modal.data.id : t.id)) || 0;
      if (n)
        llqaToast({ kind: "info", key: "leaver-" + t.name, text: "📦 " + t.name + " has " + n + " student" + (n === 1 ? "" : "s") + " booked" + (llqaIsDay(t.leftOn) ? " (last day " + llqaDayMon(t.leftOn) + ")" : "") + ". Move them to other teachers so no class is missed.", actions: [{ label: "Move students", run: () => llqaShiftBulk(t.name) }] });
    }
    setModal(null);
  };
  const dl = () => {
    if (llqaTeacherBooked(teachers.find((t) => t.id === modal.data.id)).length) return; // v93: their students are moved first
    setTeachers(teachers.filter((t) => t.id !== modal.data.id));
    setModal(null);
  };
  const sL = () => {
    // v79: what is wrong is said in the form; the same days twice are refused; the days are counted from the dates
    const bad = llqaLeaveCheck(form.teacherId, form.teacherName, form) || (!String(form.reason || "").trim() ? llqaAt("Write the reason.", ["Reason"]) : "");
    if (bad) {
      setForm({ ...form, _err: llqaBad(bad) });
      return;
    }
    const to = form.to || form.from;
    const rec = {
      id: llqaNewNum(),
      ...llqaFormClean(form),
      to,
      days: form.halfDay ? 0.5 : (llqaDays(form.from, to) || 0) + 1,
      status: "pending",
    };
    setLeaves((prev) => [...(prev || []), rec]);
    if (form.status === "approved" || form.status === "unpaid") llqaLeaveAct(rec, "approved", form.status === "unpaid" ? "unpaid" : "paid"); // v100: "approved" chosen here was saved as waiting
    setModal(null);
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
        at.length,
        " active \u00B7 ", // v70
        teachers.filter(
          (t) => t.status === "resigned" || t.status === "terminated",
        ).length,
        " departed",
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
            icon: Plus,
            onClick: oA,
          },
          "Add Teacher",
        ),
        llqaCanImport("teachers") ? React.createElement(Btn, { icon: Upload, variant: "outline", onClick: () => llqaOpen("importPeople", { kind: "teachers" }) }, "Import") : null, // v95
        React.createElement(
          Btn,
          {
            icon: Download,
            variant: "outline",
            onClick: () => {
              const list = cats[tab] || teachers;
              const headers = [
                "S/No",
                "Name",
                "Code",
                "Gender",
                "Location",
                "Team Lead",
                "Status",
                "Students",
                "Free Slots",
                "Total Slots",
                "Rating",
                "Salary",
                "Phone",
                "CNIC",
                "Bank",
                "Join Date",
              ];
              const rows = list.map((t) => [
                t.sno || "",
                t.name || "",
                t.code || "",
                t.gender || "",
                t.location || "",
                t.teamLead || "",
                t.status || "",
                llqaTeacherStudents(t), // v70
                (() => {
                  const cf = computeFree(t);
                  return cf.free;
                })(),
                (() => {
                  const cf = computeFree(t);
                  return cf.total;
                })(),
                llqaPerfLatest(t) || "", // v78
                llqaPayShort(t),
                t.phone || "",
                t.cnic || "",
                t.bank || "",
                t.joinDate || "",
              ]);
              const csv = [headers, ...rows]
                .map((r) =>
                  r
                    .map((v) => {
                      const s = String(v);
                      return s.includes(",") ||
                        s.includes('"') ||
                        s.includes("\n")
                        ? '"' + s.replace(/"/g, '""') + '"'
                        : s;
                    })
                    .join(","),
                )
                .join("\n");
              const blob = new Blob(["\uFEFF" + csv], {
                type: "text/csv;charset=utf-8;",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download =
                "LLQA-Teachers-" +
                tab.replace(/\s+/g, "_") +
                "-" +
                todayPK() +
                ".csv";
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            },
          },
          "Export",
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
        icon: Users,
        label: "Active",
        value: at.length,
        color: c.accent,
      }),
      React.createElement(SC, {
        icon: Home,
        label: "IBA",
        value: at.filter((t) => t.location === "IBA").length,
        color: c.cyan,
      }),
      React.createElement(SC, {
        icon: Wifi,
        label: "WFH",
        value: at.filter((t) => t.location === "WFH").length,
        color: c.purple,
      }),
      React.createElement(SC, {
        icon: Star,
        label: "Avg Rating",
        ...(() => {
          // v78: the CRM's scores
          const rs = at.map((t) => llqaPerfLatest(t)).filter((r) => r != null && r > 0);
          return { value: rs.length ? (rs.reduce((s, r) => s + r, 0) / rs.length).toFixed(1) : "\u2014", sub: rs.length ? rs.length + " of " + at.length + " scored (this month, else last month)" : "no scores yet" };
        })(),
        color: c.warn,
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
        ["list", "Teacher List"],
        ["leave", "Leave Mgmt"],
        ["perf", "Performance"],
        ["feedback", "Parents Feedback"],
        ["zoom", "Zoom Links"],
      ].map(([k, l]) =>
        React.createElement(
          "button",
          {
            key: k,
            onClick: () => setSt(k),
            style: {
              padding: "7px 16px",
              borderRadius: 6,
              border:
                st === k ? "1px solid transparent" : "1px solid " + c.border,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 500,
              background: st === k ? c.accentFill : "transparent",
              color: st === k ? c.accentText : c.textSec,
            },
          },
          l,
        ),
      ),
    ),
    st === "zoom" &&
      React.createElement(ZoomLinksTab, {
        teachers: teachers,
        onQuickEdit: oZ,
      }),
    st === "list" &&
      React.createElement(
        React.Fragment,
        null,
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
              flexWrap: "wrap",
            },
          },
          Object.keys(cats).map((k) =>
            React.createElement(
              "button",
              {
                key: k,
                onClick: () => setTab(k),
                style: {
                  padding: "6px 12px",
                  borderRadius: 6,
                  border:
                    tab === k
                      ? "1px solid " + llqaAlpha(c.accent, "55")
                      : "1px solid " + c.border,
                  cursor: "pointer",
                  fontSize: 11,
                  background: tab === k ? c.accentFill : "transparent",
                  color: tab === k ? c.accentText : c.textSec,
                },
              },
              k,
              " (",
              cats[k].length,
              ")",
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 10,
              marginBottom: 12,
            },
          },
          React.createElement(
            "div",
            {
              style: {
                position: "relative",
                flex: 1,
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
              placeholder: "Search...",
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
            LLQASelect, // v70: the CRM's own list
            {
              value: fs,
              onChange: (e) => setFs(e.target.value),
              style: {
                padding: "8px 12px",
                background: c.bgInput,
                border: "1px solid " + c.border,
                borderRadius: 7,
                color: c.text,
                fontSize: 12,
              },
            },
            React.createElement(
              "option",
              {
                value: "all",
              },
              "All",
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
                value: "new",
              },
              "New",
            ),
            React.createElement(
              "option",
              {
                value: "resigned",
              },
              "Resigned",
            ),
            React.createElement(
              "option",
              {
                value: "terminated",
              },
              "Terminated",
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
                  "#",
                  "Name",
                  "Code",
                  "Gender",
                  "Loc",
                  "Lead",
                  "Students",
                  "Slots",
                  "Rating",
                  "Status",
                  "",
                ].map((h) =>
                  React.createElement(
                    "th",
                    {
                      key: h,
                      style: {
                        padding: "9px 10px",
                        textAlign: "left",
                        color: c.textSec,
                        fontWeight: 600,
                        fontSize: 10,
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
              !fd.length && llqaEmptyRow((teachers || []).length ? "No teacher matches this search or filter" : "No teachers yet", (teachers || []).length ? "Clear the search or pick another filter." : "Add your first teacher with \u201cAdd Teacher\u201d."), // v70
              fd.map((t, i) =>
                React.createElement(
                  "tr",
                  {
                    key: t.id,
                    style: {
                      borderBottom: "1px solid " + c.border,
                      background: i % 2 ? llqaAlpha(c.bgDeep, "88") : "transparent",
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.textMuted,
                      },
                    },
                    t.sno,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        fontWeight: 600,
                      },
                    },
                    t.name,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.text,
                        fontWeight: 600,
                        fontFamily: "monospace",
                      },
                    },
                    t.code,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    React.createElement(Badge, {
                      text: t.gender,
                      color: t.gender === "Male" ? "accent" : "purple",
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    React.createElement(Badge, {
                      text: t.location,
                      color: t.location === "IBA" ? "cyan" : "purple",
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.textSec,
                      },
                    },
                    t.teamLead,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.success,
                        fontWeight: 700,
                      },
                    },
                    llqaTeacherStudents(t), // v70
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                        },
                      },
                      (() => {
                        const cf = computeFree(t);
                        return React.createElement(
                          React.Fragment,
                          null,
                          React.createElement(PBar, {
                            value: cf.total - cf.free,
                            max: cf.total || 1,
                            color:
                              cf.free === 0
                                ? c.danger
                                : cf.free <= 2
                                  ? c.warn
                                  : c.success,
                          }),
                          React.createElement(
                            "span",
                            {
                              style: {
                                fontSize: 9,
                                color: c.textSec,
                              },
                            },
                            cf.free,
                            "F",
                          ),
                        );
                      })(),
                    ),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    llqaRatingCell(llqaPerfLatest(t)), // v78: worked out by the CRM
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    React.createElement(Badge, {
                      text: t.status,
                      color:
                        t.status === "active"
                          ? "success"
                          : t.status === "new"
                            ? "cyan"
                            : t.status === "resigned"
                              ? "warn"
                              : "danger",
                    }),
                    llqaTeachStatusNote(t), // v78: probation, the leaving day
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        whiteSpace: "nowrap",
                      },
                    },
                    React.createElement(
                      "button",
                      {
                        title: "View",
                        onClick: () => oV(t),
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
                    React.createElement(
                      "button",
                      {
                        title: "Edit",
                        onClick: () => oE(t),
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
                    ),
                    React.createElement(
                      "button",
                      {
                        title: "Apply leave",
                        onClick: () => oL(t),
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.purple,
                        },
                      },
                      React.createElement(Calendar, {
                        size: 13,
                      }),
                    ),
                    React.createElement(
                      "button",
                      {
                        title: "Delete",
                        onClick: () => oD(t),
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
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    st === "leave" &&
      React.createElement(
        React.Fragment,
        null,
        React.createElement(LLQALeaveBalances, { teachers: at }), // v78: the year's paid leave left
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
            icon: Calendar,
            label: "Total",
            value: leaves.length,
            color: c.accent,
          }),
          React.createElement(SC, {
            icon: CheckCircle,
            label: "Approved",
            value: leaves.filter((l) => l.status === "approved").length,
            color: c.success,
          }),
          React.createElement(SC, {
            icon: Clock,
            label: "Pending",
            value: leaves.filter((l) => l.status === "pending").length,
            color: c.warn,
          }),
          React.createElement(SC, {
            icon: XCircle,
            label: "Rejected",
            value: leaves.filter((l) => l.status === "rejected").length,
            color: c.danger,
          }),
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
                  "Teacher",
                  "Type",
                  "From",
                  "To",
                  "Days",
                  "Reason",
                  "Status",
                  "",
                ].map((h) =>
                  React.createElement(
                    "th",
                    {
                      key: h,
                      style: {
                        padding: "9px 10px",
                        textAlign: "left",
                        color: c.textSec,
                        fontWeight: 600,
                        fontSize: 10,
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
              llqaEmptyRow("No leave requests yet", "Leave requests show here with their dates, days and status."), // v70: shows only when the table is empty
              leaves.map((l, i) =>
                React.createElement(
                  "tr",
                  {
                    key: l.id,
                    style: {
                      borderBottom: "1px solid " + c.border,
                      background: i % 2 ? llqaAlpha(c.bgDeep, "88") : "transparent",
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        fontWeight: 600,
                      },
                    },
                    l.teacherName,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    React.createElement(Badge, {
                      text: l.type,
                      color: llqaTxt(l.type).includes("Sick")
                        ? "danger"
                        : llqaTxt(l.type).includes("Ramadan")
                          ? "purple"
                          : "accent",
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.textSec,
                      },
                    },
                    l.from,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.textSec,
                      },
                    },
                    l.to,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.warn,
                        fontWeight: 600,
                      },
                    },
                    l.days,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                        color: c.textSec,
                        maxWidth: 150,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      },
                    },
                    l.reason,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    React.createElement(Badge, {
                      text: l.status === "cancelled" ? (l.cancelledBy && l.cancelledBy !== "teacher" ? "cancelled" : "taken back") : l.status + (l.status === "approved" && l.pay ? " · " + l.pay : ""), // v76; v99: by the teacher
                      color:
                        l.status === "approved"
                          ? "success"
                          : l.status === "pending"
                            ? "warn"
                            : l.status === "cancelled"
                              ? "cyan"
                              : "danger",
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        padding: "8px 10px",
                      },
                    },
                    l.status === "pending" &&
                      React.createElement(
                        React.Fragment,
                        null,
                        React.createElement(
                          "button",
                          {
                            onClick: () => llqaLeaveAct(l.id, "approved", "paid"), // v76: approved as paid leave (Unpaid is next to it)
                            title: "Approve — paid leave",
                            style: {
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              padding: 3,
                              color: c.success,
                            },
                          },
                          React.createElement(CheckCircle, {
                            size: 13,
                          }),
                        ),
                        React.createElement(
                          "button",
                          {
                            onClick: () => llqaLeaveAct(l.id, "approved", "unpaid"), // v76
                            title: "Approve — unpaid leave (the absent amount is cut)",
                            style: { background: "none", border: "1px solid " + llqaAlpha(c.warn, "66"), borderRadius: 5, cursor: "pointer", padding: "1px 5px", color: c.warn, fontSize: 10, fontWeight: 700, margin: "0 2px" },
                          },
                          "Unpaid",
                        ),
                        React.createElement(
                          "button",
                          {
                            onClick: () => llqaLeaveAct(l.id, "rejected"), // v76: its days already marked become absent
                            title: "Reject",
                            style: {
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              padding: 3,
                              color: c.danger,
                            },
                          },
                          React.createElement(XCircle, {
                            size: 13,
                          }),
                        ),
                      ),
                    // v100: a decided leave can be changed too: back early, paid or unpaid, cancelled
                    l.status !== "cancelled" && String(l.to || l.from || "") >= llqaPrevYm(todayPK().slice(0, 7)) + "-01"
                      ? llqaMini("Change", () => llqaOpen("leaveEdit", { id: l.id }), { key: "ch", title: "Paid or unpaid, another last day, not approved, or cancelled" })
                      : null,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    st === "perf" && React.createElement(LLQAPerfTab, { teachers: at }), // v78: worked out from the CRM's own records
    st === "feedback" &&
      React.createElement(
        "div",
        {
          style: {
            marginTop: 20,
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
              margin: "0 0 14px",
              fontSize: 14,
              fontWeight: 600,
            },
          },
          llqaLabel("\uD83D\uDDE3\uFE0F Recent Parent Feedback"),
        ),
        (teacherFeedback || []).length === 0
          ? React.createElement(
              "div",
              {
                style: {
                  color: c.textMuted,
                  fontSize: 11,
                  textAlign: "center",
                  padding: 20,
                },
              },
              "No feedback yet.", // v70
            )
          : React.createElement(
              "div",
              {
                style: { display: "flex", flexDirection: "column", gap: 10 },
              },
              (teacherFeedback || []).map((f) =>
                React.createElement(
                  "div",
                  {
                    key: f.id,
                    style: {
                      background: c.bgDeep,
                      borderRadius: 8,
                      borderLeft: "3px solid " + c.success,
                      padding: 14,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 6,
                      },
                    },
                    React.createElement(
                      "div",
                      null,
                      React.createElement(
                        "span",
                        {
                          style: {
                            fontWeight: 600,
                            color: c.text,
                            fontSize: 12,
                          },
                        },
                        f.teacherName || "Unknown Teacher",
                      ),
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.textMuted,
                            fontSize: 10,
                            marginLeft: 8,
                          },
                        },
                        "by ",
                        f.author,
                      ),
                    ),
                    React.createElement(
                      "span",
                      {
                        style: { color: c.textSec, fontSize: 10 },
                      },
                      llqaWhenText(f.createdAt),
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: { color: c.text, fontSize: 12, fontWeight: 500, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline" },
                    },
                    Number(f.rating) > 0 ? React.createElement("span", { title: f.rating + " of 5", style: { color: c.warn, whiteSpace: "nowrap" } }, llqaStars(f.rating)) : null, // v99: (a rating with a comment showed the comment only)
                    llqaFbText(f),
                  ),
                ),
              ),
            ),
      ),
    modal &&
      (modal.type === "add" || modal.type === "edit") &&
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
                marginBottom: 16,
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
              modal.type === "add" ? "Add Teacher" : "Edit Teacher",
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
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0 14px",
              },
            },
            React.createElement(
              "div",
              null,
              React.createElement(Inp, {
                label: "Name *",
                value: form.name || "",
                onChange: (v) =>
                  setForm({
                    ...form,
                    name: v,
                  }),
              }),
              (() => {
                if (!form.name || !form.name.trim()) return null;
                const dup = teachers.find((t) => !(modal.type === "edit" && t.id === modal.data.id) && llqaNameKey(t.name) === llqaNameKey(form.name)); // v93: also when editing
                if (!dup) return null;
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
                  "Name already exists (code: " +
                    dup.code +
                    ", " +
                    (dup.status || "active") +
                    "). Two teachers can't share a name.",
                );
              })(),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(Inp, {
                label: "Code *",
                value: form.code || "",
                onChange: (v) =>
                  setForm({
                    ...form,
                    code: v,
                  }),
              }),
              (() => {
                if (!form.code || !String(form.code).trim()) return null;
                const dup = teachers.find((t) => !(modal.type === "edit" && t.id === modal.data.id) && llqaNameKey(t.code) === llqaNameKey(form.code)); // v93
                if (!dup) return null;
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
                  "\u2716 Code already used by ",
                  dup.name,
                );
              })(),
            ),
            React.createElement(Inp, {
              label: "Gender *",
              value: form.gender || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  gender: v,
                }),
              options: ["Male", "Female"],
            }),
            React.createElement(Inp, {
              label: "Location *",
              value: form.location || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  location: v,
                }),
              options: ["IBA", "WFH"],
            }),
            React.createElement(Inp, {
              label: "Department *",
              value: form.department || "Quran",
              onChange: (v) =>
                setForm({
                  ...form,
                  department: v,
                  subjects: v === "Quran" ? [] : form.subjects || [],
                }),
              options: ["Quran", "Subject", "Both"],
            }),
            (form.department === "Subject" || form.department === "Both") &&
              React.createElement(CustomMultiSelect, {
                label: "Specific Subjects *",
                value: form.subjects || [],
                onChange: (v) => setForm({ ...form, subjects: v }),
                options:
                  typeof ALL_SUBJECTS !== "undefined"
                    ? ALL_SUBJECTS
                    : ["Math", "English", "Science"],
              }),
            React.createElement(Inp, {
              label: "Team Lead (add new in Settings) *",
              value: form.teamLead || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  teamLead: v,
                }),
              // v66: the saved value is always in the list, so what you see is what is saved
              options: [...new Set(["ALL", ...(teamLeads || []).map((tl) => tl.name), ...(form.teamLead ? [form.teamLead] : [])])],
            }),
            React.createElement(Inp, {
              label: "Status *",
              value: form.status || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  status: v,
                }),
              options: ["active", "new", "resigned", "terminated"],
            }),
            (form.status === "resigned" || form.status === "terminated") &&
              React.createElement(Inp, {
                label: "Leaving date", // v75: their last day — the last month's pay counts up to it (kept by itself when left empty)
                value: form.leftOn || "",
                onChange: (v) => setForm({ ...form, leftOn: v }),
                type: "date",
              }),
            // v100: they left and came back: the days between are not paid and not "absent"
            llqaBreaksOf(form).length
              ? React.createElement(
                  "div",
                  { "data-llqa": "breaks", style: { gridColumn: "1 / -1", marginBottom: 12, color: c.textSec, fontSize: 11.5, lineHeight: 1.6 } },
                  "Away from the academy (not paid):",
                  llqaBreaksOf(form).map((b) => React.createElement("div", { key: b.from, style: { display: "flex", gap: 8, alignItems: "center", color: c.text } }, llqaRangeLabel(b.from, b.to), llqaMini("They worked then", () => setForm({ ...form, breaks: llqaBreaksOf(form).filter((x) => x.from !== b.from) }), { key: "x", title: "Take these days off the list: they are paid" }))),
                )
              : null,
            React.createElement(Inp, {
              label: "Join Date *",
              value: form.joinDate || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  joinDate: v,
                }),
              type: "date",
            }),
            React.createElement(LLQAPayFields, { form, setForm, edit: modal.type === "edit", orig: modal.type === "edit" ? modal.data : null }), // v78: a monthly salary, or a rate per class
            React.createElement(Inp, {
              label: "Phone *",
              hint: llqaPhoneHint(form.phone, "Pakistan"), // v95
              value: form.phone || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  phone: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Emergency Contact *",
              value: form.emergencyContact || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  emergencyContact: v,
                }),
              placeholder: "+92 ...",
            }),
            React.createElement(Inp, {
              label: "Email",
              value: form.email || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  email: v,
                }),
              type: "email",
              placeholder: "name@llqa.net",
            }),
            React.createElement(Inp, {
              label: "Date of Birth",
              value: form.dob || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  dob: v,
                }),
              type: "date",
            }),
            React.createElement(Inp, {
              label: "CNIC",
              value: form.cnic || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  cnic: v,
                }),
            }),
            React.createElement(
              "div",
              { style: { marginBottom: 12 } },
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
                    letterSpacing: 0.5,
                  },
                },
                "Shifts *",
              ),
              React.createElement(
                "div",
                { "data-llqa-group": "Shift", style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                LLQA_SHIFTS.map((s) => {
                  const currentShifts = (form.shift || "Night")
                    .split(",")
                    .map((x) => x.trim());
                  const selected = currentShifts.includes(s);
                  return React.createElement(
                    "div",
                    {
                      key: s,
                      role: "checkbox", "aria-checked": selected, tabIndex: 0, title: s + ": " + llqaShiftHours(s) + " (Pakistan time)", // v96
                      onKeyDown: (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.currentTarget.click(); } },
                      onClick: () => {
                        let cur = [...currentShifts];
                        if (cur.includes(s)) {
                          cur = cur.filter((x) => x !== s);
                        } else {
                          cur.push(s);
                        }
                        if (cur.length === 0) cur = ["Night"]; // prevent empty
                        setForm({ ...form, shift: cur.join(", ") });
                      },
                      style: {
                        padding: "6px 12px",
                        borderRadius: 20,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                        border: "1px solid " + (selected ? c.accent : c.border),
                        background: selected ? llqaAlpha(c.accent, "22") : c.bgInput,
                        color: selected ? c.accent : c.textSec,
                      },
                    },
                    s,
                  );
                }),
              ),
              // v96: when each one is, and who the weekend ones are for
              React.createElement("div", { style: { color: c.textSec, fontSize: 11, margin: "6px 0 10px", lineHeight: 1.5 } },
                (form.shift || "Night").split(",").map((x) => x.trim()).filter((x) => LLQA_SHIFTS.includes(x)).map((x) => x + " " + llqaShiftHours(x)).join(" · ") + " (Pakistan time). Weekend Evening and Weekend Night: Saturday and Sunday in the daytime of the USA and Canada."),
            ),
            React.createElement(Inp, {
              label: "Qualification",
              value: form.qualification || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  qualification: v,
                }),
              placeholder: "e.g. Hafiz-e-Quran, MA Islamic Studies",
            }),
            React.createElement(Inp, {
              label: "Specialization",
              value: form.specialization || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  specialization: v,
                }),
              placeholder: "e.g. Tajweed, Memorization",
            }),
          ),
          React.createElement(Inp, {
            label: "Languages Spoken",
            value: form.languages || "",
            onChange: (v) =>
              setForm({
                ...form,
                languages: v,
              }),
            placeholder: "Urdu, English, Arabic",
          }),
          React.createElement(Inp, {
            label: "Address",
            value: form.address || "",
            onChange: (v) =>
              setForm({
                ...form,
                address: v,
              }),
            placeholder: "Full address",
          }),
          React.createElement(Inp, {
            label: "Zoom Meeting Link (for taking classes)",
            value: form.zoom || "",
            onChange: (v) =>
              setForm({
                ...form,
                zoom: v,
              }),
            type: "url",
            placeholder: "https://zoom.us/j/...",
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
              label: "Bank",
              value: form.bank || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  bank: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Account Number / IBAN",
              value: form.accountNo || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  accountNo: v,
                }),
            }),
          ),
          React.createElement(Inp, {
            label: "Internal Notes",
            value: form.notes || "",
            onChange: (v) =>
              setForm({
                ...form,
                notes: v,
              }),
            placeholder: "Optional notes about this teacher",
          }),
          form._err ? llqaV77Box(form._err, c.danger) : null, // v78
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 14,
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
                onClick: sv,
              },
              modal.type === "add" ? "Add" : "Save",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "view" &&
      React.createElement(ViewDetail, {
        t: modal.data,
        tLeaves: leaves.filter((l) => l.teacherId === modal.data.id),
        teacherFeedback: teacherFeedback,
        onClose: () => setModal(null),
        onEdit: () => {
          const d = modal.data;
          setModal(null);
          oE(d);
        },
        onLeave: () => {
          const d = modal.data;
          setModal(null);
          oL(d);
        },
      }),
    modal &&
      modal.type === "zoomEdit" &&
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
              maxWidth: "92vw",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 16,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: c.accentBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                },
              },
              React.createElement(Video, {
                size: 20,
                color: c.accent,
              }),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "h3",
                {
                  style: {
                    color: c.text,
                    fontSize: 15,
                    margin: 0,
                    fontWeight: 600,
                  },
                },
                "Zoom Meeting Link",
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
                modal.data.name + " \u00B7 Code " + modal.data.code,
              ),
            ),
          ),
          React.createElement(Inp, {
            label: "Zoom Link (teacher takes classes from this URL)",
            value: form.zoom || "",
            onChange: (v) =>
              setForm({
                ...form,
                zoom: v,
              }),
            type: "url",
            placeholder: "https://zoom.us/j/...",
          }),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 8,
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
                onClick: sZ,
              },
              "Save Link",
            ),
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
              width: 380,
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
            llqaTeacherBooked(modal.data).length ? "Move their students first" : "Delete?",
          ),
          (() => {
            // v93: a teacher with students booked can't be deleted (the students kept a teacher who no longer existed)
            const kids = llqaTeacherBooked(modal.data);
            return React.createElement(
              "p",
              { style: { color: c.textSec, fontSize: 12, margin: "0 0 16px", lineHeight: 1.5 } },
              kids.length ? null : "Remove ",
              React.createElement("strong", { style: { color: c.text } }, modal.data.name),
              kids.length
                ? " has " + kids.length + " student" + (kids.length === 1 ? "" : "s") + " in the Timetable: " + llqaFew(kids) + ". Move them to another teacher, then delete. If the teacher has left, set their status to Resigned instead: pay and attendance stay in the reports."
                : "? Their sign-in stops working. If the teacher has left, set their status to Resigned instead: pay and attendance stay in the reports.",
            );
          })(),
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
            llqaTeacherBooked(modal.data).length
              ? React.createElement(Btn, { onClick: () => { const n = modal.data.name; setModal(null); llqaShiftBulk(n); } }, "Move students")
              : React.createElement(
              Btn,
              {
                variant: "danger",
                icon: Trash2,
                onClick: dl,
              },
              "Delete",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "leave" &&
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
              width: 420,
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
              "Leave - ",
              form.teacherName,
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
                padding: "8px 12px",
                marginBottom: 12,
                display: "flex",
                justifyContent: "space-between",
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
              "Paid leave left", // v78
            ),
            React.createElement(
              "span",
              {
                style: {
                  color: c.success,
                  fontWeight: 700,
                },
              },
              llqaLeaveBalText(modal.data, String(form.from || todayPK()).slice(0, 4)), // v78: worked out from the leave taken
            ),
          ),
          React.createElement(Inp, {
            label: "Type *",
            value: form.type || "",
            onChange: (v) =>
              setForm({
                ...form,
                type: v,
              }),
            options: LEAVE_TYPES,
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
              value: form.from || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  from: v,
                }),
              type: "date",
            }),
            React.createElement(Inp, {
              label: "To *",
              value: form.to || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  to: v,
                }),
              type: "date",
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
            React.createElement(
              "div",
              { style: { marginBottom: 12 } },
              React.createElement("label", { style: { display: "block", color: c.textSec, fontSize: 10, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 } }, "Days"),
              React.createElement(
                "div",
                { title: "Counted from the dates", style: { padding: "8px 10px", background: c.bgDeep, border: "1px solid " + c.border, borderRadius: 6, color: c.text, fontSize: 12 } },
                llqaIsDay(form.from) && (!form.to || form.to >= form.from) ? String((llqaDays(form.from, form.to || form.from) || 0) + 1) : "\u2014", // v79
              ),
            ),
            React.createElement(Inp, {
              label: "Status",
              value: form.status || "pending",
              onChange: (v) =>
                setForm({
                  ...form,
                  status: v,
                }),
              options: [{ value: "pending", label: "Waiting for approval" }, { value: "approved", label: "Approved: paid leave" }, { value: "unpaid", label: "Approved: unpaid leave" }],
            }),
          ),
          React.createElement(Inp, {
            label: "Reason *",
            value: form.reason || "",
            onChange: (v) =>
              setForm({
                ...form,
                reason: v,
              }),
            placeholder: "Brief reason for leave",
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
              label: "Contact During Leave",
              value: form.contact || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  contact: v,
                }),
              placeholder: "+92 ...",
            }),
            React.createElement(Inp, {
              label: "Substitute Teacher",
              value: form.substitute || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  substitute: v,
                }),
              placeholder: "Optional",
            }),
          ),
          React.createElement(Inp, {
            label: "Supporting Document URL (optional)",
            value: form.docUrl || "",
            onChange: (v) =>
              setForm({
                ...form,
                docUrl: v,
              }),
            placeholder: "Drive/Dropbox link to medical certificate or proof",
          }),
          form._err ? llqaV77Box(form._err, c.danger) : null, // v79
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
                onClick: sL,
                icon: Calendar,
              },
              "Submit",
            ),
          ),
        ),
      ),
  );
};

