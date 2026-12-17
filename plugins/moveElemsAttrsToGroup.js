import { visit } from '../lib/util/visit.js';
import { inheritableAttrs, pathElems } from './_collections.js';

export const name = 'moveElemsAttrsToGroup';
export const description =
  'Move common attributes of group children to the group';

/**
 * Find common attributes in group children.
 *
 * @param {import('../lib/types.js').XastElement} group
 * @returns {{ commonAttributes: Map<string, string>, everyChildIsPath: boolean }}
 */
const collectCommonAttributes = (group) => {
  /** @type {Map<string, string>} */
  const commonAttributes = new Map();
  let initial = true;
  let everyChildIsPath = true;
  for (const child of group.children) {
    if (child.type !== 'element') {
      continue;
    }
    if (!pathElems.has(child.name)) {
      everyChildIsPath = false;
    }
    if (initial) {
      initial = false;
      collectInheritableAttributes(child, commonAttributes);
    } else {
      excludeUncommonAttributes(child, commonAttributes);
    }
  }
  return { commonAttributes, everyChildIsPath };
};

/**
 * Collect all inheritable attributes from the first child element.
 *
 * @param {import('../lib/types.js').XastElement} child
 * @param {Map<string, string>} commonAttributes
 */
const collectInheritableAttributes = (child, commonAttributes) => {
  for (const [name, value] of Object.entries(child.attributes)) {
    // consider only inheritable attributes
    if (inheritableAttrs.has(name)) {
      commonAttributes.set(name, value);
    }
  }
};

/**
 * Exclude uncommon attributes from the initial list.
 *
 * @param {import('../lib/types.js').XastElement} child
 * @param {Map<string, string>} commonAttributes
 */
const excludeUncommonAttributes = (child, commonAttributes) => {
  for (const [name, value] of commonAttributes) {
    if (child.attributes[name] !== value) {
      commonAttributes.delete(name);
    }
  }
};

/**
 * @param {import('../lib/types.js').XastElement} group
 * @returns {boolean}
 */
const hasTransformBlockingAttrs = (group) =>
  group.attributes['filter'] != null ||
  group.attributes['clip-path'] != null ||
  group.attributes.mask != null;

/**
 * @param {import('../lib/types.js').XastElement} group
 * @param {string} name
 * @param {string} value
 */
const applyAttributeToGroup = (group, name, value) => {
  if (name !== 'transform') {
    group.attributes[name] = value;
  } else if (group.attributes.transform != null) {
    group.attributes.transform = `${group.attributes.transform} ${value}`;
  } else {
    group.attributes.transform = value;
  }
};

/**
 * @param {import('../lib/types.js').XastElement} group
 * @param {Map<string, string>} commonAttributes
 */
const removeAttributesFromChildren = (group, commonAttributes) => {
  for (const child of group.children) {
    if (child.type !== 'element') {
      continue;
    }
    for (const [name] of commonAttributes) {
      delete child.attributes[name];
    }
  }
};

/**
 * Move common attributes of group children to the group
 *
 * @example
 * <g attr1="val1">
 *     <g attr2="val2">
 *         text
 *     </g>
 *     <circle attr2="val2" attr3="val3"/>
 * </g>
 *  ⬇
 * <g attr1="val1" attr2="val2">
 *     <g>
 *         text
 *     </g>
 *    <circle attr3="val3"/>
 * </g>
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin}
 * @since 0.0.1
 */
export const fn = (root) => {
  // find if any style element is present
  let deoptimizedWithStyles = false;
  visit(root, {
    element: {
      enter: (node) => {
        if (node.name === 'style') {
          deoptimizedWithStyles = true;
        }
      },
    },
  });

  return {
    element: {
      exit: (node) => {
        // process only groups with more than 1 child
        if (node.name !== 'g' || node.children.length <= 1) {
          return;
        }

        // deoptimize the plugin when style elements are present
        // selectors may rely on id, classes or tag names
        if (deoptimizedWithStyles) {
          return;
        }

        const { commonAttributes, everyChildIsPath } =
          collectCommonAttributes(node);

        // preserve transform on children when group has filter or clip-path or mask
        if (hasTransformBlockingAttrs(node)) {
          commonAttributes.delete('transform');
        }

        // preserve transform when all children are paths
        // so the transform could be applied to path data by other plugins
        if (everyChildIsPath) {
          commonAttributes.delete('transform');
        }

        // add common children attributes to group
        for (const [name, value] of commonAttributes) {
          applyAttributeToGroup(node, name, value);
        }

        // delete common attributes from children
        removeAttributesFromChildren(node, commonAttributes);
      },
    },
  };
};
