import { stringifyPathData } from '../lib/path.js';
import { detachNodeFromParent } from '../lib/xast.js';

/**
 * @typedef ConvertShapeToPathParams
 * @property {boolean=} convertArcs
 * @property {number=} floatPrecision
 */

export const name = 'convertShapeToPath';
export const description = 'converts basic shapes to more compact path form';

const regNumber = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

/**
 * @typedef {import('../lib/types.js').XastElement} XastElement
 * @typedef {import('../lib/types.js').XastParent} XastParent
 * @typedef {import('../lib/types.js').PathDataItem} PathDataItem
 */

/**
 * @param {XastElement} node
 * @param {string} attrName
 * @returns {number}
 */
const numAttr = (node, attrName) => Number(node.attributes[attrName] || '0');

/**
 * @param {XastElement} node
 * @param {PathDataItem[]} pathData
 * @param {number | undefined} precision
 * @param {string[]} removedAttrs
 */
const replaceWithPath = (node, pathData, precision, removedAttrs) => {
  node.name = 'path';
  node.attributes.d = stringifyPathData({ pathData, precision });
  for (const attrName of removedAttrs) {
    delete node.attributes[attrName];
  }
};

/**
 * @param {XastElement} node
 * @returns {boolean}
 */
const isConvertibleRect = (node) =>
  node.name === 'rect' &&
  node.attributes.width != null &&
  node.attributes.height != null &&
  node.attributes.rx == null &&
  node.attributes.ry == null;

/**
 * @param {XastElement} node
 * @param {number | undefined} precision
 */
const convertRect = (node, precision) => {
  if (!isConvertibleRect(node)) {
    return;
  }
  const x = numAttr(node, 'x');
  const y = numAttr(node, 'y');
  const width = Number(node.attributes.width);
  const height = Number(node.attributes.height);
  // Values like '100%' compute to NaN, thus running after
  // cleanupNumericValues when 'px' units has already been removed.
  // TODO: Calculate sizes from % and non-px units if possible.
  if (Number.isNaN(x - y + width - height)) {
    return;
  }
  /** @type {PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [x, y] },
    { command: 'H', args: [x + width] },
    { command: 'V', args: [y + height] },
    { command: 'H', args: [x] },
    { command: 'z', args: [] },
  ];
  replaceWithPath(node, pathData, precision, ['x', 'y', 'width', 'height']);
};

/**
 * @param {XastElement} node
 * @param {number | undefined} precision
 */
const convertLine = (node, precision) => {
  if (node.name !== 'line') {
    return;
  }
  const x1 = numAttr(node, 'x1');
  const y1 = numAttr(node, 'y1');
  const x2 = numAttr(node, 'x2');
  const y2 = numAttr(node, 'y2');
  if (Number.isNaN(x1 - y1 + x2 - y2)) {
    return;
  }
  /** @type {PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [x1, y1] },
    { command: 'L', args: [x2, y2] },
  ];
  replaceWithPath(node, pathData, precision, ['x1', 'y1', 'x2', 'y2']);
};

/**
 * @param {XastElement} node
 * @returns {boolean}
 */
const isPolyShapeWithPoints = (node) =>
  (node.name === 'polyline' || node.name === 'polygon') &&
  node.attributes.points != null;

/**
 * @param {XastElement} node
 * @param {XastParent} parentNode
 * @param {number | undefined} precision
 */
const convertPoly = (node, parentNode, precision) => {
  if (!isPolyShapeWithPoints(node)) {
    return;
  }
  const coords = (node.attributes.points.match(regNumber) || []).map(Number);
  if (coords.length < 4) {
    detachNodeFromParent(node, parentNode);
    return;
  }
  /** @type {PathDataItem[]} */
  const pathData = [];
  for (let i = 0; i < coords.length; i += 2) {
    pathData.push({
      command: i === 0 ? 'M' : 'L',
      args: coords.slice(i, i + 2),
    });
  }
  if (node.name === 'polygon') {
    pathData.push({ command: 'z', args: [] });
  }
  replaceWithPath(node, pathData, precision, ['points']);
};

/**
 * @param {XastElement} node
 * @param {number | undefined} precision
 */
const convertCircle = (node, precision) => {
  const cx = numAttr(node, 'cx');
  const cy = numAttr(node, 'cy');
  const r = numAttr(node, 'r');
  if (Number.isNaN(cx - cy + r)) {
    return;
  }
  /** @type {PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [cx, cy - r] },
    { command: 'A', args: [r, r, 0, 1, 0, cx, cy + r] },
    { command: 'A', args: [r, r, 0, 1, 0, cx, cy - r] },
    { command: 'z', args: [] },
  ];
  replaceWithPath(node, pathData, precision, ['cx', 'cy', 'r']);
};

/**
 * @param {XastElement} node
 * @param {number | undefined} precision
 */
const convertEllipse = (node, precision) => {
  const ecx = numAttr(node, 'cx');
  const ecy = numAttr(node, 'cy');
  const rx = numAttr(node, 'rx');
  const ry = numAttr(node, 'ry');
  if (Number.isNaN(ecx - ecy + rx - ry)) {
    return;
  }
  /** @type {PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [ecx, ecy - ry] },
    { command: 'A', args: [rx, ry, 0, 1, 0, ecx, ecy + ry] },
    { command: 'A', args: [rx, ry, 0, 1, 0, ecx, ecy - ry] },
    { command: 'z', args: [] },
  ];
  replaceWithPath(node, pathData, precision, ['cx', 'cy', 'rx', 'ry']);
};

/**
 * Converts basic shape to more compact path. It also allows further
 * optimizations like combining paths with similar attributes.
 *
 * @see https://www.w3.org/TR/SVG11/shapes.html
 *
 * @author Lev Solntsev
 *
 * @type {import('../lib/types.js').Plugin<ConvertShapeToPathParams>}
 * @since 0.4.3
 */
export const fn = (root, params) => {
  const { convertArcs = false, floatPrecision: precision } = params;

  return {
    element: {
      enter: (node, parentNode) => {
        convertRect(node, precision);
        convertLine(node, precision);
        convertPoly(node, parentNode, precision);
        if (convertArcs && node.name === 'circle') {
          convertCircle(node, precision);
        }
        if (convertArcs && node.name === 'ellipse') {
          convertEllipse(node, precision);
        }
      },
    },
  };
};
