// Waits under Steam's page when the installed iPhone app signs in. iOS can show
// that page in a sheet without the app's cookies; it then ends with a code to
// type here (api/_lib/app-login.js). When the sheet does share them, the next
// look at /api/auth/me finds the user and the app reloads signed in.
//
// No useDialog: its history entry could cancel the way to Steam, and an iPhone
// has no Back button or Escape key.
import React, { useEffect, useState } from "react";
import { panelFrame, panelInset } from "./Panel";
import { Input } from "./ui";
import { Spinner } from "./feedback";

const LOOK_MS = 3000;

export default function SignInCode({ theme, onClose }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/auth/me")
        .then((r) => r.json())
        .then(({ user }) => { if (user) window.location.reload(); })
        .catch(() => {});
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, []);

  const send = async (value) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) { window.location.replace(json.next || "/"); return; }
      setError(json.error || "Could not sign in. Try again.");
    } catch {
      setError("No connection. Try again.");
    }
    setCode("");
    setBusy(false);
  };
  const onChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
    setCode(value);
    if (value.length === 6 && !busy) send(value);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3 backdrop-in">
      <div role="dialog" aria-modal="true" aria-labelledby="code-title" className={`dialog-in w-full max-w-sm shadow-2xl ${panelFrame(theme)}`}>
        <h2 id="code-title" className={`flex items-center gap-2 px-3 pt-2 pb-3 text-[13px] font-semibold ${theme.text}`}>
          Signing in with Steam {busy && <Spinner />}
        </h2>
        <div className={`p-4 ${panelInset(theme)}`}>
          <label htmlFor="signin-code" className={`block mb-2 text-[13px] ${theme.textSecondary}`}>Got a code after Steam? Type it here.</label>
          <Input theme={theme} id="signin-code" mono inputMode="numeric" autoComplete="off" placeholder="6 digits" value={code} onChange={onChange} disabled={busy} />
          {error && <p role="alert" className="mt-2 text-[12px] text-loss">{error}</p>}
        </div>
        <div className="flex justify-end px-1.5 pt-2.5 pb-1.5">
          <button type="button" onClick={onClose} className={`h-9 px-3.5 rounded-lg text-[13px] font-medium ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
