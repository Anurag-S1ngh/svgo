import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} inner
 * @returns {string}
 */
const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/**
 * @param {string} inner
 * @param {any=} params
 * @returns {string}
 */
const run = (inner, params) =>
  optimize(wrap(inner), {
    plugins: [{ name: 'minifyStyles', params }],
  }).data;

const css =
  '<style>.a{fill:red}.unused{fill:blue}#i{stroke:red}#nid{stroke:blue}g{opacity:1}circle{opacity:.5}</style>';
const body = '<g id="i" class="a"/>';

const usedOnly = '.a{fill:red}#i{stroke:red}g{opacity:1}';
const allRules =
  '.a{fill:red}.unused{fill:#00f}#i{stroke:red}#nid{stroke:#00f}g{opacity:1}circle{opacity:.5}';

describe('minifyStyles root exit (pin)', () => {
  it('as-is: default params use collected usage to drop unused rules', () => {
    expect(run(css + body)).toBe(wrap(`<style>${usedOnly}</style>${body}`));
  });

  it('as-is: usage=false disables all usage data', () => {
    expect(run(css + body, { usage: false })).toBe(
      wrap(`<style>${allRules}</style>${body}`),
    );
  });

  it('as-is: usage=true behaves like default usage', () => {
    expect(run(css + body, { usage: true })).toBe(
      wrap(`<style>${usedOnly}</style>${body}`),
    );
  });

  it('as-is: empty usage object enables tags, ids and classes', () => {
    expect(run(css + body, { usage: {} })).toBe(
      wrap(`<style>${usedOnly}</style>${body}`),
    );
  });

  it('as-is: usage.tags=false keeps unused tag rules only', () => {
    expect(run(css + body, { usage: { tags: false } })).toBe(
      wrap(
        `<style>.a{fill:red}#i{stroke:red}g{opacity:1}circle{opacity:.5}</style>${body}`,
      ),
    );
  });

  it('as-is: usage.ids=false keeps unused id rules only', () => {
    expect(run(css + body, { usage: { ids: false } })).toBe(
      wrap(
        `<style>.a{fill:red}#i{stroke:red}#nid{stroke:#00f}g{opacity:1}</style>${body}`,
      ),
    );
  });

  it('as-is: usage.classes=false keeps unused class rules only', () => {
    expect(run(css + body, { usage: { classes: false } })).toBe(
      wrap(
        `<style>.a{fill:red}.unused{fill:#00f}#i{stroke:red}g{opacity:1}</style>${body}`,
      ),
    );
  });

  it('as-is: usage with tags, ids and classes all false keeps every rule', () => {
    expect(
      run(css + body, { usage: { tags: false, ids: false, classes: false } }),
    ).toBe(wrap(`<style>${allRules}</style>${body}`));
  });

  it('as-is: script element deoptimizes usage', () => {
    expect(run(css + body + '<script>1</script>')).toBe(
      wrap(`<style>${allRules}</style>${body}<script>1</script>`),
    );
  });

  it('as-is: usage.force=true applies usage despite script element', () => {
    expect(
      run(css + body + '<script>1</script>', { usage: { force: true } }),
    ).toBe(wrap(`<style>${usedOnly}</style>${body}<script>1</script>`));
  });

  it('as-is: event attribute deoptimizes usage unless forced', () => {
    const g = '<g id="i" class="a" onclick="x()"/>';
    expect(run(css + g)).toBe(wrap(`<style>${allRules}</style>${g}`));
    expect(run(css + g, { usage: { force: true } })).toBe(
      wrap(`<style>${usedOnly}</style>${g}`),
    );
  });

  it('as-is: javascript: href deoptimizes usage', () => {
    const a = '<a href="javascript:x()"><g id="i" class="a"/></a>';
    expect(run(css + a)).toBe(wrap(`<style>${allRules}</style>${a}`));
  });

  it('as-is: usage.force=false keeps deoptimization in effect', () => {
    expect(run(css + '<script>1</script>', { usage: { force: false } })).toBe(
      wrap(`<style>${allRules}</style><script>1</script>`),
    );
  });

  it('as-is: cdata without < or > in source becomes plain text', () => {
    expect(
      run('<style><![CDATA[ .a { fill : red } ]]></style><g class="a"/>'),
    ).toBe(wrap('<style>.a{fill:red}</style><g class="a"/>'));
  });

  it('as-is: > in source css makes the output cdata', () => {
    expect(run('<style>g>circle{fill:red}</style><g><circle/></g>')).toBe(
      wrap('<style><![CDATA[g>circle{fill:red}]]></style><g><circle/></g>'),
    );
  });

  it('as-is: < in source css (even in a removed comment) makes the output cdata', () => {
    expect(
      run('<style><![CDATA[/* < */ .a{fill:red}]]></style><g class="a"/>'),
    ).toBe(wrap('<style><![CDATA[.a{fill:red}]]></style><g class="a"/>'));
  });

  it('as-is: style elements that minify to nothing are detached', () => {
    expect(run('<style>.unused{fill:red}</style><g/>')).toBe(wrap('<g/>'));
    expect(run('<style><![CDATA[.unused{fill:red}]]></style><g/>')).toBe(
      wrap('<g/>'),
    );
    expect(run('<style>/* hi */</style><g/>')).toBe(wrap('<g/>'));
    expect(run('<g><style>g{}</style></g>')).toBe(wrap('<g/>'));
  });

  it('as-is: style with no children is left untouched', () => {
    expect(run('<style></style><g/>')).toBe(wrap('<style/><g/>'));
  });

  it('as-is: style whose first child is a comment is not minified', () => {
    expect(run('<style><!-- x --></style><g/>')).toBe(
      wrap('<style><!--x--></style><g/>'),
    );
  });

  it('as-is: multiple style elements are each minified with shared usage', () => {
    expect(
      run(
        '<style>.a{fill:red}</style><style>.b{fill:blue}</style><g class="a"/>',
      ),
    ).toBe(wrap('<style>.a{fill:red}</style><g class="a"/>'));
  });

  it('as-is: style attributes are minified with csso.minifyBlock', () => {
    expect(run('<g style="fill : red ; stroke:blue;;"/>')).toBe(
      wrap('<g style="fill:red;stroke:#00f"/>'),
    );
    expect(run('<g style=""/>')).toBe(wrap('<g style=""/>'));
  });

  it('as-is: style attributes are minified even when usage=false', () => {
    expect(run('<g style="opacity : 0.50" class="x"/>', { usage: false })).toBe(
      wrap('<g style="opacity:.5" class="x"/>'),
    );
  });

  it('as-is: style element and style attribute are both minified', () => {
    expect(
      run('<style>.a{fill:red}</style><g class="a" style="opacity : 0.50"/>'),
    ).toBe(
      wrap('<style>.a{fill:red}</style><g class="a" style="opacity:.5"/>'),
    );
  });

  it('as-is: class lists with extra whitespace still register usage', () => {
    expect(
      run(
        '<style>.a{fill:red}.b{fill:blue}.c{fill:green}</style><g class="  a   b "/>',
      ),
    ).toBe(
      wrap('<style>.a{fill:red}.b{fill:#00f}</style><g class="  a   b "/>'),
    );
  });

  it('as-is: restructure param is forwarded to csso', () => {
    const style = '<style>.a{fill:red}.b{fill:red}</style><g class="a b"/>';
    expect(run(style)).toBe(
      wrap('<style>.a,.b{fill:red}</style><g class="a b"/>'),
    );
    expect(run(style, { restructure: false })).toBe(
      wrap('<style>.a{fill:red}.b{fill:red}</style><g class="a b"/>'),
    );
  });

  it('as-is: comments param is forwarded to csso', () => {
    const style = '<style>/*! keep */ .a{fill:red}</style><g class="a"/>';
    expect(run(style)).toBe(
      wrap('<style>/*! keep */\n.a{fill:red}</style><g class="a"/>'),
    );
    expect(run(style, { comments: false })).toBe(
      wrap('<style>.a{fill:red}</style><g class="a"/>'),
    );
    expect(
      run(
        '<style>/*! one */ .a{fill:red}/*! two */.b{fill:red}</style><g class="a b"/>',
        { comments: 'first-exclamation' },
      ),
    ).toBe(
      wrap(
        '<style>/*! one */\n.a{fill:red}.b{fill:red}</style><g class="a b"/>',
      ),
    );
  });

  it('as-is: forceMediaMerge param is forwarded to csso', () => {
    const style =
      '<style>@media print{.a{fill:red}}.a{opacity:1}@media print{.b{fill:blue}}</style><g class="a b"/>';
    expect(run(style)).toBe(
      wrap(
        '<style>@media print{.a{fill:red}}.a{opacity:1}@media print{.b{fill:#00f}}</style><g class="a b"/>',
      ),
    );
    expect(run(style, { forceMediaMerge: true })).toBe(
      wrap(
        '<style>.a{opacity:1}@media print{.a{fill:red}.b{fill:#00f}}</style><g class="a b"/>',
      ),
    );
  });

  it('as-is: a document with only an unused style drops it (no usage data) or keeps it (usage=false)', () => {
    expect(run('<style>g{fill:red}</style>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(run('<style>g{fill:red}</style>', { usage: false })).toBe(
      wrap('<style>g{fill:red}</style>'),
    );
  });
});
