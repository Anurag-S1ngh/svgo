import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @param {Record<string, any>=} params
 * @returns {string}
 */
const run = (body, params = {}) => {
  const input = `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  const result = optimize(input, {
    plugins: [{ name: 'convertColors', params }],
  });
  return result.data;
};

/**
 * @param {string} value
 * @param {Record<string, any>=} params
 * @returns {string}
 */
const fill = (value, params) => {
  const out = run(`<path fill="${value}"/>`, params);
  const match = /fill="([^"]*)"/.exec(out);
  return match ? match[1] : out;
};

describe('convertColors pin', () => {
  it('as-is: converts rgb() with commas and spaces to short hex', () => {
    expect(fill('rgb(64, 64, 64)')).toBe('#404040');
    expect(fill('rgb(64 64 64)')).toBe('#404040');
    expect(fill('rgb(255,255,255)')).toBe('#fff');
  });

  it('as-is: converts rgb() percentages with rounding', () => {
    expect(fill('rgb(50%, 100, 100%)')).toBe('#7f64ff');
    expect(fill('rgb(86.27451%,86.666667%,87.058824%)')).toBe('#dcddde');
  });

  it('as-is: clamps rgb() values to 0..255', () => {
    expect(fill('rgb(-255,100,500)')).toBe('#0064ff');
    expect(fill('rgb(200%, -10%, 0%)')).toBe('red');
  });

  it('as-is: leaves malformed rgb() untouched except for case', () => {
    expect(fill('rgb(1,2)')).toBe('rgb(1,2)');
    expect(fill('RGB(1,2,3)')).toBe('rgb(1,2,3)');
    expect(fill('rgba(1,2,3,4)')).toBe('rgba(1,2,3,4)');
  });

  it('as-is: converts color names to hex then short names', () => {
    expect(fill('black')).toBe('#000');
    expect(fill('BLACK')).toBe('#000');
    expect(fill('fuchsia')).toBe('#f0f');
    expect(fill('navy')).toBe('navy');
    expect(fill('red')).toBe('red');
  });

  it('as-is: converts long hex to short hex', () => {
    expect(fill('#aabbcc')).toBe('#abc');
    expect(fill('#AABBCC')).toBe('#abc');
    expect(fill('#aabbcd')).toBe('#aabbcd');
    expect(fill('#abc')).toBe('#abc');
  });

  it('as-is: converts hex to short names', () => {
    expect(fill('#000080')).toBe('navy');
    expect(fill('#ff0000')).toBe('red');
    expect(fill('#f00')).toBe('red');
  });

  it('as-is: names2hex false keeps names but shortname may still apply', () => {
    expect(fill('black', { names2hex: false })).toBe('black');
    expect(fill('BLACK', { names2hex: false })).toBe('black');
    expect(fill('fuchsia', { names2hex: false })).toBe('fuchsia');
  });

  it('as-is: rgb2hex false keeps rgb()', () => {
    expect(fill('rgb(64, 64, 64)', { rgb2hex: false })).toBe('rgb(64, 64, 64)');
    expect(fill('RGB(64, 64, 64)', { rgb2hex: false })).toBe('rgb(64, 64, 64)');
  });

  it('as-is: convertCase upper', () => {
    expect(fill('#aabbcd', { convertCase: 'upper' })).toBe('#AABBCD');
    expect(fill('rgb(1, 2, 3)', { convertCase: 'upper' })).toBe('#010203');
  });

  it('as-is: convertCase false keeps case', () => {
    expect(fill('#AABBCD', { convertCase: false })).toBe('#AABBCD');
    expect(fill('#AABBCC', { convertCase: false })).toBe('#ABC');
    expect(fill('Foo', { convertCase: false })).toBe('Foo');
  });

  it('as-is: unknown convertCase value leaves case alone', () => {
    expect(fill('#AABBCD', { convertCase: 'other' })).toBe('#AABBCD');
  });

  it('as-is: shorthex false keeps long hex', () => {
    expect(fill('#aabbcc', { shorthex: false })).toBe('#aabbcc');
    expect(fill('#ffffff', { shorthex: false })).toBe('#ffffff');
  });

  it('as-is: shortname false keeps long hex short form', () => {
    expect(fill('#000080', { shortname: false })).toBe('#000080');
    expect(fill('black', { shortname: false })).toBe('#000');
    expect(fill('red', { shortname: false })).toBe('#f00');
  });

  it('as-is: url() and var() references are not case-converted', () => {
    expect(fill('url(#GradA)')).toBe('url(#GradA)');
    expect(fill('var(--Main)')).toBe('var(--Main)');
    expect(fill('Foo')).toBe('foo');
  });

  it('as-is: currentColor true converts everything except none', () => {
    expect(fill('red', { currentColor: true })).toBe('currentColor');
    expect(fill('#123456', { currentColor: true })).toBe('currentColor');
    expect(fill('none', { currentColor: true })).toBe('none');
  });

  it('as-is: currentColor string matches exactly', () => {
    expect(fill('red', { currentColor: 'red' })).toBe('currentColor');
    expect(fill('blue', { currentColor: 'red' })).toBe('#00f');
  });

  it('as-is: currentColor RegExp matches via exec', () => {
    expect(fill('#ff0000', { currentColor: /^#f/ })).toBe('currentColor');
    expect(fill('#00ff00', { currentColor: /^#f/ })).toBe('#0f0');
  });

  it('as-is: currentColor is disabled inside mask', () => {
    const out = run('<mask><path fill="red"/></mask><path fill="red"/>', {
      currentColor: true,
    });
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><mask><path fill="red"/></mask><path fill="currentColor"/></svg>',
    );
  });

  it('as-is: nested masks keep counter until outermost exits', () => {
    const out = run(
      '<mask><mask><path fill="red"/></mask><path fill="red"/></mask><path fill="red"/>',
      { currentColor: true },
    );
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><mask><mask><path fill="red"/></mask><path fill="red"/></mask><path fill="currentColor"/></svg>',
    );
  });

  it('as-is: only color props are touched', () => {
    const out = run(
      '<g color="BLACK" stroke="rgb(1,2,3)" stop-color="#FFFFFF" flood-color="Red" lighting-color="WHITE" id="BLACK" class="RED"/>',
    );
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g color="#000" stroke="#010203" stop-color="#fff" flood-color="red" lighting-color="#fff" id="BLACK" class="RED"/></svg>',
    );
  });

  it('as-is: elements without attributes and empty values', () => {
    expect(run('<g/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>',
    );
    expect(fill('')).toBe('');
  });
});
