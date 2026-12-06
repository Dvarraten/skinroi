// Runs on the SkinROI site. The owner's Forum post page posts its latest
// title + body (and the reminder interval) with window.postMessage; this
// script keeps them in chrome.storage.local for the Steam forum filler and
// tells the background worker to set the reminder alarm. It answers with a
// "ready" message so the page can show that the extension is there.
(() => {
  const MAX_TITLE = 200;
  const MAX_BODY = 20000;
  const INTERVALS = [0, 60, 120, 240];

  const announce = () => window.postMessage({ source: 'skinroi-ext', type: 'forumReady' }, location.origin);

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== 'skinroi-site') return;
    if (msg.type === 'forumHello') { announce(); return; }
    if (msg.type !== 'forumPost') return;
    const title = typeof msg.title === 'string' ? msg.title.slice(0, MAX_TITLE) : '';
    const body = typeof msg.body === 'string' ? msg.body.slice(0, MAX_BODY) : '';
    const remindMinutes = INTERVALS.includes(msg.remindMinutes) ? msg.remindMinutes : 0;
    if (!body) return;
    chrome.storage.local.set({ forumPost: { title, body, savedAt: Date.now() } });
    chrome.runtime.sendMessage({ type: 'forumReminder', minutes: remindMinutes }).catch(() => {});
  });

  announce();
})();
