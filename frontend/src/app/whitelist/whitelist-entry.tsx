import type { ReactNode } from "react";
import { Link } from "react-router";
import type { WhitelistEntry } from "@/app/whitelist/use-whitelist";
import { shortAddress } from "@/lib/format";
import { Badge } from "@/shared/ui/badge";
import { CheckIcon, TrophyIcon } from "@/shared/ui/icons";

// Shown instead of the form once the user has applied. On desktop it's one
// card as tall as the NFT beside it, with the links inside; on smaller
// screens the links go under the card.
export const WhitelistEntryCard = ({
  entry,
  links,
}: {
  entry: WhitelistEntry;
  links: ReactNode;
}) => (
  <div className="flex flex-col gap-4 lg:flex-1 lg:items-center lg:justify-center lg:gap-6 lg:rounded-3xl lg:border lg:border-white/10 lg:bg-black/20 lg:p-8">
    <div className="flex items-start gap-3 rounded-3xl border border-white/10 bg-black/20 p-5 lg:flex-col lg:items-center lg:gap-4 lg:border-0 lg:bg-transparent lg:p-0 lg:text-center">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 lg:h-14 lg:w-14">
        <CheckIcon className="h-4 w-4 lg:h-7 lg:w-7" />
      </span>
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 font-semibold text-white lg:justify-center lg:gap-3 lg:text-2xl lg:tracking-tight">
          Application received
          <Badge
            variant={entry.gtd ? "gold" : "ink"}
            className="px-2 py-0.5 text-xs tracking-normal"
          >
            {entry.gtd ? "GTD" : "Pending"}
          </Badge>
        </h2>
        <p className="mt-1 text-sm leading-6 text-white/60 lg:mt-2 lg:text-base">
          {entry.gtd && "Your Free Mint is guaranteed. "}
          {entry.gtd
            ? "You'll mint with"
            : "If you're chosen, you'll mint with"}{" "}
          <span title={entry.address} className="font-mono text-white">
            {shortAddress(entry.address)}
          </span>
          .
        </p>
      </div>
    </div>
    {!entry.gtd && <XpBoost />}
    {links}
  </div>
);

// XP counts when the spots are given out; GTD doesn't need it.
const XpBoost = () => (
  <p className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left text-sm text-white/60">
    <TrophyIcon className="h-4 w-4 shrink-0 text-ink-light" />
    <span>
      The more XP you have, the better your chances.{" "}
      <Link to="/" className="font-semibold text-ink-light hover:text-white">
        Earn XP
      </Link>
    </span>
  </p>
);
