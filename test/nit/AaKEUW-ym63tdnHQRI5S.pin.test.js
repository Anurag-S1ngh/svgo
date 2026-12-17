import { describe, expect, it } from 'vitest';
import { optimize } from '../../lib/svgo.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * @param {string} input
 * @param {import('../../plugins/removeUnknownsAndDefaults.js').RemoveUnknownsAndDefaultsParams=} params
 * @returns {string}
 */
const run = (input, params) =>
  optimize(input, {
    plugins: [{ name: 'removeUnknownsAndDefaults', params }],
    js2svg: { pretty: false },
  }).data;

describe('removeUnknownsAndDefaults element enter (pinned)', () => {
  it('as-is: skips namespaced elements but still prunes their unknown children', () => {
    expect(
      run(`<svg ${NS} xmlns:t="http://t"><t:foo bar="1"><x/></t:foo></svg>`),
    ).toBe(`<svg ${NS} xmlns:t="http://t"><t:foo bar="1"/></svg>`);
  });

  it('as-is: known children of a namespaced parent are cleaned normally', () => {
    expect(
      run(
        `<svg ${NS} xmlns:t="http://t"><t:foo><rect width="1" height="1" x="0" foo="1"/><bogus/></t:foo></svg>`,
      ),
    ).toBe(
      `<svg ${NS} xmlns:t="http://t"><t:foo><rect width="1" height="1"/></t:foo></svg>`,
    );
  });

  it('as-is: skips the whole foreignObject subtree', () => {
    const input = `<svg ${NS}><foreignObject width="10" bogus="1"><div foo="1"><p/></div></foreignObject></svg>`;
    expect(run(input)).toBe(input);
  });

  it('as-is: removes unknown elements from a parent that allows children', () => {
    expect(
      run(`<svg ${NS}><g><bogus/><rect width="1" height="1"/></g></svg>`),
    ).toBe(`<svg ${NS}><g><rect width="1" height="1"/></g></svg>`);
  });

  it('as-is: keeps unknown elements when unknownContent is false', () => {
    const input = `<svg ${NS}><g><bogus/><rect width="1" height="1"/></g></svg>`;
    expect(run(input, { unknownContent: false })).toBe(input);
  });

  it('as-is: removes known but disallowed children of a parent with an allow-list', () => {
    expect(
      run(
        `<svg ${NS}><text>a<rect width="1" height="1"/><tspan>b</tspan></text></svg>`,
      ),
    ).toBe(`<svg ${NS}><text>a<tspan>b</tspan></text></svg>`);
  });

  it('as-is: removes disallowed known child but keeps allowed one', () => {
    expect(
      run(
        `<svg ${NS}><rect width="1" height="1"><circle r="1"/><title>t</title></rect></svg>`,
      ),
    ).toBe(
      `<svg ${NS}><rect width="1" height="1"><title>t</title></rect></svg>`,
    );
  });

  it('as-is: removes any child of a parent that allows no content', () => {
    expect(
      run(
        `<svg ${NS}><path d="M0 0"><rect width="1" height="1"/><bogus/></path></svg>`,
      ),
    ).toBe(`<svg ${NS}><path d="M0 0"/></svg>`);
  });

  it('as-is: an unknown root element is not removed and its known children survive', () => {
    expect(
      run(
        `<bogus ${NS} a="1"><rect width="1" height="1" x="0" foo="1"/><baz/></bogus>`,
      ),
    ).toBe(`<bogus ${NS} a="1"><rect width="1" height="1"/></bogus>`);
  });

  it('as-is: unknown attributes are removed and data-/aria- attributes are kept by default', () => {
    expect(
      run(
        `<svg ${NS} foo="1" data-a="1" aria-label="x" role="img"><rect width="1" height="1" bar="1" data-x="1" aria-y="2" role="button"/></svg>`,
      ),
    ).toBe(
      `<svg ${NS} data-a="1" aria-label="x"><rect width="1" height="1" data-x="1" aria-y="2"/></svg>`,
    );
  });

  it('as-is: keepDataAttrs/keepAriaAttrs false drops data-, aria- and role attributes', () => {
    expect(
      run(
        `<svg ${NS} foo="1" data-a="1" aria-label="x" role="img"><rect width="1" height="1" bar="1" data-x="1" aria-y="2" role="button"/></svg>`,
        { keepDataAttrs: false, keepAriaAttrs: false },
      ),
    ).toBe(`<svg ${NS}><rect width="1" height="1"/></svg>`);
  });

  it('as-is: keepRoleAttr keeps role attributes', () => {
    const input = `<svg ${NS} role="img"><rect width="1" height="1" role="button"/></svg>`;
    expect(run(input, { keepRoleAttr: true })).toBe(input);
  });

  it('as-is: namespaced attributes other than xml:/xlink: are skipped, xml:/xlink: unknowns are removed', () => {
    expect(
      run(
        `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:t="http://t"><rect width="1" height="1" t:a="1" xml:space="preserve" xml:foo="1" xlink:href="#a" xlink:bogus="2"/></svg>`,
      ),
    ).toBe(
      `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:t="http://t"><rect width="1" height="1" t:a="1" xml:space="preserve"/></svg>`,
    );
  });

  it('as-is: unknownAttrs false keeps unknown attributes', () => {
    const input = `<svg ${NS} foo="1"><rect width="1" height="1" bar="1"/></svg>`;
    expect(run(input, { unknownAttrs: false })).toBe(input);
  });

  it('as-is: removes default attributes except on elements with an id', () => {
    expect(
      run(
        `<svg ${NS}><rect x="0" y="0" width="1" height="1" fill="#000"/><rect id="a" x="0" fill="#000" width="1" height="1"/></svg>`,
      ),
    ).toBe(
      `<svg ${NS}><rect width="1" height="1"/><rect id="a" x="0" fill="#000" width="1" height="1"/></svg>`,
    );
  });

  it('as-is: defaultAttrs false keeps default attributes', () => {
    const input = `<svg ${NS}><rect x="0" y="0" width="1" height="1" fill="#000"/></svg>`;
    expect(run(input, { defaultAttrs: false })).toBe(input);
  });

  it('as-is: defaults are kept when the parent has an own or inherited value', () => {
    const attrParent = `<svg ${NS}><g fill="red"><rect width="1" height="1" fill="#000"/></g></svg>`;
    const styleParent = `<svg ${NS}><g style="fill:red"><rect width="1" height="1" fill="#000"/></g></svg>`;
    expect(run(attrParent)).toBe(attrParent);
    expect(run(styleParent)).toBe(styleParent);
  });

  it('as-is: defaults are kept when a stylesheet rule has an attribute selector for them', () => {
    const matching = `<svg ${NS}><style>[fill]{stroke:red}</style><rect width="1" height="1" fill="#000"/></svg>`;
    expect(run(matching)).toBe(matching);
    expect(
      run(
        `<svg ${NS}><style>.a{stroke:red}</style><rect width="1" height="1" fill="#000"/></svg>`,
      ),
    ).toBe(
      `<svg ${NS}><style>.a{stroke:red}</style><rect width="1" height="1"/></svg>`,
    );
  });

  it('as-is: removes useless overrides that equal the parent static style', () => {
    expect(
      run(
        `<svg ${NS}><g fill="red"><rect width="1" height="1" fill="red"/></g></svg>`,
      ),
    ).toBe(`<svg ${NS}><g fill="red"><rect width="1" height="1"/></g></svg>`);
    expect(
      run(
        `<svg ${NS}><style>g{fill:red}</style><g><rect width="1" height="1" fill="red"/></g></svg>`,
      ),
    ).toBe(
      `<svg ${NS}><style>g{fill:red}</style><g><rect width="1" height="1"/></g></svg>`,
    );
  });

  it('as-is: keeps overrides with id, differing value, non-inheritable or dynamic style', () => {
    const withId = `<svg ${NS}><g fill="red"><rect id="a" width="1" height="1" fill="red"/></g></svg>`;
    const differs = `<svg ${NS}><g fill="red"><rect width="1" height="1" fill="blue"/></g></svg>`;
    const nonInheritable = `<svg ${NS}><g opacity="0.5"><rect width="1" height="1" opacity="0.5"/></g></svg>`;
    const dynamic = `<svg ${NS}><style>g:hover{fill:red}</style><g><rect width="1" height="1" fill="red"/></g></svg>`;
    expect(run(withId)).toBe(withId);
    expect(run(differs)).toBe(differs);
    expect(run(nonInheritable)).toBe(nonInheritable);
    expect(run(dynamic)).toBe(dynamic);
  });

  it('as-is: uselessOverrides false keeps overrides', () => {
    const input = `<svg ${NS}><g fill="red"><rect width="1" height="1" fill="red"/></g></svg>`;
    expect(run(input, { uselessOverrides: false })).toBe(input);
  });

  it('as-is: removes standalone="no" from the XML declaration unless disabled', () => {
    const input = `<?xml version="1.0" standalone="no"?><svg ${NS}/>`;
    expect(run(input)).toBe(`<?xml version="1.0"?><svg ${NS}/>`);
    expect(run(input, { defaultMarkupDeclarations: false })).toBe(input);
    expect(run(`<?xml version="1.0" standalone = 'no' ?><svg ${NS}/>`)).toBe(
      `<?xml version="1.0" ?><svg ${NS}/>`,
    );
    const standaloneYes = `<?xml version="1.0" standalone="yes"?><svg ${NS}/>`;
    expect(run(standaloneYes)).toBe(standaloneYes);
  });

  it('as-is: removes default and unknown attributes on the root svg element', () => {
    expect(run(`<svg ${NS} version="1.1" x="0" bogus="1"/>`)).toBe(
      `<svg ${NS}/>`,
    );
  });
});
