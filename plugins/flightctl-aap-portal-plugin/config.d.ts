export interface Config {
  flightctlAapPortalPlugin?: {
    /** Hide the plugin pages without uninstalling the plugin.
     * Defaults to enabled.
     * @visibility frontend
     */
    enabled?: boolean;
    /** Display name used throughout the UI. Defaults to Flight Control.
     * @visibility frontend
     */
    brandName?: string;
    ui?: {
      /**
       * Optional base URL of the Flight Control browser UI, used by the frontend to
       * build outbound links, including fleet detail links. Links are hidden
       * when unset.
       * @visibility frontend
       */
      baseUrl?: string;
    };
  };
}
