import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { Database } from '../database/client';
import { DB } from '../database/database.module';
import { quests, socialPosts, socialQuestDays } from '../database/schema';
import { questDaysOf } from '../quests/verifiers';

// The social schedule set on the Social admin page: the X post of the day
// for the daily "like & repost" quest, and the days the quests that run on
// their own days ("share your progress", the daily Telegram join) are on.
@Injectable()
export class SocialPostsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  // The post for a UTC day (YYYY-MM-DD), or null.
  async forDay(day: string) {
    const [row] = await this.db
      .select({ postUrl: socialPosts.postUrl })
      .from(socialPosts)
      .where(eq(socialPosts.day, day));
    return row?.postUrl ?? null;
  }

  // Days from `from` through `to` that have a post, oldest first.
  list(from: string, to: string) {
    return this.db
      .select({ day: socialPosts.day, postUrl: socialPosts.postUrl })
      .from(socialPosts)
      .where(and(gte(socialPosts.day, from), lte(socialPosts.day, to)))
      .orderBy(asc(socialPosts.day));
  }

  // Sets the day's post; null clears it.
  async set(day: string, postUrl: string | null) {
    if (!postUrl) {
      await this.db.delete(socialPosts).where(eq(socialPosts.day, day));
      return;
    }
    await this.db
      .insert(socialPosts)
      .values({ day, postUrl })
      .onConflictDoUpdate({
        target: socialPosts.day,
        set: { postUrl, updatedAt: new Date() },
      });
  }

  // Active daily quests that run on their own days, each with the days its
  // verifier lists (always on, whatever the admin page says).
  async datedQuests() {
    const rows = await this.db
      .select({
        id: quests.id,
        slug: quests.slug,
        title: quests.title,
        verifier: quests.verifier,
      })
      .from(quests)
      .where(and(eq(quests.kind, 'daily'), eq(quests.isActive, true)))
      .orderBy(asc(quests.id));
    return rows.flatMap(({ verifier, ...quest }) => {
      const days = questDaysOf(verifier);
      return days ? [{ ...quest, days }] : [];
    });
  }

  // Ids of the quests turned on for the day by an admin.
  async questIdsFor(day: string) {
    const rows = await this.db
      .select({ questId: socialQuestDays.questId })
      .from(socialQuestDays)
      .where(eq(socialQuestDays.day, day));
    return new Set(rows.map((r) => r.questId));
  }

  // Days from `from` through `to` with a quest turned on, oldest first.
  questDays(from: string, to: string) {
    return this.db
      .select({ day: socialQuestDays.day, questId: socialQuestDays.questId })
      .from(socialQuestDays)
      .where(and(gte(socialQuestDays.day, from), lte(socialQuestDays.day, to)))
      .orderBy(asc(socialQuestDays.day), asc(socialQuestDays.questId));
  }

  // Turns the quest on or off for the day.
  async setQuestDay(day: string, questId: number, on: boolean) {
    if (on) {
      await this.db
        .insert(socialQuestDays)
        .values({ day, questId })
        .onConflictDoNothing();
      return;
    }
    await this.db
      .delete(socialQuestDays)
      .where(
        and(eq(socialQuestDays.day, day), eq(socialQuestDays.questId, questId)),
      );
  }
}
