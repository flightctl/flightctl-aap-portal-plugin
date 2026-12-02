import type { PluginManifest } from '@ansible/portal-extension-api';
import { fleetUpdateOperation } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/operations';

/**
 * Host contract version this plugin was built against.
 * Must match the host's `HOST_API_VERSION` (pre-1.0.0: major and minor).
 */
export const FLIGHTCTL_AAP_PORTAL_API_VERSION = '0.1.0';

export const flightctlAapPortalManifest: PluginManifest = {
  id: 'flightctl-aap-portal-plugin',
  version: '0.1.0-alpha.0',
  apiVersion: FLIGHTCTL_AAP_PORTAL_API_VERSION,

  capabilities: [
    {
      id: 'flightctl-aap-portal-plugin.fleets',
      ownerPlugin: 'flightctl-aap-portal-plugin',
      displayName: 'Fleets',
      description:
        'Edge management capabilities for the Ansible Automation Portal.',
      // Not a catalog content capability; the pages apply to every fleet.
      appliesToContentTypes: '*',
      // shortcut: the manifest contract cannot target a PageBlueprint directly;
      // add a route entry point when the host supports standalone page launches.
      entryPoints: [],
      minimumHostApiVersion: FLIGHTCTL_AAP_PORTAL_API_VERSION,
    },
  ],

  entitlements: [],

  operations: [fleetUpdateOperation],
};
