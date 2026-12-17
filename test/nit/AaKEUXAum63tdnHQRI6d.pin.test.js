import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, {
    plugins: ['moveElemsAttrsToGroup'],
  }).data;

/**
 * @param {string} inner
 * @returns {string}
 */
const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

describe('moveElemsAttrsToGroup pin', () => {
  it('as-is: moves attributes shared by all children to the group', () => {
    expect(run(wrap('<g><rect fill="red"/><circle fill="red"/></g>'))).toBe(
      wrap('<g fill="red"><rect/><circle/></g>'),
    );
  });

  it('as-is: keeps attributes that are not common to all children', () => {
    expect(run(wrap('<g><rect fill="red"/><circle fill="blue"/></g>'))).toBe(
      wrap('<g><rect fill="red"/><circle fill="blue"/></g>'),
    );
  });

  it('as-is: moves only the common subset and leaves the rest', () => {
    expect(
      run(
        wrap(
          '<g><rect fill="red" stroke="blue" id="a"/><circle fill="red" stroke="green" id="a"/></g>',
        ),
      ),
    ).toBe(
      wrap(
        '<g fill="red"><rect stroke="blue" id="a"/><circle stroke="green" id="a"/></g>',
      ),
    );
  });

  it('as-is: ignores non-inheritable attributes even if common', () => {
    expect(run(wrap('<g><rect x="1" id="a"/><circle x="1" id="a"/></g>'))).toBe(
      wrap('<g><rect x="1" id="a"/><circle x="1" id="a"/></g>'),
    );
  });

  it('as-is: skips groups with a single child', () => {
    expect(run(wrap('<g><rect fill="red"/></g>'))).toBe(
      wrap('<g><rect fill="red"/></g>'),
    );
  });

  it('as-is: skips groups with no children', () => {
    expect(run(wrap('<g/>'))).toBe(wrap('<g/>'));
  });

  it('as-is: ignores non-group elements', () => {
    expect(run(wrap('<a><rect fill="red"/><circle fill="red"/></a>'))).toBe(
      wrap('<a><rect fill="red"/><circle fill="red"/></a>'),
    );
  });

  it('as-is: does nothing when a style element is present', () => {
    expect(
      run(
        wrap(
          '<style>.a{fill:blue}</style><g><rect fill="red"/><circle fill="red"/></g>',
        ),
      ),
    ).toBe(
      wrap(
        '<style>.a{fill:blue}</style><g><rect fill="red"/><circle fill="red"/></g>',
      ),
    );
  });

  it('as-is: overwrites an existing group attribute with the common value', () => {
    expect(
      run(wrap('<g fill="green"><rect fill="red"/><circle fill="red"/></g>')),
    ).toBe(wrap('<g fill="red"><rect/><circle/></g>'));
  });

  it('as-is: moves common transform of non-path children to the group', () => {
    expect(
      run(
        wrap(
          '<g><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
        ),
      ),
    ).toBe(wrap('<g transform="scale(2)"><rect/><circle/></g>'));
  });

  it('as-is: appends common transform to an existing group transform', () => {
    expect(
      run(
        wrap(
          '<g transform="translate(1)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
        ),
      ),
    ).toBe(wrap('<g transform="translate(1) scale(2)"><rect/><circle/></g>'));
  });

  it('as-is: keeps transform on children when every child is a path', () => {
    expect(
      run(
        wrap(
          '<g><path d="M0 0" transform="scale(2)" fill="red"/><path d="M1 1" transform="scale(2)" fill="red"/></g>',
        ),
      ),
    ).toBe(
      wrap(
        '<g fill="red"><path d="M0 0" transform="scale(2)"/><path d="M1 1" transform="scale(2)"/></g>',
      ),
    );
  });

  it('as-is: moves transform when only some children are paths', () => {
    expect(
      run(
        wrap(
          '<g><path d="M0 0" transform="scale(2)"/><rect transform="scale(2)"/></g>',
        ),
      ),
    ).toBe(wrap('<g transform="scale(2)"><path d="M0 0"/><rect/></g>'));
  });

  it('as-is: keeps transform on children when group has a filter', () => {
    expect(
      run(
        wrap(
          '<g filter="url(#f)"><rect transform="scale(2)" fill="red"/><circle transform="scale(2)" fill="red"/></g>',
        ),
      ),
    ).toBe(
      wrap(
        '<g filter="url(#f)" fill="red"><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
      ),
    );
  });

  it('as-is: keeps transform on children when group has a clip-path', () => {
    expect(
      run(
        wrap(
          '<g clip-path="url(#c)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
        ),
      ),
    ).toBe(
      wrap(
        '<g clip-path="url(#c)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
      ),
    );
  });

  it('as-is: keeps transform on children when group has a mask', () => {
    expect(
      run(
        wrap(
          '<g mask="url(#m)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
        ),
      ),
    ).toBe(
      wrap(
        '<g mask="url(#m)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g>',
      ),
    );
  });

  it('as-is: text children are ignored when computing common attributes', () => {
    expect(run(wrap('<g>text<rect fill="red"/><circle fill="red"/></g>'))).toBe(
      wrap('<g fill="red">text<rect/><circle/></g>'),
    );
  });

  it('as-is: a group with one element and one text child takes that element attributes', () => {
    expect(run(wrap('<g>text<rect fill="red"/></g>'))).toBe(
      wrap('<g fill="red">text<rect/></g>'),
    );
  });

  it('as-is: a group with only text-like children moves nothing', () => {
    expect(run(wrap('<g>a<!--c-->b</g>'))).toBe(wrap('<g>a<!--c-->b</g>'));
  });

  it('as-is: nested groups are processed bottom-up', () => {
    expect(
      run(
        wrap(
          '<g><g><rect fill="red"/><circle fill="red"/></g><g><rect fill="red"/><circle fill="red"/></g></g>',
        ),
      ),
    ).toBe(
      wrap('<g fill="red"><g><rect/><circle/></g><g><rect/><circle/></g></g>'),
    );
  });

  it('as-is: first child without inheritable attrs empties the common set', () => {
    expect(
      run(wrap('<g><rect/><circle fill="red"/><ellipse fill="red"/></g>')),
    ).toBe(wrap('<g><rect/><circle fill="red"/><ellipse fill="red"/></g>'));
  });
});
