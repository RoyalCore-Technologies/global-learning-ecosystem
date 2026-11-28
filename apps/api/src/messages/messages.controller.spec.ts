import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { MessagesController } from './messages.controller.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

describe('MessagesController Security & Validation', () => {
  it('enforces JwtAuthGuard at the controller class level', () => {
    const guards = Reflect.getMetadata('__guards__', MessagesController);
    expect(guards).toBeDefined();
    expect(guards).toContain(JwtAuthGuard);
  });

  it('derives sender identity exclusively from @CurrentUser() and forwards to MessagesService', async () => {
    const mockService = {
      listConversations: vi.fn().mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 }),
      getConversationMessages: vi.fn().mockResolvedValue({ data: [], total: 0, page: 1, limit: 50 }),
      sendMessage: vi.fn().mockResolvedValue({ id: 'msg-1', sender_id: 'auth-user-1', content: 'Hi' }),
    };

    const controller = new MessagesController(mockService as any);
    const user = { id: 'auth-user-1', email: 'a@b.com', role: 'LEARNER' } as any;
    const convId = '20000000-0000-0000-0000-000000000001';

    await controller.listConversations(user, 1, 20);
    expect(mockService.listConversations).toHaveBeenCalledWith('auth-user-1', 1, 20);

    await controller.getMessages(convId, user, 1, 50);
    expect(mockService.getConversationMessages).toHaveBeenCalledWith('auth-user-1', convId, 1, 50);

    await controller.sendMessage(convId, user, { content: 'Hi' });
    expect(mockService.sendMessage).toHaveBeenCalledWith('auth-user-1', convId, { content: 'Hi' });
  });

  it('rejects malformed non-UUID conversation IDs via ParseUUIDPipe', async () => {
    const pipe = new ParseUUIDPipe();
    await expect(
      pipe.transform('not-a-uuid', { type: 'param', data: 'id' })
    ).rejects.toThrow(BadRequestException);
  });
});
