import { elemsGroups } from './_collections.js';
import { detachNodeFromParent, querySelector } from '../lib/xast.js';
import { visit, visitSkip } from '../lib/util/visit.js';
import { collectStylesheet, computeStyle } from '../lib/style.js';
import { parsePathData } from '../lib/path.js';
import { findReferences, hasScripts } from '../lib/svgo/tools.js';

/**
 * @typedef RemoveHiddenElemsParams
 * @property {boolean=} isHidden
 * @property {boolean=} displayNone
 * @property {boolean=} opacity0
 * @property {boolean=} circleR0
 * @property {boolean=} ellipseRX0
 * @property {boolean=} ellipseRY0
 * @property {boolean=} rectWidth0
 * @property {boolean=} rectHeight0
 * @property {boolean=} patternWidth0
 * @property {boolean=} patternHeight0
 * @property {boolean=} imageWidth0
 * @property {boolean=} imageHeight0
 * @property {boolean=} pathEmptyD
 * @property {boolean=} polylineEmptyPoints
 * @property {boolean=} polygonEmptyPoints
 */

const nonRendering = elemsGroups.nonRendering;

export const name = 'removeHiddenElems';
export const description =
  'removes hidden elements (zero sized, with absent attributes)';

/**
 * Remove hidden elements with disabled rendering:
 * - display="none"
 * - opacity="0"
 * - circle with zero radius
 * - ellipse with zero x-axis or y-axis radius
 * - rectangle with zero width or height
 * - pattern with zero width or height
 * - image with zero width or height
 * - path with empty data
 * - polyline with empty points
 * - polygon with empty points
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin<RemoveHiddenElemsParams>}
 * @since 0.0.1
 */
export const fn = (root, params) => {
  const options = resolveParams(params);
  const stylesheet = collectStylesheet(root);

  /**
   * Skip non-rendered nodes initially, and only detach if they have no ID, or
   * their ID is not referenced by another node.
   *
   * @type {Map<import('../lib/types.js').XastElement, import('../lib/types.js').XastParent>}
   */
  const nonRenderedNodes = new Map();

  /**
   * IDs for removed hidden definitions.
   *
   * @type {Set<string>}
   */
  const removedDefIds = new Set();

  /** @type {Map<import('../lib/types.js').XastElement, import('../lib/types.js').XastParent>} */
  const allDefs = new Map();

  /** @type {Set<string>} */
  const allReferences = new Set();

  /** @type {Map<string, Array<{ node: import('../lib/types.js').XastElement, parentNode: import('../lib/types.js').XastParent }>>} */
  const referencesById = new Map();

  /**
   * If styles are present, we can't be sure if a definition is unused or not
   */
  let deoptimized = false;

  /**
   * @param {import('../lib/types.js').XastChild} node
   * @param {import('../lib/types.js').XastParent} parentNode
   */
  function removeElement(node, parentNode) {
    if (
      node.type === 'element' &&
      node.attributes.id != null &&
      parentNode.type === 'element' &&
      parentNode.name === 'defs'
    ) {
      removedDefIds.add(node.attributes.id);
    }

    detachNodeFromParent(node, parentNode);
  }

  visit(root, {
    element: {
      enter: (node, parentNode) => {
        // transparent non-rendering elements still apply where referenced
        if (nonRendering.has(node.name)) {
          nonRenderedNodes.set(node, parentNode);
          return visitSkip;
        }
        const computedStyle = computeStyle(stylesheet, node);
        if (!isZeroOpacity(computedStyle, options)) {
          return;
        }
        if (node.name === 'path') {
          nonRenderedNodes.set(node, parentNode);
          return visitSkip;
        }
        removeElement(node, parentNode);
      },
    },
  });

  return {
    element: {
      enter: (node, parentNode) => {
        if (
          (node.name === 'style' && node.children.length !== 0) ||
          hasScripts(node)
        ) {
          deoptimized = true;
          return;
        }

        if (node.name === 'defs') {
          allDefs.set(node, parentNode);
        }

        if (node.name === 'use') {
          collectUseReferences(node, parentNode, referencesById);
        }

        if (isRemovedByAttributes(node, options)) {
          removeElement(node, parentNode);
          return;
        }

        const computedStyle = computeStyle(stylesheet, node);
        if (
          isRemovedByVisibility(node, computedStyle, options) ||
          isRemovedByDisplay(node, computedStyle, options) ||
          isRemovedByEmptyPath(node, computedStyle, options)
        ) {
          removeElement(node, parentNode);
          return;
        }

        collectAttributeReferences(node, allReferences);
      },
    },
    root: {
      exit: () => {
        detachUseOfRemovedDefs(removedDefIds, referencesById);

        if (!deoptimized) {
          detachUnreferencedNodes(nonRenderedNodes, allReferences);
        }

        detachEmptyDefs(allDefs);
      },
    },
  };
};

/**
 * @param {RemoveHiddenElemsParams} params
 * @returns {Required<RemoveHiddenElemsParams>}
 */
function resolveParams(params) {
  const {
    isHidden = true,
    displayNone = true,
    opacity0 = true,
    circleR0 = true,
    ellipseRX0 = true,
    ellipseRY0 = true,
    rectWidth0 = true,
    rectHeight0 = true,
    patternWidth0 = true,
    patternHeight0 = true,
    imageWidth0 = true,
    imageHeight0 = true,
    pathEmptyD = true,
    polylineEmptyPoints = true,
    polygonEmptyPoints = true,
  } = params;
  return {
    isHidden,
    displayNone,
    opacity0,
    circleR0,
    ellipseRX0,
    ellipseRY0,
    rectWidth0,
    rectHeight0,
    patternWidth0,
    patternHeight0,
    imageWidth0,
    imageHeight0,
    pathEmptyD,
    polylineEmptyPoints,
    polygonEmptyPoints,
  };
}

/**
 * Nodes can't be removed if they or any of their children have an id attribute that is referenced.
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {Set<string>} allReferences
 * @returns {boolean}
 */
function canRemoveNonRenderingNode(node, allReferences) {
  if (allReferences.has(node.attributes.id)) {
    return false;
  }
  for (const child of node.children) {
    if (
      child.type === 'element' &&
      !canRemoveNonRenderingNode(child, allReferences)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * opacity="0"
 *
 * https://www.w3.org/TR/SVG11/masking.html#ObjectAndGroupOpacityProperties
 *
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isZeroOpacity(computedStyle, options) {
  return Boolean(
    options.opacity0 &&
    computedStyle.opacity &&
    computedStyle.opacity.type === 'static' &&
    computedStyle.opacity.value === '0',
  );
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {import('../lib/types.js').XastParent} parentNode
 * @param {Map<string, Array<{ node: import('../lib/types.js').XastElement, parentNode: import('../lib/types.js').XastParent }>>} referencesById
 */
function collectUseReferences(node, parentNode, referencesById) {
  for (const attr of Object.keys(node.attributes)) {
    if (attr !== 'href' && !attr.endsWith(':href')) {
      continue;
    }
    const value = node.attributes[attr];
    const id = value.slice(1);

    let refs = referencesById.get(id);
    if (!refs) {
      refs = [];
      referencesById.set(id, refs);
    }
    refs.push({ node, parentNode });
  }
}

/**
 * Element with the given name, no children and the attribute set to "0".
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {string} elementName
 * @param {string} attr
 * @returns {boolean}
 */
function isChildlessZero(node, elementName, attr) {
  return (
    node.name === elementName &&
    node.children.length === 0 &&
    node.attributes[attr] === '0'
  );
}

/**
 * Element with the given name and the attribute set to "0".
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {string} elementName
 * @param {string} attr
 * @returns {boolean}
 */
function isZero(node, elementName, attr) {
  return node.name === elementName && node.attributes[attr] === '0';
}

/**
 * Element with the given name and no points attribute.
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {string} elementName
 * @returns {boolean}
 */
function hasNoPoints(node, elementName) {
  return node.name === elementName && node.attributes.points == null;
}

/**
 * Zero sized shapes. A value of zero disables rendering of the element.
 *
 * https://www.w3.org/TR/SVG11/shapes.html#CircleElementRAttribute
 * https://www.w3.org/TR/SVG11/shapes.html#EllipseElementRXAttribute
 * https://www.w3.org/TR/SVG11/shapes.html#EllipseElementRYAttribute
 * https://www.w3.org/TR/SVG11/shapes.html#RectElementWidthAttribute
 * https://www.w3.org/TR/SVG11/shapes.html#RectElementHeightAttribute
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isZeroSizedShape(node, options) {
  return (
    (options.circleR0 && isChildlessZero(node, 'circle', 'r')) ||
    (options.ellipseRX0 && isChildlessZero(node, 'ellipse', 'rx')) ||
    (options.ellipseRY0 && isChildlessZero(node, 'ellipse', 'ry')) ||
    (options.rectWidth0 && isChildlessZero(node, 'rect', 'width')) ||
    (options.rectHeight0 &&
      options.rectWidth0 &&
      isChildlessZero(node, 'rect', 'height'))
  );
}

/**
 * Zero sized patterns and images.
 *
 * https://www.w3.org/TR/SVG11/pservers.html#PatternElementWidthAttribute
 * https://www.w3.org/TR/SVG11/pservers.html#PatternElementHeightAttribute
 * https://www.w3.org/TR/SVG11/struct.html#ImageElementWidthAttribute
 * https://www.w3.org/TR/SVG11/struct.html#ImageElementHeightAttribute
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isZeroSizedPaintOrImage(node, options) {
  return (
    (options.patternWidth0 && isZero(node, 'pattern', 'width')) ||
    (options.patternHeight0 && isZero(node, 'pattern', 'height')) ||
    (options.imageWidth0 && isZero(node, 'image', 'width')) ||
    (options.imageHeight0 && isZero(node, 'image', 'height'))
  );
}

/**
 * Polyline and polygon with empty points.
 *
 * https://www.w3.org/TR/SVG11/shapes.html#PolylineElementPointsAttribute
 * https://www.w3.org/TR/SVG11/shapes.html#PolygonElementPointsAttribute
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function hasEmptyPoints(node, options) {
  return (
    (options.polylineEmptyPoints && hasNoPoints(node, 'polyline')) ||
    (options.polygonEmptyPoints && hasNoPoints(node, 'polygon'))
  );
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isRemovedByAttributes(node, options) {
  return (
    isZeroSizedShape(node, options) ||
    isZeroSizedPaintOrImage(node, options) ||
    hasEmptyPoints(node, options)
  );
}

/**
 * Removes hidden elements
 * https://www.w3schools.com/cssref/pr_class_visibility.asp
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isRemovedByVisibility(node, computedStyle, options) {
  return Boolean(
    options.isHidden &&
    computedStyle.visibility &&
    computedStyle.visibility.type === 'static' &&
    computedStyle.visibility.value === 'hidden' &&
    // keep if any descendant enables visibility
    querySelector(node, '[visibility=visible]') == null,
  );
}

/**
 * display="none"
 *
 * https://www.w3.org/TR/SVG11/painting.html#DisplayProperty
 * "A value of display: none indicates that the given element
 * and its children shall not be rendered directly"
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isRemovedByDisplay(node, computedStyle, options) {
  return Boolean(
    options.displayNone &&
    computedStyle.display &&
    computedStyle.display.type === 'static' &&
    computedStyle.display.value === 'none' &&
    // markers with display: none still rendered
    node.name !== 'marker',
  );
}

/**
 * Path with empty data
 *
 * https://www.w3.org/TR/SVG11/paths.html#DAttribute
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @param {Required<RemoveHiddenElemsParams>} options
 * @returns {boolean}
 */
function isRemovedByEmptyPath(node, computedStyle, options) {
  if (!options.pathEmptyD || node.name !== 'path') {
    return false;
  }
  if (node.attributes.d == null) {
    return true;
  }
  const pathData = parsePathData(node.attributes.d);
  if (pathData.length === 0) {
    return true;
  }
  // keep single point paths for markers
  return (
    pathData.length === 1 &&
    computedStyle['marker-start'] == null &&
    computedStyle['marker-end'] == null
  );
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {Set<string>} allReferences
 */
function collectAttributeReferences(node, allReferences) {
  for (const [name, value] of Object.entries(node.attributes)) {
    const ids = findReferences(name, value);

    for (const id of ids) {
      allReferences.add(id);
    }
  }
}

/**
 * @param {Set<string>} removedDefIds
 * @param {Map<string, Array<{ node: import('../lib/types.js').XastElement, parentNode: import('../lib/types.js').XastParent }>>} referencesById
 */
function detachUseOfRemovedDefs(removedDefIds, referencesById) {
  for (const id of removedDefIds) {
    const refs = referencesById.get(id);
    if (!refs) {
      continue;
    }
    for (const { node, parentNode } of refs) {
      detachNodeFromParent(node, parentNode);
    }
  }
}

/**
 * @param {Map<import('../lib/types.js').XastElement, import('../lib/types.js').XastParent>} nonRenderedNodes
 * @param {Set<string>} allReferences
 */
function detachUnreferencedNodes(nonRenderedNodes, allReferences) {
  for (const [
    nonRenderedNode,
    nonRenderedParent,
  ] of nonRenderedNodes.entries()) {
    if (canRemoveNonRenderingNode(nonRenderedNode, allReferences)) {
      detachNodeFromParent(nonRenderedNode, nonRenderedParent);
    }
  }
}

/**
 * @param {Map<import('../lib/types.js').XastElement, import('../lib/types.js').XastParent>} allDefs
 */
function detachEmptyDefs(allDefs) {
  for (const [node, parentNode] of allDefs.entries()) {
    if (node.children.length === 0) {
      detachNodeFromParent(node, parentNode);
    }
  }
}
