import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (body, params = {}) => {
  const result = optimize(`<svg ${NS}>${body}</svg>`, {
    plugins: [{ name: 'removeUselessStrokeAndFill', params }],
  });
  return result.data;
};

/**
 * @param {string} body
 * @returns {string}
 */
const svg = (body) => `<svg ${NS}>${body}</svg>`;

describe('removeUselessStrokeAndFill pin', () => {
  it('as-is: leaves a plain shape without stroke/fill untouched', () => {
    expect(run('<path d="M0 0h10"/>')).toBe(svg('<path d="M0 0h10"/>'));
  });

  it('as-is: keeps shape that inherits a visible stroke', () => {
    const body = '<g stroke="red"><path d="M0 0h10"/></g>';
    expect(run(body)).toBe(svg(body));
  });

  it('as-is: stroke none removes stroke-* and re-sets none when parent strokes', () => {
    expect(
      run(
        '<g stroke="red"><path stroke="none" stroke-width="3" d="M0 0h10"/></g>',
      ),
    ).toBe(svg('<g stroke="red"><path d="M0 0h10" stroke="none"/></g>'));
  });

  it('as-is: stroke-opacity 0 removes stroke attrs and overrides parent stroke', () => {
    expect(
      run(
        '<g stroke="red"><path stroke="blue" stroke-opacity="0" stroke-linecap="round" d="M0 0h10"/></g>',
      ),
    ).toBe(svg('<g stroke="red"><path d="M0 0h10" stroke="none"/></g>'));
  });

  it('as-is: stroke-width 0 removes stroke even with marker-end', () => {
    expect(
      run(
        '<path stroke="blue" stroke-width="0" marker-end="url(#m)" d="M0 0h10"/>',
      ),
    ).toBe(svg('<path marker-end="url(#m)" d="M0 0h10"/>'));
  });

  it('as-is: stroke-opacity 0 with marker-end keeps stroke attributes', () => {
    const body =
      '<path stroke="blue" stroke-opacity="0" marker-end="url(#m)" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
  });

  it('as-is: visible stroke-opacity is kept', () => {
    const body = '<path stroke="blue" stroke-opacity="0.5" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
  });

  it('as-is: stroke:false option leaves useless stroke alone', () => {
    const body = '<path stroke="red" stroke-width="0" d="M0 0h10"/>';
    expect(run(body, { stroke: false })).toBe(svg(body));
    const body2 = '<g stroke="red"><path stroke="none" d="M0 0h10"/></g>';
    expect(run(body2, { stroke: false })).toBe(svg(body2));
  });

  it('as-is: inherited stroke none on parent does not add explicit none', () => {
    expect(
      run('<g stroke="none"><path stroke-width="0" d="M0 0h10"/></g>'),
    ).toBe(svg('<g stroke="none"><path d="M0 0h10"/></g>'));
  });

  it('as-is: inline style stroke none is handled via computed style', () => {
    expect(
      run(
        '<g stroke="red"><path style="stroke:none" stroke-width="2" d="M0 0h10"/></g>',
      ),
    ).toBe(
      svg(
        '<g stroke="red"><path style="stroke:none" d="M0 0h10" stroke="none"/></g>',
      ),
    );
  });

  it('as-is: non-static stroke values with stroke-width 0 are still removed', () => {
    expect(
      run(
        '<g stroke="red"><path stroke="inherit" stroke-width="0" d="M0 0h10"/></g>',
      ),
    ).toBe(svg('<g stroke="red"><path d="M0 0h10" stroke="none"/></g>'));
    expect(
      run(
        '<g stroke="red"><path stroke="currentColor" stroke-width="0" d="M0 0h10"/></g>',
      ),
    ).toBe(svg('<g stroke="red"><path d="M0 0h10" stroke="none"/></g>'));
  });

  it('as-is: fill none removes fill-* attributes but keeps fill', () => {
    expect(
      run(
        '<path fill="none" fill-rule="evenodd" fill-opacity=".5" d="M0 0h10"/>',
      ),
    ).toBe(svg('<path fill="none" d="M0 0h10"/>'));
  });

  it('as-is: fill-opacity 0 replaces fill with none', () => {
    expect(run('<path fill="red" fill-opacity="0" d="M0 0h10"/>')).toBe(
      svg('<path fill="none" d="M0 0h10"/>'),
    );
  });

  it('as-is: fill-opacity 0 without fill adds fill none', () => {
    expect(run('<path fill-opacity="0" d="M0 0h10"/>')).toBe(
      svg('<path d="M0 0h10" fill="none"/>'),
    );
  });

  it('as-is: inherited fill with zero opacity on the shape sets fill none', () => {
    expect(
      run(
        '<g fill="red"><path stroke-width="0" stroke="red" fill-opacity="0" d="M0 0h10"/></g>',
      ),
    ).toBe(svg('<g fill="red"><path d="M0 0h10" fill="none"/></g>'));
  });

  it('as-is: fill:false option keeps useless fill', () => {
    const body = '<path fill="red" fill-opacity="0" d="M0 0h10"/>';
    expect(run(body, { fill: false })).toBe(svg(body));
  });

  it('as-is: visible fill-opacity is kept', () => {
    const body = '<path fill="red" fill-opacity="0.5" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
  });

  it('as-is: removeNone removes shapes with no stroke and fill none', () => {
    expect(
      run(
        '<path stroke="red" fill="none" d="M0 0h10"/><circle fill="none" r="1"/><rect stroke="red" fill="red" width="1" height="1"/>',
        { removeNone: true },
      ),
    ).toBe(
      svg(
        '<path stroke="red" fill="none" d="M0 0h10"/><rect stroke="red" fill="red" width="1" height="1"/>',
      ),
    );
  });

  it('as-is: removeNone with explicit stroke none removes shape', () => {
    expect(
      run(
        '<path fill="none" d="M0 0h10"/><circle stroke="none" fill="none" r="1"/>',
        { removeNone: true },
      ),
    ).toBe(svg('<circle fill="none" r="1"/>'));
  });

  it('as-is: removeNone disabled by default', () => {
    const body = '<path fill="none" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
    expect(run(body, { removeNone: false })).toBe(svg(body));
  });

  it('as-is: removeNone keeps shape when parent supplies a stroke', () => {
    const body = '<g stroke="red"><path fill="none" d="M0 0h10"/></g>';
    expect(run(body, { removeNone: true })).toBe(svg(body));
  });

  it('as-is: elements with id deoptimize the whole subtree', () => {
    const body =
      '<path id="a" stroke="none" fill="none" d="M0 0h10"/><g id="g"><path stroke="none" d="M0 0"/></g>';
    expect(run(body, { removeNone: true })).toBe(svg(body));
  });

  it('as-is: style element disables the plugin', () => {
    const body =
      '<style>path{stroke:red}</style><path stroke="none" fill="none" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
  });

  it('as-is: script element disables the plugin', () => {
    const body = '<script>1</script><path stroke="none" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
  });

  it('as-is: event attribute disables the plugin', () => {
    const body = '<path onclick="x()" stroke="none" d="M0 0h10"/>';
    expect(run(body)).toBe(svg(body));
  });
});
