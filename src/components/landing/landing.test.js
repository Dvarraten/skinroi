import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PatternLab from './PatternLab';
import TradeUpLab, { chances, contractHref } from './TradeUpLab';
import TradesLab from './TradesLab';
import { INPUTS, RESULT_IMAGES } from './tradeUpSample';
import { RARE_POOLS, SETS } from '../../../api/_lib/trade-up/sets';
import { skinBySlug } from '../../../api/_lib/skin-pages/skins';
import { themes } from '../../themes/themes';

const theme = themes.dark;

test('the trade up sample is what the calculator works on', () => {
  for (const { slug, name, float, results } of INPUTS) {
    const skin = skinBySlug(slug);
    expect([name, skin.tier]).toEqual([skin.title, 5]);
    expect(float >= skin.minFloat && float <= skin.maxFloat).toBe(true);
    const pool = RARE_POOLS[SETS.find(([, , rows]) => rows.flat().includes(slug))[3]];
    const types = {};
    for (const rare of pool) {
      const type = skinBySlug(rare).title.split(' | ')[0];
      types[type] = (types[type] || 0) + 1;
      expect(RESULT_IMAGES[type]).toBeTruthy();
    }
    expect(results).toEqual(types);
  }
});

test('each skin is a fifth of the contract', () => {
  const sum = (slugs) => chances(slugs).reduce((n, [, c]) => n + c, 0);
  expect(sum(['awp-asiimov'])).toBeCloseTo(0.2);
  expect(sum(['awp-asiimov', 'ak-47-vulcan', 'ak-47-vulcan', 'm4a1-s-printstream', 'ak-47-bloodsport'])).toBeCloseTo(1);
  expect(contractHref(['awp-asiimov', 'ak-47-vulcan', 'awp-asiimov'])).toBe('/tools/trade-up-calculator#i=awp-asiimov,0.2861,2;ak-47-vulcan,0.0874,1');
});

test('a contract takes five skins, and one can be taken out', () => {
  render(<TradeUpLab theme={theme} />);
  const add = screen.getByRole('button', { name: 'Add AK-47 | Vulcan' });
  for (let i = 0; i < 5; i += 1) fireEvent.click(add);
  expect(add.disabled).toBe(true);
  expect(screen.getByText('100%')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Take out AK-47 | Vulcan' })[0]);
  expect(screen.getByText('4 of 5')).toBeTruthy();
});

test('logging the trades moves the skins and counts the profit after the fee', async () => {
  render(<TradesLab theme={theme} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
  expect(screen.getByAltText('AWP | Asiimov')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Mark sold' }));
  expect(screen.queryByAltText('Karambit | Doppler Ruby')).toBeNull();
  expect(await screen.findByText('+$421.10', {}, { timeout: 2000 })).toBeTruthy();
});

describe('the 3D view', () => {
  const setup = (made) => {
    let fail;
    const viewer = jest.fn((target, options, fallback) => { fail = fallback; return made; });
    render(<PatternLab theme={theme} load={async () => ({ viewer })} />);
    return { viewer, fail: () => fail() };
  };

  test('loads on the first drag and gets the last pattern', async () => {
    const made = Object.assign(document.createElement('figure'), { change: jest.fn() });
    const { viewer } = setup(made);
    fireEvent.change(screen.getByLabelText('Pattern'), { target: { value: '442' } });
    await waitFor(() => expect(viewer).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Pattern'), { target: { value: '500' } });
    expect(screen.getByText('Loading 3D view')).toBeTruthy();
    act(() => { made.dispatchEvent(new Event('loaded')); });
    expect(viewer).toHaveBeenCalledTimes(1);
    expect(made.change).toHaveBeenLastCalledWith({ seed: 500, float: 0.01 });
  });

  test('goes back to a pattern there is a picture of when it fails', async () => {
    const { viewer, fail } = setup(Object.assign(document.createElement('figure'), { change: jest.fn() }));
    fireEvent.change(screen.getByLabelText('Pattern'), { target: { value: '442' } });
    await waitFor(() => expect(viewer).toHaveBeenCalled());
    act(() => { fail(); });
    expect(screen.getByText('Pattern #387')).toBeTruthy();
    expect(screen.getByText('The 3D view did not load. Try again.')).toBeTruthy();
  });
});
