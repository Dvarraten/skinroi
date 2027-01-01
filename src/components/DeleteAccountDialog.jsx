// Settings → Delete account. Undo can't bring this back, so the button works
// only once the word is typed, and the CSV export is one click away.
import React, { useCallback, useState } from "react";
import { AlertCircle, Download } from "lucide-react";
import { Field, Input } from "./ui";
import { Spinner } from "./feedback";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
import { useDialog } from "../hooks/useDialog";
import { deleteAccount } from "../utils/deleteAccount";

const WORD = "DELETE";
const ERASED = [
  "Your portfolio, sales, deposits and withdrawals, and value history",
  "Settings, linked marketplace keys and your Public Collection",
  "The extension's connection and the trades it has sent",
];

export default function DeleteAccountDialog({ theme, itemCount, onExport, onClose, onDeleted }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ready = typed.trim().toUpperCase() === WORD;
  // Once it is sent there is nothing to cancel.
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const dialogRef = useDialog(close);

  const submit = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await deleteAccount();
      onDeleted();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Sheet theme={theme} onClose={close} size="sm:max-w-md" as="form" dialogRef={dialogRef} aria-labelledby="delete-account-title" onSubmit={submit}>
        <SheetHeader theme={theme} id="delete-account-title" title="Delete your account?" onClose={close} />

        <div className={`min-h-0 overflow-y-auto p-4 flex flex-col gap-4 ${panelInset(theme)}`}>
          <div className={`text-[13px] leading-relaxed ${theme.textSecondary}`}>
            <p>This erases, for good:</p>
            <ul className="mt-1.5 pl-4 list-disc space-y-1">
              {ERASED.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <p className="mt-2.5">
              Backup copies are gone within 30 days. Your Steam account isn't affected. If you use the
              extension, remove it from your browser yourself.
            </p>
          </div>

          {itemCount > 0 && (
            <div className={`flex items-center justify-between gap-4 pt-3.5 border-t ${theme.cardBorder}`}>
              <p className={`text-[12px] leading-snug ${theme.subtext}`}>Want to keep a copy of your {itemCount} item{itemCount === 1 ? "" : "s"}?</p>
              <button type="button" onClick={onExport} className={`shrink-0 inline-flex items-center gap-2 h-8 px-3 rounded-lg border text-[12px] font-medium ${theme.cardBorder} ${theme.textSecondary} ${theme.itemHoverBg}`}>
                <Download size={13} /> Export CSV
              </button>
            </div>
          )}

          <Field theme={theme} label={`Type ${WORD} to confirm`}>
            <Input theme={theme} value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label={`Type ${WORD} to confirm`} />
          </Field>
          {failed && (
            <p role="alert" className="flex items-start gap-1.5 text-[12px] text-loss">
              <AlertCircle size={13} className="shrink-0 mt-0.5" />
              The account couldn't be deleted. Check your connection and try again.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 px-1.5 pt-2.5 pb-1.5">
          <button type="button" onClick={close} disabled={busy} className={`h-9 coarse:h-11 px-3.5 rounded-btn text-[13px] font-medium disabled:opacity-40 ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`}>
            Cancel
          </button>
          <button type="submit" disabled={!ready || busy} className="inline-flex items-center gap-2 h-9 coarse:h-11 px-4 rounded-btn text-[13px] font-medium bg-red-500/90 text-white hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed">
            {busy && <Spinner size={13} />} Delete account
          </button>
        </div>
    </Sheet>
  );
}
