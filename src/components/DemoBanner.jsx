// Slim strip above the page while a logged-out visitor tries the demo.
import React from "react";
import SteamIcon from "./SteamIcon";

export default function DemoBanner({ theme, onLogin, onExit, onTour = null }) {
  return (
    <div data-demo-banner className={`shrink-0 px-4 md:px-8 py-2 border-b flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs ${theme.panelBorder}`}>
      <span data-amounts-visible className="font-mono text-warn">Demo</span>
      <span className={theme.subtext}>
        Example portfolio and trades. Try adding or selling items under Trades; nothing you change is saved.
      </span>
      <div className="ml-auto flex items-center gap-4">
        {onTour && (
          <button onClick={onTour} className={`${theme.subtext} ${theme.textHover} transition-colors`}>
            Show tour
          </button>
        )}
        <button onClick={onExit} className={`${theme.subtext} ${theme.textHover} transition-colors`}>
          Exit demo
        </button>
        <button
          onClick={onLogin}
          data-guide="sign-in"
          className={`flex items-center gap-1.5 font-medium transition-colors ${theme.text} hover:opacity-80`}
        >
          <SteamIcon className="h-3.5 w-3.5" /> Sign in with Steam
        </button>
      </div>
    </div>
  );
}
