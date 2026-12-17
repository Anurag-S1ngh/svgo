import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const SVG = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const XLINK2 = 'xmlns:x2="http://www.w3.org/1999/xlink"';
const OTHER = 'xmlns:xlink="http://example.com/other"';

/**
 * @param {string} body
 * @param {string=} rootAttrs
 * @returns {string}
 */
const svg = (body, rootAttrs = XLINK) =>
  `<svg ${SVG}${rootAttrs ? ' ' + rootAttrs : ''}>${body}</svg>`;

/**
 * @param {string} input
 * @param {{ includeLegacy?: boolean }=} params
 * @returns {string}
 */
const run = (input, params) =>
  optimize(input, { plugins: [{ name: 'removeXlink', params }] }).data;

describe('removeXlink enter/exit pins', () => {
  it('as-is: converts xlink:href to href and drops the xlink namespace', () => {
    expect(run(svg('<use xlink:href="#a"/>'))).toBe(
      `<svg ${SVG}><use href="#a"/></svg>`,
    );
  });

  it('as-is: leaves documents without xlink untouched', () => {
    expect(run(svg('<a href="#a"/>', ''))).toBe(
      `<svg ${SVG}><a href="#a"/></svg>`,
    );
  });

  it('as-is: keeps existing href and drops xlink:href', () => {
    expect(run(svg('<use href="#b" xlink:href="#a"/>'))).toBe(
      `<svg ${SVG}><use href="#b"/></svg>`,
    );
  });

  it('as-is: maps xlink:show="new" to target="_blank"', () => {
    expect(run(svg('<a xlink:href="#a" xlink:show="new"/>'))).toBe(
      `<svg ${SVG}><a target="_blank" href="#a"/></svg>`,
    );
  });

  it('as-is: omits target when mapping equals the element default', () => {
    expect(run(svg('<a xlink:href="#a" xlink:show="replace"/>'))).toBe(
      `<svg ${SVG}><a href="#a"/></svg>`,
    );
  });

  it('as-is: adds target on elements without defaults', () => {
    expect(run(svg('<use xlink:href="#a" xlink:show="new"/>'))).toBe(
      `<svg ${SVG}><use target="_blank" href="#a"/></svg>`,
    );
  });

  it('as-is: drops xlink:show with an unmapped value', () => {
    expect(run(svg('<a xlink:href="#a" xlink:show="embed"/>'))).toBe(
      `<svg ${SVG}><a href="#a"/></svg>`,
    );
  });

  it('as-is: keeps an existing target and drops xlink:show', () => {
    expect(
      run(svg('<a xlink:href="#a" target="_top" xlink:show="new"/>')),
    ).toBe(`<svg ${SVG}><a target="_top" href="#a"/></svg>`);
  });

  it('as-is: handles several xlink prefixes for show', () => {
    expect(
      run(
        svg(
          '<a x2:show="replace" xlink:show="new" xlink:href="#a"/>',
          `${XLINK} ${XLINK2}`,
        ),
      ),
    ).toBe(`<svg ${SVG}><a href="#a"/></svg>`);
  });

  it('as-is: converts xlink:title to a title child', () => {
    expect(run(svg('<a xlink:href="#a" xlink:title="Hi"/>'))).toBe(
      `<svg ${SVG}><a href="#a"><title>Hi</title></a></svg>`,
    );
  });

  it('as-is: drops xlink:title when a title element exists', () => {
    expect(
      run(svg('<a xlink:href="#a" xlink:title="Hi"><title>T</title></a>')),
    ).toBe(`<svg ${SVG}><a href="#a"><title>T</title></a></svg>`);
  });

  it('as-is: handles several xlink prefixes for title', () => {
    expect(
      run(svg('<a x2:title="B" xlink:title="A"/>', `${XLINK} ${XLINK2}`)),
    ).toBe(`<svg ${SVG}><a><title>B</title></a></svg>`);
  });

  it('as-is: keeps xlink:href on legacy elements', () => {
    expect(run(svg('<filter xlink:href="#a"/>'))).toBe(
      `<svg ${SVG} ${XLINK}><filter xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: converts legacy elements with includeLegacy', () => {
    expect(run(svg('<filter xlink:href="#a"/>'), { includeLegacy: true })).toBe(
      `<svg ${SVG}><filter href="#a"/></svg>`,
    );
  });

  it('as-is: legacy usage keeps namespace but still converts others', () => {
    expect(run(svg('<filter xlink:href="#a"/><use xlink:href="#b"/>'))).toBe(
      `<svg ${SVG} ${XLINK}><filter xlink:href="#a"/><use href="#b"/></svg>`,
    );
  });

  it('as-is: overridden prefix leaves the subtree untouched', () => {
    const input = svg(
      `<g ${OTHER}><use xlink:href="#a"/></g><use xlink:href="#b"/>`,
    );
    expect(run(input)).toBe(
      `<svg ${SVG}><g ${OTHER}><use xlink:href="#a"/></g><use xlink:href="#b"/></svg>`,
    );
  });

  it('as-is: overriding on the same element skips conversion', () => {
    expect(run(svg(`<use ${OTHER} xlink:href="#a"/>`))).toBe(
      `<svg ${SVG}><use ${OTHER} xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: overridden prefix on nested elements is left alone', () => {
    expect(
      run(
        svg(
          `<g ${OTHER} xlink:title="t"><use xlink:show="new" xlink:href="#a"/></g>`,
        ),
      ),
    ).toBe(
      `<svg ${SVG}><g ${OTHER} xlink:title="t"><use xlink:show="new" xlink:href="#a"/></g></svg>`,
    );
  });

  it('as-is: xlink declared on a nested element is scoped to it', () => {
    expect(
      run(svg(`<g ${XLINK}><use xlink:href="#a"/></g><use href="#b"/>`, '')),
    ).toBe(`<svg ${SVG}><g><use href="#a"/></g><use href="#b"/></svg>`);
  });

  it('as-is: non-xlink namespaces are preserved', () => {
    expect(
      run(
        svg(
          '<use foo:bar="1" xlink:href="#a"/>',
          `xmlns:foo="http://example.com/foo" ${XLINK}`,
        ),
      ),
    ).toBe(
      `<svg ${SVG} xmlns:foo="http://example.com/foo"><use foo:bar="1" href="#a"/></svg>`,
    );
  });

  it('as-is: multiple href prefixes resolve to the first listed href', () => {
    expect(
      run(svg('<use x2:href="#b" xlink:href="#a"/>', `${XLINK} ${XLINK2}`)),
    ).toBe(`<svg ${SVG}><use href="#b"/></svg>`);
  });

  it('as-is: later-declared prefix wins when converting href', () => {
    expect(
      run(svg('<use x2:href="#a" xlink:href="#b"/>', `${XLINK} ${XLINK2}`)),
    ).toBe(`<svg ${SVG}><use href="#a"/></svg>`);
  });

  it('as-is: unknown xlink attributes stay with includeLegacy', () => {
    expect(
      run(svg('<use xlink:href="#a" xlink:foo="1"/>'), {
        includeLegacy: true,
      }),
    ).toBe(`<svg ${SVG}><use xlink:foo="1" href="#a"/></svg>`);
  });

  it('as-is: unknown xlink attributes are removed by default', () => {
    expect(
      run(svg('<use xlink:href="#a" xlink:foo="1"/>'), {
        includeLegacy: false,
      }),
    ).toBe(`<svg ${SVG}><use href="#a"/></svg>`);
  });
});
