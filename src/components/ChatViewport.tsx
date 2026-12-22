import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ChatMessage, ChatThread } from '../types/chat';
import {
  exportThreadAsJson,
  exportThreadAsMarkdown,
  exportThreadAsText,
  formatDateHeader,
  formatPreviewText,
  formatShortDate,
  formatTime,
  getDateKey,
  getInitials,
} from '../utils/formatters';
import { FormattedMessageText } from './FormattedMessageText';

interface ChatViewportProps {
  thread: ChatThread;
  userAvatarUrl: string | null;
  focusedMessageId: string | null;
  onClearFocusedMessage: () => void;
  onBackMobile: () => void;
  onRenameThread: (chatId: string, newTitle: string) => void;
  onToggleStar: (chatId: string) => void;
  onSwapThreadSides: (chatId: string) => void;
  onFlipMessageSender: (chatId: string, messageId: string) => void;
  onToggleBookmark: (chatId: string, messageId: string) => void;
  onUpdateBookmarkLabel: (chatId: string, messageId: string, label: string) => void;
  onDeleteMessage: (chatId: string, messageId: string) => void;
  onRequestDeleteThread: (thread: ChatThread) => void;
  onOpenAvatarEditor: (target: 'character' | 'user') => void;
  onSelectCandidate: (chatId: string, messageId: string, candidateIndex: number) => void;
}

export const ChatViewport: React.FC<ChatViewportProps> = ({
  thread,
  userAvatarUrl,
  focusedMessageId,
  onClearFocusedMessage,
  onBackMobile,
  onRenameThread,
  onToggleStar,
  onSwapThreadSides,
  onFlipMessageSender,
  onToggleBookmark,
  onUpdateBookmarkLabel,
  onDeleteMessage,
  onRequestDeleteThread,
  onOpenAvatarEditor,
  onSelectCandidate,
}) => {
  const [hideOoc, setHideOoc] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [showBookmarksPanel, setShowBookmarksPanel] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [bookmarkLabelDraft, setBookmarkLabelDraft] = useState('');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(thread.title);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [dismissedNotice, setDismissedNotice] = useState(false);
  const [localHighlightId, setLocalHighlightId] = useState<string | null>(null);

  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dockRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTitleDraft(thread.title);
    setIsEditingTitle(false);
    setSearchQuery('');
    setActiveMatchIdx(0);
    setShowSearchBar(false);
    setShowBookmarksPanel(false);
    setShowMoreMenu(false);
    setEditingBookmarkId(null);
  }, [thread.chatId, thread.title]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setShowBookmarksPanel(false);
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const visibleMessages = useMemo(() => {
    return hideOoc ? thread.messages.filter((m) => !m.isOoc) : thread.messages;
  }, [thread.messages, hideOoc]);

  const bookmarkedMessages = useMemo(() => {
    return thread.messages.filter((m) => m.bookmarked);
  }, [thread.messages]);

  const dateGroups = useMemo(() => {
    const groups: Array<{ key: string; label: string; messages: ChatMessage[] }> = [];
    for (const msg of visibleMessages) {
      const key = getDateKey(msg.timestampMs);
      const last = groups[groups.length - 1];
      if (!last || last.key !== key) {
        groups.push({
          key,
          label: formatDateHeader(msg.timestampMs),
          messages: [msg],
        });
      } else {
        last.messages.push(msg);
      }
    }
    return groups;
  }, [visibleMessages]);

  const matchedMessageIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return visibleMessages
      .filter((m) => m.content.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [visibleMessages, searchQuery]);

  const activeMatchMessageId =
    matchedMessageIds.length > 0
      ? matchedMessageIds[activeMatchIdx % matchedMessageIds.length]
      : null;

  useEffect(() => {
    if (!activeMatchMessageId) return;
    const el = messageRefs.current.get(activeMatchMessageId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeMatchMessageId, activeMatchIdx]);

  useEffect(() => {
    if (!focusedMessageId) return;
    const targetMsg = thread.messages.find((m) => m.id === focusedMessageId);
    if (targetMsg?.isOoc && hideOoc) {
      setHideOoc(false);
    }
    const timer = window.setTimeout(() => {
      const el = messageRefs.current.get(focusedMessageId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    const clearTimer = window.setTimeout(() => {
      onClearFocusedMessage();
    }, 3200);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [focusedMessageId, onClearFocusedMessage, thread.messages, hideOoc]);

  const handleJumpToBookmark = (msg: ChatMessage) => {
    if (msg.isOoc && hideOoc) {
      setHideOoc(false);
    }
    setShowBookmarksPanel(false);
    window.setTimeout(() => {
      const el = messageRefs.current.get(msg.id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
    setLocalHighlightId(msg.id);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setLocalHighlightId(null);
    }, 2600);
  };

  const handleSaveBookmarkLabel = (messageId: string) => {
    onUpdateBookmarkLabel(thread.chatId, messageId, bookmarkLabelDraft.trim());
    setEditingBookmarkId(null);
    setBookmarkLabelDraft('');
  };

  const handleSaveTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== thread.title) {
      onRenameThread(thread.chatId, trimmed);
    } else {
      setTitleDraft(thread.title);
    }
    setIsEditingTitle(false);
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleToggleSearch = () => {
    setShowBookmarksPanel(false);
    setShowMoreMenu(false);
    setShowSearchBar((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }
      return next;
    });
  };

  const dateSpanLabel =
    thread.firstTimestampMs && thread.lastTimestampMs
      ? formatShortDate(thread.firstTimestampMs) === formatShortDate(thread.lastTimestampMs)
        ? formatShortDate(thread.firstTimestampMs)
        : `${formatShortDate(thread.firstTimestampMs)} – ${formatShortDate(thread.lastTimestampMs)}`
      : 'Undated';

  return (
    <div className="relative flex flex-col h-full min-h-0 max-h-full bg-[#4F41D4] dark:bg-[#1E1848] rounded-[26px] shadow-[0_24px_60px_rgba(79,70,229,0.22)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.55)] overflow-hidden">
      {/* Clean Top Chat Header */}
      <div className="flex items-center justify-between gap-3 px-5 md:px-7 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpenAvatarEditor('character')}
            title="Change profile photo"
            aria-label="Change profile photo"
            className="relative group/avatar shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {thread.avatarUrl ? (
              <img
                src={thread.avatarUrl}
                alt={thread.characterName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover ring-2 ring-white/30"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/18 text-white flex items-center justify-center text-xs font-semibold ring-1 ring-white/25">
                {getInitials(thread.title)}
              </div>
            )}
            <span className="absolute inset-0 rounded-full bg-slate-950/45 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity">
              <Camera className="w-4 h-4 text-white" />
            </span>
          </button>

          <div className="min-w-0 flex-1">
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(thread.title);
                    setIsEditingTitle(false);
                  }
                }}
                onBlur={handleSaveTitle}
                className="w-full max-w-sm px-3 py-1 text-sm font-semibold bg-white/15 border border-white/40 rounded-lg text-white placeholder:text-white/60 focus:outline-none"
              />
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="font-display text-base md:text-lg font-semibold text-white truncate">
                  {thread.title}
                </h2>
                {thread.starred && (
                  <Pin className="w-3.5 h-3.5 text-amber-300 shrink-0 rotate-45" />
                )}
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  title="Rename conversation"
                  aria-label="Rename conversation"
                  className="p-1 rounded-full text-indigo-200 hover:text-white hover:bg-white/15 shrink-0 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-indigo-100/85 tabular-nums mt-0.5">
              <span>{visibleMessages.length} msgs</span>
              <span aria-hidden="true">·</span>
              <span>{dateSpanLabel}</span>
              {bookmarkedMessages.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowBookmarksPanel((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 text-amber-200 hover:text-white transition-colors"
                  >
                    <Bookmark className="w-3 h-3 fill-current" />
                    {bookmarkedMessages.length} saved
                  </button>
                </>
              )}
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline font-mono text-[11px]">
                {thread.chatId.slice(0, 8)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Message Stream */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 md:px-8 pt-4 pb-32">
        <div className="max-w-3xl mx-auto space-y-5">
          {thread.hasInferredSenders && !dismissedNotice && (
            <div className="flex items-start justify-between gap-4 px-4 py-3 rounded-2xl bg-white/12 border border-white/20 text-xs text-indigo-50">
              <p className="leading-relaxed">
                This backup didn&apos;t include explicit sender fields, so speakers were inferred
                automatically. Use <span className="font-semibold text-white">More → Swap Sides</span>{' '}
                or hover any message to flip, bookmark, or delete it.
              </p>
              <button
                type="button"
                onClick={() => setDismissedNotice(true)}
                aria-label="Dismiss notice"
                className="p-1 text-indigo-200 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {visibleMessages.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-white">
                All remaining messages in this view are OOC notes.
              </p>
              <button
                type="button"
                onClick={() => setHideOoc(false)}
                className="mt-3 px-4 py-2 text-xs font-medium bg-white text-[#4F41D4] rounded-full hover:bg-indigo-50 transition-colors"
              >
                Show OOC messages
              </button>
            </div>
          ) : (
            dateGroups.map((group) => (
              <div key={group.key} className="space-y-3.5">
                {/* Date Divider */}
                <div className="flex items-center gap-3 my-2">
                  <div className="h-px flex-1 bg-white/15" />
                  <span className="text-[11px] font-medium text-indigo-100/80 tabular-nums whitespace-nowrap">
                    {group.label}
                  </span>
                  <div className="h-px flex-1 bg-white/15" />
                </div>

                {group.messages.map((msg) => {
                  const isUser = msg.sender === 'user';
                  const isHighlighted =
                    focusedMessageId === msg.id ||
                    localHighlightId === msg.id ||
                    activeMatchMessageId === msg.id;
                  const isSearchTarget = activeMatchMessageId === msg.id;
                  const hasSwipes = msg.candidates.length > 1;
                  const speakerLabel = isUser
                    ? msg.authorName || 'You'
                    : msg.authorName || thread.characterName;

                  return (
                    <div
                      key={msg.id}
                      ref={(el) => {
                        if (el) messageRefs.current.set(msg.id, el);
                        else messageRefs.current.delete(msg.id);
                      }}
                      className={`group flex flex-col ${
                        isUser ? 'items-end' : 'items-start'
                      }`}
                    >
                      {/* Speaker + Timestamp + Bookmark Indicator */}
                      <div
                        className={`flex items-center gap-2 mb-1 px-1.5 text-[11px] text-indigo-100/80 ${
                          isUser ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {((isUser && userAvatarUrl) || (!isUser && thread.avatarUrl)) && (
                          <img
                            src={isUser ? userAvatarUrl! : thread.avatarUrl!}
                            alt={speakerLabel}
                            referrerPolicy="no-referrer"
                            className="w-5 h-5 rounded-full object-cover shrink-0 ring-1 ring-white/30"
                          />
                        )}
                        <span className="font-medium text-white/95">{speakerLabel}</span>
                        {msg.timestampMs > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatTime(msg.timestampMs)}
                            </span>
                          </>
                        )}
                        {msg.isOoc && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="italic text-indigo-100">OOC note</span>
                          </>
                        )}
                        {msg.bookmarked && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                              <Bookmark className="w-3 h-3 fill-current" />
                              {msg.bookmarkLabel || 'Bookmarked'}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Message Bubble */}
                      <div
                        className={`relative max-w-[90%] sm:max-w-[76%] rounded-[20px] px-4 py-3 transition-shadow ${
                          msg.isOoc
                            ? 'bg-white/12 border border-dashed border-white/35 text-white'
                            : isUser
                            ? 'bg-white dark:bg-[#2B245D] text-slate-900 dark:text-slate-100 shadow-[0_8px_24px_rgba(22,16,74,0.16)] rounded-tr-[6px]'
                            : 'bg-[#675AE0] dark:bg-[#312872] text-white rounded-tl-[6px]'
                        } ${
                          isHighlighted
                            ? 'ring-2 ring-amber-300 shadow-[0_0_0_4px_rgba(252,211,77,0.25)]'
                            : msg.bookmarked
                            ? 'ring-1 ring-amber-300/60'
                            : ''
                        }`}
                      >
                        {msg.imageUrl ? (
                          <div className="mb-2.5">
                            <img
                              src={msg.imageUrl}
                              alt="Character.AI attachment"
                              referrerPolicy="no-referrer"
                              className="max-h-72 rounded-xl border border-white/20 object-contain"
                            />
                          </div>
                        ) : msg.imagePath ? (
                          <div className="mb-2 text-xs font-mono opacity-80">
                            Attachment: {msg.imagePath}
                          </div>
                        ) : null}

                        <FormattedMessageText
                          content={msg.content}
                          highlightQuery={searchQuery}
                          isActiveMatch={isSearchTarget}
                          variant={msg.isOoc || !isUser ? 'on-indigo' : 'default'}
                        />

                        {hasSwipes && (
                          <div
                            className={`mt-2.5 pt-2 border-t flex items-center justify-between gap-3 text-[11px] tabular-nums ${
                              isUser && !msg.isOoc
                                ? 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300'
                                : 'border-white/20 text-indigo-100'
                            }`}
                          >
                            <span>Alternate reply</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectCandidate(
                                    thread.chatId,
                                    msg.id,
                                    (msg.activeCandidateIndex - 1 + msg.candidates.length) %
                                      msg.candidates.length
                                  )
                                }
                                aria-label="Previous reply candidate"
                                className="p-0.5 rounded hover:bg-black/10"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono">
                                {msg.activeCandidateIndex + 1} / {msg.candidates.length}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectCandidate(
                                    thread.chatId,
                                    msg.id,
                                    (msg.activeCandidateIndex + 1) % msg.candidates.length
                                  )
                                }
                                aria-label="Next reply candidate"
                                className="p-0.5 rounded hover:bg-black/10"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Message Action Row: Bookmark, Flip, Copy, Delete */}
                      <div
                        className={`mt-1 px-1.5 flex flex-wrap items-center gap-2.5 transition-opacity duration-150 text-[11px] text-indigo-100/85 ${
                          msg.bookmarked
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                        } ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(thread.chatId, msg.id)}
                          className={`inline-flex items-center gap-1 ${
                            msg.bookmarked
                              ? 'text-amber-300 hover:text-amber-200 font-medium'
                              : 'hover:text-white'
                          }`}
                        >
                          <Bookmark
                            className={`w-3 h-3 ${msg.bookmarked ? 'fill-current' : ''}`}
                          />
                          {msg.bookmarked ? 'Saved' : 'Bookmark'}
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onFlipMessageSender(thread.chatId, msg.id)}
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          Flip speaker
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-300" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(thread.chatId, msg.id)}
                          className="inline-flex items-center gap-1 text-red-200 hover:text-white"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Persistent Floating Bottom Island Dock (always stays on screen above scrolling text) */}
      <div
        ref={dockRef}
        className="pointer-events-none absolute bottom-0 inset-x-0 px-3 sm:px-6 pb-4 pt-6 bg-gradient-to-t from-[#4F41D4] via-[#4F41D4]/75 to-transparent dark:from-[#1E1848] dark:via-[#1E1848]/75 flex flex-col items-center gap-2.5 z-30"
      >
        {/* Upward Bookmarks Fast-Travel Popover */}
        {showBookmarksPanel && (
          <div className="pointer-events-auto w-full max-w-md bg-white dark:bg-[#171429] border border-slate-200/80 dark:border-indigo-900/60 rounded-[22px] shadow-[0_18px_45px_rgba(22,16,74,0.3)] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800/80">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Chat Bookmarks
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {bookmarkedMessages.length}{' '}
                  {bookmarkedMessages.length === 1 ? 'saved spot' : 'saved spots'} in this chat
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBookmarksPanel(false)}
                aria-label="Close bookmarks"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bookmarkedMessages.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <Bookmark className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No bookmarks yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Hover any message and click <span className="font-medium">Bookmark</span> to
                  jump back to it anytime.
                </p>
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {bookmarkedMessages.map((bm) => {
                  const isEditing = editingBookmarkId === bm.id;
                  const snippet = formatPreviewText(bm.content);
                  return (
                    <div
                      key={bm.id}
                      className="px-4 py-3 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46] transition-colors flex items-start gap-2.5"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-amber-500 fill-amber-500 mt-1 shrink-0" />
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 mb-1">
                            <input
                              type="text"
                              autoFocus
                              value={bookmarkLabelDraft}
                              onChange={(e) => setBookmarkLabelDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveBookmarkLabel(bm.id);
                                if (e.key === 'Escape') {
                                  setEditingBookmarkId(null);
                                  setBookmarkLabelDraft('');
                                }
                              }}
                              placeholder="Bookmark note (optional)…"
                              className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg border border-[#5446D9] bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveBookmarkLabel(bm.id)}
                              className="px-2 py-1 text-[11px] font-medium rounded-lg bg-[#5446D9] text-white"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJumpToBookmark(bm)}
                            className="w-full text-left"
                          >
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                {bm.bookmarkLabel || (bm.sender === 'user' ? 'You' : thread.characterName)}
                              </span>
                              {bm.timestampMs > 0 && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">·</span>
                                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                    {formatShortDate(bm.timestampMs)} {formatTime(bm.timestampMs)}
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {snippet}
                            </p>
                          </button>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBookmarkId(bm.id);
                              setBookmarkLabelDraft(bm.bookmarkLabel || '');
                            }}
                            title="Rename bookmark"
                            aria-label="Rename bookmark"
                            className="p-1.5 rounded-full text-slate-400 hover:text-[#5446D9] hover:bg-white dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(thread.chatId, bm.id)}
                            title="Remove bookmark"
                            aria-label="Remove bookmark"
                            className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-white dark:hover:bg-slate-800"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Upward More Actions Menu (Profile Photo, Swap Sides, Hide OOC, Export) */}
        {showMoreMenu && (
          <div className="pointer-events-auto w-56 bg-white dark:bg-[#171429] border border-slate-200/80 dark:border-indigo-900/60 rounded-[20px] shadow-[0_18px_45px_rgba(22,16,74,0.3)] py-1.5 overflow-hidden">
            <button
              type="button"
              onClick={() => {
                onOpenAvatarEditor('character');
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46]"
            >
              <Camera className="w-4 h-4 text-[#5446D9] dark:text-indigo-300" />
              Change Profile Photo
            </button>

            <button
              type="button"
              onClick={() => {
                onSwapThreadSides(thread.chatId);
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46]"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#5446D9] dark:text-indigo-300" />
              Swap User / Character Sides
            </button>

            {thread.oocCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHideOoc((prev) => !prev);
                  setShowMoreMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46]"
              >
                {hideOoc ? (
                  <Eye className="w-4 h-4 text-[#5446D9] dark:text-indigo-300" />
                ) : (
                  <EyeOff className="w-4 h-4 text-[#5446D9] dark:text-indigo-300" />
                )}
                {hideOoc ? `Show OOC (${thread.oocCount})` : `Hide OOC (${thread.oocCount})`}
              </button>
            )}

            <div className="my-1 border-t border-slate-100 dark:border-slate-800/80" />
            <div className="px-4 py-1 text-[10px] font-medium text-slate-400">
              Export conversation
            </div>

            <button
              type="button"
              onClick={() => {
                exportThreadAsMarkdown(thread, hideOoc);
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46]"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              Clean Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => {
                exportThreadAsJson(thread, hideOoc);
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46]"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              Cleaned JSON (.json)
            </button>
            <button
              type="button"
              onClick={() => {
                exportThreadAsText(thread, hideOoc);
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F5F4FF] dark:hover:bg-[#231E46]"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              Plain Transcript (.txt)
            </button>
          </div>
        )}

        {/* Expandable In-Chat Search Capsule */}
        {showSearchBar && (
          <div className="pointer-events-auto w-full max-w-xl flex items-center gap-2 bg-white dark:bg-[#171429] rounded-full px-4 h-11 shadow-[0_12px_32px_rgba(22,16,74,0.28)] border border-slate-200/70 dark:border-indigo-900/60">
            <Search className="w-4 h-4 text-[#5446D9] dark:text-indigo-300 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matchedMessageIds.length > 0) {
                  setActiveMatchIdx((prev) => (prev + 1) % matchedMessageIds.length);
                } else if (e.key === 'Escape') {
                  setShowSearchBar(false);
                }
              }}
              placeholder="Search inside this conversation…"
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
            />
            {searchQuery && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-300 tabular-nums whitespace-nowrap shrink-0">
                {matchedMessageIds.length === 0
                  ? '0/0'
                  : `${(activeMatchIdx % matchedMessageIds.length) + 1}/${
                      matchedMessageIds.length
                    }`}
              </span>
            )}
            <button
              type="button"
              disabled={matchedMessageIds.length === 0}
              onClick={() =>
                setActiveMatchIdx(
                  (prev) => (prev - 1 + matchedMessageIds.length) % matchedMessageIds.length
                )
              }
              aria-label="Previous match"
              className="p-1 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 shrink-0"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={matchedMessageIds.length === 0}
              onClick={() =>
                setActiveMatchIdx((prev) => (prev + 1) % matchedMessageIds.length)
              }
              aria-label="Next match"
              className="p-1 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 shrink-0"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveMatchIdx(0);
                setShowSearchBar(false);
              }}
              aria-label="Close search"
              className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Primary Floating Island Control Bar: Back · Search · Bookmarks · Pin · More · Delete */}
        <div
          role="toolbar"
          aria-label="Chat actions"
          className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 px-2 py-2 bg-white dark:bg-[#171429] rounded-full shadow-[0_14px_40px_rgba(22,16,74,0.32)] border border-white/80 dark:border-indigo-900/60"
        >
          <button
            type="button"
            onClick={onBackMobile}
            title="Back to chats"
            aria-label="Back to chats"
            className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700/80 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={handleToggleSearch}
            title="Search in this chat"
            aria-label="Search in this chat"
            className={`inline-flex items-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showSearchBar
                ? 'bg-[#5446D9] text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="w-4 h-4" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowMoreMenu(false);
              setShowBookmarksPanel((prev) => !prev);
            }}
            title="Chat bookmarks"
            aria-label="Chat bookmarks"
            className={`inline-flex items-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showBookmarksPanel
                ? 'bg-[#5446D9] text-white'
                : bookmarkedMessages.length > 0
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${
                bookmarkedMessages.length > 0 && !showBookmarksPanel ? 'fill-current' : ''
              }`}
            />
            <span className="hidden sm:inline">Bookmarks</span>
            {bookmarkedMessages.length > 0 && (
              <span className="tabular-nums font-mono text-[11px]">
                {bookmarkedMessages.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleStar(thread.chatId)}
            title={thread.starred ? 'Unpin chat' : 'Pin chat'}
            aria-label={thread.starred ? 'Unpin chat' : 'Pin chat'}
            className={`inline-flex items-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              thread.starred
                ? 'bg-[#EEF0FF] dark:bg-[#27214C] text-[#5446D9] dark:text-indigo-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pin className="w-4 h-4 rotate-45" />
            <span className="hidden sm:inline">{thread.starred ? 'Pinned' : 'Pin'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowBookmarksPanel(false);
              setShowMoreMenu((prev) => !prev);
            }}
            title="More options"
            aria-label="More options"
            className={`inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors shrink-0 ${
              showMoreMenu
                ? 'bg-[#5446D9] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700/80 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onRequestDeleteThread(thread)}
            title="Delete entire conversation"
            aria-label="Delete entire conversation"
            className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};
