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
 * @param {import('../lib/types.js').XastChild} node
 * @returns {boolean}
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
 * @param {import('../lib/types.js').XastElement} prevChild
 * @param {import('../lib/types.js').XastElement} child
 * @returns {boolean}
 */
function haveSameAttributes(prevChild, child) {
  const childAttrs = Object.keys(child.attributes);
  if (childAttrs.length !== Object.keys(prevChild.attributes).length) {
    return false;
  }

  return !childAttrs.some((attr) => {
    return (
      attr !== 'd' && prevChild.attributes[attr] !== child.attributes[attr]
    );
  });
}

/**
 * @param {ReadonlyArray<import("../lib/types.js").PathDataItem>} prevPathData
 * @param {ReadonlyArray<import("../lib/types.js").PathDataItem>} currentPathData
 * @returns {boolean}
 */
function endsWithMoveBeforeAbsoluteMove(prevPathData, currentPathData) {
  const last = prevPathData[prevPathData.length - 1];
  return (
    (last?.command === 'M' || last?.command === 'm') &&
    currentPathData[0]?.command === 'M'
  );
}

/**
 * @typedef MergeState
 * @property {import('../lib/types.js').XastChild} prevChild
 * @property {import("../lib/types.js").PathDataItem[] | null} prevPathData
 */

/**
 * Writes the accumulated path data back to the previous path element.
 *
 * @param {MergeState} state
 * @param {{ floatPrecision: number, noSpaceAfterFlags: boolean }} options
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
 * @param {import("../lib/types.js").PathDataItem[]} prevPathData
 * @param {ReadonlyArray<import("../lib/types.js").PathDataItem>} currentPathData
 */
function appendPathData(prevPathData, currentPathData) {
  // a moveto followed by an absolute moveto draws nothing
  if (endsWithMoveBeforeAbsoluteMove(prevPathData, currentPathData)) {
    prevPathData.pop();
  }
  prevPathData.push(...currentPathData);
}

/**
 * @param {import('../lib/types.js').XastElement} prevChild
 * @param {import('../lib/types.js').XastChild} child
 * @param {ReturnType<typeof collectStylesheet>} stylesheet
 * @returns {boolean}
 */
function canMergeInto(prevChild, child, stylesheet) {
  return (
    child.type === 'element' &&
    isPlainPath(child) &&
    !hasBlockingStyle(computeStyle(stylesheet, child)) &&
    haveSameAttributes(prevChild, child)
  );
}

/**
 * @param {import('../lib/types.js').XastParent} node
 * @param {ReturnType<typeof collectStylesheet>} stylesheet
 * @param {{ force: boolean, floatPrecision: number, noSpaceAfterFlags: boolean }} options
 */
function mergeChildPaths(node, stylesheet, options) {
  /** @type {Set<import('../lib/types.js').XastChild>} */
  const elementsToRemove = new Set();
  /** @type {MergeState} */
  const state = { prevChild: node.children[0], prevPathData: null };

  for (let i = 1; i < node.children.length; i++) {
    const child = node.children[i];
    const prevChild = state.prevChild;

    if (
      prevChild.type !== 'element' ||
      !isPlainPath(prevChild) ||
      !canMergeInto(prevChild, child, stylesheet)
    ) {
      flushPreviousPath(state, options);
      state.prevChild = child;
      continue;
    }

    const hasPrevPath = state.prevPathData != null;
    const currentPathData = path2js(
      /** @type {import('../lib/types.js').XastElement} */ (child),
    );
    const prevPathData = state.prevPathData ?? path2js(prevChild);
    state.prevPathData = prevPathData;

    if (options.force || !intersects(prevPathData, currentPathData)) {
      appendPathData(prevPathData, currentPathData);
      elementsToRemove.add(child);
      continue;
    }

    if (hasPrevPath) {
      flushPreviousPath(state, options);
    }

    state.prevChild = child;
    state.prevPathData = null;
  }

  flushPreviousPath(state, options);

  node.children = node.children.filter((child) => !elementsToRemove.has(child));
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

        mergeChildPaths(node, stylesheet, {
          force,
          floatPrecision,
          noSpaceAfterFlags,
        });
      },
    },
  };
};
