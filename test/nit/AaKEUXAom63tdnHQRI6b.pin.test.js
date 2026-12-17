import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const FILTER = '<filter id="f"/>';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: ['cleanupEnableBackground'] }).data;

/**
 * @param {string} attrs
 * @param {string} [body]
 * @returns {string}
 */
const svg = (attrs, body = '') =>
  body ? `<svg ${NS}${attrs}>${body}</svg>` : `<svg ${NS}${attrs}/>`;

describe('cleanupEnableBackground pins', () => {
  describe('without filter', () => {
    it('as-is: removes enable-background attribute on every element', () => {
      expect(
        run(
          svg(
            ' enable-background="new 0 0 10 10" width="10" height="10"',
            '<g enable-background="new 0 0 1 1"/>',
          ),
        ),
      ).toBe(svg(' width="10" height="10"', '<g/>'));
    });

    it('as-is: removes enable-background declaration and keeps other style', () => {
      expect(
        run(svg(' style="enable-background:new 0 0 10 10;fill:red"')),
      ).toBe(svg(' style="fill:red"'));
    });

    it('as-is: removes style attribute when only enable-background was in it', () => {
      expect(run(svg(' style="enable-background:new 0 0 10 10"'))).toBe(
        svg(''),
      );
    });

    it('as-is: keeps only the last duplicate declaration, then removes it', () => {
      expect(
        run(
          svg(
            ' style="enable-background:new 0 0 1 1;enable-background:new 0 0 2 2;fill:red"',
          ),
        ),
      ).toBe(svg(' style="fill:red"'));
    });

    it('as-is: removes attribute and keeps unrelated style', () => {
      expect(run(svg(' style="fill:red" enable-background="new"'))).toBe(
        svg(' style="fill:red"'),
      );
    });

    it('as-is: removes empty style attribute', () => {
      expect(run(svg(' style="" enable-background="new"'))).toBe(svg(''));
    });

    it('as-is: leaves element without style or enable-background untouched', () => {
      expect(run(svg(' width="5"', '<g id="a"/>'))).toBe(
        svg(' width="5"', '<g id="a"/>'),
      );
    });
  });

  describe('with filter: attribute', () => {
    it('as-is: removes redundant attribute on svg matching width/height', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" enable-background="new 0 0 10 10"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10"', FILTER));
    });

    it('as-is: keeps attribute when width differs', () => {
      const out = svg(
        ' width="10" height="10" enable-background="new 0 0 20 10"',
        FILTER,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: keeps attribute when height differs', () => {
      const out = svg(
        ' width="10" height="10" enable-background="new 0 0 10 20"',
        FILTER,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: keeps attribute when height is missing', () => {
      const out = svg(' width="10" enable-background="new 0 0 10 10"', FILTER);
      expect(run(out)).toBe(out);
    });

    it('as-is: keeps attribute when width is missing', () => {
      const out = svg(' height="10" enable-background="new 0 0 10 10"', FILTER);
      expect(run(out)).toBe(out);
    });

    it('as-is: no enable-background and dimensions present is a no-op', () => {
      const out = svg(' width="10" height="10"', FILTER);
      expect(run(out)).toBe(out);
    });

    it('as-is: mask with matching box becomes "new"', () => {
      expect(
        run(
          svg(
            '',
            `<mask width="10" height="10" enable-background="new 0 0 10 10"/>${FILTER}`,
          ),
        ),
      ).toBe(
        svg(
          '',
          `<mask width="10" height="10" enable-background="new"/>${FILTER}`,
        ),
      );
    });

    it('as-is: pattern with matching box becomes "new"', () => {
      expect(
        run(
          svg(
            '',
            `<pattern width="10" height="10" enable-background="new 0 0 10 10"/>${FILTER}`,
          ),
        ),
      ).toBe(
        svg(
          '',
          `<pattern width="10" height="10" enable-background="new"/>${FILTER}`,
        ),
      );
    });

    it('as-is: mask with non-matching box is unchanged', () => {
      const out = svg(
        '',
        `<mask width="10" height="10" enable-background="new 0 0 11 10"/>${FILTER}`,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: other elements are never cleaned', () => {
      const out = svg(
        '',
        `<g width="10" height="10" enable-background="new 0 0 10 10"/>${FILTER}`,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: exponent width is not string-equal to match, so attribute is dropped only if equal text', () => {
      expect(
        run(
          svg(
            ' width="1e1" height="10" enable-background="new 0 0 1e1 10"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="1e1" height="10"', FILTER));
    });

    it('as-is: double space in value does not match the regex and is kept', () => {
      const out = svg(
        ' width="10" height="10" enable-background="new  0 0 10 10"',
        FILTER,
      );
      expect(run(out)).toBe(out);
    });
  });

  describe('with filter: style declaration', () => {
    it('as-is: removes redundant style declaration and empty style attribute', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" style="enable-background:new 0 0 10 10"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10"', FILTER));
    });

    it('as-is: removes redundant declaration and keeps other style', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" style="enable-background:new 0 0 10 10;fill:red"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10" style="fill:red"', FILTER));
    });

    it('as-is: keeps non-redundant declaration', () => {
      const out = svg(
        ' width="10" height="10" style="enable-background:new 0 0 20 10;fill:red"',
        FILTER,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: mask style declaration becomes "new"', () => {
      expect(
        run(
          svg(
            '',
            `<mask width="10" height="10" style="enable-background:new 0 0 10 10;fill:red"/>${FILTER}`,
          ),
        ),
      ).toBe(
        svg(
          '',
          `<mask width="10" height="10" style="enable-background:new;fill:red"/>${FILTER}`,
        ),
      );
    });

    it('as-is: style declaration kept when element has no dimensions', () => {
      const out = svg(
        ' style="enable-background:new 0 0 10 10;fill:red"',
        FILTER,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: duplicate declarations collapse to last, which is removed if redundant', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" style="enable-background:new 0 0 1 1;enable-background:new 0 0 10 10;fill:red"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10" style="fill:red"', FILTER));
    });

    it('as-is: removes both attribute and style forms when redundant', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" enable-background="new 0 0 10 10" style="enable-background:new 0 0 10 10"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10"', FILTER));
    });

    it('as-is: !important is dropped from redundant declaration', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" style="enable-background:new 0 0 10 10 !important;fill:red"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10" style="fill:red"', FILTER));
    });

    it('as-is: empty style attribute is removed when dimensions present', () => {
      expect(
        run(
          svg(
            ' width="10" height="10" style="" enable-background="new 0 0 10 10"',
            FILTER,
          ),
        ),
      ).toBe(svg(' width="10" height="10"', FILTER));
    });

    it('as-is: style is re-generated (normalized) even when untouched', () => {
      expect(
        run(svg(' width="10" height="10" style="fill:red;;;"', FILTER)),
      ).toBe(svg(' width="10" height="10" style="fill:red"', FILTER));
    });

    it('as-is: style on non-cleanable element is kept as-is', () => {
      const out = svg(
        '',
        `<g style="enable-background:new 0 0 1 1;fill:red"/>${FILTER}`,
      );
      expect(run(out)).toBe(out);
    });

    it('as-is: style with only enable-background on non-cleanable element is kept', () => {
      const out = svg(
        '',
        `<g style="enable-background:new 0 0 1 1"/>${FILTER}`,
      );
      expect(run(out)).toBe(out);
    });
  });
});
