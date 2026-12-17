import * as csstree from 'css-tree';
import { referencesProps } from './_collections.js';

/**
 * @typedef PrefixIdsParams
 * @property {boolean | string | ((node: import('../lib/types.js').XastElement, info: import('../lib/types.js').PluginInfo) => string)=} prefix
 * @property {string=} delim
 * @property {boolean=} prefixIds
 * @property {boolean=} prefixClassNames
 */

export const name = 'prefixIds';
export const description = 'prefix IDs';

/**
 * Extract basename from path.
 *
 * @param {string} path
 * @returns {string}
 */
const getBasename = (path) => {
  // extract everything after latest slash or backslash
  const matched = /[/\\]?([^/\\]+)$/.exec(path);
  if (matched) {
    return matched[1];
  }
  return '';
};

/**
 * Escapes a string for being used as ID.
 *
 * @param {string} str
 * @returns {string}
 */
const escapeIdentifierName = (str) => {
  return str.replace(/[. ]/g, '_');
};

/**
 * @param {string} string
 * @returns {string}
 */
const unquote = (string) => {
  if (
    (string.startsWith('"') && string.endsWith('"')) ||
    (string.startsWith("'") && string.endsWith("'"))
  ) {
    return string.slice(1, -1);
  }
  return string;
};

/**
 * Prefix the given string, unless it already starts with the generated prefix.
 *
 * @param {(id: string) => string} prefixGenerator Function to generate a prefix.
 * @param {string} body An arbitrary string.
 * @returns {string} The given string with a prefix prepended to it.
 */
const prefixId = (prefixGenerator, body) => {
  const prefix = prefixGenerator(body);
  if (body.startsWith(prefix)) {
    return body;
  }
  return prefix + body;
};

/**
 * Insert the prefix in a reference string. A reference string is already
 * prefixed with #, so the prefix is inserted after the first character.
 *
 * @param {(id: string) => string} prefixGenerator Function to generate a prefix.
 * @param {string} reference An arbitrary string, should start with "#".
 * @returns {?string} The given string with a prefix inserted, or null if the string did not start with "#".
 */
const prefixReference = (prefixGenerator, reference) => {
  if (reference.startsWith('#')) {
    return '#' + prefixId(prefixGenerator, reference.slice(1));
  }
  return null;
};

/**
 * Generates a prefix for the given string.
 *
 * @param {string} body An arbitrary string.
 * @param {import('../lib/types.js').XastElement} node XML node that the identifier belongs to.
 * @param {import('../lib/types.js').PluginInfo} info
 * @param {((node: import('../lib/types.js').XastElement, info: import('../lib/types.js').PluginInfo) => string) | string | boolean | undefined} prefixGenerator Some way of obtaining a prefix.
 * @param {string} delim Content to insert between the prefix and original value.
 * @param {Map<string, string>} history Map of previously generated prefixes to IDs.
 * @returns {string} A generated prefix.
 */
const generatePrefix = (body, node, info, prefixGenerator, delim, history) => {
  if (typeof prefixGenerator === 'function') {
    let prefix = history.get(body);

    if (prefix != null) {
      return prefix;
    }

    prefix = prefixGenerator(node, info) + delim;
    history.set(body, prefix);
    return prefix;
  }

  if (typeof prefixGenerator === 'string') {
    return prefixGenerator + delim;
  }

  if (prefixGenerator === false) {
    return '';
  }

  if (info.path != null && info.path.length > 0) {
    return escapeIdentifierName(getBasename(info.path)) + delim;
  }

  return 'prefix' + delim;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {string} name
 * @returns {boolean}
 */
const hasAttributeValue = (node, name) =>
  node.attributes[name] != null && node.attributes[name].length !== 0;

/**
 * @param {csstree.CssNode} cssAst
 * @param {(id: string) => string} prefixGenerator
 * @param {boolean} prefixIds
 * @param {boolean} prefixClassNames
 */
const prefixCssAst = (cssAst, prefixGenerator, prefixIds, prefixClassNames) => {
  csstree.walk(cssAst, (node) => {
    if (
      (prefixIds && node.type === 'IdSelector') ||
      (prefixClassNames && node.type === 'ClassSelector')
    ) {
      node.name = prefixId(prefixGenerator, node.name);
      return;
    }
    if (node.type === 'Url' && node.value.length > 0) {
      const prefixed = prefixReference(prefixGenerator, unquote(node.value));
      if (prefixed != null) {
        node.value = prefixed;
      }
    }
  });
};

/**
 * Prefix the text children of a style element.
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {(id: string) => string} prefixGenerator
 * @param {PrefixIdsParams} params
 * @returns {boolean} false if parsing failed and processing must stop.
 */
const prefixStyleChildren = (node, prefixGenerator, params) => {
  const { prefixIds = true, prefixClassNames = true } = params;
  for (const child of node.children) {
    if (child.type !== 'text' && child.type !== 'cdata') {
      continue;
    }

    const cssText = child.value;
    /** @type {?csstree.CssNode} */
    let cssAst;
    try {
      cssAst = csstree.parse(cssText, {
        parseValue: true,
        parseCustomProperty: false,
      });
    } catch {
      return false;
    }

    prefixCssAst(cssAst, prefixGenerator, prefixIds, prefixClassNames);

    child.value = csstree.generate(cssAst);
  }
  return true;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {(id: string) => string} prefixGenerator
 */
const prefixIdAttribute = (node, prefixGenerator) => {
  if (hasAttributeValue(node, 'id')) {
    node.attributes.id = prefixId(prefixGenerator, node.attributes.id);
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {(id: string) => string} prefixGenerator
 */
const prefixClassAttribute = (node, prefixGenerator) => {
  if (hasAttributeValue(node, 'class')) {
    node.attributes.class = node.attributes.class
      .split(/\s+/)
      .map((name) => prefixId(prefixGenerator, name))
      .join(' ');
  }
};

/**
 * xlink:href is deprecated, must be still supported
 *
 * @param {import('../lib/types.js').XastElement} node
 * @param {(id: string) => string} prefixGenerator
 */
const prefixHrefAttributes = (node, prefixGenerator) => {
  for (const name of ['href', 'xlink:href']) {
    if (!hasAttributeValue(node, name)) {
      continue;
    }
    const prefixed = prefixReference(prefixGenerator, node.attributes[name]);
    if (prefixed != null) {
      node.attributes[name] = prefixed;
    }
  }
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {(id: string) => string} prefixGenerator
 */
const prefixUrlAttributes = (node, prefixGenerator) => {
  for (const name of referencesProps) {
    if (!hasAttributeValue(node, name)) {
      continue;
    }
    node.attributes[name] = node.attributes[name].replace(
      /\burl\((["'])?(#.+?)\1\)/gi,
      (match, _, url) => {
        const prefixed = prefixReference(prefixGenerator, url);
        if (prefixed == null) {
          return match;
        }
        return `url(${prefixed})`;
      },
    );
  }
};

/**
 * @param {string} val
 * @param {(id: string) => string} prefixGenerator
 * @returns {string}
 */
const prefixTimingValue = (val, prefixGenerator) => {
  if (val.endsWith('.end') || val.endsWith('.start')) {
    const [id, postfix] = val.split('.');
    return `${prefixId(prefixGenerator, id)}.${postfix}`;
  }
  return val;
};

/**
 * @param {import('../lib/types.js').XastElement} node
 * @param {(id: string) => string} prefixGenerator
 */
const prefixTimingAttributes = (node, prefixGenerator) => {
  for (const name of ['begin', 'end']) {
    if (!hasAttributeValue(node, name)) {
      continue;
    }
    const parts = node.attributes[name]
      .split(/\s*;\s+/)
      .map((val) => prefixTimingValue(val, prefixGenerator));
    node.attributes[name] = parts.join('; ');
  }
};

/**
 * Prefixes identifiers
 *
 * @author strarsis <strarsis@gmail.com>
 * @type {import('../lib/types.js').Plugin<PrefixIdsParams>}
 * @since 1.0.0
 */
export const fn = (_root, params, info) => {
  const {
    delim = '__',
    prefix,
    prefixIds = true,
    prefixClassNames = true,
  } = params;

  /** @type {Map<string, string>} */
  const prefixMap = new Map();

  return {
    element: {
      enter: (node) => {
        /**
         * @param {string} id A node identifier or class.
         * @returns {string} Given string with a prefix inserted, or null if the string did not start with "#".
         */
        const prefixGenerator = (id) =>
          generatePrefix(id, node, info, prefix, delim, prefixMap);

        // prefix id/class selectors and url() references in styles
        if (node.name === 'style') {
          // skip empty <style/> elements
          if (node.children.length === 0) {
            return;
          }

          if (!prefixStyleChildren(node, prefixGenerator, params)) {
            return;
          }
        }

        if (prefixIds) {
          prefixIdAttribute(node, prefixGenerator);
        }
        if (prefixClassNames) {
          prefixClassAttribute(node, prefixGenerator);
        }
        prefixHrefAttributes(node, prefixGenerator);
        prefixUrlAttributes(node, prefixGenerator);
        prefixTimingAttributes(node, prefixGenerator);
      },
    },
  };
};
