import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

/**
 * @param {string} body
 * @param {Record<string, unknown>=} params
 * @returns {string}
 */
const run = (body, params = {}) => {
  const input = `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  return optimize(input, { plugins: [{ name: 'convertColors', params }] }).data;
};

/**
 * @param {string} body
 * @returns {string}
 */
const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

describe('convertColors pin', () => {
  it('as-is: color names go to hex and back to the short name by default', () => {
    expect(run('<path fill="red"/>')).toBe(wrap('<path fill="red"/>'));
    expect(run('<path fill="Fuchsia"/>', { shortname: false })).toBe(
      wrap('<path fill="#f0f"/>'),
    );
  });

  it('as-is: names2hex false leaves the name untouched', () => {
    expect(
      run('<path fill="RED"/>', {
        names2hex: false,
        shortname: false,
        convertCase: false,
      }),
    ).toBe(wrap('<path fill="RED"/>'));
  });

  it('as-is: rgb() with integers becomes hex', () => {
    expect(run('<path fill="rgb(255, 0, 255)"/>')).toBe(
      wrap('<path fill="#f0f"/>'),
    );
    expect(run('<path fill="rgb(1,2,3)"/>', { shortname: false })).toBe(
      wrap('<path fill="#010203"/>'),
    );
  });

  it('as-is: rgb() accepts whitespace separators', () => {
    expect(run('<path fill="rgb(1 2 3)"/>', { shortname: false })).toBe(
      wrap('<path fill="#010203"/>'),
    );
  });

  it('as-is: rgb() with percentages is scaled and rounded', () => {
    expect(
      run('<path fill="rgb(50%, 100, 100%)"/>', { shortname: false }),
    ).toBe(wrap('<path fill="#7f64ff"/>'));
    expect(
      run('<path fill="rgb(10%, 20.5%, 200%)"/>', { shortname: false }),
    ).toBe(wrap('<path fill="#1a34ff"/>'));
  });

  it('as-is: rgb() values are clamped and fractions truncated by the bit ops', () => {
    expect(run('<path fill="rgb(300, -5, 12.5)"/>', { shortname: false })).toBe(
      wrap('<path fill="#ff000c"/>'),
    );
    expect(run('<path fill="rgb(+1.5,.5,5.)"/>', { shortname: false })).toBe(
      wrap('<path fill="#010005"/>'),
    );
  });

  it('as-is: malformed rgb() is left alone', () => {
    expect(run('<path fill="rgb(1,2)"/>')).toBe(
      wrap('<path fill="rgb(1,2)"/>'),
    );
  });

  it('as-is: rgb2hex false keeps rgb()', () => {
    expect(
      run('<path fill="rgb(1,2,3)"/>', { rgb2hex: false, convertCase: false }),
    ).toBe(wrap('<path fill="rgb(1,2,3)"/>'));
  });

  it('as-is: long hex is shortened and lowercased by default', () => {
    expect(run('<path fill="#AABBCC"/>')).toBe(wrap('<path fill="#abc"/>'));
  });

  it('as-is: shorthex false keeps the long hex', () => {
    expect(
      run('<path fill="#AABBCC"/>', { shorthex: false, shortname: false }),
    ).toBe(wrap('<path fill="#aabbcc"/>'));
  });

  it('as-is: convertCase upper uppercases the value', () => {
    expect(
      run('<path fill="#AABBCC"/>', {
        convertCase: 'upper',
        shorthex: false,
        shortname: false,
      }),
    ).toBe(wrap('<path fill="#AABBCC"/>'));
    expect(run('<path fill="#aabbcc"/>', { convertCase: 'upper' })).toBe(
      wrap('<path fill="#ABC"/>'),
    );
  });

  it('as-is: convertCase false keeps case but the short hex still matches', () => {
    expect(run('<path fill="#AABBCC"/>', { convertCase: false })).toBe(
      wrap('<path fill="#ABC"/>'),
    );
    expect(
      run('<path fill="#AABBCC"/>', { convertCase: false, shortname: false }),
    ).toBe(wrap('<path fill="#ABC"/>'));
  });

  it('as-is: an unknown convertCase value changes nothing about case', () => {
    expect(
      run('<path fill="#aabbcc"/>', { convertCase: 'bogus', shortname: false }),
    ).toBe(wrap('<path fill="#abc"/>'));
  });

  it('as-is: hex becomes a short name when one exists', () => {
    expect(run('<path fill="#000080"/>')).toBe(wrap('<path fill="navy"/>'));
    expect(run('<path fill="#000080"/>', { shortname: false })).toBe(
      wrap('<path fill="#000080"/>'),
    );
    expect(run('<path fill="#ff0000"/>', { shorthex: false })).toBe(
      wrap('<path fill="red"/>'),
    );
  });

  it('as-is: url() and var() references skip case conversion', () => {
    expect(run('<path fill="url(#a)"/>', { convertCase: 'upper' })).toBe(
      wrap('<path fill="url(#a)"/>'),
    );
    expect(run('<path fill="var(--Foo)"/>', { convertCase: 'upper' })).toBe(
      wrap('<path fill="var(--Foo)"/>'),
    );
  });

  it('as-is: a value that only partly references url() is still left to lowercasing by the exact-match checks', () => {
    expect(run('<path fill="URL(#A) Red"/>', { convertCase: 'lower' })).toBe(
      wrap('<path fill="url(#a) red"/>'),
    );
  });

  it('as-is: currentColor true replaces everything except none', () => {
    expect(run('<path fill="red"/>', { currentColor: true })).toBe(
      wrap('<path fill="currentColor"/>'),
    );
    expect(run('<path fill="none"/>', { currentColor: true })).toBe(
      wrap('<path fill="none"/>'),
    );
  });

  it('as-is: currentColor string matches the exact attribute value', () => {
    expect(
      run('<path fill="red" stroke="blue"/>', { currentColor: 'red' }),
    ).toBe(wrap('<path fill="currentColor" stroke="#00f"/>'));
  });

  it('as-is: currentColor RegExp matches via exec', () => {
    expect(
      run('<path fill="red" stroke="blue"/>', { currentColor: /^b/ }),
    ).toBe(wrap('<path fill="red" stroke="currentColor"/>'));
    expect(
      run('<path fill="red" stroke="blue"/>', { currentColor: /zzz/ }),
    ).toBe(wrap('<path fill="red" stroke="#00f"/>'));
  });

  it('as-is: currentColor is not applied inside mask, including nested masks', () => {
    expect(
      run('<mask><path fill="red"/></mask><path fill="red"/>', {
        currentColor: true,
      }),
    ).toBe(wrap('<mask><path fill="red"/></mask><path fill="currentColor"/>'));
    expect(
      run(
        '<mask><mask><path fill="red"/></mask><path fill="red"/></mask><path fill="red"/>',
        { currentColor: true },
      ),
    ).toBe(
      wrap(
        '<mask><mask><path fill="red"/></mask><path fill="red"/></mask><path fill="currentColor"/>',
      ),
    );
  });

  it('as-is: currentColor value is exempt from case conversion, a lowercase spelling is not', () => {
    expect(
      run('<path fill="currentcolor"/>', {
        currentColor: true,
        convertCase: 'upper',
      }),
    ).toBe(wrap('<path fill="currentColor"/>'));
    expect(run('<path fill="currentcolor"/>', { convertCase: 'upper' })).toBe(
      wrap('<path fill="CURRENTCOLOR"/>'),
    );
  });

  it('as-is: only color attributes are processed, with all defaults', () => {
    const body =
      '<path fill="red" opacity="RED" color="#FFF" stop-color="Blue" flood-color="RGB(0,0,0)" lighting-color="WHITE" stroke="Black"/>';
    expect(run(body)).toBe(
      wrap(
        '<path fill="red" opacity="RED" color="#fff" stop-color="#00f" flood-color="rgb(0,0,0)" lighting-color="#fff" stroke="#000"/>',
      ),
    );
    expect(
      run(body, {
        names2hex: false,
        shortname: false,
        shorthex: false,
        convertCase: false,
      }),
    ).toBe(wrap(body));
  });

  it('as-is: odd values pass through unchanged', () => {
    expect(run('<path fill="inherit"/>')).toBe(wrap('<path fill="inherit"/>'));
    expect(run('<path fill=""/>')).toBe(wrap('<path fill=""/>'));
    expect(run('<path fill="  red "/>')).toBe(wrap('<path fill="  red "/>'));
  });
});
