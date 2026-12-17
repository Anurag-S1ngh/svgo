import { describe, expect, it, vi } from 'vitest';
import { optimize } from '../../lib/svgo.js';
import { fn } from '../../plugins/removeAttributesBySelector.js';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg">' +
  '<rect id="a" class="x" fill="#00ff00" stroke="#00ff00"/>' +
  '<rect id="b" fill="red" stroke="blue"/>' +
  '<circle id="c" class="x" fill="#00ff00"/>' +
  '</svg>';

/**
 * @param {any} params
 * @param {string} [input]
 */
const run = (params, input = SVG) =>
  optimize(input, {
    plugins: [{ name: 'removeAttributesBySelector', params }],
  }).data;

/**
 * @param {() => any} callback
 */
const withWarnSpy = (callback) => {
  const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const result = callback();
    return { result, calls: spy.mock.calls.map((call) => call[0]) };
  } finally {
    spy.mockRestore();
  }
};

const WARNING = `Warning: The plugin "removeAttributesBySelector" is missing parameters.
It should have a list of "selectors", or one "selector" and one "attributes".
Without either, the plugin is a noop.`;

describe('removeAttributesBySelector pin', () => {
  it('as-is: single selector with single string attribute', () => {
    expect(run({ selector: '[fill="#00ff00"]', attributes: 'fill' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect id="a" class="x" stroke="#00ff00"/><rect id="b" fill="red" stroke="blue"/><circle id="c" class="x"/></svg>',
    );
  });

  it('as-is: single selector with array of attributes', () => {
    expect(
      run({ selector: '[fill="#00ff00"]', attributes: ['fill', 'stroke'] }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect id="a" class="x"/><rect id="b" fill="red" stroke="blue"/><circle id="c" class="x"/></svg>',
    );
  });

  it('as-is: empty attributes array is accepted and removes nothing', () => {
    const { result, calls } = withWarnSpy(() =>
      run({ selector: 'rect', attributes: [] }),
    );
    expect(calls).toEqual([]);
    expect(result).toBe(SVG);
  });

  it('as-is: multiple selectors each remove their attributes', () => {
    expect(
      run({
        selectors: [
          { selector: '[fill="#00ff00"]', attributes: 'fill' },
          { selector: '#b', attributes: ['stroke', 'id'] },
        ],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect id="a" class="x" stroke="#00ff00"/><rect fill="red"/><circle id="c" class="x"/></svg>',
    );
  });

  it('as-is: selectors array wins over top-level selector and attributes', () => {
    expect(
      run({
        selector: 'circle',
        attributes: 'id',
        selectors: [{ selector: '#a', attributes: 'class' }],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect id="a" fill="#00ff00" stroke="#00ff00"/><rect id="b" fill="red" stroke="blue"/><circle id="c" class="x" fill="#00ff00"/></svg>',
    );
  });

  it('as-is: empty selectors array does nothing and does not warn', () => {
    const { result, calls } = withWarnSpy(() => run({ selectors: [] }));
    expect(calls).toEqual([]);
    expect(result).toBe(SVG);
  });

  it('as-is: selectors array with empty selector list ignores a bad top-level pair', () => {
    const { result, calls } = withWarnSpy(() =>
      run({ selectors: [], selector: 'rect' }),
    );
    expect(calls).toEqual([]);
    expect(result).toBe(SVG);
  });

  it('as-is: no params at all warns and leaves the document untouched', () => {
    const { result, calls } = withWarnSpy(() => run({}));
    expect(calls).toEqual([WARNING]);
    expect(result).toBe(SVG);
  });

  it('as-is: selector without attributes warns', () => {
    const { result, calls } = withWarnSpy(() => run({ selector: 'rect' }));
    expect(calls).toEqual([WARNING]);
    expect(result).toBe(SVG);
  });

  it('as-is: attributes without selector warns', () => {
    const { result, calls } = withWarnSpy(() => run({ attributes: 'fill' }));
    expect(calls).toEqual([WARNING]);
    expect(result).toBe(SVG);
  });

  it('as-is: empty string selector warns', () => {
    const { calls } = withWarnSpy(() =>
      run({ selector: '', attributes: 'id' }),
    );
    expect(calls).toEqual([WARNING]);
  });

  it('as-is: empty string attributes warns', () => {
    const { calls } = withWarnSpy(() =>
      run({ selector: 'rect', attributes: '' }),
    );
    expect(calls).toEqual([WARNING]);
  });

  it('as-is: non-array selectors value falls back to selector/attributes check', () => {
    const { calls } = withWarnSpy(() =>
      run({ selectors: 'rect', selector: 'rect' }),
    );
    expect(calls).toEqual([WARNING]);
  });

  it('as-is: non-array selectors value is ignored when selector and attributes are valid', () => {
    expect(run({ selectors: 'nope', selector: '#c', attributes: 'fill' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect id="a" class="x" fill="#00ff00" stroke="#00ff00"/><rect id="b" fill="red" stroke="blue"/><circle id="c" class="x"/></svg>',
    );
  });

  it('as-is: a valid call does not warn', () => {
    const { calls } = withWarnSpy(() =>
      run({ selector: 'rect', attributes: 'id' }),
    );
    expect(calls).toEqual([]);
  });

  it('as-is: selector matching nothing leaves the document unchanged', () => {
    expect(run({ selector: 'ellipse', attributes: 'fill' })).toBe(SVG);
  });

  it('as-is: removing a missing attribute is harmless', () => {
    expect(run({ selector: 'rect', attributes: 'nonexistent' })).toBe(SVG);
  });

  it('as-is: attribute names containing commas are not split', () => {
    expect(run({ selector: 'rect', attributes: 'fill,stroke' })).toBe(SVG);
  });

  it('as-is: later selectors see attributes already removed by earlier ones', () => {
    expect(
      run({
        selectors: [
          { selector: '#a', attributes: 'id' },
          { selector: '#a', attributes: 'fill' },
        ],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect class="x" fill="#00ff00" stroke="#00ff00"/><rect id="b" fill="red" stroke="blue"/><circle id="c" class="x" fill="#00ff00"/></svg>',
    );
  });

  it('as-is: the root svg element can be matched', () => {
    expect(run({ selector: 'svg', attributes: 'xmlns' })).toBe(
      '<svg><rect id="a" class="x" fill="#00ff00" stroke="#00ff00"/><rect id="b" fill="red" stroke="blue"/><circle id="c" class="x" fill="#00ff00"/></svg>',
    );
  });

  it('as-is: non-element matches are skipped without error', () => {
    expect(
      run(
        { selector: ':root', attributes: 'fill' },
        '<svg xmlns="http://www.w3.org/2000/svg" fill="red"><!-- c --><g fill="blue"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><!--c--><g fill="blue"/></svg>',
    );
  });

  it('as-is: fn returns null on missing params and an empty visitor otherwise', () => {
    const root = {
      type: 'root',
      children: [],
    };
    const info = /** @type {any} */ ({});
    const warned = withWarnSpy(() =>
      fn(/** @type {any} */ (root), /** @type {any} */ ({}), info),
    );
    expect(warned.result).toBeNull();
    expect(warned.calls).toEqual([WARNING]);
    expect(
      fn(
        /** @type {any} */ (root),
        /** @type {any} */ ({ selector: 'rect', attributes: 'id' }),
        info,
      ),
    ).toEqual({});
    expect(
      fn(
        /** @type {any} */ (root),
        /** @type {any} */ ({ selectors: [] }),
        info,
      ),
    ).toEqual({});
  });
});
