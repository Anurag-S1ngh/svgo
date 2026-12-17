import { describe, expect, it, vi } from 'vitest';
import { optimize } from '../../lib/svgo.js';
import { intersects, path2js } from '../../plugins/_path.js';

// processSimplex is private to plugins/_path.js and is only reachable through
// the GJK loop in `intersects`, so these cases pin it through that entry point
// (and through the mergePaths plugin, which is its consumer).

/**
 * @param {string} d
 * @returns {import('../../lib/types.js').PathDataItem[]}
 */
const toData = (d) =>
  path2js(
    /** @type {import('../../lib/types.js').XastElement} */ (
      /** @type {unknown} */ ({ attributes: { d } })
    ),
  );

/**
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
const hit = (a, b) => intersects(toData(a), toData(b));

/**
 * @param {string} body
 * @returns {string}
 */
const merge = (body) =>
  optimize(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, {
    plugins: [{ name: 'mergePaths' }],
  }).data;

describe('processSimplex via intersects (as-is pins)', () => {
  it('as-is: overlapping squares end in the triangle-contains-origin region (true)', () => {
    expect(hit('M0 0H10V10H0z', 'M5 5H15V15H5z')).toBe(true);
  });

  it('as-is: overlapping triangles intersect (true)', () => {
    expect(hit('M0 0L10 0L5 10z', 'M5 5L15 5L10 15z')).toBe(true);
  });

  it('as-is: triangle shifted down-right still intersects (true)', () => {
    expect(hit('M0 0L10 0L5 10z', 'M2 3L12 3L7 13z')).toBe(true);
  });

  it('as-is: triangle shifted down-left still intersects (true)', () => {
    expect(hit('M0 0L10 0L5 10z', 'M-3 8L7 8L2 18z')).toBe(true);
  });

  it('as-is: tall thin triangle crossing the first one intersects (true)', () => {
    expect(hit('M0 0L10 0L5 10z', 'M-4 -1L4 -1L0 20z')).toBe(true);
  });

  it('as-is: overlapping diamonds intersect (true)', () => {
    expect(hit('M5 0L10 5L5 10L0 5z', 'M9 5L14 0L19 5L14 10z')).toBe(true);
  });

  it('as-is: one square fully containing another intersects (true)', () => {
    expect(hit('M0 0H20V20H0z', 'M5 5H10V10H5z')).toBe(true);
  });

  it('as-is: squares overlapping in a corner intersect (true)', () => {
    expect(hit('M0 0L10 0L10 10L0 10z', 'M9.5 9.5L20 9.5L20 20L9.5 20z')).toBe(
      true,
    );
  });

  it('as-is: simplex reduction to a segment (region 4) then intersection (true)', () => {
    expect(hit('M7 0L7 7L6 5z', 'M7 4L1 8L7 2z')).toBe(true);
  });

  it('as-is: simplex reduction to a segment (region 4) then separation (false)', () => {
    expect(hit('M6 9L9 7L8 5z', 'M8 1L2 8L5 9z')).toBe(false);
  });

  it('as-is: simplex reduction on the other edge (region 6) then separation (false)', () => {
    expect(hit('M3 7L2 7L9 5z', 'M8 11L9 5L11 2z')).toBe(false);
  });

  it('as-is: region 6 reduction followed by a miss for diamond vs triangle (false)', () => {
    expect(hit('M5 0L10 5L5 10L0 5z', 'M8 8L14 8L11 14z')).toBe(false);
  });

  it('as-is: region 6 reduction then intersection (true)', () => {
    expect(hit('M1 2L8 9L7 2z', 'M2 9L0 3L3 4z')).toBe(true);
  });

  it('as-is: 1-simplex perpendicular step then early separation (false)', () => {
    expect(hit('M4 0L5 0L7 7z', 'M0 3L5 3L3 9z')).toBe(false);
  });

  it('as-is: touching squares are rejected by the bounding box check (false)', () => {
    expect(hit('M0 0H10V10H0z', 'M10 0H20V10H10z')).toBe(false);
  });

  it('as-is: distant squares are rejected by the bounding box check (false)', () => {
    expect(hit('M0 0H10V10H0z', 'M20 20H30V30H20z')).toBe(false);
  });

  it('as-is: a degenerate (line) subpath hull is skipped (false)', () => {
    expect(hit('M0 0L10 10', 'M0 0H10V10H0z')).toBe(false);
  });

  it('as-is: overlapping bounding boxes with disjoint subpath boxes give false', () => {
    expect(hit('M0 0L10 0L0 10z', 'M9 9L10 9L10 10z')).toBe(false);
  });

  it('as-is: the iteration guard is not hit and nothing is logged', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    hit('M0 0H10V10H0z', 'M5 5H15V15H5z');
    hit('M6 9L9 7L8 5z', 'M8 1L2 8L5 9z');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('processSimplex via mergePaths (as-is pins)', () => {
  it('as-is: intersecting paths are not merged', () => {
    expect(merge('<path d="M0 0H10V10H0z"/><path d="M5 5H15V15H5z"/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H10V10H0z"/><path d="M5 5H15V15H5z"/></svg>',
    );
  });

  it('as-is: non-intersecting paths are merged', () => {
    expect(merge('<path d="M0 0H10V10H0z"/><path d="M20 20H30V30H20z"/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H10V10H0zM20 20H30V30H20z"/></svg>',
    );
  });

  it('as-is: separated after a region 6 reduction, paths are merged', () => {
    expect(
      merge('<path d="M5 0L10 5L5 10L0 5z"/><path d="M8 8L14 8L11 14z"/>'),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M5 0 10 5 5 10 0 5zM8 8 14 8 11 14z"/></svg>',
    );
  });

  it('as-is: intersection found after a region 4 reduction keeps paths apart', () => {
    expect(merge('<path d="M7 0L7 7L6 5z"/><path d="M7 4L1 8L7 2z"/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M7 0L7 7L6 5z"/><path d="M7 4L1 8L7 2z"/></svg>',
    );
  });
});
