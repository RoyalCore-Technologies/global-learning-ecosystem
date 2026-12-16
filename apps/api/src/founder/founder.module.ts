import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { FounderGuard } from '../auth/guards/founder.guard.js';
import { FounderController } from './founder.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [FounderController],
  providers: [FounderGuard],
})
export class FounderModule {}
