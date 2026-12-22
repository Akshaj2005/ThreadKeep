import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, RotateCcw, Sun, Trash2, X } from 'lucide-react';
import { AvatarEditorModal, AvatarTarget } from './components/AvatarEditorModal';
import { ChatViewport } from './components/ChatViewport';
import { GlobalSearchView } from './components/GlobalSearchView';
import { SidebarMode, ThreadSidebar } from './components/ThreadSidebar';
import { UploadWorkspace } from './components/UploadWorkspace';
import { ArchiveStats, ChatThread, ParsedArchiveResult } from './types/chat';
import {
  clearLocalArchive,
  loadArchiveFromLocal,
  mergeArchives,
  saveArchiveToLocal,
} from './utils/storage';
import {
  exportWorkspaceSnapshot,
  WorkspaceSnapshot,
} from './utils/workspaceBackup';
import {
  ColorThemeId,
  DEFAULT_COLOR_THEME,
  isValidColorTheme,
} from './utils/themes';

const THEME_STORAGE_KEY = 'threadkeep_theme';
const COLOR_THEME_STORAGE_KEY = 'threadkeep_color_theme';
const USER_AVATAR_STORAGE_KEY = 'threadkeep_user_avatar';

interface UndoSnapshot {
  label: string;
  threads: ChatThread[];
  stats: ArchiveStats;
  activeChatId: string | null;
}

function recomputeStats(
  threads: ChatThread[],
  prevStats: ArchiveStats | null
): ArchiveStats {
  const totalMessages = threads.reduce((acc, t) => acc + t.messages.length, 0);
  const totalOocMessages = threads.reduce(
    (acc, t) => acc + t.messages.filter((m) => m.isOoc).length,
    0
  );
  return {
    totalThreads: threads.length,
    totalMessages,
    totalOocMessages,
    totalSwipes: prevStats?.totalSwipes ?? 0,
    duplicatesRemoved: prevStats?.duplicatesRemoved ?? 0,
    emptySkipped: prevStats?.emptySkipped ?? 0,
    inferredCount: threads.reduce(
      (acc, t) => acc + t.messages.filter((m) => m.senderInferred).length,
      0
    ),
    importedFiles: prevStats?.importedFiles ?? [],
    lastImportedAt: prevStats?.lastImportedAt ?? Date.now(),
  };
}

export default function App() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [stats, setStats] = useState<ArchiveStats | null>(null);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('chats');
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [pendingDeleteThreads, setPendingDeleteThreads] = useState<ChatThread[]>([]);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [avatarEditorTarget, setAvatarEditorTarget] = useState<AvatarTarget | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(USER_AVATAR_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const undoTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [colorTheme, setColorTheme] = useState<ColorThemeId>(() => {
    try {
      const saved = localStorage.getItem(COLOR_THEME_STORAGE_KEY);
      return isValidColorTheme(saved) ? saved : DEFAULT_COLOR_THEME;
    } catch {
      return DEFAULT_COLOR_THEME;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    document.documentElement.setAttribute('data-color-theme', colorTheme);
    try {
      localStorage.setItem(COLOR_THEME_STORAGE_KEY, colorTheme);
    } catch {
      // ignore
    }
  }, [colorTheme]);

  useEffect(() => {
    let cancelled = false;
    loadArchiveFromLocal().then((saved) => {
      if (cancelled) return;
      if (saved && saved.threads.length > 0) {
        setThreads(saved.threads);
        setStats(saved.stats);
        setActiveChatId(saved.threads[0].chatId);
      }
      setIsLoadingInitial(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (threads.length > 0) {
          e.preventDefault();
          setSidebarMode('search');
          setMobileShowDetail(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [threads.length]);

  const persistState = useCallback(
    (nextThreads: ChatThread[], nextStats: ArchiveStats | null) => {
      if (nextThreads.length === 0) {
        clearLocalArchive();
      } else if (nextStats) {
        saveArchiveToLocal({ threads: nextThreads, stats: nextStats });
      }
    },
    []
  );

  const triggerUndoToast = (snapshot: UndoSnapshot) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoSnapshot(snapshot);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoSnapshot(null);
    }, 6000);
  };

  const handleUndoDelete = () => {
    if (!undoSnapshot) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setThreads(undoSnapshot.threads);
    setStats(undoSnapshot.stats);
    setActiveChatId(undoSnapshot.activeChatId);
    persistState(undoSnapshot.threads, undoSnapshot.stats);
    setUndoSnapshot(null);
  };

  const handleImportComplete = (
    result: ParsedArchiveResult,
    mode: 'replace' | 'merge'
  ) => {
    const next =
      mode === 'merge' && stats
        ? mergeArchives({ threads, stats }, result)
        : { threads: result.threads, stats: result.stats };

    setThreads(next.threads);
    setStats(next.stats);
    setActiveChatId((prev) =>
      prev && next.threads.some((t) => t.chatId === prev)
        ? prev
        : next.threads[0]?.chatId ?? null
    );
    setSidebarMode('chats');
    setShowUploadModal(false);
    setMobileShowDetail(false);
    setUndoSnapshot(null);
    persistState(next.threads, next.stats);
  };

  const showNotice = (msg: string, durationMs = 4000) => {
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    setStatusMessage(msg);
    statusTimerRef.current = window.setTimeout(() => setStatusMessage(null), durationMs);
  };

  const handleExportWorkspace = () => {
    if (!stats || threads.length === 0) return;
    exportWorkspaceSnapshot({
      threads,
      stats,
      userAvatarUrl,
      isDark,
      colorTheme,
    });
    showNotice('Workspace backup downloaded');
  };

  const handleRestoreWorkspace = (snapshot: WorkspaceSnapshot) => {
    const nextStats = recomputeStats(snapshot.threads, snapshot.stats);
    setThreads(snapshot.threads);
    setStats(nextStats);
    setActiveChatId(snapshot.threads[0]?.chatId ?? null);
    setSidebarMode('chats');
    setShowUploadModal(false);
    setMobileShowDetail(false);
    setUndoSnapshot(null);

    if (snapshot.userAvatarUrl !== undefined) {
      handleSaveUserAvatar(snapshot.userAvatarUrl);
    }
    setIsDark(snapshot.theme === 'dark');
    if (isValidColorTheme(snapshot.colorTheme)) {
      setColorTheme(snapshot.colorTheme);
    }
    persistState(snapshot.threads, nextStats);
    showNotice(`Restored ${snapshot.threads.length} ${snapshot.threads.length === 1 ? 'chat' : 'chats'} from workspace`);
  };

  const handleClearArchive = async () => {
    await clearLocalArchive();
    setThreads([]);
    setStats(null);
    setActiveChatId(null);
    setShowUploadModal(false);
    setMobileShowDetail(false);
    setUndoSnapshot(null);
  };

  const handleSelectThread = (chatId: string) => {
    setActiveChatId(chatId);
    setSidebarMode('chats');
    setFocusedMessageId(null);
    setMobileShowDetail(true);
  };

  const handleJumpToMessage = (chatId: string, messageId: string) => {
    setActiveChatId(chatId);
    setSidebarMode('chats');
    setFocusedMessageId(messageId);
    setMobileShowDetail(true);
  };

  const handleRenameThread = (chatId: string, newTitle: string) => {
    setThreads((prev) => {
      const updated = prev.map((t) =>
        t.chatId === chatId ? { ...t, title: newTitle } : t
      );
      persistState(updated, stats);
      return updated;
    });
  };

  const handleToggleStar = (chatId: string) => {
    setThreads((prev) => {
      const updated = prev.map((t) =>
        t.chatId === chatId ? { ...t, starred: !t.starred } : t
      );
      persistState(updated, stats);
      return updated;
    });
  };

  const handleSwapThreadSides = (chatId: string) => {
    setThreads((prev) => {
      const updated = prev.map((t) => {
        if (t.chatId !== chatId) return t;
        return {
          ...t,
          swappedSides: !t.swappedSides,
          messages: t.messages.map((m) => ({
            ...m,
            sender: m.sender === 'user' ? ('character' as const) : ('user' as const),
          })),
        };
      });
      persistState(updated, stats);
      return updated;
    });
  };

  const handleFlipMessageSender = (chatId: string, messageId: string) => {
    setThreads((prev) => {
      const updated = prev.map((t) => {
        if (t.chatId !== chatId) return t;
        return {
          ...t,
          messages: t.messages.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  sender: m.sender === 'user' ? ('character' as const) : ('user' as const),
                }
              : m
          ),
        };
      });
      persistState(updated, stats);
      return updated;
    });
  };

  const handleToggleBookmark = (chatId: string, messageId: string) => {
    const targetThread = threads.find((t) => t.chatId === chatId);
    const targetMsg = targetThread?.messages.find((m) => m.id === messageId);
    const nextBookmarked = targetMsg ? !targetMsg.bookmarked : true;

    setThreads((prev) => {
      const updated = prev.map((t) => {
        if (t.chatId !== chatId) return t;
        return {
          ...t,
          messages: t.messages.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  bookmarked: !m.bookmarked,
                  bookmarkLabel: m.bookmarked ? undefined : m.bookmarkLabel,
                }
              : m
          ),
        };
      });
      persistState(updated, stats);
      return updated;
    });

    showNotice(nextBookmarked ? 'Message bookmarked' : 'Bookmark removed', 2200);
  };

  const handleUpdateBookmarkLabel = (
    chatId: string,
    messageId: string,
    label: string
  ) => {
    setThreads((prev) => {
      const updated = prev.map((t) => {
        if (t.chatId !== chatId) return t;
        return {
          ...t,
          messages: t.messages.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  bookmarked: true,
                  bookmarkLabel: label || undefined,
                }
              : m
          ),
        };
      });
      persistState(updated, stats);
      return updated;
    });
  };

  const handleDeleteMessage = (chatId: string, messageId: string) => {
    if (!stats) return;
    const prevThreads = threads;
    const prevStats = stats;
    const prevActive = activeChatId;

    const updatedThreads = threads
      .map((t) => {
        if (t.chatId !== chatId) return t;
        const remaining = t.messages.filter((m) => m.id !== messageId);
        const timestamps = remaining.map((m) => m.timestampMs).filter((ts) => ts > 0);
        return {
          ...t,
          messages: remaining,
          oocCount: remaining.filter((m) => m.isOoc).length,
          firstTimestampMs: timestamps.length ? Math.min(...timestamps) : 0,
          lastTimestampMs: timestamps.length ? Math.max(...timestamps) : 0,
        };
      })
      .filter((t) => t.messages.length > 0);

    const nextStats = recomputeStats(updatedThreads, prevStats);
    const nextActive = updatedThreads.some((t) => t.chatId === activeChatId)
      ? activeChatId
      : updatedThreads[0]?.chatId ?? null;

    setThreads(updatedThreads);
    setStats(nextStats);
    setActiveChatId(nextActive);
    if (updatedThreads.length === 0) {
      setMobileShowDetail(false);
    }
    persistState(updatedThreads, nextStats);

    triggerUndoToast({
      label: 'Message deleted',
      threads: prevThreads,
      stats: prevStats,
      activeChatId: prevActive,
    });
  };

  const handleRequestBulkDeleteThreads = (chatIds: string[]) => {
    const idSet = new Set(chatIds);
    const matches = threads.filter((t) => idSet.has(t.chatId));
    if (matches.length > 0) {
      setPendingDeleteThreads(matches);
    }
  };

  const handleConfirmDeleteThreads = () => {
    if (pendingDeleteThreads.length === 0 || !stats) return;
    const prevThreads = threads;
    const prevStats = stats;
    const prevActive = activeChatId;
    const deleteIds = new Set(pendingDeleteThreads.map((t) => t.chatId));
    const deleteCount = pendingDeleteThreads.length;
    const label =
      deleteCount === 1
        ? `Deleted "${pendingDeleteThreads[0].title}"`
        : `Deleted ${deleteCount} chats`;

    const updatedThreads = threads.filter((t) => !deleteIds.has(t.chatId));
    const nextStats = recomputeStats(updatedThreads, prevStats);
    const nextActive =
      activeChatId && !deleteIds.has(activeChatId) && updatedThreads.some((t) => t.chatId === activeChatId)
        ? activeChatId
        : updatedThreads[0]?.chatId ?? null;

    setThreads(updatedThreads);
    setStats(nextStats);
    setActiveChatId(nextActive);
    setPendingDeleteThreads([]);
    if (activeChatId && deleteIds.has(activeChatId)) {
      setMobileShowDetail(false);
    }
    persistState(updatedThreads, nextStats);

    triggerUndoToast({
      label,
      threads: prevThreads,
      stats: prevStats,
      activeChatId: prevActive,
    });
  };

  const handleSelectCandidate = (
    chatId: string,
    messageId: string,
    candidateIndex: number
  ) => {
    setThreads((prev) => {
      const updated = prev.map((t) => {
        if (t.chatId !== chatId) return t;
        return {
          ...t,
          messages: t.messages.map((m) => {
            if (m.id !== messageId) return m;
            const cand = m.candidates[candidateIndex];
            if (!cand) return m;
            return {
              ...m,
              activeCandidateIndex: candidateIndex,
              content: cand.content,
              createTime: cand.createTime,
              timestampMs: cand.timestampMs,
              imagePath: cand.imagePath,
              imageUrl: cand.imageUrl,
            };
          }),
        };
      });
      persistState(updated, stats);
      return updated;
    });
  };

  const handleSaveCharacterAvatar = (chatId: string, url: string | undefined) => {
    setThreads((prev) => {
      const updated = prev.map((t) =>
        t.chatId === chatId ? { ...t, avatarUrl: url } : t
      );
      persistState(updated, stats);
      return updated;
    });
  };

  const handleSaveUserAvatar = (url: string | null) => {
    setUserAvatarUrl(url);
    try {
      if (url) localStorage.setItem(USER_AVATAR_STORAGE_KEY, url);
      else localStorage.removeItem(USER_AVATAR_STORAGE_KEY);
    } catch {
      // ignore storage quota errors
    }
  };

  const activeThread = threads.find((t) => t.chatId === activeChatId) || threads[0] || null;
  const hasArchive = threads.length > 0 && stats !== null;

  return (
    <div
      className={`${
        hasArchive ? 'fixed inset-0 h-[100dvh] w-full overflow-hidden' : 'min-h-screen'
      } flex flex-col tk-backdrop text-slate-900 dark:text-slate-100 transition-colors duration-200`}
    >
      {isLoadingInitial ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md space-y-3">
            <div className="h-5 w-40 bg-white/60 dark:bg-slate-800 rounded-full animate-pulse mx-auto" />
            <div className="h-40 bg-white/70 dark:bg-slate-800/70 rounded-[26px] animate-pulse" />
          </div>
        </main>
      ) : !hasArchive ? (
        <main className="flex-1 overflow-y-auto px-4 py-8 md:py-12">
          <div className="max-w-3xl mx-auto space-y-8">
            {/* Clean Top Bar for Empty Onboarding */}
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                ThreadKeep
              </span>
              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="w-9 h-9 rounded-full bg-white/80 dark:bg-[var(--tk-card-bg)] border border-white dark:border-[var(--tk-accent-border)] text-slate-600 dark:text-slate-300 flex items-center justify-center shadow-xs transition-colors"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <div className="text-center space-y-2.5 max-w-xl mx-auto pt-2">
              <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Turn messy Character.AI backups into readable chats
              </h1>
              <p className="text-sm md:text-base text-slate-600 dark:text-slate-300">
                Drop your exported JSON or ZIP archive to group scattered messages by thread,
                repair timestamps, prune unwanted chats, and search every conversation.
              </p>
            </div>

            <UploadWorkspace
              hasExistingArchive={false}
              onImportComplete={handleImportComplete}
              onRestoreWorkspace={handleRestoreWorkspace}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2 text-left">
              <div className="bg-white/75 dark:bg-[var(--tk-card-bg)]/85 rounded-2xl p-5 border border-white/80 dark:border-[var(--tk-accent-border)] space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Chronological Repair
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Unscrambles flat arrays by <span className="font-mono">chat_id</span> and sorts
                  every turn accurately by timestamp.
                </p>
              </div>
              <div className="bg-white/75 dark:bg-[var(--tk-card-bg)]/85 rounded-2xl p-5 border border-white/80 dark:border-[var(--tk-accent-border)] space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Clean & Prune Logs
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Hide parenthetical OOC notes, delete individual messages or full chats, and undo
                  mistakes anytime.
                </p>
              </div>
              <div className="bg-white/75 dark:bg-[var(--tk-card-bg)]/85 rounded-2xl p-5 border border-white/80 dark:border-[var(--tk-accent-border)] space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Instant Log Search
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Search across all threads by keyword, regex, speaker, or date range and jump
                  straight to that message.
                </p>
              </div>
            </div>
          </div>
        </main>
      ) : (
        /* Two Floating Rounded Studio Panels strictly locked to viewport height */
        <div className="flex-1 min-h-0 flex overflow-hidden h-full p-2.5 sm:p-4 md:p-5 gap-4 md:gap-5 max-w-[1600px] w-full mx-auto">
          {/* Left Floating White Card: Sidebar */}
          <div
            className={`${
              mobileShowDetail ? 'hidden md:block' : 'block w-full'
            } md:w-[340px] lg:w-[360px] shrink-0 h-full min-h-0`}
          >
            <ThreadSidebar
              threads={threads}
              stats={stats}
              activeChatId={activeThread?.chatId ?? null}
              mode={sidebarMode}
              isDark={isDark}
              userAvatarUrl={userAvatarUrl}
              onToggleTheme={() => setIsDark((prev) => !prev)}
              onOpenUpload={() => setShowUploadModal(true)}
              onOpenUserAvatar={() => setAvatarEditorTarget('user')}
              onModeChange={(nextMode) => {
                setSidebarMode(nextMode);
                if (nextMode === 'search') {
                  setMobileShowDetail(true);
                }
              }}
              onSelectThread={handleSelectThread}
              onRequestDeleteThread={(thread) => setPendingDeleteThreads([thread])}
              onRequestBulkDeleteThreads={handleRequestBulkDeleteThreads}
            />
          </div>

          {/* Right Floating Indigo / Search Card */}
          <main
            className={`${
              mobileShowDetail ? 'block w-full' : 'hidden md:block'
            } flex-1 min-w-0 min-h-0 h-full overflow-hidden`}
          >
            {sidebarMode === 'search' ? (
              <div className="relative h-full min-h-0 flex flex-col overflow-hidden">
                <GlobalSearchView
                  threads={threads}
                  onJumpToMessage={handleJumpToMessage}
                  onDeleteMessage={handleDeleteMessage}
                />
                <div className="md:hidden pointer-events-none absolute bottom-4 inset-x-0 flex justify-center z-30">
                  <button
                    type="button"
                    onClick={() => setMobileShowDetail(false)}
                    className="pointer-events-auto inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-slate-900 dark:bg-[var(--tk-accent)] text-white text-xs font-medium shadow-[0_12px_32px_rgba(22,16,74,0.35)]"
                  >
                    ← Back to chats
                  </button>
                </div>
              </div>
            ) : activeThread ? (
              <ChatViewport
                key={activeThread.chatId}
                thread={activeThread}
                userAvatarUrl={userAvatarUrl}
                focusedMessageId={focusedMessageId}
                onClearFocusedMessage={() => setFocusedMessageId(null)}
                onBackMobile={() => setMobileShowDetail(false)}
                onRenameThread={handleRenameThread}
                onToggleStar={handleToggleStar}
                onSwapThreadSides={handleSwapThreadSides}
                onFlipMessageSender={handleFlipMessageSender}
                onToggleBookmark={handleToggleBookmark}
                onUpdateBookmarkLabel={handleUpdateBookmarkLabel}
                onDeleteMessage={handleDeleteMessage}
                onRequestDeleteThread={(thread) => setPendingDeleteThreads([thread])}
                onOpenAvatarEditor={(target) => setAvatarEditorTarget(target)}
                onSelectCandidate={handleSelectCandidate}
              />
            ) : null}
          </main>
        </div>
      )}

      {/* Upload / Manage Modal */}
      {showUploadModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <UploadWorkspace
            hasExistingArchive={hasArchive}
            isModal
            onClose={() => setShowUploadModal(false)}
            onImportComplete={handleImportComplete}
            onRestoreWorkspace={handleRestoreWorkspace}
            onExportWorkspace={handleExportWorkspace}
            onClearArchive={handleClearArchive}
          />
        </div>
      )}

      {/* Confirm Delete Single or Multiple Chats Modal */}
      {pendingDeleteThreads.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[var(--tk-card-bg)] border border-white/80 dark:border-[var(--tk-accent-border)] rounded-[24px] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {pendingDeleteThreads.length === 1
                      ? 'Delete conversation?'
                      : `Delete ${pendingDeleteThreads.length} conversations?`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {pendingDeleteThreads.length === 1 ? (
                      <>
                        {pendingDeleteThreads[0].messages.length}{' '}
                        {pendingDeleteThreads[0].messages.length === 1 ? 'message' : 'messages'} in{' '}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {pendingDeleteThreads[0].title}
                        </span>
                      </>
                    ) : (
                      <>
                        {pendingDeleteThreads
                          .reduce((sum, t) => sum + t.messages.length, 0)
                          .toLocaleString()}{' '}
                        total messages will be removed
                      </>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteThreads([])}
                aria-label="Cancel"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingDeleteThreads.length > 1 && (
              <div className="max-h-32 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                {pendingDeleteThreads.map((t) => (
                  <div key={t.chatId} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{t.title}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {t.messages.length} msgs
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This removes {pendingDeleteThreads.length === 1 ? 'the chat' : 'these chats'} from
              your browser archive. You can undo right after deleting or re-import your backup
              file anytime.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteThreads([])}
                className="px-4 py-2 text-xs font-medium rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteThreads}
                className="px-4 py-2 text-xs font-medium rounded-full bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                {pendingDeleteThreads.length === 1
                  ? 'Delete Chat'
                  : `Delete ${pendingDeleteThreads.length} Chats`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Undo Toast positioned at top so it never overlaps floating bottom docks */}
      {undoSnapshot && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xl text-xs font-medium whitespace-nowrap">
          <span className="max-w-[220px] truncate">{undoSnapshot.label}</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--tk-accent)] text-white hover:bg-[var(--tk-accent-hover)] transition-colors shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
          </button>
          <button
            type="button"
            onClick={() => setUndoSnapshot(null)}
            aria-label="Dismiss"
            className="p-0.5 opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Brief status toast for workspace export / restore */}
      {statusMessage && !undoSnapshot && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xl text-xs font-medium whitespace-nowrap">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss"
            className="p-0.5 opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Profile Photo & Color Theme Modal */}
      {avatarEditorTarget && (
        <AvatarEditorModal
          thread={sidebarMode === 'chats' ? activeThread : null}
          userAvatarUrl={userAvatarUrl}
          initialTarget={avatarEditorTarget}
          colorTheme={colorTheme}
          onChangeColorTheme={setColorTheme}
          onClose={() => setAvatarEditorTarget(null)}
          onSaveCharacterAvatar={handleSaveCharacterAvatar}
          onSaveUserAvatar={handleSaveUserAvatar}
        />
      )}
    </div>
  );
}
