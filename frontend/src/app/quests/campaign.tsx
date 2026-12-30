import { Link, useParams } from "react-router";
import { Surface } from "@/shared/ui/surface";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { buttonStyles } from "@/shared/ui/button-styles";
import { ExternalLinkIcon } from "@/shared/ui/icons";
import { CardSkeleton } from "@/shared/ui/skeleton";
import { formatNumber } from "@/lib/format";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/app/auth/use-auth";
import { useRequireAuth } from "@/app/auth/use-require-auth";
import {
  useCampaign,
  type Campaign as CampaignData,
  type CampaignTask,
} from "@/app/quests/catalog";
import {
  useClaimCampaign,
  useClaimedCampaigns,
  useClaimQuest,
  useCompletions,
} from "@/app/quests/claims";
import { CampaignCover } from "@/app/quests/campaign-cover";
import { QuestRow } from "@/app/quests/quest-row";
import { NotFound } from "@/app/not-found/not-found";
import { useQuestStatuses } from "@/app/quests/quest-status";
import { connectX, useXAccount } from "@/app/x/use-x";
import {
  useConnectTelegram,
  useTelegramAccount,
} from "@/app/telegram/use-telegram";

const secondaryLink =
  "inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10 md:w-auto";

// Tasks checked when claimed (holding an NFT or tokens, tokens staked, a daily
// quest done)
// can be claimed right away; the rest go "open, wait, claim".
const checkedOnClaim = (task: CampaignTask) =>
  task.type === "nft-holder" ||
  task.type === "token-holder" ||
  task.type === "token-stake" ||
  task.type === "daily-quest";

export const Campaign = () => {
  const { slug } = useParams();
  const campaign = useCampaign(slug);

  if (campaign.isPending) {
    return <CardSkeleton className="h-96" />;
  }

  if (campaign.error instanceof ApiError && campaign.error.status === 404) {
    return (
      <NotFound
        title="Quest not found"
        description="This quest doesn't exist or is no longer running. Plenty of others are waiting for you."
        primary={{ to: "/quests", label: "All quests" }}
        secondary={{ to: "/", label: "Go home" }}
      />
    );
  }

  if (campaign.isError) {
    return (
      <Surface className="text-center md:p-12">
        <h1 className="text-2xl font-semibold text-white">
          Couldn't load this quest
        </h1>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => campaign.refetch()}
            className={buttonStyles()}
          >
            Try again
          </button>
          <Link to="/quests" className={buttonStyles({ variant: "ghost" })}>
            All quests
          </Link>
        </div>
      </Surface>
    );
  }

  return <CampaignView campaign={campaign.data} />;
};

const CampaignView = ({ campaign }: { campaign: CampaignData }) => {
  const completions = useCompletions();
  const { address } = useAuth();
  const { data: x } = useXAccount();
  const { data: telegram } = useTelegramAccount();
  const connectTelegram = useConnectTelegram();
  const requireAuth = useRequireAuth();
  const { items, start } = useQuestStatuses(
    campaign.quests,
    completions.data,
    (quest) => checkedOnClaim(quest as CampaignTask),
  );

  const claimedCampaigns = useClaimedCampaigns();
  const claimReward = useClaimCampaign();

  // The reward waits only for the required tasks; optional ones show but
  // don't count.
  const required = items.filter((t) => !t.optional);
  const done = required.filter((t) => t.status === "completed").length;
  const total = required.length;
  const allVerified = total > 0 && done === total;
  const hasOptional = required.length < items.length;
  const rewardClaimed = claimedCampaigns.data?.has(campaign.slug) ?? false;

  // With X linking set up, X tasks ask a signed-in user to link X first.
  // Without it, follows are verified on trust, no X account needed.
  const xBlocker =
    address && x?.available && !x.username
      ? { label: "Connect X", onClick: connectX }
      : undefined;
  // The Telegram task is checked with the bot, which needs to know who the
  // user is on Telegram.
  const telegramBlocker =
    address && telegram?.available && !telegram.linked
      ? {
          label: connectTelegram.pending ? "Opening…" : "Connect Telegram",
          onClick: () => void connectTelegram.connect(),
          disabled: connectTelegram.pending,
        }
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/quests"
        className="w-fit text-sm text-white/50 transition hover:text-white"
      >
        ← All quests
      </Link>

      <Surface className="p-0 md:p-0">
        <div className="aspect-[3/1] w-full overflow-hidden border-b border-white/10">
          <CampaignCover src={campaign.imageUrl} title={campaign.title} />
        </div>
        <div className="flex flex-col gap-6 p-5 md:flex-row md:items-end md:justify-between md:p-8">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">
              {campaign.title}
            </h1>
            <p className="mt-3 text-sm leading-6 text-white/65 md:text-base">
              {campaign.description}
            </p>
            {campaign.websiteUrl && (
              <a
                href={campaign.websiteUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-sm text-ink-light transition hover:text-white"
              >
                {new URL(campaign.websiteUrl).host}
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div className="rounded-3xl border border-white/10 bg-black/20 p-4 md:min-w-56">
            <p className="text-sm text-white/50">Reward</p>
            <p className="mt-1 text-lg font-semibold text-white tabular-nums">
              +{formatNumber(campaign.rewardXp)} XP
            </p>
            <p className="mt-1 text-xs text-white/40 tabular-nums">
              {rewardClaimed ? "Claimed" : `${done}/${total} tasks verified`}
            </p>
          </div>
        </div>
      </Surface>

      <Surface>
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-white md:text-2xl">
              Tasks
            </h2>
            <span className="text-sm text-white/40 tabular-nums">
              {done}/{total}
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {items.map((task, i) => (
              <CampaignTaskRow
                key={task.id}
                task={task as typeof task & CampaignTask}
                step={i + 1}
                onStart={requireAuth(start)}
                xBlocker={xBlocker}
                telegramBlocker={telegramBlocker}
              />
            ))}
          </div>

          {/* The XP is paid once, for all tasks together. */}
          <div className="flex flex-col gap-3 rounded-3xl border border-ink/30 bg-ink/10 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-semibold text-white">
                {rewardClaimed
                  ? `You earned ${formatNumber(campaign.rewardXp)} XP`
                  : `Verify all ${hasOptional ? "required " : ""}tasks to earn ${formatNumber(campaign.rewardXp)} XP`}
              </p>
              <p className="mt-1 text-sm text-white/55">
                {rewardClaimed
                  ? "This quest is complete."
                  : allVerified
                    ? `All ${hasOptional ? "required " : ""}tasks are verified. Claim your reward.`
                    : `${total - done} of ${total} ${hasOptional ? "required " : ""}tasks left.`}
              </p>
            </div>
            {rewardClaimed ? (
              <Badge className="px-3 py-1.5">Claimed</Badge>
            ) : (
              <Button
                variant={allVerified ? "secondary" : "primary"}
                disabled={!allVerified || claimReward.isPending}
                onClick={requireAuth(() =>
                  claimReward.mutate({
                    slug: campaign.slug,
                    title: campaign.title,
                  }),
                )}
                className="w-full md:w-auto"
              >
                {claimReward.isPending
                  ? "Claiming…"
                  : `Claim ${formatNumber(campaign.rewardXp)} XP`}
              </Button>
            )}
          </div>
        </div>
      </Surface>
    </div>
  );
};

type CampaignTaskRowProps = {
  task: Parameters<typeof QuestRow>[0]["quest"] & CampaignTask;
  step: number;
  onStart: (questId: number, actionUrl: string) => void;
  xBlocker?: Blocker;
  telegramBlocker?: Blocker;
};

type Blocker = { label: string; onClick: () => void; disabled?: boolean };

const CampaignTaskRow = ({
  task,
  step,
  onStart,
  xBlocker,
  telegramBlocker,
}: CampaignTaskRowProps) => {
  switch (task.type) {
    case "telegram-join":
      return (
        <QuestRow
          quest={task}
          claimLabel="Verify"
          doneLabel="Verified"
          marker={step}
          actionLabel="Join ↗"
          onStart={onStart}
          blocker={telegramBlocker}
        />
      );
    case "x-follow":
      return (
        <QuestRow
          quest={task}
          claimLabel="Verify"
          doneLabel="Verified"
          marker={step}
          actionLabel="Follow ↗"
          onStart={onStart}
          blocker={xBlocker}
        />
      );
    case "nft-holder":
      return (
        <QuestRow
          quest={task}
          claimLabel="Verify"
          doneLabel="Verified"
          marker={step}
          onStart={onStart}
          secondary={
            <a
              href={task.actionUrl}
              target="_blank"
              rel="noreferrer"
              className={secondaryLink}
            >
              {/* Some are mints, checked by holding what was minted. */}
              {task.title.startsWith("Mint ") ? "Mint ↗" : "View collection ↗"}
            </a>
          }
        />
      );
    case "token-holder":
    case "token-stake":
      return (
        <QuestRow
          quest={task}
          claimLabel="Verify"
          doneLabel="Verified"
          marker={step}
          onStart={onStart}
          secondary={
            <a
              href={task.actionUrl}
              target="_blank"
              rel="noreferrer"
              className={secondaryLink}
            >
              {task.type === "token-stake" ? "Stake ↗" : "Buy tokens ↗"}
            </a>
          }
        />
      );
    case "visit":
      return <VisitTaskRow task={task} step={step} onStart={onStart} />;
    case "daily-quest":
      return (
        <QuestRow
          quest={task}
          claimLabel="Verify"
          doneLabel="Verified"
          marker={step}
          onStart={onStart}
          secondary={
            <Link to="/" className={secondaryLink}>
              Daily quests
            </Link>
          }
        />
      );
    default:
      return (
        <QuestRow
          quest={task}
          claimLabel="Verify"
          doneLabel="Verified"
          marker={step}
          onStart={onStart}
        />
      );
  }
};

// Opening the page is the whole task: one click opens it and verifies the
// task right away, with no wait and no Verify step. If the claim fails,
// the usual Verify button shows up after the wait.
const VisitTaskRow = ({
  task,
  step,
  onStart,
}: Omit<CampaignTaskRowProps, "xBlocker" | "telegramBlocker">) => {
  const requireAuth = useRequireAuth();
  const claim = useClaimQuest();

  return (
    <QuestRow
      quest={task}
      claimLabel="Verify"
      doneLabel="Verified"
      marker={step}
      actionLabel="Explore ↗"
      onStart={requireAuth((questId: number, actionUrl: string) => {
        onStart(questId, actionUrl);
        claim.mutate({ questId, title: task.title });
      })}
    />
  );
};
