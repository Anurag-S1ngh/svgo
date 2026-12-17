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

describe('convertOneStopGradients characterization', () => {
  it('as-is: converts attribute stop-color into fill and stroke attributes and drops empty defs', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#f00"/></linearGradient></defs><rect fill="url(#a)" stroke="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><rect fill="#f00" stroke="#f00"/></svg>`,
    );
  });

  it('as-is: converts radialGradient with style stop-color referenced from style', () => {
    const input = `<svg ${NS}><defs><radialGradient id="a"><stop style="stop-color:#0f0"/></radialGradient></defs><rect style="fill:url(#a);stroke:red"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><rect style="fill:#0f0;stroke:red"/></svg>`,
    );
  });

  it('as-is: follows xlink:href to a one-stop gradient and removes unused xmlns:xlink', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a"><stop stop-color="#00f"/></linearGradient><linearGradient id="b" xlink:href="#a"/></defs><rect fill="url(#b)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="#00f"/></svg>`);
  });

  it('as-is: follows plain href to a one-stop gradient', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#00f"/></linearGradient><linearGradient id="b" href="#a"/></defs><rect fill="url(#b)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="#00f"/></svg>`);
  });

  it('as-is: keeps xmlns:xlink while a remaining xlink:href exists', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a"><stop stop-color="#00f"/></linearGradient><linearGradient id="b" xlink:href="#a"/><linearGradient id="c" xlink:href="#z"><stop offset="0"/><stop offset="1"/></linearGradient></defs><rect fill="url(#b)"/><rect fill="url(#c)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS} ${XLINK}><defs><linearGradient id="c" xlink:href="#z"><stop offset="0"/><stop offset="1"/></linearGradient></defs><rect fill="#00f"/><rect fill="url(#c)"/></svg>`,
    );
  });

  it('as-is: keeps xmlns:xlink when an unrelated element uses xlink:href', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a"><stop stop-color="#00f"/></linearGradient></defs><use xlink:href="#x"/><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS} ${XLINK}><use xlink:href="#x"/><rect fill="#00f"/></svg>`,
    );
  });

  it('as-is: leaves a gradient with no stops and no href untouched', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: detaches a gradient whose href target is missing, leaving an empty defs and the reference', () => {
    const input = `<svg ${NS} ${XLINK}><defs><linearGradient id="a" xlink:href="#missing"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><defs/><rect fill="url(#a)"/></svg>`);
  });

  it('as-is: keeps gradients with multiple stops', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: stop without a color removes attributes and uses the default stop-color in styles', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop/></linearGradient></defs><rect fill="url(#a)" stroke="url(#a)" style="color:url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect style="color:#000"/></svg>`);
  });

  it('as-is: converts a gradient outside defs without touching other containers', () => {
    const input = `<svg ${NS}><linearGradient id="a"><stop stop-color="#abc"/></linearGradient><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="#abc"/></svg>`);
  });

  it('as-is: keeps defs that still have children after conversion', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#abc"/></linearGradient><path id="p" d="M0 0"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><defs><path id="p" d="M0 0"/></defs><rect fill="#abc"/></svg>`,
    );
  });

  it('as-is: ignores hrefs that do not start with #', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a" href="http://x/y.svg#a"/></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: reads the stop color from a stylesheet rule', () => {
    const input = `<svg ${NS}><style>stop{stop-color:#123456}</style><defs><linearGradient id="a"><stop/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><style>stop{stop-color:#123456}</style><rect fill="#123456"/></svg>`,
    );
  });

  it('as-is: ignores comments and text children when counting stops', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><!-- c --><stop stop-color="#111"/>text</linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="#111"/></svg>`);
  });

  it('as-is: treats a pseudo-class stylesheet color as non-static and falls back to defaults', () => {
    const input = `<svg ${NS}><style>stop:hover{stop-color:#123456}</style><defs><linearGradient id="a"><stop/></linearGradient></defs><rect fill="url(#a)" style="stroke:url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><style>stop:hover{stop-color:#123456}</style><rect style="stroke:#000"/></svg>`,
    );
  });

  it('as-is: keeps a gradient whose href points to a non-gradient element', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a" href="#r"/></defs><rect id="r" fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: leaves unrelated references alone and replaces only the first url in a style', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#f00"/></linearGradient></defs><rect fill="url(#a)" stroke="url(#other)" style="fill:url(#a);stop-color:url(#a)"/><circle fill="url(#a2)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><rect fill="#f00" stroke="url(#other)" style="fill:#f00;stop-color:url(#a)"/><circle fill="url(#a2)"/></svg>`,
    );
  });

  it('as-is: a gradient with its own stops ignores its href', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#f00"/></linearGradient><linearGradient id="b" href="#a"><stop stop-color="#0f0"/><stop/></linearGradient></defs><rect fill="url(#b)" style="fill:url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><defs><linearGradient id="b" href="#a"><stop stop-color="#0f0"/><stop/></linearGradient></defs><rect fill="url(#b)" style="fill:#f00"/></svg>`,
    );
  });

  it('as-is: processes gradients inside nested svg elements', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#f00"/></linearGradient></defs><svg><defs><linearGradient id="b"><stop stop-color="#0f0"/></linearGradient></defs><rect fill="url(#b)"/></svg><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${NS}><svg><rect fill="#0f0"/></svg><rect fill="#f00"/></svg>`,
    );
  });

  it('as-is: style stop-color takes precedence over attribute stop-color', () => {
    const input = `<svg ${NS}><defs><linearGradient id="a"><stop stop-color="#ff0000" style="stop-color:#00ff00"/></linearGradient></defs><rect fill="url(#a)"/></svg>`;
    expect(run(input)).toBe(`<svg ${NS}><rect fill="#00ff00"/></svg>`);
  });
});
