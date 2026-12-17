import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} inner
 * @returns {string}
 */
const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/**
 * @param {string} svg
 * @param {import('../../plugins/minifyStyles.js').MinifyStylesParams=} params
 * @returns {string}
 */
const run = (svg, params) =>
  optimize(svg, { plugins: [{ name: 'minifyStyles', params }] }).data;

const css =
  '.a{fill:red;padding-top:1em;padding-right:1em;padding-bottom:1em;padding-left:1em}' +
  '.unused{fill:blue}#gone{fill:green}circle{fill:pink}rect{stroke:blue}';
const doc = wrap(`<style>${css}</style><rect class="a"/>`);

const pruned = wrap(
  '<style>.a{fill:red;padding:1em}rect{stroke:#00f}</style><rect class="a"/>',
);
const unpruned = wrap(
  '<style>.a{fill:red;padding:1em}.unused{fill:#00f}#gone{fill:green}circle{fill:pink}rect{stroke:#00f}</style><rect class="a"/>',
);

describe('minifyStyles root exit (as-is pins)', () => {
  it('as-is: default params prune unused selectors using collected usage', () => {
    expect(run(doc)).toBe(pruned);
  });

  it('as-is: usage false disables usage pruning', () => {
    expect(run(doc, { usage: false })).toBe(unpruned);
  });

  it('as-is: usage true enables tags, ids and classes', () => {
    expect(run(doc, { usage: true })).toBe(pruned);
  });

  it('as-is: empty usage object defaults all flags to true', () => {
    expect(run(doc, { usage: {} })).toBe(pruned);
  });

  it('as-is: usage.tags false keeps unused tag selectors', () => {
    expect(run(doc, { usage: { tags: false } })).toBe(
      wrap(
        '<style>.a{fill:red;padding:1em}circle{fill:pink}rect{stroke:#00f}</style><rect class="a"/>',
      ),
    );
  });

  it('as-is: usage.ids false keeps unused id selectors', () => {
    const svg = wrap(
      `<style>${css}#x{fill:red}</style><rect class="a" id="x"/>`,
    );
    expect(run(svg, { usage: { ids: false } })).toBe(
      wrap(
        '<style>.a{padding:1em}#gone{fill:green}rect{stroke:#00f}#x,.a{fill:red}</style><rect class="a" id="x"/>',
      ),
    );
  });

  it('as-is: usage.classes false keeps unused class selectors', () => {
    expect(run(doc, { usage: { classes: false } })).toBe(
      wrap(
        '<style>.a{fill:red;padding:1em}.unused{fill:#00f}rect{stroke:#00f}</style><rect class="a"/>',
      ),
    );
  });

  it('as-is: all usage flags false behaves like no usage data', () => {
    expect(
      run(doc, { usage: { tags: false, ids: false, classes: false } }),
    ).toBe(unpruned);
  });

  it('as-is: script element deoptimizes usage pruning', () => {
    expect(
      run(wrap(`<style>${css}</style><rect class="a"/><script>1</script>`)),
    ).toBe(
      wrap(
        '<style>.a{fill:red;padding:1em}.unused{fill:#00f}#gone{fill:green}circle{fill:pink}rect{stroke:#00f}</style><rect class="a"/><script>1</script>',
      ),
    );
  });

  it('as-is: usage.force overrides deoptimization from scripts', () => {
    expect(
      run(wrap(`<style>${css}</style><rect class="a"/><script>1</script>`), {
        usage: { force: true },
      }),
    ).toBe(
      wrap(
        '<style>.a{fill:red;padding:1em}rect{stroke:#00f}</style><rect class="a"/><script>1</script>',
      ),
    );
  });

  it('as-is: event attribute deoptimizes, force true overrides, force false does not', () => {
    const svg = wrap(`<style>${css}</style><rect class="a" onclick="x()"/>`);
    const withHandler = (/** @type {string} */ body) =>
      wrap(`<style>${body}</style><rect class="a" onclick="x()"/>`);
    expect(run(svg)).toBe(
      withHandler(
        '.a{fill:red;padding:1em}.unused{fill:#00f}#gone{fill:green}circle{fill:pink}rect{stroke:#00f}',
      ),
    );
    expect(run(svg, { usage: { force: true } })).toBe(
      withHandler('.a{fill:red;padding:1em}rect{stroke:#00f}'),
    );
    expect(run(svg, { usage: { force: false } })).toBe(
      withHandler(
        '.a{fill:red;padding:1em}.unused{fill:#00f}#gone{fill:green}circle{fill:pink}rect{stroke:#00f}',
      ),
    );
  });

  it('as-is: javascript href deoptimizes but a plain href does not', () => {
    expect(
      run(
        wrap(
          '<style>.a{fill:red}.u{fill:blue}</style><a href="javascript:alert(1)"><rect class="a"/></a>',
        ),
      ),
    ).toBe(
      wrap(
        '<style>.a{fill:red}.u{fill:#00f}</style><a href="javascript:alert(1)"><rect class="a"/></a>',
      ),
    );
    expect(
      run(
        wrap(
          '<style>.a{fill:red}.u{fill:blue}</style><a href="#x"><rect class="a"/></a>',
        ),
      ),
    ).toBe(
      wrap('<style>.a{fill:red}</style><a href="#x"><rect class="a"/></a>'),
    );
  });

  it('as-is: multiple class tokens and extra whitespace are collected', () => {
    expect(
      run(
        wrap(
          '<style>.a{fill:red}.b{fill:blue}.c{fill:green}</style><rect class="  a   b "/>',
        ),
      ),
    ).toBe(
      wrap('<style>.a{fill:red}.b{fill:#00f}</style><rect class="  a   b "/>'),
    );
  });

  it('as-is: ids and tags in the document keep matching selectors', () => {
    expect(
      run(wrap('<style>#x{fill:red}#y{fill:blue}</style><rect id="x"/>')),
    ).toBe(wrap('<style>#x{fill:red}</style><rect id="x"/>'));
    expect(
      run(wrap('<style>rect{fill:red}circle{fill:blue}</style><rect/>')),
    ).toBe(wrap('<style>rect{fill:red}</style><rect/>'));
  });

  it('as-is: style element that minifies to nothing is detached', () => {
    expect(run(wrap('<style>.unused{fill:red}</style><rect/>'))).toBe(
      wrap('<rect/>'),
    );
  });

  it('as-is: only the empty style is detached among multiple style elements', () => {
    expect(
      run(
        wrap(
          '<style>.a{fill:red}</style><style>.zzz{fill:blue}</style><rect class="a"/>',
        ),
      ),
    ).toBe(wrap('<style>.a{fill:red}</style><rect class="a"/>'));
  });

  it('as-is: cdata without angle brackets is converted to text', () => {
    expect(
      run(
        wrap(
          '<style><![CDATA[.a{fill:red;fill:red}]]></style><rect class="a"/>',
        ),
      ),
    ).toBe(wrap('<style>.a{fill:red}</style><rect class="a"/>'));
  });

  it('as-is: text containing an escaped angle bracket becomes cdata', () => {
    expect(run(wrap('<style>g&gt;rect{fill:red}</style><g><rect/></g>'))).toBe(
      wrap('<style><![CDATA[g>rect{fill:red}]]></style><g><rect/></g>'),
    );
  });

  it('as-is: cdata with a combinator that matches nothing is detached', () => {
    expect(
      run(
        wrap(
          '<style><![CDATA[a > b{fill:red;padding-top:1em;padding-bottom:1em}]]></style>',
        ),
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: style element with comment as first child is left untouched', () => {
    expect(
      run(wrap('<style><!-- c --> .a{fill:red;fill:red}</style><rect/>')),
    ).toBe(wrap('<style><!--c-->.a{fill:red;fill:red}</style><rect/>'));
  });

  it('as-is: whitespace-only or childless style elements are kept empty', () => {
    expect(run(wrap('<style>   </style><rect/>'))).toBe(
      wrap('<style/><rect/>'),
    );
    expect(run(wrap('<style/><rect/>'))).toBe(wrap('<style/><rect/>'));
  });

  it('as-is: style attributes are minified without usage data', () => {
    expect(
      run(
        wrap(
          '<rect style="fill:red;margin-top:1em;margin-right:1em;margin-bottom:1em;margin-left:1em"/>',
        ),
      ),
    ).toBe(wrap('<rect style="fill:red;margin:1em"/>'));
    expect(run(wrap('<rect style=""/>'))).toBe(wrap('<rect style=""/>'));
    expect(
      run(
        wrap(
          '<style>.a{fill:red}</style><rect class="a" style="fill:red;fill:red"/>',
        ),
        { usage: false },
      ),
    ).toBe(
      wrap('<style>.a{fill:red}</style><rect class="a" style="fill:red"/>'),
    );
  });

  it('as-is: style attribute on a style element is minified even when it has no content', () => {
    expect(run(wrap('<style style="fill:red ; fill:red"/>'))).toBe(
      wrap('<style style="fill:red"/>'),
    );
  });

  it('as-is: comments param controls retained exclamation comments', () => {
    const svg = wrap(
      '<style>/*! keep1 */.a{fill:red}/*! keep2 */.b{fill:blue}/* drop */</style><rect class="a b"/>',
    );
    expect(run(svg)).toBe(
      wrap(
        '<style>/*! keep1 */\n.a{fill:red}\n/*! keep2 */\n.b{fill:#00f}</style><rect class="a b"/>',
      ),
    );
    expect(run(svg, { comments: false })).toBe(
      wrap('<style>.a{fill:red}.b{fill:#00f}</style><rect class="a b"/>'),
    );
    expect(run(svg, { comments: 'first-exclamation' })).toBe(
      wrap(
        '<style>/*! keep1 */\n.a{fill:red}.b{fill:#00f}</style><rect class="a b"/>',
      ),
    );
  });

  it('as-is: restructure param is forwarded to csso', () => {
    const svg = wrap(
      '<style>.a{fill:red}.b{fill:red}</style><rect class="a b"/>',
    );
    expect(run(svg)).toBe(
      wrap('<style>.a,.b{fill:red}</style><rect class="a b"/>'),
    );
    expect(run(svg, { restructure: false })).toBe(
      wrap('<style>.a{fill:red}.b{fill:red}</style><rect class="a b"/>'),
    );
  });

  it('as-is: forceMediaMerge param is forwarded to csso', () => {
    const svg = wrap(
      '<style>@media screen{.a{fill:red}}.b{fill:blue}@media screen{.c{fill:green}}</style><rect class="a b c"/>',
    );
    expect(run(svg, { forceMediaMerge: true })).toBe(
      wrap(
        '<style>.b{fill:#00f}@media screen{.a{fill:red}.c{fill:green}}</style><rect class="a b c"/>',
      ),
    );
    expect(run(svg)).toBe(
      wrap(
        '<style>@media screen{.a{fill:red}}.b{fill:#00f}@media screen{.c{fill:green}}</style><rect class="a b c"/>',
      ),
    );
  });
});
