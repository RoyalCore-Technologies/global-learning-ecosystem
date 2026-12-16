import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import { MediaService } from './media.service.js';
import { CompleteUploadDto, RequestDownloadUrlDto, RequestUploadUrlDto } from './dto/media-upload.dto.js';

@ApiTags('Media')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload-url')
  @ApiOperation({ summary: 'Generate a scoped presigned upload URL for authenticated media' })
  requestUploadUrl(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestUploadUrlDto) {
    return this.mediaService.requestUploadUrl(user.id, dto);
  }

  @Post('upload-complete')
  @ApiOperation({ summary: 'Register uploaded media in the durable malware-scan queue' })
  completeUpload(@CurrentUser() user: AuthenticatedUser, @Body() dto: CompleteUploadDto) {
    return this.mediaService.completeUpload(user.id, dto);
  }

  @Get('download-url')
  @ApiOperation({ summary: 'Generate a presigned download URL only if malware scan status is CLEAN' })
  requestDownloadUrl(@CurrentUser() user: AuthenticatedUser, @Query() dto: RequestDownloadUrlDto) {
    return this.mediaService.requestDownloadUrl(user.id, dto);
  }
}
