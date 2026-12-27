import {
  ConditionStatus,
  ConditionType,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import { getFleetStatusItem } from './FleetStatus';

describe('getFleetStatusItem', () => {
  it('returns SyncPending when no conditions exist', () => {
    const result = getFleetStatusItem(undefined);
    expect(result.id).toBe('SyncPending');
    expect(result.level).toBe('warning');
    expect(result.label).toBe('Sync pending');
  });

  it('returns SyncPending when conditions are empty', () => {
    const result = getFleetStatusItem({ conditions: [] } as any);
    expect(result.id).toBe('SyncPending');
  });

  it('returns SyncPending when FleetValid is Unknown', () => {
    const result = getFleetStatusItem({
      conditions: [
        {
          type: ConditionType.FleetValid,
          status: ConditionStatus.ConditionStatusUnknown,
        },
      ],
    } as any);
    expect(result.id).toBe('SyncPending');
    expect(result.level).toBe('warning');
  });

  it('returns Invalid when FleetValid is False', () => {
    const result = getFleetStatusItem({
      conditions: [
        {
          type: ConditionType.FleetValid,
          status: ConditionStatus.ConditionStatusFalse,
        },
      ],
    } as any);
    expect(result.id).toBe('Invalid');
    expect(result.level).toBe('danger');
    expect(result.label).toBe('Invalid');
  });

  it('returns Valid when FleetValid is True', () => {
    const result = getFleetStatusItem({
      conditions: [
        {
          type: ConditionType.FleetValid,
          status: ConditionStatus.ConditionStatusTrue,
        },
      ],
    } as any);
    expect(result.id).toBe(ConditionType.FleetValid);
    expect(result.level).toBe('success');
    expect(result.label).toBe('Valid');
  });
});
