import { describe, expect, it } from 'vitest';
import { parseSvg } from '../../lib/parser.js';
import { collectStylesheet, computeStyle } from '../../lib/style.js';
import { visit } from '../../lib/util/visit.js';

/**
 * @param {string} svg
 * @param {string} id
 */
const compute = (svg, id = 't') => {
  const root = parseSvg(svg);
  const stylesheet = collectStylesheet(root);
  /** @type {any} */
  let target = null;
  visit(root, {
    element: {
      enter: (node) => {
        if (node.attributes.id === id) {
          target = node;
        }
      },
    },
  });
  return { stylesheet, styles: computeStyle(stylesheet, target) };
};

/**
 * @param {string} value
 */
const staticStyle = (value) => ({ type: 'static', inherited: false, value });
const dynamicStyle = { type: 'dynamic', inherited: false };

describe('computeOwnStyle via computeStyle', () => {
  it('as-is: collects only presentation attributes', () => {
    const { styles } = compute(
      '<svg><rect id="t" fill="red" width="10" data-x="1"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('red') });
  });

  it('as-is: element without attributes gives only its id-less result', () => {
    const { styles } = compute('<svg id="t"/>');
    expect(styles).toEqual({});
  });

  it('as-is: matching rule adds a static declaration', () => {
    const { styles } = compute(
      '<svg><style>.a{stroke:blue}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ stroke: staticStyle('blue') });
  });

  it('as-is: non-matching rule is ignored', () => {
    const { styles } = compute(
      '<svg><style>.b{stroke:blue}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({});
  });

  it('as-is: non-important rule overrides presentation attribute', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue}</style><rect id="t" class="a" fill="red"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('blue') });
  });

  it('as-is: later non-important rule overrides earlier non-important rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue}#t{fill:green}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('green') });
  });

  it('as-is: important rule is not overridden by later non-important rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue!important}#t{fill:green}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('blue') });
  });

  it('as-is: later important rule overrides earlier important rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue!important}#t{fill:green!important}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('green') });
  });

  it('as-is: rule with several declarations and important flag', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue;stroke:red!important;opacity:.5}</style><rect id="t" class="a" stroke="black"/></svg>',
    );
    expect(styles).toEqual({
      fill: staticStyle('blue'),
      stroke: staticStyle('red'),
      opacity: staticStyle('.5'),
    });
  });

  it('as-is: pseudo-class rule makes declaration dynamic', () => {
    const { styles } = compute(
      '<svg><style>.a:hover{fill:blue}</style><rect id="t" class="a" fill="red"/></svg>',
    );
    expect(styles).toEqual({ fill: dynamicStyle });
  });

  it('as-is: media attribute on style makes declarations dynamic', () => {
    const { styles } = compute(
      '<svg><style media="print">.a{fill:blue}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: dynamicStyle });
  });

  it('as-is: media="all" keeps declarations static', () => {
    const { styles } = compute(
      '<svg><style media="all">.a{fill:blue}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('blue') });
  });

  it('as-is: at-rule rules are dynamic and keyframes are skipped', () => {
    const { styles } = compute(
      '<svg><style>@media print{.a{fill:blue}}@keyframes k{from{stroke:red}}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: dynamicStyle });
  });

  it('as-is: dynamic style is not replaced by later static rule or inline style', () => {
    const { styles } = compute(
      '<svg><style>.a:hover{fill:blue}#t{fill:green!important}</style><rect id="t" class="a" style="fill:pink!important"/></svg>',
    );
    expect(styles).toEqual({ fill: dynamicStyle });
  });

  it('as-is: static style is replaced by later dynamic rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue}#t:hover{fill:green}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({ fill: dynamicStyle });
  });

  it('as-is: type="text/css" and empty type styles are collected', () => {
    const { styles } = compute(
      '<svg><style type="text/css">.a{fill:blue}</style><style type="">.a{stroke:red}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({
      fill: staticStyle('blue'),
      stroke: staticStyle('red'),
    });
  });

  it('as-is: style with another type is ignored', () => {
    const { styles } = compute(
      '<svg><style type="text/x">.a{fill:blue}</style><rect id="t" class="a"/></svg>',
    );
    expect(styles).toEqual({});
  });

  it('as-is: inline style overrides attribute and non-important rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue}</style><rect id="t" class="a" fill="red" style="fill:pink;stroke:black"/></svg>',
    );
    expect(styles).toEqual({
      fill: staticStyle('pink'),
      stroke: staticStyle('black'),
    });
  });

  it('as-is: non-important inline style does not override important rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue!important}</style><rect id="t" class="a" style="fill:pink"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('blue') });
  });

  it('as-is: important inline style overrides important rule', () => {
    const { styles } = compute(
      '<svg><style>.a{fill:blue!important}</style><rect id="t" class="a" style="fill:pink!important"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('pink') });
  });

  it('as-is: inline style keeps non-presentation properties as declared', () => {
    const { styles } = compute(
      '<svg><rect id="t" style="foo:bar;fill:red"/></svg>',
    );
    expect(styles).toEqual({
      foo: staticStyle('bar'),
      fill: staticStyle('red'),
    });
  });

  it('as-is: empty inline style yields no declarations and is cached', () => {
    const { styles, stylesheet } = compute(
      '<svg><rect id="t" style=""/></svg>',
    );
    expect(styles).toEqual({});
    expect([...stylesheet.declarationCache.entries()]).toEqual([['', []]]);
  });

  it('as-is: inline declarations are cached by style string', () => {
    const { stylesheet, styles } = compute(
      '<svg><rect id="t" style="fill:red"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('red') });
    const cached = stylesheet.declarationCache.get('fill:red');
    expect(cached).toEqual([{ name: 'fill', value: 'red', important: false }]);
    /** @type {any[]} */ (cached).splice(0, 1, {
      name: 'fill',
      value: 'cyan',
      important: false,
    });
    const root = parseSvg('<svg><rect id="t" style="fill:red"/></svg>');
    expect(root).toBeDefined();
    /** @type {any} */
    let rect = null;
    visit(root, {
      element: {
        enter: (node) => {
          if (node.name === 'rect') {
            rect = node;
          }
        },
      },
    });
    expect(computeStyle(stylesheet, rect)).toEqual({
      fill: staticStyle('cyan'),
    });
  });

  it('as-is: computeStyle inherits only inheritable properties from parents', () => {
    const { styles } = compute(
      '<svg fill="red" opacity="0.5"><g stroke="blue"><rect id="t"/></g></svg>',
    );
    expect(styles).toEqual({
      stroke: { type: 'static', inherited: true, value: 'blue' },
      fill: { type: 'static', inherited: true, value: 'red' },
    });
  });

  it('as-is: own style takes precedence over inherited style', () => {
    const { styles } = compute(
      '<svg fill="red"><rect id="t" fill="green"/></svg>',
    );
    expect(styles).toEqual({ fill: staticStyle('green') });
  });
});
