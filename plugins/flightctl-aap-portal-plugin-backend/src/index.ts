import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import {
  createPortalPlugin,
  portalActiveOrganizationServiceRef,
  portalHealthServiceRef,
  portalOperationsServiceRef,
} from '@ansible/portal-plugin-node';
import { fleetUpdatePermission } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/operations';
import express from 'express';
import { createFlightctlRouter } from './flightctlRouter';
import { registerFleetOperations } from './operations';

export default createBackendPlugin({
  pluginId: 'flightctl-aap-portal-plugin',
  register(reg) {
    reg.registerInit({
      deps: {
        logger: coreServices.logger,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        httpRouter: coreServices.httpRouter,
        config: coreServices.rootConfig,
        organizations: portalActiveOrganizationServiceRef,
        permissions: coreServices.permissions,
        permissionsRegistry: coreServices.permissionsRegistry,
        operations: portalOperationsServiceRef,
        health: portalHealthServiceRef,
      },
      async init({
        logger,
        httpAuth,
        userInfo,
        httpRouter,
        config,
        organizations,
        permissions,
        permissionsRegistry,
        operations,
        health,
      }) {
        const portalPlugin = createPortalPlugin({
          pluginId: 'flightctl-aap-portal-plugin',
          health,
        });
        portalPlugin.pushHealthStatus({
          state: 'UNKNOWN',
          message: 'Initializing...',
        });
        logger.info('flightctl-aap-portal-plugin: starting backend');

        permissionsRegistry.addPermissions([fleetUpdatePermission]);
        registerFleetOperations({ operations, config });

        const router = express.Router();

        router.use(
          createFlightctlRouter({
            portalPlugin,
            operations,
            httpAuth,
            userInfo,
            logger,
            organizations,
            permissions,
            config,
          }),
        );

        httpRouter.use(
          router as unknown as Parameters<typeof httpRouter.use>[0],
        );

        const flightctlConfigured = Boolean(
          config.getOptionalString('flightctlAapPortalPlugin.api.baseUrl'),
        );
        portalPlugin.pushHealthStatus({
          state: flightctlConfigured ? 'READY' : 'DEGRADED',
          message: flightctlConfigured
            ? 'Flightctl portal plugin routes are ready.'
            : 'Flight Control endpoint is not configured.',
        });
      },
    });
  },
});
