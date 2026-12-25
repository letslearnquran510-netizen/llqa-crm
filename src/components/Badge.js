const Badge = ({ text, color = "accent" }) => {
  // v68: soft tag — tinted background, text in its own (readable) colour, fine ring; both themes
  const m = {
    accent: [c.accent, c.accentBg],
    success: [c.success, c.successBg],
    warn: [c.warn, c.warnBg],
    danger: [c.danger, c.dangerBg],
    purple: [c.purple, c.purpleBg],
    cyan: [c.cyan, c.cyanBg],
  };
  const [fg, bg] = m[color] || m.accent;
  return React.createElement(
    "span",
    {
      className: "llqa-chip", // v85: a glass chip in Liquid glass
      style: {
        // v70: words centred top to bottom, and never stretched by a taller neighbour in a row
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        alignSelf: "center",
        verticalAlign: "middle",
        boxSizing: "border-box",
        minHeight: 20,
        lineHeight: 1.2,
        padding: "3px 10px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: 0.2,
        background: bg,
        color: fg,
        boxShadow: "inset 0 0 0 1px " + llqaAlpha(fg, "45"),
        whiteSpace: "nowrap",
      },
    },
    llqaIconize(text, { size: 11, keep: true, gap: 0 }), // v69: line icon, not emoji
  );
};
// v97: a teacher's shifts: a small tag for each. All of them in one long tag took a third of the table, and the amounts
// beside it broke into two lines
const LLQAShiftTags = ({ t }) => {
  const own = llqaShiftsOf(t);
  const list = own.length ? own : [String((t && t.shift) || "").trim()].filter(Boolean);
  if (!list.length) return React.createElement("span", { style: { color: c.textSec } }, "\u2014");
  return React.createElement(
    "span",
    { style: { display: "inline-flex", flexWrap: "wrap", gap: 4, maxWidth: 210, verticalAlign: "middle" } },
    list.map((sh) => React.createElement(Badge, { key: sh, text: sh, color: sh.includes("Morning") ? "warn" : sh.includes("Evening") ? "cyan" : sh.includes("Night") ? "purple" : "accent" })),
  );
};
