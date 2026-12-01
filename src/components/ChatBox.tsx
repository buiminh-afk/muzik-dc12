'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Send, Terminal, HelpCircle, Smile, MessageSquare, Bell, X } from 'lucide-react';
import { RoomUser } from './UsersList';

export interface ChatMessage {
  id: string;
  username: string;
  text: string;
  timestamp: Date;
  isSystem?: boolean;
  isError?: boolean;
}

interface ChatBoxProps {
  messages: ChatMessage[];
  username: string;
  users: RoomUser[];
  onSendMessage: (text: string) => void;
  onCommand: (command: string, args: string) => void;
  onSendReaction?: (reaction: string) => void;
}

const COMMANDS = [
  { cmd: '/play', desc: 'Phát nhạc YouTube (link video, playlist hoặc từ khóa)' },
  { cmd: '/voteskip', desc: 'Bình chọn bỏ qua bài hát (vs)' },
  { cmd: '/pause', desc: 'Tạm dừng nhạc (Chủ phòng)' },
  { cmd: '/resume', desc: 'Tiếp tục phát nhạc (Chủ phòng)' },
  { cmd: '/clear', desc: 'Xóa sạch danh sách chờ (Chủ phòng)' },
  { cmd: '/queue', desc: 'Xem danh sách hàng đợi (q)' },
  { cmd: '/help', desc: 'Xem toàn bộ hướng dẫn lệnh' },
];

const ALLOWED_CMDS = [
  'play',
  'p',
  'voteskip',
  'vs',
  'pause',
  'resume',
  'unpause',
  'skip',
  'next',
  'clear',
  'queue',
  'q',
  'help',
];

const REACTION_OPTIONS = [
  { emoji: '❤️', label: 'Thả tim' },
  { emoji: '🔥', label: 'Cháy quá' },
  { emoji: '👍', label: 'Thích' },
  { emoji: '🎉', label: 'Chúc mừng' },
  { emoji: '😆', label: 'Haha' },
  { emoji: '🖕', label: 'Biểu cảm' },
];

const HELP_COMMANDS = [
  {
    cmd: '/play <link>',
    alias: '/p',
    desc: 'Phát video, cả playlist YouTube hoặc từ khóa vào hàng đợi.',
    dotClass: 'bg-accent',
  },
  {
    cmd: '/pause',
    desc: 'Tạm dừng phát nhạc trong phòng.',
    dotClass: 'bg-status-warn',
  },
  {
    cmd: '/resume',
    desc: 'Tiếp tục phát nhạc đang tạm dừng.',
    dotClass: 'bg-status-live',
  },
  {
    cmd: '/voteskip',
    alias: '/vs',
    desc: 'Bình chọn bỏ qua bài (60% đồng ý).',
    dotClass: 'bg-status-warn',
  },
  {
    cmd: '/clear',
    desc: 'Xóa toàn bộ các bài hát trong hàng đợi.',
    dotClass: 'bg-status-danger',
  },
  {
    cmd: '/queue',
    desc: 'Hiển thị danh sách các bài hát trong hàng chờ.',
    dotClass: 'bg-accent',
  },
  {
    cmd: '@username',
    desc: 'Nhắc đến ai đó trong chat.',
    dotClass: 'bg-accent',
  },
];

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatMessageTime = (timestamp: string | number | Date): string => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getMessageStyle = (msg: ChatMessage) => {
  if (msg.isError) {
    return 'bg-status-danger/10 border border-status-danger/30 text-status-danger p-2.5 rounded-xl text-center text-xs';
  }
  if (msg.isSystem) {
    return 'bg-accent-soft border border-line-subtle text-ink-primary p-2.5 rounded-xl text-center font-mono text-xs';
  }
  return '';
};

const getMentionContext = (
  value: string,
  cursor: number,
): { start: number; end: number; query: string } | null => {
  const beforeCursor = value.slice(0, cursor);
  const match = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/u);

  if (!match || match.index === undefined) {
    return null;
  }

  const token = match[0];
  const atOffset = token.lastIndexOf('@');
  const start = match.index + atOffset;

  return {
    start,
    end: cursor,
    query: match[1],
  };
};

interface ChatMessageListProps {
  messages: ChatMessage[];
  username: string;
  users: RoomUser[];
  mentionPattern: RegExp | null;
}

const ChatMessageList = React.memo(function ChatMessageList({
  messages,
  username,
  mentionPattern,
}: ChatMessageListProps) {
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    shouldAutoScrollRef.current = distanceFromBottom < 80;
  };

  useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    chatEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });
  }, [messages.length]);

  const renderMessageText = (text: string) => {
    if (!mentionPattern) {
      return <span>{text}</span>;
    }

    const parts = text.split(mentionPattern);

    return (
      <span>
        {parts.map((part, index) => {
          const isMention = part.startsWith('@');
          const isCurrentUser =
            part.localeCompare(`@${username}`, undefined, {
              sensitivity: 'accent',
            }) === 0 || part.toLowerCase() === '@all';

          if (!isMention) {
            return <span key={index}>{part}</span>;
          }

          return (
            <span
              key={index}
              className={
                isCurrentUser
                  ? 'font-semibold px-1 py-0.5 rounded bg-status-warn/20 text-status-warn'
                  : 'font-semibold px-1 py-0.5 rounded bg-accent-soft text-accent'
              }
            >
              {part}
            </span>
          );
        })}
      </span>
    );
  };

  return (
    <div
      ref={messagesContainerRef}
      onScroll={handleMessagesScroll}
      className="flex-1 min-h-0 overflow-y-auto flex flex-col mb-3 p-3 rounded-xl bg-elevated/40 border border-line-subtle"
    >
      {messages.length === 0 ? (
        <div className="m-auto py-6 text-center text-xs text-ink-muted">
          Chưa có tin nhắn nào.
        </div>
      ) : (
        messages.map((msg, index) => {
          const isSystem = msg.isSystem || msg.isError;
          const prevMsg = index > 0 ? messages[index - 1] : null;

          const isGrouped =
            prevMsg &&
            !isSystem &&
            !(prevMsg.isSystem || prevMsg.isError) &&
            msg.username === prevMsg.username &&
            new Date(msg.timestamp).getTime() -
              new Date(prevMsg.timestamp).getTime() <
              120000;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${getMessageStyle(msg)} ${
                isSystem ? 'my-1' : isGrouped ? 'mt-1' : 'mt-3'
              }`}
            >
              {!isSystem && !isGrouped && (
                <div className="flex items-baseline gap-2 mb-1 select-none">
                  <span className="font-semibold text-accent font-mono text-xs tracking-tight">
                    {msg.username}
                  </span>
                  <span className="text-ink-muted text-xs tabular-nums">
                    {formatMessageTime(msg.timestamp)}
                  </span>
                </div>
              )}

              <p
                className={
                  isSystem
                    ? 'leading-relaxed text-xs'
                    : 'text-sm text-ink-primary break-words whitespace-pre-wrap leading-snug'
                }
              >
                {isSystem ? msg.text : renderMessageText(msg.text)}
              </p>
            </div>
          );
        })
      )}
      <div ref={chatEndRef} />
    </div>
  );
});

interface ChatComposerProps {
  users: RoomUser[];
  username: string;
  onSendMessage: (text: string) => Promise<void> | void;
  onCommand: (command: string, args: string) => Promise<void> | void;
  onSendReaction?: (reaction: string) => void;
}

function ChatComposer({
  users,
  username,
  onSendMessage,
  onCommand,
  onSendReaction,
}: ChatComposerProps) {
  const [inputText, setInputText] = useState('');
  const [showReactions, setShowReactions] = useState(false);
  const [mentionSuggestions, setMentionSuggestions] = useState<string[]>([]);
  const [commandSuggestions, setCommandSuggestions] = useState<
    { cmd: string; desc: string }[]
  >([]);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const reactionContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showReactions) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        reactionContainerRef.current &&
        !reactionContainerRef.current.contains(event.target as Node)
      ) {
        setShowReactions(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowReactions(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showReactions]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const cursor = e.target.selectionStart ?? value.length;

    setInputText(value);

    if (value.startsWith('/') && !value.includes(' ')) {
      const query = value.toLowerCase();
      const filtered = COMMANDS.filter((command) =>
        command.cmd.toLowerCase().startsWith(query),
      );
      setCommandSuggestions(filtered);
      setMentionSuggestions([]);
      setSelectedSuggestionIndex(0);
      return;
    }

    setCommandSuggestions([]);

    const context = getMentionContext(value, cursor);

    if (!context) {
      setMentionSuggestions([]);
      setSelectedSuggestionIndex(0);
      return;
    }

    const query = context.query.toLowerCase();

    const suggestions = users
      .map((user) => user.username)
      .filter((name) => {
        const normalisedName = name.toLowerCase();
        return (
          name !== username &&
          name !== 'Server Feeder' &&
          normalisedName.startsWith(query)
        );
      });

    if ('all'.startsWith(query)) {
      suggestions.push('all');
    }

    setMentionSuggestions(suggestions);
    setSelectedSuggestionIndex(0);
  };

  const insertMention = (name: string) => {
    const input = inputRef.current;
    const cursor = input?.selectionStart ?? inputText.length;
    const context = getMentionContext(inputText, cursor);

    if (!context) return;

    const replacement = `@${name} `;
    const newText =
      inputText.slice(0, context.start) +
      replacement +
      inputText.slice(context.end);

    const nextCursor = context.start + replacement.length;

    setInputText(newText);
    setMentionSuggestions([]);
    setSelectedSuggestionIndex(0);

    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const insertCommand = (cmd: string) => {
    setInputText(cmd + ' ');
    setCommandSuggestions([]);
    setSelectedSuggestionIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hasCommand = commandSuggestions.length > 0;
    const hasMention = mentionSuggestions.length > 0;

    if (e.key === 'Escape') {
      if (hasCommand || hasMention) {
        e.preventDefault();
        setCommandSuggestions([]);
        setMentionSuggestions([]);
        setSelectedSuggestionIndex(0);
      } else if (showReactions) {
        e.preventDefault();
        setShowReactions(false);
      }
      return;
    }

    if (!hasCommand && !hasMention) return;

    const suggestionsLength = hasCommand
      ? commandSuggestions.length
      : mentionSuggestions.length;

    const safeIndex = Math.min(selectedSuggestionIndex, suggestionsLength - 1);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) =>
        Math.min(prev + 1, suggestionsLength - 1),
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      if (safeIndex < 0) return;
      if (hasCommand) {
        const suggestion = commandSuggestions[safeIndex];
        if (suggestion) insertCommand(suggestion.cmd);
      } else if (hasMention) {
        const suggestion = mentionSuggestions[safeIndex];
        if (suggestion) insertMention(suggestion);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || isSubmitting) return;

    setIsSubmitting(true);
    setMentionSuggestions([]);
    setCommandSuggestions([]);
    setSelectedSuggestionIndex(0);

    try {
      if (text.startsWith('/')) {
        const [rawCommand, ...argParts] = text.slice(1).split(/\s+/u);
        const command = rawCommand.toLowerCase();
        const args = argParts.join(' ');

        const commandExists = ALLOWED_CMDS.includes(command);

        if (commandExists) {
          await onCommand(command, args);
        } else {
          await onSendMessage(text);
        }
      } else {
        await onSendMessage(text);
      }
      setInputText('');
    } catch (err) {
      console.error('Lỗi khi gửi tin nhắn:', err);
    } finally {
      setIsSubmitting(false);
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
        }
      }, 0);
    }
  };

  const safeSuggestionIndex = Math.min(
    selectedSuggestionIndex,
    (commandSuggestions.length > 0
      ? commandSuggestions.length
      : mentionSuggestions.length) - 1,
  );

  return (
    <div className="relative shrink-0">
      {/* Command autocomplete dropdown */}
      {commandSuggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="Gợi ý lệnh"
          className="absolute bottom-full left-0 right-0 mb-2 z-50 bg-surface border border-line-strong rounded-xl shadow-xl p-1 max-h-60 overflow-y-auto"
        >
          {commandSuggestions.map((item, idx) => {
            const isSelected = idx === safeSuggestionIndex;
            return (
              <button
                key={item.cmd}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setSelectedSuggestionIndex(idx)}
                onClick={() => insertCommand(item.cmd)}
                className={`w-full text-left px-3 py-2 rounded-lg flex flex-col gap-0.5 transition-colors ${
                  isSelected
                    ? 'bg-accent-soft text-ink-primary'
                    : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                }`}
              >
                <div className="flex items-center gap-0.5 font-mono text-xs font-semibold text-accent">
                  <span>/</span>
                  <span>{item.cmd.slice(1)}</span>
                </div>
                <span className="text-xs text-ink-secondary">{item.desc}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Mention autocomplete dropdown */}
      {mentionSuggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="Gợi ý nhắc tên"
          className="absolute bottom-full left-0 right-0 mb-2 z-50 bg-surface border border-line-strong rounded-xl shadow-xl p-1 max-h-60 overflow-y-auto"
        >
          {mentionSuggestions.map((name, idx) => {
            const isSelected = idx === safeSuggestionIndex;
            return (
              <button
                key={name}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setSelectedSuggestionIndex(idx)}
                onClick={() => insertMention(name)}
                className={`w-full text-left px-3 py-2 rounded-lg flex items-center gap-1 font-mono text-sm transition-colors ${
                  isSelected
                    ? 'bg-accent-soft text-ink-primary'
                    : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                }`}
              >
                <span className="font-bold text-accent">@</span>
                <span className="font-semibold">{name}</span>
              </button>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2 items-center">
        <input
          ref={inputRef}
          type="text"
          aria-label="Nhập tin nhắn hoặc lệnh"
          placeholder="Gõ tin nhắn, lệnh /play, /vs... hoặc @tên"
          value={inputText}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          maxLength={200}
          className="flex-1 min-w-0 bg-elevated border border-line-subtle focus:border-accent rounded-xl h-10 px-3 text-sm text-ink-primary placeholder:text-ink-muted outline-none transition-colors"
        />

        {/* Reactions Popover */}
        <div ref={reactionContainerRef} className="relative shrink-0">
          <button
            type="button"
            aria-label="Mở danh sách biểu cảm"
            aria-expanded={showReactions}
            aria-haspopup="dialog"
            onClick={() => setShowReactions((prev) => !prev)}
            className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors ${
              showReactions
                ? 'bg-accent-soft border-accent/40 text-accent'
                : 'bg-elevated border-line-subtle hover:border-line-strong hover:bg-subtle text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Smile size={18} />
          </button>

          {showReactions && (
            <div
              role="dialog"
              aria-label="Chọn biểu cảm"
              className="absolute right-0 bottom-full mb-2 z-50 bg-surface border border-line-strong rounded-xl shadow-xl p-1.5 flex items-center gap-1"
            >
              {REACTION_OPTIONS.map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  aria-label={item.label}
                  onClick={() => {
                    onSendReaction?.(item.emoji);
                    setShowReactions(false);
                  }}
                  className="h-9 w-9 flex items-center justify-center rounded-lg text-lg hover:bg-elevated transition-colors"
                >
                  {item.emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          aria-label="Gửi tin nhắn"
          disabled={isSubmitting || !inputText.trim()}
          className="h-10 w-10 shrink-0 bg-accent hover:bg-accent-hover text-accent-fg rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}

// --- MAIN CHAT BOX COMPONENT ---
export default function ChatBox({
  messages,
  username,
  users,
  onSendMessage,
  onCommand,
  onSendReaction,
}: ChatBoxProps) {
  const [showHelp, setShowHelp] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'system'>('chat');
  const helpContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showHelp) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        helpContainerRef.current &&
        !helpContainerRef.current.contains(event.target as Node)
      ) {
        setShowHelp(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowHelp(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showHelp]);

  const mentionPattern = useMemo(() => {
    const names = users.map((user) => user.username).filter(Boolean);

    names.push('all');

    const uniqueNames = Array.from(new Set(names))
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp);

    if (uniqueNames.length === 0) return null;

    return new RegExp(`(@(?:${uniqueNames.join('|')}))`, 'giu');
  }, [users]);

  const filteredMessages = useMemo(() => {
    return messages.filter((msg) => {
      const isSystem =
        msg.isSystem || msg.isError || msg.username === 'Hệ thống';
      return activeTab === 'system' ? isSystem : !isSystem;
    });
  }, [messages, activeTab]);

  const chatCount = useMemo(
    () =>
      messages.filter(
        (m) => !(m.isSystem || m.isError || m.username === 'Hệ thống'),
      ).length,
    [messages],
  );

  const systemCount = useMemo(
    () =>
      messages.filter(
        (m) => m.isSystem || m.isError || m.username === 'Hệ thống',
      ).length,
    [messages],
  );

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      {/* Header + Help Popover */}
      <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal size={16} className="text-accent shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary truncate">
            Khung Chat &amp; Lệnh
          </span>
        </div>

        <div ref={helpContainerRef} className="relative shrink-0">
          <button
            type="button"
            aria-label="Xem hướng dẫn lệnh"
            aria-expanded={showHelp}
            aria-haspopup="dialog"
            onClick={() => setShowHelp((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium border transition-colors ${
              showHelp
                ? 'bg-accent-soft border-accent/40 text-accent'
                : 'bg-elevated/60 border-line-subtle text-ink-secondary hover:text-ink-primary hover:border-line-strong'
            }`}
          >
            <HelpCircle size={14} aria-hidden="true" />
            <span>Xem lệnh</span>
          </button>

          {showHelp && (
            <div
              role="dialog"
              aria-label="Danh sách lệnh trong phòng"
              className="absolute right-0 top-full mt-2 w-[300px] max-w-[calc(100vw-2rem)] z-50 bg-surface border border-line-strong rounded-xl shadow-xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-line-subtle bg-elevated/50">
                <h4 className="font-semibold text-xs flex items-center gap-1.5 text-ink-primary uppercase tracking-wider">
                  <Terminal size={13} className="text-accent" aria-hidden="true" />
                  <span>Danh sách lệnh trong phòng</span>
                </h4>
                <button
                  type="button"
                  aria-label="Đóng hướng dẫn lệnh"
                  onClick={() => setShowHelp(false)}
                  className="p-1 rounded-md text-ink-muted hover:text-ink-primary hover:bg-subtle transition-colors"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="p-3 max-h-[260px] overflow-y-auto flex flex-col gap-3">
                {HELP_COMMANDS.map((item) => (
                  <div key={item.cmd} className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.dotClass}`}
                        aria-hidden="true"
                      />
                      <code className="text-accent font-mono font-semibold text-xs">
                        {item.cmd}
                      </code>
                      {item.alias && (
                        <>
                          <span className="text-ink-muted text-xs">hoặc</span>
                          <code className="text-accent font-mono font-semibold text-xs">
                            {item.alias}
                          </code>
                        </>
                      )}
                    </div>
                    <p className="text-ink-secondary pl-3.5 text-xs leading-snug">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Phân loại tin nhắn"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-elevated border border-line-subtle mb-2.5 shrink-0"
      >
        <button
          id="chat-tab-chat"
          type="button"
          role="tab"
          aria-selected={activeTab === 'chat'}
          aria-controls="chat-tabpanel-messages"
          onClick={() => setActiveTab('chat')}
          className={`flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium transition-colors ${
            activeTab === 'chat'
              ? 'bg-surface text-ink-primary border border-line-subtle shadow-sm'
              : 'text-ink-secondary hover:text-ink-primary border border-transparent'
          }`}
        >
          <MessageSquare size={14} aria-hidden="true" />
          <span>Trò chuyện</span>
          {chatCount > 0 && (
            <span
              className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded-full ${
                activeTab === 'chat'
                  ? 'bg-accent-soft text-accent'
                  : 'bg-subtle text-ink-secondary'
              }`}
            >
              {chatCount}
            </span>
          )}
        </button>

        <button
          id="chat-tab-system"
          type="button"
          role="tab"
          aria-selected={activeTab === 'system'}
          aria-controls="chat-tabpanel-messages"
          onClick={() => setActiveTab('system')}
          className={`flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium transition-colors ${
            activeTab === 'system'
              ? 'bg-surface text-ink-primary border border-line-subtle shadow-sm'
              : 'text-ink-secondary hover:text-ink-primary border border-transparent'
          }`}
        >
          <Bell size={14} aria-hidden="true" />
          <span>Thông báo</span>
          {systemCount > 0 && (
            <span
              className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded-full ${
                activeTab === 'system'
                  ? 'bg-accent-soft text-accent'
                  : 'bg-subtle text-ink-secondary'
              }`}
            >
              {systemCount}
            </span>
          )}
        </button>
      </div>

      {/* Messages List */}
      <div
        id="chat-tabpanel-messages"
        role="tabpanel"
        aria-labelledby={
          activeTab === 'chat' ? 'chat-tab-chat' : 'chat-tab-system'
        }
        className="flex-1 min-h-0 flex flex-col"
      >
        <ChatMessageList
          messages={filteredMessages}
          username={username}
          users={users}
          mentionPattern={mentionPattern}
        />
      </div>

      {/* Input Composer */}
      <ChatComposer
        users={users}
        username={username}
        onSendMessage={onSendMessage}
        onCommand={onCommand}
        onSendReaction={onSendReaction}
      />
    </div>
  );
}
