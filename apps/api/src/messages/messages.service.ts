import {
  Injectable,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import type { SendMessageDto } from './dto/send-message.dto.js';

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async listConversations(userId: string, page = 1, limit = 20) {
    const client = this.databaseService.getClient();
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const from = (safePage - 1) * safeLimit;
    const to = from + safeLimit - 1;

    const { data, count, error } = await client
      .from('conversation_participants')
      .select(
        'conversation_id, last_read_at, conversation:conversation_id(id, type, title, updated_at, created_at)',
        { count: 'exact' }
      )
      .eq('user_id', userId)
      .order('joined_at', { ascending: false })
      .range(from, to);

    if (error) {
      this.logger.error(`Failed to list conversations: ${error.message}`);
      throw new InternalServerErrorException('Failed to retrieve conversations.');
    }

    return {
      data: data || [],
      total: count || 0,
      page: safePage,
      limit: safeLimit,
    };
  }

  private async assertParticipant(userId: string, conversationId: string): Promise<void> {
    const client = this.databaseService.getClient();
    const { data, error } = await client
      .from('conversation_participants')
      .select('id')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      this.logger.error(`Failed to verify conversation membership: ${error.message}`);
      throw new InternalServerErrorException('Failed to verify conversation membership.');
    }

    if (!data) {
      throw new ForbiddenException('Access Denied: You are not a participant in this conversation.');
    }
  }

  async getConversationMessages(userId: string, conversationId: string, page = 1, limit = 50) {
    await this.assertParticipant(userId, conversationId);

    const client = this.databaseService.getClient();
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const from = (safePage - 1) * safeLimit;
    const to = from + safeLimit - 1;

    const { data, count, error } = await client
      .from('messages')
      .select('id, conversation_id, sender_id, content, is_edited, created_at, updated_at', {
        count: 'exact',
      })
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .range(from, to);

    if (error) {
      this.logger.error(`Failed to load messages: ${error.message}`);
      throw new InternalServerErrorException('Failed to retrieve messages.');
    }

    return {
      data: data || [],
      total: count || 0,
      page: safePage,
      limit: safeLimit,
    };
  }

  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    await this.assertParticipant(userId, conversationId);

    const client = this.databaseService.getClient();
    const { data: canPost, error: safetyErr } = await client.rpc('can_post_in_conversation', {
      p_conversation_id: conversationId,
      p_sender_id: userId,
    });

    if (safetyErr) {
      this.logger.error(`Safety check failed for conversation ${conversationId}: ${safetyErr.message}`);
      throw new InternalServerErrorException('Unable to verify messaging safety policy.');
    }

    if (canPost !== true) {
      throw new ForbiddenException(
        'Messaging restricted by child-safety, privacy, or block policy.'
      );
    }

    const { data: message, error: insertErr } = await client
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        content: dto.content.trim(),
      })
      .select('id, conversation_id, sender_id, content, is_edited, created_at, updated_at')
      .single();

    if (insertErr || !message) {
      this.logger.error(`Failed to persist message: ${insertErr?.message}`);
      throw new InternalServerErrorException('Failed to send message.');
    }

    return message;
  }
}
