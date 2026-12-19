import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { EnrollmentsService } from './enrollments.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminGuard } from '../moderation/guards/admin.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

@ApiTags('Course Enrollments & Progress')
@Controller('courses')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post(':id/enroll')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Enroll authenticated student in a published free course (idempotent)' })
  @ApiResponse({ status: 200, description: 'Enrolled successfully or already enrolled' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 402, description: 'Payment required for premium course' })
  @ApiResponse({ status: 404, description: 'Course not found or unpublished' })
  async enroll(
    @Param('id') courseIdOrSlug: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const { enrollment, isExisting } = await this.enrollmentsService.enrollInCourse(
      user.id,
      courseIdOrSlug
    );

    return {
      success: true,
      data: enrollment,
      message: isExisting
        ? 'Already enrolled in this course.'
        : 'Successfully enrolled in course.',
    };
  }

  @Get(':id/progress')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get course progress summary for authenticated enrolled student' })
  @ApiResponse({ status: 200, description: 'Course progress retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Course or enrollment not found' })
  async getCourseProgress(
    @Param('id') courseIdOrSlug: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const progressSummary = await this.enrollmentsService.getCourseProgress(
      user.id,
      courseIdOrSlug
    );

    return {
      success: true,
      data: progressSummary,
    };
  }

  @Get('certificates/verify')
  @ApiOperation({ summary: 'Verify a course completion certificate against authoritative enrollment state' })
  @ApiResponse({ status: 200, description: 'Certificate verified' })
  @ApiResponse({ status: 403, description: 'Invalid certificate or incomplete enrollment' })
  @ApiResponse({ status: 404, description: 'Certificate record not found' })
  async verifyCertificate(
    @Query('code') code: string,
    @Query('enrollmentId') enrollmentId?: string
  ) {
    const result = await this.enrollmentsService.verifyCertificate(code, enrollmentId);
    return {
      success: true,
      data: result,
    };
  }

  @Post('certificates/:id/revoke')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Revoke a persisted course completion certificate (admin only)' })
  @ApiResponse({ status: 200, description: 'Certificate revoked' })
  @ApiResponse({ status: 403, description: 'Admin privileges required' })
  async revokeCertificate(
    @Param('id') certificateId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { reason?: string }
  ) {
    const revoked = await this.enrollmentsService.revokeCertificate(
      certificateId,
      user.id,
      body?.reason || ''
    );
    return {
      success: true,
      data: revoked,
    };
  }

  @Get(':id/certificate')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Issue or retrieve completion certificate for a 100% completed course' })
  @ApiResponse({ status: 200, description: 'Certificate issued or retrieved' })
  @ApiResponse({ status: 403, description: 'Course not yet 100% completed' })
  async getCourseCertificate(
    @Param('id') courseIdOrSlug: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const certificate = await this.enrollmentsService.getOrIssueCertificate(
      user.id,
      courseIdOrSlug
    );
    return {
      success: true,
      data: certificate,
    };
  }
}
