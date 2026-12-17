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
 * @param {string} value
 * @param {number} scale
 * @returns {string}
 */
const scaleNumericValues = (value, scale) =>
  value
    .trim()
    .replace(regNumericValues, (num) => removeLeadingZero(Number(num) * scale));

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {string | null} strokeWidth
 * @param {number} scale
 */
const scaleStrokeAttributes = (node, strokeWidth, scale) => {
  node.attributes['stroke-width'] = scaleNumericValues(
    strokeWidth || attrsGroupsDefaults.presentation['stroke-width'],
    scale,
  );

  if (node.attributes['stroke-dashoffset'] != null) {
    node.attributes['stroke-dashoffset'] = scaleNumericValues(
      node.attributes['stroke-dashoffset'],
      scale,
    );
  }

  if (node.attributes['stroke-dasharray'] != null) {
    node.attributes['stroke-dasharray'] = scaleNumericValues(
      node.attributes['stroke-dasharray'],
      scale,
    );
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
const isTransformCandidate = (node) => {
  if (node.attributes.d == null) {
    return false;
  }

  // stroke and stroke-width can be redefined with <use>
  if (node.attributes.id != null) {
    return false;
  }

  return hasTransformableAttributes(node);
};

/**
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
const isTransformOverridden = (computedStyle, node) => {
  const transformStyle = computedStyle.transform;
  return (
    transformStyle.type === 'static' &&
    transformStyle.value !== node.attributes.transform
  );
};

/**
 * @param {{ type: string, value?: string } | undefined} style
 * @returns {string | null}
 */
const getStaticValue = (style) =>
  style?.type === 'static' ? (style.value ?? null) : null;

/**
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @returns {boolean}
 */
const hasDynamicStroke = (computedStyle) =>
  computedStyle.stroke?.type === 'dynamic' ||
  computedStyle['stroke-width']?.type === 'dynamic';

/**
 * Transforms stroke related attributes when the matrix allows it.
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {{ applyTransformsStroked: boolean }} params
 * @param {ReadonlyArray<number>} data
 * @param {string | null} strokeWidth
 * @param {number} scale
 * @returns {boolean} false when the path must be left untouched
 */
const applyStrokeTransform = (node, params, data, strokeWidth, scale) => {
  if (!params.applyTransformsStroked) {
    return false;
  }

  // stroke cannot be transformed with different vertical and horizontal scale or skew
  if (hasUnsupportedStrokeMatrix(data)) {
    return false;
  }

  // apply transform to stroke-width, stroke-dashoffset and stroke-dasharray
  if (
    scale !== 1 &&
    node.attributes['vector-effect'] !== 'non-scaling-stroke'
  ) {
    scaleStrokeAttributes(node, strokeWidth, scale);
  }
  return true;
};

/**
 * @param {ReadonlyArray<number>} data
 * @returns {boolean}
 */
const hasUnsupportedStrokeMatrix = (data) => {
  const isRotation = data[0] === data[3] && data[1] === -data[2];
  const isReflection = data[0] === -data[3] && data[1] === data[2];
  return !isRotation && !isReflection;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
const hasTransformableAttributes = (node) => {
  const { transform, style } = node.attributes;
  // if there are no 'stroke' attr and references to other objects such as
  // gradients or clip-path which are also subjects to transform.
  if (transform == null || transform === '') {
    return false;
  }
  // styles are not considered when applying transform
  // can be fixed properly with new style engine
  if (style != null) {
    return false;
  }
  return !Object.entries(node.attributes).some(
    ([name, value]) => referencesProps.has(name) && includesUrlReference(value),
  );
};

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
        if (!isTransformCandidate(node)) {
          return;
        }

        const computedStyle = computeStyle(stylesheet, node);

        // Transform overridden in <style> tag which is not considered
        if (isTransformOverridden(computedStyle, node)) {
          return;
        }

        const matrix = transformsMultiply(
          transform2js(node.attributes.transform),
        );

        const stroke = getStaticValue(computedStyle.stroke);
        const strokeWidth = getStaticValue(computedStyle['stroke-width']);
        const transformPrecision = params.transformPrecision;

        if (hasDynamicStroke(computedStyle)) {
          return;
        }

        const scale = Number(
          Math.hypot(matrix.data[0], matrix.data[1]).toFixed(
            transformPrecision,
          ),
        );

        if (
          stroke &&
          stroke != 'none' &&
          !applyStrokeTransform(node, params, matrix.data, strokeWidth, scale)
        ) {
          return;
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
 * @param {ReadonlyArray<import('../lib/types.js').PathDataItem>} pathData
 * @param {ReadonlyArray<number>} matrix
 */
const applyMatrixToPathData = (pathData, matrix) => {
  /** @type {[number, number]} */
  const start = [0, 0];
  /** @type {[number, number]} */
  const cursor = [0, 0];

  for (const pathItem of pathData) {
    let { command, args } = pathItem;

    // moveto (x y)
    if (command === 'M') {
      cursor[0] = args[0];
      cursor[1] = args[1];
      start[0] = cursor[0];
      start[1] = cursor[1];
      const [x, y] = transformAbsolutePoint(matrix, args[0], args[1]);
      args[0] = x;
      args[1] = y;
    }
    if (command === 'm') {
      cursor[0] += args[0];
      cursor[1] += args[1];
      start[0] = cursor[0];
      start[1] = cursor[1];
      const [x, y] = transformRelativePoint(matrix, args[0], args[1]);
      args[0] = x;
      args[1] = y;
    }

    // horizontal lineto (x)
    // convert to lineto to handle two-dimensional transforms
    if (command === 'H') {
      command = 'L';
      args = [args[0], cursor[1]];
    }
    if (command === 'h') {
      command = 'l';
      args = [args[0], 0];
    }

    // vertical lineto (y)
    // convert to lineto to handle two-dimensional transforms
    if (command === 'V') {
      command = 'L';
      args = [cursor[0], args[0]];
    }
    if (command === 'v') {
      command = 'l';
      args = [0, args[0]];
    }

    // lineto (x y)
    if (command === 'L') {
      cursor[0] = args[0];
      cursor[1] = args[1];
      const [x, y] = transformAbsolutePoint(matrix, args[0], args[1]);
      args[0] = x;
      args[1] = y;
    }
    if (command === 'l') {
      cursor[0] += args[0];
      cursor[1] += args[1];
      const [x, y] = transformRelativePoint(matrix, args[0], args[1]);
      args[0] = x;
      args[1] = y;
    }

    // curveto (x1 y1 x2 y2 x y)
    if (command === 'C') {
      cursor[0] = args[4];
      cursor[1] = args[5];
      const [x1, y1] = transformAbsolutePoint(matrix, args[0], args[1]);
      const [x2, y2] = transformAbsolutePoint(matrix, args[2], args[3]);
      const [x, y] = transformAbsolutePoint(matrix, args[4], args[5]);
      args[0] = x1;
      args[1] = y1;
      args[2] = x2;
      args[3] = y2;
      args[4] = x;
      args[5] = y;
    }
    if (command === 'c') {
      cursor[0] += args[4];
      cursor[1] += args[5];
      const [x1, y1] = transformRelativePoint(matrix, args[0], args[1]);
      const [x2, y2] = transformRelativePoint(matrix, args[2], args[3]);
      const [x, y] = transformRelativePoint(matrix, args[4], args[5]);
      args[0] = x1;
      args[1] = y1;
      args[2] = x2;
      args[3] = y2;
      args[4] = x;
      args[5] = y;
    }

    // smooth curveto (x2 y2 x y)
    if (command === 'S') {
      cursor[0] = args[2];
      cursor[1] = args[3];
      const [x2, y2] = transformAbsolutePoint(matrix, args[0], args[1]);
      const [x, y] = transformAbsolutePoint(matrix, args[2], args[3]);
      args[0] = x2;
      args[1] = y2;
      args[2] = x;
      args[3] = y;
    }
    if (command === 's') {
      cursor[0] += args[2];
      cursor[1] += args[3];
      const [x2, y2] = transformRelativePoint(matrix, args[0], args[1]);
      const [x, y] = transformRelativePoint(matrix, args[2], args[3]);
      args[0] = x2;
      args[1] = y2;
      args[2] = x;
      args[3] = y;
    }

    // quadratic Bézier curveto (x1 y1 x y)
    if (command === 'Q') {
      cursor[0] = args[2];
      cursor[1] = args[3];
      const [x1, y1] = transformAbsolutePoint(matrix, args[0], args[1]);
      const [x, y] = transformAbsolutePoint(matrix, args[2], args[3]);
      args[0] = x1;
      args[1] = y1;
      args[2] = x;
      args[3] = y;
    }
    if (command === 'q') {
      cursor[0] += args[2];
      cursor[1] += args[3];
      const [x1, y1] = transformRelativePoint(matrix, args[0], args[1]);
      const [x, y] = transformRelativePoint(matrix, args[2], args[3]);
      args[0] = x1;
      args[1] = y1;
      args[2] = x;
      args[3] = y;
    }

    // smooth quadratic Bézier curveto (x y)
    if (command === 'T') {
      cursor[0] = args[0];
      cursor[1] = args[1];
      const [x, y] = transformAbsolutePoint(matrix, args[0], args[1]);
      args[0] = x;
      args[1] = y;
    }
    if (command === 't') {
      cursor[0] += args[0];
      cursor[1] += args[1];
      const [x, y] = transformRelativePoint(matrix, args[0], args[1]);
      args[0] = x;
      args[1] = y;
    }

    // elliptical arc (rx ry x-axis-rotation large-arc-flag sweep-flag x y)
    if (command === 'A') {
      transformArc(cursor, args, matrix);
      cursor[0] = args[5];
      cursor[1] = args[6];
      // reduce number of digits in rotation angle
      if (Math.abs(args[2]) > 80) {
        const a = args[0];
        const rotation = args[2];
        args[0] = args[1];
        args[1] = a;
        args[2] = rotation + (rotation > 0 ? -90 : 90);
      }
      const [x, y] = transformAbsolutePoint(matrix, args[5], args[6]);
      args[5] = x;
      args[6] = y;
    }
    if (command === 'a') {
      transformArc([0, 0], args, matrix);
      cursor[0] += args[5];
      cursor[1] += args[6];
      // reduce number of digits in rotation angle
      if (Math.abs(args[2]) > 80) {
        const a = args[0];
        const rotation = args[2];
        args[0] = args[1];
        args[1] = a;
        args[2] = rotation + (rotation > 0 ? -90 : 90);
      }
      const [x, y] = transformRelativePoint(matrix, args[5], args[6]);
      args[5] = x;
      args[6] = y;
    }

    // closepath
    if (command === 'z' || command === 'Z') {
      cursor[0] = start[0];
      cursor[1] = start[1];
    }

    pathItem.command = command;
    pathItem.args = args;
  }
};
