import { AuthenticationError, NotAllowedError } from '@backstage/errors';
import { readAapToken, requirePortalContext } from './requestContext';

describe('backend request context', () => {
  it('requires an AAP access token', () => {
    expect(() => readAapToken({ header: () => undefined })).toThrow(
      AuthenticationError,
    );
    expect(readAapToken({ header: () => ' token ' })).toBe('token');
  });

  it('requires an authenticated Portal context', () => {
    expect(() => requirePortalContext({})).toThrow(AuthenticationError);
  });

  it('reports why the Portal context could not be resolved', () => {
    expect(() =>
      requirePortalContext({
        portalContextError: new NotAllowedError(
          'Your account is not a member of any organization.',
        ),
      }),
    ).toThrow(NotAllowedError);
  });

  it('requires at least one Portal organization', () => {
    expect(() =>
      requirePortalContext({
        portalContext: {
          userEntityRef: 'user:default/alice',
          userId: 'alice',
          organizationIds: [],
        },
      }),
    ).toThrow(NotAllowedError);
  });

  it('returns the trusted memberships for a multiple-organization user', () => {
    expect(
      requirePortalContext({
        portalContext: {
          userEntityRef: 'user:default/alice',
          userId: 'alice',
          organizationIds: ['engineering', 'finance'],
        },
      }).organizationIds,
    ).toEqual(['engineering', 'finance']);
  });

  it('normalises a single trusted organization', () => {
    expect(
      requirePortalContext({
        portalContext: {
          userEntityRef: 'user:default/alice',
          userId: 'alice',
          organizationId: 'engineering',
        },
      }).organizationIds,
    ).toEqual(['engineering']);
  });
});
