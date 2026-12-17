import * as csstree from 'css-tree';
import { visit } from '../lib/util/visit.js';

export const name = 'cleanupEnableBackground';
export const description =
  'remove or cleanup enable-background attribute when possible';

const regEnableBackground =
  /^new\s0\s0\s([-+]?\d*\.?\d+([eE][-+]?\d+)?)\s([-+]?\d*\.?\d+([eE][-+]?\d+)?)$/;

/**
 * Remove or cleanup enable-background attr which coincides with a width/height
 * box.
 *
 * @see https://www.w3.org/TR/SVG11/filters.html#EnableBackgroundProperty
 * @example
 * <svg width="100" height="50" enable-background="new 0 0 100 50">
 *   ⬇
 * <svg width="100" height="50">
 * @author Kir Belevich
 * @type {import('../lib/types.js').Plugin}
 * @since 0.0.4
 */
export const fn = (root) => {
  let hasFilter = false;

  visit(root, {
    element: {
      enter: (node) => {
        if (node.name === 'filter') {
          hasFilter = true;
        }
      },
    },
  });

  return {
    element: {
      enter: (node) => {
        const { newStyle, enableBackgroundDeclaration } = parseStyle(
          node.attributes.style,
        );

        if (!hasFilter) {
          delete node.attributes['enable-background'];

          if (newStyle?.type === 'DeclarationList') {
            if (enableBackgroundDeclaration) {
              newStyle.children.remove(enableBackgroundDeclaration);
            }
            writeStyle(node, newStyle);
          }

          return;
        }

        if (canCleanupDimensions(node)) {
          cleanupAttribute(node);
          cleanupStyleDeclaration(node, newStyle, enableBackgroundDeclaration);
        }

        if (newStyle?.type === 'DeclarationList') {
          writeStyle(node, newStyle);
        }
      },
    },
  };
};

/**
 * @param {string | undefined} style Value of the style attribute, if any.
 * @returns {{
 *   newStyle: ?csstree.CssNode,
 *   enableBackgroundDeclaration: ?csstree.ListItem<csstree.CssNode>,
 * }} Parsed style and its last enable-background declaration.
 */
const parseStyle = (style) => {
  /** @type {?csstree.ListItem<csstree.CssNode>} */
  let enableBackgroundDeclaration = null;

  if (style == null) {
    return { newStyle: null, enableBackgroundDeclaration };
  }

  const newStyle = csstree.parse(style, { context: 'declarationList' });

  if (newStyle.type !== 'DeclarationList') {
    return { newStyle, enableBackgroundDeclaration };
  }

  /** @type {csstree.ListItem<csstree.CssNode>[]} */
  const enableBackgroundDeclarations = [];

  csstree.walk(newStyle, (node, nodeItem) => {
    if (node.type === 'Declaration' && node.property === 'enable-background') {
      enableBackgroundDeclarations.push(nodeItem);
      enableBackgroundDeclaration = nodeItem;
    }
  });

  for (let i = 0; i < enableBackgroundDeclarations.length - 1; i++) {
    newStyle.children.remove(enableBackgroundDeclarations[i]);
  }

  return { newStyle, enableBackgroundDeclaration };
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {csstree.DeclarationList} newStyle
 * @returns {void}
 */
const writeStyle = (node, newStyle) => {
  if (newStyle.children.isEmpty) {
    delete node.attributes.style;
  } else {
    node.attributes.style = csstree.generate(newStyle);
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {boolean}
 */
const canCleanupDimensions = (node) => {
  const hasDimensions =
    node.attributes.width != null && node.attributes.height != null;
  const isBoxElement =
    node.name === 'svg' || node.name === 'mask' || node.name === 'pattern';

  return isBoxElement && hasDimensions;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @returns {void}
 */
const cleanupAttribute = (node) => {
  const attrCleaned = cleanupValue(
    node.attributes['enable-background'],
    node.name,
    node.attributes.width,
    node.attributes.height,
  );

  if (attrCleaned) {
    node.attributes['enable-background'] = attrCleaned;
  } else {
    delete node.attributes['enable-background'];
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {?csstree.CssNode} newStyle
 * @param {?csstree.ListItem<csstree.CssNode>} enableBackgroundDeclaration
 * @returns {void}
 */
const cleanupStyleDeclaration = (
  node,
  newStyle,
  enableBackgroundDeclaration,
) => {
  if (newStyle?.type !== 'DeclarationList' || !enableBackgroundDeclaration) {
    return;
  }

  const styleValue = csstree.generate(
    // @ts-expect-error
    enableBackgroundDeclaration.data.value,
  );
  const styleCleaned = cleanupValue(
    styleValue,
    node.name,
    node.attributes.width,
    node.attributes.height,
  );

  if (styleCleaned) {
    // @ts-expect-error
    enableBackgroundDeclaration.data.value = {
      type: 'Raw',
      value: styleCleaned,
    };
  } else {
    newStyle.children.remove(enableBackgroundDeclaration);
  }
};

/**
 * @param {string} value Value of an enable-background attribute or style declaration.
 * @param {string} nodeName Name of the node the value was assigned to.
 * @param {string} width Width of the node the value was assigned to.
 * @param {string} height Height of the node the value was assigned to.
 * @returns {string | undefined} Cleaned up value, or undefined if it's redundant.
 */
const cleanupValue = (value, nodeName, width, height) => {
  const match = regEnableBackground.exec(value);

  if (match != null && width === match[1] && height === match[3]) {
    return nodeName === 'svg' ? undefined : 'new';
  }

  return value;
};
