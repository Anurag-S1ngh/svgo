import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';

/**
 * @param {string} body
 * @param {Record<string, any>=} params
 * @param {string=} attrs
 * @returns {string}
 */
const run = (body, params = {}, attrs = NS) =>
  optimize(`<svg ${attrs}>${body}</svg>`, {
    plugins: [{ name: 'cleanupIds', params }],
  }).data;

describe('cleanupIds pin', () => {
  it('as-is: minifies referenced ids and removes unreferenced ones', () => {
    expect(
      run(
        '<defs><linearGradient id="grad"/></defs><rect id="unused" fill="url(#grad)"/><use xlink:href="#grad"/>',
        {},
        `${NS} ${XLINK}`,
      ),
    ).toBe(
      `<svg ${NS} ${XLINK}><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: non-empty style deoptimizes and leaves ids untouched', () => {
    expect(run('<style>.a{fill:red}</style><rect id="a" class="a"/>')).toBe(
      `<svg ${NS}><style>.a{fill:red}</style><rect id="a" class="a"/></svg>`,
    );
  });

  it('as-is: empty style does not deoptimize', () => {
    expect(run('<style/><rect id="a"/>')).toBe(
      `<svg ${NS}><style/><rect/></svg>`,
    );
  });

  it('as-is: force ignores non-empty style', () => {
    expect(
      run('<style>.a{fill:red}</style><rect id="a" fill="url(#a)"/>', {
        force: true,
      }),
    ).toBe(
      `<svg ${NS}><style>.a{fill:red}</style><rect id="a" fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: script element deoptimizes', () => {
    expect(run('<script>x()</script><rect id="a" fill="url(#a)"/>')).toBe(
      `<svg ${NS}><script>x()</script><rect id="a" fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: event attribute deoptimizes', () => {
    expect(
      run('<rect id="a" onclick="x()"/><rect id="b" fill="url(#a)"/>'),
    ).toBe(
      `<svg ${NS}><rect id="a" onclick="x()"/><rect id="b" fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: svg with only defs children is skipped', () => {
    expect(
      run('<defs><linearGradient id="g"/></defs><defs><path id="p"/></defs>'),
    ).toBe(
      `<svg ${NS}><defs><linearGradient id="g"/></defs><defs><path id="p"/></defs></svg>`,
    );
  });

  it('as-is: force processes defs-only svg and removes ids', () => {
    expect(run('<defs><linearGradient id="g"/></defs>', { force: true })).toBe(
      `<svg ${NS}><defs><linearGradient/></defs></svg>`,
    );
  });

  it('as-is: empty svg counts as defs-only and keeps its id', () => {
    expect(
      optimize(`<svg ${NS} id="x"/>`, {
        plugins: [{ name: 'cleanupIds' }],
      }).data,
    ).toBe(`<svg ${NS} id="x"/>`);
  });

  it('as-is: svg with defs and another element is processed', () => {
    expect(run('<defs><linearGradient id="g"/></defs><g id="q"/>')).toBe(
      `<svg ${NS}><defs><linearGradient/></defs><g/></svg>`,
    );
  });

  it('as-is: svg with defs and a text child is processed', () => {
    expect(run('<defs><linearGradient id="g"/></defs>text')).toBe(
      `<svg ${NS}><defs><linearGradient/></defs>text</svg>`,
    );
  });

  it('as-is: nested defs-only svg subtree is skipped', () => {
    expect(run('<g id="a"><svg><defs><path id="p"/></defs></svg></g>')).toBe(
      `<svg ${NS}><g><svg><defs><path id="p"/></defs></svg></g></svg>`,
    );
  });

  it('as-is: repeated id attribute is removed from later element', () => {
    expect(run('<rect id="a"/><rect id="a" fill="url(#a)"/>')).toBe(
      `<svg ${NS}><rect id="a"/><rect fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: remove false keeps unreferenced ids', () => {
    expect(
      run('<rect id="a"/><rect id="b" fill="url(#b)"/>', { remove: false }),
    ).toBe(`<svg ${NS}><rect id="a"/><rect id="a" fill="url(#a)"/></svg>`);
  });

  it('as-is: minify false removes unused but keeps used ids', () => {
    expect(
      run('<rect id="a"/><rect id="bbb" fill="url(#bbb)"/>', {
        minify: false,
      }),
    ).toBe(`<svg ${NS}><rect/><rect id="bbb" fill="url(#bbb)"/></svg>`);
  });

  it('as-is: preserve array keeps ids and skips them when minifying', () => {
    expect(
      run(
        '<rect id="keep"/><rect id="keep2" fill="url(#keep2)"/><rect id="gone"/><rect id="mv" fill="url(#mv)"/>',
        { preserve: ['keep', 'keep2'] },
      ),
    ).toBe(
      `<svg ${NS}><rect id="keep"/><rect id="keep2" fill="url(#keep2)"/><rect/><rect id="a" fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: preserve string is wrapped into a set', () => {
    expect(
      run(
        '<rect id="keep"/><rect id="keep2" fill="url(#keep2)"/><rect id="gone"/>',
        { preserve: 'keep2' },
      ),
    ).toBe(
      `<svg ${NS}><rect/><rect id="keep2" fill="url(#keep2)"/><rect/></svg>`,
    );
  });

  it('as-is: preservePrefixes array and string both preserve', () => {
    const body =
      '<rect id="ico-a"/><rect id="ico-b" fill="url(#ico-b)"/><rect id="x" fill="url(#x)"/>';
    const expected = `<svg ${NS}><rect id="ico-a"/><rect id="ico-b" fill="url(#ico-b)"/><rect id="a" fill="url(#a)"/></svg>`;
    expect(run(body, { preservePrefixes: ['ico-'] })).toBe(expected);
    expect(run(body, { preservePrefixes: 'ico-' })).toBe(expected);
  });

  it('as-is: generated ids skip preserved ids', () => {
    expect(
      run(
        '<rect id="long" fill="url(#long)"/><rect id="long2" fill="url(#long2)"/>',
        { preserve: ['a'] },
      ),
    ).toBe(
      `<svg ${NS}><rect id="b" fill="url(#b)"/><rect id="c" fill="url(#c)"/></svg>`,
    );
  });

  it('as-is: generated ids skip names referenced without a node', () => {
    expect(
      run('<rect id="long" fill="url(#long)"/><rect fill="url(#a)"/>'),
    ).toBe(
      `<svg ${NS}><rect id="b" fill="url(#b)"/><rect fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: generated ids roll over from z to A to aa', () => {
    const count = 54;
    const body = Array.from(
      { length: count },
      (_, i) => `<rect id="id${i}" fill="url(#id${i})"/>`,
    ).join('');
    const ids = [...run(body).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(count);
    expect(ids.slice(0, 3)).toEqual(['a', 'b', 'c']);
    expect(ids.slice(-3)).toEqual(['Z', 'aa', 'ab']);
  });

  it('as-is: begin attribute references are rewritten', () => {
    expect(
      run(
        '<rect id="target"/><animate begin="target.click" href="#target"/><set begin="target.end+1s"/>',
      ),
    ).toBe(
      `<svg ${NS}><rect id="a"/><animate begin="a.click" href="#a"/><set begin="a.end+1s"/></svg>`,
    );
  });

  it('as-is: percent-encoded references are rewritten', () => {
    expect(run('<rect id="a b" fill="url(#a%20b)"/>')).toBe(
      `<svg ${NS}><rect id="a" fill="url(#a)"/></svg>`,
    );
  });

  it('as-is: references to missing ids are left alone', () => {
    expect(run('<rect id="a" fill="url(#missing)"/>')).toBe(
      `<svg ${NS}><rect fill="url(#missing)"/></svg>`,
    );
  });

  it('as-is: multiple references to one id are all rewritten', () => {
    expect(
      run(
        '<linearGradient id="g"/><rect fill="url(#g)" stroke="url(#g)"/><use href="#g"/>',
      ),
    ).toBe(
      `<svg ${NS}><linearGradient id="a"/><rect fill="url(#a)" stroke="url(#a)"/><use href="#a"/></svg>`,
    );
  });
});
