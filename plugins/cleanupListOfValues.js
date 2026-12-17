import { removeLeadingZero } from '../lib/svgo/tools.js';

/**
 * @typedef CleanupListOfValuesParams
 * @property {number=} floatPrecision
 * @property {boolean=} leadingZero
 * @property {boolean=} defaultPx
 * @property {boolean=} convertToPx
 */

export const name = 'cleanupListOfValues';
export const description = 'rounds list of values to the fixed precision';

const regNumericValues =
  /^([-+]?\d*\.?\d+([eE][-+]?\d+)?)(px|pt|pc|mm|cm|m|in|ft|em|ex|%)?$/;
const regSeparator = /\s+,?\s*|,\s*/;
const absoluteLengths = {
  // relative to px
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  in: 96,
  pt: 4 / 3,
  pc: 16,
  px: 1,
};

/**
 * Round list of values to the fixed precision.
 *
 * @example
 * <svg viewBox="0 0 200.28423 200.28423" enable-background="new 0 0 200.28423 200.28423">
 *  ⬇
 * <svg viewBox="0 0 200.284 200.284" enable-background="new 0 0 200.284 200.284">
 *
 * <polygon points="208.250977 77.1308594 223.069336 ... "/>
 *  ⬇
 * <polygon points="208.251 77.131 223.069 ... "/>
 *
 * @author kiyopikko
 *
 * @type {import('../lib/types.js').Plugin<CleanupListOfValuesParams>}
 * @since 0.5.1
 */
export const fn = (_root, params) => {
  const {
    floatPrecision = 3,
    leadingZero = true,
    defaultPx = true,
    convertToPx = true,
  } = params;

  /**
   * @param {string} lists
   * @returns {string}
   */
  const roundValues = (lists) => {
    const roundedList = [];

    for (const elem of lists.split(regSeparator)) {
      const rounded = roundElement(elem, {
        floatPrecision,
        leadingZero,
        defaultPx,
        convertToPx,
      });
      if (rounded != null) {
        roundedList.push(rounded);
      }
    }

    return roundedList.join(' ');
  };

  return {
    element: {
      enter: (node) => {
        for (const attrName of roundedAttributes) {
          if (node.attributes[attrName] != null) {
            node.attributes[attrName] = roundValues(node.attributes[attrName]);
          }
        }
      },
    },
  };
};

const roundedAttributes = [
  'points',
  'enable-background',
  'viewBox',
  'stroke-dasharray',
  'dx',
  'dy',
  'x',
  'y',
];

/**
 * @param {RegExpMatchArray} match
 * @param {Required<CleanupListOfValuesParams>} options
 * @returns {string}
 */
const roundNumericMatch = (match, options) => {
  const { floatPrecision, leadingZero, defaultPx, convertToPx } = options;
  // round it to the fixed precision
  let num = Number(Number(match[1]).toFixed(floatPrecision));
  /** @type {any} */
  const matchedUnit = match[3] || '';
  /** @type {'' | keyof typeof absoluteLengths} */
  let units = matchedUnit;

  // convert absolute values to pixels
  if (convertToPx && units && units in absoluteLengths) {
    const pxNum = Number(
      (absoluteLengths[units] * Number(match[1])).toFixed(floatPrecision),
    );

    if (pxNum.toString().length < match[0].length) {
      num = pxNum;
      units = 'px';
    }
  }

  // and remove leading zero
  const str = leadingZero ? removeLeadingZero(num) : num.toString();

  // remove default 'px' units
  if (defaultPx && units === 'px') {
    units = '';
  }

  return str + units;
};

/**
 * @param {string} elem
 * @param {Required<CleanupListOfValuesParams>} options
 * @returns {string | undefined} value to keep, or undefined to drop
 */
const roundElement = (elem, options) => {
  const match = elem.match(regNumericValues);
  // if attribute value matches regNumericValues
  if (match) {
    return roundNumericMatch(match, options);
  }
  // if attribute value is "new"(only enable-background).
  if (elem.match(/new/)) {
    return 'new';
  }
  if (elem) {
    return elem;
  }
  return undefined;
};
