import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PassThrough } from 'stream';
import { Command } from 'commander';
import svgo from '../../lib/svgo/coa.js';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg"><g><path d="M1.23456 2.3456L10.98765 10"/></g><!-- c --></svg>';
const SVG_PLAIN = '<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>';

/**
 * @param {ReadonlyArray<string>} args
 * @returns {Promise<Command>}
 */
function runProgram(args) {
  const program = new Command();
  svgo(program);
  program.exitOverride();
  program.configureOutput({ writeOut: () => {}, writeErr: () => {} });
  return program.parseAsync(['', '', ...args]);
}

describe('coa action (pin)', () => {
  /** @type {string} */
  let tmp;
  /** @type {any} */
  let logSpy;
  /** @type {any} */
  let errSpy;
  /** @type {any} */
  let outSpy;
  /** @type {any} */
  let exitSpy;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nit-pin-'));
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    outSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error('exit:' + code);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tmp, { force: true, recursive: true });
  });

  /**
   * @param {string} name
   * @param {string} content
   * @returns {string}
   */
  function write(name, content) {
    const file = path.join(tmp, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  }

  /**
   * @param {ReadonlyArray<string>} args
   * @returns {Promise<string>} what was written to stdout
   */
  async function runToStdout(args) {
    await runProgram(args);
    return outSpy.mock.calls.map((/** @type {any[]} */ c) => c[0]).join('');
  }

  it('as-is: invalid --datauri value prints error and exits 1', async () => {
    await expect(
      runProgram(['--datauri', 'bogus', '--string', SVG]),
    ).rejects.toThrow('exit:1');
    expect(errSpy).toHaveBeenCalledWith(
      "error: option '--datauri' must have one of the following values: 'base64', 'enc' or 'unenc'",
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('as-is: valid --datauri formats are accepted and encode output', async () => {
    expect(
      await runToStdout(['--datauri', 'base64', '--string', SVG_PLAIN, '-q']),
    ).toBe(
      'data:image/svg+xml;base64,' +
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString(
          'base64',
        ),
    );
    outSpy.mockClear();
    expect(
      await runToStdout(['--datauri', 'unenc', '--string', SVG_PLAIN, '-q']),
    ).toBe('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>');
    outSpy.mockClear();
    expect(
      await runToStdout(['--datauri', 'enc', '--string', SVG_PLAIN, '-q']),
    ).toBe(
      'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E',
    );
  });

  it('as-is: non-numeric --indent prints error and exits 1', async () => {
    await expect(
      runProgram(['--indent', 'abc', '--string', SVG]),
    ).rejects.toThrow('exit:1');
    expect(errSpy).toHaveBeenCalledWith(
      "error: option '--indent' argument must be an integer number",
    );
  });

  it('as-is: --indent with --pretty changes indentation', async () => {
    expect(
      await runToStdout(['--pretty', '--indent', '4', '--string', SVG, '-q']),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\n    <path d="M1.235 2.346 10.988 10"/>\n</svg>\n',
    );
  });

  it('as-is: --indent without --pretty is parsed but has no effect', async () => {
    expect(
      await runToStdout(['--indent', '4', '--string', SVG_PLAIN, '-q']),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  it('as-is: invalid --eol prints error and exits 1', async () => {
    await expect(runProgram(['--eol', 'cr', '--string', SVG])).rejects.toThrow(
      'exit:1',
    );
    expect(errSpy).toHaveBeenCalledWith(
      "error: option '--eol' must have one of the following values: 'lf' or 'crlf'",
    );
  });

  it('as-is: --eol crlf with --pretty and --final-newline', async () => {
    expect(
      await runToStdout([
        '--eol',
        'crlf',
        '--pretty',
        '--final-newline',
        '--string',
        SVG,
        '-q',
      ]),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\r\n    <path d="M1.235 2.346 10.988 10"/>\r\n</svg>\r\n',
    );
  });

  it('as-is: --final-newline alone appends a newline', async () => {
    expect(
      await runToStdout(['--final-newline', '--string', SVG_PLAIN, '-q']),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>\n');
  });

  it('as-is: --show-plugins lists plugins and returns without processing', async () => {
    await runProgram(['--show-plugins', '--string', SVG]);
    expect(logSpy).toHaveBeenCalledTimes(1);
    const text = logSpy.mock.calls[0][0];
    expect(text.startsWith('Currently available plugins:\n')).toBe(true);
    expect(text).toContain('removeDoctype');
    expect(text).toContain('(preset-default)');
    expect(outSpy).not.toHaveBeenCalled();
  });

  it('as-is: no input on a TTY shows help via command.help()', async () => {
    Object.defineProperty(process.stdin, 'isTTY', {
      value: true,
      configurable: true,
    });
    try {
      await expect(runProgram([])).rejects.toMatchObject({
        code: 'commander.help',
        exitCode: 0,
      });
    } finally {
      Object.defineProperty(process.stdin, 'isTTY', {
        value: undefined,
        configurable: true,
      });
    }
  });

  it('as-is: --precision clamps and parses values', async () => {
    expect(await runToStdout(['--precision', '1', '--string', SVG, '-q'])).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1.2 2.3 11 10"/></svg>',
    );
    outSpy.mockClear();
    expect(
      await runToStdout(['--precision', '-5', '--string', SVG, '-q']),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="m1 2 10 8"/></svg>',
    );
    outSpy.mockClear();
    expect(
      await runToStdout(['--precision', '99', '--string', SVG, '-q']),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="m1 2 10 8"/></svg>',
    );
  });

  it('as-is: non-numeric --precision prints error and exits 1', async () => {
    await expect(
      runProgram(['--precision', 'x', '--string', SVG]),
    ).rejects.toThrow('exit:1');
    expect(errSpy).toHaveBeenCalledWith(
      "error: option '-p, --precision' argument must be an integer number",
    );
  });

  it('as-is: --config file is loaded and cli flags are merged into it', async () => {
    const cfg = write(
      'svgo.config.mjs',
      'export default { js2svg: { pretty: true, indent: 1 }, floatPrecision: 4 };',
    );
    expect(
      await runToStdout([
        '--config',
        cfg,
        '--string',
        SVG,
        '-q',
        '--final-newline',
      ]),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg">\n <path d="M1.2346 2.3456 10.9876 10"/>\n</svg>\n',
    );
  });

  it('as-is: --multipass is passed through to optimize', async () => {
    expect(
      await runToStdout([
        '--multipass',
        '--string',
        '<svg xmlns="http://www.w3.org/2000/svg"><g><g><path d="M0 0h10"/></g></g></svg>',
        '-q',
      ]),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10"/></svg>');
  });

  it('as-is: --string defaults output to stdout and decodes datauri input', async () => {
    const encoded = 'data:image/svg+xml,' + encodeURIComponent(SVG_PLAIN);
    expect(await runToStdout(['--string', encoded, '-q'])).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('as-is: files without --output are overwritten in place and stats are logged', async () => {
    const file = write('a.svg', SVG_PLAIN);
    await runProgram([file]);
    expect(fs.readFileSync(file, 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    const lines = logSpy.mock.calls.map((/** @type {any[]} */ c) => c[0]);
    expect(lines[0]).toBe(`\n${path.basename(file)}:`);
    expect(lines[1]).toMatch(/^Done in \d+ ms!$/);
    expect(logSpy.mock.calls[2][1]).toBe('-');
    expect(logSpy.mock.calls[2][3]).toBe('=');
  });

  it('as-is: output larger than input shows "+" profit marker', async () => {
    const file = write('b.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    const out = path.join(tmp, 'out', 'b.svg');
    await runProgram(['-i', file, '-o', out, '--pretty', '--final-newline']);
    const call = logSpy.mock.calls.find(
      (/** @type {any[]} */ c) => c.length === 5,
    );
    expect(call[1]).toBe('+');
    expect(fs.readFileSync(out, 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
    );
  });

  it('as-is: --output "-" with input file writes to stdout without stats', async () => {
    const file = write('c.svg', SVG_PLAIN);
    expect(await runToStdout(['-i', file, '-o', '-'])).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(logSpy).not.toHaveBeenCalled();
    expect(fs.readFileSync(file, 'utf8')).toBe(SVG_PLAIN);
  });

  it('as-is: single --output directory receives every input by basename', async () => {
    const a = write('in/a.svg', SVG_PLAIN);
    const b = write('in/b.svg', SVG_PLAIN);
    const dir = path.join(tmp, 'outdir');
    fs.mkdirSync(dir);
    await runProgram(['-i', a, b, '-o', dir, '-q']);
    expect(fs.readdirSync(dir).sort()).toEqual(['a.svg', 'b.svg']);
    expect(fs.readFileSync(path.join(dir, 'a.svg'), 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(fs.readFileSync(a, 'utf8')).toBe(SVG_PLAIN);
  });

  it('as-is: directory input with single --output dir is optimized in place', async () => {
    const a = write('in2/a.svg', SVG_PLAIN);
    const inDir = path.dirname(a);
    const dir = path.join(tmp, 'outdir2');
    fs.mkdirSync(dir);
    await runProgram(['-i', inDir, '-o', dir, '-q']);
    expect(fs.readFileSync(a, 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('as-is: fewer outputs than inputs fall back to input paths for the rest', async () => {
    const a = write('d/a.svg', SVG_PLAIN);
    const b = write('d/b.svg', SVG_PLAIN);
    const outA = path.join(tmp, 'o', 'a.svg');
    await runProgram(['-i', a, b, '-o', outA, '-q']);
    expect(fs.readFileSync(outA, 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(fs.readFileSync(a, 'utf8')).toBe(SVG_PLAIN);
    expect(fs.readFileSync(b, 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
  });

  it('as-is: --folder optimizes svgs, honours --exclude, ignores subfolders', async () => {
    write('f/a.svg', SVG_PLAIN);
    write('f/skip.svg', SVG_PLAIN);
    write('f/note.txt', SVG_PLAIN);
    write('f/sub/c.svg', SVG_PLAIN);
    const out = path.join(tmp, 'fout');
    await runProgram([
      '-f',
      path.join(tmp, 'f'),
      '-o',
      out,
      '--exclude',
      '^skip',
    ]);
    expect(fs.readdirSync(out)).toEqual(['a.svg']);
    expect(logSpy.mock.calls[0][0]).toBe(
      `Processing directory '${path.join(tmp, 'f')}':\n`,
    );
  });

  it('as-is: --folder with --recursive mirrors subfolders; folder defaults to in-place', async () => {
    write('r/a.svg', SVG_PLAIN);
    write('r/sub/c.svg', SVG_PLAIN);
    await runProgram(['-f', path.join(tmp, 'r'), '-r', '-q']);
    expect(fs.readFileSync(path.join(tmp, 'r/a.svg'), 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(fs.readFileSync(path.join(tmp, 'r/sub/c.svg'), 'utf8')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
  });

  it('as-is: --folder with no svg files rejects', async () => {
    fs.mkdirSync(path.join(tmp, 'empty'));
    await expect(
      runProgram(['-f', path.join(tmp, 'empty'), '-q']),
    ).rejects.toThrow(
      `No SVG files have been found in '${path.join(tmp, 'empty')}' directory.`,
    );
  });

  it('as-is: missing input file rejects with friendly message', async () => {
    const missing = path.join(tmp, 'nope.svg');
    await expect(runProgram(['-i', missing, '-q'])).rejects.toThrow(
      `Error: no such file or directory '${missing}'.`,
    );
  });

  it('as-is: output under a regular file rejects with not-a-directory text', async () => {
    const file = write('e.svg', SVG_PLAIN);
    const blocker = write('blocker', 'x');
    await expect(
      runProgram(['-i', file, '-o', path.join(blocker, 'x.svg'), '-q']),
    ).rejects.toThrow();
  });

  it('as-is: invalid SVG logs a parser error and exits 1', async () => {
    await expect(runProgram(['--string', '<svg><g></svg>'])).rejects.toThrow(
      'exit:1',
    );
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0][0]).toContain('SvgoParserError');
  });

  it('as-is: "-" input reads STDIN and writes to STDOUT', async () => {
    const stdin = new PassThrough();
    const original = Object.getOwnPropertyDescriptor(process, 'stdin');
    Object.defineProperty(process, 'stdin', {
      value: stdin,
      configurable: true,
    });
    try {
      const pending = runProgram(['-i', '-', '-q']);
      setImmediate(() => {
        stdin.write(SVG_PLAIN);
        stdin.end();
      });
      await pending;
    } finally {
      if (original) {
        Object.defineProperty(process, 'stdin', original);
      }
    }
    expect(outSpy.mock.calls.map((/** @type {any[]} */ c) => c[0])).toEqual([
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    ]);
  });

  it('as-is: --folder and input files are both processed in one run', async () => {
    write('g/a.svg', SVG_PLAIN);
    const single = write('h.svg', SVG_PLAIN);
    const out = path.join(tmp, 'gout');
    await runProgram([
      '-f',
      path.join(tmp, 'g'),
      '-o',
      out,
      '-i',
      single,
      '-q',
    ]);
    expect(fs.readdirSync(out).sort()).toEqual(['a.svg', 'h.svg']);
    expect(fs.readFileSync(single, 'utf8')).toBe(SVG_PLAIN);
  });
});
