import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} svg
 * @param {object=} params
 * @returns {string}
 */
const run = (svg, params = {}) =>
  optimize(svg, { plugins: [{ name: 'cleanupNumericValues', params }] }).data;

describe('cleanupNumericValues pin', () => {
  it('as-is: rounds to 3 decimals and strips leading zero by default', () => {
    expect(run('<svg width="1.23456" height="0.5"/>')).toBe(
      '<svg width="1.235" height=".5"/>',
    );
  });

  it('as-is: honours floatPrecision 1', () => {
    expect(
      run('<svg width="1.23456" height="0.5"/>', { floatPrecision: 1 }),
    ).toBe('<svg width="1.2" height=".5"/>');
  });

  it('as-is: honours floatPrecision 0', () => {
    expect(
      run('<svg width="1.23456" height="0.5"/>', { floatPrecision: 0 }),
    ).toBe('<svg width="1" height="1"/>');
  });

  it('as-is: leadingZero false keeps zeros and drops plus sign', () => {
    expect(
      run('<svg width="0.5" height="-0.5" x="+0.25"/>', { leadingZero: false }),
    ).toBe('<svg width="0.5" height="-0.5" x="0.25"/>');
  });

  it('as-is: leadingZero true strips zeros including negatives', () => {
    expect(run('<svg width="0.5" height="-0.5" x="+0.25"/>')).toBe(
      '<svg width=".5" height="-.5" x=".25"/>',
    );
  });

  it('as-is: removes default px units', () => {
    expect(run('<svg width="10px" height="1.5px"/>')).toBe(
      '<svg width="10" height="1.5"/>',
    );
  });

  it('as-is: defaultPx false keeps px units', () => {
    expect(
      run('<svg width="10px" height="1.5px"/>', { defaultPx: false }),
    ).toBe('<svg width="10px" height="1.5px"/>');
  });

  it('as-is: converts absolute units to px only when shorter', () => {
    expect(
      run('<svg width="1in" height="2cm" x="10mm" y="12pt" z="3pc"/>'),
    ).toBe('<svg width="96" height="2cm" x="10mm" y="16" z="48"/>');
  });

  it('as-is: convertToPx false leaves absolute units alone', () => {
    expect(
      run('<svg width="1in" height="2cm" x="10mm" y="12pt" z="3pc"/>', {
        convertToPx: false,
      }),
    ).toBe('<svg width="1in" height="2cm" x="10mm" y="12pt" z="3pc"/>');
  });

  it('as-is: convertToPx false with defaultPx false leaves all alone', () => {
    expect(
      run('<svg width="1in" height="2cm" x="10mm" y="12pt" z="3pc"/>', {
        convertToPx: false,
        defaultPx: false,
      }),
    ).toBe('<svg width="1in" height="2cm" x="10mm" y="12pt" z="3pc"/>');
  });

  it('as-is: converted px kept when defaultPx false', () => {
    expect(
      run('<svg width="1in" height="2cm" x="10mm" y="12pt" z="3pc"/>', {
        defaultPx: false,
      }),
    ).toBe('<svg width="96px" height="2cm" x="10mm" y="16px" z="48px"/>');
  });

  it('as-is: converts with rounding to floatPrecision', () => {
    expect(run('<svg width="1.000001cm" height="0.1mm" x="100.0001mm"/>')).toBe(
      '<svg width="37.795" height=".1mm" x="377.953"/>',
    );
  });

  it('as-is: relative and unknown units are untouched', () => {
    expect(run('<svg width="1em" height="2ex" x="50%" y="3m" z="1ft"/>')).toBe(
      '<svg width="1em" height="2ex" x="50%" y="3m" z="1ft"/>',
    );
  });

  it('as-is: normalizes numbers with relative units and exponents', () => {
    expect(
      run('<svg width="1.50em" height="0.50%" x="1e3" y="1.5E-2" z="1e-7"/>'),
    ).toBe('<svg width="1.5em" height=".5%" x="1000" y=".015" z="0"/>');
  });

  it('as-is: skips the version attribute', () => {
    expect(run('<svg version="1.10" width="1.10"/>')).toBe(
      '<svg version="1.10" width="1.1"/>',
    );
  });

  it('as-is: rounds viewBox and normalizes separators', () => {
    expect(run('<svg viewBox=" 0 0 100.12345 50.98765 "/>')).toBe(
      '<svg viewBox="0 0 100.123 50.988"/>',
    );
    expect(
      run('<svg viewBox="0,0,100.12345,50.98765"/>', { floatPrecision: 1 }),
    ).toBe('<svg viewBox="0 0 100.1 51"/>');
  });

  it('as-is: viewBox keeps non-numeric tokens and handles exponents', () => {
    expect(run('<svg viewBox="0, 0 ,10.55 abc"/>')).toBe(
      '<svg viewBox="0 0 10.55 abc"/>',
    );
    expect(run('<svg viewBox="0 0 1e2 5.0"/>')).toBe(
      '<svg viewBox="0 0 100 5"/>',
    );
  });

  it('as-is: empty viewBox becomes 0', () => {
    expect(run('<svg viewBox=""/>')).toBe('<svg viewBox="0"/>');
  });

  it('as-is: non-numeric attributes are untouched', () => {
    expect(
      run(
        '<svg id="a1" class="1.5" fill="red" stroke-width=".50" opacity="5."/>',
      ),
    ).toBe(
      '<svg id="a1" class="1.5" fill="red" stroke-width=".5" opacity="5."/>',
    );
  });

  it('as-is: processes nested elements and zero values', () => {
    expect(
      run(
        '<svg><g x="1.0000" y="0.0"><rect width="0.0px" height="-0"/></g></svg>',
      ),
    ).toBe('<svg><g x="1" y="0"><rect width="0" height="0"/></g></svg>');
  });

  it('as-is: values with whitespace or lists do not match', () => {
    expect(run('<svg width=" 1.5" height="1.5 " x="" y="1 2"/>')).toBe(
      '<svg width=" 1.5" height="1.5 " x="" y="1 2"/>',
    );
  });

  it('as-is: px conversion handles negatives and tiny values', () => {
    expect(
      run(
        '<svg width="1.5px" height="2.54cm" x="1.9999px" y="0.001mm" z="-2.54cm"/>',
      ),
    ).toBe('<svg width="1.5" height="96" x="2" y=".004" z="-96"/>');
  });

  it('as-is: tiny and huge numbers with low precision', () => {
    expect(
      run('<svg width="0.0001px" x="9007199254740993px"/>', {
        floatPrecision: 2,
      }),
    ).toBe('<svg width="0" x="9007199254740992"/>');
  });
});
