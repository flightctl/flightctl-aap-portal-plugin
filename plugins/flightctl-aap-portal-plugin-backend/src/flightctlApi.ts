import * as https from 'node:https';

export type FlightctlApiResult = { status: number; body: unknown };

export type FlightctlApiCallOptions = {
  method?: 'GET' | 'PATCH';
  body?: string;
  contentType?: string;
};

export class FlightctlRouteError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export type FlightctlCredentials = {
  accessToken: string;
  skipTlsVerify: boolean;
};

export async function flightctlApiCall(
  url: URL,
  options: FlightctlCredentials,
  requestOptions: FlightctlApiCallOptions = {},
): Promise<FlightctlApiResult> {
  if (url.protocol !== 'https:') {
    throw new Error('The Flightctl API URL must use HTTPS.');
  }

  const { method = 'GET', body, contentType } = requestOptions;

  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${options.accessToken}`,
          ...(contentType ? { 'Content-Type': contentType } : {}),
        },
        rejectUnauthorized: !options.skipTlsVerify,
      },
      response => {
        response.setEncoding('utf8');
        let responseText = '';
        response.on('data', (chunk: string) => {
          responseText += chunk;
        });
        response.on('end', () => {
          let responseBody: unknown = responseText;
          if (responseText) {
            try {
              responseBody = JSON.parse(responseText);
            } catch {
              // Return non-JSON errors as text so the UI can show them.
            }
          }
          resolve({ status: response.statusCode ?? 502, body: responseBody });
        });
      },
    );

    request.setTimeout(30_000, () => {
      request.destroy(new Error('Flightctl API request timed out.'));
    });
    request.on('error', reject);
    request.end(body);
  });
}
