import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, Trash2, X } from 'lucide-react';
import { ChatMessage, ChatThread } from '../types/chat';
import { formatDateTime } from '../utils/formatters';
import { FormattedMessageText } from './FormattedMessageText';

interface GlobalSearchViewProps {
  threads: ChatThread[];
  onJumpToMessage: (chatId: string, messageId: string) => void;
  onDeleteMessage: (chatId: string, messageId: string) => void;
}

interface SearchHit {
  thread: ChatThread;
  message: ChatMessage;
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  threads,
  onJumpToMessage,
  onDeleteMessage,
}) => {
  const [query, setQuery] = useState('');
  const [senderFilter, setSenderFilter] = useState<'all' | 'user' | 'character'>('all');
  const [hideOoc, setHideOoc] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const { hits, regexError, matchedThreadCount } = useMemo(() => {
    const trimmed = query.trim();
    let regex: RegExp | null = null;
    let regexErr: string | null = null;

    if (trimmed && useRegex) {
      try {
        regex = new RegExp(trimmed, 'i');
      } catch (err) {
        regexErr = (err as Error).message;
      }
    }

    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999`) : null;

    const results: SearchHit[] = [];
    const threadIds = new Set<string>();
    const lowerQuery = trimmed.toLowerCase();

    for (const thread of threads) {
      for (const msg of thread.messages) {
        if (senderFilter !== 'all' && msg.sender !== senderFilter) continue;
        if (hideOoc && msg.isOoc) continue;
        if (fromMs && msg.timestampMs && msg.timestampMs < fromMs) continue;
        if (toMs && msg.timestampMs && msg.timestampMs > toMs) continue;

        if (trimmed) {
          if (regexErr) continue;
          const matches = regex
            ? regex.test(msg.content)
            : msg.content.toLowerCase().includes(lowerQuery);
          if (!matches) continue;
        }

        results.push({ thread, message: msg });
        threadIds.add(thread.chatId);
      }
    }

    results.sort((a, b) => b.message.timestampMs - a.message.timestampMs);

    return {
      hits: results,
      regexError: regexErr,
      matchedThreadCount: threadIds.size,
    };
  }, [threads, query, senderFilter, hideOoc, useRegex, dateFrom, dateTo]);

  const hasFilters = Boolean(
    query.trim() || senderFilter !== 'all' || hideOoc || dateFrom || dateTo
  );

  return (
    <div className="flex flex-col h-full min-h-0 max-h-full bg-white dark:bg-[#171429] rounded-[26px] shadow-[0_20px_50px_rgba(79,70,229,0.09)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.45)] border border-white/80 dark:border-indigo-950/60 overflow-hidden">
      {/* Header */}
      <div className="px-6 md:px-8 py-6 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Search Past Chat Logs
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {hits.length.toLocaleString()} {hits.length === 1 ? 'message' : 'messages'} across{' '}
                {matchedThreadCount} {matchedThreadCount === 1 ? 'conversation' : 'conversations'}
              </p>
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSenderFilter('all');
                  setHideOoc(false);
                  setDateFrom('');
                  setDateTo('');
                  setUseRegex(false);
                  inputRef.current?.focus();
                }}
                className="text-xs font-medium text-[#5446D9] dark:text-indigo-300 hover:underline whitespace-nowrap shrink-0"
              >
                Reset filters
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dialogue, character names, actions, or keywords across every thread…"
              className="w-full h-11 pl-11 pr-10 text-sm bg-slate-100/80 dark:bg-slate-900/90 border border-transparent focus:border-[#5446D9] rounded-full text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {regexError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              Invalid regular expression: {regexError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/90 rounded-full">
                {(['all', 'user', 'character'] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSenderFilter(role)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                      senderFilter === role
                        ? 'bg-[#5446D9] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {role === 'all' ? 'All Speakers' : role === 'user' ? 'You Only' : 'Character Only'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setHideOoc((prev) => !prev)}
                className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                  hideOoc
                    ? 'border-[#5446D9] bg-[#EEF0FF] text-[#4B3CC4] dark:bg-[#27214C] dark:text-indigo-200 dark:border-indigo-700'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                Hide OOC
              </button>

              <button
                type="button"
                onClick={() => setUseRegex((prev) => !prev)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                  useRegex
                    ? 'border-[#5446D9] bg-[#EEF0FF] text-[#4B3CC4] dark:bg-[#27214C] dark:text-indigo-200 dark:border-indigo-700'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                .* Regex
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <label className="flex items-center gap-1.5">
                <span>From</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span>To</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono text-xs"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 md:px-8 pt-5 pb-24 md:pb-8">
        <div className="max-w-4xl mx-auto">
          {hits.length === 0 ? (
            <div className="py-16 text-center rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 px-6">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No messages matched your search
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Try broader keywords, disable Regex mode, or clear the date range filter.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {hits.slice(0, 250).map(({ thread, message }) => {
                const speaker =
                  message.sender === 'user'
                    ? message.authorName || 'You'
                    : message.authorName || thread.characterName;

                return (
                  <div
                    key={`${thread.chatId}-${message.id}`}
                    className="group flex items-start justify-between gap-4 py-4 px-3 rounded-2xl hover:bg-[#F5F4FF] dark:hover:bg-[#231E46] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToMessage(thread.chatId, message.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white truncate max-w-xs">
                          {thread.title}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#5446D9] dark:text-indigo-300">
                          {speaker}
                        </span>
                        {message.isOoc && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="italic">OOC note</span>
                          </>
                        )}
                        {message.timestampMs > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatDateTime(message.timestampMs)}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-slate-700 dark:text-slate-200 line-clamp-3">
                        <FormattedMessageText
                          content={message.content}
                          highlightQuery={query}
                          isRegex={useRegex}
                        />
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onJumpToMessage(thread.chatId, message.id)}
                        title="Open in chat"
                        aria-label="Open in chat"
                        className="p-2 rounded-full text-[#5446D9] dark:text-indigo-300 hover:bg-white dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(thread.chatId, message.id)}
                        title="Delete message"
                        aria-label="Delete message"
                        className="p-2 rounded-full text-slate-400 hover:text-red-600 hover:bg-white dark:hover:bg-slate-800 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {hits.length > 250 && (
                <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 text-center tabular-nums">
                  Showing first 250 of {hits.length.toLocaleString()} matches. Narrow your query to
                  inspect specific logs.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
