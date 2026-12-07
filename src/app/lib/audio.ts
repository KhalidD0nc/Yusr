"use client";

import { useCallback, useMemo, useRef } from "react";

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"];
export const MAX_RECORDING_MS = 30_000;

/**
 * Tap-to-talk recorder. The mic is opened for each recording and released right after:
 * on iOS an open mic switches playback to the quiet "call" route, so Yusr's reply would be hard to hear.
 */
export function useRecorder() {
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recRef.current = null;
  }, []);

  /** Asks for the mic if needed and starts recording. false when the mic is unavailable or denied. */
  const start = useCallback(async (): Promise<boolean> => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      return false;
    }
    const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    streamRef.current = stream;
    recRef.current = rec;
    rec.start();
    return true;
  }, []);

  /** Stops and returns the recording, or null if nothing was recorded. */
  const stop = useCallback(
    (): Promise<Blob | null> =>
      new Promise((resolve) => {
        const rec = recRef.current;
        if (!rec || rec.state === "inactive") {
          release();
          resolve(null);
          return;
        }
        rec.onstop = () => {
          const type = (rec.mimeType || chunksRef.current[0]?.type || "audio/webm").split(";")[0]!;
          const blob = new Blob(chunksRef.current, { type });
          release();
          resolve(blob.size > 0 ? blob : null);
        };
        rec.stop();
      }),
    [release],
  );

  /** Drops the current recording without sending it. */
  const cancel = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") {
      rec.onstop = null;
      rec.stop();
    }
    release();
  }, [release]);

  return useMemo(() => ({ start, stop, cancel }), [start, stop, cancel]);
}

/**
 * Plays Yusr's mp3 replies through Web Audio. `unlock()` must run inside a tap:
 * iOS only lets audio start after a user gesture, and the reply arrives seconds later.
 */
export function usePlayer() {
  const ctxRef = useRef<AudioContext | null>(null);
  const srcRef = useRef<AudioBufferSourceNode | null>(null);
  const meterRef = useRef<{ node: AnalyserNode; samples: Float32Array<ArrayBuffer> } | null>(null);

  const unlock = useCallback(() => {
    if (!ctxRef.current) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const node = ctx.createAnalyser();
      node.fftSize = 512;
      node.connect(ctx.destination);
      meterRef.current = { node, samples: new Float32Array(node.fftSize) };
      ctxRef.current = ctx;
    }
    void ctxRef.current.resume().catch(() => {});
  }, []);

  const stop = useCallback(() => {
    const src = srcRef.current;
    srcRef.current = null;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
      src.disconnect();
    }
  }, []);

  /** Read the amplitude of Yusr's outgoing audio, using the live playback graph. */
  const readLevel = useCallback(() => {
    const meter = meterRef.current;
    if (!meter || !srcRef.current) return 0;
    meter.node.getFloatTimeDomainData(meter.samples);
    let sum = 0;
    for (const sample of meter.samples) sum += sample * sample;
    return Math.sqrt(sum / meter.samples.length);
  }, []);

  /** Resolves true once playback starts; calls onEnd when it finishes on its own. */
  const play = useCallback(
    async (base64: string, onEnd: () => void): Promise<boolean> => {
      const ctx = ctxRef.current;
      if (!ctx) return false;
      stop();
      try {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const buffer = await ctx.decodeAudioData(bytes.buffer);
        if (ctx.state !== "running") await ctx.resume();
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(meterRef.current?.node ?? ctx.destination);
        src.onended = () => {
          src.disconnect();
          if (srcRef.current === src) {
            srcRef.current = null;
            onEnd();
          }
        };
        srcRef.current = src;
        src.start();
        return true;
      } catch {
        return false;
      }
    },
    [stop],
  );

  return useMemo(() => ({ unlock, play, stop, readLevel }), [unlock, play, stop, readLevel]);
}
