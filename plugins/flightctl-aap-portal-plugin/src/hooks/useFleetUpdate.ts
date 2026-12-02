import { useCallback, useState } from 'react';
import { identityApiRef, useApi } from '@backstage/frontend-plugin-api';
import { rhAapAuthApiRef } from '@ansible/aap-app-auth';
import { portalOperationsApiRef } from '@ansible/portal-extension-api';
import type { Fleet } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import type {
  CatalogItem,
  CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';
import {
  fleetUpdateOperation,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/operations';
import { useSelectedOrganizationId } from '../components/common/OrganizationsGate';

type FleetUpdateRequest = {
  fleet: Fleet;
  osCatalogItem: CatalogItem;
  targetVersion: CatalogItemVersion;
};

export type UseFleetUpdateState = {
  updateRequest: FleetUpdateRequest | undefined;
  isSubmitting: boolean;
  isSubmitSuccess: boolean;
  updateError: string | undefined;
  openFleetUpdate: (
    fleet: Fleet,
    osCatalogItem: CatalogItem,
    targetVersion: CatalogItemVersion,
  ) => void;
  closeFleetUpdate: VoidFunction;
  confirmFleetUpdate: VoidFunction;
  handleFleetUpdateDialogOpen: (isOpen: boolean) => void;
};

const useFleetUpdate = (refetchFleets: VoidFunction): UseFleetUpdateState => {
  const operations = useApi(portalOperationsApiRef);
  const identityApi = useApi(identityApiRef);
  const aapAuthApi = useApi(rhAapAuthApiRef);
  const organizationId = useSelectedOrganizationId();
  const [updateRequest, setUpdateRequest] = useState<FleetUpdateRequest>();
  const [updateError, setUpdateError] = useState<string>();
  const [isSubmitSuccess, setisSubmitSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openFleetUpdate = useCallback(
    (
      fleet: Fleet,
      osCatalogItem: CatalogItem,
      targetVersion: CatalogItemVersion,
    ) => {
      setUpdateRequest({
        fleet,
        osCatalogItem,
        targetVersion,
      });
      setUpdateError(undefined);
      setisSubmitSuccess(false);
    },
    [],
  );

  const closeFleetUpdate = useCallback(() => {
    if (isSubmitting) {
      return;
    }
    setUpdateRequest(undefined);
    setUpdateError(undefined);
    setisSubmitSuccess(false);
  }, [isSubmitting]);

  const confirmFleetUpdate = useCallback(async () => {
    if (!updateRequest) return;

    const fleetName = updateRequest.fleet.metadata.name;
    const currentVersion =
      updateRequest.fleet.spec.template.spec.os?.catalogItemRef?.version;
    if (!fleetName || !currentVersion) {
      setUpdateError(
        'The fleet operating system catalog reference is unavailable.',
      );
      return;
    }

    setIsSubmitting(true);
    setUpdateError(undefined);
    try {
      if (!organizationId) {
        throw new Error('Select an organization before updating a fleet.');
      }
      const aapAccessToken = await aapAuthApi.getAccessToken();
      if (!aapAccessToken) {
        throw new Error('Sign in with the RH AAP provider to load data.');
      }
      const { userEntityRef } = await identityApi.getBackstageIdentity();
      await operations.execute(fleetUpdateOperation.id, {
        subject: { entityRef: userEntityRef },
        input: {
          fleetName,
          patch: [
            {
              op: 'replace',
              path: '/spec/template/spec/os/catalogItemRef/version',
              value: updateRequest.targetVersion.version,
            },
          ],
          flightctlOrgId: organizationId,
          aapAccessToken,
        },
      });
      refetchFleets();
      setisSubmitSuccess(true);
    } catch (error) {
      setUpdateError(
        error instanceof Error ? error.message : 'Unable to update fleet.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [
    updateRequest,
    operations,
    identityApi,
    aapAuthApi,
    organizationId,
    refetchFleets,
  ]);

  const handleFleetUpdateDialogOpen = useCallback(
    (isOpen: boolean) => {
      if (!isOpen) {
        closeFleetUpdate();
      }
    },
    [closeFleetUpdate],
  );

  return {
    updateRequest,
    isSubmitting,
    updateError,
    isSubmitSuccess,
    openFleetUpdate,
    closeFleetUpdate,
    confirmFleetUpdate,
    handleFleetUpdateDialogOpen,
  };
};

export default useFleetUpdate;
