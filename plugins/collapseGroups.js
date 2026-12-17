import { collectStylesheet, computeStyle } from '../lib/style.js';
import { elemsGroups, inheritableAttrs } from './_collections.js';

export const name = 'collapseGroups';
export const description = 'collapses useless groups';

/**
 * @param {import('../lib/types.js').XastNode} node
 * @param {string} name
 * @returns {boolean}
 */
const hasAnimatedAttr = (node, name) => {
  if (node.type === 'element') {
    if (
      elemsGroups.animation.has(node.name) &&
      node.attributes.attributeName === name
    ) {
      return true;
    }
    for (const child of node.children) {
      if (hasAnimatedAttr(child, name)) {
        return true;
      }
    }
  }
  return false;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
const hasAnimationChild = (node) =>
  node.children.some(
    (child) =>
      child.type === 'element' && elemsGroups.animation.has(child.name),
  );

/**
 * @param {Record<string, string>} newAttrs
 * @param {string} name
 * @param {string} value
 * @returns {boolean} false when the attribute conflicts
 */
const mergeAttr = (newAttrs, name, value) => {
  if (newAttrs[name] == null) {
    newAttrs[name] = value;
  } else if (name === 'transform') {
    newAttrs[name] = value + ' ' + newAttrs[name];
  } else if (newAttrs[name] === 'inherit') {
    newAttrs[name] = value;
  } else if (!inheritableAttrs.has(name) && newAttrs[name] !== value) {
    return false;
  }
  return true;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastElement} firstChild
 * @returns {boolean}
 */
const canReceiveClipOrMask = (node, firstChild) =>
  (node.attributes['clip-path'] == null && node.attributes.mask == null) ||
  (firstChild.name === 'g' &&
    node.attributes.transform == null &&
    firstChild.attributes.transform == null);

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastElement} firstChild
 * @returns {boolean}
 */
const canMoveAttrs = (node, firstChild) =>
  firstChild.attributes.id == null &&
  (node.attributes.class == null || firstChild.attributes.class == null) &&
  canReceiveClipOrMask(node, firstChild);

/**
 * Moves group attributes to the single child element.
 *
 * @param {import('../lib/types.js').Stylesheet} stylesheet
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastChild} firstChild
 * @returns {boolean} false when the group must be preserved as is
 */
const moveAttrsToSingleChild = (stylesheet, node, firstChild) => {
  const nodeHasFilter = !!(
    node.attributes.filter || computeStyle(stylesheet, node).filter
  );
  if (
    firstChild.type !== 'element' ||
    nodeHasFilter ||
    !canMoveAttrs(node, firstChild)
  ) {
    return true;
  }
  const newChildElemAttrs = { ...firstChild.attributes };

  for (const [name, value] of Object.entries(node.attributes)) {
    // avoid copying to not conflict with animated attribute
    if (hasAnimatedAttr(firstChild, name)) {
      return false;
    }
    if (!mergeAttr(newChildElemAttrs, name, value)) {
      return false;
    }
  }

  node.attributes = {};
  firstChild.attributes = newChildElemAttrs;
  return true;
};

/**
 * Collapse useless groups.
 *
 * @example
 * <g>
 *     <g attr1="val1">
 *         <path d="..."/>
 *     </g>
 * </g>
 *  ⬇
 * <g>
 *     <g>
 *         <path attr1="val1" d="..."/>
 *     </g>
 * </g>
 *  ⬇
 * <path attr1="val1" d="..."/>
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin}
 * @since 0.0.1
 */
export const fn = (root) => {
  const stylesheet = collectStylesheet(root);

  return {
    element: {
      exit: (node, parentNode) => {
        if (parentNode.type === 'root' || parentNode.name === 'switch') {
          return;
        }
        // non-empty groups
        if (node.name !== 'g' || node.children.length === 0) {
          return;
        }

        // move group attributes to the single child element
        if (
          Object.keys(node.attributes).length !== 0 &&
          node.children.length === 1 &&
          !moveAttrsToSingleChild(stylesheet, node, node.children[0])
        ) {
          return;
        }

        // collapse groups without attributes
        if (Object.keys(node.attributes).length === 0) {
          // animation elements "add" attributes to group
          // group should be preserved
          if (hasAnimationChild(node)) {
            return;
          }
          // replace current node with all its children
          const index = parentNode.children.indexOf(node);
          parentNode.children.splice(index, 1, ...node.children);
        }
      },
    },
  };
};
