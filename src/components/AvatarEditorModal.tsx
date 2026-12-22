import React, { useEffect, useRef, useState } from 'react';
import { Camera, Link2, Trash2, Upload, User, X } from 'lucide-react';
import { ChatThread } from '../types/chat';
import { getInitials } from '../utils/formatters';

export type AvatarTarget = 'character' | 'user';

interface AvatarEditorModalProps {
  thread: ChatThread | null;
  userAvatarUrl: string | null;
  initialTarget: AvatarTarget;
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
        className="w-full max-w-md bg-white dark:bg-[#171429] border border-white/80 dark:border-indigo-950/60 rounded-[26px] shadow-[0_24px_60px_rgba(22,16,74,0.35)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Profile Photo
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
              {target === 'character' && thread ? thread.title : 'Shown across all your chats'}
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

        <div className="p-6 space-y-5">
          {/* Switch between current chat character & your own profile */}
          {thread && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900/90 rounded-full">
              <button
                type="button"
                onClick={() => setTarget('character')}
                className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap truncate ${
                  target === 'character'
                    ? 'bg-[#5446D9] text-white shadow-xs'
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
                    ? 'bg-[#5446D9] text-white shadow-xs'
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
                  className="w-24 h-24 rounded-full object-cover ring-4 ring-[#EEF0FF] dark:ring-[#27214C] shadow-md"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-[#EEF0FF] dark:bg-[#27214C] text-[#5446D9] dark:text-indigo-200 flex items-center justify-center text-2xl font-bold ring-4 ring-slate-100 dark:ring-slate-800/70">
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
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#5446D9] hover:bg-[#4638C7] text-white shadow-md flex items-center justify-center ring-2 ring-white dark:ring-[#171429] transition-colors"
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
                ? 'border-[#5446D9] bg-[#EEF0FF] dark:bg-[#27214C]/60'
                : 'border-indigo-200 dark:border-indigo-900/70 bg-[#F8F7FF] dark:bg-[#110E22]'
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
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#5446D9] hover:bg-[#4638C7] disabled:opacity-60 rounded-full transition-colors"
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
                className="flex-1 min-w-0 h-9 px-3.5 text-xs rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#110E22] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5446D9]"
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
              className="px-5 py-2 text-xs font-medium rounded-full bg-[#EEF0FF] dark:bg-[#27214C] text-[#4B3CC4] dark:text-indigo-200 hover:bg-[#E1E4FF] dark:hover:bg-[#322A60] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
