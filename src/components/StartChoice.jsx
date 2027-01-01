// "Skip demo": from the demo to the visitor's own portfolio, signed in with
// Steam or as a guest.
import React from "react";
import SteamIcon from "./SteamIcon";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
import { useDialog } from "../hooks/useDialog";

export default function StartChoice({ theme, onLogin, onGuest, onLeave, onClose }) {
  const dialogRef = useDialog(onClose);
  const button = "press w-full h-11 sq-clip rounded-btn text-sm font-medium inline-flex items-center justify-center gap-2.5";
  const hint = `mt-1.5 text-center text-xs ${theme.subtext}`;
  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-sm" dialogRef={dialogRef} aria-labelledby="start-title">
        <SheetHeader theme={theme} id="start-title" title="Start with your own skins" onClose={onClose} closeLabel="Back to the demo" />
        <div className={`min-h-0 overflow-y-auto p-4 ${panelInset(theme)}`}>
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
    </Sheet>
  );
}
