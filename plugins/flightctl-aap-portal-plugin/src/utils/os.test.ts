import { getFleetOsMode, getFleetOsSourceDetail, getOsSourceLabel } from './os';
import type { Fleet } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';

function fleet(os: Record<string, unknown> | undefined): Fleet {
  return {
    spec: { template: { spec: { os } } },
  } as unknown as Fleet;
}

describe('getFleetOsMode', () => {
  it('returns catalog when catalogItemRef is present', () => {
    expect(
      getFleetOsMode(fleet({ catalogItemRef: { item: 'os', catalog: 'c' } })),
    ).toBe('catalog');
  });

  it('returns custom when only image is present', () => {
    expect(getFleetOsMode(fleet({ image: 'quay.io/os:1' }))).toBe('custom');
  });

  it('returns none when os has no ref or image', () => {
    expect(getFleetOsMode(fleet({}))).toBe('none');
  });

  it('returns none when os is undefined', () => {
    expect(getFleetOsMode(fleet(undefined))).toBe('none');
  });
});

describe('getFleetOsSourceDetail', () => {
  it('describes catalog mode', () => {
    expect(getFleetOsSourceDetail('catalog', 'FC')).toMatch(/catalog/i);
  });

  it('describes custom mode with the brand name', () => {
    expect(getFleetOsSourceDetail('custom', 'Flight Control')).toContain(
      'Flight Control',
    );
  });

  it('describes none mode with the brand name', () => {
    expect(getFleetOsSourceDetail('none', 'FC')).toContain('FC');
  });
});

describe('getOsSourceLabel', () => {
  it.each([
    ['catalog', 'Software Catalog'],
    ['custom', 'Custom image'],
    ['none', 'Not set'],
  ] as const)('labels %s as %s', (mode, label) => {
    expect(getOsSourceLabel(mode)).toBe(label);
  });
});
