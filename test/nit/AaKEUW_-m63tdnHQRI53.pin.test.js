import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @returns {string}
 */
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

/**
 * @param {string} body
 * @param {import('../../plugins/inlineStyles.js').InlineStylesParams=} params
 * @returns {string}
 */
const run = (body, params = {}) =>
  optimize(svg(body), { plugins: [{ name: 'inlineStyles', params }] }).data;

describe('as-is: inlineStyles root.exit pins', () => {
  it('as-is: returns early when there is no style element', () => {
    expect(run('<rect class="a"/>')).toBe(svg('<rect class="a"/>'));
  });

  it('as-is: returns early for an empty style element', () => {
    expect(run('<style/><rect class="a"/>')).toBe(
      svg('<style/><rect class="a"/>'),
    );
  });

  it('as-is: ignores style elements with a non-css type', () => {
    expect(
      run('<style type="text/less">.a{fill:red}</style><rect class="a"/>'),
    ).toBe(
      svg('<style type="text/less">.a{fill:red}</style><rect class="a"/>'),
    );
  });

  it('as-is: accepts style elements with type text/css', () => {
    expect(
      run('<style type="text/css">.a{fill:red}</style><rect class="a"/>'),
    ).toBe(svg('<rect style="fill:red"/>'));
  });

  it('as-is: ignores style inside foreignObject', () => {
    const input =
      '<foreignObject><style>.a{fill:red}</style></foreignObject><rect class="a"/>';
    expect(run(input)).toBe(svg(input));
  });

  it('as-is: inlines a single-match selector and removes style and class', () => {
    expect(run('<style>.a{fill:red}</style><rect class="a"/>')).toBe(
      svg('<rect style="fill:red"/>'),
    );
  });

  it('as-is: reads css from cdata', () => {
    expect(
      run('<style><![CDATA[.a{fill:red}]]></style><rect class="a"/>'),
    ).toBe(svg('<rect style="fill:red"/>'));
  });

  it('as-is: skips selectors matching several elements by default', () => {
    const input =
      '<style>.a{fill:red}</style><rect class="a"/><rect class="a"/>';
    expect(run(input)).toBe(svg(input));
  });

  it('as-is: onlyMatchedOnce=false inlines into every match', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a"/><rect class="a"/>', {
        onlyMatchedOnce: false,
      }),
    ).toBe(svg('<rect style="fill:red"/><rect style="fill:red"/>'));
  });

  it('as-is: removeMatchedSelectors=false keeps style, class and inlines', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a"/>', {
        removeMatchedSelectors: false,
      }),
    ).toBe(
      svg('<style>.a{fill:red}</style><rect class="a" style="fill:red"/>'),
    );
  });

  it('as-is: removeMatchedSelectors=false with multiple matches skips them', () => {
    const input =
      '<style>.a{fill:red}</style><rect class="a"/><rect class="a"/>';
    expect(run(input, { removeMatchedSelectors: false })).toBe(svg(input));
  });

  it('as-is: leaves selectors that match nothing', () => {
    const input = '<style>.zz{fill:red}</style><rect class="a"/>';
    expect(run(input)).toBe(svg(input));
  });

  it('as-is: removes only the matched selector from a selector list', () => {
    expect(run('<style>.a,.zz{fill:red}</style><rect class="a"/>')).toBe(
      svg('<style>.zz{fill:red}</style><rect style="fill:red"/>'),
    );
  });

  it('as-is: inlines each selector of a list into its element', () => {
    expect(
      run('<style>.a,.b{fill:red}</style><rect class="a"/><circle class="b"/>'),
    ).toBe(svg('<rect style="fill:red"/><circle style="fill:red"/>'));
  });

  it('as-is: skips selectors that querySelectorAll cannot evaluate', () => {
    expect(
      run(
        '<style>.a:nth-child(foo bar){fill:red} .b{fill:blue}</style><rect class="a b"/>',
      ),
    ).toBe(
      svg(
        '<style>.a:nth-child(foo bar){fill:red}</style><rect class="a" style="fill:blue"/>',
      ),
    );
  });

  it('as-is: existing inline style wins over non-important rule', () => {
    expect(
      run(
        '<style>.a{fill:red;stroke:blue}</style><rect class="a" style="fill:green"/>',
      ),
    ).toBe(svg('<rect style="stroke:blue;fill:green"/>'));
  });

  it('as-is: important rule overrides non-important inline style', () => {
    expect(
      run(
        '<style>.a{fill:red!important}</style><rect class="a" style="fill:green"/>',
      ),
    ).toBe(svg('<rect style="fill:red!important"/>'));
  });

  it('as-is: important inline style wins over important rule', () => {
    expect(
      run(
        '<style>.a{fill:red!important}</style><rect class="a" style="fill:green!important"/>',
      ),
    ).toBe(svg('<rect style="fill:green!important"/>'));
  });

  it('as-is: property names are matched case-insensitively for inline styles only', () => {
    expect(
      run('<style>.a{FILL:red}</style><rect class="a" style="Fill:green"/>'),
    ).toBe(svg('<rect style="FILL:red;Fill:green"/>'));
  });

  it('as-is: new declarations are inserted before existing inline ones', () => {
    expect(
      run(
        '<style>.a{fill:red;stroke:blue}</style><rect class="a" style="opacity:.5"/>',
      ),
    ).toBe(svg('<rect style="fill:red;stroke:blue;opacity:.5"/>'));
  });

  it('as-is: deletes a presentation attribute that is not used in selectors', () => {
    expect(
      run('<style>.a{fill:red}</style><rect class="a" fill="blue"/>'),
    ).toBe(svg('<rect style="fill:red"/>'));
  });

  it('as-is: keeps a presentation attribute referenced by an attribute selector', () => {
    expect(
      run(
        '<style>.a{fill:red}[fill=blue]{stroke:red}</style><rect class="a" fill="blue"/><circle fill="blue"/>',
      ),
    ).toBe(
      svg(
        '<style>[fill=blue]{stroke:red}</style><rect fill="blue" style="fill:red"/><circle fill="blue"/>',
      ),
    );
  });

  it('as-is: higher specificity selectors are applied first', () => {
    expect(
      run(
        '<style>#i{fill:red}.a{fill:blue}rect{fill:green}</style><rect id="i" class="a"/>',
      ),
    ).toBe(svg('<rect style="fill:red"/>'));
  });

  it('as-is: id is kept when an attribute selector references it', () => {
    expect(
      run('<style>#i{fill:red}[id=i]{stroke:blue}</style><rect id="i"/>'),
    ).toBe(svg('<rect style="stroke:blue;fill:red"/>'));
  });

  it('as-is: id is removed and unrelated class is kept', () => {
    expect(run('<style>#i{fill:red}</style><rect id="i" class="x"/>')).toBe(
      svg('<rect class="x" style="fill:red"/>'),
    );
  });

  it('as-is: only the matched class is removed from the class list', () => {
    expect(run('<style>.a{fill:red}</style><rect class="a b"/>')).toBe(
      svg('<rect class="b" style="fill:red"/>'),
    );
  });

  it('as-is: class referenced by an attribute selector is dropped anyway', () => {
    expect(
      run(
        '<style>.a{fill:red}[class~=a]{stroke:blue}</style><rect class="a b"/>',
      ),
    ).toBe(svg('<rect class="b" style="fill:red;stroke:blue"/>'));
  });

  it('as-is: selector without class or id leaves attributes alone', () => {
    expect(run('<style>rect{fill:red}</style><rect/>')).toBe(
      svg('<rect style="fill:red"/>'),
    );
  });

  it('as-is: id is only removed when it is the first sub-selector', () => {
    expect(run('<style>#i.a{fill:red}</style><rect id="i" class="a"/>')).toBe(
      svg('<rect style="fill:red"/>'),
    );
  });

  it('as-is: child combinator selectors are inlined', () => {
    expect(run('<style>g>.a{fill:red}</style><g><rect class="a"/></g>')).toBe(
      svg('<g><rect style="fill:red"/></g>'),
    );
  });

  it('as-is: rules in media queries are ignored by default', () => {
    const input =
      '<style>@media screen{.a{fill:red}}@media print{.b{fill:blue}}</style><rect class="a"/><rect class="b"/>';
    expect(run(input)).toBe(svg(input));
  });

  it('as-is: useMqs selects rules inside the named media query', () => {
    expect(
      run(
        '<style>@media screen{.a{fill:red}}@media print{.b{fill:blue}}</style><rect class="a"/><rect class="b"/>',
        { useMqs: ['media screen'] },
      ),
    ).toBe(
      svg(
        '<style>@media screen{}@media print{.b{fill:blue}}</style><rect style="fill:red"/><rect class="b"/>',
      ),
    );
  });

  it('as-is: useMqs may combine plain and media rules', () => {
    expect(
      run(
        '<style>.c{stroke:red}@media screen{.a{fill:red}}</style><rect class="a c"/>',
        { useMqs: ['', 'media screen'] },
      ),
    ).toBe(
      svg('<style>@media screen{}</style><rect style="stroke:red;fill:red"/>'),
    );
  });

  it('as-is: pseudo selectors are skipped by default', () => {
    expect(
      run('<style>.a:hover{fill:red}.a{stroke:blue}</style><rect class="a"/>'),
    ).toBe(svg('<style>.a:hover{fill:red}</style><rect style="stroke:blue"/>'));
  });

  it('as-is: usePseudos strips and applies the listed pseudo', () => {
    expect(
      run('<style>.a:hover{fill:red}.a{stroke:blue}</style><rect class="a"/>', {
        usePseudos: [':hover'],
      }),
    ).toBe(svg('<rect style="fill:red;stroke:blue"/>'));
  });

  it('as-is: usePseudos with several entries applies both', () => {
    expect(
      run('<style>.a:hover{fill:red}.a{stroke:blue}</style><rect class="a"/>', {
        usePseudos: ['', ':hover'],
      }),
    ).toBe(svg('<rect style="fill:red;stroke:blue"/>'));
  });

  it('as-is: empty usePseudos leaves everything untouched', () => {
    const input = '<style>.a:hover{fill:red}</style><rect class="a"/>';
    expect(run(input, { usePseudos: [] })).toBe(svg(input));
  });

  it('as-is: preserved tree-structural pseudos are evaluated', () => {
    expect(run('<style>g :first-child{fill:red}</style><g><rect/></g>')).toBe(
      svg('<g><rect style="fill:red"/></g>'),
    );
  });

  it('as-is: an empty rule is removed along with its style element', () => {
    expect(run('<style>.a{}</style><rect class="a"/>')).toBe(svg('<rect/>'));
  });

  it('as-is: style elements are cleaned independently', () => {
    expect(
      run(
        '<style>.a{fill:red}</style><style>.b{fill:blue}.zz{x:y}</style><rect class="a b"/>',
      ),
    ).toBe(svg('<style>.zz{x:y}</style><rect style="fill:blue"/>'));
  });

  it('as-is: unmatched rules stay in a style element after cleanup', () => {
    expect(
      run('<style>.a{fill:red}.zz{stroke:blue}</style><rect class="a"/>'),
    ).toBe(svg('<style>.zz{stroke:blue}</style><rect style="fill:red"/>'));
  });
});
