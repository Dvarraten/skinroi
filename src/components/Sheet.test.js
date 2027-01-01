import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Sheet, { SheetHeader } from './Sheet';
import { Select } from './ui';
import { useDialog } from '../hooks/useDialog';
import { themes } from '../themes/themes';

const theme = themes.dark;
const OPTIONS = [{ value: 15, label: '15 min' }, { value: 60, label: '1 h' }];

function Box({ onClose }) {
  const dialogRef = useDialog(onClose);
  const [value, setValue] = useState(15);
  return (
    <Sheet theme={theme} dialogRef={dialogRef} onClose={onClose} side="right" aria-labelledby="t">
      <SheetHeader theme={theme} id="t" title="Filters" onClose={onClose} />
      <Select theme={theme} ariaLabel="Seen within" value={value} onChange={setValue} options={OPTIONS} />
    </Sheet>
  );
}

test('a dropdown in a sheet lies outside it, so nothing cuts it off, and picking keeps the sheet', () => {
  const onClose = jest.fn();
  render(<Box onClose={onClose} />);
  const field = screen.getByRole('button', { name: 'Seen within' });
  fireEvent.click(field);
  const option = screen.getByRole('option', { name: '1 h' });
  expect(screen.getByRole('dialog', { name: 'Filters' }).contains(option)).toBe(false);
  const row = within(option).getByRole('button');
  fireEvent.mouseDown(row);
  fireEvent.click(row);
  expect(field.textContent).toBe('1 h');
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test('Escape closes the dropdown first, then the sheet; a click beside it closes it too', () => {
  const onClose = jest.fn();
  render(<Box onClose={onClose} />);
  const field = screen.getByRole('button', { name: 'Seen within' });
  fireEvent.click(field);
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  // eslint-disable-next-line testing-library/no-node-access
  fireEvent.mouseDown(screen.getByRole('dialog').parentElement);
  expect(onClose).toHaveBeenCalledTimes(2);
});
