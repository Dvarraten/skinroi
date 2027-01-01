import { fireEvent, render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary';
import { themes } from '../themes/themes';

const Broken = () => { throw new Error('boom'); };

beforeEach(() => { jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { console.error.mockRestore(); });

test('shows the error page, and another page clears it', () => {
  const home = jest.fn();
  const page = (key, child) => <ErrorBoundary theme={themes.dark} resetKey={key} onHome={home}>{child}</ErrorBoundary>;
  const { rerender } = render(page('snipes', <Broken />));
  expect(screen.getByRole('alert').textContent).toContain('Something went wrong');
  expect(screen.getByText('boom')).toBeTruthy();
  fireEvent.click(screen.getByText('Go to the start page'));
  expect(home).toHaveBeenCalled();
  rerender(page(null, <p>Portfolio</p>));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('Portfolio')).toBeTruthy();
});
