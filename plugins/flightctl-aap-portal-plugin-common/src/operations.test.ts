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
});
