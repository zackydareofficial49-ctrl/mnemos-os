import JSZip from 'jszip';
import { CommitmentItem, MemoryEntry, VaultState } from '@/types/memory';

/**
 * OBSIDIAN CONNECTOR
 * Supports:
 * 1. Rich Obsidian-flavored Markdown (YAML frontmatter, [[wikilinks]], callouts, tasks)
 * 2. Direct Local Vault Folder Sync via File System Access API (showDirectoryPicker)
 * 3. Obsidian URI deep-link launcher (obsidian://new)
 * 4. Full downloadable Obsidian Vault .zip bundle
 */

export function generateObsidianDailyNote(
  dateKey: string,
  memories: MemoryEntry[],
  commitments: CommitmentItem[],
  autoWikilinks = true
): string {
  const dayMemories = memories.filter((m) => m.dateKey === dateKey && m.category !== 'backlog');
  const backlogMemories = memories.filter((m) => m.dateKey === dateKey && m.category === 'backlog');
  const allTags = Array.from(new Set(dayMemories.flatMap((m) => m.tags)));
  const speakers = Array.from(
    new Set(dayMemories.flatMap((m) => m.speakers).filter((s) => s !== 'You'))
  );

  const linkify = (text: string) => {
    if (!autoWikilinks) return text;
    let out = text;
    for (const person of speakers) {
      const re = new RegExp(`\\b(${person})\\b`, 'g');
      out = out.replace(re, '[[$1]]');
    }
    return out;
  };

  const lines: string[] = [
    '---',
    `date: ${dateKey}`,
    'source: recall-personal-memory-os',
    'encrypted_origin: true',
    `memories_count: ${dayMemories.length}`,
    `tags: [${['daily-review', 'recall', ...allTags].map((t) => `"${t}"`).join(', ')}]`,
    '---',
    '',
    `# Daily Memory Review — ${dateKey}`,
    '',
    `> [!summary] Recall Day Snapshot`,
    `> Captured **${dayMemories.length} significant moments**${backlogMemories.length ? ` (${backlogMemories.length} filtered to deep backlog)` : ''} and tracking **${commitments.filter((c) => !c.completed).length} open commitments**.`,
    '',
    '## Significant Moments',
    '',
  ];

  if (dayMemories.length === 0) {
    lines.push('_No significant memories captured on this date._', '');
  } else {
    for (const m of dayMemories) {
      lines.push(`### ${m.timeLabel} — ${m.title}`);
      lines.push(`- **Category:** #${m.category} · **Participants:** ${m.speakers.map((s) => (autoWikilinks && s !== 'You' ? `[[${s}]]` : s)).join(', ')}`);
      lines.push(`- **Summary:** ${linkify(m.summary)}`);
      if (m.tags.length > 0) {
        lines.push(`- **Tags:** ${m.tags.map((t) => `#${t}`).join(' ')}`);
      }
      lines.push('');
      lines.push('<details><summary>Raw Transcript (Local Vault)</summary>');
      lines.push('');
      lines.push('```text');
      lines.push(m.rawTranscript);
      lines.push('```');
      lines.push('</details>');
      lines.push('');
    }
  }

  lines.push('## Commitments & Follow-ups', '');
  for (const c of commitments) {
    const check = c.completed ? 'x' : ' ';
    const due = c.dueLabel ? ` *(Due: ${c.dueLabel})*` : '';
    const who = c.person && autoWikilinks ? ` — [[${c.person}]]` : '';
    lines.push(`- [${check}] ${c.text}${who}${due}`);
  }
  lines.push('');

  if (backlogMemories.length > 0) {
    lines.push('## Deep Backlog (Filtered Ambient Audio)', '');
    for (const b of backlogMemories) {
      lines.push(`- **${b.timeLabel}** — ${b.title}: ${b.summary}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function buildObsidianDeepLink(
  vaultName: string,
  filePath: string,
  content: string
): string {
  const params = new URLSearchParams({
    vault: vaultName || 'Personal-OS',
    file: filePath,
    content,
  });
  return `obsidian://new?${params.toString()}`;
}

export async function syncDirectlyToObsidianFolder(
  state: VaultState
): Promise<{ folderName: string; filesWritten: number }> {
  const win = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle>;
  };
  if (!win.showDirectoryPicker) {
    throw new Error(
      'Direct folder access requires a Chromium browser (Chrome, Edge, Arc, or Brave). Use the Obsidian URI or .zip Vault export instead.'
    );
  }

  const rootHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
  const dailyFolderName = state.connectors.obsidian.dailyFolder || 'Recall-Daily';
  const dailyDir = await rootHandle.getDirectoryHandle(dailyFolderName, { create: true });

  const dateKeys = Array.from(new Set(state.memories.map((m) => m.dateKey))).sort().reverse();
  let filesWritten = 0;

  for (const dateKey of dateKeys) {
    const markdown = generateObsidianDailyNote(
      dateKey,
      state.memories,
      state.commitments,
      state.connectors.obsidian.autoWikilinks
    );
    const fileHandle = await dailyDir.getFileHandle(`${dateKey}.md`, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(markdown);
    await writable.close();
    filesWritten++;
  }

  // Write Index MOC
  const mocHandle = await dailyDir.getFileHandle('_Recall-Index.md', { create: true });
  const mocWritable = await mocHandle.createWritable();
  const mocLines = [
    '# Recall Personal Memory Index',
    '',
    `Last synced: ${new Date().toISOString()}`,
    '',
    '## Daily Reviews',
    ...dateKeys.map((d) => `- [[${d}]]`),
    '',
  ];
  await mocWritable.write(mocLines.join('\n'));
  await mocWritable.close();
  filesWritten++;

  return { folderName: rootHandle.name, filesWritten };
}

export async function downloadObsidianVaultZip(state: VaultState): Promise<void> {
  const zip = new JSZip();
  const folderName = state.connectors.obsidian.dailyFolder || 'Recall-Daily';
  const folder = zip.folder(folderName);
  const dateKeys = Array.from(new Set(state.memories.map((m) => m.dateKey))).sort().reverse();

  for (const dateKey of dateKeys) {
    const md = generateObsidianDailyNote(
      dateKey,
      state.memories,
      state.commitments,
      state.connectors.obsidian.autoWikilinks
    );
    folder?.file(`${dateKey}.md`, md);
  }

  folder?.file(
    '_Recall-Index.md',
    [
      '# Recall Personal Memory Vault (Obsidian MOC)',
      '',
      `Exported: ${new Date().toISOString()}`,
      '',
      '## Daily Memory Notes',
      ...dateKeys.map((d) => `- [[${d}]]`),
      '',
      '## All Open Commitments',
      ...state.commitments
        .filter((c) => !c.completed)
        .map((c) => `- [ ] ${c.text}${c.dueLabel ? ` (${c.dueLabel})` : ''}`),
    ].join('\n')
  );

  // Generate People notes so Obsidian's Graph View mirrors Recall's knowledge network
  const peopleFolder = zip.folder('People');
  const peopleMap = new Map<string, MemoryEntry[]>();
  for (const m of state.memories) {
    if (m.category === 'backlog') continue;
    for (const s of m.speakers) {
      if (!s || s.toLowerCase() === 'you' || s.includes('Background')) continue;
      const list = peopleMap.get(s) ?? [];
      list.push(m);
      peopleMap.set(s, list);
    }
  }
  for (const [person, list] of peopleMap.entries()) {
    peopleFolder?.file(
      `${person}.md`,
      [
        '---',
        `type: person`,
        `interactions: ${list.length}`,
        '---',
        '',
        `# ${person}`,
        '',
        '## Shared Moments',
        ...list.map((m) => `- [[${m.dateKey}]] — **${m.title}**: ${m.summary}`),
        '',
      ].join('\n')
    );
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `recall-obsidian-vault-${new Date().toISOString().slice(0, 10)}.zip`);
}

/**
 * GOOGLE KEEP / GOOGLE NOTES CONNECTOR
 */

export interface KeepTakeoutNote {
  title?: string;
  textContent?: string;
  listContent?: Array<{ text: string; isChecked?: boolean }>;
  labels?: Array<{ name: string }>;
  userEditedTimestampUsec?: number;
  createdTimestampUsec?: number;
}

export function parseGoogleKeepTakeoutJson(jsonText: string): {
  title: string;
  content: string;
  tags: string[];
  checklistItems: Array<{ text: string; completed: boolean }>;
  timestampIso: string;
} {
  const data = JSON.parse(jsonText) as KeepTakeoutNote;
  const title = data.title?.trim() || 'Imported Google Keep Note';
  const checklistItems = (data.listContent ?? []).map((item) => ({
    text: item.text,
    completed: Boolean(item.isChecked),
  }));

  const parts: string[] = [];
  if (data.textContent?.trim()) parts.push(data.textContent.trim());
  if (checklistItems.length > 0) {
    parts.push(
      checklistItems.map((i) => `${i.completed ? '[x]' : '[ ]'} ${i.text}`).join('\n')
    );
  }

  const usec = data.userEditedTimestampUsec || data.createdTimestampUsec;
  const timestampIso = usec ? new Date(Math.floor(usec / 1000)).toISOString() : new Date().toISOString();
  const tags = ['google-keep', ...(data.labels ?? []).map((l) => l.name.toLowerCase().replace(/\s+/g, '-'))];

  return {
    title,
    content: parts.join('\n\n') || title,
    tags,
    checklistItems,
    timestampIso,
  };
}

export function formatForGoogleKeep(
  dateKey: string,
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): string {
  const dayMemories = memories.filter((m) => m.dateKey === dateKey && m.category !== 'backlog');
  const open = commitments.filter((c) => !c.completed);

  const lines = [
    `RECALL DAILY RECAP — ${dateKey}`,
    '',
    'SIGNIFICANT MOMENTS:',
    ...dayMemories.map((m) => `• [${m.timeLabel}] ${m.title}\n  ${m.summary}`),
    '',
    'OUTSTANDING COMMITMENTS:',
    ...open.map((c) => `☐ ${c.text}${c.dueLabel ? ` (${c.dueLabel})` : ''}`),
    '',
    '#recall #daily-recap',
  ];

  return lines.join('\n');
}

export function getGoogleAppsScriptBridgeSnippet(): string {
  return `// Paste into script.google.com → Deploy as Web App (Anyone with link)
// Receives Recall Daily Recaps & Commitments into Google Docs + Google Tasks
function doPost(e) {
  var payload = JSON.parse(e.postData.contents);
  var doc = DocumentApp.create("Recall Recap - " + payload.dateKey);
  var body = doc.getBody();
  body.appendParagraph("Recall Daily Summary (" + payload.dateKey + ")")
      .setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(payload.keepFormattedText);
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    docUrl: doc.getUrl()
  })).setMimeType(ContentService.MimeType.JSON);
}`;
}

/**
 * GOOGLE CALENDAR CONNECTOR (.ics export + Calendar web deep link)
 */
export function buildGoogleCalendarUrl(commitment: CommitmentItem): string {
  const targetDate = (commitment.dueDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[Recall] ${commitment.text}`,
    dates: `${targetDate}T090000Z/${targetDate}T093000Z`,
    details: `Captured automatically by Recall.${commitment.person ? ` Participant: ${commitment.person}.` : ''}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadCommitmentsIcs(commitments: CommitmentItem[]): void {
  const open = commitments.filter((c) => !c.completed);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Recall Personal Memory//EN',
  ];

  for (const c of open) {
    const dt = (c.dueDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${c.id}@recall.local`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${dt}T090000Z`,
      `DTEND:${dt}T093000Z`,
      `SUMMARY:${c.text.replace(/[,;]/g, ' ')}`,
      `DESCRIPTION:Captured by Recall`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  triggerBlobDownload(blob, `recall-commitments-${new Date().toISOString().slice(0, 10)}.ics`);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
