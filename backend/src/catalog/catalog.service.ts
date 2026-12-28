import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Database } from '../database/client';
import { DB } from '../database/database.module';
import { partners, quests } from '../database/schema';
import { utcDay } from '../quests/period';
import {
  isPostOfTheDay,
  questDaysOf,
  taskTypeOf,
  tokenOf,
} from '../quests/verifiers';
import { DailyScheduleService } from './daily-schedule.service';
import { SocialPostsService } from './social-posts.service';

// Public shape of a quest. The verifier key stays server-side; the client
// only needs to know whether the quest can be claimed yet.
const questFields = {
  id: quests.id,
  slug: quests.slug,
  title: quests.title,
  description: quests.description,
  actionUrl: quests.actionUrl,
  points: quests.points,
  tags: quests.tags,
  claimable: isNotNull(quests.verifier),
  // A campaign task the reward doesn't wait for.
  optional: quests.optional,
};

const partnerFields = {
  slug: partners.slug,
  title: partners.title,
  description: partners.description,
  imageUrl: partners.imageUrl,
  websiteUrl: partners.websiteUrl,
  // Paid once all tasks are verified.
  rewardXp: partners.rewardXp,
  tags: partners.tags,
};

// How long after it was added a campaign is marked "New".
const NEW_PARTNER_DAYS = 7;

@Injectable()
export class CatalogService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly schedule: DailyScheduleService,
    private readonly socialPosts: SocialPostsService,
  ) {}

  // Today's daily quests (a rotating set, see DailyScheduleService), in the
  // day's order, then the "like & repost" quest if today has a post, with
  // that post as its link, then the quests that list their days (e.g.
  // "share your progress"). Each with its `type` for the UI.
  async dailyQuests(now = new Date()) {
    const ids = await this.schedule.questIdsFor(now);
    const rows = ids.length
      ? await this.db
          .select({ ...questFields, verifier: quests.verifier })
          .from(quests)
          .where(and(inArray(quests.id, ids), eq(quests.isActive, true)))
      : [];
    const rotation = ids.flatMap((id) => rows.filter((q) => q.id === id));

    const day = utcDay(now);
    const postUrl = await this.socialPosts.forDay(day);
    const extras = await this.db
      .select({ ...questFields, verifier: quests.verifier })
      .from(quests)
      .where(and(eq(quests.kind, 'daily'), eq(quests.isActive, true)))
      .orderBy(asc(quests.sortOrder), asc(quests.id));
    const postQuests = postUrl
      ? extras
          .filter((q) => isPostOfTheDay(q.verifier))
          .map((q) => ({ ...q, actionUrl: postUrl }))
      : [];
    // On the days its verifier lists, or an admin turned it on for.
    const turnedOn = await this.socialPosts.questIdsFor(day);
    const datedQuests = extras.filter((q) => {
      const days = questDaysOf(q.verifier);
      return days !== null && (days.includes(day) || turnedOn.has(q.id));
    });

    return [...rotation, ...postQuests, ...datedQuests].map(
      ({ verifier, ...quest }) => ({
        ...quest,
        type: taskTypeOf(verifier),
        // The token's contract, for the app's copy button; null for most quests.
        token: tokenOf(verifier),
      }),
    );
  }

  // Campaigns for the Quests page: active partners with at least one active
  // task, with the task count and whether it was added recently.
  partners() {
    return this.db
      .select({
        ...partnerFields,
        tasks: sql<number>`count(${quests.id})::int`,
        isNew: sql<boolean>`${partners.createdAt} > now() - make_interval(days => ${NEW_PARTNER_DAYS}::int)`,
      })
      .from(partners)
      .innerJoin(
        quests,
        and(eq(quests.partnerId, partners.id), eq(quests.isActive, true)),
      )
      .where(eq(partners.isActive, true))
      .groupBy(partners.id)
      .orderBy(asc(partners.id));
  }

  // Null when the partner doesn't exist or is inactive.
  async partner(slug: string) {
    const [partner] = await this.db
      .select(partnerFields)
      .from(partners)
      .where(and(eq(partners.slug, slug), eq(partners.isActive, true)))
      .limit(1);
    if (!partner) return null;

    const tasks = await this.db
      .select({ ...questFields, verifier: quests.verifier })
      .from(quests)
      .innerJoin(partners, eq(partners.id, quests.partnerId))
      .where(and(eq(partners.slug, slug), eq(quests.isActive, true)))
      .orderBy(asc(quests.sortOrder), asc(quests.id));

    // The verifier key stays server-side; its kind is enough for the UI.
    return {
      ...partner,
      quests: tasks.map(({ verifier, ...task }) => ({
        ...task,
        type: taskTypeOf(verifier),
        token: tokenOf(verifier),
      })),
    };
  }
}
