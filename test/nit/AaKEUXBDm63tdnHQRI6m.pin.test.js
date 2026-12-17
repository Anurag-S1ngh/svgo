import { describe, expect, it } from 'vitest';
import { intersects } from '../../plugins/_path.js';

/**
 * gatherPoints is private to plugins/_path.js and only observable through
 * `intersects`, so every case builds two paths and pins the boolean result.
 * The probe squares are placed so the answer depends on which points
 * gatherPoints collected for the other path.
 */

/**
 * Compact path builder: 'M 0 0;L 10 0;z' -> PathDataItem[].
 *
 * @param {string} source
 * @returns {import('../../lib/types.js').PathDataItem[]}
 */
const path = (source) =>
  /** @type {import('../../lib/types.js').PathDataItem[]} */ (
    source.split(';').map((token) => {
      const [command, ...args] = token.trim().split(/\s+/);
      return { command, args: args.map(Number) };
    })
  );

/**
 * Absolute square with its top-left corner at x,y.
 *
 * @param {number} x
 * @param {number} y
 * @param {number=} w
 * @returns {import('../../lib/types.js').PathDataItem[]}
 */
const square = (x, y, w = 2) =>
  path(`M ${x} ${y};L ${x + w} ${y};L ${x + w} ${y + w};L ${x} ${y + w};z`);

const box = 'M 0 0;L 10 0;L 10 10;L 0 10;z';

describe('gatherPoints through intersects', () => {
  it('as-is: L segments overlapping and disjoint squares', () => {
    expect(intersects(path(box), square(5, 5, 10))).toBe(true);
    expect(intersects(path(box), square(20, 20))).toBe(false);
    // shared edge only: bounding box check rejects it
    expect(intersects(path(box), square(10, 0))).toBe(false);
  });

  it('as-is: H and V commands contribute points from the base point', () => {
    const hv = 'M 0 0;H 10;V 10;z';
    expect(intersects(path(hv), square(7, 2))).toBe(true);
    expect(intersects(path(hv), square(1, 7))).toBe(false);
  });

  it('as-is: relative commands are made absolute before gathering', () => {
    expect(intersects(path('M 5 5;h 10;v 10;h -10;z'), square(10, 10))).toBe(
      true,
    );
    expect(
      intersects(
        path('m 0 0;l 10 0;l 0 10;l -10 0;z;m 20 0;l 10 0;l 0 10;l -10 0;z'),
        square(22, 2),
      ),
    ).toBe(true);
  });

  it('as-is: Q control point is added as an extreme point', () => {
    const q = 'M 0 0;Q 10 20 20 0';
    expect(intersects(path(q), square(9, 15))).toBe(true);
    expect(intersects(path(q), square(1, 15))).toBe(false);
    expect(intersects(path('M 2 2;q 8 18 18 -2;t 20 0'), square(29, -17))).toBe(
      true,
    );
  });

  it('as-is: T after Q reflects the previous control point', () => {
    const qt = 'M 0 0;Q 10 20 20 0;T 40 0';
    expect(intersects(path(qt), square(29, -19))).toBe(true);
    expect(intersects(path(qt), square(2, -19))).toBe(false);
  });

  it('as-is: T after a non-curve command adds nothing', () => {
    const lt = 'M 0 0;L 20 0;T 40 10';
    expect(intersects(path(lt), square(20, -1))).toBe(true);
    expect(intersects(path(lt), square(30, 9))).toBe(false);
  });

  it('as-is: C approximates the cubic with midpoints of control points', () => {
    const c = 'M 0 0;C 0 20 20 20 20 0';
    expect(intersects(path(c), square(9, 18))).toBe(true);
    expect(intersects(path(c), square(1, 18))).toBe(false);
    expect(intersects(path('M 0 0;c 0 20 20 20 20 0'), square(9, 18))).toBe(
      true,
    );
  });

  it('as-is: S after C mirrors the previous control point', () => {
    const cs = 'M 0 0;C 0 10 10 10 10 0;S 20 -10 30 0';
    expect(intersects(path(cs), square(14, -9))).toBe(true);
    expect(intersects(path(cs), square(1, -9))).toBe(false);
    expect(
      intersects(path('M 0 0;c 0 10 10 10 10 0;s 10 -10 20 0'), square(14, -9)),
    ).toBe(true);
  });

  it('as-is: S after a non-curve command uses the base point as control', () => {
    const ls = 'M 0 0;L 10 0;S 20 -10 30 0';
    expect(intersects(path(ls), square(14, -4))).toBe(true);
    expect(intersects(path(ls), square(1, -4))).toBe(false);
  });

  it('as-is: A is converted to curves and approximated', () => {
    const a = 'M 0 0;A 10 10 0 0 1 20 0';
    expect(intersects(path(a), square(9, -9))).toBe(true);
    expect(intersects(path(a), square(1, -1, 1))).toBe(true);
    expect(intersects(path(a), square(12, -3, 3))).toBe(true);
    expect(intersects(path(a), square(0.5, -9, 0.5))).toBe(false);
    expect(intersects(path(a), square(2, -10, 1))).toBe(false);
    expect(intersects(path('M 0 0;a 10 10 0 0 1 20 0'), square(9, -9))).toBe(
      true,
    );
  });

  it('as-is: A with the large arc flag still produces a hull', () => {
    const a = 'M 0 0;A 10 10 0 1 1 20 0;L 20 20';
    expect(intersects(path(a), square(10, -5))).toBe(true);
    expect(intersects(path(a), square(30, 30))).toBe(false);
  });

  it('as-is: each M starts its own subpath', () => {
    const two = 'M 0 0;H 10;V 10;z;M 20 20;L 30 30;L 30 20';
    expect(intersects(path(two), square(25, 22))).toBe(true);
    // between the two subpaths: inside the combined bounding box only
    expect(intersects(path(two), square(11, 12, 5))).toBe(false);
    const boxes = `${box};M 20 0;L 30 0;L 30 10;L 20 10;z`;
    expect(intersects(path(boxes), square(22, 2))).toBe(true);
    expect(intersects(path(boxes), square(12, 2, 6))).toBe(false);
  });

  it('as-is: commands before the first M have no base point and are ignored', () => {
    const lead = 'H 10;V 5;M 0 0;L 10 0;L 10 10;z';
    expect(intersects(path(lead), square(2, 2))).toBe(true);
    expect(intersects(path(lead), square(2, 8, 1))).toBe(false);
    expect(intersects(path(lead), square(-5, -5, 3))).toBe(false);
  });

  it('as-is: a path with no M gathers extremes but no subpaths', () => {
    expect(intersects(path('S 20 -10 30 0'), square(21, -4))).toBe(false);
    expect(intersects(path('H 10;V 5;L 3 3'), square(1, 1))).toBe(false);
  });

  it('as-is: subpaths with fewer than three hull points never intersect', () => {
    expect(intersects(path(box), path('M 3 3;L 4 4'))).toBe(false);
    expect(intersects(path('M 0 0;L 10 0;L 20 0'), square(1, -1))).toBe(false);
  });

  it('as-is: empty path data never intersects', () => {
    expect(intersects([], path(box))).toBe(false);
    expect(intersects(path(box), [])).toBe(false);
    expect(intersects([], [])).toBe(false);
  });

  it('as-is: result is symmetric for mixed absolute and relative paths', () => {
    expect(intersects(path(box), path('M 5 5;H 15;V 15;H 5;z'))).toBe(true);
    expect(intersects(path('M 5 5;H 15;V 15;H 5;z'), path(box))).toBe(true);
    expect(intersects(path(box), path('M 5 5;h 10;v 10;h -10;z'))).toBe(true);
  });
});
