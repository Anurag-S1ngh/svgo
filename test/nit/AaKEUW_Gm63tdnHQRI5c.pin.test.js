import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} svg
 * @returns {string}
 */
const run = (svg) => optimize(svg, { plugins: ['removeOffCanvasPaths'] }).data;

describe('removeOffCanvasPaths pin', () => {
  it('as-is: removes a path fully outside the viewBox', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M200 200h10v10z"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });

  it('as-is: keeps a path whose M is inside the viewBox', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: keeps a path on the viewBox boundary (inclusive comparison)', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M100 100h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: keeps a path whose M is outside but which intersects the viewBox', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M-50 50h200v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: removes M outside on x only (y within range)', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M150 50h10v10z"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });

  it('as-is: removes M outside on y only (x within range)', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 -150h10v10z"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });

  it('as-is: removes M left of and above the viewBox', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 100 100"><path d="M0 0h5v5z"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 100 100"/>');
  });

  it('as-is: removes M below the viewBox', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 150h10v10z"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });

  it('as-is: a second M inside the viewBox keeps the path', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M200 200h10v10zM50 50h5v5z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: lowercase m is not treated as a visible M command', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="m200 200h10v10z"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });

  it('as-is: two-command path outside the viewBox gets closed and removed', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M200 200L300 300"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });

  it('as-is: elements with a transform are skipped, including children', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="translate(1)"><path d="M200 200h10v10z"/></g><path transform="scale(1)" d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: siblings outside a transformed group are still removed', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="scale(1)"><path d="M200 200h10v10z"/></g><path d="M200 200h10v10z"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="scale(1)"><path d="M200 200h10v10z"/></g></svg>',
    );
  });

  it('as-is: svg itself with a transform returns before path handling', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" transform="scale(1)"><path d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: uses width and height when viewBox is missing', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M200 200h10v10z"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>',
    );
  });

  it('as-is: width and height with px units are parsed', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100px" height="100px"><path d="M200 200h10v10z"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100px" height="100px"/>',
    );
  });

  it('as-is: viewBox wins over width and height', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 100 100"><path d="M200 200h10v10z"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 100 100"/>',
    );
  });

  it('as-is: only width without height leaves everything untouched', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100"><path d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: only height without width leaves everything untouched', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" height="100"><path d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: no viewBox, width or height leaves everything untouched', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: viewBox with commas and plus signs is normalized', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="+0,+0,+100,+100"><path d="M200 200h10v10z"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="+0,+0,+100,+100"/>',
    );
  });

  it('as-is: viewBox with a negative origin is honoured', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 50 50"><path d="M-75 -75h5v5z"/><path d="M0 0h5v5z"/></svg>';
    expect(run(svg)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 50 50"><path d="M-75 -75h5v5z"/></svg>',
    );
  });

  it('as-is: invalid viewBox (three values) disables removal', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100"><path d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: negative viewBox width is rejected so nothing is removed', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 -100 100"><path d="M200 200h10v10z"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: path without d attribute is left alone', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="red"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: non-path elements outside the viewBox are left alone', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="500" y="500" width="1" height="1"/></svg>';
    expect(run(svg)).toBe(svg);
  });

  it('as-is: nested svg does not redefine the viewBox', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><svg viewBox="0 0 1000 1000"><path d="M200 200h10v10z"/></svg></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><svg viewBox="0 0 1000 1000"/></svg>',
    );
  });

  it('as-is: paths nested in groups are removed too', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path d="M200 200h10v10z"/><path d="M5 5h10v10z"/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path d="M5 5h10v10z"/></g></svg>',
    );
  });

  it('as-is: empty d attribute is removed', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d=""/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>');
  });
});
