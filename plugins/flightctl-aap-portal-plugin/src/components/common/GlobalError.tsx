import type { PropsWithChildren } from 'react';
import { RiLock2Line } from '@remixicon/react';
import { Card, CardBody, Flex, Text } from '@backstage/ui';
import { useFlightCtlAapPortalConfig } from '../../hooks/useFlightctlAapPortalPluginConfig';

type GlobalErrorMode =
  | 'accessDenied'
  | 'noOrganization'
  | 'organizationUnavailable'
  | 'apiError'
  | 'permissionsError';

const getErrorMessage = (brandName: string, mode: GlobalErrorMode) => {
  switch (mode) {
    case 'accessDenied':
      return {
        title: `You don't have access to viewing fleets in ${brandName}`,
        body: 'Ask your administrator to grant your account permission to manage or view fleets. Then sign out and sign in again to refresh your session.',
      };
    case 'noOrganization':
      return {
        title: 'User does not belong to an organization',
        body: 'Your user is not a member of any organization. Ask your administrator to add you to one, then sign out and sign in again to refresh your session.',
      };
    case 'organizationUnavailable':
      return {
        title: 'Selected organization is no longer available',
        body: 'The organization you selected is no longer available to your account. Sign out and sign in again to choose another one.',
      };
    case 'apiError':
      return {
        title: `Could not connect to ${brandName}`,
        body: `An error occurred while accessing the ${brandName} service. Please try again later.`,
      };
    case 'permissionsError':
      return {
        title: 'Could not retrieve permissions',
        body: 'Permissions could not be retrieved for your account. Please try again or contact your administrator.',
      };
    default:
      return {
        title: 'An unknown error occurred',
        body: 'The system experienced an unexpected error. Please try again later.',
      };
  }
};

// Global error that prevents the application from properly loading for this user.
const GlobalError = ({
  mode,
  message,
  children,
}: PropsWithChildren<{
  mode: GlobalErrorMode;
  message?: string;
}>) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  const { title, body } = getErrorMessage(brandName, mode);
  return (
    <Card>
      <CardBody>
        <Flex direction="column" align="center" gap="3" p="8">
          <RiLock2Line size={28} aria-hidden />
          <Text as="h2" variant="title-small">
            {title}
          </Text>
          <Text
            color="secondary"
            style={{ textAlign: 'center', maxWidth: '28rem' }}
          >
            {body}
          </Text>
          {message && <details>{message}</details>}

          {children}
        </Flex>
      </CardBody>
    </Card>
  );
};

export default GlobalError;
