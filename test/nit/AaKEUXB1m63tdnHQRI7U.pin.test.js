import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @param {string=} attrs
 * @returns {string}
 */
const run = (body, params = {}, attrs = NS) =>
  optimize(`<svg ${attrs}>${body}</svg>`, {
    plugins: [{ name: 'cleanupIds', params }],
  }).data;

describe('cleanupIds pin', () => {
  it('as-is: minifies referenced ids and removes unreferenced ids', () => {
    const result = run(
      '<defs><linearGradient id="grad"/></defs><rect fill="url(#grad)" id="unused"/><use xlink:href="#grad"/>',
      {},
      `${NS} xmlns:xlink="http://www.w3.org/1999/xlink"`,
    );
    expect(result).toBe(
      `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink"><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: non-empty style deoptimizes the whole plugin', () => {
    expect(
      run(
        '<style>.a{fill:red}</style><rect id="a" class="a"/><use href="#a"/>',
      ),
    ).toBe(
      `<svg ${NS}><style>.a{fill:red}</style><rect id="a" class="a"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: force ignores non-empty style', () => {
    expect(
      run(
        '<style>.a{fill:red}</style><rect id="abc" class="a"/><use href="#abc"/><rect id="zzz"/>',
        { force: true },
      ),
    ).toBe(
      `<svg ${NS}><style>.a{fill:red}</style><rect id="a" class="a"/><use href="#a"/><rect/></svg>`,
    );
  });

  it('as-is: empty style does not deoptimize', () => {
    expect(
      run('<style/><rect id="abc"/><use href="#abc"/><rect id="zzz"/>'),
    ).toBe(`<svg ${NS}><style/><rect id="a"/><use href="#a"/><rect/></svg>`);
  });

  it('as-is: script element deoptimizes', () => {
    expect(run('<script>x()</script><rect id="abc"/><use href="#abc"/>')).toBe(
      `<svg ${NS}><script>x()</script><rect id="abc"/><use href="#abc"/></svg>`,
    );
  });

  it('as-is: event attribute scripts deoptimize', () => {
    expect(
      run('<rect id="abc" onclick="x()"/><use href="#abc"/><rect id="zzz"/>'),
    ).toBe(
      `<svg ${NS}><rect id="abc" onclick="x()"/><use href="#abc"/><rect id="zzz"/></svg>`,
    );
  });

  it('as-is: svg containing only defs is skipped', () => {
    expect(run('<defs><linearGradient id="grad"/><rect id="r"/></defs>')).toBe(
      `<svg ${NS}><defs><linearGradient id="grad"/><rect id="r"/></defs></svg>`,
    );
  });

  it('as-is: force processes an svg containing only defs', () => {
    expect(
      run('<defs><linearGradient id="grad"/><rect id="r"/></defs>', {
        force: true,
      }),
    ).toBe(`<svg ${NS}><defs><linearGradient/><rect/></defs></svg>`);
  });

  it('as-is: empty svg (vacuously only defs) is left untouched', () => {
    expect(run('', {}, `${NS} id="x"`)).toBe(`<svg ${NS} id="x"/>`);
  });

  it('as-is: svg with defs and a text child is not defs-only', () => {
    expect(run('<defs/>text<rect id="a"/><use href="#a"/>')).toBe(
      `<svg ${NS}><defs/>text<rect id="a"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: repeated id loses the later duplicate', () => {
    expect(run('<rect id="a"/><rect id="a"/><use href="#a"/>')).toBe(
      `<svg ${NS}><rect id="a"/><rect/><use href="#a"/></svg>`,
    );
  });

  it('as-is: repeated unreferenced ids are all removed', () => {
    expect(run('<rect id="a"/><rect id="a"/>')).toBe(
      `<svg ${NS}><rect/><rect/></svg>`,
    );
  });

  it('as-is: reference to a missing id is left alone', () => {
    expect(run('<rect id="a"/><use href="#nope"/><use href="#a"/>')).toBe(
      `<svg ${NS}><rect id="a"/><use href="#nope"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: preserve array keeps ids from minify and removal', () => {
    expect(
      run(
        '<rect id="keep"/><rect id="other"/><rect id="unusedKeep"/><rect id="unusedGone"/><use href="#keep"/><use href="#other"/>',
        { preserve: ['keep', 'unusedKeep'] },
      ),
    ).toBe(
      `<svg ${NS}><rect id="keep"/><rect id="a"/><rect id="unusedKeep"/><rect/><use href="#keep"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: preserve accepts a single string', () => {
    expect(
      run(
        '<rect id="keep"/><rect id="other"/><rect id="x"/><use href="#keep"/><use href="#other"/>',
        { preserve: 'keep' },
      ),
    ).toBe(
      `<svg ${NS}><rect id="keep"/><rect id="a"/><rect/><use href="#keep"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: empty string preserve preserves nothing', () => {
    expect(
      run('<rect id="keep"/><rect id="x"/><use href="#keep"/>', {
        preserve: '',
      }),
    ).toBe(`<svg ${NS}><rect id="a"/><rect/><use href="#a"/></svg>`);
  });

  it('as-is: preservePrefixes array keeps matching ids', () => {
    expect(
      run(
        '<rect id="icon-a"/><rect id="icon-b"/><rect id="foo"/><rect id="bar"/><use href="#icon-a"/><use href="#foo"/>',
        { preservePrefixes: ['icon-'] },
      ),
    ).toBe(
      `<svg ${NS}><rect id="icon-a"/><rect id="icon-b"/><rect id="a"/><rect/><use href="#icon-a"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: preservePrefixes accepts a single string', () => {
    expect(
      run(
        '<rect id="icon-a"/><rect id="icon-b"/><rect id="foo"/><use href="#icon-a"/><use href="#foo"/>',
        { preservePrefixes: 'icon-' },
      ),
    ).toBe(
      `<svg ${NS}><rect id="icon-a"/><rect id="icon-b"/><rect id="a"/><use href="#icon-a"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: minify false keeps names but still removes unused', () => {
    expect(
      run('<rect id="abc"/><rect id="zzz"/><use href="#abc"/>', {
        minify: false,
      }),
    ).toBe(`<svg ${NS}><rect id="abc"/><rect/><use href="#abc"/></svg>`);
  });

  it('as-is: remove false minifies but keeps unused ids', () => {
    expect(
      run('<rect id="abc"/><rect id="zzz"/><use href="#abc"/>', {
        remove: false,
      }),
    ).toBe(`<svg ${NS}><rect id="a"/><rect id="zzz"/><use href="#a"/></svg>`);
  });

  it('as-is: minify and remove both false changes nothing', () => {
    expect(
      run('<rect id="abc"/><rect id="zzz"/><use href="#abc"/>', {
        remove: false,
        minify: false,
      }),
    ).toBe(
      `<svg ${NS}><rect id="abc"/><rect id="zzz"/><use href="#abc"/></svg>`,
    );
  });

  it('as-is: generated id skips an id already used by a referenced node', () => {
    expect(
      run(
        '<rect id="first"/><rect id="b"/><use href="#first"/><use href="#b"/>',
      ),
    ).toBe(
      `<svg ${NS}><rect id="a"/><rect id="b"/><use href="#a"/><use href="#b"/></svg>`,
    );
  });

  it('as-is: generated id skips an id referenced but missing', () => {
    expect(run('<rect id="first"/><use href="#first"/><use href="#a"/>')).toBe(
      `<svg ${NS}><rect id="b"/><use href="#b"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: generated id skips preserved names', () => {
    expect(
      run('<rect id="first"/><use href="#first"/>', { preserve: ['a', 'b'] }),
    ).toBe(`<svg ${NS}><rect id="c"/><use href="#c"/></svg>`);
  });

  it('as-is: begin attribute references are rewritten', () => {
    expect(
      run('<rect id="anim"/><animate begin="anim.end" attributeName="x"/>'),
    ).toBe(
      `<svg ${NS}><rect id="a"/><animate begin="a.end" attributeName="x"/></svg>`,
    );
  });

  it('as-is: url-encoded references are rewritten', () => {
    expect(run('<rect id="a b"/><use href="#a%20b"/>')).toBe(
      `<svg ${NS}><rect id="a"/><use href="#a"/></svg>`,
    );
  });

  it('as-is: several attributes referencing the same id are rewritten', () => {
    expect(
      run('<linearGradient id="g"/><rect fill="url(#g)" stroke="url(#g)"/>'),
    ).toBe(
      `<svg ${NS}><linearGradient id="a"/><rect fill="url(#a)" stroke="url(#a)"/></svg>`,
    );
  });

  it('as-is: id references inside nested elements are minified', () => {
    expect(run('<g><defs><rect id="r"/></defs></g><use href="#r"/>')).toBe(
      `<svg ${NS}><g><defs><rect id="a"/></defs></g><use href="#a"/></svg>`,
    );
  });

  it('as-is: many ids roll over to multi-character names', () => {
    const count = 60;
    const rects = Array.from(
      { length: count },
      (_, i) => `<rect id="id${i}"/>`,
    ).join('');
    const uses = Array.from(
      { length: count },
      (_, i) => `<use href="#id${i}"/>`,
    ).join('');
    const names = [
      ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
      'aa',
      'ab',
      'ac',
      'ad',
      'ae',
      'af',
      'ag',
      'ah',
    ];
    const expectedRects = names.map((n) => `<rect id="${n}"/>`).join('');
    const expectedUses = names.map((n) => `<use href="#${n}"/>`).join('');
    expect(run(rects + uses)).toBe(
      `<svg ${NS}>${expectedRects}${expectedUses}</svg>`,
    );
  });
});
