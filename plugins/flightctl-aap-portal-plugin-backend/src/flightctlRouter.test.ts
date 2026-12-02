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
});
