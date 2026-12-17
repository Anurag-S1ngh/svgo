import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, {
    plugins: ['removeUnusedNS'],
  }).data;

const SVG = 'xmlns="http://www.w3.org/2000/svg"';

describe('removeUnusedNS pin', () => {
  it('as-is: removes a single unused namespace', () => {
    expect(run(`<svg ${SVG} xmlns:test="http://a/"><g/></svg>`)).toBe(
      `<svg ${SVG}><g/></svg>`,
    );
  });

  it('as-is: svg without any xmlns: attributes is unchanged', () => {
    expect(run(`<svg ${SVG}><g/></svg>`)).toBe(`<svg ${SVG}><g/></svg>`);
  });

  it('as-is: keeps namespace used in a nested attribute', () => {
    const input = `<svg ${SVG} xmlns:test="http://a/"><g test:attr="v"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: keeps namespace used in a nested element name', () => {
    const input = `<svg ${SVG} xmlns:test="http://a/"><test:el/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: removes only the unused ones among several', () => {
    expect(
      run(
        `<svg ${SVG} xmlns:a="http://a/" xmlns:b="http://b/" xmlns:c="http://c/"><g b:x="1"/></svg>`,
      ),
    ).toBe(`<svg ${SVG} xmlns:b="http://b/"><g b:x="1"/></svg>`);
  });

  it('as-is: removes all unused namespaces', () => {
    expect(
      run(`<svg ${SVG} xmlns:a="http://a/" xmlns:b="http://b/"><g/></svg>`),
    ).toBe(`<svg ${SVG}><g/></svg>`);
  });

  it('as-is: element name namespace and attribute namespace both preserved', () => {
    const input = `<svg ${SVG} xmlns:a="http://a/" xmlns:b="http://b/"><a:el b:x="1"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: namespace used on the svg element itself is kept', () => {
    const input = `<svg ${SVG} xmlns:test="http://a/" test:attr="v"><g/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: an xmlns:x declaration does not count as usage of x', () => {
    expect(
      run(`<svg ${SVG} xmlns:x="http://x/"><g xmlns:y="http://y/"/></svg>`),
    ).toBe(`<svg ${SVG}><g xmlns:y="http://y/"/></svg>`);
  });

  it('as-is: nested xmlns:x declaration on child marks "xmlns" prefix only', () => {
    const input = `<svg ${SVG} xmlns:x="http://x/"><g xmlns:x="http://x2/"/></svg>`;
    expect(run(input)).toBe(`<svg ${SVG}><g xmlns:x="http://x2/"/></svg>`);
  });

  it('as-is: usage found in a deeply nested element', () => {
    const input = `<svg ${SVG} xmlns:xlink="http://www.w3.org/1999/xlink"><g><g><use xlink:href="#a"/></g></g></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: usage in a sibling after earlier elements still preserves', () => {
    const input = `<svg ${SVG} xmlns:a="http://a/" xmlns:b="http://b/"><g/><g b:x="1"/><a:el/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: later usage of an already used namespace is harmless', () => {
    const input = `<svg ${SVG} xmlns:a="http://a/"><g a:x="1"/><g a:y="2"/><a:el/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: names with several colons use only the first segment', () => {
    const input = `<svg ${SVG} xmlns:a="http://a/" xmlns:b="http://b/"><g a:b:c="1"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${SVG} xmlns:a="http://a/"><g a:b:c="1"/></svg>`,
    );
  });

  it('as-is: unused namespace on a non-root nested svg is not collected', () => {
    const input = `<svg ${SVG}><svg xmlns:z="http://z/"><g/></svg></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: nested svg using a root namespace preserves it', () => {
    const input = `<svg ${SVG} xmlns:a="http://a/"><svg a:x="1"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: nested svg xmlns:* attributes are not treated as root declarations', () => {
    expect(
      run(
        `<svg ${SVG} xmlns:a="http://a/"><svg xmlns:b="http://b/"><g/></svg></svg>`,
      ),
    ).toBe(`<svg ${SVG}><svg xmlns:b="http://b/"><g/></svg></svg>`);
  });

  it('as-is: non-svg root element is left untouched', () => {
    const input = `<root xmlns:a="http://a/"><g/></root>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: only xmlns is declared (no prefix) so nothing is collected', () => {
    const input = `<svg ${SVG}><g xmlns:q="http://q/"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: empty-prefix style attribute "xmlns:" is collected as empty name', () => {
    expect(run(`<svg ${SVG} xmlns:="http://e/"><g/></svg>`)).toBe(
      `<svg ${SVG}><g/></svg>`,
    );
  });

  it('as-is: namespace used only by a text-bearing element name', () => {
    const input = `<svg ${SVG} xmlns:a="http://a/"><a:t>hi</a:t></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: a svg with only a default xmlns and no children is unchanged', () => {
    const input = `<svg ${SVG}/>`;
    expect(run(input)).toBe(input);
  });
});
