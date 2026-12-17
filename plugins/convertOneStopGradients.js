import { attrsGroupsDefaults, colorsProps } from './_collections.js';
import {
  detachNodeFromParent,
  querySelector,
  querySelectorAll,
} from '../lib/xast.js';
import { collectStylesheet, computeStyle } from '../lib/style.js';

export const name = 'convertOneStopGradients';
export const description =
  'converts one-stop (single color) gradients to a plain color';

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {import('../lib/types.js').XastChild[]}
 */
const getStops = (node) => {
  return node.children.filter((child) => {
    return child.type === 'element' && child.name === 'stop';
  });
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
const isGradient = (node) => {
  return node.name === 'linearGradient' || node.name === 'radialGradient';
};

/**
 * @param {import('../lib/types.js').XastParent} parentNode
 * @returns {boolean}
 */
const isDefs = (parentNode) => {
  return parentNode.type === 'element' && parentNode.name === 'defs';
};

/**
 * @param {import('../lib/types.js').XastRoot} root
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastChild[]} stops
 * @returns {import('../lib/types.js').XastChild | null | undefined}
 */
const findEffectiveNode = (root, node, stops) => {
  const href = node.attributes['xlink:href'] || node.attributes['href'];
  if (stops.length === 0 && href != null && href.startsWith('#')) {
    return querySelector(root, href);
  }
  return node;
};

/**
 * @param {import('../lib/types.js').XastRoot} root
 * @param {string} selectorVal
 * @param {string | undefined} color
 */
const replaceColorAttributes = (root, selectorVal, color) => {
  const selector = [...colorsProps]
    .map((attr) => `[${attr}="${selectorVal}"]`)
    .join(',');
  const elements = querySelectorAll(root, selector);
  for (const element of elements) {
    if (element.type !== 'element') {
      continue;
    }

    for (const attr of colorsProps) {
      if (element.attributes[attr] !== selectorVal) {
        continue;
      }

      if (color != null) {
        element.attributes[attr] = color;
      } else {
        delete element.attributes[attr];
      }
    }
  }
};

/**
 * @param {import('../lib/types.js').XastRoot} root
 * @param {string} selectorVal
 * @param {string | undefined} color
 */
const replaceStyleReferences = (root, selectorVal, color) => {
  const styledElements = querySelectorAll(root, `[style*=${selectorVal}]`);
  for (const element of styledElements) {
    if (element.type !== 'element') {
      continue;
    }

    element.attributes.style = element.attributes.style.replace(
      selectorVal,
      color || attrsGroupsDefaults.presentation['stop-color'],
    );
  }
};

/**
 * Converts one-stop (single color) gradients to a plain color.
 *
 * @author Seth Falco <seth@falco.fun>
 * @type {import('../lib/types.js').Plugin}
 * @since 3.0.3
 * @see https://developer.mozilla.org/en-US/docs/Web/SVG/Element/linearGradient
 * @see https://developer.mozilla.org/en-US/docs/Web/SVG/Element/radialGradient
 */
export const fn = (root) => {
  const stylesheet = collectStylesheet(root);

  /**
   * Parent defs that had gradients elements removed from them.
   *
   * @type {Set<import('../lib/types.js').XastElement>}
   */
  const effectedDefs = new Set();

  /** @type {Map<import('../lib/types.js').XastElement, import('../lib/types.js').XastParent>} */
  const allDefs = new Map();

  /** @type {Map<import('../lib/types.js').XastElement, import('../lib/types.js').XastParent>} */
  const gradientsToDetach = new Map();

  /** Number of references to the xlink:href attribute. */
  let xlinkHrefCount = 0;

  /**
   * @param {import('../lib/types.js').XastElement} node
   * @param {import('../lib/types.js').XastParent} parentNode
   */
  const processGradient = (node, parentNode) => {
    const stops = getStops(node);
    const effectiveNode = findEffectiveNode(root, node, stops);

    if (effectiveNode == null || effectiveNode.type !== 'element') {
      gradientsToDetach.set(node, parentNode);
      return;
    }

    const effectiveStops = getStops(effectiveNode);

    if (effectiveStops.length !== 1 || effectiveStops[0].type !== 'element') {
      return;
    }

    if (isDefs(parentNode)) {
      effectedDefs.add(
        /** @type {import('../lib/types.js').XastElement} */ (parentNode),
      );
    }

    gradientsToDetach.set(node, parentNode);

    let color;
    const style = computeStyle(stylesheet, effectiveStops[0])['stop-color'];
    if (style != null && style.type === 'static') {
      color = style.value;
    }

    const selectorVal = `url(#${node.attributes.id})`;
    replaceColorAttributes(root, selectorVal, color);
    replaceStyleReferences(root, selectorVal, color);
  };

  /**
   * @param {import('../lib/types.js').XastElement} node
   */
  const cleanup = (node) => {
    for (const [gradient, parent] of gradientsToDetach.entries()) {
      if (gradient.attributes['xlink:href'] != null) {
        xlinkHrefCount--;
      }

      detachNodeFromParent(gradient, parent);
    }

    if (xlinkHrefCount === 0) {
      delete node.attributes['xmlns:xlink'];
    }

    for (const [defs, parent] of allDefs.entries()) {
      if (effectedDefs.has(defs) && defs.children.length === 0) {
        detachNodeFromParent(defs, parent);
      }
    }
  };

  return {
    element: {
      enter: (node, parentNode) => {
        if (node.attributes['xlink:href'] != null) {
          xlinkHrefCount++;
        }

        if (node.name === 'defs') {
          allDefs.set(node, parentNode);
          return;
        }

        if (isGradient(node)) {
          processGradient(node, parentNode);
        }
      },

      exit: (node) => {
        if (node.name === 'svg') {
          cleanup(node);
        }
      },
    },
  };
};
