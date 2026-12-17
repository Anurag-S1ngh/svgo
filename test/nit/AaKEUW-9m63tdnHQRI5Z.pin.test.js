import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: [{ name: 'collapseGroups' }] }).data;

describe('collapseGroups pin (as-is)', () => {
  it('as-is: group directly under root is left untouched', () => {
    expect(run('<g fill="red"><path d="M0 0"/></g>')).toBe(
      '<g fill="red"><path d="M0 0"/></g>',
    );
  });

  it('as-is: group inside switch is left untouched', () => {
    expect(run('<svg><switch><g><path d="M0 0"/></g></switch></svg>')).toBe(
      '<svg><switch><g><path d="M0 0"/></g></switch></svg>',
    );
  });

  it('as-is: non-group elements are left untouched', () => {
    expect(run('<svg><a fill="red"><path d="M0 0"/></a></svg>')).toBe(
      '<svg><a fill="red"><path d="M0 0"/></a></svg>',
    );
  });

  it('as-is: empty group with attributes is kept', () => {
    expect(run('<svg><g fill="red"></g></svg>')).toBe(
      '<svg><g fill="red"/></svg>',
    );
  });

  it('as-is: group without attributes is replaced by its children', () => {
    expect(run('<svg><g><path d="M0 0"/><circle r="1"/></g></svg>')).toBe(
      '<svg><path d="M0 0"/><circle r="1"/></svg>',
    );
  });

  it('as-is: group without attributes unwraps text children', () => {
    expect(run('<svg><g>text</g></svg>')).toBe('<svg>text</svg>');
  });

  it('as-is: attributes move to single child and group collapses', () => {
    expect(run('<svg><g fill="red"><path d="M0 0"/></g></svg>')).toBe(
      '<svg><path d="M0 0" fill="red"/></svg>',
    );
  });

  it('as-is: nested groups collapse bottom-up', () => {
    expect(run('<svg><g><g attr1="val1"><path d="M0 0"/></g></g></svg>')).toBe(
      '<svg><path d="M0 0" attr1="val1"/></svg>',
    );
  });

  it('as-is: group with attributes and several children is kept', () => {
    expect(
      run('<svg><g fill="red"><path d="M0 0"/><circle r="1"/></g></svg>'),
    ).toBe('<svg><g fill="red"><path d="M0 0"/><circle r="1"/></g></svg>');
  });

  it('as-is: single text child with group attributes is kept', () => {
    expect(run('<svg><g fill="red">text</g></svg>')).toBe(
      '<svg><g fill="red">text</g></svg>',
    );
  });

  it('as-is: child with id blocks attribute move', () => {
    expect(run('<svg><g fill="red"><path id="a" d="M0 0"/></g></svg>')).toBe(
      '<svg><g fill="red"><path id="a" d="M0 0"/></g></svg>',
    );
  });

  it('as-is: filter attribute on group blocks attribute move', () => {
    expect(run('<svg><g filter="url(#f)"><path d="M0 0"/></g></svg>')).toBe(
      '<svg><g filter="url(#f)"><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: filter from stylesheet blocks attribute move', () => {
    expect(
      run(
        '<svg><style>g{filter:url(#f)}</style><g fill="red"><path d="M0 0"/></g></svg>',
      ),
    ).toBe(
      '<svg><style>g{filter:url(#f)}</style><g fill="red"><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: filter from inline style blocks attribute move', () => {
    expect(
      run('<svg><g style="filter:url(#f)"><path d="M0 0"/></g></svg>'),
    ).toBe('<svg><g style="filter:url(#f)"><path d="M0 0"/></g></svg>');
  });

  it('as-is: class on both group and child blocks attribute move', () => {
    expect(run('<svg><g class="a"><path class="b" d="M0 0"/></g></svg>')).toBe(
      '<svg><g class="a"><path class="b" d="M0 0"/></g></svg>',
    );
  });

  it('as-is: class on the group only is moved to the child', () => {
    expect(run('<svg><g class="a"><path d="M0 0"/></g></svg>')).toBe(
      '<svg><path d="M0 0" class="a"/></svg>',
    );
  });

  it('as-is: clip-path or mask on group blocks move to non-group child', () => {
    expect(run('<svg><g clip-path="url(#c)"><path d="M0 0"/></g></svg>')).toBe(
      '<svg><g clip-path="url(#c)"><path d="M0 0"/></g></svg>',
    );
    expect(run('<svg><g mask="url(#c)"><path d="M0 0"/></g></svg>')).toBe(
      '<svg><g mask="url(#c)"><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: clip-path group with group child and no transforms moves', () => {
    expect(
      run('<svg><g clip-path="url(#c)"><g><path d="M0 0"/></g></g></svg>'),
    ).toBe('<svg><g clip-path="url(#c)"><path d="M0 0"/></g></svg>');
    expect(
      run(
        '<svg><g mask="url(#m)"><g fill="red"><path d="M0 0"/></g></g></svg>',
      ),
    ).toBe('<svg><g mask="url(#m)"><path d="M0 0" fill="red"/></g></svg>');
  });

  it('as-is: clip-path with transform on either group blocks move', () => {
    expect(
      run(
        '<svg><g clip-path="url(#c)" transform="scale(2)"><g><path d="M0 0"/></g></g></svg>',
      ),
    ).toBe(
      '<svg><g clip-path="url(#c)" transform="scale(2)"><path d="M0 0"/></g></svg>',
    );
    expect(
      run(
        '<svg><g clip-path="url(#c)"><g transform="scale(2)"><path d="M0 0"/></g></g></svg>',
      ),
    ).toBe(
      '<svg><g clip-path="url(#c)"><path d="M0 0" transform="scale(2)"/></g></svg>',
    );
  });

  it('as-is: animated attribute on the child blocks the move', () => {
    expect(
      run(
        '<svg><g fill="red"><path d="M0 0"><animate attributeName="fill" to="blue"/></path></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red"><path d="M0 0"><animate attributeName="fill" to="blue"/></path></g></svg>',
    );
  });

  it('as-is: animated attribute is searched in deeper descendants', () => {
    expect(
      run(
        '<svg><g fill="red"><g><path d="M0 0"><set attributeName="fill" to="blue"/></path></g></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red"><path d="M0 0"><set attributeName="fill" to="blue"/></path></g></svg>',
    );
  });

  it('as-is: animation of another attribute or non-animation element is ignored', () => {
    expect(
      run(
        '<svg><g fill="red"><path d="M0 0"><animate attributeName="stroke" to="blue"/></path></g></svg>',
      ),
    ).toBe(
      '<svg><path d="M0 0" fill="red"><animate attributeName="stroke" to="blue"/></path></svg>',
    );
    expect(
      run(
        '<svg><g fill="red"><path d="M0 0"><title attributeName="fill"/></path></g></svg>',
      ),
    ).toBe(
      '<svg><path d="M0 0" fill="red"><title attributeName="fill"/></path></svg>',
    );
  });

  it('as-is: transforms are concatenated, group first', () => {
    expect(
      run(
        '<svg><g transform="scale(2)"><path transform="translate(1)" d="M0 0"/></g></svg>',
      ),
    ).toBe('<svg><path transform="scale(2) translate(1)" d="M0 0"/></svg>');
  });

  it('as-is: inherit on child is replaced by group value', () => {
    expect(
      run('<svg><g fill="red"><path fill="inherit" d="M0 0"/></g></svg>'),
    ).toBe('<svg><path fill="red" d="M0 0"/></svg>');
  });

  it('as-is: child value wins for conflicting inheritable attribute', () => {
    expect(
      run('<svg><g fill="red"><path fill="blue" d="M0 0"/></g></svg>'),
    ).toBe('<svg><path fill="blue" d="M0 0"/></svg>');
  });

  it('as-is: equal non-inheritable attribute is merged, different one aborts', () => {
    expect(
      run('<svg><g opacity=".5"><path opacity=".5" d="M0 0"/></g></svg>'),
    ).toBe('<svg><path opacity=".5" d="M0 0"/></svg>');
    expect(
      run('<svg><g opacity=".5"><path opacity=".3" d="M0 0"/></g></svg>'),
    ).toBe('<svg><g opacity=".5"><path opacity=".3" d="M0 0"/></g></svg>');
  });

  it('as-is: abort mid-loop leaves both group and child unchanged', () => {
    expect(
      run(
        '<svg><g fill="red" opacity=".5"><path opacity=".3" d="M0 0"/></g></svg>',
      ),
    ).toBe(
      '<svg><g fill="red" opacity=".5"><path opacity=".3" d="M0 0"/></g></svg>',
    );
    expect(
      run(
        '<svg><g opacity=".5" fill="red"><path opacity=".3" d="M0 0"/></g></svg>',
      ),
    ).toBe(
      '<svg><g opacity=".5" fill="red"><path opacity=".3" d="M0 0"/></g></svg>',
    );
  });

  it('as-is: group without attributes keeps animation children', () => {
    expect(
      run('<svg><g><animate attributeName="x"/><path d="M0 0"/></g></svg>'),
    ).toBe('<svg><g><animate attributeName="x"/><path d="M0 0"/></g></svg>');
  });

  it('as-is: attributes move onto a lone animation child, group stays', () => {
    expect(
      run('<svg><g fill="red"><animate attributeName="x"/></g></svg>'),
    ).toBe('<svg><g><animate attributeName="x" fill="red"/></g></svg>');
  });

  it('as-is: comment first child stops the attribute move', () => {
    expect(run('<svg><g fill="red"><!--c--><path d="M0 0"/></g></svg>')).toBe(
      '<svg><g fill="red"><!--c--><path d="M0 0"/></g></svg>',
    );
  });
});
