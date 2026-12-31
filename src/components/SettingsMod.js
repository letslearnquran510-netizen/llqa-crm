const SettingsMod = ({
  access,
  setAccess,
  teamLeads,
  setTeamLeads,
  appSettings,
  setAppSettings,
  theme,
  setTheme,
  teachers,
  setTeachers,
  shifts,
  setShifts,
  customRoles,
  setCustomRoles,
}) => {
  const rolesList = customRoles || [];
  const [section, setSection] = useState(() => {
    // v71: "Set rates" elsewhere opens Settings at Payment Gateways → Exchange rates
    const s = typeof window !== "undefined" ? window.__llqaSettingsSection : null;
    if (typeof window !== "undefined") window.__llqaSettingsSection = null;
    return s || "profile";
  });
  useEffect(() => {
    const go = () => {
      if (window.__llqaSettingsSection) setSection(window.__llqaSettingsSection);
      window.__llqaSettingsSection = null;
    };
    window.addEventListener("llqa-settings", go);
    return () => window.removeEventListener("llqa-settings", go);
  }, []);
  // v94: on a phone the menu is a row that slides: the chosen one is brought to its middle
  const menuRef = React.useRef(null);
  useEffect(() => {
    const m = menuRef.current;
    const b = m && m.querySelector("[data-on]");
    if (b && m.scrollWidth > m.clientWidth + 4) m.scrollLeft += b.getBoundingClientRect().left - m.getBoundingClientRect().left - (m.clientWidth - b.offsetWidth) / 2;
  }, [section]);
  const [liveAudit] = useFirestoreCollection("loginAudit", LOGIN_AUDIT);
  // v91: older entries carried made-up network names, addresses, locations, photos and fingerprints (a browser can't
  // see any of them) — only what is real is shown: who, when, device, browser, PIN or password
  // v93: a family's sign-in was kept without its time ("Invalid Date", and the order went wrong): the server's is used
  const auditLog = (liveAudit && liveAudit.length > 0 ? liveAudit : LOGIN_AUDIT)
    .map(({ ip, mac, geo, photo, fingerprint, trusted, network, location, ...rest }) => ({ ...rest, time: llqaLogTime(rest), ...(rest.user === "Mohsin" && rest.role === "superadmin" ? { user: "Super Admin" } : {}) }))
    .sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
  // v93: the filter of the sign-in log (days in Pakistan, who)
  const [logF, setLogF] = useState({ from: "", to: "", who: "Everyone" });
  const [logN, setLogN] = useState(100); // v100
  const logOn = !!(logF.from || logF.to || logF.who !== "Everyone");
  const auditShown = !logOn
    ? auditLog
    : auditLog.filter((a) => {
        const d = Date.parse(a.time) ? llqaPkDate(Date.parse(a.time)) : "";
        return (!logF.from || d >= logF.from) && (!logF.to || d <= logF.to) && (logF.who === "Everyone" || llqaLogWho(a.role) === logF.who);
      });
  const settings = { ...LLQA_SET_SHOWN, ...(appSettings || {}) }; // v93: (blank boxes) a setting never saved shows what the CRM does without it
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const update = (key, val) => setAppSettings((prev) => ({ ...(prev || {}), [key]: val })); // v93: only this one
  const initialSettingsRef = React.useRef(null);
  React.useEffect(() => {
    if (!initialSettingsRef.current && appSettings)
      initialSettingsRef.current = JSON.parse(JSON.stringify(appSettings));
  }, [appSettings]);
  const [savedFlash, setSavedFlash] = useState(false);
  const notice = (msg) => {
    try {
      alert(msg);
    } catch (e) {}
  };
  const exportToCsv = (filename, headers, rows) => {
    const csv = [headers, ...rows]
      .map((r) =>
        r
          .map((v) => {
            const s = String(v ?? "");
            return s.includes(",") || s.includes('"') || s.includes("\n")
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
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  return React.createElement(
    "div",
    {
      className: "llqa-set", // v94: on a phone the menu stands above the page
      style: {
        display: "flex",
        gap: 14,
        minHeight: "calc(100vh - 200px)",
      },
    },
    React.createElement(
      "div",
      {
        className: "llqa-set-menu",
        ref: menuRef,
        style: {
          width: 220,
          flexShrink: 0,
          background: c.bgCard,
          backdropFilter: "blur(16px)",
          boxShadow: c.shadow3d,
          border: "1px solid " + c.border,
          borderRadius: 10,
          padding: 8,
          height: "fit-content",
          position: "sticky",
          top: 14,
        },
      },
      SETTINGS_SECTIONS.filter((s) => s.id !== "account" || llqaIsAdmin()).map((s) =>
        React.createElement(
          "button",
          {
            key: s.id,
            "data-on": section === s.id ? "1" : undefined,
            onClick: () => setSection(s.id),
            style: {
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: "100%",
              padding: "9px 11px",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              marginBottom: 2,
              background: section === s.id ? c.accentBg : "transparent",
              color: section === s.id ? c.accent : c.textSec,
              fontSize: 11,
              fontWeight: section === s.id ? 600 : 400,
              textAlign: "left",
            },
          },
          React.createElement(s.icon, {
            size: 13,
          }),
          s.label,
        ),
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
      section === "account" && React.createElement(LLQAMyAccount, {}), // v94
      section === "profile" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            SettingCard,
            {
              title: "Academy Information",
              icon: BookOpen,
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  gap: 14,
                  marginBottom: 16,
                  alignItems: "center",
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    width: 64,
                    height: 64,
                    borderRadius: 12,
                    background:
                      "linear-gradient(135deg," +
                      c.accentFill +
                      "," +
                      c.purpleFill +
                      ")",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 24,
                    fontWeight: 700,
                    color: c.accentText,
                    flexShrink: 0,
                  },
                },
                settings.logoDataUrl
                  ? React.createElement(
                      "div",
                      {
                        style: {
                          width: "100%",
                          height: "100%",
                          borderRadius: 11,
                          background: settings.logoBg || "transparent",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          overflow: "hidden",
                        },
                      },
                      React.createElement("img", {
                        src: settings.logoDataUrl,
                        alt: "Logo",
                        style: {
                          maxWidth: "100%",
                          maxHeight: "100%",
                          width:
                            settings.logoFit === "stretch" ? "100%" : "auto",
                          height:
                            settings.logoFit === "stretch" ? "100%" : "auto",
                          objectFit:
                            settings.logoFit === "cover"
                              ? "cover"
                              : settings.logoFit === "stretch"
                                ? "fill"
                                : "contain",
                        },
                      }),
                    )
                  : React.createElement(BookOpen, {
                      size: 28,
                      color: "#fff",
                    }),
              ),
              React.createElement(
                "div",
                {
                  style: {
                    flex: 1,
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.text,
                      fontSize: 15,
                      fontWeight: 700,
                    },
                  },
                  settings.academyName,
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 11,
                    },
                  },
                  settings.tagline,
                ),
              ),
              React.createElement(
                Btn,
                {
                  variant: "outline",
                  icon: Edit2,
                  onClick: () => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept =
                      "image/png,image/jpeg,image/svg+xml,image/webp";
                    input.onchange = (e) => {
                      const f = e.target.files && e.target.files[0];
                      if (!f) return;
                      if (f.size > 500 * 1024) {
                        notice(
                          "Logo file too large. Please use an image under 500 KB.",
                        );
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        setForm({
                          tempLogoUrl: ev.target.result,
                          tempLogoFile: f.name,
                          logoFit: settings.logoFit || "contain",
                          logoBg: settings.logoBg || "#4a7aff",
                        });
                        setModal({
                          type: "adjustLogo",
                        });
                      };
                      reader.readAsDataURL(f);
                    };
                    input.click();
                  },
                },
                "Change Logo",
              ),
              settings.logoDataUrl
                ? React.createElement(
                    Btn,
                    {
                      variant: "outline",
                      icon: X,
                      onClick: () => {
                        if (
                          confirm("Remove custom logo and restore default?")
                        ) {
                          // v93: only the logo (every default shown on this page was saved with it)
                          setAppSettings((prev) => {
                            const { logoDataUrl, logoFileName, ...rest } = prev || {};
                            return rest;
                          });
                        }
                      },
                    },
                    "Remove",
                  )
                : null,
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "0 16px",
                },
              },
              React.createElement(Inp, {
                label: "Academy Name",
                value: settings.academyName,
                onChange: (v) => update("academyName", v),
              }),
              React.createElement(Inp, {
                label: "Tagline / Slogan",
                value: settings.tagline,
                onChange: (v) => update("tagline", v),
              }),
              React.createElement(Inp, {
                label: "Website",
                value: settings.website,
                onChange: (v) => update("website", v),
              }),
              React.createElement(Inp, {
                label: "Email",
                value: settings.email,
                onChange: (v) => update("email", v),
              }),
              React.createElement(Inp, {
                label: "Phone",
                value: settings.phone,
                onChange: (v) => update("phone", v),
              }),
              React.createElement(Inp, {
                label: "WhatsApp",
                value: settings.whatsapp,
                onChange: (v) => update("whatsapp", v),
                hint: llqaAcadHint("whatsapp", settings.whatsapp), // v97
              }),
            ),
            React.createElement(Inp, {
              label: "Address",
              value: settings.address,
              onChange: (v) => update("address", v),
            }),
            React.createElement(
              "div",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "0 16px",
                },
              },
              React.createElement(Inp, {
                label: "Timezone",
                value: settings.timezone,
                onChange: (v) => update("timezone", v),
                options: [
                  "Asia/Karachi (PKT)",
                  "Asia/Dubai (GST)",
                  "America/New_York (EST)",
                  "Europe/London (GMT)",
                ],
              }),
              React.createElement(Inp, {
                label: "Registration No.",
                value: settings.regNumber,
                onChange: (v) => update("regNumber", v),
                hint: llqaAcadHint("regNumber", settings.regNumber), // v97
              }),
              React.createElement(Inp, {
                label: "NTN Number",
                value: settings.ntnNumber,
                onChange: (v) => update("ntnNumber", v),
                hint: llqaAcadHint("ntnNumber", settings.ntnNumber), // v97
              }),
            ),
          ),
          // v97: what is printed, with a switch for each detail and the paper as it will look
          React.createElement(
            SettingCard,
            { title: "On receipts, invoices and payslips", icon: llqaIcon("printer"), color: c.success },
            React.createElement(LLQAAcadPrint, { settings, update }),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Social Media & Online Presence",
              icon: Globe,
              color: c.cyan,
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "0 16px",
                },
              },
              React.createElement(Inp, {
                label: "Facebook",
                value: settings.facebook,
                onChange: (v) => update("facebook", v),
                hint: llqaAcadHint("facebook", settings.facebook), // v97
              }),
              React.createElement(Inp, {
                label: "Instagram",
                value: settings.instagram,
                onChange: (v) => update("instagram", v),
                hint: llqaAcadHint("instagram", settings.instagram), // v97
              }),
              React.createElement(Inp, {
                label: "YouTube",
                value: settings.youtube,
                onChange: (v) => update("youtube", v),
                hint: llqaAcadHint("youtube", settings.youtube), // v97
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
              },
            },
            React.createElement(
              Btn,
              {
                variant: "outline",
                onClick: () => {
                  const fields = [
                    "academyName",
                    "tagline",
                    "website",
                    "email",
                    "phone",
                    "whatsapp",
                    "address",
                    "timezone",
                    "regNumber",
                    "ntnNumber",
                    "facebook",
                    "instagram",
                    "youtube",
                    "logoDataUrl",
                    "logoFileName",
                    "logoFit",
                    "logoBg",
                    "printOff",
                  ];
                  const snapshot = initialSettingsRef.current;
                  if (!snapshot) {
                    alert(
                      "Nothing to reset (no changes detected since this page loaded).",
                    );
                    return;
                  }
                  let hasChanges = false;
                  fields.forEach((k) => {
                    if (
                      JSON.stringify((appSettings || {})[k]) !==
                      JSON.stringify(snapshot[k])
                    )
                      hasChanges = true;
                  });
                  if (!hasChanges) {
                    alert(
                      "No changes to undo — the profile is already in its last saved state.",
                    );
                    return;
                  }
                  if (
                    confirm(
                      "Discard all profile changes and restore to last saved state?\n\nThis will undo any edits you made since opening this page.",
                    )
                  ) {
                    // v93: only the fields of this page, as they were
                    setAppSettings((prev) => {
                      const restored = { ...(prev || {}) };
                      fields.forEach((k) => {
                        if (snapshot[k] === undefined) delete restored[k];
                        else restored[k] = snapshot[k];
                      });
                      return restored;
                    });
                    setSavedFlash("reset");
                    setTimeout(() => setSavedFlash(false), 2200);
                  }
                },
              },
              "Reset",
            ),
            React.createElement(
              Btn,
              {
                icon: Check,
                onClick: () => {
                  initialSettingsRef.current = JSON.parse(
                    JSON.stringify(appSettings || {}),
                  );
                  setSavedFlash("save");
                  setTimeout(() => setSavedFlash(false), 2200);
                },
              },
              "Save Changes",
            ),
          ),
          savedFlash
            ? React.createElement(
                "div",
                {
                  style: {
                    marginTop: 10,
                    padding: "10px 14px",
                    background: savedFlash === "save" ? c.successBg : c.warnBg,
                    border:
                      "1px solid " +
                      llqaAlpha((savedFlash === "save" ? c.success : c.warn), "66"),
                    borderRadius: 8,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    animation: "fadeIn .3s",
                  },
                },
                React.createElement(savedFlash === "save" ? Check : llqaIcon("undo-2"), { // v70: "RotateCw" does not exist (Reset crashed the page)
                  size: 16,
                  color: savedFlash === "save" ? c.success : c.warn,
                }),
                React.createElement(
                  "div",
                  {
                    style: {
                      flex: 1,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontWeight: 700,
                        fontSize: 12,
                        color: savedFlash === "save" ? c.success : c.warn,
                      },
                    },
                    savedFlash === "save"
                      ? "\u2713 Profile saved successfully"
                      : "\u21BB Profile reset to last saved state",
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontSize: 10,
                        color: c.textSec,
                        marginTop: 2,
                      },
                    },
                    savedFlash === "save"
                      ? "All changes have been committed. Auto-save also keeps changes safe as you type."
                      : "All your edits since opening this page have been undone.",
                  ),
                ),
              )
            : null,
        ),
      section === "users" &&
        React.createElement(
          React.Fragment,
          null,
          // v91: the real sign-ins (the fixed list of names and "last login" times that stood here is gone)
          React.createElement(LLQASignInSettings, {}),
          React.createElement(
            SettingCard,
            {
              title: "Team Leads",
              icon: Users,
              color: c.accent,
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                  flexWrap: "wrap",
                  gap: 8,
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
                      fontSize: 12,
                      fontWeight: 600,
                      marginBottom: 2,
                    },
                  },
                  (teamLeads || []).length + " team leads configured",
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                    },
                  },
                  "Used in Add Teacher, Class Shifting, and filtering throughout the CRM",
                ),
              ),
              React.createElement(
                Btn,
                {
                  icon: UserPlus,
                  onClick: () => {
                    setForm({
                      name: "",
                      email: "",
                      phone: "",
                      group: "Male IBA",
                    });
                    setModal({
                      type: "addTeamLead",
                    });
                  },
                },
                "Add Team Lead",
              ),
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
              (teamLeads || []).map((tl) =>
                React.createElement(
                  "div",
                  {
                    key: tl.id,
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      background: c.bgDeep,
                      borderRadius: 8,
                      padding: "10px 14px",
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
                          c.accentFill +
                          "," +
                          c.purpleFill +
                          ")",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: c.accentText,
                        fontWeight: 700,
                        fontSize: 14,
                      },
                    },
                    llqaTxt(tl.name).charAt(0),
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
                          color: c.text,
                          fontSize: 12,
                          fontWeight: 600,
                        },
                      },
                      tl.name,
                    ),
                    React.createElement(
                      "div",
                      {
                        style: {
                          color: c.textSec,
                          fontSize: 10,
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                        },
                      },
                      React.createElement("span", null, tl.group || "—"),
                      tl.email
                        ? React.createElement("span", null, "· " + tl.email)
                        : null,
                      tl.phone
                        ? React.createElement("span", null, "· " + tl.phone)
                        : null,
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 10,
                        textAlign: "right",
                        marginRight: 8,
                      },
                    },
                    window._teachersForLeadCount
                      ? window._teachersForLeadCount(tl.name)
                      : "",
                  ),
                  React.createElement(
                    "button",
                    {
                      onClick: () => {
                        setForm({
                          id: tl.id,
                          name: tl.name,
                          email: tl.email || "",
                          phone: tl.phone || "",
                          group: tl.group || "Male IBA",
                        });
                        setModal({
                          type: "editTeamLead",
                        });
                      },
                      style: {
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: c.accent,
                        padding: 6,
                        borderRadius: 4,
                      },
                      title: "Edit",
                    },
                    React.createElement(Edit2, {
                      size: 14,
                    }),
                  ),
                  React.createElement(
                    "button",
                    {
                      onClick: () => {
                        setModal({
                          type: "deleteTeamLead",
                          data: tl,
                        });
                      },
                      style: {
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: c.danger,
                        padding: 6,
                        borderRadius: 4,
                      },
                      title: "Remove",
                    },
                    React.createElement(Trash2, {
                      size: 14,
                    }),
                  ),
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  marginTop: 12,
                  padding: "10px 12px",
                  background: c.accentBg,
                  borderRadius: 6,
                  color: c.accent,
                  fontSize: 10,
                  lineHeight: 1.5,
                },
              },
              llqaLabel('ℹ Tip: When you remove a team lead, any teachers currently assigned to them will be moved to the "ALL" group automatically. To prevent this, reassign teachers manually first via the Teachers module.'),
            ),
          ),
          // v91: this computer, as it really is (the fixed devices and addresses that stood here are gone; signing
          // other computers out is not something a browser can do — switch a person's sign-in off instead)
          (() => {
            const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
            const me = (LLQAApp.ctx && LLQAApp.ctx.user) || {};
            return React.createElement(
              SettingCard,
              { title: "This computer", icon: llqaIcon("monitor"), color: c.warn },
              React.createElement(
                "div",
                { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12 } },
                React.createElement(
                  "div",
                  null,
                  React.createElement("div", { style: { color: c.text, fontWeight: 600 } }, detectDevice() + " · " + getBrowser()),
                  React.createElement("div", { style: { color: c.textSec, fontSize: 11, marginTop: 2 } }, "Signed in as " + (me.name || "Super Admin") + (me.checkInTime ? " since " + new Date(me.checkInTime).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " PKT" : "")),
                  React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 4 } }, "To stop someone signing in anywhere, switch their sign-in off above."),
                ),
                React.createElement(Btn, { variant: "danger", onClick: () => typeof llqaSignOutAll === "function" && llqaSignOutAll() }, "Sign out here"),
              ),
            );
          })(),
        ),
      section === "roles" &&
        React.createElement(
          LLQACodeGate, // v94: changing who may do what asks for a code
          { kind: "roles", why: "changing roles", text: "Changes to roles and what they open ask for a code." },
          React.createElement(PortalAccessControl, {
            access: access,
            setAccess: setAccess,
          }),
          React.createElement(LLQASetRolesNote, { settings, update }),
          React.createElement(
            SettingCard,
            {
              title: "Custom Roles",
              icon: Users,
              color: c.accent,
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                },
              },
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 11,
                  },
                },
                "Create custom roles with specific permissions",
              ),
              React.createElement(
                Btn,
                {
                  icon: Plus,
                  variant: "outline",
                  onClick: () => {
                    setForm({
                      roleName: "",
                      roleDesc: "",
                      permissions: {},
                    });
                    setModal({
                      type: "createRole",
                    });
                  },
                },
                "Create Role",
              ),
            ),
            rolesList.length > 0
              ? React.createElement(
                  "div",
                  {
                    style: {
                      marginTop: 14,
                      borderTop: "1px solid " + c.border,
                      paddingTop: 14,
                    },
                  },
                  React.createElement(
                    "div",
                    {
                      style: {
                        color: c.textSec,
                        fontSize: 11,
                        marginBottom: 10,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: 0.5,
                      },
                    },
                    rolesList.length +
                      " Custom Role" +
                      (rolesList.length === 1 ? "" : "s"),
                  ),
                  rolesList.map((role) => {
                    const permList = Object.entries(role.permissions || {})
                      .filter(([k, v]) => v)
                      .map(([k, v]) => k);
                    return React.createElement(
                      "div",
                      {
                        key: role.id,
                        style: {
                          background: c.bgDeep,
                          borderRadius: 8,
                          padding: "10px 12px",
                          marginBottom: 8,
                          border: "1px solid " + c.border,
                        },
                      },
                      React.createElement(
                        "div",
                        {
                          style: {
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: 8,
                            marginBottom: 6,
                          },
                        },
                        React.createElement(
                          "div",
                          {
                            style: {
                              flex: 1,
                            },
                          },
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.text,
                                fontSize: 13,
                                fontWeight: 700,
                                marginBottom: 2,
                              },
                            },
                            role.name,
                          ),
                          role.desc
                            ? React.createElement(
                                "div",
                                {
                                  style: {
                                    color: c.textSec,
                                    fontSize: 10,
                                    marginBottom: 4,
                                  },
                                },
                                role.desc,
                              )
                            : null,
                          React.createElement(
                            "div",
                            {
                              style: {
                                color: c.textMuted,
                                fontSize: 9,
                              },
                            },
                            "Created: " +
                              (role.createdAt || "-") +
                              (role.updatedAt &&
                              role.updatedAt !== role.createdAt
                                ? " \u00B7 Updated: " + role.updatedAt
                                : ""),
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
                                setForm({
                                  _editingId: role.id,
                                  roleName: role.name,
                                  roleDesc: role.desc || "",
                                  permissions: role.permissions || {},
                                });
                                setModal({
                                  type: "createRole",
                                });
                              },
                              style: {
                                background: c.bgInput,
                                border: "1px solid " + c.border,
                                borderRadius: 5,
                                padding: "4px 8px",
                                color: c.accent,
                                fontSize: 10,
                                fontWeight: 600,
                                cursor: "pointer",
                              },
                            },
                            "Edit",
                          ),
                          React.createElement(
                            "button",
                            {
                              onClick: () => {
                                if (
                                  confirm(
                                    'Delete role "' +
                                      role.name +
                                      '"?' +
                                      (llqaRolePeople(role.name).length // v93: who is meant
                                        ? "\n\nThey can't sign in any more until they get another role: " + llqaFew(llqaRolePeople(role.name).map((a) => a.name || a.key), 8) + "."
                                        : "\n\nNobody signs in with this role."),
                                  )
                                ) {
                                  if (setCustomRoles)
                                    setCustomRoles((prev) => (prev || []).filter((r) => r.id !== role.id));
                                }
                              },
                              style: {
                                background: c.bgInput,
                                border: "1px solid " + llqaAlpha(c.danger, "55"),
                                borderRadius: 5,
                                padding: "4px 8px",
                                color: c.danger,
                                fontSize: 10,
                                fontWeight: 600,
                                cursor: "pointer",
                              },
                            },
                            "Delete",
                          ),
                        ),
                      ),
                      permList.length > 0
                        ? React.createElement(
                            "div",
                            {
                              style: {
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 4,
                                marginTop: 4,
                              },
                            },
                            permList.map((p) =>
                              React.createElement(
                                "span",
                                {
                                  key: p,
                                  style: {
                                    fontSize: 9,
                                    padding: "2px 8px",
                                    borderRadius: 10,
                                    background: llqaAlpha(c.accent, "22"),
                                    color: c.accent,
                                    fontWeight: 600,
                                    border: "1px solid " + llqaAlpha(c.accent, "44"),
                                  },
                                },
                                p,
                              ),
                            ),
                          )
                        : React.createElement(
                            "div",
                            {
                              style: {
                                fontSize: 10,
                                color: c.warn,
                                marginTop: 4,
                              },
                            },
                            llqaLabel("\u26A0 No permissions granted"),
                          ),
                    );
                  }),
                )
              : null,
          ),
        ),
      section === "notifications" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            SettingCard,
            {
              title: "Notification Channels",
              icon: AlertTriangle,
              color: c.cyan,
            },
            React.createElement(
              SettingRow,
              { off: "emailEnabled",
                label: "Email Notifications",
                desc: "Send important alerts via email",
              },
              React.createElement(Toggle, {
                value: settings.emailEnabled,
                onChange: (v) => update("emailEnabled", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "smsEnabled",
                label: "SMS Notifications",
                desc: "Text message alerts (requires Twilio)",
              },
              React.createElement(Toggle, {
                value: settings.smsEnabled,
                onChange: (v) => update("smsEnabled", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "pushEnabled",
                label: "Desktop Notices",
                desc: "Notices that need somebody also show on the desktop while the CRM is behind other windows",
              },
              React.createElement(
                "div",
                { style: { display: "flex", gap: 10, alignItems: "center" } },
                settings.pushEnabled !== false ? React.createElement(LLQADeskRow, null) : null, // v95: each computer allows it once
                React.createElement(Toggle, {
                  label: "Desktop Notices",
                  value: settings.pushEnabled !== false,
                  onChange: (v) => update("pushEnabled", v),
                }),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "whatsappEnabled",
                label: "WhatsApp Business",
                desc: "Send via WhatsApp Business API",
              },
              React.createElement(Toggle, {
                value: settings.whatsappEnabled,
                onChange: (v) => update("whatsappEnabled", v),
              }),
            ),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Notification Triggers",
              icon: Check,
              color: c.success,
            },
            React.createElement(
              SettingRow,
              { off: "notifyFeeOverdue",
                label: "Fee Overdue Alert",
                desc: "When a student's fee becomes overdue (grace period: Fees & Pricing)",
              },
              React.createElement(Toggle, {
                value: settings.notifyFeeOverdue,
                onChange: (v) => update("notifyFeeOverdue", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "notifyAttendance",
                label: "Attendance Alert",
                desc: "10 minutes after a shift starts: who hasn't signed in. You hear it, and each team lead for their own teachers",
              },
              React.createElement(Toggle, {
                value: settings.notifyAttendance,
                onChange: (v) => update("notifyAttendance", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "notifyNewEnroll",
                label: "New Enrollment",
                desc: "When somebody else adds a student, the admins hear of it",
              },
              React.createElement(Toggle, {
                value: settings.notifyNewEnroll,
                onChange: (v) => update("notifyNewEnroll", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "notifyTeacherLate",
                label: "Teacher Late Arrival",
                desc: "Who came late and by how much: you, and the teacher's team lead",
              },
              React.createElement(Toggle, {
                value: settings.notifyTeacherLate,
                onChange: (v) => update("notifyTeacherLate", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "notifyDailyReport",
                label: "Daily Report",
                desc: "Each morning: yesterday in one look. Print it, copy it or send it on WhatsApp",
              },
              React.createElement(Toggle, {
                value: settings.notifyDailyReport,
                onChange: (v) => update("notifyDailyReport", v),
              }),
            ),
          ),
          React.createElement(LLQASetTemplates, { settings, update }),
        ),
      section === "payments" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(LLQAFamPaySettings, { settings, update }), // v80: what families see under "Paying the fee"
          React.createElement(LLQASetGateways, { settings, update }),
          null,
          React.createElement(LLQAFxCard, { settings, update }), // v71: your real rates (this card showed fixed sample rates "updated today")
        ),
      section === "finance" && React.createElement(LLQAFinSettings, null), // v77
      section === "pricing" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(LLQASetPrices, { settings, update }),
          React.createElement(
            SettingCard,
            {
              title: "Discounts & Family Plans",
              icon: Award,
              color: c.purple,
            },
            React.createElement(
              SettingRow,
              { off: "familyDiscount2",
                label: "Family Discount (2 siblings)",
                desc: "Offered with one press on the fee when a second child is added",
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 6,
                    alignItems: "center",
                  },
                },
                React.createElement(Toggle, {
                  value:
                    settings.familyDiscount2 !== undefined
                      ? settings.familyDiscount2
                      : true,
                  onChange: (v) => update("familyDiscount2", v),
                }),
                React.createElement(LLQANum, { type: "number", min: 0, max: 90, "aria-label": "Family discount, percent (2 children)", value: settings.familyDiscount2Pct !== undefined ? settings.familyDiscount2Pct : 10, onChange: (e) => update("familyDiscount2Pct", Math.max(0, Math.min(90, parseInt(e.target.value) || 0))), style: { width: 56, padding: "6px 8px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 5, color: c.text, fontSize: 12, textAlign: "center" } }), // v95
                React.createElement("span", { style: { color: c.textSec, fontSize: 12 } }, "%"),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "familyDiscount3",
                label: "Family Discount (3+ siblings)",
                desc: "Offered from the third child on",
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 6,
                    alignItems: "center",
                  },
                },
                React.createElement(Toggle, {
                  value:
                    settings.familyDiscount3 !== undefined
                      ? settings.familyDiscount3
                      : true,
                  onChange: (v) => update("familyDiscount3", v),
                }),
                React.createElement(LLQANum, { type: "number", min: 0, max: 90, "aria-label": "Family discount, percent (3 or more)", value: settings.familyDiscount3Pct !== undefined ? settings.familyDiscount3Pct : 15, onChange: (e) => update("familyDiscount3Pct", Math.max(0, Math.min(90, parseInt(e.target.value) || 0))), style: { width: 56, padding: "6px 8px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 5, color: c.text, fontSize: 12, textAlign: "center" } }), // v95
                React.createElement("span", { style: { color: c.textSec, fontSize: 12 } }, "%"),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "annualDiscount",
                label: "Annual Payment Discount",
                desc: "Record Payment offers a whole year for the price of 11 months; the 12th month is free",
              },
              React.createElement(Toggle, {
                value:
                  settings.annualDiscount !== undefined
                    ? settings.annualDiscount
                    : true,
                onChange: (v) => update("annualDiscount", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "referralBonus",
                label: "Referral Bonus",
                desc: "Credit 1 month free for each successful referral",
              },
              React.createElement(Toggle, {
                value:
                  settings.referralBonus !== undefined
                    ? settings.referralBonus
                    : true,
                onChange: (v) => update("referralBonus", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "scholarshipFund",
                label: "Scholarship Fund",
                desc: "Subsidized fees for financially disadvantaged",
              },
              React.createElement(Toggle, {
                value:
                  settings.scholarshipFund !== undefined
                    ? settings.scholarshipFund
                    : true,
                onChange: (v) => update("scholarshipFund", v),
              }),
            ),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Late Fee Policy",
              icon: AlertTriangle,
              color: c.danger,
            },
            React.createElement(
              SettingRow,
              { off: "gracePeriod",
                label: "Grace Period (days)",
                desc: "Days after the due day until a fee is overdue",
              },
              React.createElement(LLQANum, {
                type: "number",
                value:
                  settings.gracePeriod !== undefined ? settings.gracePeriod : 5,
                onChange: (e) =>
                  update("gracePeriod", parseInt(e.target.value) || 0),
                style: {
                  width: 70,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "lateFeeAmount",
                label: "Late Fee Amount",
                desc: "Additional charge per week late",
              },
              React.createElement(LLQANum, {
                type: "number",
                value:
                  settings.lateFeeAmount !== undefined
                    ? settings.lateFeeAmount
                    : 5,
                onChange: (e) =>
                  update("lateFeeAmount", parseInt(e.target.value) || 0),
                style: {
                  width: 70,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "autoSuspendMonths",
                label: "Auto-suspend after",
                desc: "Months unpaid before class suspension",
              },
              React.createElement(LLQANum, {
                type: "number",
                value:
                  settings.autoSuspendMonths !== undefined
                    ? settings.autoSuspendMonths
                    : 2,
                onChange: (e) =>
                  update("autoSuspendMonths", parseInt(e.target.value) || 0),
                style: {
                  width: 70,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
          ),
        ),
      section === "hr" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            SettingCard,
            {
              title: "Working Days & Hours",
              icon: Clock,
              color: c.warn,
            },
            React.createElement(
              SettingRow,
              {
                label: "Working on Saturday",
                desc: "Off: signing in on a Saturday is never fined", // v72
              },
              React.createElement(Toggle, {
                value: settings.workingSat !== false, // v72
                onChange: (v) => setAppSettings((prev) => ({ ...(prev || {}), ...llqaWorkKeep(prev, "workingSat", v) })), // v100: the days before keep what they were
              }),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Working on Sunday",
                desc: "Off: signing in on a Sunday is never fined", // v72
              },
              React.createElement(Toggle, {
                value: settings.workingSun !== false, // v72
                onChange: (v) => setAppSettings((prev) => ({ ...(prev || {}), ...llqaWorkKeep(prev, "workingSun", v) })), // v100
              }),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Late Threshold",
                desc: "Free minutes after the start before a late fine (0 = every minute counts)", // v72
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 5,
                    alignItems: "center",
                  },
                },
                React.createElement(LLQANum, {
                  type: "number",
                  value: llqaFineRules(settings).grace, // v72: the free minutes the fines use
                  onChange: (e) => update("fineGraceMin", e.target.value),
                  style: {
                    width: 60,
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                    textAlign: "center",
                  },
                }),
                React.createElement(
                  "span",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                    },
                  },
                  "min",
                ),
              ),
            ),
          ),
          React.createElement(LLQAOfficeCard, { settings, update, teachers, setTeachers }), // v72: office times and fines that are really used
          React.createElement(
            SettingCard,
            {
              title: "Leave Allocation (Per Year)",
              icon: Coffee,
              color: c.accent,
            },
            React.createElement(
              SettingRow,
              {
                label: "Annual Leave",
                desc: "Paid annual leave days",
              },
              React.createElement(LLQANum, {
                type: "number",
                value: settings.annualLeave != null && settings.annualLeave !== "" ? settings.annualLeave : 14, // v78: the days the balances use
                onChange: (e) => update("annualLeave", e.target.value),
                style: {
                  width: 60,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Sick Leave",
                desc: "Paid sick leave days",
              },
              React.createElement(LLQANum, {
                type: "number",
                value: settings.sickLeave != null && settings.sickLeave !== "" ? settings.sickLeave : 10, // v78
                onChange: (e) => update("sickLeave", e.target.value),
                style: {
                  width: 60,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "ramadanAdjust",
                label: "Ramadan Adjustment",
                desc: "Reduced hours during Ramadan",
              },
              React.createElement(Toggle, {
                value:
                  settings.ramadanAdjust !== undefined
                    ? settings.ramadanAdjust
                    : true,
                onChange: (v) => update("ramadanAdjust", v),
              }),
            ),
          ),
          React.createElement(LLQAHrSettings, { settings, update }), // v78: per-class pay, bonuses, probation, lateness warnings
          React.createElement(LLQASignInSettings, {}), // v81
        React.createElement(LLQATrainSettings, { settings, update }), // v80: pass mark, onboarding, required training
        ),
      section === "security" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            SettingCard,
            {
              title: "Login Audit Log",
              icon: Shield,
              color: c.danger,
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                  flexWrap: "wrap",
                  gap: 8,
                },
              },
              React.createElement(
                "p",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 11,
                    margin: 0,
                  },
                },
                "Every sign-in: who, when, the device and browser, PIN or password. A wrong PIN or password isn't listed \xB7 ",
                logOn ? auditShown.length + " of " + auditLog.length + " entries " : auditLog.length + " entries (live)",
                logOn ? llqaMini("✕ Clear the filter", () => setLogF({ from: "", to: "", who: "Everyone" }), { key: "cf" }) : null, // v93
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
                      setModal({
                        type: "auditFilter",
                      });
                      setForm({
                        fromDate: logF.from,
                        toDate: logF.to,
                        who: logF.who,
                      });
                    },
                    style: {
                      background: c.bgDeep,
                      border: "1px solid " + c.border,
                      borderRadius: 5,
                      cursor: "pointer",
                      padding: "5px 10px",
                      color: c.textSec,
                      fontSize: 10,
                    },
                  },
                  "Filter",
                ),
                React.createElement(
                  "button",
                  {
                    onClick: () => {
                      const headers = ["Time (Pakistan)", "User", "Role", "Signed in with", "Device", "Browser"];
                      const rows = auditShown.map((a) => [llqaCopyWhen(a.time), a.user || "", llqaLogWho(a.role), a.method || "", a.device || "", a.browser || ""]); // v93: what the filter shows, what is known
                      exportToCsv(
                        "LLQA-Audit-Log-" + todayPK() + ".csv",
                        headers,
                        rows,
                      );
                    },
                    style: {
                      background: c.accentBg,
                      border: "1px solid " + llqaAlpha(c.accent, "44"),
                      borderRadius: 5,
                      cursor: "pointer",
                      padding: "5px 10px",
                      color: c.accent,
                      fontSize: 10,
                      fontWeight: 600,
                    },
                  },
                  "Export CSV",
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 500,
                  overflowY: "auto",
                },
              },
              auditShown.length ? null : React.createElement("div", { key: "none", style: { color: c.textMuted, fontSize: 12, padding: 10 } }, "No sign-ins in this filter."),
              auditShown.slice(0, logN).map((l, i) => React.createElement(LLQALogRow, { key: l._id || l.id || i, l })),
              auditShown.length > logN ? React.createElement("div", { key: "more" }, llqaMini("Show " + Math.min(100, auditShown.length - logN) + " more of " + auditShown.length, () => setLogN(logN + 100), { key: "b", big: true })) : null, // v100
            ),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Devices used to sign in",
              icon: Shield,
              color: c.cyan,
            },
            React.createElement(
              "p",
              {
                style: {
                  color: c.textSec,
                  fontSize: 11,
                  margin: "0 0 10px",
                },
              },
              "The devices and browsers people signed in from, most recent first",
            ),
            // v91: the devices each person really signed in from (this list is the sign-in record above)
            (() => {
              const seen = new Map();
              auditLog.forEach((l) => {
                const k = (l.user || "?") + "|" + (l.device || "?") + "|" + (l.browser || "?");
                if (!seen.has(k)) seen.set(k, l);
              });
              const list = [...seen.values()].slice(0, 15);
              return list.length
                ? list.map((l, i) =>
                    React.createElement(
                      "div",
                      { key: i, style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: "1px solid " + c.border, fontSize: 11 } },
                      React.createElement("span", { style: { color: c.text, fontWeight: 600 } }, l.user || "?"),
                      React.createElement("span", { style: { color: c.textSec } }, (l.device || "Unknown device") + " · " + (l.browser || "Unknown browser")),
                      React.createElement("span", { style: { color: c.textMuted, whiteSpace: "nowrap" } }, l.time ? new Date(l.time).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " PKT" : ""),
                    ),
                  )
                : React.createElement("p", { style: { color: c.textMuted, fontSize: 11, margin: 0 } }, "No sign-ins recorded yet.");
            })(),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Authentication",
              icon: Shield,
              color: c.danger,
            },
            // v94: real now, and each admin's own (these two were a switch and a number that changed nothing)
            React.createElement(
              SettingRow,
              { label: "Two-step sign-in", desc: "A 6-digit code from the email after the password. Each admin switches it on for their own account." },
              llqaIsAdmin() ? llqaMini("Open My Account", () => setSection("account"), { key: "two", tone: "accent" }) : null,
            ),
            React.createElement(
              SettingRow,
              { label: "Signing out by itself", desc: "After a while without use. Each admin chooses the time in My Account." },
              llqaIsAdmin() ? llqaMini("Open My Account", () => setSection("account"), { key: "idle", tone: "accent" }) : null,
            ),
            React.createElement(
              SettingRow,
              {
                label: "Minimum Password Length",
                desc: "Asked for when someone changes their password (never fewer than 8)", // v93: it was enforced, this said it was not
              },
              React.createElement(LLQANum, {
                type: "number",
                value: settings.passwordMinLength,
                onChange: (e) => update("passwordMinLength", e.target.value),
                style: {
                  width: 60,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Require Special Characters",
                desc: "A new password needs a sign such as ! or #", // v93
              },
              React.createElement(Toggle, {
                value: settings.passwordRequireSpecial,
                onChange: (v) => update("passwordRequireSpecial", v),
              }),
            ),
            React.createElement(
              SettingRow,
              {
                label: "IP Whitelist",
                desc: "Only allow logins from specific IPs — saved here, not enforced by the CRM yet",
              },
              React.createElement(Toggle, {
                value: settings.ipWhitelist,
                onChange: (v) => update("ipWhitelist", v),
              }),
            ),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Data Protection",
              icon: Shield,
              color: c.success,
            },
            // v93: these two were switches that changed nothing ("Enabled" next to a switch that was off)
            React.createElement(SettingRow, { label: "Sign-in log", desc: "Every sign-in is kept in the log above. Changes to records are not logged one by one." }, React.createElement(Badge, { text: "Always on", color: "success" })),
            React.createElement(SettingRow, { label: "Data Encryption", desc: "Google encrypts everything stored in the database and on its way to it" }, React.createElement(Badge, { text: "Always on", color: "success" })),
            React.createElement(
              SettingRow,
              {
                label: "GDPR Compliance",
                desc: "Cookie consent, data deletion requests — saved here, not enforced by the CRM yet",
              },
              React.createElement(Toggle, {
                value: settings.gdprCompliant,
                onChange: (v) => update("gdprCompliant", v),
              }),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Auto Security Audit",
                desc: "Weekly vulnerability scan — saved here, not enforced by the CRM yet",
              },
              React.createElement(Toggle, {
                value:
                  settings.autoSecurityAudit !== undefined
                    ? settings.autoSecurityAudit
                    : true,
                onChange: (v) => update("autoSecurityAudit", v),
              }),
            ),
          ),
          // v91: checks made from the real records (the old score and its ticks were fixed text)
          (() => {
            const acc = ((LLQAApp.ctx && LLQAApp.ctx.accounts) || []).filter((a) => a && a.key && a.role !== "mailer" && !a.spare); // v94: not the mail service's own, nor (v94.2) the owner's emergency sign-in
            const on = acc.filter((a) => a.active !== false);
            const temp = on.filter((a) => a.mustChange === true);
            const admins = on.filter((a) => a.role === "superadmin");
            const https = typeof location !== "undefined" && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
            const rows = [
              ["Secure connection (HTTPS)", https ? "Yes" : "No", https ? c.success : c.danger],
              ["Personal sign-ins", on.length + " in use", on.length ? c.success : c.warn],
              ["Temporary passwords not changed yet", String(temp.length), temp.length ? c.warn : c.success],
              ["Admin sign-ins", String(admins.length), admins.length > 3 ? c.warn : c.success],
              ["Admins with two-step sign-in", admins.filter((a) => a.two).length + " of " + admins.length, admins.length && admins.every((a) => a.two) ? c.success : c.warn], // v94
              ["IP allow-list", "Not available yet", c.textMuted],
            ];
            return React.createElement(
              SettingCard,
              { title: "Security check", icon: TrendingUp, color: c.success },
              React.createElement(
                "div",
                { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 8 } },
                rows.map(([l, v, col]) =>
                  React.createElement(
                    "div",
                    { key: l, style: { background: c.bgDeep, borderRadius: 6, padding: "8px 10px", display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 } },
                    React.createElement("span", { style: { color: c.textSec } }, l),
                    React.createElement("span", { style: { color: col, fontWeight: 700, whiteSpace: "nowrap" } }, v),
                  ),
                ),
              ),
            );
          })(),
        ),
      section === "appearance" &&
        React.createElement(
          React.Fragment,
          null,
          // v69: mode, curated accent palette, background, sidebar, color intensity, live preview
          React.createElement(LLQAAppearance, { settings, update, setTheme }),
          React.createElement(
            SettingCard,
            {
              title: "Localization",
              icon: Globe,
              color: c.cyan,
            },
            React.createElement(
              SettingRow,
              { off: "language",
                label: "Language",
                desc: "Interface language",
              },
              React.createElement(
                NativeSelectWrapper,
                {
                  value: settings.language || DEFAULT_SETTINGS.language, // v68
                  onChange: (e) => update("language", e.target.value),
                  style: {
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                  },
                },
                React.createElement("option", null, "English"),
                React.createElement(
                  "option",
                  null,
                  "\u0627\u0631\u062F\u0648 (Urdu)",
                ),
                React.createElement(
                  "option",
                  null,
                  "\u0627\u0644\u0639\u0631\u0628\u064A\u0629 (Arabic)",
                ),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "dateFormat",
                label: "Date Format",
              },
              React.createElement(
                NativeSelectWrapper,
                {
                  value: settings.dateFormat || DEFAULT_SETTINGS.dateFormat, // v68
                  onChange: (e) => update("dateFormat", e.target.value),
                  style: {
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                  },
                },
                React.createElement("option", null, "DD/MM/YYYY"),
                React.createElement("option", null, "MM/DD/YYYY"),
                React.createElement("option", null, "YYYY-MM-DD"),
              ),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Default Currency",
              },
              React.createElement(
                NativeSelectWrapper,
                {
                  value: settings.currency || DEFAULT_SETTINGS.currency, // v68
                  onChange: (e) => update("currency", e.target.value),
                  style: {
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                  },
                },
                React.createElement("option", null, "USD"),
                React.createElement("option", null, "PKR"),
                React.createElement("option", null, "CAD"),
                React.createElement("option", null, "GBP"),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "weekStart",
                label: "Week Starts On",
              },
              React.createElement(
                NativeSelectWrapper,
                {
                  value: settings.weekStart || DEFAULT_SETTINGS.weekStart, // v68
                  onChange: (e) => update("weekStart", e.target.value),
                  style: {
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                  },
                },
                React.createElement("option", null, "Monday"),
                React.createElement("option", null, "Sunday"),
                React.createElement("option", null, "Saturday"),
              ),
            ),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Display Density",
              icon: Settings,
            },
            React.createElement(
              SettingRow,
              {
                label: "Interface Density",
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 6,
                  },
                },
                ["Compact", "Normal", "Comfortable"].map((d) =>
                  React.createElement(
                    "button",
                    {
                      key: d,
                      onClick: () => update("density", d),
                      style: {
                        background:
                          (settings.density || "Normal") === d
                            ? c.accentBg
                            : c.bgDeep,
                        border:
                          "1px solid " +
                          ((settings.density || "Normal") === d
                            ? c.accent
                            : c.border),
                        borderRadius: 5,
                        cursor: "pointer",
                        padding: "5px 12px",
                        color:
                          (settings.density || "Normal") === d
                            ? c.accent
                            : c.textSec,
                        fontSize: 11,
                        fontWeight: 600,
                      },
                    },
                    d,
                  ),
                ),
              ),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Font Size",
              },
              React.createElement(
                NativeSelectWrapper,
                {
                  value: settings.fontSize || "Medium",
                  onChange: (e) => update("fontSize", e.target.value),
                  style: {
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                  },
                },
                React.createElement("option", { value: "Small" }, "Small"),
                React.createElement("option", { value: "Medium" }, "Medium (Default)"),
                React.createElement("option", { value: "Large" }, "Large"),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "showTooltips",
                label: "Show Tooltips",
                desc: "Display helpful hints on hover",
              },
              React.createElement(Toggle, {
                value:
                  settings.showTooltips !== undefined
                    ? settings.showTooltips
                    : true,
                onChange: (v) => update("showTooltips", v),
              }),
            ),
          ),
        ),
      section === "integrations" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(LLQASetServices, { settings, update }),
          React.createElement(LLQASetNoKeys, { settings, update }),
        ),
      section === "backup" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(LLQABackupAuto, { settings, update }),
          React.createElement(LLQABackupManual, { settings, update }),
          React.createElement(LLQABackupFiles, { settings, update }),
        ),
      section === "system" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            SettingCard,
            {
              title: "Academic Year",
              icon: Calendar,
            },
            React.createElement(
              SettingRow,
              { off: "academicYearStart",
                label: "Academic Year Start",
              },
              React.createElement("input", {
                type: "date",
                value: settings.academicYearStart || "2025-09-01",
                onChange: (e) => update("academicYearStart", e.target.value),
                style: {
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                },
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "academicYearEnd",
                label: "Academic Year End",
              },
              React.createElement("input", {
                type: "date",
                value: settings.academicYearEnd || "2026-06-30",
                onChange: (e) => update("academicYearEnd", e.target.value),
                style: {
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                },
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "fyStart",
                label: "Financial Year Start",
              },
              React.createElement(
                NativeSelectWrapper,
                {
                  value: settings.fyStart || "July (Pakistan)", // v68: the choice is kept (it was never saved)
                  onChange: (e) => update("fyStart", e.target.value),
                  style: {
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                  },
                },
                React.createElement("option", null, "July (Pakistan)"),
                React.createElement("option", null, "April"),
                React.createElement("option", null, "January"),
              ),
            ),
          ),
          React.createElement(
            SettingCard,
            {
              title: "Holidays & Closures",
              icon: Coffee,
              color: c.warn,
            },
            React.createElement(
              "p",
              {
                style: {
                  color: c.textSec,
                  fontSize: 11,
                  margin: "0 0 10px",
                },
              },
              "The academy's calendar: on a holiday classes are off, nobody is marked absent, and a class taken counts as extra. Change or delete any entry.",
            ),
            React.createElement(LLQAHolidayList, null), // v76: the real calendar (a fixed list nobody could change was shown here)
          ),
          React.createElement(
            SettingCard,
            {
              title: "Operational Settings",
              icon: Settings,
            },
            React.createElement(
              SettingRow,
              { off: "classDuration",
                label: "Class Duration (default)",
                desc: "Standard class length",
              },
              React.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    gap: 5,
                    alignItems: "center",
                  },
                },
                React.createElement(LLQANum, {
                  type: "number",
                  value:
                    settings.classDuration !== undefined
                      ? settings.classDuration
                      : 30,
                  onChange: (e) =>
                    update("classDuration", parseInt(e.target.value) || 0),
                  style: {
                    width: 60,
                    padding: "6px 10px",
                    background: c.bgInput,
                    border: "1px solid " + c.border,
                    borderRadius: 5,
                    color: c.text,
                    fontSize: 12,
                    textAlign: "center",
                  },
                }),
                React.createElement(
                  "span",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 10,
                    },
                  },
                  "min",
                ),
              ),
            ),
            React.createElement(
              SettingRow,
              { off: "maxStudentsPerTeacher",
                label: "Max Students per Teacher",
                desc: "A teacher at this number comes last in the matching, and the form says so. 0 = no limit",
              },
              React.createElement(LLQANum, {
                type: "number",
                value:
                  settings.maxStudentsPerTeacher !== undefined
                    ? settings.maxStudentsPerTeacher
                    : 16,
                onChange: (e) =>
                  update(
                    "maxStudentsPerTeacher",
                    parseInt(e.target.value) || 0,
                  ),
                style: {
                  width: 70,
                  padding: "6px 10px",
                  background: c.bgInput,
                  border: "1px solid " + c.border,
                  borderRadius: 5,
                  color: c.text,
                  fontSize: 12,
                  textAlign: "center",
                },
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "trialClass",
                label: "Trial Class Enabled",
                desc: "Offer free trial to new students",
              },
              React.createElement(Toggle, {
                value:
                  settings.trialClass !== undefined
                    ? settings.trialClass
                    : true,
                onChange: (v) => update("trialClass", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "cameraOnPolicy",
                label: "Camera-on Policy",
                desc: "Require students to have cameras on",
              },
              React.createElement(Toggle, {
                value:
                  settings.cameraOnPolicy !== undefined
                    ? settings.cameraOnPolicy
                    : false,
                onChange: (v) => update("cameraOnPolicy", v),
              }),
            ),
          ),
        ),
      section === "advanced" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            SettingCard,
            {
              title: "AI & Automation",
              icon: Package,
              color: c.purple,
            },
            React.createElement(
              SettingRow,
              { off: "aiEnabled",
                label: "AI Features",
                desc: "Enable smart insights and recommendations",
              },
              React.createElement(Toggle, {
                value: settings.aiEnabled,
                onChange: (v) => update("aiEnabled", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "aiReminders",
                label: "Smart Auto-Reminders",
                desc: "AI schedules optimal reminder timing",
              },
              React.createElement(Toggle, {
                value: settings.aiReminders,
                onChange: (v) => update("aiReminders", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "aiInsights",
                label: "Predictive Insights",
                desc: "Forecast churn, revenue trends, teacher performance",
              },
              React.createElement(Toggle, {
                value: settings.aiInsights,
                onChange: (v) => update("aiInsights", v),
              }),
            ),
            React.createElement(
              SettingRow,
              { off: "automationRules",
                label: "Automation Rules Engine",
                desc: "Create if-this-then-that workflows",
              },
              React.createElement(Toggle, {
                value: settings.automationRules,
                onChange: (v) => update("automationRules", v),
              }),
            ),
          ),
          React.createElement(LLQASetAutomations, { settings, update }),
          React.createElement(LLQASetNoApi, { settings, update }),
          React.createElement(LLQASetHealth, { settings, update }),
          React.createElement(
            SettingCard,
            {
              title: "Danger Zone",
              icon: AlertTriangle,
              color: c.danger,
            },
            React.createElement(
              SettingRow,
              {
                label: "Reset All Settings",
                desc: "Fines, bonuses, working days, switches and look back to the defaults. The academy's details, payment details, exchange rates and course fees stay.",
              },
              React.createElement(
                "button",
                {
                  onClick: () => {
                    llqaResetSettings(setAppSettings, notice); // v93: a copy first; the academy's own details stay (it wrote example numbers over them)
                  },
                  style: {
                    background: c.dangerBg,
                    border: "1px solid " + llqaAlpha(c.danger, "44"),
                    borderRadius: 5,
                    cursor: "pointer",
                    padding: "6px 14px",
                    color: c.danger,
                    fontSize: 11,
                    fontWeight: 600,
                  },
                },
                "Reset",
              ),
            ),
            React.createElement(
              SettingRow,
              {
                label: "Clear Cache",
                desc: "This computer's copy of the lists (the cloud keeps everything)",
              },
              React.createElement(
                "button",
                {
                  onClick: () => {
                    llqaClearLocal(); // v93: it said "cleared" and did nothing
                  },
                  style: {
                    background: c.warnBg,
                    border: "1px solid " + llqaAlpha(c.warn, "44"),
                    borderRadius: 5,
                    cursor: "pointer",
                    padding: "6px 14px",
                    color: c.warn,
                    fontSize: 11,
                    fontWeight: 600,
                  },
                },
                "Clear",
              ),
            ),
          ),
        ),
    ),
    modal &&
      modal.type === "addTeamLead" &&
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
              width: 460,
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
              "Add Team Lead",
            ),
            React.createElement(
              "button",
              {
                title: "Close",
                onClick: () => {
                  setForm({});
                  setModal(null);
                },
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
            label: "Name *",
            value: form.name || "",
            onChange: (v) =>
              setForm({
                ...form,
                name: v,
              }),
            placeholder: "e.g. Ahmed Khan",
          }),
          React.createElement(Inp, {
            label: "Email",
            value: form.email || "",
            onChange: (v) =>
              setForm({
                ...form,
                email: v,
              }),
            placeholder: "name@llqa.net",
          }),
          React.createElement(Inp, {
            label: "Phone",
            value: form.phone || "",
            onChange: (v) =>
              setForm({
                ...form,
                phone: v,
              }),
            placeholder: "+92 312 0000000",
          }),
          React.createElement(Inp, {
            label: "Group / Oversees",
            value: form.group || "Male IBA",
            onChange: (v) =>
              setForm({
                ...form,
                group: v,
              }),
            options: [
              "Male IBA",
              "Male WFH",
              "Female IBA",
              "Female WFH",
              "WFH Subjects",
              "Accounts",
              "Other",
            ],
          }),
          React.createElement(
            "div",
            {
              style: {
                background: c.accentBg,
                borderRadius: 8,
                padding: "8px 12px",
                marginBottom: 10,
                color: c.accent,
                fontSize: 10,
              },
            },
            llqaLabel("ℹ This team lead will appear in all dropdowns immediately — Add Teacher, Class Shifting, Smart Finder filters."),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              },
            },
            React.createElement(
              Btn,
              {
                variant: "outline",
                onClick: () => {
                  setForm({});
                  setModal(null);
                },
              },
              "Cancel",
            ),
            React.createElement(
              Btn,
              {
                onClick: () => {
                  const trimmed = llqaClean(form.name);
                  const bad = llqaLeadNameBad(trimmed, teamLeads) || llqaReachBad(form); // v93: spaces and capitals too, and names that give one sign-in
                  if (bad) {
                    llqaSay(bad);
                    return;
                  }
                  const newId = llqaNewNum(); // v93
                  setTeamLeads((prev) => [
                    ...(prev || []),
                    {
                      id: newId,
                      name: trimmed,
                      email: form.email || "",
                      phone: form.phone || "",
                      group: form.group || "Male IBA", // v100: the group the box shows (it was saved as "Other" when the box was not touched)
                      createdAt: todayPK(),
                    },
                  ]);
                  setForm({});
                  setModal(null);
                },
                icon: UserPlus,
              },
              "Add Team Lead",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "editTeamLead" &&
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
              width: 460,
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
              "Edit Team Lead",
            ),
            React.createElement(
              "button",
              {
                title: "Close",
                onClick: () => {
                  setForm({});
                  setModal(null);
                },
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
            label: "Name *",
            value: form.name || "",
            onChange: (v) =>
              setForm({
                ...form,
                name: v,
              }),
          }),
          React.createElement(Inp, {
            label: "Email",
            value: form.email || "",
            onChange: (v) =>
              setForm({
                ...form,
                email: v,
              }),
          }),
          React.createElement(Inp, {
            label: "Phone",
            value: form.phone || "",
            onChange: (v) =>
              setForm({
                ...form,
                phone: v,
              }),
          }),
          React.createElement(Inp, {
            label: "Group / Oversees",
            value: form.group || "Other",
            onChange: (v) =>
              setForm({
                ...form,
                group: v,
              }),
            options: [
              "Male IBA",
              "Male WFH",
              "Female IBA",
              "Female WFH",
              "WFH Subjects",
              "Accounts",
              "Other",
            ],
          }),
          React.createElement(
            "div",
            {
              style: {
                background: c.warnBg,
                borderRadius: 8,
                padding: "8px 12px",
                marginBottom: 10,
                color: c.warn,
                fontSize: 10,
                lineHeight: 1.5,
              },
            },
            llqaLabel("ℹ A new name goes to their teachers, class moves and sign-in by itself (the password stays the same)."), // v93: they do follow
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              },
            },
            React.createElement(
              Btn,
              {
                variant: "outline",
                onClick: () => {
                  setForm({});
                  setModal(null);
                },
              },
              "Cancel",
            ),
            React.createElement(
              Btn,
              {
                onClick: () => {
                  const was = (teamLeads || []).find((t) => t.id === form.id);
                  const bad = (was && llqaClean(form.name) && llqaNameKey(was.name) === llqaNameKey(form.name) ? "" : llqaLeadNameBad(form.name, teamLeads, form.id)) || llqaReachBad(form, was); // v93: two leads with one name share teachers
                  if (bad) {
                    llqaSay(bad);
                    return;
                  }
                  (() => {
                    const oldTL = (teamLeads || []).find(
                      (t) => t.id === form.id,
                    );
                    const newName = llqaClean(form.name);
                    const oldName = oldTL ? oldTL.name : "";
                    setTeamLeads((prev) =>
                      (prev || []).map((t) =>
                        t.id === form.id
                          ? {
                              ...t,
                              name: newName,
                              email: form.email || "",
                              phone: form.phone || "",
                              group: form.group || "Other",
                            }
                          : t,
                      ),
                    );
                    if (oldName && oldName !== newName) {
                      if (setTeachers && teachers) {
                        setTeachers(
                          teachers.map((t) =>
                            t.teamLead === oldName
                              ? {
                                  ...t,
                                  teamLead: newName,
                                }
                              : t,
                          ),
                        );
                      }
                      if (setShifts && shifts) {
                        setShifts(
                          shifts.map((s) => ({
                            ...s,
                            fromLead:
                              s.fromLead === oldName ? newName : s.fromLead,
                            toLead: s.toLead === oldName ? newName : s.toLead,
                          })),
                        );
                      }
                    }
                  })();
                  setForm({});
                  setModal(null);
                },
                icon: Check,
              },
              "Save Changes",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "deleteTeamLead" &&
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
                alignItems: "center",
                gap: 10,
                marginBottom: 12,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: c.dangerBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                },
              },
              React.createElement(AlertTriangle, {
                size: 20,
                color: c.danger,
              }),
            ),
            React.createElement(
              "h3",
              {
                style: {
                  color: c.text,
                  fontSize: 15,
                  margin: 0,
                },
              },
              "Remove Team Lead?",
            ),
          ),
          React.createElement(
            "p",
            {
              style: {
                color: c.textSec,
                fontSize: 12,
                margin: "0 0 14px",
                lineHeight: 1.5,
              },
            },
            "You are about to remove ",
            React.createElement(
              "strong",
              {
                style: {
                  color: c.text,
                },
              },
              (modal.data || {}).name || "",
            ),
            " from the team leads list. This will:",
          ),
          React.createElement(
            "ul",
            {
              style: {
                color: c.textSec,
                fontSize: 11,
                margin: "0 0 14px",
                paddingLeft: 18,
                lineHeight: 1.7,
              },
            },
            React.createElement(
              "li",
              null,
              "Remove them from all Team Lead dropdowns immediately",
            ),
            React.createElement(
              "li",
              null,
              "Move their teachers to the “ALL” group (no team lead) until you choose a new one (HR → Teachers), and switch off their sign-in", // v93: what it does
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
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
                onClick: () => {
                  const tl = modal.data;
                  (() => {
                    const removedName = tl.name;
                    setTeamLeads((prev) => (prev || []).filter((t) => t.id !== tl.id));
                    if (removedName) {
                      if (setTeachers && teachers) {
                        // v93: to the "ALL" group, as the page says (they were left without any, and Edit Teacher then refused to save)
                        setTeachers((prev) => (prev || []).map((t) => (t && t.teamLead === removedName ? { ...t, teamLead: "ALL" } : t)));
                      }
                      if (setShifts && shifts) {
                        setShifts(
                          shifts.map((s) => ({
                            ...s,
                            fromLead:
                              s.fromLead === removedName ? "" : s.fromLead,
                            toLead: s.toLead === removedName ? "" : s.toLead,
                          })),
                        );
                      }
                    }
                  })();
                  setModal(null);
                },
                icon: Trash2,
              },
              "Yes, Remove",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "createRole" &&
      React.createElement(
        "div",
        {
          role: "dialog",
          "aria-modal": "true",
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1001,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,.55)",
            backdropFilter: "blur(6px)",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              border: "1px solid " + c.border,
              borderRadius: 12,
              padding: 22,
              width: 480,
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
                marginBottom: 12,
              },
            },
            React.createElement(
              "h3",
              {
                style: {
                  color: c.text,
                  fontSize: 15,
                  margin: 0,
                },
              },
              "Create Custom Role",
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
            label: "Role Name *",
            value: form.roleName || "",
            onChange: (v) =>
              setForm({
                ...form,
                roleName: v,
              }),
            placeholder: "e.g. Senior Manager",
          }),
          React.createElement(Inp, {
            label: "Description",
            value: form.roleDesc || "",
            onChange: (v) =>
              setForm({
                ...form,
                roleDesc: v,
              }),
            placeholder: "Brief description of this role",
          }),
          React.createElement(
            "div",
            {
              style: {
                color: c.textSec,
                fontSize: 10,
                marginBottom: 8,
                marginTop: 6,
              },
            },
            "Permissions (toggle access)",
          ),
          [
            "View Dashboard",
            "Manage Teachers",
            "Manage Students",
            "Manage Timetable",
            "Approve Leaves",
            "View Payroll",
            "Edit Settings",
            "Export Data",
            "Mark Late / Early Reasons", // v72
            "Edit Fines",
            "Set Office Times & Fines",
            "Mark Attendance",
            "Mark Extra Classes", // v76
            "Edit Scores & Bonuses", // v78
            "Manage Training", // v80
            "Parents Portal", // v80
            "Manage Finance", // v77
            "Fee Recovery", // v77
          ].map((perm) =>
            React.createElement(
              "div",
              {
                key: perm,
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 8px",
                  background: c.bgDeep,
                  borderRadius: 5,
                  marginBottom: 5,
                },
              },
              React.createElement("input", {
                type: "checkbox",
                checked: !!(form.permissions && form.permissions[perm]),
                onChange: (e) =>
                  setForm({
                    ...form,
                    permissions: {
                      ...(form.permissions || {}),
                      [perm]: e.target.checked,
                    },
                  }),
              }),
              React.createElement(
                "span",
                {
                  style: {
                    color: c.text,
                    fontSize: 11,
                  },
                },
                perm,
              ),
            ),
          ),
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
                onClick: () => {
                  if (!form.roleName || !String(form.roleName).trim()) {
                    llqaSay("Role name is required.", ["Role Name"]);
                    return;
                  }
                  const trimmedName = llqaClean(form.roleName);
                  const editingId = form._editingId;
                  // v93: checked when a role is edited too (two roles with one name: the sign-ins find the wrong one)
                  const twin = rolesList.find((r) => r.id !== editingId && llqaNameKey(r.name) === llqaNameKey(trimmedName));
                  if (twin) {
                    llqaSay('A role named "' + twin.name + '" already exists. Pick a different name.', ["Role Name"]);
                    return;
                  }
                  if (editingId) {
                    const old = rolesList.find((r) => r.id === editingId);
                    if (setCustomRoles)
                      setCustomRoles((prev) =>
                        (prev || []).map((r) =>
                          r.id === editingId
                            ? {
                                ...r,
                                name: trimmedName,
                                desc: form.roleDesc || "",
                                permissions: form.permissions || {},
                                updatedAt: todayPK(),
                              }
                            : r,
                        ),
                      );
                    if (old && old.name !== trimmedName) llqaRoleRenamed(old.name, trimmedName); // v93: their people keep signing in
                    notice('Role "' + trimmedName + '" updated.');
                  } else {
                    const newId = llqaNewNum(); // v93: two computers never give the same number
                    const permCount = Object.values(
                      form.permissions || {},
                    ).filter(Boolean).length;
                    if (setCustomRoles)
                      setCustomRoles((prev) => [
                        ...(prev || []),
                        {
                          id: newId,
                          name: trimmedName,
                          desc: form.roleDesc || "",
                          permissions: form.permissions || {},
                          createdAt: todayPK(),
                          updatedAt: todayPK(),
                        },
                      ]);
                    notice(
                      'Role "' +
                        trimmedName +
                        '" created with ' +
                        permCount +
                        " permission" +
                        (permCount === 1 ? "" : "s") +
                        ".",
                    );
                  }
                  setForm({});
                  setModal(null);
                },
              },
              form._editingId ? "Save Changes" : "Create Role",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "auditFilter" &&
      React.createElement(
        "div",
        {
          role: "dialog",
          "aria-modal": "true",
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 1001,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,.55)",
            backdropFilter: "blur(6px)",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              border: "1px solid " + c.border,
              borderRadius: 12,
              padding: 22,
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
                marginBottom: 12,
              },
            },
            React.createElement(
              "h3",
              {
                style: {
                  color: c.text,
                  fontSize: 15,
                  margin: 0,
                },
              },
              "Filter Audit Log",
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
              label: "From Date",
              value: form.fromDate || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  fromDate: v,
                }),
              type: "date",
            }),
            React.createElement(Inp, {
              label: "To Date",
              value: form.toDate || "",
              onChange: (v) =>
                setForm({
                  ...form,
                  toDate: v,
                }),
              type: "date",
            }),
          ),
          React.createElement(Inp, {
            label: "Who",
            value: form.who || "Everyone",
            onChange: (v) =>
              setForm({
                ...form,
                who: v,
              }),
            options: ["Everyone", ...LLQA_LOG_WHO],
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
                onClick: () => {
                  setLogF({ from: form.fromDate || "", to: form.toDate || "", who: form.who || "Everyone" }); // v93: it only said "applied"
                  setModal(null);
                },
              },
              "Apply Filter",
            ),
          ),
        ),
      ),
    modal &&
      modal.type === "adjustLogo" &&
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
            padding: 16,
            background: "rgba(0,0,0,0.7)",
          },
          onClick: (e) => {
            if (e.target === e.currentTarget) setModal(null);
          },
        },
        React.createElement(
          "div",
          {
            style: {
              background: c.bgCard,
              border: "1px solid " + c.border,
              borderRadius: 14,
              padding: 22,
              maxWidth: 640,
              width: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
            },
          },
          React.createElement(
            "h3",
            {
              style: {
                margin: "0 0 6px",
                color: c.text,
                fontSize: 18,
                fontWeight: 700,
              },
            },
            "Adjust Logo",
          ),
          React.createElement(
            "div",
            {
              style: {
                color: c.textSec,
                fontSize: 11,
                marginBottom: 16,
              },
            },
            form.tempLogoFile || "New logo",
            " — choose how it should display",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 8,
                marginBottom: 14,
              },
            },
            ["contain", "cover", "stretch"].map((fit) =>
              React.createElement(
                "button",
                {
                  key: fit,
                  onClick: () =>
                    setForm({
                      ...form,
                      logoFit: fit,
                    }),
                  style: {
                    padding: "10px 8px",
                    background: form.logoFit === fit ? c.accentBg : c.bgDeep,
                    border:
                      "2px solid " +
                      (form.logoFit === fit ? c.accent : c.border),
                    borderRadius: 8,
                    cursor: "pointer",
                    color: form.logoFit === fit ? c.accent : c.textSec,
                    fontSize: 11,
                    fontWeight: 700,
                    textAlign: "center",
                  },
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      textTransform: "capitalize",
                      marginBottom: 3,
                    },
                  },
                  fit,
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: 9,
                      opacity: 0.7,
                      fontWeight: 500,
                    },
                  },
                  fit === "contain"
                    ? "Full image, padded"
                    : fit === "cover"
                      ? "Fills, may crop"
                      : "Fills, may distort",
                ),
              ),
            ),
          ),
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
            "Background Color",
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                gap: 6,
                marginBottom: 18,
                flexWrap: "wrap",
              },
            },
            [
              ["#4a7aff", "Blue"],
              ["#10b981", "Green"],
              ["#8b5cf6", "Purple"],
              ["#ef4444", "Red"],
              ["#f59e0b", "Amber"],
              ["#06b6d4", "Cyan"],
              ["#ec4899", "Pink"],
              ["#f97316", "Orange"],
              ["#ffffff", "White"],
              ["#000000", "Black"],
              ["transparent", "None"],
            ].map(([col, nm]) =>
              React.createElement("button", {
                key: col,
                onClick: () =>
                  setForm({
                    ...form,
                    logoBg: col,
                  }),
                title: nm,
                style: {
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  cursor: "pointer",
                  background:
                    col === "transparent"
                      ? "repeating-linear-gradient(45deg," +
                        c.bgDeep +
                        "," +
                        c.bgDeep +
                        " 4px," +
                        c.border +
                        " 4px," +
                        c.border +
                        " 8px)"
                      : col,
                  border:
                    "2px solid " + (form.logoBg === col ? c.accent : c.border),
                },
              }),
            ),
            React.createElement(
              "label",
              {
                key: "customLogoBg",
                title: "Pick any custom background color",
                style: {
                  position: "relative",
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  cursor: "pointer",
                  border: "2px dashed " + c.textSec,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background:
                    "conic-gradient(from 180deg,#ef4444,#f59e0b,#10b981,#06b6d4,#3b82f6,#8b5cf6,#ec4899,#ef4444)",
                  overflow: "hidden",
                  flexShrink: 0,
                },
              },
              React.createElement("input", {
                type: "color",
                value:
                  form.logoBg && form.logoBg.startsWith("#")
                    ? form.logoBg
                    : "#4a7aff",
                onChange: (e) =>
                  setForm({
                    ...form,
                    logoBg: e.target.value,
                  }),
                style: {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  cursor: "pointer",
                  border: "none",
                },
              }),
            ),
          ),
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
            "Live Preview",
          ),
          React.createElement(
            "div",
            {
              style: {
                background: c.bgDeep,
                borderRadius: 10,
                padding: 16,
                marginBottom: 18,
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                  flexWrap: "wrap",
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
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: form.logoBg || "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      margin: "0 auto",
                    },
                  },
                  React.createElement("img", {
                    src: form.tempLogoUrl,
                    style: {
                      maxWidth: "100%",
                      maxHeight: "100%",
                      width: form.logoFit === "stretch" ? "100%" : "auto",
                      height: form.logoFit === "stretch" ? "100%" : "auto",
                      objectFit:
                        form.logoFit === "cover"
                          ? "cover"
                          : form.logoFit === "stretch"
                            ? "fill"
                            : "contain",
                    },
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 9,
                      marginTop: 5,
                    },
                  },
                  "Sidebar",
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
                      width: 64,
                      height: 64,
                      borderRadius: 12,
                      background: form.logoBg || "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      margin: "0 auto",
                    },
                  },
                  React.createElement("img", {
                    src: form.tempLogoUrl,
                    style: {
                      maxWidth: "100%",
                      maxHeight: "100%",
                      width: form.logoFit === "stretch" ? "100%" : "auto",
                      height: form.logoFit === "stretch" ? "100%" : "auto",
                      objectFit:
                        form.logoFit === "cover"
                          ? "cover"
                          : form.logoFit === "stretch"
                            ? "fill"
                            : "contain",
                    },
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 9,
                      marginTop: 5,
                    },
                  },
                  "Profile",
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
                      width: 96,
                      height: 96,
                      borderRadius: 14,
                      background: form.logoBg || "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      margin: "0 auto",
                    },
                  },
                  React.createElement("img", {
                    src: form.tempLogoUrl,
                    style: {
                      maxWidth: "100%",
                      maxHeight: "100%",
                      width: form.logoFit === "stretch" ? "100%" : "auto",
                      height: form.logoFit === "stretch" ? "100%" : "auto",
                      objectFit:
                        form.logoFit === "cover"
                          ? "cover"
                          : form.logoFit === "stretch"
                            ? "fill"
                            : "contain",
                    },
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textSec,
                      fontSize: 9,
                      marginTop: 5,
                    },
                  },
                  "Login Screen",
                ),
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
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
                onClick: () => {
                  setAppSettings((prev) => ({
                    ...(prev || {}),
                    logoDataUrl: form.tempLogoUrl,
                    logoFileName: form.tempLogoFile,
                    logoFit: form.logoFit || "contain",
                    logoBg: form.logoBg || "#4a7aff",
                  }));
                  setModal(null);
                },
              },
              "Apply Logo",
            ),
          ),
        ),
      ),
  );
};
