import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * Runs convertPathData on a single <path> and returns its serialized
 * attributes (the `d` attribute plus any attributes that were passed in).
 *
 * @param {string} d
 * @param {Record<string, unknown>} params
 * @param {string} attrs
 * @returns {string}
 */
const run = (d, params = {}, attrs = '') => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path ${attrs} d="${d}"/></svg>`;
  const result = optimize(svg, {
    plugins: [
      {
        name: 'convertPathData',
        params,
      },
    ],
  });
  const match = /<path([^>]*)\/>/.exec(result.data);
  return match ? match[1].trim() : result.data;
};

const k = 0.5522847498;
/** @param {number} x */
const f = (x) => +x.toFixed(6);
const r = 83.37;
const a = f(r * k);
const circle = [
  'M 183.37 100',
  `C 183.37 ${f(100 + a)} ${f(100 + a)} 183.37 100 183.37`,
  `C ${f(100 - a)} 183.37 16.63 ${f(100 + a)} 16.63 100`,
  `C 16.63 ${f(100 - a)} ${f(100 - a)} 16.63 100 16.63`,
  `C ${f(100 + a)} 16.63 183.37 ${f(100 - a)} 183.37 100`,
];
const smoothCircle = [
  'M 183.37 100',
  `C 183.37 ${f(100 + a)} ${f(100 + a)} 183.37 100 183.37`,
  `S 16.63 ${f(100 + a)} 16.63 100`,
  `S ${f(100 - a)} 16.63 100 16.63`,
  `S 183.37 ${f(100 - a)} 183.37 100`,
];
/** @param {string[]} parts @param {number} n */
const take = (parts, n) => parts.slice(0, n).join(' ');

const noAbs = { utilizeAbsolute: false };
const p1 = { utilizeAbsolute: false, floatPrecision: 1 };

/** @type {[string, string, Record<string, unknown>, string, string][]} */
const cases = [
  // basic conversion / mixed output
  [
    'absolute lines become relative',
    'M 10 10 L 20 20 L 30 10',
    {},
    '',
    'd="m10 10 10 10 10-10"',
  ],
  [
    'mixed output keeps absolute curve when shorter',
    'M 10 10 L 20 20 h 5 v 5 C 1 2 3 4 5 6 Z',
    {},
    '',
    'd="m10 10 10 10h5v5C1 2 3 4 5 6Z"',
  ],
  [
    'forceAbsolutePath',
    'M 10 10 L 20 20 h 5 v 5 C 1 2 3 4 5 6 Z',
    { forceAbsolutePath: true },
    '',
    'd="M10 10 20 20H25V25C1 2 3 4 5 6Z"',
  ],
  // line shorthands
  [
    'lineShorthands on',
    'M0 0 L50 0 L50 50 L 50 80',
    noAbs,
    '',
    'd="M0 0h50v80"',
  ],
  [
    'lineShorthands off',
    'M0 0 L50 0 L50 50',
    { lineShorthands: false, utilizeAbsolute: false },
    '',
    'd="m0 0 50 0 0 50"',
  ],
  // collapse repeated
  [
    'collapseRepeated merges h v m',
    'M0 0 h10 h20 v5 v10 v-3 m 5 5 m 3 3 h 5 h -5',
    noAbs,
    '',
    'd="M0 0h30v15-3m8 8h5z"',
  ],
  [
    'collapseRepeated off',
    'M0 0 h10 h20 v5 v10 m 5 5 m 3 3',
    { collapseRepeated: false, utilizeAbsolute: false },
    '',
    'd="M0 0h10 20v5 10m5 5m3 3"',
  ],
  [
    'marker-mid blocks collapsing',
    'M0 0 h10 h20 m 1 1 m 2 2',
    noAbs,
    'style="marker-mid:url(#m)"',
    'style="marker-mid:url(#m)" d="M0 0h10 20m1 1m2 2"',
  ],
  // convertToZ
  ['convertToZ', 'M0 0 h5 v5 L 0 0', noAbs, '', 'd="M0 0h5v5z"'],
  [
    'convertToZ off',
    'M0 0 h5 v5 L 0 0',
    { convertToZ: false, utilizeAbsolute: false },
    '',
    'd="M0 0h5v5l-5-5"',
  ],
  // removeUseless
  [
    'removeUseless drops zero segments',
    'M0 0 l0 0 h0 v0 q0 0 0 0 t0 0 c0 0 0 0 0 0 s0 0 0 0 a5 5 0 0 1 0 0 L 10 10 l0 0',
    noAbs,
    '',
    'd="m0 0 10 10"',
  ],
  [
    'removeUseless off',
    'M0 0 l0 0 h0 L 10 10 l0 0 a5 5 0 0 1 0 0',
    { removeUseless: false, utilizeAbsolute: false },
    '',
    'd="M0 0zl10 10h0"',
  ],
  [
    'consecutive z are dropped',
    'M0 0 L 10 10 z z',
    noAbs,
    '',
    'd="m0 0 10 10z"',
  ],
  [
    'useless z back to start',
    'M10 10 L 20 20 L 10 10 z',
    noAbs,
    '',
    'd="m10 10 10 10z"',
  ],
  [
    'z back to start with removeUseless off',
    'M10 10 L 20 20 L 10 10 z',
    { removeUseless: false, utilizeAbsolute: false },
    '',
    'd="m10 10 10 10z"',
  ],
  // straight curves
  [
    'straightCurves converts c s q t a',
    'M0 0 c 10 0 20 0 30 0 s 10 0 20 0 q 5 5 10 10 t 10 10 t 10 10 a 5 5 0 0 1 20 0',
    noAbs,
    '',
    'd="M0 0h50l10 10 10 10 10 10a5 5 0 0 1 20 0"',
  ],
  [
    'straightCurves off',
    'M0 0 c 10 0 20 0 30 0 s 10 0 20 0 q 5 5 10 10 t 10 10 a 0 5 0 0 1 20 0',
    { straightCurves: false, utilizeAbsolute: false },
    '',
    'd="M0 0q15 0 30 0c10 0 10 0 20 0q5 5 10 10t10 10a0 5 0 0 1 20 0"',
  ],
  [
    'chained t becomes lines',
    'M0 0 q 5 5 10 10 t 10 10 t 10 10 q 3 3 5 5 t 4 4',
    noAbs,
    '',
    'd="m0 0 10 10 10 10 10 10 5 5 4 4"',
  ],
  [
    'q t with zero radius arcs',
    'M0 0 Q 5 0 10 0 T 20 0 T 30 5 a 0 5 0 0 1 20 5 a 5 0 0 1 20 5',
    noAbs,
    '',
    'd="M0 0h20q5 0 10 5l20 5"',
  ],
  // convertToQ
  [
    'convertToQ then s becomes t',
    'M 0 12 C 4 4 8 4 12 12 S 20 20 24 12',
    noAbs,
    '',
    'd="M0 12q6-12 12 0t12 0"',
  ],
  [
    'convertToQ off',
    'M 0 12 C 4 4 8 4 12 12',
    { convertToQ: false, utilizeAbsolute: false },
    '',
    'd="M0 12c4-8 8-8 12 0"',
  ],
  [
    'convertToQ y mismatch',
    'M 0 0 C 4 4 8 -4 12 12',
    noAbs,
    '',
    'd="M0 0c4 4 8-4 12 12"',
  ],
  [
    'convertToQ not shorter',
    'M 0 12 C 4.123 4.123 7.877 4.123 12 12',
    noAbs,
    '',
    'd="M0 12c4.123-7.877 7.877-7.877 12 0"',
  ],
  // curve smooth shorthands
  [
    'curveSmoothShorthands c s variants',
    'M0 0 c 1 2 3 4 5 6 c 2 2 4 6 6 5 c 5 5 6 6 7 8 s 2 2 3 3 c 1 1 2 2 3 3',
    noAbs,
    '',
    'd="M0 0c1 2 3 4 5 6s4 6 6 5c5 5 6 6 7 8s2 2 3 3l3 3"',
  ],
  [
    'curve after line becomes line',
    'M0 0 h 5 c 0 0 3 3 6 6',
    noAbs,
    '',
    'd="M0 0h5l6 6"',
  ],
  [
    'curveSmoothShorthands off',
    'M0 0 c 1 2 3 4 5 6 c 2 2 4 6 6 5',
    { curveSmoothShorthands: false, utilizeAbsolute: false },
    '',
    'd="M0 0c1 2 3 4 5 6 2 2 4 6 6 5"',
  ],
  [
    'quadratic q t variants',
    'M0 0 q 5 5 10 0 q 5 -5 10 0 q 1 1 2 2 t 3 3 q 7 7 1 1 t 5 5 q 9 1 3 3',
    noAbs,
    '',
    'd="M0 0q5 5 10 0t10 0l2 2 3 3 1 1 5 5q9 1 3 3"',
  ],
  // arc rounding
  [
    'smartArcRounding rounds radius',
    'M 0 0 a 1234.567 1234.567 0 0 1 10 0 a 20.5 20.5 0 0 1 10 0',
    noAbs,
    '',
    'd="M0 0a1235 1235 0 0 1 10 0 20.5 20.5 0 0 1 10 0"',
  ],
  [
    'smartArcRounding off',
    'M 0 0 a 1234.567 1234.567 0 0 1 10 0',
    { smartArcRounding: false, utilizeAbsolute: false },
    '',
    'd="M0 0a1234.567 1234.567 0 0 1 10 0"',
  ],
  // precision
  [
    'floatPrecision false',
    'M 0.123456 0.654321 l 1.23456 2.34567 h 3.33333 v 1.11111 a 5.55555 5.55555 0 0 1 3.2 4.1',
    { floatPrecision: false, utilizeAbsolute: false },
    '',
    'd="m0 1 1 2h3v1a6 6 0 0 1 3 4"',
  ],
  [
    'floatPrecision 0',
    'M 0.4 0.4 l 1.25 3 .25 2 .25 3 .25 2 h .3 v .3 a 5.5 5.5 0 0 1 3.2 4.1',
    { floatPrecision: 0, utilizeAbsolute: false },
    '',
    'd="m0 0 2 3v7h1v1l3 4"',
  ],
  [
    'floatPrecision 1 accumulates error',
    'M 0 0 l .25 3 .25 2 .25 3 .25 2 .25 3 .25 2',
    { floatPrecision: 1, utilizeAbsolute: false },
    '',
    'd="m0 0 .3 3 .2 2 .3 3 .2 2 .3 3 .2 2"',
  ],
  [
    'floatPrecision 0 mixed commands',
    'M 0 0 l .25 3 .25 2 .25 3 .25 2 h .25 h -.25 v .25 c 1.55 1.55 2.55 2.55 3.55 3.55',
    { floatPrecision: 0, utilizeAbsolute: false },
    '',
    'd="M0 0v3l1 2v5l4 4"',
  ],
  // moveto handling
  [
    'consecutive M keeps last',
    'M 10 10 M 20 20 L 30 30',
    noAbs,
    '',
    'd="m20 20 10 10"',
  ],
  ['only movetos', 'M 10 10 M 20 20', noAbs, '', 'd="M20 20"'],
  [
    'mixed m commands',
    'M 10 10 m 5 5 l 5 5 m 5 5 m -5 -5',
    noAbs,
    '',
    'd="m15 15 5 5m0 0"',
  ],
  [
    'multiple subpaths with z',
    'M0 0 L 5 5 z M 10 10 L 15 15 L 10 10 z m 3 3 l 4 4 z',
    noAbs,
    '',
    'd="m0 0 5 5zm10 10 5 5zm3 3 4 4z"',
  ],
  [
    'multiple subpaths going home',
    'M0 0 h 5 v 5 L 0 0 M 10 10 h 5 v 5 L 10 10',
    noAbs,
    '',
    'd="M0 0h5v5zm10 10h5v5z"',
  ],
  // stroke / linecap / marker safety
  [
    'stroke blocks convertToZ',
    'M0 0 h5 v5 L 0 0',
    noAbs,
    'stroke="red"',
    'stroke="red" d="M0 0h5v5l-5-5"',
  ],
  [
    'round stroke allows convertToZ',
    'M0 0 h5 v5 L 0 0',
    noAbs,
    'stroke="red" stroke-linecap="round" stroke-linejoin="round"',
    'stroke="red" stroke-linecap="round" stroke-linejoin="round" d="M0 0h5v5z"',
  ],
  [
    'stroke none allows convertToZ',
    'M0 0 h5 v5 L 0 0',
    noAbs,
    'stroke="none"',
    'stroke="none" d="M0 0h5v5z"',
  ],
  [
    'linecap keeps first zero-length draw',
    'M0 0 l0 0 l 5 5 l 0 0 m 5 5 l 0 0',
    noAbs,
    'stroke="red" stroke-linecap="square"',
    'stroke="red" stroke-linecap="square" d="M0 0h0l5 5m5 5h0"',
  ],
  [
    'stroke without linecap removes useless and z',
    'M0 0 l 5 5 l 0 0 z',
    noAbs,
    'stroke="red"',
    'stroke="red" d="m0 0 5 5z"',
  ],
  [
    'stroke with z next to line',
    'M0 0 h5 v5 L 0 0 z',
    noAbs,
    'stroke="red"',
    'stroke="red" d="M0 0h5v5z"',
  ],
  [
    'dynamic stroke and linecap',
    'M0 0 h5 v5 L 0 0 l0 0 m 1 1 l 0 0',
    noAbs,
    'stroke="currentColor" style="stroke-linecap:var(--x)"',
    'stroke="currentColor" style="stroke-linecap:var(--x)" d="M0 0h5v5l-5-5m1 1h0"',
  ],
  [
    'markers only path gets z',
    'M 10 10',
    noAbs,
    'marker-start="url(#m)"',
    'marker-start="url(#m)" d="M10 10"',
  ],
  [
    'markers only path with two movetos',
    'M 10 10 M 20 20',
    noAbs,
    'marker-end="url(#m)"',
    'marker-end="url(#m)" d="M20 20"',
  ],
  // transforms
  [
    'applyTransforms bakes transform',
    'M 10 10 L 20 20 h 5',
    {},
    'transform="translate(5 5)"',
    'd="m15 15 10 10h5"',
  ],
  [
    'applyTransforms off keeps transform',
    'M 10 10 L 20 20 h 5',
    { applyTransforms: false },
    'transform="translate(5 5)"',
    'transform="translate(5 5)" d="m10 10 10 10h5"',
  ],
  // makeArcs
  [
    'makeArcs: single quarter curve stays a curve',
    take(circle, 2),
    p1,
    '',
    'd="M183.4 100c0 46-37.4 83.4-83.4 83.4"',
  ],
  [
    'makeArcs: two curves become a half circle',
    take(circle, 3),
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0"',
  ],
  [
    'makeArcs: three curves become a large arc',
    take(circle, 4),
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-83.4-83.4"',
  ],
  [
    'makeArcs: full circle splits into two arcs',
    take(circle, 5),
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0 83.4 83.4 0 0 1 166.8 0"',
  ],
  [
    'makeArcs: full circle with z',
    take(circle, 5) + ' z',
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0 83.4 83.4 0 0 1 166.8 0"',
  ],
  [
    'makeArcs: arc followed by a line',
    take(circle, 3) + ' L 5 5',
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0l-11.6-95"',
  ],
  [
    'makeArcs: smooth s curves',
    take(smoothCircle, 2),
    p1,
    '',
    'd="M183.4 100c0 46-37.4 83.4-83.4 83.4"',
  ],
  [
    'makeArcs: smooth s curves half circle',
    take(smoothCircle, 3),
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0"',
  ],
  [
    'makeArcs: smooth s curves three quarters',
    take(smoothCircle, 4),
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-83.4-83.4"',
  ],
  [
    'makeArcs: smooth s full circle',
    take(smoothCircle, 5) + ' z',
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0 83.4 83.4 0 0 1 166.8 0"',
  ],
  [
    'makeArcs: trailing s after consumed curves',
    take(smoothCircle, 3) + ' s 1 1 2 2 s 3 3 4 4',
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0c0-46 1 1 2 2l4 4"',
  ],
  [
    'makeArcs: trailing S after one curve',
    take(smoothCircle, 2) + ' S 1 1 2 2',
    p1,
    '',
    'd="M183.4 100c0 46-37.4 83.4-83.4 83.4s-99-182.4-98-181.4"',
  ],
  [
    'makeArcs: non-matching curve after full circle',
    take(circle, 5) + ' C 1 1 2 2 3 3',
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0 83.4 83.4 0 0 1 166.8 0c-182.4-99-181.4-98-180.4-97"',
  ],
  [
    'makeArcs: existing arc followed by a curve is kept',
    `M 183.37 100 A 83.37 83.37 0 0 1 100 183.37 C ${f(100 - a)} 183.37 16.63 ${f(100 + a)} 16.63 100`,
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 0 1-83.4 83.4c-46 0-83.4-37.4-83.4-83.4"',
  ],
  [
    'makeArcs: existing arc extended by two curves',
    `M 183.37 100 A 83.37 83.37 0 0 1 100 183.37 C ${f(100 - a)} 183.37 16.63 ${f(100 + a)} 16.63 100 C 16.63 ${f(100 - a)} ${f(100 - a)} 16.63 100 16.63`,
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 0 1-83.4 83.4 83.4 83.4 0 1 1 0-166.8"',
  ],
  [
    'makeArcs: merges with previous curve',
    `M 183.37 100 C 183.37 146.044 146.044 183.37 100 183.37 C ${f(100 - a)} 183.37 16.63 ${f(100 + a)} 16.63 100 C 16.63 ${f(100 - a)} ${f(100 - a)} 16.63 100 16.63`,
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-83.4-83.4"',
  ],
  [
    'makeArcs: counter-clockwise sweep',
    `M 183.37 100 C 183.37 53.956 146.044 16.63 100 16.63 C ${f(100 - a)} 16.63 16.63 53.956 16.63 100`,
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 0-166.8 0"',
  ],
  [
    'makeArcs: mixed absolute output',
    take(circle, 3),
    { utilizeAbsolute: true, floatPrecision: 1 },
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0"',
  ],
  [
    'makeArcs: forceAbsolutePath',
    take(circle, 3),
    { forceAbsolutePath: true, floatPrecision: 1 },
    '',
    'd="M183.4 100A83.4 83.4 0 1 1 16.6 100"',
  ],
  [
    'makeArcs: disabled',
    take(circle, 3),
    { makeArcs: false, ...p1 },
    '',
    'd="M183.4 100c0 46-37.4 83.4-83.4 83.4s-83.4-37.4-83.4-83.4"',
  ],
  [
    'makeArcs: tight threshold rejects arc',
    take(circle, 3),
    { ...p1, makeArcs: { threshold: 0.01, tolerance: 0.01 } },
    '',
    'd="M183.4 100c0 46-37.4 83.4-83.4 83.4s-83.4-37.4-83.4-83.4"',
  ],
  [
    'makeArcs: loose threshold accepts arc',
    take(circle, 3),
    { ...p1, makeArcs: { threshold: 20, tolerance: 20 } },
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0"',
  ],
  [
    'makeArcs: floatPrecision 2',
    take(circle, 3),
    { utilizeAbsolute: false, floatPrecision: 2 },
    '',
    'd="M183.37 100a83.37 83.37 0 1 1-166.74 0"',
  ],
  [
    'makeArcs: floatPrecision 0',
    take(circle, 3),
    { utilizeAbsolute: false, floatPrecision: 0 },
    '',
    'd="M183 100a83 83 0 1 1-166 0"',
  ],
  [
    'makeArcs: floatPrecision false',
    take(circle, 3),
    { utilizeAbsolute: false, floatPrecision: false },
    '',
    'd="M183 100a83 83 0 1 1-167 0"',
  ],
  [
    'makeArcs: smartArcRounding off',
    take(circle, 4),
    { ...p1, smartArcRounding: false },
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-83.4-83.4"',
  ],
  [
    'makeArcs: lineShorthands after arc',
    take(circle, 3) + ' h 5 v 5',
    p1,
    '',
    'd="M183.4 100a83.4 83.4 0 1 1-166.8 0h5v5"',
  ],
];

describe('convertPathData filters pin', () => {
  for (const [name, d, params, attrs, expected] of cases) {
    it(`as-is: ${name}`, () => {
      expect(run(d, params, attrs)).toBe(expected);
    });
  }
});
