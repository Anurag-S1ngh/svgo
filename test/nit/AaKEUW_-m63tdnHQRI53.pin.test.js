import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const head = '<svg xmlns="http://www.w3.org/2000/svg">';
const tail = '</svg>';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (body, params = {}) =>
  optimize(head + body + tail, {
    plugins: [{ name: 'inlineStyles', params }],
  }).data;

/**
 * @param {string} body
 * @returns {string}
 */
const wrap = (body) => head + body + tail;

describe('inlineStyles root exit (pinned)', () => {
  it('as-is: returns early and keeps markup when there is no style element', () => {
    expect(run('<rect class="a"/>')).toBe(wrap('<rect class="a"/>'));
  });

  it('as-is: inlines a single match, drops the selector, class and empty style', () => {
    expect(run('<style>.a{fill:red}</style><rect class="a" width="1"/>')).toBe(
      wrap('<rect width="1" style="fill:red"/>'),
    );
  });

  it('as-is: skips selectors matching more than once by default', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a"/><rect class="a"/>'),
    ).toBe(
      wrap('<style>.a{fill:red}</style><rect class="a"/><rect class="a"/>'),
    );
  });

  it('as-is: inlines into every match when onlyMatchedOnce is false', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a"/><rect class="a"/>', {
        onlyMatchedOnce: false,
      }),
    ).toBe(wrap('<rect style="fill:red"/><rect style="fill:red"/>'));
  });

  it('as-is: leaves selectors that match nothing untouched', () => {
    expect(run('<style>.zzz{fill:red}</style><rect class="a"/>')).toBe(
      wrap('<style>.zzz{fill:red}</style><rect class="a"/>'),
    );
  });

  it('as-is: continues past selectors that throw while matching', () => {
    expect(
      run('<style>.a:hover{fill:red}.a{stroke:red}</style><rect class="a"/>'),
    ).toBe(wrap('<style>.a:hover{fill:red}</style><rect style="stroke:red"/>'));
  });

  it('as-is: important rule declaration overrides a non-important inline one', () => {
    expect(
      run(
        '<style>.a{fill:red!important}</style><rect class="a" style="fill:blue"/>',
      ),
    ).toBe(wrap('<rect style="fill:red!important"/>'));
  });

  it('as-is: important inline declaration beats important rule declaration', () => {
    expect(
      run(
        '<style>.a{fill:red!important}</style><rect class="a" style="fill:blue!important"/>',
      ),
    ).toBe(wrap('<rect style="fill:blue!important"/>'));
  });

  it('as-is: existing non-important inline declaration wins over rule declaration', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a" style="fill:blue"/>'),
    ).toBe(wrap('<rect style="fill:blue"/>'));
  });

  it('as-is: new rule declarations are inserted before existing inline ones', () => {
    expect(
      run(
        '<style>.a{fill:red;stroke:blue;opacity:.5}</style><rect class="a" style="stroke:green;x:y"/>',
      ),
    ).toBe(wrap('<rect style="fill:red;opacity:.5;stroke:green;x:y"/>'));
  });

  it('as-is: inline property names are matched case-insensitively', () => {
    expect(
      run('<style>.a{FILL:red}</style><rect class="a" style="fill:blue"/>'),
    ).toBe(wrap('<rect style="FILL:red;fill:blue"/>'));
  });

  it('as-is: removes a presentation attribute overridden by an inlined declaration', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a" fill="blue"/>'),
    ).toBe(wrap('<rect style="fill:red"/>'));
  });

  it('as-is: keeps the presentation attribute when an attribute selector uses it', () => {
    expect(
      run(
        '<style>.a{fill:red}[fill]{stroke:green}</style><rect class="a" fill="blue"/>',
      ),
    ).toBe(wrap('<rect fill="blue" style="fill:red;stroke:green"/>'));
  });

  it('as-is: keeps unmatched rules and removes only matched selectors from lists', () => {
    expect(
      run('<style>.a,.zz{fill:red}.b{stroke:red}</style><rect class="a"/>'),
    ).toBe(
      wrap(
        '<style>.zz{fill:red}.b{stroke:red}</style><rect style="fill:red"/>',
      ),
    );
  });

  it('as-is: keeps the style element and selectors when removeMatchedSelectors is false', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a" id="x"/>', {
        removeMatchedSelectors: false,
      }),
    ).toBe(
      wrap(
        '<style>.a{fill:red}</style><rect class="a" id="x" style="fill:red"/>',
      ),
    );
  });

  it('as-is: removes only the class used by the selector from a class list', () => {
    expect(run('<style>.a.b{fill:red}</style><rect class="a b c"/>')).toBe(
      wrap('<rect class="c" style="fill:red"/>'),
    );
  });

  it('as-is: keeps a class referenced by another attribute selector', () => {
    expect(
      run(
        '<style>.a{fill:red}[class~=a]{stroke:red}</style><rect class="a b"/>',
      ),
    ).toBe(wrap('<rect class="b" style="fill:red;stroke:red"/>'));
  });

  it('as-is: removes a leading id selector match but keeps a non-leading one', () => {
    expect(run('<style>#x{fill:red}</style><rect id="x" class="q"/>')).toBe(
      wrap('<rect class="q" style="fill:red"/>'),
    );
    expect(run('<style>rect#x{fill:red}</style><rect id="x"/>')).toBe(
      wrap('<rect id="x" style="fill:red"/>'),
    );
  });

  it('as-is: keeps the id when another attribute selector references it', () => {
    expect(
      run('<style>#x{fill:red}[id=x]{stroke:red}</style><rect id="x"/>'),
    ).toBe(wrap('<rect style="stroke:red;fill:red"/>'));
  });

  it('as-is: applies higher specificity selectors first so they take priority', () => {
    expect(
      run(
        '<style>rect{fill:blue}#x{fill:red}.a{fill:green}</style><rect id="x" class="a"/>',
      ),
    ).toBe(wrap('<rect style="fill:red"/>'));
  });

  it('as-is: only uses selectors outside media queries or in screen by default', () => {
    expect(
      run(
        '<style>@media screen{.a{fill:red}}@media print{.b{fill:blue}}.c{stroke:red}</style><rect class="a"/><rect class="b"/><rect class="c"/>',
      ),
    ).toBe(
      wrap(
        '<style>@media screen{.a{fill:red}}@media print{.b{fill:blue}}</style><rect class="a"/><rect class="b"/><rect style="stroke:red"/>',
      ),
    );
  });

  it('as-is: useMqs entries are compared without the at-sign and leave empty at-rules', () => {
    expect(
      run(
        '<style>@media print{.b{fill:blue}}.c{stroke:red}</style><rect class="b"/><rect class="c"/>',
        {
          useMqs: ['@media print'],
        },
      ),
    ).toBe(
      wrap(
        '<style>@media print{.b{fill:blue}}.c{stroke:red}</style><rect class="b"/><rect class="c"/>',
      ),
    );
    expect(
      run(
        '<style>@media print{.b{fill:blue}}.c{stroke:red}</style><rect class="b"/><rect class="c"/>',
        {
          useMqs: ['', 'media print'],
        },
      ),
    ).toBe(
      wrap(
        '<style>@media print{}</style><rect style="fill:blue"/><rect style="stroke:red"/>',
      ),
    );
  });

  it('as-is: pseudo selectors are kept unless allowed through usePseudos', () => {
    const css = '<style>.a:hover{fill:red}</style><rect class="a"/>';
    expect(run(css)).toBe(wrap(css));
    expect(run(css, { usePseudos: [':hover'] })).toBe(
      wrap('<rect style="fill:red"/>'),
    );
  });

  it('as-is: preserved pseudo-classes are evaluated rather than toggled', () => {
    expect(run('<style>g :first-child{fill:red}</style><g><rect/></g>')).toBe(
      wrap('<g><rect style="fill:red"/></g>'),
    );
  });

  it('as-is: a matched rule with no declarations leaves no style attribute', () => {
    expect(run('<style>.a{}</style><rect class="a"/>')).toBe(wrap('<rect/>'));
  });

  it('as-is: empty style elements and non-css style types are left alone', () => {
    expect(run('<style></style><rect class="a"/>')).toBe(
      wrap('<style/><rect class="a"/>'),
    );
    expect(
      run('<style type="text/less">.a{fill:red}</style><rect class="a"/>'),
    ).toBe(
      wrap('<style type="text/less">.a{fill:red}</style><rect class="a"/>'),
    );
    expect(
      run('<style type="text/css">.a{fill:red}</style><rect class="a"/>'),
    ).toBe(wrap('<rect style="fill:red"/>'));
  });

  it('as-is: ignores styles inside foreignObject', () => {
    expect(
      run(
        '<foreignObject><style>.a{fill:red}</style></foreignObject><rect class="a"/>',
      ),
    ).toBe(
      wrap(
        '<foreignObject><style>.a{fill:red}</style></foreignObject><rect class="a"/>',
      ),
    );
  });

  it('as-is: rewrites cdata style content and handles several style elements', () => {
    expect(
      run(
        '<style><![CDATA[.a{fill:red}.b{stroke:red}]]></style><rect class="a"/>',
      ),
    ).toBe(
      wrap('<style><![CDATA[.b{stroke:red}]]></style><rect style="fill:red"/>'),
    );
    expect(
      run(
        '<style>.a{fill:red}</style><style>.b{stroke:red}.c{opacity:.5}</style><rect class="a"/><rect class="b"/>',
      ),
    ).toBe(
      wrap(
        '<style>.c{opacity:.5}</style><rect style="fill:red"/><rect style="stroke:red"/>',
      ),
    );
  });
});
