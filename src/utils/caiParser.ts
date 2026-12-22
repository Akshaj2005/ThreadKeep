import JSZip from 'jszip';
import {
  ArchiveStats,
  ChatMessage,
  ChatThread,
  MessageCandidate,
  MessageSender,
  ParsedArchiveResult,
} from '../types/chat';

interface RawMessageRecord {
  chatId: string;
  turnId?: string;
  candidateId: string;
  content: string;
  createTime: string;
  timestampMs: number;
  imagePath: string | null;
  explicitSender?: MessageSender;
  authorName?: string;
  characterName?: string;
  characterId?: string;
  chatTitle?: string;
  isPrimaryCandidate?: boolean;
}

interface CharacterMeta {
  id?: string;
  name?: string;
  title?: string;
  greeting?: string;
  avatarPath?: string;
}

interface ChatMeta {
  chatId: string;
  title?: string;
  characterId?: string;
  characterName?: string;
}

export function parseCaiTimestamp(raw: unknown): { iso: string; ms: number } {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    return { iso: new Date(ms).toISOString(), ms };
  }
  if (typeof raw !== 'string' || !raw.trim()) {
    return { iso: '', ms: 0 };
  }
  let normalized = raw.trim();
  // Convert Python datetime "2025-12-17 11:58:17.212133+00:00" -> ISO
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(normalized)) {
    normalized = normalized.replace(/\s+/, 'T');
  }
  // Truncate microseconds (>3 fractional digits) to milliseconds for reliable Date.parse
  normalized = normalized.replace(/(\.\d{3})\d+/, '$1');
  // Convert "+00:00" or "+0000" cleanly if needed
  const parsed = Date.parse(normalized);
  if (!Number.isNaN(parsed)) {
    return { iso: new Date(parsed).toISOString(), ms: parsed };
  }
  const fallback = Date.parse(raw.trim());
  if (!Number.isNaN(fallback)) {
    return { iso: new Date(fallback).toISOString(), ms: fallback };
  }
  return { iso: raw.trim(), ms: 0 };
}

/**
 * Tolerant JSON parser that handles standard JSON, NDJSON/JSONL,
 * and partial/truncated JSON array snippets (like pasted excerpts ending in a trailing comma).
 */
export function parseMessyJsonText(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return [];

  // 1. Standard JSON
  try {
    return JSON.parse(trimmed);
  } catch {
    // continue to recovery strategies
  }

  // 2. Clean trailing commas and auto-close unclosed brackets/braces for pasted snippets
  let candidate = trimmed;
  // Remove leading/trailing markdown code fences if pasted from somewhere
  candidate = candidate.replace(/^```(?:json|jsonl)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // If it starts with '{' and contains multiple comma-separated objects without outer '['
  if (candidate.startsWith('{') && !candidate.endsWith('}')) {
    // fall through to bracket balancing
  } else if (candidate.startsWith('{') && /\}\s*,\s*\{/.test(candidate)) {
    candidate = `[${candidate}]`;
  }

  // Strip trailing comma before closing or EOF
  candidate = candidate.replace(/,\s*([\]\}])?$/g, '$1');

  // Balance brackets/braces if truncated mid-array
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === ']' || ch === '}') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  if (!inString && stack.length > 0) {
    const repaired = candidate.replace(/,\s*$/, '') + stack.reverse().join('');
    try {
      return JSON.parse(repaired);
    } catch {
      // continue
    }
  }

  // 3. Try removing trailing incomplete object after last complete '}'
  const lastBrace = candidate.lastIndexOf('}');
  if (lastBrace !== -1) {
    let sliced = candidate.slice(0, lastBrace + 1).replace(/,\s*$/, '');
    if (sliced.startsWith('[') && !sliced.endsWith(']')) {
      sliced += ']';
    } else if (!sliced.startsWith('[') && sliced.startsWith('{')) {
      sliced = `[${sliced}]`;
    }
    try {
      return JSON.parse(sliced);
    } catch {
      // continue
    }
  }

  // 4. NDJSON / JSONL (one object per line)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/,$/, ''))
    .filter(Boolean);
  if (lines.length > 1) {
    const objs: unknown[] = [];
    for (const line of lines) {
      try {
        objs.push(JSON.parse(line));
      } catch {
        // skip invalid line
      }
    }
    if (objs.length > 0) return objs;
  }

  throw new Error('Could not parse JSON content. Ensure the file is valid JSON, JSONL, or a Character.AI backup snippet.');
}

export function detectIsOoc(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed) return false;
  if (/^\(\(?[\s\S]+\)\)?$/.test(trimmed)) return true;
  if (/^\[OOC[:\s\]]/i.test(trimmed)) return true;
  if (/^OOC:/i.test(trimmed)) return true;
  // Unbalanced trailing ")" typical in casual RP OOC notes like "Okk so in my previous roleplay... )"
  if (!trimmed.startsWith('*') && trimmed.endsWith(')') && !trimmed.includes('(')) return true;
  return false;
}

export function inferSender(
  content: string,
  isOoc: boolean,
  indexInThread: number
): MessageSender {
  const trimmed = content.trim();
  if (isOoc) return 'user';

  // Common user OOC / meta conversational openers
  if (/^(okk|ok|okay|wait|hold on|hey|sorry|bro|can we|can you|let's|my character|in my previous)/i.test(trimmed)) {
    return 'user';
  }

  // Second-person RP narration ("*As you settle... you feel...*") is overwhelmingly Character/AI narrator
  const secondPersonHits = (trimmed.match(/\b(you|your|you're|you've|yourself)\b/gi) || []).length;
  const firstPersonHits = (trimmed.match(/\b(I|I'm|I've|I'll|my|me|myself)\b/g) || []).length;

  // Check if message has quotes containing dialogue vs narration
  const hasNarrationStars = /\*[^*]+\*/.test(trimmed);

  if (hasNarrationStars && secondPersonHits > firstPersonHits) {
    return 'character';
  }
  if (firstPersonHits > secondPersonHits && !/^["“]/.test(trimmed)) {
    return 'user';
  }
  if (secondPersonHits >= 2 && firstPersonHits === 0) {
    return 'character';
  }

  // Opening greeting in a thread is typically character
  if (indexInThread === 0) return 'character';

  // Fallback alternation
  return indexInThread % 2 === 0 ? 'character' : 'user';
}

function deriveThreadTitle(messages: ChatMessage[], chatId: string): string {
  // Look at first few character messages for character/scene names or clean opening phrase
  const firstChar = messages.find((m) => m.sender === 'character' && !m.isOoc) || messages[0];
  if (!firstChar) return `Chat ${chatId.slice(0, 8)}`;

  const clean = firstChar.content
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return `Chat ${chatId.slice(0, 8)}`;

  // Extract notable dialogue or setting snippet
  const match = clean.match(/^.+?[.!?\n]/);
  const sentence = match ? match[0].trim() : clean;
  if (sentence.length <= 42) return sentence;
  return `${sentence.slice(0, 39).trimEnd()}…`;
}

function deriveCharacterName(messages: ChatMessage[], title: string, chatId: string): string {
  // Check if any message has explicit authorName for character
  const named = messages.find((m) => m.sender === 'character' && m.authorName);
  if (named?.authorName) return named.authorName;

  // Check for "Sister X" or proper-noun dialogue cues if present, else use clean short label
  const shortTitle = title.length <= 28 ? title : `Character · ${chatId.slice(0, 6)}`;
  return shortTitle;
}

function extractExplicitSender(obj: Record<string, unknown>): {
  sender?: MessageSender;
  authorName?: string;
} {
  const author = obj.author as Record<string, unknown> | undefined;
  if (author && typeof author === 'object') {
    const authorName = typeof author.name === 'string' ? author.name : undefined;
    if (typeof author.is_human === 'boolean') {
      return { sender: author.is_human ? 'user' : 'character', authorName };
    }
  }
  if (typeof obj.is_human === 'boolean') {
    return {
      sender: obj.is_human ? 'user' : 'character',
      authorName: typeof obj.name === 'string' ? obj.name : undefined,
    };
  }
  if (typeof obj.is_user === 'boolean') {
    return { sender: obj.is_user ? 'user' : 'character' };
  }
  if (typeof obj.src__is_human === 'boolean') {
    return {
      sender: obj.src__is_human ? 'user' : 'character',
      authorName: typeof obj.src__name === 'string' ? obj.src__name : undefined,
    };
  }
  if (typeof obj.role === 'string') {
    const r = obj.role.toLowerCase();
    if (r === 'user' || r === 'human') return { sender: 'user' };
    if (r === 'assistant' || r === 'character' || r === 'bot' || r === 'model') {
      return { sender: 'character' };
    }
  }
  if (typeof obj.sender === 'string') {
    const s = obj.sender.toLowerCase();
    if (s === 'user' || s === 'human') return { sender: 'user' };
    if (s === 'character' || s === 'bot' || s === 'ai') return { sender: 'character' };
  }
  return {};
}

function collectRecordsFromParsedData(
  data: unknown,
  rawMessages: RawMessageRecord[],
  charactersMap: Map<string, CharacterMeta>,
  chatsMap: Map<string, ChatMeta>
): void {
  if (!data) return;

  if (Array.isArray(data)) {
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;

      // Character metadata entry (characters.json)
      if (
        ('participant__name' in obj || 'greeting' in obj || 'avatar_rel_path' in obj) &&
        !('raw_content' in obj) &&
        !('candidates' in obj)
      ) {
        const id = String(obj.external_id || obj.character_id || obj.id || '');
        const name = String(obj.name || obj.participant__name || obj.title || '');
        if (id || name) {
          charactersMap.set(id || name, {
            id,
            name,
            title: typeof obj.title === 'string' ? obj.title : undefined,
            greeting: typeof obj.greeting === 'string' ? obj.greeting : undefined,
            avatarPath:
              typeof obj.avatar_rel_path === 'string'
                ? obj.avatar_rel_path
                : typeof obj.avatar_file_name === 'string'
                ? obj.avatar_file_name
                : undefined,
          });
        }
        continue;
      }

      // Chat session metadata entry (chats.json without messages)
      if (
        ('chat_id' in obj || 'external_id' in obj) &&
        !('raw_content' in obj) &&
        !('text' in obj) &&
        !('candidates' in obj) &&
        !('msgs' in obj) &&
        !('messages' in obj)
      ) {
        const chatId = String(obj.chat_id || obj.external_id || obj.id || '');
        if (chatId) {
          chatsMap.set(chatId, {
            chatId,
            title: typeof obj.title === 'string' ? obj.title : undefined,
            characterId: typeof obj.character_id === 'string' ? obj.character_id : undefined,
            characterName:
              typeof obj.character_name === 'string'
                ? obj.character_name
                : typeof obj.char_name === 'string'
                ? obj.char_name
                : undefined,
          });
        }
        continue;
      }

      // Turn object with candidates[] (official CAI turns.json)
      if ('candidates' in obj && Array.isArray(obj.candidates)) {
        const turnKey = obj.turn_key as Record<string, unknown> | undefined;
        const chatId = String(
          turnKey?.chat_id || obj.chat_id || obj.conversation_id || 'default-chat'
        );
        const turnId = String(turnKey?.turn_id || obj.turn_id || obj.id || '');
        const primaryCandId = String(
          obj.primary_candidate_id || obj.selected_candidate_id || ''
        );
        const { sender, authorName } = extractExplicitSender(obj);

        for (const cand of obj.candidates) {
          if (!cand || typeof cand !== 'object') continue;
          const c = cand as Record<string, unknown>;
          const content = String(c.raw_content ?? c.text ?? c.content ?? '');
          const candidateId = String(
            c.candidate_id || c.id || `${turnId}-${Math.random().toString(36).slice(2, 8)}`
          );
          const { iso, ms } = parseCaiTimestamp(c.create_time || obj.create_time);
          rawMessages.push({
            chatId,
            turnId: turnId || undefined,
            candidateId,
            content,
            createTime: iso,
            timestampMs: ms,
            imagePath:
              typeof c.tti_image_rel_path === 'string' ? c.tti_image_rel_path : null,
            explicitSender: sender,
            authorName,
            isPrimaryCandidate: primaryCandId ? candidateId === primaryCandId : undefined,
          });
        }
        continue;
      }

      // Nested chat object containing messages/msgs/turns
      if ('msgs' in obj || 'messages' in obj || 'turns' in obj) {
        const chatId = String(
          obj.chat_id || obj.external_id || obj.id || `chat-${Math.random().toString(36).slice(2, 8)}`
        );
        const charName =
          typeof obj.character_name === 'string'
            ? obj.character_name
            : typeof obj.char_name === 'string'
            ? obj.char_name
            : typeof obj.title === 'string'
            ? obj.title
            : undefined;
        if (charName) {
          chatsMap.set(chatId, {
            chatId,
            title: typeof obj.title === 'string' ? obj.title : charName,
            characterName: charName,
          });
        }
        const nested = (obj.msgs || obj.messages || obj.turns) as unknown[];
        if (Array.isArray(nested)) {
          for (const m of nested) {
            if (m && typeof m === 'object') {
              collectRecordsFromParsedData(
                [{ ...(m as Record<string, unknown>), chat_id: (m as Record<string, unknown>).chat_id || chatId }],
                rawMessages,
                charactersMap,
                chatsMap
              );
            }
          }
        }
        continue;
      }

      // Flat message record (user's exact snippet format!)
      if (
        'raw_content' in obj ||
        'text' in obj ||
        'content' in obj ||
        'message' in obj
      ) {
        const turnKey = obj.turn_key as Record<string, unknown> | undefined;
        const chatId = String(
          obj.chat_id ||
            turnKey?.chat_id ||
            obj.history_id ||
            obj.external_id ||
            obj.conversation_id ||
            'default-chat'
        );
        const content = String(
          obj.raw_content ?? obj.text ?? obj.content ?? obj.message ?? ''
        );
        const candidateId = String(
          obj.candidate_id ||
            obj.id ||
            obj.uuid ||
            `msg-${rawMessages.length}-${Math.random().toString(36).slice(2, 7)}`
        );
        const { iso, ms } = parseCaiTimestamp(
          obj.create_time ?? obj.created_at ?? obj.created ?? obj.timestamp
        );
        const { sender, authorName } = extractExplicitSender(obj);

        rawMessages.push({
          chatId,
          turnId:
            typeof obj.turn_id === 'string'
              ? obj.turn_id
              : typeof turnKey?.turn_id === 'string'
              ? turnKey.turn_id
              : undefined,
          candidateId,
          content,
          createTime: iso,
          timestampMs: ms,
          imagePath:
            typeof obj.tti_image_rel_path === 'string'
              ? obj.tti_image_rel_path
              : typeof obj.image_rel_path === 'string'
              ? obj.image_rel_path
              : null,
          explicitSender: sender,
          authorName,
          characterName:
            typeof obj.character_name === 'string'
              ? obj.character_name
              : typeof obj.char_name === 'string'
              ? obj.char_name
              : undefined,
          characterId:
            typeof obj.character_id === 'string' ? obj.character_id : undefined,
          chatTitle: typeof obj.title === 'string' ? obj.title : undefined,
        });
      }
    }
    return;
  }

  if (typeof data === 'object') {
    const root = data as Record<string, unknown>;

    // CAI Tools info object
    if (root.info && typeof root.info === 'object') {
      const info = root.info as Record<string, unknown>;
      const charObj = (info.character || info) as Record<string, unknown>;
      if (charObj && typeof charObj === 'object') {
        const id = String(charObj.external_id || charObj.id || 'default-char');
        const name = String(charObj.name || charObj.title || '');
        if (name) {
          charactersMap.set(id, {
            id,
            name,
            title: typeof charObj.title === 'string' ? charObj.title : undefined,
            greeting: typeof charObj.greeting === 'string' ? charObj.greeting : undefined,
          });
        }
      }
    }

    // CAI Tools histories dictionary: { histories: { "id": { msgs: [...] } } }
    if (root.histories && typeof root.histories === 'object' && !Array.isArray(root.histories)) {
      const histories = root.histories as Record<string, unknown>;
      for (const [histId, histVal] of Object.entries(histories)) {
        if (histVal && typeof histVal === 'object') {
          const h = histVal as Record<string, unknown>;
          const msgs = (h.msgs || h.messages || h.turns) as unknown[];
          if (Array.isArray(msgs)) {
            collectRecordsFromParsedData(
              msgs.map((m) =>
                m && typeof m === 'object'
                  ? { ...(m as Record<string, unknown>), chat_id: histId }
                  : m
              ),
              rawMessages,
              charactersMap,
              chatsMap
            );
          }
        }
      }
    }

    // Standard top-level arrays
    for (const key of [
      'characters',
      'bots',
      'chats',
      'chat_sessions',
      'conversations',
      'messages',
      'chat_messages',
      'turns',
      'msgs',
      'data',
      'histories',
    ]) {
      if (Array.isArray(root[key])) {
        collectRecordsFromParsedData(root[key], rawMessages, charactersMap, chatsMap);
      }
    }

    // Single message object passed directly
    if ('raw_content' in root || 'text' in root || 'candidates' in root) {
      collectRecordsFromParsedData([root], rawMessages, charactersMap, chatsMap);
    }
  }
}

export async function parseBackupInputs(
  inputs: Array<{ name: string; text?: string; file?: File }>
): Promise<ParsedArchiveResult> {
  const rawMessages: RawMessageRecord[] = [];
  const charactersMap = new Map<string, CharacterMeta>();
  const chatsMap = new Map<string, ChatMeta>();
  const imageAssets = new Map<string, string>();
  const importedFiles: string[] = [];
  const warnings: string[] = [];

  for (const input of inputs) {
    const lowerName = input.name.toLowerCase();

    if (input.file && lowerName.endsWith('.zip')) {
      importedFiles.push(input.name);
      const zip = await JSZip.loadAsync(input.file);
      const entries = Object.values(zip.files);

      for (const entry of entries) {
        if (entry.dir) continue;
        const entryLower = entry.name.toLowerCase();
        if (entryLower.endsWith('.json') || entryLower.endsWith('.jsonl') || entryLower.endsWith('.txt')) {
          try {
            const text = await entry.async('string');
            const parsed = parseMessyJsonText(text);
            collectRecordsFromParsedData(parsed, rawMessages, charactersMap, chatsMap);
          } catch (err) {
            warnings.push(`Skipped "${entry.name}": ${(err as Error).message}`);
          }
        } else if (/\.(png|jpe?g|webp|gif)$/i.test(entryLower)) {
          try {
            const base64 = await entry.async('base64');
            const ext = entryLower.endsWith('.png')
              ? 'image/png'
              : entryLower.endsWith('.webp')
              ? 'image/webp'
              : entryLower.endsWith('.gif')
              ? 'image/gif'
              : 'image/jpeg';
            const dataUrl = `data:${ext};base64,${base64}`;
            imageAssets.set(entry.name, dataUrl);
            const baseName = entry.name.split('/').pop();
            if (baseName) imageAssets.set(baseName, dataUrl);
          } catch {
            // ignore unreadable image
          }
        }
      }
      continue;
    }

    const text = input.text ?? (input.file ? await input.file.text() : '');
    importedFiles.push(input.name);
    try {
      const parsed = parseMessyJsonText(text);
      collectRecordsFromParsedData(parsed, rawMessages, charactersMap, chatsMap);
    } catch (err) {
      warnings.push(`Error in "${input.name}": ${(err as Error).message}`);
    }
  }

  // Deduplicate & clean raw messages
  const seenCandidateKeys = new Set<string>();
  let duplicatesRemoved = 0;
  let emptySkipped = 0;

  const cleanedRecords: RawMessageRecord[] = [];
  for (const rec of rawMessages) {
    const contentClean = rec.content.replace(/\u0000/g, '').trim();
    if (!contentClean && !rec.imagePath) {
      emptySkipped++;
      continue;
    }
    const dedupKey = `${rec.chatId}::${rec.candidateId}::${rec.timestampMs}::${contentClean.slice(0, 64)}`;
    if (seenCandidateKeys.has(dedupKey)) {
      duplicatesRemoved++;
      continue;
    }
    seenCandidateKeys.add(dedupKey);
    cleanedRecords.push({ ...rec, content: rec.content.trim() });
  }

  // Group records by chatId
  const byChat = new Map<string, RawMessageRecord[]>();
  for (const rec of cleanedRecords) {
    const list = byChat.get(rec.chatId) || [];
    list.push(rec);
    byChat.set(rec.chatId, list);
  }

  const threads: ChatThread[] = [];
  let totalMessages = 0;
  let totalOocMessages = 0;
  let totalSwipes = 0;
  let inferredCount = 0;

  for (const [chatId, records] of byChat.entries()) {
    // Sort records chronologically ascending (place undated messages at the end)
    records.sort((a, b) => {
      if (a.timestampMs === 0 && b.timestampMs === 0) return 0;
      if (a.timestampMs === 0) return 1;
      if (b.timestampMs === 0) return -1;
      return a.timestampMs - b.timestampMs;
    });

    // Group candidates sharing a turnId into single messages with swipes
    const turnGroups: RawMessageRecord[][] = [];
    const turnMap = new Map<string, RawMessageRecord[]>();

    for (const rec of records) {
      if (rec.turnId) {
        let group = turnMap.get(rec.turnId);
        if (!group) {
          group = [];
          turnMap.set(rec.turnId, group);
          turnGroups.push(group);
        }
        group.push(rec);
      } else {
        turnGroups.push([rec]);
      }
    }

    // Re-sort turn groups by earliest timestamp in group
    turnGroups.sort((a, b) => a[0].timestampMs - b[0].timestampMs);

    const messages: ChatMessage[] = [];
    let threadOocCount = 0;
    let threadHasInferred = false;

    turnGroups.forEach((group, idx) => {
      const candidates: MessageCandidate[] = group.map((g) => {
        const imgKey = g.imagePath ? g.imagePath.replace(/^\.?\//, '') : null;
        const imageUrl = imgKey
          ? imageAssets.get(imgKey) || imageAssets.get(imgKey.split('/').pop() || '')
          : undefined;
        return {
          candidateId: g.candidateId,
          content: g.content,
          createTime: g.createTime,
          timestampMs: g.timestampMs,
          imagePath: g.imagePath,
          imageUrl,
        };
      });

      const primaryIdx = Math.max(
        0,
        group.findIndex((g) => g.isPrimaryCandidate)
      );
      const primary = group[primaryIdx] || group[0];
      const isOoc = detectIsOoc(primary.content);
      const hasExplicit = Boolean(primary.explicitSender);
      const sender: MessageSender =
        primary.explicitSender || inferSender(primary.content, isOoc, idx);

      if (!hasExplicit) {
        inferredCount++;
        threadHasInferred = true;
      }
      if (isOoc) {
        threadOocCount++;
        totalOocMessages++;
      }
      if (candidates.length > 1) {
        totalSwipes += candidates.length - 1;
      }

      messages.push({
        id: primary.turnId || primary.candidateId,
        chatId,
        turnId: primary.turnId,
        sender,
        senderInferred: !hasExplicit,
        isOoc,
        content: primary.content,
        createTime: primary.createTime,
        timestampMs: primary.timestampMs,
        imagePath: primary.imagePath,
        imageUrl: candidates[primaryIdx]?.imageUrl,
        candidates,
        activeCandidateIndex: primaryIdx,
        authorName: primary.authorName,
      });
    });

    totalMessages += messages.length;

    const chatMeta = chatsMap.get(chatId);
    const charMeta =
      (chatMeta?.characterId && charactersMap.get(chatMeta.characterId)) ||
      (records[0]?.characterId && charactersMap.get(records[0].characterId)) ||
      (charactersMap.size === 1 ? Array.from(charactersMap.values())[0] : undefined);

    const derivedTitle =
      chatMeta?.title ||
      records.find((r) => r.chatTitle)?.chatTitle ||
      charMeta?.name ||
      deriveThreadTitle(messages, chatId);

    const characterName =
      chatMeta?.characterName ||
      records.find((r) => r.characterName)?.characterName ||
      charMeta?.name ||
      deriveCharacterName(messages, derivedTitle, chatId);

    const avatarPath = charMeta?.avatarPath?.replace(/^\.?\//, '');
    const avatarUrl = avatarPath
      ? imageAssets.get(avatarPath) || imageAssets.get(avatarPath.split('/').pop() || '')
      : undefined;

    const timestamps = messages.map((m) => m.timestampMs).filter((t) => t > 0);
    const firstTimestampMs = timestamps.length ? Math.min(...timestamps) : 0;
    const lastTimestampMs = timestamps.length ? Math.max(...timestamps) : 0;

    threads.push({
      chatId,
      title: derivedTitle,
      characterName,
      characterId: chatMeta?.characterId || charMeta?.id,
      avatarUrl,
      starred: false,
      swappedSides: false,
      hasInferredSenders: threadHasInferred,
      messages,
      firstTimestampMs,
      lastTimestampMs,
      oocCount: threadOocCount,
      sourceLabel: importedFiles[0],
    });
  }

  // Sort threads newest activity first
  threads.sort((a, b) => b.lastTimestampMs - a.lastTimestampMs);

  return {
    threads,
    stats: {
      totalThreads: threads.length,
      totalMessages,
      totalOocMessages,
      totalSwipes,
      duplicatesRemoved,
      emptySkipped,
      inferredCount,
      importedFiles,
      lastImportedAt: Date.now(),
    },
    warnings,
  };
}
