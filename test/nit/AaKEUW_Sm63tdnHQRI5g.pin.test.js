import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} transform
 * @param {Record<string, unknown>} params
 * @returns {string | null}
 */
const run = (transform, params = {}) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><g transform="${transform}"/></svg>`;
  const { data } = optimize(svg, {
    plugins: [{ name: 'convertTransform', params }],
  });
  const match = /<g( transform="([^"]*)")?/.exec(data);
  return match && match[2] !== undefined ? match[2] : null;
};

/** @type {Array<[string, string, Record<string, unknown>, string | null]>} */
const cases = [
  [
    'as-is: #1 matrix(1 0 0 1 10 20) {}',
    'matrix(1 0 0 1 10 20)',
    {},
    'translate(10 20)',
  ],
  [
    'as-is: #2 matrix(0 1 -1 0 0 0) {}',
    'matrix(0 1 -1 0 0 0)',
    {},
    'rotate(90)',
  ],
  [
    'as-is: #3 matrix(0.5 0 0 0.5 0 0) {}',
    'matrix(0.5 0 0 0.5 0 0)',
    {},
    'scale(.5)',
  ],
  [
    'as-is: #4 matrix(0.5 0 0 0.5 0 0) {"matrixToTransform":false}',
    'matrix(0.5 0 0 0.5 0 0)',
    { matrixToTransform: false },
    'matrix(.5 0 0 .5 0 0)',
  ],
  [
    'as-is: #5 matrix(0.707 0.707 -0.707 0.707 0 0) {}',
    'matrix(0.707 0.707 -0.707 0.707 0 0)',
    {},
    'rotate(45)',
  ],
  [
    'as-is: #6 matrix(1 0 0 1 10 20) {"collapseIntoOne":false}',
    'matrix(1 0 0 1 10 20)',
    { collapseIntoOne: false },
    'translate(10 20)',
  ],
  [
    'as-is: #7 matrix(2 0 0 3 5 7) {}',
    'matrix(2 0 0 3 5 7)',
    {},
    'matrix(2 0 0 3 5 7)',
  ],
  [
    'as-is: #8 matrix(1 0.5 0 1 0 0) {}',
    'matrix(1 0.5 0 1 0 0)',
    {},
    'skewY(27)',
  ],
  [
    'as-is: #9 matrix(1.123456 0 0 1.123456 3.14159 2.71828) {}',
    'matrix(1.123456 0 0 1.123456 3.14159 2.71828)',
    {},
    'translate(3.142 2.718)scale(1.12346)',
  ],
  ['as-is: #10 translate(10 0) {}', 'translate(10 0)', {}, 'translate(10)'],
  [
    'as-is: #11 translate(10 0) {"shortTranslate":false}',
    'translate(10 0)',
    { shortTranslate: false },
    'translate(10 0)',
  ],
  ['as-is: #12 translate(10 5) {}', 'translate(10 5)', {}, 'translate(10 5)'],
  ['as-is: #13 translate(10) {}', 'translate(10)', {}, 'translate(10)'],
  ['as-is: #14 scale(2 2) {}', 'scale(2 2)', {}, 'scale(2)'],
  [
    'as-is: #15 scale(2 2) {"shortScale":false}',
    'scale(2 2)',
    { shortScale: false },
    'scale(2 2)',
  ],
  ['as-is: #16 scale(2 3) {}', 'scale(2 3)', {}, 'scale(2 3)'],
  [
    'as-is: #17 translate(10 20) rotate(45) translate(-10 -20) {"collapseIntoOne":false}',
    'translate(10 20) rotate(45) translate(-10 -20)',
    { collapseIntoOne: false },
    'rotate(45 10 20)',
  ],
  [
    'as-is: #18 translate(10 20) rotate(45) translate(-10 -20) {"collapseIntoOne":false,"shortRotate":false}',
    'translate(10 20) rotate(45) translate(-10 -20)',
    { collapseIntoOne: false, shortRotate: false },
    'translate(10 20)rotate(45)translate(-10 -20)',
  ],
  [
    'as-is: #19 translate(10 20) rotate(45) translate(-10 -21) {"collapseIntoOne":false}',
    'translate(10 20) rotate(45) translate(-10 -21)',
    { collapseIntoOne: false },
    'translate(10 20)rotate(45)translate(-10 -21)',
  ],
  [
    'as-is: #20 translate(10 20) rotate(45) translate(-11 -20) {"collapseIntoOne":false}',
    'translate(10 20) rotate(45) translate(-11 -20)',
    { collapseIntoOne: false },
    'translate(10 20)rotate(45)translate(-11 -20)',
  ],
  [
    'as-is: #21 translate(10 20) scale(2) translate(-10 -20) {"collapseIntoOne":false}',
    'translate(10 20) scale(2) translate(-10 -20)',
    { collapseIntoOne: false },
    'translate(10 20)scale(2)translate(-10 -20)',
  ],
  [
    'as-is: #22 rotate(45) translate(-10 -20) {"collapseIntoOne":false}',
    'rotate(45) translate(-10 -20)',
    { collapseIntoOne: false },
    'rotate(45)translate(-10 -20)',
  ],
  [
    'as-is: #23 translate(10 20) rotate(45) translate(-10 -20) scale(3 3) {"collapseIntoOne":false}',
    'translate(10 20) rotate(45) translate(-10 -20) scale(3 3)',
    { collapseIntoOne: false },
    'rotate(45 10 20)scale(3)',
  ],
  [
    'as-is: #24 translate(1 2) translate(10 20) rotate(45) translate(-10 -20) {"collapseIntoOne":false}',
    'translate(1 2) translate(10 20) rotate(45) translate(-10 -20)',
    { collapseIntoOne: false },
    'translate(1 2)rotate(45 10 20)',
  ],
  [
    'as-is: #25 translate(10.123456 0.0001) scale(1.23456789 1.23456789) {"collapseIntoOne":false}',
    'translate(10.123456 0.0001) scale(1.23456789 1.23456789)',
    { collapseIntoOne: false },
    'translate(10.123)scale(1.23457)',
  ],
  [
    'as-is: #26 translate(10.123456 0.0001) scale(1.23456789 1.23456789) {"collapseIntoOne":false,"convertToShorts":false}',
    'translate(10.123456 0.0001) scale(1.23456789 1.23456789)',
    { collapseIntoOne: false, convertToShorts: false },
    'translate(10.123 0)scale(1.23457 1.23457)',
  ],
  [
    'as-is: #27 translate(10 0) scale(2 2) {"convertToShorts":false,"collapseIntoOne":false}',
    'translate(10 0) scale(2 2)',
    { convertToShorts: false, collapseIntoOne: false },
    'translate(10 0)scale(2 2)',
  ],
  [
    'as-is: #28 translate(10 0) rotate(0) scale(1) {"collapseIntoOne":false,"removeUseless":false}',
    'translate(10 0) rotate(0) scale(1)',
    { collapseIntoOne: false, removeUseless: false },
    'translate(10)rotate(0)scale(1)',
  ],
  [
    'as-is: #29 translate(10 0) rotate(0) scale(1) {"collapseIntoOne":false}',
    'translate(10 0) rotate(0) scale(1)',
    { collapseIntoOne: false },
    'translate(10)',
  ],
  [
    'as-is: #30 translate(10 0) scale(2 2) {}',
    'translate(10 0) scale(2 2)',
    {},
    'matrix(2 0 0 2 10 0)',
  ],
  [
    'as-is: #31 rotate(30 5 6) {"collapseIntoOne":false}',
    'rotate(30 5 6)',
    { collapseIntoOne: false },
    'rotate(30 5 6)',
  ],
  [
    'as-is: #32 skewX(10) skewY(20) {"collapseIntoOne":false}',
    'skewX(10) skewY(20)',
    { collapseIntoOne: false },
    'skewX(10)skewY(20)',
  ],
  [
    'as-is: #33 matrix(0 1 -1 0 5 5) matrix(1 0 0 1 3 4) {"collapseIntoOne":false}',
    'matrix(0 1 -1 0 5 5) matrix(1 0 0 1 3 4)',
    { collapseIntoOne: false },
    'rotate(90 0 5)translate(3 4)',
  ],
  ['as-is: #34 matrix(1 0 0 1 0 0) {}', 'matrix(1 0 0 1 0 0)', {}, null],
  [
    'as-is: #35 matrix(-1 0 0 1 0 0) {}',
    'matrix(-1 0 0 1 0 0)',
    {},
    'scale(-1 1)',
  ],
  ['as-is: #36 translate(0 0.0001) {}', 'translate(0 0.0001)', {}, null],
  [
    'as-is: #37 scale(1.00001 1.00001) {}',
    'scale(1.00001 1.00001)',
    {},
    'scale(1.00001)',
  ],
  [
    'as-is: #38 translate(5 0) rotate(90) translate(-5 -0) {"collapseIntoOne":false}',
    'translate(5 0) rotate(90) translate(-5 -0)',
    { collapseIntoOne: false },
    'translate(5)rotate(90)translate(-5)',
  ],
];

describe('convertTransform convertToShorts (pinned)', () => {
  it.each(cases)('%s', (_label, transform, params, expected) => {
    expect(run(transform, params)).toBe(expected);
  });
});
