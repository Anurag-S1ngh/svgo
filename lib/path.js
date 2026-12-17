/**
 * @fileoverview Based on https://www.w3.org/TR/SVG11/paths.html#PathDataBNF.
 */

import { removeLeadingZero, toFixed } from './svgo/tools.js';

/**
 * @typedef {'none' | 'sign' | 'whole' | 'decimal_point' | 'decimal' | 'e' | 'exponent_sign' | 'exponent'} ReadNumberState
 *
 * @typedef StringifyPathDataOptions
 * @property {ReadonlyArray<import('./types.js').PathDataItem>} pathData
 * @property {number=} precision
 * @property {boolean=} disableSpaceAfterFlags
 */

const argsCountPerCommand = {
  M: 2,
  m: 2,
  Z: 0,
  z: 0,
  L: 2,
  l: 2,
  H: 1,
  h: 1,
  V: 1,
  v: 1,
  C: 6,
  c: 6,
  S: 4,
  s: 4,
  Q: 4,
  q: 4,
  T: 2,
  t: 2,
  A: 7,
  a: 7,
};

/**
 * @param {string} c
 * @returns {c is import('./types.js').PathDataCommand}
 */
const isCommand = (c) => {
  return c in argsCountPerCommand;
};

/**
 * @param {string} c
 * @returns {boolean}
 */
const isWhiteSpace = (c) => {
  return c === ' ' || c === '\t' || c === '\r' || c === '\n';
};

/**
 * @param {string} c
 * @returns {boolean}
 */
const isDigit = (c) => {
  const codePoint = c.codePointAt(0);
  if (codePoint == null) {
    return false;
  }
  return 48 <= codePoint && codePoint <= 57;
};

/**
 * @param {string} string
 * @param {number} cursor
 * @returns {[number, ?number]}
 */
const readNumber = (string, cursor) => {
  let i = cursor;
  let value = '';
  /** @type {ReadNumberState} */
  let state = 'none';
  for (; i < string.length; i += 1) {
    const c = string[i];
    if (c === '+' || c === '-') {
      if (state === 'none') {
        state = 'sign';
        value += c;
        continue;
      }
      if (state === 'e') {
        state = 'exponent_sign';
        value += c;
        continue;
      }
    }
    if (isDigit(c)) {
      if (state === 'none' || state === 'sign' || state === 'whole') {
        state = 'whole';
        value += c;
        continue;
      }
      if (state === 'decimal_point' || state === 'decimal') {
        state = 'decimal';
        value += c;
        continue;
      }
      if (state === 'e' || state === 'exponent_sign' || state === 'exponent') {
        state = 'exponent';
        value += c;
        continue;
      }
    }
    if (c === '.') {
      if (state === 'none' || state === 'sign' || state === 'whole') {
        state = 'decimal_point';
        value += c;
        continue;
      }
    }
    if (c === 'E' || c == 'e') {
      if (
        state === 'whole' ||
        state === 'decimal_point' ||
        state === 'decimal'
      ) {
        state = 'e';
        value += c;
        continue;
      }
    }
    break;
  }
  const number = Number.parseFloat(value);
  if (Number.isNaN(number)) {
    return [cursor, null];
  } else {
    // step back to delegate iteration to parent loop
    return [i - 1, number];
  }
};

/**
 * @typedef {object} ParserState
 * @property {import('./types.js').PathDataItem[]} pathData
 * @property {?import('./types.js').PathDataCommand} command
 * @property {number[]} args
 * @property {number} argsCount
 * @property {boolean} canHaveComma
 * @property {boolean} hadComma
 */

/**
 * @param {string} command
 * @returns {boolean}
 */
const isArcCommand = (command) => {
  return command === 'A' || command === 'a';
};

/**
 * Allow comma only between arguments.
 *
 * @param {ParserState} state
 * @returns {boolean} false when parsing should stop
 */
const consumeComma = (state) => {
  if (state.hadComma) {
    return false;
  }
  state.hadComma = true;
  return true;
};

/**
 * @param {ParserState} state
 * @param {import('./types.js').PathDataCommand} c
 * @returns {boolean} false when parsing should stop
 */
const startCommand = (state, c) => {
  if (state.hadComma) {
    return false;
  }
  if (state.command == null) {
    // moveto should be leading command
    if (c !== 'M' && c !== 'm') {
      return false;
    }
  } else if (state.args.length !== 0) {
    // stop if previous command arguments are not flushed
    return false;
  }
  state.command = c;
  state.args = [];
  state.argsCount = argsCountPerCommand[c];
  state.canHaveComma = false;
  // flush command without arguments
  if (state.argsCount === 0) {
    state.pathData.push({ command: c, args: state.args });
  }
  return true;
};

/**
 * @param {string} string
 * @param {number} cursor
 * @param {number} position
 * @returns {[number, ?number]}
 */
const readArcArgument = (string, cursor, position) => {
  if (position === 3 || position === 4) {
    // read flags
    const c = string.charAt(cursor);
    if (c === '0') {
      return [cursor, 0];
    }
    if (c === '1') {
      return [cursor, 1];
    }
    return [cursor, null];
  }
  if (position === 0 || position === 1 || position === 2) {
    return readNumber(string, cursor);
  }
  if (position === 5 || position === 6) {
    return readNumber(string, cursor);
  }
  return [cursor, null];
};

/**
 * @param {ParserState} state
 * @returns {void}
 */
const flushArguments = (state) => {
  const { command, args } = state;
  if (command == null) {
    return;
  }
  if (isArcCommand(command)) {
    args[0] = Math.abs(args[0]);
    args[1] = Math.abs(args[1]);
  }
  state.pathData.push({ command, args });
  // subsequent moveto coordinates are treated as implicit lineto commands
  if (command === 'M') {
    state.command = 'L';
  }
  if (command === 'm') {
    state.command = 'l';
  }
  state.args = [];
};

/**
 * @param {ParserState} state
 * @param {number} number
 * @returns {void}
 */
const pushArgument = (state, number) => {
  state.args.push(number);
  state.canHaveComma = true;
  state.hadComma = false;
};

/**
 * @param {ParserState} state
 * @param {string} string
 * @param {number} i
 * @returns {number | null} cursor to continue from or null to stop
 */
const parseToken = (state, string, i) => {
  const c = string.charAt(i);
  if (isWhiteSpace(c)) {
    return i;
  }
  if (state.canHaveComma && c === ',') {
    return consumeComma(state) ? i : null;
  }
  if (isCommand(c)) {
    return startCommand(state, c) ? i : null;
  }
  // avoid parsing arguments if no command detected
  if (state.command == null) {
    return null;
  }
  // read next argument
  const [newCursor, number] = isArcCommand(state.command)
    ? readArcArgument(string, i, state.args.length)
    : readNumber(string, i);
  if (number == null) {
    return null;
  }
  pushArgument(state, number);
  // flush arguments when necessary count is reached
  if (state.args.length === state.argsCount) {
    flushArguments(state);
  }
  return newCursor;
};

/**
 * @param {string} string
 * @returns {import('./types.js').PathDataItem[]}
 */
export const parsePathData = (string) => {
  /** @type {ParserState} */
  const state = {
    pathData: [],
    command: null,
    args: [],
    argsCount: 0,
    canHaveComma: false,
    hadComma: false,
  };
  for (let i = 0; i < string.length; i += 1) {
    const next = parseToken(state, string, i);
    if (next === null) {
      break;
    }
    i = next;
  }
  return state.pathData;
};

/**
 * @param {number} number
 * @param {number=} precision
 * @returns {{ roundedStr: string, rounded: number }}
 */
const roundAndStringify = (number, precision) => {
  if (precision != null) {
    number = toFixed(number, precision);
  }

  return {
    roundedStr: removeLeadingZero(number),
    rounded: number,
  };
};

/**
 * Elliptical arc large-arc and sweep flags are rendered with spaces
 * because many non-browser environments are not able to parse such paths
 *
 * @param {string} command
 * @param {ReadonlyArray<number>} args
 * @param {number=} precision
 * @param {boolean=} disableSpaceAfterFlags
 * @returns {string}
 */
const stringifyArgs = (command, args, precision, disableSpaceAfterFlags) => {
  let result = '';
  let previous;

  for (let i = 0; i < args.length; i++) {
    const { roundedStr, rounded } = roundAndStringify(args[i], precision);
    if (
      disableSpaceAfterFlags &&
      (command === 'A' || command === 'a') &&
      // consider combined arcs
      (i % 7 === 4 || i % 7 === 5)
    ) {
      result += roundedStr;
    } else if (i === 0 || rounded < 0) {
      // avoid space before first and negative numbers
      result += roundedStr;
    } else if (!Number.isInteger(previous) && !isDigit(roundedStr[0])) {
      // remove space before decimal with zero whole
      // only when previous number is also decimal
      result += roundedStr;
    } else {
      result += ` ${roundedStr}`;
    }
    previous = rounded;
  }

  return result;
};

/**
 * @param {StringifyPathDataOptions} options
 * @returns {string}
 */
export const stringifyPathData = ({
  pathData,
  precision,
  disableSpaceAfterFlags,
}) => {
  if (pathData.length === 1) {
    const { command, args } = pathData[0];
    return (
      command + stringifyArgs(command, args, precision, disableSpaceAfterFlags)
    );
  }

  let result = '';
  let prev = { ...pathData[0] };

  // match leading moveto with following lineto
  if (pathData[1].command === 'L') {
    prev.command = 'M';
  } else if (pathData[1].command === 'l') {
    prev.command = 'm';
  }

  for (let i = 1; i < pathData.length; i++) {
    const { command, args } = pathData[i];
    if (
      (prev.command === command &&
        prev.command !== 'M' &&
        prev.command !== 'm') ||
      // combine matching moveto and lineto sequences
      (prev.command === 'M' && command === 'L') ||
      (prev.command === 'm' && command === 'l')
    ) {
      prev.args = [...prev.args, ...args];
      if (i === pathData.length - 1) {
        result +=
          prev.command +
          stringifyArgs(
            prev.command,
            prev.args,
            precision,
            disableSpaceAfterFlags,
          );
      }
    } else {
      result +=
        prev.command +
        stringifyArgs(
          prev.command,
          prev.args,
          precision,
          disableSpaceAfterFlags,
        );

      if (i === pathData.length - 1) {
        result +=
          command +
          stringifyArgs(command, args, precision, disableSpaceAfterFlags);
      } else {
        prev = { command, args };
      }
    }
  }

  return result;
};
