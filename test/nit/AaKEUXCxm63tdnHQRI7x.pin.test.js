import { describe, expect, it } from 'vitest';
import { parsePathData } from '../../lib/path.js';

/**
 * readNumber is module-private, so it is pinned through parsePathData.
 */
describe('readNumber via parsePathData (lib/path.js)', () => {
  it('reads plain whole numbers', () => {
    expect(parsePathData('M10 20')).toStrictEqual([
      { command: 'M', args: [10, 20] },
    ]);
  });

  it('reads signed numbers, sign directly after a number splits it', () => {
    expect(parsePathData('M-5-6')).toStrictEqual([
      { command: 'M', args: [-5, -6] },
    ]);
    expect(parsePathData('M+5 +6')).toStrictEqual([
      { command: 'M', args: [5, 6] },
    ]);
    expect(parsePathData('M1-2')).toStrictEqual([
      { command: 'M', args: [1, -2] },
    ]);
    expect(parsePathData('M0.5-.5')).toStrictEqual([
      { command: 'M', args: [0.5, -0.5] },
    ]);
  });

  it('reads decimals starting with a decimal point', () => {
    expect(parsePathData('M.5.5')).toStrictEqual([
      { command: 'M', args: [0.5, 0.5] },
    ]);
    expect(parsePathData('M-.5 1')).toStrictEqual([
      { command: 'M', args: [-0.5, 1] },
    ]);
  });

  it('as-is: a second decimal point starts a new number', () => {
    expect(parsePathData('M1.5.5')).toStrictEqual([
      { command: 'M', args: [1.5, 0.5] },
    ]);
    expect(parsePathData('M1..2 3')).toStrictEqual([
      { command: 'M', args: [1, 0.2] },
    ]);
    expect(parsePathData('M1.2.3.4')).toStrictEqual([
      { command: 'M', args: [1.2, 0.3] },
    ]);
  });

  it('reads exponents with lower and upper case e and signs', () => {
    expect(parsePathData('M1e2 2E-1')).toStrictEqual([
      { command: 'M', args: [100, 0.2] },
    ]);
    expect(parsePathData('M1e+2,3')).toStrictEqual([
      { command: 'M', args: [100, 3] },
    ]);
  });

  it('as-is: exponent allowed right after a trailing decimal point', () => {
    expect(parsePathData('M1.e2 3')).toStrictEqual([
      { command: 'M', args: [100, 3] },
    ]);
  });

  it('as-is: a dot inside an exponent starts a new number', () => {
    expect(parsePathData('M1e5.5 2')).toStrictEqual([
      { command: 'M', args: [100000, 0.5] },
    ]);
    expect(parsePathData('M1.2e3.4 5')).toStrictEqual([
      { command: 'M', args: [1200, 0.4] },
    ]);
  });

  it('as-is: dangling exponent marker is dropped from the value', () => {
    expect(parsePathData('M1e 2')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1e+ 2')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('as-is: a second exponent marker makes the number unreadable', () => {
    expect(parsePathData('M1e2e3 4')).toStrictEqual([]);
    expect(parsePathData('M1ee 2')).toStrictEqual([]);
  });

  it('as-is: repeated or misplaced signs make the number unreadable', () => {
    expect(parsePathData('M+-1 2')).toStrictEqual([]);
    expect(parsePathData('M--1 2')).toStrictEqual([]);
    expect(parsePathData('M- 1')).toStrictEqual([]);
    expect(parsePathData('M+ 1')).toStrictEqual([]);
  });

  it('as-is: a lone dot or dot followed by exponent is unreadable', () => {
    expect(parsePathData('M. 1')).toStrictEqual([]);
    expect(parsePathData('M.e1 2')).toStrictEqual([]);
  });

  it('as-is: non-numeric characters stop parsing', () => {
    expect(parsePathData('M12abc')).toStrictEqual([]);
    expect(parsePathData('M1 2 x')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('as-is: trailing junk after complete arguments is ignored', () => {
    expect(parsePathData('M1 2e')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1 2e+')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1 2 .')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1 2 +')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1+2 3')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('treats extra moveto coordinate pairs as implicit lineto', () => {
    expect(parsePathData('M1 2 3 4')).toStrictEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
    expect(parsePathData('m1 2 3 4')).toStrictEqual([
      { command: 'm', args: [1, 2] },
      { command: 'l', args: [3, 4] },
    ]);
  });

  it('as-is: leading non-moveto command and empty input yield nothing', () => {
    expect(parsePathData('L1 2')).toStrictEqual([]);
    expect(parsePathData('')).toStrictEqual([]);
    expect(parsePathData('1 2')).toStrictEqual([]);
  });

  it('as-is: incomplete trailing arguments are dropped', () => {
    expect(parsePathData('M1 2 3')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1 2L3')).toStrictEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('reads commas between arguments and stops on doubled commas', () => {
    expect(parsePathData('M1,2,3,4')).toStrictEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
    expect(parsePathData('M1,,2')).toStrictEqual([]);
    expect(parsePathData('M1,L2 3')).toStrictEqual([]);
  });

  it('reads arc arguments with numbers, flags and absolute radii', () => {
    expect(parsePathData('A-5-6 30 1 0 10 20')).toStrictEqual([]);
    expect(parsePathData('M0 0A-5-6 30 1 0 10 20')).toStrictEqual([
      { command: 'M', args: [0, 0] },
      { command: 'A', args: [5, 6, 30, 1, 0, 10, 20] },
    ]);
    expect(parsePathData('M0 0a1.5 2.5 -45 0 1 .5-.5')).toStrictEqual([
      { command: 'M', args: [0, 0] },
      { command: 'a', args: [1.5, 2.5, -45, 0, 1, 0.5, -0.5] },
    ]);
  });

  it('reads arc flags without separators', () => {
    expect(parsePathData('M0 0a1 1 0 1110 10')).toStrictEqual([
      { command: 'M', args: [0, 0] },
      { command: 'a', args: [1, 1, 0, 1, 1, 10, 10] },
    ]);
  });

  it('as-is: invalid arc flag stops parsing', () => {
    expect(parsePathData('M0 0A1 1 0 2 0 5 5')).toStrictEqual([
      { command: 'M', args: [0, 0] },
    ]);
  });

  it('parses several commands in sequence including closepath', () => {
    expect(parsePathData('M1 2h3v4zM5 6')).toStrictEqual([
      { command: 'M', args: [1, 2] },
      { command: 'h', args: [3] },
      { command: 'v', args: [4] },
      { command: 'z', args: [] },
      { command: 'M', args: [5, 6] },
    ]);
  });
});
