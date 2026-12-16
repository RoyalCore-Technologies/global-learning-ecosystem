import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  ParseIntPipe,
  ParseUUIDPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MessagesService } from './messages.service.js';
import { SendMessageDto } from './dto/send-message.dto.js';
import { StartDirectConversationDto } from './dto/start-direct-conversation.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

@ApiTags('Direct & Group Messaging')
@Controller('messages')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  private extractBearerToken(req?: Request): string | undefined {
    const authHeader = req?.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return undefined;
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List authenticated user conversations' })
  @ApiResponse({ status: 200, description: 'Conversations retrieved' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Req() req?: Request
  ) {
    const token = this.extractBearerToken(req);
    const result = token
      ? await this.messagesService.listConversations(user.id, page, limit, token)
      : await this.messagesService.listConversations(user.id, page, limit);
    return {
      success: true,
      ...result,
    };
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'Get messages in a conversation (participants only)' })
  @ApiResponse({ status: 200, description: 'Messages retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden: non-participant' })
  async getMessages(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
    @Req() req?: Request
  ) {
    const token = this.extractBearerToken(req);
    const result = token
      ? await this.messagesService.getConversationMessages(user.id, conversationId, page, limit, token)
      : await this.messagesService.getConversationMessages(user.id, conversationId, page, limit);
    return {
      success: true,
      ...result,
    };
  }

  @Post('conversations/direct')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Initiate a direct conversation strictly validated by age, guardian, nexus, and block policy' })
  @ApiResponse({ status: 201, description: 'Direct conversation started' })
  @ApiResponse({ status: 403, description: 'Forbidden by child-safety or block policy' })
  async startDirectConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartDirectConversationDto
  ) {
    const data = await this.messagesService.startDirectConversation(user.id, dto.recipient_id);
    return {
      success: true,
      data,
    };
  }

  @Post('conversations/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Send and persist a message (enforces membership and minor-safety policy)' })
  @ApiResponse({ status: 201, description: 'Message persisted' })
  @ApiResponse({ status: 403, description: 'Forbidden: non-participant or minor-safety restriction' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SendMessageDto,
    @Req() req?: Request
  ) {
    const token = this.extractBearerToken(req);
    const data = token
      ? await this.messagesService.sendMessage(user.id, conversationId, dto, token)
      : await this.messagesService.sendMessage(user.id, conversationId, dto);
    return {
      success: true,
      data,
    };
  }
}
