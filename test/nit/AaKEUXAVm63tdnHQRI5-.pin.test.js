import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (body, params = {}) =>
  optimize(`<svg ${NS}>${body}</svg>`, {
    plugins: [{ name: 'convertPathData', params }],
  }).data;

/**
 * @param {string} inner
 * @returns {string}
 */
const wrap = (inner) => `<svg ${NS}>${inner}</svg>`;

const CIRCLE =
  'M 20 10 C 20 15.5228475 15.5228475 20 10 20 C 4.4771525 20 0 15.5228475 0 10 C 0 4.4771525 4.4771525 0 10 0 C 15.5228475 0 20 4.4771525 20 10 Z';
const CLOSED = 'M 10 10 L 20 20 L 10 20 L 10 10';

describe('convertPathData enter handler (pin)', () => {
  it('as-is: converts absolute path to relative with default params', () => {
    expect(run('<path d="M 10 10 L 20 20 L 30 10 Z"/>')).toBe(
      wrap('<path d="m10 10 10 10 10-10Z"/>'),
    );
  });

  it('as-is: ignores non-path elements', () => {
    expect(run('<rect x="1" y="1" width="2" height="2"/><g/>')).toBe(
      wrap('<rect x="1" y="1" width="2" height="2"/><g/>'),
    );
  });

  it('as-is: ignores element with a d attribute that is not a path element', () => {
    expect(run('<use d="M 1 1 L 2 2"/>')).toBe(wrap('<use d="M 1 1 L 2 2"/>'));
  });

  it('as-is: leaves a path without d untouched', () => {
    expect(run('<path fill="red"/>')).toBe(wrap('<path fill="red"/>'));
  });

  it('as-is: leaves a path with empty d untouched', () => {
    expect(run('<path d=""/>')).toBe(wrap('<path d=""/>'));
  });

  it('as-is: keeps a lone moveto in absolute form', () => {
    expect(run('<path d="M 10 10"/>')).toBe(wrap('<path d="M10 10"/>'));
  });

  it('as-is: floatPrecision 0 rounds to integers', () => {
    expect(
      run('<path d="M 10.123 10.456 L 20.789 20.123"/>', {
        floatPrecision: 0,
      }),
    ).toBe(wrap('<path d="m10 10 11 10"/>'));
  });

  it('as-is: floatPrecision 1 uses strong rounding', () => {
    expect(
      run('<path d="M 10.123 10.456 L 20.789 20.123 l 1.26 1.34"/>', {
        floatPrecision: 1,
      }),
    ).toBe(wrap('<path d="M10.1 10.5 20.8 20l1.2 1.4"/>'));
  });

  it('as-is: floatPrecision false uses plain rounding and 1e-2 error', () => {
    expect(
      run('<path d="M 1.005 1.005 L 2.0049 3.0051"/>', {
        floatPrecision: false,
      }),
    ).toBe(wrap('<path d="m1 1 1 2"/>'));
  });

  it('as-is: floatPrecision 19 is still strongly rounded', () => {
    expect(
      run('<path d="M 1.005 1.005 L 2.0049 3.0051"/>', {
        floatPrecision: 19,
      }),
    ).toBe(wrap('<path d="M1.005 1.005 2.0049 3.0051"/>'));
  });

  it('as-is: floatPrecision 20 falls back to plain rounding', () => {
    expect(
      run('<path d="M 1.005 1.005 L 2.0049 3.0051"/>', {
        floatPrecision: 20,
      }),
    ).toBe(wrap('<path d="m1 1 1 2"/>'));
  });

  it('as-is: negative floatPrecision throws a RangeError', () => {
    expect(() =>
      run('<path d="M 1.005 1.005 L 2.0049 3.0051"/>', {
        floatPrecision: -1,
      }),
    ).toThrow(RangeError);
  });

  it('as-is: makeArcs defaults leave an imprecise circle as curves', () => {
    expect(run(`<path d="${CIRCLE}"/>`)).toBe(
      wrap(
        '<path d="M20 10c0 5.523-4.477 10-10 10S0 15.523 0 10 4.477 0 10 0s10 4.477 10 10"/>',
      ),
    );
  });

  it('as-is: makeArcs false leaves an imprecise circle as curves', () => {
    expect(run(`<path d="${CIRCLE}"/>`, { makeArcs: false })).toBe(
      wrap(
        '<path d="M20 10c0 5.523-4.477 10-10 10S0 15.523 0 10 4.477 0 10 0s10 4.477 10 10"/>',
      ),
    );
  });

  it('as-is: generous makeArcs threshold/tolerance converts curves to arcs', () => {
    expect(
      run(`<path d="${CIRCLE}"/>`, {
        makeArcs: { threshold: 100, tolerance: 100 },
      }),
    ).toBe(wrap('<path d="M20 10a10 10 0 1 1-20 0 10 10 0 0 1 20 0"/>'));
  });

  it('as-is: floatPrecision false also converts the circle to arcs', () => {
    expect(run(`<path d="${CIRCLE}"/>`, { floatPrecision: false })).toBe(
      wrap('<path d="M20 10a10 10 0 1 1-20 0 10 10 0 0 1 20 0"/>'),
    );
  });

  it('as-is: utilizeAbsolute false keeps relative-only output', () => {
    expect(
      run('<path d="M 10 10 L 20 20 L 30 10 L 40 40"/>', {
        utilizeAbsolute: false,
      }),
    ).toBe(wrap('<path d="m10 10 10 10 10-10 10 30"/>'));
  });

  it('as-is: utilizeAbsolute mixes in absolute commands when shorter', () => {
    expect(
      run('<path d="M 1 1 L 5 5"/><path d="M 2.5555 2.5555 L 5 5 H 10 V 20"/>'),
    ).toBe(wrap('<path d="m1 1 4 4"/><path d="M2.556 2.556 5 5h5v15"/>'));
  });

  it('as-is: forceAbsolutePath emits absolute commands', () => {
    expect(
      run('<path d="M 10 10 l 10 10 l 10 -10"/>', { forceAbsolutePath: true }),
    ).toBe(wrap('<path d="M10 10 20 20 30 10"/>'));
  });

  it('as-is: applyTransforms true bakes the transform into the path', () => {
    expect(run('<path d="M 10 10 L 20 20" transform="translate(5 5)"/>')).toBe(
      wrap('<path d="m15 15 10 10"/>'),
    );
  });

  it('as-is: applyTransforms false keeps the transform attribute', () => {
    expect(
      run('<path d="M 10 10 L 20 20" transform="translate(5 5)"/>', {
        applyTransforms: false,
      }),
    ).toBe(wrap('<path d="m10 10 10 10" transform="translate(5 5)"/>'));
  });

  it('as-is: applyTransformsStroked false keeps transform on stroked path', () => {
    expect(
      run(
        '<path d="M 10 10 L 20 20" stroke="red" transform="translate(5 5)"/>',
        {
          applyTransformsStroked: false,
        },
      ),
    ).toBe(
      wrap('<path d="m10 10 10 10" stroke="red" transform="translate(5 5)"/>'),
    );
  });

  it('as-is: marker-mid prevents merging collinear segments', () => {
    expect(
      run('<path d="M 10 10 L 20 10 L 30 10" marker-mid="url(#a)"/>'),
    ).toBe(wrap('<path d="M10 10h10 10" marker-mid="url(#a)"/>'));
  });

  it('as-is: without marker-mid collinear segments are merged', () => {
    expect(run('<path d="M 10 10 L 20 10 L 30 10"/>')).toBe(
      wrap('<path d="M10 10h20"/>'),
    );
  });

  it('as-is: marker-start on moveto+degenerate path appends z', () => {
    expect(run('<path d="M 10 10 L 10 10" marker-start="url(#a)"/>')).toBe(
      wrap('<path d="M10 10z" marker-start="url(#a)"/>'),
    );
  });

  it('as-is: marker-end on moveto+degenerate path appends z', () => {
    expect(run('<path d="M 10 10 L 10 10" marker-end="url(#a)"/>')).toBe(
      wrap('<path d="M10 10z" marker-end="url(#a)"/>'),
    );
  });

  it('as-is: marker on a lone moveto does not append z', () => {
    expect(run('<path d="M 10 10" marker-start="url(#a)"/>')).toBe(
      wrap('<path d="M10 10" marker-start="url(#a)"/>'),
    );
  });

  it('as-is: marker on a path with real segments does not append z', () => {
    expect(run('<path d="M 10 10 L 20 20" marker-start="url(#a)"/>')).toBe(
      wrap('<path d="m10 10 10 10" marker-start="url(#a)"/>'),
    );
  });

  it('as-is: no stroke allows converting the closing line to z', () => {
    expect(run(`<path d="${CLOSED}"/>`)).toBe(
      wrap('<path d="m10 10 10 10H10z"/>'),
    );
  });

  it('as-is: stroke none allows converting the closing line to z', () => {
    expect(run(`<path d="${CLOSED}" stroke="none"/>`)).toBe(
      wrap('<path d="m10 10 10 10H10z" stroke="none"/>'),
    );
  });

  it('as-is: stroke without round cap/join forbids z conversion', () => {
    expect(run(`<path d="${CLOSED}" stroke="red"/>`)).toBe(
      wrap('<path d="m10 10 10 10H10V10" stroke="red"/>'),
    );
  });

  it('as-is: stroke with round cap and join allows z conversion', () => {
    expect(
      run(
        `<path d="${CLOSED}" stroke="red" stroke-linecap="round" stroke-linejoin="round"/>`,
      ),
    ).toBe(
      wrap(
        '<path d="m10 10 10 10H10z" stroke="red" stroke-linecap="round" stroke-linejoin="round"/>',
      ),
    );
  });

  it('as-is: stroke with round cap only forbids z conversion', () => {
    expect(
      run(`<path d="${CLOSED}" stroke="red" stroke-linecap="round"/>`),
    ).toBe(
      wrap(
        '<path d="m10 10 10 10H10V10" stroke="red" stroke-linecap="round"/>',
      ),
    );
  });

  it('as-is: stroke from a stylesheet counts as dynamic and forbids z', () => {
    expect(run(`<style>path{stroke:red}</style><path d="${CLOSED}"/>`)).toBe(
      wrap('<style>path{stroke:red}</style><path d="m10 10 10 10H10V10"/>'),
    );
  });

  it('as-is: stroke currentColor forbids z conversion', () => {
    expect(run(`<path d="${CLOSED}" stroke="currentColor"/>`)).toBe(
      wrap('<path d="m10 10 10 10H10V10" stroke="currentColor"/>'),
    );
  });

  it('as-is: inline style stroke still removes a useless first-draw segment', () => {
    expect(run('<path d="M 10 10 L 20 20" style="stroke:red"/>')).toBe(
      wrap('<path d="m10 10 10 10" style="stroke:red"/>'),
    );
  });

  it('as-is: stroked path with no linecap removes useless first-draw l0,0', () => {
    expect(run('<path d="M 10 10 l 0 0 l 10 10" stroke="red"/>')).toBe(
      wrap('<path d="m10 10 10 10" stroke="red"/>'),
    );
  });

  it('as-is: stroked path with butt linecap removes useless first-draw l0,0', () => {
    expect(
      run(
        '<path d="M 10 10 l 0 0 l 10 10" stroke="red" stroke-linecap="butt"/>',
      ),
    ).toBe(wrap('<path d="m10 10 10 10" stroke="red" stroke-linecap="butt"/>'));
  });

  it('as-is: stroked path with square linecap keeps first-draw l0,0', () => {
    expect(
      run(
        '<path d="M 10 10 l 0 0 l 10 10" stroke="red" stroke-linecap="square"/>',
      ),
    ).toBe(
      wrap('<path d="M10 10h0l10 10" stroke="red" stroke-linecap="square"/>'),
    );
  });

  it('as-is: stroked path removes useless non-first-draw l0,0 even with linecap', () => {
    expect(
      run(
        '<path d="M 10 10 l 10 10 l 0 0 l 5 5" stroke="red" stroke-linecap="square"/>',
      ),
    ).toBe(
      wrap('<path d="m10 10 10 10 5 5" stroke="red" stroke-linecap="square"/>'),
    );
  });

  it('as-is: unstroked path removes useless l0,0 and keeps trailing m0,0', () => {
    expect(run('<path d="M 10 10 l 0 0 l 10 10 l 0 0 m 0 0"/>')).toBe(
      wrap('<path d="m10 10 10 10m0 0"/>'),
    );
  });

  it('as-is: handles every command type and closepath with relative moveto', () => {
    expect(
      run(
        '<path d="M 1 1 C 2 2 3 3 4 4 S 5 5 6 6 Q 7 7 8 8 T 9 9 H 10 V 11 z m 1 1 l 2 2"/>',
      ),
    ).toBe(wrap('<path d="m1 1 3 3 2 2 2 2 1 1h1v2zm1 1 2 2"/>'));
  });

  it('as-is: noSpaceAfterFlags packs arc flags', () => {
    expect(
      run('<path d="M 0 0 A 20 60 45 0 1 30 20"/>', {
        noSpaceAfterFlags: true,
      }),
    ).toBe(wrap('<path d="M0 0a20 60 45 0130 20"/>'));
  });

  it('as-is: leadingZero false and true both strip leading zeros here', () => {
    const d = '<path d="M 0.5 0.5 L 0.25 0.75"/>';
    expect(run(d, { leadingZero: false })).toBe(
      wrap('<path d="M.5.5.25.75"/>'),
    );
    expect(run(d)).toBe(wrap('<path d="M.5.5.25.75"/>'));
  });

  it('as-is: negativeExtraSpace false still drops separators before minus', () => {
    expect(
      run('<path d="M 0 0 l 10 -5 l -5 -5"/>', { negativeExtraSpace: false }),
    ).toBe(wrap('<path d="m0 0 10-5-5-5"/>'));
  });

  it('as-is: processes several paths independently with per-path precision state', () => {
    expect(
      run(
        '<path d="M 1.2345 1.2345 L 5.6789 5.6789"/><path d="M 1.2345 1.2345 L 5.6789 5.6789"/>',
        { floatPrecision: 2 },
      ),
    ).toBe(
      wrap('<path d="m1.23 1.23 4.45 4.45"/><path d="m1.23 1.23 4.45 4.45"/>'),
    );
  });
});
