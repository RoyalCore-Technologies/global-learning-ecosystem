import { Global, Module } from '@nestjs/common';
import { SafetyController } from './safety.controller.js';
import { SafetyService } from './safety.service.js';
import { SafetyPolicyService } from './safety-policy.service.js';

@Global()
@Module({
  controllers: [SafetyController],
  providers: [SafetyService, SafetyPolicyService],
  exports: [SafetyService, SafetyPolicyService],
})
export class SafetyModule {}
