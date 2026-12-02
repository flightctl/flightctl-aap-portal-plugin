import { configApiRef, useApi } from '@backstage/frontend-plugin-api';
import type { ReactNode } from 'react';

import { isFlightctlAapPortalPluginEnabled } from './isFlightctlAapPortalPluginEnabled';

/** Hides plugin pages without uninstalling the plugin. */
export function ConfigGate({ children }: { children?: ReactNode }) {
  return isFlightctlAapPortalPluginEnabled(useApi(configApiRef)) ? (
    <>{children}</>
  ) : null;
}
