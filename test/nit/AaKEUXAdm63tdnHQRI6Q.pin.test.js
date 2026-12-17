import { describe, expect, it } from 'vitest';
import { parseSvg } from '../../lib/parser.js';
import { visit } from '../../lib/util/visit.js';
import { path2js } from '../../plugins/_path.js';
import { applyTransforms } from '../../plugins/applyTransforms.js';

/**
 * @typedef {{ attributes: Record<string, string>, path: string[] }} PathResult
 */

/**
 * Runs the applyTransforms plugin over the given SVG body and reports, for
 * every <path>, its remaining attributes and its parsed path data. The plugin
 * mutates the path data (not the `d` attribute), so both are recorded.
 *
 * @param {string} body
 * @param {{ transformPrecision?: number, applyTransformsStroked?: boolean }=} params
 * @returns {PathResult[]}
 */
const run = (body, params = {}) => {
  const ast = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
  visit(
    ast,
    // @ts-expect-error
    applyTransforms(ast, {
      transformPrecision: 5,
      applyTransformsStroked: true,
      ...params,
    }),
  );
  /** @type {PathResult[]} */
  const out = [];
  /** @param {any} node */
  const walk = (node) => {
    for (const child of node.children || []) {
      if (child.type === 'element') {
        if (child.name === 'path') {
          out.push({
            attributes: { ...child.attributes },
            path: path2js(child).map(
              (item) => item.command + ' ' + item.args.join(' '),
            ),
          });
        }
        walk(child);
      }
    }
  };
  walk(ast);
  return out;
};

const ROT90 = 'matrix(0 1 -1 0 0 0)';

describe('applyTransforms enter: early returns', () => {
  it('as-is: element without d is skipped entirely', () => {
    expect(run('<rect transform="translate(1 1)" d="M0 0"/>')).toStrictEqual(
      [],
    );
  });

  it('as-is: element with id keeps transform and path data', () => {
    expect(
      run('<path id="x" d="M0 0L1 1" transform="translate(2 2)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L1 1', transform: 'translate(2 2)', id: 'x' },
        path: ['M 0 0', 'L 1 1'],
      },
    ]);
  });

  it('as-is: missing transform leaves path untouched', () => {
    expect(run('<path d="M0 0L10 10"/>')).toStrictEqual([
      { attributes: { d: 'M0 0L10 10' }, path: ['M 0 0', 'L 10 10'] },
    ]);
  });

  it('as-is: empty transform attribute is left in place', () => {
    expect(run('<path d="M0 0L10 10" transform=""/>')).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', transform: '' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: style attribute blocks the transform', () => {
    expect(
      run(
        '<path d="M0 0L10 10" transform="translate(10 20)" style="fill:red"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M0 0L10 10',
          transform: 'translate(10 20)',
          style: 'fill:red',
        },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it.each(['fill', 'mask', 'filter'])(
    'as-is: url() reference in %s blocks the transform',
    (name) => {
      expect(
        run(`<path d="M0 0L10 10" ${name}="url(#g)" transform="scale(2)"/>`),
      ).toStrictEqual([
        {
          attributes: {
            d: 'M0 0L10 10',
            [name]: 'url(#g)',
            transform: 'scale(2)',
          },
          path: ['M 0 0', 'L 10 10'],
        },
      ]);
    },
  );

  it('as-is: url() in a non-reference attribute does not block the transform', () => {
    expect(
      run('<path d="M0 0L10 10" data-x="url(#g)" transform="scale(2)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', 'data-x': 'url(#g)' },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: stylesheet transform that differs from attribute blocks it', () => {
    expect(
      run(
        '<style>path{transform:scale(2)}</style><path d="M0 0L10 10" transform="translate(10 20)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', transform: 'translate(10 20)' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: stylesheet transform equal to attribute is applied', () => {
    expect(
      run(
        '<style>path{transform:translate(10 20)}</style><path d="M0 0L10 10" transform="translate(10 20)"/>',
      ),
    ).toStrictEqual([
      { attributes: { d: 'M0 0L10 10' }, path: ['M 10 20', 'L 20 30'] },
    ]);
  });

  it('as-is: dynamic stroke (pseudo-class) blocks the transform', () => {
    expect(
      run(
        '<style>path:hover{stroke:red}</style><path d="M0 0L10 10" transform="translate(10 20)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', transform: 'translate(10 20)' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: dynamic stroke-width (pseudo-class) blocks the transform', () => {
    expect(
      run(
        '<style>path:hover{stroke-width:5}</style><path d="M0 0L10 10" transform="translate(10 20)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', transform: 'translate(10 20)' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: only elements without id are transformed among siblings', () => {
    expect(
      run(
        '<path d="M0 0L1 1" transform="translate(1 1)"/><path id="x" d="M0 0L1 1" transform="translate(2 2)"/>',
      ),
    ).toStrictEqual([
      { attributes: { d: 'M0 0L1 1' }, path: ['M 1 1', 'L 2 2'] },
      {
        attributes: { d: 'M0 0L1 1', transform: 'translate(2 2)', id: 'x' },
        path: ['M 0 0', 'L 1 1'],
      },
    ]);
  });
});

describe('applyTransforms enter: unstroked paths', () => {
  it('as-is: translate is applied and transform removed', () => {
    expect(
      run('<path d="M1 2L3 4" transform="translate(10 20)"/>'),
    ).toStrictEqual([
      { attributes: { d: 'M1 2L3 4' }, path: ['M 11 22', 'L 13 24'] },
    ]);
  });

  it('as-is: non-url presentation attribute does not block the transform', () => {
    expect(
      run('<path d="M0 0L10 10" fill="red" transform="scale(2)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', fill: 'red' },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: stroke="none" is applied regardless of applyTransformsStroked', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="none" stroke-width="3" transform="scale(2)"/>',
        {
          applyTransformsStroked: false,
        },
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'none', 'stroke-width': '3' },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: empty stroke is treated as no stroke', () => {
    expect(
      run('<path d="M0 0L10 10" stroke="" transform="scale(2)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: '' },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: invalid transform yields NaN path data and removes transform', () => {
    expect(run('<path d="M0 0L10 10" transform="foo"/>')).toStrictEqual([
      { attributes: { d: 'M0 0L10 10' }, path: ['M NaN NaN', 'L NaN NaN'] },
    ]);
  });

  it('as-is: empty path data is accepted and transform removed', () => {
    expect(run('<path d="" transform="translate(1 1)"/>')).toStrictEqual([
      { attributes: { d: '' }, path: [] },
    ]);
  });
});

describe('applyTransforms enter: stroked paths', () => {
  it('as-is: stroke with applyTransformsStroked=false keeps transform', () => {
    expect(
      run('<path d="M0 0L10 10" stroke="red" transform="scale(2)"/>', {
        applyTransformsStroked: false,
      }),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', transform: 'scale(2)' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: stroke from stylesheet with applyTransformsStroked=false keeps transform', () => {
    expect(
      run(
        '<style>path{stroke:blue;stroke-width:4}</style><path d="M0 0L10 10" transform="scale(2)"/>',
        { applyTransformsStroked: false },
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', transform: 'scale(2)' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: stroke from stylesheet scales stroke-width into an attribute', () => {
    expect(
      run(
        '<style>path{stroke:blue;stroke-width:4}</style><path d="M0 0L10 10" transform="scale(2)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', 'stroke-width': '8' },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: non-uniform scale with stroke keeps transform', () => {
    expect(
      run('<path d="M0 0L10 10" stroke="red" transform="scale(2 3)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', transform: 'scale(2 3)' },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: skew with stroke keeps transform (both skew checks fail)', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="2" transform="matrix(1 2 3 4 0 0)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M0 0L10 10',
          stroke: 'red',
          'stroke-width': '2',
          transform: 'matrix(1 2 3 4 0 0)',
        },
        path: ['M 0 0', 'L 10 10'],
      },
    ]);
  });

  it('as-is: scale of 1 (translate) leaves stroke-width untouched', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="3" transform="translate(5 5)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '3' },
        path: ['M 5 5', 'L 15 15'],
      },
    ]);
  });

  it('as-is: rotation with stroke leaves stroke-width untouched', () => {
    expect(
      run(
        `<path d="M0 0L10 10" stroke="red" stroke-width="3" transform="${ROT90}"/>`,
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '3' },
        path: ['M 0 0', 'L -10 10'],
      },
    ]);
  });

  it('as-is: uniform scale rewrites stroke-width, dashoffset and dasharray', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="3px" stroke-dashoffset=" 1.5 " stroke-dasharray=" 1 2.5, 3 " transform="scale(2)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M0 0L10 10',
          stroke: 'red',
          'stroke-width': '6px',
          'stroke-dashoffset': '3',
          'stroke-dasharray': '2 5, 6',
        },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: missing stroke-width defaults to 1 and is scaled', () => {
    expect(
      run('<path d="M0 0L10 10" stroke="red" transform="scale(3)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '3' },
        path: ['M 0 0', 'L 30 30'],
      },
    ]);
  });

  it('as-is: fractional scale strips the leading zero of stroke-width', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="1" transform="scale(0.5)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '.5' },
        path: ['M 0 0', 'L 5 5'],
      },
    ]);
  });

  it('as-is: units are preserved when scaling stroke-width', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="1.5em" transform="scale(2)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '3em' },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: vector-effect non-scaling-stroke skips stroke attribute scaling', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="2" stroke-dashoffset="1" stroke-dasharray="1" vector-effect="non-scaling-stroke" transform="scale(2)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M0 0L10 10',
          stroke: 'red',
          'stroke-width': '2',
          'stroke-dashoffset': '1',
          'stroke-dasharray': '1',
          'vector-effect': 'non-scaling-stroke',
        },
        path: ['M 0 0', 'L 20 20'],
      },
    ]);
  });

  it('as-is: scale is rounded to transformPrecision before the 1 comparison', () => {
    const body =
      '<path d="M0 0L10 10" stroke="red" stroke-width="1" transform="scale(1.001)"/>';
    expect(run(body, { transformPrecision: 2 })).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '1' },
        path: ['M 0 0', 'L 10.009999999999998 10.009999999999998'],
      },
    ]);
    expect(run(body)).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '1.001' },
        path: ['M 0 0', 'L 10.009999999999998 10.009999999999998'],
      },
    ]);
  });

  it('as-is: flipped axes are accepted for stroked paths (y flip)', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="2" transform="matrix(2 0 0 -2 0 0)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '4' },
        path: ['M 0 0', 'L 20 -20'],
      },
    ]);
  });

  it('as-is: flipped axes are accepted for stroked paths (x flip)', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="2" transform="matrix(-2 0 0 2 0 0)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0L10 10', stroke: 'red', 'stroke-width': '4' },
        path: ['M 0 0', 'L -20 20'],
      },
    ]);
  });

  it('as-is: rotation-scale matrix (a=d, b=-c) passes the first skew check', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="2" transform="matrix(2 2 -2 2 0 0)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M0 0L10 10',
          stroke: 'red',
          'stroke-width': '5.65686',
        },
        path: ['M 0 0', 'L 0 40'],
      },
    ]);
  });

  it('as-is: reflection-scale matrix (a=-d, b=c) passes the second skew check', () => {
    expect(
      run(
        '<path d="M0 0L10 10" stroke="red" stroke-width="2" transform="matrix(2 2 2 -2 0 0)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M0 0L10 10',
          stroke: 'red',
          'stroke-width': '5.65686',
        },
        path: ['M 0 0', 'L 40 0'],
      },
    ]);
  });
});

describe('applyTransforms enter: path data commands', () => {
  const all =
    '<path d="M1 2H5V8h2v3c1 2 3 4 5 6C1 2 3 4 5 6s1 2 3 4S1 2 3 4q1 2 3 4Q1 2 3 4t1 2T3 4z m1 1 l2 2Z" transform="TRANSFORM"/>';
  const d =
    'M1 2H5V8h2v3c1 2 3 4 5 6C1 2 3 4 5 6s1 2 3 4S1 2 3 4q1 2 3 4Q1 2 3 4t1 2T3 4z m1 1 l2 2Z';

  it('as-is: every command with translate+scale', () => {
    expect(
      run(all.replace('TRANSFORM', 'translate(10 20) scale(2)')),
    ).toStrictEqual([
      {
        attributes: { d },
        path: [
          'M 12 24',
          'L 20 24',
          'L 20 36',
          'l 4 0',
          'l 0 6',
          'c 2 4 6 8 10 12',
          'C 12 24 16 28 20 32',
          's 2 4 6 8',
          'S 12 24 16 28',
          'q 2 4 6 8',
          'Q 12 24 16 28',
          't 2 4',
          'T 16 28',
          'z ',
          'm 2 2',
          'l 4 4',
          'Z ',
        ],
      },
    ]);
  });

  it('as-is: every command with a 90 degree rotation', () => {
    expect(run(all.replace('TRANSFORM', ROT90))).toStrictEqual([
      {
        attributes: { d },
        path: [
          'M -2 1',
          'L -2 5',
          'L -8 5',
          'l 0 2',
          'l -3 0',
          'c -2 1 -4 3 -6 5',
          'C -2 1 -4 3 -6 5',
          's -2 1 -4 3',
          'S -2 1 -4 3',
          'q -2 1 -4 3',
          'Q -2 1 -4 3',
          't -2 1',
          'T -4 3',
          'z ',
          'm -1 1',
          'l -2 2',
          'Z ',
        ],
      },
    ]);
  });

  it('as-is: H/V use the tracked cursor and closepath resets it to subpath start', () => {
    expect(
      run('<path d="M3 4L5 6zH10m1 1h2zm1 1H4" transform="translate(1 1)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M3 4L5 6zH10m1 1h2zm1 1H4' },
        path: [
          'M 4 5',
          'L 6 7',
          'z ',
          'L 11 5',
          'm 1 1',
          'l 2 0',
          'z ',
          'm 1 1',
          'L 5 7',
        ],
      },
    ]);
  });

  it('as-is: V/H after moveto convert to L/l under scale', () => {
    expect(
      run('<path d="M3 4H10V20h1v2" transform="scale(2)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M3 4H10V20h1v2' },
        path: ['M 6 8', 'L 20 8', 'L 20 40', 'l 2 0', 'l 0 4'],
      },
    ]);
  });

  it('as-is: absolute arc with rotation under 90 degree rotation matrix', () => {
    expect(
      run(`<path d="M0 0A5 3 0 0 1 10 10" transform="${ROT90}"/>`),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0A5 3 0 0 1 10 10' },
        path: ['M 0 0', 'A 5.830951894845301 9.7182531580755 0 0 1 -10 10'],
      },
    ]);
  });

  it('as-is: absolute arc with |rotation| > 80 swaps radii and shifts rotation', () => {
    expect(
      run(
        '<path d="M0 0A5 3 85 0 1 10 10A5 3 -85 0 1 20 20" transform="translate(1 1)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0A5 3 85 0 1 10 10A5 3 -85 0 1 20 20' },
        path: [
          'M 1 1',
          'A 5.587631802233314 9.312719670388855 -5 0 1 11 11',
          'A 6.064517362714932 10.107528937858222 5 0 1 21 21',
        ],
      },
    ]);
  });

  it('as-is: absolute arcs with large rotation under rotation matrix', () => {
    expect(
      run(
        `<path d="M0 0A5 3 85 0 1 10 10A5 3 -85 0 1 20 20" transform="${ROT90}"/>`,
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M0 0A5 3 85 0 1 10 10A5 3 -85 0 1 20 20' },
        path: [
          'M 0 0',
          'A 5.587631802233314 9.312719670388855 85.00000000000009 0 1 -10 10',
          'A 10.107528937858222 6.064517362714932 4.999999999999918 0 1 -20 20',
        ],
      },
    ]);
  });

  it('as-is: absolute and relative arcs with rotation exactly 80 or -80 are not swapped', () => {
    expect(
      run(
        '<path d="M1 1A5 3 80 0 1 10 10a2 4 -80 1 0 3 3" transform="translate(1 1)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M1 1A5 3 80 0 1 10 10a2 4 -80 1 0 3 3' },
        path: [
          'M 2 2',
          'A 8.01169612755476 4.807017676532856 80 0 1 11 11',
          'a 3.9999999999999996 2 9.999999999999977 1 0 3 3',
        ],
      },
    ]);
  });

  it('as-is: relative arc without large rotation', () => {
    expect(
      run('<path d="M1 1a5 3 0 0 1 10 10" transform="scale(2)"/>'),
    ).toStrictEqual([
      {
        attributes: { d: 'M1 1a5 3 0 0 1 10 10' },
        path: ['M 2 2', 'a 19.436506316151 11.661903789690601 0 0 1 20 20'],
      },
    ]);
  });

  it('as-is: relative arcs with |rotation| > 80 get rotation adjusted after transformArc', () => {
    expect(
      run(
        '<path d="M1 1a5 3 100 0 1 10 10a2 4 -100 1 0 3 3a2 4 80 1 0 3 3" transform="scale(2)"/>',
      ),
    ).toStrictEqual([
      {
        attributes: {
          d: 'M1 1a5 3 100 0 1 10 10a2 4 -100 1 0 3 3a2 4 80 1 0 3 3',
        },
        path: [
          'M 2 2',
          'a 12.565400478012736 20.942334130021226 10 0 1 20 20',
          'a 7.999999999999999 4 -9.999999999999977 1 0 6 6',
          'a 4 7.999999999999999 80.00000000000003 1 0 6 6',
        ],
      },
    ]);
  });

  it('as-is: relative arcs under rotation matrix swap radii when rotation exceeds 80', () => {
    expect(
      run(
        `<path d="M1 1a5 3 85 0 1 10 10a2 4 -85 1 0 3 3" transform="${ROT90}"/>`,
      ),
    ).toStrictEqual([
      {
        attributes: { d: 'M1 1a5 3 85 0 1 10 10a2 4 -85 1 0 3 3' },
        path: [
          'M -1 1',
          'a 5.587631802233314 9.312719670388855 85.00000000000009 0 1 -10 10',
          'a 2 4 5 1 0 -3 3',
        ],
      },
    ]);
  });
});
