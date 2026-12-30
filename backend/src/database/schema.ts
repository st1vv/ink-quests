import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const questKind = pgEnum('quest_kind', ['daily', 'partner']);

export const users = pgTable(
  'users',
  {
    id: serial().primaryKey(),
    // Always stored lowercased so lookups don't depend on checksum casing.
    address: varchar({ length: 42 }).notNull().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp({ withTimezone: true }),
    // The user's own invite code; created the first time they ask for it.
    referralCode: varchar({ length: 16 }).unique(),
    // Who invited this user. Set only when the account is created.
    referredById: integer().references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    // The linked X account. One X account per wallet (unique), so social
    // quests can't be farmed across wallets.
    xUserId: varchar({ length: 32 }).unique(),
    xUsername: varchar({ length: 32 }),
    xLinkedAt: timestamp({ withTimezone: true }),
    // The linked Telegram account, for the "join our group" quest. One per
    // wallet (unique), like X.
    telegramUserId: varchar({ length: 32 }).unique(),
    // Null when the Telegram account has no public username.
    telegramUsername: varchar({ length: 32 }),
    telegramLinkedAt: timestamp({ withTimezone: true }),
    // Shown instead of the address on the leaderboard; null shows the address.
    displayName: varchar({ length: 20 }),
  },
  // Names are unique ignoring case, so "Bob" and "bob" can't both exist.
  (t) => [
    uniqueIndex('users_display_name_lower_index').on(
      sql`lower(${t.displayName})`,
    ),
  ],
);

// In-flight X OAuth logins: the PKCE verifier waits here between the
// redirect to X and the callback. Single use, short-lived.
export const xOauthStates = pgTable('x_oauth_states', {
  state: varchar({ length: 64 }).primaryKey(),
  userId: integer()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  codeVerifier: varchar({ length: 128 }).notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

// In-flight Telegram links: the token rides in the bot's /start deep link
// and names the wallet to link when the bot receives it. Single use,
// short-lived.
export const telegramLinkTokens = pgTable('telegram_link_tokens', {
  token: varchar({ length: 64 }).primaryKey(),
  userId: integer()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

// XP paid to a referrer, once per invited user, when that user completes
// their first onchain quest.
export const referralRewards = pgTable('referral_rewards', {
  id: serial().primaryKey(),
  referrerId: integer()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  referredId: integer()
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  // Copied at reward time so changing the reward doesn't rewrite history.
  points: integer().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// XP given (or, when negative, taken) by an admin by hand, e.g. for a
// contest win or to fix a mistake. Shows in the user's activity with its
// reason. Not counted on challenge boards.
export const xpGrants = pgTable(
  'xp_grants',
  {
    id: serial().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    points: integer().notNull(),
    // Shown to the user in their activity.
    reason: text().notNull(),
    // The admin who gave it.
    grantedById: integer().references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)],
);

// Single-use SIWE nonces; a row is deleted when a signed message consumes it.
export const authNonces = pgTable('auth_nonces', {
  // viem's generateSiweNonce() returns 96 chars.
  nonce: varchar({ length: 96 }).primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    // sha256 of the token in the session cookie, so a DB leak can't be
    // replayed as a login.
    id: varchar({ length: 64 }).primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.userId)],
);

// One per user per UTC day. Worth XP on its own and the only thing that
// keeps the daily streak going.
export const checkIns = pgTable(
  'check_ins',
  {
    id: serial().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date({ mode: 'string' }).notNull(),
    // Copied at check-in time so changing the reward doesn't rewrite history.
    points: integer().notNull(),
    // Extra XP: the streak bonus on every 3rd day in a row (before, the
    // bonus for the Sunday check-in that completed a Monday-Sunday week).
    bonusPoints: integer().notNull().default(0),
    // The paid check-in's transaction on the CheckIn contract; null for
    // free check-ins and paid ones credited without it (e.g. after the tab
    // closed). Unique, so one payment can't be credited twice.
    txHash: varchar({ length: 66 }).unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.userId, t.day)],
);

export const partners = pgTable('partners', {
  id: serial().primaryKey(),
  slug: varchar({ length: 64 }).notNull().unique(),
  title: text().notNull(),
  description: text().notNull(),
  imageUrl: text().notNull(),
  websiteUrl: text(),
  // XP for finishing every task of the campaign; the tasks themselves are
  // worth nothing on their own.
  rewardXp: integer().notNull().default(0),
  // What the partner is about (e.g. NFT, Perp DEX), shown as badges on its
  // card. Set in seed.ts.
  tags: text().array().notNull().default([]),
  isActive: boolean().notNull().default(true),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// A user's reward for finishing all of a campaign's tasks, once per campaign.
export const campaignRewards = pgTable(
  'campaign_rewards',
  {
    id: serial().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    partnerId: integer()
      .notNull()
      .references(() => partners.id),
    // Copied at claim time so changing the reward doesn't rewrite history.
    points: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.userId, t.partnerId)],
);

export const quests = pgTable(
  'quests',
  {
    id: serial().primaryKey(),
    slug: varchar({ length: 64 }).notNull().unique(),
    kind: questKind().notNull(),
    // Only partner quests belong to a partner.
    partnerId: integer().references(() => partners.id),
    title: text().notNull(),
    description: text().notNull(),
    actionUrl: text().notNull(),
    points: integer().notNull(),
    // Key of the server-side verifier that checks the quest onchain;
    // null means the quest can't be claimed yet.
    verifier: varchar({ length: 64 }),
    // Minimum USD value for verifiers that check an amount (swap, supply,
    // bridge); null keeps the verifier's own minimum.
    minUsd: integer(),
    // Variants of one quest (e.g. the $1/$5/$10 swap) share a group, so the
    // daily rotation never shows two of them on the same day. Null means
    // the quest is its own group.
    groupKey: varchar({ length: 64 }),
    // What the quest is about (e.g. DEX, NFT), shown as badges on daily
    // quests. Set in seed.ts.
    tags: text().array().notNull().default([]),
    sortOrder: integer().notNull().default(0),
    // A campaign task the campaign's reward doesn't wait for, e.g. joining
    // the partner with our referral. Set in seed.ts.
    optional: boolean().notNull().default(false),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.kind, t.isActive)],
);

// The daily quests shown on each UTC day, picked from the active daily
// catalog when the day is first requested and kept, so the day's set stays
// the same even if the catalog changes.
export const dailyQuestSchedule = pgTable(
  'daily_quest_schedule',
  {
    day: date({ mode: 'string' }).notNull(),
    position: integer().notNull(),
    questId: integer()
      .notNull()
      .references(() => quests.id),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.position] }),
    uniqueIndex().on(t.day, t.questId),
  ],
);

// The X post of the day for the daily "like & repost" quest, set by an
// admin on the statistics page. No post, no quest that day.
export const socialPosts = pgTable('social_posts', {
  day: date({ mode: 'string' }).primaryKey(),
  postUrl: text().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// Days an admin turned on a daily quest that runs on its own days ("share
// your progress", the daily Telegram join), on the Social admin page. On
// top of the days its verifier lists.
export const socialQuestDays = pgTable(
  'social_quest_days',
  {
    day: date({ mode: 'string' }).notNull(),
    questId: integer()
      .notNull()
      .references(() => quests.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.day, t.questId] })],
);

// One place's prize on the challenge page.
export type ChallengePrizeItem = {
  place: number;
  name: string;
  // Under frontend/public, e.g. /challenges/inkverse-873.webp.
  imageUrl: string;
  // Where to see it, e.g. its OpenSea page.
  url: string;
};

// Challenges with their own leaderboard (see challenge.service.ts),
// set in seed.ts. Prizes are handed out by hand from the final standings.
export const challenges = pgTable('challenges', {
  id: serial().primaryKey(),
  slug: varchar({ length: 64 }).notNull().unique(),
  title: text().notNull(),
  startsAt: timestamp({ withTimezone: true }).notNull(),
  // Exclusive: activity at endsAt or later doesn't count.
  endsAt: timestamp({ withTimezone: true }).notNull(),
  // The top `places` win `prize`.
  places: integer().notNull(),
  prize: text().notNull(),
  // Where the prize picture links to (e.g. its OpenSea collection) when
  // every place wins the same prize; null leaves the picture unlinked.
  prizeUrl: text(),
  // The announcement on X, if any.
  postUrl: text(),
  // The prize for each place, shown as cards (e.g. a specific NFT); null
  // shows `prize` for every place.
  prizeItems: jsonb().$type<ChallengePrizeItem[]>(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const questCompletions = pgTable(
  'quest_completions',
  {
    id: serial().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id),
    questId: integer()
      .notNull()
      .references(() => quests.id),
    // UTC day for daily quests; a fixed date for one-time quests so the
    // unique index below also blocks repeat claims of those.
    period: date({ mode: 'string' }).notNull(),
    // Points are copied at claim time so later quest edits don't rewrite history.
    points: integer().notNull(),
    txHash: varchar({ length: 66 }),
    // The link the user gave as proof, e.g. their X post for "share your
    // progress"; one post counts once per quest.
    proofUrl: text(),
    completedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex().on(t.userId, t.questId, t.period),
    uniqueIndex().on(t.questId, t.proofUrl),
  ],
);

// The missions of one UTC week (Monday to Sunday), picked from the pool in
// weekly/missions.ts the first time the week is asked for, then fixed for
// it: title, target and XP are copied so pool changes don't rewrite it.
export const weeklyMissions = pgTable(
  'weekly_missions',
  {
    id: serial().primaryKey(),
    // The week's Monday.
    week: date({ mode: 'string' }).notNull(),
    // The pool entry, which says how progress is counted.
    slug: varchar({ length: 32 }).notNull(),
    title: text().notNull(),
    description: text().notNull(),
    target: integer().notNull(),
    points: integer().notNull(),
    // Display order within the week.
    sortOrder: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.week, t.slug)],
);

// A user's XP for a completed weekly mission, once per mission.
export const weeklyMissionClaims = pgTable(
  'weekly_mission_claims',
  {
    id: serial().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    missionId: integer()
      .notNull()
      .references(() => weeklyMissions.id),
    // Copied at claim time, like every other reward.
    points: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.userId, t.missionId)],
);

// The whitelist form for the InkQuests NFT mint, set on its admin page: a
// single row (id 1).
export const whitelistSettings = pgTable('whitelist_settings', {
  id: integer().primaryKey(),
  // The X post to like, repost and comment on.
  postUrl: text(),
  isOpen: boolean().notNull().default(false),
  // When it was last opened; null shows "coming soon" instead of "closed".
  openedAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// Who is on the whitelist, once per user.
export const whitelistEntries = pgTable('whitelist_entries', {
  id: serial().primaryKey(),
  userId: integer()
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  // The wallet to mint with, lowercased; may differ from the user's own.
  mintAddress: varchar({ length: 42 }).notNull(),
  // The user's comment on the post; one comment counts once.
  commentUrl: text().notNull().unique(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// One-time codes for a guaranteed free mint (GTD), made on the admin page.
export const gtdCodes = pgTable('gtd_codes', {
  id: serial().primaryKey(),
  code: varchar({ length: 16 }).notNull().unique(),
  // Who it's for, e.g. "Challenge #5"; only admins see it.
  note: text().notNull().default(''),
  usedAt: timestamp({ withTimezone: true }),
  // The entry it was used on; an entry takes one code.
  entryId: integer()
    .unique()
    .references(() => whitelistEntries.id, { onDelete: 'set null' }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
