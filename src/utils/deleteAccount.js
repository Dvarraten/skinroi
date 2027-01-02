// Delete account, the browser's part (the server's is api/_lib/delete-account.js).
import { forgetPictures } from './savedPictures';

const NOTICE_KEY = 'skinroi-account-deleted';

export async function deleteAccount() {
  const r = await fetch('/api/auth/me', { method: 'DELETE' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}

// What this browser remembers goes too: a portfolio from guest mode would otherwise
// be moved into a new account. Only the theme stays, it says nothing about anyone.
export function forgetBrowser() {
  forgetPictures();
  try {
    const theme = localStorage.getItem('cs2-theme');
    localStorage.clear();
    if (theme) localStorage.setItem('cs2-theme', theme);
    sessionStorage.clear();
    sessionStorage.setItem(NOTICE_KEY, '1');
  } catch { /* private mode */ }
}

// A full page load, so nothing still in memory can be saved again.
export function leaveDeletedAccount() {
  forgetBrowser();
  window.location.replace('/');
}

// True once, on the page load after the deletion.
export function takeDeletedNotice() {
  try {
    const on = sessionStorage.getItem(NOTICE_KEY) === '1';
    sessionStorage.removeItem(NOTICE_KEY);
    return on;
  } catch { return false; }
}
