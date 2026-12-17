import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (body, params = {}) =>
  optimize(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, {
    plugins: [{ name: 'mergePaths', params }],
  }).data;

/**
 * @param {string} inner
 * @returns {string}
 */
const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

describe('mergePaths pin (as-is)', () => {
  it('as-is: single child is left untouched (early return)', () => {
    expect(run('<path d="M0 0L10 10"/>')).toBe(svg('<path d="M0 0L10 10"/>'));
    expect(run('')).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: two adjacent attribute-less paths merge and are re-serialised', () => {
    expect(run('<path d="M 0,0 L 10,10"/><path d="M 20,20 L 30,30"/>')).toBe(
      svg('<path d="M0 0 10 10M20 20 30 30"/>'),
    );
  });

  it('as-is: three paths merge into the first one', () => {
    expect(run('<path d="M0 0h1"/><path d="M5 5h1"/><path d="M9 9h1"/>')).toBe(
      svg('<path d="M0 0h1M5 5h1M9 9h1"/>'),
    );
  });

  it('as-is: paths with identical attributes merge and keep them', () => {
    expect(
      run('<path d="M0 0h1" fill="red"/><path d="M5 5h1" fill="red"/>'),
    ).toBe(svg('<path d="M0 0h1M5 5h1" fill="red"/>'));
    expect(
      run('<path d="M0 0h1" fill="none"/><path d="M5 5h1" fill="none"/>'),
    ).toBe(svg('<path d="M0 0h1M5 5h1" fill="none"/>'));
  });

  it('as-is: non-path previous sibling is skipped, later paths still merge', () => {
    expect(run('<g/><path d="M0 0h1"/><path d="M5 5h1"/>')).toBe(
      svg('<g/><path d="M0 0h1M5 5h1"/>'),
    );
    expect(run('<path d="M0 0h1"/>text<path d="M5 5h1"/>')).toBe(
      svg('<path d="M0 0h1"/>text<path d="M5 5h1"/>'),
    );
  });

  it('as-is: previous path with children or without d is not merged', () => {
    expect(
      run('<path d="M0 0h1"><title>t</title></path><path d="M5 5h1"/>'),
    ).toBe(svg('<path d="M0 0h1"><title>t</title></path><path d="M5 5h1"/>'));
    expect(run('<path/><path d="M5 5h1"/>')).toBe(
      svg('<path/><path d="M5 5h1"/>'),
    );
  });

  it('as-is: current path with children or without d is not merged', () => {
    expect(
      run('<path d="M0 0h1"/><path d="M5 5h1"><title>t</title></path>'),
    ).toBe(svg('<path d="M0 0h1"/><path d="M5 5h1"><title>t</title></path>'));
    expect(run('<path d="M0 0h1"/><path/><path d="M5 5h1"/>')).toBe(
      svg('<path d="M0 0h1"/><path/><path d="M5 5h1"/>'),
    );
  });

  it('as-is: pending merge is flushed when the current node is not a path', () => {
    expect(
      run(
        '<path d="M0 0h1"/><path d="M5 5h1"/><rect/><path d="M9 9h1"/><path d="M12 12h1"/>',
      ),
    ).toBe(svg('<path d="M0 0h1M5 5h1"/><rect/><path d="M9 9h1M12 12h1"/>'));
    expect(
      run('<path d="M0 0h1"/><path d="M5 5h1"/><!--c--><path d="M9 9h1"/>'),
    ).toBe(svg('<path d="M0 0h1M5 5h1"/><!--c--><path d="M9 9h1"/>'));
    expect(run('<path d="M0 0h1"/><path d="M5 5h1"/><path/>')).toBe(
      svg('<path d="M0 0h1M5 5h1"/><path/>'),
    );
    expect(run('<path d="M0 0h1"/><path d="M5 5h1"/><circle/>')).toBe(
      svg('<path d="M0 0h1M5 5h1"/><circle/>'),
    );
  });

  it('as-is: markers, clip-path and mask on the current path block merging', () => {
    expect(
      run('<path d="M0 0h1"/><path d="M5 5h1" marker-start="url(#a)"/>'),
    ).toBe(svg('<path d="M0 0h1"/><path d="M5 5h1" marker-start="url(#a)"/>'));
    expect(
      run(
        '<path d="M0 0h1" marker-mid="none"/><path d="M5 5h1" marker-mid="none"/>',
      ),
    ).toBe(
      svg(
        '<path d="M0 0h1" marker-mid="none"/><path d="M5 5h1" marker-mid="none"/>',
      ),
    );
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" marker-end="none"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" marker-end="none"/>'),
    );
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" clip-path="none"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" clip-path="none"/>'),
    );
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" mask="none"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" mask="none"/>'),
    );
    expect(
      run('<path d="M0 0h1"/><path d="M5 5h1" style="mask-image:none"/>'),
    ).toBe(svg('<path d="M0 0h1"/><path d="M5 5h1" style="mask-image:none"/>'));
  });

  it('as-is: url() references in fill, stroke or filter block merging', () => {
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" fill="url(#a)"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" fill="url(#a)"/>'),
    );
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" stroke="url(#a)"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" stroke="url(#a)"/>'),
    );
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" filter="url(#a)"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" filter="url(#a)"/>'),
    );
    expect(
      run('<path d="M0 0h1"/><path d="M5 5h1" style="fill:url(#a)"/>'),
    ).toBe(svg('<path d="M0 0h1"/><path d="M5 5h1" style="fill:url(#a)"/>'));
  });

  it('as-is: styles from a stylesheet are honoured, but only the current path is checked', () => {
    expect(
      run(
        '<style>.a{marker-start:url(#m)}</style><path d="M0 0h1"/><path class="a" d="M5 5h1"/>',
      ),
    ).toBe(
      svg(
        '<style>.a{marker-start:url(#m)}</style><path d="M0 0h1"/><path class="a" d="M5 5h1"/>',
      ),
    );
    expect(
      run('<path d="M0 0h1" fill="url(#a)"/><path d="M5 5h1" fill="url(#a)"/>'),
    ).toBe(
      svg('<path d="M0 0h1" fill="url(#a)"/><path d="M5 5h1" fill="url(#a)"/>'),
    );
  });

  it('as-is: a url() in the current path flushes the pending merge', () => {
    expect(
      run(
        '<path d="M0 0h1"/><path d="M5 5h1"/><path d="M6 6h1" fill="url(#a)"/><path d="M7 7h1"/>',
      ),
    ).toBe(
      svg(
        '<path d="M0 0h1M5 5h1"/><path d="M6 6h1" fill="url(#a)"/><path d="M7 7h1"/>',
      ),
    );
  });

  it('as-is: differing attribute count or values prevent merging', () => {
    expect(run('<path d="M0 0h1"/><path d="M5 5h1" fill="red"/>')).toBe(
      svg('<path d="M0 0h1"/><path d="M5 5h1" fill="red"/>'),
    );
    expect(run('<path d="M0 0h1" fill="red"/><path d="M5 5h1"/>')).toBe(
      svg('<path d="M0 0h1" fill="red"/><path d="M5 5h1"/>'),
    );
    expect(
      run('<path d="M0 0h1" fill="red"/><path d="M5 5h1" fill="blue"/>'),
    ).toBe(svg('<path d="M0 0h1" fill="red"/><path d="M5 5h1" fill="blue"/>'));
    expect(
      run('<path d="M0 0h1" fill="red"/><path d="M5 5h1" stroke="red"/>'),
    ).toBe(svg('<path d="M0 0h1" fill="red"/><path d="M5 5h1" stroke="red"/>'));
  });

  it('as-is: attribute mismatch flushes the pending merge', () => {
    expect(
      run('<path d="M0 0h1"/><path d="M5 5h1"/><path d="M6 6h1" id="x"/>'),
    ).toBe(svg('<path d="M0 0h1M5 5h1"/><path d="M6 6h1" id="x"/>'));
    expect(
      run(
        '<path d="M0 0h1" id="a"/><path d="M5 5h1" id="a"/><path d="M6 6h1" id="b"/><path d="M7 7h1" id="b"/>',
      ),
    ).toBe(
      svg('<path d="M0 0h1M5 5h1" id="a"/><path d="M6 6h1M7 7h1" id="b"/>'),
    );
  });

  it('as-is: intersecting paths are not merged without force', () => {
    expect(run('<path d="M0 0h10v10h-10z"/><path d="M5 5h10v10h-10z"/>')).toBe(
      svg('<path d="M0 0h10v10h-10z"/><path d="M5 5h10v10h-10z"/>'),
    );
    expect(
      run(
        '<path d="M0 0h10v10h-10z"/><path d="M5 5h10v10h-10z"/><path d="M50 50h1"/>',
      ),
    ).toBe(
      svg('<path d="M0 0h10v10h-10z"/><path d="M5 5h10v10h-10zM50 50h1"/>'),
    );
  });

  it('as-is: intersection after a merge flushes the merged path', () => {
    expect(
      run(
        '<path d="M0 0h10v10h-10z"/><path d="M50 50h10v10h-10z"/><path d="M5 5h10v10h-10z"/>',
      ),
    ).toBe(
      svg(
        '<path d="M0 0h10v10h-10zM50 50h10v10h-10z"/><path d="M5 5h10v10h-10z"/>',
      ),
    );
    expect(
      run(
        '<path d="M0 0h10v10h-10z"/><path d="M50 50h10v10h-10z"/><path d="M5 5h10v10h-10z"/><path d="M80 80h1"/>',
      ),
    ).toBe(
      svg(
        '<path d="M0 0h10v10h-10zM50 50h10v10h-10z"/><path d="M5 5h10v10h-10zM80 80h1"/>',
      ),
    );
  });

  it('as-is: force merges intersecting paths', () => {
    expect(
      run('<path d="M0 0h10v10h-10z"/><path d="M5 5h10v10h-10z"/>', {
        force: true,
      }),
    ).toBe(svg('<path d="M0 0h10v10h-10zM5 5h10v10h-10z"/>'));
    expect(
      run(
        '<path d="M0 0h10v10h-10z"/><path d="M50 50h10v10h-10z"/><path d="M5 5h10v10h-10z"/>',
        { force: true },
      ),
    ).toBe(svg('<path d="M0 0h10v10h-10zM50 50h10v10h-10zM5 5h10v10h-10z"/>'));
  });

  it('as-is: trailing moveto of the previous path is dropped when followed by M', () => {
    expect(run('<path d="M0 0M5 5h1"/><path d="M20 20h1"/>')).toBe(
      svg('<path d="M0 0M5 5h1M20 20h1"/>'),
    );
    expect(run('<path d="M0 0m5 5"/><path d="M20 20h1"/>')).toBe(
      svg('<path d="M0 0M20 20h1"/>'),
    );
    expect(run('<path d="M0 0h1m5 5"/><path d="M20 20h1"/>')).toBe(
      svg('<path d="M0 0h1M20 20h1"/>'),
    );
    expect(run('<path d="M0 0h1M5 5"/><path d="m20 20h1"/>')).toBe(
      svg('<path d="M0 0h1M20 20h1"/>'),
    );
    expect(run('<path d="M0 0h1m5 5"/><path d="m20 20h1"/>')).toBe(
      svg('<path d="M0 0h1M20 20h1"/>'),
    );
  });

  it('as-is: empty d attributes are dropped or crash depending on position', () => {
    expect(run('<path d=""/><path d="M5 5h1"/>')).toBe(
      svg('<path d="M5 5h1"/>'),
    );
    expect(run('<path d="M0 0h1"/><path d=""/>')).toBe(
      svg('<path d="M0 0h1"/>'),
    );
    expect(() => run('<path d=""/><path d=""/>')).toThrow(
      "Cannot read properties of undefined (reading 'command')",
    );
  });

  it('as-is: floatPrecision option controls serialisation of merged data', () => {
    expect(
      run('<path d="M0 0h1.23456"/><path d="M5 5h1.23456"/>', {
        floatPrecision: 1,
      }),
    ).toBe(svg('<path d="M0 0h1.2M5 5h1.2"/>'));
    expect(
      run('<path d="M0 0h1.23456"/><path d="M5.5 5h1.23456"/>', {
        floatPrecision: 0,
      }),
    ).toBe(svg('<path d="M0 0h1M6 5h1"/>'));
  });

  it('as-is: noSpaceAfterFlags option controls arc flag spacing', () => {
    const body = '<path d="M0 0a1 1 0 1 0 5 5"/><path d="M9 9a1 1 0 1 0 5 5"/>';
    expect(run(body)).toBe(
      svg('<path d="M0 0a1 1 0 1 0 5 5M9 9a1 1 0 1 0 5 5"/>'),
    );
    expect(run(body, { noSpaceAfterFlags: true })).toBe(
      svg('<path d="M0 0a1 1 0 105 5M9 9a1 1 0 105 5"/>'),
    );
  });

  it('as-is: nested containers are processed independently', () => {
    expect(
      run(
        '<g><path d="M0 0h1"/><path d="M5 5h1"/></g><g><path d="M0 0h1"/><path d="M5 5h1"/></g>',
      ),
    ).toBe(
      svg('<g><path d="M0 0h1M5 5h1"/></g><g><path d="M0 0h1M5 5h1"/></g>'),
    );
  });
});
