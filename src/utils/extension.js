// Is the SkinROI extension installed in this browser? Its content script
// (extension/src/content/present.js, from 0.8.2) leaves its version on <html>
// before the page's own code runs. The server only knows that the account has
// a paired extension somewhere, which may be on another computer.

import { EXTENSION_STORES } from '../shared/extensionStores';

export const EXTENSION_MIN_VERSION = '0.8.2';

// The store for this browser. Chrome's also serves Edge, Opera and Brave.
export const extensionStore = (nav = navigator) => (
  /Firefox\//.test(nav.userAgent || '') ? EXTENSION_STORES.firefox : EXTENSION_STORES.chrome
);

export const extensionVersionHere = () => document.documentElement.dataset.skinroiExtension || null;

// From this version the extension takes the code straight from the page (present.js).
const CONNECTS_FROM = [0, 9, 7];
export function connectsItself(version = extensionVersionHere()) {
  const have = String(version || '').split('.').map(Number);
  const i = CONNECTS_FROM.findIndex((n, at) => (have[at] || 0) !== n);
  return !!version && (i === -1 || (have[i] || 0) > CONNECTS_FROM[i]);
}

// Hands the code to the extension in this browser. False when it couldn't connect or didn't
// answer, as when it was updated after the page was opened: the code can still be pasted.
const CONNECT_TIMEOUT_MS = 15_000;
export function handOverCode(code) {
  return new Promise((resolve) => {
    const finish = (ok) => {
      clearTimeout(timer);
      window.removeEventListener('message', onAnswer);
      resolve(ok);
    };
    const onAnswer = (event) => {
      if (event.source === window && event.data?.type === 'skinroi-connect-result') finish(!!event.data.ok);
    };
    const timer = setTimeout(() => finish(false), CONNECT_TIMEOUT_MS);
    window.addEventListener('message', onAnswer);
    window.postMessage({ type: 'skinroi-connect', code }, window.location.origin);
  });
}

// Phones and tablets can't install it, so they are never told to.
export function canInstallExtension(nav = navigator) {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '')) return false;
  // iPadOS says it is a Mac.
  return !(/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1);
}

export const extensionMissingHere = () => canInstallExtension() && !extensionVersionHere();
