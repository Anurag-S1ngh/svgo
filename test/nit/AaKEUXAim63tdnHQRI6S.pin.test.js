import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (input, params = {}) =>
  optimize(input, {
    plugins: [{ name: 'removeUselessStrokeAndFill', params }],
  }).data;

describe('removeUselessStrokeAndFill pin', () => {
  it('as-is: stroke none attr without parent stroke removes all stroke attrs', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" stroke-width="3" stroke-linecap="round"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>');
  });

  it('as-is: stroke none with parent stroke sets explicit none', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="red"><path d="M0 0h1" stroke="none" stroke-width="3"/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="red"><path d="M0 0h1" stroke="none"/></g></svg>',
    );
  });

  it('as-is: stroke none with parent stroke none', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="none"><path d="M0 0h1" stroke="none"/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="none"><path d="M0 0h1"/></g></svg>',
    );
  });

  it('as-is: stroke-opacity 0', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" stroke-opacity="0" stroke-width="2"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>');
  });

  it('as-is: stroke-opacity 0 with parent stroke', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="blue"><path d="M0 0h1" stroke="red" stroke-opacity="0"/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="blue"><path d="M0 0h1" stroke="none"/></g></svg>',
    );
  });

  it('as-is: stroke-width 0', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" stroke-width="0"/></svg>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>');
  });

  it('as-is: stroke-width 0 with marker-end', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" stroke-width="0" marker-end="url(#m)"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" marker-end="url(#m)"/></svg>',
    );
  });

  it('as-is: stroke none with marker-end kept', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" stroke-width="2" marker-end="url(#m)"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" stroke-width="2" marker-end="url(#m)"/></svg>',
    );
  });

  it('as-is: no stroke with marker-end kept', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" marker-end="url(#m)"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" marker-end="url(#m)"/></svg>',
    );
  });

  it('as-is: no stroke at all', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red"/></svg>',
    );
  });

  it('as-is: visible stroke kept', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" stroke-width="2" stroke-opacity="0.5"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" stroke-width="2" stroke-opacity="0.5"/></svg>',
    );
  });

  it('as-is: stroke false', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" stroke-width="2"/></svg>',
        { stroke: false },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" stroke-width="2"/></svg>',
    );
  });

  it('as-is: stroke inherited from group', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="red"><path d="M0 0h1"/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="red"><path d="M0 0h1"/></g></svg>',
    );
  });

  it('as-is: inline style stroke none', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" style="stroke:none" stroke-width="3"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" style="stroke:none"/></svg>',
    );
  });

  it('as-is: fill none removes fill-*', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" fill-opacity="0.5" fill-rule="evenodd" stroke="red"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" stroke="red"/></svg>',
    );
  });

  it('as-is: fill-opacity 0 with fill', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" fill-opacity="0" stroke="red"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" stroke="red"/></svg>',
    );
  });

  it('as-is: fill-opacity 0 without fill', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill-opacity="0" stroke="red"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" fill="none"/></svg>',
    );
  });

  it('as-is: fill-opacity 0 and fill none', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" fill-opacity="0" stroke="red"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" stroke="red"/></svg>',
    );
  });

  it('as-is: fill-opacity 0 inherited fill', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g fill="red"><path d="M0 0h1" fill-opacity="0" stroke="red"/></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g fill="red"><path d="M0 0h1" stroke="red" fill="none"/></g></svg>',
    );
  });

  it('as-is: visible fill kept', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" fill-opacity="0.5" stroke="red"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" fill-opacity="0.5" stroke="red"/></svg>',
    );
  });

  it('as-is: fill false', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" fill-opacity="0.5" stroke="red"/></svg>',
        { fill: false },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none" fill-opacity="0.5" stroke="red"/></svg>',
    );
  });

  it('as-is: removeNone removes', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" fill="none"/><circle r="1" fill="red"/></svg>',
        { removeNone: true },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none"/><circle r="1" fill="red"/></svg>',
    );
  });

  it('as-is: removeNone no stroke fill none', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none"/></svg>',
        { removeNone: true },
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: removeNone fill attr none via opacity', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red" fill-opacity="0"/></svg>',
        { removeNone: true },
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: removeNone stroke visible', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" fill="none"/></svg>',
        { removeNone: true },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="red" fill="none"/></svg>',
    );
  });

  it('as-is: removeNone fill visible', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" fill="red"/></svg>',
        { removeNone: true },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="red"/></svg>',
    );
  });

  it('as-is: removeNone with stroke false fill false', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" fill="none"/></svg>',
        { removeNone: true, stroke: false, fill: false },
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: removeNone default off', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" stroke="none" fill="none"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" fill="none"/></svg>',
    );
  });

  it('as-is: id skips subtree', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><path d="M0 0h1" stroke="none" fill="none"/></g><path id="b" stroke="none"/></svg>',
        { removeNone: true },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><path d="M0 0h1" stroke="none" fill="none"/></g><path id="b" stroke="none"/></svg>',
    );
  });

  it('as-is: non-shape untouched', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="none" fill="none"><text stroke="none">a</text></g></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g stroke="none" fill="none"><text stroke="none">a</text></g></svg>',
    );
  });

  it('as-is: style element deopt', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><style>a{}</style><path d="M0 0h1" stroke="none" fill="none"/></svg>',
        { removeNone: true },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><style>a{}</style><path d="M0 0h1" stroke="none" fill="none"/></svg>',
    );
  });

  it('as-is: script element deopt', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script><path d="M0 0h1" stroke="none" fill="none"/></svg>',
        { removeNone: true },
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script><path d="M0 0h1" stroke="none" fill="none"/></svg>',
    );
  });

  it('as-is: event attr deopt', () => {
    expect(
      run(
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" onclick="x()" stroke="none" stroke-width="2"/></svg>',
      ),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1" onclick="x()" stroke="none" stroke-width="2"/></svg>',
    );
  });
});
