import { colorsNames, colorsProps, colorsShortNames } from './_collections.js';
import {
  includesCssVarReference,
  includesUrlReference,
} from '../lib/svgo/tools.js';

/**
 * @typedef ConvertColorsParams
 * @property {boolean | string | RegExp=} currentColor
 * @property {boolean=} names2hex
 * @property {boolean=} rgb2hex
 * @property {false | 'lower' | 'upper'=} convertCase
 * @property {boolean=} shorthex
 * @property {boolean=} shortname
 */

export const name = 'convertColors';
export const description =
  'converts colors: rgb() to #rrggbb and #rrggbb to #rgb';

const rNumber = '([+-]?(?:\\d*\\.\\d+|\\d+\\.?)%?)';
const rComma = '(?:\\s*,\\s*|\\s+)';
const regRGB = new RegExp(
  '^rgb\\(\\s*' + rNumber + rComma + rNumber + rComma + rNumber + '\\s*\\)$',
);
const regHEX = /^#(([a-fA-F0-9])\2){3}$/;

/**
 * Convert [r, g, b] to #rrggbb.
 *
 * @see https://gist.github.com/983535
 *
 * @example
 * rgb2hex([255, 255, 255]) // '#ffffff'
 *
 * @author Jed Schmidt
 *
 * @param {ReadonlyArray<number>} param0
 * @returns {string}
 */
const convertRgbToHex = ([r, g, b]) => {
  // combine the octets into a 32-bit integer as: [1][r][g][b]
  const hexNumber =
    // operator precedence is (+) > (<<) > (|)
    ((((256 + // [1][0]
      r) << // [1][r]
      8) | // [1][r][0]
      g) << // [1][r][g]
      8) | // [1][r][g][0]
    b;
  // serialize [1][r][g][b] to a hex string, and
  // remove the 1 to get the number with 0s intact
  return '#' + hexNumber.toString(16).slice(1).toUpperCase();
};

/**
 * @param {string} val
 * @param {boolean | string | RegExp} currentColor
 * @returns {boolean}
 */
const matchesCurrentColor = (val, currentColor) => {
  if (typeof currentColor === 'string') {
    return val === currentColor;
  }
  if (currentColor instanceof RegExp) {
    return currentColor.exec(val) != null;
  }
  return val !== 'none';
};

/**
 * Convert colors to currentColor.
 *
 * @param {string} val
 * @param {boolean | string | RegExp} currentColor
 * @param {number} maskCounter
 * @returns {string}
 */
const applyCurrentColor = (val, currentColor, maskCounter) => {
  if (
    currentColor &&
    maskCounter === 0 &&
    matchesCurrentColor(val, currentColor)
  ) {
    return 'currentColor';
  }
  return val;
};

/**
 * Convert color name keyword to long hex.
 *
 * @param {string} val
 * @returns {string}
 */
const applyNames2hex = (val) => {
  const colorName = val.toLowerCase();
  if (colorsNames[colorName] != null) {
    return colorsNames[colorName];
  }
  return val;
};

/**
 * @param {string} m
 * @returns {number}
 */
const parseRgbChannel = (m) => {
  let n;
  if (m.indexOf('%') > -1) {
    n = Math.round(parseFloat(m) * 2.55);
  } else {
    n = Number(m);
  }
  return Math.max(0, Math.min(n, 255));
};

/**
 * Convert rgb() to long hex.
 *
 * @param {string} val
 * @returns {string}
 */
const applyRgb2hex = (val) => {
  const match = val.match(regRGB);
  if (match == null) {
    return val;
  }
  const numbers = match.slice(1, 4).map((m) => parseRgbChannel(m));
  return convertRgbToHex(numbers);
};

/**
 * @param {string} val
 * @returns {boolean}
 */
const isCaseConvertible = (val) =>
  !includesUrlReference(val) &&
  !includesCssVarReference(val) &&
  val !== 'currentColor';

/**
 * @param {string} val
 * @param {false | 'lower' | 'upper'} convertCase
 * @returns {string}
 */
const applyConvertCase = (val, convertCase) => {
  if (!convertCase || !isCaseConvertible(val)) {
    return val;
  }
  if (convertCase === 'lower') {
    return val.toLowerCase();
  }
  if (convertCase === 'upper') {
    return val.toUpperCase();
  }
  return val;
};

/**
 * Convert long hex to short hex.
 *
 * @param {string} val
 * @returns {string}
 */
const applyShorthex = (val) => {
  const match = regHEX.exec(val);
  if (match != null) {
    return '#' + match[0][1] + match[0][3] + match[0][5];
  }
  return val;
};

/**
 * Convert hex to short name.
 *
 * @param {string} val
 * @returns {string}
 */
const applyShortname = (val) => {
  const colorName = val.toLowerCase();
  if (colorsShortNames[colorName] != null) {
    return colorsShortNames[colorName];
  }
  return val;
};

/**
 * @param {string} value
 * @param {ConvertColorsParams} params
 * @param {number} maskCounter
 * @returns {string}
 */
const convertColorValue = (value, params, maskCounter) => {
  const {
    currentColor = false,
    names2hex = true,
    rgb2hex = true,
    convertCase = 'lower',
    shorthex = true,
    shortname = true,
  } = params;

  let val = applyCurrentColor(value, currentColor, maskCounter);
  if (names2hex) {
    val = applyNames2hex(val);
  }
  if (rgb2hex) {
    val = applyRgb2hex(val);
  }
  val = applyConvertCase(val, convertCase);
  if (shorthex) {
    val = applyShorthex(val);
  }
  if (shortname) {
    val = applyShortname(val);
  }
  return val;
};

/**
 * Convert different colors formats in element attributes to hex.
 *
 * @see https://www.w3.org/TR/SVG11/types.html#DataTypeColor
 * @see https://www.w3.org/TR/SVG11/single-page.html#types-ColorKeywords
 *
 * @example
 * Convert color name keyword to long hex:
 * fuchsia ➡ #ff00ff
 *
 * Convert rgb() to long hex:
 * rgb(255, 0, 255) ➡ #ff00ff
 * rgb(50%, 100, 100%) ➡ #7f64ff
 *
 * Convert long hex to short hex:
 * #aabbcc ➡ #abc
 *
 * Convert hex to short name
 * #000080 ➡ navy
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin<ConvertColorsParams>}
 * @since 0.0.1
 */
export const fn = (_root, params) => {
  let maskCounter = 0;

  return {
    element: {
      enter: (node) => {
        if (node.name === 'mask') {
          maskCounter++;
        }
        for (const [name, value] of Object.entries(node.attributes)) {
          if (colorsProps.has(name)) {
            node.attributes[name] = convertColorValue(
              value,
              params,
              maskCounter,
            );
          }
        }
      },
      exit: (node) => {
        if (node.name === 'mask') {
          maskCounter--;
        }
      },
    },
  };
};
