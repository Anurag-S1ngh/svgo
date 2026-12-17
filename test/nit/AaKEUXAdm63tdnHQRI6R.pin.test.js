import { describe, expect, it } from 'vitest';
import { parseSvg } from '../../lib/parser.js';
import { visit } from '../../lib/util/visit.js';
import { applyTransforms } from '../../plugins/applyTransforms.js';

/**
 * @param {string} svg
 * @param {{ transformPrecision?: number, applyTransformsStroked?: boolean }} [params]
 */
const applyPlugin = (svg, params = {}) => {
  const root = parseSvg(svg, 'pin.svg');
  const visitor = applyTransforms(
    root,
    { transformPrecision: 5, applyTransformsStroked: true, ...params },
    { multipassCount: 0 },
  );
  if (visitor) {
    visit(root, visitor);
  }
  return root;
};

/**
 * Runs the real applyTransforms plugin and returns every element that has a
 * `d` attribute, with its remaining attributes and the transformed path data
 * (the plugin mutates `pathJS` in place and does not rewrite `d`).
 *
 * @param {string} svg
 * @param {{ transformPrecision?: number, applyTransformsStroked?: boolean }} [params]
 */
const run = (svg, params = {}) => {
  const root = applyPlugin(svg, params);
  /** @type {{ name: string, attrs: Record<string, string>, pathJS: unknown }[]} */
  const out = [];
  /** @param {any} node */
  const walk = (node) => {
    if (node.type === 'element' && node.attributes.d != null) {
      out.push({
        name: node.name,
        attrs: { ...node.attributes },
        pathJS: node.pathJS,
      });
    }
    for (const child of node.children || []) {
      walk(child);
    }
  };
  walk(root);
  return out;
};

/**
 * @param {string} attrs
 * @param {string} [pre]
 */
const path = (attrs, pre = '') => `<svg>${pre}<path ${attrs}/></svg>`;

const T = 'transform="translate(5 6)"';
const UNCHANGED = [
  { name: 'path', attrs: { d: 'M1 2L3 4', transform: 'translate(5 6)' } },
];

/** @param {ReturnType<typeof run>} result */
const withoutPathJS = (result) =>
  result.map(({ name, attrs, pathJS }) => {
    expect(pathJS).toBeUndefined();
    return { name, attrs };
  });

describe('as-is: applyTransforms early returns', () => {
  it('as-is: element without d is ignored', () => {
    const root = applyPlugin(path(T));
    // @ts-expect-error children typing
    expect(root.children[0].children[0].attributes).toStrictEqual({
      transform: 'translate(5 6)',
    });
  });

  it('as-is: element with id keeps its transform', () => {
    const result = run(path(`id="a" d="M1 2L3 4" ${T}`));
    expect(result).toStrictEqual([
      {
        name: 'path',
        attrs: { id: 'a', d: 'M1 2L3 4', transform: 'translate(5 6)' },
        pathJS: undefined,
      },
    ]);
  });

  it('as-is: missing or empty transform is untouched', () => {
    expect(withoutPathJS(run(path('d="M1 2L3 4"')))).toStrictEqual([
      { name: 'path', attrs: { d: 'M1 2L3 4' } },
    ]);
    expect(withoutPathJS(run(path('d="M1 2L3 4" transform=""')))).toStrictEqual(
      [{ name: 'path', attrs: { d: 'M1 2L3 4', transform: '' } }],
    );
  });

  it('as-is: style attribute blocks the transform', () => {
    expect(
      withoutPathJS(run(path(`d="M1 2L3 4" style="fill:red" ${T}`))),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M1 2L3 4',
          style: 'fill:red',
          transform: 'translate(5 6)',
        },
      },
    ]);
  });

  it('as-is: url() reference in a referencing prop blocks the transform', () => {
    expect(
      withoutPathJS(run(path(`d="M1 2L3 4" fill="url(#g)" ${T}`))),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', fill: 'url(#g)', transform: 'translate(5 6)' },
      },
    ]);
  });

  it('as-is: non-url referencing prop does not block the transform', () => {
    expect(run(path(`d="M1 2L3 4" fill="red" ${T}`))).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', fill: 'red' },
        pathJS: [
          { command: 'M', args: [6, 8] },
          { command: 'L', args: [8, 10] },
        ],
      },
    ]);
  });

  it('as-is: transform overridden in <style> blocks, identical one passes', () => {
    expect(
      withoutPathJS(
        run(
          path(`d="M1 2L3 4" ${T}`, '<style>path{transform:scale(2)}</style>'),
        ),
      ),
    ).toStrictEqual(UNCHANGED);
    expect(
      run(
        path(
          `d="M1 2L3 4" ${T}`,
          '<style>path{transform:translate(5 6)}</style>',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4' },
        pathJS: [
          { command: 'M', args: [6, 8] },
          { command: 'L', args: [8, 10] },
        ],
      },
    ]);
  });

  it('as-is: dynamic stroke or stroke-width blocks the transform', () => {
    expect(
      withoutPathJS(
        run(path(`d="M1 2L3 4" ${T}`, '<style>path:hover{stroke:red}</style>')),
      ),
    ).toStrictEqual(UNCHANGED);
    expect(
      withoutPathJS(
        run(
          path(
            `d="M1 2L3 4" ${T}`,
            '<style>path:hover{stroke-width:3}</style>',
          ),
        ),
      ),
    ).toStrictEqual(UNCHANGED);
  });

  it('as-is: any element with d is processed, not only path', () => {
    expect(
      run('<svg><rect d="M1 2L3 4" transform="translate(1 1)"/></svg>'),
    ).toStrictEqual([
      {
        name: 'rect',
        attrs: { d: 'M1 2L3 4' },
        pathJS: [
          { command: 'M', args: [2, 3] },
          { command: 'L', args: [4, 5] },
        ],
      },
    ]);
  });

  it('as-is: multiple transforms are multiplied', () => {
    expect(
      run(path('d="M1 2L3 4" transform="translate(1 1) scale(2)"')),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4' },
        pathJS: [
          { command: 'M', args: [3, 5] },
          { command: 'L', args: [7, 9] },
        ],
      },
    ]);
  });
});

describe('as-is: applyTransforms stroke handling', () => {
  it('as-is: stroke with applyTransformsStroked=false returns early', () => {
    expect(
      withoutPathJS(
        run(path(`d="M1 2L3 4" stroke="red" ${T}`), {
          applyTransformsStroked: false,
        }),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M1 2L3 4',
          stroke: 'red',
          transform: 'translate(5 6)',
        },
      },
    ]);
  });

  it('as-is: stroke none is transformed even when stroked is disabled', () => {
    expect(
      run(path('d="M1 2L3 4" stroke="none" transform="scale(2 3)"'), {
        applyTransformsStroked: false,
      }),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'none' },
        pathJS: [
          { command: 'M', args: [2, 6] },
          { command: 'L', args: [6, 12] },
        ],
      },
    ]);
  });

  it('as-is: stroke with non-uniform scale returns early', () => {
    expect(
      withoutPathJS(
        run(path('d="M1 2L3 4" stroke="red" transform="scale(2 3)"')),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'red', transform: 'scale(2 3)' },
      },
    ]);
  });

  it('as-is: uniform scale sets default stroke-width', () => {
    expect(
      run(path('d="M1 2L3 4" stroke="red" transform="scale(2)"')),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'red', 'stroke-width': '2' },
        pathJS: [
          { command: 'M', args: [2, 4] },
          { command: 'L', args: [6, 8] },
        ],
      },
    ]);
  });

  it('as-is: uniform scale scales width, dashoffset and dasharray', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="1.5px" stroke-dashoffset=" 2 " stroke-dasharray=" 1,2 .5" transform="scale(2)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M1 2L3 4',
          stroke: 'red',
          'stroke-width': '3px',
          'stroke-dashoffset': '4',
          'stroke-dasharray': '2,4 1',
        },
        pathJS: [
          { command: 'M', args: [2, 4] },
          { command: 'L', args: [6, 8] },
        ],
      },
    ]);
  });

  it('as-is: non-scaling-stroke leaves stroke attributes alone', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="3" stroke-dashoffset="2" stroke-dasharray="1 2" vector-effect="non-scaling-stroke" transform="scale(2)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M1 2L3 4',
          stroke: 'red',
          'stroke-width': '3',
          'stroke-dashoffset': '2',
          'stroke-dasharray': '1 2',
          'vector-effect': 'non-scaling-stroke',
        },
        pathJS: [
          { command: 'M', args: [2, 4] },
          { command: 'L', args: [6, 8] },
        ],
      },
    ]);
  });

  it('as-is: scale 1 (translate) leaves stroke attributes alone', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="3" stroke-dasharray="1 2" transform="translate(4 5)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M1 2L3 4',
          stroke: 'red',
          'stroke-width': '3',
          'stroke-dasharray': '1 2',
        },
        pathJS: [
          { command: 'M', args: [5, 7] },
          { command: 'L', args: [7, 9] },
        ],
      },
    ]);
  });

  it('as-is: rotation keeps stroke-width (scale 1) with float noise', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="3" transform="rotate(90)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'red', 'stroke-width': '3' },
        pathJS: [
          { command: 'M', args: [-2, 1.0000000000000002] },
          { command: 'L', args: [-4, 3.0000000000000004] },
        ],
      },
    ]);
  });

  it('as-is: both mirrored matrix shapes are accepted for stroke', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="3" transform="matrix(0 2 2 0 0 0)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'red', 'stroke-width': '6' },
        pathJS: [
          { command: 'M', args: [4, 2] },
          { command: 'L', args: [8, 6] },
        ],
      },
    ]);
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="3" transform="matrix(-2 0 0 2 0 0)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'red', 'stroke-width': '6' },
        pathJS: [
          { command: 'M', args: [-2, 4] },
          { command: 'L', args: [-6, 8] },
        ],
      },
    ]);
  });

  it('as-is: stroke from <style> or inheritance is honoured', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" transform="scale(3)"',
          '<style>path{stroke:blue;stroke-width:2}</style>',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', 'stroke-width': '6' },
        pathJS: [
          { command: 'M', args: [3, 6] },
          { command: 'L', args: [9, 12] },
        ],
      },
    ]);
    expect(
      run('<svg stroke="red"><path d="M1 2L3 4" transform="scale(3)"/></svg>'),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', 'stroke-width': '3' },
        pathJS: [
          { command: 'M', args: [3, 6] },
          { command: 'L', args: [9, 12] },
        ],
      },
    ]);
  });

  it('as-is: transformPrecision rounds the scale used for stroke-width', () => {
    expect(
      run(
        path(
          'd="M1 2L3 4" stroke="red" stroke-width="1" transform="scale(1.123456)"',
        ),
        { transformPrecision: 2 },
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4', stroke: 'red', 'stroke-width': '1.12' },
        pathJS: [
          { command: 'M', args: [1.123456, 2.246912] },
          { command: 'L', args: [3.370368, 4.493824] },
        ],
      },
    ]);
  });
});

describe('as-is: applyTransforms path commands', () => {
  it('as-is: every command type is transformed and H/V become L/l', () => {
    expect(
      run(
        path(
          'd="M10 20 m1 2 H5 h3 V7 v8 L1 2 l3 4 C1 2 3 4 5 6 c1 2 3 4 5 6 S1 2 3 4 s1 2 3 4 Q1 2 3 4 q1 2 3 4 T5 6 t1 2 Z" transform="matrix(2 0 0 3 5 6)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M10 20 m1 2 H5 h3 V7 v8 L1 2 l3 4 C1 2 3 4 5 6 c1 2 3 4 5 6 S1 2 3 4 s1 2 3 4 Q1 2 3 4 q1 2 3 4 T5 6 t1 2 Z',
        },
        pathJS: [
          { command: 'M', args: [25, 66] },
          { command: 'm', args: [2, 6] },
          { command: 'L', args: [15, 72] },
          { command: 'l', args: [6, 0] },
          { command: 'L', args: [21, 27] },
          { command: 'l', args: [0, 24] },
          { command: 'L', args: [7, 12] },
          { command: 'l', args: [6, 12] },
          { command: 'C', args: [7, 12, 11, 18, 15, 24] },
          { command: 'c', args: [2, 6, 6, 12, 10, 18] },
          { command: 'S', args: [7, 12, 11, 18] },
          { command: 's', args: [2, 6, 6, 12] },
          { command: 'Q', args: [7, 12, 11, 18] },
          { command: 'q', args: [2, 6, 6, 12] },
          { command: 'T', args: [15, 24] },
          { command: 't', args: [2, 6] },
          { command: 'Z', args: [] },
        ],
      },
    ]);
  });

  it('as-is: H/V after relative h/v use the tracked cursor', () => {
    expect(
      run(path('d="M1 2h3v4H10V8h1v2Z" transform="translate(1 1)"')),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2h3v4H10V8h1v2Z' },
        pathJS: [
          { command: 'M', args: [2, 3] },
          { command: 'l', args: [3, 0] },
          { command: 'l', args: [0, 4] },
          { command: 'L', args: [11, 7] },
          { command: 'L', args: [11, 9] },
          { command: 'l', args: [1, 0] },
          { command: 'l', args: [0, 2] },
          { command: 'Z', args: [] },
        ],
      },
    ]);
  });

  it('as-is: closepath resets the cursor to the subpath start', () => {
    expect(
      run(path('d="M1 2L5 6ZH9V1z" transform="matrix(1 0 0 2 0 0)"')),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L5 6ZH9V1z' },
        pathJS: [
          { command: 'M', args: [1, 4] },
          { command: 'L', args: [5, 12] },
          { command: 'Z', args: [] },
          { command: 'L', args: [9, 4] },
          { command: 'L', args: [9, 2] },
          { command: 'z', args: [] },
        ],
      },
    ]);
    expect(
      run(path('d="M1 2L3 4zH9" transform="translate(100 200)"')),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2L3 4zH9' },
        pathJS: [
          { command: 'M', args: [101, 202] },
          { command: 'L', args: [103, 204] },
          { command: 'z', args: [] },
          { command: 'L', args: [109, 202] },
        ],
      },
    ]);
  });

  it('as-is: relative moveto resets the subpath start used by closepath', () => {
    expect(
      run(path('d="M5 5m1 1zh2v3" transform="translate(100 200)"')),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M5 5m1 1zh2v3' },
        pathJS: [
          { command: 'M', args: [105, 205] },
          { command: 'm', args: [1, 1] },
          { command: 'z', args: [] },
          { command: 'l', args: [2, 0] },
          { command: 'l', args: [0, 3] },
        ],
      },
    ]);
    expect(run(path('d="M1 2m3 4H9V1" transform="scale(2)"'))).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2m3 4H9V1' },
        pathJS: [
          { command: 'M', args: [2, 4] },
          { command: 'm', args: [6, 8] },
          { command: 'L', args: [18, 12] },
          { command: 'L', args: [18, 2] },
        ],
      },
    ]);
  });

  it('as-is: cursor is tracked through curves and arcs', () => {
    const cases = [
      [
        'M1 2C3 4 5 6 7 8H9c1 2 3 4 5 6V9',
        [
          { command: 'M', args: [101, 202] },
          { command: 'C', args: [103, 204, 105, 206, 107, 208] },
          { command: 'L', args: [109, 208] },
          { command: 'c', args: [1, 2, 3, 4, 5, 6] },
          { command: 'L', args: [114, 209] },
        ],
      ],
      [
        'M1 2S3 4 5 6H9s1 2 3 4V9',
        [
          { command: 'M', args: [101, 202] },
          { command: 'S', args: [103, 204, 105, 206] },
          { command: 'L', args: [109, 206] },
          { command: 's', args: [1, 2, 3, 4] },
          { command: 'L', args: [112, 209] },
        ],
      ],
      [
        'M1 2Q3 4 5 6H9q1 2 3 4V9',
        [
          { command: 'M', args: [101, 202] },
          { command: 'Q', args: [103, 204, 105, 206] },
          { command: 'L', args: [109, 206] },
          { command: 'q', args: [1, 2, 3, 4] },
          { command: 'L', args: [112, 209] },
        ],
      ],
      [
        'M1 2T5 6H9t3 4V9',
        [
          { command: 'M', args: [101, 202] },
          { command: 'T', args: [105, 206] },
          { command: 'L', args: [109, 206] },
          { command: 't', args: [3, 4] },
          { command: 'L', args: [112, 209] },
        ],
      ],
      [
        'M1 2A3 3 0 0 1 5 6H9a1 1 0 0 1 3 4V9',
        [
          { command: 'M', args: [101, 202] },
          { command: 'A', args: [3, 3, 0, 0, 1, 105, 206] },
          { command: 'L', args: [109, 206] },
          { command: 'a', args: [2.5, 2.5, 0, 0, 1, 3, 4] },
          { command: 'L', args: [112, 209] },
        ],
      ],
    ];
    for (const [d, pathJS] of cases) {
      expect(
        run(path(`d="${d}" transform="translate(100 200)"`)),
      ).toStrictEqual([{ name: 'path', attrs: { d }, pathJS }]);
    }
  });
});

describe('as-is: applyTransforms arcs', () => {
  it('as-is: absolute and relative arcs under a scale matrix', () => {
    expect(
      run(
        path(
          'd="M1 2A3 4 0 0 1 5 6a1 2 30 1 0 3 4" transform="matrix(2 0 0 3 5 6)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2A3 4 0 0 1 5 6a1 2 30 1 0 3 4' },
        pathJS: [
          { command: 'M', args: [7, 12] },
          { command: 'A', args: [6, 12, 0, 0, 1, 15, 24] },
          {
            command: 'a',
            args: [
              5.00984852251346, 13.237962306474438, 17.507635551344237, 1, 0, 6,
              12,
            ],
          },
        ],
      },
    ]);
  });

  it('as-is: rotation over 80 degrees swaps radii and shifts by 90', () => {
    expect(
      run(
        path(
          'd="M1 2A3 4 90 0 1 5 6a1 2 -90 1 0 3 4A2 1 100 0 0 7 8a3 5 -100 0 0 1 1" transform="translate(5 6)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: {
          d: 'M1 2A3 4 90 0 1 5 6a1 2 -90 1 0 3 4A2 1 100 0 0 7 8a3 5 -100 0 0 1 1',
        },
        pathJS: [
          { command: 'M', args: [6, 8] },
          { command: 'A', args: [3, 4, 90, 0, 1, 10, 12] },
          {
            command: 'a',
            args: [4.272001872658765, 2.1360009363293826, 0, 1, 0, 3, 4],
          },
          {
            command: 'A',
            args: [1, 1.9999999999999998, 10, 0, 0, 12, 14],
          },
          {
            command: 'a',
            args: [4.999999999999999, 3, -9.999999999999977, 0, 0, 1, 1],
          },
        ],
      },
    ]);
  });

  it('as-is: rotation of exactly 80 degrees is not swapped', () => {
    expect(
      run(
        path(
          'd="M1 2A3 4 80 0 1 5 6a1 2 -80 1 0 3 4" transform="translate(5 6)"',
        ),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2A3 4 80 0 1 5 6a1 2 -80 1 0 3 4' },
        pathJS: [
          { command: 'M', args: [6, 8] },
          {
            command: 'A',
            args: [
              2.9999999999999996, 3.9999999999999996, 80.00000000000003, 0, 1,
              10, 12,
            ],
          },
          {
            command: 'a',
            args: [
              3.8747273245522695, 1.937363662276135, 9.999999999999977, 1, 0, 3,
              4,
            ],
          },
        ],
      },
    ]);
  });

  it('as-is: arcs under a rotation matrix produce float noise', () => {
    expect(
      run(
        path('d="M1 2a3 4 0 0 1 5 6L1 1A2 2 0 0 0 4 4" transform="rotate(45)"'),
      ),
    ).toStrictEqual([
      {
        name: 'path',
        attrs: { d: 'M1 2a3 4 0 0 1 5 6L1 1A2 2 0 0 0 4 4' },
        pathJS: [
          { command: 'M', args: [-0.7071067811865474, 2.121320343559643] },
          {
            command: 'a',
            args: [
              3.3634060117684275, 4.48454134902457, 45, 0, 1,
              -0.707106781186547, 7.778174593052023,
            ],
          },
          {
            command: 'L',
            args: [1.1102230246251565e-16, 1.414213562373095],
          },
          {
            command: 'A',
            args: [
              2.1213203435596424, 2.1213203435596424, 0, 0, 0,
              4.440892098500626e-16, 5.65685424949238,
            ],
          },
        ],
      },
    ]);
  });
});
