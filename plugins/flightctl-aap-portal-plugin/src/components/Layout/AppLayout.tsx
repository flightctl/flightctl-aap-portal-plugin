import type { PropsWithChildren, ReactNode } from 'react';
import { RiCloudLine } from '@remixicon/react';
import { Container, Flex, PluginHeader } from '@backstage/ui';
import AppBreadcrumbs, { BreadcrumbItem } from './AppBreadcrumbs';
import OpenInFlightctl from '../common/OpenInFlightctl';
import { OrganizationSwitcher } from '../common/OrganizationsGate';

type AppLayoutProps = {
  isOverview?: boolean;
  breadcrumbs?: BreadcrumbItem[];
  header?: ReactNode;
};

const AppLayout = ({
  breadcrumbs,
  isOverview,
  header,
  children,
}: PropsWithChildren<AppLayoutProps>) => {
  return (
    <Flex direction="column" gap="0">
      <PluginHeader
        title="Edge"
        icon={<RiCloudLine aria-hidden="true" />}
        customActions={
          <Flex>
            {isOverview && <OrganizationSwitcher />}
            <OpenInFlightctl linkTo={{}} />
          </Flex>
        }
      />
      <AppBreadcrumbs items={breadcrumbs} />

      {header}
      <Container>{children}</Container>
    </Flex>
  );
};

export default AppLayout;
