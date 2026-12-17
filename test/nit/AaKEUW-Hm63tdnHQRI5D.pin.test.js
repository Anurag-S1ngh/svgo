import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} attr
 * @param {string} value
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (attr, value, params = {}) => {
  const result = optimize(
    `<svg xmlns="http://www.w3.org/2000/svg"><g ${attr}="${value}"/></svg>`,
    { plugins: [{ name: 'cleanupListOfValues', params }] },
  );
  return result.data;
};

/**
 * @param {string} attr
 * @param {string} value
 * @returns {string}
 */
const out = (attr, value) =>
  `<svg xmlns="http://www.w3.org/2000/svg"><g ${attr}="${value}"/></svg>`;

describe('cleanupListOfValues roundValues pin', () => {
  it('as-is: rounds points, strips leading zero and trailing zeros', () => {
    expect(run('points', '0.123456 1.5 2.0')).toBe(out('points', '.123 1.5 2'));
  });

  it('as-is: handles comma and mixed separators', () => {
    expect(run('points', '1.23456, 7.891011,3')).toBe(
      out('points', '1.235 7.891 3'),
    );
    expect(run('x', '1 , 2')).toBe(out('x', '1 2'));
    expect(run('x', ',1')).toBe(out('x', '1'));
  });

  it('as-is: rounds viewBox', () => {
    expect(run('viewBox', '0 0 200.28423 200.28423')).toBe(
      out('viewBox', '0 0 200.284 200.284'),
    );
  });

  it('as-is: keeps "new" in enable-background and rounds the rest', () => {
    expect(run('enable-background', 'new 0 0 1.23456 2.34567')).toBe(
      out('enable-background', 'new 0 0 1.235 2.346'),
    );
  });

  it('as-is: any non-numeric token containing "new" collapses to "new"', () => {
    expect(run('enable-background', 'renew')).toBe(
      out('enable-background', 'new'),
    );
    expect(run('x', 'new1 2')).toBe(out('x', 'new 2'));
  });

  it('as-is: keeps non-numeric tokens untouched', () => {
    expect(run('dx', 'abc 1.23456 def')).toBe(out('dx', 'abc 1.235 def'));
    expect(run('stroke-dasharray', 'none')).toBe(
      out('stroke-dasharray', 'none'),
    );
    expect(run('x', '1.2.3')).toBe(out('x', '1.2.3'));
    expect(run('x', '1e')).toBe(out('x', '1e'));
    expect(run('x', '1,2;3')).toBe(out('x', '1 2;3'));
  });

  it('as-is: drops empty elements and surrounding whitespace', () => {
    expect(run('dy', '  1  2  ')).toBe(out('dy', '1 2'));
    expect(run('x', '')).toBe(out('x', ''));
    expect(run('x', '  ')).toBe(out('x', ''));
  });

  it('as-is: handles signs and negative leading zero', () => {
    expect(run('y', '-0.5 +0.25')).toBe(out('y', '-.5 .25'));
  });

  it('as-is: handles exponents and tiny values', () => {
    expect(run('x', '1e2')).toBe(out('x', '100'));
    expect(run('x', '1.5E-2')).toBe(out('x', '.015'));
    expect(run('x', '1e-7')).toBe(out('x', '0'));
    expect(run('x', '-0.0004')).toBe(out('x', '0'));
  });

  it('as-is: rounds stroke-dasharray', () => {
    expect(run('stroke-dasharray', '1.23456,2.34567 3.45678')).toBe(
      out('stroke-dasharray', '1.235 2.346 3.457'),
    );
  });

  it('as-is: converts absolute units to px only when shorter', () => {
    expect(run('x', '1in')).toBe(out('x', '96'));
    expect(run('x', '0.5in')).toBe(out('x', '48'));
    expect(run('x', '-.5in')).toBe(out('x', '-48'));
    expect(run('x', '12pt')).toBe(out('x', '16'));
    expect(run('x', '1pc')).toBe(out('x', '16'));
    expect(run('x', '10.0pc')).toBe(out('x', '160'));
    expect(run('x', '1.0mm')).toBe(out('x', '3.78'));
    expect(run('x', '1cm')).toBe(out('x', '1cm'));
    expect(run('x', '10mm')).toBe(out('x', '10mm'));
    expect(run('x', '100mm')).toBe(out('x', '100mm'));
    expect(run('x', '-0.5cm')).toBe(out('x', '-.5cm'));
  });

  it('as-is: keeps relative and unknown units', () => {
    expect(run('x', '2em')).toBe(out('x', '2em'));
    expect(run('x', '50%')).toBe(out('x', '50%'));
    expect(run('x', '1.5ft')).toBe(out('x', '1.5ft'));
    expect(run('x', '1.5m')).toBe(out('x', '1.5m'));
  });

  it('as-is: removes default px units', () => {
    expect(run('x', '10px')).toBe(out('x', '10'));
    expect(run('x', '1.50000px')).toBe(out('x', '1.5'));
  });

  it('as-is: defaultPx=false keeps and adds px units', () => {
    const params = { defaultPx: false };
    expect(run('x', '10px', params)).toBe(out('x', '10px'));
    expect(run('x', '1in', params)).toBe(out('x', '96px'));
    expect(run('x', '1.5pt', params)).toBe(out('x', '2px'));
    expect(run('x', '0.5cm', params)).toBe(out('x', '.5cm'));
    expect(run('points', '0.123456 1.5 -0.55', params)).toBe(
      out('points', '.123 1.5 -.55'),
    );
  });

  it('as-is: convertToPx=false keeps absolute units', () => {
    const params = { convertToPx: false };
    expect(run('x', '1in', params)).toBe(out('x', '1in'));
    expect(run('x', '1.5pt', params)).toBe(out('x', '1.5pt'));
    expect(run('x', '0.5pc', params)).toBe(out('x', '.5pc'));
    expect(run('x', '1.00000in', params)).toBe(out('x', '1in'));
    expect(run('x', '10px', params)).toBe(out('x', '10'));
  });

  it('as-is: convertToPx=false with defaultPx=false keeps px', () => {
    const params = { convertToPx: false, defaultPx: false };
    expect(run('x', '10px', params)).toBe(out('x', '10px'));
    expect(run('x', '1in', params)).toBe(out('x', '1in'));
  });

  it('as-is: leadingZero=false keeps leading zeros', () => {
    const params = { leadingZero: false };
    expect(run('points', '0.123456 1.5 -0.55', params)).toBe(
      out('points', '0.123 1.5 -0.55'),
    );
    expect(run('x', '.5', params)).toBe(out('x', '0.5'));
    expect(run('x', '0.5cm', params)).toBe(out('x', '0.5cm'));
    expect(run('x', '0.5in', params)).toBe(out('x', '48'));
  });

  it('as-is: floatPrecision option changes rounding', () => {
    expect(run('points', '0.123456 1.5 -0.55', { floatPrecision: 1 })).toBe(
      out('points', '.1 1.5 -.6'),
    );
    expect(run('points', '0.123456 1.5 -0.55', { floatPrecision: 0 })).toBe(
      out('points', '0 2 -1'),
    );
    expect(run('x', '0.5cm', { floatPrecision: 1 })).toBe(out('x', '18.9'));
    expect(run('x', '0.5cm', { floatPrecision: 0 })).toBe(out('x', '19'));
  });

  it('as-is: processes several attributes on the same element', () => {
    const result = optimize(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1.23456 2.34567" x="1.2345" y="2.3456"><g/></svg>',
      { plugins: ['cleanupListOfValues'] },
    );
    expect(result.data).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1.235 2.346" x="1.234" y="2.346"><g/></svg>',
    );
  });

  it('as-is: ignores elements without the target attributes', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><g width="1.23456"/></svg>';
    const result = optimize(svg, { plugins: ['cleanupListOfValues'] });
    expect(result.data).toBe(svg);
  });
});
