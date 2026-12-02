import { Fleet } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';

export type OsType = 'catalog' | 'custom' | 'none';

const assertNever = (value: never): never => {
  throw new Error(`Unknown OS mode: ${value}`);
};

export const getFleetOsMode = (fleet: Fleet): OsType => {
  const osSpec = fleet.spec.template.spec.os;
  if (osSpec?.catalogItemRef) {
    return 'catalog';
  }
  if (osSpec?.image) {
    return 'custom';
  }
  return 'none';
};

export const getFleetOsSourceDetail = (
  osMode: OsType,
  brandName: string,
): string => {
  switch (osMode) {
    case 'catalog':
      return 'Managed catalog OS. Portal can set a new target when a newer version is available.';
    case 'custom':
      return `Manual image URL. Portal cannot change the OS - manage image updates in ${brandName}.`;
    case 'none':
      return `OS image can be assigned in ${brandName}. Use a Software Catalog OS to enable Portal updates.`;
    default:
      return assertNever(osMode);
  }
};

export const getOsSourceLabel = (osMode: OsType): string => {
  switch (osMode) {
    case 'catalog':
      return 'Software Catalog';
    case 'custom':
      return 'Custom image';
    case 'none':
      return 'Not set';
    default:
      return assertNever(osMode);
  }
};
