import { Module } from '@nestjs/common';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';
import { AdminGuard } from './guards/admin.guard.js';
import { ChildSafetyOfficerGuard } from './guards/child-safety-officer.guard.js';

@Module({
  controllers: [ModerationController],
  providers: [ModerationService, AdminGuard, ChildSafetyOfficerGuard],
  exports: [ModerationService, ChildSafetyOfficerGuard],
})
export class ModerationModule {}
