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

const listAttributes = [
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
 * @typedef RoundOptions
 * @property {number} floatPrecision
 * @property {boolean} leadingZero
 * @property {boolean} defaultPx
 * @property {boolean} convertToPx
 */

/**
 * @param {RegExpMatchArray} match
 * @param {number} num
 * @param {'' | keyof typeof absoluteLengths} units
 * @param {RoundOptions} options
 * @returns {{ num: number, units: '' | keyof typeof absoluteLengths }}
 */
const convertToPixels = (match, num, units, options) => {
  if (!(options.convertToPx && units && units in absoluteLengths)) {
    return { num, units };
  }
  const pxNum = Number(
    (absoluteLengths[units] * Number(match[1])).toFixed(options.floatPrecision),
  );
  if (pxNum.toString().length < match[0].length) {
    return { num: pxNum, units: 'px' };
  }
  return { num, units };
};

/**
 * @param {RegExpMatchArray} match
 * @param {RoundOptions} options
 * @returns {string}
 */
const roundNumeric = (match, options) => {
  // round it to the fixed precision
  const rounded = Number(Number(match[1]).toFixed(options.floatPrecision));
  /** @type {any} */
  const matchedUnit = match[3] || '';
  // convert absolute values to pixels
  const converted = convertToPixels(match, rounded, matchedUnit, options);
  let units = converted.units;

  // and remove leading zero
  const str = options.leadingZero
    ? removeLeadingZero(converted.num)
    : converted.num.toString();

  // remove default 'px' units
  if (options.defaultPx && units === 'px') {
    units = '';
  }

  return str + units;
};

/**
 * @param {string} elem
 * @param {RoundOptions} options
 * @returns {string | null} null when the element is dropped
 */
const roundElem = (elem, options) => {
  const match = elem.match(regNumericValues);
  if (match) {
    return roundNumeric(match, options);
  }
  // if attribute value is "new"(only enable-background).
  if (/new/.test(elem)) {
    return 'new';
  }
  return elem || null;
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
      const rounded = roundElem(elem, {
        floatPrecision,
        leadingZero,
        defaultPx,
        convertToPx,
      });
      if (rounded !== null) {
        roundedList.push(rounded);
      }
    }

    return roundedList.join(' ');
  };

  return {
    element: {
      enter: (node) => {
        for (const attrName of listAttributes) {
          if (node.attributes[attrName] != null) {
            node.attributes[attrName] = roundValues(node.attributes[attrName]);
          }
        }
      },
    },
  };
};
