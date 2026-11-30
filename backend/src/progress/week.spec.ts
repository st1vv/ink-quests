import { utcWeekDays } from './week';

const WEEK = [
  '2026-09-28',
  '2026-09-29',
  '2026-09-30',
  '2026-10-01',
  '2026-10-02',
  '2026-10-03',
  '2026-10-04',
];

describe('utcWeekDays', () => {
  it('runs Monday to Sunday for any day of the week', () => {
    for (const day of WEEK) {
      expect(utcWeekDays(new Date(`${day}T12:00:00Z`))).toEqual(WEEK);
    }
  });

  it('uses UTC: Sunday 23:30 UTC is still the same week', () => {
    expect(utcWeekDays(new Date('2026-10-04T23:30:00Z'))).toEqual(WEEK);
    expect(utcWeekDays(new Date('2026-10-05T00:00:00Z'))[0]).toBe('2026-10-05');
  });

  it('crosses a year boundary', () => {
    expect(utcWeekDays(new Date('2027-01-01T10:00:00Z'))).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});
