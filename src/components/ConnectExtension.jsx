// Installing and pairing the extension, as one popup that follows along:
//   1. Install  done when the extension has marked the page (utils/extension.js)
//   2. Connect  by itself: the page hands the extension a code (handOverCode), and it is done
//               when the extension has claimed it. Asks first if that disconnects another computer
// An extension from before 0.9.7, or one that doesn't answer, gets the code by hand instead:
// 2. Copy it, 3. Paste it in the extension.
// The store is the browser's own (Chrome's or Firefox's).
// Chrome doesn't run a new extension in tabs that are already open, so coming
// back from the store reloads the page once more; sessionStorage remembers
// that the popup was open.
//
// App wraps the site in ConnectExtensionProvider; ConnectExtensionButton or
// useConnectExtension().open opens the popup from anywhere.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Monitor, Puzzle, Share } from "lucide-react";
import { useDialog } from "../hooks/useDialog";
import { canInstallExtension, connectsItself, extensionStore, extensionVersionHere, handOverCode } from "../utils/extension";
import { PROFIT_COLOR } from "../themes/themes";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
import { InstallDrawing, PasteDrawing } from "./ConnectDrawings";
import { Spinner, useFeedback } from "./feedback";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";
const INSTALLING_KEY = "skinroi-installing-extension";
const POLL_MS = 2000;
const ANSWER_WAIT_MS = 8000;
const SITE = "https://www.skinroi.com";

const isInstalling = () => { try { return !!sessionStorage.getItem(INSTALLING_KEY); } catch { return false; } };
const setInstalling = (on) => {
  try {
    if (on) sessionStorage.setItem(INSTALLING_KEY, "1");
    else sessionStorage.removeItem(INSTALLING_KEY);
  } catch { /* the popup just doesn't reopen */ }
};

const ConnectContext = createContext({ open: () => {}, connectedAt: null });
export const useConnectExtension = () => useContext(ConnectContext);

export function ConnectExtensionProvider({ theme, signedIn, extension, onConnected, onImport, children }) {
  const [isOpen, setIsOpen] = useState(isInstalling);
  // When it was connected on this page load (useSteamInventory waits for the
  // extension's first read).
  const [connectedAt, setConnectedAt] = useState(null);
  const close = useCallback(() => { setInstalling(false); setIsOpen(false); }, []);
  const connected = useCallback(() => { setConnectedAt(Date.now()); onConnected?.(); }, [onConnected]);
  const value = useMemo(() => ({ open: () => setIsOpen(true), connectedAt }), [connectedAt]);
  return (
    <ConnectContext.Provider value={value}>
      {children}
      {isOpen && signedIn && (
        <ConnectExtensionModal theme={theme} extension={extension} onConnected={connected} onImport={onImport} onClose={close} />
      )}
    </ConnectContext.Provider>
  );
}

export function ConnectExtensionButton({ theme, className = "", onOpen }) {
  const { open } = useConnectExtension();
  return (
    <button
      type="button"
      onClick={() => { onOpen?.(); open(); }}
      className={`press inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-xl text-[15px] font-semibold ${theme.primary} ${className}`}
    >
      <Download size={18} /> {extensionVersionHere() ? "Connect the extension" : "Install the extension"}
    </button>
  );
}

function Step({ theme, n, title, state, children }) {
  const done = state === "done";
  return (
    <li className="flex gap-3" aria-current={state === "now" ? "step" : undefined}>
      <span
        className={`shrink-0 h-6 w-6 rounded-full inline-flex items-center justify-center text-xs font-semibold ${done ? "text-black" : state === "now" ? theme.primary : `${theme.soft} opacity-60`}`}
        style={done ? { backgroundColor: PROFIT_COLOR } : undefined}
      >
        {done ? <Check size={14} strokeWidth={3} aria-label="Done" /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm leading-6 font-medium ${state === "now" ? theme.text : theme.subtext}`}>{title}</p>
        {state === "now" && <div className="mt-3 flex flex-col gap-3">{children}</div>}
      </div>
    </li>
  );
}

function ConnectExtensionModal({ theme, extension, onConnected, onImport, onClose }) {
  const [installed, setInstalled] = useState(() => !!extensionVersionHere());
  const [pairing, setPairing] = useState(null); // { code } | { error }
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);
  // Another computer that this disconnects, as it was when the popup opened. null = not known
  // yet: right after the reload the server hasn't answered, and then nothing may connect.
  const [replaces, setReplaces] = useState(extension ? !!extension.connected : null);
  const [itself, setItself] = useState(connectsItself);
  const [agreed, setAgreed] = useState(false);
  const mayConnect = itself && (replaces === false || agreed);
  const dialogRef = useDialog(onClose);
  const { toast } = useFeedback();
  const canInstall = canInstallExtension();
  const store = extensionStore();
  const code = pairing?.code;

  // Back from the store: only a reload can tell whether it is installed now.
  useEffect(() => {
    if (installed) { setInstalling(false); return undefined; }
    const onReturn = () => {
      if (document.visibilityState === "visible" && isInstalling()) window.location.reload();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [installed]);

  // A code for step 2, once there is an extension to paste it into.
  useEffect(() => {
    if (!installed || !canInstall || pairing) return undefined;
    let stale = false;
    fetch(`${BASE}/api/extension/pair`, { method: "POST" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => { if (!stale) setPairing({ code: data.code }); })
      .catch(() => { if (!stale) setPairing({ error: "Couldn't get a code." }); });
    return () => { stale = true; };
  }, [installed, canInstall, pairing]);

  useEffect(() => {
    if (!code || connected) return undefined;
    let stale = false;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`${BASE}/api/extension/pair?code=${encodeURIComponent(code)}`);
        if (!res.ok || stale) return;
        const { pending } = await res.json();
        if (stale) return;
        // Only this code counts: another computer may be connected already.
        if (pending?.claimed) { setConnected(true); onConnected(); }
        else if (!pending) { setCopied(false); setPairing({ error: "The code expired." }); }
      } catch { /* the next try may work */ }
    }, POLL_MS);
    return () => { stale = true; clearInterval(id); };
  }, [code, connected, onConnected]);

  useEffect(() => {
    if (replaces !== null) return undefined;
    if (extension) { setReplaces(!!extension.connected); return undefined; }
    const id = setTimeout(() => setReplaces(true), ANSWER_WAIT_MS); // no answer: ask to be safe
    return () => clearTimeout(id);
  }, [replaces, extension]);

  useEffect(() => {
    if (!mayConnect || !code || connected) return undefined;
    let stale = false;
    // Success shows as the claimed code above.
    handOverCode(code).then((ok) => { if (!stale && !ok) setItself(false); });
    return () => { stale = true; };
  }, [mayConnect, code, connected]);

  const copy = () => {
    // Without clipboard access the code still stands in step 3, to type in.
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
  };

  // For the phone: to the computer by mail, a message or whatever it shares with.
  const sendLink = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "SkinROI", url: SITE });
      else {
        await navigator.clipboard.writeText(SITE);
        toast({ message: "Link copied" });
      }
    } catch (err) {
      if (err?.name !== "AbortError") toast({ tone: "error", message: "Couldn't share the link" });
    }
  };

  const now = !installed ? 1 : itself || !copied ? 2 : 3;
  const state = (n) => (connected || n < now ? "done" : n === now ? "now" : "later");
  const big = `press w-full inline-flex items-center justify-center gap-2 h-11 px-5 sq-clip rounded-btn text-sm font-semibold ${theme.primary}`;
  const quiet = `self-center text-xs ${theme.subtext} ${theme.textHover}`;

  const codeError = (
    <>
      <p className="text-sm text-loss">{pairing?.error}</p>
      <button type="button" onClick={() => setPairing(null)} className={big}>Get a new code</button>
    </>
  );
  const byHand = (
    <>
      <Step theme={theme} n={2} title="Copy your code" state={state(2)}>
        {pairing?.error ? codeError : (
          <>
            <p className={`h-16 rounded-lg flex items-center justify-center ${theme.card} font-mono text-2xl tracking-widest ${theme.text}`} data-amounts-visible>
              {code || <Spinner />}
            </p>
            <button type="button" onClick={copy} disabled={!code} className={`${big} disabled:opacity-60`}><Copy size={16} /> Copy code</button>
            {replaces && <p className={`text-center text-xs ${theme.subtext}`}>This disconnects your other computer.</p>}
          </>
        )}
      </Step>
      <Step theme={theme} n={3} title="Paste it in the extension" state={state(3)}>
        <PasteDrawing theme={theme} code={code} browser={store.browser} />
        <p className={`flex items-center justify-center gap-2 text-xs ${theme.subtext}`}><Spinner size={12} /> Waiting for the extension…</p>
        <button type="button" onClick={copy} className={quiet}>Copy the code again</button>
      </Step>
    </>
  );

  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-md" dialogRef={dialogRef} aria-labelledby="connect-title">
        <SheetHeader theme={theme} id="connect-title" title="Connect the extension" onClose={onClose} />
        <div className={`min-h-0 overflow-y-auto p-5 ${panelInset(theme)}`} aria-live="polite">
          {!canInstall ? (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <Monitor size={28} className={theme.subtext} />
              <p className={`text-sm font-medium ${theme.text}`}>Open skinroi.com on your computer</p>
              <p className={`max-w-xs text-[13px] ${theme.subtext}`}>The extension works in Chrome, Edge, Opera, Brave and Firefox. Once it is connected, your trades show up here on the phone too.</p>
              <button type="button" onClick={sendLink} className={`mt-2 ${big}`}><Share size={16} /> Send me the link</button>
            </div>
          ) : (
            <ol className="flex flex-col gap-5">
              <Step theme={theme} n={1} title="Install the extension" state={state(1)}>
                <InstallDrawing theme={theme} store={store} />
                <a href={store.url} target="_blank" rel="noreferrer" onClick={() => setInstalling(true)} className={big}>
                  <Download size={16} /> Open {store.name}
                </a>
                <p className={`text-center text-xs ${theme.subtext}`}>Never sees your password, never sends or accepts trades.</p>
                <button type="button" onClick={() => { setInstalled(true); setItself(false); }} className={quiet}>Already installed</button>
              </Step>
              {installed && !itself ? byHand : (
                <Step theme={theme} n={2} title="Connect it" state={state(2)}>
                  {pairing?.error ? codeError : replaces && !agreed ? (
                    <>
                      <button type="button" onClick={() => setAgreed(true)} disabled={!code} className={`${big} disabled:opacity-60`}><Puzzle size={16} /> Connect</button>
                      <p className={`text-center text-xs ${theme.subtext}`}>This disconnects your other computer.</p>
                    </>
                  ) : <p className={`flex items-center gap-2 text-xs ${theme.subtext}`}><Spinner size={12} /> Connecting…</p>}
                </Step>
              )}
            </ol>
          )}
          {connected && (
            <div className="mt-6 flex flex-col items-center gap-4 text-center">
              <p className={`text-base font-semibold ${theme.text}`}>You're connected</p>
              <button type="button" onClick={() => { onImport(); onClose(); }} autoFocus className={big}><Download size={16} /> Import Inventory</button>
            </div>
          )}
        </div>
    </Sheet>
  );
}
