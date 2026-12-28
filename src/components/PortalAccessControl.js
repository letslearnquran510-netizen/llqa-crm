const PortalAccessControl = ({ access, setAccess }) => {
  const toggle = (role, tabId) => {
    // v93: on or off as it really is, on the list as it is now (two offices at once lost one of the two changes)
    setAccess((prev) => {
      const a = prev || access, list = a[role] || [], off = a[role + "Off"] || [];
      const on = llqaPagesFor(a, role).includes(tabId);
      // v99: a group switched on opens all its pages again, also those switched off one by one before
      const g = NAV.find((n) => n.id === tabId), back = new Set([tabId, ...(g && g.isGroup ? NAV.filter((n) => n.parent === tabId).map((n) => n.id) : [])]);
      return {
        ...a,
        [role]: on ? list.filter((x) => x !== tabId) : [...new Set([...list, tabId])],
        [role + "Off"]: on ? [...new Set([...off, tabId])] : off.filter((x) => !back.has(x)),
      };
    });
  };
  const open = { teamlead: llqaPagesFor(access, "teamlead"), teacher: llqaPagesFor(access, "teacher") };
  return React.createElement(
    "div",
    {
      style: {
        background: c.bgCard,
        border: "1px solid " + llqaAlpha(c.purple, "66"),
        borderRadius: 12,
        padding: "16px 20px",
        marginBottom: 14,
      },
    },
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 12,
          paddingBottom: 10,
          borderBottom: "2px solid " + llqaAlpha(c.purple, "44"),
        },
      },
      React.createElement(Shield, {
        size: 16,
        color: c.purple,
      }),
      React.createElement(
        "h4",
        {
          style: {
            color: c.text,
            margin: 0,
            fontSize: 13,
            fontWeight: 700,
          },
        },
        "Portal Access Control (Super Admin Only)",
      ),
    ),
    React.createElement(
      "p",
      {
        style: {
          color: c.textSec,
          fontSize: 11,
          margin: "0 0 14px",
        },
      },
      "Choose which tabs are visible to Team Leads and Teachers when they log in. Settings tab is always Super Admin only. Switching on a group (e.g. Operations) opens all the pages in it, and each of them can be switched off on its own; a page switched on without its group shows alone. A teacher sees only their own students and their own records on every page. “Office only” pages hold the academy's records, which a teacher's sign-in can't read.",
    ),
    React.createElement(
      "div",
      {
        style: {
          overflowX: "auto",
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
            React.createElement(
              "th",
              {
                style: {
                  padding: "9px 10px",
                  textAlign: "left",
                  color: c.textSec,
                  fontWeight: 600,
                  fontSize: 10,
                  borderBottom: "1px solid " + c.border,
                  background: c.bgDeep,
                },
              },
              "Tab / Module",
            ),
            React.createElement(
              "th",
              {
                style: {
                  padding: "9px 10px",
                  textAlign: "center",
                  color: c.accent,
                  fontWeight: 600,
                  fontSize: 10,
                  borderBottom: "1px solid " + c.border,
                  background: c.bgDeep,
                },
              },
              "Team Lead",
            ),
            React.createElement(
              "th",
              {
                style: {
                  padding: "9px 10px",
                  textAlign: "center",
                  color: c.success,
                  fontWeight: 600,
                  fontSize: 10,
                  borderBottom: "1px solid " + c.border,
                  background: c.bgDeep,
                },
              },
              "Teacher",
            ),
          ),
        ),
        React.createElement(
          "tbody",
          null,
          NAV.filter((n) => n.id !== "settings").map((n, i) =>
            React.createElement(
              "tr",
              {
                key: n.id,
                style: {
                  borderBottom: "1px solid " + c.border,
                  background: i % 2 ? llqaAlpha(c.bgDeep, "88") : "transparent",
                },
              },
              React.createElement(
                "td",
                {
                  style: {
                    padding: "10px",
                    color: c.text,
                    fontWeight: 600,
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
                  React.createElement(n.icon, {
                    size: 13,
                    color: c.accent,
                  }),
                  React.createElement(
                    "div",
                    null,
                    n.label,
                    LLQA_T_HINT[n.id] ? React.createElement("div", { style: { color: c.textMuted, fontSize: 10, fontWeight: 400, marginTop: 2 } }, "Teacher: " + LLQA_T_HINT[n.id]) : null, // v99
                  ),
                ),
              ),
              React.createElement(
                "td",
                {
                  style: {
                    padding: "10px",
                    textAlign: "center",
                  },
                },
                React.createElement(Toggle, {
                  value: open.teamlead.includes(n.id),
                  onChange: () => toggle("teamlead", n.id),
                  label: n.label + " for team leads",
                }),
              ),
              React.createElement(
                "td",
                {
                  style: {
                    padding: "10px",
                    textAlign: "center",
                  },
                },
                llqaTeacherPage(n.id)
                  ? React.createElement(Toggle, {
                      value: open.teacher.includes(n.id),
                      onChange: () => toggle("teacher", n.id),
                      label: n.label + " for teachers",
                    })
                  : React.createElement("span", { title: "The academy's records: a teacher's sign-in can't read them. For office work give the person a staff sign-in with a role (Users & Team).", style: { color: c.textMuted, fontSize: 10, whiteSpace: "nowrap" } }, "Office only"), // v99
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
          marginTop: 14,
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
        },
      },
      React.createElement(
        "button",
        {
          onClick: () =>
            setAccess((prev) => ({
              ...(prev || access),
              teamlead: DEFAULT_ACCESS.teamlead,
              teacher: DEFAULT_ACCESS.teacher,
              teamleadOff: [],
              teacherOff: [],
            })),
          style: {
            padding: "7px 14px",
            background: c.warnBg,
            border: "1px solid " + llqaAlpha(c.warn, "44"),
            borderRadius: 6,
            cursor: "pointer",
            color: c.warn,
            fontSize: 11,
            fontWeight: 600,
          },
        },
        "Reset to Defaults",
      ),
      React.createElement(
        "button",
        {
          onClick: () =>
            setAccess((prev) => ({
              ...(prev || access),
              teamlead: NAV.filter((n) => n.id !== "settings").map((n) => n.id),
              teacher: NAV.filter((n) => n.id !== "settings" && llqaTeacherPage(n.id)).map((n) => n.id),
              teamleadOff: [],
              teacherOff: [],
            })),
          style: {
            padding: "7px 14px",
            background: c.successBg,
            border: "1px solid " + llqaAlpha(c.success, "44"),
            borderRadius: 6,
            cursor: "pointer",
            color: c.success,
            fontSize: 11,
            fontWeight: 600,
          },
        },
        "Allow All (Except Settings)",
      ),
      React.createElement(
        "button",
        {
          onClick: () =>
            setAccess((prev) => ({
              ...(prev || access),
              teamlead: [],
              teacher: [],
              teamleadOff: [],
              teacherOff: [],
            })),
          style: {
            padding: "7px 14px",
            background: c.dangerBg,
            border: "1px solid " + llqaAlpha(c.danger, "44"),
            borderRadius: 6,
            cursor: "pointer",
            color: c.danger,
            fontSize: 11,
            fontWeight: 600,
          },
        },
        "Block All",
      ),
    ),
  );
};
