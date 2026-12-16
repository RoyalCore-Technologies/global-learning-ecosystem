import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CreatorEligibilityService } from './creator-eligibility.service.js';
import { CreatorEligibilityController } from './creator-eligibility.controller.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [CreatorEligibilityController],
  providers: [CreatorEligibilityService],
  exports: [CreatorEligibilityService],
})
export class CreatorEligibilityModule {}
