const SalesMod = ({
  students,
  setStudents,
  salesMasterData,
  upsertSalesMaster,
  teachers,
  setTeachers,
  salesReferrals,
  setSalesReferrals,
}) => {
  const [tab, setTab] = useState(() => llqaTakeTab("sales", "master"));
  useEffect(() => llqaOnTab("sales", setTab), []); // v65: open on a tab from the Dashboard
  const [search, setSearch] = useState("");
  const [fStatus, setFStatus] = useState("all");
  const [fTeacher, setFTeacher] = useState("all");
  const [modal, setModal] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [pf, setPf] = useState({});
  const [refForm, setRefForm] = useState({});
  const master = salesMasterData || [];
  const current = students || [];
  const refs = salesReferrals || [];
  const masterActive = master.filter(
    (m) => m.status === "active" && m._inSystem !== false,
  );
  // v103: one deleted from the system stood under their last status too ("active" in green, On Leave, Quit): each student counts once
  const gone = (m) => m._inSystem === false;
  const wasText = (m) => (m.status === "leave" ? "was on leave" : m.status === "quit" ? "had quit" : "was " + (m.status || "active"));
  const masterLeave = master.filter((m) => m.status === "leave" && !gone(m));
  const masterQuit = master.filter((m) => m.status === "quit" && !gone(m));
  const masterRemoved = master.filter(gone);
  const teacherOpts = [
    "all",
    ...Array.from(new Set([...master, ...current].flatMap((m) => [m.teacher, ...llqaTeachersOf(m)]).filter(Boolean))).sort(), // v93: each teacher of a subject student
  ];
  const matchSearch = (o, ql) =>
    [o.name, o.code, o.parent, o.course, o.teacher, llqaTeacherText(o, ""), o.country, o.state].some(
      (v) =>
        String(v || "")
          .toLowerCase()
          .includes(ql),
    );
  const filteredMaster = useMemo(() => {
    let d = master;
    if (fStatus !== "all")
      d =
        fStatus === "removed"
          ? d.filter(gone)
          : d.filter((m) => m.status === fStatus && !gone(m));
    if (fTeacher !== "all") d = d.filter((m) => m.teacher === fTeacher || llqaTeachesStu({ name: fTeacher }, m));
    if (search) {
      const ql = search.toLowerCase();
      d = d.filter((m) => matchSearch(m, ql));
    }
    return d;
  }, [master, fStatus, fTeacher, search]);
  const filteredCurrent = useMemo(() => {
    let d = current;
    if (fStatus !== "all") d = d.filter((s) => s.status === fStatus);
    if (fTeacher !== "all") d = d.filter((s) => s.teacher === fTeacher || llqaTeachesStu({ name: fTeacher }, s));
    if (search) {
      const ql = search.toLowerCase();
      d = d.filter((s) => matchSearch(s, ql));
    }
    return d;
  }, [current, fStatus, fTeacher, search]);
  const oView = (rec) =>
    setModal({
      type: "view",
      data: rec,
    });
  const oEdit = (rec) => {
    setEditForm(llqaFormOpen({
      ...rec,
      ...(current.find((s) => String(s.id) === String(rec.id)) || {}), // v93: the student as they are now, not the archive's copy
    }));
    setModal({
      type: "edit",
      data: rec,
    });
  };
  const sts0 = () => current || [];
  const live = !!(modal && modal.type === "edit" && current.some((x) => String(x.id) === String(editForm.id))); // v93: in the system (not only in the archive)
  const saveEdit = () => {
    const id = editForm.id;
    const before =
      current.find((s) => String(s.id) === String(id)) ||
      (modal && modal.data) ||
      {};
    // v93: a student in the system is saved by the shared rules (people.js), the same as on the Students page: what was
    // cleared is cleared, the Timetable follows, the teacher and times change only through Change classes
    if (current.find((s) => String(s.id) === String(id))) {
      const ef = llqaFormNow(editForm, before);
      const quit = ef.status === "quit" && before.status !== "quit";
      const back = before.status === "quit" && ef.status === "active";
      const res = llqaStudentEdit(id, { ...ef, status: quit || back ? before.status : ef.status });
      if (res.error) llqaSay(res.error);
      if (!res.ok) return;
      setModal(null);
      if (quit) setTimeout(() => llqaOpen("quit", { studentId: id }), 50); // the reason, and their slots are freed
      if (back) {
        llqaWinbackReturn(res.student);
        setTimeout(() => llqaToast({ kind: "info", key: "back-" + id, ttl: 15000, text: "✓ " + res.student.name + " is active again. " + llqaStudentBack(id), actions: [{ label: "Change classes", run: () => llqaOpen("reschedule", { studentId: id }) }] }), 300);
      }
      return;
    }
    // removed from the system: the permanent archive only
    const ef = llqaStudentRec(llqaFormNow(editForm, (salesMasterData || []).find((s) => s && String(s.id) === String(id))));
    const inT = llqaInTrial(ef);
    ef.trial = inT ? "trial" : "";
    if (inT && !ef.trialStart) ef.trialStart = todayPK();
    if (inT) ef.trialTarget = llqaTrialTarget(ef);
    upsertSalesMaster([{ ...ef }]);
    setModal(null);
  };
  const oDelete = (rec) =>
    setModal({
      type: "delete",
      data: rec,
    });
  const doDelete = () => {
    llqaStudentRemove(modal.data.id, true); // v93: shared with the Students page (asked in this window)
    setModal(null);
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
      fee: "trial", // v64.5: Sales enrolls trial students (choose "paid" for a direct enrollment)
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
  // v64: turn a referral into a student in one step (form pre-filled).
  const oEnrollRef = (r) => {
    setPf({
      name: r.studentName || "",
      age: "",
      gender: "",
      parent: "",
      country: llqaCountryOf(r.country) || "USA",
      state: llqaStateOf(llqaCountryOf(r.country) || "USA", r.state),
      course: r.course || "Quran",
      teacher: "",
      fee: "trial",
      time: "",
      dor: todayPK(),
      // v93: the contact is a phone number or an email address, each in its own box
      phone: /@/.test(r.contact || "") ? "" : r.contact || "",
      email: /@/.test(r.contact || "") ? r.contact : "",
      hoursPerWeek: "",
      classType: "Regular",
      fee_amount: "",
      currency: LLQA_COUNTRY_CUR[llqaCountryOf(r.country)] || "USD", // v93
      notes: r.notes || "",
      family: "",
      referredBy: r.referredBy || "",
      _refId: r.id,
    });
    setModal({
      type: "addNew",
    });
  };
  // v93: the shared rules (people.js), the same as on the Students page
  const saveNewSales = () => {
    const res = llqaStudentAdd(pf, { refId: pf._refId, waitId: pf._waitId, leadId: pf._leadId });
    if (res.error) llqaSay(res.error);
    if (res.ok) setModal(null);
  };
  const REF_STATUSES = [
    "New",
    "Contacted",
    "Trial Scheduled",
    "Enrolled",
    "Declined",
  ];
  const refStatusColor = (st) =>
    ({
      New: "accent",
      Contacted: "cyan",
      "Trial Scheduled": "warn",
      Enrolled: "success",
      Declined: "danger",
    })[st] || "accent";
  const oAddRef = () => {
    setRefForm({
      studentName: "",
      referredBy: "",
      relationship: "",
      contact: "",
      country: "USA",
      state: "",
      course: "Quran",
      date: todayPK(),
      status: "New",
      reward: "",
      notes: "",
    });
    setModal({
      type: "refAdd",
    });
  };
  const oEditRef = (r) => {
    setRefForm(llqaFormOpen(r));
    setModal({
      type: "refEdit",
      data: r,
    });
  };
  const saveRef = () => {
    if (!refForm.studentName || !refForm.studentName.trim()) {
      llqaSay("Please enter the referred student's name.", ["New Student Name"]);
      return;
    }
    if (modal.type === "refEdit") {
      const cur = refs.find((r) => r.id === refForm.id);
      if (!cur) return alert(LLQA_GONE_TEXT);
      const g = llqaFormNow(refForm, cur), s = refKid(g), by = llqaClean(g.referredBy);
      if (s && by && by !== llqaClean(s.referredBy)) llqaStuPatch(s, { referredBy: by }); // v93: their record says the same
      setSalesReferrals((prev) => (prev || []).map((r) => (r.id === g.id ? { ...r, ...g, ...(s ? { studentName: s.name } : {}) } : r)));
    } else {
      const rec = { ...refForm, studentName: llqaClean(refForm.studentName), referredBy: llqaClean(refForm.referredBy), contact: llqaClean(refForm.contact), id: llqaNewNum() };
      const add = () => {
        setSalesReferrals((prev) => [...(prev || []), rec]);
        setModal(null);
      };
      // v100: the same child referred twice (two rewards for one)
      const k = llqaNameKey, same = refs.find((x) => x && k(x.studentName) === k(rec.studentName) && x.status !== "Declined" && (k(x.referredBy) === k(rec.referredBy) || (rec.contact && k(x.contact) === k(rec.contact))));
      if (!same) return add();
      return llqaConfirm("“" + same.studentName + "” is already in the referrals" + (same.referredBy ? " (referred by " + same.referredBy + (llqaIsDay(same.date) ? ", " + llqaDateLabel(same.date) : "") + ")" : "") + ". Add a second one?", add, { yes: "Add it", title: "Already in the referrals" });
    }
    setModal(null);
  };
  const oDeleteRef = (r) =>
    setModal({
      type: "refDelete",
      data: r,
    });
  // v93: a student with "Referred by" gets a referral by itself, so a deleted one came back a second later
  const refKid = (r) => (r && r.studentId != null && r.studentId !== "" && current.find((x) => String(x.id) === String(r.studentId))) || null;
  const refStu = (r) => {
    const s = refKid(r);
    return s && String(s.referredBy || "").trim() && !refs.some((x) => x.id !== r.id && String(x.studentId) === String(s.id)) ? s : null;
  };
  const doDeleteRef = () => {
    const r = modal.data, s = refStu(r);
    if (s) llqaStuPatch(s, { referredBy: "" });
    setSalesReferrals((prev) => (prev || []).filter((x) => x.id !== r.id));
    setModal(null);
  };
  const thisMonth = todayPK().slice(0, 7);
  const refsFiltered = useMemo(() => {
    let d = refs;
    if (fStatus !== "all") d = d.filter((r) => r.status === fStatus);
    if (search) {
      const ql = search.toLowerCase();
      d = d.filter((r) =>
        [
          r.studentName,
          r.referredBy,
          r.relationship,
          r.contact,
          r.course,
          r.country,
        ].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(ql),
        ),
      );
    }
    return d;
  }, [refs, fStatus, search]);
  const statusColor = (st) =>
    ({
      active: "success",
      leave: "warn",
      quit: "danger",
      new: "cyan",
    })[st] || "accent";
  const exportCSV = (rows, kind) => {
    let cols, mapper;
    if (kind === "references") {
      cols = [
        "New Student",
        "Referred By",
        "Relationship",
        "Contact",
        "Country",
        "Course",
        "Date",
        "Status",
        "Reward",
        "Notes",
      ];
      mapper = (r) => [
        r.studentName,
        r.referredBy,
        r.relationship,
        r.contact,
        r.country,
        r.course,
        r.date,
        r.status,
        r.reward,
        r.notes,
      ];
    } else if (kind === "master") {
      cols = [
        "Name",
        "Code",
        "Parent",
        "Course",
        "Teacher",
        "Country",
        "State",
        "Enrolled",
        "Status",
        "In System",
      ];
      mapper = (r) => [
        r.name,
        r.code,
        r.parent,
        r.course,
        llqaTeacherText(r, ""),
        r.country,
        r.state,
        r.dor,
        gone(r) ? wasText(r) : r.status,
        gone(r) ? "Removed" + (llqaIsDay(r._removedDate) ? " " + r._removedDate : "") : "Yes",
      ];
    } else {
      cols = [
        "Name",
        "Code",
        "Parent",
        "Course",
        "Teacher",
        "Country",
        "State",
        "Time",
        "Fee",
        "Status",
      ];
      mapper = (r) => [
        r.name,
        r.code,
        r.parent,
        r.course,
        llqaTeacherText(r, ""),
        r.country,
        r.state,
        r.time,
        r.fee,
        r.status,
      ];
    }
    const safe = (v) =>
      '"' +
      String(v == null ? "" : v)
        .split('"')
        .join('""') +
      '"';
    let csv = cols.join(",") + "\n";
    rows.forEach((r) => {
      csv += mapper(r).map(safe).join(",") + "\n";
    });
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      (kind === "references"
        ? "Sales-References-"
        : kind === "master"
          ? "Sales-Master-Data-"
          : "Current-Students-") +
      todayPK() +
      ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  const thStyle = {
    padding: "9px 10px",
    textAlign: "left",
    color: c.textSec,
    fontWeight: 600,
    fontSize: 10,
    textTransform: "uppercase",
    borderBottom: "1px solid " + c.border,
    background: c.bgDeep,
    whiteSpace: "nowrap",
  };
  const tdStyle = {
    padding: "8px 10px",
  };
  const renderStudentTable = (rows, isMstr) =>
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
              "Parent",
              "Course",
              "Teacher",
              "Country",
              isMstr ? "Enrolled" : "Time",
              isMstr ? "System" : "Fee",
              "Status",
              "",
            ].map((h) =>
              React.createElement(
                "th",
                {
                  key: h,
                  style: thStyle,
                },
                h,
              ),
            ),
          ),
        ),
        React.createElement(
          "tbody",
          null,
          rows.length === 0
            ? React.createElement(
                "tr",
                null,
                React.createElement(
                  "td",
                  {
                    colSpan: 11,
                    style: {
                      padding: 30,
                      textAlign: "center",
                      color: c.textMuted,
                      fontSize: 12,
                    },
                  },
                  (isMstr ? master : current).length ? "No records match your search or filters." : isMstr ? "No students yet. Every student you add is kept here for good." : "No students yet. Add your first student with \u201cAdd Student\u201d.", // v70
                ),
              )
            : rows.map((r, i) => {
                const removed = gone(r);
                return React.createElement(
                  "tr",
                  {
                    key: r.id,
                    style: {
                      borderBottom: "1px solid " + c.border,
                      background: removed
                        ? llqaAlpha(c.dangerBg, "44")
                        : i % 2
                          ? llqaAlpha(c.bgDeep, "88")
                          : "transparent",
                      opacity: removed ? 0.85 : 1,
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textMuted,
                      },
                    },
                    i + 1,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        fontWeight: 600,
                        color: c.text,
                      },
                    },
                    r.name,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        fontFamily: "monospace",
                        color: c.text,
                      },
                    },
                    r.code,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textSec,
                        maxWidth: 160,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      },
                    },
                    r.parent,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.cyan,
                      },
                    },
                    r.course,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textSec,
                      },
                    },
                    llqaTeacherText(r, ""),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: tdStyle,
                    },
                    React.createElement(Badge, {
                      text: r.country || "\u2014",
                      color: "purple",
                    }),
                  ),
                  isMstr
                    ? React.createElement(
                        "td",
                        {
                          style: {
                            ...tdStyle,
                            color: c.textSec,
                          },
                        },
                        r.dor || "\u2014",
                      )
                    : React.createElement(
                        "td",
                        {
                          style: {
                            ...tdStyle,
                            color: c.textSec,
                          },
                        },
                        llqaTimeText(r.time) || "\u2014",
                      ),
                  isMstr
                    ? React.createElement(
                        "td",
                        {
                          style: tdStyle,
                        },
                        removed
                          ? React.createElement(
                              "span",
                              {
                                title: llqaIsDay(r._removedDate) ? "Deleted on " + llqaDateYear(r._removedDate) : "Deleted from the CRM",
                                style: {
                                  color: c.danger,
                                  fontSize: 10,
                                  fontWeight: 600,
                                },
                              },
                              "\u2716 Removed",
                            )
                          : React.createElement(
                              "span",
                              {
                                style: {
                                  color: c.success,
                                  fontSize: 10,
                                  fontWeight: 600,
                                },
                              },
                              "\u2713 In system",
                            ),
                      )
                    : React.createElement(
                        "td",
                        {
                          style: tdStyle,
                        },
                        React.createElement(Badge, {
                          text: r.fee || "\u2014",
                          color:
                            r.fee === "paid"
                              ? "success"
                              : r.fee === "overdue"
                                ? "danger"
                                : "accent",
                        }),
                      ),
                  React.createElement(
                    "td",
                    {
                      style: tdStyle,
                    },
                    removed
                      ? React.createElement("span", { style: { color: c.textSec, fontSize: 11 }, title: "Deleted from the CRM. This was the last status before." }, wasText(r)) // v103
                      : React.createElement(Badge, {
                          text: r.status || "\u2014",
                          color: statusColor(r.status),
                        }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        whiteSpace: "nowrap",
                      },
                    },
                    React.createElement(
                      "button",
                      {
                        onClick: () => oView(r),
                        title: "View details",
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.accent,
                        },
                      },
                      React.createElement(Eye, {
                        size: 14,
                      }),
                    ),
                    React.createElement(
                      "button",
                      {
                        onClick: () => oEdit(r),
                        title: "Edit",
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.warn,
                        },
                      },
                      React.createElement(Edit2, {
                        size: 14,
                      }),
                    ),
                    !isMstr &&
                      React.createElement(
                        "button",
                        {
                          onClick: () => oDelete(r),
                          title:
                            "Delete from live roster (stays in Master archive)",
                          style: {
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 3,
                            color: c.danger,
                          },
                        },
                        React.createElement(Trash2, {
                          size: 14,
                        }),
                      ),
                  ),
                );
              }),
        ),
      ),
    );
  const renderRefTable = () =>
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
              "New Student",
              "Referred By",
              "Relationship",
              "Contact",
              "Course",
              "Date",
              "Status",
              "",
            ].map((h) =>
              React.createElement(
                "th",
                {
                  key: h,
                  style: thStyle,
                },
                h,
              ),
            ),
          ),
        ),
        React.createElement(
          "tbody",
          null,
          refsFiltered.length === 0
            ? React.createElement(
                "tr",
                null,
                React.createElement(
                  "td",
                  {
                    colSpan: 9,
                    style: {
                      padding: 30,
                      textAlign: "center",
                      color: c.textMuted,
                      fontSize: 12,
                    },
                  },
                  "No referrals yet. Click \u201CAdd Reference\u201D to log a student who came through a referral.",
                ),
              )
            : refsFiltered.map((r, i) =>
                React.createElement(
                  "tr",
                  {
                    key: r.id,
                    style: {
                      borderBottom: "1px solid " + c.border,
                      background: i % 2 ? llqaAlpha(c.bgDeep, "88") : "transparent",
                    },
                  },
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textMuted,
                      },
                    },
                    i + 1,
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        fontWeight: 600,
                        color: c.text,
                      },
                    },
                    r.studentName,
                    r._auto &&
                      React.createElement(
                        "span",
                        {
                          style: {
                            marginLeft: 6,
                            fontSize: 9,
                            fontWeight: 700,
                            color: c.purple,
                            background: c.purpleBg,
                            padding: "1px 5px",
                            borderRadius: 4,
                            textTransform: "uppercase",
                            letterSpacing: 0.5,
                          },
                        },
                        "auto",
                      ),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textSec,
                      },
                    },
                    r.referredBy || "\u2014",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textSec,
                      },
                    },
                    r.relationship || "\u2014",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textSec,
                        fontFamily: "monospace",
                      },
                    },
                    r.contact || "\u2014",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.cyan,
                      },
                    },
                    r.course || "\u2014",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        color: c.textSec,
                      },
                    },
                    r.date || "\u2014",
                  ),
                  React.createElement(
                    "td",
                    {
                      style: tdStyle,
                    },
                    React.createElement(Badge, {
                      text: r.status || "New",
                      color: refStatusColor(r.status),
                    }),
                  ),
                  React.createElement(
                    "td",
                    {
                      style: {
                        ...tdStyle,
                        whiteSpace: "nowrap",
                      },
                    },
                    !r.studentId &&
                      r.status !== "Enrolled" &&
                      React.createElement(
                        "button",
                        {
                          onClick: () => oEnrollRef(r),
                          title: "Enroll as a student (Add Student opens pre-filled)",
                          style: {
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 3,
                            color: c.success,
                          },
                        },
                        React.createElement(UserPlus, {
                          size: 14,
                        }),
                      ),
                    React.createElement(
                      "button",
                      {
                        onClick: () => oEditRef(r),
                        title: "Edit",
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.warn,
                        },
                      },
                      React.createElement(Edit2, {
                        size: 14,
                      }),
                    ),
                    React.createElement(
                      "button",
                      {
                        onClick: () => oDeleteRef(r),
                        title: "Delete referral",
                        style: {
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 3,
                          color: c.danger,
                        },
                      },
                      React.createElement(Trash2, {
                        size: 14,
                      }),
                    ),
                  ),
                ),
              ),
        ),
      ),
    );
  // v64: Booking Health — compares every student's saved class times with the
  // Timetable and repairs the safe problems in one click.
  const renderHealth = () => {
    const B = LLQABooking;
    const H = B.healthFor(teachers, students, salesMasterData);
    const ql = (search || "").toLowerCase();
    const match = (x) =>
      !ql ||
      [x.stu && x.stu.name, x.stu && x.stu.parent, x.teacher, x.problem, x.label].some(
        (v) => String(v || "").toLowerCase().includes(ql),
      );
    // v98: also a make-up or a substitute's class at the time of another class, on its date
    const dated = llqaClashes().filter((x) => x.date).map((x) => ({
      kind: "clash", stu: llqaFindStudent(x.sides[0].sid) || { name: x.sides[0].name }, teacher: [...new Set(x.sides.map((y) => y.teacher))].join(", "),
      label: llqaDateLabel(x.date) + " " + B.fmt12(x.slot) + " PKT", problem: x.text + " One of the two must move.", acts: llqaClashActs(x),
    }));
    const action = [...dated, ...H.issues].filter(
      (x) => x.kind !== "info" && x.kind !== "extra" && x.kind !== "clock" && match(x),
    );
    const info = H.issues.filter((x) => (x.kind === "info" || x.kind === "extra") && match(x));
    const clock = H.issues.filter((x) => x.kind === "clock" && match(x));
    const fixable = action.filter((x) => x.fix);
    const n = (k) => H.issues.filter((x) => x.kind === k).length + (k === "clash" ? dated.length : 0);
    const runFixes = (list) => {
      if (!list.length || !setTeachers || !teachers) return;
      if (
        !confirm(
          "Apply " + list.length + " fix" + (list.length === 1 ? "" : "es") + " to the Timetable?\n\n" +
            list.slice(0, 12).map((x) => "• " + ((x.stu && x.stu.name) || "?") + " — " + x.problem).join("\n") +
            (list.length > 12 ? "\n… and " + (list.length - 12) + " more" : ""),
        )
      )
        return;
      const res = B.applyFixes(teachers, list.map((x) => x.fix));
      setTeachers(res.teachers);
      alert(
        "✓ " + res.done + " fix" + (res.done === 1 ? "" : "es") + " applied to the Timetable." +
          (res.skipped.length ? "\n\nSkipped (the Timetable changed meanwhile):\n• " + res.skipped.join("\n• ") : ""),
      );
    };
    const KIND = {
      missing: ["Not booked", c.warn],
      wrongday: ["Wrong day", c.danger],
      clash: ["Clash", c.danger],
      quit: ["Quit — still booked", c.purple],
      removed: ["Removed — still booked", c.purple],
    };
    return React.createElement(
      "div",
      null,
      React.createElement(
        "div",
        {
          style: {
            padding: "10px 12px",
            background: c.accentBg,
            border: "1px solid " + llqaAlpha(c.accent, "33"),
            borderRadius: 8,
            color: c.textSec,
            fontSize: 11,
            lineHeight: 1.6,
            marginBottom: 12,
          },
        },
        "Checks every student's saved class days and times against the Timetable: classes never booked, classes on the wrong day, two classes at the same time (every week, or a make-up or a substitute's class on one date), and slots still held by students who quit or were removed. Safe fixes only book free slots or free slots that belong to that same student — nothing else is touched.",
      ),
      React.createElement(
        "div",
        { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 } },
        React.createElement(SC, { icon: Users, label: "Students checked", value: H.checked, color: c.accent }),
        React.createElement(SC, { icon: Check, label: "All correct", value: H.okCount, color: c.success }),
        React.createElement(SC, { icon: Calendar, label: "Not booked", value: n("missing"), color: c.warn }),
        React.createElement(SC, { icon: AlertTriangle, label: "Wrong day / clash", value: n("wrongday") + n("clash"), color: c.danger }),
        React.createElement(SC, { icon: UserX, label: "Left but holding slots", value: n("quit") + n("removed"), color: c.purple }),
      ),
      action.length === 0
        ? React.createElement(
            "div",
            {
              style: {
                padding: 22,
                textAlign: "center",
                color: c.success,
                background: c.successBg,
                borderRadius: 10,
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 12,
              },
            },
            H.checked
              ? "✓ Every checked student's classes match the Timetable."
              : "No students with saved class times to check yet.",
          )
        : React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 } },
              React.createElement(
                "div",
                { style: { color: c.textSec, fontSize: 12 } },
                action.length + " problem" + (action.length === 1 ? "" : "s") + " found · " + fixable.length + " can be fixed automatically",
              ),
              fixable.length > 0 &&
                React.createElement(
                  Btn,
                  { icon: Check, onClick: () => runFixes(fixable) },
                  "Fix " + fixable.length + " safe issue" + (fixable.length === 1 ? "" : "s"),
                ),
            ),
            React.createElement(
              "div",
              { style: { overflowX: "auto", border: "1px solid " + c.border, borderRadius: 10, marginBottom: 12 } },
              React.createElement(
                "table",
                { style: { width: "100%", borderCollapse: "collapse", fontSize: 12 } },
                React.createElement(
                  "thead",
                  null,
                  React.createElement(
                    "tr",
                    null,
                    ["Student", "Teacher", "Class", "Problem", ""].map((h, i) =>
                      React.createElement("th", { key: i, style: thStyle }, h),
                    ),
                  ),
                ),
                React.createElement(
                  "tbody",
                  null,
                  action.map((x, i) => {
                    const k = KIND[x.kind] || [x.kind, c.textSec];
                    return React.createElement(
                      "tr",
                      { key: i, style: { borderBottom: "1px solid " + c.border } },
                      React.createElement(
                        "td",
                        { style: { ...tdStyle, color: c.text, fontWeight: 600 } },
                        (x.stu && x.stu.name) || "?",
                        React.createElement(
                          "div",
                          { style: { color: c.textMuted, fontSize: 10, fontWeight: 400 } },
                          (x.stu && x.stu.parent) || "",
                        ),
                      ),
                      React.createElement("td", { style: { ...tdStyle, color: c.textSec } }, x.teacher || "—"),
                      React.createElement("td", { style: { ...tdStyle, color: c.textSec, fontSize: 11 } }, x.label || ""),
                      React.createElement(
                        "td",
                        { style: tdStyle },
                        React.createElement("span", { style: { color: k[1], fontWeight: 700, fontSize: 11 } }, k[0]),
                        React.createElement(
                          "div",
                          { style: { color: c.textSec, fontSize: 11 } },
                          x.problem + (x.note ? " — " + x.note : ""),
                        ),
                      ),
                      React.createElement(
                        "td",
                        { style: { ...tdStyle, whiteSpace: "nowrap" } },
                        x.fix
                          ? React.createElement(
                              Btn,
                              { variant: "outline", onClick: () => runFixes([x]) },
                              x.fix.type === "free" ? "Free slots" : x.fix.type === "move" ? "Move" : "Book",
                            )
                          : x.acts || (x.stu && x.stu.id != null && x.stu.id !== "" && llqaFindStudent(x.stu.id)) // v98: straight to the window that moves the class
                            ? React.createElement("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } }, (x.acts || [{ label: "Change classes", run: () => llqaOpen("reschedule", { studentId: x.stu.id }) }]).map((a, j) => llqaMini(a.label, a.run, { key: j, tone: "accent" })))
                            : React.createElement("span", { style: { color: c.textMuted, fontSize: 11 } }, "Fix in Timetable"),
                      ),
                    );
                  }),
                ),
              ),
            ),
          ),
      clock.length > 0 &&
        React.createElement(
          "details",
          {
            style: {
              color: c.textSec,
              fontSize: 11,
              marginBottom: 12,
              padding: "8px 12px",
              background: c.accentBg,
              border: "1px solid " + llqaAlpha(c.accent, "33"),
              borderRadius: 8,
            },
          },
          React.createElement(
            "summary",
            { style: { cursor: "pointer", color: c.accent, fontWeight: 600, lineHeight: 1.5 } },
            llqaLabel("🕐 " + clock.length + " class" + (clock.length === 1 ? " is" : "es are") +
              " still on the Pakistan time from before the student's clock change, so the family's local time has moved. Tell these families, or move the classes in Class Shifting."),
          ),
          clock.map((x, i) =>
            React.createElement(
              "div",
              { key: i, style: { padding: "4px 0", borderBottom: "1px solid " + c.border } },
              ((x.stu && x.stu.name) || "?") + " (" + (x.teacher || "?") + ") — " + x.label + " — " + x.problem,
            ),
          ),
        ),
      info.length > 0 &&
        React.createElement(
          "details",
          { style: { color: c.textSec, fontSize: 11, marginBottom: 12 } },
          React.createElement(
            "summary",
            { style: { cursor: "pointer", marginBottom: 6 } },
            info.length + " note" + (info.length === 1 ? "" : "s") + " that can't be checked automatically (older records, extra classes added in the Timetable)",
          ),
          info.map((x, i) =>
            React.createElement(
              "div",
              { key: i, style: { padding: "4px 0", borderBottom: "1px solid " + c.border } },
              ((x.stu && x.stu.name) || "?") + " — " + (x.label ? x.label + " — " : "") + x.problem,
            ),
          ),
        ),
    );
  };
  const isMaster = tab === "master";
  const isRefs = tab === "references";
  const isHealth = tab === "health";
  const studentRows = isMaster ? filteredMaster : filteredCurrent;
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 14,
          marginBottom: 18,
          flexWrap: "wrap",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            width: 48,
            height: 48,
            borderRadius: 12,
            background: llqaAlpha(c.purple, "22"),
            border: "1px solid " + llqaAlpha(c.purple, "55"),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          },
        },
        React.createElement(Target, {
          size: 24,
          color: c.purple,
        }),
      ),
      React.createElement(
        "div",
        {
          style: {
            flex: 1,
            minWidth: 200,
          },
        },
        React.createElement(
          "h1",
          {
            style: {
              color: c.text,
              margin: 0,
              fontSize: 22,
              fontWeight: 700,
            },
          },
          "Sales",
        ),
        React.createElement(
          "div",
          {
            style: {
              color: c.textSec,
              fontSize: 11,
              marginTop: 4,
            },
          },
          "Permanent student master archive \xB7 live roster \xB7 referrals",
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
        isRefs
          ? React.createElement(
              Btn,
              {
                icon: Plus,
                onClick: oAddRef,
              },
              "Add Reference",
            )
          : React.createElement(
              Btn,
              {
                icon: UserPlus,
                onClick: oAdd,
              },
              "Add Student",
            ),
        React.createElement(
          Btn,
          {
            variant: "outline",
            icon: Download,
            onClick: () =>
              exportCSV(
                isRefs ? refsFiltered : studentRows,
                isRefs ? "references" : isMaster ? "master" : "current",
              ),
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
        ["master", "Sales Master Data"],
        ["current", "Current Students List"],
        // v65 / v66 tabs (number = needs action)
        ["autopilot", "🤖 Autopilot" + (llqaTabBadge("autopilot") ? " · " + llqaTabBadge("autopilot") : "")],
        ["pipeline", "🧪 Trial Pipeline" + (llqaTabBadge("pipeline") ? " · " + llqaTabBadge("pipeline") : "")],
        ["contacts", "💬 Contacts & Messages"],
        ["waitlist", "⏳ Waitlist" + (llqaTabBadge("waitlist") ? " · " + llqaTabBadge("waitlist") + " free" : "")],
        // v66
        ["fees", "💰 Fee Cycle" + (llqaTabBadge("fees") ? " · " + llqaTabBadge("fees") + " overdue" : "")],
        ["requests", "📨 Requests" + (llqaTabBadge("requests") ? " · " + llqaTabBadge("requests") : "")],
        ["references", "References"],
        ["health", "Booking Health"],
        ["clock", "🕐 Clock Changes" + (llqaTabBadge("clock") ? " · " + llqaTabBadge("clock") : "")],
        // v67
        ["leads", "🎯 Leads" + (llqaTabBadge("leads") ? " · " + llqaTabBadge("leads") : "")],
        ["revenue", "📈 Revenue & Churn"],
        ["winback", "↩ Win-back & Referrals" + (llqaTabBadge("winback") ? " · " + llqaTabBadge("winback") : "")],
      ].map(([k, l]) =>
        React.createElement(
          "button",
          {
            key: k,
            onClick: () => {
              setTab(k);
              setFStatus("all");
            },
            style: {
              padding: "8px 18px",
              borderRadius: 6,
              border:
                tab === k ? "1px solid transparent" : "1px solid " + c.border,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 600,
              background: tab === k ? c.accentFill : "transparent",
              color: tab === k ? c.accentText : c.textSec,
            },
          },
          llqaTabContent(k, l), // v69: an icon per tab (no emoji)
        ),
      ),
    ),
    isMaster &&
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
          label: "Total Ever Enrolled",
          value: master.length,
          color: c.accent,
        }),
        React.createElement(SC, {
          icon: Check,
          label: "Active Now",
          value: masterActive.length,
          color: c.success,
        }),
        React.createElement(SC, {
          icon: Coffee,
          label: "On Leave",
          value: masterLeave.length,
          color: c.warn,
        }),
        React.createElement(SC, {
          icon: UserX,
          label: "Quit",
          value: masterQuit.length,
          color: c.danger,
        }),
        React.createElement(SC, {
          icon: Trash2,
          label: "Removed from System",
          value: masterRemoved.length,
          color: masterRemoved.length > 0 ? c.purple : c.textMuted,
        }),
      ),
    tab === "current" &&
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
          label: "Current Total",
          value: current.length,
          color: c.accent,
        }),
        React.createElement(SC, {
          icon: Check,
          label: "Active",
          value: current.filter((s) => s.status === "active").length,
          color: c.success,
        }),
        React.createElement(SC, {
          icon: Coffee,
          label: "On Leave",
          value: current.filter((s) => s.status === "leave").length,
          color: c.warn,
        }),
        React.createElement(SC, {
          icon: UserX,
          label: "Quit",
          value: current.filter((s) => s.status === "quit").length,
          color: c.danger,
        }),
      ),
    isRefs &&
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
          label: "Total Referrals",
          value: refs.length,
          color: c.accent,
        }),
        React.createElement(SC, {
          icon: Clock,
          label: "New / Pending",
          value: refs.filter(
            (r) => r.status === "New" || r.status === "Contacted",
          ).length,
          color: c.warn,
        }),
        React.createElement(SC, {
          icon: Check,
          label: "Enrolled",
          value: refs.filter((r) => r.status === "Enrolled").length,
          color: c.success,
        }),
        React.createElement(SC, {
          icon: TrendingUp,
          label: "This Month",
          value: refs.filter(
            (r) => String(r.date || "").slice(0, 7) === thisMonth,
          ).length,
          color: c.cyan,
        }),
      ),
    isMaster &&
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 14px",
            background: c.accentBg,
            border: "1px solid " + llqaAlpha(c.accent, "33"),
            borderRadius: 8,
            marginBottom: 14,
            fontSize: 11,
            color: c.textSec,
          },
        },
        React.createElement(Shield, {
          size: 14,
          color: c.accent,
        }),
        React.createElement(
          "span",
          null,
          React.createElement(
            "strong",
            {
              style: {
                color: c.accent,
              },
            },
            "Permanent archive: ",
          ),
          "every student from day one is kept here forever. Records stay even after a student is deleted elsewhere \u2014 deletion is disabled on this tab by design. Edits and status changes from Operations sync automatically.",
        ),
      ),
    isRefs &&
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 14px",
            background: c.purpleBg,
            border: "1px solid " + llqaAlpha(c.purple, "33"),
            borderRadius: 8,
            marginBottom: 14,
            fontSize: 11,
            color: c.textSec,
          },
        },
        React.createElement(UserPlus, {
          size: 14,
          color: c.purple,
        }),
        React.createElement(
          "span",
          null,
          React.createElement(
            "strong",
            {
              style: {
                color: c.purple,
              },
            },
            "Referrals: ",
          ),
          "log every new student who comes through a referral \u2014 who referred them, the relationship, and how the lead is progressing. Move status to ",
          React.createElement(
            "strong",
            {
              style: {
                color: c.success,
              },
            },
            "Enrolled",
          ),
          " once they join, then add them as a full student from the other tabs.",
        ),
      ),
    !LLQA_SALES_TABS[tab] && // v65: the new tabs have their own search
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 8,
          marginBottom: 14,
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
          placeholder: isRefs
            ? "Search referred student, referrer, contact, course..."
            : "Search name, code, parent, course, teacher, country...",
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
          value: fStatus,
          onChange: (e) => setFStatus(e.target.value),
          style: {
            padding: "8px 10px",
            background: c.bgInput,
            border: "1px solid " + c.border,
            borderRadius: 7,
            color: c.text,
            fontSize: 11,
          },
        },
        isRefs
          ? [
              React.createElement(
                "option",
                {
                  key: "all",
                  value: "all",
                },
                "All Statuses",
              ),
              ...REF_STATUSES.map((st) =>
                React.createElement(
                  "option",
                  {
                    key: st,
                    value: st,
                  },
                  st,
                ),
              ),
            ]
          : [
              React.createElement(
                "option",
                {
                  key: "all",
                  value: "all",
                },
                "All Statuses",
              ),
              React.createElement(
                "option",
                {
                  key: "active",
                  value: "active",
                },
                "Active",
              ),
              React.createElement(
                "option",
                {
                  key: "leave",
                  value: "leave",
                },
                "On Leave",
              ),
              React.createElement(
                "option",
                {
                  key: "quit",
                  value: "quit",
                },
                "Quit",
              ),
              isMaster &&
                React.createElement(
                  "option",
                  {
                    key: "removed",
                    value: "removed",
                  },
                  "Removed from System",
                ),
            ],
      ),
      !isRefs &&
        React.createElement(
          NativeSelectWrapper,
          {
            value: fTeacher,
            onChange: (e) => setFTeacher(e.target.value),
            style: {
              padding: "8px 10px",
              background: c.bgInput,
              border: "1px solid " + c.border,
              borderRadius: 7,
              color: c.text,
              fontSize: 11,
              maxWidth: 200,
            },
          },
          teacherOpts.map((t) =>
            React.createElement(
              "option",
              {
                key: t,
                value: t,
              },
              t === "all" ? "All Teachers" : t,
            ),
          ),
        ),
    ),
    LLQA_SALES_TABS[tab]
      ? React.createElement(LLQASalesTab, {
          tab,
          students: current,
          teachers,
          setTeachers,
          setStudents,
          upsertSalesMaster,
          salesMasterData: master,
          openAdd: (p) => {
            setPf(p);
            setModal({ type: "addNew" });
          },
        })
      : isHealth
      ? renderHealth()
      : isRefs
        ? renderRefTable()
        : renderStudentTable(studentRows, isMaster),
    modal &&
      modal.type === "addNew" &&
      React.createElement(StudentFormModal, {
        pf,
        setPf,
        sts: current,
        appTeachers: teachers,
        onSave: saveNewSales,
        onClose: () => setModal(null),
      }),
    modal &&
      modal.type === "view" &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1e3,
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
            role: "dialog",
            "aria-modal": "true",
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
                marginBottom: 16,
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
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background:
                      "linear-gradient(135deg," + c.purpleFill + "," + c.cyanFill + ")",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    fontWeight: 700,
                    color: c.purpleText,
                  },
                },
                (modal.data.name || "?")[0],
              ),
              React.createElement(
                "div",
                null,
                React.createElement(
                  "h3",
                  {
                    style: {
                      color: c.text,
                      fontSize: 16,
                      margin: 0,
                    },
                  },
                  modal.data.name,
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
                  modal.data.code,
                  " \xB7 ",
                  modal.data.country || "\u2014",
                  gone(modal.data)
                    ? " \xB7 Removed from system" + (llqaIsDay(modal.data._removedDate) ? " on " + llqaDateYear(modal.data._removedDate) : "")
                    : "",
                ),
              ),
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
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 10,
                marginBottom: 16,
              },
            },
            llqaStudentRows(gone(modal.data) ? { ...modal.data, status: "removed (" + wasText(modal.data) + ")" } : modal.data).map(([l, v]) =>
              React.createElement(
                "div",
                {
                  key: l,
                  style: {
                    background: c.bgDeep,
                    borderRadius: 8,
                    padding: "10px 12px",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 9,
                      textTransform: "uppercase",
                      fontWeight: 600,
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
                      fontSize: 12,
                      fontWeight: 500,
                    },
                  },
                  v == null || v === "" ? "\u2014" : String(v),
                ),
              ),
            ),
          ),
          modal.data.lastLesson &&
            React.createElement(
              "div",
              {
                style: {
                  background: c.bgDeep,
                  borderRadius: 8,
                  padding: "10px 12px",
                  marginBottom: 16,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 9,
                    textTransform: "uppercase",
                    fontWeight: 600,
                    marginBottom: 3,
                  },
                },
                "Last Lesson (" + (modal.data.lastDate || "\u2014") + ")",
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.text,
                    fontSize: 12,
                  },
                },
                modal.data.lastLesson,
              ),
            ),
          React.createElement(LLQANotes, { s: modal.data }),
          React.createElement(LLQAClassList, { s: modal.data }),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              },
            },
            // v65: message the family / move the classes from here
            llqaCanManage() &&
              React.createElement(Btn, { variant: "outline", onClick: () => { const id = modal.data.id; const st = modal.data; setModal(null); llqaOpen("message", { studentId: id, student: st }); } }, "💬 Message"),
            llqaCanManage() && current.some((x) => String(x.id) === String(modal.data.id)) &&
              React.createElement(Btn, { variant: "outline", onClick: () => { const id = modal.data.id; setModal(null); llqaOpen("reschedule", { studentId: id }); } }, "📅 Change classes"),
            React.createElement(
              Btn,
              {
                variant: "outline",
                onClick: () => setModal(null),
              },
              "Close",
            ),
            React.createElement(
              Btn,
              {
                icon: Edit2,
                onClick: () => oEdit(modal.data),
              },
              "Edit",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "edit" &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1e3,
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
            role: "dialog",
            "aria-modal": "true",
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 24,
              width: 540,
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
              "Edit Student Record",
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
          modal.data._inSystem === false &&
            React.createElement(
              "div",
              {
                style: {
                  padding: "8px 12px",
                  background: c.warnBg,
                  border: "1px solid " + llqaAlpha(c.warn, "44"),
                  borderRadius: 8,
                  marginBottom: 14,
                  fontSize: 11,
                  color: c.warn,
                },
              },
              "This student was removed from the live system. Editing here updates the permanent archive only.",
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
              label: "Name",
              value: editForm.name || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  name: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Code",
              value: editForm.code || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  code: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Parent / Guardian",
              value: editForm.parent || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  parent: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Course",
              value: editForm.course || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  course: v,
                }),
              options: [...new Set(["Quran", "EN-Quaida", "Quran with Tajweed", "Quran-Memo", "Saudi Quran", "Quran+Memo+Islamic Ed", "Eng/Noorani Quaida", "Subject", ...sts0().map((s) => s.course), ...(editForm.course ? [editForm.course] : [])].filter(Boolean))], // v93: chosen, not typed
            }),
            React.createElement(Inp, {
              label: "Teacher",
              value: editForm.teacher || "",
              disabled: live, // v93: with their classes (Change classes, below)
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  teacher: v,
                }),
            }),
            React.createElement(Inp, {
              label: gone(modal.data) ? "Status before it was removed" : "Status",
              value: editForm.status || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  status: v,
                }),
              options: ["active", "leave", "quit", "new"],
            }),
            React.createElement(Inp, {
              label: "Country",
              value: editForm.country || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  country: v,
                  state: llqaStateKeep(v, editForm.state),
                }),
              options: [...new Set([...LLQA_COUNTRIES, ...(editForm.country ? [editForm.country] : [])])], // v93
            }),
            React.createElement(Inp, {
              label: "State / Province",
              value: editForm.state || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  state: v,
                }),
              ...((COUNTRY_STATES[editForm.country] || []).length ? { options: llqaStateOpts(editForm.country, editForm.state) } : {}), // v93
            }),
            React.createElement(Inp, {
              label: "Class Time",
              value: live ? LLQABooking.scheduleOf(editForm).map((r) => (r.day + " " + LLQABooking.timeLabel(r.time)).trim()).join(", ") : editForm.time || "",
              disabled: live, // v93
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  time: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Fee Status",
              value: editForm.fee || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  fee: v,
                }),
              options: ["trial", "paid", "partial", "overdue", "n/a"],
            }),
            React.createElement(Inp, {
              label: "Age",
              value: editForm.age || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  age: v,
                }),
              type: "number",
            }),
            React.createElement(Inp, {
              label: "Enrolled Date",
              value: editForm.dor || "",
              onChange: (v) =>
                setEditForm({
                  ...editForm,
                  dor: v,
                }),
              type: "date",
            }),
            // v64.5: every field of the Add Student form can be edited here
            React.createElement(Inp, { label: "Phone / WhatsApp", hint: llqaPhoneHint(editForm.phone, editForm.country), value: editForm.phone || "", onChange: (v) => setEditForm({ ...editForm, phone: v }) }),
            React.createElement(Inp, { label: "Email", value: editForm.email || "", onChange: (v) => setEditForm({ ...editForm, email: v }) }),
            React.createElement(Inp, { label: "Gender", value: editForm.gender || "", onChange: (v) => setEditForm({ ...editForm, gender: v }), options: ["", "Male", "Female"] }),
            React.createElement(Inp, { label: "Family Group", value: editForm.family || "", onChange: (v) => setEditForm({ ...editForm, family: v }) }),
            React.createElement(Inp, { label: "Class Type", value: editForm.classType || "Regular", onChange: (v) => setEditForm({ ...editForm, classType: v }), options: ["Regular", "Trial", "Premium", "Saudi", "Group"] }),
            React.createElement(Inp, { label: "Hours per Week", value: editForm.hoursPerWeek || "", disabled: live && Array.isArray(editForm.schedule) && editForm.schedule.length > 0, onChange: (v) => setEditForm({ ...editForm, hoursPerWeek: v }) }),
            React.createElement(Inp, { label: "Fee Amount", value: editForm.fee_amount || "", onChange: (v) => setEditForm({ ...editForm, fee_amount: v }), type: "number" }),
            React.createElement(Inp, { label: "Currency", value: editForm.currency || "USD", onChange: (v) => setEditForm({ ...editForm, currency: v }), options: LLQA_FEE_CURRENCIES }),
            React.createElement(Inp, { label: "Referred By", value: editForm.referredBy || "", onChange: (v) => setEditForm({ ...editForm, referredBy: v }) }),
            editForm.fee === "trial" &&
              React.createElement(Inp, { label: "Trial classes before the fee", type: "number", value: String(editForm.trialTarget || 3), onChange: (v) => setEditForm({ ...editForm, trialTarget: Math.max(1, Math.min(20, parseInt(v, 10) || 3)) }) }),
            // v65: move classes properly (frees old slots, books new ones)
            current.some((x) => String(x.id) === String(editForm.id)) &&
              React.createElement(
                "div",
                { style: { gridColumn: "1 / -1", marginBottom: 10 } },
                React.createElement(Btn, { variant: "outline", onClick: () => { const id = editForm.id; setModal(null); llqaOpen("reschedule", { studentId: id }); } }, "📅 Change class days / times / teacher"),
              ),
            editForm.course === "Subject" &&
              React.createElement(CustomMultiSelect, { label: "Specific Subjects *", value: llqaStudentRec({ course: "Subject", specificSubject: editForm.specificSubject }).specificSubject, onChange: (v) => setEditForm({ ...editForm, specificSubject: v }), options: typeof ALL_SUBJECTS !== "undefined" ? ALL_SUBJECTS : ["Math", "English", "Science"], placeholder: "Select subjects..." }), // v93: chosen, not typed
          ),
          React.createElement(Inp, {
            label: "Notes",
            value: editForm.notes || "",
            onChange: (v) =>
              setEditForm({
                ...editForm,
                notes: v,
              }),
            placeholder: "Optional notes",
          }),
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
                onClick: saveEdit,
              },
              "Save Changes",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "delete" &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1e3,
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
            role: "dialog",
            "aria-modal": "true",
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 24,
              width: 420,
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
            "Remove from live roster?",
          ),
          React.createElement(
            "p",
            {
              style: {
                color: c.textSec,
                fontSize: 12,
                margin: "0 0 8px",
                lineHeight: 1.5,
              },
            },
            "Delete ",
            React.createElement(
              "strong",
              {
                style: {
                  color: c.text,
                },
              },
              modal.data.name,
            ),
            " from the current students list?",
          ),
          (() => {
            const dc = LLQABooking.studentCells(
              teachers || [],
              current.find((s) => String(s.id) === String(modal.data.id)) || modal.data,
            );
            return dc.length
              ? React.createElement(
                  "div",
                  {
                    style: {
                      padding: "8px 12px",
                      background: c.successBg,
                      border: "1px solid " + llqaAlpha(c.success, "44"),
                      borderRadius: 8,
                      marginBottom: 10,
                      textAlign: "left",
                      color: c.success,
                      fontSize: 11,
                      lineHeight: 1.5,
                    },
                  },
                  "\u2713 " + dc.length + " timetable slot" + (dc.length === 1 ? "" : "s") + " will be freed automatically:",
                  React.createElement(
                    "div",
                    { style: { whiteSpace: "pre-line", color: c.textSec, marginTop: 4 } },
                    LLQABooking.cellsText(dc),
                  ),
                )
              : null;
          })(),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "10px 12px",
                background: c.accentBg,
                border: "1px solid " + llqaAlpha(c.accent, "33"),
                borderRadius: 8,
                marginBottom: 16,
                textAlign: "left",
              },
            },
            React.createElement(Shield, {
              size: 14,
              color: c.accent,
              style: {
                flexShrink: 0,
                marginTop: 1,
              },
            }),
            React.createElement(
              "span",
              {
                style: {
                  color: c.textSec,
                  fontSize: 10,
                  lineHeight: 1.5,
                },
              },
              "This record is preserved permanently in ",
              React.createElement(
                "strong",
                {
                  style: {
                    color: c.accent,
                  },
                },
                "Sales Master Data",
              ),
              " and will be marked \u201CRemoved from system.\u201D Nothing is lost.",
            ),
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
                onClick: doDelete,
              },
              "Remove",
            ),
          ),
        ),
      ),
    modal &&
      (modal.type === "refAdd" || modal.type === "refEdit") &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1e3,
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
            role: "dialog",
            "aria-modal": "true",
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 24,
              width: 540,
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
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                },
              },
              React.createElement(UserPlus, {
                size: 18,
                color: c.purple,
              }),
              React.createElement(
                "h3",
                {
                  style: {
                    color: c.text,
                    fontSize: 16,
                    margin: 0,
                  },
                },
                modal.type === "refEdit" ? "Edit Referral" : "Add Referral",
              ),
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
            React.createElement(Inp, {
              label: refKid(refForm) ? "Student (from their record)" : "New Student Name *",
              value: refForm.studentName || "",
              disabled: refKid(refForm) ? "Change it on the student's record" : false, // v93
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  studentName: v,
                }),
              placeholder: "Who is being referred",
            }),
            React.createElement(Inp, {
              label: "Referred By",
              value: refForm.referredBy || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  referredBy: v,
                }),
              placeholder: "Existing parent / student",
            }),
            React.createElement(Inp, {
              label: "Relationship",
              value: refForm.relationship || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  relationship: v,
                }),
              placeholder: "Sibling, friend, cousin...",
            }),
            React.createElement(Inp, {
              label: "Contact (Phone / Email)",
              value: refForm.contact || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  contact: v,
                }),
            }),
            React.createElement(Inp, {
              label: "Country",
              value: refForm.country || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  country: v,
                  state: llqaStateKeep(v, refForm.state),
                }),
              options: [...new Set([...LLQA_COUNTRIES, ...(refForm.country ? [refForm.country] : [])])], // v93: the student form's own lists
            }),
            React.createElement(Inp, {
              label: "State / Region",
              value: refForm.state || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  state: v,
                }),
              ...((COUNTRY_STATES[refForm.country] || []).length ? { options: llqaStateOpts(refForm.country, refForm.state) } : {}), // v93
            }),
            React.createElement(Inp, {
              label: "Course Interested",
              value: refForm.course || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  course: v,
                }),
              options: [...new Set([...LLQA_COURSES, ...(refForm.course ? [refForm.course] : [])])], // v93
            }),
            React.createElement(Inp, {
              label: "Referral Date",
              value: refForm.date || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  date: v,
                }),
              type: "date",
            }),
            React.createElement(Inp, {
              label: "Status",
              value: refForm.status || "New",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  status: v,
                }),
              options: REF_STATUSES,
            }),
            React.createElement(Inp, {
              label: "Referral Reward",
              value: refForm.reward || "",
              onChange: (v) =>
                setRefForm({
                  ...refForm,
                  reward: v,
                }),
              placeholder: "Discount, gift, etc.",
            }),
          ),
          React.createElement(Inp, {
            label: "Notes",
            value: refForm.notes || "",
            onChange: (v) =>
              setRefForm({
                ...refForm,
                notes: v,
              }),
            placeholder: "Optional notes about this referral",
          }),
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
                icon: Check,
                onClick: saveRef,
              },
              modal.type === "refEdit" ? "Save Changes" : "Add Referral",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "refDelete" &&
      React.createElement(
        "div",
        {
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1e3,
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
            role: "dialog",
            "aria-modal": "true",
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
            "Delete this referral?",
          ),
          React.createElement(
            "p",
            {
              style: {
                color: c.textSec,
                fontSize: 12,
                margin: "0 0 16px",
                lineHeight: 1.5,
              },
            },
            "Remove the referral entry for ",
            React.createElement(
              "strong",
              {
                style: {
                  color: c.text,
                },
              },
              modal.data.studentName,
            ),
            "? This cannot be undone." + (refStu(modal.data) ? " “Referred by " + refStu(modal.data).referredBy + "” is cleared on their student record too." : ""),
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
                onClick: doDeleteRef,
              },
              "Delete",
            ),
          ),
        ),
      ),
  );
};
