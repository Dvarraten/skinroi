// "Install App" in the account menu on phones: Chrome's own install dialog
// when it offers one, else the steps for this phone.
import React, { useState } from "react";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
import { useDialog } from "../hooks/useDialog";
import { canPromptInstall, phoneKind, promptInstall } from "../utils/installedApp";

const STEPS = {
  ios: ["Open skinroi.com in Safari", "Tap Share (it can be under ···)", "Tap Add to Home Screen, then Add"],
  android: ["Open skinroi.com in Chrome", "Tap the ⋮ menu", "Tap Add to Home screen, then Install"],
};

export default function InstallApp({ theme, onClose }) {
  const dialogRef = useDialog(onClose);
  const [canPrompt] = useState(canPromptInstall);
  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-sm" dialogRef={dialogRef} aria-labelledby="install-title">
        <SheetHeader theme={theme} id="install-title" title="Install SkinROI on your phone" onClose={onClose} />
        <div className={`min-h-0 overflow-y-auto p-4 ${panelInset(theme)}`}>
          {canPrompt ? (
            <button type="button" onClick={() => { promptInstall(); onClose(); }} className={`w-full h-10 sq-clip rounded-btn text-[13px] font-medium ${theme.primary}`}>
              Install
            </button>
          ) : (
            <ol className="flex flex-col gap-3">
              {STEPS[phoneKind()].map((step, i) => (
                <li key={step} className={`flex items-center gap-3 text-[13px] ${theme.text}`}>
                  <span className={`shrink-0 h-6 w-6 rounded-full inline-flex items-center justify-center text-[12px] font-semibold ${theme.soft}`}>{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          )}
        </div>
    </Sheet>
  );
}
