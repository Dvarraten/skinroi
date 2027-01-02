import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConnectExtensionButton, ConnectExtensionProvider } from './ConnectExtension';
import { themes } from '../themes/themes';

const CODE = 'ABCD-2345';
let answer;
let onConnected;
let onImport;
let takesCode; // the extension's answer to a code from the page, null = none
const FREE = { connected: false };

const openPopup = (extension = null) => {
  render(
    <ConnectExtensionProvider theme={themes.dark} signedIn extension={extension} onConnected={onConnected} onImport={onImport}>
      <ConnectExtensionButton theme={themes.dark} />
    </ConnectExtensionProvider>,
  );
  if (!screen.queryByRole('dialog')) fireEvent.click(screen.getByRole('button', { name: /the extension/ }));
};
const isAt = (title) => expect(screen.getByRole('listitem', { current: 'step' }).textContent).toMatch(title);
// The popup asks every 2 s; findBy moves the fake clock along.
const later = (text) => screen.findByText(text, {}, { timeout: 5000 });

beforeEach(() => {
  jest.useFakeTimers();
  sessionStorage.clear();
  takesCode = null;
  onConnected = jest.fn();
  onImport = jest.fn();
  answer = { connected: null, pending: { claimed: false } };
  global.fetch = jest.fn(async (url, opts) => ({ ok: true, json: async () => (opts?.method === 'POST' ? { code: CODE } : answer) }));
});
// What extension/src/content/present.js does.
const extensionHears = (event) => {
  if (event.data?.type !== 'skinroi-connect' || takesCode === null) return;
  if (takesCode) answer = { connected: {}, pending: { claimed: event.data.code === CODE } };
  fireEvent(window, new MessageEvent('message', { source: window, data: { type: 'skinroi-connect-result', ok: takesCode } }));
};
beforeEach(() => window.addEventListener('message', extensionHears));
afterEach(() => {
  window.removeEventListener('message', extensionHears);
  jest.useRealTimers();
  delete document.documentElement.dataset.skinroiExtension;
});

test('starts with the install, without asking for a code yet', () => {
  openPopup();
  isAt(/Install the extension/);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/Open Chrome Web Store/));
  expect(sessionStorage.getItem('skinroi-installing-extension')).toBe('1');
});

test('opens by itself after the reload, on the code step once installed', async () => {
  sessionStorage.setItem('skinroi-installing-extension', '1');
  document.documentElement.dataset.skinroiExtension = '0.9.1';
  openPopup();
  expect(await later(CODE)).toBeTruthy();
  isAt(/Copy your code/);
  expect(sessionStorage.getItem('skinroi-installing-extension')).toBeNull();
});

test('copying moves on, and the claimed code finishes it', async () => {
  document.documentElement.dataset.skinroiExtension = '0.9.1';
  openPopup();
  await later(CODE);
  fireEvent.click(screen.getByText('Copy code'));
  isAt(/Paste it/);
  answer = { connected: {}, pending: { claimed: true } };
  expect(await later("You're connected")).toBeTruthy();
  expect(onConnected).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Import Inventory'));
  expect(onImport).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('another computer being connected does not count, and an expired code can be renewed', async () => {
  document.documentElement.dataset.skinroiExtension = '0.9.1';
  openPopup({ connected: true });
  await later(CODE);
  expect(screen.getByText(/disconnects your other computer/)).toBeTruthy();
  answer = { connected: { lastSeen: 1 }, pending: { claimed: false } };
  const before = fetch.mock.calls.length;
  await waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(before), { timeout: 5000 });
  expect(screen.queryByText("You're connected")).toBeNull();
  answer = { connected: { lastSeen: 1 }, pending: null };
  expect(await later('The code expired.')).toBeTruthy();
  fireEvent.click(screen.getByText('Get a new code'));
  expect(await later(CODE)).toBeTruthy();
});

test('a new extension connects by itself, without a code to copy', async () => {
  takesCode = true;
  document.documentElement.dataset.skinroiExtension = '0.9.7';
  openPopup(FREE);
  expect(await later("You're connected")).toBeTruthy();
  expect(screen.queryByText('Copy code')).toBeNull();
  expect(onConnected).toHaveBeenCalledTimes(1);
});

test('it asks before disconnecting another computer, and waits until it knows', async () => {
  takesCode = true;
  document.documentElement.dataset.skinroiExtension = '0.9.7';
  openPopup(null); // the server hasn't answered yet
  await waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(1), { timeout: 5000 });
  expect(onConnected).not.toHaveBeenCalled();
  expect(await screen.findByText(/disconnects your other computer/, {}, { timeout: 12000 })).toBeTruthy();
  fireEvent.click(screen.getByText('Connect'));
  expect(await later("You're connected")).toBeTruthy();
});

test('when the extension refuses, the code can still be copied', async () => {
  takesCode = false;
  document.documentElement.dataset.skinroiExtension = '0.9.7';
  openPopup(FREE);
  expect(await later('Copy code')).toBeTruthy();
  expect(screen.getByText(CODE)).toBeTruthy();
});
