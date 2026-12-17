// v91: selectStyle (optional) goes to the dropdown — e.g. { minWidth: 0 } in a narrow grid column
const Inp = ({ label, value, onChange, type = "text", placeholder, options, selectStyle }) =>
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
          ...(selectStyle ? { style: selectStyle } : {}),
        })
      : React.createElement("input", {
          type: type,
          value: value,
          onChange: (e) => onChange(e.target.value),
          placeholder: placeholder,
          style: {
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
  );
