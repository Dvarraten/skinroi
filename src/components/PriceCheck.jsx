// "Is this price right?" in place of the Add / Mark sold button, after a click
// with a price that is far from what the skin costs (utils/priceCheck.js).
import React, { useRef, useState } from 'react';
import { priceQuestion } from '../utils/priceCheck';

const WAIT_MS = 1500;
const inTime = (promise) => Promise.race([promise, new Promise((done) => { setTimeout(() => done(null), WAIT_MS); })]);

// check(price, ref, go) runs go() when the price looks right, else asks. `ref`
// is { usd, from }, null, or a promise of one: a slow answer counts as null, so
// the check never holds the click up. A question goes away when the price changes.
export function usePriceCheck() {
  const [asked, setAsked] = useState(null);
  const busy = useRef(false);
  return {
    async check(price, ref, go) {
      if (busy.current) return;
      busy.current = true;
      const question = priceQuestion(price, ref instanceof Promise ? await inTime(ref) : ref);
      busy.current = false;
      if (question) setAsked({ price, question, go });
      else go();
    },
    // The open question for the price now in the field.
    questionFor: (price) => (asked && asked.price === price ? asked : null),
    close: () => setAsked(null),
  };
}

export default function PriceQuestion({ theme, asked, onClose, confirmLabel = 'Add anyway' }) {
  const button = 'flex-1 h-8 px-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap';
  return (
    <div role="alert" className="fade-in flex flex-col gap-2">
      <p className={`text-[12px] leading-snug ${theme.text}`}>{asked.question}</p>
      <div className="flex gap-1.5">
        <button type="button" autoFocus onClick={onClose} className={`${button} ${theme.soft}`}>Change</button>
        <button
          type="button"
          onClick={() => { onClose(); asked.go(); }}
          className={`${button} ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
