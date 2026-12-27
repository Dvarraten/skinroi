// Sends dismissed trades to the server, one request at a time. The server reads
// the whole pending list, takes the entries out and writes it back, so two
// requests at once undo each other: a swap's received skins went away while the
// given ones came back to Outgoing. Everything added in the same turn, or while
// a request is out, goes together in the next one.
//
// `post(entries)` sends [{ assetid, type }] and must not throw.
export function createDismissQueue(post) {
  let waiting = [];
  let busy = false;

  const run = async () => {
    if (busy) return;
    busy = true;
    while (waiting.length) {
      const batch = waiting;
      waiting = [];
      await post(batch);
    }
    busy = false;
  };

  return {
    add(entries) {
      waiting.push(...entries);
      Promise.resolve().then(run);
    },
    // The tab is closing: there is no later, so don't wait for a request that is out.
    flush() {
      if (!waiting.length) return;
      const batch = waiting;
      waiting = [];
      post(batch);
    },
  };
}
