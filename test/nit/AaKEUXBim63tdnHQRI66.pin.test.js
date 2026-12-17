import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} body
 * @param {Record<string, any>=} params
 * @param {string=} path
 * @returns {string}
 */
const run = (body, params = {}, path) =>
  optimize(`<svg ${NS}>${body}</svg>`, {
    path,
    plugins: [{ name: 'prefixIds', params }],
  }).data;

/**
 * @param {string} body
 * @returns {string}
 */
const out = (body) => `<svg ${NS}>${body}</svg>`;

describe('prefixIds element enter (pinned)', () => {
  it('as-is: prefixes id and class attributes with a string prefix', () => {
    expect(run('<g id="a" class="b c"/>', { prefix: 'p' })).toBe(
      out('<g id="p__a" class="p__b p__c"/>'),
    );
  });

  it('as-is: leaves already prefixed ids and classes untouched', () => {
    expect(run('<g id="p__a" class="p__b c"/>', { prefix: 'p' })).toBe(
      out('<g id="p__a" class="p__b p__c"/>'),
    );
  });

  it('as-is: honours a custom delimiter', () => {
    expect(run('<g id="a" class="b"/>', { prefix: 'p', delim: '-' })).toBe(
      out('<g id="p-a" class="p-b"/>'),
    );
  });

  it('as-is: prefix false adds nothing', () => {
    expect(run('<g id="a" class="b"/>', { prefix: false })).toBe(
      out('<g id="a" class="b"/>'),
    );
  });

  it('as-is: prefixIds false keeps ids but prefixes classes', () => {
    expect(
      run('<style>#a .b{}</style><g id="a" class="b"/>', {
        prefix: 'p',
        prefixIds: false,
      }),
    ).toBe(out('<style>#a .p__b{}</style><g id="a" class="p__b"/>'));
  });

  it('as-is: prefixClassNames false keeps classes but prefixes ids', () => {
    expect(
      run('<style>#a .b{}</style><g id="a" class="b"/>', {
        prefix: 'p',
        prefixClassNames: false,
      }),
    ).toBe(out('<style>#p__a .b{}</style><g id="p__a" class="b"/>'));
  });

  it('as-is: both flags false still prefixes url() references in styles', () => {
    expect(
      run('<style>#a .b{fill:url(#g)}</style><g id="a" class="b"/>', {
        prefix: 'p',
        prefixIds: false,
        prefixClassNames: false,
      }),
    ).toBe(out('<style>#a .b{fill:url(#p__g)}</style><g id="a" class="b"/>'));
  });

  it('as-is: empty id and class attributes are left alone', () => {
    expect(run('<g id="" class=""/>', { prefix: 'p' })).toBe(
      out('<g id="" class=""/>'),
    );
  });

  it('as-is: collapses whitespace between class names', () => {
    expect(run('<g class="a  b"/>', { prefix: 'p' })).toBe(
      out('<g class="p__a p__b"/>'),
    );
  });

  it('as-is: rewrites selectors and url() values inside <style>', () => {
    expect(
      run(
        '<style>#a .b{fill:url(#g)} .c{fill:url(\'#h\')} .d{background:url(foo.png)} .e{background:url()}</style><g id="a" class="b c"/>',
        { prefix: 'p' },
      ),
    ).toBe(
      out(
        '<style>#p__a .p__b{fill:url(#p__g)}.p__c{fill:url(#p__h)}.p__d{background:url(foo.png)}.p__e{background:url()}</style><g id="p__a" class="p__b p__c"/>',
      ),
    );
  });

  it('as-is: rewrites CDATA style content', () => {
    expect(
      run('<style><![CDATA[.a{fill:url(#x)}]]></style>', { prefix: 'p' }),
    ).toBe(out('<style><![CDATA[.p__a{fill:url(#p__x)}]]></style>'));
  });

  it('as-is: empty and whitespace-only <style> elements are handled', () => {
    expect(run('<style/><g id="a"/>', { prefix: 'p' })).toBe(
      out('<style/><g id="p__a"/>'),
    );
    expect(run('<style> </style><g id="a"/>', { prefix: 'p' })).toBe(
      out('<style/><g id="p__a"/>'),
    );
  });

  it('as-is: prefixes href and xlink:href references only when they start with #', () => {
    const xlink = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
    const wrap = (/** @type {string} */ body) =>
      `<svg ${NS} ${xlink}>${body}</svg>`;
    const result = optimize(
      wrap(
        '<use href="#a"/><use xlink:href="#b"/><use href="x.svg"/><use href=""/>',
      ),
      { plugins: [{ name: 'prefixIds', params: { prefix: 'p' } }] },
    ).data;
    expect(result).toBe(
      wrap(
        '<use href="#p__a"/><use xlink:href="#p__b"/><use href="x.svg"/><use href=""/>',
      ),
    );
  });

  it('as-is: prefixes url() references in reference attributes', () => {
    expect(
      run(
        '<rect fill="url(#a)" stroke="url(\'#b\') red" filter="url(x)" clip-path=\'url("#c")\' mask="url(#d) url(#e)"/>',
        { prefix: 'p' },
      ),
    ).toBe(
      out(
        '<rect fill="url(#p__a)" stroke="url(#p__b) red" filter="url(x)" clip-path="url(#p__c)" mask="url(#p__d) url(#p__e)"/>',
      ),
    );
  });

  it('as-is: prefixes url() inside the style attribute', () => {
    expect(
      run('<rect style="fill:url(#a);stroke:url(#b)"/>', { prefix: 'p' }),
    ).toBe(out('<rect style="fill:url(#p__a);stroke:url(#p__b)"/>'));
  });

  it('as-is: prefixes begin/end timing references', () => {
    expect(
      run(
        '<animate begin="a.end; b.start; 3s" end="c.end"/><animate begin="a.end;b.start"/><animate begin=""/>',
        { prefix: 'p' },
      ),
    ).toBe(
      out(
        '<animate begin="p__a.end; p__b.start; 3s" end="p__c.end"/><animate begin="p__a.end;b"/><animate begin=""/>',
      ),
    );
  });

  it('as-is: function prefix is called per node and cached per id', () => {
    /** @type {string[]} */
    const calls = [];
    const result = run('<g id="a" class="b"/><use href="#a"/>', {
      prefix: (/** @type {any} */ node) => {
        calls.push(node.name);
        return node.name;
      },
    });
    expect(result).toBe(out('<g id="g__a" class="g__b"/><use href="#g__a"/>'));
    expect(calls).toEqual(['g', 'g']);
  });

  it('as-is: derives prefix from the file path when none is given', () => {
    expect(run('<g id="a" class="b"/>', {}, 'my dir/file.name.svg')).toBe(
      out('<g id="file_name_svg__a" class="file_name_svg__b"/>'),
    );
    expect(run('<g id="a"/>', {}, 'C:\\x\\my file.svg')).toBe(
      out('<g id="my_file_svg__a"/>'),
    );
  });

  it('as-is: falls back to "prefix" without path, with empty path or with a trailing slash path', () => {
    expect(run('<g id="a" class="b"/>')).toBe(
      out('<g id="prefix__a" class="prefix__b"/>'),
    );
    expect(run('<g id="a"/>', {}, '')).toBe(out('<g id="prefix__a"/>'));
    expect(run('<g id="a"/>', {}, 'a/b/')).toBe(out('<g id="__a"/>'));
  });

  it('as-is: elements without attributes pass through unchanged', () => {
    expect(run('<g/><rect width="1"/>', { prefix: 'p' })).toBe(
      out('<g/><rect width="1"/>'),
    );
  });
});
