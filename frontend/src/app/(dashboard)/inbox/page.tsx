'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { Send, CheckCheck, Bot, Sparkles, MessageSquare, RefreshCw } from 'lucide-react';
import {
  listConversations,
  getConversation,
  sendMessage,
  resolveConversation,
  syncConversations,
  suggestReply,
  type Conversation,
  type Message,
  type Platform,
} from '@/lib/conversations';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type Tab = 'needs-reply' | 'all' | 'resolved';

const PLATFORM_LABEL: Record<Platform, string> = {
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
  WHATSAPP: 'WhatsApp',
};

const PLATFORM_COLOR: Record<Platform, string> = {
  FACEBOOK: 'bg-blue-100 text-blue-700',
  INSTAGRAM: 'bg-pink-100 text-pink-700',
  WHATSAPP: 'bg-green-100 text-green-700',
};

const TAB_FILTERS: Record<Tab, { escalated?: boolean; unread?: boolean }> = {
  'needs-reply': { escalated: true },
  all: {},
  resolved: { escalated: false, unread: false },
};

function timeAgo(iso: string) {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return '';
  }
}

function lastPreview(conv: Conversation): string {
  const last = conv.messages[0];
  if (!last) return 'No messages';
  const prefix = last.direction === 'OUT' ? 'You: ' : '';
  return prefix + last.content.slice(0, 80) + (last.content.length > 80 ? '…' : '');
}

function ConversationItem({
  conv,
  selected,
  onClick,
}: {
  conv: Conversation;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full text-left px-4 py-3 border-b transition-colors',
        selected ? 'bg-accent' : 'hover:bg-muted/50',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {conv.unread && (
            <span className="shrink-0 h-2 w-2 rounded-full bg-primary mt-0.5" />
          )}
          <span className="font-medium text-sm truncate">
            {conv.contactName ?? conv.externalContactId}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={cn(
              'text-[10px] font-medium px-1.5 py-0.5 rounded-full',
              PLATFORM_COLOR[conv.platform],
            )}
          >
            {PLATFORM_LABEL[conv.platform]}
          </span>
          <span className="text-[11px] text-muted-foreground whitespace-nowrap">
            {timeAgo(conv.lastMessageAt)}
          </span>
        </div>
      </div>
      <p className="text-xs text-muted-foreground mt-0.5 truncate pl-3.5">{lastPreview(conv)}</p>
    </button>
  );
}

function MessageBubble({ msg }: { msg: Message }) {
  const isOut = msg.direction === 'OUT';
  return (
    <div className={cn('flex flex-col gap-1 max-w-[75%]', isOut ? 'self-end items-end' : 'self-start items-start')}>
      {msg.aiGenerated && (
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <Bot className="h-3 w-3" />
          AI generated
        </span>
      )}
      <div
        className={cn(
          'rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap',
          isOut
            ? 'bg-primary text-primary-foreground rounded-br-sm'
            : 'bg-muted text-foreground rounded-bl-sm',
        )}
      >
        {msg.content}
      </div>
      <span className="text-[11px] text-muted-foreground">{timeAgo(msg.sentAt)}</span>
    </div>
  );
}

export default function InboxPage() {
  const [tab, setTab] = useState<Tab>('needs-reply');
  const [convList, setConvList] = useState<Conversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<Conversation | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await listConversations(TAB_FILTERS[tab]);
      setConvList(data);
    } catch {
      toast.error('Failed to load conversations');
    } finally {
      setLoadingList(false);
    }
  }, [tab]);

  useEffect(() => {
    setSelectedId(null);
    setThread(null);
    loadList();
  }, [loadList]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread?.messages]);

  async function openConversation(id: string) {
    setSelectedId(id);
    setLoadingThread(true);
    setThread(null);
    try {
      const data = await getConversation(id);
      setThread(data);
    } catch {
      toast.error('Failed to load conversation');
    } finally {
      setLoadingThread(false);
    }
  }

  async function handleSend(content: string) {
    if (!thread || !content.trim()) return;
    setSending(true);
    try {
      const msg = await sendMessage(thread.id, content.trim());
      setThread((prev) =>
        prev ? { ...prev, messages: [...prev.messages, msg] } : prev,
      );
      setReplyText('');
    } catch {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const result = await syncConversations();
      if (result.synced > 0) {
        toast.success(`Synced ${result.synced} messages from Meta`);
        await loadList();
      } else {
        toast.info('No new messages to sync');
      }
      if (result.errors.length > 0) {
        toast.error(`Sync errors: ${result.errors.join(', ')}`);
      }
    } catch {
      toast.error('Sync failed — check backend logs');
    } finally {
      setSyncing(false);
    }
  }

  async function handleResolve() {
    if (!thread) return;
    setResolving(true);
    try {
      const updated = await resolveConversation(thread.id);
      toast.success('Conversation marked as resolved');
      setThread((prev) => (prev ? { ...prev, ...updated } : prev));
      setConvList((prev) => prev.filter((c) => c.id !== thread.id));
      setSelectedId(null);
      setThread(null);
    } catch {
      toast.error('Failed to resolve conversation');
    } finally {
      setResolving(false);
    }
  }

  async function handleSuggest() {
    if (!thread) return;
    setSuggesting(true);
    try {
      const suggestion = await suggestReply(thread.id);
      setReplyText(suggestion);
    } catch {
      toast.error('Failed to generate AI reply — check your OpenRouter API key in Settings');
    } finally {
      setSuggesting(false);
    }
  }

  // Find unsent AI draft — OUT message with aiGenerated=true that may serve as suggestion
  const suggestedReply = thread?.escalated
    ? thread.messages.filter((m) => m.direction === 'OUT' && m.aiGenerated).at(-1) ?? null
    : null;

  const TABS: { id: Tab; label: string }[] = [
    { id: 'needs-reply', label: 'Needs reply' },
    { id: 'all', label: 'All' },
    { id: 'resolved', label: 'Resolved' },
  ];

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* ── Left column: conversation list ─────────────────────────────────── */}
      <div className="flex flex-col w-80 shrink-0 border-r">
        {/* Header with sync */}
        <div className="flex items-center justify-between px-4 py-2 border-b">
          <span className="text-sm font-semibold">Inbox</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1.5 text-xs"
            onClick={handleSync}
            disabled={syncing}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
            {syncing ? 'Syncing…' : 'Sync'}
          </Button>
        </div>
        {/* Tabs */}
        <div className="flex border-b">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                'flex-1 py-2.5 text-xs font-medium transition-colors',
                tab === id
                  ? 'border-b-2 border-primary text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loadingList ? (
            <p className="p-4 text-sm text-muted-foreground">Loading…</p>
          ) : convList.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2 text-muted-foreground">
              <MessageSquare className="h-8 w-8 opacity-30" />
              <p className="text-sm">No conversations</p>
            </div>
          ) : (
            convList.map((conv) => (
              <ConversationItem
                key={conv.id}
                conv={conv}
                selected={conv.id === selectedId}
                onClick={() => openConversation(conv.id)}
              />
            ))
          )}
        </div>
      </div>

      {/* ── Right column: thread view ───────────────────────────────────────── */}
      <div className="flex flex-1 flex-col min-w-0">
        {!selectedId ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
            <MessageSquare className="h-10 w-10 opacity-20" />
            <p className="text-sm">Select a conversation</p>
          </div>
        ) : loadingThread ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-muted-foreground">Loading thread…</p>
          </div>
        ) : thread ? (
          <>
            {/* Thread header */}
            <div className="flex items-center justify-between px-5 py-3 border-b">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-sm truncate">
                  {thread.contactName ?? thread.externalContactId}
                </span>
                <span
                  className={cn(
                    'text-[10px] font-medium px-1.5 py-0.5 rounded-full shrink-0',
                    PLATFORM_COLOR[thread.platform],
                  )}
                >
                  {PLATFORM_LABEL[thread.platform]}
                </span>
                {thread.escalated && (
                  <Badge variant="destructive" className="text-[10px] shrink-0">
                    Needs reply
                  </Badge>
                )}
              </div>
              {thread.escalated && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleResolve}
                  disabled={resolving}
                  className="shrink-0 gap-1.5 text-xs"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark resolved
                </Button>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
              {thread.messages.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center mt-8">No messages yet</p>
              ) : (
                thread.messages.map((msg) => <MessageBubble key={msg.id} msg={msg} />)
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Suggested reply (escalated conversations with an AI draft) */}
            {suggestedReply && (
              <div className="mx-5 mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <div className="flex items-center gap-1.5 mb-1.5 text-amber-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="text-xs font-medium">Suggested reply</span>
                </div>
                <p className="text-xs text-amber-900 mb-2">{suggestedReply.content}</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-amber-300 text-amber-800 hover:bg-amber-100"
                  disabled={sending}
                  onClick={() => handleSend(suggestedReply.content)}
                >
                  Send this
                </Button>
              </div>
            )}

            {/* Escalation reason hint */}
            {thread.escalated && thread.escalatedReason && !suggestedReply && (
              <div className="mx-5 mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-xs text-amber-800">
                  <span className="font-medium">Escalation reason:</span> {thread.escalatedReason}
                </p>
              </div>
            )}

            {/* Reply input */}
            <div className="px-5 pb-4 flex gap-2 items-end">
              <div className="flex-1 flex flex-col gap-1.5">
                <Textarea
                  placeholder="Type a reply…"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(replyText);
                    }
                  }}
                  rows={3}
                  className="resize-none text-sm"
                  disabled={sending}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="self-start gap-1.5 text-xs h-7"
                  onClick={handleSuggest}
                  disabled={suggesting || sending}
                >
                  <Sparkles className={cn('h-3.5 w-3.5', suggesting && 'animate-pulse')} />
                  {suggesting ? 'Generating…' : 'AI suggest'}
                </Button>
              </div>
              <Button
                size="icon"
                onClick={() => handleSend(replyText)}
                disabled={!replyText.trim() || sending}
                className="shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
