import { act, render, screen } from '@testing-library/react';
import { usePageRoute } from '../hooks/usePageRoute';
import { useBackCloses } from '../hooks/useBackCloses';
import { useState } from 'react';

// Long enough for the held-back history work and jsdom's own step back.
const wait = () => act(() => new Promise((r) => setTimeout(r, 60)));
const click = async (name) => { act(() => screen.getByText(name).click()); };
const back = async () => { window.history.back(); await wait(); };

function Popup({ name, onClose, children }) {
  useBackCloses(true, onClose);
  return <div>{name}<button onClick={onClose}>close {name}</button>{children}</div>;
}

function App() {
  const [page, openPage] = usePageRoute();
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState(false);
  return (
    <div>
      <p>page:{page || 'portfolio'}</p>
      <button onClick={() => openPage('snipes')}>go snipes</button>
      <button onClick={() => openPage('settings')}>go settings</button>
      <button onClick={() => setMenu(true)}>open menu</button>
      {menu && (
        <Popup name="menu" onClose={() => setMenu(false)}>
          <button onClick={() => { setMenu(false); setDialog(true); }}>edit</button>
          <button onClick={() => setDialog(true)}>nested</button>
          <button onClick={() => { setMenu(false); openPage('settings'); }}>settings</button>
        </Popup>
      )}
      {dialog && <Popup name="dialog" onClose={() => setDialog(false)} />}
    </div>
  );
}

const shown = (text) => !!screen.queryByText(text);
const overlay = () => window.history.state?.overlay || 0;

async function openSnipes() {
  window.history.pushState(null, '', '/');
  render(<App />);
  await wait();
  await click('go snipes');
  await wait();
}

test('Back closes the popup first, then leaves the page', async () => {
  await openSnipes();
  await click('open menu');
  await wait();
  expect(overlay()).toBe(1);
  await back();
  expect(shown('close menu')).toBe(false);
  expect(shown('page:snipes')).toBe(true);
  await back();
  expect(shown('page:portfolio')).toBe(true);
  expect(window.location.pathname).toBe('/');
});

test('popups on top of each other close one at a time', async () => {
  await openSnipes();
  await click('open menu');
  await wait();
  await click('nested');
  await wait();
  expect(overlay()).toBe(2);
  await back();
  expect(shown('close dialog')).toBe(false);
  expect(shown('close menu')).toBe(true);
  await back();
  expect(shown('close menu')).toBe(false);
  expect(shown('page:snipes')).toBe(true);
});

test('a popup closed by hand leaves no extra step', async () => {
  await openSnipes();
  await click('open menu');
  await wait();
  await click('close menu');
  await wait();
  expect(overlay()).toBe(0);
  await back();
  expect(shown('page:portfolio')).toBe(true);
});

test('a menu that opens a dialog hands its step over', async () => {
  await openSnipes();
  await click('open menu');
  await wait();
  await click('edit');
  await wait();
  expect(overlay()).toBe(1);
  await back();
  expect(shown('close dialog')).toBe(false);
  expect(shown('page:snipes')).toBe(true);
});

test('opening a page from a menu, then Back, returns to the page before', async () => {
  await openSnipes();
  await click('open menu');
  await wait();
  await click('settings');
  await wait();
  expect(window.location.pathname).toBe('/settings');
  await back();
  expect(shown('page:snipes')).toBe(true);
  expect(shown('close menu')).toBe(false);
  expect(window.location.pathname).toBe('/snipes');
});

test('opening a page while the closed popup is still being stepped back', async () => {
  await openSnipes();
  const go = jest.spyOn(window.history, 'go');
  await click('open menu');
  await wait();
  await click('close menu');
  await act(async () => { while (!go.mock.calls.length) await new Promise((r) => setTimeout(r, 0)); });
  await click('go settings');
  await wait();
  expect(shown('page:settings')).toBe(true);
  expect(window.location.pathname).toBe('/settings');
  await back();
  expect(shown('page:snipes')).toBe(true);
  go.mockRestore();
});
