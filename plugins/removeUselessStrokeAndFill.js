import { detachNodeFromParent } from '../lib/xast.js';
import { visit, visitSkip } from '../lib/util/visit.js';
import { collectStylesheet, computeStyle } from '../lib/style.js';
import { hasScripts } from '../lib/svgo/tools.js';
import { elemsGroups } from './_collections.js';

/**
 * @typedef RemoveUselessStrokeAndFillParams
 * @property {boolean=} stroke
 * @property {boolean=} fill
 * @property {boolean=} removeNone
 */

export const name = 'removeUselessStrokeAndFill';
export const description = 'removes useless stroke and fill attributes';

/**
 * @param {any} prop computed style value
 * @param {string} value
 * @returns {boolean}
 */
const isStaticValue = (prop, value) =>
  prop != null && prop.type === 'static' && prop.value === value;

/**
 * @param {any} stroke
 * @param {any} strokeOpacity
 * @param {any} strokeWidth
 * @returns {boolean}
 */
const isStrokeUseless = (stroke, strokeOpacity, strokeWidth) => {
  if (stroke == null) {
    return true;
  }
  if (stroke.type === 'static' && stroke.value == 'none') {
    return true;
  }
  return isStaticValue(strokeOpacity, '0') || isStaticValue(strokeWidth, '0');
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {any} strokeWidth
 * @param {any} markerEnd
 * @param {any} parentStroke
 * @returns {void}
 */
const removeStrokeAttributes = (node, strokeWidth, markerEnd, parentStroke) => {
  // stroke-width may affect the size of marker-end
  // marker is not visible when stroke-width is 0
  if (!isStaticValue(strokeWidth, '0') && markerEnd != null) {
    return;
  }
  for (const name of Object.keys(node.attributes)) {
    if (name.startsWith('stroke')) {
      delete node.attributes[name];
    }
  }
  // set explicit none to not inherit from parent
  if (
    parentStroke != null &&
    parentStroke.type === 'static' &&
    parentStroke.value !== 'none'
  ) {
    node.attributes.stroke = 'none';
  }
};

/**
 * @param {any} fill
 * @param {any} fillOpacity
 * @returns {boolean}
 */
const isFillUseless = (fill, fillOpacity) =>
  isStaticValue(fill, 'none') || isStaticValue(fillOpacity, '0');

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {any} fill
 * @returns {void}
 */
const removeFillAttributes = (node, fill) => {
  for (const name of Object.keys(node.attributes)) {
    if (name.startsWith('fill-')) {
      delete node.attributes[name];
    }
  }
  if (fill == null || (fill.type === 'static' && fill.value !== 'none')) {
    node.attributes.fill = 'none';
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {any} stroke
 * @param {any} fill
 * @returns {boolean}
 */
const isNoneStrokeAndFill = (node, stroke, fill) => {
  const strokeIsNone = stroke == null || node.attributes.stroke === 'none';
  const fillIsNone =
    isStaticValue(fill, 'none') || node.attributes.fill === 'none';
  return strokeIsNone && fillIsNone;
};

/**
 * Remove useless stroke and fill attrs.
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin<RemoveUselessStrokeAndFillParams>}
 * @since 0.1.8
 */
export const fn = (root, params) => {
  const {
    stroke: removeStroke = true,
    fill: removeFill = true,
    removeNone = false,
  } = params;

  // style and script elements deoptimize this plugin
  let hasStyleOrScript = false;
  visit(root, {
    element: {
      enter: (node) => {
        if (node.name === 'style' || hasScripts(node)) {
          hasStyleOrScript = true;
        }
      },
    },
  });
  if (hasStyleOrScript) {
    return null;
  }

  const stylesheet = collectStylesheet(root);

  return {
    element: {
      enter: (node, parentNode) => {
        // id attribute deoptimize the whole subtree
        if (node.attributes.id != null) {
          return visitSkip;
        }
        if (!elemsGroups.shape.has(node.name)) {
          return;
        }
        const computedStyle = computeStyle(stylesheet, node);
        const stroke = computedStyle.stroke;
        const strokeOpacity = computedStyle['stroke-opacity'];
        const strokeWidth = computedStyle['stroke-width'];
        const markerEnd = computedStyle['marker-end'];
        const fill = computedStyle.fill;
        const fillOpacity = computedStyle['fill-opacity'];
        const computedParentStyle =
          parentNode.type === 'element'
            ? computeStyle(stylesheet, parentNode)
            : null;
        const parentStroke =
          computedParentStyle == null ? null : computedParentStyle.stroke;

        // remove stroke*
        if (
          removeStroke &&
          isStrokeUseless(stroke, strokeOpacity, strokeWidth)
        ) {
          removeStrokeAttributes(node, strokeWidth, markerEnd, parentStroke);
        }

        // remove fill*
        if (removeFill && isFillUseless(fill, fillOpacity)) {
          removeFillAttributes(node, fill);
        }

        if (removeNone && isNoneStrokeAndFill(node, stroke, fill)) {
          detachNodeFromParent(node, parentNode);
        }
      },
    },
  };
};
