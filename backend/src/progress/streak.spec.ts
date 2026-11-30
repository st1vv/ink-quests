import { checkInsToBonus, currentStreak, streakWith } from './streak';

const now = new Date('2026-09-25T15:00:00Z');

describe('currentStreak', () => {
  it('is 0 without completions', () => {
    expect(currentStreak([], now)).toBe(0);
  });

  it('counts consecutive days ending today', () => {
    expect(currentStreak(['2026-09-25', '2026-09-24', '2026-09-23'], now)).toBe(
      3,
    );
  });

  it('stays alive when the last day is yesterday', () => {
    expect(currentStreak(['2026-09-24', '2026-09-23'], now)).toBe(2);
  });

  it('is broken by a missed day', () => {
    expect(currentStreak(['2026-09-23', '2026-09-22'], now)).toBe(0);
    expect(currentStreak(['2026-09-25', '2026-09-24', '2026-09-22'], now)).toBe(
      2,
    );
  });

  it('crosses month and year boundaries', () => {
    const newYear = new Date('2027-01-01T01:00:00Z');
    expect(
      currentStreak(['2027-01-01', '2026-12-31', '2026-12-30'], newYear),
    ).toBe(3);
  });

  it('uses UTC, not the server time zone', () => {
    // 23:30 UTC on the 25th is already the 26th in Kyiv.
    const lateUtc = new Date('2026-09-25T23:30:00Z');
    expect(currentStreak(['2026-09-25'], lateUtc)).toBe(1);
  });
});

describe('streakWith', () => {
  const at = new Date('2026-09-25T15:00:00Z');

  it('is 1 for a first check-in or after a missed day', () => {
    expect(streakWith([], at)).toBe(1);
    expect(streakWith(['2026-09-23', '2026-09-22'], at)).toBe(1);
  });

  it('adds the consecutive days right before', () => {
    expect(streakWith(['2026-09-24', '2026-09-23'], at)).toBe(3);
    expect(
      streakWith(['2026-09-24', '2026-09-23', '2026-09-21', '2026-09-20'], at),
    ).toBe(3);
  });

  it('ignores days on or after the one being credited', () => {
    // A paid check-in credited for yesterday after today's.
    const yesterday = new Date('2026-09-24T23:59:00Z');
    expect(
      streakWith(['2026-09-25', '2026-09-23', '2026-09-22'], yesterday),
    ).toBe(3);
  });
});

describe('checkInsToBonus', () => {
  it('counts check-ins to the next multiple of 3', () => {
    expect(checkInsToBonus(0)).toBe(3);
    expect(checkInsToBonus(1)).toBe(2);
    expect(checkInsToBonus(2)).toBe(1);
    // Paid just now: the next one is three check-ins away.
    expect(checkInsToBonus(3)).toBe(3);
    expect(checkInsToBonus(7)).toBe(2);
  });
});
