const PayslipModal = ({ t, onClose, selectedMonth, appSettings }) => {
  if (!t.pay) return null;

  const initials = t.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();
  const monthName = llqaLocalDay(selectedMonth + "-01").toLocaleDateString( // v70
    "en-US",
    { month: "long", year: "numeric" },
  );
  const bankMethod =
    t.pay.paymentMethod ||
    (t.bank ? String(t.bank).split(" - ")[0] : "Unspecified");

  const printPayslip = () => {
    const w = window.open("", "payslip", "width=800,height=900");
    if (!w) return;

    const logoHtml =
      llqaAcadLogoUrl()
        ? `<img src="${llqaAcadLogoUrl()}" style="max-height: 60px; max-width: 250px; object-fit: contain;" alt="Logo" />`
        : `<div class="brand">${escHTML(llqaAcademy())}</div>`; // v97: the name in Settings

    const html = `<!DOCTYPE html>
<html>
<head>
<title>Payslip - ${escHTML(t.name)}</title>
<style>
  @media print {
    @page { margin: 15mm; }
  }
  body { font-family: 'Segoe UI', Arial, sans-serif; padding: 30px; color: #111; background: #fff; line-height: 1.5; }
  .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #006838; padding-bottom: 20px; margin-bottom: 30px; }
  .brand { font-size: 32px; font-weight: 900; color: #006838; letter-spacing: -1px; }
  .meta { color: #555; font-size: 14px; margin-top: 6px; }
  .title { font-size: 30px; font-weight: 900; color: #c49a00; text-align: right; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 4px; }
  
  .emp-box { background: #fafafa; border-radius: 12px; padding: 25px 30px; margin-bottom: 40px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px 40px; border: 1px solid #ddd; box-shadow: 0 4px 15px rgba(0,0,0,0.03); }
  .emp-label { font-size: 12px; text-transform: uppercase; color: #666; font-weight: 800; letter-spacing: 1.5px; margin-bottom: 4px; }
  .emp-val { font-size: 18px; font-weight: 800; color: #000; border-bottom: 1px solid #eee; padding-bottom: 8px; }
  
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px; }
  
  .section-title { font-size: 16px; font-weight: 900; text-transform: uppercase; margin-bottom: 15px; letter-spacing: 1.5px; padding-bottom: 8px; border-bottom: 2px solid #ddd; }
  .earn-title { color: #006838; border-color: #006838; }
  .ded-title { color: #c49a00; border-color: #c49a00; }
  
  .row { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 15px; }
  .row-label { color: #333; font-weight: 600; }
  .row-val { font-weight: 800; }
  .earn-val { color: #000; }
  .ded-val { color: #000; }
  
  .total-row { display: flex; justify-content: space-between; margin-top: 15px; padding-top: 15px; border-top: 2px dashed #aaa; font-size: 18px; font-weight: 900; }
  
  .net-box { background: #111; color: #fff; border-radius: 16px; padding: 35px 40px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 40px; border-left: 12px solid #006838; box-shadow: 0 10px 25px rgba(0,0,0,0.15); }
  .net-label { font-size: 14px; text-transform: uppercase; letter-spacing: 3px; opacity: 0.9; margin-bottom: 8px; font-weight: 800; color: #c49a00; }
  .net-val { font-size: 46px; font-weight: 900; letter-spacing: -1px; }
  .status-badge { background: #006838; color: #fff; padding: 10px 24px; border-radius: 30px; font-weight: 900; text-transform: uppercase; letter-spacing: 2px; font-size: 16px; border: 2px solid rgba(255,255,255,0.2); }
  
  .footer { display: flex; justify-content: space-between; border-top: 1px solid #ddd; padding-top: 20px; font-size: 12px; color: #666; }
</style>
</head>
<body>
  <div class="header">
    <div>
      ${logoHtml}
      <div class="meta" style="font-weight: 600;">Official Employee Payslip</div>
    </div>
    <div>
      <div class="title">PAYSLIP</div>
      <div class="meta" style="text-align: right; font-weight: 800; color: #111;">${monthName}</div>
    </div>
  </div>
  
  <div class="emp-box">
    <div><div class="emp-label">Employee Name</div><div class="emp-val">${escHTML(t.name)}</div></div>
    <div><div class="emp-label">Payment Method</div><div class="emp-val">${escHTML(bankMethod)}</div></div>
    <div><div class="emp-label">Code & Shift</div><div class="emp-val">${escHTML(t.code)} &bull; ${escHTML(t.shift)} Shift</div></div>
    <div><div class="emp-label">Joined Date</div><div class="emp-val" style="border:none; padding:0;">${escHTML(t.joinDate || "N/A")}</div></div>
  </div>
  
  <div class="grid-2">
    <div>
      <div class="section-title earn-title">Earnings</div>
      ${t.pay.baseSalary > 0 || !(t.pay.classPay > 0) ? `<div class="row"><span class="row-label">Basic Salary</span><span class="row-val earn-val">Rs ${t.pay.baseSalary.toLocaleString()}</span></div>` : ""}
      ${t.pay.bonusBreakdown && t.pay.bonusBreakdown.tenure > 0 ? `<div class="row"><span class="row-label">Tenure Bonus</span><span class="row-val earn-val">+Rs ${t.pay.bonusBreakdown.tenure.toLocaleString()}</span></div>` : ""}
      ${t.pay.bonusBreakdown && t.pay.bonusBreakdown.performance > 0 ? `<div class="row"><span class="row-label">Performance Bonus</span><span class="row-val earn-val">+Rs ${t.pay.bonusBreakdown.performance.toLocaleString()}</span></div>` : ""}
      ${t.pay.bonusBreakdown && t.pay.bonusBreakdown.students > 0 ? `<div class="row"><span class="row-label">Student Count Bonus</span><span class="row-val earn-val">+Rs ${t.pay.bonusBreakdown.students.toLocaleString()}</span></div>` : ""}
      ${llqaSlipHtml(t.pay)}
      <div class="total-row"><span class="row-label" style="color:#006838;">TOTAL GROSS</span><span class="row-val earn-val">Rs ${t.pay.gross.toLocaleString()}</span></div>
    </div>
    
    <div>
      <div class="section-title ded-title">Deductions</div>
      ${t.pay.fine > 0 && t.pay.attFine == null ? `<div class="row"><span class="row-label">Attendance / QC Fines</span><span class="row-val ded-val">-Rs ${t.pay.fine.toLocaleString()}</span></div>` : ""}${t.pay.attFine > 0 ? `<div class="row"><span class="row-label">Attendance fines (${t.pay.attDays || 0} day${t.pay.attDays === 1 ? "" : "s"})</span><span class="row-val ded-val">-Rs ${t.pay.attFine.toLocaleString()}</span></div>` : ""}${t.pay.qcFine > 0 ? `<div class="row"><span class="row-label">Quality Control fines</span><span class="row-val ded-val">-Rs ${t.pay.qcFine.toLocaleString()}</span></div>` : ""}
      ${t.pay.advance > 0 ? `<div class="row"><span class="row-label">Advance Deductions</span><span class="row-val ded-val">-Rs ${t.pay.advance.toLocaleString()}</span></div>` : ""}
      ${t.pay.tax > 0 ? `<div class="row"><span class="row-label">Income Tax</span><span class="row-val ded-val">-Rs ${t.pay.tax.toLocaleString()}</span></div>` : ""}
      ${t.pay.deductions === 0 ? `<div style="font-size:13px; color:#999; font-style:italic;">No deductions this month.</div>` : ""}
      <div class="total-row"><span class="row-label" style="color:#c49a00;">TOTAL DEDUCTIONS</span><span class="row-val ded-val">-Rs ${t.pay.deductions.toLocaleString()}</span></div>
    </div>
  </div>
  
  <div class="net-box">
    <div>
      <div class="net-label">Net Salary Payable</div>
      <div class="net-val">Rs ${t.pay.net.toLocaleString()}</div>
    </div>
    <div class="status-badge">${t.pay.status}</div>
  </div>
  
  <div class="footer">
    <div>
      <div style="font-weight:800; margin-bottom: 6px; color:#111; font-size: 14px;">Approved By: ${escHTML(t.pay.approvedBy || "Pending")}</div>
      <div>Paid Date: ${escHTML(t.pay.paidDate || "—")}</div>
    </div>
    <div style="text-align: right;">
      <div style="font-weight: 900; color: #006838; font-size: 15px; margin-bottom: 6px; letter-spacing: 1px;">${escHTML(llqaAcademy())}</div>
      ${llqaAcadLines().map((x) => `<div>${escHTML(x)}</div>`).join("")}
      <div style="font-style: italic;">Computer-generated official document &bull; No signature required</div>
    </div>
  </div>
  
  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;
    w.document.write(html);
    w.document.close();
  };

  const Icon3D = ({ icon: Icon, color, bgGradient, size = 20 }) =>
    React.createElement(
      "div",
      {
        style: {
          width: size * 2.2,
          height: size * 2.2,
          borderRadius: "50%",
          background:
            bgGradient || `linear-gradient(135deg, ${llqaAlpha(color, "33")}, ${llqaAlpha(color, "11")})`,
          border: `1px solid ${llqaAlpha(color, "44")}`,
          boxShadow: `0 8px 16px ${llqaAlpha(color, "33")}, inset 0 2px 4px rgba(255,255,255,0.2), inset 0 -2px 4px rgba(0,0,0,0.1)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          overflow: "hidden",
        },
      },
      React.createElement("div", {
        style: {
          position: "absolute",
          inset: 0,
          background: `linear-gradient(180deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0) 50%)`,
          borderRadius: "50%",
        },
      }),
      React.createElement(Icon, {
        size: size,
        color: color,
        style: { filter: `drop-shadow(0 2px 4px rgba(0,0,0,0.3))` },
      }),
    );

  const SectionTitle = ({ title, icon: Icon, color }) =>
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 20,
        },
      },
      React.createElement(Icon3D, { icon: Icon, color: color, size: 16 }),
      React.createElement(
        "h4",
        {
          style: {
            margin: 0,
            color: c.text,
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: 1.2,
            textTransform: "uppercase",
          },
        },
        title,
      ),
    );

  const Row = ({
    label,
    value,
    color = c.text,
    highlight = false,
    isBold = false,
  }) =>
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 14,
          alignItems: "center",
        },
      },
      React.createElement(
        "span",
        { style: { color: c.textSec, fontSize: 13, fontWeight: 500 } },
        label,
      ),
      React.createElement(
        "span",
        {
          style: {
            color: color,
            fontSize: 14,
            fontWeight: isBold || highlight ? 700 : 600,
            background: highlight ? `${llqaAlpha(color, "15")}` : "transparent",
            padding: highlight ? "6px 12px" : 0,
            borderRadius: highlight ? 8 : 0,
            border: highlight ? `1px solid ${llqaAlpha(color, "33")}` : "none",
          },
        },
        value,
      ),
    );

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
        background: "rgba(0,0,0,.8)",
        backdropFilter: "blur(16px)",
        padding: "20px",
        overflowY: "auto",
      },
    },
    React.createElement(
      "div",
      {
        style: {
          background: c.bgCard,
          borderRadius: 28,
          width: 760,
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow:
            "0 40px 80px -20px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.08) inset",
          display: "flex",
          flexDirection: "column",
          position: "relative",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            background: `linear-gradient(135deg, ${c.bgDeep}, ${c.bgCard})`,
            padding: "40px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            borderBottom: "1px solid " + c.border,
            position: "relative",
            overflow: "hidden",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              position: "absolute",
              top: -40,
              right: -40,
              opacity: 0.03,
              transform: "rotate(-15deg)",
            },
          },
          React.createElement(BookOpen, { size: 300, color: c.text }),
        ),
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 24,
              alignItems: "center",
              position: "relative",
              zIndex: 1,
            },
          },
          React.createElement(Icon3D, {
            icon: BookOpen,
            color: "#fff",
            bgGradient: `linear-gradient(135deg, ${c.accent}, ${c.purple})`,
            size: 28,
          }),
          React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              {
                style: {
                  color: c.text,
                  fontSize: 32,
                  fontWeight: 900,
                  letterSpacing: -1,
                  marginBottom: 4,
                },
              },
              llqaAcademy(), // v97
            ),
            React.createElement(
              "div",
              {
                style: {
                  color: c.accent,
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                  display: "inline-block",
                  background: `${llqaAlpha(c.accent, "22")}`,
                  padding: "4px 10px",
                  borderRadius: 20,
                  border: `1px solid ${llqaAlpha(c.accent, "44")}`,
                },
              },
              "Official Payslip",
            ),
          ),
        ),
        React.createElement(
          "div",
          { style: { textAlign: "right", position: "relative", zIndex: 1 } },
          React.createElement(
            "button",
            {
              title: "Close",
              onClick: onClose,
              style: {
                background: c.bgDeep,
                border: "1px solid " + c.border,
                borderRadius: "50%",
                width: 40,
                height: 40,
                cursor: "pointer",
                color: c.textSec,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginLeft: "auto",
                boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                transition: "0.2s",
              },
            },
            React.createElement(X, { size: 20 }),
          ),
          React.createElement(
            "div",
            {
              style: {
                color: c.textSec,
                fontSize: 14,
                fontWeight: 700,
                marginTop: 24,
              },
            },
            monthName,
          ),
        ),
      ),

      React.createElement(
        "div",
        { style: { padding: "40px", flex: 1, position: "relative" } },

        React.createElement(
          "div",
          {
            style: {
              background: `linear-gradient(90deg, ${c.bgDeep}, transparent)`,
              borderRadius: 20,
              padding: "28px",
              marginBottom: 36,
              display: "flex",
              alignItems: "center",
              gap: 32,
              border: "1px solid " + c.border,
              boxShadow: "inset 0 2px 4px rgba(255,255,255,0.03)",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                width: 80,
                height: 80,
                borderRadius: "50%",
                background: `linear-gradient(135deg, ${c.border}, ${c.bgCard})`,
                border: "2px solid " + c.border,
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 2px 4px rgba(255,255,255,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: c.text,
                fontSize: 28,
                fontWeight: 900,
                textShadow: "0 2px 4px rgba(0,0,0,0.3)",
              },
            },
            initials,
          ),
          React.createElement(
            "div",
            {
              style: {
                flex: 1,
                display: "grid",
                gridTemplateColumns: "1.2fr 1fr",
                gap: "20px",
              },
            },
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 6,
                    fontWeight: 700,
                  },
                },
                "Employee Name",
              ),
              React.createElement(
                "div",
                { style: { color: c.text, fontSize: 18, fontWeight: 800 } },
                t.name,
              ),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 6,
                    fontWeight: 700,
                  },
                },
                "Payment Method",
              ),
              React.createElement(
                "div",
                { style: { color: c.text, fontSize: 15, fontWeight: 700 } },
                bankMethod,
              ),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 6,
                    fontWeight: 700,
                  },
                },
                "Code & Shift",
              ),
              React.createElement(
                "div",
                { style: { color: c.text, fontSize: 15, fontWeight: 700 } },
                [t.code, t.shift].filter(Boolean).join(" • "),
              ),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                {
                  style: {
                    color: c.textSec,
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 6,
                    fontWeight: 700,
                  },
                },
                "Joined Date",
              ),
              React.createElement(
                "div",
                { style: { color: c.text, fontSize: 15, fontWeight: 700 } },
                t.joinDate || "N/A",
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
              gap: 32,
              marginBottom: 40,
            },
          },

          React.createElement(
            "div",
            null,
            React.createElement(SectionTitle, {
              title: "Earnings",
              icon: DollarSign,
              color: c.success,
            }),
            React.createElement(
              "div",
              { style: { padding: "0 8px" } },
              (t.pay.baseSalary > 0 || !(t.pay.classPay > 0)) && // v78: none for a teacher paid by the class
                React.createElement(Row, {
                  label: "Basic Salary" + (t.pay.days && t.pay.monthDays && t.pay.days < t.pay.monthDays ? " (" + t.pay.days + " of " + t.pay.monthDays + " days)" : ""), // v75
                  value: "Rs " + t.pay.baseSalary.toLocaleString(),
                }),
              t.pay.bonusBreakdown &&
                React.createElement(
                  React.Fragment,
                  null,
                  t.pay.bonusBreakdown.tenure > 0 &&
                    React.createElement(Row, {
                      label: "Tenure Bonus",
                      value:
                        "+Rs " + t.pay.bonusBreakdown.tenure.toLocaleString(),
                      color: c.success,
                    }),
                  t.pay.bonusBreakdown.performance > 0 &&
                    React.createElement(Row, {
                      label: "Performance Bonus",
                      value:
                        "+Rs " +
                        t.pay.bonusBreakdown.performance.toLocaleString(),
                      color: c.success,
                    }),
                  t.pay.bonusBreakdown.students > 0 &&
                    React.createElement(Row, {
                      label: "Student Count Bonus",
                      value:
                        "+Rs " + t.pay.bonusBreakdown.students.toLocaleString(),
                      color: c.success,
                    }),
                ),
              t.pay.extraClasses && t.pay.extraClasses.amount > 0 &&
                React.createElement(Row, {
                  label: "Extra classes (" + t.pay.extraClasses.n + " × Rs " + t.pay.extraClasses.rate.toLocaleString() + ")", // v76
                  value: "+Rs " + t.pay.extraClasses.amount.toLocaleString(),
                  color: c.success,
                }),
              t.pay.extraClasses && t.pay.extraClasses.amountS > 0 &&
                React.createElement(Row, {
                  label: "Subject extra classes (" + t.pay.extraClasses.ns + " × Rs " + t.pay.extraClasses.rateS.toLocaleString() + ")", // v76
                  value: "+Rs " + t.pay.extraClasses.amountS.toLocaleString(),
                  color: c.success,
                }),
              ...llqaSlipClassRows(t.pay).map(([label, value], i) => React.createElement(Row, { key: "cls" + i, label, value, color: c.success })), // v78: the classes taken
              React.createElement(
                "div",
                {
                  style: {
                    borderTop: "2px dotted " + c.border,
                    marginTop: 20,
                    paddingTop: 20,
                  },
                },
                React.createElement(Row, {
                  label: "GROSS EARNINGS",
                  value: "Rs " + t.pay.gross.toLocaleString(),
                  color: c.success,
                  isBold: true,
                  highlight: true,
                }),
              ),
            ),
          ),

          React.createElement(
            "div",
            null,
            React.createElement(SectionTitle, {
              title: "Deductions",
              icon: Receipt,
              color: c.danger,
            }),
            React.createElement(
              "div",
              { style: { padding: "0 8px" } },
              t.pay.fine > 0 && t.pay.attFine == null &&
                React.createElement(Row, {
                  label: "Attendance / QC Fines",
                  value: "-Rs " + t.pay.fine.toLocaleString(),
                  color: c.danger,
                }),
              t.pay.attFine > 0 && // v72: attendance fines on their own line
                React.createElement(Row, {
                  label: "Attendance fines (" + (t.pay.attDays || 0) + " day" + (t.pay.attDays === 1 ? "" : "s") + ")",
                  value: "-Rs " + t.pay.attFine.toLocaleString(),
                  color: c.danger,
                }),
              t.pay.qcFine > 0 &&
                React.createElement(Row, {
                  label: "Quality Control fines",
                  value: "-Rs " + t.pay.qcFine.toLocaleString(),
                  color: c.danger,
                }),
              t.pay.advance > 0 &&
                React.createElement(Row, {
                  label: "Advance Deductions",
                  value: "-Rs " + t.pay.advance.toLocaleString(),
                  color: c.danger,
                }),
              t.pay.tax > 0 &&
                React.createElement(Row, {
                  label: "Income Tax",
                  value: "-Rs " + t.pay.tax.toLocaleString(),
                  color: c.danger,
                }),
              t.pay.deductions === 0 &&
                React.createElement(
                  "div",
                  {
                    style: {
                      color: c.textMuted,
                      fontSize: 13,
                      fontStyle: "italic",
                      padding: "10px 0",
                    },
                  },
                  "No deductions this month.",
                ),
              React.createElement(
                "div",
                {
                  style: {
                    borderTop: "2px dotted " + c.border,
                    marginTop: 20,
                    paddingTop: 20,
                  },
                },
                React.createElement(Row, {
                  label: "TOTAL DEDUCTIONS",
                  value: "-Rs " + t.pay.deductions.toLocaleString(),
                  color: c.danger,
                  isBold: true,
                  highlight: true,
                }),
              ),
            ),
          ),
        ),

        React.createElement(
          "div",
          {
            style: {
              background: `linear-gradient(135deg, ${c.accentFill}, ${c.purpleFill})`,
              borderRadius: 24,
              padding: "40px",
              marginBottom: 40,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              boxShadow: `0 20px 40px ${llqaAlpha(c.accent, "55")}, inset 0 2px 4px rgba(255,255,255,0.3)`,
              color: c.accentText,
              position: "relative",
              overflow: "hidden",
            },
          },
          React.createElement(
            "div",
            {
              style: {
                position: "absolute",
                top: -30,
                right: -20,
                opacity: 0.15,
                transform: "rotate(10deg)",
              },
            },
            React.createElement(Award, { size: 180, color: "#fff" }),
          ),
          React.createElement(
            "div",
            { style: { position: "relative", zIndex: 1 } },
            React.createElement(
              "div",
              {
                style: {
                  fontSize: 13,
                  textTransform: "uppercase",
                  letterSpacing: 2.5,
                  opacity: 0.9,
                  marginBottom: 12,
                  fontWeight: 800,
                },
              },
              "Net Salary Payable",
            ),
            React.createElement(
              "div",
              {
                style: {
                  fontSize: 52,
                  fontWeight: 900,
                  textShadow: "0 8px 16px rgba(0,0,0,0.4)",
                  letterSpacing: -1.5,
                  lineHeight: 1,
                },
              },
              "Rs ",
              t.pay.net.toLocaleString(),
            ),
          ),
          React.createElement(
            "div",
            {
              style: {
                background: "rgba(255,255,255,0.15)",
                backdropFilter: "blur(20px)",
                padding: "16px 28px",
                borderRadius: 40,
                border: "1px solid rgba(255,255,255,0.5)",
                display: "flex",
                alignItems: "center",
                gap: 12,
                position: "relative",
                zIndex: 1,
                boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
              },
            },
            React.createElement(t.pay.status === "paid" ? CheckCircle : Clock, {
              size: 24,
              color: "#fff",
            }),
            React.createElement(
              "span",
              {
                style: {
                  fontSize: 16,
                  fontWeight: 900,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                },
              },
              t.pay.status,
            ),
          ),
        ),

        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: 32,
              borderTop: "1px solid " + c.border,
              color: c.textSec,
              fontSize: 12,
            },
          },
          React.createElement(
            "div",
            { style: { display: "flex", gap: 40 } },
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 6,
                    fontWeight: 600,
                  },
                },
                "Approved By",
              ),
              React.createElement(
                "div",
                { style: { color: c.text, fontWeight: 800, fontSize: 14 } },
                t.pay.approvedBy || "Pending",
              ),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 6,
                    fontWeight: 600,
                  },
                },
                "Paid Date",
              ),
              React.createElement(
                "div",
                { style: { color: c.text, fontWeight: 800, fontSize: 14 } },
                t.pay.paidDate || "—",
              ),
            ),
          ),
          React.createElement(
            "div",
            { style: { textAlign: "right" } },
            React.createElement(
              "div",
              {
                style: {
                  marginBottom: 8,
                  fontWeight: 800,
                  color: c.text,
                  fontSize: 13,
                  letterSpacing: 0.5,
                },
              },
              llqaAcademy(), // v97
            ),
            React.createElement(
              "div",
              { style: { fontSize: 11, opacity: 0.7, fontStyle: "italic" } },
              "Computer-generated payslip \u2022 No signature required",
            ),
          ),
        ),
      ),

      React.createElement(
        "div",
        {
          style: {
            background: `linear-gradient(to top, ${c.bgDeep}, ${c.bgCard})`,
            borderTop: "1px solid " + c.border,
            padding: "24px 40px",
            display: "flex",
            justifyContent: "flex-end",
            gap: 16,
            borderBottomLeftRadius: 28,
            borderBottomRightRadius: 28,
          },
        },
        React.createElement(
          Btn,
          { variant: "outline", onClick: onClose },
          "Close Window",
        ),
        React.createElement(
          Btn,
          { icon: Download, onClick: printPayslip },
          "Download Official PDF",
        ),
      ),
    ),
  );
};
