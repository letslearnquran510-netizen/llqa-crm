// off (v93): a setting nothing in the CRM uses — said on the row (the texts: LLQA_SET_OFF)
const SettingRow = ({ label, desc, children, off }) =>
  React.createElement(
    "div",
    {
      className: "llqa-row", // v94: on a phone a wide control stands under its name
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "12px 0",
        borderBottom: "1px solid " + c.border,
      },
    },
    React.createElement(
      "div",
      {
        style: {
          flex: 1,
          marginRight: 14,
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
        label,
      ),
      desc &&
        React.createElement(
          "div",
          {
            style: {
              color: c.textSec,
              fontSize: 10,
              marginTop: 2,
            },
          },
          desc,
        ),
      off && LLQA_SET_OFF[off] ? React.createElement("div", { style: { color: c.warn, fontSize: 10, marginTop: 3, fontWeight: 600 } }, LLQA_SET_OFF[off]) : null,
    ),
    React.createElement(
      "div",
      {
        style: {
          flexShrink: 0,
          ...(off && LLQA_SET_OFF[off] ? { opacity: 0.45 } : {}),
        },
      },
      React.Children.map(children, (x) => (x && x.type === Toggle && !x.props.label ? React.cloneElement(x, { label }) : x)), // v94: a switch has its row's name
    ),
  );
