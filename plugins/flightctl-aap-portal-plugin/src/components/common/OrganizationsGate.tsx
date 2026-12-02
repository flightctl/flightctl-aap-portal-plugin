import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { PropsWithChildren } from 'react';
import {
  Box,
  Button,
  Card,
  CardBody,
  Flex,
  Radio,
  RadioGroup,
  Skeleton,
  Text,
} from '@backstage/ui';
import useFlightCtlApiFetch, {
  FlightCtlApiError,
} from '../../hooks/useFlightCtlApiFetch';
import { useFlightCtlAapPortalConfig } from '../../hooks/useFlightctlAapPortalPluginConfig';
import styles from './OrganizationsGate.module.css';
import {
  readStoredOrganizationId,
  storeOrganizationId,
} from '../../utils/organizationStorage';
import GlobalError from './GlobalError';

export type PortalOrganization = {
  id: string;
  name: string;
  /** Set only when several organizations share the same name. */
  description?: string;
};

/** Keep the stored choice only while it is still available. */
export const chooseOrganizationId = (
  storedId: string | undefined,
  organizations: readonly PortalOrganization[],
): string | undefined => {
  if (organizations.length === 1) return organizations[0].id;
  if (storedId && organizations.some(org => org.id === storedId)) {
    return storedId;
  }
  return undefined;
};

/** A stored choice the server no longer reports is a hard error, not a reset. */
export const storedOrganizationIsUnavailable = (
  storedId: string | undefined,
  organizations: readonly PortalOrganization[],
): boolean => !!storedId && !organizations.some(org => org.id === storedId);

type ErrorMode = 'apiError' | 'noOrganization' | 'organizationUnavailable';

const readOrganizations = (body: unknown): PortalOrganization[] => {
  const items = (body as { organizations?: unknown } | undefined)
    ?.organizations;
  if (!Array.isArray(items)) return [];
  return items.filter(
    (item): item is PortalOrganization =>
      !!item &&
      typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      item.id.trim() !== '' &&
      item.name.trim() !== '' &&
      (item.description === undefined || typeof item.description === 'string'),
  );
};

const OrganizationSelector = ({
  organizations,
  initialId,
  onSelect,
  allowCancel = false,
  onCancel,
}: {
  organizations: readonly PortalOrganization[];
  initialId?: string;
  onSelect: (id: string) => void;
  allowCancel?: boolean;
  onCancel?: VoidFunction;
}) => {
  const { brandName } = useFlightCtlAapPortalConfig();
  const [choice, setChoice] = useState<string | undefined>(
    initialId ?? organizations[0]?.id,
  );
  return (
    <Card className={styles.organizationSelector}>
      <CardBody>
        <Flex direction="column" gap="5" p="6">
          <Flex direction="column" gap="2">
            <Text as="h1" variant="title-small">
              Select an organization
            </Text>
            <Text color="secondary">
              You have access to multiple organizations in {brandName}. Select
              one to continue.
            </Text>
          </Flex>
          <Box className={styles.organizationSelectorContent}>
            <RadioGroup
              aria-label="Organizations"
              value={choice}
              onChange={setChoice}
            >
              {organizations.map(organization => (
                <Radio
                  key={organization.id}
                  value={organization.id}
                  className={styles.organizationOption}
                >
                  <Flex direction="column" gap="0">
                    <Text weight="bold">{organization.name}</Text>
                    {organization.description && (
                      <Text variant="body-small" color="secondary">
                        {organization.description}
                      </Text>
                    )}
                  </Flex>
                </Radio>
              ))}
            </RadioGroup>
          </Box>
          <Flex gap="2" justify="end">
            <Button
              variant="primary"
              isDisabled={!choice}
              onClick={() => choice && onSelect(choice)}
            >
              Continue
            </Button>
            {allowCancel && (
              <Button variant="secondary" onClick={onCancel}>
                Cancel
              </Button>
            )}
          </Flex>
        </Flex>
      </CardBody>
    </Card>
  );
};

type OrganizationSwitch = {
  canSwitch: boolean;
  organizationId?: string;
  switchOrganization: () => void;
};

const OrganizationSwitchContext = createContext<OrganizationSwitch>({
  canSwitch: false,
  switchOrganization: () => {},
});

export const useSelectedOrganizationId = () =>
  useContext(OrganizationSwitchContext).organizationId;

/** Lets the page header offer a different organization when one exists. */
export const OrganizationSwitcher = () => {
  const { canSwitch, switchOrganization } = useContext(
    OrganizationSwitchContext,
  );
  if (!canSwitch) {
    return null;
  }
  return (
    <Button variant="secondary" onClick={switchOrganization}>
      Change organization
    </Button>
  );
};

/** Blocks the plugin until exactly one Flightctl organization is known. */
export const OrganizationsGate = ({ children }: PropsWithChildren) => {
  const flightCtlFetch = useFlightCtlApiFetch();
  const [organizations, setOrganizations] = useState<PortalOrganization[]>([]);
  const [selectedOrganizationId, setSelectedOrganizationId] =
    useState<string>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [error, setError] = useState<string>();
  const [errorMode, setErrorMode] = useState<ErrorMode>('apiError');
  const [reloadToken, setReloadToken] = useState(0);
  const [isSwitching, setIsSwitching] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setError(undefined);
    setErrorMode('apiError');

    const load = async () => {
      try {
        const body = await flightCtlFetch<unknown>(
          '/organizations',
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const available = readOrganizations(body);
        if (!available.length) {
          setErrorMode('noOrganization');
          setStatus('error');
          return;
        }
        const storedId = readStoredOrganizationId();
        if (storedOrganizationIsUnavailable(storedId, available)) {
          // Clear it so signing out and back in shows the selector again.
          storeOrganizationId(undefined);
          setErrorMode('organizationUnavailable');
          setStatus('error');
          return;
        }
        const chosen = chooseOrganizationId(storedId, available);
        storeOrganizationId(chosen);
        setOrganizations(available);
        setSelectedOrganizationId(chosen);
        setStatus('ready');
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load organizations.',
        );
        setErrorMode(
          err instanceof FlightCtlApiError && err.status === 403
            ? 'noOrganization'
            : 'apiError',
        );
        setStatus('error');
      }
    };

    void load();
    return () => controller.abort();
  }, [flightCtlFetch, reloadToken]);

  const selectOrganization = useCallback((id: string) => {
    storeOrganizationId(id);
    setSelectedOrganizationId(id);
    setIsSwitching(false);
  }, []);

  const reload = useCallback(() => setReloadToken(token => token + 1), []);

  if (status === 'loading') return <Skeleton width="100%" height={200} />;
  if (status === 'error') {
    return (
      <Flex direction="column" gap="2">
        <GlobalError
          mode={errorMode}
          message={errorMode === 'apiError' ? error : undefined}
        >
          <Flex gap="2">
            <Button variant="secondary" onClick={reload}>
              Try again
            </Button>
          </Flex>
        </GlobalError>
      </Flex>
    );
  }
  if (!selectedOrganizationId || isSwitching) {
    return (
      <OrganizationSelector
        organizations={organizations}
        initialId={selectedOrganizationId}
        onSelect={selectOrganization}
        allowCancel={Boolean(selectedOrganizationId)}
        onCancel={() => setIsSwitching(false)}
      />
    );
  }
  return (
    <OrganizationSwitchContext.Provider
      value={{
        canSwitch: organizations.length > 1,
        organizationId: selectedOrganizationId,
        switchOrganization: () => setIsSwitching(true),
      }}
    >
      {children}
    </OrganizationSwitchContext.Provider>
  );
};
