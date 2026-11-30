import type { Address } from "viem";
import { ink } from "viem/chains";
import { useReadContract } from "wagmi";
import { Button } from "@/shared/ui/button";
import { Surface } from "@/shared/ui/surface";
import { ValueSkeleton } from "@/shared/ui/skeleton";
import { FlameIcon } from "@/shared/ui/icons";
import { formatNumber } from "@/lib/format";
import { useAuth } from "@/app/auth/use-auth";
import { useRequireAuth } from "@/app/auth/use-require-auth";
import {
  useCheckIn,
  useProgress,
  type Progress,
} from "@/app/home/use-progress";
import { checkInAbi } from "@/lib/check-in-contract";
import { ShareProgress } from "@/app/home/share-progress";

const PLACEHOLDER = "—";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NO_CHECK_INS = WEEKDAYS.map(() => false);

// The line under the week: how far the next streak bonus is, or that
// today's check-in just paid it.
const streakBonusHint = (progress: Progress | undefined) => {
  if (!progress) return "Check in every day to build your streak";
  const xp = progress.streakBonusXp ?? 10;
  const every = progress.streakBonusEvery ?? 3;
  const toGo = progress.checkInsToBonus;
  if (toGo === undefined) {
    return `+${xp} XP bonus every ${every} days`;
  }
  if (progress.checkedInToday && progress.streak % every === 0) {
    return `${progress.streak}-day streak! +${xp} XP bonus earned today`;
  }
  if (toGo === 1) {
    return `Check in ${progress.checkedInToday ? "tomorrow" : "today"} for a +${xp} XP streak bonus`;
  }
  return `+${xp} XP bonus every ${every} days`;
};

// Blocks here are compact on purpose: the daily quests card stretches to
// this card's height, so every extra pixel here is empty space there.
export const HomeProgress = () => {
  const { status: authStatus } = useAuth();
  const requireAuth = useRequireAuth();
  // Signed-out visitors see placeholders, the first load skeletons.
  const { data: progress, isPending } = useProgress();
  const loading =
    authStatus === "loading" || (authStatus === "authenticated" && isPending);
  const checkIn = useCheckIn();

  // How far into the current level, not from zero, so the bar restarts
  // after each level-up.
  const levelProgress = progress
    ? ((progress.totalXp - progress.levelXp) /
        (progress.nextLevelXp - progress.levelXp)) *
      100
    : 0;

  return (
    <Surface className="h-full">
      <div className="flex h-full flex-col gap-3">
        <div className="flex min-h-9 items-center">
          <h2 className="text-xl font-semibold tracking-tight text-white md:text-2xl">
            Your progress
          </h2>
          {progress && <ShareProgress progress={progress} />}
        </div>

        <div className="rounded-3xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm text-white/50">Daily streak</p>
            <p className="font-semibold text-white tabular-nums">
              {loading ? (
                <ValueSkeleton />
              ) : progress ? (
                `${progress.streak} ${progress.streak === 1 ? "day" : "days"}`
              ) : (
                PLACEHOLDER
              )}
            </p>
          </div>
          <WeekFlames week={progress?.week ?? NO_CHECK_INS} />
          <p className="mt-2 text-xs text-white/40">
            {loading ? (
              <ValueSkeleton className="w-48" />
            ) : (
              streakBonusHint(progress)
            )}
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm text-white/50">Total XP</p>
            <p className="font-semibold text-white tabular-nums">
              {loading ? (
                <ValueSkeleton className="w-24" />
              ) : progress ? (
                <>
                  {formatNumber(progress.totalXp)} XP{" "}
                  <span className="font-medium text-white/50">
                    (Lvl {progress.level})
                  </span>
                </>
              ) : (
                PLACEHOLDER
              )}
            </p>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-linear-to-r from-ink to-ink-light"
              style={{ width: `${levelProgress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-white/40">
            {loading ? (
              <ValueSkeleton className="w-32" />
            ) : progress ? (
              `${formatNumber(progress.nextLevelXp - progress.totalXp)} XP to level ${progress.level + 1}`
            ) : (
              "Sign in to track your XP and streak"
            )}
          </p>
        </div>

        <div className="mt-auto flex flex-col gap-2">
          {progress?.checkedInToday ? (
            <Button variant="ghost" disabled className="w-full">
              Checked in today
            </Button>
          ) : (
            <>
              <Button
                onClick={requireAuth(() =>
                  checkIn.mutate(progress?.checkInContract ?? null),
                )}
                disabled={
                  authStatus === "loading" ||
                  (authStatus === "authenticated" && !progress) ||
                  checkIn.isPending
                }
                className="w-full"
              >
                {checkIn.stage === "wallet"
                  ? "Confirm in your wallet…"
                  : checkIn.stage === "confirming"
                    ? "Confirming…"
                    : checkIn.isPending
                      ? "Checking in…"
                      : progress
                        ? `Daily Check-in (+${progress.checkInXp} XP)`
                        : "Daily Check-in"}
              </Button>
              {progress?.checkInContract && (
                <CheckInPrice contract={progress.checkInContract} />
              )}
            </>
          )}
        </div>
      </div>
    </Surface>
  );
};

// Monday to Sunday of the current UTC week; lit where the user checked in.
const WeekFlames = ({ week }: { week: boolean[] }) => {
  const today = (new Date().getUTCDay() + 6) % 7;

  return (
    <ol className="mt-2.5 grid grid-cols-7 gap-1">
      {week.map((checkedIn, i) => (
        <li
          key={WEEKDAYS[i]}
          aria-label={`${WEEKDAYS[i]}: ${checkedIn ? "checked in" : "not checked in"}`}
          className="flex flex-col items-center gap-0.5"
        >
          <span
            aria-hidden
            className={`flex h-7 w-7 items-center justify-center rounded-full text-sm transition ${
              checkedIn ? "bg-ink/20" : "bg-white/5"
            } ${i === today ? "ring-1 ring-ink-light/60" : ""}`}
          >
            <FlameIcon muted={!checkedIn} />
          </span>
          <span
            className={`text-[10px] font-medium uppercase tracking-wide ${
              i === today ? "text-white" : "text-white/40"
            }`}
          >
            {WEEKDAYS[i].slice(0, 2)}
          </span>
        </li>
      ))}
    </ol>
  );
};

// "Costs $0.05 in ETH on Ink", from the contract's own USD price.
const CheckInPrice = ({ contract }: { contract: Address }) => {
  const { data: feeUsd } = useReadContract({
    address: contract,
    abi: checkInAbi,
    functionName: "feeUsd",
    chainId: ink.id,
  });
  if (feeUsd === undefined) return null;
  const usd = Number(feeUsd) / 1e8;

  return (
    <p className="text-center text-xs text-white/40">
      Costs ${usd.toFixed(usd < 1 ? 2 : 0)} in ETH on Ink, plus gas
    </p>
  );
};
