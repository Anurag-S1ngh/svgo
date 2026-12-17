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
 * @typedef HiddenRule
 * @property {boolean} enabled
 * @property {string} name element name the rule applies to
 * @property {string} attr attribute that is inspected
 * @property {boolean} childless whether the element must have no children
 * @property {boolean} missing true to match an absent attribute, false to
 * match the value "0"
 */

/**
 * @param {boolean} enabled
 * @param {string} elemName
 * @param {string} attr
 * @param {boolean} childless
 * @param {boolean} missing
 * @returns {HiddenRule}
 */
function makeRule(enabled, elemName, attr, childless, missing) {
  return { enabled, name: elemName, attr, childless, missing };
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {HiddenRule} rule
 * @returns {boolean}
 */
function matchesHiddenRule(node, rule) {
  if (!rule.enabled || node.name !== rule.name) {
    return false;
  }
  if (rule.childless && node.children.length !== 0) {
    return false;
  }
  const value = node.attributes[rule.attr];
  return rule.missing ? value == null : value === '0';
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
function isDeoptimizing(node) {
  return (
    (node.name === 'style' && node.children.length !== 0) || hasScripts(node)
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
 * @param {import('../lib/types.js').XastElement} node
 * @param {Set<string>} allReferences
 */
function collectAttributeReferences(node, allReferences) {
  for (const [attrName, value] of Object.entries(node.attributes)) {
    const ids = findReferences(attrName, value);

    for (const id of ids) {
      allReferences.add(id);
    }
  }
}

/**
 * @param {{ type: string, value?: string } | undefined} prop computed style
 * @param {string} expected
 * @returns {boolean}
 */
function isStaticValue(prop, expected) {
  return Boolean(prop && prop.type === 'static' && prop.value === expected);
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @returns {boolean}
 */
function isHiddenByVisibility(node, computedStyle) {
  return (
    Boolean(computedStyle.visibility) &&
    isStaticValue(computedStyle.visibility, 'hidden') &&
    // keep if any descendant enables visibility
    querySelector(node, '[visibility=visible]') == null
  );
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @returns {boolean}
 */
function isHiddenByDisplay(node, computedStyle) {
  return (
    isStaticValue(computedStyle.display, 'none') &&
    // markers with display: none still rendered
    node.name !== 'marker'
  );
}

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {ReturnType<typeof computeStyle>} computedStyle
 * @returns {boolean}
 */
function isEmptyPath(node, computedStyle) {
  if (node.name !== 'path') {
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
  const stylesheet = collectStylesheet(root);

  /**
   * Elements that are removed when an attribute is zero or absent, in order.
   * Zero-sized shapes: https://www.w3.org/TR/SVG11/shapes.html
   * "A value of zero disables rendering of the element"
   *
   * @type {HiddenRule[]}
   */
  const hiddenRules = [
    makeRule(circleR0, 'circle', 'r', true, false),
    makeRule(ellipseRX0, 'ellipse', 'rx', true, false),
    makeRule(ellipseRY0, 'ellipse', 'ry', true, false),
    makeRule(rectWidth0, 'rect', 'width', true, false),
    makeRule(rectHeight0 && rectWidth0, 'rect', 'height', true, false),
    makeRule(patternWidth0, 'pattern', 'width', false, false),
    makeRule(patternHeight0, 'pattern', 'height', false, false),
    makeRule(imageWidth0, 'image', 'width', false, false),
    makeRule(imageHeight0, 'image', 'height', false, false),
    makeRule(polylineEmptyPoints, 'polyline', 'points', false, true),
    makeRule(polygonEmptyPoints, 'polygon', 'points', false, true),
  ];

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
   * Nodes can't be removed if they or any of their children have an id attribute that is referenced.
   * @param {import('../lib/types.js').XastElement} node
   * @returns boolean
   */
  function canRemoveNonRenderingNode(node) {
    if (allReferences.has(node.attributes.id)) {
      return false;
    }
    for (const child of node.children) {
      if (child.type === 'element' && !canRemoveNonRenderingNode(child)) {
        return false;
      }
    }
    return true;
  }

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
        // opacity="0"
        //
        // https://www.w3.org/TR/SVG11/masking.html#ObjectAndGroupOpacityProperties
        if (opacity0 && isStaticValue(computedStyle.opacity, '0')) {
          if (node.name === 'path') {
            nonRenderedNodes.set(node, parentNode);
            return visitSkip;
          }
          removeElement(node, parentNode);
        }
      },
    },
  });

  return {
    element: {
      enter: (node, parentNode) => {
        if (isDeoptimizing(node)) {
          deoptimized = true;
          return;
        }

        if (node.name === 'defs') {
          allDefs.set(node, parentNode);
        }

        if (node.name === 'use') {
          collectUseReferences(node, parentNode, referencesById);
        }

        if (hiddenRules.some((rule) => matchesHiddenRule(node, rule))) {
          removeElement(node, parentNode);
          return;
        }

        // Removes hidden elements
        // https://www.w3schools.com/cssref/pr_class_visibility.asp
        const computedStyle = computeStyle(stylesheet, node);
        if (
          (isHidden && isHiddenByVisibility(node, computedStyle)) ||
          (displayNone && isHiddenByDisplay(node, computedStyle)) ||
          (pathEmptyD && isEmptyPath(node, computedStyle))
        ) {
          removeElement(node, parentNode);
          return;
        }

        collectAttributeReferences(node, allReferences);
      },
    },
    root: {
      exit: () => {
        for (const id of removedDefIds) {
          const refs = referencesById.get(id);
          if (refs) {
            for (const { node, parentNode } of refs) {
              detachNodeFromParent(node, parentNode);
            }
          }
        }

        if (!deoptimized) {
          for (const [
            nonRenderedNode,
            nonRenderedParent,
          ] of nonRenderedNodes.entries()) {
            if (canRemoveNonRenderingNode(nonRenderedNode)) {
              detachNodeFromParent(nonRenderedNode, nonRenderedParent);
            }
          }
        }

        for (const [node, parentNode] of allDefs.entries()) {
          if (node.children.length === 0) {
            detachNodeFromParent(node, parentNode);
          }
        }
      },
    },
  };
};
