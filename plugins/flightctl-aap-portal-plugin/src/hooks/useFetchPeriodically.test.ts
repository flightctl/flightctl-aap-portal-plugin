import { renderHook, act, waitFor } from '@testing-library/react';
import useFetchPeriodically from './useFetchPeriodically';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useFetchPeriodically', () => {
  it('fetches data on mount and exposes loading/data state', async () => {
    const fetcher = jest.fn().mockResolvedValue({ items: ['a'] });
    const { result } = renderHook(() => useFetchPeriodically(fetcher));

    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeUndefined();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.data).toEqual({ items: ['a'] });
  });

  it('does not fetch when disabled', async () => {
    const fetcher = jest.fn().mockResolvedValue('data');
    const { result } = renderHook(() =>
      useFetchPeriodically(fetcher, { enabled: false }),
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.data).toBeUndefined();
  });

  it('retains previous data on transient error', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce({ items: ['ok'] })
      .mockRejectedValueOnce(new Error('transient'));

    const { result } = renderHook(() =>
      useFetchPeriodically(fetcher, { intervalMs: 100 }),
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(result.current.data).toEqual({ items: ['ok'] });

    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });

    expect(result.current.data).toEqual({ items: ['ok'] });
    expect(result.current.error).toBeTruthy();
  });

  it('stops polling on 404 error', async () => {
    const notFoundError = Object.assign(new Error('Not Found'), {
      status: 404,
    });
    const fetcher = jest.fn().mockRejectedValue(notFoundError);

    renderHook(() => useFetchPeriodically(fetcher, { intervalMs: 100 }));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });
    // Should not schedule another fetch after 404
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('calls refetch to trigger an immediate re-fetch', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce('v1')
      .mockResolvedValueOnce('v2');

    const { result } = renderHook(() =>
      useFetchPeriodically(fetcher, { intervalMs: 60_000 }),
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(result.current.data).toBe('v1');

    act(() => result.current.refetch());
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });

    await waitFor(() => expect(result.current.data).toBe('v2'));
  });

  it('applies a mapper to successful data', async () => {
    const fetcher = jest.fn().mockResolvedValue(5);
    const mapper = (n: number) => n * 2;

    const { result } = renderHook(() =>
      useFetchPeriodically(fetcher, { mapper }),
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(result.current.data).toBe(10);
  });

  it('aborts in-flight requests on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetcher = jest.fn((signal: AbortSignal) => {
      capturedSignal = signal;
      return new Promise(() => {});
    });

    const { unmount } = renderHook(() => useFetchPeriodically(fetcher));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal!.aborted).toBe(false);

    unmount();
    expect(capturedSignal!.aborted).toBe(true);
  });
});
