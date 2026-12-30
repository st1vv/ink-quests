import type { WhitelistEntry } from "@/app/whitelist/use-whitelist";
import { shortAddress } from "@/lib/format";
import { Badge } from "@/shared/ui/badge";
import { CheckIcon } from "@/shared/ui/icons";

// Shown instead of the form once the user has applied.
export const WhitelistEntryCard = ({ entry }: { entry: WhitelistEntry }) => (
  <div className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-black/20 p-5 text-left">
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
        <CheckIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 font-semibold text-white">
          Application received
          <Badge
            variant={entry.gtd ? "gold" : "ink"}
            className="px-2 py-0.5 text-xs"
          >
            {entry.gtd ? "GTD" : "Pending"}
          </Badge>
        </h2>
        <p className="mt-1 text-sm leading-6 text-white/60">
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
  </div>
);
