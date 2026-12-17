import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const SODI = 'http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd';
const INK = 'http://www.inkscape.org/namespaces/inkscape';

/**
 * @param {string} input
 * @param {object=} params
 * @returns {string}
 */
const run = (input, params) =>
  optimize(input, {
    plugins: [
      params ? { name: 'removeEditorsNSData', params } : 'removeEditorsNSData',
    ],
  }).data;

describe('removeEditorsNSData pin', () => {
  it('as-is: removes editor xmlns declaration, prefixed attributes and elements', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="${SODI}"><sodipodi:namedview/><path sodipodi:nodetypes="cccc" d="M0 0"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
    );
  });

  it('as-is: handles several editor namespaces at once', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="${SODI}" xmlns:inkscape="${INK}"><sodipodi:namedview inkscape:zoom="1"/><g inkscape:label="a" id="x"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g id="x"/></svg>',
    );
  });

  it('as-is: keeps non-editor namespace declarations and their usage', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:foo="http://example.com/foo"><foo:bar foo:baz="1"/><path foo:attr="2"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: keeps xmlns:xlink and xlink attributes', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: leaves attributes whose prefix is unknown even if colon present', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:other="http://example.com/o" xmlns:sodipodi="${SODI}"><path other:attr="1" sodipodi:x="2" d="M0 0"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:other="http://example.com/o"><path other:attr="1" d="M0 0"/></svg>',
    );
  });

  it('as-is: leaves unprefixed elements and attributes alone', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="${SODI}"><g id="a" class="b"><path d="M0 0"/></g></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g id="a" class="b"><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: svg without xmlns prefixes is unchanged', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
    expect(run(input)).toBe(input);
  });

  it('as-is: elements with unknown prefix are kept', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:unknown="http://example.com/u" xmlns:sodipodi="${SODI}"><unknown:el a="1"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:unknown="http://example.com/u"><unknown:el a="1"/></svg>',
    );
  });

  it('as-is: removes element together with its children', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="${SODI}"><sodipodi:namedview><path d="M0 0"/></sodipodi:namedview><rect/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>',
    );
  });

  it('as-is: prefix collected on svg only; non-svg element declaration is ignored', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><g xmlns:sodipodi="${SODI}" sodipodi:x="1"><sodipodi:el/></g></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: nested svg declaring editor prefix is processed', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><svg xmlns:sodipodi="${SODI}" sodipodi:a="1"><sodipodi:el/><path/></svg></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><svg><path/></svg></svg>',
    );
  });

  it('as-is: prefix declared on nested svg is dropped there and later non-editor siblings stay', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:o="http://example.com/o"><svg xmlns:sodipodi="${SODI}"/><path o:a="1"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:o="http://example.com/o"><svg/><path o:a="1"/></svg>',
    );
  });

  it('as-is: attribute removed on svg root with the same prefix', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="${SODI}" sodipodi:docname="a.svg" width="1"/>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1"/>',
    );
  });

  it('as-is: attribute names with multiple colons use first segment as prefix', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:other="http://example.com/o" xmlns:sodipodi="${SODI}"><path sodipodi:a:b="1" other:a:b="2"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:other="http://example.com/o"><path other:a:b="2"/></svg>',
    );
  });

  it('as-is: additionalNamespaces extends the default list', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:custom="http://example.com/custom" xmlns:sodipodi="${SODI}"><custom:el/><path custom:a="1" sodipodi:b="2"/></svg>`;
    expect(
      run(input, { additionalNamespaces: ['http://example.com/custom'] }),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path/></svg>');
  });

  it('as-is: custom namespace is kept without additionalNamespaces', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:custom="http://example.com/custom"><custom:el/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: non-array additionalNamespaces is ignored', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:custom="http://example.com/custom"><custom:el/></svg>`;
    expect(
      run(input, { additionalNamespaces: 'http://example.com/custom' }),
    ).toBe(input);
  });

  it('as-is: empty additionalNamespaces still uses defaults', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="${SODI}"><sodipodi:el/></svg>`;
    expect(run(input, { additionalNamespaces: [] })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
  });

  it('as-is: plain xmlns attribute is never removed even if value is editor namespace', () => {
    const input = `<svg xmlns="${SODI}"><path/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: same editor namespace under two prefixes removes both', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="${SODI}" xmlns:b="${SODI}"><a:x/><b:y/><path a:p="1" b:q="2"/></svg>`;
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path/></svg>',
    );
  });
});
