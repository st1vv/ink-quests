import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { getAddress } from 'viem';
import { normalizePostUrl } from '../catalog/post-url';
import type { Database } from '../database/client';
import { DB } from '../database/database.module';
import {
  gtdCodes,
  users,
  whitelistEntries,
  whitelistSettings,
} from '../database/schema';
import { userXp } from '../leaderboard/leaderboard.service';
import { parsePostUrl, postedAt } from '../x/share-post';
import { XService } from '../x/x.service';
import { newGtdCode, normalizeGtdCode } from './gtd-code';
import type { WhitelistInput } from './whitelist-input';

// The settings table's only row.
const SETTINGS_ID = 1;

const BAD_CODE = "This GTD code doesn't work: it's wrong or already used";

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

// The form for the InkQuests NFT mint's whitelist. One entry per user; a
// one-time GTD code turns it into a guaranteed free mint.
@Injectable()
export class WhitelistService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly x: XService,
  ) {}

  // 'soon' until an admin sets the post to engage with. The post is only
  // told once the form is or was open.
  async form() {
    const { postUrl, isOpen, openedBefore } = await this.settings();
    if (postUrl && isOpen) return { status: 'open' as const, postUrl };
    return { status: openedBefore ? 'closed' : 'soon', postUrl: null } as const;
  }

  // The user's entry, or null.
  async entry(userId: number) {
    const [row] = await this.db
      .select({
        address: whitelistEntries.mintAddress,
        commentUrl: whitelistEntries.commentUrl,
        createdAt: whitelistEntries.createdAt,
        gtdCode: gtdCodes.code,
      })
      .from(whitelistEntries)
      .leftJoin(gtdCodes, eq(gtdCodes.entryId, whitelistEntries.id))
      .where(eq(whitelistEntries.userId, userId));
    if (!row) return null;
    const { gtdCode, ...entry } = row;
    return {
      ...entry,
      address: getAddress(entry.address),
      gtd: gtdCode !== null,
    };
  }

  async submit(userId: number, input: WhitelistInput) {
    const postUrl = await this.openPost();
    if (await this.entry(userId)) {
      throw new ConflictException("You're already on the whitelist");
    }
    // Before asking X, so a mistyped code is told right away.
    const code = input.gtdCode ? await this.usableCode(input.gtdCode) : null;
    const commentUrl = await this.checkComment(
      userId,
      postUrl,
      input.commentUrl,
    );

    // The entry and its code go in together: a code taken a moment ago by
    // someone else leaves no entry behind, so the user can fix the form.
    await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(whitelistEntries)
        .values({ userId, mintAddress: input.address, commentUrl })
        .onConflictDoNothing()
        .returning({ id: whitelistEntries.id });
      if (!created) {
        const [mine] = await tx
          .select({ id: whitelistEntries.id })
          .from(whitelistEntries)
          .where(eq(whitelistEntries.userId, userId));
        throw mine
          ? new ConflictException("You're already on the whitelist")
          : new UnprocessableEntityException(
              'This comment was already used by another wallet',
            );
      }
      if (code) await this.useCode(tx, code, created.id);
    });
    return this.entry(userId);
  }

  // Adds a GTD code to an entry sent without one, e.g. won afterwards. Works
  // while the form is open.
  async redeem(userId: number, input: string) {
    await this.openPost();
    const [entry] = await this.db
      .select({ id: whitelistEntries.id, gtdCodeId: gtdCodes.id })
      .from(whitelistEntries)
      .leftJoin(gtdCodes, eq(gtdCodes.entryId, whitelistEntries.id))
      .where(eq(whitelistEntries.userId, userId));
    if (!entry) throw new NotFoundException('Join the whitelist first');
    if (entry.gtdCodeId) throw new ConflictException('You already have GTD');

    const code = await this.usableCode(input);
    await this.db.transaction((tx) => this.useCode(tx, code, entry.id));
    return this.entry(userId);
  }

  // Admin side.

  async settings() {
    const [row] = await this.db
      .select()
      .from(whitelistSettings)
      .where(eq(whitelistSettings.id, SETTINGS_ID));
    return {
      postUrl: row?.postUrl ?? null,
      isOpen: row?.isOpen ?? false,
      openedBefore: row?.openedAt != null,
    };
  }

  async setSettings(input: { postUrl: string; isOpen: boolean }) {
    const postUrl = input.postUrl ? normalizePostUrl(input.postUrl) : null;
    if (input.postUrl && !postUrl) {
      throw new BadRequestException(
        'Not a post link, expected https://x.com/<handle>/status/<id>',
      );
    }
    if (input.isOpen && !postUrl) {
      throw new BadRequestException('Set the X post before opening the form');
    }
    const values = {
      postUrl,
      isOpen: input.isOpen,
      updatedAt: new Date(),
      ...(input.isOpen && { openedAt: new Date() }),
    };
    await this.db
      .insert(whitelistSettings)
      .values({ id: SETTINGS_ID, ...values })
      .onConflictDoUpdate({ target: whitelistSettings.id, set: values });
    return this.settings();
  }

  // Everyone on the list with their total XP, newest first, for the admin
  // page and its CSV.
  async entries() {
    const rows = await this.db
      .select({
        id: whitelistEntries.id,
        wallet: users.address,
        name: users.displayName,
        xUsername: users.xUsername,
        xp: sql<number>`coalesce(x.xp, 0)::int`,
        mintAddress: whitelistEntries.mintAddress,
        commentUrl: whitelistEntries.commentUrl,
        gtdCode: gtdCodes.code,
        createdAt: whitelistEntries.createdAt,
      })
      .from(whitelistEntries)
      .innerJoin(users, eq(users.id, whitelistEntries.userId))
      .leftJoin(sql`(${userXp}) x`, sql`x.user_id = ${users.id}`)
      .leftJoin(gtdCodes, eq(gtdCodes.entryId, whitelistEntries.id))
      .orderBy(desc(whitelistEntries.id));
    return rows.map((r) => ({
      ...r,
      wallet: getAddress(r.wallet),
      mintAddress: getAddress(r.mintAddress),
    }));
  }

  // Every code, newest first, with the wallet that used it.
  async codes() {
    const rows = await this.db
      .select({
        id: gtdCodes.id,
        code: gtdCodes.code,
        note: gtdCodes.note,
        usedAt: gtdCodes.usedAt,
        usedBy: users.address,
        createdAt: gtdCodes.createdAt,
      })
      .from(gtdCodes)
      .leftJoin(whitelistEntries, eq(whitelistEntries.id, gtdCodes.entryId))
      .leftJoin(users, eq(users.id, whitelistEntries.userId))
      .orderBy(desc(gtdCodes.id));
    return rows.map((r) => ({
      ...r,
      usedBy: r.usedBy ? getAddress(r.usedBy) : null,
    }));
  }

  async createCodes(count: number, note: string) {
    const made = await this.db
      .insert(gtdCodes)
      .values(
        Array.from({ length: count }, () => ({ code: newGtdCode(), note })),
      )
      .returning({ code: gtdCodes.code });
    return { codes: made.map((c) => c.code) };
  }

  private async openPost() {
    const form = await this.form();
    if (form.status !== 'open') {
      throw new ForbiddenException(
        form.status === 'soon'
          ? "The whitelist form isn't open yet"
          : 'The whitelist form is closed',
      );
    }
    return form.postUrl;
  }

  // The canonical link of the comment, once X confirms it. X's free oEmbed
  // doesn't say what a post replies to, so what's checked is that it's by
  // the user's linked account, tags the post's author and is newer than the
  // post.
  private checkComment(userId: number, postUrl: string, commentUrl: string) {
    const post = parsePostUrl(postUrl)!;
    const author = postUrl.split('/')[3];
    return this.x.checkOwnPost(userId, commentUrl, {
      mention: author,
      since: postedAt(post.id),
      messages: {
        link: 'Paste the link to your comment on X, like https://x.com/you/status/123',
        date: 'This comment is older than our post. Paste the link to your comment under it',
        mention: `The comment has to tag @${author}. Use the Comment button, which adds the tag`,
      },
    });
  }

  private async usableCode(input: string) {
    const code = normalizeGtdCode(input);
    const [row] = code
      ? await this.db
          .select({ id: gtdCodes.id })
          .from(gtdCodes)
          .where(and(eq(gtdCodes.code, code), isNull(gtdCodes.usedAt)))
      : [];
    if (!code || !row) throw new UnprocessableEntityException(BAD_CODE);
    return code;
  }

  // Marks the code used; of two people racing for it, one gets an error.
  private async useCode(tx: Tx, code: string, entryId: number) {
    const used = await tx
      .update(gtdCodes)
      .set({ usedAt: new Date(), entryId })
      .where(and(eq(gtdCodes.code, code), isNull(gtdCodes.usedAt)))
      .returning({ id: gtdCodes.id });
    if (!used.length) throw new UnprocessableEntityException(BAD_CODE);
  }
}
