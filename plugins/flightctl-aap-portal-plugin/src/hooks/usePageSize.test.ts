import { renderHook, act } from '@testing-library/react';
import { usePageSize } from './usePageSize';

const PAGE_SIZE_KEY = 'portal-edge-fleets.page-size';

describe('usePageSize', () => {
  afterEach(() => window.localStorage.clear());

  it('defaults to 10', () => {
    const { result } = renderHook(() => usePageSize());
    expect(result.current.pageSize).toBe(10);
  });

  it('restores a saved page size', () => {
    window.localStorage.setItem(PAGE_SIZE_KEY, '25');
    const { result } = renderHook(() => usePageSize());
    expect(result.current.pageSize).toBe(25);
  });

  it('ignores non-integer saved values', () => {
    window.localStorage.setItem(PAGE_SIZE_KEY, 'abc');
    const { result } = renderHook(() => usePageSize());
    expect(result.current.pageSize).toBe(10);
  });

  it('ignores negative saved values', () => {
    window.localStorage.setItem(PAGE_SIZE_KEY, '-5');
    const { result } = renderHook(() => usePageSize());
    expect(result.current.pageSize).toBe(10);
  });

  it('persists changes to localStorage', () => {
    const { result } = renderHook(() => usePageSize());
    act(() => result.current.setPageSize(50));
    expect(result.current.pageSize).toBe(50);
    expect(window.localStorage.getItem(PAGE_SIZE_KEY)).toBe('50');
  });
});
