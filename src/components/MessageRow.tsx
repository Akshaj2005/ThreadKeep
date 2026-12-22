import React from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Trash2,
} from 'lucide-react';
import { ChatMessage } from '../types/chat';
import { formatTime } from '../utils/formatters';
import { FormattedMessageText } from './FormattedMessageText';

export const SWIPE_THRESHOLD = 56;
export const SWIPE_MAX_OFFSET = 88;
export const SWIPE_ACTIVATE_DX = 8;

interface MessageRowProps {
  chatId: string;
  msg: ChatMessage;
  characterName: string;
  avatarUrl?: string;
  isHighlighted: boolean;
  isSearchTarget: boolean;
  searchQuery: string;
  swipeOffset: number;
  isSwipingThis: boolean;
  isActionsRevealed: boolean;
  isCopied: boolean;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onTouchStart: (e: React.TouchEvent, messageId: string) => void;
  onTouchMove: (e: React.TouchEvent, messageId: string) => void;
  onTouchEnd: (msg: ChatMessage) => void;
  onTouchCancel: () => void;
  onBubbleClick: (e: React.MouseEvent, messageId: string) => void;
  onToggleBookmark: (chatId: string, messageId: string) => void;
  onFlipMessageSender: (chatId: string, messageId: string) => void;
  onCopyMessage: (msg: ChatMessage) => void;
  onDeleteMessage: (chatId: string, messageId: string) => void;
  onSelectCandidate: (chatId: string, messageId: string, candidateIndex: number) => void;
}

const MessageRowComponent: React.FC<MessageRowProps> = ({
  chatId,
  msg,
  characterName,
  avatarUrl,
  isHighlighted,
  isSearchTarget,
  searchQuery,
  swipeOffset,
  isSwipingThis,
  isActionsRevealed,
  isCopied,
  registerRef,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  onBubbleClick,
  onToggleBookmark,
  onFlipMessageSender,
  onCopyMessage,
  onDeleteMessage,
  onSelectCandidate,
}) => {
  const isUser = msg.sender === 'user';
  const hasSwipes = msg.candidates.length > 1;
  const speakerLabel = isUser ? msg.authorName || 'You' : msg.authorName || characterName;
  const swipeProgress = Math.min(1, swipeOffset / SWIPE_THRESHOLD);
  const swipeArmed = swipeOffset >= SWIPE_THRESHOLD;

  return (
    <div
      data-message-item="true"
      ref={(el) => registerRef(msg.id, el)}
      className={`group flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
    >
      {/* Speaker + Timestamp + Bookmark Indicator */}
      <div
        className={`flex items-center gap-2 mb-1 px-1.5 text-[11px] text-white/80 ${
          isUser ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {avatarUrl && (
          <img
            src={avatarUrl}
            alt={speakerLabel}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-5 h-5 rounded-full object-cover shrink-0 ring-1 ring-white/30"
          />
        )}
        <span className="font-medium text-white/95">{speakerLabel}</span>
        {msg.timestampMs > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatTime(msg.timestampMs)}</span>
          </>
        )}
        {msg.isOoc && (
          <>
            <span aria-hidden="true">·</span>
            <span className="italic text-white/85">OOC note</span>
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

      {/* Swipe-Right-to-Bookmark Row */}
      <div
        onTouchStart={(e) => onTouchStart(e, msg.id)}
        onTouchMove={(e) => onTouchMove(e, msg.id)}
        onTouchEnd={() => onTouchEnd(msg)}
        onTouchCancel={onTouchCancel}
        className={`relative w-full flex touch-pan-y ${
          isUser ? 'justify-end' : 'justify-start'
        }`}
      >
        {/* Revealed Left Bookmark Icon */}
        {swipeOffset > 2 && (
          <div
            aria-hidden="true"
            style={{
              opacity: Math.max(0.15, swipeProgress),
              transform: `translateY(-50%) scale(${0.7 + swipeProgress * 0.35})`,
            }}
            className={`pointer-events-none absolute left-1 top-1/2 w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-100 ${
              swipeArmed
                ? 'bg-amber-400 text-slate-950 shadow-lg'
                : 'bg-white/20 text-white'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${swipeArmed || msg.bookmarked ? 'fill-current' : ''}`}
            />
          </div>
        )}

        {/* Message Bubble */}
        <div
          onClick={(e) => onBubbleClick(e, msg.id)}
          style={swipeOffset > 0 ? { transform: `translateX(${swipeOffset}px)` } : undefined}
          className={`relative max-w-[90%] sm:max-w-[76%] rounded-[20px] px-4 py-3 cursor-pointer ${
            isSwipingThis
              ? 'transition-none'
              : 'transition-transform duration-200 ease-out'
          } transition-shadow ${
            msg.isOoc
              ? 'bg-white/12 border border-dashed border-white/35 text-white'
              : isUser
              ? 'bg-white dark:bg-[var(--tk-bubble-out-dark)] text-slate-900 dark:text-slate-100 shadow-[0_8px_24px_rgba(22,16,74,0.16)] rounded-tr-[6px]'
              : 'bg-[var(--tk-bubble-in)] text-white rounded-tl-[6px]'
          } ${
            isHighlighted
              ? 'ring-2 ring-amber-300 shadow-[0_0_0_4px_rgba(252,211,77,0.25)]'
              : msg.bookmarked
              ? 'ring-1 ring-amber-300/60'
              : isActionsRevealed
              ? 'ring-1 ring-white/40'
              : ''
          }`}
        >
          {msg.imageUrl ? (
            <div className="mb-2.5">
              <img
                src={msg.imageUrl}
                alt="Character.AI attachment"
                loading="lazy"
                decoding="async"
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
                  : 'border-white/20 text-white/85'
              }`}
            >
              <span>Alternate reply</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onSelectCandidate(
                      chatId,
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
                      chatId,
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
      </div>

      {/* Message Action Row: Bookmark, Flip, Copy, Delete */}
      <div
        className={`mt-1 px-1.5 flex flex-wrap items-center gap-2.5 transition-opacity duration-150 text-[11px] text-white/80 ${
          isActionsRevealed || msg.bookmarked
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
        } ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
      >
        <button
          type="button"
          onClick={() => onToggleBookmark(chatId, msg.id)}
          className={`inline-flex items-center gap-1 ${
            msg.bookmarked
              ? 'text-amber-300 hover:text-amber-200 font-medium'
              : 'hover:text-white'
          }`}
        >
          <Bookmark className={`w-3 h-3 ${msg.bookmarked ? 'fill-current' : ''}`} />
          {msg.bookmarked ? 'Saved' : 'Bookmark'}
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onFlipMessageSender(chatId, msg.id)}
          className="inline-flex items-center gap-1 hover:text-white"
        >
          <ArrowLeftRight className="w-3 h-3" />
          Flip speaker
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onCopyMessage(msg)}
          className="inline-flex items-center gap-1 hover:text-white"
        >
          {isCopied ? (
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
          onClick={() => onDeleteMessage(chatId, msg.id)}
          className="inline-flex items-center gap-1 text-red-200 hover:text-white"
        >
          <Trash2 className="w-3 h-3" />
          Delete
        </button>
      </div>
    </div>
  );
};

export const MessageRow = React.memo(MessageRowComponent);
