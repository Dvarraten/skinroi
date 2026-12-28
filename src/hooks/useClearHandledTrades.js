// Takes trades off Trades that the portfolio shows are already recorded: their
// dismiss never reached the server or was overwritten there (utils/tradeMatch.js).
import { useEffect } from 'react';
import { handledTrades } from '../utils/tradeMatch';

export function useClearHandledTrades({ enabled, pending, items, dismiss }) {
  useEffect(() => {
    if (!enabled) return;
    const { incoming, outgoing } = handledTrades(pending, items);
    if (incoming.length) dismiss(incoming, 'incoming');
    if (outgoing.length) dismiss(outgoing, 'outgoing');
  }, [enabled, pending, items, dismiss]);
}
