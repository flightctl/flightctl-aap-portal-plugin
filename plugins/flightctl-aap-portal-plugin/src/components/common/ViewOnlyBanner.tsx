import { Alert } from '@backstage/ui';

type ViewOnlyBannerProps = {
  scope: 'fleet-list' | 'fleet-detail';
};

const ViewOnlyBanner = ({ scope = 'fleet-list' }: ViewOnlyBannerProps) => (
  <Alert
    status="info"
    title="View only"
    description={
      scope === 'fleet-detail'
        ? 'You can review this fleet, but you cant change the OS target or other fleet settings. Ask an administrator if something needs to change.'
        : "You can review fleets and OS target state, but you can't change OS targets. Ask an administrator if an update is needed."
    }
  />
);
export default ViewOnlyBanner;
