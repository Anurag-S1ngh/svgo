import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: ['reusePaths'], js2svg: { pretty: false } }).data;

describe('reusePaths pin (exit handler)', () => {
  it('as-is: leaves distinct paths untouched and adds no defs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path d="M 1,2 L 3,4"/><path d="M 5,6 L 7,8"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path d="M 1,2 L 3,4"/><path d="M 5,6 L 7,8"/></svg>',
    );
  });

  it('as-is: ignores paths without a d attribute', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path/><path/><path id="a"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path/><path/><path id="a"/></svg>',
    );
  });

  it('as-is: replaces duplicate paths without ids using reuse-0 in a new defs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: moves the first path id to the defs path and keeps later ids on use', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path id="a" d="M 1,2 L 3,4"/><path id="b" d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="a"/></defs><use xlink:href="#a"/><use id="b" xlink:href="#a"/></svg>',
    );
  });

  it('as-is: uses a reuse id when the first id is referenced by xlink:href', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/><path id="a" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#a"/><use id="a" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: uses a reuse id when the first id is referenced by href', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use href="#a"/><path id="a" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use href="#a"/><use id="a" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: ignores bare #, non-fragment and missing hrefs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use href="#"/><use xlink:href="a"/><use/><path id="a" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="a"/></defs><use href="#"/><use xlink:href="a"/><use/><use xlink:href="#a"/><use xlink:href="#a"/></svg>',
    );
  });

  it('as-is: uses a reuse id when a stylesheet rule selects the id', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><style>#a{fill:red}</style><path id="a" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><style>#a{fill:red}</style><use id="a" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: keeps the id when the stylesheet selector differs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><style>.a{fill:red}</style><path id="a" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="a"/></defs><style>.a{fill:red}</style><use xlink:href="#a"/><use xlink:href="#a"/></svg>',
    );
  });

  it('as-is: groups paths by fill and stroke separately', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path fill="red" d="M 1,2 L 3,4"/><path fill="red" d="M 1,2 L 3,4"/><path stroke="blue" d="M 1,2 L 3,4"/><path stroke="blue" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path fill="red" d="M 1,2 L 3,4" id="reuse-0"/><path stroke="blue" d="M 1,2 L 3,4" id="reuse-1"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/><use xlink:href="#reuse-1"/><use xlink:href="#reuse-1"/><path d="M 1,2 L 3,4"/></svg>',
    );
  });

  it('as-is: copies fill, stroke and d to the defs path', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path fill="red" stroke="blue" d="M 1,2 L 3,4"/><path fill="red" stroke="blue" d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path fill="red" stroke="blue" d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: numbers several reusable paths sequentially', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path d="M 1,2 L 3,4"/><path d="M 5,6 L 7,8"/><path d="M 1,2 L 3,4"/><path d="M 5,6 L 7,8"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/><path d="M 5,6 L 7,8" id="reuse-1"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-1"/><use xlink:href="#reuse-0"/><use xlink:href="#reuse-1"/></svg>',
    );
  });

  it('as-is: only increments the reuse counter when a reuse id is generated', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use href="#a"/><path id="a" d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/><path id="z" d="M 5,6 L 7,8"/><path d="M 5,6 L 7,8"/><path d="M 9,9"/><path d="M 9,9"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/><path d="M 5,6 L 7,8" id="z"/><path d="M 9,9" id="reuse-1"/></defs><use href="#a"/><use id="a" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/><use xlink:href="#z"/><use xlink:href="#z"/><use xlink:href="#reuse-1"/><use xlink:href="#reuse-1"/></svg>',
    );
  });

  it('as-is: detaches an attribute-less path in existing defs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4"/></defs><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: detaches an id-only defs path and rewrites hrefs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path id="p" d="M 1,2 L 3,4"/></defs><use xlink:href="#p"/><use href="#p"/><use xlink:href="#p" href="#p"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use href="#reuse-0"/><use xlink:href="#reuse-0" href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: moves the id of an unreferenced defs path and detaches it', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path id="p" d="M 1,2 L 3,4"/></defs><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="p"/></defs><use xlink:href="#p"/></svg>',
    );
  });

  it('as-is: rewrites href attributes of references to a detached id-only defs path', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4"/><path id="q" d="M 1,2 L 3,4"/></defs><use xlink:href="#q"/><use href="#q" xlink:href="#q"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use href="#reuse-0" xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: skips non-element nodes while rewriting hrefs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4"/><path id="q" d="M 1,2 L 3,4"/></defs><g><use href="#q"/><!--c--></g><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><g><use href="#reuse-0"/><!--c--></g><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: converts a defs path with other attributes to use', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path transform="scale(2)" d="M 1,2 L 3,4"/></defs><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><use transform="scale(2)" xlink:href="#reuse-0"/><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: converts a defs path with id and other attributes to use', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path id="p" opacity="1" d="M 1,2 L 3,4"/></defs><use xlink:href="#p"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><use id="p" opacity="1" xlink:href="#reuse-0"/><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#p"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: converts a defs path with children to use', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4"><title>t</title></path></defs><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><use xlink:href="#reuse-0"><title>t</title></use><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: leaves existing defs alone without duplicates', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4"/></defs><path d="M 5,6 L 7,8"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4"/></defs><path d="M 5,6 L 7,8"/></svg>',
    );
  });

  it('as-is: fills an existing empty defs', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs/><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: keeps an existing xmlns:xlink declaration', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="urn:custom"><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="urn:custom"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: only handles the root svg exit and inserts defs there', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><svg><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><svg><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg></svg>',
    );
  });

  it('as-is: ignores defs that are not direct svg children', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><g><defs><path d="M 1,2 L 3,4"/></defs></g><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="M 1,2 L 3,4" id="reuse-0"/></defs><g><defs><use xlink:href="#reuse-0"/></defs></g><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: uses the first direct defs only', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs id="d1"/><defs id="d2"/><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs id="d1"><path d="M 1,2 L 3,4" id="reuse-0"/></defs><defs id="d2"/><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: treats an empty d attribute as a valid path', () => {
    const input =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><path d=""/><path d=""/></svg>';
    expect(run(input)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><path d="" id="reuse-0"/></defs><use xlink:href="#reuse-0"/><use xlink:href="#reuse-0"/></svg>',
    );
  });

  it('as-is: does nothing when the root is not svg', () => {
    const input =
      '<g xmlns="http://www.w3.org/2000/svg"><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></g>';
    expect(run(input)).toBe(
      '<g xmlns="http://www.w3.org/2000/svg"><path d="M 1,2 L 3,4"/><path d="M 1,2 L 3,4"/></g>',
    );
  });
});
