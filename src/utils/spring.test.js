import { dragVelocity, project, rubberband, springStep } from './spring';

const run = (options, velocity = 0) => {
  let state = [0, velocity];
  const seen = [];
  for (let i = 0; i < 120; i++) { state = springStep(...state, 100, options, 1 / 60); seen.push(state[0]); }
  return seen;
};

test('a calm spring arrives without going past', () => {
  const seen = run({ damping: 1, response: 0.35 });
  expect(Math.max(...seen)).toBeLessThan(100.5);
  expect(seen[seen.length - 1]).toBeCloseTo(100, 1);
});

test('a flicked one goes a little past, then settles', () => {
  const seen = run({ damping: 0.8, response: 0.35 }, 800);
  expect(Math.max(...seen)).toBeGreaterThan(101);
  expect(Math.max(...seen)).toBeLessThan(130);
  expect(seen[seen.length - 1]).toBeCloseTo(100, 1);
});

test('the step length does not change where it is', () => {
  const [a] = springStep(0, 0, 100, {}, 0.1);
  let b = [0, 0];
  for (let i = 0; i < 24; i++) b = springStep(...b, 100, {}, 0.1 / 24);
  expect(b[0]).toBeCloseTo(a, 3);
});

test('a flick lands further on, and the edge holds back', () => {
  expect(project(1000)).toBeCloseTo(499, 0);
  expect(rubberband(100, 400)).toBeLessThan(55);
  expect(rubberband(-100, 400)).toBe(-rubberband(100, 400));
});

test('only the last moments of a drag count as its speed', () => {
  const points = [{ at: 0, pos: 0 }, { at: 950, pos: 300 }, { at: 1000, pos: 350 }];
  expect(dragVelocity(points, 1000)).toBe(1000);
  expect(dragVelocity(points, 2000)).toBe(0);
});
