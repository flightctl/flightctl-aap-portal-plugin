import { EventEmitter } from 'node:events';
import * as https from 'node:https';
import { ConfigReader } from '@backstage/config';
import {
  PortalOperations,
  type OperationContext,
} from '@ansible/portal-plugin-node';
import { registerFleetOperations } from './operations';

jest.mock('node:https', () => ({ request: jest.fn() }));

const ACME = { metadata: { name: 'acme-uuid' }, spec: { externalId: 'acme' } };

type FlightctlResponse = { status: number; body: unknown } | { error: Error };

function mockFlightctl(responses: FlightctlResponse[]) {
  const calls: Array<{ url: URL; body?: string }> = [];
  const mocked = https.request as unknown as jest.Mock;
  mocked.mockImplementation(
    (url: URL, _options: https.RequestOptions, cb: any) => {
      const call: { url: URL; body?: string } = { url };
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

function createOperations(configOverrides: Record<string, unknown> = {}) {
  const config = new ConfigReader({
    flightctlAapPortalPlugin: {
      api: { baseUrl: 'https://flightctl.example.test' },
    },
    ...configOverrides,
  });
  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    child: jest.fn(),
  };
  const organizations = {
    resolve: jest.fn(),
    resolveAll: jest.fn().mockResolvedValue(['acme']),
  };
  const operations = new PortalOperations(
    logger as never,
    organizations as never,
    { check: jest.fn() } as never,
  );
  registerFleetOperations({ operations, config });
  return operations;
}

const updateInput = {
  fleetName: 'fleet-1',
  patch: [{ op: 'replace', path: '/spec/template/spec/os', value: {} }],
  flightctlOrgId: 'acme-uuid',
  aapAccessToken: 'aap-token',
};

const mockCredentials = {
  $$type: '@backstage/BackstageCredentials',
  principal: { type: 'user', userEntityRef: 'user:default/alice' },
};

const operationContext = {
  userEntityRef: 'user:default/alice',
  userId: 'alice',
  organizationId: 'acme',
  organizationIds: ['acme'],
  credentials: mockCredentials,
} as unknown as OperationContext;

const permissions = {
  authorize: jest
    .fn()
    .mockResolvedValue([{ result: 'ALLOW' as const }]),
};

beforeEach(() => {
  (https.request as unknown as jest.Mock).mockReset();
});

describe('fleet update operation handler', () => {
  it('throws when the API base URL is not configured', async () => {
    const config = new ConfigReader({});
    const logger = {
      info: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
      child: jest.fn(),
    };
    const organizations = {
      resolve: jest.fn().mockResolvedValue('acme'),
      resolveAll: jest.fn().mockResolvedValue(['acme']),
    };
    const operations = new PortalOperations(
      logger as never,
      organizations as never,
      { check: jest.fn() } as never,
    );
    registerFleetOperations({ operations, config });

    await expect(
      operations.execute(
        'flightctl-aap-portal-plugin.fleet.update',
        { subject: { entityRef: 'user:default/alice' }, input: updateInput },
        operationContext,
        permissions as never,
      ),
    ).rejects.toThrow(/baseUrl/);
  });

  it('rejects operations without an organization context', async () => {
    const operations = createOperations();
    const noOrgContext = {
      ...operationContext,
      organizationId: undefined,
      organizationIds: [],
    };

    await expect(
      operations.execute(
        'flightctl-aap-portal-plugin.fleet.update',
        { subject: { entityRef: 'user:default/bob' }, input: updateInput },
        noOrgContext as any,
        permissions as never,
      ),
    ).rejects.toThrow(/organization/i);
  });

  it('throws when the Flightctl organization is unavailable', async () => {
    mockFlightctl([
      { status: 200, body: { items: [ACME] } },
    ]);
    const operations = createOperations();

    await expect(
      operations.execute(
        'flightctl-aap-portal-plugin.fleet.update',
        {
          subject: { entityRef: 'user:default/carol' },
          input: { ...updateInput, flightctlOrgId: 'gone-uuid' },
        },
        operationContext,
        permissions as never,
      ),
    ).rejects.toThrow(/not available/i);
  });

  it('throws when the organization lookup fails', async () => {
    mockFlightctl([
      { status: 500, body: { error: 'internal error' } },
    ]);
    const operations = createOperations();

    await expect(
      operations.execute(
        'flightctl-aap-portal-plugin.fleet.update',
        { subject: { entityRef: 'user:default/dan' }, input: updateInput },
        operationContext,
        permissions as never,
      ),
    ).rejects.toThrow(/lookup failed/i);
  });

  it('sends the patch through to Flightctl with the resolved organization', async () => {
    const calls = mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { status: 202, body: { kind: 'Fleet', metadata: { name: 'fleet-1' } } },
    ]);
    const operations = createOperations();

    const result = await operations.execute(
      'flightctl-aap-portal-plugin.fleet.update',
      { subject: { entityRef: 'user:default/eve' }, input: updateInput },
      operationContext,
      permissions as never,
    );

    expect((result as any).status).toBe(202);
    expect(calls[1].url.pathname).toBe('/api/v1/fleets/fleet-1');
    expect(calls[1].url.searchParams.get('org_id')).toBe('acme-uuid');
  });

  it('propagates an upstream update error to the caller', async () => {
    mockFlightctl([
      { status: 200, body: { items: [ACME] } },
      { error: new Error('connection reset') },
    ]);
    const operations = createOperations();

    await expect(
      operations.execute(
        'flightctl-aap-portal-plugin.fleet.update',
        { subject: { entityRef: 'user:default/fay' }, input: updateInput },
        operationContext,
        permissions as never,
      ),
    ).rejects.toThrow('connection reset');
  });
});
