import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Link2, Palette, Trash2, Upload, User, X } from 'lucide-react';
import { ChatThread } from '../types/chat';
import { getInitials } from '../utils/formatters';
import { COLOR_THEMES, ColorThemeId } from '../utils/themes';

export type AvatarTarget = 'character' | 'user';

interface AvatarEditorModalProps {
  thread: ChatThread | null;
  userAvatarUrl: string | null;
  initialTarget: AvatarTarget;
  colorTheme: ColorThemeId;
  onChangeColorTheme: (theme: ColorThemeId) => void;
  onClose: () => void;
  onSaveCharacterAvatar: (chatId: string, url: string | undefined) => void;
  onSaveUserAvatar: (url: string | null) => void;
}

/**
 * Center-crops and scales uploaded images to 256x256 so local storage stays fast
 * even when users pick large camera photos.
 */
function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/webp', 0.88));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const AvatarEditorModal: React.FC<AvatarEditorModalProps> = ({
  thread,
  userAvatarUrl,
  initialTarget,
  colorTheme,
  onChangeColorTheme,
  onClose,
  onSaveCharacterAvatar,
  onSaveUserAvatar,
}) => {
  const [target, setTarget] = useState<AvatarTarget>(
    initialTarget === 'character' && !thread ? 'user' : initialTarget
  );
  const [urlInput, setUrlInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeUrl = target === 'character' ? thread?.avatarUrl ?? null : userAvatarUrl;

  useEffect(() => {
    setErrorMsg(null);
    setUrlInput('');
    setImgFailed(false);
  }, [target]);

  const applyNewUrl = (nextUrl: string | null) => {
    setErrorMsg(null);
    setImgFailed(false);
    if (target === 'character' && thread) {
      onSaveCharacterAvatar(thread.chatId, nextUrl || undefined);
    } else {
      onSaveUserAvatar(nextUrl);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const optimized = await resizeImageToDataUrl(file);
      applyNewUrl(optimized);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not load image.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMsg('Paste an image URL first.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed) && !/^data:image\//i.test(trimmed)) {
      setErrorMsg('Enter a valid http:// or https:// image URL.');
      return;
    }
    applyNewUrl(trimmed);
    setUrlInput('');
  };

  const displayName =
    target === 'character' && thread ? thread.title : 'Your Profile';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col bg-white dark:bg-[var(--tk-card-bg)] border border-white/80 dark:border-[var(--tk-accent-border)] rounded-[26px] shadow-[0_24px_60px_rgba(22,16,74,0.35)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Profile &amp; Theme
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
              {target === 'character' && thread ? thread.title : 'Personalize your photo and app colors'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto overscroll-contain">
          {/* Switch between current chat character & your own profile */}
          {thread && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900/90 rounded-full">
              <button
                type="button"
                onClick={() => setTarget('character')}
                className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap truncate ${
                  target === 'character'
                    ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                This Chat
              </button>
              <button
                type="button"
                onClick={() => setTarget('user')}
                className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                  target === 'user'
                    ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Your Profile
              </button>
            </div>
          )}

          {/* Circular Preview */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative group">
              {activeUrl && !imgFailed ? (
                <img
                  src={activeUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    setImgFailed(true);
                    setErrorMsg('That image link could not be loaded. Try uploading a file instead.');
                  }}
                  className="w-24 h-24 rounded-full object-cover ring-4 ring-[var(--tk-accent-soft)] shadow-md"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-[var(--tk-accent-soft)] text-[var(--tk-accent-text)] flex items-center justify-center text-2xl font-bold ring-4 ring-slate-100 dark:ring-slate-800/70">
                  {target === 'character' && thread ? (
                    getInitials(thread.title)
                  ) : (
                    <User className="w-9 h-9" />
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload new photo"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] text-white shadow-md flex items-center justify-center ring-2 ring-white dark:ring-[var(--tk-card-bg)] transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            {activeUrl && (
              <button
                type="button"
                onClick={() => applyNewUrl(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove custom photo
              </button>
            )}
          </div>

          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`border border-dashed rounded-2xl p-4 text-center transition-colors ${
              isDragging
                ? 'border-[var(--tk-accent)] bg-[var(--tk-accent-soft)]'
                : 'border-[var(--tk-accent-border)] bg-[var(--tk-accent-soft)]/55 dark:bg-white/[0.03]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] disabled:opacity-60 rounded-full transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              {isProcessing ? 'Processing…' : 'Upload Image from Device'}
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              PNG, JPG, WebP, or GIF · Auto-cropped square &amp; saved locally
            </p>
          </div>

          {/* Or Paste URL */}
          <div className="space-y-1.5">
            <label
              htmlFor="avatar-url-input"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              <Link2 className="w-3.5 h-3.5" />
              Or paste an image URL
            </label>
            <div className="flex items-center gap-2">
              <input
                id="avatar-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplyUrl();
                }}
                placeholder="https://example.com/portrait.jpg"
                className="flex-1 min-w-0 h-9 px-3.5 text-xs rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--tk-accent)]"
              />
              <button
                type="button"
                onClick={handleApplyUrl}
                className="px-4 h-9 text-xs font-medium rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity shrink-0"
              >
                Apply
              </button>
            </div>
          </div>

          {/* App Color Theme Picker */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <Palette className="w-3.5 h-3.5 text-[var(--tk-accent-text)]" />
                App Color Theme
              </span>
              <span className="text-[11px] font-medium text-[var(--tk-accent-text)]">
                {COLOR_THEMES.find((t) => t.id === colorTheme)?.name}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="App color theme"
              className="grid grid-cols-4 sm:grid-cols-7 gap-2"
            >
              {COLOR_THEMES.map((theme) => {
                const isSelected = theme.id === colorTheme;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`${theme.name} theme`}
                    title={theme.name}
                    onClick={() => onChangeColorTheme(theme.id)}
                    className="group flex flex-col items-center gap-1.5 py-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tk-accent)]"
                  >
                    <span
                      style={{
                        background: `linear-gradient(135deg, ${theme.backdropPreview} 0%, ${theme.backdropPreview} 46%, ${theme.swatch} 46%, ${theme.swatch} 100%)`,
                        boxShadow: isSelected
                          ? `0 0 0 2px #fff, 0 0 0 4px ${theme.swatch}`
                          : undefined,
                      }}
                      className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-transform ${
                        isSelected
                          ? 'scale-105'
                          : 'ring-1 ring-slate-200 dark:ring-white/15 group-hover:scale-105'
                      }`}
                    >
                      {isSelected && (
                        <Check className="w-4 h-4 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] stroke-[3]" />
                      )}
                    </span>
                    <span
                      className={`text-[10px] leading-none whitespace-nowrap ${
                        isSelected
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
                      }`}
                    >
                      {theme.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-medium rounded-full bg-[var(--tk-accent-soft)] text-[var(--tk-accent-text)] hover:bg-[var(--tk-accent-soft-hover)] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
