import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) => optimize(input, { plugins: ['collapseGroups'] }).data;

/**
 * @param {string} input
 * @param {string} expected
 */
const pin = (input, expected) => {
  expect(run(input)).toBe(expected);
};

describe('collapseGroups pin', () => {
  it('as-is: collapses an attribute-less group into its parent', () => {
    pin('<svg><g><path d="M0 0"/></g></svg>', '<svg><path d="M0 0"/></svg>');
  });

  it('as-is: keeps empty groups and drops empty groups only via collapse', () => {
    pin('<svg><g/></svg>', '<svg><g/></svg>');
    pin('<svg><g></g><g><g/></g></svg>', '<svg><g/><g/></svg>');
  });

  it('as-is: leaves groups inside a switch alone', () => {
    pin(
      '<svg><switch><g><path d="M0 0"/></g></switch></svg>',
      '<svg><switch><g><path d="M0 0"/></g></switch></svg>',
    );
  });

  it('as-is: collapses a group inside a non-root, non-switch parent', () => {
    pin(
      '<svg><a><g><path d="M0 0"/></g></a></svg>',
      '<svg><a><path d="M0 0"/></a></svg>',
    );
  });

  it('as-is: collapses multiple children and nested plain groups', () => {
    pin(
      '<svg><g><path d="M0 0"/><path d="M1 1"/></g></svg>',
      '<svg><path d="M0 0"/><path d="M1 1"/></svg>',
    );
    pin(
      '<svg><g><g><path d="M0 0"/></g></g></svg>',
      '<svg><path d="M0 0"/></svg>',
    );
  });

  it('as-is: moves group attributes onto the single child element', () => {
    pin(
      '<svg><g a="1"><path d="M0 0"/></g></svg>',
      '<svg><path d="M0 0" a="1"/></svg>',
    );
  });

  it('as-is: keeps attributed group with several children', () => {
    pin(
      '<svg><g a="1"><path d="M0 0"/><path d="M1 1"/></g></svg>',
      '<svg><g a="1"><path d="M0 0"/><path d="M1 1"/></g></svg>',
    );
  });

  it('as-is: keeps attributed group whose single child is not an element', () => {
    pin('<svg><g a="1">text</g></svg>', '<svg><g a="1">text</g></svg>');
    pin(
      '<svg><g fill="red"><!-- c --></g></svg>',
      '<svg><g fill="red"><!--c--></g></svg>',
    );
  });

  it('as-is: keeps group when the child has an id', () => {
    pin(
      '<svg><g a="1"><path id="p" d="M0 0"/></g></svg>',
      '<svg><g a="1"><path id="p" d="M0 0"/></g></svg>',
    );
  });

  it('as-is: keeps group with a filter attribute or styled filter', () => {
    pin(
      '<svg><g filter="url(#f)"><path d="M0 0"/></g></svg>',
      '<svg><g filter="url(#f)"><path d="M0 0"/></g></svg>',
    );
    pin(
      '<svg><style>g{filter:url(#f)}</style><g fill="red"><path d="M0 0"/></g></svg>',
      '<svg><style>g{filter:url(#f)}</style><g fill="red"><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: class on both group and child blocks the merge', () => {
    pin(
      '<svg><g class="a" fill="red"><path class="b" d="M0 0"/></g></svg>',
      '<svg><g class="a" fill="red"><path class="b" d="M0 0"/></g></svg>',
    );
    pin(
      '<svg><g class="a" fill="red"><path d="M0 0"/></g></svg>',
      '<svg><path d="M0 0" class="a" fill="red"/></svg>',
    );
  });

  it('as-is: clip-path or mask on the group blocks merging into a non-group', () => {
    pin(
      '<svg><g clip-path="url(#c)"><path d="M0 0"/></g></svg>',
      '<svg><g clip-path="url(#c)"><path d="M0 0"/></g></svg>',
    );
    pin(
      '<svg><g mask="url(#m)"><path d="M0 0"/></g></svg>',
      '<svg><g mask="url(#m)"><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: clip-path group can merge into a child group without transforms', () => {
    pin(
      '<svg><g clip-path="url(#c)"><g><path d="M0 0"/></g></g></svg>',
      '<svg><g clip-path="url(#c)"><path d="M0 0"/></g></svg>',
    );
    pin(
      '<svg><g clip-path="url(#c)" transform="scale(2)"><g><path d="M0 0"/></g></g></svg>',
      '<svg><g clip-path="url(#c)" transform="scale(2)"><path d="M0 0"/></g></svg>',
    );
    pin(
      '<svg><g clip-path="url(#c)"><g transform="scale(2)"><path d="M0 0"/></g></g></svg>',
      '<svg><g clip-path="url(#c)"><path d="M0 0" transform="scale(2)"/></g></svg>',
    );
  });

  it('as-is: concatenates transforms with group first', () => {
    pin(
      '<svg><g transform="scale(2)"><path transform="rotate(1)" d="M0 0"/></g></svg>',
      '<svg><path transform="scale(2) rotate(1)" d="M0 0"/></svg>',
    );
  });

  it('as-is: child value wins for inheritable attributes', () => {
    pin(
      '<svg><g fill="red"><path fill="blue" d="M0 0"/></g></svg>',
      '<svg><path fill="blue" d="M0 0"/></svg>',
    );
  });

  it('as-is: inherit value on the child is replaced by the group value', () => {
    pin(
      '<svg><g fill="red"><path fill="inherit" d="M0 0"/></g></svg>',
      '<svg><path fill="red" d="M0 0"/></svg>',
    );
  });

  it('as-is: conflicting non-inheritable attribute blocks the merge', () => {
    pin(
      '<svg><g opacity="0.5"><path opacity="0.3" d="M0 0"/></g></svg>',
      '<svg><g opacity="0.5"><path opacity="0.3" d="M0 0"/></g></svg>',
    );
    pin(
      '<svg><g a="1" b="2"><path a="3" d="M0 0"/></g></svg>',
      '<svg><g a="1" b="2"><path a="3" d="M0 0"/></g></svg>',
    );
  });

  it('as-is: equal non-inheritable attribute values merge', () => {
    pin(
      '<svg><g opacity="0.5"><path opacity="0.5" d="M0 0"/></g></svg>',
      '<svg><path opacity="0.5" d="M0 0"/></svg>',
    );
    pin(
      '<svg><g a="1" b="2"><path a="1" d="M0 0"/></g></svg>',
      '<svg><path a="1" d="M0 0" b="2"/></svg>',
    );
  });

  it('as-is: a late conflict leaves earlier attributes unmoved', () => {
    pin(
      '<svg><g fill="red" a="1"><path fill="blue" a="3" d="M0 0"/></g></svg>',
      '<svg><g fill="red" a="1"><path fill="blue" a="3" d="M0 0"/></g></svg>',
    );
  });

  it('as-is: animated attribute on the child blocks the merge', () => {
    pin(
      '<svg><g fill="red"><path d="M0 0"><animate attributeName="fill" to="blue"/></path></g></svg>',
      '<svg><g fill="red"><path d="M0 0"><animate attributeName="fill" to="blue"/></path></g></svg>',
    );
  });

  it('as-is: animated attribute deep in a descendant blocks the merge', () => {
    pin(
      '<svg><g fill="red"><g><path d="M0 0"><set attributeName="fill" to="blue"/></path></g></g></svg>',
      '<svg><g fill="red"><path d="M0 0"><set attributeName="fill" to="blue"/></path></g></svg>',
    );
  });

  it('as-is: animation of an unrelated attribute does not block the merge', () => {
    pin(
      '<svg><g fill="red"><path d="M0 0"><animate attributeName="stroke" to="blue"/></path></g></svg>',
      '<svg><path d="M0 0" fill="red"><animate attributeName="stroke" to="blue"/></path></svg>',
    );
  });

  it('as-is: attribute-less group with an animation child is preserved', () => {
    pin(
      '<svg><g><animate attributeName="fill" to="blue"/><path d="M0 0"/></g></svg>',
      '<svg><g><animate attributeName="fill" to="blue"/><path d="M0 0"/></g></svg>',
    );
  });

  it('as-is: nested attributed groups merge and collapse in turn', () => {
    pin(
      '<svg><g fill="red"><g stroke="blue"><path d="M0 0"/></g></g></svg>',
      '<svg><path d="M0 0" stroke="blue" fill="red"/></svg>',
    );
    pin('<svg><g fill="red"><g/></g></svg>', '<svg><g fill="red"/></svg>');
  });
});
