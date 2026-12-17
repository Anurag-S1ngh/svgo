import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @param {import('../../plugins/convertShapeToPath.js').ConvertShapeToPathParams=} params
 * @returns {string}
 */
const run = (body, params) =>
  optimize(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, {
    plugins: [{ name: 'convertShapeToPath', params }],
  }).data;

/**
 * @param {string} inner
 * @returns {string}
 */
const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

describe('convertShapeToPath pin', () => {
  it('as-is: converts rect with defaults for x and y', () => {
    expect(run('<rect width="10" height="20"/>')).toBe(
      wrap('<path d="M0 0H10V20H0z"/>'),
    );
  });

  it('as-is: converts rect with x, y and keeps other attributes', () => {
    expect(run('<rect x="1" y="2" width="10" height="20" fill="red"/>')).toBe(
      wrap('<path fill="red" d="M1 2H11V22H1z"/>'),
    );
  });

  it('as-is: rect missing width is left untouched', () => {
    expect(run('<rect height="20"/>')).toBe(wrap('<rect height="20"/>'));
  });

  it('as-is: rect missing height is left untouched', () => {
    expect(run('<rect width="20"/>')).toBe(wrap('<rect width="20"/>'));
  });

  it('as-is: rect with rx is left untouched', () => {
    expect(run('<rect width="10" height="20" rx="2"/>')).toBe(
      wrap('<rect width="10" height="20" rx="2"/>'),
    );
  });

  it('as-is: rect with ry is left untouched', () => {
    expect(run('<rect width="10" height="20" ry="2"/>')).toBe(
      wrap('<rect width="10" height="20" ry="2"/>'),
    );
  });

  it('as-is: rect with percentage size is left untouched (NaN early return)', () => {
    expect(run('<rect width="100%" height="20"/>')).toBe(
      wrap('<rect width="100%" height="20"/>'),
    );
  });

  it('as-is: rect with NaN x is left untouched', () => {
    expect(run('<rect x="abc" width="10" height="20"/>')).toBe(
      wrap('<rect x="abc" width="10" height="20"/>'),
    );
  });

  it('as-is: converts line with all coordinates', () => {
    expect(run('<line x1="1" y1="2" x2="3" y2="4"/>')).toBe(
      wrap('<path d="M1 2 3 4"/>'),
    );
  });

  it('as-is: converts line with missing coordinates defaulting to 0', () => {
    expect(run('<line x2="5"/>')).toBe(wrap('<path d="M0 0 5 0"/>'));
  });

  it('as-is: line with NaN coordinate is left untouched', () => {
    expect(run('<line x1="10%" y1="0" x2="3" y2="4"/>')).toBe(
      wrap('<line x1="10%" y1="0" x2="3" y2="4"/>'),
    );
  });

  it('as-is: converts polyline to open path', () => {
    expect(run('<polyline points="0,0 10,10 20,0"/>')).toBe(
      wrap('<path d="M0 0 10 10 20 0"/>'),
    );
  });

  it('as-is: converts polygon to closed path', () => {
    expect(run('<polygon points="0 0 10 10 20 0"/>')).toBe(
      wrap('<path d="M0 0 10 10 20 0z"/>'),
    );
  });

  it('as-is: polyline with odd number of coords yields trailing single arg', () => {
    expect(run('<polyline points="1 2 3 4 5"/>')).toBe(
      wrap('<path d="M1 2 3 4 5"/>'),
    );
  });

  it('as-is: polyline with fewer than 4 numbers is removed', () => {
    expect(
      run('<g><polyline points="1 2 3"/><rect width="1" height="1"/></g>'),
    ).toBe(wrap('<g><path d="M0 0H1V1H0z"/></g>'));
  });

  it('as-is: polygon with empty points is removed', () => {
    expect(run('<polygon points=""/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
  });

  it('as-is: polyline without points attribute is left untouched', () => {
    expect(run('<polyline/>')).toBe(wrap('<polyline/>'));
  });

  it('as-is: circle is left untouched without convertArcs', () => {
    expect(run('<circle cx="5" cy="5" r="2"/>')).toBe(
      wrap('<circle cx="5" cy="5" r="2"/>'),
    );
  });

  it('as-is: converts circle with convertArcs', () => {
    expect(run('<circle cx="5" cy="5" r="2"/>', { convertArcs: true })).toBe(
      wrap('<path d="M5 3A2 2 0 1 0 5 7 2 2 0 1 0 5 3z"/>'),
    );
  });

  it('as-is: circle with NaN radius is left untouched with convertArcs', () => {
    expect(run('<circle cx="5" cy="5" r="2%"/>', { convertArcs: true })).toBe(
      wrap('<circle cx="5" cy="5" r="2%"/>'),
    );
  });

  it('as-is: ellipse is left untouched without convertArcs', () => {
    expect(run('<ellipse cx="5" cy="5" rx="2" ry="3"/>')).toBe(
      wrap('<ellipse cx="5" cy="5" rx="2" ry="3"/>'),
    );
  });

  it('as-is: converts ellipse with convertArcs', () => {
    expect(
      run('<ellipse cx="5" cy="5" rx="2" ry="3"/>', { convertArcs: true }),
    ).toBe(wrap('<path d="M5 2A2 3 0 1 0 5 8 2 3 0 1 0 5 2z"/>'));
  });

  it('as-is: ellipse with NaN ry is left untouched with convertArcs', () => {
    expect(
      run('<ellipse cx="5" cy="5" rx="2" ry="x"/>', { convertArcs: true }),
    ).toBe(wrap('<ellipse cx="5" cy="5" rx="2" ry="x"/>'));
  });

  it('as-is: floatPrecision rounds converted values', () => {
    expect(
      run('<line x2="1.23456" y2="7.89123"/>', { floatPrecision: 2 }),
    ).toBe(wrap('<path d="M0 0 1.23 7.89"/>'));
  });

  it('as-is: other elements are untouched', () => {
    expect(run('<path d="M0 0L1 1"/><g/>')).toBe(
      wrap('<path d="M0 0L1 1"/><g/>'),
    );
  });
});
