import type { Config } from '@backstage/config';
import { NotAllowedError } from '@backstage/errors';
import type {
  OperationContext,
  PortalOperations,
} from '@ansible/portal-plugin-node';
import {
  fleetUpdateOperation,
  type FleetUpdateInput,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/operations';
import { flightctlApiCall, FlightctlRouteError } from './flightctlApi';
import {
  fetchFlightctlOrganizations,
  matchFlightctlOrganizations,
  selectOrganization,
} from './organizations';

async function handleFleetUpdate(
  input: FleetUpdateInput,
  context: OperationContext,
  config: Config,
) {
  const { fleetName, patch, flightctlOrgId, aapAccessToken } = input;
  const apiBaseUrl = config.getOptionalString(
    'flightctlAapPortalPlugin.api.baseUrl',
  );
  if (!apiBaseUrl) {
    throw new FlightctlRouteError(
      500,
      'Configure flightctlAapPortalPlugin.api.baseUrl.',
    );
  }
  if (!context.organizationId) {
    throw new NotAllowedError(
      'Select a Portal organization before updating a fleet.',
    );
  }
  const skipTlsVerify =
    config.getOptionalBoolean(
      'flightctlAapPortalPlugin.api.skipTlsVerify',
    ) ?? false;

  // Verify that the selected flightctl organization is valid for the Portal context.
  const organizations = await fetchFlightctlOrganizations({
    apiBaseUrl,
    accessToken: aapAccessToken,
    skipTlsVerify,
  });
  const organization = selectOrganization(
    flightctlOrgId,
    matchFlightctlOrganizations(organizations, [context.organizationId]),
  );

  const url = new URL(
    `/api/v1/fleets/${encodeURIComponent(fleetName)}`,
    apiBaseUrl,
  );
  url.searchParams.set('org_id', organization.id);

  // Send the PATCH request to the Flightctl API to update the fleet.
  return flightctlApiCall(
    url,
    {
      accessToken: aapAccessToken,
      skipTlsVerify,
    },
    {
      method: 'PATCH',
      contentType: 'application/json-patch+json',
      body: JSON.stringify(patch),
    },
  );
}

export function registerFleetOperations(options: {
  operations: PortalOperations;
  config: Config;
}): void {
  options.operations.register({
    pluginId: 'flightctl-aap-portal-plugin',
    descriptor: fleetUpdateOperation,
    async handler({ input }, context) {
      return handleFleetUpdate(
        input as FleetUpdateInput,
        context,
        options.config,
      );
    },
  });
}
