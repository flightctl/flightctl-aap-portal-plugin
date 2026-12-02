import { useMemo } from 'react';
import type { PropsWithChildren } from 'react';
import {
  Alert,
  Card,
  CardBody,
  Cell,
  CellText,
  ColumnConfig,
  Flex,
  Link,
  SearchField,
  Skeleton,
  Table,
  Text,
  type HeaderProps,
} from '@backstage/ui';

import type {
  CatalogItem,
  CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';
import { type Fleet } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import useFleetList, {
  type EdgeFleet,
  type FleetListState,
} from '../../hooks/useFleetList';
import GlobalError from '../common/GlobalError';
import useFleetCatalogItems from '../../hooks/useFleetCatalogItems';
import useFleetUpdate from '../../hooks/useFleetUpdate';
import useFleetsCount from '../../hooks/useFleetsCount';
import { useUserPermissions } from '../../hooks/useUserPermissions';
import { useFlightCtlAapPortalConfig } from '../../hooks/useFlightctlAapPortalPluginConfig';
import {
  listFleetsPermission,
  updateFleetPermission,
  viewFleetDetailsPermission,
} from '../../constants/permissions';
import { getFleetDetailsPath } from '../../utils/routes';
import ViewOnlyBanner from '../common/ViewOnlyBanner';
import AppLayout from '../Layout/AppLayout';
import AppHeader from '../Layout/AppHeader';
import { FleetOs, FleetActions } from './FleetRowColumns';
import FleetStatus from './FleetStatus';
import FleetDevicesBar from './FleetDevicesBar';
import FleetOsUpdateDialog from './FleetOsUpdateDialog';

import styles from './FleetsPage.module.css';

const FleetsTableEmptyState = ({ hasSearch }: { hasSearch: boolean }) => {
  return (
    <div className={styles.fleetListTableEmptyState}>
      <Text weight="bold">
        {hasSearch ? 'No fleets match your search' : 'No edge fleets'}
      </Text>
      <Text color="secondary">
        {hasSearch
          ? 'Try a different search.'
          : 'When fleets are available, they will appear in this list.'}
      </Text>
    </div>
  );
};

const FleetsPageContent = ({
  fleetListState,
  onUpdateFleet,
}: {
  fleetListState: FleetListState;
  onUpdateFleet: (
    fleet: Fleet,
    osCatalogItem: CatalogItem,
    targetVersion: CatalogItemVersion,
  ) => void;
}) => {
  const { checkPermissions } = useUserPermissions();
  const [canViewFleetDetails, canUpdateFleet] = checkPermissions([
    viewFleetDetailsPermission,
    updateFleetPermission,
  ]);
  const {
    tableProps,
    search,
    searchError,
    fleets,
    isLoading,
    isDebouncing,
    error,
  } = fleetListState;
  const fleetNames = fleets?.map(fleet => fleet.metadata.name as string);
  const catalogItemsState = useFleetCatalogItems(fleetNames ?? []);

  const columns = useMemo<ColumnConfig<EdgeFleet>[]>(
    () => [
      {
        id: 'fleetName',
        label: 'Fleet',
        isRowHeader: true,
        cell: fleet => {
          const fleetName = fleet.metadata.name as string;
          if (!canViewFleetDetails) {
            return <CellText title={fleetName} />;
          }
          return (
            <Cell>
              <Link
                href={getFleetDetailsPath(fleetName)}
                variant="body-medium"
                color="info"
                truncate
                title={fleetName}
                className={styles.fleetNameLink}
              >
                {fleetName}
              </Link>
            </Cell>
          );
        },
      },
      {
        id: 'fleetStatus',
        label: 'Status',
        cell: fleet => (
          <Cell>
            <FleetStatus fleetStatus={fleet.status} />
          </Cell>
        ),
      },
      {
        id: 'fleetOs',
        label: 'OS target',
        cell: fleet => (
          <Cell>
            <FleetOs fleet={fleet} catalogItemState={catalogItemsState} />
          </Cell>
        ),
      },
      {
        id: 'devices',
        label: 'Devices',
        cell: fleet => (
          <Cell>
            <FleetDevicesBar
              fleet={fleet}
              header={
                <Text variant="body-small" weight="bold">
                  {fleet.status?.devicesSummary?.total || '0'} devices
                </Text>
              }
            />
          </Cell>
        ),
      },
      {
        id: 'actions',
        label: 'Actions',
        cell: fleet => (
          <Cell>
            <FleetActions
              fleet={fleet}
              catalogItemState={catalogItemsState}
              onUpdate={onUpdateFleet}
            />
          </Cell>
        ),
      },
    ],
    [canViewFleetDetails, catalogItemsState, onUpdateFleet],
  );

  return (
    <Flex direction="column" gap="6">
      {error && (
        <Alert
          status="danger"
          title="Unable to load fleets"
          description={error.message}
          icon
          mb="4"
        />
      )}

      {!canUpdateFleet && <ViewOnlyBanner scope="fleet-list" />}
      <SearchField
        aria-label="Search fleets by name"
        placeholder="Search fleets..."
        className={styles.fleetsListSearchField}
        {...search}
      />
      {searchError && (
        <Alert
          status="danger"
          title="Invalid search"
          description={searchError}
          icon
        />
      )}
      <Card style={{ paddingBlock: 0 }}>
        <CardBody>
          <Table<EdgeFleet>
            columnConfig={columns}
            emptyState={<FleetsTableEmptyState hasSearch={!!search.value} />}
            {...tableProps}
            isPending={isLoading}
            isStale={isDebouncing}
          />
        </CardBody>
      </Card>
    </Flex>
  );
};

const FleetsPageLayout = ({
  tags,
  children,
}: PropsWithChildren<{ tags?: HeaderProps['tags'] }>) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  return (
    <AppLayout
      isOverview
      header={
        <AppHeader
          title="Edge fleets"
          description={`Review fleet OS target state and apply catalog OS updates. Full device and image management stays in ${brandName}.`}
          tags={tags}
        />
      }
    >
      {children}
    </AppLayout>
  );
};

const FleetsPageBody = () => {
  const fleetListState = useFleetList();
  const fleetUpdateState = useFleetUpdate(fleetListState.refetch);

  const { data: fleetCount, isLoading: isLoadingCount } = useFleetsCount();
  return (
    <FleetsPageLayout
      tags={[
        {
          label: isLoadingCount
            ? 'Loading...'
            : `${fleetCount} ${fleetCount === 1 ? 'fleet' : 'fleets'}`,
        },
      ]}
    >
      <FleetsPageContent
        fleetListState={fleetListState}
        onUpdateFleet={fleetUpdateState.openFleetUpdate}
      />
      <FleetOsUpdateDialog fleetUpdateState={fleetUpdateState} />
    </FleetsPageLayout>
  );
};

const FleetsPage = () => {
  const { loading: loadingPermissions, checkPermissions } =
    useUserPermissions();

  if (loadingPermissions) {
    return <Skeleton width="100%" height={200} />;
  }
  const [canListFleets] = checkPermissions([listFleetsPermission]);
  if (!canListFleets) {
    return (
      <FleetsPageLayout>
        <GlobalError mode="accessDenied" />
      </FleetsPageLayout>
    );
  }
  return <FleetsPageBody />;
};

export default FleetsPage;
