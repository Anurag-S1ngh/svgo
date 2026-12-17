import { describe, expect, it, vi } from 'vitest';
import { optimize } from '../../lib/svgo.js';
import { parseSvg } from '../../lib/parser.js';
import { fn } from '../../plugins/removeAttributesBySelector.js';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
  '<rect id="a" x="0" fill="#00ff00" stroke="#00ff00"/>' +
  '<rect id="remove" fill="red" stroke="blue"/>' +
  '<g><circle fill="#00ff00" stroke="#00ff00"/></g>' +
  '</svg>';

/**
 * @param {any} params
 * @param {string} [input]
 * @returns {string}
 */
const run = (params, input = SVG) =>
  optimize(input, {
    plugins: [{ name: 'removeAttributesBySelector', params }],
  }).data;

/**
 * @param {any} params
 * @returns {{ result: any, warn: any, root: any }}
 */
const callFn = (params) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const root = parseSvg(SVG);
    const result = fn(root, params, { multipassCount: 0 });
    return { result, warn: warn.mock.calls.slice(), root };
  } finally {
    warn.mockRestore();
  }
};

const NOOP_WARNING = `Warning: The plugin "removeAttributesBySelector" is missing parameters.
It should have a list of "selectors", or one "selector" and one "attributes".
Without either, the plugin is a noop.`;

describe('removeAttributesBySelector pin', () => {
  it('as-is: single selector with string attribute removes it', () => {
    expect(run({ selector: "[fill='#00ff00']", attributes: 'fill' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" x="0" stroke="#00ff00"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle stroke="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: single selector with array attributes removes all listed', () => {
    expect(
      run({ selector: "[fill='#00ff00']", attributes: ['fill', 'stroke'] }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" x="0"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle/></g>' +
        '</svg>',
    );
  });

  it('as-is: empty attributes array is accepted and removes nothing', () => {
    const { result, warn } = callFn({ selector: 'rect', attributes: [] });
    expect(result).toEqual({});
    expect(warn).toEqual([]);
    expect(run({ selector: 'rect', attributes: [] })).toBe(SVG);
  });

  it('as-is: attributes array containing names that do not exist are ignored', () => {
    expect(run({ selector: 'circle', attributes: ['nope', 'fill'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" x="0" fill="#00ff00" stroke="#00ff00"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle stroke="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: string attribute that does not exist is a no-op', () => {
    expect(run({ selector: 'rect', attributes: 'nope' })).toBe(SVG);
  });

  it('as-is: selector matching nothing leaves the document untouched', () => {
    expect(run({ selector: 'ellipse', attributes: 'fill' })).toBe(SVG);
  });

  it('as-is: descendant selector only affects nested elements', () => {
    expect(run({ selector: 'g circle', attributes: 'stroke' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" x="0" fill="#00ff00" stroke="#00ff00"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle fill="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: selectors list applies each entry in order', () => {
    expect(
      run({
        selectors: [
          { selector: "[fill='#00ff00']", attributes: 'fill' },
          { selector: '#remove', attributes: ['stroke', 'id'] },
        ],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" x="0" stroke="#00ff00"/>' +
        '<rect fill="red"/>' +
        '<g><circle stroke="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: later selector entry cannot match after earlier one removed the attribute', () => {
    expect(
      run({
        selectors: [
          { selector: '#a', attributes: 'id' },
          { selector: '#a', attributes: 'fill' },
        ],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect x="0" fill="#00ff00" stroke="#00ff00"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle fill="#00ff00" stroke="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: empty selectors array is an accepted noop returning {}', () => {
    const { result, warn } = callFn({ selectors: [] });
    expect(result).toEqual({});
    expect(warn).toEqual([]);
    expect(run({ selectors: [] })).toBe(SVG);
  });

  it('as-is: selectors array takes precedence over selector/attributes', () => {
    expect(
      run({
        selector: 'circle',
        attributes: 'fill',
        selectors: [{ selector: 'rect#a', attributes: 'x' }],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" fill="#00ff00" stroke="#00ff00"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle fill="#00ff00" stroke="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: non-array selectors value falls through to selector/attributes', () => {
    expect(
      run({ selectors: 'oops', selector: 'circle', attributes: 'fill' }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<rect id="a" x="0" fill="#00ff00" stroke="#00ff00"/>' +
        '<rect id="remove" fill="red" stroke="blue"/>' +
        '<g><circle stroke="#00ff00"/></g>' +
        '</svg>',
    );
  });

  it('as-is: non-array selectors without selector/attributes warns and returns null', () => {
    const { result, warn } = callFn({ selectors: 'oops' });
    expect(result).toBeNull();
    expect(warn).toEqual([[NOOP_WARNING]]);
  });

  it('as-is: no params warns and returns null', () => {
    const { result, warn } = callFn({});
    expect(result).toBeNull();
    expect(warn).toEqual([[NOOP_WARNING]]);
  });

  it('as-is: selector without attributes warns and returns null', () => {
    const { result, warn } = callFn({ selector: 'rect' });
    expect(result).toBeNull();
    expect(warn).toEqual([[NOOP_WARNING]]);
  });

  it('as-is: attributes without selector warns and returns null', () => {
    const { result, warn } = callFn({ attributes: 'fill' });
    expect(result).toBeNull();
    expect(warn).toEqual([[NOOP_WARNING]]);
  });

  it('as-is: empty string selector or attributes warns and returns null', () => {
    expect(callFn({ selector: '', attributes: 'fill' }).result).toBeNull();
    expect(callFn({ selector: 'rect', attributes: '' }).result).toBeNull();
  });

  it('as-is: noop warning leaves optimized output untouched', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(run({ selector: 'rect' })).toBe(SVG);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('as-is: fn mutates the parsed tree and returns an empty visitor', () => {
    const { result, root } = callFn({ selector: '#a', attributes: ['fill'] });
    expect(result).toEqual({});
    const rect = root.children[0].children[0];
    expect(rect.attributes).toEqual({ id: 'a', x: '0', stroke: '#00ff00' });
  });
});
