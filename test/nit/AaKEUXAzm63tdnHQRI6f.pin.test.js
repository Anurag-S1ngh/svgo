import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} attrs attributes for the root svg element
 * @param {Record<string, unknown>=} params plugin params
 * @returns {string}
 */
const run = (attrs, params) =>
  optimize(`<svg xmlns="http://www.w3.org/2000/svg" ${attrs}/>`, {
    plugins: [
      {
        name: 'cleanupNumericValues',
        params: /** @type {any} */ (params),
      },
    ],
  }).data;

/**
 * @param {string} attrs
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const attrsOut = (attrs, params) =>
  run(attrs, params)
    .replace('<svg xmlns="http://www.w3.org/2000/svg"', '')
    .replace(/\s*\/>$/, '')
    .trim();

describe('cleanupNumericValues pin', () => {
  it('as-is: rounds to default precision and strips default px', () => {
    expect(attrsOut('width="1.23456" height="20px"')).toBe(
      'width="1.235" height="20"',
    );
  });

  it('as-is: converts absolute units to px when shorter', () => {
    expect(attrsOut('width="1in" height="12pt" x="2.54cm" y="1pc"')).toBe(
      'width="96" height="16" x="96" y="16"',
    );
  });

  it('as-is: keeps absolute unit when px form is not shorter', () => {
    expect(attrsOut('width="1mm" height="1cm" x="10cm"')).toBe(
      'width="1mm" height="1cm" x="10cm"',
    );
  });

  it('as-is: converts mm when px form is shorter', () => {
    expect(attrsOut('width="25.4mm"')).toBe('width="96"');
  });

  it('as-is: convertToPx false keeps absolute units', () => {
    expect(attrsOut('width="1in" height="12pt"', { convertToPx: false })).toBe(
      'width="1in" height="12pt"',
    );
  });

  it('as-is: relative and unknown-to-table units are not converted', () => {
    expect(
      attrsOut('width="1.23456em" height="2.34567ex" x="50.12356%" y="1m"'),
    ).toBe('width="1.235em" height="2.346ex" x="50.124%" y="1m"');
  });

  it('as-is: ft unit is matched but never converted', () => {
    expect(attrsOut('width="1.23456ft"')).toBe('width="1.235ft"');
  });

  it('as-is: defaultPx false keeps px units', () => {
    expect(
      attrsOut('width="20px" height="1.23456px"', { defaultPx: false }),
    ).toBe('width="20px" height="1.235px"');
  });

  it('as-is: defaultPx false still shows px after conversion', () => {
    expect(attrsOut('width="1in"', { defaultPx: false })).toBe('width="96px"');
  });

  it('as-is: leadingZero true removes leading zeros', () => {
    expect(attrsOut('x="0.5" y="-0.25" width="0.0004"')).toBe(
      'x=".5" y="-.25" width="0"',
    );
  });

  it('as-is: leadingZero false keeps leading zeros', () => {
    expect(
      attrsOut('x="0.5" y="-0.25" width=".75"', { leadingZero: false }),
    ).toBe('x="0.5" y="-0.25" width="0.75"');
  });

  it('as-is: floatPrecision option changes rounding', () => {
    expect(
      attrsOut('x="1.23456" y="1.5" width="2.5mm"', { floatPrecision: 0 }),
    ).toBe('x="1" y="2" width="9"');
    expect(attrsOut('x="1.23456"', { floatPrecision: 1 })).toBe('x="1.2"');
  });

  it('as-is: exponent and plus sign values are normalised', () => {
    expect(attrsOut('x="1e2" y="+5" width="1.5e-2px" height="2E1"')).toBe(
      'x="100" y="5" width=".015" height="20"',
    );
  });

  it('as-is: version attribute is never rounded', () => {
    expect(attrsOut('version="1.10" x="1.10"')).toBe('version="1.10" x="1.1"');
  });

  it('as-is: non-numeric values are left untouched', () => {
    expect(
      attrsOut('fill="red" width="auto" x=" 5" y="5 px" height="1.2.3"'),
    ).toBe('fill="red" width="auto" x=" 5" y="5 px" height="1.2.3"');
  });

  it('as-is: viewBox is rounded and joined with spaces', () => {
    expect(attrsOut('viewBox="20.000001 -19.99999 17.123456 70.708090"')).toBe(
      'viewBox="20 -20 17.123 70.708"',
    );
  });

  it('as-is: viewBox accepts commas, trims and respects precision', () => {
    expect(attrsOut('viewBox="  0,0, 10.55555 ,  20.44444 "')).toBe(
      'viewBox="0 0 10.556 20.444"',
    );
    expect(
      attrsOut('viewBox="0 0 10.55555 20.44444"', { floatPrecision: 1 }),
    ).toBe('viewBox="0 0 10.6 20.4"');
  });

  it('as-is: viewBox with non-numeric token keeps that token', () => {
    expect(attrsOut('viewBox="0 0 abc 10.5555"')).toBe(
      'viewBox="0 0 abc 10.556"',
    );
  });

  it('as-is: viewBox with empty string becomes zero', () => {
    expect(attrsOut('viewBox=""')).toBe('viewBox="0"');
  });

  it('as-is: nested elements are all processed', () => {
    const out = optimize(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1.23456 2"><g><rect width="1in" height="0.5px"/></g></svg>',
      { plugins: ['cleanupNumericValues'] },
    ).data;
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1.235 2"><g><rect width="96" height=".5"/></g></svg>',
    );
  });

  it('as-is: zero values', () => {
    expect(attrsOut('x="0" y="0px" width="0.0000"')).toBe(
      'x="0" y="0" width="0"',
    );
  });
});
