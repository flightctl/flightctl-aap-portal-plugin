import {
  RESOURCE,
  VERB,
  listFleetsPermission,
  viewFleetDetailsPermission,
  updateFleetPermission,
  listwCatalogItemsPermission,
} from './permissions';

describe('permission constants', () => {
  it('has the correct fleet list permission', () => {
    expect(listFleetsPermission).toEqual({ kind: 'fleets', verb: 'list' });
  });

  it('has the correct fleet view permission', () => {
    expect(viewFleetDetailsPermission).toEqual({ kind: 'fleets', verb: 'get' });
  });

  it('has the correct fleet update permission', () => {
    expect(updateFleetPermission).toEqual({ kind: 'fleets', verb: 'patch' });
  });

  it('has the correct catalog item list permission', () => {
    expect(listwCatalogItemsPermission).toEqual({
      kind: 'catalogitems',
      verb: 'list',
    });
  });

  it('enumerates the expected resources', () => {
    expect(RESOURCE.FLEET).toBe('fleets');
    expect(RESOURCE.CATALOG).toBe('catalogs');
    expect(RESOURCE.CATALOG_ITEM).toBe('catalogitems');
  });

  it('enumerates the expected verbs', () => {
    expect(VERB.LIST).toBe('list');
    expect(VERB.GET).toBe('get');
    expect(VERB.PATCH).toBe('patch');
    expect(VERB.CREATE).toBe('create');
    expect(VERB.UPDATE).toBe('update');
  });
});
