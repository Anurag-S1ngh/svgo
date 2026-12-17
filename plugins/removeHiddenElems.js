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
        if (
          opacity0 &&
          computedStyle.opacity &&
          computedStyle.opacity.type === 'static' &&
          computedStyle.opacity.value === '0'
        ) {
          if (node.name === 'path') {
            nonRenderedNodes.set(node, parentNode);
            return visitSkip;
          }
          removeElement(node, parentNode);
        }
      },
    },
  });

  /**
   * @param {import('../lib/types.js').XastElement} node
   * @param {import('../lib/types.js').XastParent} parentNode
   */
  function collectUseReferences(node, parentNode) {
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
   * A value of zero disables rendering of the element, e.g. <circle r="0">.
   * Rules with `childless` only apply to elements without children.
   *
   * @type {Array<{ enabled: boolean, name: string, attr: string, childless: boolean }>}
   */
  const zeroAttrRules = [
    { enabled: circleR0, name: 'circle', attr: 'r', childless: true },
    { enabled: ellipseRX0, name: 'ellipse', attr: 'rx', childless: true },
    { enabled: ellipseRY0, name: 'ellipse', attr: 'ry', childless: true },
    { enabled: rectWidth0, name: 'rect', attr: 'width', childless: true },
    {
      enabled: rectHeight0 && rectWidth0,
      name: 'rect',
      attr: 'height',
      childless: true,
    },
    {
      enabled: patternWidth0,
      name: 'pattern',
      attr: 'width',
      childless: false,
    },
    {
      enabled: patternHeight0,
      name: 'pattern',
      attr: 'height',
      childless: false,
    },
    { enabled: imageWidth0, name: 'image', attr: 'width', childless: false },
    { enabled: imageHeight0, name: 'image', attr: 'height', childless: false },
  ];

  /**
   * @param {import('../lib/types.js').XastElement} node
   * @returns {boolean}
   */
  function isRemovedByAttributes(node) {
    const isZeroSized = zeroAttrRules.some(
      (rule) =>
        rule.enabled &&
        node.name === rule.name &&
        (!rule.childless || node.children.length === 0) &&
        node.attributes[rule.attr] === '0',
    );
    if (isZeroSized) {
      return true;
    }
    // polyline and polygon with empty points
    const hasEmptyPointsRule =
      (polylineEmptyPoints && node.name === 'polyline') ||
      (polygonEmptyPoints && node.name === 'polygon');
    return hasEmptyPointsRule && node.attributes.points == null;
  }

  /**
   * https://www.w3schools.com/cssref/pr_class_visibility.asp
   *
   * @param {import('../lib/types.js').XastElement} node
   * @param {ReturnType<typeof computeStyle>} computedStyle
   * @returns {boolean}
   */
  function isRemovedByVisibility(node, computedStyle) {
    return Boolean(
      isHidden &&
      computedStyle.visibility &&
      computedStyle.visibility.type === 'static' &&
      computedStyle.visibility.value === 'hidden' &&
      // keep if any descendant enables visibility
      querySelector(node, '[visibility=visible]') == null,
    );
  }

  /**
   * https://www.w3.org/TR/SVG11/painting.html#DisplayProperty
   *
   * @param {import('../lib/types.js').XastElement} node
   * @param {ReturnType<typeof computeStyle>} computedStyle
   * @returns {boolean}
   */
  function isRemovedByDisplay(node, computedStyle) {
    return Boolean(
      displayNone &&
      computedStyle.display &&
      computedStyle.display.type === 'static' &&
      computedStyle.display.value === 'none' &&
      // markers with display: none still rendered
      node.name !== 'marker',
    );
  }

  /**
   * https://www.w3.org/TR/SVG11/paths.html#DAttribute
   *
   * @param {import('../lib/types.js').XastElement} node
   * @param {ReturnType<typeof computeStyle>} computedStyle
   * @returns {boolean}
   */
  function isRemovedByEmptyPath(node, computedStyle) {
    if (!pathEmptyD || node.name !== 'path') {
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
   */
  function collectAttributeReferences(node) {
    for (const [name, value] of Object.entries(node.attributes)) {
      const ids = findReferences(name, value);

      for (const id of ids) {
        allReferences.add(id);
      }
    }
  }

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
          collectUseReferences(node, parentNode);
        }

        if (isRemovedByAttributes(node)) {
          removeElement(node, parentNode);
          return;
        }

        const computedStyle = computeStyle(stylesheet, node);
        if (
          isRemovedByVisibility(node, computedStyle) ||
          isRemovedByDisplay(node, computedStyle) ||
          isRemovedByEmptyPath(node, computedStyle)
        ) {
          removeElement(node, parentNode);
          return;
        }

        collectAttributeReferences(node);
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
