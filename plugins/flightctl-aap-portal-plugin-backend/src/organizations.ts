import { NotAllowedError } from '@backstage/errors';
import type { OrganizationList } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import { flightctlApiCall, FlightctlRouteError } from './flightctlApi';

export async function fetchFlightctlOrganizations(connection: {
  apiBaseUrl: string;
  accessToken: string;
  skipTlsVerify: boolean;
}): Promise<unknown> {
  const result = await flightctlApiCall(
    new URL('/api/v1/organizations', connection.apiBaseUrl),
    connection,
  );
  if (result.status < 200 || result.status >= 300) {
    throw new FlightctlRouteError(
      502,
      `Flightctl organization lookup failed (${result.status}).`,
    );
  }
  return (result.body as OrganizationList | undefined)?.items;
}

export type OrganizationCandidate = {
  id: string;
  name: string;
  /** Portal/AAP organization this Flightctl organization maps to. */
  portalOrganization: string;
  /** Set only when several organizations share the same name. */
  description?: string;
};

// Same header the Flightctl UI uses, so both clients share one contract.
export const SELECTED_ORGANIZATION_HEADER = 'X-FlightCtl-Organization-ID';
export const ORGANIZATION_REQUIRED_CODE = 'ORGANIZATION_REQUIRED';

export class OrganizationSelectionRequiredError extends NotAllowedError {
  readonly code = ORGANIZATION_REQUIRED_CODE;
}

export const ORGANIZATION_UNAVAILABLE_CODE = 'ORGANIZATION_UNAVAILABLE';

/** The client's stored organization is gone from the caller's list. */
export class OrganizationUnavailableError extends NotAllowedError {
  readonly code = ORGANIZATION_UNAVAILABLE_CODE;
}

type FlightctlOrganization = {
  metadata: { name: string };
  spec: { externalId: string; displayName?: unknown };
};

const isFlightctlOrganization = (
  item: unknown,
): item is FlightctlOrganization => {
  if (!item || typeof item !== 'object') return false;
  const { metadata, spec } = item as { metadata?: unknown; spec?: unknown };
  return (
    !!metadata &&
    typeof metadata === 'object' &&
    typeof (metadata as { name?: unknown }).name === 'string' &&
    !!spec &&
    typeof spec === 'object' &&
    typeof (spec as { externalId?: unknown }).externalId === 'string'
  );
};

/**
 * Flightctl stores the AAP organization name in `externalId`, optionally behind
 * a deployment-wide prefix that includes its separator. Match an exact
 * (case-insensitive) name first, otherwise a suffix.
 */
function findFlightctlOrganization(
  organizations: readonly FlightctlOrganization[],
  portalOrganizationName: string,
): FlightctlOrganization | undefined {
  const externalId = (item: FlightctlOrganization) =>
    item.spec.externalId.trim().toLowerCase();
  const exact = organizations.filter(
    item => externalId(item) === portalOrganizationName,
  );
  const matches = exact.length
    ? exact
    : organizations.filter(item =>
        externalId(item).endsWith(portalOrganizationName),
      );
  return matches.length === 1 ? matches[0] : undefined;
}

const labelOf = (item: FlightctlOrganization): string => {
  const displayName = item.spec.displayName;
  if (typeof displayName === 'string' && displayName.trim()) {
    return displayName.trim();
  }
  return item.spec.externalId.trim();
};

/**
 * Keep only the Flightctl organizations that correspond to a Portal
 * organization.
 *
 * TODO: confirm this narrowing with the Portal team. RHEM-only operations could
 * use any organization Flightctl reports for the caller; the intersection is
 * here on the assumption that Portal's configured organization list is a
 * deployment-wide restriction. If it is not, return Flightctl's list unchanged.
 */
export function matchFlightctlOrganizations(
  items: unknown,
  portalOrganizationNames: readonly string[],
): OrganizationCandidate[] {
  if (!Array.isArray(items)) return [];
  const organizations = items.filter(isFlightctlOrganization);

  const selected = new Map<
    string,
    { portalOrganization: string; item: FlightctlOrganization }
  >();
  for (const name of portalOrganizationNames) {
    const normalized = name.trim().toLowerCase();
    if (!normalized || selected.has(normalized)) continue;
    const item = findFlightctlOrganization(organizations, normalized);
    if (item) {
      selected.set(normalized, { portalOrganization: name.trim(), item });
    }
  }

  const matches = [...selected.values()];
  const idsByName = new Map<string, number>();
  for (const { item } of matches) {
    const id = item.metadata.name;
    idsByName.set(id, (idsByName.get(id) ?? 0) + 1);
  }
  const kept = matches.filter(
    ({ item }) => idsByName.get(item.metadata.name) === 1,
  );

  const labels = new Map<string, number>();
  for (const { item } of kept) {
    const name = labelOf(item);
    labels.set(name, (labels.get(name) ?? 0) + 1);
  }

  return kept
    .map(({ portalOrganization, item }) => {
      const name = labelOf(item);
      return labels.get(name)! > 1
        ? {
            id: item.metadata.name,
            name,
            portalOrganization,
            description: item.metadata.name,
          }
        : { id: item.metadata.name, name, portalOrganization };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** Use the requested organization when valid, otherwise the only candidate. */
export function selectOrganization(
  requestedId: string | undefined,
  candidates: readonly OrganizationCandidate[],
): OrganizationCandidate {
  if (!candidates.length) {
    throw new NotAllowedError(
      'No Flightctl organization is available for this Portal user.',
    );
  }
  const requested = requestedId?.trim();
  if (requested) {
    const match = candidates.find(candidate => candidate.id === requested);
    if (!match) {
      throw new OrganizationUnavailableError(
        `The selected organization '${requested}' is not available.`,
      );
    }
    return match;
  }
  if (candidates.length === 1) return candidates[0];
  throw new OrganizationSelectionRequiredError('Select an organization first.');
}
