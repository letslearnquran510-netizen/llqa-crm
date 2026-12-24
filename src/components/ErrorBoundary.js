// a part that fails while it is drawn: a page (the rest of the CRM goes on), v93 the windows and notices ({win}: the
// window that failed is closed; before, the whole CRM went blank) and the CRM itself ({root}: says so, with Reload)
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
    this.fails = [];
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    if (!this.props.win) return;
    const now = Date.now();
    this.fails = this.fails.filter((t) => now - t < 15000).concat(now);
    if (this.fails.length > 3) return; // it fails again and again: no windows until the page is opened again
    LLQAUI.modal = null;
    if (this.fails.length > 1) LLQAUI.toasts = [];
    this.setState({ hasError: false, error: null });
    if (this.fails.length === 1) setTimeout(() => llqaToast({ kind: "info", key: "win-fail", ttl: 12000, text: "⚠ That window could not be shown and was closed. Nothing was changed. (" + String((error && error.message) || error).slice(0, 120) + ")" }), 0);
  }

  render() {
    if (this.state.hasError && this.props.win) return null;
    if (this.state.hasError && this.props.root)
      return React.createElement(
        "div",
        { role: "alert", style: { maxWidth: 460, margin: "18vh auto 0", padding: 28, borderRadius: 14, border: "1px solid #d5dbe8", background: "#fff", color: "#1b2437", font: "15px/1.55 Inter, system-ui, sans-serif", textAlign: "center" } },
        React.createElement("h2", { style: { margin: "0 0 8px", fontSize: 19 } }, "The CRM stopped on this screen"),
        React.createElement("p", { style: { margin: "0 0 16px" } }, "What was saved is safe in the cloud. Reload the page and sign in again."),
        React.createElement("button", { onClick: () => location.reload(), style: { padding: "10px 22px", border: 0, borderRadius: 9, background: "#2f5bea", color: "#fff", fontWeight: 700, cursor: "pointer" } }, "Reload"),
        React.createElement("p", { style: { margin: "16px 0 0", fontSize: 11, color: "#5b6680" } }, String(this.state.error)),
      );
    if (this.state.hasError) {
      return React.createElement(
        "div",
        {
          style: {
            padding: 40,
            color: "#ef4444",
            background: "rgba(239, 68, 68, 0.1)",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            borderRadius: 12,
            margin: 20,
            fontFamily: "monospace",
          },
        },
        React.createElement("h3", { style: { marginTop: 0 } }, "Module Error"),
        React.createElement(
          "p",
          null,
          "This tab crashed, but the rest of the CRM is still running.",
        ),
        React.createElement(
          "p",
          { style: { fontSize: 11, opacity: 0.8 } },
          String(this.state.error),
        ),
        React.createElement(
          "button",
          {
            onClick: () => this.setState({ hasError: false, error: null }),
            style: {
              marginTop: 15,
              padding: "8px 16px",
              background: "#ef4444",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
            },
          },
          "Try Again",
        ),
      );
    }
    return this.props.children;
  }
}
