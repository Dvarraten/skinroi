// Which setup notice (components/SetupNotice.jsx) to show above a page, if any.
import { canInstallExtension } from './extension';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const key = (kind, account) => `skinroi-notice-${kind}-${account || 'guest'}`;

export function snoozeNotice(kind, account) {
  try { localStorage.setItem(key(kind, account), String(Date.now())); } catch { /* it shows again next time */ }
}
const snoozed = (kind, account) => {
  try { return Date.now() - Number(localStorage.getItem(key(kind, account)) || 0) < WEEK_MS; } catch { return false; }
};

// "Get started" on Portfolio (OnboardingChecklist.jsx) is hidden once this is set.
export const onboardingKey = (steamId) => `skinroi-onboarding-done-${steamId}`;
const onboardingOpen = (steamId) => {
  try { return !localStorage.getItem(onboardingKey(steamId)); } catch { return true; }
};

const TRACKING_PAGES = ['home', null, 'sold', 'handleItems', 'analytics'];

// `extension` is null until the server has answered, so nothing flashes by.
export function setupNotice({ route, steamId, demo, loading, extension, tradesWaiting }) {
  if (loading || demo || !TRACKING_PAGES.includes(route)) return null;
  // Trades with nothing waiting asks for both itself.
  if (route === 'handleItems' && !tradesWaiting) return null;
  if (!steamId) return snoozed('sign-in') ? null : 'sign-in';
  // Phones can't install it.
  if (!extension || extension.connected || !canInstallExtension()) return null;
  // So does the checklist on Home and Portfolio, for the extension.
  if (['home', null, 'sold'].includes(route) && onboardingOpen(steamId)) return null;
  return snoozed('extension', steamId) ? null : 'extension';
}
