import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';
import { fn } from '../../plugins/addAttributesToSVGElement.js';

const NAME = 'addAttributesToSVGElement';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg">test</svg>';

/** @type {any} */
const ROOT = {};

/** @type {any} */
const callFn = fn;

/**
 * @param {string} input
 * @param {any} params
 * @returns {string}
 */
const run = (input, params) =>
  optimize(input, { plugins: [{ name: NAME, params }] }).data;

/**
 * @param {() => void} body
 * @returns {{ calls: unknown[][], result: unknown }}
 */
const captureError = (body) => {
  const original = console.error;
  /** @type {unknown[][]} */
  const calls = [];
  console.error = (/** @type {unknown[]} */ ...args) => {
    calls.push(args);
  };
  let result;
  try {
    result = body();
  } finally {
    console.error = original;
  }
  return { calls, result };
};

describe('addAttributesToSVGElement pin', () => {
  it('as-is: returns null and logs ENOCLS when no params are given', () => {
    const { calls, result } = captureError(() => callFn(ROOT, {}, ROOT));
    expect(result).toBeNull();
    expect(calls).toHaveLength(1);
    expect(String(calls[0][0])).toContain(
      'Error in plugin "addAttributesToSVGElement": absent parameters.',
    );
    expect(String(calls[0][0])).toContain('attributes: ["mySvg", "size-big"]');
  });

  it('as-is: returns null when attributes is not an array and attribute is falsy', () => {
    const { calls, result } = captureError(() =>
      callFn(ROOT, { attributes: 'x', attribute: '' }, ROOT),
    );
    expect(result).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('as-is: returns a visitor object with element.enter when attribute is given', () => {
    const { calls, result } = captureError(() =>
      callFn(ROOT, { attribute: 'a' }, ROOT),
    );
    expect(calls).toHaveLength(0);
    expect(Object.keys(/** @type {any} */ (result))).toEqual(['element']);
    expect(typeof (/** @type {any} */ (result).element.enter)).toBe('function');
  });

  it('as-is: empty attributes array is accepted and changes nothing', () => {
    expect(run(SVG, { attributes: [] })).toBe(SVG);
  });

  it('as-is: single string attribute is added without value', () => {
    expect(run(SVG, { attribute: 'data-icon' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon>test</svg>',
    );
  });

  it('as-is: multiple string attributes are added in order', () => {
    expect(run(SVG, { attributes: ['data-icon', 'className={classes}'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon className={classes}>test</svg>',
    );
  });

  it('as-is: existing attribute with a value is not overwritten by a string attribute', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="x">t</svg>';
    expect(run(input, { attribute: 'data-icon' })).toBe(input);
  });

  it('as-is: object attributes add key/value pairs', () => {
    expect(
      run(SVG, {
        attributes: [{ focusable: 'false' }, { 'data-image': 'icon' }],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" focusable="false" data-image="icon">test</svg>',
    );
  });

  it('as-is: single object attribute via params.attribute', () => {
    expect(run(SVG, { attribute: { id: 'main', class: 'big' } })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" id="main" class="big">test</svg>',
    );
  });

  it('as-is: object attribute does not overwrite an existing value', () => {
    const input = '<svg xmlns="http://www.w3.org/2000/svg" id="keep">t</svg>';
    expect(run(input, { attributes: [{ id: 'new', extra: 'y' }] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" id="keep" extra="y">t</svg>',
    );
  });

  it('as-is: object attribute with null value makes the stringifier throw', () => {
    expect(() => run(SVG, { attributes: [{ hidden: null }] })).toThrow(
      TypeError,
    );
  });

  it('as-is: mixed string and object attributes are applied in order', () => {
    expect(run(SVG, { attributes: ['first', { second: '2' }, 'third'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" first second="2" third>test</svg>',
    );
  });

  it('as-is: later entries do not replace earlier ones with the same key', () => {
    expect(run(SVG, { attributes: [{ id: 'one' }, { id: 'two' }, 'id'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" id="one">test</svg>',
    );
  });

  it('as-is: attributes array takes precedence over attribute', () => {
    expect(run(SVG, { attributes: ['a'], attribute: 'b' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" a>test</svg>',
    );
  });

  it('as-is: a truthy non-array attributes string is iterated per character', () => {
    expect(run(SVG, { attributes: 'ab', attribute: 'b' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" a b>test</svg>',
    );
  });

  it('as-is: attribute is used when attributes is absent', () => {
    expect(run(SVG, { attribute: 'b' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" b>test</svg>',
    );
  });

  it('as-is: nested svg elements are left untouched', () => {
    expect(
      run('<svg xmlns="http://www.w3.org/2000/svg"><svg/></svg>', {
        attributes: ['a', { b: '1' }],
      }),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" a b="1"><svg/></svg>');
  });

  it('as-is: non-svg root elements are left untouched', () => {
    const input = '<g xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></g>';
    expect(run(input, { attributes: ['a', { b: '1' }] })).toBe(input);
  });

  it('as-is: entries that are neither strings nor objects are ignored', () => {
    expect(run(SVG, { attributes: [1, true, undefined, 'ok'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" ok>test</svg>',
    );
  });

  it('as-is: a null entry throws because typeof null is object', () => {
    expect(() => run(SVG, { attributes: [null] })).toThrow(TypeError);
  });

  it('as-is: an array entry is treated as an object keyed by index', () => {
    expect(run(SVG, { attributes: [['x', 'y']] })).toBe(
      '<svg 0="x" 1="y" xmlns="http://www.w3.org/2000/svg">test</svg>',
    );
  });
});
