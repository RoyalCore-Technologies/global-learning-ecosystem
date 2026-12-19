import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import { CreatorEligibilityModule } from './creator-eligibility/creator-eligibility.module.js';
import { MonetizationModule } from './monetization/monetization.module.js';
import { BackgroundQueueWorkerService } from './adapters/background-queue-worker.service.js';
import { PrivacyTombstoneSchedulerService } from './safety/privacy-tombstone-scheduler.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    DatabaseModule,
    CreatorEligibilityModule,
    MonetizationModule,
  ],
  providers: [BackgroundQueueWorkerService, PrivacyTombstoneSchedulerService],
})
export class WorkerModule {}
