// The sites the extension can't work without: Steam and SkinROI. Firefox (and
// Chrome's "on click" site access) lets the user switch a site off at any
// time, and every call then fails like a network error. The popup asks for
// them back (permissions.request needs a click). CSFloat is not on the list:
// trades sync without it.
import { DEFAULT_BASE_URL } from './config.js';

const NEEDED = ['https://steamcommunity.com/*', 'https://api.steampowered.com/*'];

export async function hasSiteAccess(baseUrl = DEFAULT_BASE_URL) {
  try {
    return await chrome.permissions.contains({ origins: [...NEEDED, `${new URL(baseUrl).origin}/*`] });
  } catch {
    return true; // can't tell: let the calls themselves say what is wrong
  }
}

// Call straight from a click. Asks for every site in the manifest.
export function requestSiteAccess() {
  return chrome.permissions.request({ origins: chrome.runtime.getManifest().host_permissions });
}
