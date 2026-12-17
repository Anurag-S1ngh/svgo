import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} svg
 * @param {Record<string, unknown>=} params
 * @param {{ path?: string }=} extra
 * @returns {string}
 */
const run = (svg, params = {}, extra = {}) =>
  optimize(svg, {
    plugins: [{ name: 'prefixIds', params }],
    ...extra,
  }).data;

describe('prefixIds element enter (pin)', () => {
  it('as-is: prefixes id/class selectors and url() in <style>', () => {
    expect(run('<svg><style>.a #b{fill:url(#c)}</style></svg>')).toBe(
      '<svg><style>.prefix__a #prefix__b{fill:url(#prefix__c)}</style></svg>',
    );
  });

  it('as-is: skips an empty <style/> element and continues to later nodes', () => {
    expect(run('<svg><style/><rect id="x"/></svg>')).toBe(
      '<svg><style/><rect id="prefix__x"/></svg>',
    );
  });

  it('as-is: handles CDATA and unquotes quoted url() references', () => {
    expect(
      run(`<svg><style><![CDATA[.a{fill:url('#c')}]]></style></svg>`),
    ).toBe(
      '<svg><style><![CDATA[.prefix__a{fill:url(#prefix__c)}]]></style></svg>',
    );
    expect(run('<svg><style>.a{fill:url("#c")}</style></svg>')).toBe(
      '<svg><style>.prefix__a{fill:url(#prefix__c)}</style></svg>',
    );
  });

  it('as-is: leaves non-hash and empty url() values untouched in <style>', () => {
    expect(run('<svg><style>.a{background:url(foo.png)}</style></svg>')).toBe(
      '<svg><style>.prefix__a{background:url(foo.png)}</style></svg>',
    );
    expect(run('<svg><style>.a{background:url()}</style></svg>')).toBe(
      '<svg><style>.prefix__a{background:url()}</style></svg>',
    );
  });

  it('as-is: respects prefixIds=false and prefixClassNames=false in <style>', () => {
    const svg = '<svg><style>.a #b{fill:url(#c)}</style></svg>';
    expect(run(svg, { prefixIds: false })).toBe(
      '<svg><style>.prefix__a #b{fill:url(#prefix__c)}</style></svg>',
    );
    expect(run(svg, { prefixClassNames: false })).toBe(
      '<svg><style>.a #prefix__b{fill:url(#prefix__c)}</style></svg>',
    );
  });

  it('as-is: ignores non-text children of <style>', () => {
    expect(run('<svg><style><b/></style></svg>')).toBe(
      '<svg><style><b/></style></svg>',
    );
  });

  it('as-is: tolerates unparsable-looking css in <style>', () => {
    expect(run('<svg><style>@media {{{ .a{</style></svg>')).toBe(
      '<svg><style>@media{{{ .a{}}</style></svg>',
    );
  });

  it('as-is: <style> element attributes are also prefixed after the style body', () => {
    expect(run('<svg><style id="s" class="k">.a{}</style></svg>')).toBe(
      '<svg><style id="prefix__s" class="prefix__k">.prefix__a{}</style></svg>',
    );
  });

  it('as-is: prefixes id and class attributes, collapsing class whitespace', () => {
    expect(run('<svg id="a" class="b  c d"/>')).toBe(
      '<svg id="prefix__a" class="prefix__b prefix__c prefix__d"/>',
    );
  });

  it('as-is: leaves empty id/class attributes alone', () => {
    expect(run('<svg><g id="" class=""/></svg>')).toBe(
      '<svg><g id="" class=""/></svg>',
    );
  });

  it('as-is: respects prefixIds/prefixClassNames flags for attributes', () => {
    expect(run('<svg id="a" class="b c"/>', { prefixIds: false })).toBe(
      '<svg id="a" class="prefix__b prefix__c"/>',
    );
    expect(run('<svg id="a" class="b c"/>', { prefixClassNames: false })).toBe(
      '<svg id="prefix__a" class="b c"/>',
    );
  });

  it('as-is: does not double-prefix already prefixed values', () => {
    expect(run('<svg id="prefix__a" class="prefix__b c"/>')).toBe(
      '<svg id="prefix__a" class="prefix__b prefix__c"/>',
    );
  });

  it('as-is: prefixes href and xlink:href only when starting with #', () => {
    const svg =
      '<svg><use href="#a"/><use xlink:href="#b" xmlns:xlink="http://www.w3.org/1999/xlink"/><use href="x.svg#a"/><use href=""/></svg>';
    expect(run(svg)).toBe(
      '<svg><use href="#prefix__a"/><use xlink:href="#prefix__b" xmlns:xlink="http://www.w3.org/1999/xlink"/><use href="x.svg#a"/><use href=""/></svg>',
    );
  });

  it('as-is: prefixes url() references in referencing attributes', () => {
    const svg = `<svg><rect fill="url(#a)" stroke="url('#b')" filter='url("#c")' clip-path="url(x.svg)" mask="URL(#d) url(#e)" marker-end="" style="fill:url(#f)"/></svg>`;
    expect(run(svg)).toBe(
      '<svg><rect fill="url(#prefix__a)" stroke="url(#prefix__b)" filter="url(#prefix__c)" clip-path="url(x.svg)" mask="url(#prefix__d) url(#prefix__e)" marker-end="" style="fill:url(#prefix__f)"/></svg>',
    );
  });

  it('as-is: prefixes begin/end timing references', () => {
    expect(
      run(
        '<svg><animate begin="a.end; b.start; 3s" end="c.end;  d.start"/><animate begin="" end="x"/></svg>',
      ),
    ).toBe(
      '<svg><animate begin="prefix__a.end; prefix__b.start; 3s" end="prefix__c.end; prefix__d.start"/><animate begin="" end="x"/></svg>',
    );
  });

  it('as-is: begin/end without whitespace after ; is treated as a single value', () => {
    expect(
      run('<svg><animate begin="a.end;b.end" end="1s; z.start"/></svg>'),
    ).toBe(
      '<svg><animate begin="prefix__a.end;b" end="1s; prefix__z.start"/></svg>',
    );
  });

  it('as-is: string prefix with custom delim applies to all kinds', () => {
    expect(
      run('<svg id="a"><style>.k{fill:url(#a)}</style></svg>', {
        prefix: 'pre',
        delim: '-',
      }),
    ).toBe('<svg id="pre-a"><style>.pre-k{fill:url(#pre-a)}</style></svg>');
    expect(run('<svg id="a"/>', { delim: '' })).toBe('<svg id="prefixa"/>');
  });

  it('as-is: prefix false, true and empty string', () => {
    expect(run('<svg id="a" class="b"/>', { prefix: false })).toBe(
      '<svg id="a" class="b"/>',
    );
    expect(run('<svg id="a"/>', { prefix: true })).toBe(
      '<svg id="prefix__a"/>',
    );
    expect(run('<svg id="a"/>', { prefix: '' })).toBe('<svg id="__a"/>');
  });

  it('as-is: prefix function is called per node and memoised per body', () => {
    expect(
      run('<svg id="a" class="b"><use href="#a"/><g id="a"/></svg>', {
        prefix: (/** @type {{ name: string }} */ n) => n.name + 'X',
      }),
    ).toBe(
      '<svg id="svgX__a" class="svgX__b"><use href="#svgX__a"/><g id="svgX__a"/></svg>',
    );
    expect(
      run('<svg><g id="a"/><use href="#a"/><circle class="a"/></svg>', {
        prefix: (/** @type {{ name: string }} */ n) => n.name,
      }),
    ).toBe(
      '<svg><g id="g__a"/><use href="#g__a"/><circle class="g__a"/></svg>',
    );
  });

  it('as-is: derives prefix from path basename when prefix is undefined', () => {
    expect(run('<svg id="a"/>', {}, { path: 'dir\\my file.v2.svg' })).toBe(
      '<svg id="my_file_v2_svg__a"/>',
    );
    expect(run('<svg id="a"/>', {}, { path: '' })).toBe(
      '<svg id="prefix__a"/>',
    );
    expect(run('<svg id="a"/>', {}, { path: 'dir/' })).toBe('<svg id="__a"/>');
  });

  it('as-is: explicit prefix wins over path', () => {
    expect(run('<svg id="a"/>', { prefix: 'p' }, { path: 'x.svg' })).toBe(
      '<svg id="p__a"/>',
    );
    expect(run('<svg id="a"/>', { prefix: false }, { path: 'x.svg' })).toBe(
      '<svg id="a"/>',
    );
  });
});
