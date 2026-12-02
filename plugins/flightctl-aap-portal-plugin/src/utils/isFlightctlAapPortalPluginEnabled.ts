import type { Config } from '@backstage/config';

/** Enabled unless an operator explicitly turns the plugin off. */
export const isFlightctlAapPortalPluginEnabled = (config: Config): boolean =>
  config.getOptionalBoolean('flightctlAapPortalPlugin.enabled') !== false;
