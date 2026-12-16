'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FolderSync,
  Play,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  buildObsidianDeepLink,
  downloadCommitmentsIcs,
  downloadObsidianVaultZip,
  formatForGoogleKeep,
  generateObsidianDailyNote,
  getGoogleAppsScriptBridgeSnippet,
  parseGoogleKeepTakeoutJson,
  syncDirectlyToObsidianFolder,
} from '@/lib/connectors';
import {
  CommitmentItem,
  ConnectorState,
  MemoryEntry,
  PrivacySettings,
  VaultState,
} from '@/types/memory';

interface ConnectorsViewProps {
  vault: VaultState;
  onUpdateConnectors: (updater: (prev: ConnectorState) => ConnectorState) => void;
  onUpdatePrivacy: (updater: (prev: PrivacySettings) => PrivacySettings) => void;
  onImportNotes: (entries: {
    memories: MemoryEntry[];
    commitments: CommitmentItem[];
    sourceLabel: string;
  }) => void;
  onNotify: (msg: string) => void;
}

type ConnectorTab = 'obsidian' | 'google-keep' | 'notion-cal' | 'mcp';

export function ConnectorsView({
  vault,
  onUpdateConnectors,
  onUpdatePrivacy,
  onImportNotes,
  onNotify,
}: ConnectorsViewProps) {
  const [tab, setTab] = useState<ConnectorTab>('obsidian');
  const [mcpTool, setMcpTool] = useState('get_daily_recap');
  const [mcpQuery, setMcpQuery] = useState('API partnership');
  const [mcpOutput, setMcpOutput] = useState<string>('');
  const [mcpRunning, setMcpRunning] = useState(false);
  const [notionLoading, setNotionLoading] = useState(false);
  const keepFileInputRef = useRef<HTMLInputElement | null>(null);

  const todayKey = useMemo(() => {
    const nowKey = new Date().toISOString().slice(0, 10);
    return vault.memories.some((m) => m.dateKey === nowKey)
      ? nowKey
      : vault.memories[0]?.dateKey ?? nowKey;
  }, [vault.memories]);

  const obsidianMarkdown = useMemo(
    () =>
      generateObsidianDailyNote(
        todayKey,
        vault.memories,
        vault.commitments,
        vault.connectors.obsidian.autoWikilinks
      ),
    [todayKey, vault.memories, vault.commitments, vault.connectors.obsidian.autoWikilinks]
  );

  const keepFormatted = useMemo(
    () => formatForGoogleKeep(todayKey, vault.memories, vault.commitments),
    [todayKey, vault.memories, vault.commitments]
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://mnemos-os.vercel.app';

  const mcpClientConfig = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'recall-memory': {
              url: `${origin}/api/mcp`,
              transport: 'http',
              headers: {
                Authorization: `Bearer ${vault.connectors.mcp.apiToken}`,
              },
            },
          },
        },
        null,
        2
      ),
    [origin, vault.connectors.mcp.apiToken]
  );

  const handleDirectObsidianSync = async () => {
    try {
      const { folderName, filesWritten } = await syncDirectlyToObsidianFolder(vault);
      onUpdateConnectors((prev) => ({
        ...prev,
        obsidian: {
          ...prev.obsidian,
          connectedFolderName: folderName,
          lastSyncAt: new Date().toISOString(),
        },
      }));
      onNotify(`Synced ${filesWritten} Markdown notes into Obsidian folder "${folderName}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Folder sync cancelled.');
    }
  };

  const handleObsidianZip = async () => {
    await downloadObsidianVaultZip(vault);
    onNotify('Downloaded Obsidian Vault .zip bundle.');
  };

  const handleKeepFileImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const importedMemories: MemoryEntry[] = [];
    const importedCommitments: CommitmentItem[] = [];

    for (const file of Array.from(files)) {
      const raw = await file.text();
      try {
        if (file.name.endsWith('.json')) {
          const parsed = parseGoogleKeepTakeoutJson(raw);
          const id = `mem-keep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          const dt = new Date(parsed.timestampIso);
          importedMemories.push({
            id,
            timestamp: parsed.timestampIso,
            dateKey: parsed.timestampIso.slice(0, 10),
            timeLabel: dt.toTimeString().slice(0, 5),
            title: parsed.title,
            summary: parsed.content.slice(0, 220),
            rawTranscript: parsed.content,
            category: 'conversation',
            source: 'google-keep-import',
            speakers: ['You'],
            tags: parsed.tags,
            sentiment: 'neutral',
            importance: 2,
            durationSec: 60,
            redactions: [],
            syncedTo: ['google-keep'],
          });

          for (const item of parsed.checklistItems) {
            importedCommitments.push({
              id: `com-keep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              text: item.text,
              completed: item.completed,
              dueLabel: 'Imported from Google Keep',
              sourceMemoryId: id,
              createdAt: parsed.timestampIso,
              syncedTo: ['google-keep'],
            });
          }
        } else {
          const id = `mem-note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          const now = new Date();
          importedMemories.push({
            id,
            timestamp: now.toISOString(),
            dateKey: now.toISOString().slice(0, 10),
            timeLabel: now.toTimeString().slice(0, 5),
            title: file.name.replace(/\.(md|txt)$/i, ''),
            summary: raw.replace(/^---[\s\S]*?---/, '').trim().slice(0, 220),
            rawTranscript: raw,
            category: 'reflection',
            source: file.name.endsWith('.md') ? 'obsidian-import' : 'google-keep-import',
            speakers: ['You'],
            tags: [file.name.endsWith('.md') ? 'obsidian-import' : 'google-keep'],
            sentiment: 'neutral',
            importance: 2,
            durationSec: 60,
            redactions: [],
            syncedTo: [file.name.endsWith('.md') ? 'obsidian' : 'google-keep'],
          });
        }
      } catch {
        onNotify(`Skipped "${file.name}" — invalid JSON or text format.`);
      }
    }

    if (importedMemories.length > 0) {
      onImportNotes({
        memories: importedMemories,
        commitments: importedCommitments,
        sourceLabel: 'Google Keep / Notes',
      });
      onUpdateConnectors((prev) => ({
        ...prev,
        googleKeep: {
          ...prev.googleKeep,
          connected: true,
          importedCount: prev.googleKeep.importedCount + importedMemories.length,
          lastSyncAt: new Date().toISOString(),
        },
      }));
    }
  };

  const handleKeepWebhookPush = async () => {
    const url = vault.connectors.googleKeep.appsScriptWebhookUrl.trim();
    if (!url) {
      onNotify('Paste your Google Apps Script Web App URL first.');
      return;
    }
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey: todayKey,
          keepFormattedText: keepFormatted,
          commitments: vault.commitments.filter((c) => !c.completed),
        }),
      });
      onUpdateConnectors((prev) => ({
        ...prev,
        googleKeep: { ...prev.googleKeep, connected: true, lastSyncAt: new Date().toISOString() },
      }));
      onNotify('Sent daily recap to your Google Apps Script bridge.');
    } catch {
      onNotify('Could not reach Apps Script URL.');
    }
  };

  const handlePushToNotion = async () => {
    const { apiToken, databaseId } = vault.connectors.notion;
    if (!apiToken.trim() || !databaseId.trim()) {
      onNotify('Enter both your Notion Integration Token and Database ID.');
      return;
    }
    setNotionLoading(true);
    try {
      const blocks = keepFormatted.split('\n').filter(Boolean);
      const res = await fetch('/api/connectors/notion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiToken: apiToken.trim(),
          databaseId: databaseId.trim(),
          title: `Recall Daily Review — ${todayKey}`,
          summaryBlocks: blocks,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        onUpdateConnectors((prev) => ({
          ...prev,
          notion: { ...prev.notion, connected: true, lastSyncAt: new Date().toISOString() },
        }));
        onNotify('Pushed daily review page directly to Notion.');
      } else {
        onNotify(data.error || 'Notion sync failed.');
      }
    } finally {
      setNotionLoading(false);
    }
  };

  const handleSyncMcpBridge = async () => {
    try {
      const res = await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_snapshot',
          memories: vault.memories,
          commitments: vault.commitments,
          mcpPermissions: vault.privacy.mcpPermissions,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        onUpdateConnectors((prev) => ({
          ...prev,
          mcp: { ...prev.mcp, lastBridgeSyncAt: data.syncedAt },
        }));
        onNotify(`Synced ${data.memoriesCount} memories to live MCP server.`);
      }
    } catch {
      onNotify('Failed to sync snapshot to MCP endpoint.');
    }
  };

  const handleRunMcpTest = async () => {
    setMcpRunning(true);
    try {
      await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_snapshot',
          memories: vault.memories,
          commitments: vault.commitments,
          mcpPermissions: vault.privacy.mcpPermissions,
        }),
      });

      const args =
        mcpTool === 'search_memories'
          ? { query: mcpQuery, limit: 4 }
          : mcpTool === 'get_daily_recap'
          ? { date: todayKey }
          : mcpTool === 'list_commitments'
          ? { status: 'open' }
          : {};

      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: mcpTool, arguments: args },
        }),
      });
      const rawText = await res.text();
      try {
        const data = JSON.parse(rawText);
        setMcpOutput(JSON.stringify(data, null, 2));
      } catch {
        setMcpOutput(`HTTP ${res.status}: ${rawText}`);
      }
    } catch (err) {
      setMcpOutput(String(err));
    } finally {
      setMcpRunning(false);
    }
  };

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    onNotify(`${label} copied.`);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Open Ecosystem</p>
          <h1 className="large-title">Connectors</h1>
          <p className="page-lead">
            Sync daily notes to Obsidian, import or send checklists with Google Keep, push to
            Notion & Calendar, or plug into ChatGPT, Claude, and Gemini via MCP.
          </p>
        </div>
      </div>

      {/* Apple Segmented Control */}
      <div className="segmented-bar" role="tablist" aria-label="Connector categories">
        <button
          id="tab-obsidian"
          type="button"
          className={`segmented-btn ${tab === 'obsidian' ? 'active' : ''}`}
          onClick={() => setTab('obsidian')}
        >
          Obsidian
        </button>
        <button
          id="tab-google-keep"
          type="button"
          className={`segmented-btn ${tab === 'google-keep' ? 'active' : ''}`}
          onClick={() => setTab('google-keep')}
        >
          Google Keep
        </button>
        <button
          id="tab-notion-cal"
          type="button"
          className={`segmented-btn ${tab === 'notion-cal' ? 'active' : ''}`}
          onClick={() => setTab('notion-cal')}
        >
          Notion & Calendar
        </button>
        <button
          id="tab-mcp"
          type="button"
          className={`segmented-btn ${tab === 'mcp' ? 'active' : ''}`}
          onClick={() => setTab('mcp')}
        >
          AI Agents & MCP
        </button>
      </div>

      {tab === 'obsidian' && (
        <div className="two-col">
          <section className="apple-card">
            <h2 className="title-2">Obsidian Local Sync</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Write daily Markdown files with YAML frontmatter, automatic{' '}
              <code>[[Participant]]</code> wikilinks, and collapsible transcripts directly into your
              Obsidian folder.
            </p>

            <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
              <div>
                <label className="field-label" htmlFor="obsidian-vault-name">
                  Vault Name
                </label>
                <input
                  id="obsidian-vault-name"
                  className="input"
                  value={vault.connectors.obsidian.vaultName}
                  onChange={(e) =>
                    onUpdateConnectors((prev) => ({
                      ...prev,
                      obsidian: { ...prev.obsidian, vaultName: e.target.value },
                    }))
                  }
                />
              </div>

              <div>
                <label className="field-label" htmlFor="obsidian-daily-folder">
                  Daily Notes Folder
                </label>
                <input
                  id="obsidian-daily-folder"
                  className="input"
                  value={vault.connectors.obsidian.dailyFolder}
                  onChange={(e) =>
                    onUpdateConnectors((prev) => ({
                      ...prev,
                      obsidian: { ...prev.obsidian, dailyFolder: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="setting-row" style={{ padding: '6px 0' }}>
                <div>
                  <div className="setting-title">Auto [[Wikilinks]]</div>
                  <div className="setting-desc">Link conversation participants automatically</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vault.connectors.obsidian.autoWikilinks}
                  className={`ios-switch ${vault.connectors.obsidian.autoWikilinks ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateConnectors((prev) => ({
                      ...prev,
                      obsidian: { ...prev.obsidian, autoWikilinks: !prev.obsidian.autoWikilinks },
                    }))
                  }
                >
                  <span className="ios-switch-knob" />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                id="sync-obsidian-folder-btn"
                type="button"
                className="btn btn-primary"
                onClick={handleDirectObsidianSync}
              >
                <FolderSync size={15} />
                Connect & Sync Local Folder
              </button>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <a
                  href={buildObsidianDeepLink(
                    vault.connectors.obsidian.vaultName,
                    `${vault.connectors.obsidian.dailyFolder}/${todayKey}`,
                    obsidianMarkdown
                  )}
                  className="btn btn-sm btn-tinted"
                  style={{ flex: 1 }}
                >
                  <ExternalLink size={14} /> Open in Obsidian
                </a>

                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={handleObsidianZip}
                >
                  <Download size={14} /> Download .zip
                </button>
              </div>
            </div>

            {vault.connectors.obsidian.connectedFolderName && (
              <div className="encryption-badge" style={{ marginTop: 14 }}>
                <Check size={14} /> Synced to folder:{' '}
                <strong>{vault.connectors.obsidian.connectedFolderName}</strong>
              </div>
            )}
          </section>

          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Markdown Preview
              </h2>
              <button
                type="button"
                className="btn btn-sm btn-tinted"
                onClick={() => copyText(obsidianMarkdown, 'Obsidian Markdown')}
              >
                <Copy size={13} /> Copy
              </button>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--label-tertiary)', marginTop: 0 }}>
              <code>
                {vault.connectors.obsidian.vaultName}/{vault.connectors.obsidian.dailyFolder}/
                {todayKey}.md
              </code>
            </p>
            <div className="code-surface" style={{ maxHeight: 380 }}>
              {obsidianMarkdown}
            </div>
          </section>
        </div>
      )}

      {tab === 'google-keep' && (
        <div className="two-col">
          <section className="apple-card">
            <h2 className="title-2">Google Keep & Notes</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Import existing Google Keep Takeout notes into your encrypted Recall vault, or push
              daily recaps and checklists straight to Google Keep.
            </p>

            <div style={{ marginBottom: 18 }}>
              <span className="field-label">1. Import Google Keep Takeout (.json) or Notes</span>
              <input
                ref={keepFileInputRef}
                type="file"
                accept=".json,.md,.txt"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => handleKeepFileImport(e.target.files)}
              />
              <button
                id="import-keep-btn"
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => keepFileInputRef.current?.click()}
              >
                <Upload size={15} /> Import Keep Takeout JSON / Notes
              </button>
              <p style={{ fontSize: 12.5, color: 'var(--label-tertiary)', marginTop: 7 }}>
                Automatically converts Google Keep checklists into Recall Commitments.
                {vault.connectors.googleKeep.importedCount > 0 &&
                  ` Imported: ${vault.connectors.googleKeep.importedCount}.`}
              </p>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--separator)', marginBottom: 16 }}>
              <span className="field-label">2. Quick-Send Today’s Recap</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-tinted"
                  onClick={() => copyText(keepFormatted, 'Google Keep note')}
                >
                  <Copy size={13} /> Copy Checklist
                </button>
                <a
                  href="https://keep.google.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm"
                >
                  <ExternalLink size={13} /> Open Keep
                </a>
              </div>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--separator)' }}>
              <label className="field-label" htmlFor="keep-webhook-url">
                3. Automated Google Workspace Bridge (Apps Script)
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="keep-webhook-url"
                  className="input"
                  placeholder="https://script.google.com/macros/s/.../exec"
                  value={vault.connectors.googleKeep.appsScriptWebhookUrl}
                  onChange={(e) =>
                    onUpdateConnectors((prev) => ({
                      ...prev,
                      googleKeep: { ...prev.googleKeep, appsScriptWebhookUrl: e.target.value },
                    }))
                  }
                />
                <button type="button" className="btn btn-sm btn-tinted" onClick={handleKeepWebhookPush}>
                  Sync
                </button>
              </div>
            </div>
          </section>

          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Payload & Bridge Script
              </h2>
              <button
                type="button"
                className="btn btn-sm btn-tinted"
                onClick={() => copyText(getGoogleAppsScriptBridgeSnippet(), 'Apps Script code')}
              >
                <Copy size={13} /> Copy Script
              </button>
            </div>

            <span className="field-label">Google Keep Note Format</span>
            <div className="code-surface" style={{ maxHeight: 185, marginBottom: 14 }}>
              {keepFormatted}
            </div>

            <span className="field-label">Free Personal Google Apps Script Bridge</span>
            <div className="code-surface" style={{ maxHeight: 185 }}>
              {getGoogleAppsScriptBridgeSnippet()}
            </div>
          </section>
        </div>
      )}

      {tab === 'notion-cal' && (
        <div className="two-col">
          <section className="apple-card">
            <h2 className="title-2">Notion Sync</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Push structured daily memory reviews directly into any Notion database.
            </p>

            <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
              <div>
                <label className="field-label" htmlFor="notion-token">
                  Notion Integration Token
                </label>
                <input
                  id="notion-token"
                  type="password"
                  className="input"
                  placeholder="secret_..."
                  value={vault.connectors.notion.apiToken}
                  onChange={(e) =>
                    onUpdateConnectors((prev) => ({
                      ...prev,
                      notion: { ...prev.notion, apiToken: e.target.value },
                    }))
                  }
                />
              </div>

              <div>
                <label className="field-label" htmlFor="notion-db-id">
                  Database ID
                </label>
                <input
                  id="notion-db-id"
                  className="input"
                  placeholder="32-character Notion database ID"
                  value={vault.connectors.notion.databaseId}
                  onChange={(e) =>
                    onUpdateConnectors((prev) => ({
                      ...prev,
                      notion: { ...prev.notion, databaseId: e.target.value },
                    }))
                  }
                />
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              disabled={notionLoading}
              onClick={handlePushToNotion}
            >
              {notionLoading ? 'Pushing to Notion…' : 'Push Today to Notion'}
            </button>
          </section>

          <section className="apple-card">
            <h2 className="title-2">Apple & Google Calendar</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Export promises extracted from conversations directly into your calendar.
            </p>

            <div
              style={{
                padding: 16,
                borderRadius: 16,
                background: 'var(--bg-fill-tertiary)',
                marginBottom: 16,
                fontSize: 14,
              }}
            >
              <strong>{vault.commitments.filter((c) => !c.completed).length} open commitments</strong>{' '}
              ready as a universal <code>.ics</code> bundle for Apple Calendar, Google Calendar, and
              Outlook.
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                downloadCommitmentsIcs(vault.commitments);
                onNotify('Downloaded .ics calendar file.');
              }}
            >
              <Calendar size={15} /> Export Calendar (.ics)
            </button>
          </section>
        </div>
      )}

      {tab === 'mcp' && (
        <div className="two-col">
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                MCP Server & Scopes
              </h2>
              <Cpu size={18} style={{ color: 'var(--sys-blue)' }} />
            </div>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Give <strong>ChatGPT</strong>, <strong>Claude</strong>, <strong>Gemini</strong>, or
              Cursor selective context from your day without ever handing over raw transcripts.
            </p>

            <div style={{ marginBottom: 16 }}>
              <div className="setting-row">
                <div>
                  <div className="setting-title">Daily Summaries</div>
                  <div className="setting-desc">
                    Enables <code>get_daily_recap</code> & memory search
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vault.privacy.mcpPermissions.shareDailySummaries}
                  className={`ios-switch ${vault.privacy.mcpPermissions.shareDailySummaries ? 'on' : ''}`}
                  onClick={() =>
                    onUpdatePrivacy((p) => ({
                      ...p,
                      mcpPermissions: {
                        ...p.mcpPermissions,
                        shareDailySummaries: !p.mcpPermissions.shareDailySummaries,
                      },
                    }))
                  }
                >
                  <span className="ios-switch-knob" />
                </button>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">Commitments</div>
                  <div className="setting-desc">
                    Exposes open promises via <code>list_commitments</code>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vault.privacy.mcpPermissions.shareCommitments}
                  className={`ios-switch ${vault.privacy.mcpPermissions.shareCommitments ? 'on' : ''}`}
                  onClick={() =>
                    onUpdatePrivacy((p) => ({
                      ...p,
                      mcpPermissions: {
                        ...p.mcpPermissions,
                        shareCommitments: !p.mcpPermissions.shareCommitments,
                      },
                    }))
                  }
                >
                  <span className="ios-switch-knob" />
                </button>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">Raw Transcripts</div>
                  <div className="setting-desc">Off by default — summaries only</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vault.privacy.mcpPermissions.shareRawTranscripts}
                  className={`ios-switch ${vault.privacy.mcpPermissions.shareRawTranscripts ? 'on' : ''}`}
                  onClick={() =>
                    onUpdatePrivacy((p) => ({
                      ...p,
                      mcpPermissions: {
                        ...p.mcpPermissions,
                        shareRawTranscripts: !p.mcpPermissions.shareRawTranscripts,
                      },
                    }))
                  }
                >
                  <span className="ios-switch-knob" />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSyncMcpBridge}>
                <RefreshCw size={14} /> Sync Vault to MCP
              </button>
              <button
                type="button"
                className="btn btn-sm btn-tinted"
                onClick={() => copyText(mcpClientConfig, 'MCP Config')}
              >
                <Copy size={14} /> Copy Config
              </button>
            </div>

            <span className="field-label">Client Configuration</span>
            <div className="code-surface">{mcpClientConfig}</div>
          </section>

          <section className="apple-card">
            <h2 className="title-2">Live MCP Inspector</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Run a live JSON-RPC 2.0 request against <code>/api/mcp</code> to preview exactly what
              connected AI agents receive.
            </p>

            <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
              <div>
                <label className="field-label" htmlFor="mcp-tool-select">
                  Tool
                </label>
                <select
                  id="mcp-tool-select"
                  className="select"
                  value={mcpTool}
                  onChange={(e) => setMcpTool(e.target.value)}
                >
                  <option value="get_daily_recap">get_daily_recap</option>
                  <option value="get_knowledge_graph">get_knowledge_graph</option>
                  <option value="search_memories">search_memories</option>
                  <option value="list_commitments">list_commitments</option>
                  <option value="get_behavioral_insights">get_behavioral_insights</option>
                </select>
              </div>

              {mcpTool === 'search_memories' && (
                <div>
                  <label className="field-label" htmlFor="mcp-query-input">
                    Query
                  </label>
                  <input
                    id="mcp-query-input"
                    className="input"
                    value={mcpQuery}
                    onChange={(e) => setMcpQuery(e.target.value)}
                  />
                </div>
              )}

              <button
                id="run-mcp-test-btn"
                type="button"
                className="btn btn-primary"
                disabled={mcpRunning}
                onClick={handleRunMcpTest}
              >
                <Play size={14} /> {mcpRunning ? 'Calling /api/mcp…' : 'Run Live MCP Call'}
              </button>
            </div>

            <span className="field-label">JSON-RPC 2.0 Response</span>
            <div className="code-surface" style={{ minHeight: 220, maxHeight: 330 }}>
              {mcpOutput || '// Tap "Run Live MCP Call" to test the hosted /api/mcp server.'}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
