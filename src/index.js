import React from "react";
import ReactDOM from "react-dom/client";
// Fonts are bundled with the site (latin subset) instead of loaded from Google
// Fonts, so no visitor IP goes to Google (see the privacy policy).
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "./index.css";
import App from "./App";
import PrivacyPage from "./pages/PrivacyPage";
import PublicCollectionPage from "./pages/PublicCollectionPage";
import { publicCollectionName } from "./utils/routes";
import { themes } from "./themes/themes";
import { loadVercelAnalytics } from "./utils/siteStats";

// Error reporting: off unless REACT_APP_SENTRY_DSN is set at build time
// (Vercel env var). Sentry is loaded as its own chunk only then, so it adds
// nothing to the bundle otherwise. No IPs or cookies are sent.
if (process.env.REACT_APP_SENTRY_DSN) {
  import("@sentry/react")
    .then((Sentry) => Sentry.init({
      dsn: process.env.REACT_APP_SENTRY_DSN,
      environment: process.env.REACT_APP_VERCEL_ENV || process.env.NODE_ENV,
      sendDefaultPii: false,
      tracesSampleRate: 0,
    }))
    .catch(() => {});
}

loadVercelAnalytics();

const root = ReactDOM.createRoot(document.getElementById("root"));
// /privacy (and /cookies) is a page of its own so it works logged out and can
// be linked from anywhere, e.g. the Chrome Web Store listing.
const isPrivacy = /^\/(privacy|cookies)\/?$/.test(window.location.pathname);
// /u/{name} is somebody's public collection, also outside the app.
const collection = publicCollectionName(window.location.pathname);
const standalone = isPrivacy || !!collection;
const savedTheme = (() => { try { return localStorage.getItem("cs2-theme"); } catch { return null; } })();
const theme = themes[savedTheme] || themes.dark;
if (standalone) document.documentElement.style.colorScheme = savedTheme === "light" ? "light" : "dark";

root.render(
  <React.StrictMode>
    {isPrivacy && <PrivacyPage theme={theme} />}
    {!isPrivacy && collection && <PublicCollectionPage theme={theme} name={collection} />}
    {!standalone && <App />}
  </React.StrictMode>,
);
