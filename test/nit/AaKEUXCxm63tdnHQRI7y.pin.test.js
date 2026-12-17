import { describe, expect, it } from 'vitest';
import { parsePathData } from '../../lib/path.js';

describe('parsePathData pins', () => {
  it('as-is: empty string yields empty array', () => {
    expect(parsePathData('')).toEqual([]);
  });

  it('as-is: whitespace-only string yields empty array', () => {
    expect(parsePathData(' \t\r\n ')).toEqual([]);
  });

  it('parses a simple absolute moveto', () => {
    expect(parsePathData('M 10 20')).toEqual([
      { command: 'M', args: [10, 20] },
    ]);
  });

  it('as-is: leading non-moveto command yields empty array', () => {
    expect(parsePathData('L 10 20')).toEqual([]);
    expect(parsePathData('z')).toEqual([]);
  });

  it('as-is: leading number without command yields empty array', () => {
    expect(parsePathData('10 20')).toEqual([]);
  });

  it('treats subsequent M coordinates as implicit lineto', () => {
    expect(parsePathData('M1 2 3 4 5 6')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
      { command: 'L', args: [5, 6] },
    ]);
  });

  it('treats subsequent m coordinates as implicit relative lineto', () => {
    expect(parsePathData('m1 2 3 4')).toEqual([
      { command: 'm', args: [1, 2] },
      { command: 'l', args: [3, 4] },
    ]);
  });

  it('flushes commands without arguments', () => {
    expect(parsePathData('M0 0L1 1zM5 5Z')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'L', args: [1, 1] },
      { command: 'z', args: [] },
      { command: 'M', args: [5, 5] },
      { command: 'Z', args: [] },
    ]);
  });

  it('parses every command type with its argument count', () => {
    expect(
      parsePathData(
        'M0 0H1h2V3v4C1 2 3 4 5 6c1 2 3 4 5 6S1 2 3 4s1 2 3 4Q1 2 3 4q1 2 3 4T1 2t3 4',
      ),
    ).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'H', args: [1] },
      { command: 'h', args: [2] },
      { command: 'V', args: [3] },
      { command: 'v', args: [4] },
      { command: 'C', args: [1, 2, 3, 4, 5, 6] },
      { command: 'c', args: [1, 2, 3, 4, 5, 6] },
      { command: 'S', args: [1, 2, 3, 4] },
      { command: 's', args: [1, 2, 3, 4] },
      { command: 'Q', args: [1, 2, 3, 4] },
      { command: 'q', args: [1, 2, 3, 4] },
      { command: 'T', args: [1, 2] },
      { command: 't', args: [3, 4] },
    ]);
  });

  it('repeats implicit commands for extra argument groups', () => {
    expect(parsePathData('M0 0H1 2 3')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'H', args: [1] },
      { command: 'H', args: [2] },
      { command: 'H', args: [3] },
    ]);
  });

  it('allows a single comma between arguments', () => {
    expect(parsePathData('M1,2 L3 ,4')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
  });

  it('as-is: double comma stops parsing and drops partial arguments', () => {
    expect(parsePathData('M1,,2')).toEqual([]);
    expect(parsePathData('M0 0L1,,2 3')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
  });

  it('as-is: comma before a command stops parsing', () => {
    expect(parsePathData('M1 2,L3 4')).toEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('as-is: trailing comma is ignored', () => {
    expect(parsePathData('M1 2,')).toEqual([{ command: 'M', args: [1, 2] }]);
  });

  it('as-is: leading comma before arguments yields empty array', () => {
    expect(parsePathData('M,1 2')).toEqual([]);
  });

  it('as-is: new command with unflushed arguments stops parsing', () => {
    expect(parsePathData('M1 2L3L4 5')).toEqual([
      { command: 'M', args: [1, 2] },
    ]);
  });

  it('as-is: invalid character stops parsing', () => {
    expect(parsePathData('M1 2 x 3 4')).toEqual([
      { command: 'M', args: [1, 2] },
    ]);
    expect(parsePathData('M1 2 L3 4 #')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
  });

  it('as-is: lone sign yields empty array', () => {
    expect(parsePathData('M- 1')).toEqual([]);
    expect(parsePathData('M.')).toEqual([]);
  });

  it('parses compact numbers with signs, decimals and exponents', () => {
    expect(parsePathData('M.5.5-.5-.5')).toEqual([
      { command: 'M', args: [0.5, 0.5] },
      { command: 'L', args: [-0.5, -0.5] },
    ]);
    expect(parsePathData('M1e2 -3.5E-1 +4e+1 2.5e1')).toEqual([
      { command: 'M', args: [100, -0.35] },
      { command: 'L', args: [40, 25] },
    ]);
    expect(parsePathData('M1.5.5')).toEqual([
      { command: 'M', args: [1.5, 0.5] },
    ]);
  });

  it('as-is: plus sign after digits starts a new number', () => {
    expect(parsePathData('M1+2')).toEqual([{ command: 'M', args: [1, 2] }]);
  });

  it('as-is: trailing exponent marker is dropped by parseFloat', () => {
    expect(parsePathData('M1e 2')).toEqual([{ command: 'M', args: [1, 2] }]);
  });

  it('as-is: lowercase and uppercase arcs take absolute radii', () => {
    expect(parsePathData('M0 0a-10 -20 30 1 0 5 6A-1 -2 -3 0 1 -5 -6')).toEqual(
      [
        { command: 'M', args: [0, 0] },
        { command: 'a', args: [10, 20, 30, 1, 0, 5, 6] },
        { command: 'A', args: [1, 2, -3, 0, 1, -5, -6] },
      ],
    );
  });

  it('parses arc flags without separators', () => {
    expect(parsePathData('M0 0A1 1 0 0110 10')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'A', args: [1, 1, 0, 0, 1, 10, 10] },
    ]);
    expect(parsePathData('M0 0a1 1 0 1,0 5 5 1 1 0 0 1 2 2')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'a', args: [1, 1, 0, 1, 0, 5, 5] },
      { command: 'a', args: [1, 1, 0, 0, 1, 2, 2] },
    ]);
  });

  it('as-is: invalid arc flag stops parsing', () => {
    expect(parsePathData('M0 0A1 1 0 2 0 1 1')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
    expect(parsePathData('M0 0A1 1 0 1 -1 1 1')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
  });

  it('as-is: incomplete arc is dropped', () => {
    expect(parsePathData('M0 0A1 1 0 1 0 5')).toEqual([
      { command: 'M', args: [0, 0] },
    ]);
  });
});
