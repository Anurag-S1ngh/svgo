import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: ['convertOneStopGradients'] }).data;

describe('convertOneStopGradients pin', () => {
  it('as-is: replaces fill and stroke refs of a one-stop linearGradient and removes the emptied defs', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient></defs><rect fill="url(#a)" stroke="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="red" stroke="red"/></svg>`);
  });

  it('as-is: handles radialGradient the same way', () => {
    const input = `<svg ${NS}><defs><radialGradient id="a"><stop stop-color="#0f0"/></radialGradient></defs><circle fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><circle fill="#0f0"/></svg>`);
  });

  it('as-is: leaves gradients with two stops untouched', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: leaves a gradient with zero stops and no href untouched', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: removes color attributes and uses #000 in style when the stop has no color', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop offset="1"/></linearGradient></defs><rect fill="url(#a)" stroke="url(#a)" style="fill:url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect style="fill:#000"/></svg>`);
  });

  it('as-is: replaces only the first url() occurrence inside a style attribute', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient></defs><rect style="fill:url(#a);stroke:url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><rect style="fill:red;stroke:url(#a)"/></svg>`,
    );
  });

  it('as-is: falls back to #000 in style when the stop has no color at all', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop/></linearGradient></defs><rect style="fill:url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect style="fill:#000"/></svg>`);
  });

  it('as-is: computes stop-color from a stylesheet class', () => {
    const input = `<svg ${NS}><style>.s{stop-color:lime}</style><defs><linearGradient id="a"><stop class="s"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><style>.s{stop-color:lime}</style><rect fill="lime"/></svg>`,
    );
  });

  it('as-is: computes stop-color from the stop inline style', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop style="stop-color:blue"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="blue"/></svg>`);
  });

  it('as-is: an !important stylesheet stop-color is treated as static and wins', () => {
    const input = `<svg ${NS}><style>stop{stop-color:red !important}</style><defs><linearGradient id="a"><stop stop-color="blue"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><style>stop{stop-color:red !important}</style><rect fill="red"/></svg>`,
    );
  });

  it('as-is: follows xlink:href to a one-stop gradient and drops the unused xmlns:xlink', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="b"><stop stop-color="red"/></linearGradient><linearGradient id="a" xlink:href="#b"/></defs><rect fill="url(#a)"/><rect fill="url(#b)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><rect fill="red"/><rect fill="red"/></svg>`,
    );
  });

  it('as-is: follows a plain href to a one-stop gradient', () => {
    const input = `<svg ${NS}><defs><linearGradient id="b"><stop stop-color="red"/></linearGradient><linearGradient id="a" href="#b"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="red"/></svg>`);
  });

  it('as-is: detaches a gradient whose href target is missing, leaving an empty defs and the dangling reference', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a" xlink:href="#nope"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><defs/><rect fill="url(#a)"/></svg>`);
  });

  it('as-is: ignores hrefs that do not start with #', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a" xlink:href="other.svg#b"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: leaves an href gradient pointing at a multi-stop gradient untouched', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="b"><stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient><linearGradient id="a" xlink:href="#b"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: own stops take precedence over href, and href-less detach decrements xlink count', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="b"><stop stop-color="red"/><stop stop-color="blue"/></linearGradient><linearGradient id="a" xlink:href="#b"><stop stop-color="green"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><defs><linearGradient id="b"><stop stop-color="red"/><stop stop-color="blue"/></linearGradient></defs><rect fill="green"/></svg>`,
    );
  });

  it('as-is: keeps xmlns:xlink when other xlink:href attributes remain', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient></defs><use xlink:href="#r"/><rect id="r" fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS} ${XLINK}><use xlink:href="#r"/><rect id="r" fill="red"/></svg>`,
    );
  });

  it('as-is: keeps defs that still have other children', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient><path id="p" d="M0 0"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><defs><path id="p" d="M0 0"/></defs><rect fill="red"/></svg>`,
    );
  });

  it('as-is: handles a gradient that is not inside defs', () => {
    const input = `<svg ${NS}><linearGradient id="a"><stop stop-color="red"/></linearGradient><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="red"/></svg>`);
  });

  it('as-is: keeps pre-existing empty defs because they were not affected', () => {
    const input = `<svg ${NS}><defs/><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><defs/><rect fill="red"/></svg>`);
  });

  it('as-is: ignores non-stop children when counting stops', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><!-- c --><stop stop-color="red"/><animate attributeName="x"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="red"/></svg>`);
  });

  it('as-is: converts a gradient without id and leaves url(#undefined) matches replaced', () => {
    const input = `<svg ${NS}><defs><linearGradient><stop stop-color="red"/></linearGradient></defs><rect fill="url(#undefined)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="red"/></svg>`);
  });

  it('as-is: converts several gradients independently', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient><radialGradient id="b"><stop stop-color="blue"/></radialGradient></defs><rect fill="url(#a)" stroke="url(#b)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><rect fill="red" stroke="blue"/></svg>`,
    );
  });

  it('as-is: does not run exit cleanup when the root element is not svg', () => {
    const input = `<g ${NS}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient></defs><rect fill="url(#a)"/></g>`;
    expect(run(input)).toBe(
      `<g ${NS}><defs><linearGradient id="a"><stop stop-color="red"/></linearGradient></defs><rect fill="red"/></g>`,
    );
  });

  it('as-is: self-referencing href is left untouched', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a" xlink:href="#a"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: href pointing at a non-gradient element is left untouched', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a" xlink:href="#r"/></defs><rect id="r" fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });
});
