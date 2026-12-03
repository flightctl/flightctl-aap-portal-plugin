import { fleetUpdateOperation } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/operations';
import {
  FLIGHTCTL_AAP_PORTAL_API_VERSION,
  flightctlAapPortalManifest,
} from './manifest';

describe('flightctlAapPortalManifest', () => {
  it('uses the plugin id and owner-prefixes every capability', () => {
    expect(flightctlAapPortalManifest.id).toBe('flightctl-aap-portal-plugin');
    expect(flightctlAapPortalManifest.capabilities.length).toBeGreaterThan(0);
    for (const capability of flightctlAapPortalManifest.capabilities) {
      expect(
        capability.id.startsWith(`${flightctlAapPortalManifest.id}.`),
      ).toBe(true);
      expect(capability.ownerPlugin).toBe(flightctlAapPortalManifest.id);
    }
  });

  it('targets the host contract version', () => {
    expect(flightctlAapPortalManifest.apiVersion).toBe(
      FLIGHTCTL_AAP_PORTAL_API_VERSION,
    );
    expect(FLIGHTCTL_AAP_PORTAL_API_VERSION).toBe('0.1.0');
    for (const capability of flightctlAapPortalManifest.capabilities) {
      expect(capability.minimumHostApiVersion).toBe(
        FLIGHTCTL_AAP_PORTAL_API_VERSION,
      );
    }
  });

  it('declares the operation the backend registers', () => {
    expect(flightctlAapPortalManifest.operations?.map(op => op.id)).toEqual([
      fleetUpdateOperation.id,
    ]);
  });
});
