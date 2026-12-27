// Shown instead of a blank page when something crashes. App has one around the
// open page, so the menu keeps working and opening another page clears it
// (`resetKey`); index.js has one around everything, for the rest.
import React from "react";
import { TriangleAlert } from "lucide-react";
import { CONTACT_EMAIL } from "../utils/legal";

// React keeps a caught error to itself, so it is sent on here. index.js sets
// Sentry up; without the env var there is nothing to send to.
function report(error, info) {
  if (!process.env.REACT_APP_SENTRY_DSN) return;
  import("@sentry/react")
    .then((Sentry) => Sentry.captureException(error, { extra: { componentStack: info?.componentStack } }))
    .catch(() => {});
}

// A page's own file didn't arrive: the network, or a new version of the site.
const isLoadError = (error) => error?.name === "ChunkLoadError" || /loading (css )?chunk/i.test(error?.message || "");

function CrashPage({ theme, error, full, onHome }) {
  const load = isLoadError(error);
  const button = "press inline-flex items-center h-9 px-4 rounded-lg text-[13px] font-medium";
  return (
    <div role="alert" className={`fade-in flex-1 flex flex-col items-center justify-center text-center gap-2 px-6 py-20 ${full ? `min-h-[100dvh] w-full ${theme.bg} ${theme.text}` : ""}`}>
      <span className={`h-11 w-11 rounded-full inline-flex items-center justify-center bg-zinc-500/10 ${theme.subtext}`}>
        <TriangleAlert size={18} />
      </span>
      <h1 className={`mt-1 text-lg font-semibold tracking-tight ${theme.text}`}>
        {load ? "This page couldn't be loaded" : "Something went wrong"}
      </h1>
      <p className={`text-[13px] leading-relaxed max-w-sm ${theme.subtext}`}>
        {load
          ? "Check your connection and reload the page."
          : <>This page ran into an error. Reload it to try again. If it keeps happening, send the line below to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className={`underline underline-offset-2 ${theme.textHover}`}>{CONTACT_EMAIL}</a>.</>}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => window.location.reload()} className={`${button} ${theme.primary}`}>Reload page</button>
        {onHome
          ? <button type="button" onClick={onHome} className={`${button} ${theme.soft}`}>Go to Portfolio</button>
          : full && <a href="/" className={`${button} ${theme.soft}`}>Go to the start page</a>}
      </div>
      {!load && error?.message && (
        <p className={`mt-4 max-w-md text-[11px] font-mono break-words select-all ${theme.subtext}`} data-amounts-visible>
          {String(error.message).slice(0, 200)}
        </p>
      )}
    </div>
  );
}

export default class ErrorBoundary extends React.Component {
  state = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error: error || new Error("Unknown error") };
  }

  static getDerivedStateFromProps({ resetKey }, state) {
    return resetKey === state.key ? null : { error: null, key: resetKey };
  }

  componentDidCatch(error, info) {
    report(error, info);
  }

  render() {
    const { theme, full, onHome, children } = this.props;
    return this.state.error
      ? <CrashPage theme={theme} error={this.state.error} full={full} onHome={onHome} />
      : children;
  }
}
