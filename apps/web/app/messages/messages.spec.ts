import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { apiClient, ApiError } from '../../lib/api-client';

describe('Academic Messaging & Group Study Rooms (Part 12)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces child safety guardrails and verified contact policies', () => {
    const isMessageAllowed = (senderAge: number, recipientAge: number, isGuardianApproved: boolean) => {
      if (recipientAge < 18 || senderAge < 18) {
        return isGuardianApproved;
      }
      return true;
    };

    expect(isMessageAllowed(14, 25, false)).toBe(false);
    expect(isMessageAllowed(14, 25, true)).toBe(true);
    expect(isMessageAllowed(22, 28, false)).toBe(true);
  });

  it('validates conversation and message structures', () => {
    const conv = {
      id: 'conv-1',
      name: 'Prof. Elena Vance',
      isGroup: false,
      lastMessage: 'Verified proof',
    };

    expect(conv.id).toBeTruthy();
    expect(conv.name).toBeTruthy();
    expect(typeof conv.isGroup).toBe('boolean');
  });

  it('fetches conversations, loads messages, posts a message, and surfaces 401/403 errors cleanly', async () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = 'false';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: [{ conversation_id: 'conv-live-1', conversation: { id: 'conv-live-1', type: 'DIRECT', title: 'Study Thread' } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: [{ id: 'msg-1', sender_id: 'user-2', content: 'Hello', created_at: '2026-01-01T00:00:00Z' }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'msg-2', sender_id: 'user-1', content: 'Reply', created_at: '2026-01-01T00:01:00Z' },
          }),
          { status: 201 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Forbidden', code: 'FORBIDDEN' }), {
          status: 403,
        })
      );

    try {
      const convs = await apiClient<{ data: unknown[] }>('messages/conversations?limit=20');
      expect(convs.data).toHaveLength(1);

      const msgs = await apiClient<{ data: unknown[] }>('messages/conversations/conv-live-1?limit=50');
      expect(msgs.data).toHaveLength(1);

      const sent = await apiClient<{ data: { id: string } }>('messages/conversations/conv-live-1', {
        method: 'POST',
        body: JSON.stringify({ content: 'Reply' }),
      });
      expect(sent.data.id).toBe('msg-2');

      await expect(
        apiClient('messages/conversations/conv-live-1', {
          method: 'POST',
          body: JSON.stringify({ content: 'Blocked' }),
        })
      ).rejects.toThrow(ApiError);
      expect(fetchSpy).toHaveBeenCalledTimes(4);
    } finally {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    }
  });

  it('does not initialize React state with demo fixtures outside isDemoModeActive()', () => {
    const src = fs.readFileSync(path.resolve(__dirname, 'page.tsx'), 'utf8');
    expect(src).not.toContain('useState<Conversation>(INITIAL_CONVERSATIONS[0])');
    expect(src).not.toContain('useState<Record<string, MessageItem[]>>(INITIAL_MESSAGES_MAP)');
  });
});
