import {
  PageBlueprint,
  createFrontendPlugin,
} from '@backstage/frontend-plugin-api';
import { RiRouterLine } from '@remixicon/react';
import { Navigate } from 'react-router-dom';
import { registerManifest } from '@ansible/portal-extension-api';
import { AppProfileMenuItemBlueprint } from '@ansible/portal-extension-api/alpha';

import { flightctlAapPortalManifest } from './manifest';
import { fleetDetailsRoutePath } from './utils/routes';
import { ConfigGate } from './utils/configGate';
import { OrganizationsGate } from './components/common/OrganizationsGate';
import { UserPermissionsProvider } from './hooks/useUserPermissions';
import { fleetDetailsRouteRef, rootRouteRef } from './routes';

// eslint-disable-next-line @backstage/no-ui-css-imports-in-non-frontend -- the plugin entry loads its shared UI styles
import '@backstage/ui/css/styles.css';

registerManifest(flightctlAapPortalManifest);

export default createFrontendPlugin({
  pluginId: 'flightctl-aap-portal-plugin',
  routes: {
    root: rootRouteRef,
  },
  extensions: [
    AppProfileMenuItemBlueprint.make({
      name: 'navigation',
      params: {
        type: 'navigation',
        title: 'Edge',
        targetPage: 'page:flightctl-aap-portal-plugin/fleets',
        authorization: { type: 'authenticated' },
      },
    }),
    PageBlueprint.make({
      name: 'home',
      params: {
        path: '/edge-management',
        noHeader: true,
        loader: async () => <Navigate to="/edge-management/fleets" replace />,
      },
    }),
    PageBlueprint.make({
      name: 'fleets',
      params: {
        path: '/edge-management/fleets',
        routeRef: rootRouteRef,
        title: 'Fleets',
        icon: <RiRouterLine />,
        noHeader: true,
        loader: async () => {
          const { default: FleetsPage } = await import(
            './components/FleetsPage/FleetsPage'
          );
          return (
            <ConfigGate>
              <OrganizationsGate>
                <UserPermissionsProvider>
                  <FleetsPage />
                </UserPermissionsProvider>
              </OrganizationsGate>
            </ConfigGate>
          );
        },
      },
    }),
    PageBlueprint.make({
      name: 'fleet-details',
      params: {
        path: fleetDetailsRoutePath,
        routeRef: fleetDetailsRouteRef,
        noHeader: true,
        loader: async () => {
          const { default: FleetDetailsPage } = await import(
            './components/FleetDetailsPage/FleetDetailsPage'
          );
          return (
            <ConfigGate>
              <OrganizationsGate>
                <UserPermissionsProvider>
                  <FleetDetailsPage />
                </UserPermissionsProvider>
              </OrganizationsGate>
            </ConfigGate>
          );
        },
      },
    }),
  ],
});
