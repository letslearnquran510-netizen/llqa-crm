const DashMod = ({ teachers, setPage, students }) => {
  const at = teachers.filter(
    (t) => t.status === "active" || t.status === "new",
  );
  const studentList = students || [];
  const activeStudents = studentList.filter(
    (s) => s.status === "active",
  ).length;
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
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 8,
        },
      },
      React.createElement(
        "div",
        null,
        React.createElement(
          "p",
          {
            style: {
              margin: 0,
              color: c.text,
              fontSize: 16,
              fontWeight: 700,
            },
          },
          llqaGreeting() + (llqaFirstName() ? ", " + llqaFirstName() : ""), // v69: good morning / afternoon / evening, the person signed in
        ),
        React.createElement(
          "p",
          {
            style: {
              margin: "2px 0 0",
              color: c.textSec,
              fontSize: 11,
            },
          },
          // v91: today in Pakistan (the day the CRM works with), not this computer's date
          new Date(todayPK() + "T12:00:00Z").toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC",
          }),
          " \xB7 Today's overview of the academy",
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
        llqaCanOpen("attendance") && // v68: only for people who can open mark attendance
        React.createElement(
          "button",
          {
            onClick: () => setPage && setPage("attendance"),
            style: {
              padding: "8px 14px",
              background: c.accentBg,
              border: "1px solid " + llqaAlpha(c.accent, "44"),
              borderRadius: 7,
              cursor: "pointer",
              color: c.accent,
              fontSize: 11,
              fontWeight: 600,
            },
          },
          "Mark Attendance",
        ),
        llqaCanOpen("students") && // v68: only for people who can open log progress
        React.createElement(
          "button",
          {
            onClick: () => setPage && setPage("students"),
            style: {
              padding: "8px 14px",
              background: c.successBg,
              border: "1px solid " + llqaAlpha(c.success, "44"),
              borderRadius: 7,
              cursor: "pointer",
              color: c.success,
              fontSize: 11,
              fontWeight: 600,
            },
          },
          "Log Progress",
        ),
        llqaCanOpen("ar") && // v70: payments are recorded (and saved to the cloud) in Accounts Receivable
        React.createElement(
          "button",
          {
            onClick: () => setPage && setPage("ar"),
            style: {
              padding: "8px 14px",
              background: c.purpleBg,
              border: "1px solid " + llqaAlpha(c.purple, "44"),
              borderRadius: 7,
              cursor: "pointer",
              color: c.purple,
              fontSize: 11,
              fontWeight: 600,
            },
          },
          "Record Payment",
        ),
        llqaCanManage() && llqaCanOpen("reports") && // v95
        React.createElement(
          "button",
          {
            onClick: () => llqaOpen("daylook", {}),
            title: "Yesterday, or any day: classes, teachers, students, fees",
            style: {
              padding: "8px 14px",
              background: c.warnBg,
              border: "1px solid " + llqaAlpha(c.warn, "44"),
              borderRadius: 7,
              cursor: "pointer",
              color: c.warn,
              fontSize: 11,
              fontWeight: 600,
            },
          },
          "Day Report",
        ),
      ),
    ),
    React.createElement(LLQAStartCard, null), // v95
    React.createElement(LLQADashCards, null), // v65
    React.createElement(LLQADashCards3, null), // v67
    // v68: figures, charts, needs-attention and activity — all from the CRM's own records
    // (was sample values: "Rs 0", "0/0", a fixed activity list and charts with no data)
    React.createElement(LLQADashBody, null),
  );
};
