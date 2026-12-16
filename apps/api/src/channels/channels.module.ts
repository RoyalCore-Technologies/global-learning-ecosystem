import { Module } from '@nestjs/common';
import { ChannelsController } from './channels.controller.js';
import { ChannelsService } from './channels.service.js';
import { CreatorEligibilityModule } from '../creator-eligibility/creator-eligibility.module.js';

@Module({
  imports: [CreatorEligibilityModule],
  controllers: [ChannelsController],
  providers: [ChannelsService],
  exports: [ChannelsService],
})
export class ChannelsModule {}
