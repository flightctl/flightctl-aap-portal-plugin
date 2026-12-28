import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FleetOsUpdateDialog from './FleetOsUpdateDialog';
import type { UseFleetUpdateState } from '../../hooks/useFleetUpdate';
import type { Fleet } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import type {
  CatalogItem,
  CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';

jest.mock('../../hooks/useFlightctlAapPortalPluginConfig', () => ({
  useFlightCtlAapPortalConfig: () => ({
    brandName: 'Flight Control',
    uiBaseUrl: undefined,
  }),
}));

const fleet: Fleet = {
  metadata: { name: 'fleet-1' },
  spec: {
    template: {
      spec: {
        os: {
          catalogItemRef: {
            item: 'rhel',
            catalog: 'c',
            channel: 'stable',
            version: '1.0.0',
          },
        },
      },
    },
  },
} as unknown as Fleet;

const osCatalogItem = {
  metadata: { name: 'rhel', catalog: 'c' },
  spec: { displayName: 'RHEL OS', artifacts: [], versions: [] },
} as unknown as CatalogItem;

const targetVersion = {
  version: '2.0.0',
  channels: ['stable'],
  references: {},
} as unknown as CatalogItemVersion;

function baseState(
  overrides: Partial<UseFleetUpdateState> = {},
): UseFleetUpdateState {
  return {
    updateRequest: { fleet, osCatalogItem, targetVersion },
    isSubmitting: false,
    isSubmitSuccess: false,
    updateError: undefined,
    openFleetUpdate: jest.fn(),
    closeFleetUpdate: jest.fn(),
    confirmFleetUpdate: jest.fn(),
    handleFleetUpdateDialogOpen: jest.fn(),
    ...overrides,
  };
}

describe('FleetOsUpdateDialog', () => {
  it('renders nothing when there is no update request', () => {
    const { container } = render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({ updateRequest: undefined })}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('shows the fleet name and target version in the confirmation view', () => {
    render(<FleetOsUpdateDialog fleetUpdateState={baseState()} />);
    expect(screen.getByText('fleet-1')).toBeTruthy();
    // Target version appears in both body text and the description list
    expect(screen.getAllByText('RHEL OS 2.0.0').length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('shows current and new target labels', () => {
    render(<FleetOsUpdateDialog fleetUpdateState={baseState()} />);
    const changeSection = screen.getByLabelText('OS target change');
    expect(within(changeSection).getByText('RHEL OS 1.0.0')).toBeTruthy();
    expect(within(changeSection).getByText('RHEL OS 2.0.0')).toBeTruthy();
  });

  it('calls confirmFleetUpdate when Set OS target is clicked', async () => {
    const confirm = jest.fn();
    render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({ confirmFleetUpdate: confirm })}
      />,
    );
    await userEvent.click(screen.getByText('Set OS target'));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('calls closeFleetUpdate when Cancel is clicked', async () => {
    const close = jest.fn();
    render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({ closeFleetUpdate: close })}
      />,
    );
    await userEvent.click(screen.getByText('Cancel'));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('shows a success alert after a successful update', () => {
    render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({ isSubmitSuccess: true })}
      />,
    );
    expect(screen.getByText('OS target updated')).toBeTruthy();
    expect(screen.getByText('Close')).toBeTruthy();
    expect(screen.queryByText('Cancel')).toBeNull();
  });

  it('shows an error alert and retry button on failure', () => {
    render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({ updateError: 'upstream error' })}
      />,
    );
    expect(screen.getByText("Couldn't update OS target")).toBeTruthy();
    expect(screen.getByText('upstream error')).toBeTruthy();
    expect(screen.getByText('Retry set OS target')).toBeTruthy();
  });

  it('calls confirm on retry click after error', async () => {
    const confirm = jest.fn();
    render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({
          updateError: 'fail',
          confirmFleetUpdate: confirm,
        })}
      />,
    );
    await userEvent.click(screen.getByText('Retry set OS target'));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('disables Cancel while submitting', () => {
    render(
      <FleetOsUpdateDialog
        fleetUpdateState={baseState({ isSubmitting: true })}
      />,
    );
    const cancelBtn = screen.getByText('Cancel').closest('button');
    expect(cancelBtn).toBeTruthy();
    expect(cancelBtn!.hasAttribute('disabled')).toBe(true);
  });
});
