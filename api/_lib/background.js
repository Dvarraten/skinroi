// Work that goes on after the answer has been sent. Vercel freezes a function once it has
// answered, unless the work is handed to it with waitUntil. This is what `waitUntil` in
// @vercel/functions does, without adding the package to all 12 functions.
//
// Returns false where that isn't possible (`vercel dev`, tests): the caller then waits.
export function inBackground(promise) {
  const context = global[Symbol.for('@vercel/request-context')]?.get?.();
  if (typeof context?.waitUntil !== 'function') return false;
  context.waitUntil(promise);
  return true;
}
