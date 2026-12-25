// Is the SkinROI extension installed in this browser? Its content script
// (extension/src/content/present.js, from 0.8.2) leaves its version on <html>
// before the page's own code runs. The server only knows that the account has
// a paired extension somewhere, which may be on another computer.

export const EXTENSION_MIN_VERSION = '0.8.2';

// Chrome Web Store link once the extension is published.
export const EXTENSION_STORE_URL = process.env.REACT_APP_EXTENSION_URL || '';
// Where to get it: the store, else the folder on GitHub with install steps.
export const EXTENSION_PAGE_URL = EXTENSION_STORE_URL || 'https://github.com/Dvarraten/skinroi/tree/main/extension';

export const extensionVersionHere = () => document.documentElement.dataset.skinroiExtension || null;

// Phones and tablets can't install it, so they are never told to.
export function canInstallExtension(nav = navigator) {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '')) return false;
  // iPadOS says it is a Mac.
  return !(/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1);
}

export const extensionMissingHere = () => canInstallExtension() && !extensionVersionHere();
