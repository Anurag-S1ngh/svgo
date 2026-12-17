import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} input
 * @returns {string}
 */
const run = (input) =>
  optimize(input, { plugins: ['cleanupEnableBackground'] }).data;

describe('cleanupEnableBackground pin', () => {
  describe('without a filter', () => {
    it('as-is: removes the enable-background attribute from every element', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50"><g enable-background="new"/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"><g/></svg>`);
    });

    it('as-is: keeps unrelated style declarations when removing the style declaration', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50" style="fill:red;enable-background:new 0 0 100 50"/>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50" style="fill:red"/>`);
    });

    it('as-is: drops the style attribute when only enable-background was declared', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50" style="enable-background:new 0 0 100 50"/>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"/>`);
    });

    it('as-is: removes all duplicated enable-background declarations', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 100 50;enable-background:new 0 0 10 10;fill:red"/>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50" style="fill:red"/>`);
    });

    it('as-is: removes a keyword-only declaration regardless of dimensions', () => {
      expect(run(`<svg ${NS} style="fill:red;enable-background:new"/>`)).toBe(
        `<svg ${NS} style="fill:red"/>`,
      );
      expect(run(`<svg ${NS} style="enable-background:new 0 0 1 1"/>`)).toBe(
        `<svg ${NS}/>`,
      );
    });

    it('as-is: removes an !important declaration', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 100 50!important"/>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"/>`);
    });

    it('as-is: empty style attributes are dropped on elements without declarations', () => {
      expect(run(`<svg ${NS} style="fill:red"><g style=""/></svg>`)).toBe(
        `<svg ${NS} style="fill:red"><g/></svg>`,
      );
    });

    it('as-is: leaves elements without enable-background or style untouched', () => {
      expect(run(`<svg ${NS} width="1" height="2"><g id="a"/></svg>`)).toBe(
        `<svg ${NS} width="1" height="2"><g id="a"/></svg>`,
      );
    });
  });

  describe('with a filter', () => {
    it('as-is: keeps the attribute when the svg has no width/height', () => {
      expect(
        run(
          `<svg ${NS} enable-background="new 0 0 100 50"><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} enable-background="new 0 0 100 50"><filter id="f"/></svg>`,
      );
    });

    it('as-is: removes a redundant attribute on svg', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50"><filter id="f"/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"><filter id="f"/></svg>`);
    });

    it('as-is: keeps the attribute when only width is present', () => {
      expect(
        run(
          `<svg ${NS} width="100"><filter id="f"/><mask width="100" enable-background="new 0 0 100 50"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100"><filter id="f"/><mask width="100" enable-background="new 0 0 100 50"/></svg>`,
      );
    });

    it('as-is: removes redundant attribute and style declaration on svg, keeping other styles', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50" style="enable-background:new 0 0 100 50;fill:red"><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50" style="fill:red"><filter id="f"/></svg>`,
      );
    });

    it('as-is: drops the style attribute when the only declaration is redundant', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50" style="enable-background:new 0 0 100 50"><filter id="f"/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"><filter id="f"/></svg>`);
    });

    it('as-is: keeps values that do not match width/height', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 50 100" style="enable-background:new 0 0 50 100;fill:red"><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50" enable-background="new 0 0 50 100" style="enable-background:new 0 0 50 100;fill:red"><filter id="f"/></svg>`,
      );
    });

    it('as-is: only the last duplicated declaration is considered', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 100 50;enable-background:new 0 0 10 10;fill:red"><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 10 10;fill:red"><filter id="f"/></svg>`,
      );
      expect(
        run(
          `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 100 50;enable-background:new 0 0 100 50"><filter id="f"/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"><filter id="f"/></svg>`);
    });

    it('as-is: shortens redundant values to "new" on mask and pattern', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50"><filter id="f"/><mask width="100" height="50" enable-background="new 0 0 100 50" style="enable-background:new 0 0 100 50"/><pattern width="100" height="50" enable-background="new 0 0 100 50"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50"><filter id="f"/><mask width="100" height="50" enable-background="new" style="enable-background:new"/><pattern width="100" height="50" enable-background="new"/></svg>`,
      );
    });

    it('as-is: does not touch other element names, even with dimensions', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50"><filter id="f"/><rect width="100" height="50" enable-background="new 0 0 100 50" style="fill:red;enable-background:new 0 0 100 50"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50"><filter id="f"/><rect width="100" height="50" enable-background="new 0 0 100 50" style="fill:red;enable-background:new 0 0 100 50"/></svg>`,
      );
    });

    it('as-is: compares numbers as strings', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 1e2 5.0"><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50" enable-background="new 0 0 1e2 5.0"><filter id="f"/></svg>`,
      );
      expect(
        run(
          `<svg ${NS} width="1e2" height="5.0" enable-background="new 0 0 1e2 5.0"><filter id="f"/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="1e2" height="5.0"><filter id="f"/></svg>`);
    });

    it('as-is: keeps an unrelated style attribute on svg', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" enable-background="new 0 0 100 50" style="fill:red"><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50" style="fill:red"><filter id="f"/></svg>`,
      );
    });

    it('as-is: style-only enable-background on svg is removed when redundant', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 100 50"><filter id="f"/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"><filter id="f"/></svg>`);
    });

    it('as-is: mask style declaration is shortened to "new"', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50" style="enable-background:new 0 0 100 50"><mask width="100" height="50" style="enable-background:new 0 0 100 50"/><filter id="f"/></svg>`,
        ),
      ).toBe(
        `<svg ${NS} width="100" height="50"><mask width="100" height="50" style="enable-background:new"/><filter id="f"/></svg>`,
      );
    });

    it('as-is: empty style attribute is dropped on other elements', () => {
      expect(
        run(
          `<svg ${NS} width="100" height="50"><filter id="f"/><g style=""/></svg>`,
        ),
      ).toBe(`<svg ${NS} width="100" height="50"><filter id="f"/><g/></svg>`);
    });
  });
});
