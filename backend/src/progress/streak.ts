import { utcDay } from '../quests/period';

const DAY_MS = 24 * 60 * 60 * 1000;

// Consecutive UTC days, up to today, with a check-in.
// A streak whose last day is yesterday is still alive until today ends.
// `days` are distinct YYYY-MM-DD strings, newest first.
export const currentStreak = (days: string[], now: Date) => {
  const today = utcDay(now);
  const yesterday = utcDay(new Date(now.getTime() - DAY_MS));
  if (days[0] !== today && days[0] !== yesterday) return 0;

  let streak = 1;
  for (let i = 1; i < days.length; i++) {
    const expected = utcDay(new Date(Date.parse(days[i - 1]) - DAY_MS));
    if (days[i] !== expected) break;
    streak++;
  }
  return streak;
};

// A check-in bonus every this many days in a row: on the 3rd, 6th, 9th…
export const STREAK_BONUS_EVERY = 3;

// The streak a check-in for the UTC day of `at` makes: that day plus the
// consecutive days right before it. `days` are the user's check-in days,
// newest first; any on or after that day are ignored (a paid check-in can
// be credited for yesterday).
export const streakWith = (days: string[], at: Date) => {
  const day = utcDay(at);
  let expected = utcDay(new Date(Date.parse(day) - DAY_MS));
  let streak = 1;
  for (const d of days) {
    if (d >= day) continue;
    if (d !== expected) break;
    streak++;
    expected = utcDay(new Date(Date.parse(d) - DAY_MS));
  }
  return streak;
};

// Check-ins until the next streak bonus, today's included when it's still
// to do: 1 means the next check-in pays it.
export const checkInsToBonus = (streak: number) =>
  STREAK_BONUS_EVERY - (streak % STREAK_BONUS_EVERY);
