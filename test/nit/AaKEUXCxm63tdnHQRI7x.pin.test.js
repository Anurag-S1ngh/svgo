import { describe, expect, it } from 'vitest';
import { parsePathData } from '../../lib/path.js';

// readNumber (lib/path.js:72) is not exported; it is pinned through
// parsePathData, which calls it for every numeric argument.

/**
 * @param {string} d
 * @returns {number[]}
 */
const firstArgs = (d) => {
  const data = parsePathData(d);
  return data.length === 0 ? [] : Array.from(data[0].args);
};

describe('readNumber via parsePathData', () => {
  it('reads plain integers', () => {
    expect(parsePathData('M10 20')).toEqual([{ command: 'M', args: [10, 20] }]);
  });

  it('reads signed numbers without separators', () => {
    expect(parsePathData('M-1.5-2.5')).toEqual([
      { command: 'M', args: [-1.5, -2.5] },
    ]);
    expect(firstArgs('M1-2')).toEqual([1, -2]);
  });

  it('reads an explicit plus sign', () => {
    expect(firstArgs('M+3 +4')).toEqual([3, 4]);
  });

  it('as-is: a plus sign directly after a whole number starts a new number', () => {
    expect(firstArgs('M1+2')).toEqual([1, 2]);
  });

  it('reads exponents with upper and lower case e', () => {
    expect(firstArgs('M1e2 2E-1')).toEqual([100, 0.2]);
    expect(firstArgs('M1.5e+3 2.5E-3')).toEqual([1500, 0.0025]);
    expect(firstArgs('M0.5e1 1')).toEqual([5, 1]);
  });

  it('reads exponent after a bare decimal point', () => {
    expect(firstArgs('M1.e2 3')).toEqual([100, 3]);
  });

  it('reads exponent sign followed by comma separator', () => {
    expect(firstArgs('M1e+2,3')).toEqual([100, 3]);
  });

  it('reads numbers starting with a decimal point', () => {
    expect(firstArgs('M.5.5')).toEqual([0.5, 0.5]);
    expect(firstArgs('M+.5e-1 .5')).toEqual([0.05, 0.5]);
  });

  it('splits chained decimals at the second decimal point', () => {
    expect(firstArgs('M1.5.5')).toEqual([1.5, 0.5]);
    expect(firstArgs('M1.2.3.4')).toEqual([1.2, 0.3]);
  });

  it('as-is: a decimal point right after a bare point starts a new number', () => {
    expect(firstArgs('M1..5')).toEqual([1, 0.5]);
  });

  it('as-is: a decimal point after an exponent starts a new number', () => {
    expect(firstArgs('M1e2.5 3')).toEqual([100, 0.5]);
    expect(firstArgs('M1 2e3.5')).toEqual([1, 2000]);
  });

  it('as-is: a dangling exponent marker is ignored when followed by space', () => {
    expect(firstArgs('M1e 2')).toEqual([1, 2]);
    expect(firstArgs('M1e+ 3')).toEqual([1, 3]);
  });

  it('as-is: a dangling exponent at the end leaves an incomplete command', () => {
    expect(parsePathData('M1e')).toEqual([]);
    expect(parsePathData('M1e-')).toEqual([]);
  });

  it('as-is: a second exponent marker aborts parsing', () => {
    expect(parsePathData('M1e5e3 4')).toEqual([]);
    expect(parsePathData('M1ee2 3')).toEqual([]);
    expect(parsePathData('M1e1e1 2')).toEqual([]);
  });

  it('as-is: lone signs and points are not numbers', () => {
    expect(parsePathData('M-')).toEqual([]);
    expect(parsePathData('M+')).toEqual([]);
    expect(parsePathData('M.')).toEqual([]);
    expect(parsePathData('M-.')).toEqual([]);
    expect(parsePathData('M. 2')).toEqual([]);
  });

  it('as-is: a sign directly followed by an exponent is not a number', () => {
    expect(parsePathData('M.e1 2')).toEqual([]);
    expect(parsePathData('M-e1 2')).toEqual([]);
  });

  it('as-is: double signs are not numbers', () => {
    expect(parsePathData('M--1 2')).toEqual([]);
    expect(parsePathData('M+-1 2')).toEqual([]);
  });

  it('as-is: unexpected characters stop the number and abort parsing', () => {
    expect(parsePathData('M1x')).toEqual([]);
    expect(parsePathData('M12abc')).toEqual([]);
    expect(parsePathData('M a')).toEqual([]);
  });

  it('as-is: a decimal exponent continues into a new decimal number', () => {
    expect(parsePathData('M1 2 L3e2.1 4')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [300, 0.1] },
    ]);
    expect(parsePathData('M0,0 1e-2.5 3')).toEqual([
      { command: 'M', args: [0, 0] },
      { command: 'L', args: [0.01, 0.5] },
    ]);
  });

  it('reads implicit lineto numbers after moveto', () => {
    expect(parsePathData('M1 2 3 4')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'L', args: [3, 4] },
    ]);
  });

  it('reads arc radii, rotation and endpoint with readNumber but flags by char', () => {
    expect(parsePathData('M1 2A1.5.5 30 1 0 3 4')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'A', args: [1.5, 0.5, 30, 1, 0, 3, 4] },
    ]);
    expect(parsePathData('M1 2a1 2 3 0 1 5 6')).toEqual([
      { command: 'M', args: [1, 2] },
      { command: 'a', args: [1, 2, 3, 0, 1, 5, 6] },
    ]);
  });

  it('reads very large integers as floats', () => {
    expect(firstArgs('M99999999999999999999 1')).toEqual([1e20, 1]);
  });
});
