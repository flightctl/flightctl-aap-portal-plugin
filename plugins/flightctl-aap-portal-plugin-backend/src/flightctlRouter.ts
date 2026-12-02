import type {
  HttpAuthService,
  LoggerService,
  PermissionsService,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import type { Config } from '@backstage/config';
import {
  AuthenticationError,
  InputError,
  NotAllowedError,
} from '@backstage/errors';
import type {
  ActiveOrganizationResolver,
  PortalContext,
  PortalOperations,
  PortalPlugin,
} from '@ansible/portal-plugin-node';
import type { PatchRequest } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import { fleetUpdateOperation } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/operations';
import type { CatalogItemList } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';
import express from 'express';
import {
  flightctlApiCall,
  FlightctlRouteError,
  type FlightctlApiResult,
} from './flightctlApi';
import { readAapToken, requirePortalContext } from './requestContext';
import {
  fetchFlightctlOrganizations,
  matchFlightctlOrganizations,
  OrganizationSelectionRequiredError,
  OrganizationUnavailableError,
  ORGANIZATION_REQUIRED_CODE,
  ORGANIZATION_UNAVAILABLE_CODE,
  selectOrganization,
  SELECTED_ORGANIZATION_HEADER,
  type OrganizationCandidate,
} from './organizations';

type FlightctlRequestOptions = {
  apiBaseUrl: string;
  accessToken: string;
  /** Flightctl organization UUID, sent as `org_id`. */
  organizationId: string;
  /** Portal organization that UUID maps to, used for audit attribution. */
  portalOrganization: string;
  skipTlsVerify: boolean;
};

type FlightctlRouterOptions = {
  portalPlugin: PortalPlugin;
  operations: PortalOperations;
  httpAuth: HttpAuthService;
  userInfo: UserInfoService;
  logger: LoggerService;
  organizations: ActiveOrganizationResolver;
  permissions: PermissionsService;
  config: Config;
};

type PortalRequest = express.Request & { portalContext?: PortalContext };

const organizationCache = new Map<string, Promise<OrganizationCandidate[]>>();

type FleetListQuery = {
  fieldSelector?: string;
  limit: number;
  continueToken?: string;
};

type FleetEventQuery = {
  fieldSelector?: string;
  limit: number;
  continueToken?: string;
};

const MAX_CACHED_ORGANIZATIONS = 1000;
const MAX_FLEET_NAMES_PER_SELECTOR = 100;
const MAX_FLEET_LIMIT = 100;
const MAX_EVENT_LIMIT = 500;
const MAX_FLEET_NAME_LENGTH = 253;
const MAX_EVENT_FIELD_SELECTOR_LENGTH = 2048;
const FLEET_NAME_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const FLEET_OS_SPEC_PATH = '/spec/template/spec/os';

// Retrieves the fleets.
async function fetchFleets(
  options: FlightctlRequestOptions,
  query: FleetListQuery,
): Promise<FlightctlApiResult> {
  const url = new URL('/api/v1/fleets', options.apiBaseUrl);
  url.searchParams.set('org_id', options.organizationId);
  url.searchParams.set('addDevicesSummary', 'true');
  if (query.fieldSelector) {
    url.searchParams.set('fieldSelector', query.fieldSelector);
  }
  url.searchParams.set('limit', String(query.limit));
  if (query.continueToken) {
    url.searchParams.set('continue', query.continueToken);
  }

  return flightctlApiCall(url, options);
}

// Retrieves a fleet and its device summary.
async function fetchFleetDetails(
  options: FlightctlRequestOptions,
  fleetName: string,
): Promise<FlightctlApiResult> {
  const url = new URL(
    `/api/v1/fleets/${encodeURIComponent(fleetName)}`,
    options.apiBaseUrl,
  );
  url.searchParams.set('org_id', options.organizationId);
  url.searchParams.set('addDevicesSummary', 'true');

  return flightctlApiCall(url, options);
}

// Retrieves fleet events using the caller's field selector.
async function fetchFleetEvents(
  options: FlightctlRequestOptions,
  query: FleetEventQuery,
): Promise<FlightctlApiResult> {
  const url = new URL('/api/v1/events', options.apiBaseUrl);
  url.searchParams.set('org_id', options.organizationId);
  if (query.fieldSelector) {
    url.searchParams.set('fieldSelector', query.fieldSelector);
  }
  url.searchParams.set('limit', String(query.limit));
  if (query.continueToken) {
    url.searchParams.set('continue', query.continueToken);
  }

  return flightctlApiCall(url, options);
}

// Retrieves the device summary without fetching the device list.
async function fetchDeviceSummary(
  options: FlightctlRequestOptions,
): Promise<FlightctlApiResult> {
  const url = new URL('/api/v1/devices', options.apiBaseUrl);
  url.searchParams.set('org_id', options.organizationId);
  url.searchParams.set('summaryOnly', 'true');

  return flightctlApiCall(url, options);
}

// Retrieves the permissions of the authenticated user.
async function fetchPermissions(
  options: FlightctlRequestOptions,
): Promise<FlightctlApiResult> {
  const url = new URL('/api/v1/auth/permissions', options.apiBaseUrl);
  // Flightctl rejects org-scoped endpoints for multi-org users without org_id.
  url.searchParams.set('org_id', options.organizationId);

  return flightctlApiCall(url, options);
}

// Retrieves the catalog items associated to the given fleet names.
async function fetchCatalogItems(
  options: FlightctlRequestOptions,
  fleetNames: string[],
): Promise<FlightctlApiResult> {
  const url = new URL('/api/v1/catalogitems', options.apiBaseUrl);
  url.searchParams.set('org_id', options.organizationId);
  url.searchParams.set('fieldSelector', `fleet in (${fleetNames.join(',')})`);

  const result = await flightctlApiCall(url, options);
  if (result.status < 200 || result.status >= 300) {
    return result;
  }

  const list = result.body as CatalogItemList;
  if (!list || typeof list !== 'object' || !Array.isArray(list.items)) {
    return {
      status: 502,
      body: { error: 'Flightctl returned an invalid catalog item list.' },
    };
  }

  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidString(
  value: unknown,
  acceptEmpty: boolean = false,
): value is string {
  return typeof value === 'string' && (acceptEmpty || value.length > 0);
}

function readOptionalQueryString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function readBoundedQueryLimit(
  value: unknown,
  maximum: number,
): number | undefined {
  if (value === undefined) return maximum;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined;

  const limit = Number(value);
  return Number.isSafeInteger(limit) && limit > 0
    ? Math.min(limit, maximum)
    : undefined;
}

/**
 * Transport-level check for the only patch the UI sends today: one `replace`
 * on the fleet OS path. It is narrower than the operation's declared `/spec`
 * JSON Patch schema, which the dispatcher validates for every call.
 * shortcut: only the OS update is supported; broaden this (or drop it and rely
 * on the schema) when other fleet sections become editable.
 */
export function isFleetPatch(value: unknown): value is PatchRequest {
  if (!Array.isArray(value) || value.length !== 1) return false;

  const [operation] = value;
  if (
    !isRecord(operation) ||
    operation.op !== 'replace' ||
    !isValidString(operation.path) ||
    (operation.path !== FLEET_OS_SPEC_PATH &&
      !operation.path.startsWith(`${FLEET_OS_SPEC_PATH}/`))
  ) {
    return false;
  }

  return true;
}

function readFleetNames(req: express.Request): string[] | undefined {
  const rawValues = Array.isArray(req.query.fleet)
    ? req.query.fleet
    : [req.query.fleet];
  const values = rawValues.filter(
    (value): value is string => typeof value === 'string',
  );

  const uniqueValues = Array.from(new Set(values));
  if (
    values.length === 0 ||
    values.length !== rawValues.length ||
    uniqueValues.length > MAX_FLEET_NAMES_PER_SELECTOR ||
    values.some(
      name =>
        name.length > MAX_FLEET_NAME_LENGTH || !FLEET_NAME_PATTERN.test(name),
    )
  ) {
    return undefined;
  }

  return uniqueValues;
}

// Cache the Portal-to-Flightctl organization map per user.
// Only the /organizations route refreshes it; every other route reuses the
// entry, so a rename surfaces on the next session or backend restart.
// shortcut: a rename is invisible in a long-lived tab, invalidate on demand if
// organizations become editable through the plugin.
export function cachedOrganizations(
  cache: Map<string, Promise<OrganizationCandidate[]>>,
  key: string,
  resolve: () => Promise<OrganizationCandidate[]>,
  refresh = false,
): Promise<OrganizationCandidate[]> {
  const cached = refresh ? undefined : cache.get(key);
  if (cached) return cached;
  if (cache.size >= MAX_CACHED_ORGANIZATIONS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const pending = resolve();
  cache.set(key, pending);
  pending.catch(() => {
    if (cache.get(key) === pending) cache.delete(key);
  });
  return pending;
}

async function resolveOrganizationCandidates(
  req: express.Request,
  options: FlightctlRouterOptions,
  refresh = false,
): Promise<{
  connection: Omit<
    FlightctlRequestOptions,
    'organizationId' | 'portalOrganization'
  >;
  candidates: OrganizationCandidate[];
}> {
  const apiBaseUrl = options.config.getOptionalString(
    'flightctlAapPortalPlugin.api.baseUrl',
  );
  if (!apiBaseUrl) {
    throw new FlightctlRouteError(
      500,
      'Configure flightctlAapPortalPlugin.api.baseUrl.',
    );
  }

  const context = requirePortalContext(req as PortalRequest);
  const connection = {
    apiBaseUrl,
    accessToken: readAapToken(req),
    skipTlsVerify:
      options.config.getOptionalBoolean(
        'flightctlAapPortalPlugin.api.skipTlsVerify',
      ) ?? false,
  };
  const candidates = await cachedOrganizations(
    organizationCache,
    `${apiBaseUrl}\0${context.userEntityRef}\0${[...context.organizationIds]
      .sort()
      .join('\0')}`,
    async () => {
      const organizations = await fetchFlightctlOrganizations(connection);
      const matchedOrganizations = matchFlightctlOrganizations(
        organizations,
        context.organizationIds,
      );
      if (
        Array.isArray(organizations) &&
        organizations.length > matchedOrganizations.length
      ) {
        options.logger.info(
          `flightctl-aap-portal-plugin: ${organizations.length} Flightctl organizations for ${context.userEntityRef}, ${matchedOrganizations.length} kept after narrowing to Portal organizations.`,
        );
      }
      return matchedOrganizations;
    },
    refresh,
  );
  return { connection, candidates };
}

async function resolveFlightctlRequestOptions(
  req: express.Request,
  options: FlightctlRouterOptions,
): Promise<FlightctlRequestOptions> {
  const { connection, candidates } = await resolveOrganizationCandidates(
    req,
    options,
  );
  const organization = selectOrganization(
    req.header(SELECTED_ORGANIZATION_HEADER),
    candidates,
  );
  return {
    ...connection,
    organizationId: organization.id,
    portalOrganization: organization.portalOrganization,
  };
}

async function proxyFlightctlRequest(
  req: express.Request,
  res: express.Response,
  routerOptions: FlightctlRouterOptions,
  request: (options: FlightctlRequestOptions) => Promise<FlightctlApiResult>,
): Promise<void> {
  try {
    const requestOptions = await resolveFlightctlRequestOptions(
      req,
      routerOptions,
    );
    const result = await request(requestOptions);
    res.status(result.status).json(result.body);
  } catch (error) {
    res.status(errorStatus(error)).json(errorBody(error));
  }
}

function errorStatus(error: unknown): number {
  if (error instanceof FlightctlRouteError) return error.status;
  if (error instanceof InputError) return 400;
  if (error instanceof OrganizationSelectionRequiredError) return 428;
  if (error instanceof NotAllowedError) return 403;
  if (error instanceof AuthenticationError) return 401;
  return 502;
}

function errorBody(error: unknown): { error: string; code?: string } {
  const message =
    error instanceof Error
      ? error.message
      : 'Failed to call the Flightctl API.';
  if (error instanceof OrganizationSelectionRequiredError) {
    return { error: message, code: ORGANIZATION_REQUIRED_CODE };
  }
  if (error instanceof OrganizationUnavailableError) {
    return { error: message, code: ORGANIZATION_UNAVAILABLE_CODE };
  }
  return { error: message };
}

export function createFlightctlRouter(
  options: FlightctlRouterOptions,
): express.Router {
  const router = express.Router();

  router.use(
    options.portalPlugin.createMiddleware({
      httpAuth: options.httpAuth,
      userInfo: options.userInfo,
      logger: options.logger,
      organizations: options.organizations,
    }),
  );

  // Flightctl only lists the caller's organizations, so a match is usable.
  // This is the session-start refresh; other routes reuse the cached list.
  router.get('/organizations', async (req, res) => {
    try {
      const { candidates } = await resolveOrganizationCandidates(
        req,
        options,
        true,
      );
      res.json({ organizations: candidates });
    } catch (error) {
      res.status(errorStatus(error)).json(errorBody(error));
    }
  });

  router.get('/fleets', async (req, res) => {
    const limit = readBoundedQueryLimit(req.query.limit, MAX_FLEET_LIMIT);
    if (limit === undefined) {
      res.status(400).json({ error: 'Provide a positive integer limit.' });
      return;
    }

    const query: FleetListQuery = {
      fieldSelector: readOptionalQueryString(req.query.fieldSelector),
      limit,
      continueToken: readOptionalQueryString(req.query.continue),
    };
    await proxyFlightctlRequest(req, res, options, requestOptions =>
      fetchFleets(requestOptions, query),
    );
  });

  router.get('/fleets/:fleetName', async (req, res) => {
    const fleetName = req.params.fleetName;
    if (!FLEET_NAME_PATTERN.test(fleetName)) {
      res.status(400).json({ error: 'Provide a valid fleet name.' });
      return;
    }

    await proxyFlightctlRequest(req, res, options, requestOptions =>
      fetchFleetDetails(requestOptions, fleetName),
    );
  });

  router.get('/events', async (req, res) => {
    const fieldSelector = readOptionalQueryString(req.query.fieldSelector);
    if (!fieldSelector) {
      res.status(400).json({
        error: 'Provide a fieldSelector for an event request.',
      });
      return;
    }
    if (fieldSelector.length > MAX_EVENT_FIELD_SELECTOR_LENGTH) {
      res.status(400).json({
        error: 'Provide a shorter event fieldSelector.',
      });
      return;
    }

    const limit = readBoundedQueryLimit(req.query.limit, MAX_EVENT_LIMIT);
    if (limit === undefined) {
      res.status(400).json({ error: 'Provide a positive integer limit.' });
      return;
    }

    const query: FleetEventQuery = {
      fieldSelector,
      limit,
      continueToken: readOptionalQueryString(req.query.continue),
    };
    await proxyFlightctlRequest(req, res, options, requestOptions =>
      fetchFleetEvents(requestOptions, query),
    );
  });

  router.get('/devices', async (req, res) => {
    await proxyFlightctlRequest(req, res, options, fetchDeviceSummary);
  });

  router.get('/permissions', async (req, res) => {
    await proxyFlightctlRequest(req, res, options, fetchPermissions);
  });

  router.patch(
    '/fleets/:fleetName',
    express.json({
      limit: '64kb',
      type: ['application/json', 'application/json-patch+json'],
    }),
    async (req, res) => {
      const fleetName = req.params.fleetName;
      if (!FLEET_NAME_PATTERN.test(fleetName)) {
        res.status(400).json({ error: 'Provide a valid fleet name.' });
        return;
      }
      if (!isFleetPatch(req.body)) {
        res.status(400).json({
          error:
            'Expected one replace operation for the fleet operating system catalog reference.',
        });
        return;
      }

      try {
        // Express 5 request types differ from the plugin API's Express 4 types.
        const credentials = await options.httpAuth.credentials(req as any, {
          allow: ['user'],
        });
        const context = requirePortalContext(req as PortalRequest);
        // Resolving the selection validates it against the trusted memberships.
        const selection = await resolveFlightctlRequestOptions(req, options);
        const result = (await options.operations.execute(
          fleetUpdateOperation.id,
          {
            subject: { entityRef: context.userEntityRef },
            input: {
              fleetName,
              patch: req.body,
              flightctlOrgId: selection.organizationId,
              aapAccessToken: selection.accessToken,
            },
          },
          {
            credentials,
            ...context,
            organizationId: selection.portalOrganization,
          },
          options.permissions,
        )) as FlightctlApiResult;
        res.status(result.status).json(result.body);
      } catch (error) {
        res.status(errorStatus(error)).json(errorBody(error));
      }
    },
  );

  router.get('/catalogitems', async (req, res) => {
    const fleetNames = readFleetNames(req);
    if (!fleetNames) {
      res.status(400).json({
        error:
          'Provide between 1 and 100 valid fleet query parameters for a catalog item request.',
      });
      return;
    }

    await proxyFlightctlRequest(req, res, options, requestOptions =>
      fetchCatalogItems(requestOptions, fleetNames),
    );
  });

  return router;
}
