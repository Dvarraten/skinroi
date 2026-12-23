// Starts the listing watch when you sign in to Windows.
//   npm run watch:autostart          turn it on
//   npm run watch:autostart -- off   turn it off
// A small .cmd in the user's own Startup folder: unlike a scheduled task that
// needs no administrator. It opens watch-loop.cmd in a minimised window.

import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WORKER_DIR } from './config.js';

export function startupScript(workerDir) {
  // In a .cmd file a % in a path has to be doubled, and a backslash before
  // the closing quote would swallow it.
  const dir = workerDir.replace(/[\\/]+$/, '').replace(/%/g, '%%');
  return ['@echo off', 'chcp 65001 >nul', `start "CSFloat watch" /min /d "${dir}" cmd /c watch-loop.cmd`, ''].join('\r\n');
}

function main() {
  if (process.platform !== 'win32' || !process.env.APPDATA) {
    console.error('This only works on Windows.');
    process.exit(1);
  }
  const folder = join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
  const file = join(folder, 'SkinROI CSFloat watch.cmd');
  if (process.argv.includes('off')) {
    rmSync(file, { force: true });
    console.log('Autostart is off. A watch that is running now keeps going until you close its window.');
    return;
  }
  writeFileSync(file, startupScript(WORKER_DIR));
  console.log('Autostart is on: the watch starts in a minimised window the next time you sign in to Windows.');
  console.log(`File: ${file}`);
  console.log('Turn it off with: npm run watch:autostart -- off');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
