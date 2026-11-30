import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { isAddress } from 'viem';
import { CurrentUser } from '../auth/auth.guard';
import type { AuthUser } from '../auth/auth.service';
import { normalizePostUrl } from '../catalog/post-url';
import { SocialPostsService } from '../catalog/social-posts.service';
import { utcDay } from '../quests/period';
import { AdminGuard } from './admin.guard';
import {
  GROWTH_RANGES,
  GrowthService,
  type GrowthRange,
} from './growth.service';
import {
  STATS_VIEWS,
  StatisticsService,
  type StatsView,
} from './statistics.service';
import { xpGrantBody, XpGrantsService } from './xp-grants.service';

const DAY_MS = 24 * 60 * 60 * 1000;

// Everything behind the admin pages lives under /admin.
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly statistics: StatisticsService,
    private readonly posts: SocialPostsService,
    private readonly xpGrants: XpGrantsService,
    private readonly growthCharts: GrowthService,
  ) {}

  // { users, usersWithXp, questsCompleted, dailyQuestsCompleted,
  //   socialQuestsCompleted, partnerQuestsCompleted, weeklyMissionsClaimed,
  //   checkIns, transactions, transactionUsers }
  @Get('stats')
  stats() {
    return this.statistics.stats();
  }

  // The growth charts: { days: { day, newUsers, referred, active, onchain }[],
  //   totals, cohorts: { week, size, active[] }[] }. `range` (30, 90 or
  // all) is how many days the daily series cover.
  @Get('growth')
  growth(@Query('range', new DefaultValuePipe('30')) range: string) {
    if (!GROWTH_RANGES.includes(range as GrowthRange)) {
      throw new BadRequestException('range must be 30, 90 or all');
    }
    return this.growthCharts.growth(range as GrowthRange);
  }

  // { today, posts: { day, postUrl }[], quests: { id, slug, title,
  //   fixedDays }[], questDays: { day, questId }[] }, from a week ago to two
  // weeks ahead (UTC days): the posts of the day, the daily quests that run
  // on their own days ("share your progress"…) with the days their verifier
  // sets (fixedDays, always on), and the days an admin turned them on.
  @Get('social-posts')
  async socialPosts() {
    const now = Date.now();
    const today = utcDay(new Date(now));
    const from = utcDay(new Date(now - 7 * DAY_MS));
    const to = utcDay(new Date(now + 14 * DAY_MS));
    const [posts, quests, questDays] = await Promise.all([
      this.posts.list(from, to),
      this.posts.datedQuests(),
      this.posts.questDays(from, to),
    ]);
    return {
      today,
      posts,
      quests: quests.map(({ days, ...quest }) => ({
        ...quest,
        fixedDays: days.filter((d) => d >= from && d <= to),
      })),
      questDays,
    };
  }

  // { questId, on }: turns a daily quest that runs on its own days on or off
  // for a UTC day (YYYY-MM-DD).
  @Put('social-quests/:day')
  async setSocialQuestDay(@Param('day') day: string, @Body() body: unknown) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) {
      throw new BadRequestException('Not a day');
    }
    const { questId, on } = (body ?? {}) as { questId?: unknown; on?: unknown };
    if (typeof questId !== 'number' || typeof on !== 'boolean') {
      throw new BadRequestException(
        'Expected { questId: number, on: boolean }',
      );
    }
    const quest = (await this.posts.datedQuests()).find(
      (q) => q.id === questId,
    );
    if (!quest) {
      throw new BadRequestException("This quest doesn't run on its own days");
    }
    await this.posts.setQuestDay(day, questId, on);
    return { day, questId, title: quest.title, on };
  }

  // { postUrl }: sets the X post of the day for a UTC day (YYYY-MM-DD); an
  // empty postUrl removes it.
  @Put('social-posts/:day')
  async setSocialPost(@Param('day') day: string, @Body() body: unknown) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) {
      throw new BadRequestException('Not a day');
    }
    const raw = (body as { postUrl?: unknown } | null)?.postUrl;
    if (raw !== undefined && raw !== null && typeof raw !== 'string') {
      throw new BadRequestException('postUrl must be a string');
    }
    const postUrl = raw?.trim() ? normalizePostUrl(raw) : null;
    if (raw?.trim() && !postUrl) {
      throw new BadRequestException(
        'Not a post link, expected https://x.com/<handle>/status/<id>',
      );
    }
    await this.posts.set(day, postUrl);
    return { day, postUrl };
  }

  // The latest XP grants, newest first:
  // { id, address, name, points, reason, grantedBy, createdAt }[]
  @Get('xp-grants')
  xpGrantList() {
    return this.xpGrants.recent();
  }

  // { address, points, reason }: gives a user XP (negative takes it away),
  // shown in their activity with the reason.
  @Post('xp-grants')
  grantXp(@CurrentUser() admin: AuthUser, @Body() body: unknown) {
    const input = xpGrantBody.safeParse(body);
    if (!input.success) {
      throw new BadRequestException(
        input.error.issues[0]?.message ?? 'Invalid grant',
      );
    }
    return this.xpGrants.grant(admin.id, input.data);
  }

  // The list behind a stat card (see STATS_VIEWS), e.g. /admin/stats/users:
  // { total, page, pageSize, items }. Item fields depend on the list.
  // Optional ?address= (one wallet) and, on partner-quests, ?partner= (a
  // campaign slug).
  @Get('stats/:view')
  list(
    @Param('view') view: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('address') address?: string,
    @Query('partner') partner?: string,
  ) {
    if (!STATS_VIEWS.includes(view as StatsView)) {
      throw new NotFoundException();
    }
    if (page < 1) throw new BadRequestException('page must be 1 or more');
    if (address && !isAddress(address, { strict: false })) {
      throw new BadRequestException('Not an address');
    }
    if (partner && view !== 'partner-quests') {
      throw new BadRequestException('partner filters partner-quests only');
    }
    if (partner && !/^[a-z0-9-]{1,64}$/.test(partner)) {
      throw new BadRequestException('Not a campaign slug');
    }
    return this.statistics.list(view as StatsView, page, {
      address,
      partner,
    });
  }

  // Everything a user did, newest first, campaign tasks included:
  // { total, page, pageSize, items: { type, title, partner, points,
  //   bonusPoints, at, txHash, day }[] }
  @Get('users/:address/activity')
  userActivity(
    @Param('address') address: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    if (!isAddress(address, { strict: false })) {
      throw new BadRequestException('Not an address');
    }
    if (page < 1) throw new BadRequestException('page must be 1 or more');
    return this.statistics.userActivity(address, page);
  }
}
