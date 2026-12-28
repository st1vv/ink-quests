import { useState, type PointerEvent } from "react";
import { Link } from "react-router";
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

// The InkQuests NFT collection mint: the WL form, not open yet, with where to
// hear when it opens, and the ways to get GTD under it.
export const Whitelist = () => (
  <Surface>
    <div className="flex flex-col items-center gap-4 px-2 py-4 text-center">
      <TiltingNft />
      <p className="text-sm font-medium text-ink-light">
        InkQuests NFT collection
      </p>
      <h1 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">
        InkQuests WL form is coming
      </h1>
      <p className="max-w-md text-sm leading-6 text-white/60 md:text-base">
        The form to get on the whitelist for the InkQuests NFT collection mint
        opens soon. Follow us on X and join our Telegram to hear the moment it
        does.
      </p>
      <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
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
      <GtdWays />
    </div>
  </Surface>
);

const GtdWays = () => (
  <section className="mt-4 w-full max-w-3xl border-t border-white/10 pt-6">
    <h2 className="text-lg font-semibold tracking-tight text-white">
      Two ways to get GTD
    </h2>
    <p className="mt-1 text-sm text-white/60">
      GTD is a guaranteed Free Mint of an InkQuests NFT.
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
  </section>
);

// The NFT leans toward the pointer, as if pressed where it points, and
// settles back when the pointer leaves. Still for reduced motion.
const TiltingNft = () => {
  const [tilt, setTilt] = useState<{ x: number; y: number } | null>(null);

  const lean = (e: PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    // -1 … 1 from the centre: right and down are positive.
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = ((e.clientY - box.top) / box.height) * 2 - 1;
    setTilt({ x, y });
  };

  return (
    <div
      className="[perspective:700px]"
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
        className={`h-40 w-40 rounded-3xl border border-white/10 [image-rendering:pixelated] transition-transform ease-out md:h-48 md:w-48 ${
          tilt ? "duration-100" : "duration-500"
        }`}
      />
    </div>
  );
};
