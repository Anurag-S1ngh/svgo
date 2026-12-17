import { collectStylesheet } from '../lib/style.js';
import { detachNodeFromParent, querySelectorAll } from '../lib/xast.js';

export const name = 'reusePaths';
export const description =
  'Finds <path> elements with the same d, fill, and ' +
  'stroke, and converts them to <use> elements ' +
  'referencing a single <path> def.';

/**
 * @typedef {import('../lib/types.js').XastElement} XastElement
 */

/**
 * Groups a path element by its d, stroke and fill attributes.
 *
 * @param {Map<string, XastElement[]>} paths
 * @param {XastElement} node
 */
const registerPath = (paths, node) => {
  const d = node.attributes.d;
  const fill = node.attributes.fill || '';
  const stroke = node.attributes.stroke || '';
  const key = d + ';s:' + stroke + ';f:' + fill;
  let list = paths.get(key);
  if (list == null) {
    list = [];
    paths.set(key, list);
  }
  list.push(node);
};

/**
 * @param {XastElement} node
 * @param {import('../lib/types.js').XastParent} parentNode
 * @returns {boolean}
 */
const isSvgDefsChild = (node, parentNode) =>
  node.name === 'defs' &&
  parentNode.type === 'element' &&
  parentNode.name === 'svg';

/**
 * @param {XastElement} node
 * @param {Set<string>} hrefs
 */
const collectUseHrefs = (node, hrefs) => {
  for (const name of ['href', 'xlink:href']) {
    const href = node.attributes[name];

    if (href != null && href.startsWith('#') && href.length > 1) {
      hrefs.add(href.slice(1));
    }
  }
};

/**
 * @param {XastElement} first
 * @returns {XastElement}
 */
const createReusablePath = (first) => {
  /** @type {XastElement} */
  const reusablePath = {
    type: 'element',
    name: 'path',
    attributes: {},
    children: [],
  };

  for (const attr of ['fill', 'stroke', 'd']) {
    if (first.attributes[attr] != null) {
      reusablePath.attributes[attr] = first.attributes[attr];
    }
  }
  return reusablePath;
};

/**
 * Assigns an id to the reusable path and returns the next generated index.
 *
 * @param {XastElement} first
 * @param {XastElement} reusablePath
 * @param {Set<string>} hrefs
 * @param {ReturnType<typeof collectStylesheet>} stylesheet
 * @param {number} index
 * @returns {number}
 */
const assignReusableId = (first, reusablePath, hrefs, stylesheet, index) => {
  const originalId = first.attributes.id;
  if (
    originalId == null ||
    hrefs.has(originalId) ||
    stylesheet.rules.some((rule) => rule.selector === `#${originalId}`)
  ) {
    reusablePath.attributes.id = 'reuse-' + index;
    return index + 1;
  }
  reusablePath.attributes.id = originalId;
  delete first.attributes.id;
  return index;
};

/**
 * Points every href referencing oldId to the new id.
 *
 * @param {XastElement} svg
 * @param {string} oldId
 * @param {string} newId
 */
const redirectHrefs = (svg, oldId, newId) => {
  const selector = `[xlink\\:href=#${oldId}], [href=#${oldId}]`;
  for (const child of querySelectorAll(svg, selector)) {
    if (child.type !== 'element') {
      continue;
    }
    for (const name of ['href', 'xlink:href']) {
      if (child.attributes[name] != null) {
        child.attributes[name] = '#' + newId;
      }
    }
  }
};

/**
 * Removes a now-redundant path from defs. Returns true when it was removed.
 *
 * @param {XastElement} pathNode
 * @param {XastElement} defsTag
 * @param {XastElement} reusablePath
 * @param {XastElement} svg
 * @returns {boolean}
 */
const removeRedundantDefsPath = (pathNode, defsTag, reusablePath, svg) => {
  if (!defsTag.children.includes(pathNode) || pathNode.children.length !== 0) {
    return false;
  }
  const attrCount = Object.keys(pathNode.attributes).length;
  if (attrCount === 0) {
    detachNodeFromParent(pathNode, defsTag);
    return true;
  }
  if (attrCount === 1 && pathNode.attributes.id != null) {
    detachNodeFromParent(pathNode, defsTag);
    redirectHrefs(svg, pathNode.attributes.id, reusablePath.attributes.id);
    return true;
  }
  return false;
};

/**
 * @param {XastElement} pathNode
 * @param {XastElement} defsTag
 * @param {XastElement} reusablePath
 * @param {XastElement} svg
 */
const convertPathNode = (pathNode, defsTag, reusablePath, svg) => {
  delete pathNode.attributes.d;
  delete pathNode.attributes.stroke;
  delete pathNode.attributes.fill;

  if (removeRedundantDefsPath(pathNode, defsTag, reusablePath, svg)) {
    return;
  }

  pathNode.name = 'use';
  pathNode.attributes['xlink:href'] = '#' + reusablePath.attributes.id;
};

/**
 * @returns {XastElement}
 */
const createDefs = () => ({
  type: 'element',
  name: 'defs',
  attributes: {},
  children: [],
});

/**
 * Finds <path> elements with the same d, fill, and stroke, and converts them to
 * <use> elements referencing a single <path> def.
 *
 * @author Jacob Howcroft
 *
 * @type {import('../lib/types.js').Plugin}
 * @since 1.2.0
 */
export const fn = (root) => {
  const stylesheet = collectStylesheet(root);

  /** @type {Map<string, import('../lib/types.js').XastElement[]>} */
  const paths = new Map();

  /**
   * Reference to the first defs element that is a direct child of the svg
   * element if one exists.
   *
   * @type {import('../lib/types.js').XastElement}
   * @see https://developer.mozilla.org/en-US/docs/Web/SVG/Element/defs
   */
  let svgDefs;

  /**
   * Set of hrefs that reference the id of another node.
   *
   * @type {Set<string>}
   */
  const hrefs = new Set();

  /**
   * @param {XastElement} svg
   */
  const reusePaths = (svg) => {
    const defsTag = svgDefs == null ? createDefs() : svgDefs;

    let index = 0;
    for (const list of paths.values()) {
      if (list.length <= 1) {
        continue;
      }
      const reusablePath = createReusablePath(list[0]);
      index = assignReusableId(list[0], reusablePath, hrefs, stylesheet, index);
      defsTag.children.push(reusablePath);
      // convert paths to <use>
      for (const pathNode of list) {
        convertPathNode(pathNode, defsTag, reusablePath, svg);
      }
    }
    if (defsTag.children.length === 0) {
      return;
    }
    if (svg.attributes['xmlns:xlink'] == null) {
      svg.attributes['xmlns:xlink'] = 'http://www.w3.org/1999/xlink';
    }

    if (svgDefs == null) {
      svg.children.unshift(defsTag);
    }
  };

  return {
    element: {
      enter: (node, parentNode) => {
        if (node.name === 'path' && node.attributes.d != null) {
          registerPath(paths, node);
        }

        if (svgDefs == null && isSvgDefsChild(node, parentNode)) {
          svgDefs = node;
        }

        if (node.name === 'use') {
          collectUseHrefs(node, hrefs);
        }
      },

      exit: (node, parentNode) => {
        if (node.name === 'svg' && parentNode.type === 'root') {
          reusePaths(node);
        }
      },
    },
  };
};
