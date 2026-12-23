// First run: opens a visible browser with the worker's own profile so you can
// sign in to csfloat.com (via Steam) once. Cookies stay in worker/.profile and
// the worker reuses them headless. Close the window when you're done.
//   npm run login         the account for Snipes and sell prices
//   npm run watch:login   the account for the listing watch (worker/.profile-watch)

import { chromium } from 'playwright';
import { config, PROFILE_DIR, WATCH_PROFILE_DIR } from './config.js';
import { launchOptions } from './browser.js';

const watch = process.argv.includes('--watch');
const context = await chromium.launchPersistentContext(watch ? WATCH_PROFILE_DIR : PROFILE_DIR, launchOptions({ headless: false }));
const page = context.pages()[0] || (await context.newPage());
await page.goto(`${config.csfloatOrigin}/`);
console.log(`Sign in to CSFloat${watch ? ' with your SECOND account' : ''} in the window (top right, "Sign in through Steam").`);
console.log('Close the browser window when you see your avatar. The login is saved on this computer.');
await new Promise((resolve) => context.on('close', resolve));
console.log(`Saved. Start with: ${watch ? 'npm run watch' : 'npm start'}`);
