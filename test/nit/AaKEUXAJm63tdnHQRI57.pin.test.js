import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) => optimize(input, { plugins: ['reusePaths'] }).data;

describe('reusePaths pinned behaviour', () => {
  it('leaves an svg without paths untouched', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>',
    );
  });

  it('leaves a single path untouched', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>',
    );
  });

  it('as-is: ignores paths without a d attribute', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path/><path/><path d="M0 0"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path/><path/><path d="M0 0"/></svg>',
    );
  });

  it('converts duplicated paths into uses of a new defs path', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('reuses the id of the first path when it is free', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path id="p" d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="p"/></defs><use xlink:href="#p"/><use xlink:href="#p"/></svg>',
    );
  });

  it('generates a new id when a use references the first id via href', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path id="p" d="M0 0h1"/><path d="M0 0h1"/><use href="#p"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use id="p" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/><use href="#p"/></svg>',
    );
  });

  it('generates a new id when a use references the first id via xlink:href', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path id="p" d="M0 0h1"/><path d="M0 0h1"/><use xlink:href="#p"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use id="p" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/><use xlink:href="#p"/></svg>',
    );
  });

  it('generates a new id when a stylesheet rule selects the first id', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>#p{fill:red}</style><path id="p" d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><style>#p{fill:red}</style><use id="p" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: a comma selector group still counts as a #id rule', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>#p, .c{fill:red}</style><path id="p" d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><style>#p, .c{fill:red}</style><use id="p" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('keeps the id when stylesheet rules select something else', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>.c{fill:red}</style><path id="p" d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="p"/></defs><style>.c{fill:red}</style><use xlink:href="#p"/><use xlink:href="#p"/></svg>',
    );
  });

  it('as-is: ignores empty, non-fragment and missing hrefs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path id="p" d="M0 0h1"/><path d="M0 0h1"/><use href="#"/><use href="p"/><use xlink:href="q"/><use/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="p"/></defs><use xlink:href="#p"/><use xlink:href="#p"/><use href="#"/><use href="p"/><use xlink:href="q"/><use/></svg>',
    );
  });

  it('as-is: hrefs on non-use elements do not protect the id', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a href="#p"/><path id="p" d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="p"/></defs><a href="#p"/><use xlink:href="#p"/><use xlink:href="#p"/></svg>',
    );
  });

  it('groups by d, fill and stroke and numbers generated ids', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/><path d="M0 0h1"/><path d="M0 0h2" fill="red"/><path d="M0 0h2" fill="red"/><path d="M0 0h3" stroke="blue"/><path d="M0 0h3" stroke="blue"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/><path fill="red" d="M0 0h2" id="reuse-1"/><path stroke="blue" d="M0 0h3" id="reuse-2"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/><use xlink:href="#reuse-1"/><use xlink:href="#reuse-1"/><use xlink:href="#reuse-2"/><use xlink:href="#reuse-2"/></svg>',
    );
  });

  it('copies fill, stroke and d from the first path only', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" stroke="blue" stroke-width="2"/><path d="M0 0h1" fill="red" stroke="blue" transform="scale(2)"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path fill="red" stroke="blue" d="M0 0h1" id="reuse-0"/></defs><use stroke-width="2" xlink:href="#reuse-0"/><use transform="scale(2)" xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: an empty fill attribute is copied to the reusable path', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill=""/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path fill="" d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: the first path id is dropped, later path ids are kept', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/><path id="z" d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use id="z" xlink:href="#reuse-0"/></svg>',
    );
  });

  it('keeps the first id of each group independently', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><path id="a" d="M0 0h1"/><path id="b" d="M0 0h1"/><path id="c" d="M0 0h2"/><path d="M0 0h2"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="a"/><path d="M0 0h2" id="c"/></defs><use xlink:href="#a"/><use id="b" xlink:href="#a"/><use xlink:href="#c"/><use xlink:href="#c"/></svg>',
    );
  });

  it('appends to an existing direct-child defs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><circle id="c" r="1"/></defs><path d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><circle id="c" r="1"/><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: ignores defs that are not direct children of svg', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><g><defs><circle id="c" r="1"/></defs></g><path d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><g><defs><circle id="c" r="1"/></defs></g><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('uses the first direct-child defs when there are several', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs/><defs><circle id="c" r="1"/></defs><path d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><defs><circle id="c" r="1"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('does not duplicate an existing xmlns:xlink', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path d="M0 0h1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: only the root svg exit processes paths of nested svg', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><svg><path d="M0 0h1"/><path d="M0 0h1"/></svg></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><svg><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg></svg>',
    );
  });

  it('detaches an emptied defs path', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><path d="M0 0h1"/></defs><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('detaches an id-only defs path and rewrites href and xlink:href', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path id="a" d="M0 0h1"/></defs><use xlink:href="#a"/><use href="#a" x="1"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use href="#reuse-0" x="1"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: an id-only defs path referenced by a use gets a generated id', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path id="a" d="M0 0h1"/></defs><path d="M0 0h1"/><use xlink:href="#a"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: rewrites both href attributes on a single element', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path id="a" d="M0 0h1"/></defs><use href="#a"/><use xlink:href="#a" href="#a"/><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M0 0h1" id="reuse-0"/></defs><use href="#reuse-0"/><use xlink:href="#reuse-0" href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('converts a defs path with other attributes into a use', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="a" d="M0 0h1" transform="scale(2)"/></defs><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><use transform="scale(2)" xlink:href="#a"/><path d="M0 0h1" id="a"/></defs><use xlink:href="#a"/></svg>',
    );
  });

  it('converts a defs path with children into a use', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><path d="M0 0h1"><title>t</title></path></defs><path d="M0 0h1"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><use xlink:href="#reuse-0"><title>t</title></use><path d="M0 0h1" id="reuse-0"/></defs><use xlink:href="#reuse-0"/></svg>',
    );
  });
});
