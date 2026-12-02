import type { OperationDescriptor } from '@ansible/portal-extension-common';
import { createPermission } from '@backstage/plugin-permission-common';

/** Portal permission gating every fleet mutation. */
export const fleetUpdatePermission = createPermission({
  name: 'flightctl-aap-portal-plugin.fleet.update',
  attributes: { action: 'update' },
});

const fleetPatchSchema = {
  type: 'array',
  minItems: 1,
  items: {
    type: 'object',
    required: ['op', 'path'],
    properties: {
      op: { enum: ['add', 'remove', 'replace'] },
      path: { type: 'string', pattern: '^/spec(/.*)?$' },
      value: {},
    },
    // add and replace carry a value; remove does not.
    if: { properties: { op: { enum: ['add', 'replace'] } } },
    then: { required: ['value'], properties: { value: {} } },
  },
} as const;

/**
 * The AAP token and Flightctl organization are supplied by the plugin's own
 * transport until the SDK provides a way to pass user credentials to handlers.
 */
export type FleetUpdateInput = {
  fleetName: string;
  patch: unknown[];
  flightctlOrgId: string;
  aapAccessToken: string;
};

export const fleetUpdateOperation = {
  id: 'flightctl-aap-portal-plugin.fleet.update',
  version: '1.0.0',
  description: 'Apply JSON Patch operations within a fleet spec.',
  organizationScope: 'organization',
  permission: fleetUpdatePermission,
  exposure: { rest: true },
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['fleetName', 'patch', 'flightctlOrgId', 'aapAccessToken'],
    properties: {
      fleetName: { type: 'string', minLength: 1 },
      patch: fleetPatchSchema,
      flightctlOrgId: { type: 'string', minLength: 1 },
      aapAccessToken: { type: 'string', minLength: 1 },
    },
  },
  auditCategory: 'fleet-update',
  // add and remove change array contents, so replaying a request is not a no-op.
  idempotent: false,
} satisfies OperationDescriptor;
