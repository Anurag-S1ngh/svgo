import { describe, expect, it, vi } from 'vitest';
import { optimize } from '../../lib/svgo.js';
import * as plugin from '../../plugins/addAttributesToSVGElement.js';

/**
 * @param {string} svg
 * @param {any} params
 * @returns {string}
 */
const run = (svg, params) =>
  optimize(svg, {
    plugins: [{ name: 'addAttributesToSVGElement', params }],
  }).data;

/** @type {any} */
const ROOT = {};
const INFO = { multipassCount: 0 };
const BASE = '<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>';

describe('addAttributesToSVGElement pin', () => {
  it('as-is: returns null and logs error when no params given', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(plugin.fn(ROOT, {}, INFO)).toBeNull();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(String(spy.mock.calls[0][0])).toContain(
        'Error in plugin "addAttributesToSVGElement": absent parameters.',
      );
    } finally {
      spy.mockRestore();
    }
  });

  it('as-is: empty attribute string is treated as absent', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(plugin.fn(ROOT, { attribute: '' }, INFO)).toBeNull();
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('as-is: non-array attributes without attribute returns null', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(
        plugin.fn(ROOT, { attributes: /** @type {any} */ ('foo') }, INFO),
      ).toBeNull();
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('as-is: valid params return a visitor with element.enter', () => {
    const visitor = plugin.fn(ROOT, { attribute: 'foo' }, INFO);
    expect(Object.keys(visitor ?? {})).toEqual(['element']);
    expect(typeof visitor?.element?.enter).toBe('function');
  });

  it('as-is: single string attribute is added without value', () => {
    expect(run(BASE, { attribute: 'mySvg' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" mySvg><g/></svg>',
    );
  });

  it('as-is: array of string attributes are added without value', () => {
    expect(run(BASE, { attributes: ['mySvg', 'size-big'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" mySvg size-big><g/></svg>',
    );
  });

  it('as-is: single object attribute adds key/value pairs', () => {
    expect(run(BASE, { attribute: { focusable: 'false', id: 'x' } })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" focusable="false" id="x"><g/></svg>',
    );
  });

  it('as-is: array of objects adds all key/value pairs', () => {
    expect(
      run(BASE, {
        attributes: [{ focusable: 'false' }, { 'data-image': 'icon' }],
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" focusable="false" data-image="icon"><g/></svg>',
    );
  });

  it('as-is: mixed strings and objects are processed in order', () => {
    expect(
      run(BASE, { attributes: ['a', { b: '1' }, 'c', { d: '2', e: '3' }] }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" a b="1" c d="2" e="3"><g/></svg>',
    );
  });

  it('as-is: attributes takes precedence over attribute', () => {
    expect(run(BASE, { attributes: ['one'], attribute: 'two' })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" one><g/></svg>',
    );
  });

  it('as-is: empty attributes array with attribute returns visitor that adds nothing', () => {
    expect(run(BASE, { attributes: [], attribute: 'two' })).toBe(BASE);
  });

  it('as-is: existing string attribute with a value is not overwritten', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" foo="bar"/>';
    expect(run(svg, { attribute: 'foo' })).toBe(svg);
  });

  it('as-is: existing object-key attribute is not overwritten', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" foo="bar"/>';
    expect(run(svg, { attribute: { foo: 'baz', other: 'x' } })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" foo="bar" other="x"/>',
    );
  });

  it('as-is: existing empty-string attribute is kept (not nullish)', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" foo=""/>';
    expect(run(svg, { attribute: { foo: 'baz' } })).toBe(svg);
  });

  it('as-is: object value null is assigned then stringifier throws', () => {
    expect(() => run(BASE, { attribute: { flag: null } })).toThrow(TypeError);
  });

  it('as-is: duplicated string attribute is added once', () => {
    expect(run(BASE, { attributes: ['dup', 'dup'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" dup><g/></svg>',
    );
  });

  it('as-is: later object does not override earlier assigned value', () => {
    expect(run(BASE, { attributes: [{ k: '1' }, { k: '2' }] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" k="1"><g/></svg>',
    );
  });

  it('as-is: nested svg elements are not modified', () => {
    expect(
      run('<svg xmlns="http://www.w3.org/2000/svg"><svg/></svg>', {
        attribute: 'top',
      }),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" top><svg/></svg>');
  });

  it('as-is: non-svg root element is not modified', () => {
    expect(run('<g/>', { attribute: 'foo' })).toBe('<g/>');
  });

  it('as-is: non-string, non-object attribute entries are ignored', () => {
    expect(run(BASE, { attributes: [42, true, undefined, 'ok'] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" ok><g/></svg>',
    );
  });

  it('as-is: empty-string entry in attributes array adds an empty-named attribute', () => {
    expect(run(BASE, { attributes: [''] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" ><g/></svg>',
    );
  });

  it('as-is: array entry is iterated as an object by index keys', () => {
    expect(run(BASE, { attributes: [['x', 'y']] })).toBe(
      '<svg 0="x" 1="y" xmlns="http://www.w3.org/2000/svg"><g/></svg>',
    );
  });

  it('as-is: null entry throws because typeof null is object', () => {
    expect(() => run(BASE, { attributes: [null] })).toThrow(TypeError);
  });
});
