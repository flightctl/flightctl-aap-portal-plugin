export const fleetDetailsRoutePath = '/edge-management/fleets/:fleetName';

export const getFleetDetailsPath = (fleetName: string) =>
  `/edge-management/fleets/${encodeURIComponent(fleetName)}`;

export const getFleetsPath = () => '/edge-management/fleets';
