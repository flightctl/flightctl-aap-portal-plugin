import { ConfigReader } from '@backstage/config';
import { isFlightctlAapPortalPluginEnabled } from './isFlightctlAapPortalPluginEnabled';

describe('isFlightctlAapPortalPluginEnabled', () => {
  it('defaults to enabled', () => {
    expect(isFlightctlAapPortalPluginEnabled(new ConfigReader({}))).toBe(true);
  });

  it('honours an explicit false', () => {
    const config = new ConfigReader({
      flightctlAapPortalPlugin: { enabled: false },
    });
    expect(isFlightctlAapPortalPluginEnabled(config)).toBe(false);
  });
});
