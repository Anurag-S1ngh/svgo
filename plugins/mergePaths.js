import { collectStylesheet, computeStyle } from '../lib/style.js';
import { intersects, js2path, path2js } from './_path.js';
import { includesUrlReference } from '../lib/svgo/tools.js';

/**
 * @typedef MergePathsParams
 * @property {boolean=} force
 * @property {number=} floatPrecision
 * @property {boolean=} noSpaceAfterFlags
 */

export const name = 'mergePaths';
export const description = 'merges multiple paths in one if possible';

/**
 * @param {import('../lib/types.js').ComputedStyles} computedStyle
 * @param {string} attName
 * @returns {boolean}
 */
function elementHasUrl(computedStyle, attName) {
  const style = computedStyle[attName];

  if (style?.type === 'static') {
    return includesUrlReference(style.value);
  }

  return false;
}

/**
 * @typedef MergeState
 * @property {import('../lib/types.js').XastChild} prevChild
 * @property {import('../lib/types.js').PathDataItem[] | null} prevPathData
 * @property {Set<import('../lib/types.js').XastChild>} elementsToRemove
 */

/**
 * @typedef MergeOptions
 * @property {boolean} force
 * @property {number} floatPrecision
 * @property {boolean} noSpaceAfterFlags
 */

/**
 * @param {import('../lib/types.js').XastChild} node
 * @returns {node is import('../lib/types.js').XastElement}
 */
function isPlainPath(node) {
  return (
    node.type === 'element' &&
    node.name === 'path' &&
    node.children.length === 0 &&
    node.attributes.d != null
  );
}

/**
 * @param {import('../lib/types.js').ComputedStyles} computedStyle
 * @returns {boolean}
 */
function hasBlockingStyle(computedStyle) {
  return Boolean(
    computedStyle['marker-start'] ||
    computedStyle['marker-mid'] ||
    computedStyle['marker-end'] ||
    computedStyle['clip-path'] ||
    computedStyle['mask'] ||
    computedStyle['mask-image'] ||
    ['fill', 'filter', 'stroke'].some((attName) =>
      elementHasUrl(computedStyle, attName),
    ),
  );
}

/**
 * @param {import('../lib/types.js').XastElement} prev
 * @param {import('../lib/types.js').XastElement} child
 * @returns {boolean}
 */
function haveSameAttributes(prev, child) {
  const childAttrs = Object.keys(child.attributes);
  if (childAttrs.length !== Object.keys(prev.attributes).length) {
    return false;
  }
  return !childAttrs.some(
    (attr) => attr !== 'd' && prev.attributes[attr] !== child.attributes[attr],
  );
}

/**
 * @param {import('../lib/types.js').XastChild} prev
 * @param {import('../lib/types.js').XastChild} child
 * @param {import('../lib/types.js').Stylesheet} stylesheet
 * @returns {boolean}
 */
function canMergePair(prev, child, stylesheet) {
  if (!isPlainPath(prev) || !isPlainPath(child)) {
    return false;
  }
  if (hasBlockingStyle(computeStyle(stylesheet, child))) {
    return false;
  }
  return haveSameAttributes(prev, child);
}

/**
 * @param {MergeState} state
 * @param {MergeOptions} options
 */
function flushPreviousPath(state, options) {
  const { prevChild, prevPathData } = state;
  if (prevPathData && prevChild.type === 'element') {
    js2path(prevChild, prevPathData, {
      floatPrecision: options.floatPrecision,
      noSpaceAfterFlags: options.noSpaceAfterFlags,
    });
    state.prevPathData = null;
  }
}

/**
 * @param {import('../lib/types.js').PathDataItem[]} prevPathData
 * @param {import('../lib/types.js').PathDataItem[]} currentPathData
 */
function appendPathData(prevPathData, currentPathData) {
  // a moveto followed by an absolute moveto draws nothing
  const last = prevPathData[prevPathData.length - 1];
  if (
    (last?.command === 'M' || last?.command === 'm') &&
    currentPathData[0]?.command === 'M'
  ) {
    prevPathData.pop();
  }
  prevPathData.push(...currentPathData);
}

/**
 * @param {MergeState} state
 * @param {import('../lib/types.js').XastChild} child
 * @param {import('../lib/types.js').Stylesheet} stylesheet
 * @param {MergeOptions} options
 */
function mergeWithPrevious(state, child, stylesheet, options) {
  const prev = state.prevChild;
  if (
    !isPlainPath(prev) ||
    !isPlainPath(child) ||
    !canMergePair(prev, child, stylesheet)
  ) {
    flushPreviousPath(state, options);
    state.prevChild = child;
    return;
  }

  const hasPrevPath = state.prevPathData != null;
  const currentPathData = path2js(child);
  const prevPathData = state.prevPathData ?? path2js(prev);
  state.prevPathData = prevPathData;

  if (options.force || !intersects(prevPathData, currentPathData)) {
    appendPathData(prevPathData, currentPathData);
    state.elementsToRemove.add(child);
    return;
  }

  if (hasPrevPath) {
    flushPreviousPath(state, options);
  }
  state.prevChild = child;
  state.prevPathData = null;
}

/**
 * Merge multiple Paths into one.
 *
 * @author Kir Belevich, Lev Solntsev
 *
 * @type {import('../lib/types.js').Plugin<MergePathsParams>}
 * @since 0.3.0
 */
export const fn = (root, params) => {
  const {
    force = false,
    floatPrecision = 3,
    noSpaceAfterFlags = false, // a20 60 45 0 1 30 20 → a20 60 45 0130 20
  } = params;
  const stylesheet = collectStylesheet(root);

  return {
    element: {
      enter: (node) => {
        if (node.children.length <= 1) {
          return;
        }

        /** @type {MergeState} */
        const state = {
          prevChild: node.children[0],
          prevPathData: null,
          elementsToRemove: new Set(),
        };
        const options = { force, floatPrecision, noSpaceAfterFlags };

        for (let i = 1; i < node.children.length; i++) {
          mergeWithPrevious(state, node.children[i], stylesheet, options);
        }

        flushPreviousPath(state, options);

        node.children = node.children.filter(
          (child) => !state.elementsToRemove.has(child),
        );
      },
    },
  };
};
