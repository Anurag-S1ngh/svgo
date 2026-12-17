import { describe, expect, it } from 'vitest';
import { matrixToTransform } from '../../plugins/_transforms.js';

// `optimize` (plugins/_transforms.js) is module-private; it is only reachable
// through `matrixToTransform`, which decomposes a matrix and feeds the rounded
// and raw decompositions to `optimize`.

/** @type {import('../../plugins/_transforms.js').TransformParams} */
const baseParams = {
  floatPrecision: 3,
  transformPrecision: 5,
  matrixToTransform: true,
  shortTranslate: true,
  shortScale: true,
  shortRotate: true,
  removeUseless: true,
  collapseIntoOne: true,
  leadingZero: true,
  negativeExtraSpace: false,
  convertToShorts: true,
};

/**
 * @param {number[]} data
 * @param {Partial<import('../../plugins/_transforms.js').TransformParams>=} overrides
 */
const run = (data, overrides = {}) =>
  matrixToTransform(
    { name: 'matrix', data: [...data] },
    { ...baseParams, ...overrides },
  );

/**
 * @param {number} deg
 * @returns {number}
 */
const rad = (deg) => (deg * Math.PI) / 180;

/**
 * @param {number} deg
 * @param {number} tx
 * @param {number} ty
 * @returns {number[]}
 */
const rotationMatrix = (deg, tx, ty) => [
  Math.cos(rad(deg)),
  Math.sin(rad(deg)),
  -Math.sin(rad(deg)),
  Math.cos(rad(deg)),
  tx,
  ty,
];

describe('as-is: optimize via matrixToTransform', () => {
  it('as-is: identity matrix has every item optimized out and returns scale(1)', () => {
    expect(run([1, 0, 0, 1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [1] },
    ]);
  });

  it('as-is: tiny rotation plus tiny translation rounds to identity and returns scale(1)', () => {
    expect(run([1, 0, 0, 1, 0.0004, 0.0004])).toStrictEqual([
      { name: 'scale', data: [1] },
    ]);
    expect(run(rotationMatrix(0.001, 0, 0))).toStrictEqual([
      { name: 'scale', data: [1] },
    ]);
  });

  it('as-is: rotate(180) with no following scale becomes scale(-1)', () => {
    expect(run([-1, 0, 0, -1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-1] },
    ]);
  });

  it('as-is: rotate(-180) with no following scale becomes scale(-1)', () => {
    expect(run([-1, -1e-9, 1e-9, -1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-1] },
    ]);
  });

  it('as-is: rotate(180) followed by non-uniform scale inverts the scale and drops the rotate', () => {
    expect(run([-2, 0, 0, -3, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-2, -3] },
    ]);
  });

  it('as-is: rotate(180) followed by uniform scale inverts it into a single-value scale', () => {
    expect(run([-2, 0, 0, -2, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-2] },
    ]);
  });

  it('as-is: rotate(-180) followed by scale also inverts the scale', () => {
    expect(run([-2, -1e-9, 1e-9, -3, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-2, -3] },
    ]);
  });

  it('as-is: translate then rotate(180) is not merged and the rotate becomes scale(-1)', () => {
    expect(run([-1, 0, 0, -1, 10, 20])).toStrictEqual([
      { name: 'translate', data: [10, 20] },
      { name: 'scale', data: [-1] },
    ]);
    expect(run(rotationMatrix(180, 10, 20))).toStrictEqual([
      { name: 'translate', data: [10, 20] },
      { name: 'scale', data: [-1] },
    ]);
  });

  it('as-is: translate then rotate(180) then scale keeps the translate and inverts the scale', () => {
    expect(run([-2, 0, 0, -3, 10, 20])).toStrictEqual([
      { name: 'translate', data: [10, 20] },
      { name: 'scale', data: [-2, -3] },
    ]);
  });

  it('as-is: plain rotation keeps only the angle when the center is the origin', () => {
    expect(run(rotationMatrix(45, 0, 0))).toStrictEqual([
      { name: 'rotate', data: [45] },
    ]);
    expect(run([0, -1, 1, 0, 0, 0])).toStrictEqual([
      { name: 'rotate', data: [-90] },
    ]);
  });

  it('as-is: translate followed by rotate is merged into rotate(a, cx, cy) from the raw data', () => {
    expect(run(rotationMatrix(45, 10, 20))).toStrictEqual([
      { name: 'rotate', data: [45, -19.142, 22.071] },
    ]);
    expect(run(rotationMatrix(90, 10, 20))).toStrictEqual([
      { name: 'rotate', data: [90, -5, 15] },
    ]);
    expect(run(rotationMatrix(-90, 10, 20))).toStrictEqual([
      { name: 'rotate', data: [-90, 15, 5] },
    ]);
    expect(run([0, 1, -1, 0, 3, 4])).toStrictEqual([
      { name: 'rotate', data: [90, -0.5, 3.5] },
    ]);
  });

  it('as-is: merged translate/rotate center follows floatPrecision', () => {
    expect(
      run(rotationMatrix(45, 10, 20), { floatPrecision: 1 }),
    ).toStrictEqual([{ name: 'rotate', data: [45, -19.1, 22] }]);
  });

  it('as-is: translate whose following rotate rounds to 0 is kept as a plain translate', () => {
    expect(run(rotationMatrix(0.001, 10, 20))).toStrictEqual([
      { name: 'translate', data: [10, 20] },
    ]);
  });

  it('as-is: translate with zero y is shortened to one value', () => {
    expect(run([1, 0, 0, 1, 10, 0])).toStrictEqual([
      { name: 'translate', data: [10] },
    ]);
  });

  it('as-is: translate with zero x keeps both values', () => {
    expect(run([1, 0, 0, 1, 0, 5])).toStrictEqual([
      { name: 'translate', data: [0, 5] },
    ]);
  });

  it('as-is: translate with both values keeps both', () => {
    expect(run([1, 0, 0, 1, 10, 5])).toStrictEqual([
      { name: 'translate', data: [10, 5] },
    ]);
  });

  it('as-is: translate followed by uniform scale stays two items', () => {
    expect(run([2, 0, 0, 2, 3, 4])).toStrictEqual([
      { name: 'translate', data: [3, 4] },
      { name: 'scale', data: [2] },
    ]);
  });

  it('as-is: non-uniform scale keeps two values and uniform scale keeps one', () => {
    expect(run([2, 0, 0, 3, 0, 0])).toStrictEqual([
      { name: 'scale', data: [2, 3] },
    ]);
    expect(run([2, 0, 0, 2, 0, 0])).toStrictEqual([
      { name: 'scale', data: [2] },
    ]);
    expect(run([1, 0, 0, -1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [1, -1] },
    ]);
    expect(run([-1, 0, 0, 1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-1, 1] },
    ]);
  });

  it('as-is: skewX and skewY keep only their single angle', () => {
    expect(run([1, 0, 1, 1, 0, 0])).toStrictEqual([
      { name: 'skewX', data: [45] },
    ]);
    expect(run([1, 1, 0, 1, 0, 0])).toStrictEqual([
      { name: 'skewY', data: [45] },
    ]);
    expect(run([1, 0, 0.5, 1, 0, 0])).toStrictEqual([
      { name: 'skewX', data: [27] },
    ]);
    expect(run([1, 0.5, 0, 1, 0, 0])).toStrictEqual([
      { name: 'skewY', data: [27] },
    ]);
  });

  it('as-is: translate followed by skew is not merged', () => {
    expect(run([1, 0, 1, 1, 5, 6])).toStrictEqual([
      { name: 'translate', data: [5, 6] },
      { name: 'skewX', data: [45] },
    ]);
  });

  it('as-is: rotate then non-uniform scale is kept as two items', () => {
    expect(run([0, -1, 99, 0, 0, 0])).toStrictEqual([
      { name: 'rotate', data: [-90] },
      { name: 'scale', data: [1, 99] },
    ]);
  });

  it('as-is: rotate then uniform scale collapses scale to one value', () => {
    const k = 2;
    const m = [
      k * Math.cos(rad(30)),
      k * Math.sin(rad(30)),
      -k * Math.sin(rad(30)),
      k * Math.cos(rad(30)),
      0,
      0,
    ];
    expect(run(m)).toStrictEqual([
      { name: 'rotate', data: [30] },
      { name: 'scale', data: [2] },
    ]);
  });

  it('as-is: general matrix picks the shortest decomposition (rotate, scale, skewY)', () => {
    expect(run([1, 2, 3, 4, 5, 6])).toStrictEqual([
      { name: 'rotate', data: [-37, 11.5, -4.5] },
      { name: 'scale', data: [-0.4, 5] },
      { name: 'skewY', data: [24] },
    ]);
    expect(run([0.5, 0.2, -0.3, 0.8, 10, -4])).toStrictEqual([
      { name: 'rotate', data: [21, 16.03, 25.573] },
      { name: 'scale', data: [0.53839, 0.8544] },
      { name: 'skewY', data: [1] },
    ]);
  });

  it('as-is: degPrecision changes rotate and skew rounding', () => {
    expect(run([1, 2, 3, 4, 5, 6], { degPrecision: 2 })).toStrictEqual([
      { name: 'rotate', data: [-36.87, 11.5, -4.5] },
      { name: 'scale', data: [-0.4, 5] },
      { name: 'skewY', data: [23.75] },
    ]);
    expect(run([1, 2, 3, 4, 5, 6], { degPrecision: 0 })).toStrictEqual([
      { name: 'rotate', data: [-37, 11.5, -4.5] },
      { name: 'scale', data: [-0.4, 5] },
      { name: 'skewY', data: [24] },
    ]);
  });

  it('as-is: floatPrecision 20 flips to the other decomposition (rotate, scale, skewX)', () => {
    expect(
      run([1, 2, 3, 4, 5, 6], { degPrecision: 2, floatPrecision: 20 }),
    ).toStrictEqual([
      { name: 'rotate', data: [63, -2, 7] },
      { name: 'scale', data: [2, -1] },
      { name: 'skewX', data: [66] },
    ]);
  });

  it('as-is: singular matrices cannot be decomposed and are returned unchanged', () => {
    expect(run([0, 0, 0, 0, 1, 2])).toStrictEqual([
      { name: 'matrix', data: [0, 0, 0, 0, 1, 2] },
    ]);
    expect(run([1, 2, 2, 4, 0, 0])).toStrictEqual([
      { name: 'matrix', data: [1, 2, 2, 4, 0, 0] },
    ]);
  });
});
