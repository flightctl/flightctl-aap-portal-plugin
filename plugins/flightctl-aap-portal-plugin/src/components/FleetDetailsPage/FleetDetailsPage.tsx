import {
  Alert,
  Button,
  Card,
  CardBody,
  Flex,
  Skeleton,
  Text,
} from '@backstage/ui';
import { useParams } from 'react-router-dom';
import { RiHardDrive3Line, RiSettings3Line } from '@remixicon/react';

import {
  DeviceUpdatePolicySpec,
  Fleet,
  ResourceKind,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import {
  CatalogItem,
  CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';
import useFleetDetails from '../../hooks/useFleetDetails';
import { getFleetsPath } from '../../utils/routes';
import { useFlightCtlAapPortalConfig } from '../../hooks/useFlightctlAapPortalPluginConfig';
import {
  getOsCatalogItem,
  getOsCatalogItemDisplayText,
  getOsDisplayText,
} from '../../utils/catalogItems';
import useFleetCatalogItems from '../../hooks/useFleetCatalogItems';
import useFleetUpdate, {
  type UseFleetUpdateState,
} from '../../hooks/useFleetUpdate';
import { useUserPermissions } from '../../hooks/useUserPermissions';
import { UpdateAvailableBadge, ViewOnlyBadge } from '../common/Badges';
import GlobalError from '../common/GlobalError';
import { StatusBadge } from '../common/Badges';
import DefaultEmptyState from '../common/DefaultEmptyState';
import OpenInFlightctl from '../common/OpenInFlightctl';
import AppLayout from '../Layout/AppLayout';
import AppHeader from '../Layout/AppHeader';
import FleetStatus, {
  FleetStatusItem,
  getFleetStatusItem,
} from '../FleetsPage/FleetStatus';
import FleetOsUpdateDialog from '../FleetsPage/FleetOsUpdateDialog';
import {
  getFleetOsSourceDetail,
  getOsSourceLabel,
  OsType,
} from '../../utils/os';
import {
  updateFleetPermission,
  viewFleetDetailsPermission,
} from '../../constants/permissions';
import ViewField from '../common/ViewField';
import FleetUpdatePolicyDetails from '../common/FleetUpdatePolicyDetails';
import FleetDetailsCardHeader from './FleetDetailsCardHeader';
import FleetUpdateStatusDetail from './FleetUpdateStatusDetail';
import FleetDetailsApplications from './FleetDetailsApplications';
import FleetEventsCard from './FleetEventsCard';

import styles from './FleetDetailsPage.module.css';

const FleetMaintenanceWindow = ({
  fleetName,
  updatePolicy,
  canUpdateFleet,
}: {
  fleetName: string;
  updatePolicy: DeviceUpdatePolicySpec | undefined;
  canUpdateFleet: boolean;
}) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  const updateSchedule = updatePolicy?.updateSchedule;
  const downloadSchedule = updatePolicy?.downloadSchedule;
  const schedule = updateSchedule || downloadSchedule;
  let text;
  if (canUpdateFleet) {
    text = `Devices receive updates as soon as they are available. Set a window in ${brandName} to control download and install timing.`;
  } else {
    text = `Devices receive updates as soon as they are available. Ask an administrator to set a window in ${brandName} if download and install timing should be controlled.`;
  }
  if (!schedule) {
    const linkToFleet = canUpdateFleet
      ? {
          text: `Set window in ${brandName}`,
          resource: {
            kind: ResourceKind.FLEET,
            id: fleetName,
          },
        }
      : undefined;
    return (
      <DefaultEmptyState
        icon={<RiSettings3Line size={28} />}
        title="No maintenance window"
        description={text}
        linkTo={linkToFleet}
      />
    );
  }

  return (
    <FleetUpdatePolicyDetails
      updatePolicy={updatePolicy}
      canUpdateFleet={canUpdateFleet}
      asSeparateBlocks
    />
  );
};

type FleetOsDetailsProps = {
  fleet: Fleet;
  catalogItem: CatalogItem | undefined;
  // Whether the OS catalogItem has an update available
  versionToUpdate: CatalogItemVersion | undefined;
  // Whether the fleet status allows updating the OS (this is a UX constraint, not one mandated by RHEM's API)
  isFleetEditable: boolean;
  // Whether the user has permission to update the fleet
  canUpdateFleet: boolean;
};

const FleetOsDetails = ({
  fleet,
  catalogItem,
  versionToUpdate,
  isFleetEditable,
  canUpdateFleet,
}: FleetOsDetailsProps) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  const osSpec = fleet.spec.template.spec.os;
  if (!osSpec?.catalogItemRef && !osSpec?.image) {
    let text;
    let linkToFleet;
    if (canUpdateFleet) {
      text = `Assign a Software Catalog OS in ${brandName} to unlock Portal OS targets and rollouts.`;
      linkToFleet = canUpdateFleet
        ? {
            text: `Assign OS in ${brandName}`,
            resource: {
              kind: ResourceKind.FLEET,
              id: fleet.metadata.name as string,
            },
          }
        : undefined;
    } else {
      text = `Ask an administrator to assign a Software Catalog OS in ${brandName} to unlock Portal OS targets and rollouts.`;
    }

    return (
      <DefaultEmptyState
        icon={<RiHardDrive3Line size={28} />}
        title="No OS defined"
        description={text}
        linkTo={linkToFleet}
      />
    );
  }

  let currentVersion = null;
  let nextVersion = null;
  let osMode: OsType;
  if (osSpec?.catalogItemRef) {
    osMode = 'catalog';
    const { currentVersionText, nextVersionText } = getOsDisplayText(
      osSpec.catalogItemRef,
      catalogItem,
      versionToUpdate,
    );
    currentVersion = currentVersionText;
    nextVersion = nextVersionText;
  } else {
    osMode = 'custom';
    currentVersion = osSpec.image;
  }

  return (
    <>
      <div className={styles.fleetTargetOs}>
        <Text as="strong" variant="body-medium" weight="bold">
          {currentVersion}
        </Text>

        {isFleetEditable && versionToUpdate && <UpdateAvailableBadge />}
        {osMode === 'catalog' && !versionToUpdate && (
          <StatusBadge text="Up to date" />
        )}
      </div>
      <div className={styles.fleetOsExtraSection}>
        <ViewField label="Source">
          <Text weight="bold">{getOsSourceLabel(osMode)}</Text>
        </ViewField>
        {nextVersion && (
          <ViewField label="Available">
            <Text weight="bold">{nextVersion}</Text>
          </ViewField>
        )}
        {osSpec?.image && (
          <ViewField label="Updates">
            <Text color="secondary">
              Portal cannot change a manual OS image
            </Text>
          </ViewField>
        )}
      </div>
      <Text
        variant="body-small"
        color="secondary"
        className={styles.fleetOsSourceNote}
      >
        {getFleetOsSourceDetail(osMode, brandName)}
      </Text>
    </>
  );
};

const FleetAlert = ({
  fleetName,
  statusItem,
}: {
  fleetName: string;
  statusItem: FleetStatusItem;
}) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  let title;
  let description;
  if (statusItem.id === 'Invalid') {
    title = 'Fleet invalid';
    description = `Fleet specification problem - OS updates are unavailable. Check with an administrator or open ${brandName}.`;
  } else if (statusItem.id === 'SyncPending') {
    title = 'Sync pending';
    description =
      'Fleet is still connecting or validating. OS updates are unavailable until status is valid.';
  } else {
    return null;
  }

  return (
    <Alert
      status="warning"
      title={title}
      description={description}
      customActions={
        <OpenInFlightctl
          linkTo={{
            text: `Open in ${brandName}`,
            resource: { kind: ResourceKind.FLEET, id: fleetName },
          }}
        />
      }
    />
  );
};

const FleetDetailsPageContent = ({
  fleet,
  fleetUpdateState,
}: {
  fleet: Fleet;
  fleetUpdateState: UseFleetUpdateState;
}) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  const fleetName = fleet.metadata.name as string;
  const { checkPermissions } = useUserPermissions();
  const [canUpdateFleet] = checkPermissions([updateFleetPermission]);
  const osSpec = fleet.spec.template.spec.os;
  const osCatalogRef = osSpec?.catalogItemRef;

  const catalogItemsState = useFleetCatalogItems([fleetName]);
  if (catalogItemsState.status === 'loading') {
    return <Skeleton width="100%" height={200} />;
  }
  if (catalogItemsState.status === 'error') {
    return (
      <Alert
        status="danger"
        title="Error loading catalog items"
        description={catalogItemsState.message}
      />
    );
  }

  const fleetCatalogItems = catalogItemsState.catalogItemsList?.items || [];
  const { catalogItem, versionToUpdate } = osCatalogRef
    ? getOsCatalogItem(osCatalogRef, fleetCatalogItems)
    : { catalogItem: undefined, versionToUpdate: undefined };

  const updatePolicy = fleet.spec.template.spec.updatePolicy;
  const hasUpdatePolicy = Boolean(
    updatePolicy?.updateSchedule || updatePolicy?.downloadSchedule,
  );

  const apps = fleet.spec.template.spec.applications || [];

  const fleetStatusItem = getFleetStatusItem(fleet.status);
  const isFleetEditable = fleetStatusItem.id === 'Valid';
  const isUpdateAvailable = isFleetEditable && versionToUpdate;
  const nextVersionText =
    catalogItem && versionToUpdate
      ? getOsCatalogItemDisplayText(catalogItem, versionToUpdate.version)
      : undefined;
  return (
    <Flex direction="column" gap="6">
      {isUpdateAvailable && canUpdateFleet && (
        <Alert
          status="info"
          title="OS update ready"
          description={
            hasUpdatePolicy
              ? `Set a new catalog OS target here. Fleet updates now. Pending OS and other fleet changes apply on devices during the next maintenance window - managed in ${brandName}.`
              : `Set a new catalog OS target here. No maintenance window is set. Fleet updates now and devices reconcile the new OS target as they connect.`
          }
          customActions={
            <Button
              variant="primary"
              onClick={() => {
                if (!catalogItem || !versionToUpdate) {
                  return;
                }
                fleetUpdateState.openFleetUpdate(
                  fleet,
                  catalogItem,
                  versionToUpdate,
                );
              }}
            >
              Update OS target
            </Button>
          }
        />
      )}
      {isUpdateAvailable && !canUpdateFleet && (
        <Alert
          status="info"
          title="OS update available"
          description={`${nextVersionText} is available. Ask an administrator if the OS target should be changed.`}
        />
      )}

      <FleetAlert fleetName={fleetName} statusItem={fleetStatusItem} />

      <div className={styles.fleetDetailsPrimaryGrid}>
        <Card className={styles.fleetDetailsCard}>
          <FleetDetailsCardHeader title="OS target" />
          <CardBody className={styles.fleetDetailsCardBody}>
            <FleetOsDetails
              fleet={fleet}
              catalogItem={catalogItem}
              versionToUpdate={versionToUpdate}
              isFleetEditable={isFleetEditable}
              canUpdateFleet={canUpdateFleet}
            />
          </CardBody>
        </Card>

        <Card className={styles.fleetDetailsCard}>
          <FleetDetailsCardHeader title="Devices" />
          <CardBody className={styles.fleetDetailsCardBody}>
            <FleetUpdateStatusDetail fleet={fleet} />
          </CardBody>
        </Card>
        <Card className={styles.fleetDetailsCard}>
          <FleetDetailsCardHeader title="Maintenance window" />
          <CardBody className={styles.fleetDetailsCardBody}>
            <FleetMaintenanceWindow
              fleetName={fleetName}
              updatePolicy={updatePolicy}
              canUpdateFleet={canUpdateFleet}
            />
          </CardBody>
        </Card>
      </div>

      <div className={styles.fleetDetailsSecondaryGrid}>
        <Card>
          <FleetDetailsCardHeader
            title="Applications"
            meta={
              apps.length > 0 && (
                <Text variant="body-small" color="secondary">
                  {`${apps.length} on this fleet`}
                </Text>
              )
            }
          />
          <CardBody className={styles.fleetDetailsCardBody}>
            <FleetDetailsApplications
              fleetName={fleetName}
              apps={apps}
              catalogItems={fleetCatalogItems}
            />
          </CardBody>
        </Card>

        <FleetEventsCard fleetName={fleetName} />
      </div>
    </Flex>
  );
};

const FleetDetailsPageBody = ({
  canUpdateFleet,
}: {
  canUpdateFleet: boolean;
}) => {
  const { fleetName = '' } = useParams<{ fleetName: string }>();
  const { data: fleet, isLoading, error, refetch } = useFleetDetails(fleetName);
  const fleetUpdateState = useFleetUpdate(refetch);

  if (isLoading) {
    return <Skeleton width="100%" height={200} />;
  }

  const showLoading = isLoading && !error;
  return (
    <AppLayout
      isOverview={false}
      breadcrumbs={[
        { href: getFleetsPath(), label: 'Fleets' },
        { label: fleetName },
      ]}
      header={
        <AppHeader
          title={fleetName}
          metadata={[
            {
              label: 'Status',
              value: <FleetStatus fleetStatus={fleet?.status} />,
            },
            ...(!canUpdateFleet
              ? [
                  {
                    label: '',
                    value: <ViewOnlyBadge />,
                  },
                ]
              : []),
          ]}
        />
      }
    >
      <Flex direction="column" gap="0">
        {showLoading && <Skeleton width="100%" height={200} />}
        {error && (
          <Alert
            status="danger"
            title="Error loading fleet details"
            description={error.message}
          />
        )}
        {fleet && (
          <FleetDetailsPageContent
            fleet={fleet}
            fleetUpdateState={fleetUpdateState}
          />
        )}
      </Flex>
      <FleetOsUpdateDialog fleetUpdateState={fleetUpdateState} />
    </AppLayout>
  );
};

const FleetDetailsPage = () => {
  const { fleetName = '' } = useParams<{ fleetName: string }>();
  const { loading: loadingPermissions, checkPermissions } =
    useUserPermissions();

  if (loadingPermissions) {
    return <Skeleton width="100%" height={200} />;
  }
  const [canViewFleetDetails, canUpdateFleet] = checkPermissions([
    viewFleetDetailsPermission,
    updateFleetPermission,
  ]);
  if (!canViewFleetDetails) {
    return (
      <AppLayout
        breadcrumbs={[
          { href: getFleetsPath(), label: 'Fleets' },
          { label: fleetName },
        ]}
        header={<AppHeader title={fleetName} />}
      >
        <GlobalError mode="accessDenied" />
      </AppLayout>
    );
  }
  return <FleetDetailsPageBody canUpdateFleet={canUpdateFleet} />;
};

export default FleetDetailsPage;
