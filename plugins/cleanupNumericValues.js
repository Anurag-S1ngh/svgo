import { removeLeadingZero } from '../lib/svgo/tools.js';

/**
 * @typedef CleanupNumericValuesParams
 * @property {number=} floatPrecision
 * @property {boolean=} leadingZero
 * @property {boolean=} defaultPx
 * @property {boolean=} convertToPx
 */

export const name = 'cleanupNumericValues';
export const description =
  'rounds numeric values to the fixed precision, removes default "px" units';

const regNumericValues =
  /^([-+]?\d*\.?\d+([eE][-+]?\d+)?)(px|pt|pc|mm|cm|m|in|ft|em|ex|%)?$/;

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
 * @param {string} viewBox
 * @param {number} floatPrecision
 * @returns {string}
 */
const roundViewBox = (viewBox, floatPrecision) => {
  const numbers = viewBox.trim().split(/(?:\s,?|,)\s*/g);
  return numbers
    .map((value) => {
      const num = Number(value);
      return Number.isNaN(num) ? value : Number(num.toFixed(floatPrecision));
    })
    .join(' ');
};

/**
 * @param {RegExpExecArray} match
 * @param {number} floatPrecision
 * @returns {{ num: number, units: '' | keyof typeof absoluteLengths }}
 */
const roundWithUnits = (match, floatPrecision) => {
  // round it to the fixed precision
  const num = Number(Number(match[1]).toFixed(floatPrecision));
  /** @type {any} */
  const matchedUnit = match[3] || '';
  return { num, units: matchedUnit };
};

/**
 * Convert absolute values to pixels when that produces a shorter string.
 *
 * @param {RegExpExecArray} match
 * @param {{ num: number, units: '' | keyof typeof absoluteLengths }} rounded
 * @param {number} floatPrecision
 * @returns {{ num: number, units: '' | keyof typeof absoluteLengths }}
 */
const convertAbsoluteToPx = (match, rounded, floatPrecision) => {
  const { units } = rounded;
  if (units === '' || !(units in absoluteLengths)) {
    return rounded;
  }
  const pxNum = Number(
    (absoluteLengths[units] * Number(match[1])).toFixed(floatPrecision),
  );
  if (pxNum.toString().length < match[0].length) {
    return { num: pxNum, units: 'px' };
  }
  return rounded;
};

/**
 * @param {RegExpExecArray} match
 * @param {Required<CleanupNumericValuesParams>} options
 * @returns {string}
 */
const formatNumericValue = (match, options) => {
  const { floatPrecision, leadingZero, defaultPx, convertToPx } = options;
  let rounded = roundWithUnits(match, floatPrecision);

  if (convertToPx) {
    rounded = convertAbsoluteToPx(match, rounded, floatPrecision);
  }
  const { num } = rounded;
  let { units } = rounded;

  // and remove leading zero
  const str = leadingZero ? removeLeadingZero(num) : num.toString();

  // remove default 'px' units
  if (defaultPx && units === 'px') {
    units = '';
  }

  return str + units;
};

/**
 * Round numeric values to the fixed precision, remove default 'px' units.
 *
 * @author Kir Belevich
 *
 * @type {import('../lib/types.js').Plugin<CleanupNumericValuesParams>}
 * @since 0.1.3
 */
export const fn = (_root, params) => {
  const {
    floatPrecision = 3,
    leadingZero = true,
    defaultPx = true,
    convertToPx = true,
  } = params;

  return {
    element: {
      enter: (node) => {
        if (node.attributes.viewBox != null) {
          node.attributes.viewBox = roundViewBox(
            node.attributes.viewBox,
            floatPrecision,
          );
        }

        for (const [name, value] of Object.entries(node.attributes)) {
          // The `version` attribute is a text string and cannot be rounded
          if (name === 'version') {
            continue;
          }

          const match = regNumericValues.exec(value);

          // if attribute value matches regNumericValues
          if (match) {
            node.attributes[name] = formatNumericValue(match, {
              floatPrecision,
              leadingZero,
              defaultPx,
              convertToPx,
            });
          }
        }
      },
    },
  };
};
