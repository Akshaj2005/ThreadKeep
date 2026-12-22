import { ChatThread } from '../types/chat';

export function formatDateHeader(ms: number): string {
  if (!ms) return 'Undated Messages';
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ms));
}

export function formatShortDate(ms: number): string {
  if (!ms) return 'No date';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ms));
}

export function formatTime(ms: number): string {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatDateTime(ms: number): string {
  if (!ms) return 'Unknown time';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function getDateKey(ms: number): string {
  if (!ms) return 'undated';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatPreviewText(content: string): string {
  return content.replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
}

export function getInitials(name: string): string {
  const words = name.replace(/[^a-zA-Z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CH';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'chat-export'
  );
}

export function exportThreadAsMarkdown(thread: ChatThread, hideOoc: boolean): void {
  const msgs = hideOoc ? thread.messages.filter((m) => !m.isOoc) : thread.messages;
  const lines: string[] = [
    `# ${thread.title}`,
    `Chat ID: ${thread.chatId}`,
    `Messages: ${msgs.length}`,
    '',
    '---',
    '',
  ];

  for (const m of msgs) {
    const speaker = m.sender === 'user' ? 'You' : thread.characterName;
    const time = m.timestampMs ? formatDateTime(m.timestampMs) : '';
    const oocTag = m.isOoc ? ' (OOC)' : '';
    lines.push(`### ${speaker}${oocTag}${time ? ` — ${time}` : ''}`);
    lines.push('');
    lines.push(m.content);
    lines.push('');
  }

  triggerDownload(`${slugify(thread.title)}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
}

export function exportThreadAsText(thread: ChatThread, hideOoc: boolean): void {
  const msgs = hideOoc ? thread.messages.filter((m) => !m.isOoc) : thread.messages;
  const lines: string[] = [`${thread.title} (${thread.chatId})`, ''];
  for (const m of msgs) {
    const speaker = m.sender === 'user' ? 'You' : thread.characterName;
    const time = m.timestampMs ? `[${formatDateTime(m.timestampMs)}] ` : '';
    lines.push(`${time}${speaker}:`);
    lines.push(m.content);
    lines.push('');
  }
  triggerDownload(`${slugify(thread.title)}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
}

export function exportThreadAsJson(thread: ChatThread, hideOoc: boolean): void {
  const msgs = hideOoc ? thread.messages.filter((m) => !m.isOoc) : thread.messages;
  const payload = {
    chat_id: thread.chatId,
    title: thread.title,
    character_name: thread.characterName,
    message_count: msgs.length,
    messages: msgs.map((m) => ({
      id: m.id,
      sender: m.sender,
      is_ooc: m.isOoc,
      timestamp: m.createTime,
      content: m.content,
      image_path: m.imagePath,
    })),
  };
  triggerDownload(
    `${slugify(thread.title)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
}
