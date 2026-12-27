import {
  chooseOrganizationId,
  storedOrganizationIsUnavailable,
} from './OrganizationsGate';
import {
  ORGANIZATION_STORAGE_KEY,
  readStoredOrganizationId,
  storeOrganizationId,
} from '../../utils/organizationStorage';

const engineering = { id: 'uuid-1', name: 'engineering' };
const finance = { id: 'uuid-2', name: 'finance' };

describe('organization persistence', () => {
  afterEach(() => window.localStorage.clear());

  it('stores and clears the selection in localStorage', () => {
    storeOrganizationId('uuid-1');
    expect(window.localStorage.getItem(ORGANIZATION_STORAGE_KEY)).toBe(
      'uuid-1',
    );
    expect(readStoredOrganizationId()).toBe('uuid-1');

    storeOrganizationId(undefined);
    expect(readStoredOrganizationId()).toBeUndefined();
  });

  it('treats a missing key as no selection', () => {
    window.localStorage.clear();
    expect(readStoredOrganizationId()).toBeUndefined();
  });
});

describe('chooseOrganizationId', () => {
  it('selects the only available organization', () => {
    expect(chooseOrganizationId(undefined, [engineering])).toBe('uuid-1');
  });

  it('keeps a stored organization that is still available', () => {
    expect(chooseOrganizationId('uuid-2', [engineering, finance])).toBe(
      'uuid-2',
    );
  });

  it('drops a stored organization that is no longer available', () => {
    expect(
      chooseOrganizationId('uuid-9', [engineering, finance]),
    ).toBeUndefined();
  });

  it('requires a choice for several organizations without a stored one', () => {
    expect(
      chooseOrganizationId(undefined, [engineering, finance]),
    ).toBeUndefined();
  });
});

describe('storedOrganizationIsUnavailable', () => {
  it('flags a stored choice missing from the list', () => {
    expect(
      storedOrganizationIsUnavailable('uuid-9', [engineering, finance]),
    ).toBe(true);
  });

  it('accepts a stored choice that is still listed', () => {
    expect(
      storedOrganizationIsUnavailable('uuid-2', [engineering, finance]),
    ).toBe(false);
  });

  it('ignores an empty selection', () => {
    expect(storedOrganizationIsUnavailable(undefined, [engineering])).toBe(
      false,
    );
  });
});

describe('organization switching edge cases', () => {
  afterEach(() => window.localStorage.clear());

  it('clears a stale stored selection', () => {
    storeOrganizationId('uuid-gone');
    expect(readStoredOrganizationId()).toBe('uuid-gone');
    // The gate would detect this and clear it
    if (storedOrganizationIsUnavailable('uuid-gone', [engineering])) {
      storeOrganizationId(undefined);
    }
    expect(readStoredOrganizationId()).toBeUndefined();
  });

  it('auto-selects the only organization after clearing stale', () => {
    storeOrganizationId('uuid-gone');
    if (storedOrganizationIsUnavailable('uuid-gone', [engineering])) {
      storeOrganizationId(undefined);
    }
    const chosen = chooseOrganizationId(readStoredOrganizationId(), [
      engineering,
    ]);
    expect(chosen).toBe('uuid-1');
  });

  it('requires choice when no stored selection and multiple orgs', () => {
    expect(
      chooseOrganizationId(undefined, [engineering, finance]),
    ).toBeUndefined();
  });

  it('keeps first org selected when switching back', () => {
    storeOrganizationId('uuid-1');
    const chosen = chooseOrganizationId('uuid-1', [engineering, finance]);
    expect(chosen).toBe('uuid-1');
  });
});
