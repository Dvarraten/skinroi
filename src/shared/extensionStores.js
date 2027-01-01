// Where the browser extension is installed from. Every link to it uses these, in the app
// (utils/extension.js) and on the public pages (api/_lib/skin-pages/portfolio.js).
export const EXTENSION_STORES = {
  chrome: {
    browser: 'Chrome',
    name: 'Chrome Web Store',
    host: 'chromewebstore.google.com',
    url: 'https://chromewebstore.google.com/detail/skinroi-sync-cs2-trade-tr/kddpghplmdeckgpkjiholiclliedoede',
  },
  firefox: {
    browser: 'Firefox',
    name: 'Firefox Add-ons',
    host: 'addons.mozilla.org',
    url: 'https://addons.mozilla.org/addon/skinroi-sync-cs2-trade-tracker/',
  },
};
