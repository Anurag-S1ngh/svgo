import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) => optimize(input, { plugins: ['removeUnusedNS'] }).data;

describe('removeUnusedNS pins', () => {
  it('as-is: removes a single unused namespace', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:test="http://example.com"><g/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>');
  });

  it('as-is: removes multiple unused namespaces', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b" xmlns:c="c"><g/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>');
  });

  it('as-is: keeps namespace used in a nested element name', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b"><a:foo/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><a:foo/></svg>',
    );
  });

  it('as-is: keeps namespace used in a nested element attribute', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="x" xmlns:b="b"><use xlink:href="#a"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="x"><use xlink:href="#a"/></svg>',
    );
  });

  it('as-is: keeps namespace used in an attribute of the svg element itself', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="x" xlink:title="t" xmlns:b="b"/>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="x" xlink:title="t"/>',
    );
  });

  it('as-is: keeps all namespaces when all are used', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b"><a:x b:y="1"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b"><a:x b:y="1"/></svg>',
    );
  });

  it('as-is: svg without any namespace declarations is untouched', () => {
    expect(run('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>',
    );
  });

  it('as-is: svg with no attributes at all is untouched', () => {
    expect(run('<svg><g/></svg>')).toBe('<svg><g/></svg>');
  });

  it('as-is: xmlns default declaration is not collected', () => {
    expect(
      run('<svg xmlns="http://www.w3.org/2000/svg"><xmlns:x/></svg>'),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><xmlns:x/></svg>');
  });

  it('as-is: nested svg with namespaces is not collected', () => {
    expect(
      run('<svg xmlns="http://www.w3.org/2000/svg"><svg xmlns:a="a"/></svg>'),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><svg xmlns:a="a"/></svg>');
  });

  it('as-is: namespace used only by a nested svg element name is kept', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b"><g><a:x/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><g><a:x/></g></svg>',
    );
  });

  it('as-is: element name usage of an undeclared prefix is ignored', () => {
    expect(run('<svg xmlns:a="a"><g xmlns:z="z"><z:x/></g></svg>')).toBe(
      '<svg><g xmlns:z="z"><z:x/></g></svg>',
    );
  });

  it('as-is: attribute with multiple colons only uses first segment', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b"><g a:b:c="1"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><g a:b:c="1"/></svg>',
    );
  });

  it('as-is: element name with multiple colons only uses first segment', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b"><a:b:c/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><a:b:c/></svg>',
    );
  });

  it('as-is: namespace used in a deeply nested element is kept', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><g><g><g><path a:d="1"/></g></g></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><g><g><g><path a:d="1"/></g></g></g></svg>',
    );
  });

  it('as-is: namespaces declared on nested elements are counted as attribute prefixes of xmlns', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a"><g xmlns:a="a2"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g xmlns:a="a2"/></svg>');
  });

  it('as-is: namespace declared on svg is kept when used before and removed when not', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b" xmlns:c="c" b:z="1"><a:x/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="a" xmlns:b="b" b:z="1"><a:x/></svg>',
    );
  });

  it('as-is: non-svg root element does not collect namespaces', () => {
    expect(run('<foo xmlns:a="a"><g/></foo>')).toBe(
      '<foo xmlns:a="a"><g/></foo>',
    );
  });

  it('as-is: stops tracking once every namespace has been used', () => {
    expect(run('<svg xmlns:a="a"><a:x/><g xmlns:a="b"/></svg>')).toBe(
      '<svg xmlns:a="a"><a:x/><g xmlns:a="b"/></svg>',
    );
  });

  it('as-is: svg only declaring unused namespaces loses them all', () => {
    expect(run('<svg xmlns:a="a" xmlns:b="b"/>')).toBe('<svg/>');
  });
});
