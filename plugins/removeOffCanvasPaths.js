import { detachNodeFromParent } from '../lib/xast.js';
import { visitSkip } from '../lib/util/visit.js';
import { parsePathData } from '../lib/path.js';
import { intersects } from './_path.js';

export const name = 'removeOffCanvasPaths';
export const description =
  'removes elements that are drawn outside of the viewBox';

/**
 * @typedef {{
 *   top: number,
 *   right: number,
 *   bottom: number,
 *   left: number,
 *   width: number,
 *   height: number
 * }} ViewBoxData
 */

/**
 * @param {Record<string, string | undefined>} attributes
 * @returns {string}
 */
const findViewBox = (attributes) => {
  if (attributes.viewBox != null) {
    return attributes.viewBox;
  }
  if (attributes.height != null && attributes.width != null) {
    return `0 0 ${attributes.width} ${attributes.height}`;
  }
  return '';
};

/**
 * @param {Record<string, string | undefined>} attributes
 * @returns {?ViewBoxData}
 */
const parseViewBox = (attributes) => {
  // remove commas and plus signs, normalize and trim whitespace
  const viewBox = findViewBox(attributes)
    .replace(/[,+]|px/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\s*|\s*$/g, '');
  // ensure that the dimensions are 4 values separated by space
  const m = /^(-?\d*\.?\d+) (-?\d*\.?\d+) (\d*\.?\d+) (\d*\.?\d+)$/.exec(
    viewBox,
  );
  if (m == null) {
    return null;
  }
  const left = Number.parseFloat(m[1]);
  const top = Number.parseFloat(m[2]);
  const width = Number.parseFloat(m[3]);
  const height = Number.parseFloat(m[4]);

  // store the viewBox boundaries
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
};

/**
 * Consider that an M command within the viewBox is visible.
 *
 * @param {ReadonlyArray<import('../lib/types.js').PathDataItem>} pathData
 * @param {ViewBoxData} viewBoxData
 * @returns {boolean}
 */
const hasVisibleMoveTo = (pathData, viewBoxData) => {
  for (const pathDataItem of pathData) {
    if (pathDataItem.command !== 'M') {
      continue;
    }
    const [x, y] = pathDataItem.args;
    if (
      x >= viewBoxData.left &&
      x <= viewBoxData.right &&
      y >= viewBoxData.top &&
      y <= viewBoxData.bottom
    ) {
      return true;
    }
  }
  return false;
};

/**
 * @param {import('../lib/types.js').PathDataItem[]} pathData
 * @param {ViewBoxData} viewBoxData
 * @returns {boolean}
 */
const isOutsideViewBox = (pathData, viewBoxData) => {
  if (pathData.length === 2) {
    // close the path too short for intersects()
    pathData.push({ command: 'z', args: [] });
  }

  const { left, top, width, height } = viewBoxData;
  /** @type {ReadonlyArray<import('../lib/types.js').PathDataItem>} */
  const viewBoxPathData = [
    { command: 'M', args: [left, top] },
    { command: 'h', args: [width] },
    { command: 'v', args: [height] },
    { command: 'H', args: [left] },
    { command: 'z', args: [] },
  ];

  return intersects(viewBoxPathData, pathData) === false;
};

/**
 * Remove elements that are drawn outside of the viewBox.
 *
 * @author JoshyPHP
 *
 * @type {import('../lib/types.js').Plugin}
 * @since 1.2.0
 */
export const fn = () => {
  /** @type {?ViewBoxData} */
  let viewBoxData = null;

  return {
    element: {
      enter: (node, parentNode) => {
        if (node.name === 'svg' && parentNode.type === 'root') {
          const parsed = parseViewBox(node.attributes);
          if (parsed == null) {
            return;
          }
          viewBoxData = parsed;
        }

        // consider that any item with a transform attribute is visible
        if (node.attributes.transform != null) {
          return visitSkip;
        }

        if (
          node.name !== 'path' ||
          node.attributes.d == null ||
          viewBoxData == null
        ) {
          return;
        }

        const pathData = parsePathData(node.attributes.d);
        if (hasVisibleMoveTo(pathData, viewBoxData)) {
          return;
        }
        if (isOutsideViewBox(pathData, viewBoxData)) {
          detachNodeFromParent(node, parentNode);
        }
      },
    },
  };
};
