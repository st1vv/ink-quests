import { useState } from "react";
import { Link } from "react-router";
import { Surface } from "@/shared/ui/surface";
import { PageIntro } from "@/shared/ui/page-intro";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { CopyIconSwap } from "@/shared/ui/copy-button";
import { inputStyle } from "@/shared/ui/input-style";
import { TabButton } from "@/shared/ui/tab-button";
import { useCopy } from "@/shared/ui/use-copy";
import { formatDateTime, formatNumber, shortAddress } from "@/lib/format";
import { useAuth } from "@/app/auth/use-auth";
import { NotFound } from "@/app/not-found/not-found";
import { AdminNav } from "@/app/admin/admin-nav";
import {
  isNotFound,
  useCreateGtdCodes,
  useSetWhitelistForm,
  useWhitelistOverview,
  type WhitelistOverview,
} from "@/app/admin/use-admin";

// Rows shown of each list; the CSV and the copy button have all of them.
const SHOWN = 50;

// Admin page for the NFT mint's whitelist. Hidden like the statistics page:
// until the backend confirms an admin wallet it looks like any missing page.
export const WhitelistAdmin = () => {
  const { address, status } = useAuth();
  const overview = useWhitelistOverview();

  if (status === "loading" || (address && overview.isPending)) return null;
  if (!address || isNotFound(overview.error)) return <NotFound />;

  return (
    <div className="flex flex-col gap-4">
      <AdminNav />
      <PageIntro
        eyebrow="Admin"
        title="Whitelist"
        description="The form on the NFTs page: open or close it, see who joined, and make one-time GTD codes."
      />
      {overview.data ? (
        <>
          {/* Keyed by the saved link, so a save resets the field. */}
          <FormSettings key={overview.data.postUrl} {...overview.data} />
          <Codes codes={overview.data.codes} />
          <Entries entries={overview.data.entries} />
        </>
      ) : (
        <Surface>
          <p className="text-sm text-white/60">
            Couldn't load the whitelist.{" "}
            <button
              type="button"
              onClick={() => overview.refetch()}
              className="cursor-pointer font-semibold text-ink-light hover:text-white"
            >
              Try again
            </button>
          </p>
        </Surface>
      )}
    </div>
  );
};

const FormSettings = ({
  postUrl,
  isOpen,
}: Pick<WhitelistOverview, "postUrl" | "isOpen">) => {
  const [draft, setDraft] = useState(postUrl ?? "");
  const save = useSetWhitelistForm();
  const link = draft.trim();
  const changed = link !== (postUrl ?? "");

  return (
    <Surface>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ postUrl: link, isOpen });
        }}
        className="flex flex-col gap-4"
      >
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight text-white">
            Form
          </h2>
          <Badge
            variant={isOpen ? "lime" : "neutral"}
            className="px-2.5 py-0.5"
          >
            {isOpen ? "Open" : "Not open"}
          </Badge>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-white/40">
            The post on X to like, repost and comment on
          </span>
          <input
            type="url"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="https://x.com/inkquests/status/…"
            className={inputStyle}
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="submit"
            variant="ghost"
            disabled={!changed || save.isPending || (isOpen && !link)}
          >
            Save link
          </Button>
          <Button
            disabled={save.isPending || (!isOpen && !link)}
            onClick={() => save.mutate({ postUrl: link, isOpen: !isOpen })}
          >
            {isOpen ? "Close the form" : "Open the form"}
          </Button>
        </div>
      </form>
    </Surface>
  );
};

const Codes = ({ codes }: Pick<WhitelistOverview, "codes">) => {
  const [count, setCount] = useState("10");
  const [note, setNote] = useState("");
  const create = useCreateGtdCodes();
  const unused = codes.filter((c) => !c.usedAt);
  const { copied, copy } = useCopy(
    unused.map((c) => c.code).join("\n"),
    "unused codes",
  );
  const amount = Number(count);

  return (
    <Surface>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              GTD codes
            </h2>
            <p className="mt-1 text-sm text-white/60">
              {formatNumber(codes.length - unused.length)} used,{" "}
              {formatNumber(unused.length)} unused. Each works once.
            </p>
          </div>
          <Button variant="ghost" disabled={!unused.length} onClick={copy}>
            <CopyIconSwap copied={copied} />
            Copy unused
          </Button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate({ count: amount, note: note.trim() });
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="number"
            min={1}
            max={200}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            aria-label="How many codes"
            className={`${inputStyle} tabular-nums sm:w-24`}
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            aria-label="Note"
            placeholder="Who they're for, e.g. Challenge #5"
            className={`${inputStyle} flex-1`}
          />
          <Button
            type="submit"
            disabled={
              !Number.isInteger(amount) ||
              amount < 1 ||
              amount > 200 ||
              create.isPending
            }
          >
            {create.isPending ? "Making…" : "Make codes"}
          </Button>
        </form>

        <List empty="No codes yet." total={codes.length}>
          {codes.slice(0, SHOWN).map((c) => (
            <Row key={c.id}>
              <span
                className={`font-mono text-sm ${c.usedAt ? "text-white/40 line-through" : "text-white"}`}
              >
                {c.code}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-white/40">
                {c.note}
              </span>
              {c.usedBy ? (
                <UserLink address={c.usedBy} />
              ) : (
                <span className="text-xs text-white/40">
                  {c.usedAt ? "Used" : "Unused"}
                </span>
              )}
            </Row>
          ))}
        </List>
      </div>
    </Surface>
  );
};

const Entries = ({ entries }: Pick<WhitelistOverview, "entries">) => {
  const [byXp, setByXp] = useState(true);
  const gtd = entries.filter((e) => e.gtdCode).length;
  // They come newest first; on equal XP whoever joined earlier is ahead.
  const sorted = byXp
    ? [...entries].sort((a, b) => b.xp - a.xp || a.id - b.id)
    : entries;

  return (
    <Surface>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              On the list
            </h2>
            <p className="mt-1 text-sm text-white/60">
              {formatNumber(entries.length)} joined, {formatNumber(gtd)} with
              GTD.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Sort by"
              className="flex rounded-full border border-white/10 bg-black/20 p-1"
            >
              <TabButton
                label="Most XP"
                selected={byXp}
                onClick={() => setByXp(true)}
              />
              <TabButton
                label="Newest"
                selected={!byXp}
                onClick={() => setByXp(false)}
              />
            </div>
            <Button
              variant="ghost"
              disabled={!entries.length}
              onClick={() => downloadCsv(sorted)}
            >
              Download CSV
            </Button>
          </div>
        </div>

        <List empty="No one has joined yet." total={entries.length}>
          {sorted.slice(0, SHOWN).map((e) => (
            <Row key={e.id}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <UserLink address={e.wallet} name={e.name} />
                  {e.xUsername && (
                    <span className="text-white/60">@{e.xUsername}</span>
                  )}
                  {e.gtdCode && (
                    <Badge variant="gold" className="px-2 py-0.5 text-xs">
                      GTD
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-white/40">
                  <span className="font-semibold text-ink-light">
                    {formatNumber(e.xp)} XP
                  </span>
                  <span title={e.mintAddress}>
                    mints with {shortAddress(e.mintAddress)}
                  </span>
                  <time dateTime={e.createdAt}>
                    {formatDateTime(e.createdAt)}
                  </time>
                </p>
              </div>
              <a
                href={e.commentUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-sm font-semibold text-ink-light hover:text-white"
              >
                Comment
              </a>
            </Row>
          ))}
        </List>
      </div>
    </Surface>
  );
};

const List = ({
  empty,
  total,
  children,
}: {
  empty: string;
  total: number;
  children: React.ReactNode;
}) => (
  <div className="overflow-hidden rounded-3xl border border-white/10 bg-black/20">
    {total ? (
      children
    ) : (
      <p className="px-4 py-6 text-center text-sm text-white/60">{empty}</p>
    )}
    {total > SHOWN && (
      <p className="px-4 py-3 text-center text-xs text-white/40">
        The first {SHOWN} of {formatNumber(total)}
      </p>
    )}
  </div>
);

const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-4 border-b border-white/10 px-4 py-3 last:border-b-0">
    {children}
  </div>
);

const UserLink = ({
  address,
  name = null,
}: {
  address: string;
  name?: string | null;
}) => (
  <Link
    to={`/admin/users/${address}`}
    title={address}
    className="font-mono text-sm text-white/60 transition hover:text-white"
  >
    {name ?? shortAddress(address)}
  </Link>
);

// No field can hold a comma or a quote: addresses, handles, links, codes.
const downloadCsv = (entries: WhitelistOverview["entries"]) => {
  const rows = [
    [
      "mint_address",
      "xp",
      "gtd",
      "wallet",
      "x",
      "comment",
      "gtd_code",
      "joined_at",
    ],
    ...entries.map((e) => [
      e.mintAddress,
      e.xp,
      e.gtdCode ? "yes" : "no",
      e.wallet,
      e.xUsername ?? "",
      e.commentUrl,
      e.gtdCode ?? "",
      e.createdAt,
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "inkquests-whitelist.csv";
  link.click();
  URL.revokeObjectURL(url);
};
