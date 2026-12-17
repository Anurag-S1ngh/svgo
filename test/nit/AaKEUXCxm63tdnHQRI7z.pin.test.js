import { describe, expect, it } from 'vitest';
import { stringifyPathData } from '../../lib/path.js';

/**
 * @param {string} command
 * @param {number[]} args
 * @returns {import('../../lib/types.js').PathDataItem}
 */
const item = (command, args) =>
  /** @type {import('../../lib/types.js').PathDataItem} */ ({ command, args });

describe('stringifyPathData pin', () => {
  it('as-is: single item stringifies command and args', () => {
    expect(stringifyPathData({ pathData: [item('M', [10, 20])] })).toBe(
      'M10 20',
    );
  });

  it('as-is: single argument-less item', () => {
    expect(stringifyPathData({ pathData: [item('Z', [])] })).toBe('Z');
  });

  it('as-is: single item honours precision', () => {
    expect(
      stringifyPathData({ pathData: [item('M', [1.5, 2.25])], precision: 1 }),
    ).toBe('M1.5 2.3');
  });

  it('as-is: single arc item with disableSpaceAfterFlags', () => {
    expect(
      stringifyPathData({
        pathData: [item('A', [5, 5, 0, 1, 0, 10, 10])],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('A5 5 0 1010 10');
  });

  it('as-is: empty path data throws TypeError', () => {
    expect(() => stringifyPathData({ pathData: [] })).toThrow(TypeError);
  });

  it('as-is: leading M followed by L is merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('L', [10, 10])],
      }),
    ).toBe('M0 0 10 10');
  });

  it('as-is: leading M followed by l becomes m and merges', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('l', [10, 10])],
      }),
    ).toBe('m0 0 10 10');
  });

  it('as-is: leading m followed by l stays m and merges', () => {
    expect(
      stringifyPathData({
        pathData: [item('m', [0, 0]), item('l', [10, 10])],
      }),
    ).toBe('m0 0 10 10');
  });

  it('as-is: leading m followed by L becomes M and merges', () => {
    expect(
      stringifyPathData({
        pathData: [item('m', [0, 0]), item('L', [10, 10])],
      }),
    ).toBe('M0 0 10 10');
  });

  it('as-is: leading non-moveto followed by same command merges', () => {
    expect(
      stringifyPathData({
        pathData: [item('L', [1, 2]), item('L', [3, 4])],
      }),
    ).toBe('M1 2 3 4');
  });

  it('as-is: consecutive L commands merge across the whole sequence', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('L', [10, 10]),
          item('L', [20, 0]),
          item('L', [5, 5]),
        ],
      }),
    ).toBe('M0 0 10 10 20 0 5 5');
  });

  it('as-is: consecutive M commands are not merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('M', [10, 10])],
      }),
    ).toBe('M0 0M10 10');
  });

  it('as-is: consecutive m commands are not merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('m', [0, 0]), item('m', [10, 10]), item('m', [1, 1])],
      }),
    ).toBe('m0 0m10 10m1 1');
  });

  it('as-is: merged sequence followed by a different last command', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('L', [10, 10]), item('Z', [])],
      }),
    ).toBe('M0 0 10 10Z');
  });

  it('as-is: different commands are emitted one after another', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('h', [10]),
          item('v', [10]),
          item('z', []),
        ],
      }),
    ).toBe('M0 0h10v10z');
  });

  it('as-is: merged run in the middle flushes on command change', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('h', [10]),
          item('h', [10]),
          item('v', [5]),
        ],
      }),
    ).toBe('M0 0h10 10v5');
  });

  it('as-is: repeated z merges and emits z once at the end', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('z', []), item('z', [])],
      }),
    ).toBe('M0 0z');
  });

  it('as-is: curve commands of different kinds are separate', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('C', [1, 2, 3, 4, 5, 6]),
          item('S', [1, 2, 3, 4]),
        ],
      }),
    ).toBe('M0 0C1 2 3 4 5 6S1 2 3 4');
  });

  it('as-is: leading zeros are removed and spaces dropped around them', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0.5, 0.5]), item('L', [0.25, -0.5])],
      }),
    ).toBe('M.5.5.25-.5');
  });

  it('as-is: space is kept after a decimal when next number has whole part', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1.5, 0.5]), item('L', [1.25, 0.75])],
      }),
    ).toBe('M1.5.5 1.25.75');
  });

  it('as-is: space is kept after an integer before a leading-dot number', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1, 0.5]), item('L', [0.25, -0.75])],
      }),
    ).toBe('M1 .5.25-.75');
  });

  it('as-is: precision rounds every argument', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1.123456, 2.987654]), item('L', [3.555, 4.444])],
        precision: 2,
      }),
    ).toBe('M1.12 2.99 3.56 4.44');
  });

  it('as-is: arc flags keep spaces by default', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('A', [5, 5, 0, 1, 0, 10, 10])],
      }),
    ).toBe('M0 0A5 5 0 1 0 10 10');
  });

  it('as-is: disableSpaceAfterFlags compacts arc flags', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [0, 0]), item('A', [5, 5, 0, 1, 0, 10, 10])],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('M0 0A5 5 0 1010 10');
  });

  it('as-is: disableSpaceAfterFlags handles combined relative arcs', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('a', [5, 5, 0, 1, 0, 10, 10]),
          item('a', [5, 5, 0, 0, 1, -3, 4]),
        ],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('M0 0a5 5 0 1010 10 5 5 0 01-3 4');
  });

  it('as-is: disableSpaceAfterFlags does not affect non-arc commands', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('L', [5, 5]),
          item('A', [5, 5, 0, 1, 0, 10, 10]),
        ],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('M0 0 5 5A5 5 0 1010 10');
  });
});
