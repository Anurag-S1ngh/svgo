export const name = 'removeUnusedNS';
export const description = 'removes unused namespaces declaration';

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {Set<string>} unusedNamespaces
 */
const collectNamespaces = (node, unusedNamespaces) => {
  for (const name of Object.keys(node.attributes)) {
    if (name.startsWith('xmlns:')) {
      const local = name.slice('xmlns:'.length);
      unusedNamespaces.add(local);
    }
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {Set<string>} unusedNamespaces
 */
const preserveUsedNamespaces = (node, unusedNamespaces) => {
  // preserve namespace used in nested elements names
  if (node.name.includes(':')) {
    const [ns] = node.name.split(':');
    unusedNamespaces.delete(ns);
  }
  // preserve namespace used in nested elements attributes
  for (const name of Object.keys(node.attributes)) {
    if (name.includes(':')) {
      const [ns] = name.split(':');
      unusedNamespaces.delete(ns);
    }
  }
};

/**
 * Remove unused namespaces declaration from svg element
 * which are not used in elements or attributes
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin}
 * @since 0.0.8
 */
export const fn = () => {
  /** @type {Set<string>} */
  const unusedNamespaces = new Set();
  return {
    element: {
      enter: (node, parentNode) => {
        // collect all namespaces from svg element
        // (such as xmlns:xlink="http://www.w3.org/1999/xlink")
        if (node.name === 'svg' && parentNode.type === 'root') {
          collectNamespaces(node, unusedNamespaces);
        }
        if (unusedNamespaces.size !== 0) {
          preserveUsedNamespaces(node, unusedNamespaces);
        }
      },
      exit: (node, parentNode) => {
        // remove unused namespace attributes from svg element
        if (node.name === 'svg' && parentNode.type === 'root') {
          for (const name of unusedNamespaces) {
            delete node.attributes[`xmlns:${name}`];
          }
        }
      },
    },
  };
};
