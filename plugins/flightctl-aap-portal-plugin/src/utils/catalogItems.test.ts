import {
  getCatalogItemUpdates,
  getNextCatalogItemUpdate,
  getOsCatalogItem,
} from './catalogItems';
import {
  CatalogItemArtifactType,
  type CatalogItem,
  type CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';

const containerArtifact = {
  type: CatalogItemArtifactType.CatalogItemArtifactTypeContainer,
  description: 'OS image',
};

function version(
  v: string,
  channels: string[],
  overrides: Partial<CatalogItemVersion> = {},
): CatalogItemVersion {
  return {
    version: v,
    channels,
    references: {
      [CatalogItemArtifactType.CatalogItemArtifactTypeContainer]: `quay.io/os:${v}`,
    },
    ...overrides,
  } as CatalogItemVersion;
}

function catalogItem(
  versions: CatalogItemVersion[],
  name = 'rhel-os',
  catalog = 'default',
): CatalogItem {
  return {
    metadata: { name, catalog },
    spec: {
      displayName: 'RHEL OS',
      artifacts: [containerArtifact],
      versions,
    },
  } as unknown as CatalogItem;
}

describe('getCatalogItemUpdates', () => {
  it('returns an empty array when channel or version is missing', () => {
    const item = catalogItem([
      version('2.0.0', ['stable'], { replaces: '1.0.0' }),
    ]);
    expect(getCatalogItemUpdates(item, undefined, '1.0.0')).toEqual([]);
    expect(getCatalogItemUpdates(item, 'stable', undefined)).toEqual([]);
  });

  it('finds versions that replace the current version', () => {
    const v2 = version('2.0.0', ['stable'], { replaces: '1.0.0' });
    const item = catalogItem([v2]);
    const result = getCatalogItemUpdates(item, 'stable', '1.0.0');
    expect(result).toEqual([v2]);
  });

  it('finds versions that skip the current version', () => {
    const v3 = version('3.0.0', ['stable'], { skips: ['1.0.0', '2.0.0'] });
    const item = catalogItem([v3]);
    const result = getCatalogItemUpdates(item, 'stable', '1.0.0');
    expect(result).toEqual([v3]);
  });

  it('finds versions matching a skipRange including prereleases', () => {
    const v2 = version('2.0.0', ['stable'], {
      skipRange: '>=1.0.0-alpha.1 <2.0.0',
    });
    const item = catalogItem([v2]);
    const result = getCatalogItemUpdates(item, 'stable', '1.0.0-alpha.5');
    expect(result).toEqual([v2]);
  });

  it('excludes versions on a different channel', () => {
    const v2 = version('2.0.0', ['beta'], { replaces: '1.0.0' });
    const item = catalogItem([v2]);
    expect(getCatalogItemUpdates(item, 'stable', '1.0.0')).toEqual([]);
  });

  it('excludes versions without a container image', () => {
    const noImage = {
      ...version('2.0.0', ['stable'], { replaces: '1.0.0' }),
      references: {},
    } as unknown as CatalogItemVersion;
    const item = catalogItem([noImage]);
    expect(getCatalogItemUpdates(item, 'stable', '1.0.0')).toEqual([]);
  });
});

describe('getNextCatalogItemUpdate', () => {
  it('returns the highest eligible version', () => {
    const v2 = version('2.0.0', ['stable'], { replaces: '1.0.0' });
    const v3 = version('3.0.0', ['stable'], { skips: ['1.0.0'] });
    const item = catalogItem([v2, v3]);
    expect(getNextCatalogItemUpdate(item, 'stable', '1.0.0')).toBe(v3);
  });

  it('returns undefined when no version is eligible', () => {
    const item = catalogItem([
      version('2.0.0', ['stable'], { replaces: '0.5.0' }),
    ]);
    expect(getNextCatalogItemUpdate(item, 'stable', '1.0.0')).toBeUndefined();
  });
});

describe('getOsCatalogItem', () => {
  it('matches by catalog item name and catalog', () => {
    const v2 = version('2.0.0', ['stable'], { replaces: '1.0.0' });
    const item = catalogItem([v2], 'rhel-os', 'my-catalog');
    const ref = {
      item: 'rhel-os',
      catalog: 'my-catalog',
      channel: 'stable',
      version: '1.0.0',
    };
    const result = getOsCatalogItem(ref as any, [item]);
    expect(result.catalogItem).toBe(item);
    expect(result.versionToUpdate).toBe(v2);
  });

  it('returns undefined catalogItem when no match exists', () => {
    const ref = {
      item: 'missing',
      catalog: 'gone',
      channel: 'stable',
      version: '1.0.0',
    };
    const result = getOsCatalogItem(ref as any, []);
    expect(result.catalogItem).toBeUndefined();
    expect(result.versionToUpdate).toBeUndefined();
  });
});
