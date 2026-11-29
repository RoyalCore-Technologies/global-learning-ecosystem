'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  MessageSquare,
  Send,
  Shield,
  Users,
  Search,
  CheckCheck,
  Lock,
  Sparkles,
  Info,
} from 'lucide-react';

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

const INITIAL_CONVERSATIONS: Conversation[] = [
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

const INITIAL_MESSAGES_MAP: Record<string, MessageItem[]> = {
  'conv-1': [
    {
      id: 'msg-1-1',
      sender: 'Prof. Elena Vance',
      isSelf: false,
      content: 'Alex, I reviewed your assignment on Raft RPC quorum calculations.',
      timestamp: '10:20 AM',
    },
    {
      id: 'msg-1-2',
      sender: 'Alex Rivera',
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
    {
      id: 'msg-2-2',
      sender: 'Dr. Priya Nair',
      isSelf: false,
      content: 'The phase-angle calculations look consistent with diffraction theory.',
      timestamp: 'Yesterday 3:45 PM',
    },
    {
      id: 'msg-2-3',
      sender: 'Marcus Chen',
      isSelf: false,
      content: 'Marcus: Let us review the Fourier transform slide before the session.',
      timestamp: 'Yesterday 4:00 PM',
    },
  ],
  'conv-3': [
    {
      id: 'msg-3-1',
      sender: 'Dr. Alan Turing',
      isSelf: false,
      content: 'The halting problem proof review is scheduled for Monday. Please prepare your diagonalization reduction.',
      timestamp: 'Nov 22, 2:30 PM',
    },
  ],
};

const STORAGE_KEY_CONVS = 'learnova_convs_v1';
const STORAGE_KEY_MSGS = 'learnova_msgs_v1';

export default function MessagesPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messagesMap, setMessagesMap] = useState<Record<string, MessageItem[]>>({});
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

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
          const convs: Conversation[] = savedConvs ? JSON.parse(savedConvs) : INITIAL_CONVERSATIONS;
          if (active) {
            setConversations(convs);
            if (convs.length > 0) setSelectedConv(convs[0]);
            setMessagesMap(savedMsgs ? JSON.parse(savedMsgs) : INITIAL_MESSAGES_MAP);
          }
        } catch {
          if (active) {
            setConversations(INITIAL_CONVERSATIONS);
            setSelectedConv(INITIAL_CONVERSATIONS[0]);
            setMessagesMap(INITIAL_MESSAGES_MAP);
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
          const title = conv.title || (conv.type === 'GROUP' ? 'Study Group' : 'Direct Message');
          return {
            id: convId,
            name: title,
            avatarText: title.slice(0, 2).toUpperCase(),
            isOnline: false,
            isGroup: conv.type === 'GROUP',
            lastMessage: 'Select conversation to load messages',
            timestamp: conv.updated_at ? new Date(conv.updated_at).toLocaleDateString() : 'Active',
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
    loadChannels();
    return () => {
      active = false;
    };
  }, []);

  // Load persisted messages when switching conversations in live API mode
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
          sender: currentUserId && m.sender_id === currentUserId ? 'You' : (m.sender_id || 'Participant'),
          isSelf: Boolean(currentUserId && m.sender_id === currentUserId),
          content: m.content,
          timestamp: m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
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
    loadMessages();
    return () => {
      active = false;
    };
  }, [selectedConv?.id]);

  // Save changes to sessionStorage
  const saveState = (updatedConvs: Conversation[], updatedMsgs: Record<string, MessageItem[]>) => {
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
        const res = await apiClient<{ id?: string; content?: string; created_at?: string }>(`messages/conversations/${selectedConv.id}`, {
          method: 'POST',
          body: JSON.stringify({ content: userText }),
        });
        const created = res.data || {};
        const newMsg: MessageItem = {
          id: created.id || `msg-${Date.now()}`,
          sender: 'You',
          isSelf: true,
          content: created.content || userText,
          timestamp: created.created_at
            ? new Date(created.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Just now',
        };
        setMessagesMap((prev) => ({
          ...prev,
          [selectedConv.id]: [...(prev[selectedConv.id] || []), newMsg],
        }));
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedConv.id ? { ...c, lastMessage: newMsg.content, timestamp: 'Just now' } : c
          )
        );
        setInputText('');
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
          setErrorMsg(err.message || 'You are not permitted to post in this conversation.');
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to send message.');
        }
      } finally {
        setIsSending(false);
      }
      return;
    }

    const newMsg: MessageItem = {
      id: `msg-${Date.now()}`,
      sender: 'Alex Rivera',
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

    // Update conversation last message in list
    const updatedConvs = conversations.map((c) =>
      c.id === selectedConv.id ? { ...c, lastMessage: userText, timestamp: 'Just now' } : c
    );
    setConversations(updatedConvs);
    saveState(updatedConvs, updatedMap);

    if (!isDemoModeActive()) {
      return;
    }

    // Simulate an intelligent peer reply after 1.2 seconds (Demo Mode only)
    setIsPeerTyping(true);
    setTimeout(() => {
      setIsPeerTyping(false);
      let replyContent = '';
      if (selectedConv.id === 'conv-1') {
        replyContent = `Excellent point, Alex. I have logged that inquiry against the distributed systems seminar schedule. Keep exploring the split-vote invariants!`;
      } else if (selectedConv.id === 'conv-2') {
        replyContent = `Thanks Alex, I am updating the shared whiteboard with your observation now.`;
      } else {
        replyContent = `Acknowledged. I will review the reduction step carefully before our Monday colloquium.`;
      }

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
            c.id === selectedConv.id ? { ...c, lastMessage: replyContent, timestamp: 'Just now' } : c
          );
          saveState(finalConvs, finalMap);
          return finalConvs;
        });
        return finalMap;
      });
    }, 1200);
  };

  const filteredConversations = conversations.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.lastMessage.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto h-[calc(100vh-140px)] flex flex-col space-y-4">
        {loading && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-2 text-xs text-slate-300">
            Loading academic channels...
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className={`rounded-lg border px-4 py-2 text-xs ${
              isUnauthorized
                ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
            }`}
          >
            {errorMsg}
          </div>
        )}
        {!loading && !errorMsg && conversations.length === 0 && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-400">
            No channels or conversations available yet.
          </div>
        )}
        {/* Child Safety & DPDP Boundary Notice */}
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Safe Academic Messaging</strong>: Direct communication adheres to strict child-safety protocols. Contact with minors requires verified guardian authorization.
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] bg-slate-800 text-emerald-400 border-emerald-500/40">
            Encrypted & Supervised
          </Badge>
        </div>

        {/* Messaging Layout: Conversations List (Left) + Chat Window (Right) */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 min-h-0">
          {/* Conversation List */}
          <Card className="flex flex-col border-slate-800 bg-slate-900/80 overflow-hidden">
            <div className="p-3 border-b border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search scholars & study groups..."
                  className="w-full h-8 ps-8 pe-3 rounded-lg bg-slate-800/60 border border-slate-700/80 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/40">
              {filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No conversations match your search.
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = conv.id === selectedConv?.id;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        setSelectedConv(conv);
                        if (conv.unreadCount > 0) {
                          setConversations((prev) =>
                            prev.map((c) => (c.id === conv.id ? { ...c, unreadCount: 0 } : c))
                          );
                        }
                      }}
                      className={`p-3.5 flex items-start gap-3 cursor-pointer transition ${
                        isSelected
                          ? 'bg-brand-indigo-950/60 border-s-2 border-brand-indigo-500'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-brand-indigo-300">
                          {conv.avatarText}
                        </div>
                        {conv.isOnline && (
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 absolute bottom-0 end-0 ring-2 ring-slate-900" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs font-semibold text-white truncate">{conv.name}</span>
                          <span className="text-[10px] text-slate-500">{conv.timestamp}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">{conv.lastMessage}</p>
                      </div>

                      {conv.unreadCount > 0 && (
                        <span className="w-4 h-4 rounded-full bg-brand-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {/* Active Chat Window */}
          <Card className="md:col-span-2 flex flex-col border-slate-800 bg-slate-900/80 overflow-hidden">
            {!selectedConv ? (
              <div className="flex-1 flex items-center justify-center p-8 text-xs text-slate-400">
                Select a conversation to view messages.
              </div>
            ) : (
              <>
            {/* Chat Header */}
            <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-brand-indigo-300">
                  {selectedConv.avatarText}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    {selectedConv.name}
                    {selectedConv.isGroup && (
                      <Badge variant="outline" className="text-[10px] bg-slate-800">
                        Group Table
                      </Badge>
                    )}
                  </h4>
                  <span className="text-[11px] text-emerald-400">
                    {selectedConv.isOnline ? 'Active Now • Academic Scholar' : 'Offline • Academic Scholar'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-slate-400">
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-slate-400" /> Zero-Trust Verified
                </span>
              </div>
            </div>

            {/* Messages Thread Body */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {currentMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1">
                    <span className="text-[11px] font-medium text-slate-400">{msg.sender}</span>
                    <span className="text-[10px] text-slate-400">{msg.timestamp}</span>
                  </div>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                      msg.isSelf
                        ? 'bg-brand-indigo-600 text-white rounded-br-xs'
                        : 'bg-slate-800 border border-slate-700/70 text-slate-200 rounded-bl-xs'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}

              {isPeerTyping && (
                <div className="flex items-center gap-2 text-xs text-slate-400 ps-1">
                  <Sparkles className="w-3.5 h-3.5 text-brand-indigo-400 animate-pulse" />
                  <span>{selectedConv.name} is formulating a peer response...</span>
                </div>
              )}
            </div>

            {/* Message Input Footer */}
            <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-800 flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={`Message ${selectedConv.name} with academic question or feedback...`}
                className="flex-1 h-10 px-3.5 rounded-xl bg-slate-800/80 border border-slate-700/80 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-indigo-500"
              />
              <Button type="submit" variant="primary" disabled={!inputText.trim() || isSending} className="h-10 px-4">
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
