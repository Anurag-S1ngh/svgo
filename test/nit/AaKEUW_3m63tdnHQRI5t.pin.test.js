import { describe, expect, it } from 'vitest';
import { matrixToTransform } from '../../plugins/_transforms.js';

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
 * `optimize` is private, so it is pinned through `matrixToTransform`.
 *
 * @param {number[]} data
 * @param {Partial<import('../../plugins/_transforms.js').TransformParams>=} overrides
 */
const run = (data, overrides = {}) =>
  matrixToTransform(
    { name: 'matrix', data: [...data] },
    { ...baseParams, ...overrides },
  );

describe('as-is: optimize via matrixToTransform', () => {
  it('as-is: identity matrix collapses to scale(1)', () => {
    expect(run([1, 0, 0, 1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [1] },
    ]);
  });

  it('as-is: identity-after-rounding transforms are dropped, leaving scale(1)', () => {
    expect(
      run([1, 0, 0, 1, 0.0004, 0.0004], { floatPrecision: 2 }),
    ).toStrictEqual([{ name: 'scale', data: [1] }]);
    expect(run([1, 1e-7, 0, 1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [1] },
    ]);
  });

  it('as-is: rotate(180) with no following scale becomes scale(-1)', () => {
    expect(run([-1, 0, 0, -1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-1] },
    ]);
  });

  it('as-is: rotate(180) followed by an unequal scale inverts the scale', () => {
    expect(run([-2, 0, 0, -3, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-2, -3] },
    ]);
  });

  it('as-is: rotate(180) followed by an equal scale yields a single value', () => {
    expect(run([-2, 0, 0, -2, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-2] },
    ]);
  });

  it('as-is: translate then rotate(180) is not merged', () => {
    expect(run([-1, 0, 0, -1, 5, 0])).toStrictEqual([
      { name: 'translate', data: [5] },
      { name: 'scale', data: [-1] },
    ]);
    expect(run([-1, 0, 0, -1, 5, 7])).toStrictEqual([
      { name: 'translate', data: [5, 7] },
      { name: 'scale', data: [-1] },
    ]);
    expect(run([-2, 0, 0, -3, 4, 5])).toStrictEqual([
      { name: 'translate', data: [4, 5] },
      { name: 'scale', data: [-2, -3] },
    ]);
  });

  it('as-is: plain rotate keeps only the angle', () => {
    expect(run([0.866025, 0.5, -0.5, 0.866025, 0, 0])).toStrictEqual([
      { name: 'rotate', data: [30] },
    ]);
    expect(run([0, -1, 1, 0, 0, 0])).toStrictEqual([
      { name: 'rotate', data: [-90] },
    ]);
  });

  it('as-is: translate followed by rotate merges into rotate(a,cx,cy)', () => {
    expect(run([0.866025, 0.5, -0.5, 0.866025, 10, 20])).toStrictEqual([
      { name: 'rotate', data: [30, -32.32, 28.66] },
    ]);
    expect(run([0.866025, 0.5, -0.5, 0.866025, 10, 0])).toStrictEqual([
      { name: 'rotate', data: [30, 5, 18.66] },
    ]);
    expect(run([0, -1, 1, 0, 10, 20])).toStrictEqual([
      { name: 'rotate', data: [-90, 15, 5] },
    ]);
  });

  it('as-is: merged rotate uses the unrounded data of the decomposition', () => {
    expect(
      run([0.866025, 0.5, -0.5, 0.866025, 10, 20], { floatPrecision: 1 }),
    ).toStrictEqual([{ name: 'rotate', data: [30, -32.3, 28.7] }]);
    expect(
      run([0.866025, 0.5, -0.5, 0.866025, 10, 20], { floatPrecision: 0 }),
    ).toStrictEqual([{ name: 'rotate', data: [30, -32, 29] }]);
  });

  it('as-is: translate followed by a rotate that rounds to 0 is not merged', () => {
    expect(run([1, 1e-7, 0, 1, 5, 6])).toStrictEqual([
      { name: 'translate', data: [5, 6] },
    ]);
  });

  it('as-is: translate keeps y only when it is non-zero', () => {
    expect(run([1, 0, 0, 1, 10, 20])).toStrictEqual([
      { name: 'translate', data: [10, 20] },
    ]);
    expect(run([1, 0, 0, 1, 10, 0])).toStrictEqual([
      { name: 'translate', data: [10] },
    ]);
    expect(run([1, 0, 0, 1, 0, 20])).toStrictEqual([
      { name: 'translate', data: [0, 20] },
    ]);
    expect(run([1, 0, 0, 1, 0.0004, 5])).toStrictEqual([
      { name: 'translate', data: [0, 5] },
    ]);
  });

  it('as-is: scale collapses to one value only when both are equal', () => {
    expect(run([2, 0, 0, 2, 0, 0])).toStrictEqual([
      { name: 'scale', data: [2] },
    ]);
    expect(run([2, 0, 0, 3, 0, 0])).toStrictEqual([
      { name: 'scale', data: [2, 3] },
    ]);
    expect(run([1, 0, 0, 3, 0, 0])).toStrictEqual([
      { name: 'scale', data: [1, 3] },
    ]);
    expect(run([-1, 0, 0, 1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-1, 1] },
    ]);
  });

  it('as-is: scale values are rounded by transformPrecision', () => {
    expect(
      run([1.234567, 0, 0, 1.234567, 0, 0], { transformPrecision: 3 }),
    ).toStrictEqual([{ name: 'scale', data: [1.235] }]);
    expect(
      run([1.5, 0, 0, 2.6, 0, 0], { transformPrecision: 0 }),
    ).toStrictEqual([{ name: 'scale', data: [2, 3] }]);
  });

  it('as-is: skewX and skewY keep a single value', () => {
    expect(run([1, 0, 1, 1, 0, 0])).toStrictEqual([
      { name: 'skewX', data: [45] },
    ]);
    expect(run([1, 1, 0, 1, 0, 0])).toStrictEqual([
      { name: 'skewY', data: [45] },
    ]);
    expect(run([1, 0, 1, 1, 5, 6])).toStrictEqual([
      { name: 'translate', data: [5, 6] },
      { name: 'skewX', data: [45] },
    ]);
    expect(run([1, 1, 0, 1, 5, 6])).toStrictEqual([
      { name: 'translate', data: [5, 6] },
      { name: 'skewY', data: [45] },
    ]);
  });

  it('as-is: rotate(180) followed by skew turns into scale(-1) then skew', () => {
    expect(run([-1, 0, 1, -1, 0, 0])).toStrictEqual([
      { name: 'scale', data: [-1] },
      { name: 'skewX', data: [-45] },
    ]);
  });

  it('as-is: general matrix picks the shortest decomposition', () => {
    expect(run([1, 2, 3, 4, 5, 6])).toStrictEqual([
      { name: 'rotate', data: [-37, 11.5, -4.5] },
      { name: 'scale', data: [-0.4, 5] },
      { name: 'skewY', data: [24] },
    ]);
    expect(run([2, 1, -1, 2, 3, 4])).toStrictEqual([
      { name: 'rotate', data: [27, -6.972, 8.354] },
      { name: 'scale', data: [2.23607] },
    ]);
    expect(run([0, 2, -3, 0, 7, 8])).toStrictEqual([
      { name: 'rotate', data: [90, -0.5, 7.5] },
      { name: 'scale', data: [2, 3] },
    ]);
  });

  it('as-is: rotate then scale without translate is not merged', () => {
    expect(run([0, 2, -2, 0, 0, 0])).toStrictEqual([
      { name: 'rotate', data: [90] },
      { name: 'scale', data: [2] },
    ]);
  });

  it('as-is: degPrecision changes rounding of angles', () => {
    expect(run([1, 2, 3, 4, 5, 6], { degPrecision: 1 })).toStrictEqual([
      { name: 'rotate', data: [-36.9, 11.5, -4.5] },
      { name: 'scale', data: [-0.4, 5] },
      { name: 'skewY', data: [23.7] },
    ]);
    expect(
      run([1, 2, 3, 4, 5, 6], { degPrecision: 2, floatPrecision: 2 }),
    ).toStrictEqual([
      { name: 'rotate', data: [-36.87, 11.5, -4.5] },
      { name: 'scale', data: [-0.4, 5] },
      { name: 'skewY', data: [23.75] },
    ]);
  });

  it('as-is: floatPrecision 20 rounds everything to integers', () => {
    expect(run([1, 2, 3, 4, 5, 6], { floatPrecision: 20 })).toStrictEqual([
      { name: 'rotate', data: [63, -2, 7] },
      { name: 'scale', data: [2, -1] },
      { name: 'skewX', data: [66] },
    ]);
    expect(
      run([0.866025, 0.5, -0.5, 0.866025, 10, 20], { floatPrecision: 20 }),
    ).toStrictEqual([{ name: 'rotate', data: [30, -32, 29] }]);
  });

  it('as-is: non-decomposable matrices are returned unchanged', () => {
    expect(run([0, 0, 0, 0, 0, 0])).toStrictEqual([
      { name: 'matrix', data: [0, 0, 0, 0, 0, 0] },
    ]);
    expect(run([1, 2, 2, 4, 0, 0])).toStrictEqual([
      { name: 'matrix', data: [1, 2, 2, 4, 0, 0] },
    ]);
    expect(run([0, 0, 1, 1, 0, 0])).toStrictEqual([
      { name: 'matrix', data: [0, 0, 1, 1, 0, 0] },
    ]);
    expect(run([1, 1, 0, 0, 0, 0])).toStrictEqual([
      { name: 'matrix', data: [1, 1, 0, 0, 0, 0] },
    ]);
  });
});
