import { renderHook, act } from '@testing-library/react';
import useFleetUpdate from './useFleetUpdate';
import type { Fleet } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import type {
  CatalogItem,
  CatalogItemVersion,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';

// --- Mocks ---
const mockExecute = jest.fn();
const mockGetAccessToken = jest.fn();
const mockGetBackstageIdentity = jest.fn();

jest.mock('@backstage/frontend-plugin-api', () => ({
  ...jest.requireActual('@backstage/frontend-plugin-api'),
  useApi: (ref: { id: string }) => {
    if (ref.id === 'core.identity') {
      return {
        getCredentials: jest.fn(),
        getBackstageIdentity: mockGetBackstageIdentity,
      };
    }
    return {};
  },
}));

jest.mock('@ansible/aap-app-auth', () => ({
  rhAapAuthApiRef: { id: 'rh-aap-auth' },
}));

jest.mock('@ansible/portal-extension-api', () => ({
  portalOperationsApiRef: { id: 'portal-operations' },
}));

// Override useApi to return the right mock based on the ref
jest.mock('@backstage/frontend-plugin-api', () => {
  const actual = jest.requireActual('@backstage/frontend-plugin-api');
  return {
    ...actual,
    useApi: (ref: { id: string }) => {
      switch (ref.id) {
        case 'portal-operations':
          return { execute: mockExecute };
        case 'core.identity':
          return {
            getCredentials: jest.fn().mockResolvedValue({ token: 'bs-tok' }),
            getBackstageIdentity: mockGetBackstageIdentity,
          };
        case 'rh-aap-auth':
          return { getAccessToken: mockGetAccessToken };
        default:
          return {};
      }
    },
  };
});

jest.mock('../components/common/OrganizationsGate', () => ({
  useSelectedOrganizationId: () => 'org-uuid',
}));

// --- Fixtures ---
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

const catalogItem: CatalogItem = {
  metadata: { name: 'rhel', catalog: 'c' },
  spec: { displayName: 'RHEL', artifacts: [], versions: [] },
} as unknown as CatalogItem;

const targetVersion: CatalogItemVersion = {
  version: '2.0.0',
  channels: ['stable'],
  references: {},
} as unknown as CatalogItemVersion;

const refetchFleets = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockGetBackstageIdentity.mockResolvedValue({
    userEntityRef: 'user:default/alice',
  });
  mockGetAccessToken.mockResolvedValue('aap-token');
  mockExecute.mockResolvedValue({ status: 202 });
});

describe('useFleetUpdate', () => {
  it('starts with no update request and no error', () => {
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    expect(result.current.updateRequest).toBeUndefined();
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.updateError).toBeUndefined();
    expect(result.current.isSubmitSuccess).toBe(false);
  });

  it('opens an update request and clears previous error state', () => {
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );

    expect(result.current.updateRequest).toBeDefined();
    expect(result.current.updateRequest!.fleet.metadata.name).toBe('fleet-1');
    expect(result.current.updateRequest!.targetVersion.version).toBe('2.0.0');
    expect(result.current.updateError).toBeUndefined();
    expect(result.current.isSubmitSuccess).toBe(false);
  });

  it('confirms successfully, calls refetch, and shows success', async () => {
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );

    await act(async () => {
      await result.current.confirmFleetUpdate();
    });

    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith(
      'flightctl-aap-portal-plugin.fleet.update',
      expect.objectContaining({
        input: expect.objectContaining({
          fleetName: 'fleet-1',
          flightctlOrgId: 'org-uuid',
          aapAccessToken: 'aap-token',
        }),
      }),
    );
    expect(refetchFleets).toHaveBeenCalledTimes(1);
    expect(result.current.isSubmitSuccess).toBe(true);
    expect(result.current.updateError).toBeUndefined();
    expect(result.current.isSubmitting).toBe(false);
  });

  it('shows an error on failure without calling refetch', async () => {
    mockExecute.mockRejectedValueOnce(new Error('upstream error'));
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );

    await act(async () => {
      await result.current.confirmFleetUpdate();
    });

    expect(result.current.updateError).toBe('upstream error');
    expect(result.current.isSubmitSuccess).toBe(false);
    expect(refetchFleets).not.toHaveBeenCalled();
  });

  it('can retry after failure, clearing the old error on success', async () => {
    mockExecute
      .mockRejectedValueOnce(new Error('first fail'))
      .mockResolvedValueOnce({ status: 202 });
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );

    await act(async () => {
      await result.current.confirmFleetUpdate();
    });
    expect(result.current.updateError).toBe('first fail');

    await act(async () => {
      await result.current.confirmFleetUpdate();
    });
    expect(result.current.updateError).toBeUndefined();
    expect(result.current.isSubmitSuccess).toBe(true);
    expect(refetchFleets).toHaveBeenCalledTimes(1);
  });

  it('cancels without writing', () => {
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );
    expect(result.current.updateRequest).toBeDefined();

    act(() => result.current.closeFleetUpdate());
    expect(result.current.updateRequest).toBeUndefined();
    expect(mockExecute).not.toHaveBeenCalled();
    expect(refetchFleets).not.toHaveBeenCalled();
  });

  it('blocks cancel while submitting', async () => {
    // Make execute hang to simulate pending state
    let resolveExecute: (v: unknown) => void;
    mockExecute.mockReturnValueOnce(
      new Promise(resolve => {
        resolveExecute = resolve;
      }),
    );
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );

    // Start the submit but don't await it yet
    let confirmPromise: Promise<void> | void;
    act(() => {
      confirmPromise = result.current.confirmFleetUpdate();
    });

    // While submitting, close should be blocked
    expect(result.current.isSubmitting).toBe(true);
    act(() => result.current.closeFleetUpdate());
    expect(result.current.updateRequest).toBeDefined(); // still open

    // Resolve the execute
    await act(async () => {
      resolveExecute!({ status: 202 });
      await confirmPromise!;
    });

    expect(result.current.isSubmitting).toBe(false);
  });

  it('errors when no AAP access token is available', async () => {
    mockGetAccessToken.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(fleet, catalogItem, targetVersion),
    );

    await act(async () => {
      await result.current.confirmFleetUpdate();
    });

    expect(result.current.updateError).toMatch(/sign in/i);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('errors when fleet has no current version', async () => {
    const noOsFleet = {
      metadata: { name: 'fleet-no-os' },
      spec: { template: { spec: { os: {} } } },
    } as unknown as Fleet;

    const { result } = renderHook(() => useFleetUpdate(refetchFleets));
    act(() =>
      result.current.openFleetUpdate(noOsFleet, catalogItem, targetVersion),
    );

    await act(async () => {
      await result.current.confirmFleetUpdate();
    });

    expect(result.current.updateError).toMatch(/catalog reference/i);
    expect(mockExecute).not.toHaveBeenCalled();
  });
});
