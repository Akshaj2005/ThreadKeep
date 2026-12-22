import { ArchiveStats, ChatThread } from '../types/chat';
import {
  ColorThemeId,
  DEFAULT_COLOR_THEME,
  isValidColorTheme,
} from './themes';

export interface WorkspaceSnapshot {
  format: 'threadkeep-workspace';
  version: 1;
  exportedAt: number;
  threads: ChatThread[];
  stats: ArchiveStats;
  userAvatarUrl: string | null;
  theme: 'dark' | 'light';
  colorTheme: ColorThemeId;
}

export function isWorkspaceSnapshot(data: unknown): data is WorkspaceSnapshot {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.format === 'threadkeep-workspace' &&
    Array.isArray(obj.threads) &&
    typeof obj.stats === 'object' &&
    obj.stats !== null
  );
}

export function tryParseWorkspaceSnapshotText(text: string): WorkspaceSnapshot | null {
  try {
    const parsed = JSON.parse(text.trim());
    if (isWorkspaceSnapshot(parsed)) {
      const rawColor = (parsed as unknown as Record<string, unknown>).colorTheme;
      return {
        format: 'threadkeep-workspace',
        version: 1,
        exportedAt:
          typeof parsed.exportedAt === 'number' ? parsed.exportedAt : Date.now(),
        threads: parsed.threads,
        stats: parsed.stats,
        userAvatarUrl:
          typeof parsed.userAvatarUrl === 'string' ? parsed.userAvatarUrl : null,
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        colorTheme: isValidColorTheme(rawColor) ? rawColor : DEFAULT_COLOR_THEME,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function exportWorkspaceSnapshot(payload: {
  threads: ChatThread[];
  stats: ArchiveStats;
  userAvatarUrl: string | null;
  isDark: boolean;
  colorTheme: ColorThemeId;
}): void {
  const snapshot: WorkspaceSnapshot = {
    format: 'threadkeep-workspace',
    version: 1,
    exportedAt: Date.now(),
    threads: payload.threads,
    stats: payload.stats,
    userAvatarUrl: payload.userAvatarUrl,
    theme: payload.isDark ? 'dark' : 'light',
    colorTheme: payload.colorTheme,
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `threadkeep-workspace-${dateStamp}.json`;
  const blob = new Blob([JSON.stringify(snapshot)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
