import { describe, expect, it } from 'vitest';
import { parseSvg } from '../../lib/parser.js';
import { collectStylesheet, computeStyle } from '../../lib/style.js';

/**
 * @param {import('../../lib/types.js').XastParent} parent
 * @param {string} name
 * @returns {import('../../lib/types.js').XastElement}
 */
const findElement = (parent, name) => {
  /**
   * @param {import('../../lib/types.js').XastParent} current
   * @returns {import('../../lib/types.js').XastElement | undefined}
   */
  const search = (current) => {
    for (const child of current.children) {
      if (child.type !== 'element') {
        continue;
      }
      if (child.name === name) {
        return child;
      }
      const found = search(child);
      if (found) {
        return found;
      }
    }
    return undefined;
  };
  const result = search(parent);
  if (result == null) {
    throw new Error(`no element ${name}`);
  }
  return result;
};

/**
 * Computes the style of the root <svg> element so only its own style is
 * collected (its parent is the root node, so nothing is inherited).
 *
 * @param {string} svg
 */
const computeRoot = (svg) => {
  const root = parseSvg(svg);
  const stylesheet = collectStylesheet(root);
  const node = findElement(root, 'svg');
  return { root, stylesheet, node, styles: computeStyle(stylesheet, node) };
};

describe('as-is: computeOwnStyle (via computeStyle on a root element)', () => {
  it('as-is: returns an empty object without attributes or rules', () => {
    expect(computeRoot('<svg/>').styles).toEqual({});
  });

  it('as-is: collects presentation attributes and ignores others', () => {
    const { styles } = computeRoot(
      '<svg fill="red" stroke-width="2" width="10" id="a" foo="bar"/>',
    );
    expect(styles).toEqual({
      fill: { type: 'static', inherited: false, value: 'red' },
      'stroke-width': { type: 'static', inherited: false, value: '2' },
    });
  });

  it('as-is: matching stylesheet rule overrides a presentation attribute', () => {
    const { styles } = computeRoot(
      '<svg fill="red"><style>svg{fill:blue}</style></svg>',
    );
    expect(styles).toEqual({
      fill: { type: 'static', inherited: false, value: 'blue' },
    });
  });

  it('as-is: non-matching rules are ignored', () => {
    const { styles } = computeRoot(
      '<svg fill="red"><style>g{fill:blue}.nope{stroke:green}</style></svg>',
    );
    expect(styles).toEqual({
      fill: { type: 'static', inherited: false, value: 'red' },
    });
  });

  it('as-is: rule declarations are added for names without attributes', () => {
    const { styles } = computeRoot(
      '<svg><style>svg{stroke:green;custom-prop:1}</style></svg>',
    );
    expect(styles).toEqual({
      stroke: { type: 'static', inherited: false, value: 'green' },
      'custom-prop': { type: 'static', inherited: false, value: '1' },
    });
  });

  it('as-is: later rule of equal specificity overrides an earlier non-important one', () => {
    const { styles } = computeRoot(
      '<svg><style>svg{fill:red}svg{fill:blue}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'blue',
    });
  });

  it('as-is: higher specificity wins because rules are sorted', () => {
    const { styles } = computeRoot(
      '<svg id="x"><style>#x{fill:red}svg{fill:blue}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'red',
    });
  });

  it('as-is: an earlier important rule is not overridden by a later normal rule', () => {
    const { styles } = computeRoot(
      '<svg><style>svg{fill:red!important}svg{fill:blue}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'red',
    });
  });

  it('as-is: a later important rule overrides an earlier important rule', () => {
    const { styles } = computeRoot(
      '<svg><style>svg{fill:red!important}svg{fill:blue!important}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'blue',
    });
  });

  it('as-is: an important rule overrides a presentation attribute and later normal rule', () => {
    const { styles } = computeRoot(
      '<svg fill="green"><style>svg{fill:red!important}svg{fill:blue}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'red',
    });
  });

  it('as-is: pseudo-class rules produce dynamic styles', () => {
    const { styles } = computeRoot(
      '<svg fill="red"><style>svg:hover{fill:blue}</style></svg>',
    );
    expect(styles).toEqual({
      fill: { type: 'dynamic', inherited: false },
    });
  });

  it('as-is: media-query rules produce dynamic styles', () => {
    const { styles } = computeRoot(
      '<svg><style>@media screen{svg{fill:blue}}</style></svg>',
    );
    expect(styles).toEqual({
      fill: { type: 'dynamic', inherited: false },
    });
  });

  it('as-is: a dynamic style is not overridden by later rules or inline styles', () => {
    const { styles } = computeRoot(
      '<svg style="fill:green!important"><style>svg:hover{fill:blue}svg{fill:red!important}</style></svg>',
    );
    expect(styles).toEqual({
      fill: { type: 'dynamic', inherited: false },
    });
  });

  it('as-is: a dynamic rule after a static one replaces it, even when important', () => {
    const { styles } = computeRoot(
      '<svg><style>svg{fill:red!important}svg:hover{fill:blue}</style></svg>',
    );
    expect(styles).toEqual({
      fill: { type: 'dynamic', inherited: false },
    });
  });

  it('as-is: inline style overrides presentation attributes', () => {
    const { styles } = computeRoot('<svg fill="red" style="fill:blue"/>');
    expect(styles).toEqual({
      fill: { type: 'static', inherited: false, value: 'blue' },
    });
  });

  it('as-is: inline style overrides a normal stylesheet rule', () => {
    const { styles } = computeRoot(
      '<svg style="fill:blue"><style>svg{fill:red}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'blue',
    });
  });

  it('as-is: inline style does not override an important stylesheet rule', () => {
    const { styles } = computeRoot(
      '<svg style="fill:blue"><style>svg{fill:red!important}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'red',
    });
  });

  it('as-is: important inline style overrides an important stylesheet rule', () => {
    const { styles } = computeRoot(
      '<svg style="fill:blue!important"><style>svg{fill:red!important}</style></svg>',
    );
    expect(styles.fill).toEqual({
      type: 'static',
      inherited: false,
      value: 'blue',
    });
  });

  it('as-is: later inline declaration of the same name wins unless an earlier one is important', () => {
    expect(computeRoot('<svg style="fill:red;fill:blue"/>').styles).toEqual({
      fill: { type: 'static', inherited: false, value: 'blue' },
    });
    expect(
      computeRoot('<svg style="fill:red!important;fill:blue"/>').styles,
    ).toEqual({
      fill: { type: 'static', inherited: false, value: 'red' },
    });
  });

  it('as-is: inline style adds non-presentation properties', () => {
    const { styles } = computeRoot('<svg style="foo:bar;stroke:green"/>');
    expect(styles).toEqual({
      foo: { type: 'static', inherited: false, value: 'bar' },
      stroke: { type: 'static', inherited: false, value: 'green' },
    });
  });

  it('as-is: empty style attribute yields no declarations but is cached', () => {
    const { stylesheet, styles } = computeRoot('<svg style=""/>');
    expect(styles).toEqual({});
    expect(stylesheet.declarationCache.get('')).toEqual([]);
  });

  it('as-is: inline declarations are parsed once and stored in the cache', () => {
    const { stylesheet, node } = computeRoot('<svg style="fill:blue"/>');
    expect([...stylesheet.declarationCache.entries()]).toEqual([
      ['fill:blue', [{ name: 'fill', value: 'blue', important: false }]],
    ]);
    const cached = stylesheet.declarationCache.get('fill:blue');
    computeStyle(stylesheet, node);
    expect(stylesheet.declarationCache.get('fill:blue')).toBe(cached);
  });

  it('as-is: cached declarations are used instead of re-parsing the style', () => {
    const { stylesheet, node } = computeRoot('<svg style="fill:blue"/>');
    stylesheet.declarationCache.set('fill:blue', [
      { name: 'stroke', value: 'cached', important: false },
    ]);
    expect(computeStyle(stylesheet, node)).toEqual({
      stroke: { type: 'static', inherited: false, value: 'cached' },
    });
  });

  it('as-is: no cache entry is created without a style attribute', () => {
    const { stylesheet } = computeRoot('<svg fill="red"/>');
    expect(stylesheet.declarationCache.size).toBe(0);
  });

  it('as-is: inheritance combines own style of parents with inherited flag', () => {
    const root = parseSvg(
      '<svg fill="red" opacity="0.5" stroke="blue"><g stroke="green"><rect style="fill:yellow"/></g></svg>',
    );
    const stylesheet = collectStylesheet(root);
    const rect = findElement(root, 'rect');
    expect(computeStyle(stylesheet, rect)).toEqual({
      fill: { type: 'static', inherited: false, value: 'yellow' },
      stroke: { type: 'static', inherited: true, value: 'green' },
    });
  });

  it('as-is: parent dynamic styles are inherited as dynamic', () => {
    const root = parseSvg(
      '<svg><style>svg:hover{fill:blue}</style><g><rect/></g></svg>',
    );
    const stylesheet = collectStylesheet(root);
    const rect = findElement(root, 'rect');
    expect(computeStyle(stylesheet, rect)).toEqual({
      fill: { type: 'dynamic', inherited: true },
    });
  });
});
