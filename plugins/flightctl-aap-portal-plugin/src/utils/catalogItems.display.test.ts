import {
  getOsCatalogItemDisplayText,
  getOsCatalogRefDisplayText,
  getOsDisplayText,
} from './catalogItems';
import type { CatalogItem } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';

function catalogItem(
  overrides: Partial<{ displayName: string; name: string }> = {},
): CatalogItem {
  return {
    metadata: { name: overrides.name || 'rhel-os', catalog: 'default' },
    spec: {
      displayName: overrides.displayName || '',
      artifacts: [],
      versions: [],
    },
  } as unknown as CatalogItem;
}

describe('getOsCatalogItemDisplayText', () => {
  it('uses display name when available', () => {
    const item = catalogItem({ displayName: 'RHEL OS' });
    expect(getOsCatalogItemDisplayText(item, '1.0.0')).toBe('RHEL OS 1.0.0');
  });

  it('falls back to metadata name when display name is empty', () => {
    const item = catalogItem({ displayName: '' });
    expect(getOsCatalogItemDisplayText(item, '2.0.0')).toBe('rhel-os 2.0.0');
  });
});

describe('getOsCatalogRefDisplayText', () => {
  it('shows item and version', () => {
    expect(
      getOsCatalogRefDisplayText({ item: 'rhel', version: '1.0.0' } as any),
    ).toBe('rhel 1.0.0');
  });

  it('shows only the item name when version is missing', () => {
    expect(
      getOsCatalogRefDisplayText({ item: 'rhel', version: '' } as any),
    ).toBe('rhel');
  });
});

describe('getOsDisplayText', () => {
  it('uses catalog item display name when present', () => {
    const item = catalogItem({ displayName: 'RHEL OS' });
    const ref = { item: 'rhel-os', version: '1.0.0' } as any;
    const result = getOsDisplayText(ref, item, undefined);
    expect(result.currentVersionText).toBe('RHEL OS 1.0.0');
    expect(result.nextVersionText).toBeNull();
  });

  it('shows next version when available', () => {
    const item = catalogItem({ displayName: 'RHEL OS' });
    const ref = { item: 'rhel-os', version: '1.0.0' } as any;
    const next = { version: '2.0.0' } as any;
    const result = getOsDisplayText(ref, item, next);
    expect(result.currentVersionText).toBe('RHEL OS 1.0.0');
    expect(result.nextVersionText).toBe('RHEL OS 2.0.0');
  });

  it('falls back to ref display text when no catalog item', () => {
    const ref = { item: 'rhel-os', version: '1.0.0' } as any;
    const result = getOsDisplayText(ref, undefined, undefined);
    expect(result.currentVersionText).toBe('rhel-os 1.0.0');
    expect(result.nextVersionText).toBeNull();
  });

  it('shows next version even without catalog item', () => {
    const ref = { item: 'rhel-os', version: '1.0.0' } as any;
    const next = { version: '2.0.0' } as any;
    const result = getOsDisplayText(ref, undefined, next);
    expect(result.nextVersionText).toBe('rhel-os 2.0.0');
  });
});
