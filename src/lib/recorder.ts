import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { Seg } from './types';

/**
 * Voice memos in the browser: MediaRecorder keeps the audio, an analyser feeds the live waveform,
 * and the browser's own speech recognition (when the phone has it) writes the transcript as you talk.
 */
type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const w = (typeof window !== 'undefined' ? window : {}) as unknown as {
  SpeechRecognition?: new () => SR;
  webkitSpeechRecognition?: new () => SR;
  MediaRecorder?: typeof MediaRecorder;
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

export const CAN_RECORD = Platform.OS === 'web' && !!w.MediaRecorder && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
export const CAN_TRANSCRIBE = Platform.OS === 'web' && !!(w.SpeechRecognition || w.webkitSpeechRecognition);
/** The phone app (recorder.native.ts) writes the transcript after you stop instead of live. */
export const AFTER_TRANSCRIPT = false;

export type RecStatus = 'idle' | 'starting' | 'rec' | 'paused' | 'denied' | 'unsupported';
export type Take = { blob?: Blob; uri?: string; mime: string; duration: number; levels: number[]; segs: Seg[]; marks: number[] };

const pickMime = () => {
  const MR = w.MediaRecorder;
  if (!MR?.isTypeSupported) return '';
  return ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => MR.isTypeSupported(m)) ?? '';
};

export function useRecorder() {
  const [status, setStatus] = useState<RecStatus>(CAN_RECORD ? 'idle' : 'unsupported');
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [segs, setSegs] = useState<Seg[]>([]);
  const [interim, setInterim] = useState('');
  const [marks, setMarks] = useState<number[]>([]);
  const [transcribing, setTranscribing] = useState(false);

  const r = useRef<{
    stream?: MediaStream;
    rec?: MediaRecorder;
    chunks: Blob[];
    ctx?: AudioContext;
    an?: AnalyserNode;
    sr?: SR | null;
    srTimer?: ReturnType<typeof setTimeout>;
    srFails: number;
    srDead: boolean;
    tick?: ReturnType<typeof setInterval>;
    base: number;
    since: number;
    running: boolean;
    levels: number[];
    segs: Seg[];
    marks: number[];
    mime: string;
  }>({ chunks: [], base: 0, since: 0, running: false, levels: [], segs: [], marks: [], mime: '', srFails: 0, srDead: false });

  const now = () => r.current.base + (r.current.running ? (performance.now() - r.current.since) / 1000 : 0);

  /**
   * Start the browser's speech recognition. Browsers end it after a pause, so it restarts while recording,
   * but with a short wait, and it gives up after a fatal error or three quick failures in a row
   * (iPhones can end it instantly, which would otherwise restart hundreds of times a second and freeze the screen).
   */
  const listen = useCallback(() => {
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    const cur = r.current;
    if (!Ctor || cur.srDead) return;
    const sr = new Ctor();
    sr.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    sr.continuous = true;
    sr.interimResults = true;
    let startedAt = 0;
    sr.onresult = (e) => {
      cur.srFails = 0;
      let tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0].transcript.trim();
        if (!text) continue;
        if (res.isFinal) {
          const seg = { t: Math.max(0, now() - Math.min(8, text.split(' ').length * 0.4)), text };
          cur.segs = [...cur.segs, seg];
          setSegs(cur.segs);
        } else tmp += (tmp ? ' ' : '') + text;
      }
      setInterim(tmp);
    };
    sr.onerror = (e) => {
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'].includes(e.error)) cur.srDead = true;
    };
    sr.onend = () => {
      setInterim('');
      if (!cur.running || cur.sr !== sr) return;
      cur.srFails = performance.now() - startedAt < 1500 ? cur.srFails + 1 : 0;
      if (cur.srDead || cur.srFails >= 3) {
        cur.srDead = true;
        cur.sr = null;
        setTranscribing(false);
        return;
      }
      if (cur.srTimer) clearTimeout(cur.srTimer);
      cur.srTimer = setTimeout(() => {
        if (!cur.running || cur.sr !== sr) return;
        try {
          startedAt = performance.now();
          sr.start();
        } catch {
          cur.srDead = true;
          cur.sr = null;
          setTranscribing(false);
        }
      }, 300 + cur.srFails * 500);
    };
    cur.sr = sr;
    try {
      startedAt = performance.now();
      sr.start();
      setTranscribing(true);
    } catch {
      cur.srDead = true;
      cur.sr = null;
      setTranscribing(false);
    }
  }, []);

  const quiet = useCallback(() => {
    const sr = r.current.sr;
    r.current.sr = null;
    if (r.current.srTimer) clearTimeout(r.current.srTimer);
    try {
      sr?.stop();
    } catch {}
    setInterim('');
  }, []);

  const start = useCallback(async () => {
    if (!CAN_RECORD) return setStatus('unsupported');
    setStatus('starting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setStatus('denied');
    }
    const cur = r.current;
    cur.stream = stream;
    cur.mime = pickMime();
    cur.chunks = [];
    const rec = new MediaRecorder(stream, cur.mime ? { mimeType: cur.mime } : undefined);
    rec.ondataavailable = (e) => e.data.size && cur.chunks.push(e.data);
    rec.start(1000);
    cur.rec = rec;
    const AC = w.AudioContext || w.webkitAudioContext;
    if (AC) {
      const ctx = new AC();
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      // Some browsers start the context suspended, which would make the waveform flat.
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      cur.ctx = ctx;
      cur.an = an;
    }
    const buf = new Uint8Array(512);
    cur.base = 0;
    cur.since = performance.now();
    cur.running = true;
    cur.levels = [];
    cur.segs = [];
    cur.marks = [];
    cur.srFails = 0;
    cur.srDead = false;
    setSegs([]);
    setMarks([]);
    setLevels([]);
    cur.tick = setInterval(() => {
      if (!cur.running) return;
      let v = 0;
      if (cur.an) {
        cur.an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += ((buf[i] - 128) / 128) ** 2;
        v = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
      }
      cur.levels.push(v);
      setLevels(cur.levels.slice(-120));
      setElapsed(now());
    }, 100);
    listen();
    setStatus('rec');
  }, [listen]);

  const pause = useCallback(() => {
    const cur = r.current;
    if (!cur.running) return;
    cur.base = now();
    cur.running = false;
    try {
      cur.rec?.pause();
    } catch {}
    quiet();
    setStatus('paused');
  }, [quiet]);

  const resume = useCallback(() => {
    const cur = r.current;
    if (cur.running || !cur.rec) return;
    cur.since = performance.now();
    cur.running = true;
    try {
      cur.rec.resume();
    } catch {}
    listen();
    setStatus('rec');
  }, [listen]);

  const mark = useCallback(() => {
    r.current.marks = [...r.current.marks, now()];
    setMarks(r.current.marks);
  }, []);

  const teardown = useCallback(() => {
    const cur = r.current;
    cur.running = false;
    if (cur.tick) clearInterval(cur.tick);
    quiet();
    cur.stream?.getTracks().forEach((t) => t.stop());
    cur.ctx?.close().catch(() => {});
    cur.stream = undefined;
    cur.ctx = undefined;
    cur.an = undefined;
  }, [quiet]);

  /** Finish and hand back the recording. */
  const stop = useCallback(async (): Promise<Take | null> => {
    const cur = r.current;
    const rec = cur.rec;
    const duration = now();
    if (!rec) return null;
    const done = new Promise<void>((ok) => {
      rec.onstop = () => ok();
    });
    try {
      rec.stop();
    } catch {}
    await Promise.race([done, new Promise((ok) => setTimeout(ok, 1500))]);
    teardown();
    cur.rec = undefined;
    setStatus('idle');
    const mime = cur.mime || cur.chunks[0]?.type || 'audio/webm';
    return { blob: new Blob(cur.chunks, { type: mime }), mime, duration, levels: cur.levels, segs: cur.segs, marks: cur.marks };
  }, [teardown]);

  /** Throw the recording away. */
  const cancel = useCallback(() => {
    try {
      r.current.rec?.stop();
    } catch {}
    r.current.rec = undefined;
    teardown();
    setStatus(CAN_RECORD ? 'idle' : 'unsupported');
  }, [teardown]);

  useEffect(() => () => teardown(), [teardown]);

  return { status, elapsed, levels, segs, interim, marks, transcribing, start, pause, resume, stop, cancel, mark };
}
