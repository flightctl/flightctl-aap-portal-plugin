import { getDateDisplay, timeSinceEpochText } from './time';

describe('getDateDisplay', () => {
  it('returns N/A when no timestamp is given', () => {
    expect(getDateDisplay()).toBe('N/A');
    expect(getDateDisplay(undefined)).toBe('N/A');
  });

  it('formats a valid ISO timestamp', () => {
    const result = getDateDisplay('2024-06-15T14:30:00Z');
    // The exact format depends on the locale, but should contain the year
    expect(result).toContain('2024');
  });
});

describe('timeSinceEpochText', () => {
  it('returns "just now" for recent timestamps', () => {
    expect(timeSinceEpochText(Date.now() - 30_000)).toBe('just now');
  });

  it('returns minutes ago', () => {
    expect(timeSinceEpochText(Date.now() - 5 * 60_000)).toBe('5 minutes ago');
  });

  it('returns hours ago', () => {
    expect(timeSinceEpochText(Date.now() - 3 * 3600_000)).toBe('3 hours ago');
  });

  it('returns days ago', () => {
    expect(timeSinceEpochText(Date.now() - 7 * 86400_000)).toBe('7 days ago');
  });
});
