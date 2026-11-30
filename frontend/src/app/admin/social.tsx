import { useState } from "react";
import { Surface } from "@/shared/ui/surface";
import { PageIntro } from "@/shared/ui/page-intro";
import { Button } from "@/shared/ui/button";
import { CheckIcon, ExternalLinkIcon } from "@/shared/ui/icons";
import { Skeleton } from "@/shared/ui/skeleton";
import { useAuth } from "@/app/auth/use-auth";
import { NotFound } from "@/app/not-found/not-found";
import { AdminNav } from "@/app/admin/admin-nav";
import {
  isNotFound,
  useSetSocialPost,
  useSetSocialQuestDay,
  useSocialPosts,
  type SocialPosts,
} from "@/app/admin/use-admin";

// Admin page for the social daily quests: the X post of the day, which the
// "like & repost" quest points at, and the days the quests that run on
// their own days ("share your progress"…) are on. Hidden like the
// statistics page: until the backend confirms an admin wallet it looks
// like any missing page.
export const SocialAdmin = () => {
  const { address, status } = useAuth();
  const posts = useSocialPosts();

  if (status === "loading" || (address && posts.isPending)) return null;
  if (!address || isNotFound(posts.error)) return <NotFound />;

  return (
    <div className="flex flex-col gap-4">
      <AdminNav />
      <PageIntro
        eyebrow="Admin"
        title="Social quests"
        description='Per UTC day: the X post for the daily "Like & repost" quest (no post, no quest that day), and which other social quests are on, like "Share your progress".'
      />
      <SocialPanel />
    </div>
  );
};

// Today and the 13 days after it: as far ahead as the API lists posts.
const DAYS_SHOWN = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

type DatedQuest = NonNullable<SocialPosts["quests"]>[number];

const SocialPanel = () => {
  const posts = useSocialPosts();
  const data = posts.data;
  const days = data
    ? Array.from({ length: DAYS_SHOWN }, (_, i) =>
        new Date(Date.parse(data.today) + i * DAY_MS)
          .toISOString()
          .slice(0, 10),
      )
    : [];
  const postFor = (day: string) =>
    data?.posts.find((p) => p.day === day)?.postUrl ?? "";

  return (
    <Surface>
      <div className="flex flex-col gap-4">
        {posts.isPending && (
          <Skeleton className="h-40 rounded-3xl border border-white/10 bg-white/[0.02]" />
        )}
        {posts.isError && (
          <p className="text-sm text-white/60">
            Couldn't load the social quests.{" "}
            <button
              type="button"
              onClick={() => posts.refetch()}
              className="cursor-pointer font-semibold text-ink-light hover:text-white"
            >
              Try again
            </button>
          </p>
        )}

        {data && (
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-black/20">
            {days.map((day, i) => (
              <div
                key={day}
                className="flex flex-col gap-3 border-b border-white/10 px-4 py-3 last:border-b-0"
              >
                {/* Keyed by the saved link too, so a save resets the field. */}
                <SocialPostRow
                  key={`${day}:${postFor(day)}`}
                  day={day}
                  label={i === 0 ? "Today" : i === 1 ? "Tomorrow" : null}
                  saved={postFor(day)}
                />
                {(data.quests?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-2 md:pl-44">
                    {data.quests!.map((quest) => (
                      <QuestToggle
                        key={quest.id}
                        day={day}
                        quest={quest}
                        on={Boolean(
                          data.questDays?.some(
                            (d) => d.day === day && d.questId === quest.id,
                          ),
                        )}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Surface>
  );
};

type SocialPostRowProps = {
  day: string;
  label: string | null;
  saved: string;
};

const SocialPostRow = ({ day, label, saved }: SocialPostRowProps) => {
  const [draft, setDraft] = useState(saved);
  const save = useSetSocialPost();
  const changed = draft.trim() !== saved;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ day, postUrl: draft.trim() });
      }}
      className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4"
    >
      <div className="md:w-40 md:shrink-0">
        <p className="text-sm font-semibold text-white">
          {label ?? formatUtcWeekday(day)}
        </p>
        <p className="text-xs text-white/40">{day}</p>
      </div>
      <input
        type="url"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="https://x.com/inkquests/status/…"
        aria-label={`Post for ${day}`}
        className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-4 py-2 text-sm text-white placeholder:text-white/30 focus:border-ink/60 focus:outline-none"
      />
      <div className="flex shrink-0 gap-2">
        {saved && !changed && (
          <a
            href={saved}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 transition hover:text-white"
          >
            Open
            <ExternalLinkIcon className="h-3.5 w-3.5" />
          </a>
        )}
        {saved && (
          <Button
            type="button"
            variant="ghost"
            disabled={save.isPending}
            onClick={() => save.mutate({ day, postUrl: "" })}
          >
            Clear
          </Button>
        )}
        <Button type="submit" disabled={!changed || save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
};

// Turns a quest that runs on its own days on or off for the day. A day its
// verifier sets in code is always on and can't be turned off here.
const QuestToggle = ({
  day,
  quest,
  on,
}: {
  day: string;
  quest: DatedQuest;
  on: boolean;
}) => {
  const toggle = useSetSocialQuestDay();
  const fixed = quest.fixedDays.includes(day);
  const active = on || fixed;

  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={fixed || toggle.isPending}
      title={fixed ? "Set in code (verifiers.ts)" : undefined}
      onClick={() => toggle.mutate({ day, questId: quest.id, on: !on })}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:cursor-default disabled:opacity-70 ${
        active
          ? "border-ink/40 bg-ink/15 text-ink-light"
          : "border-white/10 text-white/60 hover:border-white/20 hover:text-white"
      }`}
    >
      {active && <CheckIcon className="h-3.5 w-3.5" />}
      {toggle.isPending ? "Saving…" : quest.title}
    </button>
  );
};

// "Wed, Oct 22" for a UTC day.
const formatUtcWeekday = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
