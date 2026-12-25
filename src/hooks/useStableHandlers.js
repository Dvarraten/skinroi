// The same functions on every render, always calling the latest version of each.
// Lets memo() components skip a render when only their handlers were recreated.
// The set of names has to stay the same.
import { useLayoutEffect, useRef, useState } from 'react';

export function useStableHandlers(handlers) {
  const latest = useRef(handlers);
  useLayoutEffect(() => { latest.current = handlers; });
  const [stable] = useState(() => Object.fromEntries(
    Object.keys(handlers).map((name) => [name, (...args) => latest.current[name]?.(...args)]),
  ));
  return stable;
}
