'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Mic, MicOff, Plus, ShieldOff, Sparkles, X } from 'lucide-react';
import { SIMULATED_CONVERSATIONS } from '@/lib/intelligence';
import { findDejaVuResonance } from '@/lib/signatureFeatures';
import { CommitmentItem, MemoryEntry, PrivacySettings } from '@/types/memory';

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
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  onIngestTranscript: (
    text: string,
    options?: {
      source?: 'ambient-mic' | 'quick-note' | 'unspoken-thought' | 'simulated';
      customTitle?: string;
      durationSec?: number;
    }
  ) => void;
  onJumpToMemory: (memoryId: string) => void;
  onNotify: (msg: string) => void;
}

export function AmbientCaptureBar({
  privacy,
  memories,
  commitments,
  onIngestTranscript,
  onJumpToMemory,
  onNotify,
}: AmbientCaptureBarProps) {
  const [isListening, setIsListening] = useState(false);
  const [isPausedPrivacy, setIsPausedPrivacy] = useState(false);
  const [vadActive, setVadActive] = useState(false);
  const [liveBuffer, setLiveBuffer] = useState('');
  const [interimText, setInterimText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showCaptureModal, setShowCaptureModal] = useState(false);
  const [captureMode, setCaptureMode] = useState<'conversation' | 'unspoken'>('conversation');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningFlagRef = useRef(false);

  // LIVE DÉJÀ VU RESONANCE: matches either live speech OR text being typed in Capture sheet!
  const activeDraftText = showCaptureModal
    ? `${noteTitle} ${noteBody}`.trim()
    : `${liveBuffer} ${interimText}`.trim();

  const dejaVu = useMemo(
    () => findDejaVuResonance(activeDraftText, memories, commitments),
    [activeDraftText, memories, commitments]
  );

  useEffect(() => {
    if (!isListening || isPausedPrivacy) return;
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isListening, isPausedPrivacy]);

  useEffect(() => {
    if (isListening) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(134, 134, 139, 0.38)';
    const bars = 18;
    const gap = 4.6;
    for (let i = 0; i < bars; i++) {
      const h = 4 + ((i * 5) % 6);
      ctx.beginPath();
      ctx.roundRect(i * gap, (canvas.height - h) / 2, 2.4, h, 2);
      ctx.fill();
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
    if (isPausedPrivacy) setIsPausedPrivacy(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
            const bars = 18;
            const gap = 4.6;
            for (let i = 0; i < bars; i++) {
              const v = dataArray[i % dataArray.length] / 255;
              const h = Math.max(3, Math.min(canvas.height - 2, v * canvas.height * 1.45));
              ctx.fillStyle = avg > 0.08 ? '#FF3B30' : '#0071E3';
              ctx.beginPath();
              ctx.roundRect(i * gap, (canvas.height - h) / 2, 2.4, h, 2);
              ctx.fill();
            }
          }
        }
        rafRef.current = requestAnimationFrame(renderWave);
      };
      renderWave();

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
            if (res.isFinal) finalChunk += res[0].transcript + ' ';
            else interimChunk += res[0].transcript;
          }
          if (finalChunk.trim()) {
            setLiveBuffer((prev) => `${prev} ${finalChunk.trim()}`.trim());
          }
          setInterimText(interimChunk);
        };
        rec.onerror = () => {};
        rec.onend = () => {
          if (listeningFlagRef.current) {
            try {
              rec.start();
            } catch {}
          }
        };
        recognitionRef.current = rec;
        rec.start();
        onNotify('Listening privately on your device.');
      } else {
        onNotify('Microphone ready. Tap Capture to type or simulate a conversation.');
      }
    } catch {
      onNotify('Microphone unavailable here — opening Capture & Simulations.');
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
      source: captureMode === 'unspoken' ? 'unspoken-thought' : 'quick-note',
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
    if (!isPausedPrivacy && isListening) stopListening(false);
    const next = !isPausedPrivacy;
    setIsPausedPrivacy(next);
    onNotify(next ? 'Paused — microphone off.' : 'Ready to listen when you are.');
  };

  return (
    <>
      <header className="capture-bar-wrap">
        <div className="capture-glass-pill">
          <div className="capture-left">
            <button
              id="ambient-listen-toggle"
              type="button"
              className={`listen-capsule ${isListening ? 'recording' : ''}`}
              onClick={() => (isListening ? stopListening(true) : startListening())}
            >
              <span className="live-dot" />
              {isListening ? <MicOff size={15} /> : <Mic size={15} />}
              {isListening ? `Stop · ${formatTimer(elapsedSec)}` : 'Listen'}
            </button>

            <div className="vad-capsule" title="Private voice capture">
              <canvas ref={canvasRef} width={86} height={20} className="waveform-canvas" />
              <span className="vad-label">
                {isPausedPrivacy
                  ? 'Paused · Private'
                  : isListening
                  ? vadActive
                    ? 'Hearing your voice…'
                    : 'Listening quietly'
                  : 'Private · Ready to listen'}
              </span>
            </div>
          </div>

          <div className="capture-actions">
            <button
              id="privacy-shield-btn"
              type="button"
              className={`btn btn-sm ${isPausedPrivacy ? 'btn-danger' : 'btn-ghost'}`}
              onClick={togglePrivacyShield}
            >
              <ShieldOff size={14} />
              {isPausedPrivacy ? 'Paused' : 'Pause'}
            </button>

            <button
              id="open-capture-modal-btn"
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setShowCaptureModal(true)}
            >
              <Plus size={15} />
              Capture
            </button>
          </div>
        </div>

        {(liveBuffer || interimText) && (
          <div className="live-transcript-banner">
            <div style={{ fontSize: 13.8, flex: 1 }}>
              <span style={{ color: 'var(--sys-red)', fontWeight: 700, marginRight: 8 }}>LIVE</span>
              {liveBuffer}{' '}
              <span style={{ color: 'var(--label-tertiary)' }}>{interimText}</span>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => stopListening(true)}
            >
              Save
            </button>
          </div>
        )}

        {/* Whisper Déjà Vu Resonance Pill while listening live */}
        {!showCaptureModal && dejaVu && (
          <div
            className="live-transcript-banner"
            style={{
              borderColor: 'var(--sys-blue-soft)',
              background: 'var(--glass-bg-strong)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13.5, flex: 1 }}>
              <Sparkles size={15} style={{ color: 'var(--sys-blue)', flexShrink: 0 }} />
              <span>
                <strong style={{ color: 'var(--sys-blue)' }}>Déjà Vu · </strong>
                {dejaVu.reason}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-tinted"
              onClick={() => onJumpToMemory(dejaVu.memory.id)}
            >
              Recall <ArrowUpRight size={13} />
            </button>
          </div>
        )}
      </header>

      {showCaptureModal && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Capture memory or unspoken thought"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCaptureModal(false);
          }}
        >
          <div className="sheet-card">
            <div className="section-header" style={{ marginBottom: 10 }}>
              <h2 className="title-2" style={{ margin: 0 }}>
                Add to Your Memory
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ width: 32, padding: 0 }}
                onClick={() => setShowCaptureModal(false)}
                aria-label="Close"
              >
                <X size={17} />
              </button>
            </div>

            <div className="segmented-bar" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={`segmented-btn ${captureMode === 'conversation' ? 'active' : ''}`}
                onClick={() => setCaptureMode('conversation')}
              >
                Conversation / Voice
              </button>
              <button
                type="button"
                className={`segmented-btn ${captureMode === 'unspoken' ? 'active' : ''}`}
                onClick={() => setCaptureMode('unspoken')}
              >
                Unspoken Thought
              </button>
            </div>

            {/* Live Déjà Vu Whisper inside Capture Sheet */}
            {dejaVu && (
              <div
                id="deja-vu-whisper"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 14,
                  background: 'var(--sys-blue-soft)',
                  marginBottom: 14,
                  fontSize: 13.2,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={15} style={{ color: 'var(--sys-blue)', flexShrink: 0 }} />
                  <span>
                    <strong style={{ color: 'var(--sys-blue)' }}>Déjà Vu:</strong> {dejaVu.reason}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ minHeight: 28, padding: '0 10px' }}
                  onClick={() => {
                    setShowCaptureModal(false);
                    onJumpToMemory(dejaVu.memory.id);
                  }}
                >
                  Open
                </button>
              </div>
            )}

            {captureMode === 'conversation' && (
              <div style={{ marginBottom: 14 }}>
                <span className="field-label">Or Try a Sample Conversation</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {SIMULATED_CONVERSATIONS.map((sim) => (
                    <button
                      key={sim.label}
                      type="button"
                      className="prompt-pill"
                      style={{ display: 'flex', alignItems: 'center', gap: 9 }}
                      onClick={() => handleSimulate(sim)}
                    >
                      <Sparkles size={15} style={{ flexShrink: 0, color: 'var(--sys-blue)' }} />
                      <span>{sim.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleManualSubmit}>
              <div style={{ marginBottom: 11 }}>
                <label className="field-label" htmlFor="capture-title-input">
                  Title (optional)
                </label>
                <input
                  id="capture-title-input"
                  className="input"
                  placeholder={
                    captureMode === 'unspoken'
                      ? 'A private thought, belief shift, or goal…'
                      : 'Call notes, coffee chat, walk idea…'
                  }
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label className="field-label" htmlFor="capture-body-input">
                  {captureMode === 'unspoken' ? 'What’s on your mind?' : 'Conversation or Note'}
                </label>
                <textarea
                  id="capture-body-input"
                  className="textarea"
                  rows={4}
                  placeholder={
                    captureMode === 'unspoken'
                      ? 'Tip: Try typing about "deep work", "Chidi", or "voice CRM" to trigger Live Déjà Vu resonance…'
                      : 'Tip: Mention "Amara", "API pricing", or "Chidi" to watch Live Déjà Vu whisper past context automatically…'
                  }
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
                  {captureMode === 'unspoken' ? 'Save Thought' : 'Save Memory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
