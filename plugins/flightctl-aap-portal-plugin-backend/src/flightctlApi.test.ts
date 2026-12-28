import { EventEmitter } from 'node:events';
import * as https from 'node:https';
import { flightctlApiCall } from './flightctlApi';

jest.mock('node:https', () => ({ request: jest.fn() }));

const mocked = https.request as unknown as jest.Mock;
const baseUrl = new URL('https://flightctl.example.test/api/v1/fleets');
const credentials = { accessToken: 'token', skipTlsVerify: false };

beforeEach(() => {
  mocked.mockReset();
});

type FakeRequest = EventEmitter & {
  end: jest.Mock;
  _cb: (res: EventEmitter) => void;
  _onTimeout?: () => void;
};

function fakeRequest(handler: (req: FakeRequest) => void) {
  mocked.mockImplementation((_url: URL, _options: any, cb: any) => {
    const req = new EventEmitter() as any;
    req.setTimeout = (_ms: number, onTimeout: () => void) => {
      (req as any)._onTimeout = onTimeout;
      return req;
    };
    req.destroy = jest.fn((err?: Error) => {
      if (err) setImmediate(() => req.emit('error', err));
    });
    req.end = jest.fn(() => handler(req));
    (req as any)._cb = cb;
    return req;
  });
}

describe('flightctlApiCall', () => {
  it('rejects a non-HTTPS URL', async () => {
    const httpUrl = new URL('http://flightctl.example.test/api/v1/fleets');
    await expect(flightctlApiCall(httpUrl, credentials)).rejects.toThrow(
      /HTTPS/,
    );
    expect(mocked).not.toHaveBeenCalled();
  });

  it('resolves with status and parsed JSON body', async () => {
    fakeRequest(req => {
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      res.setEncoding = () => {};
      req._cb(res);
      setImmediate(() => {
        res.emit('data', JSON.stringify({ items: [] }));
        res.emit('end');
      });
    });

    const result = await flightctlApiCall(baseUrl, credentials);
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ items: [] });
  });

  it('returns plain text when the body is not valid JSON', async () => {
    fakeRequest(req => {
      const res = new EventEmitter() as any;
      res.statusCode = 500;
      res.setEncoding = () => {};
      req._cb(res);
      setImmediate(() => {
        res.emit('data', 'Internal Server Error');
        res.emit('end');
      });
    });

    const result = await flightctlApiCall(baseUrl, credentials);
    expect(result.status).toBe(500);
    expect(result.body).toBe('Internal Server Error');
  });

  it('returns an empty string body when the response is empty', async () => {
    fakeRequest(req => {
      const res = new EventEmitter() as any;
      res.statusCode = 204;
      res.setEncoding = () => {};
      req._cb(res);
      setImmediate(() => {
        res.emit('data', '');
        res.emit('end');
      });
    });

    const result = await flightctlApiCall(baseUrl, credentials);
    expect(result.status).toBe(204);
    expect(result.body).toBe('');
  });

  it('uses status 502 when the response has no statusCode', async () => {
    fakeRequest(req => {
      const res = new EventEmitter() as any;
      res.statusCode = undefined;
      res.setEncoding = () => {};
      req._cb(res);
      setImmediate(() => {
        res.emit('data', '{}');
        res.emit('end');
      });
    });

    const result = await flightctlApiCall(baseUrl, credentials);
    expect(result.status).toBe(502);
  });

  it('rejects on request timeout', async () => {
    fakeRequest(req => {
      // Simulate timeout by calling the timeout callback
      setImmediate(() => {
        if ((req as any)._onTimeout) {
          (req as any)._onTimeout();
        }
      });
    });

    await expect(flightctlApiCall(baseUrl, credentials)).rejects.toThrow(
      /timed out/i,
    );
  });

  it('sets rejectUnauthorized based on skipTlsVerify', async () => {
    fakeRequest(req => {
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      res.setEncoding = () => {};
      req._cb(res);
      setImmediate(() => {
        res.emit('data', '{}');
        res.emit('end');
      });
    });

    await flightctlApiCall(baseUrl, {
      accessToken: 'token',
      skipTlsVerify: false,
    });
    expect(mocked.mock.calls[0][1]).toMatchObject({
      rejectUnauthorized: true,
    });

    mocked.mockClear();
    fakeRequest(req => {
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      res.setEncoding = () => {};
      req._cb(res);
      setImmediate(() => {
        res.emit('data', '{}');
        res.emit('end');
      });
    });

    await flightctlApiCall(baseUrl, {
      accessToken: 'token',
      skipTlsVerify: true,
    });
    expect(mocked.mock.calls[0][1]).toMatchObject({
      rejectUnauthorized: false,
    });
  });

  it('rejects when the request emits an error', async () => {
    fakeRequest(req => {
      setImmediate(() => req.emit('error', new Error('ECONNREFUSED')));
    });

    await expect(flightctlApiCall(baseUrl, credentials)).rejects.toThrow(
      'ECONNREFUSED',
    );
  });
});
