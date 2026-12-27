import {
  extractUpdateScheduleParts,
  hasSameDownloadAndInstallSchedules,
} from './updatePolicy';
import type {
  DeviceUpdatePolicySpec,
  UpdateSchedule,
} from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';

function schedule(
  at: string,
  startGraceDuration: string,
  timeZone?: string,
): UpdateSchedule {
  return { at, startGraceDuration, timeZone } as UpdateSchedule;
}

describe('extractUpdateScheduleParts', () => {
  it('parses a daily schedule', () => {
    const result = extractUpdateScheduleParts(schedule('30 2 * * *', '2h'));
    expect(result).toEqual({
      frequency: 'Daily',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      time: '02:30 - 04:30',
      isLocalTimeZone: true,
    });
  });

  it('parses a weekly schedule for specific days', () => {
    const result = extractUpdateScheduleParts(schedule('0 22 * * 1,3,5', '1h'));
    expect(result).toEqual({
      frequency: 'Weekly',
      daysOfWeek: ['Mon', 'Wed', 'Fri'],
      time: '22:00 - 23:00',
      isLocalTimeZone: true,
    });
  });

  it('handles midnight rollover', () => {
    const result = extractUpdateScheduleParts(schedule('0 23 * * 0-6', '3h'));
    expect(result).toEqual({
      frequency: 'Daily',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      time: '23:00 - 02:00',
      isLocalTimeZone: true,
    });
  });

  it('detects non-local timezone', () => {
    const result = extractUpdateScheduleParts(
      schedule('0 10 * * *', '1h', 'America/New_York'),
    );
    expect(result).not.toBeNull();
    expect(result!.isLocalTimeZone).toBe(false);
  });

  it('treats explicit "Local" timezone as local', () => {
    const result = extractUpdateScheduleParts(
      schedule('0 10 * * *', '1h', 'Local'),
    );
    expect(result).not.toBeNull();
    expect(result!.isLocalTimeZone).toBe(true);
  });

  it('returns null for a non-standard cron (day-of-month restriction)', () => {
    const result = extractUpdateScheduleParts(schedule('0 2 15 * *', '1h'));
    expect(result).toBeNull();
  });

  it('returns null for a non-standard cron (month restriction)', () => {
    const result = extractUpdateScheduleParts(schedule('0 2 * 6 *', '1h'));
    expect(result).toBeNull();
  });

  it('returns null for an invalid cron expression', () => {
    const result = extractUpdateScheduleParts(schedule('invalid', '1h'));
    expect(result).toBeNull();
  });

  it('handles minutes-based duration', () => {
    const result = extractUpdateScheduleParts(schedule('0 8 * * 0-6', '90m'));
    expect(result).not.toBeNull();
    expect(result!.time).toBe('08:00 - 09:30');
  });

  it('handles seconds-based duration', () => {
    const result = extractUpdateScheduleParts(schedule('0 8 * * 0-6', '3600s'));
    expect(result).not.toBeNull();
    expect(result!.time).toBe('08:00 - 09:00');
  });
});

describe('hasSameDownloadAndInstallSchedules', () => {
  it('returns true when both schedules match', () => {
    const policy: DeviceUpdatePolicySpec = {
      downloadSchedule: schedule('0 2 * * *', '1h', 'UTC'),
      updateSchedule: schedule('0 2 * * *', '1h', 'UTC'),
    } as DeviceUpdatePolicySpec;
    expect(hasSameDownloadAndInstallSchedules(policy)).toBe(true);
  });

  it('returns false when schedules differ', () => {
    const policy: DeviceUpdatePolicySpec = {
      downloadSchedule: schedule('0 2 * * *', '1h'),
      updateSchedule: schedule('0 4 * * *', '1h'),
    } as DeviceUpdatePolicySpec;
    expect(hasSameDownloadAndInstallSchedules(policy)).toBe(false);
  });

  it('returns false when one schedule is missing', () => {
    const policy = {
      downloadSchedule: schedule('0 2 * * *', '1h'),
    } as DeviceUpdatePolicySpec;
    expect(hasSameDownloadAndInstallSchedules(policy)).toBe(false);
  });
});
