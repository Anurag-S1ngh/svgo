import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} attrs
 * @param {string} body
 * @returns {string}
 */
const svg = (attrs, body) =>
  body === '' ? `<svg ${attrs} ${NS}/>` : `<svg ${attrs} ${NS}>${body}</svg>`;

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: [{ name: 'removeOffCanvasPaths' }] }).data;

const OFF = 'M200 200h5v5z';

describe('removeOffCanvasPaths pin (plugins/removeOffCanvasPaths.js)', () => {
  it('as-is: removes paths outside viewBox and keeps inside ones', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M10 10 h 80 v 80 h -80 z"/>' +
        '<path d="M10 -90 h 80 v 80 h -80 z"/>' +
        '<path d="M110 10 h 80 v 80 h -80 z"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<path d="M10 10 h 80 v 80 h -80 z"/>'),
    );
  });

  it('as-is: falls back to width/height when viewBox is missing', () => {
    const input = svg(
      'width="100" height="100"',
      `<path d="M10 10h5"/><path d="${OFF}"/>`,
    );
    expect(run(input)).toBe(
      svg('width="100" height="100"', '<path d="M10 10h5"/>'),
    );
  });

  it('as-is: width/height with px units are accepted', () => {
    const input = svg(
      'width="50px" height="50px"',
      '<path d="M60 60h5v5z"/><path d="M10 10h5v5z"/>',
    );
    expect(run(input)).toBe(
      svg('width="50px" height="50px"', '<path d="M10 10h5v5z"/>'),
    );
  });

  it('as-is: viewBox takes precedence over width/height', () => {
    const input = svg(
      'viewBox="0 0 100 100" width="10" height="10"',
      `<path d="M50 50h5"/><path d="${OFF}"/>`,
    );
    expect(run(input)).toBe(
      svg(
        'viewBox="0 0 100 100" width="10" height="10"',
        '<path d="M50 50h5"/>',
      ),
    );
  });

  it('as-is: keeps everything when there is no viewBox, width or height', () => {
    const input = svg('', `<path d="${OFF}"/>`).replace('<svg  ', '<svg ');
    expect(run(input)).toBe(input);
  });

  it('as-is: keeps everything when only width is present', () => {
    const input = svg('width="100"', `<path d="${OFF}"/>`);
    expect(run(input)).toBe(input);
  });

  it('as-is: keeps everything when width has an unsupported unit', () => {
    const input = svg('width="10em" height="10"', `<path d="${OFF}"/>`);
    expect(run(input)).toBe(input);
  });

  it('as-is: keeps everything when viewBox has fewer than 4 values', () => {
    const input = svg('viewBox="0 0 100"', `<path d="${OFF}"/>`);
    expect(run(input)).toBe(input);
  });

  it('as-is: keeps everything when viewBox width is negative', () => {
    const input = svg('viewBox="0 0 -100 100"', `<path d="${OFF}"/>`);
    expect(run(input)).toBe(input);
  });

  it('as-is: normalizes commas, plus signs, px and extra whitespace in viewBox', () => {
    expect(
      run(
        svg(
          'viewBox="+0,+0,100px,100px"',
          `<path d="${OFF}"/><path d="M5 5h5"/>`,
        ),
      ),
    ).toBe(svg('viewBox="+0,+0,100px,100px"', '<path d="M5 5h5"/>'));
    expect(
      run(svg('viewBox="  0   0 ,  100 100  "', `<path d="${OFF}"/>`)),
    ).toBe(svg('viewBox="  0   0 ,  100 100  "', ''));
  });

  it('as-is: supports decimal viewBox values without leading digit', () => {
    const input = svg(
      'viewBox=".5 .5 100 100"',
      `<path d="${OFF}"/><path d="M.6 .6h1"/>`,
    );
    expect(run(input)).toBe(
      svg('viewBox=".5 .5 100 100"', '<path d="M.6 .6h1"/>'),
    );
  });

  it('as-is: supports negative viewBox origin', () => {
    const input = svg(
      'viewBox="-50 -50 100 100"',
      '<path d="M-60 -60h5v5z"/><path d="M-40 -40h5v5z"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="-50 -50 100 100"', '<path d="M-40 -40h5v5z"/>'),
    );
  });

  it('as-is: ignores viewBox of a nested svg element', () => {
    const input = `<svg ${NS}><svg viewBox="0 0 100 100"><path d="${OFF}"/></svg><path d="${OFF}"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: an svg with a transform skips its children', () => {
    const input = svg(
      'viewBox="0 0 100 100" transform="scale(2)"',
      `<path d="${OFF}"/>`,
    );
    expect(run(input)).toBe(input);
  });

  it('as-is: elements with a transform, and their children, are kept', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      `<path d="${OFF}" transform="translate(1)"/>` +
        `<g transform="scale(1)"><path d="${OFF}"/></g>` +
        `<g><path d="${OFF}"/></g>`,
    );
    expect(run(input)).toBe(
      svg(
        'viewBox="0 0 100 100"',
        `<path d="${OFF}" transform="translate(1)"/>` +
          `<g transform="scale(1)"><path d="${OFF}"/></g><g/>`,
      ),
    );
  });

  it('as-is: ignores paths without d and non-path elements', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path fill="red"/><rect x="500" width="1" height="1"/>',
    );
    expect(run(input)).toBe(input);
  });

  it('as-is: removes a path with empty d', () => {
    expect(run(svg('viewBox="0 0 100 100"', '<path d=""/>'))).toBe(
      svg('viewBox="0 0 100 100"', ''),
    );
  });

  it('as-is: a path whose M is inside the viewBox is kept even if it extends outside', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M50 50L500 500"/><path d="M-50 150L500 150"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<path d="M50 50L500 500"/>'),
    );
  });

  it('as-is: viewBox edges are inclusive for the M check', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M0 0h1"/><path d="M100 100h1"/>' +
        '<path d="M100.1 100h1v1z"/><path d="M-0.1 0h-1v1z"/>' +
        '<path d="M0 100.1h1v1z"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<path d="M0 0h1"/><path d="M100 100h1"/>'),
    );
  });

  it('as-is: any M subpath inside the viewBox keeps the whole path', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M200 200h5v5zM50 50h5"/><path d="M200 200h5v5zM250 250h5"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<path d="M200 200h5v5zM50 50h5"/>'),
    );
  });

  it('as-is: lowercase m is not treated as a visible start point', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="m200 200h5v5z"/><path d="m50 50h5v5z"/><path d="m-50 50h200v5z"/>',
    );
    expect(run(input)).toBe(
      svg(
        'viewBox="0 0 100 100"',
        '<path d="m50 50h5v5z"/><path d="m-50 50h200v5z"/>',
      ),
    );
  });

  it('as-is: two-command paths are closed before the intersection test', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M200 200L300 300"/><path d="M-50 50L150 50"/>' +
        '<path d="M200 -50 L300 50"/>',
    );
    expect(run(input)).toBe(svg('viewBox="0 0 100 100"', ''));
  });

  it('as-is: single-command and Z-only paths outside the viewBox are removed', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M200 200"/><path d="M-50 50"/><path d="M200 200Z"/><path d="M50 50Z"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<path d="M50 50Z"/>'),
    );
  });

  it('as-is: curves outside the viewBox are removed, crossing curves are kept', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      '<path d="M200 200C250 250 300 300 350 350"/>' +
        '<path d="M-200 50C-100 50 -100 50 -50 50"/>' +
        '<path d="M-50 50C0 0 100 100 150 50"/>',
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<path d="M-50 50C0 0 100 100 150 50"/>'),
    );
  });

  it('as-is: zero-sized viewBox keeps only the path starting at the origin', () => {
    const input = svg(
      'viewBox="0 0 0 0"',
      `<path d="${OFF}"/><path d="M0 0h1"/>`,
    );
    expect(run(input)).toBe(svg('viewBox="0 0 0 0"', '<path d="M0 0h1"/>'));
  });

  it('as-is: removes off-canvas paths nested in groups and keeps visible ones', () => {
    const input = svg(
      'viewBox="0 0 100 100"',
      `<g><path d="${OFF}"/><path d="M5 5"/></g>`,
    );
    expect(run(input)).toBe(
      svg('viewBox="0 0 100 100"', '<g><path d="M5 5"/></g>'),
    );
  });
});
