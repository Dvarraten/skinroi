// "Install App" in the account menu on phones: Chrome's own install dialog
// when it offers one, else the steps for this phone.
import React, { useState } from "react";
import { X } from "lucide-react";
import { panelFrame, panelInset } from "./Panel";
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
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="install-title" className={`dialog-in w-full max-w-sm shadow-2xl ${panelFrame(theme)}`}>
        <div className="flex items-center gap-3 pl-3 pr-1.5 pt-1.5 pb-2.5">
          <h2 id="install-title" className={`text-[13px] font-semibold ${theme.text}`}>Install SkinROI on your phone</h2>
          <button type="button" onClick={onClose} className={`ml-auto shrink-0 p-1 rounded-md ${theme.subtext} ${theme.textHover}`} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className={`p-4 ${panelInset(theme)}`}>
          {canPrompt ? (
            <button type="button" onClick={() => { promptInstall(); onClose(); }} className={`w-full h-10 rounded-lg text-[13px] font-medium ${theme.primary}`}>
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
      </div>
    </div>
  );
}
