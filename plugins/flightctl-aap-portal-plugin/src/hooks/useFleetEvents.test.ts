import { Event } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';
import {
  DEFAULT_FLEET_EVENT_TYPES,
  type EventTypeFilter,
} from './useFleetEvents';

describe('DEFAULT_FLEET_EVENT_TYPES', () => {
  it('includes the standard fleet event types', () => {
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(Event.reason.RESOURCE_UPDATED);
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(
      Event.reason.RESOURCE_UPDATE_FAILED,
    );
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(Event.reason.FLEET_VALID);
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(Event.reason.FLEET_INVALID);
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(
      Event.reason.FLEET_ROLLOUT_STARTED,
    );
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(
      Event.reason.FLEET_ROLLOUT_COMPLETED,
    );
    expect(DEFAULT_FLEET_EVENT_TYPES).toContain(
      Event.reason.FLEET_ROLLOUT_FAILED,
    );
  });

  it('contains exactly 8 event types', () => {
    expect(DEFAULT_FLEET_EVENT_TYPES).toHaveLength(8);
  });

  it('does not include device-only event types', () => {
    const deviceReasons: string[] = [
      Event.reason.RESOURCE_CREATED,
      Event.reason.RESOURCE_DELETED,
    ];
    for (const reason of deviceReasons) {
      expect(
        DEFAULT_FLEET_EVENT_TYPES.includes(reason as EventTypeFilter),
      ).toBe(false);
    }
  });
});
