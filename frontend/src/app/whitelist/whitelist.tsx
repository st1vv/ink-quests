import { useState, type PointerEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "@/app/auth/use-auth";
import {
  useWhitelistEntry,
  useWhitelistForm,
} from "@/app/whitelist/use-whitelist";
import { WhitelistEntryCard } from "@/app/whitelist/whitelist-entry";
import { WhitelistForm } from "@/app/whitelist/whitelist-form";
import { useXLinkResult } from "@/app/x/use-x";
import { Skeleton } from "@/shared/ui/skeleton";
import { Surface } from "@/shared/ui/surface";
import { buttonStyles } from "@/shared/ui/button-styles";
import {
  GiftIcon,
  TelegramIcon,
  TrophyIcon,
  XLogoIcon,
} from "@/shared/ui/icons";
// #507 from the collection, pixel art.
import previewUrl from "./507.png";

// How far the NFT leans toward the pointer, in degrees.
const MAX_TILT = 14;

// The ways to get GTD (a guaranteed free mint). The challenge one is set by
// hand: update it when another challenge gives GTD.
const GTD_WAYS = [
  {
    icon: TrophyIcon,
    title: "Top 100 all time",
    description: "By total XP on the all-time leaderboard.",
    to: "/leaderboard",
    action: "View leaderboard",
  },
  {
    icon: GiftIcon,
    title: "Top 10 in Challenge #5",
    description: "Dec 28 – Jan 3 (UTC). Winners also get 1 AuraNode NFT.",
    to: "/leaderboard?board=challenge",
    action: "View challenge",
  },
];

// The InkQuests NFT collection mint: the WL form once it's open (see its
// admin page), else where to hear when it opens; the ways to get GTD are
// in their own block under it.
export const Whitelist = () => {
  useXLinkResult();
  const { address } = useAuth();
  const form = useWhitelistForm();
  const status = form.data?.status;
  const entry = useWhitelistEntry(status !== undefined && status !== "soon");
  const joined = entry.data?.entry;

  const checking = Boolean(address) && status !== "soon" && entry.isPending;
  const postUrl =
    !checking && !entry.isError && !joined ? form.data?.postUrl : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Clip, not hidden, so the NFT can stick while the form scrolls. */}
      <Surface className="flex flex-col gap-5 overflow-clip!">
        {status && (
          <Intro {...INTROS[joined && status === "open" ? "joined" : status]} />
        )}
        <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr] lg:gap-8">
          <TiltingNft />
          <div className="flex min-w-0 flex-col gap-4 lg:self-stretch">
            {form.isError ? (
              <LoadError onRetry={() => form.refetch()} />
            ) : form.isPending || checking ? (
              <FormSkeleton />
            ) : entry.isError ? (
              <LoadError onRetry={() => entry.refetch()} />
            ) : joined ? (
              <WhitelistEntryCard entry={joined} links={<FollowLinks />} />
            ) : postUrl ? (
              <WhitelistForm key={address} postUrl={postUrl} />
            ) : (
              <FollowLinks />
            )}
          </div>
        </div>
      </Surface>
      <GtdWays />
    </div>
  );
};

const FormSkeleton = () => (
  <Skeleton className="h-40 w-full rounded-3xl bg-white/[0.03]" />
);

const INTROS = {
  soon: {
    title: "InkQuests WL form is coming",
    text: "The form to get on the whitelist for the InkQuests NFT collection mint opens soon. Follow us on X and join our Telegram to hear the moment it does.",
  },
  open: {
    title: "Apply for the InkQuests whitelist",
    text: "Complete the steps and leave your mark. Only the chosen ones will get in: FCFS for the best, GTD for the very best.",
  },
  joined: {
    title: "You've left your mark",
    text: "Now the ink has to dry. Follow us on X and join our Telegram to find out who gets chosen.",
  },
  closed: {
    title: "The whitelist is closed",
    text: "Thanks to everyone who applied. Follow us on X and join our Telegram for news about the mint.",
  },
};

const Intro = ({ title, text }: { title: string; text: string }) => (
  <div>
    <p className="text-sm font-medium text-ink-light">
      InkQuests NFT collection
    </p>
    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white md:text-3xl">
      {title}
    </h1>
    <p className="mt-2 text-sm leading-6 text-white/60 md:text-base">{text}</p>
  </div>
);

const LoadError = ({ onRetry }: { onRetry: () => void }) => (
  <p className="text-sm text-white/60">
    Couldn't load the whitelist.{" "}
    <button
      type="button"
      onClick={onRetry}
      className="cursor-pointer font-semibold text-ink-light hover:text-white"
    >
      Try again
    </button>
  </p>
);

const FollowLinks = () => (
  <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
    <a
      href="https://x.com/inkquests"
      target="_blank"
      rel="noreferrer"
      className={buttonStyles({ className: "w-full sm:w-auto" })}
    >
      <XLogoIcon />
      Follow on X
    </a>
    <a
      href="https://t.me/inkquests"
      target="_blank"
      rel="noreferrer"
      className={buttonStyles({
        variant: "ghost",
        className: "w-full sm:w-auto",
      })}
    >
      <TelegramIcon />
      Join Telegram
    </a>
  </div>
);

const GtdWays = () => (
  <Surface>
    <h2 className="text-xl font-semibold tracking-tight text-white">
      Extra ways to get GTD
    </h2>
    <p className="mt-1 text-sm text-white/60">
      Don't want to wait to be chosen? Earn GTD, a guaranteed Free Mint of an
      InkQuests NFT, in one of these two ways.
    </p>
    <ul className="mt-4 grid gap-3 md:grid-cols-2">
      {GTD_WAYS.map(({ icon: Icon, title, description, to, action }) => (
        <li
          key={to}
          className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/20 p-4 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 text-sm">
            <h3 className="font-semibold text-white">{title}</h3>
            <p className="mt-0.5 text-white/60">{description}</p>
            <Link
              to={to}
              className="mt-1.5 inline-block font-semibold text-ink-light hover:text-white"
            >
              {action}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  </Surface>
);

// The NFT leans toward the pointer, as if pressed where it points, and
// settles back when the pointer leaves. Still on touch screens and
// for reduced motion.
const TiltingNft = () => {
  const [tilt, setTilt] = useState<{ x: number; y: number } | null>(null);

  const lean = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    // -1 … 1 from the centre: right and down are positive.
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = ((e.clientY - box.top) / box.height) * 2 - 1;
    setTilt({ x, y });
  };

  return (
    <div
      className="mx-auto w-full [perspective:700px] sm:max-w-sm lg:sticky lg:top-24 lg:max-w-none"
      onPointerMove={lean}
      onPointerLeave={() => setTilt(null)}
    >
      <img
        src={previewUrl}
        alt="An NFT from the InkQuests collection"
        width={600}
        height={600}
        style={{
          // The side under the pointer sinks away from the viewer.
          transform: tilt
            ? `rotateX(${-tilt.y * MAX_TILT}deg) rotateY(${tilt.x * MAX_TILT}deg) scale(1.04)`
            : undefined,
        }}
        className={`aspect-square w-full rounded-3xl border border-white/10 [image-rendering:pixelated] transition-transform ease-out ${
          tilt ? "duration-100" : "duration-500"
        }`}
      />
    </div>
  );
};
