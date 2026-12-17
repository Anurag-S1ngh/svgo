import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = '<svg xmlns="http://www.w3.org/2000/svg">';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
function run(body, params) {
  return optimize(`${NS}${body}</svg>`, {
    plugins: [{ name: 'mergePaths', params }],
  }).data;
}

describe('mergePaths pin', () => {
  it('as-is: returns early for an element with a single child', () => {
    expect(run('<path d="M0 0h1"/>')).toBe(
      NS + '<path d="M0 0h1"/>' + '</svg>',
    );
  });

  it('as-is: leaves an empty element untouched', () => {
    expect(run('')).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: merges two adjacent plain paths', () => {
    expect(run('<path d="M0 0h10"/><path d="M20 0h10"/>')).toBe(
      NS + '<path d="M0 0h10M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: merges three adjacent plain paths into the first', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10"/><path d="M40 0h10"/>'),
    ).toBe(NS + '<path d="M0 0h10M20 0h10M40 0h10"/>' + '</svg>');
  });

  it('as-is: skips a non-path previous sibling', () => {
    expect(
      run(
        '<rect width="1" height="1"/><path d="M0 0h10"/><path d="M20 0h10"/>',
      ),
    ).toBe(
      NS + '<rect width="1" height="1"/><path d="M0 0h10M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: flushes the merged path when a non-path element follows', () => {
    expect(
      run(
        '<path d="M0 0h10"/><path d="M20 0h10"/><rect width="1" height="1"/><path d="M0 0h10"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10M20 0h10"/><rect width="1" height="1"/><path d="M0 0h10"/>' +
        '</svg>',
    );
  });

  it('as-is: flushes the merged path before an empty group', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10"/><g/><path d="M0 0h10"/>'),
    ).toBe(
      NS + '<path d="M0 0h10M20 0h10"/><g/><path d="M0 0h10"/>' + '</svg>',
    );
  });

  it('as-is: does not merge a path across a non-path element when nothing is pending', () => {
    expect(run('<path d="M0 0h10"/><g/><path d="M20 0h10"/>')).toBe(
      NS + '<path d="M0 0h10"/><g/><path d="M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: previous path without d is skipped', () => {
    expect(run('<path/><path d="M0 0h10"/><path d="M20 0h10"/>')).toBe(
      NS + '<path/><path d="M0 0h10M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: previous path with children is skipped', () => {
    expect(
      run(
        '<path d="M0 0h1"><title>a</title></path><path d="M20 0h10"/><path d="M40 0h10"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h1"><title>a</title></path><path d="M20 0h10M40 0h10"/>' +
        '</svg>',
    );
  });

  it('as-is: current path without d breaks the run', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10"/><path/><path d="M40 0h10"/>'),
    ).toBe(
      NS + '<path d="M0 0h10M20 0h10"/><path/><path d="M40 0h10"/>' + '</svg>',
    );
  });

  it('as-is: current path with children breaks the run', () => {
    expect(
      run(
        '<path d="M0 0h10"/><path d="M20 0h10"/><path d="M1 1h1"><title>a</title></path><path d="M40 0h10"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10M20 0h10"/><path d="M1 1h1"><title>a</title></path><path d="M40 0h10"/>' +
        '</svg>',
    );
  });

  it('as-is: text nodes break the run', () => {
    expect(run('<path d="M0 0h10"/>text<path d="M20 0h10"/>')).toBe(
      NS + '<path d="M0 0h10"/>text<path d="M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: comments break the run after flushing', () => {
    expect(
      run(
        '<path d="M0 0h10"/><path d="M20 0h10"/><!--c--><path d="M40 0h10"/>',
      ),
    ).toBe(
      NS + '<path d="M0 0h10M20 0h10"/><!--c--><path d="M40 0h10"/>' + '</svg>',
    );
  });

  it('as-is: marker-start blocks merging and the run restarts after it', () => {
    expect(
      run(
        '<path d="M0 0h10"/><path d="M20 0h10" marker-start="url(#a)"/><path d="M40 0h10"/><path d="M50 0h10"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10"/><path d="M20 0h10" marker-start="url(#a)"/><path d="M40 0h10M50 0h10"/>' +
        '</svg>',
    );
  });

  it('as-is: marker-mid blocks merging', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10" marker-mid="none"/>'),
    ).toBe(
      NS +
        '<path d="M0 0h10"/><path d="M20 0h10" marker-mid="none"/>' +
        '</svg>',
    );
  });

  it('as-is: marker-end blocks merging', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10" marker-end="none"/>'),
    ).toBe(
      NS +
        '<path d="M0 0h10"/><path d="M20 0h10" marker-end="none"/>' +
        '</svg>',
    );
  });

  it('as-is: clip-path blocks merging', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10" clip-path="none"/>'),
    ).toBe(
      NS +
        '<path d="M0 0h10"/><path d="M20 0h10" clip-path="none"/>' +
        '</svg>',
    );
  });

  it('as-is: mask blocks merging', () => {
    expect(run('<path d="M0 0h10"/><path d="M20 0h10" mask="none"/>')).toBe(
      NS + '<path d="M0 0h10"/><path d="M20 0h10" mask="none"/>' + '</svg>',
    );
  });

  it('as-is: mask-image in style blocks merging', () => {
    expect(
      run('<path d="M0 0h10"/><path d="M20 0h10" style="mask-image:none"/>'),
    ).toBe(
      NS +
        '<path d="M0 0h10"/><path d="M20 0h10" style="mask-image:none"/>' +
        '</svg>',
    );
  });

  it('as-is: fill url reference blocks merging', () => {
    expect(
      run(
        '<path d="M0 0h10" fill="url(#a)"/><path d="M20 0h10" fill="url(#a)"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10" fill="url(#a)"/><path d="M20 0h10" fill="url(#a)"/>' +
        '</svg>',
    );
  });

  it('as-is: stroke url reference blocks merging', () => {
    expect(
      run(
        '<path d="M0 0h10" stroke="url(#a)"/><path d="M20 0h10" stroke="url(#a)"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10" stroke="url(#a)"/><path d="M20 0h10" stroke="url(#a)"/>' +
        '</svg>',
    );
  });

  it('as-is: filter url reference blocks merging', () => {
    expect(
      run(
        '<path d="M0 0h10" filter="url(#a)"/><path d="M20 0h10" filter="url(#a)"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10" filter="url(#a)"/><path d="M20 0h10" filter="url(#a)"/>' +
        '</svg>',
    );
  });

  it('as-is: url reference from a stylesheet blocks merging', () => {
    expect(
      run(
        '<style>.a{fill:url(#g)}</style><path d="M0 0h10" class="a"/><path d="M20 0h10" class="a"/>',
      ),
    ).toBe(
      NS +
        '<style>.a{fill:url(#g)}</style><path d="M0 0h10" class="a"/><path d="M20 0h10" class="a"/>' +
        '</svg>',
    );
  });

  it('as-is: non-url fill still merges', () => {
    expect(
      run('<path d="M0 0h10" fill="red"/><path d="M20 0h10" fill="red"/>'),
    ).toBe(NS + '<path d="M0 0h10M20 0h10" fill="red"/>' + '</svg>');
  });

  it('as-is: different attribute counts prevent merging', () => {
    expect(
      run(
        '<path d="M0 0h10"/><path d="M20 0h10" fill="red"/><path d="M40 0h10" fill="red"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10"/><path d="M20 0h10M40 0h10" fill="red"/>' +
        '</svg>',
    );
  });

  it('as-is: attribute count mismatch flushes the pending merge', () => {
    expect(
      run(
        '<path d="M0 0h10"/><path d="M20 0h10"/><path d="M40 0h10" fill="red"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10M20 0h10"/><path d="M40 0h10" fill="red"/>' +
        '</svg>',
    );
  });

  it('as-is: different attribute values prevent merging', () => {
    expect(
      run('<path d="M0 0h10" fill="red"/><path d="M20 0h10" fill="blue"/>'),
    ).toBe(
      NS +
        '<path d="M0 0h10" fill="red"/><path d="M20 0h10" fill="blue"/>' +
        '</svg>',
    );
  });

  it('as-is: attribute value mismatch flushes the pending merge', () => {
    expect(
      run(
        '<path d="M0 0h10" fill="red"/><path d="M20 0h10" fill="red"/><path d="M40 0h10" fill="blue"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10M20 0h10" fill="red"/><path d="M40 0h10" fill="blue"/>' +
        '</svg>',
    );
  });

  it('as-is: intersecting paths are not merged by default', () => {
    expect(run('<path d="M0 0h10v10H0z"/><path d="M5 5h10v10H5z"/>')).toBe(
      NS + '<path d="M0 0h10v10H0z"/><path d="M5 5h10v10H5z"/>' + '</svg>',
    );
  });

  it('as-is: force merges intersecting paths', () => {
    expect(
      run('<path d="M0 0h10v10H0z"/><path d="M5 5h10v10H5z"/>', {
        force: true,
      }),
    ).toBe(NS + '<path d="M0 0h10v10H0zM5 5h10v10H5z"/>' + '</svg>');
  });

  it('as-is: intersection after a merge flushes and starts a new run', () => {
    expect(
      run(
        '<path d="M0 0h10v10H0z"/><path d="M20 0h10v10H20z"/><path d="M25 5h10v10H25z"/><path d="M80 0h1"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h10v10H0zM20 0h10v10H20z"/><path d="M25 5h10v10H25zM80 0h1"/>' +
        '</svg>',
    );
  });

  it('as-is: intersection with a pending run flushes it and keeps going', () => {
    expect(
      run(
        '<path d="M0 0h1"/><path d="M5 0h1"/><path d="M0 0h10v10H0z"/><path d="M5 5h10v10H5z"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0h1M5 0h1M0 0h10v10H0z"/><path d="M5 5h10v10H5z"/>' +
        '</svg>',
    );
  });

  it('as-is: a trailing moveto is dropped before an absolute moveto', () => {
    expect(run('<path d="M0 0M5 5"/><path d="M20 0h10"/>')).toBe(
      NS + '<path d="M0 0M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: a trailing relative moveto is dropped before an absolute moveto', () => {
    expect(run('<path d="m0 0m5 5"/><path d="M20 0h10"/>')).toBe(
      NS + '<path d="M0 0M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: a trailing moveto before a relative moveto is also dropped', () => {
    expect(run('<path d="M0 0M5 5"/><path d="m20 0h10"/>')).toBe(
      NS + '<path d="M0 0M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: empty d attribute on the first path', () => {
    expect(run('<path d=""/><path d="M20 0h10"/>')).toBe(
      NS + '<path d="M20 0h10"/>' + '</svg>',
    );
  });

  it('as-is: empty d attribute on the second path', () => {
    expect(run('<path d="M0 0h10"/><path d=""/>')).toBe(
      NS + '<path d="M0 0h10"/>' + '</svg>',
    );
  });

  it('as-is: floatPrecision defaults to 3', () => {
    expect(
      run('<path d="M0.123456 0h10.98765"/><path d="M20.55555 0h10"/>'),
    ).toBe(NS + '<path d="M.123 0h10.988M20.556 0h10"/>' + '</svg>');
  });

  it('as-is: floatPrecision option rounds merged output', () => {
    expect(
      run('<path d="M0.123456 0h10.98765"/><path d="M20.55555 0h10"/>', {
        floatPrecision: 1,
      }),
    ).toBe(NS + '<path d="M.1 0h11M20.6 0h10"/>' + '</svg>');
  });

  it('as-is: arc flags keep spaces by default', () => {
    expect(
      run(
        '<path d="M0 0a20 60 45 0 1 30 20"/><path d="M50 0a20 60 45 0 1 30 20"/>',
      ),
    ).toBe(
      NS +
        '<path d="M0 0a20 60 45 0 1 30 20M50 0a20 60 45 0 1 30 20"/>' +
        '</svg>',
    );
  });

  it('as-is: noSpaceAfterFlags removes spaces after arc flags', () => {
    expect(
      run(
        '<path d="M0 0a20 60 45 0 1 30 20"/><path d="M50 0a20 60 45 0 1 30 20"/>',
        { noSpaceAfterFlags: true },
      ),
    ).toBe(
      NS + '<path d="M0 0a20 60 45 0130 20M50 0a20 60 45 0130 20"/>' + '</svg>',
    );
  });

  it('as-is: merges independently within nested groups', () => {
    expect(
      run(
        '<g><path d="M0 0h10"/><path d="M20 0h10"/></g><g><path d="M0 0h10"/><path d="M20 0h10"/></g>',
      ),
    ).toBe(
      NS +
        '<g><path d="M0 0h10M20 0h10"/></g><g><path d="M0 0h10M20 0h10"/></g>' +
        '</svg>',
    );
  });
});
