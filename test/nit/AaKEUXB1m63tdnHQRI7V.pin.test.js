import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @returns {string}
 */
const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${body}</svg>`;

/**
 * @param {string} input
 * @param {import('../../plugins/cleanupIds.js').CleanupIdsParams=} params
 * @returns {string}
 */
const run = (input, params = {}) =>
  optimize(input, { plugins: [{ name: 'cleanupIds', params }] }).data;

const gradient = svg(
  '<defs><linearGradient id="grad"/></defs><rect id="unused" fill="url(#grad)"/>',
);

describe('cleanupIds root exit pin', () => {
  it('as-is: minifies referenced ids and removes unreferenced ids by default', () => {
    expect(run(gradient)).toBe(
      svg('<defs><linearGradient id="a"/></defs><rect fill="url(#a)"/>'),
    );
  });

  it('as-is: minify:false keeps referenced ids but still removes unused ones', () => {
    expect(run(gradient, { minify: false })).toBe(
      svg('<defs><linearGradient id="grad"/></defs><rect fill="url(#grad)"/>'),
    );
  });

  it('as-is: remove:false keeps unused ids but still minifies used ones', () => {
    expect(run(gradient, { remove: false })).toBe(
      svg(
        '<defs><linearGradient id="a"/></defs><rect id="unused" fill="url(#a)"/>',
      ),
    );
  });

  it('as-is: remove:false and minify:false leaves everything untouched', () => {
    expect(run(gradient, { remove: false, minify: false })).toBe(gradient);
  });

  it('as-is: preserve array protects both minification and removal', () => {
    expect(run(gradient, { preserve: ['grad'] })).toBe(
      svg('<defs><linearGradient id="grad"/></defs><rect fill="url(#grad)"/>'),
    );
    expect(run(gradient, { preserve: ['unused'] })).toBe(
      svg(
        '<defs><linearGradient id="a"/></defs><rect id="unused" fill="url(#a)"/>',
      ),
    );
  });

  it('as-is: preserve accepts a single string', () => {
    expect(run(gradient, /** @type {any} */ ({ preserve: 'unused' }))).toBe(
      svg(
        '<defs><linearGradient id="a"/></defs><rect id="unused" fill="url(#a)"/>',
      ),
    );
  });

  it('as-is: preservePrefixes array protects ids by prefix', () => {
    expect(run(gradient, { preservePrefixes: ['gr', 'un'] })).toBe(gradient);
    expect(
      run(svg('<rect id="keep1"/><rect id="keep2"/><rect id="drop"/>'), {
        preservePrefixes: ['keep'],
      }),
    ).toBe(svg('<rect id="keep1"/><rect id="keep2"/><rect/>'));
  });

  it('as-is: preservePrefixes accepts a single string', () => {
    expect(run(gradient, /** @type {any} */ ({ preservePrefixes: 'un' }))).toBe(
      svg(
        '<defs><linearGradient id="a"/></defs><rect id="unused" fill="url(#a)"/>',
      ),
    );
  });

  it('as-is: generated ids that are preserved by exact name or prefix are skipped', () => {
    const input = svg(
      '<rect id="q"/><use xlink:href="#q"/><rect id="r"/><use xlink:href="#r"/><rect id="s"/><use xlink:href="#s"/>',
    );
    expect(run(input, { preserve: ['a', 'b'] })).toBe(
      svg(
        '<rect id="c"/><use xlink:href="#c"/><rect id="d"/><use xlink:href="#d"/><rect id="e"/><use xlink:href="#e"/>',
      ),
    );
    expect(
      run(
        svg(
          '<rect id="q"/><use xlink:href="#q"/><rect id="r"/><use xlink:href="#r"/>',
        ),
        { preservePrefixes: ['a'] },
      ),
    ).toBe(
      svg(
        '<rect id="b"/><use xlink:href="#b"/><rect id="c"/><use xlink:href="#c"/>',
      ),
    );
  });

  it('as-is: does nothing when a non-empty style element is present', () => {
    const input = svg(
      '<style>a{}</style><defs><linearGradient id="grad"/></defs><rect id="unused" fill="url(#grad)"/>',
    );
    expect(run(input)).toBe(input);
  });

  it('as-is: empty style element does not deoptimize', () => {
    expect(
      run(
        svg(
          '<style></style><defs><linearGradient id="grad"/></defs><rect id="unused" fill="url(#grad)"/>',
        ),
      ),
    ).toBe(
      svg(
        '<style/><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/>',
      ),
    );
  });

  it('as-is: scripts deoptimize unless force is set', () => {
    const script = svg(
      '<script>x</script><rect id="q"/><use xlink:href="#q"/>',
    );
    expect(run(script)).toBe(script);
    const handler = svg('<rect id="q" onclick="x()"/><use xlink:href="#q"/>');
    expect(run(handler)).toBe(handler);
    expect(run(script, { force: true })).toBe(
      svg('<script>x</script><rect id="a"/><use xlink:href="#a"/>'),
    );
  });

  it('as-is: force optimizes even with a non-empty style', () => {
    expect(
      run(
        svg(
          '<style>a{}</style><defs><linearGradient id="grad"/></defs><rect id="unused" fill="url(#grad)"/>',
        ),
        { force: true },
      ),
    ).toBe(
      svg(
        '<style>a{}</style><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/>',
      ),
    );
  });

  it('as-is: svg containing only defs is skipped unless forced', () => {
    const input = svg('<defs><linearGradient id="grad"/></defs>');
    expect(run(input)).toBe(input);
    expect(run(input, { force: true })).toBe(
      svg('<defs><linearGradient/></defs>'),
    );
    expect(run(svg('<defs><linearGradient id="grad"/></defs><g/>'))).toBe(
      svg('<defs><linearGradient/></defs><g/>'),
    );
  });

  it('as-is: references to missing ids are left untouched', () => {
    expect(run(svg('<rect id="a" fill="url(#zzz)"/>'))).toBe(
      svg('<rect fill="url(#zzz)"/>'),
    );
  });

  it('as-is: duplicate ids lose the later attribute', () => {
    expect(run(svg('<rect id="x"/><rect id="x"/><use xlink:href="#x"/>'))).toBe(
      svg('<rect id="a"/><rect/><use xlink:href="#a"/>'),
    );
  });

  it('as-is: generated ids skip names that are referenced but have no node', () => {
    expect(
      run(svg('<rect id="z"/><use xlink:href="#z"/><use xlink:href="#a"/>')),
    ).toBe(svg('<rect id="b"/><use xlink:href="#b"/><use xlink:href="#a"/>'));
  });

  it('as-is: generated ids can collide with not yet processed ids', () => {
    expect(
      run(
        svg(
          '<rect id="b"/><use xlink:href="#b"/><rect id="a"/><use xlink:href="#a"/><use xlink:href="#zz"/>',
        ),
      ),
    ).toBe(
      svg(
        '<rect id="a"/><use xlink:href="#a"/><rect id="c"/><use xlink:href="#c"/><use xlink:href="#zz"/>',
      ),
    );
    expect(
      run(
        svg(
          '<rect id="a"/><use xlink:href="#b"/><rect id="b"/><use xlink:href="#a"/><use xlink:href="#c"/><rect id="c"/>',
        ),
      ),
    ).toBe(
      svg(
        '<rect id="c"/><use xlink:href="#a"/><rect id="a"/><use xlink:href="#c"/><use xlink:href="#d"/><rect id="d"/>',
      ),
    );
  });

  it('as-is: ids referenced by later references are renamed in processing order', () => {
    expect(
      run(
        svg(
          '<rect id="a"/><use xlink:href="#a"/><a id="c"/><a id="d"/><use xlink:href="#c"/><use xlink:href="#d"/>',
        ),
      ),
    ).toBe(
      svg(
        '<rect id="a"/><use xlink:href="#a"/><a id="b"/><a id="d"/><use xlink:href="#b"/><use xlink:href="#d"/>',
      ),
    );
  });

  it('as-is: encoded and raw ids are both rewritten in references', () => {
    const expected = svg('<rect id="a"/><use xlink:href="#a"/>');
    expect(run(svg('<rect id="my id"/><use xlink:href="#my%20id"/>'))).toBe(
      expected,
    );
    expect(run(svg('<rect id="my id"/><use xlink:href="#my id"/>'))).toBe(
      expected,
    );
  });

  it('as-is: begin attribute references are rewritten only for the first match', () => {
    expect(
      run(
        svg(
          '<rect id="anim"/><animate begin="anim.end" href="#anim"/><rect id="x" fill="url(#anim)"/>',
        ),
      ),
    ).toBe(
      svg(
        '<rect id="a"/><animate begin="a.end" href="#a"/><rect fill="url(#a)"/>',
      ),
    );
    expect(
      run(svg('<rect id="anim"/><animate begin="anim.click; anim.end"/>')),
    ).toBe(svg('<rect id="a"/><animate begin="a.click; anim.end"/>'));
  });

  it('as-is: id generation rolls over from single to double characters', () => {
    const letters =
      'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const expectedIds = [
      ...letters,
      ...'abcdefgh'.split('').map((c) => 'a' + c),
    ];
    let body = '';
    for (let i = 0; i < expectedIds.length; i++) {
      body += `<path id="p${i}"/>`;
    }
    for (let i = 0; i < expectedIds.length; i++) {
      body += `<use xlink:href="#p${i}"/>`;
    }
    const output = run(svg(body));
    let expectedBody = '';
    for (const id of expectedIds) {
      expectedBody += `<path id="${id}"/>`;
    }
    for (const id of expectedIds) {
      expectedBody += `<use xlink:href="#${id}"/>`;
    }
    expect(output).toBe(svg(expectedBody));
  });
});
