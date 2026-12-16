# Mnemos — Personal Memory Operating System

> **Your life. Your memory. Your intelligence. Your data.**

Mnemos is a privacy-first, hardware-independent **Personal Memory Operating System** built as an installable Next.js Progressive Web App (PWA) with a live **Model Context Protocol (MCP)** server and first-class connectors for **Obsidian**, **Google Keep / Notes**, **Notion**, and **Google Calendar**.

## Core Architecture

1. **Permission-Based Ambient Listening & Local VAD**
   - Live microphone capture with Web Audio API acoustic waveform & local Voice Activity Detection (VAD)
   - On-device Web Speech API continuous transcription + instant Privacy Pause Shield + Capture / Simulation workbench
2. **Private Intelligence Engine**
   - Automatic PII & sensitive phrase redaction (emails, phone numbers, card numbers, PINs, custom terms) *before* storage
   - Noise/media classification separating **Significant Moments** from the collapsible **Deep Backlog**
   - Automatic speaker, tag, and commitment extraction
   - On-device TF-IDF semantic search + metacognitive behavioral pattern & contradiction analysis
   - Optional BYOK Gemini / OpenAI synthesis (disabled by default in Strict Local-Only Mode)
3. **Zero-Knowledge Encrypted Local Vault**
   - Web Crypto API **AES-256-GCM + PBKDF2** encrypted IndexedDB storage
   - Optional master vault passphrase lock screen & encrypted `.mnemos.enc` backup export
4. **Open Connectors & Live MCP Server**
   - **Obsidian**: Direct local folder sync (`showDirectoryPicker`), `obsidian://new` URI launcher, full `.zip` vault bundle export, YAML frontmatter & `[[wikilinks]]`
   - **Google Keep / Notes**: Google Takeout `.json` & Markdown importer, formatted checklist exporter, and copyable Google Apps Script webhook bridge
   - **Notion & Calendar**: Live Notion API v1 page sync (`/api/connectors/notion`), `.ics` calendar bundle, and per-commitment Google Calendar deep links
   - **Live MCP Server (`/api/mcp`)**: JSON-RPC 2.0 endpoint exposing `get_daily_recap`, `search_memories`, `list_commitments`, `get_behavioral_insights`, and `ingest_memory` with selective privacy scopes

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## MCP Endpoint

```bash
# Discover tools
curl http://localhost:3000/api/mcp

# Call a tool via JSON-RPC 2.0
curl -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_daily_recap","arguments":{}}}'
```
