import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">';

/**
 * @param {string} body
 * @param {import('../../plugins/removeHiddenElems.js').RemoveHiddenElemsParams=} params
 * @returns {string}
 */
const run = (body, params = {}) =>
  optimize(`${OPEN}${body}</svg>`, {
    plugins: [{ name: 'removeHiddenElems', params }],
  }).data;

/**
 * @param {string} body
 * @returns {string}
 */
const out = (body) => `${OPEN}${body}</svg>`;

describe('removeHiddenElems enter visitor pins', () => {
  it('as-is: removes empty circles with r=0 but keeps ones with children', () => {
    expect(
      run(
        '<circle r="0"/><circle r="1"/><circle r="0"><title>t</title></circle>',
      ),
    ).toBe(out('<circle r="1"/><circle r="0"><title>t</title></circle>'));
  });

  it('as-is: circleR0=false keeps zero radius circles', () => {
    expect(run('<circle r="0"/>', { circleR0: false })).toBe(
      out('<circle r="0"/>'),
    );
  });

  it('as-is: removes ellipses with zero rx or ry', () => {
    expect(
      run(
        '<ellipse rx="0" ry="1"/><ellipse rx="1" ry="0"/><ellipse rx="1" ry="1"/>',
      ),
    ).toBe(out('<ellipse rx="1" ry="1"/>'));
  });

  it('as-is: ellipseRX0=false and ellipseRY0=false toggle each axis', () => {
    const body = '<ellipse rx="0" ry="1"/><ellipse rx="1" ry="0"/>';
    expect(run(body, { ellipseRX0: false })).toBe(
      out('<ellipse rx="0" ry="1"/>'),
    );
    expect(run(body, { ellipseRY0: false })).toBe(
      out('<ellipse rx="1" ry="0"/>'),
    );
  });

  it('as-is: removes rects with zero width or height', () => {
    expect(
      run(
        '<rect width="0" height="1"/><rect width="1" height="0"/><rect width="1" height="1"/>',
      ),
    ).toBe(out('<rect width="1" height="1"/>'));
  });

  it('as-is: rectWidth0=false keeps both zero width and zero height rects', () => {
    expect(
      run('<rect width="0" height="1"/><rect width="1" height="0"/>', {
        rectWidth0: false,
      }),
    ).toBe(out('<rect width="0" height="1"/><rect width="1" height="0"/>'));
  });

  it('as-is: rectHeight0=false keeps only zero height rects', () => {
    expect(
      run('<rect width="0" height="1"/><rect width="1" height="0"/>', {
        rectHeight0: false,
      }),
    ).toBe(out('<rect width="1" height="0"/>'));
  });

  it('as-is: rects and ellipses with children are kept', () => {
    expect(
      run(
        '<rect width="0" height="1"><title>t</title></rect><ellipse rx="0" ry="1"><title>t</title></ellipse>',
      ),
    ).toBe(
      out(
        '<rect width="0" height="1"><title>t</title></rect><ellipse rx="0" ry="1"><title>t</title></ellipse>',
      ),
    );
  });

  it('as-is: removes hidden patterns and keeps visible ones', () => {
    expect(
      run(
        '<pattern width="0" height="1"/><pattern width="1" height="0"/><pattern width="1" height="1" id="p"/><rect fill="url(#p)" width="1" height="1"/>',
      ),
    ).toBe(
      out(
        '<pattern width="1" height="1" id="p"/><rect fill="url(#p)" width="1" height="1"/>',
      ),
    );
  });

  it('as-is: patternWidth0 and patternHeight0 false keep patterns', () => {
    expect(
      run(
        '<pattern width="0" height="1"/><pattern width="1" height="0"/><rect width="1" height="1"/>',
        { patternWidth0: false, patternHeight0: false },
      ),
    ).toBe(out('<rect width="1" height="1"/>'));
  });

  it('as-is: removes images with zero width or height', () => {
    expect(
      run(
        '<image width="0" height="1"/><image width="1" height="0"/><image width="1" height="1"/>',
      ),
    ).toBe(out('<image width="1" height="1"/>'));
  });

  it('as-is: imageWidth0=false and imageHeight0=false toggle each side', () => {
    const body = '<image width="0" height="1"/><image width="1" height="0"/>';
    expect(run(body, { imageWidth0: false })).toBe(
      out('<image width="0" height="1"/>'),
    );
    expect(run(body, { imageHeight0: false })).toBe(
      out('<image width="1" height="0"/>'),
    );
  });

  it('as-is: removes polylines and polygons without points attribute only', () => {
    expect(
      run('<polyline/><polygon/><polyline points=""/><polygon points="1,2"/>'),
    ).toBe(out('<polyline points=""/><polygon points="1,2"/>'));
  });

  it('as-is: polyline and polygon toggles are independent', () => {
    expect(run('<polyline/><polygon/>', { polylineEmptyPoints: false })).toBe(
      out('<polyline/>'),
    );
    expect(run('<polyline/><polygon/>', { polygonEmptyPoints: false })).toBe(
      out('<polygon/>'),
    );
  });

  it('as-is: removes visibility hidden unless a descendant is visible', () => {
    expect(
      run(
        '<g visibility="hidden"><path d="M0 0L1 1"/></g><g visibility="hidden"><path d="M0 0L1 1" visibility="visible"/></g><g style="visibility:hidden"/>',
      ),
    ).toBe(
      out(
        '<g visibility="hidden"><path d="M0 0L1 1" visibility="visible"/></g>',
      ),
    );
  });

  it('as-is: isHidden=false keeps visibility hidden elements', () => {
    expect(
      run('<g visibility="hidden"><path d="M0 0L1 1"/></g>', {
        isHidden: false,
      }),
    ).toBe(out('<g visibility="hidden"><path d="M0 0L1 1"/></g>'));
  });

  it('as-is: removes display none except markers', () => {
    expect(
      run(
        '<g display="none"><path d="M0 0L1 1"/></g><marker id="m" display="none"><path d="M0 0L1 1"/></marker><path d="M0 0L1 1" marker-start="url(#m)"/>',
      ),
    ).toBe(
      out(
        '<marker id="m" display="none"><path d="M0 0L1 1"/></marker><path d="M0 0L1 1" marker-start="url(#m)"/>',
      ),
    );
  });

  it('as-is: displayNone=false keeps display none elements', () => {
    expect(
      run('<g display="none"><path d="M0 0L1 1"/></g>', {
        displayNone: false,
      }),
    ).toBe(out('<g display="none"><path d="M0 0L1 1"/></g>'));
  });

  it('as-is: removes paths with missing, empty or single point data unless markers', () => {
    expect(
      run(
        '<path/><path d=""/><path d="M0 0"/><path d="M0 0" marker-start="url(#m)"/><path d="M0 0" marker-end="url(#m)"/><path d="M0 0L1 1"/>',
      ),
    ).toBe(
      out(
        '<path d="M0 0" marker-start="url(#m)"/><path d="M0 0" marker-end="url(#m)"/><path d="M0 0L1 1"/>',
      ),
    );
  });

  it('as-is: pathEmptyD=false keeps empty paths', () => {
    expect(
      run('<path/><path d=""/><path d="M0 0"/>', { pathEmptyD: false }),
    ).toBe(out('<path/><path d=""/><path d="M0 0"/>'));
  });

  it('as-is: removes opacity 0 elements, keeps partial opacity', () => {
    expect(
      run(
        '<g opacity="0"><rect width="1" height="1"/></g><path opacity="0" d="M0 0L1 1"/><rect opacity="0.5" width="1" height="1"/>',
      ),
    ).toBe(out('<rect opacity="0.5" width="1" height="1"/>'));
  });

  it('as-is: opacity0=false keeps opacity 0 elements', () => {
    expect(
      run(
        '<g opacity="0"><rect width="1" height="1"/></g><path opacity="0" d="M0 0L1 1"/>',
        { opacity0: false },
      ),
    ).toBe(
      out(
        '<g opacity="0"><rect width="1" height="1"/></g><path opacity="0" d="M0 0L1 1"/>',
      ),
    );
  });

  it('as-is: opacity 0 paths are only removed when unreferenced', () => {
    expect(
      run(
        '<path id="a" opacity="0" d="M0 0L1 1"/><use xlink:href="#a"/><path id="b" opacity="0" d="M0 0L1 1"/>',
      ),
    ).toBe(
      out('<path id="a" opacity="0" d="M0 0L1 1"/><use xlink:href="#a"/>'),
    );
  });

  it('as-is: removing hidden defs members also removes their use references', () => {
    expect(
      run(
        '<defs><rect id="r" width="0" height="1"/><circle id="c" r="1"/></defs><use href="#r"/><use xlink:href="#r"/><use href="#c"/><use fill="red"/>',
      ),
    ).toBe(
      out(
        '<defs><circle id="c" r="1"/></defs><use href="#c"/><use fill="red"/>',
      ),
    );
  });

  it('as-is: use with several href-like attributes is removed with its target', () => {
    expect(
      run(
        '<defs><rect id="r" width="0" height="1"/></defs><use xlink:href="#r" href="#r" data-href="#r"/>',
      ),
    ).toBe(`${OPEN.slice(0, -1)}/>`);
  });

  it('as-is: unreferenced non-rendering elements and empty defs are removed', () => {
    expect(
      run(
        '<defs><linearGradient id="g"/><linearGradient id="h"/></defs><rect fill="url(#g)" width="1" height="1"/><symbol id="s"/>',
      ),
    ).toBe(
      out(
        '<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="1" height="1"/>',
      ),
    );
  });

  it('as-is: non-rendering element with referenced descendant is kept', () => {
    expect(
      run(
        '<defs><g><linearGradient id="g"/></g></defs><g id="x" fill="url(#g)"/>',
      ),
    ).toBe(
      out(
        '<defs><g><linearGradient id="g"/></g></defs><g id="x" fill="url(#g)"/>',
      ),
    );
  });

  it('as-is: non-empty style, script or event attributes deoptimize non-rendered removal', () => {
    const defs = '<defs><linearGradient id="g"/></defs>';
    const rect = '<rect width="1" height="1"/>';
    expect(run(`<style>.a{}</style>${defs}${rect}`)).toBe(
      out(`<style>.a{}</style>${defs}${rect}`),
    );
    expect(run(`<script>1</script>${defs}${rect}`)).toBe(
      out(`<script>1</script>${defs}${rect}`),
    );
    expect(run(`<g onclick="x()"/>${defs}${rect}`)).toBe(
      out(`<g onclick="x()"/>${defs}${rect}`),
    );
  });

  it('as-is: empty style element does not deoptimize', () => {
    expect(
      run(
        '<style/><defs><linearGradient id="g"/></defs><rect width="1" height="1"/>',
      ),
    ).toBe(out('<style/><rect width="1" height="1"/>'));
  });

  it('as-is: stylesheet rules hide elements', () => {
    expect(
      run(
        '<style>.h{display:none}.v{visibility:hidden}.o{opacity:0}</style><rect class="h" width="1" height="1"/><rect class="v" width="1" height="1"/><rect class="o" width="1" height="1"/>',
      ),
    ).toBe(
      out('<style>.h{display:none}.v{visibility:hidden}.o{opacity:0}</style>'),
    );
  });

  it('as-is: nested empty defs are collected and removed in document order', () => {
    expect(
      run('<defs><defs/></defs><g><defs/></g><rect width="1" height="1"/>'),
    ).toBe(out('<defs/><g/><rect width="1" height="1"/>'));
  });
});
