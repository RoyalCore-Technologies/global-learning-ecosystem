'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Send, Shield, Search, Lock, Sparkles, ArrowLeft } from 'lucide-react';

interface Conversation {
  id: string;
  name: string;
  avatarText: string;
  isOnline: boolean;
  isGroup: boolean;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
}

interface MessageItem {
  id: string;
  sender: string;
  isSelf: boolean;
  content: string;
  timestamp: string;
}

const DEMO_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-1',
    name: 'Prof. Elena Vance',
    avatarText: 'EV',
    isOnline: true,
    isGroup: false,
    lastMessage: 'Your proof on leader election timeouts has been verified. Great work!',
    timestamp: '10:24 AM',
    unreadCount: 0,
  },
  {
    id: 'conv-2',
    name: 'Computational Optics Research Table',
    avatarText: 'CO',
    isOnline: true,
    isGroup: true,
    lastMessage: 'Marcus: Let us review the Fourier transform slide before the session.',
    timestamp: 'Yesterday',
    unreadCount: 2,
  },
  {
    id: 'conv-3',
    name: 'Dr. Alan Turing',
    avatarText: 'AT',
    isOnline: false,
    isGroup: false,
    lastMessage: 'The halting problem proof review is scheduled for Monday.',
    timestamp: 'Nov 22',
    unreadCount: 0,
  },
];

const DEMO_MESSAGES_MAP: Record<string, MessageItem[]> = {
  'conv-1': [
    {
      id: 'msg-1-1',
      sender: 'Prof. Elena Vance',
      isSelf: false,
      content: 'I reviewed your assignment on Raft RPC quorum calculations.',
      timestamp: '10:20 AM',
    },
    {
      id: 'msg-1-2',
      sender: 'You',
      isSelf: true,
      content: 'Thank you Professor! Did the boundary check for split votes look sound?',
      timestamp: '10:22 AM',
    },
    {
      id: 'msg-1-3',
      sender: 'Prof. Elena Vance',
      isSelf: false,
      content: 'Your proof on leader election timeouts has been verified. Great work!',
      timestamp: '10:24 AM',
    },
  ],
  'conv-2': [
    {
      id: 'msg-2-1',
      sender: 'Marcus Chen',
      isSelf: false,
      content: 'Has everyone checked the new double-slit interference dataset?',
      timestamp: 'Yesterday 3:15 PM',
    },
  ],
  'conv-3': [
    {
      id: 'msg-3-1',
      sender: 'Dr. Alan Turing',
      isSelf: false,
      content: 'The halting problem proof review is scheduled for Monday.',
      timestamp: 'Nov 22, 2:30 PM',
    },
  ],
};

const STORAGE_KEY_CONVS = 'learnova_convs_v1';
const STORAGE_KEY_MSGS = 'learnova_msgs_v1';

export default function MessagesPage() {
  const { user } = useAuth();
  const { t, translateError, formatDate, formatTime } = useI18n();
  const [newDmRecipientId, setNewDmRecipientId] = useState('');
  const [showNewDm, setShowNewDm] = useState(false);
  const [startingDm, setStartingDm] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [messagesMap, setMessagesMap] = useState<Record<string, MessageItem[]>>({});
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(user?.id ?? null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  useEffect(() => {
    if (user?.id) {
      setCurrentUserId(user.id);
    }
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    async function loadChannels() {
      setLoading(true);
      setErrorMsg(null);
      setIsUnauthorized(false);

      if (isDemoModeActive()) {
        try {
          const savedConvs = sessionStorage.getItem(STORAGE_KEY_CONVS);
          const savedMsgs = sessionStorage.getItem(STORAGE_KEY_MSGS);
          const convs: Conversation[] = savedConvs ? JSON.parse(savedConvs) : DEMO_CONVERSATIONS;
          if (active) {
            setConversations(convs);
            if (convs.length > 0) setSelectedConv(convs[0]);
            setMessagesMap(savedMsgs ? JSON.parse(savedMsgs) : DEMO_MESSAGES_MAP);
          }
        } catch {
          if (active) {
            setConversations(DEMO_CONVERSATIONS);
            setSelectedConv(DEMO_CONVERSATIONS[0]);
            setMessagesMap(DEMO_MESSAGES_MAP);
          }
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        interface RawConversation {
          id?: string;
          conversation_id?: string;
          title?: string;
          type?: string;
          updated_at?: string;
          conversation?: {
            id?: string;
            title?: string;
            type?: string;
            updated_at?: string;
          };
          last_message?: {
            content?: string;
            created_at?: string;
          };
        }
        const [convResult, profileResult] = await Promise.allSettled([
          apiClient<RawConversation[]>('messages/conversations?limit=20'),
          apiClient<{ id?: string }>('profiles/me'),
        ]);
        if (profileResult.status === 'fulfilled' && active) {
          const profileData = profileResult.value.data;
          if (profileData?.id) setCurrentUserId(profileData.id);
        }
        if (convResult.status === 'rejected') {
          throw convResult.reason;
        }
        const res = convResult.value;
        const items = Array.isArray(res.data) ? res.data : [];
        const mapped: Conversation[] = items.map((row) => {
          const conv = row.conversation || row;
          const convId = conv.id || row.conversation_id || '';
          const title = conv.title || (conv.type === 'GROUP' ? t('messages.studyGroup') : t('messages.directMessage'));
          return {
            id: convId,
            name: title,
            avatarText: title.slice(0, 2).toUpperCase(),
            isOnline: false,
            isGroup: conv.type === 'GROUP',
            lastMessage: row.last_message?.content || t('messages.noMessagesYet'),
            timestamp: conv.updated_at ? formatDate(conv.updated_at) : t('common.active'),
            unreadCount: 0,
          };
        });
        if (active) {
          setConversations(mapped);
          if (mapped.length > 0) setSelectedConv(mapped[0]);
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
          setIsUnauthorized(true);
          setErrorMsg('Authentication required to access academic messaging.');
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load conversations.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadChannels();
    return () => {
      active = false;
    };
  }, [formatDate, t]);

  useEffect(() => {
    if (isDemoModeActive()) return;
    if (!selectedConv?.id || selectedConv.id.startsWith('conv-')) return;
    const convId = selectedConv.id;

    let active = true;
    async function loadMessages() {
      try {
        interface RawMessage {
          id: string;
          sender_id?: string;
          content: string;
          created_at?: string;
        }
        const res = await apiClient<RawMessage[]>(`messages/conversations/${convId}?limit=50`);
        const items = Array.isArray(res.data) ? res.data : [];
        const mapped: MessageItem[] = items.map((m) => ({
          id: m.id,
          sender:
            currentUserId && m.sender_id === currentUserId
              ? 'You'
              : m.sender_id || 'Participant',
          isSelf: Boolean(currentUserId && m.sender_id === currentUserId),
          content: m.content,
          timestamp: m.created_at
            ? formatTime(m.created_at)
            : '',
        }));
        if (active) {
          setMessagesMap((prev) => ({ ...prev, [convId]: mapped }));
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
          setIsUnauthorized(true);
          setErrorMsg('You are not authorized to view this conversation.');
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load messages.');
        }
      }
    }
    void loadMessages();
    return () => {
      active = false;
    };
  }, [selectedConv?.id, currentUserId, formatTime]);

  const saveState = (
    updatedConvs: Conversation[],
    updatedMsgs: Record<string, MessageItem[]>
  ) => {
    try {
      sessionStorage.setItem(STORAGE_KEY_CONVS, JSON.stringify(updatedConvs));
      sessionStorage.setItem(STORAGE_KEY_MSGS, JSON.stringify(updatedMsgs));
    } catch {
      // Ignore quota errors
    }
  };

  const currentMessages = selectedConv ? messagesMap[selectedConv.id] || [] : [];

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedConv || isSending) return;

    const userText = inputText.trim();

    if (!isDemoModeActive()) {
      setErrorMsg(null);
      setIsSending(true);
      try {
        const res = await apiClient<{ id?: string; content?: string; created_at?: string }>(
          `messages/conversations/${selectedConv.id}`,
          {
            method: 'POST',
            body: JSON.stringify({ content: userText }),
          }
        );
        const created = res.data || {};
        const newMsg: MessageItem = {
          id: created.id || `msg-${Date.now()}`,
          sender: 'You',
          isSelf: true,
          content: created.content || userText,
          timestamp: created.created_at
            ? formatTime(created.created_at)
            : 'Just now',
        };
        setMessagesMap((prev) => ({
          ...prev,
          [selectedConv.id]: [...(prev[selectedConv.id] || []), newMsg],
        }));
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedConv.id
              ? { ...c, lastMessage: newMsg.content, timestamp: 'Just now' }
              : c
          )
        );
        setInputText('');
      } catch (err) {
        if (err instanceof ApiError) {
          setErrorMsg(translateError(err.code, err.message));
        } else {
          setErrorMsg(translateError(undefined, err instanceof Error ? err.message : undefined));
        }
      } finally {
        setIsSending(false);
      }
      return;
    }

    const newMsg: MessageItem = {
      id: `msg-${Date.now()}`,
      sender: user?.displayName || 'You',
      isSelf: true,
      content: userText,
      timestamp: 'Just now',
    };

    const updatedCurrentList = [...currentMessages, newMsg];
    const updatedMap = {
      ...messagesMap,
      [selectedConv.id]: updatedCurrentList,
    };
    setMessagesMap(updatedMap);
    setInputText('');

    const updatedConvs = conversations.map((c) =>
      c.id === selectedConv.id ? { ...c, lastMessage: userText, timestamp: 'Just now' } : c
    );
    setConversations(updatedConvs);
    saveState(updatedConvs, updatedMap);

    setIsPeerTyping(true);
    setTimeout(() => {
      setIsPeerTyping(false);
      const replyContent =
        selectedConv.id === 'conv-1'
          ? 'Excellent point. I have logged that inquiry against the distributed systems seminar schedule.'
          : selectedConv.id === 'conv-2'
          ? 'Thanks — updating the shared study table notes with your observation.'
          : 'Acknowledged. Let us review this reduction step before our colloquium.';

      const peerMsg: MessageItem = {
        id: `peer-msg-${Date.now()}`,
        sender: selectedConv.name,
        isSelf: false,
        content: replyContent,
        timestamp: 'Just now',
      };

      setMessagesMap((prev) => {
        const finalList = [...(prev[selectedConv.id] || []), peerMsg];
        const finalMap = { ...prev, [selectedConv.id]: finalList };
        setConversations((prevConvs) => {
          const finalConvs = prevConvs.map((c) =>
            c.id === selectedConv.id
              ? { ...c, lastMessage: replyContent, timestamp: 'Just now' }
              : c
          );
          saveState(finalConvs, finalMap);
          return finalConvs;
        });
        return finalMap;
      });
    }, 900);
  };

  const handleStartDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const recipientId = newDmRecipientId.trim();
    if (!recipientId || startingDm) return;
    setErrorMsg(null);
    setStartingDm(true);
    try {
      const res = await apiClient<{ id?: string; title?: string }>('messages/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ recipient_id: recipientId }),
      });
      const convId = res.data?.id;
      if (convId) {
        const createdConv: Conversation = {
          id: convId,
          name: res.data?.title || t('messages.directMessage'),
          avatarText: 'DM',
          isOnline: false,
          isGroup: false,
          lastMessage: t('messages.noMessagesYet'),
          timestamp: t('common.active'),
          unreadCount: 0,
        };
        setConversations((prev) =>
          prev.some((c) => c.id === convId) ? prev : [createdConv, ...prev]
        );
        setSelectedConv(createdConv);
        setMobileShowThread(true);
        setNewDmRecipientId('');
        setShowNewDm(false);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(translateError(err.code, err.message));
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to start direct conversation.');
      }
    } finally {
      setStartingDm(false);
    }
  };

  const filteredConversations = conversations.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.lastMessage.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto h-[calc(100vh-11rem)] md:h-[calc(100vh-8rem)] flex flex-col space-y-4">
        {loading && (
          <div className="rounded-xl border border-surface-border bg-surface-card px-4 py-2 text-xs text-muted-foreground">
            Loading academic channels...
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className={`rounded-xl border px-4 py-2 text-xs ${
              isUnauthorized
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-200'
            }`}
          >
            {errorMsg}
          </div>
        )}

        <div className="p-3 rounded-xl bg-surface-card border border-surface-border flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-secondary">
          <div className="flex items-center gap-2 min-w-0">
            <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              <strong className="text-foreground">{t('messages.title')}:</strong>{' '}
              {t('messages.encryptedNotice')}
            </span>
          </div>
          <Badge variant="success" className="text-[10px]">
            RLS Protected
          </Badge>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 min-h-0">
          {/* Conversation List (hidden on mobile when viewing an open thread) */}
          <Card
            className={`flex flex-col overflow-hidden ${
              mobileShowThread && selectedConv ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="p-3 border-b border-surface-border space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    aria-label={t('messages.searchPlaceholder')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('messages.searchPlaceholder')}
                    className="w-full h-9 ps-8 pe-3 rounded-xl bg-surface-elevated border border-surface-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                  />
                </div>
                {!isDemoModeActive() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowNewDm((v) => !v)}
                  >
                    New DM
                  </Button>
                )}
              </div>
              {showNewDm && !isDemoModeActive() && (
                <form onSubmit={handleStartDirectMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Recipient User UUID"
                    value={newDmRecipientId}
                    onChange={(e) => setNewDmRecipientId(e.target.value)}
                    placeholder="Recipient User UUID"
                    className="flex-1 h-8 px-2.5 rounded-lg bg-surface-elevated border border-surface-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                  />
                  <Button type="submit" size="sm" variant="primary" disabled={startingDm || !newDmRecipientId.trim()}>
                    {startingDm ? '...' : 'Start'}
                  </Button>
                </form>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-surface-border">
              {filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  {conversations.length === 0
                    ? 'No active conversations yet.'
                    : 'No conversations match your search.'}
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = conv.id === selectedConv?.id;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        setSelectedConv(conv);
                        setMobileShowThread(true);
                        if (conv.unreadCount > 0) {
                          setConversations((prev) =>
                            prev.map((c) => (c.id === conv.id ? { ...c, unreadCount: 0 } : c))
                          );
                        }
                      }}
                      className={`w-full text-start p-3.5 flex items-start gap-3 transition ${
                        isSelected
                          ? 'bg-blue-50 border-s-2 border-primary dark:bg-indigo-950/60'
                          : 'hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full bg-surface-subtle border border-surface-border flex items-center justify-center font-bold text-xs text-primary">
                          {conv.avatarText}
                        </div>
                        {conv.isOnline && (
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 absolute bottom-0 end-0 ring-2 ring-surface-card" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5 gap-2">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {conv.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {conv.timestamp}
                          </span>
                        </div>
                        <p dir="auto" className="text-[11px] text-muted-foreground truncate">
                          {conv.lastMessage}
                        </p>
                      </div>

                      {conv.unreadCount > 0 && (
                        <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* Active Chat Window */}
          <Card
            className={`md:col-span-2 flex flex-col overflow-hidden ${
              !mobileShowThread && selectedConv ? 'hidden md:flex' : 'flex'
            }`}
          >
            {!selectedConv ? (
              <div className="flex-1 flex items-center justify-center p-8 text-xs text-muted-foreground">
                {t('messages.emptyState')}
              </div>
            ) : (
              <>
                <div className="p-3.5 border-b border-surface-border flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      aria-label="Back to conversations"
                      className="md:hidden p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-subtle"
                    >
                      <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                    </button>
                    <div className="w-9 h-9 rounded-full bg-surface-subtle border border-surface-border flex items-center justify-center font-bold text-xs text-primary shrink-0">
                      {selectedConv.avatarText}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5 truncate">
                        <span className="truncate">{selectedConv.name}</span>
                        {selectedConv.isGroup && (
                          <Badge variant="secondary" className="text-[10px] shrink-0">
                            Group Table
                          </Badge>
                        )}
                      </h2>
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        {selectedConv.isOnline
                          ? 'Active Now · Academic Scholar'
                          : 'Verified Academic Channel'}
                      </span>
                    </div>
                  </div>

                  <span className="hidden sm:flex text-xs text-muted-foreground items-center gap-1 shrink-0">
                    <Lock className="w-3.5 h-3.5" /> Zero-Trust Verified
                  </span>
                </div>

                <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-surface-elevated/40">
                  {currentMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 px-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {msg.sender}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{msg.timestamp}</span>
                      </div>
                      <div
                        dir="auto"
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                          msg.isSelf
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-surface-card border border-surface-border text-foreground'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  ))}

                  {isPeerTyping && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground ps-1">
                      <Sparkles className="w-3.5 h-3.5 text-primary animate-pulse" />
                      <span>{selectedConv.name} is formulating a response...</span>
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-surface-border flex items-center gap-2 bg-surface-card"
                >
                  <input
                    type="text"
                    aria-label={t('messages.sendPlaceholder')}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={t('messages.sendPlaceholder')}
                    className="flex-1 h-10 px-3.5 rounded-xl bg-surface-elevated border border-surface-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={!inputText.trim() || isSending}
                    isLoading={isSending}
                    className="h-10 px-4"
                    aria-label={t('messages.sendAria')}
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
