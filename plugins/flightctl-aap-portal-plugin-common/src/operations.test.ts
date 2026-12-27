import Ajv from 'ajv';
import { fleetUpdateOperation, type FleetUpdateInput } from './operations';

const validate = new Ajv({ strict: true, allErrors: true }).compile(
  fleetUpdateOperation.inputSchema!,
);

const input = (patch: unknown): FleetUpdateInput => ({
  fleetName: 'fleet-1',
  patch: patch as unknown[],
  flightctlOrgId: 'acme-uuid',
  aapAccessToken: 'aap-token',
});

/** A valid base object for field-level mutation tests. */
const validBase: FleetUpdateInput = input([
  { op: 'replace', path: '/spec/template/spec/os', value: {} },
]);

/** Shorthand that only overrides the patch array. */
const full = (patch: unknown[]): FleetUpdateInput => input(patch);

describe('fleetUpdateOperation input schema', () => {
  it.each([
    { op: 'replace', path: '/spec/template/spec/os', value: {} },
    { op: 'add', path: '/spec/template/spec/applications/-', value: {} },
    { op: 'remove', path: '/spec/template/spec/applications/0' },
  ])('accepts %p', operation => {
    expect(validate(input([operation]))).toBe(true);
  });

  it('accepts several operations in one request', () => {
    expect(
      validate(
        input([
          { op: 'remove', path: '/spec/template/spec/applications/0' },
          { op: 'add', path: '/spec/template/spec/applications/-', value: {} },
        ]),
      ),
    ).toBe(true);
  });

  it.each([
    ['an empty patch', []],
    [
      'a path outside the spec',
      [{ op: 'replace', path: '/metadata/name', value: 'x' }],
    ],
    [
      'an add without a value',
      [{ op: 'add', path: '/spec/template/spec/applications' }],
    ],
    [
      'an unsupported operation',
      [
        {
          op: 'move',
          path: '/spec/template/spec/os',
          from: '/spec/template/spec/applications',
        },
      ],
    ],
  ])('rejects %s', (_label, body) => {
    expect(validate(input(body))).toBe(false);
  });

  it('rejects a missing Flightctl organization or AAP token', () => {
    const { flightctlOrgId: _org, ...withoutOrg } = input([]);
    const { aapAccessToken: _token, ...withoutToken } = input([]);
    expect(validate(withoutOrg)).toBe(false);
    expect(validate(withoutToken)).toBe(false);
    expect(validate({ ...input([]), extra: true })).toBe(false);
  });

  describe('required string fields', () => {
    it.each(['fleetName', 'flightctlOrgId', 'aapAccessToken'])(
      'rejects empty %s',
      field => {
        expect(validate({ ...validBase, [field]: '' })).toBe(false);
      },
    );

    it.each(['fleetName', 'flightctlOrgId', 'aapAccessToken'])(
      'rejects non-string %s',
      field => {
        expect(validate({ ...validBase, [field]: 42 })).toBe(false);
      },
    );

    it('rejects missing fleetName', () => {
      const { fleetName: _, ...rest } = validBase;
      expect(validate(rest)).toBe(false);
    });
  });

  describe('patch field shape', () => {
    it('rejects a missing patch property', () => {
      const { patch: _, ...rest } = validBase;
      expect(validate(rest)).toBe(false);
    });

    it('rejects a non-array patch', () => {
      expect(validate({ ...validBase, patch: 'not-an-array' })).toBe(false);
    });

    it('rejects a replace operation without a value', () => {
      expect(
        validate(
          full([{ op: 'replace', path: '/spec/template/spec/os' }]),
        ),
      ).toBe(false);
    });

    it('accepts a remove operation without a value', () => {
      expect(
        validate(
          full([
            { op: 'remove', path: '/spec/template/spec/applications/0' },
          ]),
        ),
      ).toBe(true);
    });

    it('rejects an operation missing the op field', () => {
      expect(
        validate(full([{ path: '/spec/template/spec/os', value: {} }])),
      ).toBe(false);
    });

    it('rejects an operation missing the path field', () => {
      expect(
        validate(full([{ op: 'replace', value: {} }])),
      ).toBe(false);
    });
  });
});
