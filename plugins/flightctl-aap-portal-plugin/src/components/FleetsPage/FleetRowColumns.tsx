import { useCallback } from 'react';
import {
  CatalogItemRefSpec,
  Fleet,
  ResourceKind,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import type {
  CatalogItem,
  CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';
import {
  Badge,
  Button,
  ButtonIcon,
  Flex,
  Menu,
  MenuItem,
  MenuTrigger,
  Text,
} from '@backstage/ui';
import { RiMore2Line } from '@remixicon/react';
import {
  getOsCatalogItem,
  getOsCatalogItemDisplayText,
  getOsCatalogRefDisplayText,
} from '../../utils/catalogItems';
import { UpdateAvailableBadge } from '../common/Badges';
import OpenInFlightctl from '../common/OpenInFlightctl';
import { useUserPermissions } from '../../hooks/useUserPermissions';
import { updateFleetPermission } from '../../constants/permissions';
import { getFleetDetailsPath } from '../../utils/routes';
import { FleetCatalogItemsState } from './types';
import { getFleetStatusItem } from './FleetStatus';

import styles from './FleetsPage.module.css';

const FleetOsText = ({ text }: { text: string }) => {
  return (
    <Text variant="body-medium" weight="bold" className={styles.osPrimaryText}>
      {text}
    </Text>
  );
};

const FleetCatalogOs = ({
  osItemRef,
  catalogItemState,
  isFleetEditable,
}: {
  osItemRef: CatalogItemRefSpec;
  catalogItemState: FleetCatalogItemsState;
  isFleetEditable: boolean;
}) => {
  if (catalogItemState.status === 'loading') {
    return <Badge size="small">Loading</Badge>;
  }
  if (catalogItemState.status === 'error') {
    return getOsCatalogRefDisplayText(osItemRef);
  }

  const { catalogItem, versionToUpdate } = getOsCatalogItem(
    osItemRef,
    catalogItemState.catalogItemsList.items,
  );
  if (!catalogItem) {
    return <FleetOsText text={getOsCatalogRefDisplayText(osItemRef)} />;
  }

  const currentOs = getOsCatalogItemDisplayText(catalogItem, osItemRef.version);
  if (!versionToUpdate || !isFleetEditable) {
    return <FleetOsText text={`Target: ${currentOs}`} />;
  }

  return (
    <div className={styles.fleetsPageStackLayout}>
      <FleetOsText text={`Target: ${currentOs}`} />
      <UpdateAvailableBadge />
      <Text variant="body-small" color="secondary">
        {`Available ${getOsCatalogItemDisplayText(
          catalogItem,
          versionToUpdate.version,
        )}`}
      </Text>
    </div>
  );
};

export const FleetOs = ({
  fleet,
  catalogItemState,
}: {
  fleet: Fleet;
  catalogItemState: FleetCatalogItemsState;
}) => {
  const osSpec = fleet.spec.template.spec.os;
  if (osSpec?.image) {
    return <FleetOsText text={osSpec.image} />;
  } else if (!osSpec?.catalogItemRef) {
    return <FleetOsText text="No OS defined" />;
  }
  const fleetStatusItem = getFleetStatusItem(fleet.status);
  return (
    <FleetCatalogOs
      osItemRef={osSpec.catalogItemRef}
      catalogItemState={catalogItemState}
      isFleetEditable={fleetStatusItem.id === 'Valid'}
    />
  );
};

export const FleetActions = ({
  fleet,
  catalogItemState,
  onUpdate,
}: {
  fleet: Fleet;
  catalogItemState: FleetCatalogItemsState;
  onUpdate: (
    fleet: Fleet,
    osCatalogItem: CatalogItem,
    targetVersion: CatalogItemVersion,
  ) => void;
}) => {
  const fleetName = fleet.metadata.name as string;
  const { checkPermissions } = useUserPermissions();
  const [canEditFleet] = checkPermissions([updateFleetPermission]);
  const handleOsUpdate = useCallback(
    (
      catalogItem: CatalogItem | undefined,
      versionToUpdate: CatalogItemVersion | undefined,
    ) => {
      if (catalogItem && versionToUpdate) {
        onUpdate(fleet, catalogItem, versionToUpdate);
      }
    },
    [fleet, onUpdate],
  );

  if (catalogItemState.status === 'error') {
    return null;
  }
  if (catalogItemState.status === 'loading') {
    return <Badge size="small">Loading</Badge>;
  }

  const catalogItemRef = fleet.spec.template.spec.os?.catalogItemRef;
  const catalogItemResult = catalogItemRef
    ? getOsCatalogItem(catalogItemRef, catalogItemState.catalogItemsList.items)
    : { catalogItem: undefined, versionToUpdate: undefined };

  const isValidFleet = getFleetStatusItem(fleet.status).id === 'Valid';
  const canUpdate =
    isValidFleet &&
    canEditFleet &&
    catalogItemResult.catalogItem !== undefined &&
    catalogItemResult.versionToUpdate !== undefined;

  return (
    <Flex gap="2">
      {canUpdate && (
        <Flex direction="column" className={styles.fleetActionsUpdateButton}>
          <Button
            onClick={() =>
              handleOsUpdate(
                catalogItemResult.catalogItem,
                catalogItemResult.versionToUpdate,
              )
            }
          >
            Update OS target
          </Button>
        </Flex>
      )}
      <div className={styles.fleetListActionsMenuWrapper}>
        <MenuTrigger>
          <ButtonIcon
            variant="secondary"
            size="small"
            aria-label={`Actions for ${fleetName}`}
            icon={<RiMore2Line aria-hidden size={20} />}
          />
          <Menu className={styles.fleetListActionsMenu}>
            <MenuItem href={getFleetDetailsPath(fleetName)}>
              Open fleet
            </MenuItem>
            {canUpdate && (
              <MenuItem
                onAction={() =>
                  handleOsUpdate(
                    catalogItemResult.catalogItem,
                    catalogItemResult.versionToUpdate,
                  )
                }
              >
                Update OS target
              </MenuItem>
            )}
            {!isValidFleet && (
              <OpenInFlightctl
                variant="menuItem"
                linkTo={{
                  resource: { kind: ResourceKind.FLEET, id: fleetName },
                }}
                className={styles.fleetActionsMenuItem}
              />
            )}
          </Menu>
        </MenuTrigger>
      </div>
    </Flex>
  );
};
