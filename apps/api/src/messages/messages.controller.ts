import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
  ParseUUIDPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MessagesService } from './messages.service.js';
import { SendMessageDto } from './dto/send-message.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

@ApiTags('Direct & Group Messaging')
@Controller('messages')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get('conversations')
  @ApiOperation({ summary: 'List authenticated user conversations' })
  @ApiResponse({ status: 200, description: 'Conversations retrieved' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number
  ) {
    const result = await this.messagesService.listConversations(user.id, page, limit);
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
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number
  ) {
    const result = await this.messagesService.getConversationMessages(
      user.id,
      conversationId,
      page,
      limit
    );
    return {
      success: true,
      ...result,
    };
  }

  @Post('conversations/:id')
  @ApiOperation({ summary: 'Send and persist a message (enforces membership and minor-safety policy)' })
  @ApiResponse({ status: 201, description: 'Message persisted' })
  @ApiResponse({ status: 403, description: 'Forbidden: non-participant or minor-safety restriction' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SendMessageDto
  ) {
    const data = await this.messagesService.sendMessage(user.id, conversationId, dto);
    return {
      success: true,
      data,
    };
  }
}
