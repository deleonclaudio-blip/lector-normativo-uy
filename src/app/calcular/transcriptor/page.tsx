"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import Link from "next/link";
import type { Metadata } from "next";

// SpeechRecognition types (not fully in lib.dom.d.ts)
interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onstart: ((e: Event) => void) | null;
  onend: ((e: Event) => void) | null;
  onerror: ((e: Event) => void) | null;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
}
declare global {
  interface Window {
    SpeechRecognition: { new(): ISpeechRecognition };
    webkitSpeechRecognition: { new(): ISpeechRecognition };
  }
}

type Segment = { time: string; text: string };

function nowTime() {
  return new Date().toLocaleTimeString("es-UY", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export default function TranscriptorPage() {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [partial, setPartial] = useState("");
  const [listening, setListening] = useState(false);
  const [showTs, setShowTs] = useState(true);
  const [lang, setLang] = useState("es-UY");
  const [supported, setSupported] = useState(true);
  const [copied, setCopied] = useState(false);

  const recogRef = useRef<ISpeechRecognition | null>(null);
  const partialTsRef = useRef("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    setSupported(supported);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [segments, partial]);

  const startRecognition = useCallback(() => {
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SR) return;

    const r: ISpeechRecognition = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = lang;

    r.onstart = () => {
      setListening(true);
      partialTsRef.current = "";
    };

    r.onresult = (e: SpeechRecognitionEvent) => {
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) {
          const text = result[0].transcript.trim();
          if (text) {
            const time = partialTsRef.current || nowTime();
            setSegments((prev) => [...prev, { time, text }]);
            partialTsRef.current = "";
          }
          setPartial("");
        } else {
          interimText += result[0].transcript;
          if (!partialTsRef.current) partialTsRef.current = nowTime();
        }
      }
      setPartial(interimText);
    };

    r.onerror = () => {
      setListening(false);
      setPartial("");
    };

    r.onend = () => {
      setListening(false);
      setPartial("");
    };

    recogRef.current = r;
    r.start();
  }, [lang]);

  const stopRecognition = useCallback(() => {
    recogRef.current?.stop();
    recogRef.current = null;
  }, []);

  const handleToggle = () => {
    if (listening) {
      stopRecognition();
    } else {
      startRecognition();
    }
  };

  const wordCount = segments.reduce(
    (acc, s) => acc + s.text.trim().split(/\s+/).length,
    0
  );
  const charCount = segments.reduce((acc, s) => acc + s.text.length, 0);

  const buildText = () => {
    if (showTs) return segments.map((s) => `[${s.time}] ${s.text}`).join("\n");
    return segments.map((s) => s.text).join(" ");
  };

  const handleCopy = () => {
    if (!segments.length) return;
    navigator.clipboard.writeText(buildText()).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownload = () => {
    if (!segments.length) return;
    const text = buildText();
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const date = new Date()
      .toLocaleString("es-UY", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
      .replace(/[/: ,]/g, "_");
    a.download = `transcripcion_${date}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const btnBase: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 44,
    height: 44,
    background: "var(--color-surface)",
    border: "1px solid var(--color-surface)",
    borderRadius: 4,
    color: "var(--color-ink)",
    cursor: "pointer",
    fontSize: 15,
    fontFamily: "var(--font-mono)",
    flexShrink: 0,
    transition: "border-color .15s, color .15s",
  };

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header */}
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <p
          className="font-mono text-xs tracking-widest uppercase mt-1 mb-1"
          style={{ color: "var(--color-accent)", opacity: 0.6 }}
        >
          herramientas
        </p>
        <h1
          className="font-mono text-2xl font-bold tracking-tight"
          style={{ color: "var(--color-accent)" }}
        >
          Transcriptor de Audio
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--color-ink)", opacity: 0.6 }}>
          Dictado en tiempo real · Web Speech API · Chrome / Edge
        </p>
        <p role="note" className="mt-2 rounded border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
          Aviso de privacidad: para transcribir, Chrome y Edge envían el audio a los servidores de Google o Microsoft.
          No lo uses para audiencias, declaraciones ni datos reservados.
        </p>
      </div>

      {!supported && (
        <div
          className="rounded p-4 text-sm text-center"
          style={{
            background: "#1a0a0a",
            border: "1px solid #3a1a1a",
            color: "#cc6666",
          }}
        >
          El reconocimiento de voz no está disponible en este navegador.
          Usá Chrome o Edge en escritorio.
        </div>
      )}

      {/* Transcript area */}
      <div
        className="rounded flex flex-col"
        style={{
          background: "var(--color-surface)",
          border: "1px solid #2a2a2a",
          minHeight: 320,
        }}
      >
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-5 space-y-2"
          style={{ maxHeight: 440 }}
        >
          {segments.length === 0 && !partial && (
            <p
              className="font-mono text-sm italic"
              style={{ color: "var(--color-ink-muted)" }}
            >
              El texto transcripto aparecerá aquí…
            </p>
          )}

          {segments.map((seg, i) => (
            <div key={i} className="flex gap-3 items-start">
              {showTs && (
                <span
                  className="font-mono text-xs flex-shrink-0 pt-0.5"
                  style={{ color: "var(--color-cyan)", opacity: 0.7, minWidth: 70 }}
                >
                  [{seg.time}]
                </span>
              )}
              <span
                className="font-mono text-sm leading-relaxed"
                style={{ color: "var(--color-ink)" }}
              >
                {seg.text}
              </span>
            </div>
          ))}

          {partial && (
            <div className="flex gap-3 items-start">
              {showTs && (
                <span
                  className="font-mono text-xs flex-shrink-0 pt-0.5"
                  style={{ color: "var(--color-cyan)", opacity: 0.75, minWidth: 70 }}
                >
                  [{partialTsRef.current || "…"}]
                </span>
              )}
              <span
                className="font-mono text-sm leading-relaxed italic"
                style={{ color: "var(--color-ink-muted)" }}
              >
                {partial}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-5 py-2"
          style={{
            borderTop: "1px solid #2a2a2a",
            background: "#111",
          }}
        >
          <span
            className="font-mono text-xs"
            style={{ color: "var(--color-ink-muted)" }}
          >
            {wordCount} palabra{wordCount !== 1 ? "s" : ""} ·{" "}
            {charCount} carácter{charCount !== 1 ? "es" : ""}
          </span>
          <div className="flex items-center gap-2">
            {/* Status dot */}
            <span
              className="font-mono text-xs"
              style={{ color: listening ? "#ff6b6b" : "var(--color-ink-muted)" }}
            >
              {listening ? "● escuchando" : "○ inactivo"}
            </span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex gap-2 items-center">
        {/* Record button */}
        <button
          onClick={handleToggle}
          disabled={!supported}
          className="flex-1 flex items-center justify-center gap-2 font-mono text-xs tracking-widest uppercase rounded py-3 px-5 transition-all"
          style={{
            background: listening ? "rgba(255,68,68,.08)" : "var(--color-surface)",
            border: `1px solid ${listening ? "#ff4444" : "var(--color-accent)"}`,
            color: listening ? "#ff4444" : "var(--color-accent)",
            cursor: supported ? "pointer" : "not-allowed",
            opacity: supported ? 1 : 0.35,
          }}
        >
          <span>{listening ? "■" : "●"}</span>
          <span>{listening ? "detener" : "iniciar dictado"}</span>
        </button>

        {/* Language */}
        <select
          aria-label="Idioma de la transcripción"
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          className="font-mono text-xs rounded px-2"
          style={{
            height: 44,
            background: "var(--color-surface)",
            border: "1px solid #2a2a2a",
            color: "var(--color-ink)",
            opacity: 1,
            outline: "none",
          }}
        >
          <option value="es-UY">ES-UY</option>
          <option value="es-AR">ES-AR</option>
          <option value="es-ES">ES-ES</option>
          <option value="pt-BR">PT-BR</option>
          <option value="en-US">EN-US</option>
        </select>

        {/* Timestamps toggle */}
        <button
          onClick={() => setShowTs((v) => !v)}
          title="Timestamps"
          style={{
            ...btnBase,
            borderColor: showTs ? "var(--color-cyan)" : "#2a2a2a",
            color: showTs ? "var(--color-cyan)" : "var(--color-ink)",
          }}
        >
          ⏱
        </button>

        {/* Download */}
        <button
          onClick={handleDownload}
          disabled={!segments.length}
          title="Descargar .txt"
          style={{
            ...btnBase,
            borderColor: "#2a2a2a",
            opacity: segments.length ? 1 : 0.35,
            cursor: segments.length ? "pointer" : "not-allowed",
          }}
        >
          ↓
        </button>

        {/* Copy */}
        <button
          onClick={handleCopy}
          disabled={!segments.length}
          title="Copiar"
          style={{
            ...btnBase,
            borderColor: copied ? "var(--color-cyan)" : "#2a2a2a",
            color: copied ? "var(--color-cyan)" : "var(--color-ink)",
            opacity: segments.length ? 1 : 0.35,
            cursor: segments.length ? "pointer" : "not-allowed",
          }}
        >
          {copied ? "✓" : "⎘"}
        </button>

        {/* Clear */}
        <button
          onClick={() => {
            setSegments([]);
            setPartial("");
          }}
          disabled={!segments.length && !partial}
          title="Limpiar"
          style={{
            ...btnBase,
            borderColor: "#2a2a2a",
            opacity: segments.length || partial ? 1 : 0.35,
            cursor: segments.length || partial ? "pointer" : "not-allowed",
          }}
        >
          ✕
        </button>
      </div>

      {/* Nota */}
      <p
        className="font-mono text-xs text-center"
        style={{ color: "var(--color-ink-muted)" }}
      >
        Requiere Chrome o Edge · El audio se procesa localmente por el navegador
      </p>
    </div>
  );
}
