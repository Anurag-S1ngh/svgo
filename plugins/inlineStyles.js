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
 * @param {import('../lib/types.js').XastParent} root
 * @param {string} selectorText
 * @returns {import('../lib/types.js').XastElement[] | null} null if the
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
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {string} property
 * @param {SelectorEntry[]} selectors
 */
const removePresentationAttribute = (selectedEl, property, selectors) => {
  if (
    attrsGroups.presentation.has(property) &&
    !selectors.some((selector) => includesAttrSelector(selector.item, property))
  ) {
    delete selectedEl.attributes[property];
  }
};

/**
 * @typedef InlineDeclarationState
 * @property {csstree.DeclarationList} list
 * @property {Map<any, any>} items
 * @property {csstree.ListItem<csstree.CssNode>} first
 */

/**
 * @param {csstree.DeclarationList} list
 * @returns {InlineDeclarationState}
 */
const collectInlineDeclarations = (list) => {
  /** @type {any} */
  const state = { list, items: new Map() };
  csstree.walk(list, {
    visit: 'Declaration',
    /**
     * @param {csstree.Declaration} node
     * @param {csstree.ListItem<csstree.CssNode>} item
     */
    enter(node, item) {
      if (state.first == null) {
        state.first = item;
      }

      state.items.set(node.property.toLowerCase(), item);
    },
  });
  return state;
};

/**
 * @param {InlineDeclarationState} state
 * @param {csstree.Declaration} ruleDeclaration
 */
const mergeRuleDeclaration = (state, ruleDeclaration) => {
  const property = ruleDeclaration.property;
  const matchedItem = state.items.get(property);
  const ruleDeclarationItem = state.list.children.createItem(ruleDeclaration);
  if (matchedItem == null) {
    state.list.children.insert(ruleDeclarationItem, state.first);
  } else if (
    matchedItem.data.important !== true &&
    ruleDeclaration.important === true
  ) {
    state.list.children.replace(matchedItem, ruleDeclarationItem);
    state.items.set(property, ruleDeclarationItem);
  }
};

/**
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry} selector
 * @param {SelectorEntry[]} selectors
 */
const inlineIntoElement = (selectedEl, selector, selectors) => {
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
  const state = collectInlineDeclarations(styleDeclarationList);

  // merge declarations
  csstree.walk(selector.rule, {
    visit: 'Declaration',
    /** @param {csstree.Declaration} ruleDeclaration */
    enter(ruleDeclaration) {
      // existing inline styles have higher priority
      // no inline styles, external styles,                                    external styles used
      // inline styles,    external styles same   priority as inline styles,   inline   styles used
      // inline styles,    external styles higher priority than inline styles, external styles used
      removePresentationAttribute(
        selectedEl,
        ruleDeclaration.property,
        selectors,
      );
      mergeRuleDeclaration(state, ruleDeclaration);
    },
  });

  const newStyles = csstree.generate(styleDeclarationList);
  if (newStyles.length !== 0) {
    selectedEl.attributes.style = newStyles;
  }
};

/**
 * @param {import('../lib/types.js').XastParent} root
 * @param {SelectorEntry} selector
 * @param {SelectorEntry[]} selectors
 * @param {boolean} onlyMatchedOnce
 * @param {boolean} removeMatchedSelectors
 */
const inlineSelector = (
  root,
  selector,
  selectors,
  onlyMatchedOnce,
  removeMatchedSelectors,
) => {
  // match selectors
  const selectorText = csstree.generate(selector.item.data);
  const matchedElements = findMatchedElements(root, selectorText);
  // nothing selected
  if (matchedElements == null || matchedElements.length === 0) {
    return;
  }

  // skip selectors that match more than once if option onlyMatchedOnce is enabled
  if (onlyMatchedOnce && matchedElements.length > 1) {
    return;
  }

  // apply <style/> to matched elements
  for (const selectedEl of matchedElements) {
    inlineIntoElement(selectedEl, selector, selectors);
  }

  if (removeMatchedSelectors && selector.rule.prelude.type === 'SelectorList') {
    // clean up matching simple selectors if option removeMatchedSelectors is enabled
    selector.rule.prelude.children.remove(selector.item);
  }
  selector.matchedElements = matchedElements;
};

/**
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry} selector
 * @param {SelectorEntry[]} selectors
 */
const cleanUpClasses = (selectedEl, selector, selectors) => {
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
 * @param {import('../lib/types.js').XastElement} selectedEl
 * @param {SelectorEntry} selector
 * @param {SelectorEntry[]} selectors
 */
const cleanUpId = (selectedEl, selector, selectors) => {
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
 * Clean up matched class + ID attribute values.
 *
 * @param {SelectorEntry[]} sortedSelectors
 * @param {SelectorEntry[]} selectors
 * @param {boolean} onlyMatchedOnce
 */
const cleanUpMatchedAttributes = (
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
      cleanUpClasses(selectedEl, selector, selectors);
      cleanUpId(selectedEl, selector, selectors);
    }
  }
};

/**
 * @param {StyleEntry} style
 */
const updateStyleElement = (style) => {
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

        for (const selector of sortedSelectors) {
          inlineSelector(
            root,
            selector,
            selectors,
            onlyMatchedOnce,
            removeMatchedSelectors,
          );
        }

        // no further processing required
        if (!removeMatchedSelectors) {
          return;
        }

        cleanUpMatchedAttributes(sortedSelectors, selectors, onlyMatchedOnce);

        for (const style of styles) {
          updateStyleElement(style);
        }
      },
    },
  };
};
