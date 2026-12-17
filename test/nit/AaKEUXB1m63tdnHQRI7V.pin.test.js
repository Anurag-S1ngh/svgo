import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} input
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (input, params) =>
  optimize(input, {
    plugins: [{ name: 'cleanupIds', params }],
  }).data;

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = `${NS} xmlns:xlink="http://www.w3.org/1999/xlink"`;

const basic =
  `<svg ${XLINK}><defs><linearGradient id="grad"/><path id="unused"/></defs>` +
  `<rect id="box" fill="url(#grad)"/><use xlink:href="#box"/></svg>`;

describe('cleanupIds root exit pin', () => {
  it('as-is: minifies referenced ids and removes unreferenced ones by default', () => {
    expect(run(basic)).toBe(
      `<svg ${XLINK}><defs><linearGradient id="a"/><path/></defs>` +
        `<rect id="b" fill="url(#a)"/><use xlink:href="#b"/></svg>`,
    );
  });

  it('as-is: minify=false keeps referenced ids but still removes unused', () => {
    expect(run(basic, { minify: false })).toBe(
      `<svg ${XLINK}><defs><linearGradient id="grad"/><path/></defs>` +
        `<rect id="box" fill="url(#grad)"/><use xlink:href="#box"/></svg>`,
    );
  });

  it('as-is: remove=false keeps unused ids but minifies referenced', () => {
    expect(run(basic, { remove: false })).toBe(
      `<svg ${XLINK}><defs><linearGradient id="a"/><path id="unused"/></defs>` +
        `<rect id="b" fill="url(#a)"/><use xlink:href="#b"/></svg>`,
    );
  });

  it('as-is: minify=false and remove=false leaves the document untouched', () => {
    expect(run(basic, { minify: false, remove: false })).toBe(basic);
  });

  it('as-is: preserve array protects ids from minify and removal', () => {
    expect(run(basic, { preserve: ['grad', 'unused'] })).toBe(
      `<svg ${XLINK}><defs><linearGradient id="grad"/><path id="unused"/></defs>` +
        `<rect id="a" fill="url(#grad)"/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: preserve accepts a single string', () => {
    expect(run(basic, { preserve: 'unused' })).toBe(
      `<svg ${XLINK}><defs><linearGradient id="a"/><path id="unused"/></defs>` +
        `<rect id="b" fill="url(#a)"/><use xlink:href="#b"/></svg>`,
    );
  });

  it('as-is: preservePrefixes array protects matching ids', () => {
    const input =
      `<svg ${XLINK}><path id="keep_a"/><path id="keep_b"/><path id="drop"/>` +
      `<use xlink:href="#keep_a"/><use xlink:href="#drop"/></svg>`;
    expect(run(input, { preservePrefixes: ['keep_'] })).toBe(
      `<svg ${XLINK}><path id="keep_a"/><path id="keep_b"/><path id="a"/>` +
        `<use xlink:href="#keep_a"/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: preservePrefixes accepts a single string', () => {
    const input =
      `<svg ${XLINK}><path id="keep_a"/><path id="drop"/>` +
      `<use xlink:href="#keep_a"/></svg>`;
    expect(run(input, { preservePrefixes: 'keep_' })).toBe(
      `<svg ${XLINK}><path id="keep_a"/><path/><use xlink:href="#keep_a"/></svg>`,
    );
  });

  it('as-is: generated ids skip preserved ids', () => {
    const input =
      `<svg ${XLINK}><path id="one"/><path id="two"/>` +
      `<use xlink:href="#one"/><use xlink:href="#two"/></svg>`;
    expect(run(input, { preserve: ['a', 'b'] })).toBe(
      `<svg ${XLINK}><path id="c"/><path id="d"/>` +
        `<use xlink:href="#c"/><use xlink:href="#d"/></svg>`,
    );
  });

  it('as-is: generated ids skip preserved prefixes', () => {
    const input = `<svg ${XLINK}><path id="one"/><use xlink:href="#one"/></svg>`;
    expect(run(input, { preservePrefixes: ['a'] })).toBe(
      `<svg ${XLINK}><path id="b"/><use xlink:href="#b"/></svg>`,
    );
  });

  it('as-is: generated ids skip ids referenced without a matching node', () => {
    const input =
      `<svg ${XLINK}><path id="one"/><use xlink:href="#one"/>` +
      `<use xlink:href="#a"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${XLINK}><path id="b"/><use xlink:href="#b"/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: references to missing ids are left alone', () => {
    const input = `<svg ${XLINK}><path fill="url(#nope)"/><use xlink:href="#nope"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: begin attribute references are rewritten', () => {
    const input =
      `<svg ${XLINK}><rect id="trigger"/>` +
      `<animate begin="trigger.click" attributeName="x"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${XLINK}><rect id="a"/><animate begin="a.click" attributeName="x"/></svg>`,
    );
  });

  it('as-is: duplicate ids are dropped from later elements', () => {
    const input =
      `<svg ${XLINK}><path id="dup"/><path id="dup"/>` +
      `<use xlink:href="#dup"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${XLINK}><path id="a"/><path/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: percent-encoded references are replaced', () => {
    const input = `<svg ${XLINK}><path id="a b"/><use xlink:href="#a%20b"/></svg>`;
    expect(run(input)).toBe(
      `<svg ${XLINK}><path id="a"/><use xlink:href="#a"/></svg>`,
    );
  });

  it('as-is: style element with content deoptimizes everything', () => {
    const input = `<svg ${XLINK}><style>.a{}</style><path id="x"/><use xlink:href="#x"/><path id="y"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: script element deoptimizes everything', () => {
    const input = `<svg ${XLINK}><script>1</script><path id="x"/><use xlink:href="#x"/><path id="y"/></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: force=true optimizes even with a style element', () => {
    const input = `<svg ${XLINK}><style>.a{}</style><path id="x"/><use xlink:href="#x"/><path id="y"/></svg>`;
    expect(run(input, { force: true })).toBe(
      `<svg ${XLINK}><style>.a{}</style><path id="a"/><use xlink:href="#a"/><path/></svg>`,
    );
  });

  it('as-is: svg consisting only of defs is skipped', () => {
    const input = `<svg ${XLINK}><defs><path id="x"/><use xlink:href="#x"/></defs></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: force=true processes svg consisting only of defs', () => {
    const input = `<svg ${XLINK}><defs><path id="x"/><use xlink:href="#x"/></defs></svg>`;
    expect(run(input, { force: true })).toBe(
      `<svg ${XLINK}><defs><path id="a"/><use xlink:href="#a"/></defs></svg>`,
    );
  });

  it('as-is: generates two-character ids after 52 referenced ids', () => {
    const count = 54;
    let body = '';
    for (let i = 0; i < count; i++) {
      body += `<path id="id${i}"/><use xlink:href="#id${i}"/>`;
    }
    const output = run(`<svg ${XLINK}>${body}</svg>`);
    expect(output).toContain('<path id="a"/><use xlink:href="#a"/>');
    expect(output).toContain('<path id="Z"/><use xlink:href="#Z"/>');
    expect(output).toContain('<path id="aa"/><use xlink:href="#aa"/>');
    expect(output).toContain('<path id="ab"/><use xlink:href="#ab"/>');
    expect(output).not.toContain('id0');
  });

  it('as-is: svg without any ids is unchanged', () => {
    const input = `<svg ${XLINK}><path d="M0 0"/></svg>`;
    expect(run(input)).toBe(input);
  });
});
