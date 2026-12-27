// Behaviour shared by the dialogs: Escape and Back close, Tab stays inside,
// and focus goes back to what opened it. Returns the ref for the dialog box.
import { useEffect, useRef } from 'react';
import { useBackCloses } from './useBackCloses';

export function useDialog(onClose) {
  const opener = useRef(document.activeElement);
  const dialogRef = useRef(null);
  useBackCloses(true, onClose);
  useEffect(() => {
    const from = opener.current;
    return () => { if (from?.isConnected) from.focus?.({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      // Menus are portaled to <body>, so Tab in one of them is left alone.
      if (e.key !== 'Tab' || !dialogRef.current?.contains(document.activeElement)) return;
      const list = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')];
      const edge = e.shiftKey ? list[0] : list[list.length - 1];
      if (document.activeElement !== edge && document.activeElement !== dialogRef.current) return;
      e.preventDefault();
      (e.shiftKey ? list[list.length - 1] : list[0])?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return dialogRef;
}
