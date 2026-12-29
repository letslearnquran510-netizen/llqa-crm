const OperationsMod = ({ setPage, teachers, students, shifts }) => {
  const act = (teachers || []).filter(
    (t) => t.status === "active" || t.status === "new",
  ).length;
  // v100: the classes really booked and the times really free (16 "slots" for every teacher stood here, booked or not)
  const load = useMemo(() => {
    const l = { booked: 0, free: 0 };
    (teachers || []).filter((t) => t && LLQABooking.isActive(t)).forEach((t) => {
      const x = LLQABooking.countLoad(t);
      l.booked += x.booked;
      l.free += x.free;
    });
    return l;
  }, [teachers]);
  const actSt = (students || []).filter((s) => s.status === "active").length;
  const ctry = new Set((students || []).map((s) => s.country).filter(Boolean))
    .size;
  const from30 = llqaAddDays(todayPK(), -30);
  const moves = (shifts || []).filter((x) => x && llqaIsDay(String(x.date || "").slice(0, 10)) && String(x.date).slice(0, 10) >= from30).length; // v100: every move ever made was shown as "requests"
  const subjCount =
    typeof ALL_SUBJECTS !== "undefined" ? ALL_SUBJECTS.length : 7;
  const cards = [
    {
      id: "timetable",
      label: "Timetable",
      icon: Calendar,
      color: c.accent,
      stat: llqaMany(act, "teacher"),
      sub: llqaMany(load.booked, "class") + " a week · " + llqaMany(load.free, "free time"),
      desc: "Per-teacher weekly schedules across the weekday and weekend shifts.",
    },
    {
      id: "students",
      label: "Students",
      icon: GraduationCap,
      color: c.success,
      stat: actSt + " active",
      sub: ctry + " countries served",
      desc: "Full student roster with progress logs, attendance, leave and quit tracking.",
    },
    {
      id: "shifting",
      label: "Class Shifting",
      icon: ArrowRightLeft,
      color: c.warn,
      stat: llqaMany(moves, "move"),
      sub: "in the last 30 days",
      desc: "Students moved to another teacher, with the reason, the SPS handover and the feedback.",
    },
    {
      id: "subjects",
      label: "Subjects",
      icon: BookOpen,
      color: c.purple,
      stat: subjCount + " subjects",
      sub: "Biology, Chemistry, Physics, English, Math, Science, Coding",
      desc: "Non-Quran academic subject teaching with grade-level (I-X) tracking.",
    },
  ];
  return React.createElement(
    "div",
    {
      style: {
        padding: 24,
      },
    },
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 14,
          marginBottom: 24,
        },
      },
      React.createElement(
        "div",
        {
          style: {
            width: 56,
            height: 56,
            borderRadius: 14,
            background: llqaAlpha(c.cyan, "22"),
            border: "1px solid " + llqaAlpha(c.cyan, "55"),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          },
        },
        React.createElement(Briefcase, {
          size: 28,
          color: c.cyan,
        }),
      ),
      React.createElement(
        "div",
        null,
        React.createElement(
          "h1",
          {
            style: {
              color: c.text,
              margin: 0,
              fontSize: 24,
              fontWeight: 700,
            },
          },
          "Operations",
        ),
        React.createElement(
          "div",
          {
            style: {
              color: c.textSec,
              fontSize: 12,
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            },
          },
          // v99: (it said "Access: Team Leads" to everybody)
          React.createElement("span", { style: { color: c.cyan, fontWeight: 600 } }, llqaMany(cards.filter((x) => llqaCanOpen(x.id)).length, "page") + " open for you"),
        ),
      ),
    ),
    React.createElement(
      "div",
      {
        style: {
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))",
          gap: 14,
        },
      },
      cards.filter((x) => llqaCanOpen(x.id)).map((card) => // v93: only the pages this person can open
        React.createElement(
          "button",
          {
            key: card.id,
            onClick: () => setPage(card.id),
            onMouseEnter: (e) => {
              e.currentTarget.style.borderColor = llqaAlpha(card.color, "88");
              e.currentTarget.style.transform = "translateY(-2px)";
            },
            onMouseLeave: (e) => {
              e.currentTarget.style.borderColor = c.border;
              e.currentTarget.style.transform = "translateY(0)";
            },
            style: {
              background: c.bgCard,
              backdropFilter: "blur(16px)",
              boxShadow: c.shadow3d,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 22,
              cursor: "pointer",
              textAlign: "left",
              transition: "all 0.18s ease",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            },
          },
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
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
                    borderRadius: 11,
                    background: llqaAlpha(card.color, "22"),
                    border: "1px solid " + llqaAlpha(card.color, "55"),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  },
                },
                React.createElement(card.icon, {
                  size: 22,
                  color: card.color,
                }),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    color: c.text,
                    fontSize: 15,
                    fontWeight: 700,
                  },
                },
                card.label,
              ),
            ),
            React.createElement(ChevronRight, {
              size: 18,
              color: c.textMuted,
            }),
          ),
          React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              {
                style: {
                  color: card.color,
                  fontSize: 26,
                  fontWeight: 700,
                  lineHeight: 1,
                },
              },
              card.stat,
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
              card.sub,
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                color: c.textSec,
                fontSize: 11,
                lineHeight: 1.5,
                borderTop: "1px solid " + c.border,
                paddingTop: 10,
              },
            },
            card.desc,
          ),
        ),
      ),
    ),
  );
};
