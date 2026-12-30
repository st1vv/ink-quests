import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { XModule } from '../x/x.module';
import {
  WhitelistAdminController,
  WhitelistController,
} from './whitelist.controller';
import { WhitelistService } from './whitelist.service';

// The whitelist form for the InkQuests NFT mint, and its admin page.
@Module({
  imports: [AuthModule, XModule],
  controllers: [WhitelistController, WhitelistAdminController],
  providers: [WhitelistService],
})
export class WhitelistModule {}
