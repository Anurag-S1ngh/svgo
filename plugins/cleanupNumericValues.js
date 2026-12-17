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
 * @param {string} units
 * @param {number} floatPrecision
 * @returns {number | null} pixel value when it is shorter than the original
 */
const convertLengthToPx = (match, units, floatPrecision) => {
  if (units === '' || !(units in absoluteLengths)) {
    return null;
  }
  const pxNum = Number(
    (
      absoluteLengths[/** @type {keyof typeof absoluteLengths} */ (units)] *
      Number(match[1])
    ).toFixed(floatPrecision),
  );
  return pxNum.toString().length < match[0].length ? pxNum : null;
};

/**
 * @param {RegExpExecArray} match
 * @param {Required<CleanupNumericValuesParams>} options
 * @returns {string}
 */
const formatNumericValue = (match, options) => {
  const { floatPrecision, leadingZero, defaultPx, convertToPx } = options;
  // round it to the fixed precision
  let num = Number(Number(match[1]).toFixed(floatPrecision));
  /** @type {string} */
  let units = match[3] || '';

  // convert absolute values to pixels
  if (convertToPx) {
    const pxNum = convertLengthToPx(match, units, floatPrecision);
    if (pxNum !== null) {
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
