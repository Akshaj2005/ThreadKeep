import { ArchiveStats, ChatThread, ParsedArchiveResult } from '../types/chat';

const DB_NAME = 'threadkeep_archive_db';
const DB_VERSION = 1;
const STORE_NAME = 'archives';
const ARCHIVE_KEY = 'current_archive';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveArchiveToLocal(archive: {
  threads: ChatThread[];
  stats: ArchiveStats;
}): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(archive, ARCHIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Silent fallback if storage quota exceeded or private browsing blocks IDB
  }
}

export async function loadArchiveFromLocal(): Promise<{
  threads: ChatThread[];
  stats: ArchiveStats;
} | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ARCHIVE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearLocalArchive(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(ARCHIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function mergeArchives(
  existing: { threads: ChatThread[]; stats: ArchiveStats } | null,
  incoming: ParsedArchiveResult
): { threads: ChatThread[]; stats: ArchiveStats } {
  if (!existing || existing.threads.length === 0) {
    return { threads: incoming.threads, stats: incoming.stats };
  }

  const threadMap = new Map<string, ChatThread>();
  for (const t of existing.threads) {
    threadMap.set(t.chatId, { ...t, messages: [...t.messages] });
  }

  for (const inc of incoming.threads) {
    const prev = threadMap.get(inc.chatId);
    if (!prev) {
      threadMap.set(inc.chatId, inc);
      continue;
    }

    const existingMsgIds = new Set(prev.messages.map((m) => `${m.id}::${m.timestampMs}`));
    for (const msg of inc.messages) {
      const key = `${msg.id}::${msg.timestampMs}`;
      if (!existingMsgIds.has(key)) {
        prev.messages.push(msg);
        existingMsgIds.add(key);
      }
    }
    prev.messages.sort((a, b) => a.timestampMs - b.timestampMs);
    const ts = prev.messages.map((m) => m.timestampMs).filter((t) => t > 0);
    prev.firstTimestampMs = ts.length ? Math.min(...ts) : prev.firstTimestampMs;
    prev.lastTimestampMs = ts.length ? Math.max(...ts) : prev.lastTimestampMs;
    prev.oocCount = prev.messages.filter((m) => m.isOoc).length;
    if (!prev.avatarUrl && inc.avatarUrl) prev.avatarUrl = inc.avatarUrl;
  }

  const mergedThreads = Array.from(threadMap.values()).sort(
    (a, b) => b.lastTimestampMs - a.lastTimestampMs
  );

  const totalMessages = mergedThreads.reduce((acc, t) => acc + t.messages.length, 0);
  const totalOocMessages = mergedThreads.reduce((acc, t) => acc + t.oocCount, 0);

  return {
    threads: mergedThreads,
    stats: {
      totalThreads: mergedThreads.length,
      totalMessages,
      totalOocMessages,
      totalSwipes: existing.stats.totalSwipes + incoming.stats.totalSwipes,
      duplicatesRemoved: existing.stats.duplicatesRemoved + incoming.stats.duplicatesRemoved,
      emptySkipped: existing.stats.emptySkipped + incoming.stats.emptySkipped,
      inferredCount: existing.stats.inferredCount + incoming.stats.inferredCount,
      importedFiles: Array.from(
        new Set([...existing.stats.importedFiles, ...incoming.stats.importedFiles])
      ),
      lastImportedAt: Date.now(),
    },
  };
}
