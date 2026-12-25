// v91: selectStyle (optional) goes to the dropdown — e.g. { minWidth: 0 } in a narrow grid column
// v93: disabled — shown, not typed (worked out by the CRM; or a text: why)
const Inp = ({ label, value, onChange, type = "text", placeholder, options, selectStyle, disabled, hint }) =>
  React.createElement(
    "div",
    {
      style: {
        marginBottom: 12,
      },
    },
    React.createElement(
      "label",
      {
        style: {
          display: "block",
          color: c.textSec,
          fontSize: 10,
          marginBottom: 4,
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: 0.5,
        },
      },
      label,
    ),
    options
      ? React.createElement(CustomSelect, {
          value: value,
          onChange: onChange,
          options: options,
          placeholder: "Select...",
          ...(disabled ? { disabled: true, title: typeof disabled === "string" ? disabled : "" } : {}),
          ...(selectStyle ? { style: selectStyle } : {}),
        })
      : React.createElement(type === "number" ? LLQANum : "input", { // v93: a number box keeps what is typed
          type: type,
          value: value,
          onChange: (e) => onChange(e.target.value),
          placeholder: placeholder,
          ...(disabled ? { disabled: true, title: typeof disabled === "string" ? disabled : "Worked out from the classes" } : {}),
          style: {
            ...(disabled ? { opacity: 0.7, cursor: "not-allowed" } : {}),
            width: "100%",
            padding: "8px 10px",
            background: c.bgInput,
            border: "1px solid " + c.border,
            borderRadius: 6,
            color: c.text,
            fontSize: 12,
            outline: "none",
            boxSizing: "border-box",
          },
        }),
    // v95: a line under the box ({ ok, text }), e.g. whether a phone number can work
    hint ? React.createElement("div", { "data-llqa": "hint", style: { marginTop: 3, fontSize: 10.5, lineHeight: 1.4, color: hint.ok ? c.textSec : c.warn } }, hint.text) : null,
  );
