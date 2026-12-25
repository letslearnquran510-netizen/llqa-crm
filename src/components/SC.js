const SC = ({ icon: I, label, value, sub, color = c.accent }) =>
  React.createElement(
    "div",
    {
      style: {
        background: c.bgCard,
        backdropFilter: "blur(16px)",
        boxShadow: c.shadow3d,
        border: "1px solid " + c.border,
        borderRadius: 12,
        padding: "14px 16px",
        flex: 1,
        minWidth: 150,
      },
    },
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        },
      },
      React.createElement(
        "div",
        { style: { flex: 1, minWidth: 0, containerType: "inline-size" } }, // v95: the number is made to fit the card
        React.createElement(
          "p",
          {
            style: {
              color: c.textSec,
              fontSize: 10,
              margin: 0,
              fontWeight: 600,
              letterSpacing: 0.5,
              textTransform: "uppercase",
            },
          },
          label,
        ),
        React.createElement(
          "h3",
          {
            style: {
              color: c.text,
              // v95: "Rs 682,905" broke into two lines on a narrow card
              fontSize: typeof value === "string" || typeof value === "number" ? "min(24px, calc(100cqw / " + Math.max(1, String(value).length * 0.58).toFixed(2) + "))" : 24,
              lineHeight: "29px",
              whiteSpace: typeof value === "string" || typeof value === "number" ? "nowrap" : undefined,
              margin: "4px 0 0",
              fontWeight: 700,
            },
          },
          value,
        ),
        sub &&
          React.createElement(
            "p",
            {
              style: {
                color: c.textSec,
                fontSize: 10,
                margin: "3px 0 0",
              },
            },
            sub,
          ),
      ),
      React.createElement(
        "div",
        {
          style: {
            background: llqaAlpha(color, "15"),
            padding: 7,
            borderRadius: 8,
          },
        },
        React.createElement(I, {
          size: 16,
          color: color,
        }),
      ),
    ),
  );
