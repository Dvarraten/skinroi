// Feedback kit: toasts (with Undo), a confirm dialog and a spinner, in the
// site's monochrome look. Rules live in DESIGN.md ("Feedback"):
// - every action that changes the portfolio answers with a toast;
// - removing something happens at once and offers Undo instead of asking first;
// - only steps that can't be undone (disconnect, revoke) ask with a dialog.
// Pages call useFeedback() -> { toast, confirm }.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Info, Loader2, X } from 'lucide-react';
import { LOSS_COLOR } from '../themes/themes';
import { useBackCloses } from '../hooks/useBackCloses';

export const FeedbackContext = createContext(null);

const TOAST_MS = 4000;
const TOAST_WITH_ACTION_MS = 6000;
// "Added …": the item already flew to its place, so a glance is enough.
const BRIEF_MS = 2000;
const BRIEF_WITH_ACTION_MS = 3000;
const EXIT_MS = 140; // matches .toast-out in index.css
const MAX_TOASTS = 3;

let nextToastId = 1;

// Toast + dialog state for the app root. App calls it once, puts `api` in
// <FeedbackContext.Provider> and renders `layer(theme)` next to its pages, so
// App's own handlers can toast too (they can't read a provider they render).
export function useFeedbackRoot() {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  const remove = useCallback((id) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), EXIT_MS);
  }, []);

  // { onGone, shown } by toast id: run once the toast has been on screen and left.
  const goneRef = useRef(new Map());
  useEffect(() => {
    for (const [id, waiting] of [...goneRef.current]) {
      if (toasts.some((t) => t.id === id)) { waiting.shown = true; continue; }
      if (!waiting.shown) continue;
      goneRef.current.delete(id);
      waiting.onGone();
    }
  }, [toasts]);

  // toast('Item deleted') or toast({ message, tone, action: { label, onClick }, onGone, brief }).
  // tone: 'success' (default), 'error' or 'info'. brief: gone in half the time. onGone runs when the toast is
  // gone for any reason (timed out, closed, pushed out, or its action was used),
  // for work that waits until Undo is no longer possible.
  const toast = useCallback((opts) => {
    const t = typeof opts === 'string' ? { message: opts } : opts;
    const id = nextToastId++;
    if (t.onGone) goneRef.current.set(id, { onGone: t.onGone, shown: false });
    setToasts((list) => [...list.slice(-(MAX_TOASTS - 1)), { tone: 'success', ...t, id }]);
    return id;
  }, []);

  // await confirm({ title, text, confirmLabel, danger }) -> true / false.
  const confirm = useCallback((opts) => new Promise((resolve) => {
    setConfirmState({ ...opts, resolve });
  }), []);

  const closeConfirm = useCallback((result) => {
    setConfirmState((s) => { s?.resolve(result); return null; });
  }, []);

  const api = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  const layer = (theme) => (
    <>
      <div
        aria-live="polite"
        className="fixed z-[80] left-1/2 -translate-x-1/2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 flex flex-col items-center gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((t) => (
          <ToastRow key={t.id} toast={t} theme={theme} onRemove={remove} />
        ))}
      </div>
      {confirmState && <ConfirmDialog theme={theme} {...confirmState} onClose={closeConfirm} />}
    </>
  );

  return { api, layer };
}

// Outside the provider (tests, isolated renders) the calls do nothing, and
// confirm falls back to the browser's own dialog so a guard still guards.
const FALLBACK = {
  toast: () => 0,
  confirm: (opts) => Promise.resolve(window.confirm(opts?.title || 'Are you sure?')),
};

export function useFeedback() {
  return useContext(FeedbackContext) || FALLBACK;
}

function ToastRow({ toast, theme, onRemove }) {
  const { id, message, tone, action, brief, leaving } = toast;
  const [paused, setPaused] = useState(false);
  const onClose = useCallback(() => onRemove(id), [onRemove, id]);

  useEffect(() => {
    if (paused || leaving) return undefined;
    const timer = setTimeout(onClose, brief
      ? (action ? BRIEF_WITH_ACTION_MS : BRIEF_MS)
      : (action ? TOAST_WITH_ACTION_MS : TOAST_MS));
    return () => clearTimeout(timer);
  }, [paused, leaving, action, brief, onClose]);

  const Icon = tone === 'error' ? AlertCircle : tone === 'info' ? Info : Check;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      // Only a real mouse pauses it: a tap has no "leave", so it would stay for good.
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPaused(true); }}
      onPointerLeave={() => setPaused(false)}
      className={`pointer-events-auto flex items-center gap-2.5 w-full min-h-11 pl-3.5 pr-1.5 py-1.5 rounded-xl border shadow-[0_8px_24px_-8px_rgba(0,0,0,0.35)] ${theme.panel} ${theme.panelBorder} ${leaving ? 'toast-out' : 'toast-in'}`}
    >
      <Icon
        size={15}
        className={`shrink-0 ${tone === 'error' ? '' : theme.text}`}
        style={tone === 'error' ? { color: LOSS_COLOR } : undefined}
      />
      <span className={`flex-1 min-w-0 text-[13px] leading-snug ${theme.text}`}>{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => { action.onClick(); onClose(); }}
          className={`shrink-0 px-2.5 h-8 rounded-lg text-[13px] font-medium ${theme.text} ${theme.itemHoverBg}`}
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onClose}
        className={`shrink-0 h-8 w-8 inline-flex items-center justify-center rounded-lg ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
      >
        <X size={14} />
      </button>
    </div>
  );
}

// Centered dialog for steps that can't be undone. Escape or a click outside
// cancels; the confirm button has focus so Enter confirms.
function ConfirmDialog({ theme, title, text, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onClose }) {
  const confirmRef = useRef(null);
  useBackCloses(true, () => onClose(false));

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(false); }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className={`dialog-in w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${theme.panel} ${theme.panelBorder}`}
      >
        <h2 id="confirm-title" className={`text-[15px] font-semibold ${theme.text}`}>{title}</h2>
        {text && <p className={`mt-1.5 text-[13px] leading-relaxed ${theme.subtext}`}>{text}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onClose(false)}
            className={`px-3.5 h-9 rounded-lg border text-[13px] font-medium ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`}
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onClose(true)}
            className={`px-3.5 h-9 rounded-lg text-[13px] font-medium ${danger ? 'bg-red-500/90 text-white hover:bg-red-500' : theme.primary}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// Small spinner for buttons that wait on the network. Keeps the button's
// width when it replaces the icon, so the label doesn't jump.
export function Spinner({ size = 14, className = '' }) {
  return <Loader2 size={size} className={`animate-spin shrink-0 ${className}`} aria-hidden="true" />;
}

// Shared empty state: icon in a soft circle, a title and one line of help.
export function EmptyState({ theme, icon: Icon, title, text, action, className = 'py-20' }) {
  return (
    <div className={`fade-in flex flex-col items-center justify-center text-center gap-2 ${className}`}>
      {Icon && (
        <span className={`h-11 w-11 rounded-full inline-flex items-center justify-center bg-zinc-500/10 ${theme.subtext}`}>
          <Icon size={18} />
        </span>
      )}
      <p className={`text-sm font-medium ${theme.text}`}>{title}</p>
      {text && <p className={`text-[13px] max-w-xs ${theme.subtext}`}>{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
