// A strip above the pages that track something (Home, Portfolio, Trades, Analytics): says that
// the visitor isn't signed in, or that the extension isn't connected, with the button that
// fixes it. Closing it hides it for a week (setupNotice.js decides when it shows).
import React, { useState } from "react";
import { Puzzle, X } from "lucide-react";
import SteamIcon from "./SteamIcon";
import { useConnectExtension } from "./ConnectExtension";
import { extensionVersionHere } from "../utils/extension";
import { snoozeNotice } from "../utils/setupNotice";

export default function SetupNotice({ theme, kind, account, onLogin }) {
  const { open } = useConnectExtension();
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  const signIn = kind === "sign-in";
  const Icon = signIn ? SteamIcon : Puzzle;
  return (
    <section aria-label={signIn ? "Sign in" : "Connect the extension"} className={`shrink-0 flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-3 px-4 md:px-8 py-3 border-b ${theme.panelBorder}`}>
      <span className={`hidden sm:flex shrink-0 h-9 w-9 items-center justify-center rounded-lg ${theme.soft}`}><Icon className="h-[18px] w-[18px]" /></span>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold ${theme.text}`}>{signIn ? "You're not signed in" : "The extension isn't connected"}</p>
        <p className={`text-xs mt-0.5 ${theme.subtext}`}>
          {signIn ? "Your items are only saved in this browser." : "Connect it and your Steam trades show up by themselves."}
        </p>
      </div>
      <button
        type="button"
        onClick={signIn ? onLogin : open}
        className={`press order-last sm:order-none w-full sm:w-auto shrink-0 h-9 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-[13px] font-semibold ${theme.primary}`}
      >
        {signIn ? <><SteamIcon /> Sign in with Steam</> : extensionVersionHere() ? "Connect the extension" : "Install the extension"}
      </button>
      <button
        type="button"
        onClick={() => { snoozeNotice(kind, account); setClosed(true); }}
        aria-label="Hide for a week"
        title="Hide for a week"
        className={`shrink-0 self-start sm:self-center p-1.5 rounded-lg ${theme.subtext} ${theme.textHover}`}
      >
        <X size={16} />
      </button>
    </section>
  );
}
