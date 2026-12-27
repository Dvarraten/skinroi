// While `open`, the browser's Back button (or a phone's back gesture) closes
// this popup instead of leaving the page. Give every dialog, menu and popover
// one; the history part is in utils/overlayHistory.js.
import { useEffect, useRef } from 'react';
import { addPopup } from '../utils/overlayHistory';

export function useBackCloses(open, close) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => (open ? addPopup(() => latest.current()) : undefined), [open]);
}
