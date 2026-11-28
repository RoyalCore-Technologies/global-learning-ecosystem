import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { MessagesService } from './messages.service.js';
import { DatabaseService } from '../database/database.service.js';

describe('BLK-08: MessagesService Persistence & Authorization', () => {
  let service: MessagesService;
  let mockClient: any;

  beforeEach(() => {
    mockClient = {
      from: vi.fn(),
      rpc: vi.fn(),
    };
    const dbService = {
      getClient: vi.fn().mockReturnValue(mockClient),
    } as unknown as DatabaseService;

    service = new MessagesService(dbService);
  });

  it('lists only conversations owned/joined by authenticated user', async () => {
    const eqMock = vi.fn().mockReturnValue({
      order: vi.fn().mockReturnValue({
        range: vi.fn().mockResolvedValue({
          data: [{ conversation_id: 'conv-1', conversation: { id: 'conv-1', title: 'Study Group' } }],
          count: 1,
          error: null,
        }),
      }),
    });

    mockClient.from.mockReturnValue({
      select: vi.fn().mockReturnValue({ eq: eqMock }),
    });

    const res = await service.listConversations('user-1');
    expect(eqMock).toHaveBeenCalledWith('user_id', 'user-1');
    expect(res.data).toHaveLength(1);
    expect(res.total).toBe(1);
  });

  it('rejects non-participants from reading or sending messages (cross-user isolation)', async () => {
    mockClient.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
    });

    await expect(service.getConversationMessages('attacker-user', 'conv-1')).rejects.toThrow(
      ForbiddenException
    );
    await expect(
      service.sendMessage('attacker-user', 'conv-1', { content: 'Hello' })
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects message send when can_post_in_conversation returns false (minor-safety/block)', async () => {
    mockClient.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'part-1' }, error: null }),
          }),
        }),
      }),
    });
    mockClient.rpc.mockResolvedValue({ data: false, error: null });

    await expect(
      service.sendMessage('adult-user', 'conv-minor', { content: 'Unauthorized DM' })
    ).rejects.toThrow(ForbiddenException);
    expect(mockClient.rpc).toHaveBeenCalledWith('can_post_in_conversation', {
      p_conversation_id: 'conv-minor',
      p_sender_id: 'adult-user',
    });
  });

  it('persists message with server-verified sender_id when participant and safety checks pass', async () => {
    const insertMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: 'msg-100',
            conversation_id: 'conv-1',
            sender_id: 'user-1',
            content: 'Verified proof step',
          },
          error: null,
        }),
      }),
    });

    mockClient.from.mockImplementation((table: string) => {
      if (table === 'conversation_participants') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'part-1' }, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'messages') {
        return { insert: insertMock };
      }
      return {};
    });
    mockClient.rpc.mockResolvedValue({ data: true, error: null });

    const created = await service.sendMessage('user-1', 'conv-1', {
      content: '  Verified proof step  ',
    });
    expect(created.id).toBe('msg-100');
    expect(insertMock).toHaveBeenCalledWith({
      conversation_id: 'conv-1',
      sender_id: 'user-1',
      content: 'Verified proof step',
    });
  });

  it('throws InternalServerErrorException on database failure rather than returning fake success', async () => {
    mockClient.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockReturnValue({
            range: vi.fn().mockResolvedValue({ data: null, count: 0, error: { message: 'DB down' } }),
          }),
        }),
      }),
    });

    await expect(service.listConversations('user-1')).rejects.toThrow(
      InternalServerErrorException
    );
  });
});
