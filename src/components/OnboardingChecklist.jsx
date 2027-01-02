// "Get started" checklist on Portfolio for signed-in users who haven't finished
// setting up: 1) connect the extension, 2) add a first item. Each step gets a
// check when done. Hidden for good once both are done or the user closes it
// (per Steam account).
import Panel from "./Panel";
import React, { useEffect, useState } from "react";
import { Check, X, Puzzle, PackagePlus } from "lucide-react";
import { useConnectExtension } from "./ConnectExtension";
import { canInstallExtension, extensionVersionHere } from "../utils/extension";
import { onboardingKey, snoozeNotice } from "../utils/setupNotice";
import { PROFIT_COLOR } from "../themes/themes";

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key) => { try { localStorage.setItem(key, "1"); } catch { /* ignore */ } };

export default function OnboardingChecklist({ theme, steamId, extension, items, onImportSteam, onAddManually }) {
  const doneKey = onboardingKey(steamId);
  const [hidden, setHidden] = useState(() => !!read(doneKey));
  const { open: openConnect } = useConnectExtension();

  const steps = {
    connect: !!extension?.connected,
    item: items.some((i) => !i.isTransaction),
  };
  const allDone = steps.connect && steps.item;

  useEffect(() => {
    if (allDone) { write(doneKey); setHidden(true); }
  }, [allDone, doneKey]);

  if (hidden || allDone) return null;

  // The strip about the extension (SetupNotice) would otherwise take its place at once.
  const close = () => { write(doneKey); snoozeNotice("extension", steamId); setHidden(true); };
  const canInstall = canInstallExtension();
  const doneCount = Object.values(steps).filter(Boolean).length;

  const Step = ({ n, done, icon: Icon, title, text, children }) => (
    <li className={`flex-1 min-w-[200px] flex items-start gap-3 px-1 py-1 ${done ? "opacity-60" : ""}`}>
      <span
        className={`mt-0.5 shrink-0 w-5 h-5 rounded-full flex items-center justify-center border text-[11px] font-mono ${done ? "border-transparent text-black" : `${theme.cardBorder} ${theme.subtext}`}`}
        style={done ? { backgroundColor: PROFIT_COLOR } : undefined}
        aria-label={done ? "Done" : `Step ${n}`}
      >
        {done ? <Check size={12} strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-medium flex items-center gap-1.5 ${theme.text} ${done ? "line-through decoration-1" : ""}`}>
          <Icon size={13} className={theme.subtext} /> {title}
        </p>
        <p className={`text-[11px] mt-0.5 ${theme.subtext}`}>{text}</p>
        {!done && children && <div className="flex flex-wrap gap-1.5 mt-2">{children}</div>}
      </div>
    </li>
  );

  // On phones it comes last: it has to wait until they are at their computer.
  const connectStep = (n) => (
    <Step n={n} done={steps.connect} icon={Puzzle} title="Connect the extension" text={canInstall ? "Your Steam trades then show up by themselves." : "On your computer. Your Steam trades then show up by themselves, here too."}>
      <button onClick={openConnect} className={canInstall ? `press px-3 py-1.5 sq-clip rounded-btn text-xs font-medium ${theme.primary}` : `px-2.5 py-1 rounded-lg text-xs font-medium ${theme.soft}`}>
        {!canInstall ? "Send me the link" : extensionVersionHere() ? "Connect the extension" : "Install the extension"}
      </button>
    </Step>
  );

  return (
    <Panel
      theme={theme}
      aria-label="Get started"
      title={<>Get started <span className={`ml-1 text-xs font-normal font-mono ${theme.subtext}`}>{doneCount}/2</span></>}
      aside={
        <button onClick={close} title="Hide" aria-label="Hide checklist" className={`p-1 rounded-lg ${theme.subtext} ${theme.textHover}`}>
          <X size={14} />
        </button>
      }
      bodyClassName="px-3 py-3"
    >
      <ol className="flex flex-wrap gap-x-6 gap-y-3">
        {canInstall && connectStep(1)}
        <Step n={canInstall ? 2 : 1} done={steps.item} icon={PackagePlus} title="Add your first item" text="Import your Steam inventory, or add one by hand.">
          <button onClick={onImportSteam} className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${theme.soft}`}>Import from Steam</button>
          <button onClick={onAddManually} className={`px-2.5 py-1 rounded-lg text-xs ${theme.subtext} ${theme.textHover}`}>Add manually</button>
        </Step>
        {!canInstall && connectStep(2)}
      </ol>
    </Panel>
  );
}
