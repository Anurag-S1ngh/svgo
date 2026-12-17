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
 * @param {import('../lib/types.js').XastElement} firstChild
 * @returns {boolean}
 */
const hasNoClipMaskConflict = (node, firstChild) => {
  if (node.attributes['clip-path'] == null && node.attributes.mask == null) {
    return true;
  }
  return (
    firstChild.name === 'g' &&
    node.attributes.transform == null &&
    firstChild.attributes.transform == null
  );
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastElement} firstChild
 * @param {boolean} nodeHasFilter
 * @returns {boolean}
 */
const canMoveAttributes = (node, firstChild, nodeHasFilter) => {
  if (firstChild.attributes.id != null || nodeHasFilter) {
    return false;
  }
  if (node.attributes.class != null && firstChild.attributes.class != null) {
    return false;
  }
  return hasNoClipMaskConflict(node, firstChild);
};

/**
 * Merge one group attribute into the child attributes.
 *
 * @param {Record<string, string>} attrs
 * @param {string} name
 * @param {string} value
 * @returns {boolean} false when the merge conflicts
 */
const mergeAttribute = (attrs, name, value) => {
  if (attrs[name] == null) {
    attrs[name] = value;
  } else if (name === 'transform') {
    attrs[name] = value + ' ' + attrs[name];
  } else if (attrs[name] === 'inherit') {
    attrs[name] = value;
  } else if (!inheritableAttrs.has(name) && attrs[name] !== value) {
    return false;
  }
  return true;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastElement} firstChild
 * @returns {Record<string, string> | null} null when merging is impossible
 */
const mergeAttributes = (node, firstChild) => {
  const newChildElemAttrs = { ...firstChild.attributes };

  for (const [name, value] of Object.entries(node.attributes)) {
    // avoid copying to not conflict with animated attribute
    if (hasAnimatedAttr(firstChild, name)) {
      return null;
    }
    if (!mergeAttribute(newChildElemAttrs, name, value)) {
      return null;
    }
  }
  return newChildElemAttrs;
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
          node.children.length === 1
        ) {
          const firstChild = node.children[0];
          const nodeHasFilter = !!(
            node.attributes.filter || computeStyle(stylesheet, node).filter
          );
          if (
            firstChild.type === 'element' &&
            canMoveAttributes(node, firstChild, nodeHasFilter)
          ) {
            const newChildElemAttrs = mergeAttributes(node, firstChild);
            if (newChildElemAttrs == null) {
              return;
            }

            node.attributes = {};
            firstChild.attributes = newChildElemAttrs;
          }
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
