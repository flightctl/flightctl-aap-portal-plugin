export const ORGANIZATION_STORAGE_KEY = 'flightctl-aap-portal-organization';

export const readStoredOrganizationId = (): string | undefined => {
  try {
    return window.localStorage.getItem(ORGANIZATION_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

export const storeOrganizationId = (id: string | undefined): void => {
  try {
    if (id) window.localStorage.setItem(ORGANIZATION_STORAGE_KEY, id);
    else window.localStorage.removeItem(ORGANIZATION_STORAGE_KEY);
  } catch {
    // Storage is optional; the selection still applies to this render.
  }
};
