import { NotAllowedError } from '@backstage/errors';
import {
  matchFlightctlOrganizations,
  OrganizationSelectionRequiredError,
  OrganizationUnavailableError,
  selectOrganization,
} from './organizations';

const organization = (
  name: string,
  externalId?: string,
  displayName?: string,
) => ({
  apiVersion: 'v1beta1',
  kind: 'Organization',
  metadata: { name },
  spec: externalId === undefined ? undefined : { externalId, displayName },
});

describe('Portal to Flightctl organization matching', () => {
  it('matches names case-insensitively and keeps the Portal spelling', () => {
    expect(
      matchFlightctlOrganizations(
        [organization('uuid-1', ' Beta '), organization('uuid-2', 'Alpha')],
        ['beta', 'Alpha'],
      ),
    ).toEqual([
      { id: 'uuid-2', name: 'Alpha', portalOrganization: 'Alpha' },
      { id: 'uuid-1', name: 'Beta', portalOrganization: 'beta' },
    ]);
  });

  it('matches an externalId that only suffixes the Portal name', () => {
    expect(
      matchFlightctlOrganizations(
        [organization('uuid-1', 'acme-my-org')],
        ['my-org'],
      ),
    ).toEqual([
      { id: 'uuid-1', name: 'acme-my-org', portalOrganization: 'my-org' },
    ]);
  });

  it('prefers an exact match over a prefix match', () => {
    expect(
      matchFlightctlOrganizations(
        [
          organization('uuid-1', 'acme-my-org'),
          organization('uuid-2', 'my-org'),
        ],
        ['my-org'],
      ),
    ).toEqual([{ id: 'uuid-2', name: 'my-org', portalOrganization: 'my-org' }]);
  });

  it('labels organizations with their display name', () => {
    expect(
      matchFlightctlOrganizations(
        [organization('uuid-1', 'acme-default', 'Default')],
        ['default'],
      ),
    ).toEqual([
      { id: 'uuid-1', name: 'Default', portalOrganization: 'default' },
    ]);
  });

  it('adds the id when several organizations share a display name', () => {
    expect(
      matchFlightctlOrganizations(
        [
          organization('uuid-1', 'Default', 'Default'),
          organization('uuid-2', 'other-default', 'Default'),
        ],
        ['Default', 'other-default'],
      ),
    ).toEqual([
      {
        id: 'uuid-1',
        name: 'Default',
        portalOrganization: 'Default',
        description: 'uuid-1',
      },
      {
        id: 'uuid-2',
        name: 'Default',
        portalOrganization: 'other-default',
        description: 'uuid-2',
      },
    ]);
  });

  it('drops a Portal name that matches several Flightctl organizations', () => {
    expect(
      matchFlightctlOrganizations(
        [
          organization('uuid-1', 'acme-my-org'),
          organization('uuid-2', 'other-my-org'),
        ],
        ['my-org'],
      ),
    ).toEqual([]);
  });

  it('drops a Flightctl organization claimed by several Portal names', () => {
    expect(
      matchFlightctlOrganizations(
        [organization('uuid-1', 'acme-my-org')],
        ['my-org', 'org'],
      ),
    ).toEqual([]);
  });

  it.each([
    ['a name with no match', [organization('uuid-1', 'Other')], ['default']],
    [
      'an organization without externalId',
      [organization('uuid-1')],
      ['uuid-1'],
    ],
    ['an invalid payload', [{ metadata: {}, spec: {} }], ['default']],
    ['a non-list payload', undefined, ['default']],
  ])('returns nothing for %s', (_label, items, names) => {
    expect(matchFlightctlOrganizations(items, names)).toEqual([]);
  });
});

describe('organization selection', () => {
  const candidates = [
    { id: 'uuid-1', name: 'engineering', portalOrganization: 'engineering' },
    { id: 'uuid-2', name: 'finance', portalOrganization: 'finance' },
  ];

  it('uses the only candidate without a request', () => {
    expect(selectOrganization(undefined, [candidates[0]])).toBe(candidates[0]);
  });

  it('accepts a requested organization the user has', () => {
    expect(selectOrganization('uuid-2', candidates)).toBe(candidates[1]);
  });

  it('requires a choice when several organizations are available', () => {
    expect(() => selectOrganization(undefined, candidates)).toThrow(
      OrganizationSelectionRequiredError,
    );
  });

  it('rejects a requested organization that is not available', () => {
    expect(() => selectOrganization('uuid-9', candidates)).toThrow(
      OrganizationUnavailableError,
    );
  });

  it('rejects when no organization is available', () => {
    expect(() => selectOrganization(undefined, [])).toThrow(NotAllowedError);
  });
});
