import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import FlowAnimation from './FlowAnimation';
import { toKeyframes } from './timeline';
import { themes } from '../../themes/themes';

describe('toKeyframes', () => {
  test('holds, moves, and keeps what an earlier move set', () => {
    const frames = toKeyframes([{ o: 0, y: 20 }, [100, 100, { o: 1 }], [500, 100, { y: 0 }]], 1000);
    expect(frames.map((f) => f.offset)).toEqual([0, 0.1, 0.2, 0.5, 0.6, 1]);
    expect(frames.map((f) => f.opacity)).toEqual([0, 0, 1, 1, 1, 1]);
    expect(frames[5].transform).toBe('translate(0px, 0px) rotate(0deg) scale(1, 1)');
  });
});

// The browser throws, and takes the page with it, when a move starts before
// the one ahead of it on the same part has ended.
describe.each([['wide', 1200], ['tall', 390]])('%s layout', (_, width) => {
  let built;
  beforeEach(() => {
    built = [];
    jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    Element.prototype.animate = function animate(frames) {
      built.push(frames);
      return { play() {}, pause() {}, cancel() {}, currentTime: 0 };
    };
  });
  afterEach(() => { jest.restoreAllMocks(); delete Element.prototype.animate; });

  test('every part has its moves in order, and it can be paused', () => {
    render(<FlowAnimation theme={themes.dark} />);
    expect(built.length).toBeGreaterThan(100);
    const outOfOrder = built.filter((frames) => frames.some((f, i) => i && f.offset < frames[i - 1].offset));
    expect(outOfOrder).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Pause the animation' }));
    expect(screen.getByRole('button', { name: 'Play the animation' })).toBeTruthy();
  });
});
