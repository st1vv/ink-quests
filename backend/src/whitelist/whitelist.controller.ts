import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import { AdminGuard } from '../admin/admin.guard';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthUser } from '../auth/auth.service';
import {
  newCodesBody,
  redeemBody,
  settingsBody,
  whitelistBody,
} from './whitelist-input';
import { WhitelistService } from './whitelist.service';

// The body as `schema` reads it, or a 400 with its first complaint.
const parseBody = <T extends z.ZodType>(schema: T, body: unknown) => {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new BadRequestException(
      result.error.issues[0]?.message ?? 'Invalid request',
    );
  }
  return result.data;
};

@Controller()
export class WhitelistController {
  constructor(private readonly whitelist: WhitelistService) {}

  // { status: 'soon' | 'open' | 'closed', postUrl }: postUrl is the X post
  // to like, repost and comment on, null unless open.
  @Get('whitelist')
  form() {
    return this.whitelist.form();
  }

  // { entry: { address, commentUrl, createdAt, gtd } | null }
  @Get('me/whitelist')
  @UseGuards(AuthGuard)
  async entry(@CurrentUser() user: AuthUser) {
    return { entry: await this.whitelist.entry(user.id) };
  }

  // { commentUrl, address, gtdCode? }. The tight limit also keeps GTD codes
  // from being guessed.
  @Post('me/whitelist')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  async submit(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const input = parseBody(whitelistBody, body);
    return { entry: await this.whitelist.submit(user.id, input) };
  }

  // { gtdCode }: adds a code to an entry sent without one.
  @Post('me/whitelist/gtd')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  async redeem(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const { gtdCode } = parseBody(redeemBody, body);
    return { entry: await this.whitelist.redeem(user.id, gtdCode) };
  }
}

// The admin page's side: open or close the form, see who joined, make codes.
@Controller('admin/whitelist')
@UseGuards(AdminGuard)
export class WhitelistAdminController {
  constructor(private readonly whitelist: WhitelistService) {}

  // { postUrl, isOpen, entries: {…}[], codes: {…}[] }, newest first.
  @Get()
  async overview() {
    const [{ postUrl, isOpen }, entries, codes] = await Promise.all([
      this.whitelist.settings(),
      this.whitelist.entries(),
      this.whitelist.codes(),
    ]);
    return { postUrl, isOpen, entries, codes };
  }

  // { postUrl, isOpen }; the form can't open without a post.
  @Put()
  async setSettings(@Body() body: unknown) {
    const { postUrl, isOpen } = await this.whitelist.setSettings(
      parseBody(settingsBody, body),
    );
    return { postUrl, isOpen };
  }

  // { count, note }: makes one-time GTD codes and returns them.
  @Post('codes')
  createCodes(@Body() body: unknown) {
    const { count, note } = parseBody(newCodesBody, body);
    return this.whitelist.createCodes(count, note);
  }
}
