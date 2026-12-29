// The portfolio's first requests, sent before React has rendered. Without this
// they wait for /api/auth/me to say who is signed in, although the server knows
// that from the session cookie anyway.
//
// The cookie can't be read from here (HttpOnly), so useAuth leaves a mark in
// this browser when somebody is signed in. Visitors without it send nothing.
const SIGNED_IN_KEY = 'skinroi-signed-in';
// An answer nobody has asked for by now is too old to use.
const MAX_AGE_MS = 15_000;

const waiting = new Map(); // url -> { at, promise }

export function markSignedIn(on) {
  try {
    if (on) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch { /* private mode */ }
}

// Who is signed in, for the sidebar on the public pages (public/skin-pages/page.js):
// they are the same for everybody, and asking the server on each of them costs Redis.
const ACCOUNT_KEY = 'skinroi-account';
export function rememberAccount(user) {
  try {
    if (user) localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ name: user.personaName, avatar: user.avatarUrl, owner: user.isAdmin || undefined }));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch { /* private mode */ }
}

export function wasSignedIn() {
  try { return localStorage.getItem(SIGNED_IN_KEY) === '1'; } catch { return false; }
}

export function startEarly(urls, now = Date.now()) {
  for (const url of urls) {
    const promise = fetch(url);
    promise.catch(() => {}); // whoever takes it deals with the error
    waiting.set(url, { at: now, promise });
  }
}

// fetch(url, init), or the answer already on its way. Each early answer is used once;
// a failed one is asked for again.
export function earlyFetch(url, init, now = Date.now()) {
  const early = waiting.get(url);
  waiting.delete(url);
  if (!early || now - early.at > MAX_AGE_MS) return fetch(url, init);
  return early.promise.then((r) => (r.ok ? r : fetch(url, init)), () => fetch(url, init));
}
