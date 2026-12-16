# Recall — Your life, remembered.

> **Your life. Your memory. Your intelligence. Your data.**

**Recall** is a privacy-first, hardware-independent personal memory app built with Apple-inspired clarity and frosted glass design. It captures conversations locally, distills your day into significant moments and commitments, and connects effortlessly to **Obsidian**, **Google Keep / Notes**, **Notion**, **Google Calendar**, and AI assistants via **Model Context Protocol (MCP)**.

## Highlights

- **Ambient Listening & Local VAD**: Real microphone capture with Web Audio waveform, Voice Activity Detection, on-device Web Speech transcription, instant Privacy Pause, and a conversation simulator.
- **Zero-Knowledge Local Vault**: Web Crypto **AES-256-GCM + PBKDF2** encrypted IndexedDB storage with optional master passphrase lock screen and `.recall.enc` backup export.
- **Private Intelligence Engine**: Automatic PII redaction, noise-to-backlog filtering, commitment extraction, TF-IDF semantic search, and metacognitive pattern detection — 100% on-device with optional BYOK Gemini / OpenAI support.
- **Open Ecosystem & Live MCP Server (`/api/mcp`)**: Direct Obsidian folder sync (`showDirectoryPicker`), `obsidian://new` deep links, `.zip` vault download, Google Keep Takeout `.json` importer & Apps Script bridge, live Notion API sync, `.ics` calendar export, and JSON-RPC 2.0 MCP tools for ChatGPT, Claude, and Gemini.

## Local Development

```bash
npm install
npm run dev
```
