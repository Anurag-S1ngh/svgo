import { collectStylesheet } from '../lib/style.js';
import { detachNodeFromParent, querySelectorAll } from '../lib/xast.js';

export const name = 'reusePaths';
export const description =
  'Finds <path> elements with the same d, fill, and ' +
  'stroke, and converts them to <use> elements ' +
  'referencing a single <path> def.';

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

  return {
    element: {
      enter: (node, parentNode) => {
        if (node.name === 'path' && node.attributes.d != null) {
          registerPath(paths, node);
        }

        if (svgDefs == null && isSvgChildDefs(node, parentNode)) {
          svgDefs = node;
        }

        if (node.name === 'use') {
          collectUseHrefs(node, hrefs);
        }
      },

      exit: (node, parentNode) => {
        if (node.name !== 'svg' || parentNode.type !== 'root') {
          return;
        }
        const defsTag = svgDefs == null ? createDefsTag() : svgDefs;

        let index = 0;
        for (const list of paths.values()) {
          if (list.length > 1) {
            index = convertDuplicateList(
              list,
              node,
              defsTag,
              index,
              hrefs,
              stylesheet,
            );
          }
        }
        if (defsTag.children.length !== 0) {
          if (node.attributes['xmlns:xlink'] == null) {
            node.attributes['xmlns:xlink'] = 'http://www.w3.org/1999/xlink';
          }

          if (svgDefs == null) {
            node.children.unshift(defsTag);
          }
        }
      },
    },
  };
};

/**
 * @param {Map<string, import('../lib/types.js').XastElement[]>} paths
 * @param {import('../lib/types.js').XastElement} node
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
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastParent} parentNode
 * @returns {boolean}
 */
const isSvgChildDefs = (node, parentNode) =>
  node.name === 'defs' &&
  parentNode.type === 'element' &&
  parentNode.name === 'svg';

/**
 * @param {import('../lib/types.js').XastElement} node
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
 * @returns {import('../lib/types.js').XastElement}
 */
const createDefsTag = () => ({
  type: 'element',
  name: 'defs',
  attributes: {},
  children: [],
});

/**
 * @param {import('../lib/types.js').XastElement} first
 * @returns {import('../lib/types.js').XastElement}
 */
const createReusablePath = (first) => {
  /** @type {import('../lib/types.js').XastElement} */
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
 * Assigns an id to the reusable path, returning the next generated index.
 *
 * @param {import('../lib/types.js').XastElement} reusablePath
 * @param {import('../lib/types.js').XastElement} first
 * @param {number} index
 * @param {Set<string>} hrefs
 * @param {ReturnType<typeof collectStylesheet>} stylesheet
 * @returns {number}
 */
const assignReusableId = (reusablePath, first, index, hrefs, stylesheet) => {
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
 * @param {import('../lib/types.js').XastElement} svgNode
 * @param {string} oldId
 * @param {string} newId
 */
const redirectHrefs = (svgNode, oldId, newId) => {
  const selector = `[xlink\\:href=#${oldId}], [href=#${oldId}]`;
  for (const child of querySelectorAll(svgNode, selector)) {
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
 * Converts a duplicate path to a <use>, or removes it when it is an empty
 * leftover inside defs.
 *
 * @param {import('../lib/types.js').XastElement} pathNode
 * @param {import('../lib/types.js').XastElement} svgNode
 * @param {import('../lib/types.js').XastElement} defsTag
 * @param {import('../lib/types.js').XastElement} reusablePath
 */
const convertPathNode = (pathNode, svgNode, defsTag, reusablePath) => {
  delete pathNode.attributes.d;
  delete pathNode.attributes.stroke;
  delete pathNode.attributes.fill;

  if (defsTag.children.includes(pathNode) && pathNode.children.length === 0) {
    const attrCount = Object.keys(pathNode.attributes).length;
    if (attrCount === 0) {
      detachNodeFromParent(pathNode, defsTag);
      return;
    }

    if (attrCount === 1 && pathNode.attributes.id != null) {
      detachNodeFromParent(pathNode, defsTag);
      redirectHrefs(
        svgNode,
        pathNode.attributes.id,
        reusablePath.attributes.id,
      );
      return;
    }
  }

  pathNode.name = 'use';
  pathNode.attributes['xlink:href'] = '#' + reusablePath.attributes.id;
};

/**
 * Moves a list of identical paths into defs, returning the next generated id
 * index.
 *
 * @param {import('../lib/types.js').XastElement[]} list
 * @param {import('../lib/types.js').XastElement} svgNode
 * @param {import('../lib/types.js').XastElement} defsTag
 * @param {number} index
 * @param {Set<string>} hrefs
 * @param {ReturnType<typeof collectStylesheet>} stylesheet
 * @returns {number}
 */
const convertDuplicateList = (
  list,
  svgNode,
  defsTag,
  index,
  hrefs,
  stylesheet,
) => {
  const reusablePath = createReusablePath(list[0]);
  const nextIndex = assignReusableId(
    reusablePath,
    list[0],
    index,
    hrefs,
    stylesheet,
  );
  defsTag.children.push(reusablePath);
  // convert paths to <use>
  for (const pathNode of list) {
    convertPathNode(pathNode, svgNode, defsTag, reusablePath);
  }
  return nextIndex;
};
