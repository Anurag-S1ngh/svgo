import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';

/**
 * @param {string} body
 * @returns {string}
 */
const svg = (body) => `<svg ${NS} ${XLINK}>${body}</svg>`;

const EMPTY = `<svg ${NS} ${XLINK}/>`;

/**
 * @param {string} input
 * @param {Record<string, boolean>=} params
 * @returns {string}
 */
const run = (input, params) =>
  optimize(input, {
    plugins: [{ name: 'removeHiddenElems', params: params ?? {} }],
  }).data;

describe('removeHiddenElems pin (fn at plugins/removeHiddenElems.js:164)', () => {
  it('as-is: removes zero-size shapes and keeps non-zero or non-empty ones', () => {
    expect(
      run(
        svg(
          '<circle r="0"/><circle r="1"/><circle r="0"><title>t</title></circle>',
        ),
      ),
    ).toBe(svg('<circle r="1"/><circle r="0"><title>t</title></circle>'));
    expect(
      run(
        svg(
          '<ellipse rx="0" ry="1"/><ellipse rx="1" ry="0"/><ellipse rx="1" ry="1"/>',
        ),
      ),
    ).toBe(svg('<ellipse rx="1" ry="1"/>'));
    expect(
      run(
        svg(
          '<rect width="0" height="1"/><rect width="1" height="0"/><rect width="1" height="1"/>',
        ),
      ),
    ).toBe(svg('<rect width="1" height="1"/>'));
    expect(
      run(
        svg(
          '<image width="0" height="1"/><image width="1" height="0"/><image width="1" height="1"/>',
        ),
      ),
    ).toBe(svg('<image width="1" height="1"/>'));
  });

  it('as-is: keeps zero-size shapes that have children', () => {
    expect(
      run(
        svg(
          '<ellipse rx="0"><title>a</title></ellipse><rect width="0"><title>a</title></rect><rect height="0"><title>a</title></rect>',
        ),
      ),
    ).toBe(
      svg(
        '<ellipse rx="0"><title>a</title></ellipse><rect width="0"><title>a</title></rect><rect height="0"><title>a</title></rect>',
      ),
    );
  });

  it('as-is: removes unreferenced patterns with zero width or height', () => {
    expect(
      run(
        svg(
          '<pattern width="0" height="1"/><pattern width="1" height="0"/><pattern width="1" height="1"/>',
        ),
      ),
    ).toBe(EMPTY);
  });

  it('as-is: removes a referenced zero-width pattern unless patternWidth0 is off', () => {
    const input = svg(
      '<pattern id="p" width="0" height="1"/><rect fill="url(#p)" width="1" height="1"/>',
    );
    expect(run(input)).toBe(svg('<rect fill="url(#p)" width="1" height="1"/>'));
    expect(run(input, { patternWidth0: false })).toBe(input);
  });

  it('as-is: removes polyline and polygon without points attribute only', () => {
    expect(
      run(
        svg(
          '<polyline/><polygon/><polyline points=""/><polygon points="1,1"/>',
        ),
      ),
    ).toBe(svg('<polyline points=""/><polygon points="1,1"/>'));
  });

  it('as-is: removes visibility hidden unless a descendant is visible', () => {
    expect(
      run(
        svg(
          '<g visibility="hidden"><rect width="1" height="1"/></g><g visibility="hidden"><rect visibility="visible" width="1" height="1"/></g>',
        ),
      ),
    ).toBe(
      svg(
        '<g visibility="hidden"><rect visibility="visible" width="1" height="1"/></g>',
      ),
    );
  });

  it('as-is: removes display none elements including markers set via attribute', () => {
    expect(
      run(
        svg(
          '<g display="none"><rect width="1" height="1"/></g><marker id="m" display="none"><path d="M1 1L2 2"/></marker>',
        ),
      ),
    ).toBe(EMPTY);
  });

  it('as-is: keeps display none markers set via stylesheet and removes other elements', () => {
    const input = svg(
      '<style>marker{display:none}</style><marker id="m"/><rect width="1" height="1"/>',
    );
    expect(run(input)).toBe(input);
  });

  it('as-is: applies stylesheet visibility, inline style and display rules', () => {
    expect(
      run(
        svg(
          '<style>.v{visibility:hidden}</style><rect class="v" width="1" height="1"/><rect style="visibility:hidden" width="1" height="1"/>',
        ),
      ),
    ).toBe(svg('<style>.v{visibility:hidden}</style>'));
    expect(
      run(
        svg(
          '<style>.a{display:none}</style><g class="a" display="block"/><rect style="opacity:0" width="1" height="1"/>',
        ),
      ),
    ).toBe(svg('<style>.a{display:none}</style>'));
  });

  it('as-is: removes paths with missing or empty data and single points', () => {
    expect(
      run(
        svg(
          '<path/><path d=""/><path d="M1 1"/><path d="M1 1" marker-start="url(#a)"/><path d="M1 1" marker-end="url(#a)"/><path d="M1 1L2 2"/>',
        ),
      ),
    ).toBe(
      svg(
        '<path d="M1 1" marker-start="url(#a)"/><path d="M1 1" marker-end="url(#a)"/><path d="M1 1L2 2"/>',
      ),
    );
  });

  it('as-is: keeps single point paths when markers come from stylesheet', () => {
    const input = svg(
      '<style>path{marker-start:url(#m)}</style><path d="M1 1"/>',
    );
    expect(run(input)).toBe(input);
  });

  it('as-is: opacity 0 removes elements but keeps referenced paths', () => {
    expect(
      run(
        svg(
          '<g opacity="0"><rect width="1" height="1"/></g><path opacity="0" d="M1 1L2 2"/><path opacity="0" id="p" d="M1 1L2 2"/><use xlink:href="#p"/>',
        ),
      ),
    ).toBe(
      svg('<path opacity="0" id="p" d="M1 1L2 2"/><use xlink:href="#p"/>'),
    );
    expect(
      run(
        svg(
          '<path opacity="0" d="M1 1L2 2" id="p"/><path opacity="0" d="M1 1" /><circle r="0"/>',
        ),
      ),
    ).toBe(EMPTY);
  });

  it('as-is: removes hidden defs entries together with their use references', () => {
    expect(
      run(
        svg(
          '<defs><rect id="a" width="0" height="1"/><rect id="b" width="1" height="1"/></defs><use xlink:href="#a"/><use href="#b"/><use x="1"/><use xlink:href="#zz"/>',
        ),
      ),
    ).toBe(
      svg(
        '<defs><rect id="b" width="1" height="1"/></defs><use href="#b"/><use x="1"/><use xlink:href="#zz"/>',
      ),
    );
    expect(
      run(
        svg(
          '<defs><rect id="a" width="0"/></defs><use xlink:href="#a"/><use data-href="#a"/><use xlink:href="#a" id="u"/>',
        ),
      ),
    ).toBe(svg('<use data-href="#a"/>'));
  });

  it('as-is: removes empty defs and defs emptied by removals', () => {
    expect(run(svg('<defs/><g><defs><rect width="0"/></defs></g>'))).toBe(
      svg('<g/>'),
    );
    expect(
      run(
        svg(
          '<defs><circle r="0"/></defs><defs><rect width="1" height="1"/></defs>',
        ),
      ),
    ).toBe(svg('<defs><rect width="1" height="1"/></defs>'));
  });

  it('as-is: removes unreferenced non-rendering nodes, keeps referenced ones', () => {
    expect(
      run(
        svg(
          '<linearGradient id="g"/><linearGradient id="h"/><rect fill="url(#g)" width="1" height="1"/><symbol id="s"><rect id="inner" width="1" height="1"/></symbol><use href="#inner"/>',
        ),
      ),
    ).toBe(
      svg(
        '<linearGradient id="g"/><rect fill="url(#g)" width="1" height="1"/><symbol id="s"><rect id="inner" width="1" height="1"/></symbol><use href="#inner"/>',
      ),
    );
    expect(
      run(
        svg(
          '<mask id="m"><rect id="r" width="1" height="1"/></mask><use href="#r"/>',
        ),
      ),
    ).toBe(
      svg(
        '<mask id="m"><rect id="r" width="1" height="1"/></mask><use href="#r"/>',
      ),
    );
    expect(
      run(
        svg(
          '<linearGradient id="g"/><rect style="fill:url(#g)" width="1" height="1"/>',
        ),
      ),
    ).toBe(
      svg(
        '<linearGradient id="g"/><rect style="fill:url(#g)" width="1" height="1"/>',
      ),
    );
  });

  it('as-is: non-empty style, scripts or event attributes deoptimize non-rendering removal', () => {
    expect(
      run(
        svg(
          '<style>g{fill:red}</style><linearGradient id="g"/><path opacity="0" d="M1 1L2 2"/>',
        ),
      ),
    ).toBe(
      svg(
        '<style>g{fill:red}</style><linearGradient id="g"/><path opacity="0" d="M1 1L2 2"/>',
      ),
    );
    expect(
      run(svg('<script>1</script><linearGradient id="g"/><circle r="0"/>')),
    ).toBe(svg('<script>1</script><linearGradient id="g"/>'));
    expect(
      run(
        svg(
          '<rect onclick="x()" width="1" height="1"/><linearGradient id="g"/>',
        ),
      ),
    ).toBe(
      svg('<rect onclick="x()" width="1" height="1"/><linearGradient id="g"/>'),
    );
    expect(run(svg('<style/><linearGradient id="g"/>'))).toBe(svg('<style/>'));
  });

  it('as-is: each disabled option keeps its element (circle, ellipse, rect, image, path, poly)', () => {
    const input = svg(
      '<circle r="0"/><ellipse rx="0" ry="1"/><ellipse rx="1" ry="0"/><rect width="0" height="1"/><rect width="1" height="0"/><image width="0" height="1"/><image width="1" height="0"/><path d=""/><polyline/><polygon/>',
    );
    expect(run(input, { circleR0: false })).toBe(svg('<circle r="0"/>'));
    expect(run(input, { ellipseRX0: false })).toBe(
      svg('<ellipse rx="0" ry="1"/>'),
    );
    expect(run(input, { ellipseRY0: false })).toBe(
      svg('<ellipse rx="1" ry="0"/>'),
    );
    expect(run(input, { rectWidth0: false })).toBe(
      svg('<rect width="0" height="1"/><rect width="1" height="0"/>'),
    );
    expect(run(input, { rectHeight0: false })).toBe(
      svg('<rect width="1" height="0"/>'),
    );
    expect(run(input, { imageWidth0: false })).toBe(
      svg('<image width="0" height="1"/>'),
    );
    expect(run(input, { imageHeight0: false })).toBe(
      svg('<image width="1" height="0"/>'),
    );
    expect(run(input, { pathEmptyD: false })).toBe(svg('<path d=""/>'));
    expect(run(input, { polylineEmptyPoints: false })).toBe(svg('<polyline/>'));
    expect(run(input, { polygonEmptyPoints: false })).toBe(svg('<polygon/>'));
  });

  it('as-is: isHidden, displayNone and opacity0 options disable their rules', () => {
    const input = svg(
      '<g visibility="hidden"/><g display="none"/><g opacity="0"/>',
    );
    expect(run(input)).toBe(EMPTY);
    expect(run(input, { isHidden: false })).toBe(
      svg('<g visibility="hidden"/>'),
    );
    expect(run(input, { displayNone: false })).toBe(svg('<g display="none"/>'));
    expect(run(input, { opacity0: false })).toBe(svg('<g opacity="0"/>'));
    expect(
      run(svg('<g visibility="hidden"><rect width="1" height="1"/></g>'), {
        isHidden: false,
      }),
    ).toBe(svg('<g visibility="hidden"><rect width="1" height="1"/></g>'));
  });

  it('as-is: patternHeight0 and patternWidth0 false still drop unreferenced zero-size patterns', () => {
    const input = svg(
      '<pattern width="0" height="1"/><pattern width="1" height="0"/>',
    );
    expect(run(input, { patternWidth0: false })).toBe(EMPTY);
    expect(run(input, { patternHeight0: false })).toBe(EMPTY);
    expect(
      run(
        svg(
          '<pattern id="p" width="1" height="1"/><rect fill="url(#p)" width="1" height="1"/><pattern id="q" width="0" height="1"/>',
        ),
        { patternWidth0: false },
      ),
    ).toBe(
      svg(
        '<pattern id="p" width="1" height="1"/><rect fill="url(#p)" width="1" height="1"/>',
      ),
    );
  });

  it('as-is: leaves ordinary content untouched', () => {
    const input = svg('<g><rect width="1" height="1"/></g><g/>');
    expect(run(input)).toBe(input);
  });
});
