import { isTodaysPeriod, questPeriod, utcDay } from './period';

describe('isTodaysPeriod (a campaign\'s "any daily quest" task)', () => {
  const now = new Date('2026-12-23T12:00:00Z');

  it('counts a daily quest completed today', () => {
    expect(isTodaysPeriod('2026-12-23', now)).toBe(true);
  });

  it("doesn't count one from an earlier day, or none at all", () => {
    expect(isTodaysPeriod('2026-12-22', now)).toBe(false);
    expect(isTodaysPeriod('2026-11-23', now)).toBe(false);
    expect(isTodaysPeriod(null, now)).toBe(false);
  });

  it('follows the UTC day, not the local one', () => {
    // 01:30 in Kyiv on Dec 24 is still Dec 23 in UTC.
    const kyivEarly = new Date('2026-12-24T01:30:00+02:00');
    expect(isTodaysPeriod('2026-12-23', kyivEarly)).toBe(true);
    expect(isTodaysPeriod('2026-12-24', kyivEarly)).toBe(false);
  });

  it('turns over at 00:00 UTC', () => {
    expect(isTodaysPeriod('2026-12-23', new Date('2026-12-23T23:59:59Z'))).toBe(
      true,
    );
    expect(isTodaysPeriod('2026-12-23', new Date('2026-12-24T00:00:00Z'))).toBe(
      false,
    );
  });

  it('matches the period a daily quest is stored with', () => {
    const at = new Date('2026-12-23T18:45:00Z');
    expect(isTodaysPeriod(questPeriod('daily', at), at)).toBe(true);
    // A campaign task's one-time period is never "today".
    expect(isTodaysPeriod(questPeriod('partner', at), at)).toBe(false);
    expect(utcDay(at)).toBe('2026-12-23');
  });
});
