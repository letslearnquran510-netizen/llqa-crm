const ParentMod = ({
  user,
  arPayments,
  students,
  setStudents,
  teachers,
  dailyProgress,
  setDailyProgress,
  parentNotes,
  setParentNotes,
  teacherFeedback,
  setTeacherFeedback,
  appSettings,
}) => {
  const isParent = user && user.role === "parent";
  const isT = !!user && user.role === "teacher"; // v99: the page "Families": their own students' families, to look at and to write to
  const allStudents = students || [];
  // v80: a family with several children sees each of them
  const myKids = isParent ? llqaFamKids(allStudents, user) : [];
  const [kidId, setKidId] = useState(() => llqaFamKidPick(myKids));
  const myStudent = isParent
    ? myKids.find((s) => String(s.id) === String(kidId)) || myKids[0] || allStudents.find((s) => s.parentId === user.parentId) || null
    : null;
  const [selectedStuId, setSelectedStuId] = useState(
    allStudents[0] ? allStudents[0].id : null,
  );
  const stu = isParent
    ? myStudent
    : allStudents.find((s) => String(s.id) === String(selectedStuId)) || allStudents[0]; // v99: (the first one, when the list came after the page)
  const [tab, setTab] = useState(() => (llqaLinkRequest() ? "requests" : "overview")); // v66: approval links open Requests
  const [noteText, setNoteText] = useState("");
  const [fbCat, setFbCat] = useState("Excellent Teaching");
  const [fbCustom, setFbCustom] = useState("");
  const [fbWho, setFbWho] = useState(""); // v93: which teacher
  const [dayDetail, setDayDetail] = useState(null);
  if (!stu) {
    return React.createElement(
      "div",
      {
        style: {
          padding: 30,
          textAlign: "center",
          color: c.textSec,
        },
      },
      isParent
        ? LLQACloud.ready("students")
          ? "No child is linked to this Parent ID yet. Please tell the academy."
          : "Loading your child\u2019s page\u2026" // v99: (it said "no student linked" while the list was on its way)
        : isT
          ? llqaEmptyState({ icon: "users", title: "No students yet", text: "The families of your students show here." })
        : llqaEmptyState({ icon: "users", title: "No students yet", text: "Each family\u2019s portal (progress, attendance, invoices, notes) shows here once students are added." }), // v70
    );
  }
  const myProgress = (dailyProgress || [])
    .filter((p) => String(p.studentId) === String(stu.id))
    // v73: each class on the family's own day (an evening class in the USA is the next morning in Pakistan)
    .map((p) => (p.famDate && p.famDate !== p.date ? { ...p, date: p.famDate, pkDate: p.date } : p))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const myNotes = (parentNotes || [])
    .filter((n) => n.studentId === stu.id)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const myFeedbacks = (teacherFeedback || [])
    .filter((f) => f.studentId === stu.id)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const today = todayPK();
  const monthAgo = todayPK(new Date(Date.now() - 30 * 86400000));
  const last30 = myProgress.filter(
    (p) => p.date >= monthAgo && p.date <= today,
  );
  const presentDays = last30.filter(
    (p) => p.attended === "present" || p.attended === "late",
  ).length;
  const lateDays = last30.filter((p) => p.attended === "late").length;
  const absentDays = last30.filter((p) => p.attended === "absent").length;
  const attendancePct =
    last30.length > 0 ? Math.round((presentDays / last30.length) * 100) : null;
  const tNames = llqaTeachersOf(stu); // v93: a subject student can have several
  const teacherRec = (teachers || []).find((t) => tNames.includes(t.name));
  const fbGiven = (n) =>
    isParent &&
    myFeedbacks.some(
      (f) =>
        !(Number(f.rating) > 0) && // v99: the month's rating is not today's feedback (after it nothing could be written that day)
        new Date(f.createdAt).toLocaleDateString() === new Date().toLocaleDateString() &&
        String(f.author || "").startsWith("Parent") &&
        (tNames.length < 2 || f.teacherName === n),
    );
  const fbLeft = tNames.filter((n) => !fbGiven(n)); // whom today's feedback can still be about
  const fbAbout = fbLeft.includes(fbWho) ? fbWho : fbLeft[0] || "";
  const addFeedback = () => {
    const finalFb = fbCat === "Custom" ? fbCustom.trim() : fbCat;
    if (!finalFb) return;
    const newFb = {
      id: llqaNewNum(),
      studentId: stu.id,
      teacherName: fbAbout || stu.teacher,
      author: isParent ? "Parent of " + stu.name : user.name || "Teacher",
      text: finalFb,
      createdAt: new Date().toISOString(),
    };
    setTeacherFeedback([newFb, ...(teacherFeedback || [])]);
    setFbCustom("");
    setFbCat("Excellent Teaching");
  };
  const deleteFeedback = (id) => {
    llqaConfirm("Delete this feedback?", () => setTeacherFeedback((prev) => (prev || []).filter((n) => n.id !== id)), { yes: "Delete", title: "Feedback" }); // v80: the CRM's window
  };
  const generateParentId = () => {
    // v93: a brother's or sister's ID is the family's (asked when only the group's name is the same)
    const others = [...allStudents, ...((LLQAApp.ctx || {}).salesMasterData || [])].filter((s) => s && String(s.id) !== String(stu.id));
    const kin = llqaKinOf(stu, [others]);
    const fam = kin.sib || (kin.ask && confirm(llqaFamilyAsk(stu, kin.ask) + "Cancel = another family: " + stu.name + " gets an own Parent ID.") ? kin.ask : null);
    const id = fam ? fam.parentId : LLQABooking.newParentId(others);
    setStudents((prev) => (prev || []).map((s) => (s.id === stu.id ? { ...s, parentId: id } : s)));
    llqaToast({ kind: "info", ttl: 15000, text: "🆔 Parent ID made: " + id + " — share it with the parent; they sign in with it." }); // v80
  };
  const printInvoice = (inv) => {
    const w = window.open("", "invoice", "width=800,height=900");
    if (!w) return;
    w.document.write(
      "<!DOCTYPE html><html><head><title>Invoice " +
        escHTML(inv.id) +
        "</title><style>body{font-family:Arial,sans-serif;padding:40px;color:#222;}h1{color:#926f18;border-bottom:2px solid #926f18;padding-bottom:8px;}table{width:100%;border-collapse:collapse;margin-top:20px;}th,td{border:1px solid #ddd;padding:10px;text-align:left;}th{background:#f3f4f6;}.total{font-size:18px;font-weight:bold;color:#926f18;text-align:right;padding:15px 0;border-top:2px solid #926f18;margin-top:20px;}.meta{color:#666;margin:5px 0;font-size:12px;}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:30px;}.brand{font-size:20px;font-weight:bold;color:#926f18;}.muted{color:#888;font-size:11px;margin-top:30px;text-align:center;}</style></head><body>",
    );
    w.document.write(
      '<div class="header"><div>' +
        (llqaAcadLogoUrl()
          ? '<img src="' +
            llqaAcadLogoUrl() +
            '" style="max-height: 60px; max-width: 200px; margin-bottom: 10px;" />'
          : '<div class="brand">' +
            escHTML(
              llqaAcademy(),
            ) +
            "</div>") +
        '<div class="meta">' +
        escHTML((appSettings && appSettings.tagline) || "") +
        '</div><div class="meta">' +
        escHTML(
          llqaAcadOut("address"),
        ) +
        '</div><div class="meta">' +
        escHTML(llqaAcadOut("website")) +
        '</div></div><div style="text-align:right;"><h1 style="margin:0;border:none;padding:0;">INVOICE</h1><div class="meta">Invoice #: ' +
        escHTML(inv.no) +
        (inv.date ? '</div><div class="meta">' + (inv.due ? "Due" : "Paid on") + ": " + escHTML(llqaDateLabel(inv.date)) : "") +
        '</div><div class="meta">Status: <strong style="color:' +
        (inv.status === "paid" ? "#10b981" : inv.status === "overdue" ? "#ef4444" : "#f59e0b") +
        '">' +
        escHTML(invText(inv).toUpperCase()) +
        "</strong></div>" +
        (inv.receipts.length
          ? '<div class="meta">Receipt: ' +
            escHTML(inv.receipts.join(", ")) +
            "</div>"
          : "") +
        "</div></div>",
    );
    w.document.write(
      '<div style="background:#f9fafb;padding:15px;border-radius:8px;margin-bottom:20px;">' +
        '<div style="font-size:15px;margin-bottom:8px;"><strong>Bill To:</strong><br>' +
        escHTML(stu.parent || "-") +
        "</div>" +
        '<div style="color:#444;line-height:1.6;font-size:13px;">' +
        '<strong>Student:</strong> <span style="color:#000;">' +
        escHTML(stu.name) +
        "</span><br>" +
        "<strong>Age:</strong> " +
        escHTML(stu.age || "-") +
        "<br>" +
        "<strong>Course:</strong> " +
        escHTML(llqaCourseOf(stu)) + // v93: "Math", not "Subject"
        "<br>" +
        "<strong>Country:</strong> " +
        escHTML(stu.country || "-") +
        " &middot; " +
        escHTML(stu.state || "") +
        "</div></div>",
    );
    w.document.write(
      "<table><thead><tr><th>Description</th><th>Period</th><th>Hours/Week</th><th>Amount</th></tr></thead><tbody>",
    );
    w.document.write(
      "<tr><td>" +
        "<strong>Monthly Tuition Fee</strong><br>" +
        "<span style='color:#444;font-size:13px;'>Course: " +
        escHTML(llqaCourseOf(stu)) +
        "</span><br>" +
        "<span style='font-size:12px;color:#666;'>Assigned Teacher: " +
        escHTML(llqaTeacherText(stu, "Pending")) +
        "</span>" +
        "</td><td>" +
        escHTML(inv.period) +
        "</td><td>" +
        escHTML(stu.hoursPerWeek || "-") +
        "</td><td>" +
        escHTML(inv.currency) +
        " " +
        escHTML(inv.amount.toLocaleString()) +
        "</td></tr>",
    );
    w.document.write("</tbody></table>");
    w.document.write(
      '<div class="total">' + // v100: what is still to pay (a paid invoice said "Total Due" too)
        (inv.off ? "<div style='font-size:13px;font-weight:normal;color:#444'>Referral reward: \u2212" + escHTML(inv.currency + " " + inv.off.toLocaleString()) + " (already taken off)</div>" : "") +
        (inv.paid > 0 ? "<div style='font-size:13px;font-weight:normal;color:#444'>Paid: " + escHTML(inv.currency + " " + inv.paid.toLocaleString()) + "</div>" : "") +
        (inv.left > 0 ? "Still to pay: " + escHTML(inv.currency + " " + inv.left.toLocaleString()) : "Nothing left to pay \u2014 thank you") +
        "</div>",
    );
    w.document.write(
      // v97: the academy's own name and numbers (an e-mail address nobody had set was printed here)
      '<div class="muted">Thank you for choosing ' + escHTML(llqaAcademy()) + "." + [llqaAcadReach(null, true), llqaAcadIds()].filter(Boolean).map((x) => "<br>" + escHTML(x)).join("") + "</div>",
    );
    w.document.write(
      "<script>window.onload=function(){window.print();};</" + "script>",
    );
    w.document.write("</body></html>");
    w.document.close();
  };
  // v100: the same bills as the office's fee cycle, with what was paid and what is left. (A month half paid stood here as
  // "pending" with the whole fee, a paid invoice was printed with "Total Due", a child without a fee had "overdue" months
  // with "Not set", and one who left got a new "overdue" month every month)
  const invoiceHistory = (() => {
    if (llqaInTrial(stu)) return [];
    const gone = stu.status === "quit";
    const cy = gone ? llqaFeeGone(stu) : llqaFeeCycle(stu, arPayments);
    const cur = (cy && cy.cur) || stu.currency || "USD";
    const row = (ym, m) => ({ id: ym, no: llqaInvNo(stu, ym), date: m.due || "", due: "", period: llqaMonthLabel(ym), currency: cur, left: 0, paid: 0, off: 0, wo: 0, receipts: [], ...m });
    const nos = (l) => (l || []).map((x) => x.receiptNo || x.receipt || "").filter(Boolean);
    const list = ((cy && cy.months) || []).map((m) => row(m.ym, { due: m.due, status: m.state, amount: m.fee, paid: m.paid, left: m.left, off: m.off, wo: m.wo, receipts: nos(m.pays) }));
    // this month's bill before it is out
    const now = today.slice(0, 7), start = String(llqaFeeStart(stu) || "").slice(0, 7);
    if (cy && !gone && start && start <= now && !list.some((x) => x.id === now)) {
      const d = now + "-" + String(llqaBillDay(stu)).padStart(2, "0"), first = llqaFeeStart(stu);
      list.unshift(row(now, { due: now === start && d < first ? first : d, status: "upcoming", amount: cy.amt, left: cy.amt }));
    }
    // months paid before the twelve the fee cycle goes back
    const old = new Map(), from = list.length ? list[list.length - 1].id : "9999-99";
    (arPayments || []).filter((p) => p && String(p.studentId) === String(stu.id)).forEach((p) => {
      const ym = llqaPayMonth(p);
      if (!/^\d{4}-\d{2}$/.test(ym) || ym >= from) return;
      const o = old.get(ym) || row(ym, { due: "", date: String(p.paidDate || "").slice(0, 10), status: "paid", amount: 0, currency: p.currency || cur });
      o.amount = llqaR2(o.amount + (Number(p.amount) || 0));
      o.paid = o.amount;
      o.receipts = [...o.receipts, ...nos([p])];
      old.set(ym, o);
    });
    return [...list, ...[...old.values()].sort((a, b) => b.id.localeCompare(a.id))];
  })();
  const invOwed = llqaR2(invoiceHistory.reduce((a, x) => a + (x.status === "upcoming" ? 0 : x.left), 0));
  const invCol = (st) => (st === "paid" ? c.success : st === "overdue" ? c.danger : st === "upcoming" ? c.textSec : c.warn);
  const invText = (inv) => (inv.left === 0 && inv.wo > 0 && inv.paid < inv.amount ? "Settled" : (LLQA_FEE_STATES[inv.status] || [inv.status])[0]);
  const SC = ({ label, value, color, sub }) =>
    React.createElement(
      "div",
      {
        style: {
          background: c.bgCard,
          border: "1px solid " + c.border,
          borderRadius: 10,
          padding: 14,
          minWidth: 140,
          flex: "1 1 140px",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            color: c.textSec,
            fontSize: 9,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 6,
          },
        },
        label,
      ),
      React.createElement(
        "div",
        {
          style: {
            color: color || c.text,
            fontSize: 22,
            fontWeight: 700,
            lineHeight: 1.1,
          },
        },
        value,
      ),
      sub
        ? React.createElement(
            "div",
            {
              style: {
                color: c.textMuted,
                fontSize: 10,
                marginTop: 4,
              },
            },
            sub,
          )
        : null,
    );
  return React.createElement(
    "div",
    null,
    dayDetail &&
      (function () {
        const r = dayDetail.rec;
        if (!r) return null;
        const color =
          r.attended === "present"
            ? c.success
            : r.attended === "late"
              ? c.warn
              : c.danger;
        const statusLabel =
          r.attended === "present"
            ? "Present"
            : r.attended === "late"
              ? "Late"
              : "Absent";
        const _dp = (r.date || "").split("-").map(Number);
        const dObj =
          _dp.length === 3
            ? new Date(_dp[0], _dp[1] - 1, _dp[2])
            : new Date(r.date);
        const fullDate = dObj.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        });
        const hasDetails =
          r.lesson ||
          r.pages ||
          r.behavior ||
          r.performance ||
          r.homework ||
          r.recitation ||
          r.tajweed ||
          r.notes;
        const loggedAt = r.createdAt
          ? new Date(r.createdAt).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            })
          : null;
        const close = () => setDayDetail(null);
        return React.createElement(
          "div",
          {
            onClick: close,
            style: {
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0,0,0,0.75)",
              backdropFilter: "blur(6px)",
              WebkitBackdropFilter: "blur(6px)",
              zIndex: 1000,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
              animation: "fadeIn 0.2s ease-out",
            },
          },
          React.createElement(
            "div",
            {
              onClick: (e) => e.stopPropagation(),
              role: "dialog",
              "aria-modal": "true",
              style: {
                background: c.bgCard,
                border: "1px solid " + llqaAlpha(color, "44"),
                borderRadius: 16,
                padding: 0,
                maxWidth: 520,
                width: "100%",
                maxHeight: "85vh",
                overflowY: "auto",
                boxShadow:
                  "0 20px 60px rgba(0,0,0,0.5), 0 0 0 1px " + llqaAlpha(color, "22"),
                position: "relative",
              },
            },
            React.createElement("div", {
              style: {
                height: 5,
                background:
                  "linear-gradient(90deg, " + color + ", " + llqaAlpha(color, "88") + ")",
                borderRadius: "16px 16px 0 0",
              },
            }),
            React.createElement(
              "button",
              {
                onClick: close,
                style: {
                  position: "absolute",
                  top: 16,
                  right: 16,
                  background: c.bgDeep,
                  border: "1px solid " + c.border,
                  color: c.text,
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  cursor: "pointer",
                  fontSize: 18,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  lineHeight: 1,
                  padding: 0,
                },
              },
              "\u00D7",
            ),
            React.createElement(
              "div",
              {
                style: {
                  padding: "22px 26px",
                },
              },
              (function () {
                const sInitials = (stu.name || "?")
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .substring(0, 2)
                  .toUpperCase();
                let sHash = 0;
                for (let i = 0; i < (stu.name || "").length; i++)
                  sHash = (sHash << 5) - sHash + (stu.name || "").charCodeAt(i);
                const sH1 = Math.abs(sHash) % 360;
                const sH2 = (sH1 + 50) % 360;
                const sAvatarBg =
                  // v68: same lightness for every hue, so the white initials always read
                  "linear-gradient(135deg,oklch(0.56 0.15 " +
                  sH1 +
                  "),oklch(0.46 0.15 " +
                  sH2 +
                  "))";
                return React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      paddingBottom: 14,
                      marginBottom: 16,
                      borderBottom: "1px solid " + c.border,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        width: 42,
                        height: 42,
                        borderRadius: 11,
                        background: sAvatarBg,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#fff",
                        fontSize: 15,
                        fontWeight: 800,
                        letterSpacing: 0.5,
                        flexShrink: 0,
                        boxShadow: "0 3px 8px rgba(0,0,0,0.2)",
                      },
                    },
                    sInitials,
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        flex: 1,
                        minWidth: 0,
                        paddingRight: 36,
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.text,
                          fontSize: 14,
                          fontWeight: 700,
                          lineHeight: 1.2,
                          marginBottom: 3,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        },
                      },
                      stu.name || "-",
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textMuted,
                          fontSize: 10,
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                          alignItems: "center",
                        },
                      },
                      stu.parent
                        ? React.createElement(
                            "span",
                            null,
                            "Parent: ",
                            React.createElement(
                              "strong",
                              {
                                style: {
                                  color: c.textSec,
                                  fontWeight: 600,
                                },
                              },
                              stu.parent,
                            ),
                          )
                        : null,
                      stu.age
                        ? React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textMuted,
                              },
                            },
                            "\u2022 Age " + stu.age,
                          )
                        : null,
                      stu.course
                        ? React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textMuted,
                              },
                            },
                            "\u2022 " + llqaCourseOf(stu),
                          )
                        : null,
                    ),
                  ),
                );
              })(),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    marginBottom: 18,
                    paddingRight: 40,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      width: 54,
                      height: 54,
                      borderRadius: 14,
                      background: llqaAlpha(color, "22"),
                      border: "2px solid " + llqaAlpha(color, "66"),
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: color,
                      fontSize: 24,
                      fontWeight: 800,
                      flexShrink: 0,
                    },
                  },
                  r.attended === "present"
                    ? "\u2713"
                    : r.attended === "late"
                      ? llqaLabel("\u23F0")
                      : "\u2715",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      flex: 1,
                      minWidth: 0,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: color,
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: 0.6,
                        marginBottom: 4,
                      },
                    },
                    statusLabel,
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.text,
                        fontSize: 17,
                        fontWeight: 700,
                        lineHeight: 1.3,
                      },
                    },
                    fullDate,
                  ),
                  dayDetail.isToday
                    ? React.createElement(
                        "div",
                        {
                          style: {
                            color: c.cyan,
                            fontSize: 10,
                            fontWeight: 600,
                            marginTop: 4,
                          },
                        },
                        "\u2022 Today",
                      )
                    : null,
                ),
              ),
              React.createElement("div", {
                style: {
                  height: 1,
                  background: c.border,
                  marginBottom: 18,
                },
              }),
              hasDetails
                ? React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        flexDirection: "column",
                        gap: 14,
                      },
                    },
                    r.lesson
                      ? React.createElement(
                          "div",
                          {
                            style: {
                              background: c.bgDeep,
                              border: "1px solid " + c.border,
                              borderRadius: 10,
                              padding: 14,
                            },
                          },
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.6,
                                marginBottom: 6,
                              },
                            },
                            "Lesson",
                          ),
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.text,
                                fontSize: 14,
                                fontWeight: 600,
                                lineHeight: 1.4,
                              },
                            },
                            r.lesson,
                          ),
                          r.pages
                            ? React.createElement(
                                "div",
                                {
                                  style: {
                                    color: c.textSec,
                                    fontSize: 11,
                                    marginTop: 6,
                                  },
                                },
                                "Pages: " + r.pages,
                              )
                            : null,
                        )
                      : null,
                    r.behavior ||
                      r.performance ||
                      r.homework ||
                      r.recitation ||
                      r.tajweed
                      ? React.createElement(
                          "div",
                          null,
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.6,
                                marginBottom: 10,
                              },
                            },
                            "Performance",
                          ),
                          React.createElement(
                            "div",
                            {
                              style: {
                                display: "grid",
                                gridTemplateColumns:
                                  "repeat(auto-fit,minmax(120px,1fr))",
                                gap: 8,
                              },
                            },
                            [
                              ["Behavior", r.behavior, c.accent],
                              ["Performance", r.performance, c.purple],
                              ["Homework", r.homework, c.cyan],
                              ["Recitation", r.recitation, c.success],
                              ["Tajweed", r.tajweed, c.warn],
                            ]
                              .filter(([l, v]) => v)
                              .map(([l, v, col]) =>
                                React.createElement(
                                  "div",
                                  {
                                    key: l,
                                    style: {
                                      background: c.bgDeep,
                                      border: "1px solid " + c.border,
                                      borderLeft: "3px solid " + col,
                                      borderRadius: 8,
                                      padding: "10px 12px",
                                    },
                                  },
                                  React.createElement(
                                    "div",
                                    {
                                      style: {
                                        color: c.textMuted,
                                        fontSize: 9,
                                        fontWeight: 600,
                                        textTransform: "uppercase",
                                        letterSpacing: 0.5,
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
                                        fontWeight: 600,
                                      },
                                    },
                                    v,
                                  ),
                                ),
                              ),
                          ),
                        )
                      : null,
                    r.notes
                      ? React.createElement(
                          "div",
                          {
                            style: {
                              background: c.warnBg || llqaAlpha(c.warn, "10"),
                              border: "1px solid " + llqaAlpha(c.warn, "33"),
                              borderLeft: "3px solid " + c.warn,
                              borderRadius: 8,
                              padding: "10px 12px",
                            },
                          },
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.warn,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                                marginBottom: 5,
                              },
                            },
                            "\u270E Teacher Notes",
                          ),
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.text,
                                fontSize: 11,
                                lineHeight: 1.5,
                                whiteSpace: "pre-wrap",
                              },
                            },
                            r.notes,
                          ),
                        )
                      : null,
                  )
                : React.createElement(
                    "div",
                    {
                      style: {
                        textAlign: "center",
                        padding: "24px 16px",
                        color: c.textMuted,
                        fontSize: 11,
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 26,
                          marginBottom: 8,
                        },
                      },
                      llqaLabel("\u2139\uFE0F"),
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 12,
                          color: c.textSec,
                          marginBottom: 4,
                          fontWeight: 600,
                        },
                      },
                      "Quick attendance only",
                    ),
                    React.createElement(
                      "div",
                      null,
                      "Status was recorded but no class details were logged.",
                      React.createElement("br"),
                      "Full lesson details appear when the teacher logs progress via the Log Class form.",
                    ),
                  ),
              r.teacherName || loggedAt
                ? React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginTop: 18,
                        paddingTop: 14,
                        borderTop: "1px solid " + c.border,
                        fontSize: 10,
                        color: c.textMuted,
                        flexWrap: "wrap",
                        gap: 8,
                      },
                    },
                    r.teacherName
                      ? React.createElement(
                          "div",
                          null,
                          "Teacher: ",
                          React.createElement(
                            "strong",
                            {
                              style: {
                                color: c.textSec,
                              },
                            },
                            llqaLogTeacher(r),
                          ),
                        )
                      : React.createElement("div", null),
                    loggedAt
                      ? React.createElement("div", null, "Recorded ", loggedAt)
                      : null,
                  )
                : null,
            ),
          ),
        );
      })(),
    !isParent &&
      React.createElement(
        "div",
        {
          style: {
            background: c.accentBg,
            border: "1px solid " + llqaAlpha(c.accent, "44"),
            borderRadius: 8,
            padding: "10px 14px",
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          },
        },
        React.createElement(
          "span",
          {
            style: {
              color: c.accent,
              fontSize: 11,
              fontWeight: 600,
            },
          },
          llqaLabel(isT ? "\uD83D\uDC41 The family of:" : "\uD83D\uDC41 Admin View \u2014 Viewing as Parent of:"),
        ),
        React.createElement(
          LLQASelect, // v70: the CRM's own list
          {
            value: stu.id,
            onChange: (e) => setSelectedStuId(e.target.value),
            style: {
              padding: "6px 10px",
              background: c.bgInput,
              border: "1px solid " + c.border,
              borderRadius: 6,
              color: c.text,
              fontSize: 11,
              outline: "none",
            },
          },
          allStudents.map((s) =>
            React.createElement(
              "option",
              {
                key: s.id,
                value: s.id,
              },
              llqaStuName(s) +
                " (parent: " +
                (s.parent || "-") +
                ")" +
                (!llqaCanManage() ? "" : s.parentId ? " \u2022 ID: " + s.parentId : " \u2022 No ID"), // v93: the office only
            ),
          ),
        ),
        llqaFamInboxBtn(), // v80: every family's messages
      ),
    (function () {
      const initials = (stu.name || "?")
        .split(" ")
        .map((w) => w[0])
        .join("")
        .substring(0, 2)
        .toUpperCase();
      let hash = 0;
      for (let i = 0; i < (stu.name || "").length; i++)
        hash = (hash << 5) - hash + (stu.name || "").charCodeAt(i);
      const hue1 = Math.abs(hash) % 360;
      const hue2 = (hue1 + 50) % 360;
      const avatarBg =
        // v68: same lightness for every hue, so the white initials always read
        "linear-gradient(135deg,oklch(0.56 0.15 " +
        hue1 +
        "),oklch(0.46 0.15 " +
        hue2 +
        "))";
      const joinedDate = stu.dor
        ? llqaLocalDay(stu.dor).toLocaleDateString("en-US", { // v70
            month: "short",
            year: "numeric",
          })
        : "-";
      const dobDate = stu.dob
        ? llqaLocalDay(stu.dob).toLocaleDateString("en-US", { // v70
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : null;
      const location =
        [stu.state, stu.country].filter(Boolean).join(", ") || "-";
      const hasProgress = stu.juz || stu.surah || stu.page || stu.qaida;
      return React.createElement(
        "div",
        {
          style: {
            background: c.bgCard,
            border: "1px solid " + c.border,
            borderRadius: 14,
            padding: 0,
            marginBottom: 14,
            overflow: "hidden",
          },
        },
        React.createElement("div", {
          style: {
            height: 4,
            background: avatarBg,
          },
        }),
        React.createElement(
          "div",
          {
            style: {
              padding: "20px 22px 16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 16,
              flexWrap: "wrap",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 14,
                flex: 1,
                minWidth: 0,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  width: 56,
                  height: 56,
                  borderRadius: 14,
                  background: avatarBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontSize: 20,
                  fontWeight: 800,
                  letterSpacing: 0.5,
                  flexShrink: 0,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
                },
              },
              initials,
            ),
            React.createElement(
              "div",
              {
                style: {
                  minWidth: 0,
                  flex: 1,
                },
              },
              React.createElement(
                "h2",
                {
                  style: {
                    color: c.text,
                    fontSize: 22,
                    margin: "0 0 4px",
                    fontWeight: 700,
                    lineHeight: 1.1,
                  },
                },
                stu.name || "-",
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  },
                },
                stu.code
                  ? React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 11,
                          fontFamily: "monospace",
                          fontWeight: 600,
                          padding: "2px 8px",
                          background: c.bgDeep,
                          borderRadius: 5,
                          border: "1px solid " + c.border,
                          letterSpacing: 0.3,
                        },
                      },
                      "Code: " + stu.code,
                    )
                  : null,
                stu.code && stu.status
                  ? React.createElement(
                      "span",
                      {
                        style: {
                          color: c.textMuted,
                        },
                      },
                      "\u2022",
                    )
                  : null,
                stu.status
                  ? React.createElement(
                      "div",
                      {
                        style: {
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "2px 9px",
                          borderRadius: 10,
                          background:
                            stu.status === "active"
                              ? llqaAlpha(c.success, "20")
                              : llqaAlpha(c.textMuted, "20"),
                          color:
                            stu.status === "active" ? c.success : c.textMuted,
                          border:
                            "1px solid " +
                            (stu.status === "active"
                              ? llqaAlpha(c.success, "44")
                              : llqaAlpha(c.textMuted, "44")),
                          textTransform: "capitalize",
                        },
                      },
                      React.createElement("span", {
                        style: {
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background:
                            stu.status === "active" ? c.success : c.textMuted,
                        },
                      }),
                      stu.status,
                    )
                  : null,
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                textAlign: "right",
                flexShrink: 0,
              },
            },
            stu.parentId
              ? React.createElement(
                  "div",
                  null,
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 9,
                        marginBottom: 4,
                        textTransform: "uppercase",
                        letterSpacing: 0.6,
                        fontWeight: 700,
                      },
                    },
                    "Parent Login ID",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.accent,
                        fontSize: 15,
                        fontFamily: "monospace",
                        fontWeight: 700,
                        padding: "6px 12px",
                        background: llqaAlpha(c.accent, "15"),
                        borderRadius: 8,
                        border: "1px solid " + llqaAlpha(c.accent, "44"),
                        letterSpacing: 0.5,
                      },
                    },
                    stu.parentId,
                  ),
                )
              : llqaCanManage()
                ? React.createElement(
                    "button",
                    {
                      onClick: generateParentId,
                      style: {
                        padding: "9px 14px",
                        background: c.warnFill,
                        border: "none",
                        borderRadius: 8,
                        color: c.warnText,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                      },
                    },
                    llqaLabel("\u2728 Generate Parent ID"),
                  )
                : null,
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              padding: "0 22px 16px",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))",
                gap: 1,
                background: c.border,
                borderRadius: 10,
                overflow: "hidden",
                border: "1px solid " + c.border,
              },
            },
            [
              [
                "Age",
                stu.age ? stu.age + (stu.age === 1 ? " yr" : " yrs") : "-",
              ],
              stu.gender ? ["Gender", stu.gender] : null,
              ["Course", llqaCourseOf(stu)],
              ["Location", location],
              ["Joined", joinedDate],
              dobDate ? ["Date of Birth", dobDate] : null,
              stu.time ? ["Class Time", llqaTimeText(stu.time) || stu.time] : null, // v68: readable
              stu.classType ? ["Class Type", stu.classType] : null,
              stu.hoursPerWeek
                ? ["Hours/Week", stu.hoursPerWeek + " hrs"]
                : null,
            ]
              .filter(Boolean)
              .map(([l, v]) =>
                React.createElement(
                  "div",
                  {
                    key: l,
                    style: {
                      background: c.bgCard,
                      padding: "11px 13px",
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: 0.7,
                        marginBottom: 5,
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
                        fontWeight: 600,
                        lineHeight: 1.3,
                      },
                    },
                    v,
                  ),
                ),
              ),
          ),
        ),
        React.createElement(
          "div",
          {
            style: {
              padding: "0 22px 16px",
              display: "grid",
              gridTemplateColumns: teacherRec ? "1fr 1fr" : "1fr",
              gap: 12,
            },
          },
          React.createElement(
            "div",
            {
              style: {
                background: c.bgDeep,
                border: "1px solid " + c.border,
                borderLeft: "3px solid " + c.cyan,
                borderRadius: 10,
                padding: "12px 14px",
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 6,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.cyan,
                    fontSize: 9,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                  },
                },
                llqaLabel("\uD83D\uDC68\u200D\uD83D\uDC67 Parent / Guardian"),
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  color: c.text,
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: stu.phone || stu.email ? 4 : 0,
                },
              },
              stu.parent || "-",
            ),
            stu.phone || stu.email
              ? React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 10,
                      fontSize: 10,
                      color: c.textSec,
                      flexWrap: "wrap",
                    },
                  },
                  stu.phone
                    ? React.createElement(
                        "span",
                        null,
                        llqaLabel("\uD83D\uDCDE "),
                        stu.phone,
                      )
                    : null,
                  stu.email
                    ? React.createElement("span", null, llqaLabel("\u2709 "), stu.email)
                    : null,
                )
              : null,
          ),
          teacherRec
            ? React.createElement(
                "div",
                {
                  style: {
                    background: c.bgDeep,
                    border: "1px solid " + c.border,
                    borderLeft: "3px solid " + c.purple,
                    borderRadius: 10,
                    padding: "12px 14px",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      marginBottom: 6,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.purple,
                        fontSize: 9,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: 0.6,
                      },
                    },
                    llqaLabel("\uD83C\uDF93 " + (tNames.length > 1 ? "Teachers" : "Teacher")),
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.text,
                      fontSize: 13,
                      fontWeight: 600,
                      marginBottom: stu.time ? 4 : 0,
                    },
                  },
                  llqaTeacherText(stu, "-"),
                ),
                stu.time
                  ? React.createElement(
                      "div",
                      {
                        style: {
                          fontSize: 10,
                          color: c.textSec,
                        },
                      },
                      llqaLabel("\uD83D\uDD52 Class at "),
                      llqaTimeText(stu.time) || stu.time, // v68: readable
                    )
                  : null,
              )
            : null,
        ),
        hasProgress
          ? React.createElement(
              "div",
              {
                style: {
                  padding: "0 22px 18px",
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    background:
                      "linear-gradient(135deg, " +
                      llqaAlpha(c.accent, "10") + ", " +
                      llqaAlpha(c.purple, "10") + ")",
                    border: "1px solid " + llqaAlpha(c.accent, "33"),
                    borderRadius: 10,
                    padding: "12px 14px",
                  },
                },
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
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.accent,
                        fontSize: 9,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: 0.6,
                      },
                    },
                    llqaLabel("\uD83D\uDCD6 Current Progress"),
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
                    },
                  },
                  stu.juz
                    ? React.createElement(
                        "div",
                        null,
                        React.createElement(
                          "span",
                          {
                            style: {
                              color: c.textSec,
                              fontSize: 10,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: 0.5,
                              marginRight: 2,
                            },
                          },
                          "Juz ",
                        ),
                        React.createElement(
                          "strong",
                          {
                            style: {
                              color: c.text,
                              fontSize: 12,
                            },
                          },
                          stu.juz,
                        ),
                      )
                    : null,
                  stu.surah
                    ? React.createElement(
                        "div",
                        null,
                        React.createElement(
                          "span",
                          {
                            style: {
                              color: c.textSec,
                              fontSize: 10,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: 0.5,
                              marginRight: 2,
                            },
                          },
                          "Surah ",
                        ),
                        React.createElement(
                          "strong",
                          {
                            style: {
                              color: c.text,
                              fontSize: 12,
                            },
                          },
                          stu.surah,
                        ),
                      )
                    : null,
                  stu.page
                    ? React.createElement(
                        "div",
                        null,
                        React.createElement(
                          "span",
                          {
                            style: {
                              color: c.textSec,
                              fontSize: 10,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: 0.5,
                              marginRight: 2,
                            },
                          },
                          "Page ",
                        ),
                        React.createElement(
                          "strong",
                          {
                            style: {
                              color: c.text,
                              fontSize: 12,
                            },
                          },
                          stu.page,
                        ),
                      )
                    : null,
                  stu.qaida
                    ? React.createElement(
                        "div",
                        null,
                        React.createElement(
                          "span",
                          {
                            style: {
                              color: c.textSec,
                              fontSize: 10,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: 0.5,
                              marginRight: 2,
                            },
                          },
                          "Qaida ",
                        ),
                        React.createElement(
                          "strong",
                          {
                            style: {
                              color: c.text,
                              fontSize: 12,
                            },
                          },
                          stu.qaida,
                        ),
                      )
                    : null,
                ),
                stu.lastLesson
                  ? React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 11,
                          marginTop: 8,
                          paddingTop: 8,
                          borderTop: "1px solid " + c.border,
                        },
                      },
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.textSec,
                            fontWeight: 600,
                          },
                        },
                        "Last lesson: ",
                      ),
                      stu.lastLesson,
                      stu.lastDate
                        ? React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textSec,
                                marginLeft: 6,
                                fontWeight: 500,
                              },
                            },
                            " \u2022 " +
                              llqaLocalDay(stu.lastDate).toLocaleDateString( // v70
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                },
                              ),
                          )
                        : null,
                    )
                  : null,
              ),
            )
          : null,
      );
    })(),
    isParent ? llqaKidBar(myKids, stu, (id) => { setKidId(id); llqaFamKidKeep(id); }) : null, // v80
    llqaParentAskBanner(stu, user, tab, () => setTab("requests")), // v66
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 6,
          marginBottom: 14,
          flexWrap: "wrap",
          scrollMarginTop: 10,
        },
      },
      [
        ["overview", "Overview"],
        ["progress", "Daily Progress"],
        ["attendance", "Attendance"],
        ["invoices", "Invoices"],
        ["notes", llqaFamMsgLabel(stu, user)], // v80: messages with the academy and the teacher
        ["reports", "Monthly Reports"], // v80
        ["feedback", "Teacher Feedback"],
        ["requests", "Requests" + (llqaParentAskCount(stu, user) ? " · " + llqaParentAskCount(stu, user) : "")], // v66 · v69: no emoji, like the other tabs
      ]
        // v99: for a teacher: the fees only with "Accounts Receivable" switched on; requests go to the office
        .filter(([k]) => !isT || (k !== "requests" && (k !== "invoices" || llqaCanOpen("ar"))))
        .map(([k, l]) =>
        React.createElement(
          "button",
          {
            key: k,
            onClick: (e) => {
              const row = e.currentTarget.parentElement;
              setTab(k);
              if (llqaIsPhone()) setTimeout(() => row.scrollIntoView({ block: "start", behavior: "smooth" }), 60); // v93: what was chosen is below the child's card on a phone
            },
            style: {
              padding: "8px 16px",
              borderRadius: 6,
              border:
                tab === k ? "1px solid transparent" : "1px solid " + c.border,
              background: tab === k ? c.accentFill : "transparent",
              color: tab === k ? c.accentText : c.textSec,
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            },
          },
          l,
        ),
      ),
    ),
    tab === "requests" && React.createElement(LLQAParentRequests, { stu, user }), // v66
    tab === "reports" && React.createElement(LLQAFamReports, { key: "rep" + stu.id, stu }), // v80
    tab === "overview" &&
      React.createElement(
        "div",
        null,
        React.createElement(LLQAFamRate, { key: "rate" + stu.id, stu, user }), // v80: the month's rating
        React.createElement(LLQAFamClasses, { stu }), // v80: the coming classes in the family's time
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
            label: "Attendance (30d)",
            value: attendancePct !== null ? attendancePct + "%" : "\u2014",
            color:
              attendancePct === null
                ? c.textMuted
                : attendancePct >= 85
                  ? c.success
                  : attendancePct >= 70
                    ? c.warn
                    : c.danger,
            sub: llqaMany(last30.length, "class") + " logged",
          }),
          React.createElement(SC, {
            label: "Present Days",
            value: presentDays,
            color: c.success,
            sub: "Last 30 days",
          }),
          React.createElement(SC, {
            label: "Late",
            value: lateDays,
            color: c.warn,
            sub: "Last 30 days",
          }),
          React.createElement(SC, {
            label: "Absent",
            value: absentDays,
            color: c.danger,
            sub: "Last 30 days",
          }),
          React.createElement(SC, {
            label: "Total Classes",
            value: myProgress.length,
            color: c.accent,
            sub: "All-time logged",
          }),
          React.createElement(SC, {
            label: "Fee Status",
            // v66: trial families see their trial, not a fee; v100: what is really still to pay
            value: (llqaInTrial(stu) ? "trial" : !invoiceHistory.length ? "\u2014" : invoiceHistory.some((x) => x.status === "overdue") ? "overdue" : invText(invoiceHistory[0])).toUpperCase(),
            color: llqaInTrial(stu) ? c.warn : !invoiceHistory.length ? c.textMuted : invoiceHistory.some((x) => x.status === "overdue") ? c.danger : invCol(invoiceHistory[0].status),
            sub: llqaInTrial(stu)
              ? llqaTrialInfo(stu).done + " of " + llqaTrialInfo(stu).target + " trial classes"
              : !invoiceHistory.length
                ? "No fee is set yet"
                : invOwed > 0
                  ? invoiceHistory[0].currency + " " + invOwed.toLocaleString() + " to pay"
                  : invoiceHistory[0].currency + " " + invoiceHistory[0].amount.toLocaleString() + "/month",
          }),
        ),
        myProgress[0]
          ? React.createElement(
              "div",
              {
                style: {
                  background: c.bgCard,
                  border: "1px solid " + c.border,
                  borderRadius: 10,
                  padding: 16,
                  marginBottom: 14,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    marginBottom: 8,
                  },
                },
                "Most Recent Class \u2014 " + myProgress[0].date,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
                    gap: 10,
                  },
                },
                ["Lesson", "Pages", "Behavior", "Performance", "Homework"].map(
                  (lbl) => {
                    const key = {
                      Lesson: "lesson",
                      Pages: "pages",
                      Behavior: "behavior",
                      Performance: "performance",
                      Homework: "homework",
                    }[lbl];
                    return React.createElement(
                      "div",
                      {
                        key: lbl,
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
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.6,
                            marginBottom: 4,
                          },
                        },
                        lbl,
                      ),
                      React.createElement(
                        "div",
                        {
                          style: {
                            color: c.text,
                            fontSize: 11,
                            fontWeight: 600,
                          },
                        },
                        myProgress[0][key] || "\u2014",
                      ),
                    );
                  },
                ),
              ),
            )
          : React.createElement(
              "div",
              {
                style: {
                  background: c.bgDeep,
                  border: "1px dashed " + c.border,
                  borderRadius: 10,
                  padding: 24,
                  textAlign: "center",
                  color: c.textMuted,
                  fontSize: 11,
                  marginBottom: 14,
                },
              },
              llqaLabel("📖 No class progress yet. Daily lesson summaries from your child's teacher will appear here in real-time once recorded."),
            ),
      ),
    tab === "progress" &&
      React.createElement(
        "div",
        null,
        myProgress.length === 0
          ? React.createElement(
              "div",
              {
                style: {
                  background: c.bgDeep,
                  border: "1px dashed " + c.border,
                  borderRadius: 10,
                  padding: 30,
                  textAlign: "center",
                  color: c.textMuted,
                },
              },
              llqaLabel("📚 Your child's teacher has not logged any classes yet. Once they record a class, lesson details (Surah, page, performance) will appear here automatically and refresh in real-time."),
            )
          : React.createElement(
              "div",
              null,
              myProgress.map((p) =>
                React.createElement(
                  "div",
                  {
                    key: p.id,
                    style: {
                      background: c.bgCard,
                      border: "1px solid " + c.border,
                      borderRadius: 8,
                      padding: 12,
                      marginBottom: 8,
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
                        "strong",
                        {
                          style: {
                            color: c.text,
                            fontSize: 12,
                          },
                        },
                        p.date,
                      ),
                      React.createElement(
                        "span",
                        {
                          style: {
                            marginLeft: 10,
                            fontSize: 10,
                            padding: "2px 8px",
                            borderRadius: 10,
                            background:
                              llqaAlpha((p.attended === "present"
                                ? c.success
                                : p.attended === "late"
                                  ? c.warn
                                  : c.danger), "22"),
                            color:
                              p.attended === "present"
                                ? c.success
                                : p.attended === "late"
                                  ? c.warn
                                  : c.danger,
                            fontWeight: 600,
                            textTransform: "uppercase",
                          },
                        },
                        p.attended || "-",
                      ),
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textMuted,
                          fontSize: 10,
                        },
                      },
                      "By " + (llqaLogTeacher(p) || "-"),
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit,minmax(120px,1fr))",
                        gap: 8,
                        fontSize: 11,
                      },
                    },
                    p.lesson
                      ? React.createElement(
                          "div",
                          null,
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textSec,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                                marginRight: 4,
                              },
                            },
                            "Lesson ",
                          ),
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.text,
                              },
                            },
                            p.lesson,
                          ),
                        )
                      : null,
                    p.pages
                      ? React.createElement(
                          "div",
                          null,
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textSec,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                                marginRight: 4,
                              },
                            },
                            "Pages ",
                          ),
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.text,
                              },
                            },
                            p.pages,
                          ),
                        )
                      : null,
                    p.behavior
                      ? React.createElement(
                          "div",
                          null,
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textSec,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                                marginRight: 4,
                              },
                            },
                            "Behavior ",
                          ),
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.text,
                              },
                            },
                            p.behavior,
                          ),
                        )
                      : null,
                    p.performance
                      ? React.createElement(
                          "div",
                          null,
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textSec,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                                marginRight: 4,
                              },
                            },
                            "Performance ",
                          ),
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.text,
                              },
                            },
                            p.performance,
                          ),
                        )
                      : null,
                    p.homework
                      ? React.createElement(
                          "div",
                          null,
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.textSec,
                                fontSize: 9,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                                marginRight: 4,
                              },
                            },
                            "Homework ",
                          ),
                          React.createElement(
                            "span",
                            {
                              style: {
                                color: c.text,
                              },
                            },
                            p.homework,
                          ),
                        )
                      : null,
                  ),
                  p.notes
                    ? React.createElement(
                        "div",
                        {
                          style: {
                            marginTop: 8,
                            padding: "6px 10px",
                            background: c.bgDeep,
                            borderRadius: 6,
                            color: c.textSec,
                            fontSize: 11,
                            fontStyle: "italic",
                          },
                        },
                        "\u201C" + p.notes + "\u201D",
                      )
                    : null,
                ),
              ),
            ),
      ),
    tab === "attendance" &&
      (function () {
        const _tNow = new Date();
        const tStr =
          _tNow.getFullYear() +
          "-" +
          String(_tNow.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(_tNow.getDate()).padStart(2, "0");
        const present = myProgress.filter(
          (p) => p.attended === "present",
        ).length;
        const late = myProgress.filter((p) => p.attended === "late").length;
        const absent = myProgress.filter((p) => p.attended === "absent").length;
        const totalLogged = present + late + absent;
        const rate =
          totalLogged > 0
            ? Math.round(((present + late) / totalLogged) * 100)
            : 0;
        const rateColor =
          rate >= 90
            ? c.success
            : rate >= 75
              ? c.warn
              : totalLogged > 0
                ? c.danger
                : c.textMuted;
        // v100: classes in a row, newest first. It counted days of the calendar: a child with classes on Monday, Wednesday
        // and Friday who never missed one had a streak of 1. An excused class neither counts nor ends it
        let streak = 0;
        for (const p of myProgress) {
          if (p.attended === "present" || p.attended === "late") streak++;
          else if (p.attended === "absent") break;
        }
        const todayObj = new Date();
        const year = todayObj.getFullYear();
        const month = todayObj.getMonth();
        const monthLabel = todayObj.toLocaleString("en-US", {
          month: "long",
          year: "numeric",
        });
        const firstDow = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < firstDow; i++)
          cells.push({
            empty: true,
          });
        for (let d = 1; d <= daysInMonth; d++) {
          const dStr =
            year +
            "-" +
            String(month + 1).padStart(2, "0") +
            "-" +
            String(d).padStart(2, "0");
          const rec = llqaDayRec(myProgress, dStr); // v73: every class of the day
          const cellDate = new Date(year, month, d);
          cells.push({
            d: d,
            dStr: dStr,
            rec: rec,
            isToday: dStr === tStr,
            isFuture: cellDate > todayObj,
            dow: cellDate.getDay(),
          });
        }
        while (cells.length % 7 !== 0)
          cells.push({
            empty: true,
          });
        const recent = myProgress.slice(0, 8);
        return React.createElement(
          "div",
          null,
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
                gap: 12,
                marginBottom: 16,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  background: c.bgCard,
                  border: "1px solid " + llqaAlpha(rateColor, "66"),
                  borderRadius: 12,
                  padding: 18,
                  position: "relative",
                  overflow: "hidden",
                  gridColumn: "span 1",
                },
              },
              React.createElement("div", {
                style: {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 4,
                  background: rateColor,
                },
              }),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                    marginBottom: 8,
                  },
                },
                "Attendance",
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "baseline",
                    gap: 4,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: 36,
                      fontWeight: 800,
                      color: rateColor,
                      lineHeight: 1,
                    },
                  },
                  totalLogged === 0 ? "—" : rate, // v99: (it said 0% before the first class)
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: 18,
                      fontWeight: 600,
                      color: rateColor,
                    },
                  },
                  totalLogged === 0 ? "" : "%",
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 11,
                    color: c.textMuted,
                    marginTop: 6,
                  },
                },
                totalLogged === 0
                  ? "No classes yet"
                  : llqaMany(totalLogged, "class") + " total",
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  background: c.bgCard,
                  border: "1px solid " + c.border,
                  borderRadius: 12,
                  padding: 18,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8,
                  },
                },
                React.createElement("div", {
                  style: {
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: c.success,
                  },
                }),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                    },
                  },
                  "Present",
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 30,
                    fontWeight: 800,
                    color: c.success,
                    lineHeight: 1,
                  },
                },
                present,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 11,
                    color: c.textMuted,
                    marginTop: 6,
                  },
                },
                "days attended",
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  background: c.bgCard,
                  border: "1px solid " + c.border,
                  borderRadius: 12,
                  padding: 18,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8,
                  },
                },
                React.createElement("div", {
                  style: {
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: c.warn,
                  },
                }),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                    },
                  },
                  "Late",
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 30,
                    fontWeight: 800,
                    color: c.warn,
                    lineHeight: 1,
                  },
                },
                late,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 11,
                    color: c.textMuted,
                    marginTop: 6,
                  },
                },
                "days late",
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  background: c.bgCard,
                  border: "1px solid " + c.border,
                  borderRadius: 12,
                  padding: 18,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8,
                  },
                },
                React.createElement("div", {
                  style: {
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: c.danger,
                  },
                }),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                    },
                  },
                  "Absent",
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 30,
                    fontWeight: 800,
                    color: c.danger,
                    lineHeight: 1,
                  },
                },
                absent,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 11,
                    color: c.textMuted,
                    marginTop: 6,
                  },
                },
                "days missed",
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  background: streak > 0 ? llqaAlpha(c.cyan, "10") : c.bgCard,
                  border:
                    "1px solid " + (streak > 0 ? llqaAlpha(c.cyan, "55") : c.border),
                  borderRadius: 12,
                  padding: 18,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: 14,
                    },
                  },
                  streak > 0 ? llqaLabel("\u{1F525}") : llqaLabel("\u{1F4C5}"),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                    },
                  },
                  "Streak",
                ),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 30,
                    fontWeight: 800,
                    color: streak > 0 ? c.cyan : c.textMuted,
                    lineHeight: 1,
                  },
                },
                streak,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 11,
                    color: c.textMuted,
                    marginTop: 6,
                  },
                },
                streak === 1 ? "class in a row" : "classes in a row",
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                background: c.bgCard,
                border: "1px solid " + c.border,
                borderRadius: 12,
                padding: 20,
                marginBottom: 16,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 18,
                  flexWrap: "wrap",
                  gap: 12,
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.text,
                    fontSize: 17,
                    fontWeight: 700,
                  },
                },
                monthLabel,
              ),
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 14,
                    fontSize: 11,
                    color: c.textSec,
                    flexWrap: "wrap",
                  },
                },
                [
                  ["Present", c.success],
                  ["Late", c.warn],
                  ["Absent", c.danger],
                ].map(([l, b]) =>
                  React.createElement(
                    "div",
                    {
                      key: l,
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      },
                    },
                    React.createElement("div", {
                      style: {
                        width: 11,
                        height: 11,
                        borderRadius: "50%",
                        background: b,
                      },
                    }),
                    React.createElement("span", null, l),
                  ),
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "repeat(7,1fr)",
                  gap: 8,
                  marginBottom: 10,
                },
              },
              ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((wd, i) =>
                React.createElement(
                  "div",
                  {
                    key: wd,
                    style: {
                      textAlign: "center",
                      fontSize: 10,
                      fontWeight: 700,
                      color: i === 0 || i === 6 ? c.textMuted : c.textSec,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                      padding: "4px 0",
                    },
                  },
                  wd,
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "repeat(7,1fr)",
                  gap: 8,
                },
              },
              cells.map((cell, i) => {
                if (cell.empty)
                  return React.createElement("div", {
                    key: "e" + i,
                    style: {
                      aspectRatio: "1",
                    },
                  });
                const color = cell.rec
                  ? cell.rec.attended === "present"
                    ? c.success
                    : cell.rec.attended === "late"
                      ? c.warn
                      : cell.rec.attended === "absent"
                        ? c.danger
                        : null
                  : null;
                const isWeekend = cell.dow === 0 || cell.dow === 6;
                const bg = cell.rec
                  ? llqaAlpha(color, "18")
                  : cell.isFuture
                    ? "transparent"
                    : isWeekend
                      ? llqaAlpha(c.bgDeep, "55")
                      : llqaAlpha(c.bgDeep, "33");
                const border = cell.isToday
                  ? "2px solid " + c.cyan
                  : cell.rec
                    ? "1px solid " + llqaAlpha(color, "66")
                    : cell.isFuture
                      ? "1px dashed " + c.border // v70: upcoming days are outlined, not faded
                      : "1px solid " + c.border;
                const title =
                  cell.dStr +
                  (cell.rec
                    ? " - " +
                      cell.rec.attended.toUpperCase() +
                      (cell.rec.lesson ? " - " + cell.rec.lesson : "")
                    : cell.isFuture
                      ? " - upcoming"
                      : " - no class");
                return React.createElement(
                  "div",
                  {
                    key: "d" + cell.d,
                    title: title,
                    onClick: cell.rec ? () => setDayDetail(cell) : undefined,
                    style: {
                      aspectRatio: "1",
                      background: bg,
                      border: border,
                      borderRadius: 8,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 4,
                      padding: 4,
                      cursor: cell.rec ? "pointer" : "default",
                      transition: "transform 0.15s ease, box-shadow 0.15s ease",
                      boxShadow: cell.isToday
                        ? "0 0 0 3px " + llqaAlpha(c.cyan, "22")
                        : "none",
                      opacity: 1, // v70: was 0.4 for upcoming days — their numbers were too faint to read (1.9:1)
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: cell.isToday
                          ? c.cyan
                          : cell.rec
                            ? c.text
                            : cell.isFuture
                              ? c.textMuted
                              : c.textSec,
                        fontSize: 15,
                        fontWeight: cell.isToday ? 700 : 600,
                        lineHeight: 1,
                      },
                    },
                    cell.d,
                  ),
                  color
                    ? React.createElement("div", {
                        style: {
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: color,
                          boxShadow: "0 0 4px " + llqaAlpha(color, "88"),
                        },
                      })
                    : null,
                );
              }),
            ),
          ),
          recent.length > 0
            ? React.createElement(
                "div",
                {
                  style: {
                    background: c.bgCard,
                    border: "1px solid " + c.border,
                    borderRadius: 12,
                    padding: 20,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.text,
                      fontSize: 14,
                      fontWeight: 700,
                      marginBottom: 14,
                    },
                  },
                  "Recent Classes",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    },
                  },
                  recent.map((r, ri) => {
                    const color =
                      r.attended === "present"
                        ? c.success
                        : r.attended === "late"
                          ? c.warn
                          : c.danger;
                    const label =
                      r.attended === "present"
                        ? "Present"
                        : r.attended === "late"
                          ? "Late"
                          : "Absent";
                    const _rp = (r.date || "").split("-").map(Number);
                    const dateObj =
                      _rp.length === 3
                        ? new Date(_rp[0], _rp[1] - 1, _rp[2])
                        : new Date(r.date);
                    const dateLabel = dateObj.toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    });
                    const isToday = r.date === tStr;
                    return React.createElement(
                      "div",
                      {
                        key: r.id || ri,
                        onClick: () => {
                          const _ep = (r.date || "").split("-").map(Number);
                          const _ed =
                            _ep.length === 3
                              ? _ep[2]
                              : new Date(r.date).getDate();
                          setDayDetail({
                            rec: r,
                            dStr: r.date,
                            d: _ed,
                            isToday: r.date === tStr,
                          });
                        },
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 14px",
                          background: c.bgDeep,
                          border: "1px solid " + c.border,
                          borderLeft: "3px solid " + color,
                          borderRadius: 8,
                          cursor: "pointer",
                          transition: "background 0.15s",
                        },
                      },
                      React.createElement(
                        "div",
                        {
                          style: {
                            minWidth: 60,
                            textAlign: "center",
                          },
                        },
                        React.createElement(
                          "div",
                          {
                            style: {
                              fontSize: 18,
                              fontWeight: 700,
                              color: c.text,
                              lineHeight: 1,
                            },
                          },
                          dateObj.getDate(),
                        ),
                        React.createElement(
                          "div",
                          {
                            style: {
                              fontSize: 9,
                              color: c.textMuted,
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: 0.5,
                              marginTop: 2,
                            },
                          },
                          dateObj.toLocaleDateString("en-US", {
                            month: "short",
                            weekday: "short",
                          }),
                        ),
                      ),
                      React.createElement(
                        "div",
                        {
                          style: {
                            flex: 1,
                            minWidth: 0,
                          },
                        },
                        React.createElement(
                          "div",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              marginBottom:
                                r.lesson || r.pages || r.behavior ? 4 : 0,
                              flexWrap: "wrap",
                            },
                          },
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: color,
                                fontSize: 11,
                                fontWeight: 700,
                                padding: "3px 10px",
                                background: llqaAlpha(color, "20"),
                                borderRadius: 5,
                                border: "1px solid " + llqaAlpha(color, "44"),
                              },
                            },
                            label,
                          ),
                          isToday
                            ? React.createElement(
                                "div",
                                {
                                  style: {
                                    color: c.cyan,
                                    fontSize: 10,
                                    fontWeight: 600,
                                    padding: "3px 8px",
                                    background: llqaAlpha(c.cyan, "15"),
                                    borderRadius: 5,
                                  },
                                },
                                "Today",
                              )
                            : null,
                        ),
                        r.lesson
                          ? React.createElement(
                              "div",
                              {
                                style: {
                                  color: c.text,
                                  fontSize: 11,
                                  fontWeight: 500,
                                  marginBottom:
                                    r.pages || r.behavior || r.performance
                                      ? 3
                                      : 0,
                                },
                              },
                              r.lesson,
                            )
                          : null,
                        r.pages || r.behavior || r.performance
                          ? React.createElement(
                              "div",
                              {
                                style: {
                                  display: "flex",
                                  gap: 12,
                                  fontSize: 10,
                                  color: c.textMuted,
                                  flexWrap: "wrap",
                                },
                              },
                              r.pages
                                ? React.createElement(
                                    "span",
                                    null,
                                    "Pages: ",
                                    React.createElement(
                                      "strong",
                                      {
                                        style: {
                                          color: c.textSec,
                                        },
                                      },
                                      r.pages,
                                    ),
                                  )
                                : null,
                              r.behavior
                                ? React.createElement(
                                    "span",
                                    null,
                                    "Behavior: ",
                                    React.createElement(
                                      "strong",
                                      {
                                        style: {
                                          color: c.textSec,
                                        },
                                      },
                                      r.behavior,
                                    ),
                                  )
                                : null,
                              r.performance
                                ? React.createElement(
                                    "span",
                                    null,
                                    "Performance: ",
                                    React.createElement(
                                      "strong",
                                      {
                                        style: {
                                          color: c.textSec,
                                        },
                                      },
                                      r.performance,
                                    ),
                                  )
                                : null,
                            )
                          : null,
                      ),
                    );
                  }),
                ),
              )
            : React.createElement(
                "div",
                {
                  style: {
                    background: c.bgCard,
                    border: "1px dashed " + c.border,
                    borderRadius: 12,
                    padding: 32,
                    textAlign: "center",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: 28,
                      marginBottom: 8,
                    },
                  },
                  llqaLabel("\u{1F4DA}"),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.text,
                      fontSize: 12,
                      fontWeight: 600,
                      marginBottom: 4,
                    },
                  },
                  "No classes recorded yet",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textMuted,
                      fontSize: 11,
                    },
                  },
                  "Your child's attendance will appear here once the teacher logs a class.",
                ),
              ),
        );
      })(),
    tab === "invoices" &&
      React.createElement(
        "div",
        null,
        React.createElement(LLQAFamPay, { key: "pay" + stu.id, stu, user }), // v80: how to pay, "I've paid", receipts
        React.createElement(
          "table",
          {
            style: {
              width: "100%",
              borderCollapse: "collapse",
              background: c.bgCard,
              borderRadius: 10,
              overflow: "hidden",
            },
          },
          React.createElement(
            "thead",
            null,
            React.createElement(
              "tr",
              {
                style: {
                  background: c.bgDeep,
                  color: c.textSec,
                  fontSize: 10,
                },
              },
              ["Invoice", "Period", "Status", "Amount", "Action"].map((h) =>
                React.createElement(
                  "th",
                  {
                    key: h,
                    className: h === "Invoice" ? "llqa-ph-hide" : undefined, // v97: a phone has no room for it (it is on the invoice)
                    style: {
                      padding: "10px 12px",
                      textAlign: "left",
                      fontWeight: 600,
                      borderBottom: "1px solid " + c.border,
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
            !invoiceHistory.length ? React.createElement("tr", null, React.createElement("td", { colSpan: 5, style: { padding: "14px 12px", color: c.textSec, fontSize: 12 } }, llqaInTrial(stu) ? "No invoices during the trial. The first one comes after enrolling." : "No invoices yet.")) : null, // v100
            invoiceHistory.map((inv) =>
              React.createElement(
                "tr",
                {
                  key: inv.id,
                  style: {
                    borderBottom: "1px solid " + c.border,
                  },
                },
                React.createElement(
                  "td",
                  {
                    className: "llqa-ph-hide",
                    style: {
                      padding: "10px 12px",
                      color: c.accent,
                      fontFamily: "monospace",
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  },
                  inv.no,
                ),
                React.createElement(
                  "td",
                  {
                    style: {
                      padding: "10px 12px",
                      color: c.text,
                      fontSize: 11,
                    },
                  },
                  inv.period,
                ),
                React.createElement(
                  "td",
                  {
                    style: {
                      padding: "10px 12px",
                    },
                  },
                  React.createElement(
                    "span",
                    {
                      style: {
                        fontSize: 9,
                        padding: "3px 8px",
                        borderRadius: 10,
                        background: llqaAlpha(invCol(inv.status), "22"),
                        color: invCol(inv.status),
                        fontWeight: 600,
                        textTransform: "uppercase",
                      },
                    },
                    invText(inv),
                  ),
                ),
                React.createElement(
                  "td",
                  {
                    style: {
                      padding: "10px 12px",
                      color: c.text,
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  },
                  inv.currency + " " + inv.amount.toLocaleString(),
                  inv.left > 0 && inv.paid > 0 ? React.createElement("div", { style: { color: c.warn, fontSize: 10 } }, inv.currency + " " + inv.left.toLocaleString() + " left") : null, // v100
                ),
                React.createElement(
                  "td",
                  {
                    style: {
                      padding: "10px 12px",
                    },
                  },
                  React.createElement(
                    "button",
                    {
                      onClick: () => printInvoice(inv),
                      style: {
                        padding: "4px 10px",
                        background: llqaAlpha(c.accent, "22"),
                        border: "1px solid " + llqaAlpha(c.accent, "44"),
                        borderRadius: 5,
                        color: c.accent,
                        fontSize: 10,
                        fontWeight: 600,
                        cursor: "pointer",
                      },
                    },
                    llqaLabel("\uD83D\uDDA8 Print"),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    tab === "notes" && React.createElement(LLQAFamMsgs, { key: "msg" + stu.id, stu, user }), // v80: the family, the office and the teacher
    tab === "feedback" &&
      React.createElement(
        "div",
        null,
        (() => {
          if (isT) return null; // v99: feedback about them is the family's (and the office's) to write
          const hasFbToday = tNames.length < 2 ? fbGiven("") : !fbLeft.length; // v93: once a day for each teacher
          return hasFbToday
            ? React.createElement(
                "div",
                {
                  style: {
                    background: c.bgCard,
                    border: "1px solid " + c.border,
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 14,
                    color: c.textMuted,
                    fontSize: 12,
                    textAlign: "center",
                  },
                },
                "You have already submitted a feedback today. Thank you!",
              )
            : React.createElement(
                "div",
                {
                  style: {
                    background: c.bgCard,
                    border: "1px solid " + c.border,
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 14,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                      fontWeight: 600,
                      marginBottom: 6,
                      textTransform: "uppercase",
                      letterSpacing: 0.5,
                    },
                  },
                  "Add Teacher Feedback",
                ),
                tNames.length > 1
                  ? React.createElement(
                      LLQASelect,
                      {
                        value: fbAbout,
                        title: "Teacher",
                        onChange: (e) => setFbWho(e.target.value),
                        style: { width: "100%", padding: "8px 12px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 6, color: c.text, fontSize: 12, outline: "none", marginBottom: 10 },
                      },
                      fbLeft.map((n) => React.createElement("option", { key: n, value: n }, "About " + n)),
                    )
                  : null,
                React.createElement(
                  LLQASelect, // v70: the CRM's own list
                  {
                    value: fbCat,
                    onChange: (e) => setFbCat(e.target.value),
                    style: {
                      width: "100%",
                      padding: "8px 12px",
                      background: c.bgInput,
                      border: "1px solid " + c.border,
                      borderRadius: 6,
                      color: c.text,
                      fontSize: 12,
                      outline: "none",
                      marginBottom: 10,
                    },
                  },
                  React.createElement(
                    "option",
                    { value: "Excellent Teaching" },
                    "Excellent Teaching",
                  ),
                  React.createElement(
                    "option",
                    { value: "Highly Professional" },
                    "Highly Professional",
                  ),
                  React.createElement(
                    "option",
                    { value: "Engaging and Supportive" },
                    "Engaging and Supportive",
                  ),
                  React.createElement(
                    "option",
                    { value: "Always Punctual" },
                    "Always Punctual",
                  ),
                  React.createElement(
                    "option",
                    { value: "Teacher is Often Late" },
                    "Teacher is Often Late",
                  ),
                  React.createElement(
                    "option",
                    { value: "Needs More Engaging Classes" },
                    "Needs More Engaging Classes",
                  ),
                  React.createElement(
                    "option",
                    { value: "Communication Needs Improvement" },
                    "Communication Needs Improvement",
                  ),
                  React.createElement(
                    "option",
                    { value: "Custom" },
                    "Custom (Write your own)",
                  ),
                ),
                fbCat === "Custom" &&
                  React.createElement("textarea", {
                    value: fbCustom,
                    onChange: (e) => setFbCustom(e.target.value),
                    placeholder: isParent ? "What would you like to say about the teacher?" : "Feedback about the teacher",
                    rows: 3,
                    style: {
                      width: "100%",
                      padding: "10px 12px",
                      background: c.bgInput,
                      border: "1px solid " + c.border,
                      borderRadius: 6,
                      color: c.text,
                      fontSize: 12,
                      outline: "none",
                      boxSizing: "border-box",
                      fontFamily: "inherit",
                      resize: "vertical",
                    },
                  }),
                React.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      justifyContent: "flex-end",
                      marginTop: 8,
                    },
                  },
                  React.createElement(
                    "button",
                    {
                      onClick: addFeedback,
                      disabled: fbCat === "Custom" && !fbCustom.trim(),
                      style: {
                        padding: "7px 14px",
                        background:
                          fbCat !== "Custom" || fbCustom.trim()
                            ? c.accentFill
                            : c.bgDeep,
                        border: "none",
                        borderRadius: 6,
                        color:
                          fbCat !== "Custom" || fbCustom.trim()
                            ? c.accentText
                            : c.textMuted,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor:
                          fbCat !== "Custom" || fbCustom.trim()
                            ? "pointer"
                            : "not-allowed",
                      },
                    },
                    "Post Feedback",
                  ),
                ),
              );
        })(),
        myFeedbacks.length === 0
          ? React.createElement(
              "div",
              {
                style: {
                  background: c.bgDeep,
                  border: "1px dashed " + c.border,
                  borderRadius: 10,
                  padding: 24,
                  textAlign: "center",
                  color: c.textMuted,
                  fontSize: 11,
                },
              },
              "No teacher feedback logged yet.",
            )
          : React.createElement(
              "div",
              null,
              myFeedbacks.map((n) =>
                React.createElement(
                  "div",
                  {
                    key: n.id,
                    style: {
                      background: c.bgCard,
                      border: "1px solid " + c.border,
                      borderLeft: "3px solid " + c.success,
                      borderRadius: 8,
                      padding: 12,
                      marginBottom: 8,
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
                        "strong",
                        {
                          style: {
                            color: c.success,
                            fontSize: 11,
                          },
                        },
                        n.author,
                      ),
                      React.createElement(
                        "span",
                        {
                          style: {
                            color: c.textMuted,
                            fontSize: 9,
                            marginLeft: 8,
                          },
                        },
                        llqaWhenText(n.createdAt, true) + (tNames.length > 1 && n.teacherName ? " · about " + n.teacherName : ""),
                      ),
                    ),
                    !isParent && !isT
                      ? React.createElement(
                          "button",
                          {
                            onClick: () => deleteFeedback(n.id),
                            style: {
                              background: "none",
                              border: "none",
                              color: c.danger,
                              fontSize: 10,
                              cursor: "pointer",
                              padding: "2px 6px",
                            },
                          },
                          "Delete",
                        )
                      : null,
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.text,
                        fontSize: 12,
                        lineHeight: 1.5,
                        whiteSpace: "pre-wrap",
                        fontWeight: 600,
                      },
                    },
                    Number(n.rating) > 0 ? React.createElement("span", { title: n.rating + " of 5", style: { color: c.warn, marginRight: 8 } }, llqaStars(n.rating)) : null, // v99
                    llqaFbText(n),
                  ),
                ),
              ),
            ),
      ),
  );
};
