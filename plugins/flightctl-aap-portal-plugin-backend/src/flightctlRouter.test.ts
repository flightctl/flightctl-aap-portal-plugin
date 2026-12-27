import { cachedOrganizations } from './flightctlRouter';
import type { OrganizationCandidate } from './organizations';

describe('Flightctl organization cache', () => {
  it('resolves once per key and evicts failed resolutions', async () => {
    const cache = new Map<string, Promise<OrganizationCandidate[]>>();
    const resolve = jest
      .fn()
      .mockResolvedValue([
        { id: 'uuid-1', name: 'a', portalOrganization: 'a' },
      ]);

    await Promise.all([
      cachedOrganizations(cache, 'user-a', resolve),
      cachedOrganizations(cache, 'user-a', resolve),
    ]);
    expect(resolve).toHaveBeenCalledTimes(1);

    const failing = jest.fn().mockRejectedValue(new Error('unavailable'));
    await expect(cachedOrganizations(cache, 'user-b', failing)).rejects.toThrow(
      'unavailable',
    );
    expect(cache.has('user-b')).toBe(false);
  });

  it('refreshes only when asked, then reuses the replacement', async () => {
    const cache = new Map<string, Promise<OrganizationCandidate[]>>();
    const first = jest
      .fn()
      .mockResolvedValue([
        { id: 'uuid-1', name: 'a', portalOrganization: 'a' },
      ]);
    const second = jest
      .fn()
      .mockResolvedValue([
        { id: 'uuid-2', name: 'b', portalOrganization: 'b' },
      ]);

    await cachedOrganizations(cache, 'user-c', first);
    await cachedOrganizations(cache, 'user-c', second);
    expect(second).not.toHaveBeenCalled();

    await cachedOrganizations(cache, 'user-c', second, true);
    const reused = await cachedOrganizations(cache, 'user-c', first);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(reused[0].id).toBe('uuid-2');
  });

  it('evicts the oldest entry when capacity is reached', async () => {
    const cache = new Map<string, Promise<OrganizationCandidate[]>>();
    // Fill the cache to its limit (1000 entries)
    for (let i = 0; i < 1000; i++) {
      const resolve = jest
        .fn()
        .mockResolvedValue([
          { id: `uuid-${i}`, name: `org-${i}`, portalOrganization: `org-${i}` },
        ]);
      await cachedOrganizations(cache, `user-${i}`, resolve);
    }
    expect(cache.size).toBe(1000);

    // Add one more — the first entry should be evicted
    const newResolve = jest
      .fn()
      .mockResolvedValue([
        { id: 'uuid-new', name: 'new', portalOrganization: 'new' },
      ]);
    await cachedOrganizations(cache, 'user-new', newResolve);
    expect(cache.size).toBe(1000);
    expect(cache.has('user-0')).toBe(false);
    expect(cache.has('user-new')).toBe(true);
  });

  it('does not remove a newer entry when an older failed lookup resolves', async () => {
    const cache = new Map<string, Promise<OrganizationCandidate[]>>();
    let failResolve: () => void;
    const failingPromise = new Promise<OrganizationCandidate[]>((_, reject) => {
      failResolve = () => reject(new Error('stale'));
    });
    const failing = jest.fn().mockReturnValue(failingPromise);

    // Store the failing lookup
    const failedResult = cachedOrganizations(cache, 'user-x', failing);

    // Before the failure resolves, refresh with a successful lookup
    const freshResolve = jest
      .fn()
      .mockResolvedValue([
        { id: 'uuid-fresh', name: 'fresh', portalOrganization: 'fresh' },
      ]);
    const freshResult = cachedOrganizations(
      cache,
      'user-x',
      freshResolve,
      true,
    );
    await freshResult;

    // Now let the old failure resolve
    failResolve!();
    await expect(failedResult).rejects.toThrow('stale');

    // The cache should still hold the fresh result, not be cleared
    expect(cache.has('user-x')).toBe(true);
    const cached = await cache.get('user-x')!;
    expect(cached[0].id).toBe('uuid-fresh');
  });
});
