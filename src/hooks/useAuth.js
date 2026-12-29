// Fetches the current Steam session from /api/auth/me on mount. Provides
// login (redirects to Steam OpenID) and logout actions.
import { useState, useEffect } from 'react';
import { steamLoginUrl } from '../utils/siteStats';
import { earlyFetch, markSignedIn, rememberAccount } from '../utils/earlyFetch';

export function useAuth() {
  const [user, setUser] = useState(undefined); // undefined = still loading

  useEffect(() => {
    earlyFetch('/api/auth/me')
      .then(r => r.json())
      .then(({ user, error }) => {
        if (!error) { markSignedIn(!!user); rememberAccount(user); }
        setUser(user || null);
      })
      .catch(() => setUser(null));
  }, []);

  const login = () => { window.location.href = steamLoginUrl(); };

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    markSignedIn(false);
    rememberAccount(null);
    setUser(null);
  };

  return { user, login, logout, loading: user === undefined };
}
