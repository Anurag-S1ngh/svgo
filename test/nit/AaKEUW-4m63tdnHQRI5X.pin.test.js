import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @param {import('../../plugins/convertShapeToPath.js').ConvertShapeToPathParams=} params
 * @returns {string}
 */
const run = (body, params) => {
  const input = `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  const result = optimize(input, {
    plugins: [{ name: 'convertShapeToPath', params }],
  });
  return result.data;
};

/**
 * @param {string} inner
 * @returns {string}
 */
const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const EMPTY = '<svg xmlns="http://www.w3.org/2000/svg"/>';

describe('convertShapeToPath pin', () => {
  it('as-is: rect without x/y becomes a path from origin', () => {
    expect(run('<rect width="32" height="32"/>')).toBe(
      wrap('<path d="M0 0H32V32H0z"/>'),
    );
  });

  it('as-is: rect with x/y keeps other attributes and drops geometry', () => {
    expect(
      run('<rect fill="#666" x="10" y="10" width="10" height="10"/>'),
    ).toBe(wrap('<path fill="#666" d="M10 10H20V20H10z"/>'));
  });

  it('as-is: rect with non-integer and negative values', () => {
    expect(run('<rect x="-1.5" y="2.25" width="3.5" height="4.125"/>')).toBe(
      wrap('<path d="M-1.5 2.25H2V6.375H-1.5z"/>'),
    );
  });

  it('as-is: rect missing height or width is left alone', () => {
    expect(run('<rect width="10"/>')).toBe(wrap('<rect width="10"/>'));
    expect(run('<rect height="10"/>')).toBe(wrap('<rect height="10"/>'));
    expect(run('<rect/>')).toBe(wrap('<rect/>'));
  });

  it('as-is: rect with rx or ry is left alone', () => {
    expect(run('<rect width="10" height="10" rx="2"/>')).toBe(
      wrap('<rect width="10" height="10" rx="2"/>'),
    );
    expect(run('<rect width="10" height="10" ry="2"/>')).toBe(
      wrap('<rect width="10" height="10" ry="2"/>'),
    );
  });

  it('as-is: rect with percent or unit values is left alone', () => {
    expect(run('<rect width="100%" height="100%"/>')).toBe(
      wrap('<rect width="100%" height="100%"/>'),
    );
    expect(run('<rect x="1pt" width="10" height="10"/>')).toBe(
      wrap('<rect x="1pt" width="10" height="10"/>'),
    );
    expect(run('<rect y="1em" width="10" height="10"/>')).toBe(
      wrap('<rect y="1em" width="10" height="10"/>'),
    );
  });

  it('as-is: rect honours floatPrecision', () => {
    expect(
      run('<rect x="0.123456" y="0" width="1.987654" height="1"/>', {
        floatPrecision: 2,
      }),
    ).toBe(wrap('<path d="M.12 0H2.11V1H.12z"/>'));
  });

  it('as-is: line converts with defaults of zero', () => {
    expect(run('<line x2="10" y2="20"/>')).toBe(wrap('<path d="M0 0 10 20"/>'));
  });

  it('as-is: line with all coordinates and extra attributes', () => {
    expect(run('<line stroke="red" x1="1" y1="2" x2="3" y2="4"/>')).toBe(
      wrap('<path stroke="red" d="M1 2 3 4"/>'),
    );
  });

  it('as-is: line with invalid coordinate is left alone', () => {
    expect(run('<line x1="10%" x2="5" y2="5"/>')).toBe(
      wrap('<line x1="10%" x2="5" y2="5"/>'),
    );
  });

  it('as-is: polyline converts to open path', () => {
    expect(run('<polyline points="10,20 30,40 50,60"/>')).toBe(
      wrap('<path d="M10 20 30 40 50 60"/>'),
    );
  });

  it('as-is: polygon converts to closed path', () => {
    expect(run('<polygon points="0 0 10 0 10 10"/>')).toBe(
      wrap('<path d="M0 0 10 0 10 10z"/>'),
    );
  });

  it('as-is: polygon with odd number of coordinates keeps partial pair', () => {
    expect(run('<polyline points="1 2 3 4 5"/>')).toBe(
      wrap('<path d="M1 2 3 4 5"/>'),
    );
  });

  it('as-is: points parsed with exponents and signs', () => {
    expect(run('<polyline points="1e1-2 +3.5.5 4"/>')).toBe(
      wrap('<path d="M10-2 3.5.5 4"/>'),
    );
  });

  it('as-is: polyline with fewer than 4 numbers is removed', () => {
    expect(
      run('<g><polyline points="1 2"/><rect width="1" height="1"/></g>'),
    ).toBe(wrap('<g><path d="M0 0H1V1H0z"/></g>'));
    expect(run('<polygon points="1 2 3"/>')).toBe(EMPTY);
    expect(run('<polygon points=""/>')).toBe(EMPTY);
    expect(run('<polyline points="abc"/>')).toBe(EMPTY);
  });

  it('as-is: polyline without points attribute is left alone', () => {
    expect(run('<polyline/>')).toBe(wrap('<polyline/>'));
    expect(run('<polygon fill="red"/>')).toBe(wrap('<polygon fill="red"/>'));
  });

  it('as-is: circle is untouched without convertArcs', () => {
    expect(run('<circle cx="5" cy="5" r="2"/>')).toBe(
      wrap('<circle cx="5" cy="5" r="2"/>'),
    );
    expect(run('<circle cx="5" cy="5" r="2"/>', { convertArcs: false })).toBe(
      wrap('<circle cx="5" cy="5" r="2"/>'),
    );
  });

  it('as-is: circle converts to arcs with convertArcs', () => {
    expect(run('<circle cx="5" cy="5" r="2"/>', { convertArcs: true })).toBe(
      wrap('<path d="M5 3A2 2 0 1 0 5 7 2 2 0 1 0 5 3z"/>'),
    );
  });

  it('as-is: circle defaults missing attributes to zero', () => {
    expect(run('<circle/>', { convertArcs: true })).toBe(
      wrap('<path d="M0 0A0 0 0 1 0 0 0 0 0 0 1 0 0 0z"/>'),
    );
  });

  it('as-is: circle with invalid value is left alone', () => {
    expect(run('<circle cx="5" r="50%"/>', { convertArcs: true })).toBe(
      wrap('<circle cx="5" r="50%"/>'),
    );
  });

  it('as-is: ellipse is untouched without convertArcs', () => {
    expect(run('<ellipse cx="5" cy="5" rx="2" ry="3"/>')).toBe(
      wrap('<ellipse cx="5" cy="5" rx="2" ry="3"/>'),
    );
  });

  it('as-is: ellipse converts to arcs with convertArcs', () => {
    expect(
      run('<ellipse cx="5" cy="5" rx="2" ry="3"/>', { convertArcs: true }),
    ).toBe(wrap('<path d="M5 2A2 3 0 1 0 5 8 2 3 0 1 0 5 2z"/>'));
  });

  it('as-is: ellipse with invalid value is left alone', () => {
    expect(
      run('<ellipse cx="5" cy="5" rx="auto" ry="3"/>', { convertArcs: true }),
    ).toBe(wrap('<ellipse cx="5" cy="5" rx="auto" ry="3"/>'));
  });

  it('as-is: circle honours floatPrecision', () => {
    expect(
      run('<circle cx="1.23456" cy="0" r="1.5"/>', {
        convertArcs: true,
        floatPrecision: 1,
      }),
    ).toBe(
      wrap('<path d="M1.2-1.5A1.5 1.5 0 1 0 1.2 1.5 1.5 1.5 0 1 0 1.2-1.5z"/>'),
    );
  });

  it('as-is: unrelated elements are untouched', () => {
    expect(run('<path d="M0 0"/><g/><text>hi</text>')).toBe(
      wrap('<path d="M0 0"/><g/><text>hi</text>'),
    );
  });

  it('as-is: invalid rect returns early and later shapes still convert', () => {
    expect(
      run('<rect width="1%" height="1"/><line x2="1"/><circle r="1"/>', {
        convertArcs: true,
      }),
    ).toBe(
      wrap(
        '<rect width="1%" height="1"/><path d="M0 0 1 0"/><path d="M0-1A1 1 0 1 0 0 1 1 1 0 1 0 0-1z"/>',
      ),
    );
  });
});
