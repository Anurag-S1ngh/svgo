import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: ['moveElemsAttrsToGroup'] }).data;

describe('moveElemsAttrsToGroup characterization', () => {
  it('as-is: moves a shared inheritable attribute from all children to the group', () => {
    expect(
      run(
        '<svg><g fill="red"><rect fill="red"/><circle fill="red"/></g></svg>',
      ),
    ).toBe('<svg><g fill="red"><rect/><circle/></g></svg>');
  });

  it('as-is: leaves a group with a single child untouched', () => {
    expect(run('<svg><g><rect/></g></svg>')).toBe('<svg><g><rect/></g></svg>');
  });

  it('as-is: leaves an empty group untouched', () => {
    expect(run('<svg><g></g></svg>')).toBe('<svg><g/></svg>');
  });

  it('as-is: keeps attributes that differ between children', () => {
    expect(
      run(
        '<svg><g fill="red"><rect fill="red"/><circle fill="blue"/></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red"><rect fill="red"/><circle fill="blue"/></g></svg>',
    );
  });

  it('as-is: moves only the attributes common to every element child', () => {
    expect(
      run(
        '<svg><g><rect fill="red" stroke="blue"/><circle fill="red"/></g></svg>',
      ),
    ).toBe('<svg><g fill="red"><rect stroke="blue"/><circle/></g></svg>');
  });

  it('as-is: keeps transform on children when every child is a path', () => {
    expect(
      run(
        '<svg><g><path transform="scale(2)" fill="red"/><path transform="scale(2)" fill="red"/></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red"><path transform="scale(2)"/><path transform="scale(2)"/></g></svg>',
    );
  });

  it('as-is: moves a common transform to the group when children are not all paths', () => {
    expect(
      run(
        '<svg><g><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
      ),
    ).toBe('<svg><g transform="scale(2)"><rect/><circle/></g></svg>');
  });

  it('as-is: appends the common transform to an existing group transform', () => {
    expect(
      run(
        '<svg><g transform="rotate(5)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
      ),
    ).toBe('<svg><g transform="rotate(5) scale(2)"><rect/><circle/></g></svg>');
  });

  it('as-is: keeps child transforms when the group has a filter', () => {
    expect(
      run(
        '<svg><g filter="url(#f)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
      ),
    ).toBe(
      '<svg><g filter="url(#f)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
    );
  });

  it('as-is: keeps child transforms when the group has a clip-path', () => {
    expect(
      run(
        '<svg><g clip-path="url(#c)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
      ),
    ).toBe(
      '<svg><g clip-path="url(#c)"><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
    );
  });

  it('as-is: keeps child transforms when the group has a mask but still moves other attributes', () => {
    expect(
      run(
        '<svg><g mask="url(#m)"><rect transform="scale(2)" fill="red"/><circle transform="scale(2)" fill="red"/></g></svg>',
      ),
    ).toBe(
      '<svg><g mask="url(#m)" fill="red"><rect transform="scale(2)"/><circle transform="scale(2)"/></g></svg>',
    );
  });

  it('as-is: does nothing when a style element is present', () => {
    expect(
      run(
        '<svg><style>rect{fill:red}</style><g><rect fill="red"/><circle fill="red"/></g></svg>',
      ),
    ).toBe(
      '<svg><style>rect{fill:red}</style><g><rect fill="red"/><circle fill="red"/></g></svg>',
    );
  });

  it('as-is: ignores text nodes between element children', () => {
    expect(
      run('<svg><g>text1<rect fill="red"/>text2<circle fill="red"/></g></svg>'),
    ).toBe('<svg><g fill="red">text1<rect/>text2<circle/></g></svg>');
  });

  it('as-is: ignores comment nodes between element children', () => {
    expect(
      run('<svg><g><!--c--><rect fill="red"/><circle fill="red"/></g></svg>'),
    ).toBe('<svg><g fill="red"><!--c--><rect/><circle/></g></svg>');
  });

  it('as-is: computes common attributes from the single element child next to text', () => {
    expect(run('<svg><g><rect fill="red"/>text</g></svg>')).toBe(
      '<svg><g fill="red"><rect/>text</g></svg>',
    );
  });

  it('as-is: processes nested groups from the inside out', () => {
    expect(
      run(
        '<svg><g><g fill="red"><rect/></g><g fill="red"><rect/></g></g></svg>',
      ),
    ).toBe('<svg><g fill="red"><g><rect/></g><g><rect/></g></g></svg>');
  });

  it('as-is: moves nothing when the second child lacks the attribute', () => {
    expect(run('<svg><g><rect fill="red"/><circle/></g></svg>')).toBe(
      '<svg><g><rect fill="red"/><circle/></g></svg>',
    );
  });

  it('as-is: moves any inheritable attribute and leaves non-inheritable ones, even when ids match', () => {
    expect(
      run(
        '<svg><g id="a" foo="x"><rect id="b" foo="x" fill="red"/><circle id="b" foo="x" fill="red"/></g></svg>',
      ),
    ).toBe(
      '<svg><g id="a" foo="x" fill="red"><rect id="b" foo="x"/><circle id="b" foo="x"/></g></svg>',
    );
  });

  it('as-is: moves transform when children mix paths and non-paths', () => {
    expect(
      run(
        '<svg><g><path transform="scale(2)"/><rect transform="scale(2)"/></g></svg>',
      ),
    ).toBe('<svg><g transform="scale(2)"><path/><rect/></g></svg>');
  });

  it('as-is: moves attributes out of grandchild groups that share them', () => {
    expect(
      run(
        '<svg><g><g><rect fill="red"/><rect fill="red"/></g><g><rect fill="red"/><rect fill="red"/></g></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red"><g><rect/><rect/></g><g><rect/><rect/></g></g></svg>',
    );
  });

  it('as-is: overrides group attributes with the common child values', () => {
    expect(
      run(
        '<svg><g fill="blue" stroke="x"><rect fill="red" stroke="y" opacity="1"/><circle fill="red" stroke="y" opacity="1"/></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red" stroke="y"><rect opacity="1"/><circle opacity="1"/></g></svg>',
    );
  });

  it('as-is: keeps attribute order stable regardless of child attribute order', () => {
    expect(
      run(
        '<svg><g><rect fill="red" stroke="blue"/><circle stroke="blue" fill="red"/><ellipse fill="red" stroke="blue"/></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red" stroke="blue"><rect/><circle/><ellipse/></g></svg>',
    );
  });

  it('as-is: handles several sibling groups independently', () => {
    expect(
      run(
        '<svg><g><rect fill="red"/><circle fill="red"/></g><g><rect stroke="a"/><circle stroke="a"/></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red"><rect/><circle/></g><g stroke="a"><rect/><circle/></g></svg>',
    );
  });
});
