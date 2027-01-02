// Runs on SkinROI's own pages only. It tells them that the extension is installed in this
// browser, and which version (src/utils/extension.js on the site reads it), and passes on the
// code when the user presses Connect there, so that nobody has to copy and paste it. It reads
// nothing else from the page; the secret the code gives never comes back to it.
document.documentElement.dataset.skinroiExtension = chrome.runtime.getManifest().version;

window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (event.data?.type !== 'skinroi-connect') return;
  const answer = (ok) => window.postMessage({ type: 'skinroi-connect-result', ok }, window.location.origin);
  try {
    chrome.runtime.sendMessage({ type: 'connect', code: String(event.data.code || '') }, (res) => {
      answer(!chrome.runtime.lastError && !!res?.ok);
    });
  } catch {
    answer(false); // the extension was updated or removed after this page was opened
  }
});
