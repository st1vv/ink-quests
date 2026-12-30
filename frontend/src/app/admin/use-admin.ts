import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Address } from "viem";
import { useAuth } from "@/app/auth/use-auth";
import type { Activity } from "@/app/profile/use-profile";
import { ApiError, apiFetch } from "@/lib/api";
import { shortAddress } from "@/lib/format";
import { toast } from "@/lib/notify";

export type StatsSummary = {
  users: number;
  usersWithXp: number;
  questsCompleted: number;
  // Daily quests without the social ones (tagged Social), counted apart.
  dailyQuestsCompleted: number;
  socialQuestsCompleted: number;
  // Campaigns with every task done; single tasks don't count.
  partnerQuestsCompleted: number;
  // Claimed weekly missions; not part of questsCompleted. Missing from an
  // API deployed before weekly missions.
  weeklyMissionsClaimed?: number;
  checkIns: number;
  // Quest completions proven by an onchain transaction.
  transactions: number;
  // Wallets with at least one of those.
  transactionUsers: number;
};

// The lists behind the stat cards, one per card (GET /admin/stats/:view).
export type StatsView =
  | "users"
  | "users-with-xp"
  | "quests"
  | "daily-quests"
  | "social-quests"
  | "partner-quests"
  | "weekly-missions"
  | "check-ins"
  | "transactions"
  | "transaction-wallets";

export type StatsUser = {
  id: number;
  address: Address;
  name: string | null;
  xp: number;
  level: number;
  createdAt: string;
  lastLoginAt: string | null;
  // Who invited them.
  referrer: Address | null;
  referrerName: string | null;
  // Users they invited, and how many of those did an onchain quest (which
  // pays the referral reward).
  referrals: number;
  rewardedReferrals: number;
  // The linked X handle, without the @; null when not linked.
  xUsername: string | null;
  // The linked Telegram account; the username is null when it has none.
  telegramUsername: string | null;
  telegramLinked: boolean;
};

export type StatsRankedUser = {
  id: number;
  // Overall place, our own wallets included.
  rank: number;
  address: Address;
  name: string | null;
  xp: number;
  level: number;
  lastXpAt: string;
  // Users they invited, and how many of those paid a referral reward.
  referrals: number;
  rewardedReferrals: number;
  // The linked X handle, without the @; null when not linked.
  xUsername: string | null;
  // The linked Telegram account; the username is null when it has none.
  telegramUsername: string | null;
  telegramLinked: boolean;
};

// A daily or social quest completion, a finished partner quest, or (in the
// transactions list) any completion proven onchain.
export type StatsCompletion = {
  id: string;
  address: Address;
  name: string | null;
  // The linked X handle, without the @; null when not linked.
  xUsername: string | null;
  // The linked Telegram account; the username is null when it has none.
  telegramUsername: string | null;
  telegramLinked: boolean;
  // Quest title; the partner's title for a finished partner quest.
  quest: string;
  // "check-in" only in the transactions list: a paid check-in; "weekly" only
  // in the weekly missions list, whose `partner` holds the mission's name
  // and week.
  kind: "daily" | "social" | "partner" | "check-in" | "weekly";
  // Campaign title for a partner task.
  partner: string | null;
  points: number;
  txHash: string | null;
  completedAt: string;
};

export type StatsCheckIn = {
  id: number;
  address: Address;
  name: string | null;
  // The linked X handle, without the @; null when not linked.
  xUsername: string | null;
  // The linked Telegram account; the username is null when it has none.
  telegramUsername: string | null;
  telegramLinked: boolean;
  // UTC day, YYYY-MM-DD.
  day: string;
  points: number;
  bonusPoints: number;
  createdAt: string;
  // The paid check-in's transaction; null for free ones.
  txHash: string | null;
};

export type StatsTransactionWallet = {
  id: number;
  address: Address;
  name: string | null;
  // The linked X handle, without the @; null when not linked.
  xUsername: string | null;
  // The linked Telegram account; the username is null when it has none.
  telegramUsername: string | null;
  telegramLinked: boolean;
  transactions: number;
  // XP from those transactions.
  xp: number;
  lastTxAt: string;
};

export type StatsPage<T> = {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
};

// One row of a user's activity on the admin user page: the profile's
// activity plus campaign tasks (quests worth 0 XP that name their partner).
export type UserActivity = Activity & { partner: string | null };

// The backend answers 404 to wallets that aren't admins; retrying won't help.
const retryUnlessNotFound = (failureCount: number, error: Error) =>
  !(error instanceof ApiError && error.status === 404) && failureCount < 3;

export const isNotFound = (error: Error | null) =>
  error instanceof ApiError && error.status === 404;

export const useStatsSummary = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["admin", "stats", address],
    queryFn: () => apiFetch<StatsSummary>("/admin/stats"),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
  });
};

// The caller picks T to match the view.
export const useStatsList = <T>(
  view: StatsView,
  page: number,
  filter: string | null,
  // A campaign slug; only the partner-quests list takes it.
  partner: string | null = null,
) => {
  const { address } = useAuth();
  const params = new URLSearchParams({ page: String(page) });
  if (filter) params.set("address", filter);
  if (partner) params.set("partner", partner);

  return useQuery({
    queryKey: ["admin", view, address, page, filter, partner],
    queryFn: () => apiFetch<StatsPage<T>>(`/admin/stats/${view}?${params}`),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
    // Keeps the current page on screen while the next one of the same list
    // loads; another list's rows have other fields, so not across lists.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === view ? previous : undefined,
  });
};

// Only for a wallet that is a user; an unknown one is a 400.
export const useUserActivity = (user: string, page: number) => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["admin", "user-activity", address, user.toLowerCase(), page],
    queryFn: () =>
      apiFetch<StatsPage<UserActivity>>(
        `/admin/users/${user}/activity?page=${page}`,
      ),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
    // Keeps the current page on screen while the next one loads, but not
    // another user's rows.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === user.toLowerCase() ? previous : undefined,
  });
};

// How many days the growth page's daily charts cover.
export type GrowthRange = "30" | "90" | "all";

// One UTC day of the growth charts.
export type GrowthDay = {
  // YYYY-MM-DD
  day: string;
  newUsers: number;
  // Of the new users, those who came by an invite link.
  referred: number;
  // Users who checked in, completed a quest or finished a campaign.
  active: number;
  // Users with an action proven by a transaction.
  onchain: number;
};

export type Growth = {
  // Every day of the range, oldest first, empty days included.
  days: GrowthDay[];
  // All time.
  totals: {
    users: number;
    referred: number;
    xLinked: number;
    withXp: number;
    // Active on 2+ and on 7+ different days.
    returned: number;
    regulars: number;
    onchain: number;
  };
  // Weekly signup cohorts (the Monday, YYYY-MM-DD), oldest first. active[k]
  // is how many of the cohort were active k weeks after the signup week.
  cohorts: { week: string; size: number; active: number[] }[];
};

export const useGrowth = (range: GrowthRange) => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["admin", "growth", address, range],
    queryFn: () => apiFetch<Growth>(`/admin/growth?range=${range}`),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
    // The old range stays on screen while the new one loads.
    placeholderData: (previous) => previous,
  });
};

// XP an admin gave by hand; negative points took XP away.
export type XpGrant = {
  id: number;
  address: Address;
  name: string | null;
  points: number;
  // Shown to the user in their activity.
  reason: string;
  // The admin who gave it; null once their account is gone.
  grantedBy: Address | null;
  createdAt: string;
};

export const useXpGrants = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["admin", "xp-grants", address],
    queryFn: () => apiFetch<XpGrant[]>("/admin/xp-grants"),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
  });
};

export const useGrantXp = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (grant: { address: string; points: number; reason: string }) =>
      apiFetch<{ address: Address; points: number }>("/admin/xp-grants", {
        method: "POST",
        body: JSON.stringify(grant),
      }),
    onSuccess: (result) => {
      toast.success(
        `${result.points > 0 ? "Gave" : "Took"} ${Math.abs(result.points)} XP ${
          result.points > 0 ? "to" : "from"
        } ${shortAddress(result.address)}`,
      );
      // The grant list, and XP in the stats and on the boards.
      return Promise.all(
        ["admin", "leaderboard", "rank"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
};

export type SocialPosts = {
  // The current UTC day, YYYY-MM-DD.
  today: string;
  // Days that have a post, from a week ago to two weeks ahead.
  posts: { day: string; postUrl: string }[];
  // Daily quests that run on their own days ("share your progress"…), with
  // the days their verifier sets, which can't be turned off here. Missing
  // from an API deployed before they could be turned on here.
  quests?: { id: number; slug: string; title: string; fixedDays: string[] }[];
  // Days an admin turned one of them on.
  questDays?: { day: string; questId: number }[];
};

export const useSocialPosts = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["admin", "social-posts", address],
    queryFn: () => apiFetch<SocialPosts>("/admin/social-posts"),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
  });
};

// Turns a quest that runs on its own days on or off for a day.
export const useSetSocialQuestDay = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      day,
      questId,
      on,
    }: {
      day: string;
      questId: number;
      on: boolean;
    }) =>
      apiFetch<{ day: string; questId: number; title: string; on: boolean }>(
        `/admin/social-quests/${day}`,
        { method: "PUT", body: JSON.stringify({ questId, on }) },
      ),
    onSuccess: (result) => {
      toast.success(
        `${result.title} ${result.on ? "on" : "off"} for ${result.day}`,
      );
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["admin", "social-posts"],
        }),
        queryClient.invalidateQueries({ queryKey: ["quests", "daily"] }),
      ]);
    },
  });
};

// Sets a day's post; an empty postUrl removes it. Failures toast like every
// other request.
export const useSetSocialPost = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ day, postUrl }: { day: string; postUrl: string }) =>
      apiFetch<{ day: string; postUrl: string | null }>(
        `/admin/social-posts/${day}`,
        { method: "PUT", body: JSON.stringify({ postUrl }) },
      ),
    onSuccess: (result) => {
      toast.success(
        result.postUrl
          ? `Post set for ${result.day}`
          : `Post removed for ${result.day}`,
      );
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["admin", "social-posts"],
        }),
        // Today's post is the "like & repost" quest's link.
        queryClient.invalidateQueries({ queryKey: ["quests", "daily"] }),
      ]);
    },
  });
};

// The whitelist admin page: the form's state, everyone on the list and all
// GTD codes, newest first.
export type WhitelistOverview = {
  // The X post to like, repost and comment on.
  postUrl: string | null;
  isOpen: boolean;
  entries: {
    id: number;
    // The user's own wallet, and the one they'll mint with.
    wallet: Address;
    mintAddress: Address;
    name: string | null;
    xUsername: string | null;
    // Total XP right now.
    xp: number;
    commentUrl: string;
    // The code that gave them GTD.
    gtdCode: string | null;
    createdAt: string;
  }[];
  codes: {
    id: number;
    code: string;
    note: string;
    usedAt: string | null;
    usedBy: Address | null;
    createdAt: string;
  }[];
};

export const useWhitelistOverview = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["admin", "whitelist", address],
    queryFn: () => apiFetch<WhitelistOverview>("/admin/whitelist"),
    enabled: Boolean(address),
    retry: retryUnlessNotFound,
  });
};

export const useSetWhitelistForm = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (form: { postUrl: string; isOpen: boolean }) =>
      apiFetch<{ postUrl: string | null; isOpen: boolean }>(
        "/admin/whitelist",
        { method: "PUT", body: JSON.stringify(form) },
      ),
    onSuccess: ({ isOpen }) => {
      toast.success(isOpen ? "Saved, the form is open" : "Saved");
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "whitelist"] }),
        queryClient.invalidateQueries({ queryKey: ["whitelist"] }),
      ]);
    },
  });
};

export const useCreateGtdCodes = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { count: number; note: string }) =>
      apiFetch<{ codes: string[] }>("/admin/whitelist/codes", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: ({ codes }) => {
      toast.success(`Made ${codes.length} GTD codes`);
      return queryClient.invalidateQueries({
        queryKey: ["admin", "whitelist"],
      });
    },
  });
};
