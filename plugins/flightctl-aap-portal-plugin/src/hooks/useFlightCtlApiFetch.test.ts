import { FlightCtlApiError } from './useFlightCtlApiFetch';

describe('FlightCtlApiError', () => {
  it('carries the HTTP status and a message', () => {
    const error = new FlightCtlApiError('Not Found', 404);
    expect(error.message).toBe('Not Found');
    expect(error.status).toBe(404);
    expect(error.name).toBe('FlightCtlApiError');
    expect(error).toBeInstanceOf(Error);
  });
});
