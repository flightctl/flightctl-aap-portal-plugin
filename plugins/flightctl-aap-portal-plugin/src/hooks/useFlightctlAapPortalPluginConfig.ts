import { configApiRef, useApi } from '@backstage/frontend-plugin-api';

export const useFlightCtlAapPortalConfig = () => {
  const config = useApi(configApiRef);
  return {
    brandName:
      config.getOptionalString('flightctlAapPortalPlugin.brandName') ||
      'Flight Control',
    uiBaseUrl: config.getOptionalString('flightctlAapPortalPlugin.ui.baseUrl'),
  };
};
