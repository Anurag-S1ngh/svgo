import {
  attrsGroups,
  attrsGroupsDefaults,
  elems,
  elemsGroups,
  presentationNonInheritableGroupAttrs,
} from './_collections.js';
import { detachNodeFromParent } from '../lib/xast.js';
import { visitSkip } from '../lib/util/visit.js';
import {
  collectStylesheet,
  computeStyle,
  includesAttrSelector,
} from '../lib/style.js';

/**
 * @typedef RemoveUnknownsAndDefaultsParams
 * @property {boolean=} unknownContent
 * @property {boolean=} unknownAttrs
 * @property {boolean=} defaultAttrs
 * @property {boolean=} defaultMarkupDeclarations
 *   If to remove XML declarations that are assigned their default value. XML
 *   declarations are the properties in the `<?xml … ?>` block at the top of the
 *   document.
 * @property {boolean=} uselessOverrides
 * @property {boolean=} keepDataAttrs
 * @property {boolean=} keepAriaAttrs
 * @property {boolean=} keepRoleAttr
 */

export const name = 'removeUnknownsAndDefaults';
export const description =
  'removes unknown elements content and attributes, removes attrs with default values';

// resolve all groups references

/** @type {Map<string, Set<string>>} */
const allowedChildrenPerElement = new Map();
/** @type {Map<string, Set<string>>} */
const allowedAttributesPerElement = new Map();
/** @type {Map<string, Map<string, string>>} */
const attributesDefaultsPerElement = new Map();

for (const [name, config] of Object.entries(elems)) {
  /** @type {Set<string>} */
  const allowedChildren = new Set();
  if (config.content) {
    for (const elementName of config.content) {
      allowedChildren.add(elementName);
    }
  }
  if (config.contentGroups) {
    for (const contentGroupName of config.contentGroups) {
      const elemsGroup = elemsGroups[contentGroupName];
      if (elemsGroup) {
        for (const elementName of elemsGroup) {
          allowedChildren.add(elementName);
        }
      }
    }
  }
  /** @type {Set<string>} */
  const allowedAttributes = new Set();
  if (config.attrs) {
    for (const attrName of config.attrs) {
      allowedAttributes.add(attrName);
    }
  }
  /** @type {Map<string, string>} */
  const attributesDefaults = new Map();
  if (config.defaults) {
    for (const [attrName, defaultValue] of Object.entries(config.defaults)) {
      attributesDefaults.set(attrName, defaultValue);
    }
  }
  for (const attrsGroupName of config.attrsGroups) {
    const attrsGroup = attrsGroups[attrsGroupName];
    if (attrsGroup) {
      for (const attrName of attrsGroup) {
        allowedAttributes.add(attrName);
      }
    }
    const groupDefaults = attrsGroupsDefaults[attrsGroupName];
    if (groupDefaults) {
      for (const [attrName, defaultValue] of Object.entries(groupDefaults)) {
        attributesDefaults.set(attrName, defaultValue);
      }
    }
  }
  allowedChildrenPerElement.set(name, allowedChildren);
  allowedAttributesPerElement.set(name, allowedAttributes);
  attributesDefaultsPerElement.set(name, attributesDefaults);
}

/**
 * @typedef AttrContext
 * @property {import('../lib/types.js').XastElement} node
 * @property {import('../lib/types.js').Stylesheet} stylesheet
 * @property {import('../lib/types.js').ComputedStyles | null} computedParentStyle
 * @property {Set<string> | undefined} allowedAttributes
 * @property {Map<string, string> | undefined} attributesDefaults
 * @property {boolean} unknownAttrs
 * @property {boolean} defaultAttrs
 * @property {boolean} uselessOverrides
 */

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastElement} parentNode
 * @returns {boolean}
 */
const isUnknownOrDisallowedChild = (node, parentNode) => {
  const allowedChildren = allowedChildrenPerElement.get(parentNode.name);
  if (allowedChildren == null || allowedChildren.size === 0) {
    // unknown elements
    return allowedChildrenPerElement.get(node.name) == null;
  }
  // not allowed children
  return allowedChildren.has(node.name) === false;
};

/**
 * @param {string} name
 * @returns {boolean}
 */
const isForeignNamespacedAttr = (name) => {
  if (!name.includes(':')) {
    return false;
  }
  const [prefix] = name.split(':');
  return prefix !== 'xml' && prefix !== 'xlink';
};

/**
 * @param {string} name
 * @param {boolean} keepDataAttrs
 * @param {boolean} keepAriaAttrs
 * @param {boolean} keepRoleAttr
 * @returns {boolean}
 */
const isAlwaysKeptAttr = (name, keepDataAttrs, keepAriaAttrs, keepRoleAttr) => {
  if (keepDataAttrs && name.startsWith('data-')) {
    return true;
  }
  if (keepAriaAttrs && name.startsWith('aria-')) {
    return true;
  }
  if (keepRoleAttr && name === 'role') {
    return true;
  }
  // skip xmlns attribute
  if (name === 'xmlns') {
    return true;
  }
  // skip namespaced attributes except xml:* and xlink:*
  return isForeignNamespacedAttr(name);
};

/**
 * @param {AttrContext} context
 * @param {string} name
 */
const removeUnknownAttr = (context, name) => {
  const { node, allowedAttributes, unknownAttrs } = context;
  if (
    unknownAttrs &&
    allowedAttributes &&
    allowedAttributes.has(name) === false
  ) {
    delete node.attributes[name];
  }
};

/**
 * @param {AttrContext} context
 * @param {string} name
 * @param {string} value
 */
const removeDefaultAttr = (context, name, value) => {
  const { node, stylesheet, computedParentStyle, attributesDefaults } = context;
  if (
    !context.defaultAttrs ||
    node.attributes.id != null ||
    !attributesDefaults ||
    attributesDefaults.get(name) !== value
  ) {
    return;
  }
  // keep defaults if parent has own or inherited style
  if (
    computedParentStyle?.[name] == null &&
    !stylesheet.rules.some((rule) => includesAttrSelector(rule.selector, name))
  ) {
    delete node.attributes[name];
  }
};

/**
 * @param {AttrContext} context
 * @param {string} name
 * @param {string} value
 */
const removeUselessOverride = (context, name, value) => {
  const { node, computedParentStyle } = context;
  if (!context.uselessOverrides || node.attributes.id != null) {
    return;
  }
  const style = computedParentStyle?.[name];
  if (
    presentationNonInheritableGroupAttrs.has(name) === false &&
    style != null &&
    style.type === 'static' &&
    style.value === value
  ) {
    delete node.attributes[name];
  }
};

/**
 * Remove unknown elements content and attributes,
 * remove attributes with default values.
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin<RemoveUnknownsAndDefaultsParams>}
 * @since 0.1.0
 */
export const fn = (root, params) => {
  const {
    unknownContent = true,
    unknownAttrs = true,
    defaultAttrs = true,
    defaultMarkupDeclarations = true,
    uselessOverrides = true,
    keepDataAttrs = true,
    keepAriaAttrs = true,
    keepRoleAttr = false,
  } = params;
  const stylesheet = collectStylesheet(root);

  return {
    instruction: {
      enter: (node) => {
        if (defaultMarkupDeclarations) {
          node.value = node.value.replace(/\s*standalone\s*=\s*(["'])no\1/, '');
        }
      },
    },
    element: {
      enter: (node, parentNode) => {
        // skip namespaced elements
        if (node.name.includes(':')) {
          return;
        }
        // skip visiting foreignObject subtree
        if (node.name === 'foreignObject') {
          return visitSkip;
        }

        // remove unknown element's content
        if (
          unknownContent &&
          parentNode.type === 'element' &&
          isUnknownOrDisallowedChild(node, parentNode)
        ) {
          detachNodeFromParent(node, parentNode);
          return;
        }

        const computedParentStyle =
          parentNode.type === 'element'
            ? computeStyle(stylesheet, parentNode)
            : null;
        /** @type {AttrContext} */
        const context = {
          node,
          stylesheet,
          computedParentStyle,
          allowedAttributes: allowedAttributesPerElement.get(node.name),
          attributesDefaults: attributesDefaultsPerElement.get(node.name),
          unknownAttrs,
          defaultAttrs,
          uselessOverrides,
        };

        // remove element's unknown attrs and attrs with default values
        for (const [name, value] of Object.entries(node.attributes)) {
          if (
            isAlwaysKeptAttr(name, keepDataAttrs, keepAriaAttrs, keepRoleAttr)
          ) {
            continue;
          }
          removeUnknownAttr(context, name);
          removeDefaultAttr(context, name, value);
          removeUselessOverride(context, name, value);
        }
      },
    },
  };
};
