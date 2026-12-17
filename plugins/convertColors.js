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
 * @param {string} val
 * @param {boolean | string | RegExp} currentColor
 * @returns {string}
 */
const convertToCurrentColor = (val, currentColor) => {
  return matchesCurrentColor(val, currentColor) ? 'currentColor' : val;
};

/**
 * @param {string} val
 * @returns {string}
 */
const convertNameToHex = (val) => {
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
const parseRgbComponent = (m) => {
  let n;
  if (m.indexOf('%') > -1) {
    n = Math.round(parseFloat(m) * 2.55);
  } else {
    n = Number(m);
  }
  return Math.max(0, Math.min(n, 255));
};

/**
 * @param {string} val
 * @returns {string}
 */
const convertRgbStringToHex = (val) => {
  const match = val.match(regRGB);
  if (match == null) {
    return val;
  }
  return convertRgbToHex(match.slice(1, 4).map(parseRgbComponent));
};

/**
 * @param {string} val
 * @returns {boolean}
 */
const isCaseConvertible = (val) => {
  return (
    !includesUrlReference(val) &&
    !includesCssVarReference(val) &&
    val !== 'currentColor'
  );
};

/**
 * @param {string} val
 * @param {false | 'lower' | 'upper'} convertCase
 * @returns {string}
 */
const convertValueCase = (val, convertCase) => {
  if (!isCaseConvertible(val)) {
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
 * @param {string} val
 * @returns {string}
 */
const convertLongHexToShort = (val) => {
  const match = regHEX.exec(val);
  if (match == null) {
    return val;
  }
  return '#' + match[0][1] + match[0][3] + match[0][5];
};

/**
 * @param {string} val
 * @returns {string}
 */
const convertHexToShortName = (val) => {
  const colorName = val.toLowerCase();
  if (colorsShortNames[colorName] != null) {
    return colorsShortNames[colorName];
  }
  return val;
};

/**
 * Convert color name keyword and rgb() to long hex.
 *
 * @param {string} value
 * @param {boolean} names2hex
 * @param {boolean} rgb2hex
 * @returns {string}
 */
const convertToHex = (value, names2hex, rgb2hex) => {
  let val = value;
  if (names2hex) {
    val = convertNameToHex(val);
  }
  if (rgb2hex) {
    val = convertRgbStringToHex(val);
  }
  return val;
};

/**
 * Apply case conversion, long hex to short hex and hex to short name.
 *
 * @param {string} value
 * @param {false | 'lower' | 'upper'} convertCase
 * @param {boolean} shorthex
 * @param {boolean} shortname
 * @returns {string}
 */
const convertFormat = (value, convertCase, shorthex, shortname) => {
  let val = value;
  if (convertCase) {
    val = convertValueCase(val, convertCase);
  }
  if (shorthex) {
    val = convertLongHexToShort(val);
  }
  if (shortname) {
    val = convertHexToShortName(val);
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
  const {
    currentColor = false,
    names2hex = true,
    rgb2hex = true,
    convertCase = 'lower',
    shorthex = true,
    shortname = true,
  } = params;

  let maskCounter = 0;

  return {
    element: {
      enter: (node) => {
        if (node.name === 'mask') {
          maskCounter++;
        }
        for (const [name, value] of Object.entries(node.attributes)) {
          if (colorsProps.has(name)) {
            let val = value;
            if (currentColor && maskCounter === 0) {
              val = convertToCurrentColor(val, currentColor);
            }
            val = convertToHex(val, names2hex, rgb2hex);
            val = convertFormat(val, convertCase, shorthex, shortname);
            node.attributes[name] = val;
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
