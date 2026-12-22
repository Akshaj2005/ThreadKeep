import React, { useRef, useState } from 'react';
import {
  Download,
  FileArchive,
  FileJson,
  FolderOpen,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_BACKUP_JSON } from '../data/sampleBackup';
import { parseBackupInputs } from '../utils/caiParser';
import { ParsedArchiveResult } from '../types/chat';
import {
  tryParseWorkspaceSnapshotText,
  WorkspaceSnapshot,
} from '../utils/workspaceBackup';

interface UploadWorkspaceProps {
  hasExistingArchive: boolean;
  isModal?: boolean;
  onClose?: () => void;
  onImportComplete: (result: ParsedArchiveResult, mode: 'replace' | 'merge') => void;
  onRestoreWorkspace?: (snapshot: WorkspaceSnapshot) => void;
  onExportWorkspace?: () => void;
  onClearArchive?: () => void;
}

export const UploadWorkspace: React.FC<UploadWorkspaceProps> = ({
  hasExistingArchive,
  isModal = false,
  onClose,
  onImportComplete,
  onRestoreWorkspace,
  onExportWorkspace,
  onClearArchive,
}) => {
  const [activeTab, setActiveTab] = useState<'files' | 'paste'>('files');
  const [importMode, setImportMode] = useState<'replace' | 'merge'>(
    hasExistingArchive ? 'merge' : 'replace'
  );
  const [pastedText, setPastedText] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setIsProcessing(true);

    try {
      // Auto-detect a single exported ThreadKeep Workspace snapshot JSON
      if (
        fileList.length === 1 &&
        fileList[0].name.toLowerCase().endsWith('.json') &&
        onRestoreWorkspace
      ) {
        const text = await fileList[0].text();
        const snapshot = tryParseWorkspaceSnapshotText(text);
        if (snapshot) {
          onRestoreWorkspace(snapshot);
          return;
        }
      }

      const inputs = Array.from(fileList).map((file) => ({
        name: file.name,
        file,
      }));
      const result = await parseBackupInputs(inputs);
      if (result.threads.length === 0) {
        setErrorMsg(
          result.warnings[0] ||
            'No chat messages were found in the selected files. Supported formats: ThreadKeep workspace .json, Character.AI .zip exports, chats.json, turns.json, or raw message arrays.'
        );
      } else {
        onImportComplete(result, hasExistingArchive ? importMode : 'replace');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to read backup files.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePasteSubmit = async () => {
    if (!pastedText.trim()) {
      setErrorMsg('Paste a Character.AI JSON snippet or ThreadKeep workspace JSON first.');
      return;
    }
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      if (onRestoreWorkspace) {
        const snapshot = tryParseWorkspaceSnapshotText(pastedText);
        if (snapshot) {
          onRestoreWorkspace(snapshot);
          return;
        }
      }

      const result = await parseBackupInputs([
        { name: 'pasted-backup.json', text: pastedText },
      ]);
      if (result.threads.length === 0) {
        setErrorMsg(
          result.warnings[0] || 'No valid messages found in the pasted text.'
        );
      } else {
        onImportComplete(result, hasExistingArchive ? importMode : 'replace');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not parse pasted snippet.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadSample = async () => {
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const result = await parseBackupInputs([
        { name: 'sample-cai-backup.json', text: SAMPLE_BACKUP_JSON },
      ]);
      onImportComplete(result, 'replace');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to load sample archive.');
    } finally {
      setIsProcessing(false);
    }
  };

  const containerClasses = isModal
    ? 'w-full max-w-2xl bg-white dark:bg-[var(--tk-card-bg)] border border-white/80 dark:border-[var(--tk-accent-border)] rounded-[26px] shadow-[0_24px_60px_var(--tk-shadow-accent)] overflow-hidden'
    : 'w-full max-w-2xl mx-auto bg-white dark:bg-[var(--tk-card-bg)] border border-white/80 dark:border-[var(--tk-accent-border)] rounded-[26px] shadow-[0_20px_50px_var(--tk-shadow-accent)] overflow-hidden';

  return (
    <div className={containerClasses}>
      <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {hasExistingArchive ? 'Import Character.AI Backup' : 'Open a Character.AI Backup'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Arrange messy JSON dumps, GDPR archives, or partial snippets into readable threads.
          </p>
        </div>
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/90 rounded-full">
            <button
              type="button"
              onClick={() => {
                setActiveTab('files');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'files'
                  ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Upload Files / Zip
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('paste');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'paste'
                  ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Paste JSON Snippet
            </button>
          </div>

          {hasExistingArchive && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/90 rounded-full">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  importMode === 'merge'
                    ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Merge with Current
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  importMode === 'replace'
                    ? 'bg-[var(--tk-accent)] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Replace All
              </button>
            </div>
          )}
        </div>

        {activeTab === 'files' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`border border-dashed rounded-2xl p-8 text-center transition-colors ${
              isDragging
                ? 'border-[var(--tk-accent)] bg-[var(--tk-accent-soft)]'
                : 'border-[var(--tk-accent-border)] bg-[var(--tk-accent-soft)]/50 dark:bg-white/[0.03] hover:border-[var(--tk-accent)]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".json,.jsonl,.txt,.zip"
              onChange={(e) => handleFiles(e.target.files)}
              className="hidden"
            />
            <div className="mx-auto w-12 h-12 rounded-full bg-[var(--tk-accent-soft)] flex items-center justify-center text-[var(--tk-accent-text)] mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Drop your Character.AI backup here, or choose files
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              Supports Character.AI <span className="font-mono">.zip</span> /{' '}
              <span className="font-mono">.json</span> exports and ThreadKeep{' '}
              <span className="font-mono">workspace.json</span> backups
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] disabled:opacity-60 rounded-full shadow-[0_8px_20px_var(--tk-shadow-accent)] transition-colors whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-4 h-4" />
                {isProcessing ? 'Processing…' : 'Select Backup Files'}
              </button>
            </div>
            <div className="mt-5 pt-4 border-t border-[var(--tk-accent-border)]/70 flex items-center justify-center gap-5 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <FileArchive className="w-3.5 h-3.5" />
                GDPR .zip + images
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <FileJson className="w-3.5 h-3.5" />
                Flat or nested JSON
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label
              htmlFor="paste-json-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Paste JSON array, NDJSON lines, or even a partial snippet with trailing commas
            </label>
            <textarea
              id="paste-json-input"
              rows={7}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder='[{"chat_id": "03be0830...", "candidate_id": "...", "raw_content": "Hello...", "create_time": "2025-12-07 03:57:35+00:00"}]'
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--tk-accent)]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handlePasteSubmit}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] disabled:opacity-60 rounded-full shadow-[0_8px_20px_var(--tk-shadow-accent)] transition-colors whitespace-nowrap shrink-0"
              >
                {isProcessing ? 'Parsing…' : 'Parse & Organize'}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
          >
            {errorMsg}
          </div>
        )}

        {hasExistingArchive && onExportWorkspace && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--tk-accent-soft)] border border-[var(--tk-accent-border)] px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Save Full Workspace Backup
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
                Exports cleaned chats, bookmarks, pins, profile photos, and theme into one file
                to import on GitHub or any other device.
              </p>
            </div>
            <button
              type="button"
              onClick={onExportWorkspace}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--tk-accent)] hover:bg-[var(--tk-accent-hover)] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export Workspace
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Runs 100% locally in your browser. Nothing leaves your device.
          </p>
          <div className="flex items-center gap-2">
            {hasExistingArchive && onClearArchive && (
              <button
                type="button"
                onClick={onClearArchive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-full transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Archive
              </button>
            )}
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[var(--tk-accent-text)] bg-[var(--tk-accent-soft)] hover:bg-[var(--tk-accent-soft-hover)] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load Sample Backup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
