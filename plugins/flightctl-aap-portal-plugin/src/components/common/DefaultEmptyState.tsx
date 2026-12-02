import type { ReactNode } from 'react';
import { Text } from '@backstage/ui';
import OpenInFlightctl, { FlightctlLink } from './OpenInFlightctl';

import styles from './DefaultEmptyState.module.css';

const DefaultEmptyState = ({
  icon,
  title,
  description,
  linkTo,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  linkTo?: FlightctlLink;
}) => {
  return (
    <div className={styles.defaultEmptyState}>
      <div className={styles.defaultEmptyStateIcon} aria-hidden>
        {icon}
      </div>
      <Text weight="bold" className={styles.defaultEmptyStateTitle}>
        {title}
      </Text>
      <Text
        variant="body-small"
        color="secondary"
        className={styles.defaultEmptyStateBody}
      >
        {description}
      </Text>
      {linkTo && <OpenInFlightctl linkTo={linkTo} />}
    </div>
  );
};

export default DefaultEmptyState;
