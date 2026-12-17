import * as csstree from 'css-tree';
import { syntax } from 'csso';
import { attrsGroups, pseudoClasses } from './_collections.js';
import { detachNodeFromParent, querySelectorAll } from '../lib/xast.js';
import { visitSkip } from '../lib/util/visit.js';
import { compareSpecificity, includesAttrSelector } from '../lib/style.js';

/**
 * @typedef InlineStylesParams
 * @property {boolean=} onlyMatchedOnce Inlines selectors that match once only.
 * @property {boolean=} removeMatchedSelectors
 *   Clean up matched selectors. Unused selects are left as-is.
 * @property {string[]=} useMqs
 *   Media queries to use. An empty string indicates all selectors outside of
 *   media queries.
 * @property {string[]=} usePseudos
 *   Pseudo-classes and elements to use. An empty string indicates all
 *   non-pseudo-classes and elements.
 */

export const name = 'inlineStyles';
export const description = 'inline styles (additional options)';

/**
 * Some pseudo-classes can only be calculated by clients, like :visited,
 * :future, or :hover, but there are other pseudo-classes that we can evaluate
 * during optimization.
 *
 * Pseudo-classes that we can evaluate during optimization, and shouldn't be
 * toggled conditionally through the `usePseudos` parameter.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/CSS/Pseudo-classes
 */
const preservedPseudos = [
  ...pseudoClasses.functional,
  ...pseudoClasses.treeStructural,
];

/**
 * Merges styles from style nodes into inline styles.
 *
 * @type {import('../lib/types.js').Plugin<InlineStylesParams>}
 * @author strarsis <strarsis@gmail.com>
 * @since 1.0.0
 */
export const fn = (root, params) => {
  const {
    onlyMatchedOnce = true,
    removeMatchedSelectors = true,
    useMqs = ['', 'screen'],
    usePseudos = [''],
  } = params;

  /**
   * @type {{
   *   node: import('../lib/types.js').XastElement,
   *   parentNode: import('../lib/types.js').XastParent,
   *   cssAst: csstree.StyleSheet
   * }[]}
   */
  const styles = [];
  /**
   * @type {{
   *   node: csstree.Selector,
   *   item: csstree.ListItem<csstree.CssNode>,
   *   rule: csstree.Rule,
   *   matchedElements?: import('../lib/types.js').XastElement[]
   * }[]}
   */
  const selectors = [];

  return {
    element: {
      enter: (node, parentNode) => {
        if (node.name === 'foreignObject') {
          return visitSkip;
        }
        if (node.name !== 'style' || node.children.length === 0) {
          return;
        }
        if (
          node.attributes.type != null &&
          node.attributes.type !== '' &&
          node.attributes.type !== 'text/css'
        ) {
          return;
        }

        const cssText = node.children
          .filter((child) => child.type === 'text' || child.type === 'cdata')
          .map((child) => child.value)
          .join('');

        /** @type {csstree.CssNode} */
        let cssAst;
        try {
          cssAst = csstree.parse(cssText, {
            parseValue: false,
            parseCustomProperty: false,
          });
        } catch {
          return;
        }
        if (cssAst.type === 'StyleSheet') {
          styles.push({ node, parentNode, cssAst });
        }

        // collect selectors
        csstree.walk(cssAst, {
          visit: 'Rule',
          /**
           * @this {csstree.WalkContext}
           * @param {csstree.Rule} node
           */
          enter(node) {
            const atrule = this.atrule;

            // skip media queries not included into useMqs param
            let mediaQuery = '';
            if (atrule != null) {
              mediaQuery = atrule.name;
              if (atrule.prelude != null) {
                mediaQuery += ` ${csstree.generate(atrule.prelude)}`;
              }
            }
            if (!useMqs.includes(mediaQuery)) {
              return;
            }

            if (node.prelude.type === 'SelectorList') {
              node.prelude.children.forEach((childNode, item) => {
                if (childNode.type === 'Selector') {
                  /**
                   * @type {{
                   *   item: csstree.ListItem<csstree.CssNode>,
                   *   list: csstree.List<csstree.CssNode>
                   * }[]}
                   */
                  const pseudos = [];

                  childNode.children.forEach(
                    (grandchildNode, grandchildItem, grandchildList) => {
                      const isPseudo =
                        grandchildNode.type === 'PseudoClassSelector' ||
                        grandchildNode.type === 'PseudoElementSelector';

                      if (
                        isPseudo &&
                        !preservedPseudos.includes(grandchildNode.name)
                      ) {
                        pseudos.push({
                          item: grandchildItem,
                          list: grandchildList,
                        });
                      }
                    },
                  );

                  const pseudoSelectors = csstree.generate({
                    type: 'Selector',
                    children: new csstree.List().fromArray(
                      pseudos.map((pseudo) => pseudo.item.data),
                    ),
                  });

                  if (usePseudos.includes(pseudoSelectors)) {
                    for (const pseudo of pseudos) {
                      pseudo.list.remove(pseudo.item);
                    }
                  }

                  selectors.push({ node: childNode, rule: node, item: item });
                }
              });
            }
          },
        });
      },
    },

    root: {
      exit: () => {
        if (styles.length === 0) {
          return;
        }
        const sortedSelectors = sortBySpecificity(selectors);

        inlineSelectors(root, sortedSelectors, selectors, {
          onlyMatchedOnce,
          removeMatchedSelectors,
        });

        // no further processing required
        if (!removeMatchedSelectors) {
          return;
        }

        cleanupMatchedAttributes(sortedSelectors, selectors, onlyMatchedOnce);

        for (const style of styles) {
          cleanupStyleElement(style);
        }
      },
    },
  };
};

/**
 * @typedef {{
 *   node: import('../lib/types.js').XastElement,
 *   parentNode: import('../lib/types.js').XastParent,
 *   cssAst: csstree.StyleSheet
 * }} StyleEntry
 */

/**
 * @typedef {{
 *   node: csstree.Selector,
 *   item: csstree.ListItem<csstree.CssNode>,
 *   rule: csstree.Rule,
 *   matchedElements?: import('../lib/types.js').XastElement[]
 * }} SelectorEntry
 */

/**
 * @param {SelectorEntry[]} selectors
 * @returns {SelectorEntry[]}
 */
const sortBySpecificity = (selectors) => {
  return selectors
    .slice()
    .sort((a, b) => {
      const aSpecificity = syntax.specificity(a.item.data);
      const bSpecificity = syntax.specificity(b.item.data);
      return compareSpecificity(aSpecificity, bSpecificity);
    })
    .reverse();
};

/**
 * @param {import('../lib/types.js').XastRoot} root
 * @param {string} selectorText
 * @returns {import('../lib/types.js').XastElement[] | null} null when the
 *   selector could not be evaluated.
 */
const findMatchedElements = (root, selectorText) => {
  /** @type {import('../lib/types.js').XastElement[]} */
  const matchedElements = [];
  try {
    for (const node of querySelectorAll(root, selectorText)) {
      if (node.type === 'element') {
        matchedElements.push(node);
      }
    }
  } catch {
    return null;
  }
  return matchedElements;
};

/**
 * @param {import('../lib/types.js').XastElement[]} matchedElements
 * @param {boolean} onlyMatchedOnce
 * @returns {boolean}
 */
const shouldSkipMatches = (matchedElements, onlyMatchedOnce) => {
  // nothing selected
  if (matchedElements.length === 0) {
    return true;
  }
  // skip selectors that match more than once if option onlyMatchedOnce is enabled
  return onlyMatchedOnce && matchedElements.length > 1;
};

/**
 * @param {import('../lib/types.js').XastRoot} root
 * @param {SelectorEntry[]} sortedSelectors
 * @param {SelectorEntry[]} selectors
 * @param {{ onlyMatchedOnce: boolean, removeMatchedSelectors: boolean }} options
 */
const inlineSelectors = (root, sortedSelectors, selectors, options) => {
  for (const selector of sortedSelectors) {
    // match selectors
    const selectorText = csstree.generate(selector.item.data);
    const matchedElements = findMatchedElements(root, selectorText);
    if (
      matchedElements == null ||
      shouldSkipMatches(matchedElements, options.onlyMatchedOnce)
    ) {
      continue;
    }

    // apply <style/> to matched elements
    for (const selectedEl of matchedElements) {
      applySelectorToElement(selector, selectedEl, selectors);
    }

    if (
      options.removeMatchedSelectors &&
      matchedElements.length !== 0 &&
      selector.rule.prelude.type === 'SelectorList'
    ) {
      // clean up matching simple selectors if option removeMatchedSelectors is enabled
      selector.rule.prelude.children.remove(selector.item);
    }
    selector.matchedElements = matchedElements;
  }
};

/**
 * @param {SelectorEntry} selector
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry[]} selectors
 */
const applySelectorToElement = (selector, selectedEl, selectors) => {
  const styleDeclarationList = csstree.parse(
    selectedEl.attributes.style ?? '',
    {
      context: 'declarationList',
      parseValue: false,
    },
  );
  if (styleDeclarationList.type !== 'DeclarationList') {
    return;
  }
  const styleDeclarationItems = new Map();

  /** @type {csstree.ListItem<csstree.CssNode>} */
  let firstListItem;

  csstree.walk(styleDeclarationList, {
    visit: 'Declaration',
    /**
     * @param {csstree.Declaration} node
     * @param {csstree.ListItem<csstree.CssNode>} item
     */
    enter(node, item) {
      if (firstListItem == null) {
        firstListItem = item;
      }

      styleDeclarationItems.set(node.property.toLowerCase(), item);
    },
  });
  // merge declarations
  csstree.walk(selector.rule, {
    visit: 'Declaration',
    /** @param {csstree.Declaration} ruleDeclaration */
    enter(ruleDeclaration) {
      mergeDeclaration(
        ruleDeclaration,
        selectedEl,
        selectors,
        styleDeclarationList,
        styleDeclarationItems,
        firstListItem,
      );
    },
  });

  const newStyles = csstree.generate(styleDeclarationList);
  if (newStyles.length !== 0) {
    selectedEl.attributes.style = newStyles;
  }
};

/**
 * @param {csstree.Declaration} ruleDeclaration
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry[]} selectors
 * @param {csstree.DeclarationList} styleDeclarationList
 * @param {Map<string, any>} styleDeclarationItems
 * @param {csstree.ListItem<csstree.CssNode>} firstListItem
 */
const mergeDeclaration = (
  ruleDeclaration,
  selectedEl,
  selectors,
  styleDeclarationList,
  styleDeclarationItems,
  firstListItem,
) => {
  // existing inline styles have higher priority
  // no inline styles, external styles,                                    external styles used
  // inline styles,    external styles same   priority as inline styles,   inline   styles used
  // inline styles,    external styles higher priority than inline styles, external styles used
  const property = ruleDeclaration.property;

  if (
    attrsGroups.presentation.has(property) &&
    !selectors.some((selector) => includesAttrSelector(selector.item, property))
  ) {
    delete selectedEl.attributes[property];
  }

  const matchedItem = styleDeclarationItems.get(property);
  const ruleDeclarationItem =
    styleDeclarationList.children.createItem(ruleDeclaration);
  if (matchedItem == null) {
    styleDeclarationList.children.insert(ruleDeclarationItem, firstListItem);
  } else if (
    matchedItem.data.important !== true &&
    ruleDeclaration.important === true
  ) {
    styleDeclarationList.children.replace(matchedItem, ruleDeclarationItem);
    styleDeclarationItems.set(property, ruleDeclarationItem);
  }
};

/**
 * Clean up matched class + ID attribute values.
 *
 * @param {SelectorEntry[]} sortedSelectors
 * @param {SelectorEntry[]} selectors
 * @param {boolean} onlyMatchedOnce
 */
const cleanupMatchedAttributes = (
  sortedSelectors,
  selectors,
  onlyMatchedOnce,
) => {
  for (const selector of sortedSelectors) {
    if (selector.matchedElements == null) {
      continue;
    }

    if (onlyMatchedOnce && selector.matchedElements.length > 1) {
      // skip selectors that match more than once if option onlyMatchedOnce is enabled
      continue;
    }

    for (const selectedEl of selector.matchedElements) {
      cleanupClassAttribute(selector, selectedEl, selectors);
      cleanupIdAttribute(selector, selectedEl, selectors);
    }
  }
};

/**
 * @param {SelectorEntry} selector
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry[]} selectors
 */
const cleanupClassAttribute = (selector, selectedEl, selectors) => {
  const classList = new Set(
    selectedEl.attributes.class == null
      ? null
      : selectedEl.attributes.class.split(' '),
  );

  for (const child of selector.node.children) {
    if (
      child.type === 'ClassSelector' &&
      !selectors.some((other) =>
        includesAttrSelector(other.item, 'class', child.name, true),
      )
    ) {
      classList.delete(child.name);
    }
  }

  if (classList.size === 0) {
    delete selectedEl.attributes.class;
  } else {
    selectedEl.attributes.class = Array.from(classList).join(' ');
  }
};

/**
 * @param {SelectorEntry} selector
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry[]} selectors
 */
const cleanupIdAttribute = (selector, selectedEl, selectors) => {
  const firstSubSelector = selector.node.children.first;
  if (
    firstSubSelector?.type === 'IdSelector' &&
    selectedEl.attributes.id === firstSubSelector.name &&
    !selectors.some((other) =>
      includesAttrSelector(other.item, 'id', firstSubSelector.name, true),
    )
  ) {
    delete selectedEl.attributes.id;
  }
};

/**
 * @param {StyleEntry} style
 */
const cleanupStyleElement = (style) => {
  csstree.walk(style.cssAst, {
    visit: 'Rule',
    /**
     * @param {csstree.Rule} node
     * @param {csstree.ListItem<csstree.CssNode>} item
     * @param {csstree.List<csstree.CssNode>} list
     */
    enter: function (node, item, list) {
      // clean up <style/> rulesets without any css selectors left
      if (
        node.type === 'Rule' &&
        node.prelude.type === 'SelectorList' &&
        node.prelude.children.isEmpty
      ) {
        list.remove(item);
      }
    },
  });

  if (style.cssAst.children.isEmpty) {
    // remove empty style element
    detachNodeFromParent(style.node, style.parentNode);
  } else {
    // update style element if any styles left
    const firstChild = style.node.children[0];
    if (firstChild.type === 'text' || firstChild.type === 'cdata') {
      firstChild.value = csstree.generate(style.cssAst);
    }
  }
};
