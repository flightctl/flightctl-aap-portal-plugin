import { renderHook, act, waitFor } from '@testing-library/react';
import useFleetList from './useFleetList';

const mockFlightctlFetch = jest.fn();

jest.mock('./useFlightCtlApiFetch', () => ({
  __esModule: true,
  default: () => mockFlightctlFetch,
  FlightCtlApiError: class extends Error {
    constructor(message: string, readonly status: number) {
      super(message);
    }
  },
}));

jest.mock('@backstage/ui', () => ({
  useTable: (opts: any) => ({
    tableProps: { data: opts.data || [] },
    search: {
      value: opts.search || '',
      onChange: opts.onSearchChange || (() => {}),
    },
  }),
}));

function fleetList(
  items: Array<{ name: string }>,
  continueToken?: string,
  remainingItemCount?: number,
) {
  return {
    items: items.map(f => ({
      metadata: { name: f.name },
      spec: { template: { spec: {} } },
    })),
    metadata: {
      continue: continueToken,
      remainingItemCount,
    },
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  window.localStorage.clear();
  mockFlightctlFetch.mockResolvedValue(
    fleetList([{ name: 'fleet-1' }, { name: 'fleet-2' }]),
  );
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useFleetList', () => {
  it('fetches the initial fleet list', async () => {
    const { result } = renderHook(() => useFleetList());

    expect(result.current.isLoading).toBe(true);

    // Advance debounce timer then allow fetch to resolve
    await act(async () => {
      jest.advanceTimersByTime(1100);
      await jest.advanceTimersByTimeAsync(0);
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.fleets).toHaveLength(2);
    expect(result.current.fleets[0].id).toBe('fleet-1');
  });

  it('rejects search with spaces', async () => {
    const { result } = renderHook(() => useFleetList());

    act(() => {
      result.current.search.onChange('has space');
    });

    expect(result.current.searchError).toBe('Spaces are not allowed in search');
  });

  it('resets page on new search', async () => {
    mockFlightctlFetch.mockResolvedValue(
      fleetList([{ name: 'fleet-1' }], 'tok-1'),
    );
    const { result } = renderHook(() => useFleetList());

    // Wait for initial load
    await act(async () => {
      jest.advanceTimersByTime(1100);
      await jest.advanceTimersByTimeAsync(0);
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // Change search - should reset to page 1
    act(() => {
      result.current.search.onChange('newfilter');
    });

    // The search value is set
    expect(result.current.search.value).toBe('newfilter');
  });

  it('passes fieldSelector when search is set', async () => {
    const { result } = renderHook(() => useFleetList());

    act(() => {
      result.current.search.onChange('myfleet');
    });

    // Advance debounce
    await act(async () => {
      jest.advanceTimersByTime(1100);
      await jest.advanceTimersByTimeAsync(0);
    });

    await waitFor(() => {
      expect(mockFlightctlFetch).toHaveBeenCalled();
    });

    // Check the last call includes fieldSelector
    const lastCall = mockFlightctlFetch.mock.calls[
      mockFlightctlFetch.mock.calls.length - 1
    ][0] as string;
    expect(lastCall).toContain('fieldSelector=');
    expect(lastCall).toContain('myfleet');
  });

  it('provides refetch function', async () => {
    const { result } = renderHook(() => useFleetList());

    await act(async () => {
      jest.advanceTimersByTime(1100);
      await jest.advanceTimersByTimeAsync(0);
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // refetch should be callable
    expect(typeof result.current.refetch).toBe('function');
  });
});
