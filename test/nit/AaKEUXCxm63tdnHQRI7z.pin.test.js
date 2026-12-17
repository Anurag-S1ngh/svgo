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

  it('as-is: single item without args', () => {
    expect(stringifyPathData({ pathData: [item('Z', [])] })).toBe('Z');
  });

  it('as-is: single item honours precision', () => {
    expect(
      stringifyPathData({
        pathData: [item('L', [1.23456, 7.89012])],
        precision: 2,
      }),
    ).toBe('L1.23 7.89');
  });

  it('as-is: single arc with disableSpaceAfterFlags drops spaces after flags', () => {
    expect(
      stringifyPathData({
        pathData: [item('A', [5, 5, 0, 1, 0, 10, 10])],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('A5 5 0 1010 10');
  });

  it('as-is: single arc without disableSpaceAfterFlags keeps spaces', () => {
    expect(
      stringifyPathData({ pathData: [item('a', [5, 5, 0, 1, 0, 10, 10])] }),
    ).toBe('a5 5 0 1 0 10 10');
  });

  it('as-is: combined arcs use i % 7 for flag positions', () => {
    expect(
      stringifyPathData({
        pathData: [item('A', [5, 5, 0, 1, 0, 10, 10, 5, 5, 0, 0, 1, 20, 20])],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('A5 5 0 1010 10 5 5 0 0120 20');
  });

  it('as-is: decimal without whole part after decimal drops space', () => {
    expect(
      stringifyPathData({ pathData: [item('L', [0.5, 0.25, 1.5, 0.75])] }),
    ).toBe('L.5.25 1.5.75');
  });

  it('as-is: negative numbers drop the separating space', () => {
    expect(stringifyPathData({ pathData: [item('L', [1, -2, -3, 4])] })).toBe(
      'L1-2-3 4',
    );
  });

  it('as-is: empty pathData throws', () => {
    expect(() => stringifyPathData({ pathData: [] })).toThrow(TypeError);
  });

  it('as-is: M followed by L is merged into one M with all args', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1, 2]), item('L', [3, 4])],
      }),
    ).toBe('M1 2 3 4');
  });

  it('as-is: M followed by l is rewritten to m and merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1, 2]), item('l', [3, 4])],
      }),
    ).toBe('m1 2 3 4');
  });

  it('as-is: leading m followed by L is rewritten to M and merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('m', [1, 2]), item('L', [3, 4])],
      }),
    ).toBe('M1 2 3 4');
  });

  it('as-is: mid-path m followed by L is not merged', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [1, 2]),
          item('H', [5]),
          item('m', [1, 2]),
          item('L', [3, 4]),
        ],
      }),
    ).toBe('M1 2H5m1 2L3 4');
  });

  it('as-is: mid-path M followed by l is not merged', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [1, 2]),
          item('H', [5]),
          item('M', [1, 2]),
          item('l', [3, 4]),
        ],
      }),
    ).toBe('M1 2H5M1 2l3 4');
  });

  it('as-is: m followed by l is merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('m', [1, 2]), item('l', [3, 4]), item('l', [5, 6])],
      }),
    ).toBe('m1 2 3 4 5 6');
  });

  it('as-is: repeated same command is merged, last item flushes', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('L', [1, 1]),
          item('L', [2, 2]),
          item('L', [3, 3]),
        ],
      }),
    ).toBe('M0 0 1 1 2 2 3 3');
  });

  it('as-is: M followed by M is not merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1, 2]), item('M', [3, 4])],
      }),
    ).toBe('M1 2M3 4');
  });

  it('as-is: two lowercase m are not merged', () => {
    expect(
      stringifyPathData({
        pathData: [item('m', [1, 2]), item('m', [3, 4]), item('m', [5, 6])],
      }),
    ).toBe('m1 2m3 4m5 6');
  });

  it('as-is: differing commands are emitted separately', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [1, 2]),
          item('H', [5]),
          item('V', [6]),
          item('Z', []),
        ],
      }),
    ).toBe('M1 2H5V6Z');
  });

  it('as-is: merged run followed by a different last command', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [1, 2]),
          item('l', [1, 1]),
          item('l', [2, 2]),
          item('z', []),
        ],
      }),
    ).toBe('m1 2 1 1 2 2z');
  });

  it('as-is: repeated Z merges into a single Z', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1, 2]), item('Z', []), item('Z', [])],
      }),
    ).toBe('M1 2Z');
  });

  it('as-is: two items with different commands', () => {
    expect(
      stringifyPathData({
        pathData: [item('M', [1, 2]), item('Z', [])],
      }),
    ).toBe('M1 2Z');
  });

  it('as-is: precision applies to merged and flushed items', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [1.111, 2.222]),
          item('L', [3.333, 4.444]),
          item('C', [0.1234, 0.5678, 1.9999, -2.5555, 3, 4]),
        ],
        precision: 1,
      }),
    ).toBe('M1.1 2.2 3.3 4.4C.1.6 2-2.6 3 4');
  });

  it('as-is: disableSpaceAfterFlags across merged arcs', () => {
    expect(
      stringifyPathData({
        pathData: [
          item('M', [0, 0]),
          item('a', [1, 1, 0, 0, 1, 2, 2]),
          item('a', [1, 1, 0, 1, 0, 3, 3]),
          item('L', [4, 4]),
        ],
        disableSpaceAfterFlags: true,
      }),
    ).toBe('M0 0a1 1 0 012 2 1 1 0 103 3L4 4');
  });
});
