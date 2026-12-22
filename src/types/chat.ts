export type MessageSender = 'user' | 'character';

export interface MessageCandidate {
  candidateId: string;
  content: string;
  createTime: string;
  timestampMs: number;
  imagePath: string | null;
  imageUrl?: string;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  turnId?: string;
  sender: MessageSender;
  senderInferred: boolean;
  isOoc: boolean;
  content: string;
  createTime: string;
  timestampMs: number;
  imagePath: string | null;
  imageUrl?: string;
  candidates: MessageCandidate[];
  activeCandidateIndex: number;
  authorName?: string;
  bookmarked?: boolean;
  bookmarkLabel?: string;
}

export interface ChatThread {
  chatId: string;
  title: string;
  characterName: string;
  characterId?: string;
  avatarUrl?: string;
  starred: boolean;
  swappedSides: boolean;
  hasInferredSenders: boolean;
  messages: ChatMessage[];
  firstTimestampMs: number;
  lastTimestampMs: number;
  oocCount: number;
  sourceLabel?: string;
}

export interface ArchiveStats {
  totalThreads: number;
  totalMessages: number;
  totalOocMessages: number;
  totalSwipes: number;
  duplicatesRemoved: number;
  emptySkipped: number;
  inferredCount: number;
  importedFiles: string[];
  lastImportedAt: number;
}

export interface ParsedArchiveResult {
  threads: ChatThread[];
  stats: ArchiveStats;
  warnings: string[];
}
