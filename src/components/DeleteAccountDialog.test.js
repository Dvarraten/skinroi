import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DeleteAccountDialog from './DeleteAccountDialog';
import { forgetBrowser, takeDeletedNotice } from '../utils/deleteAccount';
import { themes } from '../themes/themes';

const open = () => {
  const props = { onExport: jest.fn(), onClose: jest.fn(), onDeleted: jest.fn() };
  render(<DeleteAccountDialog theme={themes.dark} itemCount={3} {...props} />);
  return props;
};
const button = () => screen.getByRole('button', { name: 'Delete account' });
const type = (value) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });

test('deletes only once the word is typed', async () => {
  global.fetch = jest.fn(async () => ({ ok: true }));
  const { onDeleted } = open();
  expect(button().disabled).toBe(true);
  fireEvent.submit(screen.getByRole('dialog'));
  type('delet');
  expect(button().disabled).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  type('delete');
  fireEvent.click(button());
  await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  expect(fetch).toHaveBeenCalledWith('/api/auth/me', { method: 'DELETE' });
});

test('says so when it failed, and can be tried again', async () => {
  global.fetch = jest.fn(async () => ({ ok: false, status: 503 }));
  const { onDeleted } = open();
  type('DELETE');
  fireEvent.click(button());
  await screen.findByRole('alert');
  expect(onDeleted).not.toHaveBeenCalled();
  expect(button().disabled).toBe(false);
});

test('this browser forgets everything but the theme, and says it once', () => {
  localStorage.setItem('cs2-theme', 'light');
  localStorage.setItem('cs2-trading-items', '[{"id":1}]');
  localStorage.setItem('skinroi-signed-in', '1');
  forgetBrowser();
  expect(Object.keys(localStorage)).toEqual(['cs2-theme']);
  expect(takeDeletedNotice()).toBe(true);
  expect(takeDeletedNotice()).toBe(false);
});
