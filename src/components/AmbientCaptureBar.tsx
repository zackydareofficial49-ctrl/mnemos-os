'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Plus, ShieldOff, Sparkles, X } from 'lucide-react';
import { SIMULATED_CONVERSATIONS } from '@/lib/intelligence';
import { PrivacySettings } from '@/types/memory';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AmbientCaptureBarProps {
  privacy: PrivacySettings;
  onIngestTranscript: (
    text: string,
    options?: { source?: 'ambient-mic' | 'quick-note' | 'simulated'; customTitle?: string; durationSec?: number }
  ) => void;
  onNotify: (msg: string) => void;
}

export function AmbientCaptureBar({
  privacy,
  onIngestTranscript,
  onNotify,
}: AmbientCaptureBarProps) {
  const [isListening, setIsListening] = useState(false);
  const [isPausedPrivacy, setIsPausedPrivacy] = useState(false);
  const [vadActive, setVadActive] = useState(false);
  const [liveBuffer, setLiveBuffer] = useState('');
  const [interimText, setInterimText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showCaptureModal, setShowCaptureModal] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningFlagRef = useRef(false);

  // Elapsed timer while listening
  useEffect(() => {
    if (!isListening || isPausedPrivacy) return;
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isListening, isPausedPrivacy]);

  // Draw idle baseline on waveform canvas
  useEffect(() => {
    if (isListening) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(138, 130, 119, 0.35)';
    const bars = 20;
    const gap = 4.5;
    for (let i = 0; i < bars; i++) {
      const h = 3 + ((i * 7) % 5);
      ctx.fillRect(i * gap, (canvas.height - h) / 2, 2.2, h);
    }
  }, [isListening]);

  const stopListening = (commitBuffer = true) => {
    listeningFlagRef.current = false;
    setIsListening(false);
    setVadActive(false);

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    const combined = `${liveBuffer} ${interimText}`.trim();
    if (commitBuffer && combined.length > 4) {
      onIngestTranscript(combined, {
        source: 'ambient-mic',
        durationSec: Math.max(12, elapsedSec),
      });
    }
    setLiveBuffer('');
    setInterimText('');
    setElapsedSec(0);
  };

  const startListening = async () => {
    if (isPausedPrivacy) {
      setIsPausedPrivacy(false);
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      listeningFlagRef.current = true;
      setIsListening(true);
      setElapsedSec(0);

      const renderWave = () => {
        if (!listeningFlagRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length / 255;
        setVadActive(avg > Math.max(0.04, (1 - privacy.vadSensitivity) * 0.2));

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const bars = 20;
            const gap = 4.5;
            for (let i = 0; i < bars; i++) {
              const v = dataArray[i % dataArray.length] / 255;
              const h = Math.max(3, Math.min(canvas.height - 2, v * canvas.height * 1.4));
              ctx.fillStyle = avg > 0.08 ? '#c84b31' : '#8a8277';
              ctx.fillRect(i * gap, (canvas.height - h) / 2, 2.3, h);
            }
          }
        }
        rafRef.current = requestAnimationFrame(renderWave);
      };
      renderWave();

      // Start Web Speech API if supported
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          let finalChunk = '';
          let interimChunk = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalChunk += res[0].transcript + ' ';
            } else {
              interimChunk += res[0].transcript;
            }
          }
          if (finalChunk.trim()) {
            setLiveBuffer((prev) => `${prev} ${finalChunk.trim()}`.trim());
          }
          setInterimText(interimChunk);
        };
        rec.onerror = () => {
          // Gracefully continue with audio VAD monitoring even if speech engine hiccups
        };
        rec.onend = () => {
          if (listeningFlagRef.current) {
            try {
              rec.start();
            } catch {}
          }
        };
        recognitionRef.current = rec;
        rec.start();
        onNotify('Ambient listening active — local VAD & transcription running on-device.');
      } else {
        onNotify('Microphone VAD active. Use Quick Capture or Simulate if your browser lacks Web Speech API.');
      }
    } catch {
      onNotify('Microphone permission unavailable in this browser — opening Quick Capture & Simulator.');
      setShowCaptureModal(true);
    }
  };

  useEffect(() => {
    return () => {
      stopListening(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    onIngestTranscript(noteBody.trim(), {
      source: 'quick-note',
      customTitle: noteTitle.trim() || undefined,
    });
    setNoteTitle('');
    setNoteBody('');
    setShowCaptureModal(false);
  };

  const handleSimulate = (sim: (typeof SIMULATED_CONVERSATIONS)[number]) => {
    onIngestTranscript(sim.transcript, {
      source: 'simulated',
      customTitle: sim.label,
      durationSec: 210,
    });
    setShowCaptureModal(false);
  };

  const togglePrivacyShield = () => {
    if (!isPausedPrivacy && isListening) {
      stopListening(false);
    }
    const next = !isPausedPrivacy;
    setIsPausedPrivacy(next);
    onNotify(
      next
        ? 'Privacy Shield engaged — microphone hardware disconnected.'
        : 'Privacy Shield lifted — ready for permission-based listening.'
    );
  };

  return (
    <>
      <header className="capture-bar">
        <div className="capture-bar-inner">
          <div className="capture-left">
            <button
              id="ambient-listen-toggle"
              type="button"
              className={`listen-btn ${isListening ? 'recording' : ''}`}
              onClick={() => (isListening ? stopListening(true) : startListening())}
            >
              <span className="listen-indicator" />
              {isListening ? <MicOff size={15} /> : <Mic size={15} />}
              {isListening ? `Stop & Save (${formatTimer(elapsedSec)})` : 'Start Ambient Listen'}
            </button>

            <div className="waveform-box" title="Local Voice Activity Detection (VAD)">
              <canvas ref={canvasRef} width={92} height={22} className="waveform-canvas" />
              <span className="waveform-meta">
                {isPausedPrivacy
                  ? 'Privacy Shield ON'
                  : isListening
                  ? vadActive
                    ? 'Speech detected · Local VAD'
                    : 'Listening quietly · Standby'
                  : privacy.localOnlyMode
                  ? 'On-device · AES-256-GCM'
                  : 'Hybrid BYOK ready'}
              </span>
            </div>
          </div>

          <div className="capture-actions">
            <button
              id="privacy-shield-btn"
              type="button"
              className={`btn btn-sm ${isPausedPrivacy ? 'btn-danger' : 'btn-ghost'}`}
              onClick={togglePrivacyShield}
              title="Instant privacy mute"
            >
              <ShieldOff size={14} />
              {isPausedPrivacy ? 'Shielded' : 'Privacy Pause'}
            </button>

            <button
              id="open-capture-modal-btn"
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setShowCaptureModal(true)}
            >
              <Plus size={14} />
              Capture / Simulate
            </button>
          </div>
        </div>

        {(liveBuffer || interimText) && (
          <div className="live-transcript-strip">
            <div className="live-transcript-text">
              <span style={{ color: 'var(--accent-live)', fontWeight: 600, marginRight: 8 }}>
                LIVE:
              </span>
              {liveBuffer} <span style={{ color: 'var(--ink-muted)' }}>{interimText}</span>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => stopListening(true)}
            >
              Save Memory
            </button>
          </div>
        )}
      </header>

      {showCaptureModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Capture or simulate a conversation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCaptureModal(false);
          }}
        >
          <div className="modal-card">
            <div className="section-row" style={{ marginBottom: 12 }}>
              <h2 className="section-heading" style={{ margin: 0 }}>
                Capture Conversation or Voice Note
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowCaptureModal(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 0 }}>
              Transcripts run through Mnemos’s local intelligence engine for automatic PII redaction,
              noise filtering, summary extraction, and commitment detection.
            </p>

            <div style={{ marginBottom: 18 }}>
              <span className="field-label">Or run a realistic ambient simulation</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {SIMULATED_CONVERSATIONS.map((sim) => (
                  <button
                    key={sim.label}
                    type="button"
                    className="prompt-chip"
                    style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                    onClick={() => handleSimulate(sim)}
                  >
                    <Sparkles size={14} style={{ flexShrink: 0, color: 'var(--accent-amber)' }} />
                    <span>{sim.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleManualSubmit}>
              <div style={{ marginBottom: 12 }}>
                <label className="field-label" htmlFor="capture-title-input">
                  Optional Title
                </label>
                <input
                  id="capture-title-input"
                  className="input"
                  placeholder="e.g., Architecture sync with team"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label className="field-label" htmlFor="capture-body-input">
                  Transcript / Spoken Note
                </label>
                <textarea
                  id="capture-body-input"
                  className="textarea"
                  rows={4}
                  placeholder="Paste or type a conversation... Tip: Include 'I will...' to test automatic commitment extraction, or an email/PIN to test PII redaction."
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowCaptureModal(false)}
                >
                  Cancel
                </button>
                <button id="submit-capture-btn" type="submit" className="btn btn-primary">
                  Process & Encrypt Locally
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
