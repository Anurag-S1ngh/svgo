import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Command } from 'commander';
import svgo from '../../lib/svgo/coa.js';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg"><g><path d="M10.123456 20.123456L30.987654 40.987654"/></g></svg>';
const BAD_SVG = '<svg><g></svg>';

class ExitSignal extends Error {
  /** @param {number} code */
  constructor(code) {
    super(`exit ${code}`);
    this.code = code;
  }
}

/**
 * @typedef {object} RunResult
 * @property {string} stdout
 * @property {string[]} errors
 * @property {any[][]} logs
 * @property {number | null} exitCode
 * @property {any} error
 */

/**
 * Run the CLI program with console, stdout, stdin and process.exit captured.
 *
 * @param {string[]} args
 * @param {{ stdin?: string, isTTY?: boolean }} [options]
 * @returns {Promise<RunResult>}
 */
async function run(args, options = {}) {
  /** @type {RunResult} */
  const result = {
    stdout: '',
    errors: [],
    logs: [],
    exitCode: null,
    error: null,
  };
  /** @type {any} */
  const proc = process;
  const original = {
    log: console.log,
    error: console.error,
    exit: proc.exit,
    write: proc.stdout.write,
    stdin: Object.getOwnPropertyDescriptor(proc, 'stdin'),
  };
  console.log = (/** @type {any[]} */ ...a) => {
    result.logs.push(a);
  };
  console.error = (/** @type {any[]} */ ...a) => {
    result.errors.push(a.join(' '));
  };
  proc.exit = (/** @type {number} */ code) => {
    result.exitCode = code;
    throw new ExitSignal(code);
  };
  proc.stdout.write = (/** @type {string} */ chunk) => {
    result.stdout += chunk;
    return true;
  };
  /** @type {Record<string, (...a: any[]) => void>} */
  const handlers = {};
  /** @type {any} */
  const fakeStdin = {
    isTTY: options.isTTY === true ? true : undefined,
    on(/** @type {string} */ event, /** @type {any} */ cb) {
      handlers[event] = cb;
      return fakeStdin;
    },
    once(/** @type {string} */ event, /** @type {any} */ cb) {
      queueMicrotask(() => {
        if (handlers.data) {
          handlers.data(options.stdin ?? '');
        }
        cb();
      });
      return fakeStdin;
    },
  };
  Object.defineProperty(proc, 'stdin', {
    value: fakeStdin,
    configurable: true,
  });
  try {
    const program = new Command();
    svgo(program);
    program.exitOverride(() => {});
    await program.parseAsync(['', '', ...args]);
  } catch (error) {
    if (!(error instanceof ExitSignal)) {
      result.error = error;
    }
  } finally {
    console.log = original.log;
    console.error = original.error;
    proc.exit = original.exit;
    proc.stdout.write = original.write;
    if (original.stdin) {
      Object.defineProperty(proc, 'stdin', original.stdin);
    }
  }
  return result;
}

/** @type {string} */
let tmp;

/**
 * @param {string} name
 * @returns {string}
 */
function p(name) {
  return path.join(tmp, name);
}

/**
 * @param {string} name
 * @param {string} [content]
 * @returns {string}
 */
function write(name, content = SVG) {
  const file = p(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

/**
 * @param {string} name
 * @returns {string}
 */
function read(name) {
  return fs.readFileSync(p(name), 'utf8');
}

const OPTIMIZED =
  '<svg xmlns="http://www.w3.org/2000/svg"><path d="m10.123 20.123 20.865 20.865"/></svg>';

describe('nit pin: coa action', () => {
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nit-pin-'));
  });

  afterEach(() => {
    fs.rmSync(tmp, { force: true, recursive: true });
  });

  it('as-is: rejects an unknown --datauri value with exit 1', async () => {
    const r = await run(['-s', SVG, '--datauri', 'bad']);
    expect(r.exitCode).toBe(1);
    expect(r.errors).toEqual([
      "error: option '--datauri' must have one of the following values: 'base64', 'enc' or 'unenc'",
    ]);
    expect(r.stdout).toBe('');
  });

  it('as-is: rejects a non-numeric --indent with exit 1', async () => {
    const r = await run(['-s', SVG, '--pretty', '--indent', 'abc']);
    expect(r.exitCode).toBe(1);
    expect(r.errors).toEqual([
      "error: option '--indent' argument must be an integer number",
    ]);
  });

  it('as-is: rejects an unknown --eol value with exit 1', async () => {
    const r = await run(['-s', SVG, '--eol', 'cr']);
    expect(r.exitCode).toBe(1);
    expect(r.errors).toEqual([
      "error: option '--eol' must have one of the following values: 'lf' or 'crlf'",
    ]);
  });

  it('as-is: rejects a non-numeric --precision with exit 1', async () => {
    const r = await run(['-s', SVG, '-p', 'x']);
    expect(r.exitCode).toBe(1);
    expect(r.errors).toEqual([
      "error: option '-p, --precision' argument must be an integer number",
    ]);
  });

  it('as-is: --show-plugins lists plugins with their presets and returns early', async () => {
    const r = await run(['--show-plugins', '-s', SVG, '--datauri', 'enc']);
    expect(r.error).toBeNull();
    expect(r.exitCode).toBeNull();
    expect(r.stdout).toBe('');
    expect(r.logs).toHaveLength(1);
    const text = String(r.logs[0][0]);
    expect(text.startsWith('Currently available plugins:\n')).toBe(true);
    expect(text).toContain('removeDoctype');
    expect(text).toContain('(preset-default)');
  });

  it('as-is: prints help and exits 0 when nothing is given on a TTY', async () => {
    const r = await run([], { isTTY: true });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain('Usage:');
    expect(r.stdout).toContain('--show-plugins');
  });

  it('as-is: optimizes --string to stdout by default', async () => {
    const r = await run(['-s', SVG]);
    expect(r.error).toBeNull();
    expect(r.stdout).toBe(OPTIMIZED);
    expect(r.logs).toEqual([]);
  });

  it('as-is: --precision is clamped to the range 0..20', async () => {
    const low = await run(['-s', SVG, '-p', '-5']);
    expect(low.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="m10 20 21 21"/></svg>',
    );
    const mid = await run(['-s', SVG, '-p', '1']);
    expect(mid.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M10.1 20.1 31 41"/></svg>',
    );
    const high = await run(['-s', SVG, '-p', '99']);
    expect(high.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="m10 20 21 21"/></svg>',
    );
  });

  it('as-is: --pretty with --indent applies the indent, --indent alone is ignored', async () => {
    const pretty = await run(['-s', SVG, '--pretty', '--indent', '4']);
    expect(pretty.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\n    <path d="m10.123 20.123 20.865 20.865"/>\n</svg>\n',
    );
    const defaultIndent = await run(['-s', SVG, '--pretty']);
    expect(defaultIndent.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\n    <path d="m10.123 20.123 20.865 20.865"/>\n</svg>\n',
    );
    const ignored = await run(['-s', SVG, '--indent', '4']);
    expect(ignored.stdout).toBe(OPTIMIZED);
  });

  it('as-is: --eol and --final-newline are applied to js2svg', async () => {
    const crlf = await run(['-s', SVG, '--pretty', '--eol', 'crlf']);
    expect(crlf.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\r\n    <path d="m10.123 20.123 20.865 20.865"/>\r\n</svg>\r\n',
    );
    const finalNl = await run(['-s', SVG, '--final-newline', '--eol', 'lf']);
    expect(finalNl.stdout).toBe(OPTIMIZED + '\n');
  });

  it('as-is: --multipass is passed through to optimize', async () => {
    const r = await run(['-s', SVG, '--multipass']);
    expect(r.error).toBeNull();
    expect(r.stdout).toBe(OPTIMIZED);
  });

  it('as-is: --config is loaded and merged with CLI js2svg options', async () => {
    write(
      'svgo.config.mjs',
      'export default { js2svg: { pretty: true, indent: 1 }, plugins: [] };\n',
    );
    const plain = await run(['-s', SVG, '--config', p('svgo.config.mjs')]);
    expect(plain.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\n <g>\n  <path d="M10.123456 20.123456L30.987654 40.987654"/>\n </g>\n</svg>\n',
    );
    const crlf = await run([
      '-s',
      SVG,
      '--config',
      p('svgo.config.mjs'),
      '--final-newline',
      '--eol',
      'crlf',
    ]);
    expect(crlf.stdout).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\r\n <g>\r\n  <path d="M10.123456 20.123456L30.987654 40.987654"/>\r\n </g>\r\n</svg>\r\n',
    );
  });

  it('as-is: decodes a data URI passed to --string and re-encodes with --datauri', async () => {
    const encoded =
      'data:image/svg+xml,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>');
    const enc = await run(['-s', encoded, '--datauri', 'enc']);
    expect(enc.stdout).toBe(
      'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E',
    );
    const b64 = await run(['-s', encoded, '--datauri', 'base64']);
    expect(b64.stdout).toBe(
      'data:image/svg+xml;base64,' +
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString(
          'base64',
        ),
    );
    const unenc = await run(['-s', encoded, '--datauri', 'unenc']);
    expect(unenc.stdout).toBe(
      'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
  });

  it('as-is: reads STDIN when input is "-" and writes to stdout', async () => {
    const r = await run(['-i', '-'], { stdin: SVG });
    expect(r.error).toBeNull();
    expect(r.stdout).toBe(OPTIMIZED);
    expect(r.logs).toEqual([]);
  });

  it('as-is: a syntax error is reported through console.error and exit 1', async () => {
    const r = await run(['-s', BAD_SVG]);
    expect(r.exitCode).toBe(1);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain('SvgoParserError');
    expect(r.stdout).toBe('');
  });

  it('as-is: optimizes a file in place and logs stats unless --quiet', async () => {
    write('a.svg');
    const loud = await run([p('a.svg')]);
    expect(loud.error).toBeNull();
    expect(read('a.svg')).toBe(OPTIMIZED);
    expect(loud.logs).toHaveLength(3);
    expect(loud.logs[0]).toEqual(['\na.svg:']);
    expect(String(loud.logs[1][0])).toMatch(/^Done in \d+ ms!$/);
    expect(loud.logs[2][0]).toBe('0.103 KiB');
    expect(loud.logs[2][1]).toBe('-');
    expect(loud.logs[2][3]).toBe('=');
    expect(loud.logs[2][4]).toBe('0.084 KiB');

    write('a.svg');
    const quiet = await run(['-q', p('a.svg')]);
    expect(quiet.logs).toEqual([]);
    expect(read('a.svg')).toBe(OPTIMIZED);
  });

  it('as-is: a single output directory receives every input file by basename', async () => {
    write('in/a.svg');
    write('in/b.svg');
    fs.mkdirSync(p('out'));
    const r = await run([
      '-q',
      '-i',
      p('in/a.svg'),
      p('in/b.svg'),
      '-o',
      p('out'),
    ]);
    expect(r.error).toBeNull();
    expect(read('out/a.svg')).toBe(OPTIMIZED);
    expect(read('out/b.svg')).toBe(OPTIMIZED);
    expect(read('in/a.svg')).toBe(SVG);
  });

  it('as-is: a trailing separator makes a missing output path a directory', async () => {
    write('in/a.svg');
    const r = await run(['-q', p('in/a.svg'), '-o', p('newdir') + path.sep]);
    expect(r.error).toBeNull();
    expect(read('newdir/a.svg')).toBe(OPTIMIZED);
  });

  it('as-is: missing outputs fall back to the matching inputs (in place)', async () => {
    write('in/a.svg');
    write('in/b.svg');
    const r = await run([
      '-q',
      '-i',
      p('in/a.svg'),
      p('in/b.svg'),
      '-o',
      p('out/a.svg'),
    ]);
    expect(r.error).toBeNull();
    expect(read('out/a.svg')).toBe(OPTIMIZED);
    expect(read('in/b.svg')).toBe(OPTIMIZED);
    expect(read('in/a.svg')).toBe(SVG);
  });

  it('as-is: an existing directory in the output list receives the file by input name', async () => {
    write('in/a.svg');
    write('in/b.svg');
    fs.mkdirSync(p('d1'));
    fs.mkdirSync(p('d2'));
    const r = await run([
      '-q',
      '-i',
      p('in/a.svg'),
      p('in/b.svg'),
      '-o',
      p('d1'),
      p('d2'),
    ]);
    expect(r.error).toBeNull();
    expect(read('d1/a.svg')).toBe(OPTIMIZED);
    expect(read('d2/b.svg')).toBe(OPTIMIZED);
  });

  it('as-is: an input directory is optimized as a folder, output "-" stays plain', async () => {
    write('in/a.svg');
    write('in/readme.txt', 'text');
    const r = await run(['-q', p('in'), '-o', p('out')]);
    expect(r.error).toBeNull();
    expect(read('out/a.svg')).toBe(OPTIMIZED);
    expect(fs.existsSync(p('out/readme.txt'))).toBe(false);
  });

  it('as-is: --folder processes only top-level *.svg (case-insensitive) unless --recursive', async () => {
    write('in/a.svg');
    write('in/B.SVG');
    write('in/skip.txt', 'x');
    write('in/sub/c.svg');
    const r = await run(['-f', p('in'), '-o', p('out')]);
    expect(r.error).toBeNull();
    expect(r.logs[0]).toEqual([`Processing directory '${p('in')}':\n`]);
    expect(fs.readdirSync(p('out')).sort()).toEqual(['B.SVG', 'a.svg']);
    expect(read('out/a.svg')).toBe(OPTIMIZED);
  });

  it('as-is: --folder --recursive descends into subfolders and honours --exclude', async () => {
    write('in/a.svg');
    write('in/skipme.svg');
    write('in/sub/c.svg');
    write('in/sub/deep/d.svg');
    write('in/sub/deep/nope.svg');
    const r = await run([
      '-q',
      '-r',
      '-f',
      p('in'),
      '-o',
      p('out'),
      '--exclude',
      '^skipme',
      'nope',
    ]);
    expect(r.error).toBeNull();
    expect(r.logs).toEqual([]);
    expect(fs.existsSync(p('out/a.svg'))).toBe(true);
    expect(fs.existsSync(p('out/skipme.svg'))).toBe(false);
    expect(read('out/sub/c.svg')).toBe(OPTIMIZED);
    expect(read('out/sub/deep/d.svg')).toBe(OPTIMIZED);
    expect(fs.existsSync(p('out/sub/deep/nope.svg'))).toBe(false);
  });

  it('as-is: --folder without --output rewrites files in place', async () => {
    write('in/a.svg');
    const r = await run(['-q', '-f', p('in')]);
    expect(r.error).toBeNull();
    expect(read('in/a.svg')).toBe(OPTIMIZED);
  });

  it('as-is: --folder with no svg files rejects', async () => {
    write('in/readme.txt', 'x');
    const r = await run(['-q', '-f', p('in')]);
    expect(r.error).toBeInstanceOf(Error);
    expect(r.error.message).toBe(
      `No SVG files have been found in '${p('in')}' directory.`,
    );
  });

  it('as-is: a missing input file rejects with a friendly message', async () => {
    const r = await run(['-q', p('missing.svg')]);
    expect(r.error.message).toBe(
      `Error: no such file or directory '${p('missing.svg')}'.`,
    );
  });

  it('as-is: an output below a regular file rejects with a not-a-directory message', async () => {
    write('in/a.svg');
    write('plain.txt', 'x');
    const out = path.join(p('plain.txt'), 'sub', 'out.svg');
    const r = await run(['-q', p('in/a.svg'), '-o', out]);
    expect(r.error.message).toBe(`Error: output '${out}' is not a directory.`);
  });
});
