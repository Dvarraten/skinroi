// "Skip demo": from the demo to the visitor's own portfolio, signed in with
// Steam or as a guest.
import React from "react";
import { X } from "lucide-react";
import SteamIcon from "./SteamIcon";
import { panelFrame, panelInset } from "./Panel";
import { useDialog } from "../hooks/useDialog";

export default function StartChoice({ theme, onLogin, onGuest, onLeave, onClose }) {
  const dialogRef = useDialog(onClose);
  const button = "press w-full h-11 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2.5";
  const hint = `mt-1.5 text-center text-xs ${theme.subtext}`;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="start-title" className={`dialog-in w-full max-w-sm shadow-2xl ${panelFrame(theme)}`}>
        <div className="flex items-center gap-3 pl-3 pr-1.5 pt-1.5 pb-2.5">
          <h2 id="start-title" className={`text-[13px] font-semibold ${theme.text}`}>Start with your own skins</h2>
          <button type="button" onClick={onClose} className={`ml-auto shrink-0 p-1 rounded-md ${theme.subtext} ${theme.textHover}`} aria-label="Back to the demo" title="Back to the demo">
            <X size={16} />
          </button>
        </div>
        <div className={`p-4 ${panelInset(theme)}`}>
          <button type="button" autoFocus onClick={onLogin} className={`${button} ${theme.primary}`}>
            <SteamIcon className="h-5 w-5" /> Sign in with Steam
          </button>
          <p className={hint}>Import your inventory, and trades log themselves.</p>
          <button type="button" onClick={onGuest} className={`mt-4 ${button} ${theme.soft}`}>
            Continue as guest
          </button>
          <p className={hint}>No account. Saved in this browser only.</p>
          <button type="button" onClick={onLeave} className={`mt-4 mx-auto block py-1 text-xs ${theme.subtext} ${theme.textHover}`}>
            Back to the start page
          </button>
        </div>
      </div>
    </div>
  );
}
