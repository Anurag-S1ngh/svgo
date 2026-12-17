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
 * @param {import('../lib/types.js').StaticStyle | import('../lib/types.js').DynamicStyle | undefined | null} style
 * @param {string} value
 * @returns {boolean}
 */
const isStaticValue = (style, value) =>
  style != null && style.type === 'static' && style.value === value;

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {string} prefix
 */
const deleteAttributesWithPrefix = (node, prefix) => {
  for (const name of Object.keys(node.attributes)) {
    if (name.startsWith(prefix)) {
      delete node.attributes[name];
    }
  }
};

/**
 * @param {import('../lib/types.js').XastRoot} root
 * @returns {boolean}
 */
const hasStyleOrScriptElements = (root) => {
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
  return hasStyleOrScript;
};

/**
 * @param {import('../lib/types.js').ComputedStyles} computedStyle
 * @returns {boolean}
 */
const isStrokeUseless = (computedStyle) =>
  computedStyle.stroke == null ||
  isStaticValue(computedStyle.stroke, 'none') ||
  isStaticValue(computedStyle['stroke-opacity'], '0') ||
  isStaticValue(computedStyle['stroke-width'], '0');

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').ComputedStyles} computedStyle
 * @param {import('../lib/types.js').ComputedStyles[string] | null} parentStroke
 */
const removeUselessStroke = (node, computedStyle, parentStroke) => {
  if (!isStrokeUseless(computedStyle)) {
    return;
  }
  // stroke-width may affect the size of marker-end
  // marker is not visible when stroke-width is 0
  if (
    !isStaticValue(computedStyle['stroke-width'], '0') &&
    computedStyle['marker-end'] != null
  ) {
    return;
  }
  deleteAttributesWithPrefix(node, 'stroke');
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
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').ComputedStyles} computedStyle
 */
const removeUselessFill = (node, computedStyle) => {
  const fill = computedStyle.fill;
  if (
    !isStaticValue(fill, 'none') &&
    !isStaticValue(computedStyle['fill-opacity'], '0')
  ) {
    return;
  }
  deleteAttributesWithPrefix(node, 'fill-');
  if (fill == null || (fill.type === 'static' && fill.value !== 'none')) {
    node.attributes.fill = 'none';
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').ComputedStyles} computedStyle
 * @returns {boolean}
 */
const isInvisible = (node, computedStyle) => {
  const hasNoStroke =
    computedStyle.stroke == null || node.attributes.stroke === 'none';
  const hasNoFill =
    isStaticValue(computedStyle.fill, 'none') ||
    node.attributes.fill === 'none';
  return hasNoStroke && hasNoFill;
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
  if (hasStyleOrScriptElements(root)) {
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
        const computedParentStyle =
          parentNode.type === 'element'
            ? computeStyle(stylesheet, parentNode)
            : null;
        const parentStroke =
          computedParentStyle == null ? null : computedParentStyle.stroke;

        if (removeStroke) {
          removeUselessStroke(node, computedStyle, parentStroke);
        }
        if (removeFill) {
          removeUselessFill(node, computedStyle);
        }
        if (removeNone && isInvisible(node, computedStyle)) {
          detachNodeFromParent(node, parentNode);
        }
      },
    },
  };
};
