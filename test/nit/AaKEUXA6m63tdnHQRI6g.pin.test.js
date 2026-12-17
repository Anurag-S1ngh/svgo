import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const SVG = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const XLINK_X = 'xmlns:x="http://www.w3.org/1999/xlink"';

/**
 * @param {string} input
 * @param {boolean=} includeLegacy
 * @returns {string}
 */
const run = (input, includeLegacy) =>
  optimize(input, {
    plugins: [{ name: 'removeXlink', params: { includeLegacy } }],
  }).data;

describe('removeXlink enter pin', () => {
  it('as-is: converts xlink:href to href and drops the namespace', () => {
    expect(run(`<svg ${SVG} ${XLINK}><use xlink:href="#a"/></svg>`)).toBe(
      `<svg ${SVG}><use href="#a"/></svg>`,
    );
  });

  it('as-is: leaves documents without xlink untouched', () => {
    expect(run(`<svg ${SVG}><use href="#a" xml:space="preserve"/></svg>`)).toBe(
      `<svg ${SVG}><use href="#a" xml:space="preserve"/></svg>`,
    );
  });

  it('as-is: keeps unrelated namespace prefixes and their attributes', () => {
    expect(
      run(
        `<svg ${SVG} xmlns:foo="http://example.com/foo"><use foo:href="#a"/></svg>`,
      ),
    ).toBe(
      `<svg ${SVG} xmlns:foo="http://example.com/foo"><use foo:href="#a"/></svg>`,
    );
  });

  it('as-is: existing href wins over xlink:href', () => {
    expect(
      run(`<svg ${SVG} ${XLINK}><use href="#b" xlink:href="#a"/></svg>`),
    ).toBe(`<svg ${SVG}><use href="#b"/></svg>`);
  });

  it('as-is: with two xlink prefixes the last href attribute wins', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK} ${XLINK_X}><use xlink:href="#a" x:href="#b"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><use href="#b"/></svg>`);
  });

  it('as-is: supports custom prefixes bound to the xlink namespace', () => {
    expect(
      run(
        `<svg ${SVG} xmlns:l="http://www.w3.org/1999/xlink"><use l:href="#a"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><use href="#a"/></svg>`);
  });

  it('as-is: removes other xlink attributes', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK}><use xlink:href="#a" xlink:type="simple" xlink:role="r"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><use href="#a"/></svg>`);
  });

  it('as-is: xlink:show="new" becomes target="_blank"', () => {
    expect(
      run(`<svg ${SVG} ${XLINK}><a xlink:href="#a" xlink:show="new"/></svg>`),
    ).toBe(`<svg ${SVG}><a target="_blank" href="#a"/></svg>`);
  });

  it('as-is: xlink:show="replace" is dropped because it is the default', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK}><a xlink:href="#a" xlink:show="replace"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><a href="#a"/></svg>`);
  });

  it('as-is: unmapped xlink:show values are dropped', () => {
    expect(
      run(`<svg ${SVG} ${XLINK}><a xlink:href="#a" xlink:show="embed"/></svg>`),
    ).toBe(`<svg ${SVG}><a href="#a"/></svg>`);
  });

  it('as-is: an existing target prevents xlink:show conversion', () => {
    expect(
      run(`<svg ${SVG} ${XLINK}><a target="_top" xlink:show="new"/></svg>`),
    ).toBe(`<svg ${SVG}><a target="_top"/></svg>`);
  });

  it('as-is: with several show attributes only the last is handled', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK} ${XLINK_X}><a xlink:show="new" x:show="replace"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><a/></svg>`);
  });

  it('as-is: xlink:title becomes a leading title child', () => {
    expect(
      run(`<svg ${SVG} ${XLINK}><a xlink:title="Hi"><circle/></a></svg>`),
    ).toBe(`<svg ${SVG}><a><title>Hi</title><circle/></a></svg>`);
  });

  it('as-is: xlink:title is dropped when a title child exists', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK}><a xlink:title="Hi"><title>T</title></a></svg>`,
      ),
    ).toBe(`<svg ${SVG}><a><title>T</title></a></svg>`);
  });

  it('as-is: with several title attributes the first processed wins', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK} ${XLINK_X}><a xlink:title="One" x:title="Two"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><a><title>Two</title></a></svg>`);
  });

  it('as-is: legacy elements keep xlink:href and the namespace by default', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK}><filter xlink:href="#a"/><use xlink:href="#b"/></svg>`,
      ),
    ).toBe(
      `<svg ${SVG} ${XLINK}><filter xlink:href="#a"/><use href="#b"/></svg>`,
    );
  });

  it('as-is: includeLegacy converts legacy elements too', () => {
    expect(
      run(
        `<svg ${SVG} ${XLINK}><filter xlink:href="#a"/><use xlink:href="#b"/></svg>`,
        true,
      ),
    ).toBe(`<svg ${SVG}><filter href="#a"/><use href="#b"/></svg>`);
  });

  it('as-is: legacy elements without href do not preserve the namespace', () => {
    expect(
      run(`<svg ${SVG} ${XLINK}><filter/><use xlink:href="#b"/></svg>`),
    ).toBe(`<svg ${SVG}><filter/><use href="#b"/></svg>`);
  });

  it('as-is: an overridden xlink prefix disables all conversion', () => {
    const input = `<svg ${SVG} ${XLINK}><g xmlns:xlink="http://example.com/x"><use xlink:href="#a"/></g><use xlink:href="#b"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${SVG}><g xmlns:xlink="http://example.com/x"><use xlink:href="#a"/></g><use xlink:href="#b"/></svg>`,
    );
  });

  it('as-is: namespace declared on a child element is scoped to it', () => {
    expect(
      run(
        `<svg ${SVG}><g ${XLINK}><use xlink:href="#a"/></g><use href="#b"/></svg>`,
      ),
    ).toBe(`<svg ${SVG}><g><use href="#a"/></g><use href="#b"/></svg>`);
  });
});
