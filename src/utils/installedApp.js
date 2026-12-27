// Is this the installed app (home screen) rather than a browser tab?

// iPhone and iPad only: Safari sets navigator.standalone, no other browser has it.
export const isIosApp = () => window.navigator.standalone === true;

export const isInstalledApp = () => isIosApp() || !!window.matchMedia?.('(display-mode: standalone)').matches;

// Which steps to show in "Install App".
export function phoneKind(ua = navigator.userAgent) {
  return /iPhone|iPad|iPod/i.test(ua) ? 'ios' : 'android';
}

// Chrome on Android offers its own install dialog. The event comes early, so
// it is kept from the moment the site loads; promptInstall() opens the dialog
// and answers false when Chrome never offered it.
let offer = null;
window.addEventListener('beforeinstallprompt', (e) => {
  // On phones we ask from the account menu; computers keep Chrome's own icon.
  if (!/Android/i.test(navigator.userAgent)) return;
  e.preventDefault();
  offer = e;
});

export const canPromptInstall = () => !!offer;
export async function promptInstall() {
  if (!offer) return false;
  const e = offer;
  offer = null; // an offer can be used once
  await e.prompt();
  return true;
}
