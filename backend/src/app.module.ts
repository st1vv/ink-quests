import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { CatalogModule } from './catalog/catalog.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { ProfileModule } from './profile/profile.module';
import { ProgressModule } from './progress/progress.module';
import { ReferralsModule } from './referrals/referrals.module';
import { AdminModule } from './admin/admin.module';
import { XModule } from './x/x.module';
import { TelegramModule } from './telegram/telegram.module';
import { QuestsModule } from './quests/quests.module';
import { WhitelistModule } from './whitelist/whitelist.module';
import { WeeklyModule } from './weekly/weekly.module';
import { validateEnv } from './config/env';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Per client IP. Routes that call paid APIs set a tighter limit.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    AuthModule,
    CatalogModule,
    QuestsModule,
    ProgressModule,
    LeaderboardModule,
    ProfileModule,
    ReferralsModule,
    XModule,
    TelegramModule,
    CampaignsModule,
    WeeklyModule,
    WhitelistModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
