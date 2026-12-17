import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} attr
 * @param {string} value
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (attr, value, params) =>
  optimize(`<svg xmlns="http://www.w3.org/2000/svg" ${attr}="${value}"/>`, {
    plugins: [{ name: 'cleanupListOfValues', params }],
  }).data;

/**
 * @param {string} attr
 * @param {string} out
 * @returns {string}
 */
const expected = (attr, out) =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attr}="${out}"/>`;

describe('cleanupListOfValues pin (roundValues)', () => {
  it('as-is: rounds points to 3 decimals and splits on commas/whitespace', () => {
    expect(run('points', '208.250977 77.1308594,223.069336 1.5')).toBe(
      expected('points', '208.251 77.131 223.069 1.5'),
    );
  });

  it('as-is: rounds viewBox with default precision', () => {
    expect(run('viewBox', '0 0 200.28423 200.28423')).toBe(
      expected('viewBox', '0 0 200.284 200.284'),
    );
  });

  it('as-is: honours floatPrecision', () => {
    expect(
      run('viewBox', '0 0 200.28423 200.28423', { floatPrecision: 1 }),
    ).toBe(expected('viewBox', '0 0 200.3 200.3'));
  });

  it('as-is: floatPrecision 0 rounds tiny values to 0', () => {
    expect(run('x', '0.0001', { floatPrecision: 0 })).toBe(expected('x', '0'));
  });

  it('as-is: keeps the "new" keyword in enable-background', () => {
    expect(run('enable-background', 'new 0 0 100.12345 100.98765')).toBe(
      expected('enable-background', 'new 0 0 100.123 100.988'),
    );
  });

  it('as-is: any non-numeric element containing "new" becomes "new"', () => {
    expect(run('x', 'newx new 1')).toBe(expected('x', 'new new 1'));
  });

  it('as-is: removes leading zeros by default and strips plus sign', () => {
    expect(run('x', '0.5 -0.5 +0.25')).toBe(expected('x', '.5 -.5 .25'));
  });

  it('as-is: leadingZero false keeps leading zeros', () => {
    expect(run('x', '0.5 -0.5', { leadingZero: false })).toBe(
      expected('x', '0.5 -0.5'),
    );
  });

  it('as-is: removes default px units', () => {
    expect(run('x', '10px 5.55555px')).toBe(expected('x', '10 5.556'));
  });

  it('as-is: defaultPx false keeps px units', () => {
    expect(run('x', '10px 5px', { defaultPx: false })).toBe(
      expected('x', '10px 5px'),
    );
  });

  it('as-is: converts absolute units to px only when shorter', () => {
    expect(run('x', '1in 2cm 3mm 4pt 1pc')).toBe(
      expected('x', '96 2cm 3mm 4pt 16'),
    );
  });

  it('as-is: convertToPx false keeps absolute units', () => {
    expect(run('x', '1in 2cm 3mm 4pt 1pc', { convertToPx: false })).toBe(
      expected('x', '1in 2cm 3mm 4pt 1pc'),
    );
  });

  it('as-is: convertToPx false and defaultPx false leave values as they are', () => {
    expect(run('x', '1in', { convertToPx: false, defaultPx: false })).toBe(
      expected('x', '1in'),
    );
    expect(
      run('x', '1px 2.5px', { defaultPx: false, convertToPx: false }),
    ).toBe(expected('x', '1px 2.5px'));
  });

  it('as-is: relative units and percentages are not converted', () => {
    expect(run('x', '1.5em 2ex 50% 1m 1ft')).toBe(
      expected('x', '1.5em 2ex 50% 1m 1ft'),
    );
  });

  it('as-is: long absolute values become shorter px values', () => {
    expect(run('x', '10.00000mm')).toBe(expected('x', '37.795'));
    expect(run('x', '0.3333cm 0.5in')).toBe(expected('x', '12.597 48'));
    expect(run('x', '12.5mm 0.1cm 100px 1.0in', { floatPrecision: 2 })).toBe(
      expected('x', '47.24 3.78 100 96'),
    );
  });

  it('as-is: handles exponent notation', () => {
    expect(run('x', '1e2 1E-2 .5e1')).toBe(expected('x', '100 .01 5'));
  });

  it('as-is: collapses messy separators and drops empty elements', () => {
    expect(run('x', '  1  ,  2 ,3,,4  ')).toBe(expected('x', '1 2 3 4'));
    expect(run('x', '1,2,3')).toBe(expected('x', '1 2 3'));
  });

  it('as-is: passes through unknown tokens', () => {
    expect(run('x', 'abc 1.23456 def')).toBe(expected('x', 'abc 1.235 def'));
  });

  it('as-is: empty and whitespace-only values become empty', () => {
    expect(run('x', '')).toBe(expected('x', ''));
    expect(run('x', '   ')).toBe(expected('x', ''));
  });

  it('as-is: normalizes negative zero and zero variants', () => {
    expect(run('x', '-0 0.0 -.0')).toBe(expected('x', '0 0 0'));
  });

  it('as-is: processes stroke-dasharray, dx and dy', () => {
    expect(run('stroke-dasharray', '5.12345, 3.98765 1px')).toBe(
      expected('stroke-dasharray', '5.123 3.988 1'),
    );
    expect(run('dx', '0.1234567 -0.0004')).toBe(expected('dx', '.123 0'));
    expect(run('dy', '1.0001pt 0.0000001')).toBe(expected('dy', '1.333 0'));
  });

  it('as-is: ignores attributes that are not handled', () => {
    expect(run('width', '0.123456789')).toBe(expected('width', '0.123456789'));
  });

  it('as-is: processes y and every handled attribute on one element', () => {
    const out = optimize(
      '<svg xmlns="http://www.w3.org/2000/svg" x="1.23456" y="2.34567" dx="0.55555" dy="0.44444"/>',
      { plugins: ['cleanupListOfValues'] },
    ).data;
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" x="1.235" y="2.346" dx=".556" dy=".444"/>',
    );
  });
});
