import { describe, expect, it } from 'vitest';
import { intersects } from '../../plugins/_path.js';

/*
 * The target `convertRelativeToAbsolute` is module-private, so it is pinned
 * through its only caller `intersects`, whose boolean result depends on the
 * absolute coordinates the conversion produces for every path command.
 */

/**
 * @param {import('../../lib/types.js').PathDataCommand} command
 * @param {...number} args
 * @returns {import('../../lib/types.js').PathDataItem}
 */
const P = (command, ...args) => ({ command, args });

/**
 * Absolute square built only from absolute commands.
 *
 * @param {number} x
 * @param {number} y
 * @param {number=} size
 */
const square = (x, y, size = 10) => [
  P('M', x, y),
  P('H', x + size),
  P('V', y + size),
  P('H', x),
  P('z'),
];

describe('as-is: convertRelativeToAbsolute via intersects', () => {
  it('as-is: relative m/h/v/z square overlaps a nearby absolute square', () => {
    const rel = [P('m', 0, 0), P('h', 10), P('v', 10), P('h', -10), P('z')];
    expect(intersects(rel, square(5, 5))).toBe(true);
    expect(intersects(square(5, 5), rel)).toBe(true);
  });

  it('as-is: relative m/h/v/z square does not overlap a far absolute square', () => {
    const rel = [P('m', 0, 0), P('h', 10), P('v', 10), P('h', -10), P('z')];
    expect(intersects(rel, square(20, 20))).toBe(false);
  });

  it('as-is: relative l offsets from the moveto cursor', () => {
    const rel = [
      P('m', 2, 2),
      P('l', 10, 0),
      P('l', 0, 10),
      P('l', -10, 0),
      P('z'),
    ];
    expect(intersects(rel, square(8, 8))).toBe(true);
    expect(intersects(rel, square(11, 11))).toBe(true);
    expect(intersects(rel, square(13, 13))).toBe(false);
  });

  it('as-is: relative m after z is offset from the subpath start', () => {
    const data = [
      P('M', 0, 0),
      P('h', 4),
      P('v', 4),
      P('h', -4),
      P('z'),
      P('m', 30, 30),
      P('h', 10),
      P('v', 10),
      P('h', -10),
      P('z'),
    ];
    expect(intersects(data, square(35, 35))).toBe(true);
    expect(intersects(data, square(2, 2))).toBe(true);
    expect(intersects(data, square(5, 5))).toBe(false);
  });

  it('as-is: relative m after absolute M is offset from the current cursor', () => {
    const data = [
      P('M', 10, 10),
      P('m', 20, 20),
      P('h', 10),
      P('v', 10),
      P('h', -10),
      P('z'),
    ];
    expect(intersects(data, square(35, 35))).toBe(true);
    expect(intersects(data, square(15, 15))).toBe(false);
  });

  it('as-is: uppercase Z resets the cursor like z', () => {
    const data = [
      P('M', 60, 60),
      P('H', 70),
      P('V', 70),
      P('Z'),
      P('m', -55, -55),
      P('h', 3),
      P('v', 3),
      P('h', -3),
      P('Z'),
    ];
    expect(intersects(data, square(5, 5))).toBe(true);
    expect(intersects(data, square(55, 55, 3))).toBe(false);
    expect(intersects(data, square(100, 100))).toBe(false);
  });

  it('as-is: absolute H/V update the cursor used by later relative h/v', () => {
    const data = [
      P('M', 50, 50),
      P('h', 10),
      P('v', 10),
      P('h', -10),
      P('V', 50),
      P('z'),
    ];
    expect(intersects(data, square(55, 55))).toBe(true);
    expect(intersects(data, square(5, 5))).toBe(false);
  });

  it('as-is: relative c is converted using the cursor', () => {
    const rel = [P('M', 0, 0), P('c', 0, 10, 10, 10, 10, 0), P('z')];
    expect(intersects(rel, square(3, 3, 3))).toBe(true);
    expect(intersects(rel, square(30, 30, 3))).toBe(false);
  });

  it('as-is: consecutive relative c advance the cursor to the curve end', () => {
    const rel = [
      P('M', 20, 20),
      P('c', 0, 10, 10, 10, 10, 0),
      P('c', 0, 10, 10, 10, 10, 0),
      P('z'),
    ];
    expect(intersects(rel, square(28, 28, 3))).toBe(true);
    expect(intersects(rel, square(38, 28, 3))).toBe(false);
    expect(intersects(rel, square(0, 0, 3))).toBe(false);
    expect(intersects(rel, square(38, 28, 20))).toBe(false);
  });

  it('as-is: relative s after absolute C', () => {
    const rel = [
      P('M', 0, 0),
      P('C', 0, 10, 10, 10, 10, 0),
      P('s', 10, -10, 10, 0),
      P('z'),
    ];
    expect(intersects(rel, square(18, -3, 3))).toBe(true);
    expect(intersects(rel, square(35, 0, 3))).toBe(false);
  });

  it('as-is: consecutive relative s commands', () => {
    const rel = [
      P('M', 50, 50),
      P('s', 10, 10, 20, 0),
      P('s', 10, -10, 20, 0),
      P('z'),
    ];
    expect(intersects(rel, square(60, 50, 3))).toBe(true);
  });

  it('as-is: relative q followed by relative t', () => {
    const rel = [P('M', 0, 0), P('q', 5, 10, 10, 0), P('t', 10, 0), P('z')];
    expect(intersects(rel, square(15, 0, 2))).toBe(true);
    expect(intersects(rel, square(35, 0, 2))).toBe(false);
  });

  it('as-is: consecutive relative q commands', () => {
    const rel = [
      P('M', 40, 40),
      P('q', 5, 10, 10, 0),
      P('q', 5, 10, 10, 0),
      P('z'),
    ];
    expect(intersects(rel, square(50, 40, 2))).toBe(true);
    expect(intersects(rel, square(70, 40, 2))).toBe(false);
  });

  it('as-is: absolute Q followed by chained relative t commands', () => {
    const rel = [
      P('M', 0, 0),
      P('Q', 5, 10, 10, 0),
      P('t', 10, 0),
      P('t', 10, 0),
      P('z'),
    ];
    expect(intersects(rel, square(25, 0, 3))).toBe(true);
    expect(intersects(rel, square(45, 0, 3))).toBe(false);
  });

  it('as-is: relative a is converted like absolute A', () => {
    const rel = [P('M', 100, 100), P('a', 5, 5, 0, 0, 1, 10, 0), P('z')];
    const abs = [P('M', 100, 100), P('A', 5, 5, 0, 0, 1, 110, 100), P('z')];
    /** @type {Array<{ at: number[], expected: boolean }>} */
    const probes = [
      { at: [100, 90, 20], expected: true },
      { at: [102, 95, 3], expected: true },
      { at: [105, 100, 5], expected: false },
      { at: [120, 100, 3], expected: false },
      { at: [102, 102, 3], expected: false },
    ];
    for (const { at, expected } of probes) {
      expect(intersects(rel, square(at[0], at[1], at[2]))).toBe(expected);
      expect(intersects(abs, square(at[0], at[1], at[2]))).toBe(expected);
    }
  });

  it('as-is: consecutive relative a commands advance the cursor', () => {
    const rel = [
      P('M', 100, 100),
      P('a', 5, 5, 0, 0, 1, 10, 0),
      P('a', 5, 5, 0, 0, 1, 10, 0),
      P('z'),
    ];
    expect(intersects(rel, square(100, 90, 30))).toBe(true);
    expect(intersects(rel, square(112, 95, 3))).toBe(true);
    expect(intersects(rel, square(119, 99, 3))).toBe(true);
    expect(intersects(rel, square(125, 100, 3))).toBe(false);
  });

  it('as-is: relative a with large-arc flag and far origin', () => {
    const rel = [P('M', 200, 200), P('a', 20, 20, 0, 0, 1, 40, 0), P('z')];
    expect(intersects(rel, square(220, 190, 5))).toBe(true);
    expect(intersects(rel, square(235, 200, 5))).toBe(false);
    const large = [P('M', 100, 100), P('a', 10, 10, 0, 1, 0, 10, 10), P('z')];
    expect(intersects(large, square(102, 108, 3))).toBe(true);
    expect(intersects(large, square(110, 110, 3))).toBe(false);
  });

  it('as-is: unknown commands are passed through unchanged', () => {
    /** @type {any} */
    const unknown = 'X';
    const data = [
      P('M', 0, 0),
      P(unknown, 10, 0),
      P(unknown, 10, 10),
      P(unknown, 0, 10),
    ];
    expect(intersects(data, square(5, 5))).toBe(true);
    expect(intersects(data, square(50, 50))).toBe(false);
  });

  it('as-is: empty path data never intersects', () => {
    expect(intersects([], square(0, 0))).toBe(false);
    expect(intersects([], [])).toBe(false);
  });

  it('as-is: input path data and args are not mutated', () => {
    const input = [P('m', 1, 1), P('l', 5, 5), P('c', 1, 2, 3, 4, 5, 6)];
    const snapshot = JSON.stringify(input);
    intersects(input, square(0, 0));
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
