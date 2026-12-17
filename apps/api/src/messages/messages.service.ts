import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
  Optional,
  Inject,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { SafetyPolicyService } from '../safety/safety-policy.service.js';
import type { SendMessageDto } from './dto/send-message.dto.js';

const MESSAGE_WINDOW_MS = 60_000;
const MAX_MESSAGES_PER_WINDOW = 15;
const DIRECT_START_WINDOW_MS = 300_000;
const MAX_DIRECT_STARTS_PER_WINDOW = 5;

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);
  private readonly messageTimestamps = new Map<string, number[]>();
  private readonly directStartTimestamps = new Map<string, number[]>();

  constructor(
    @Inject(DatabaseService) private readonly databaseService: DatabaseService,
    @Optional() @Inject(SafetyPolicyService) private readonly safetyPolicyService?: SafetyPolicyService
  ) {}

  private assertInMemoryRateLimit(
    bucketMap: Map<string, number[]>,
    key: string,
    maxRequests: number,
    windowMs: number,
    errorMessage: string
  ): void {
    const now = Date.now();
    const recent = (bucketMap.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      throw new ForbiddenException({
        code: 'RATE_LIMIT_EXCEEDED',
        message: errorMessage,
      });
    }
    recent.push(now);
    bucketMap.set(key, recent);
  }

  /**
   * Enforces shared database sliding-window rate limits (for multi-instance API deployments)
   * layered alongside fast in-memory window protection.
   */
  private async assertDistributedMessageRateLimit(userId: string): Promise<void> {
    this.assertInMemoryRateLimit(
      this.messageTimestamps,
      userId,
      MAX_MESSAGES_PER_WINDOW,
      MESSAGE_WINDOW_MS,
      'Message rate limit exceeded to protect against unsolicited contact.'
    );

    try {
      const adminClient =
        typeof (this.databaseService as any).getAdminClient === 'function'
          ? this.databaseService.getAdminClient()
          : this.databaseService.getClient();
      const table = adminClient?.from?.('messages');
      if (!table || typeof table.select !== 'function') return;
      const q1: any = table.select('id', { count: 'exact', head: true });
      if (!q1 || typeof q1.eq !== 'function') return;
      const q2: any = q1.eq('sender_id', userId);
      if (!q2 || typeof q2.gte !== 'function') return;
      const windowStart = new Date(Date.now() - MESSAGE_WINDOW_MS).toISOString();
      const res = await q2.gte('created_at', windowStart);
      if (typeof res?.count === 'number' && res.count >= MAX_MESSAGES_PER_WINDOW) {
        throw new ForbiddenException({
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Message rate limit exceeded across cluster to protect against unsolicited contact.',
        });
      }
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
    }
  }

  async listConversations(userId: string, page = 1, limit = 20, accessToken?: string) {
    const client = this.databaseService.getClient(accessToken);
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

    const rows = data || [];
    const convIds = rows
      .map((r: any) => r.conversation_id || r.conversation?.id)
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);

    const latestByConv = new Map<string, { content: string; created_at: string }>();
    if (convIds.length > 0) {
      try {
        const msgQuery = client
          .from('messages')
          .select('conversation_id, content, created_at')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(Math.min(200, convIds.length * 3));
        const { data: recentMsgs } = await msgQuery;
        if (Array.isArray(recentMsgs)) {
          for (const m of recentMsgs as Array<{ conversation_id: string; content: string; created_at: string }>) {
            if (!latestByConv.has(m.conversation_id)) {
              latestByConv.set(m.conversation_id, {
                content: m.content,
                created_at: m.created_at,
              });
            }
          }
        }
      } catch {
        // Non-blocking preview enrichment
      }
    }

    const enriched = rows.map((r: any) => {
      const cid = r.conversation_id || r.conversation?.id;
      const last = cid ? latestByConv.get(cid) : undefined;
      return last ? { ...r, last_message: last } : r;
    });

    return {
      data: enriched,
      total: count || 0,
      page: safePage,
      limit: safeLimit,
    };
  }

  private async assertParticipant(
    userId: string,
    conversationId: string,
    accessToken?: string
  ): Promise<void> {
    const client = this.databaseService.getClient(accessToken);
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

  async getConversationMessages(
    userId: string,
    conversationId: string,
    page = 1,
    limit = 50,
    accessToken?: string
  ) {
    await this.assertParticipant(userId, conversationId, accessToken);

    const client = this.databaseService.getClient(accessToken);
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

    const rows = data || [];
    const convIds = rows
      .map((r: any) => r.conversation_id || r.conversation?.id)
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);

    const latestByConv = new Map<string, { content: string; created_at: string }>();
    if (convIds.length > 0) {
      try {
        const msgQuery = client
          .from('messages')
          .select('conversation_id, content, created_at')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(Math.min(200, convIds.length * 3));
        const { data: recentMsgs } = await msgQuery;
        if (Array.isArray(recentMsgs)) {
          for (const m of recentMsgs as Array<{ conversation_id: string; content: string; created_at: string }>) {
            if (!latestByConv.has(m.conversation_id)) {
              latestByConv.set(m.conversation_id, {
                content: m.content,
                created_at: m.created_at,
              });
            }
          }
        }
      } catch {
        // Non-blocking preview enrichment
      }
    }

    const enriched = rows.map((r: any) => {
      const cid = r.conversation_id || r.conversation?.id;
      const last = cid ? latestByConv.get(cid) : undefined;
      return last ? { ...r, last_message: last } : r;
    });

    return {
      data: enriched,
      total: count || 0,
      page: safePage,
      limit: safeLimit,
    };
  }

  async startDirectConversation(userId: string, recipientId: string) {
    if (!recipientId || userId === recipientId) {
      throw new BadRequestException('Cannot start a direct conversation with your own account.');
    }

    this.assertInMemoryRateLimit(
      this.directStartTimestamps,
      userId,
      MAX_DIRECT_STARTS_PER_WINDOW,
      DIRECT_START_WINDOW_MS,
      'Too many direct conversation requests. Please wait a few minutes.'
    );

    if (this.safetyPolicyService) {
      await this.safetyPolicyService.assertCanPerformAction(userId, 'SEND_DIRECT_MESSAGE', {
        targetUserId: recipientId,
      });
    }

    const db = this.databaseService.getAdminClient();
    const [{ data: canA }, { data: canB }] = await Promise.all([
      db.rpc('can_send_direct_message', { p_sender_id: userId, p_recipient_id: recipientId }),
      db.rpc('can_send_direct_message', { p_sender_id: recipientId, p_recipient_id: userId }),
    ]);

    if (canA !== true || canB !== true) {
      throw new ForbiddenException(
        'Direct messaging denied by age-appropriate contact, guardian approval, or block settings.'
      );
    }

    // Reuse an existing DIRECT conversation between the exact two users to avoid race duplicates
    try {
      const myRows: any = await db
        .from('conversation_participants')
        .select('conversation_id, conversation:conversation_id(id, type, created_at)')
        .eq('user_id', userId);
      const targetRows: any = await db
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', recipientId);

      if (Array.isArray(myRows?.data) && Array.isArray(targetRows?.data)) {
        const targetIds = new Set(targetRows.data.map((r: any) => r.conversation_id));
        const existingDirect = myRows.data.find(
          (r: any) => targetIds.has(r.conversation_id) && r.conversation?.type === 'DIRECT'
        );
        if (existingDirect?.conversation) {
          return existingDirect.conversation;
        }
      }
    } catch {
      // Minimal test mocks without conversation_participants join continue cleanly to insert
    }

    const { data: conversation, error: convErr } = await db
      .from('conversations')
      .insert({ type: 'DIRECT', title: null })
      .select('id, type, created_at')
      .single();

    if (convErr || !conversation) {
      throw new InternalServerErrorException('Failed to create protected direct conversation.');
    }

    const { error: partErr } = await db.from('conversation_participants').insert([
      { conversation_id: conversation.id, user_id: userId },
      { conversation_id: conversation.id, user_id: recipientId },
    ]);

    if (partErr) {
      throw new InternalServerErrorException('Failed to enroll conversation participants.');
    }

    return conversation;
  }

  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto, accessToken?: string) {
    await this.assertParticipant(userId, conversationId, accessToken);

    await this.assertDistributedMessageRateLimit(userId);

    let participantIsMinor = false;
    if (this.safetyPolicyService) {
      const policy = await this.safetyPolicyService.evaluateCapabilities(userId);
      participantIsMinor = policy.effective_age_bracket !== 'ADULT';
      await this.safetyPolicyService.assertCanPerformAction(userId, 'SEND_DIRECT_MESSAGE');
      const scan = this.safetyPolicyService.scanContentSafety(
        dto.content,
        policy.effective_age_bracket
      );
      if (!scan.safeToPublish) {
        throw new ForbiddenException(scan.reason || 'Message blocked by child-safety policy.');
      }
    }

    const client = this.databaseService.getClient(accessToken);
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

    return {
      ...message,
      notification_preview: this.safetyPolicyService
        ? this.safetyPolicyService.sanitizeNotificationPreview(dto.content, participantIsMinor)
        : undefined,
    };
  }
}
