import { path2js } from './_path.js';
import {
  transform2js,
  transformArc,
  transformsMultiply,
} from './_transforms.js';
import { attrsGroupsDefaults, referencesProps } from './_collections.js';
import { collectStylesheet, computeStyle } from '../lib/style.js';

import { includesUrlReference, removeLeadingZero } from '../lib/svgo/tools.js';

const regNumericValues = /[-+]?(\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

/**
 * Apply transformation(s) to the Path data.
 *
 * @type {import('../lib/types.js').Plugin<{
 *   transformPrecision: number,
 *   applyTransformsStroked: boolean,
 * }>}
 */
export const applyTransforms = (root, params) => {
  const stylesheet = collectStylesheet(root);
  return {
    element: {
      enter: (node) => {
        if (node.attributes.d == null) {
          return;
        }

        // stroke and stroke-width can be redefined with <use>
        if (node.attributes.id != null) {
          return;
        }

        // if there are no 'stroke' attr and references to other objects such as
        // gradients or clip-path which are also subjects to transform.
        if (
          node.attributes.transform == null ||
          node.attributes.transform === '' ||
          // styles are not considered when applying transform
          // can be fixed properly with new style engine
          node.attributes.style != null ||
          Object.entries(node.attributes).some(
            ([name, value]) =>
              referencesProps.has(name) && includesUrlReference(value),
          )
        ) {
          return;
        }

        const computedStyle = computeStyle(stylesheet, node);
        const transformStyle = computedStyle.transform;

        // Transform overridden in <style> tag which is not considered
        if (
          transformStyle.type === 'static' &&
          transformStyle.value !== node.attributes.transform
        ) {
          return;
        }

        const matrix = transformsMultiply(
          transform2js(node.attributes.transform),
        );

        const stroke =
          computedStyle.stroke?.type === 'static'
            ? computedStyle.stroke.value
            : null;

        const strokeWidth =
          computedStyle['stroke-width']?.type === 'static'
            ? computedStyle['stroke-width'].value
            : null;
        const transformPrecision = params.transformPrecision;

        if (
          computedStyle.stroke?.type === 'dynamic' ||
          computedStyle['stroke-width']?.type === 'dynamic'
        ) {
          return;
        }

        const scale = Number(
          Math.hypot(matrix.data[0], matrix.data[1]).toFixed(
            transformPrecision,
          ),
        );

        if (stroke && stroke != 'none') {
          if (!params.applyTransformsStroked) {
            return;
          }

          // stroke cannot be transformed with different vertical and horizontal scale or skew
          if (
            (matrix.data[0] !== matrix.data[3] ||
              matrix.data[1] !== -matrix.data[2]) &&
            (matrix.data[0] !== -matrix.data[3] ||
              matrix.data[1] !== matrix.data[2])
          ) {
            return;
          }

          // apply transform to stroke-width, stroke-dashoffset and stroke-dasharray
          if (scale !== 1) {
            if (node.attributes['vector-effect'] !== 'non-scaling-stroke') {
              node.attributes['stroke-width'] = (
                strokeWidth || attrsGroupsDefaults.presentation['stroke-width']
              )
                .trim()
                .replace(regNumericValues, (num) =>
                  removeLeadingZero(Number(num) * scale),
                );

              if (node.attributes['stroke-dashoffset'] != null) {
                node.attributes['stroke-dashoffset'] = node.attributes[
                  'stroke-dashoffset'
                ]
                  .trim()
                  .replace(regNumericValues, (num) =>
                    removeLeadingZero(Number(num) * scale),
                  );
              }

              if (node.attributes['stroke-dasharray'] != null) {
                node.attributes['stroke-dasharray'] = node.attributes[
                  'stroke-dasharray'
                ]
                  .trim()
                  .replace(regNumericValues, (num) =>
                    removeLeadingZero(Number(num) * scale),
                  );
              }
            }
          }
        }

        const pathData = path2js(node);
        applyMatrixToPathData(pathData, matrix.data);

        // remove transform attr
        delete node.attributes.transform;
      },
    },
  };
};

/**
 * @param {ReadonlyArray<number>} matrix
 * @param {number} x
 * @param {number} y
 * @returns {[number, number]}
 */
const transformAbsolutePoint = (matrix, x, y) => {
  const newX = matrix[0] * x + matrix[2] * y + matrix[4];
  const newY = matrix[1] * x + matrix[3] * y + matrix[5];
  return [newX, newY];
};

/**
 * @param {ReadonlyArray<number>} matrix
 * @param {number} x
 * @param {number} y
 * @returns {[number, number]}
 */
const transformRelativePoint = (matrix, x, y) => {
  const newX = matrix[0] * x + matrix[2] * y;
  const newY = matrix[1] * x + matrix[3] * y;
  return [newX, newY];
};

/**
 * @typedef {(
 *   matrix: ReadonlyArray<number>,
 *   cursor: [number, number],
 *   start: [number, number],
 *   args: number[],
 * ) => void} SegmentHandler
 */

/**
 * @param {(matrix: ReadonlyArray<number>, x: number, y: number) => [number, number]} transformPoint
 * @param {ReadonlyArray<number>} matrix
 * @param {number[]} args
 * @param {number} count
 * @param {number} offset
 */
const transformPairs = (transformPoint, matrix, args, count, offset = 0) => {
  for (let i = offset; i < offset + count; i += 2) {
    const [x, y] = transformPoint(matrix, args[i], args[i + 1]);
    args[i] = x;
    args[i + 1] = y;
  }
};

/**
 * @param {[number, number]} cursor
 * @param {number[]} args
 * @param {number} index
 */
const setCursor = (cursor, args, index) => {
  cursor[0] = args[index];
  cursor[1] = args[index + 1];
};

/**
 * @param {[number, number]} cursor
 * @param {number[]} args
 * @param {number} index
 */
const moveCursor = (cursor, args, index) => {
  cursor[0] += args[index];
  cursor[1] += args[index + 1];
};

/**
 * @param {[number, number]} start
 * @param {[number, number]} cursor
 */
const markStart = (start, cursor) => {
  start[0] = cursor[0];
  start[1] = cursor[1];
};

/**
 * @param {number} count number of coordinates in the segment
 * @returns {SegmentHandler}
 */
const absoluteSegment = (count) => (matrix, cursor, start, args) => {
  setCursor(cursor, args, count - 2);
  transformPairs(transformAbsolutePoint, matrix, args, count);
};

/**
 * @param {number} count number of coordinates in the segment
 * @returns {SegmentHandler}
 */
const relativeSegment = (count) => (matrix, cursor, start, args) => {
  moveCursor(cursor, args, count - 2);
  transformPairs(transformRelativePoint, matrix, args, count);
};

/** @type {SegmentHandler} */
const absoluteMoveTo = (matrix, cursor, start, args) => {
  setCursor(cursor, args, 0);
  markStart(start, cursor);
  transformPairs(transformAbsolutePoint, matrix, args, 2);
};

/** @type {SegmentHandler} */
const relativeMoveTo = (matrix, cursor, start, args) => {
  moveCursor(cursor, args, 0);
  markStart(start, cursor);
  transformPairs(transformRelativePoint, matrix, args, 2);
};

/**
 * reduce number of digits in rotation angle
 *
 * @param {number[]} args
 */
const reduceArcRotation = (args) => {
  if (Math.abs(args[2]) <= 80) {
    return;
  }
  const a = args[0];
  const rotation = args[2];
  args[0] = args[1];
  args[1] = a;
  args[2] = rotation + (rotation > 0 ? -90 : 90);
};

/** @type {SegmentHandler} */
const absoluteArc = (matrix, cursor, start, args) => {
  transformArc(cursor, args, matrix);
  setCursor(cursor, args, 5);
  reduceArcRotation(args);
  transformPairs(transformAbsolutePoint, matrix, args, 2, 5);
};

/** @type {SegmentHandler} */
const relativeArc = (matrix, cursor, start, args) => {
  transformArc([0, 0], args, matrix);
  moveCursor(cursor, args, 5);
  reduceArcRotation(args);
  transformPairs(transformRelativePoint, matrix, args, 2, 5);
};

/** @type {SegmentHandler} */
const closePath = (matrix, cursor, start) => {
  setCursor(cursor, start, 0);
};

/** @type {Map<string, SegmentHandler>} */
const segmentHandlers = new Map([
  ['M', absoluteMoveTo],
  ['m', relativeMoveTo],
  ['L', absoluteSegment(2)],
  ['l', relativeSegment(2)],
  ['C', absoluteSegment(6)],
  ['c', relativeSegment(6)],
  ['S', absoluteSegment(4)],
  ['s', relativeSegment(4)],
  ['Q', absoluteSegment(4)],
  ['q', relativeSegment(4)],
  ['T', absoluteSegment(2)],
  ['t', relativeSegment(2)],
  ['A', absoluteArc],
  ['a', relativeArc],
  ['z', closePath],
  ['Z', closePath],
]);

/**
 * horizontal and vertical lineto are converted to lineto
 * to handle two-dimensional transforms
 *
 * @type {Map<string, [import('../lib/types.js').PathDataCommand, (args: number[], cursor: [number, number]) => number[]]>}
 */
const lineNormalizers = new Map([
  ['H', ['L', (args, cursor) => [args[0], cursor[1]]]],
  ['h', ['l', (args) => [args[0], 0]]],
  ['V', ['L', (args, cursor) => [cursor[0], args[0]]]],
  ['v', ['l', (args) => [0, args[0]]]],
]);

/**
 * @param {ReadonlyArray<number>} matrix
 * @param {[number, number]} cursor
 * @param {[number, number]} start
 * @param {import('../lib/types.js').PathDataItem} pathItem
 */
const applyMatrixToPathItem = (matrix, cursor, start, pathItem) => {
  let { command, args } = pathItem;

  const normalizer = lineNormalizers.get(command);
  if (normalizer) {
    command = normalizer[0];
    args = normalizer[1](args, cursor);
  }

  const handler = segmentHandlers.get(command);
  if (handler) {
    handler(matrix, cursor, start, args);
  }

  pathItem.command = command;
  pathItem.args = args;
};

/**
 * @param {ReadonlyArray<import('../lib/types.js').PathDataItem>} pathData
 * @param {ReadonlyArray<number>} matrix
 */
const applyMatrixToPathData = (pathData, matrix) => {
  /** @type {[number, number]} */
  const start = [0, 0];
  /** @type {[number, number]} */
  const cursor = [0, 0];

  for (const pathItem of pathData) {
    applyMatrixToPathItem(matrix, cursor, start, pathItem);
  }
};
