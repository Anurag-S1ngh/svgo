import { editorNamespaces } from './_collections.js';
import { detachNodeFromParent } from '../lib/xast.js';

/**
 * @typedef RemoveEditorsNSDataParams
 * @property {string[]=} additionalNamespaces
 */

export const name = 'removeEditorsNSData';
export const description =
  'removes editors namespaces, elements and attributes';

/**
 * @param {string} qualifiedName
 * @param {string[]} prefixes
 * @returns {boolean}
 */
const hasEditorPrefix = (qualifiedName, prefixes) => {
  if (!qualifiedName.includes(':')) {
    return false;
  }
  const [prefix] = qualifiedName.split(':');
  return prefixes.includes(prefix);
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {string[]} namespaces
 * @param {string[]} prefixes
 */
const collectPrefixes = (node, namespaces, prefixes) => {
  for (const [name, value] of Object.entries(node.attributes)) {
    if (name.startsWith('xmlns:') && namespaces.includes(value)) {
      prefixes.push(name.slice('xmlns:'.length));
      // <svg xmlns:sodipodi="">
      delete node.attributes[name];
    }
  }
};

/**
 * remove editor attributes, for example
 * <* sodipodi:*="">
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {string[]} prefixes
 */
const removeEditorAttributes = (node, prefixes) => {
  for (const name of Object.keys(node.attributes)) {
    if (hasEditorPrefix(name, prefixes)) {
      delete node.attributes[name];
    }
  }
};

/**
 * Remove editors namespaces, elements and attributes.
 *
 * @example
 * <svg xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
 * <sodipodi:namedview/>
 * <path sodipodi:nodetypes="cccc"/>
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin<RemoveEditorsNSDataParams>}
 * @since 0.0.1
 */
export const fn = (_root, params) => {
  let namespaces = [...editorNamespaces];
  if (Array.isArray(params.additionalNamespaces)) {
    namespaces = [...editorNamespaces, ...params.additionalNamespaces];
  }
  /** @type {string[]} */
  const prefixes = [];
  return {
    element: {
      enter: (node, parentNode) => {
        // collect namespace prefixes from svg element
        if (node.name === 'svg') {
          collectPrefixes(node, namespaces, prefixes);
        }
        removeEditorAttributes(node, prefixes);
        // remove editor elements, for example
        // <sodipodi:*>
        if (hasEditorPrefix(node.name, prefixes)) {
          detachNodeFromParent(node, parentNode);
        }
      },
    },
  };
};
