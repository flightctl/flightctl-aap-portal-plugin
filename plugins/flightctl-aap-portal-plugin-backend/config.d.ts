export interface Config {
  flightctlAapPortalPlugin: {
    api: {
      /**
       * Required HTTPS base URL of the Flightctl API, including its exposed
       * port. The backend uses it for organization discovery and all Flightctl
       * API requests, including fleet, device, event, catalog, and permission
       * reads and fleet updates.
       * @visibility backend
       */
      baseUrl: string;
      /**
       * Skip TLS certificate verification for backend-to-Flightctl HTTPS
       * requests. Defaults to false.
       * @visibility backend
       */
      skipTlsVerify?: boolean;
    };
  };
}
