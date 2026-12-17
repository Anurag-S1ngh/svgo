import { describe, expect, it, vi } from 'vitest';
import { intersects, path2js } from '../../plugins/_path.js';

// a2c (the arc to cubic Bézier converter) is private to plugins/_path.js and is
// reached through `intersects` -> gatherPoints for every `A`/`a` command.
// It is pinned two ways: the exact arguments given to Math.tan (df / 4 per
// emitted segment, so the segmentation and sign are visible), and the boolean
// result of intersecting the arc with small probe squares.

/**
 * @param {string} d
 */
const parse = (d) =>
  path2js(
    /** @type {import('../../lib/types.js').XastElement} */ (
      /** @type {unknown} */ ({ attributes: { d } })
    ),
  );

/**
 * Records every Math.tan argument while intersecting an arc path with a far
 * away square (the square contributes no arcs, and the call returns early).
 *
 * @param {string} d
 * @returns {number[]}
 */
const tanArgs = (d) => {
  /** @type {number[]} */
  const args = [];
  const original = Math.tan;
  const spy = vi.spyOn(Math, 'tan').mockImplementation((x) => {
    args.push(x);
    return original(x);
  });
  try {
    intersects(parse(d), parse('M500 500h1v1z'));
  } finally {
    spy.mockRestore();
  }
  return args;
};

const PROBES = [
  [-2, -2],
  [5, -8],
  [10, -12],
  [5, -3],
  [0, 8],
  [8, 5],
  [15, 5],
  [10, 4],
  [10, -4],
  [20, -6],
  [14, -1],
  [3, -3],
  [-3, -3],
  [10, 10],
];

/**
 * @param {string} d
 * @returns {string}
 */
const probe = (d) =>
  PROBES.map(([x, y]) =>
    intersects(parse(d), parse(`M${x} ${y}h2v2h-2z`)) ? '1' : '0',
  ).join('');

describe('as-is: a2c via intersects (segmentation)', () => {
  it('as-is: half circle sweep=1 is split into two 30deg-quarter segments', () => {
    expect(tanArgs('M0 0A10 10 0 0 1 20 0')).toEqual([
      0.26179938779914946, 0.5235987755982988,
    ]);
  });

  it('as-is: half circle sweep=0 gives negated segment angles', () => {
    expect(tanArgs('M0 0A10 10 0 0 0 20 0')).toEqual([
      -0.26179938779914946, -0.5235987755982988,
    ]);
  });

  it('as-is: large-arc sweep=1 recurses into three segments', () => {
    expect(tanArgs('M0 0A10 10 0 1 1 10 10')).toEqual([
      0.1308996938995748, 0.5235987755982988, 0.5235987755982988,
    ]);
  });

  it('as-is: large-arc sweep=0 recurses into three negative segments', () => {
    expect(tanArgs('M0 0A10 10 0 1 0 10 10')).toEqual([
      -0.1308996938995748, -0.5235987755982988, -0.5235987755982988,
    ]);
  });

  it('as-is: small arcs below 120deg need no recursion', () => {
    expect(tanArgs('M0 0A10 10 0 0 1 10 10')).toEqual([0.39269908169872414]);
    expect(tanArgs('M0 0A10 10 0 0 0 10 10')).toEqual([-0.39269908169872414]);
  });

  it('as-is: too-small radii are scaled up (h > 1) to fit the endpoints', () => {
    expect(tanArgs('M0 0A1 1 0 0 1 20 0')).toEqual([
      0.26179938779914946, 0.5235987755982988,
    ]);
    expect(tanArgs('M0 0A2 30 0 0 1 20 0')).toEqual([
      0.26179938779914946, 0.5235987755982988,
    ]);
  });

  it('as-is: rotation angle is applied (including the x1/y1 reuse quirk)', () => {
    expect(tanArgs('M0 0A10 5 30 0 1 20 0')).toEqual([
      0.26179938320295526, 0.5235987755982989,
    ]);
    expect(tanArgs('M0 0A10 5 30 1 1 20 10')).toEqual([
      0.261799395228826, 0.5235987755982987,
    ]);
    expect(tanArgs('M0 0A10 5 -45 0 0 20 10')).toEqual([
      -0.2617993789050313, -0.5235987755982988,
    ]);
    expect(tanArgs('M0 0A10 5 90 0 1 20 10')).toEqual([
      0.2617993810909456, 0.5235987755982988,
    ]);
  });

  it('as-is: relative arc is converted to absolute before conversion', () => {
    expect(tanArgs('M5 5a10 10 0 0 0 10 10')).toEqual([-0.39269908169872414]);
  });

  it('as-is: zero rx yields a NaN angle', () => {
    expect(tanArgs('M0 0A0 10 0 0 1 20 0')).toEqual([NaN]);
  });

  it('as-is: identical start and end point yields a NaN angle', () => {
    expect(tanArgs('M3 3A10 10 0 0 1 3 3')).toEqual([NaN]);
  });

  it('as-is: consecutive arcs are converted independently', () => {
    expect(tanArgs('M0 0A10 10 0 0 1 20 0A10 10 0 0 1 40 0')).toEqual([
      0.26179938779914946, 0.5235987755982988, 0.26179938779914946,
      0.5235987755982988,
    ]);
  });

  it('as-is: arc after a line starts from the line end point', () => {
    expect(tanArgs('M0 0L5 5A10 10 0 0 1 25 5')).toEqual([
      0.26179938779914946, 0.5235987755982988,
    ]);
  });

  it('as-is: arc without a preceding moveto is ignored (no base point)', () => {
    expect(tanArgs('A10 10 0 0 1 20 0')).toEqual([]);
  });
});

describe('as-is: a2c via intersects (geometry probes)', () => {
  it('as-is: half circle sweep=1', () => {
    expect(probe('M0 0A10 10 0 0 1 20 0')).toBe('01110000101100');
  });

  it('as-is: large arc sweep=1', () => {
    expect(probe('M0 0A10 10 0 1 1 10 10')).toBe('01110111101100');
  });

  it('as-is: half circle with large-arc and sweep=0', () => {
    expect(probe('M0 0A10 10 0 1 0 20 0')).toBe('00000111001001');
  });

  it('as-is: rotated ellipse', () => {
    expect(probe('M0 0A10 5 30 0 1 20 0')).toBe('11010000101110');
    expect(probe('M0 0A10 5 30 1 1 20 10')).toBe('00010111101100');
  });

  it('as-is: relative arc', () => {
    expect(probe('M5 5a10 10 0 0 0 10 10')).toBe('00000000000001');
  });

  it('as-is: two consecutive arcs', () => {
    expect(probe('M0 0A10 10 0 0 1 20 0A10 10 0 0 1 40 0')).toBe(
      '01110000111100',
    );
  });

  it('as-is: degenerate arcs never intersect', () => {
    expect(probe('M0 0A0 10 0 0 1 20 0')).toBe('00000000000000');
    expect(probe('M0 0A10 10 0 1 1 0.0001 0')).toBe('00000000000000');
  });
});
