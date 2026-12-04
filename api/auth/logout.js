// POST /api/auth/logout — revokes this session server-side (a copied cookie
// stops working too) and clears the cookie.
import { clearSessionCookie, revokeSession } from '../_lib/auth.js';
import { withSentry } from '../_lib/sentry.js';

async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  try {
    await revokeSession(req);
  } catch (err) {
    // Still clear the cookie; the session just can't be revoked right now.
    console.warn('[auth] revoke failed:', err?.message || err);
  }
  clearSessionCookie(res);
  return res.json({ ok: true });
}

export default withSentry(handler);
