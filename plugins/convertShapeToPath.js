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
 */

/**
 * @param {XastElement} node
 * @param {string} key
 * @returns {number}
 */
const numberAttr = (node, key) => Number(node.attributes[key] || '0');

/**
 * @param {XastElement} node
 * @param {import('../lib/types.js').PathDataItem[]} pathData
 * @param {string[]} removedAttributes
 * @param {number=} precision
 */
const replaceWithPath = (node, pathData, removedAttributes, precision) => {
  node.name = 'path';
  node.attributes.d = stringifyPathData({ pathData, precision });
  for (const attribute of removedAttributes) {
    delete node.attributes[attribute];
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
 * @param {number=} precision
 */
const convertRect = (node, precision) => {
  if (!isConvertibleRect(node)) {
    return;
  }
  const x = numberAttr(node, 'x');
  const y = numberAttr(node, 'y');
  const width = Number(node.attributes.width);
  const height = Number(node.attributes.height);
  // Values like '100%' compute to NaN, thus running after
  // cleanupNumericValues when 'px' units has already been removed.
  // TODO: Calculate sizes from % and non-px units if possible.
  if (Number.isNaN(x - y + width - height)) {
    return;
  }
  /** @type {import('../lib/types.js').PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [x, y] },
    { command: 'H', args: [x + width] },
    { command: 'V', args: [y + height] },
    { command: 'H', args: [x] },
    { command: 'z', args: [] },
  ];
  replaceWithPath(node, pathData, ['x', 'y', 'width', 'height'], precision);
};

/**
 * @param {XastElement} node
 * @param {number=} precision
 */
const convertLine = (node, precision) => {
  if (node.name !== 'line') {
    return;
  }
  const x1 = numberAttr(node, 'x1');
  const y1 = numberAttr(node, 'y1');
  const x2 = numberAttr(node, 'x2');
  const y2 = numberAttr(node, 'y2');
  if (Number.isNaN(x1 - y1 + x2 - y2)) {
    return;
  }
  /** @type {import('../lib/types.js').PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [x1, y1] },
    { command: 'L', args: [x2, y2] },
  ];
  replaceWithPath(node, pathData, ['x1', 'y1', 'x2', 'y2'], precision);
};

/**
 * @param {number[]} coords
 * @param {boolean} isPolygon
 * @returns {import('../lib/types.js').PathDataItem[]}
 */
const buildPolyPathData = (coords, isPolygon) => {
  /** @type {import('../lib/types.js').PathDataItem[]} */
  const pathData = [];
  for (let i = 0; i < coords.length; i += 2) {
    pathData.push({
      command: i === 0 ? 'M' : 'L',
      args: coords.slice(i, i + 2),
    });
  }
  if (isPolygon) {
    pathData.push({ command: 'z', args: [] });
  }
  return pathData;
};

/**
 * @param {XastElement} node
 * @param {XastParent} parentNode
 * @param {number=} precision
 */
const convertPoly = (node, parentNode, precision) => {
  const isPoly = node.name === 'polyline' || node.name === 'polygon';
  if (!isPoly || node.attributes.points == null) {
    return;
  }
  const coords = (node.attributes.points.match(regNumber) || []).map(Number);
  if (coords.length < 4) {
    detachNodeFromParent(node, parentNode);
    return;
  }
  const pathData = buildPolyPathData(coords, node.name === 'polygon');
  replaceWithPath(node, pathData, ['points'], precision);
};

/**
 * @param {XastElement} node
 * @param {number=} precision
 */
const convertCircle = (node, precision) => {
  if (node.name !== 'circle') {
    return;
  }
  const cx = numberAttr(node, 'cx');
  const cy = numberAttr(node, 'cy');
  const r = numberAttr(node, 'r');
  if (Number.isNaN(cx - cy + r)) {
    return;
  }
  /** @type {import('../lib/types.js').PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [cx, cy - r] },
    { command: 'A', args: [r, r, 0, 1, 0, cx, cy + r] },
    { command: 'A', args: [r, r, 0, 1, 0, cx, cy - r] },
    { command: 'z', args: [] },
  ];
  replaceWithPath(node, pathData, ['cx', 'cy', 'r'], precision);
};

/**
 * @param {XastElement} node
 * @param {number=} precision
 */
const convertEllipse = (node, precision) => {
  if (node.name !== 'ellipse') {
    return;
  }
  const ecx = numberAttr(node, 'cx');
  const ecy = numberAttr(node, 'cy');
  const rx = numberAttr(node, 'rx');
  const ry = numberAttr(node, 'ry');
  if (Number.isNaN(ecx - ecy + rx - ry)) {
    return;
  }
  /** @type {import('../lib/types.js').PathDataItem[]} */
  const pathData = [
    { command: 'M', args: [ecx, ecy - ry] },
    { command: 'A', args: [rx, ry, 0, 1, 0, ecx, ecy + ry] },
    { command: 'A', args: [rx, ry, 0, 1, 0, ecx, ecy - ry] },
    { command: 'z', args: [] },
  ];
  replaceWithPath(node, pathData, ['cx', 'cy', 'rx', 'ry'], precision);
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
        if (convertArcs) {
          convertCircle(node, precision);
          convertEllipse(node, precision);
        }
      },
    },
  };
};
