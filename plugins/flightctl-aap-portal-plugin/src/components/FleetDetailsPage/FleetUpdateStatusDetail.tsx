import { Text } from '@backstage/ui';

import {
  DeviceSummaryStatusType,
  Fleet,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import FleetDevicesBar from '../FleetsPage/FleetDevicesBar';

import styles from './FleetUpdateStatusDetail.module.css';

const FleetUpdateStatusDetail = ({ fleet }: { fleet: Fleet }) => {
  const devicesSummary = fleet.status?.devicesSummary;
  if (!devicesSummary) {
    return 'Device mix not available for this fleet';
  }

  const onlineCount =
    devicesSummary.summaryStatus[
      DeviceSummaryStatusType.DeviceSummaryStatusOnline
    ] || 0;
  return (
    <>
      <div className={styles.statPair}>
        <div className={styles.statBlock}>
          <Text
            variant="title-medium"
            weight="bold"
            className={styles.statValue}
          >
            {devicesSummary.total || '0'}
          </Text>
          <Text variant="body-small" color="secondary">
            Total
          </Text>
        </div>
        <div className={styles.statBlock}>
          <Text
            variant="title-medium"
            weight="bold"
            className={styles.statValue}
          >
            {onlineCount || '0'}
          </Text>
          <Text variant="body-small" color="secondary">
            Online
          </Text>
        </div>
      </div>
      {devicesSummary.total === 0 ? (
        <div className={styles.fleetDevicesWaiting}>
          <Text weight="bold">Waiting for devices</Text>
          <Text variant="body-small" color="secondary">
            Once devices join this fleet, you’ll see online status and OS update
            progress here.
          </Text>
        </div>
      ) : (
        <div className={styles.rolloutBlock}>
          <FleetDevicesBar
            fleet={fleet}
            header={
              <Text variant="body-small" color="secondary">
                vs the fleet's configuration
              </Text>
            }
          />
          <br />
          <Text variant="body-small" color="secondary">
            Shows how many devices match the fleet's configuration, are updating
            toward it, or are out of date.
          </Text>
        </div>
      )}
    </>
  );
};

export default FleetUpdateStatusDetail;
