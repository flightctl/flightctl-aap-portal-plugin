import { CatalogItemList } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common/alpha';

export type FleetCatalogItemsState =
  | { status: 'loading' }
  | { status: 'loaded'; catalogItemsList: CatalogItemList }
  | { status: 'error'; message: string };
