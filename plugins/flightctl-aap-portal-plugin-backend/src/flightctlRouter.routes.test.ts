import { EventEmitter } from 'node:events';
import * as https from 'node:https';
import express from 'express';
import request from 'supertest';
import { ConfigReader } from '@backstage/config';
import { AuthorizeResult } from '@backstage/plugin-permission-common';
import {
  PortalOperations,
  type PortalContext,
} from '@ansible/portal-plugin-node';
import { createFlightctlRouter } from './flightctlRouter';
import { registerFleetOperations } from './operations';

jest.mock('node:https', () => ({ request: jest.fn() }));

const config = new ConfigReader({
  flightctlAapPortalPlugin: {
    api: { baseUrl: 'https://flightctl.example.test' },
  },
});

const ACME = { metadata: { name: 'acme-uuid' }, spec: { externalId: 'acme' } };
const BETA = { metadata: { name: 'beta-uuid' }, spec: { externalId: 'beta' } };

type UpstreamCall = {
  url: URL;
  options: https.RequestOptions;
  body?: string;
};

type FlightctlResponse = { status: number; body: unknown } | { error: Error };

/** Queues canned Flightctl responses and records every upstream call. */
function mockFlightctl(responses: FlightctlResponse[]): UpstreamCall[] {
  const calls: UpstreamCall[] = [];
  const mocked = https.request as unknown as jest.Mock;
  mocked.mockImplementation(
    (url: URL, options: https.RequestOptions, cb: any) => {
      const call: UpstreamCall = { url, options };
      calls.push(call);
      const response = responses[calls.length - 1];
      if (!response) throw new Error(`Unexpected Flightctl call to ${url}`);
      const req = new EventEmitter() as any;
      req.setTimeout = () => req;
      req.destroy = () => {};
      req.end = (payload?: string) => {
        if (payload) call.body = payload;
        if ('error' in response) {
          setImmediate(() => req.emit('error', response.error));
          return;
        }
        const res = new EventEmitter() as any;
        res.statusCode = response.status;
        res.setEncoding = () => {};
        cb(res);
        setImmediate(() => {
          res.emit(
            'data',
            typeof response.body === 'string'
              ? response.body
              : JSON.stringify(response.body),
          );
          res.emit('end');
        });
      };
      return req;
    },
  );
  return calls;
}

function createApp(params: {
  context?: PortalContext;
  decision?: AuthorizeResult;
}) {
  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    child: jest.fn(),
  };
  const organizations = {
    resolve: jest.fn(),
    resolveAll: jest
      .fn()
      .mockResolvedValue(params.context?.organizationIds ?? []),
  };
  const operations = new PortalOperations(
    logger as never,
    organizations as never,
    { check: jest.fn() } as never,
  );
  registerFleetOperations({ operations, config });
  const permissions = {
    authorize: jest
      .fn()
      .mockResolvedValue([
        { result: params.decision ?? AuthorizeResult.ALLOW },
      ]),
  };
  const portalPlugin = {
    createMiddleware: jest.fn(() => (req: any, _res: any, next: any) => {
      req.portalContext = params.context;
      next();
    }),
    emitAuditEvent: jest.fn(),
  };
  const app = express();
  app.use(
    createFlightctlRouter({
      portalPlugin,
      operations,
      httpAuth: {
        credentials: jest.fn().mockResolvedValue({
          $$type: '@backstage/BackstageCredentials',
          principal: {
            type: 'user',
            userEntityRef: params.context?.userEntityRef ?? 'user:default/none',
          },
        }),
      },
      userInfo: {},
      logger,
      organizations,
      permissions,
      config,
    } as never),
  );
  return { app, logger };
}

const context = (user: string, organizations: string[]): PortalContext => ({
  userEntityRef: `user:default/${user}`,
  userId: user,
  organizationIds: organizations,
});

const aapToken = { 'x-rhaap-access-token': 'aap-token' };
const osPatch = [
  { op: 'replace', path: '/spec/template/spec/os', value: 'quay.io/os:1' },
];

beforeEach(() => {
  (https.request as unknown as jest.Mock).mockReset();
});

describe('Flightctl proxy routes', () => {
  it('returns 401 without upstream calls when the middleware has no identity', async () => {
    const { app } = createApp({ context: undefined });

    const response = await request(app).get('/fleets').set(aapToken);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Sign in to Portal first.');
    expect(https.request).not.toHaveBeenCalled();
  });

  it('denies a fleet update before calling Flightctl', async () => {
    const calls = mockFlightctl([{ status: 200, body: { items: [ACME] } }]);
    const { app, logger } = createApp({
      context: context('alice', ['acme']),
      decision: AuthorizeResult.DENY,
    });

    const response = await request(app)
      .patch('/fleets/fleet-1')
      .set(aapToken)
      .send(osPatch);

    expect(response.status).toBe(403);
    expect(calls.some(call => call.options.method === 'PATCH')).toBe(false);
    expect(logger.info).toHaveBeenCalledWith(
      '[portal-audit]',
      expect.objectContaining({
        operationId: 'flightctl-aap-portal-plugin.fleet.update',
        outcome: 'FAILURE',
      }),
    );
  });

  it('requires an organization selection when several are available', async () => {
    mockFlightctl([{ status: 200, body: { items: [ACME, BETA] } }]);
    const { app } = createApp({ context: context('bob', ['acme', 'beta']) });

    const response = await request(app).get('/fleets').set(aapToken);

    expect(response.status).toBe(428);
    expect(response.body.code).toBe('ORGANIZATION_REQUIRED');
  });

  it('rejects a stored organization the server no longer reports', async () => {
    mockFlightctl([{ status: 200, body: { items: [ACME] } }]);
    const { app } = createApp({ context: context('carol', ['acme']) });

    const response = await request(app)
      .get('/fleets')
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'gone-uuid');

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('ORGANIZATION_UNAVAILABLE');
  });

  it('forwards the selected organization and relays the Flightctl response', async () => {
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: { items: [ACME] } },
    ]);
    const { app } = createApp({ context: context('dave', ['acme']) });

    const response = await request(app)
      .get('/fleets')
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ items: [ACME] });
    expect(calls[0].url.pathname).toBe('/api/v1/organizations');
    expect(calls[0].options.headers).toMatchObject({
      Authorization: 'Bearer aap-token',
    });
    expect(calls[1].url.pathname).toBe('/api/v1/fleets');
    expect(calls[1].url.searchParams.get('org_id')).toBe('acme-uuid');
  });

  it('maps an organization lookup 5xx to 502', async () => {
    mockFlightctl([{ status: 503, body: { error: 'upstream unavailable' } }]);
    const { app } = createApp({ context: context('grace', ['acme']) });

    const response = await request(app).get('/fleets').set(aapToken);

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: 'Flightctl organization lookup failed (503).',
    });
  });

  it('maps a Flightctl network failure to 502', async () => {
    mockFlightctl([{ error: new Error('connect ECONNREFUSED') }]);
    const { app } = createApp({ context: context('heidi', ['acme']) });

    const response = await request(app).get('/fleets').set(aapToken);

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: 'connect ECONNREFUSED' });
  });

  it('passes through Flightctl error status and body from fleet routes', async () => {
    const upstreamError = {
      kind: 'Status',
      status: 'Failure',
      message: 'Fleet service is temporarily unavailable.',
      code: 503,
    };
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 503, body: upstreamError },
    ]);
    const { app } = createApp({ context: context('ivan', ['acme']) });

    const response = await request(app)
      .get('/fleets')
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(503);
    expect(response.body).toEqual(upstreamError);
    expect(calls).toHaveLength(2);
  });

  it('dispatches the fleet update through the registered operation', async () => {
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: { items: [ACME] } },
      { status: 202, body: { kind: 'Fleet', metadata: { name: 'fleet-1' } } },
    ]);
    const { app, logger } = createApp({ context: context('frank', ['acme']) });

    const response = await request(app)
      .patch('/fleets/fleet-1')
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid')
      .send(osPatch);

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      kind: 'Fleet',
      metadata: { name: 'fleet-1' },
    });
    expect(calls[1].url.pathname).toBe('/api/v1/organizations');
    expect(calls[2].url.pathname).toBe('/api/v1/fleets/fleet-1');
    expect(calls[2].url.searchParams.get('org_id')).toBe('acme-uuid');
    expect(calls[2].options).toMatchObject({
      method: 'PATCH',
      headers: expect.objectContaining({
        Authorization: 'Bearer aap-token',
        'Content-Type': 'application/json-patch+json',
      }),
    });
    expect(JSON.parse(calls[2].body!)).toEqual(osPatch);
    expect(logger.info).toHaveBeenCalledWith(
      '[portal-audit]',
      expect.objectContaining({
        operationId: 'flightctl-aap-portal-plugin.fleet.update',
        organizationId: 'acme',
        outcome: 'SUCCESS',
      }),
    );
  });

  it('rejects an invalid fleet name or patch before calling Flightctl', async () => {
    const { app } = createApp({ context: context('erin', ['acme']) });

    const badName = await request(app)
      .patch('/fleets/Not_A_Fleet')
      .set(aapToken)
      .send(osPatch);
    const badPatch = await request(app)
      .patch('/fleets/fleet-1')
      .set(aapToken)
      .send([{ op: 'replace', path: '/spec/replicas', value: 2 }]);

    expect(badName.status).toBe(400);
    expect(badPatch.status).toBe(400);
    expect(https.request).not.toHaveBeenCalled();
  });

  it('uses the default limit and forwards fieldSelector and continue', async () => {
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: { items: [], metadata: {} } },
    ]);
    const { app } = createApp({ context: context('pat', ['acme']) });

    const response = await request(app)
      .get('/fleets')
      .query({ fieldSelector: 'metadata.name=fleet-1', continue: 'tok' })
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(200);
    const fleetUrl = calls[1].url;
    expect(fleetUrl.searchParams.get('limit')).toBe('100');
    expect(fleetUrl.searchParams.get('fieldSelector')).toBe(
      'metadata.name=fleet-1',
    );
    expect(fleetUrl.searchParams.get('continue')).toBe('tok');
  });

  it('rejects an invalid fleet page limit', async () => {
    const { app } = createApp({ context: context('qi', ['acme']) });

    const response = await request(app)
      .get('/fleets')
      .query({ limit: '-5' })
      .set(aapToken);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/limit/i);
    expect(https.request).not.toHaveBeenCalled();
  });

  it('caps the fleet limit at the server maximum', async () => {
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: { items: [] } },
    ]);
    const { app } = createApp({ context: context('cap', ['acme']) });

    await request(app)
      .get('/fleets')
      .query({ limit: '999' })
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(calls[1].url.searchParams.get('limit')).toBe('100');
  });

  it('requires a fieldSelector for event queries', async () => {
    const { app } = createApp({ context: context('sam', ['acme']) });

    const response = await request(app).get('/events').set(aapToken);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/fieldSelector/i);
    expect(https.request).not.toHaveBeenCalled();
  });

  it('rejects an oversized event fieldSelector', async () => {
    const { app } = createApp({ context: context('max', ['acme']) });

    const response = await request(app)
      .get('/events')
      .query({ fieldSelector: 'x'.repeat(2049) })
      .set(aapToken);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/shorter/i);
    expect(https.request).not.toHaveBeenCalled();
  });

  it('rejects invalid fleet names for catalog item queries', async () => {
    const { app } = createApp({ context: context('cat', ['acme']) });

    const noFleet = await request(app).get('/catalogitems').set(aapToken);
    const badFleet = await request(app)
      .get('/catalogitems')
      .query({ fleet: 'NOT VALID' })
      .set(aapToken);

    expect(noFleet.status).toBe(400);
    expect(badFleet.status).toBe(400);
    expect(https.request).not.toHaveBeenCalled();
  });

  it('returns catalog items for valid fleet names', async () => {
    const catalogResponse = {
      items: [
        { metadata: { name: 'item-1' }, spec: { fleetName: 'fleet-a' } },
      ],
    };
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: catalogResponse },
    ]);
    const { app } = createApp({ context: context('lu', ['acme']) });

    const response = await request(app)
      .get('/catalogitems')
      .query({ fleet: 'fleet-a' })
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
    expect(calls[1].url.pathname).toBe('/api/v1/catalogitems');
    expect(calls[1].url.searchParams.get('fieldSelector')).toBe(
      'fleet in (fleet-a)',
    );
  });

  it('returns 502 when catalog response has no items array', async () => {
    mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: { unexpected: true } },
    ]);
    const { app } = createApp({ context: context('mal', ['acme']) });

    const response = await request(app)
      .get('/catalogitems')
      .query({ fleet: 'fleet-a' })
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(502);
    expect(response.body.error).toMatch(/invalid catalog/i);
  });

  it('proxies the device summary with the selected organization', async () => {
    const summary = { total: 10, online: 8 };
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: summary },
    ]);
    const { app } = createApp({ context: context('dev', ['acme']) });

    const response = await request(app)
      .get('/devices')
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(summary);
    expect(calls[1].url.searchParams.get('org_id')).toBe('acme-uuid');
    expect(calls[1].url.searchParams.get('summaryOnly')).toBe('true');
  });

  it('proxies permission checks with the selected organization', async () => {
    const perms = { items: [{ resource: 'fleet', verbs: ['get'] }] };
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 200, body: perms },
    ]);
    const { app } = createApp({ context: context('perm', ['acme']) });

    const response = await request(app)
      .get('/permissions')
      .set(aapToken)
      .set('X-FlightCtl-Organization-ID', 'acme-uuid');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(perms);
    expect(calls[1].url.pathname).toBe('/api/v1/auth/permissions');
    expect(calls[1].url.searchParams.get('org_id')).toBe('acme-uuid');
  });
});
