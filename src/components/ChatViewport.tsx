import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpToLine,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronUp,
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
import {
  MessageRow,
  SWIPE_ACTIVATE_DX,
  SWIPE_MAX_OFFSET,
  SWIPE_THRESHOLD,
} from './MessageRow';

const MESSAGES_PER_PAGE = 50;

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

interface SwipeState {
  messageId: string;
  offsetX: number;
  locked: 'none' | 'horizontal' | 'vertical';
}

interface WindowRange {
  start: number;
  end: number;
}

function getCenteredWindow(index: number, total: number): WindowRange {
  if (total <= MESSAGES_PER_PAGE) return { start: 0, end: total };
  const half = Math.floor(MESSAGES_PER_PAGE / 2);
  let start = Math.max(0, index - half);
  const end = Math.min(total, start + MESSAGES_PER_PAGE);
  if (end - start < MESSAGES_PER_PAGE) {
    start = Math.max(0, end - MESSAGES_PER_PAGE);
  }
  return { start, end };
}

function getInitialWindow(messages: ChatMessage[], focusedId: string | null): WindowRange {
  if (focusedId) {
    const idx = messages.findIndex((m) => m.id === focusedId);
    if (idx >= 0) return getCenteredWindow(idx, messages.length);
  }
  return { start: 0, end: Math.min(MESSAGES_PER_PAGE, messages.length) };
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
  const [swipeState, setSwipeState] = useState<SwipeState | null>(null);
  const [revealedMessageId, setRevealedMessageId] = useState<string | null>(null);
  const [windowRange, setWindowRange] = useState<WindowRange>(() =>
    getInitialWindow(thread.messages, focusedMessageId)
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dockRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const swipeConsumedRef = useRef(false);
  const prependScrollRef = useRef<{ prevScrollHeight: number; prevScrollTop: number } | null>(null);
  const pendingScrollIdRef = useRef<string | null>(focusedMessageId);
  const pendingScrollToEdgeRef = useRef<'top' | 'bottom' | null>(null);
  const swipeStartRef = useRef<{
    messageId: string;
    startX: number;
    startY: number;
    triggeredHaptic: boolean;
  } | null>(null);
  const swipeStateRef = useRef<SwipeState | null>(null);
  const revealedIdRef = useRef<string | null>(null);
  const handlersRef = useRef({
    chatId: thread.chatId,
    onToggleBookmark,
    onFlipMessageSender,
    onDeleteMessage,
    onSelectCandidate,
  });

  swipeStateRef.current = swipeState;
  revealedIdRef.current = revealedMessageId;
  handlersRef.current = {
    chatId: thread.chatId,
    onToggleBookmark,
    onFlipMessageSender,
    onDeleteMessage,
    onSelectCandidate,
  };

  // Reset window & transient UI when switching to a different chat thread
  useEffect(() => {
    setWindowRange(getInitialWindow(thread.messages, focusedMessageId));
    pendingScrollIdRef.current = focusedMessageId;
    pendingScrollToEdgeRef.current = focusedMessageId ? null : 'top';
    setRevealedMessageId(null);
    setHideOoc(false);
    setSearchQuery('');
    setActiveMatchIdx(0);
    setShowSearchBar(false);
    setShowBookmarksPanel(false);
    setShowMoreMenu(false);
    setEditingBookmarkId(null);
    setSwipeState(null);
    swipeStartRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.chatId]);

  useEffect(() => {
    setTitleDraft(thread.title);
    setIsEditingTitle(false);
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
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const visibleMessages = useMemo(() => {
    return hideOoc ? thread.messages.filter((m) => !m.isOoc) : thread.messages;
  }, [thread.messages, hideOoc]);

  const bookmarkedMessages = useMemo(() => {
    return thread.messages.filter((m) => m.bookmarked);
  }, [thread.messages]);

  // Clamp window safely if messages are deleted or OOC filter shrinks the list
  const totalVisible = visibleMessages.length;
  const safeRange = useMemo<WindowRange>(() => {
    if (totalVisible === 0) return { start: 0, end: 0 };
    if (totalVisible <= MESSAGES_PER_PAGE) return { start: 0, end: totalVisible };
    let start = Math.min(windowRange.start, Math.max(0, totalVisible - 1));
    const end = Math.min(totalVisible, Math.max(start + 1, windowRange.end));
    if (end - start === 0) {
      start = Math.max(0, end - MESSAGES_PER_PAGE);
    }
    return { start, end };
  }, [totalVisible, windowRange]);

  const renderedMessages = useMemo(() => {
    return visibleMessages.slice(safeRange.start, safeRange.end);
  }, [visibleMessages, safeRange]);

  const hasOlder = safeRange.start > 0;
  const hasNewer = safeRange.end < totalVisible;
  const olderCount = safeRange.start;
  const newerCount = totalVisible - safeRange.end;

  // Group ONLY the currently rendered slice by date (fast even for 50k-message archives)
  const dateGroups = useMemo(() => {
    const groups: Array<{ key: string; label: string; messages: ChatMessage[] }> = [];
    for (const msg of renderedMessages) {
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
  }, [renderedMessages]);

  const trimmedQuery = searchQuery.trim();
  const matchedMessageIds = useMemo(() => {
    if (!trimmedQuery) return [];
    const q = trimmedQuery.toLowerCase();
    return visibleMessages
      .filter((m) => m.content.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [visibleMessages, trimmedQuery]);

  const activeMatchMessageId =
    matchedMessageIds.length > 0
      ? matchedMessageIds[activeMatchIdx % matchedMessageIds.length]
      : null;

  // Restore exact scroll position when prepending 50 earlier messages, or snap to edge
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (prependScrollRef.current) {
      const { prevScrollHeight, prevScrollTop } = prependScrollRef.current;
      container.scrollTop = container.scrollHeight - prevScrollHeight + prevScrollTop;
      prependScrollRef.current = null;
      return;
    }

    if (pendingScrollToEdgeRef.current === 'top') {
      container.scrollTop = 0;
      pendingScrollToEdgeRef.current = null;
    } else if (pendingScrollToEdgeRef.current === 'bottom') {
      container.scrollTop = container.scrollHeight;
      pendingScrollToEdgeRef.current = null;
    }
  }, [safeRange, thread.chatId]);

  // Helper to ensure a message index is inside the rendered window
  const ensureMessageInWindow = useCallback(
    (msgId: string, list: ChatMessage[] = visibleMessages) => {
      const idx = list.findIndex((m) => m.id === msgId);
      if (idx < 0) return false;
      setWindowRange((prev) => {
        if (idx >= prev.start && idx < prev.end) return prev;
        return getCenteredWindow(idx, list.length);
      });
      pendingScrollIdRef.current = msgId;
      return true;
    },
    [visibleMessages]
  );

  // Scroll to any pending target message once its DOM node is mounted in the window
  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId) return;
    const el = messageRefs.current.get(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pendingScrollIdRef.current = null;
    }
  }, [renderedMessages, thread.chatId]);

  // In-chat search match jump: centers window on match when outside current slice
  useEffect(() => {
    if (!activeMatchMessageId) return;
    ensureMessageInWindow(activeMatchMessageId);
    const el = messageRefs.current.get(activeMatchMessageId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pendingScrollIdRef.current = null;
    }
  }, [activeMatchMessageId, activeMatchIdx, ensureMessageInWindow]);

  // Global search jump: centers window on focusedMessageId immediately
  useEffect(() => {
    if (!focusedMessageId) return;
    const targetMsg = thread.messages.find((m) => m.id === focusedMessageId);
    if (targetMsg?.isOoc && hideOoc) {
      setHideOoc(false);
      ensureMessageInWindow(focusedMessageId, thread.messages);
    } else {
      ensureMessageInWindow(focusedMessageId, hideOoc ? visibleMessages : thread.messages);
    }

    const clearTimer = window.setTimeout(() => {
      onClearFocusedMessage();
    }, 3200);
    return () => window.clearTimeout(clearTimer);
  }, [
    focusedMessageId,
    onClearFocusedMessage,
    thread.messages,
    visibleMessages,
    hideOoc,
    ensureMessageInWindow,
  ]);

  // Auto-load the next 50 messages smoothly when scrolling near the bottom
  useEffect(() => {
    if (!hasNewer) return;
    const root = scrollContainerRef.current;
    const sentinel = bottomSentinelRef.current;
    if (!root || !sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setWindowRange((prev) => {
            if (prev.end >= totalVisible) return prev;
            return {
              start: prev.start,
              end: Math.min(totalVisible, prev.end + MESSAGES_PER_PAGE),
            };
          });
        }
      },
      { root, rootMargin: '220px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNewer, totalVisible, safeRange.end]);

  const handleLoadEarlier = () => {
    const container = scrollContainerRef.current;
    if (container) {
      prependScrollRef.current = {
        prevScrollHeight: container.scrollHeight,
        prevScrollTop: container.scrollTop,
      };
    }
    setWindowRange((prev) => ({
      start: Math.max(0, prev.start - MESSAGES_PER_PAGE),
      end: prev.end,
    }));
  };

  const handleLoadMore = () => {
    setWindowRange((prev) => ({
      start: prev.start,
      end: Math.min(totalVisible, prev.end + MESSAGES_PER_PAGE),
    }));
  };

  const handleJumpToStart = () => {
    pendingScrollToEdgeRef.current = 'top';
    setWindowRange({ start: 0, end: Math.min(MESSAGES_PER_PAGE, totalVisible) });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleJumpToLatest = () => {
    pendingScrollToEdgeRef.current = 'bottom';
    setWindowRange({
      start: Math.max(0, totalVisible - MESSAGES_PER_PAGE),
      end: totalVisible,
    });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  };

  const handleJumpToBookmark = (msg: ChatMessage) => {
    const list = msg.isOoc && hideOoc ? thread.messages : visibleMessages;
    if (msg.isOoc && hideOoc) {
      setHideOoc(false);
    }
    setShowBookmarksPanel(false);
    ensureMessageInWindow(msg.id, list);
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

  // Stable callbacks for React.memo(MessageRow)
  const registerRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) messageRefs.current.set(id, el);
    else messageRefs.current.delete(id);
  }, []);

  const handleMessageTouchStart = useCallback((e: React.TouchEvent, messageId: string) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    swipeStartRef.current = {
      messageId,
      startX: touch.clientX,
      startY: touch.clientY,
      triggeredHaptic: false,
    };
    setSwipeState({ messageId, offsetX: 0, locked: 'none' });
  }, []);

  const handleMessageTouchMove = useCallback((e: React.TouchEvent, messageId: string) => {
    const start = swipeStartRef.current;
    if (!start || start.messageId !== messageId || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - start.startX;
    const dy = touch.clientY - start.startY;

    setSwipeState((prev) => {
      if (!prev || prev.messageId !== messageId) return prev;
      if (prev.locked === 'vertical') return prev;

      let locked = prev.locked;
      if (locked === 'none') {
        if (Math.abs(dy) > SWIPE_ACTIVATE_DX && Math.abs(dy) >= Math.abs(dx) * 0.9) {
          return { messageId, offsetX: 0, locked: 'vertical' };
        }
        if (dx < -SWIPE_ACTIVATE_DX && Math.abs(dx) > Math.abs(dy)) {
          return { messageId, offsetX: 0, locked: 'vertical' };
        }
        if (dx > SWIPE_ACTIVATE_DX && Math.abs(dx) > Math.abs(dy)) {
          locked = 'horizontal';
        } else {
          return prev;
        }
      }

      const rawOffset = Math.max(0, dx);
      const offsetX =
        rawOffset <= SWIPE_THRESHOLD
          ? rawOffset
          : Math.min(
              SWIPE_MAX_OFFSET,
              SWIPE_THRESHOLD + (rawOffset - SWIPE_THRESHOLD) * 0.35
            );

      if (offsetX >= SWIPE_THRESHOLD && !start.triggeredHaptic) {
        start.triggeredHaptic = true;
        try {
          navigator.vibrate?.(15);
        } catch {
          // ignore unsupported vibration API
        }
      } else if (offsetX < SWIPE_THRESHOLD && start.triggeredHaptic) {
        start.triggeredHaptic = false;
      }

      return { messageId, offsetX, locked };
    });
  }, []);

  const handleMessageTouchEnd = useCallback((msg: ChatMessage) => {
    const start = swipeStartRef.current;
    const currentSwipe = swipeStateRef.current;
    if (
      start &&
      start.messageId === msg.id &&
      currentSwipe &&
      currentSwipe.messageId === msg.id &&
      currentSwipe.locked === 'horizontal' &&
      currentSwipe.offsetX >= SWIPE_THRESHOLD
    ) {
      swipeConsumedRef.current = true;
      window.setTimeout(() => {
        swipeConsumedRef.current = false;
      }, 350);
      handlersRef.current.onToggleBookmark(handlersRef.current.chatId, msg.id);
    }
    swipeStartRef.current = null;
    setSwipeState(null);
  }, []);

  const handleMessageTouchCancel = useCallback(() => {
    swipeStartRef.current = null;
    setSwipeState(null);
  }, []);

  const handleMessageBubbleClick = useCallback((e: React.MouseEvent, messageId: string) => {
    if (swipeConsumedRef.current) {
      swipeConsumedRef.current = false;
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select')) {
      return;
    }
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) {
      return;
    }
    setRevealedMessageId((prev) => (prev === messageId ? null : messageId));
  }, []);

  const handleCopyMessage = useCallback(async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  }, []);

  const handleRowToggleBookmark = useCallback((chatId: string, messageId: string) => {
    handlersRef.current.onToggleBookmark(chatId, messageId);
  }, []);

  const handleRowFlipSender = useCallback((chatId: string, messageId: string) => {
    handlersRef.current.onFlipMessageSender(chatId, messageId);
  }, []);

  const handleRowDeleteMessage = useCallback((chatId: string, messageId: string) => {
    if (revealedIdRef.current === messageId) setRevealedMessageId(null);
    handlersRef.current.onDeleteMessage(chatId, messageId);
  }, []);

  const handleRowSelectCandidate = useCallback(
    (chatId: string, messageId: string, candidateIndex: number) => {
      handlersRef.current.onSelectCandidate(chatId, messageId, candidateIndex);
    },
    []
  );

  const dateSpanLabel =
    thread.firstTimestampMs && thread.lastTimestampMs
      ? formatShortDate(thread.firstTimestampMs) === formatShortDate(thread.lastTimestampMs)
        ? formatShortDate(thread.firstTimestampMs)
        : `${formatShortDate(thread.firstTimestampMs)} – ${formatShortDate(thread.lastTimestampMs)}`
      : 'Undated';

  return (
    <div className="relative flex flex-col h-full min-h-0 max-h-full bg-[var(--tk-chat-bg)] rounded-[26px] shadow-[0_24px_60px_var(--tk-shadow-accent)] overflow-hidden transition-colors duration-200">
      {/* Clean Top Chat Header */}
      <div className="flex items-center justify-between gap-3 px-5 md:px-7 py-4 border-b border-white/12 shrink-0">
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
                  className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/15 shrink-0 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-white/80 tabular-nums mt-0.5">
              <span>{totalVisible.toLocaleString()} msgs</span>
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

      {/* Scrollable Windowed Message Stream */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 md:px-8 pt-4 pb-32"
        onClick={(e) => {
          if (
            revealedMessageId &&
            !(e.target as HTMLElement).closest('[data-message-item="true"]')
          ) {
            setRevealedMessageId(null);
          }
        }}
      >
        <div className="max-w-3xl mx-auto space-y-5">
          {thread.hasInferredSenders && !dismissedNotice && (
            <div className="flex items-start justify-between gap-4 px-4 py-3 rounded-2xl bg-white/12 border border-white/20 text-xs text-white/90">
              <p className="leading-relaxed">
                This backup didn&apos;t include explicit sender fields, so speakers were inferred
                automatically. Use <span className="font-semibold text-white">More → Swap Sides</span>{' '}
                or tap any message to flip, bookmark, copy, or delete it.
              </p>
              <button
                type="button"
                onClick={() => setDismissedNotice(true)}
                aria-label="Dismiss notice"
                className="p-1 text-white/75 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Top Window Controls (only when earlier messages exist above the current 50-message slice) */}
          {hasOlder && (
            <div className="flex flex-wrap items-center justify-center gap-2 py-1">
              <button
                type="button"
                onClick={handleLoadEarlier}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/16 hover:bg-white/24 border border-white/20 text-xs font-medium text-white transition-colors tabular-nums"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                Load {Math.min(MESSAGES_PER_PAGE, olderCount)} earlier ({olderCount.toLocaleString()} above)
              </button>
              <button
                type="button"
                onClick={handleJumpToStart}
                title="Jump to first message"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white/90 transition-colors"
              >
                <ArrowUpToLine className="w-3.5 h-3.5" />
                Start
              </button>
            </div>
          )}

          {totalVisible === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-white">
                All remaining messages in this view are OOC notes.
              </p>
              <button
                type="button"
                onClick={() => setHideOoc(false)}
                className="mt-3 px-4 py-2 text-xs font-medium bg-white text-[var(--tk-accent)] rounded-full hover:bg-white/90 transition-colors"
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
                  <span className="text-[11px] font-medium text-white/75 tabular-nums whitespace-nowrap">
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
                  const isSwipingThis =
                    swipeState?.messageId === msg.id && swipeState.locked === 'horizontal';

                  return (
                    <MessageRow
                      key={msg.id}
                      chatId={thread.chatId}
                      msg={msg}
                      characterName={thread.characterName}
                      avatarUrl={isUser ? userAvatarUrl ?? undefined : thread.avatarUrl}
                      isHighlighted={isHighlighted}
                      isSearchTarget={isSearchTarget}
                      searchQuery={trimmedQuery}
                      swipeOffset={isSwipingThis ? swipeState.offsetX : 0}
                      isSwipingThis={isSwipingThis}
                      isActionsRevealed={revealedMessageId === msg.id}
                      isCopied={copiedMsgId === msg.id}
                      registerRef={registerRef}
                      onTouchStart={handleMessageTouchStart}
                      onTouchMove={handleMessageTouchMove}
                      onTouchEnd={handleMessageTouchEnd}
                      onTouchCancel={handleMessageTouchCancel}
                      onBubbleClick={handleMessageBubbleClick}
                      onToggleBookmark={handleRowToggleBookmark}
                      onFlipMessageSender={handleRowFlipSender}
                      onCopyMessage={handleCopyMessage}
                      onDeleteMessage={handleRowDeleteMessage}
                      onSelectCandidate={handleRowSelectCandidate}
                    />
                  );
                })}
              </div>
            ))
          )}

          {/* Bottom Window Controls + Auto-load Sentinel */}
          {hasNewer && (
            <div ref={bottomSentinelRef} className="flex flex-wrap items-center justify-center gap-2 pt-2 pb-1">
              <button
                type="button"
                onClick={handleLoadMore}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/16 hover:bg-white/24 border border-white/20 text-xs font-medium text-white transition-colors tabular-nums"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                Load {Math.min(MESSAGES_PER_PAGE, newerCount)} more ({newerCount.toLocaleString()} left)
              </button>
              <button
                type="button"
                onClick={handleJumpToLatest}
                title="Jump to latest messages"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white/90 transition-colors"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                Latest
              </button>
            </div>
          )}

          {totalVisible > MESSAGES_PER_PAGE && (
            <p className="text-center text-[11px] text-white/60 tabular-nums pt-0.5">
              Showing {(safeRange.start + 1).toLocaleString()}–{safeRange.end.toLocaleString()} of{' '}
              {totalVisible.toLocaleString()} messages
            </p>
          )}
        </div>
      </div>

      {/* Persistent Floating Bottom Island Dock (always stays on screen above scrolling text) */}
      <div
        ref={dockRef}
        className="pointer-events-none absolute bottom-0 inset-x-0 px-3 sm:px-6 pb-4 pt-6 tk-dock-scrim flex flex-col items-center gap-2.5 z-30"
      >
        {/* Upward Bookmarks Fast-Travel Popover */}
        {showBookmarksPanel && (
          <div className="pointer-events-auto w-full max-w-md bg-white dark:bg-[var(--tk-card-bg)] border border-slate-200/80 dark:border-[var(--tk-accent-border)] rounded-[22px] shadow-[0_18px_45px_rgba(22,16,74,0.3)] overflow-hidden">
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
                  Swipe right on any message or tap it and click{' '}
                  <span className="font-medium">Bookmark</span> to jump back to it anytime.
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
                      className="px-4 py-3 hover:bg-[var(--tk-accent-soft)] transition-colors flex items-start gap-2.5"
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
                              className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg border border-[var(--tk-accent)] bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveBookmarkLabel(bm.id)}
                              className="px-2 py-1 text-[11px] font-medium rounded-lg bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] text-white"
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
                            className="p-1.5 rounded-full text-slate-400 hover:text-[var(--tk-accent-text)] hover:bg-white dark:hover:bg-slate-800"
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
          <div className="pointer-events-auto w-56 bg-white dark:bg-[var(--tk-card-bg)] border border-slate-200/80 dark:border-[var(--tk-accent-border)] rounded-[20px] shadow-[0_18px_45px_rgba(22,16,74,0.3)] py-1.5 overflow-hidden">
            <button
              type="button"
              onClick={() => {
                onOpenAvatarEditor('character');
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[var(--tk-accent-soft)]"
            >
              <Camera className="w-4 h-4 text-[var(--tk-accent-text)]" />
              Change Profile Photo
            </button>

            <button
              type="button"
              onClick={() => {
                onSwapThreadSides(thread.chatId);
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[var(--tk-accent-soft)]"
            >
              <ArrowLeftRight className="w-4 h-4 text-[var(--tk-accent-text)]" />
              Swap User / Character Sides
            </button>

            {thread.oocCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHideOoc((prev) => !prev);
                  setShowMoreMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[var(--tk-accent-soft)]"
              >
                {hideOoc ? (
                  <Eye className="w-4 h-4 text-[var(--tk-accent-text)]" />
                ) : (
                  <EyeOff className="w-4 h-4 text-[var(--tk-accent-text)]" />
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
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-[var(--tk-accent-soft)]"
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
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-[var(--tk-accent-soft)]"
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
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-[var(--tk-accent-soft)]"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              Plain Transcript (.txt)
            </button>
          </div>
        )}

        {/* Expandable In-Chat Search Capsule */}
        {showSearchBar && (
          <div className="pointer-events-auto w-full max-w-xl flex items-center gap-2 bg-white dark:bg-[var(--tk-card-bg)] rounded-full px-4 h-11 shadow-[0_12px_32px_rgba(22,16,74,0.28)] border border-slate-200/70 dark:border-[var(--tk-accent-border)]">
            <Search className="w-4 h-4 text-[var(--tk-accent-text)] shrink-0" />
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
          className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 px-2 py-2 bg-white dark:bg-[var(--tk-card-bg)] rounded-full shadow-[0_14px_40px_rgba(22,16,74,0.32)] border border-white/80 dark:border-[var(--tk-accent-border)]"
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
                ? 'bg-[var(--tk-accent)] text-white'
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
                ? 'bg-[var(--tk-accent)] text-white'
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
                ? 'bg-[var(--tk-accent-soft)] text-[var(--tk-accent-text)]'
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
                ? 'bg-[var(--tk-accent)] text-white'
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
