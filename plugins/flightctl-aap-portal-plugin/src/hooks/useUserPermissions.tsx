import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { PropsWithChildren } from 'react';
import type {
  Permission,
  PermissionList,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import { useSelectedOrganizationId } from '../components/common/OrganizationsGate';
import useFlightCtlApiFetch from './useFlightCtlApiFetch';
import GlobalError from '../components/common/GlobalError';

export type PermissionCheck = { kind: string; verb: string };

const isVerbAllowed = (operations: string[], verb: string) =>
  operations.includes('*') || operations.includes(verb);

export const isPermissionAllowed = (
  userPermissions: Permission[],
  check: PermissionCheck,
): boolean => {
  const resourcePermissions = userPermissions.filter(
    permission => permission.resource === check.kind,
  );

  // An empty operations list denies the resource even when a wildcard is granted.
  if (
    resourcePermissions.some(permission => permission.operations.length === 0)
  ) {
    return false;
  }
  if (
    resourcePermissions.some(permission =>
      isVerbAllowed(permission.operations, check.verb),
    )
  ) {
    return true;
  }
  return userPermissions
    .filter(permission => permission.resource === '*')
    .some(permission => isVerbAllowed(permission.operations, check.verb));
};

type UserPermissionsContextValue = {
  loading: boolean;
  error: string | undefined;
  checkPermissions: (checks: PermissionCheck[]) => boolean[];
};

const UserPermissionsContext = createContext<
  UserPermissionsContextValue | undefined
>(undefined);

export const UserPermissionsProvider = ({ children }: PropsWithChildren) => {
  const flightCtlFetch = useFlightCtlApiFetch();
  const organizationId = useSelectedOrganizationId();
  const [userPermissions, setUserPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!organizationId) return undefined;

    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    setUserPermissions([]);

    const loadPermissions = async () => {
      try {
        const response = await flightCtlFetch<PermissionList>(
          '/permissions',
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setUserPermissions(response.permissions ?? []);
        }
      } catch (err) {
        // Aborts are expected when the provider unmounts.
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : 'Failed to load permissions.',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadPermissions();
    return () => controller.abort();
  }, [flightCtlFetch, organizationId]);

  const checkPermissions = useCallback(
    (checks: PermissionCheck[]) =>
      checks.map(check => isPermissionAllowed(userPermissions, check)),
    [userPermissions],
  );

  const value = useMemo(
    () => ({ loading, error, checkPermissions }),
    [loading, error, checkPermissions],
  );

  return (
    <UserPermissionsContext.Provider value={value}>
      {error ? (
        <GlobalError mode="permissionsError" message={error} />
      ) : (
        children
      )}
    </UserPermissionsContext.Provider>
  );
};

export const useUserPermissions = (): UserPermissionsContextValue => {
  const context = useContext(UserPermissionsContext);
  if (!context) {
    throw new Error(
      'useUserPermissions must be used within a UserPermissionsProvider',
    );
  }
  return context;
};
