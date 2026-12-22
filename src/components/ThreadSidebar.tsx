import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  CheckSquare,
  Moon,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ArchiveStats, ChatThread } from '../types/chat';
import { formatPreviewText, formatShortDate, getInitials } from '../utils/formatters';

export type SidebarMode = 'chats' | 'search';
export type ThreadFilterTab = 'all' | 'starred' | 'search';
export type ThreadSort = 'recent' | 'oldest' | 'messages';

interface ThreadSidebarProps {
  threads: ChatThread[];
  stats: ArchiveStats;
  activeChatId: string | null;
  mode: SidebarMode;
  isDark: boolean;
  userAvatarUrl: string | null;
  onToggleTheme: () => void;
  onOpenUpload: () => void;
  onOpenUserAvatar: () => void;
  onModeChange: (mode: SidebarMode) => void;
  onSelectThread: (chatId: string) => void;
  onRequestDeleteThread: (thread: ChatThread) => void;
  onRequestBulkDeleteThreads: (chatIds: string[]) => void;
}

export const ThreadSidebar: React.FC<ThreadSidebarProps> = ({
  threads,
  stats,
  activeChatId,
  mode,
  isDark,
  userAvatarUrl,
  onToggleTheme,
  onOpenUpload,
  onOpenUserAvatar,
  onModeChange,
  onSelectThread,
  onRequestDeleteThread,
  onRequestBulkDeleteThreads,
}) => {
  const [filterText, setFilterText] = useState('');
  const [showQuickFilter, setShowQuickFilter] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [sortBy, setSortBy] = useState<ThreadSort>('recent');
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const activeTab: ThreadFilterTab =
    mode === 'search' ? 'search' : onlyStarred ? 'starred' : 'all';

  // Keep selectedIds pruned if threads are deleted externally (e.g. undo / delete)
  useEffect(() => {
    const existing = new Set(threads.map((t) => t.chatId));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (existing.has(id)) next.add(id);
        else changed = true;
      }
      if (next.size === 0 && threads.length === 0) {
        setIsSelectMode(false);
      }
      return changed ? next : prev;
    });
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = threads.filter((t) => {
      if (onlyStarred && !t.starred) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.characterName.toLowerCase().includes(q) ||
        t.chatId.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'recent') {
      sorted.sort((a, b) => b.lastTimestampMs - a.lastTimestampMs);
    } else if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.firstTimestampMs - b.firstTimestampMs);
    } else if (sortBy === 'messages') {
      sorted.sort((a, b) => b.messages.length - a.messages.length);
    }
    return sorted;
  }, [threads, filterText, onlyStarred, sortBy]);

  const toggleSelected = (chatId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      return next;
    });
  };

  const allFilteredSelected =
    filteredThreads.length > 0 &&
    filteredThreads.every((t) => selectedIds.has(t.chatId));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const t of filteredThreads) next.delete(t.chatId);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const t of filteredThreads) next.add(t.chatId);
        return next;
      });
    }
  };

  const exitSelectMode = () => {
    setIsSelectMode(false);
    setSelectedIds(new Set());
  };

  return (
    <aside className="relative flex flex-col h-full min-h-0 max-h-full bg-white dark:bg-[var(--tk-card-bg)] rounded-[26px] shadow-[0_20px_50px_var(--tk-shadow-accent)] border border-white/80 dark:border-[var(--tk-accent-border)] overflow-hidden select-none transition-colors duration-200">
      {/* Top Greeting + Circular Utility Buttons */}
      <div className="px-5 pt-5 pb-4 space-y-4 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenUserAvatar}
              title="Profile photo & app color theme"
              aria-label="Profile photo and app color theme"
              className="relative group/me shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tk-accent)]"
            >
              {userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt="Your profile"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-[var(--tk-accent-soft)]"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[var(--tk-accent-soft)] text-[var(--tk-accent-text)] flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
              )}
              <span className="absolute inset-0 rounded-full bg-slate-950/45 flex items-center justify-center opacity-0 group-hover/me:opacity-100 transition-opacity">
                <Camera className="w-3.5 h-3.5 text-white" />
              </span>
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-400 dark:text-slate-400">
                Archive Studio
              </p>
              <h1 className="font-display text-[19px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                ThreadKeep
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowQuickFilter((prev) => !prev)}
              aria-label="Filter thread list"
              title="Filter thread list"
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                showQuickFilter
                  ? 'border-[var(--tk-accent)] bg-[var(--tk-accent)] text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenUpload}
              aria-label="Upload backup"
              title="Upload backup"
              className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              <Upload className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Quick Thread Filter Input */}
        {showQuickFilter && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter by title or chat ID…"
              className="w-full h-9 pl-9 pr-8 text-xs bg-slate-100/90 dark:bg-slate-900/80 border border-transparent focus:border-[var(--tk-accent)] rounded-full text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Pill Segmented Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900/90 rounded-full">
          <button
            type="button"
            onClick={() => {
              setOnlyStarred(false);
              onModeChange('chats');
            }}
            className={`px-2.5 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'all'
                ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All Chats
          </button>
          <button
            type="button"
            onClick={() => {
              setOnlyStarred(true);
              onModeChange('chats');
            }}
            className={`px-2.5 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'starred'
                ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Pinned
          </button>
          <button
            type="button"
            onClick={() => onModeChange('search')}
            className={`px-2.5 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'search'
                ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Search All
          </button>
        </div>

        {/* Sort, Count & Multi-Select Toggle Row */}
        {isSelectMode ? (
          <div className="flex items-center justify-between gap-2 text-xs px-1">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--tk-accent-text)] hover:underline whitespace-nowrap shrink-0"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {allFilteredSelected ? 'Deselect all' : 'Select all'}
            </button>

            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-slate-500 dark:text-slate-400">
                {selectedIds.size} selected
              </span>
              <button
                type="button"
                onClick={exitSelectMode}
                className="font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-400 px-1 tabular-nums">
            <span>
              {stats.totalThreads} {stats.totalThreads === 1 ? 'chat' : 'chats'} ·{' '}
              {stats.totalMessages.toLocaleString()} msgs
            </span>
            <div className="flex items-center gap-2.5 shrink-0">
              {filteredThreads.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsSelectMode(true)}
                  className="font-medium text-[var(--tk-accent-text)] hover:underline whitespace-nowrap shrink-0"
                >
                  Select
                </button>
              )}
              <span aria-hidden="true">·</span>
              <select
                aria-label="Sort conversations"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ThreadSort)}
                className="bg-transparent font-medium text-slate-500 dark:text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="recent" className="dark:bg-slate-900">Newest</option>
                <option value="oldest" className="dark:bg-slate-900">Oldest</option>
                <option value="messages" className="dark:bg-slate-900">Longest</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Conversation List */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-24 space-y-1">
        {filteredThreads.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {onlyStarred ? 'No pinned chats yet' : 'No matching chats'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {onlyStarred
                ? 'Pin a conversation from its dock to keep it here.'
                : 'Try a different filter or search across all logs.'}
            </p>
          </div>
        ) : (
          filteredThreads.map((thread) => {
            const isActive = !isSelectMode && mode === 'chats' && thread.chatId === activeChatId;
            const isSelected = selectedIds.has(thread.chatId);
            const lastMsg = thread.messages[thread.messages.length - 1];
            const preview = lastMsg ? formatPreviewText(lastMsg.content) : 'Empty thread';
            const bookmarkCount = thread.messages.filter((m) => m.bookmarked).length;

            return (
              <div
                key={thread.chatId}
                className={`group relative flex items-center gap-2.5 px-3 py-2.5 rounded-2xl transition-colors ${
                  isSelected
                    ? 'bg-[var(--tk-accent-soft)] ring-1 ring-[var(--tk-accent)]/40'
                    : isActive
                    ? 'bg-[var(--tk-accent-soft)]'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isSelectMode) {
                      toggleSelected(thread.chatId);
                    } else {
                      onSelectThread(thread.chatId);
                    }
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  {isSelectMode && (
                    <span
                      aria-hidden="true"
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors border ${
                        isSelected
                          ? 'bg-[var(--tk-accent)] border-[var(--tk-accent)] text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  )}

                  {thread.avatarUrl ? (
                    <img
                      src={thread.avatarUrl}
                      alt={thread.characterName}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover shrink-0 border border-slate-200/80 dark:border-slate-700"
                    />
                  ) : (
                    <div
                      className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold tracking-tight ${
                        isActive || isSelected
                          ? 'bg-[var(--tk-accent)] text-white'
                          : 'bg-[var(--tk-accent-soft)] text-[var(--tk-accent-text)]'
                      }`}
                    >
                      {getInitials(thread.title)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-sm font-semibold truncate ${
                            isActive || isSelected
                              ? 'text-[var(--tk-accent-active-text)]'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {thread.title}
                        </span>
                        {thread.starred && (
                          <Pin className="w-3 h-3 text-[var(--tk-accent-text)] shrink-0 rotate-45" />
                        )}
                      </div>
                      <span
                        className={`text-[11px] text-slate-400 dark:text-slate-400 tabular-nums shrink-0 transition-opacity ${
                          isSelectMode ? '' : 'group-hover:opacity-0'
                        }`}
                      >
                        {formatShortDate(thread.lastTimestampMs)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {preview}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {bookmarkCount > 0 && (
                          <span
                            title={`${bookmarkCount} bookmarked`}
                            className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400 tabular-nums"
                          >
                            <Bookmark className="w-3 h-3 fill-current" />
                            {bookmarkCount}
                          </span>
                        )}
                        <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[var(--tk-accent)] text-white text-[10px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {thread.messages.length}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>

                {/* Hover Delete Chat Button (hidden during multi-select mode) */}
                {!isSelectMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestDeleteThread(thread);
                    }}
                    aria-label={`Delete ${thread.title}`}
                    title="Delete chat"
                    className="absolute right-3 top-2.5 p-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 hover:border-red-200 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shadow-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Floating Island: Bulk Delete Bar (when selecting) OR Import FAB */}
      {isSelectMode ? (
        <div className="absolute bottom-4 left-4 right-4 z-20 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-full bg-slate-900 dark:bg-[var(--tk-accent-soft)] text-white shadow-[0_14px_34px_rgba(22,16,74,0.38)] border border-white/10">
          <div className="flex items-center gap-2 pl-1 text-xs font-medium tabular-nums">
            <span>{selectedIds.size} selected</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={exitSelectMode}
              className="px-3 py-1.5 text-xs font-medium rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => {
                onRequestBulkDeleteThreads(Array.from(selectedIds));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete ({selectedIds.size})
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenUpload}
          aria-label="Import backup"
          title="Import another backup"
          className="absolute bottom-5 right-5 w-12 h-12 rounded-full bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] text-white shadow-[0_10px_24px_var(--tk-shadow-accent)] flex items-center justify-center transition-all active:scale-95"
        >
          <Plus className="w-5 h-5" />
        </button>
      )}
    </aside>
  );
};
