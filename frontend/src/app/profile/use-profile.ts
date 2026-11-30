import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/app/auth/use-auth";
import { apiFetch } from "@/lib/api";

export type ProfileStats = {
  joinedAt: string;
  // Shown instead of the address on the leaderboard; null shows the address.
  displayName: string | null;
  questsCompleted: number;
};

// 3-20 letters, digits, _ or -; the backend has the final say (taken and
// reserved names).
export const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9_-]{3,20}$/;

// An empty name clears it.
export const useSetDisplayName = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<{ displayName: string | null }>("/me/name", {
        method: "PUT",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () =>
      Promise.all(
        ["stats", "leaderboard", "rank", "challenge"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
};

export type Activity = {
  // "bonus" is XP the team gave (or took) by hand; "weekly" a claimed
  // weekly mission.
  type: "check-in" | "quest" | "referral" | "campaign" | "bonus" | "weekly";
  // Quest, campaign or weekly mission title, the invited friend's address for referrals,
  // the reason for a bonus, null for check-ins.
  title: string | null;
  // Negative only for a bonus that took XP away.
  points: number;
  // A check-in's bonus: the streak bonus every 3rd day in a row (the
  // full-week bonus on a Sunday, before).
  bonusPoints: number;
  at: string;
  txHash: string | null;
  // The UTC day a check-in counts for (YYYY-MM-DD); null for the rest.
  // Missing from an API deployed before it was added.
  day?: string | null;
};

export const useProfileStats = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["stats", address],
    queryFn: () => apiFetch<ProfileStats>("/me/stats"),
    enabled: Boolean(address),
  });
};

export const useActivity = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["activity", address],
    queryFn: () => apiFetch<Activity[]>("/me/activity"),
    enabled: Boolean(address),
  });
};

export type Referrals = {
  code: string;
  // Signed up with the user's link.
  invited: number;
  // Also completed an onchain quest, which paid the reward.
  rewarded: number;
  xpEarned: number;
  rewardXp: number;
};

export const useReferrals = () => {
  const { address } = useAuth();
  return useQuery({
    queryKey: ["referrals", address],
    queryFn: () => apiFetch<Referrals>("/me/referrals"),
    enabled: Boolean(address),
  });
};
