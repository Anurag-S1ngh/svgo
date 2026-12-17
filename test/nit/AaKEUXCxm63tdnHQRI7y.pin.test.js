import { describe, expect, it } from 'vitest';
import { parsePathData } from '../../lib/path.js';

describe('parsePathData characterization', () => {
  it('as-is: empty and whitespace-only strings give no items', () => {
    expect(parsePathData('')).toEqual([]);
    expect(parsePathData('   \t\r\n')).toEqual([]);
  });

  it('as-is: parses a simple moveto with space or comma separator', () => {
    expect(parsePathData('M10 20')).toEqual([{ command: 'M', args: [10, 20] }]);
    expect(parsePathData('M10,20')).toEqual([{ command: 'M', args: [10, 20] }]);
  });

  it('as-is: extra moveto coordinates become implicit lineto', () => {
    expect(parsePathData('M 10 20 30 40')).toEqual([
      { command: 'M', args: [10, 20] },
      { command: 'L', args: [30, 40] },
    ]);
    expect(parsePathData('m1 2 3 4')).toEqual([
      { command: 'm', args: [1, 2] },
      { command: 'l', args: [3, 4] },
    ]);
    expect(parsePathData('M1 2 3 4 5 6 7')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
      { command: 'L', args: [5, 6] },
    ]);
  });

  it('as-is: flushes closepath commands without arguments', () => {
    expect(parsePathData('M0 0L1 1z')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'L', args: [1, 1] },
      { command: 'z', args: [] },
    ]);
    expect(parsePathData('M0 0 Z')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'Z', args: [] },
    ]);
  });

  it('as-is: returns nothing when the first command is not moveto', () => {
    expect(parsePathData('L10 10')).toEqual([]);
    expect(parsePathData('z')).toEqual([]);
  });

  it('as-is: returns nothing for a non-command, non-number leading character', () => {
    expect(parsePathData('x')).toEqual([]);
    expect(parsePathData('10 20')).toEqual([]);
  });

  it('as-is: stops when a command starts before previous arguments are complete', () => {
    expect(parsePathData('M0 0 L')).toEqual([{ command: 'M', args: [0, 0] }]);
    expect(parsePathData('M0 0 L1 L2 3')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
    expect(parsePathData('M1 2 3 L4 5')).toEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('as-is: handles comma rules (double, leading, trailing, before command)', () => {
    expect(parsePathData('M0,,0')).toEqual([]);
    expect(parsePathData('M,0 0')).toEqual([]);
    expect(parsePathData('M0 0,')).toEqual([{ command: 'M', args: [0, 0] }]);
    expect(parsePathData('M1,2,3,4')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
    expect(parsePathData('M1 2,L3 4')).toEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('as-is: parses commands with differing argument counts', () => {
    expect(parsePathData('M0 0H5V6h-1v-2')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'H', args: [5] },
      { command: 'V', args: [6] },
      { command: 'h', args: [-1] },
      { command: 'v', args: [-2] },
    ]);
    expect(parsePathData('M0 0S1 2 3 4Q5 6 7 8T9 10t1 2')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'S', args: [1, 2, 3, 4] },
      { command: 'Q', args: [5, 6, 7, 8] },
      { command: 'T', args: [9, 10] },
      { command: 't', args: [1, 2] },
    ]);
  });

  it('as-is: repeats implicit commands for extra arguments', () => {
    expect(parsePathData('M0 0C1 2 3 4 5 6 7 8 9 10 11 12')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'C', args: [1, 2, 3, 4, 5, 6] },
      { command: 'C', args: [7, 8, 9, 10, 11, 12] },
    ]);
  });

  it('as-is: drops incomplete trailing arguments', () => {
    expect(parsePathData('M10 20 30')).toEqual([
      { command: 'M', args: [10, 20] },
    ]);
  });

  it('as-is: parses arcs with flags', () => {
    expect(parsePathData('M0 0A1 2 3 0 1 4 5')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'A', args: [1, 2, 3, 0, 1, 4, 5] },
    ]);
  });

  it('as-is: arc radii are converted to absolute values', () => {
    expect(parsePathData('M0 0a-1-2 30 1 0 4 5')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'a', args: [1, 2, 30, 1, 0, 4, 5] },
    ]);
  });

  it('as-is: arc flags may be written without separators', () => {
    expect(parsePathData('M0 0A1 2 3 01 4 5')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'A', args: [1, 2, 3, 0, 1, 4, 5] },
    ]);
  });

  it('as-is: invalid arc flag or incomplete arc stops parsing', () => {
    expect(parsePathData('M0 0A1 2 3 2 1 4 5')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
    expect(parsePathData('M0 0A1 2 3 0 1 4')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
  });

  it('as-is: parses consecutive arcs and following commands', () => {
    expect(parsePathData('M0 0A1 2 3 0 1 4 5 6 7 8 1 0 9 10')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'A', args: [1, 2, 3, 0, 1, 4, 5] },
      { command: 'A', args: [6, 7, 8, 1, 0, 9, 10] },
    ]);
    expect(parsePathData('M0 0 A 1 2 3 0 1 4 5 L1 1')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'A', args: [1, 2, 3, 0, 1, 4, 5] },
      { command: 'L', args: [1, 1] },
    ]);
  });

  it('as-is: parses exponents, signs and compact decimals', () => {
    expect(parsePathData('M1e2 2E-1')).toEqual([
      { command: 'M', args: [100, 0.2] },
    ]);
    expect(parsePathData('M.5.5')).toEqual([
      { command: 'M', args: [0.5, 0.5] },
    ]);
    expect(parsePathData('M-1-2')).toEqual([{ command: 'M', args: [-1, -2] }]);
    expect(parsePathData('M+1 +2')).toEqual([{ command: 'M', args: [1, 2] }]);
    expect(parsePathData('M1.5.5 2')).toEqual([
      { command: 'M', args: [1.5, 0.5] },
    ]);
  });

  it('as-is: tolerates dangling exponent markers', () => {
    expect(parsePathData('M1e 2')).toEqual([{ command: 'M', args: [1, 2] }]);
    expect(parsePathData('M5 5e+')).toEqual([{ command: 'M', args: [5, 5] }]);
  });

  it('as-is: malformed numbers stop parsing', () => {
    expect(parsePathData('M- 2')).toEqual([]);
    expect(parsePathData('M1-')).toEqual([]);
    expect(parsePathData('M 1')).toEqual([]);
    expect(parsePathData('M1 2x')).toEqual([{ command: 'M', args: [1, 2] }]);
  });

  it('as-is: treats a second dot as the start of a new number', () => {
    expect(parsePathData('M1..2 3')).toEqual([
      { command: 'M', args: [1, 0.2] },
    ]);
  });

  it('as-is: whitespace of every kind separates numbers', () => {
    expect(parsePathData('M1\t2\r\n3 4')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
  });
});
