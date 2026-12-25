import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Seg } from './types';

/**
 * Voice memos on the phone: expo-audio records (with pause, resume and a live level meter for the waveform),
 * then the phone's own speech recognizer reads the saved file to write the transcript with timings.
 * Same shape as the web recorder (recorder.ts), so the Recorder screen doesn't care which one runs.
 */
export const CAN_RECORD = true;
export const CAN_TRANSCRIBE = true;
export const AFTER_TRANSCRIPT = true;

export type RecStatus = 'idle' | 'starting' | 'rec' | 'paused' | 'denied' | 'unsupported';
export type Take = { blob?: Blob; uri?: string; mime: string; duration: number; levels: number[]; segs: Seg[]; marks: number[] };

/** dBFS from the meter (about -60 quiet to 0 loud) to 0..1 for the bars. */
const level = (db?: number) => (db == null || !isFinite(db) ? 0 : Math.max(0, Math.min(1, (db + 55) / 50)));

/** Transcribe a saved recording. Gives up quietly (no transcript) if speech recognition isn't allowed or fails. */
async function transcribe(uri: string): Promise<Seg[]> {
  try {
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) return [];
  } catch {
    return [];
  }
  return new Promise<Seg[]>((done) => {
    const segs: Seg[] = [];
    let settled = false;
    const subs: { remove: () => void }[] = [];
    const finish = () => {
      if (settled) return;
      settled = true;
      subs.forEach((s) => s.remove());
      clearTimeout(timer);
      done(segs);
    };
    // Long memos can take a while; stop waiting after two minutes and keep what came back.
    const timer = setTimeout(() => {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {}
      finish();
    }, 120000);
    subs.push(
      ExpoSpeechRecognitionModule.addListener('result', (e) => {
        if (!e.isFinal) return;
        const r = e.results[0];
        if (!r?.transcript.trim()) return;
        // iOS gives word timings; group them into sentences the way the web transcript looks.
        const start = r.segments?.length ? r.segments[0].startTimeMillis / 1000 : 0;
        const last = segs[segs.length - 1];
        const offset = last ? last.t : 0;
        segs.push({ t: Math.max(offset, start), text: r.transcript.trim() });
      }),
      ExpoSpeechRecognitionModule.addListener('error', finish),
      ExpoSpeechRecognitionModule.addListener('end', finish)
    );
    try {
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: false,
        continuous: true,
        addsPunctuation: true,
        audioSource: { uri },
      });
    } catch {
      finish();
    }
  });
}

export function useRecorder() {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const [status, setStatus] = useState<RecStatus>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [marks, setMarks] = useState<number[]>([]);
  const [transcribing, setTranscribing] = useState(false);
  const r = useRef<{ tick?: ReturnType<typeof setInterval>; levels: number[]; marks: number[]; running: boolean }>({ levels: [], marks: [], running: false });

  const now = useCallback(() => recorder.getStatus().durationMillis / 1000, [recorder]);

  const stopTick = () => {
    if (r.current.tick) clearInterval(r.current.tick);
    r.current.tick = undefined;
  };
  const startTick = useCallback(() => {
    stopTick();
    r.current.tick = setInterval(() => {
      if (!r.current.running) return;
      const s = recorder.getStatus();
      r.current.levels.push(level(s.metering));
      setLevels(r.current.levels.slice(-120));
      setElapsed(s.durationMillis / 1000);
    }, 100);
  }, [recorder]);

  const start = useCallback(async () => {
    setStatus('starting');
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) return setStatus('denied');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      return setStatus('unsupported');
    }
    r.current = { levels: [], marks: [], running: true };
    setLevels([]);
    setMarks([]);
    setElapsed(0);
    startTick();
    setStatus('rec');
  }, [recorder, startTick]);

  const pause = useCallback(() => {
    if (!r.current.running) return;
    recorder.pause();
    r.current.running = false;
    setStatus('paused');
  }, [recorder]);

  const resume = useCallback(() => {
    if (r.current.running) return;
    recorder.record();
    r.current.running = true;
    setStatus('rec');
  }, [recorder]);

  const mark = useCallback(() => {
    r.current.marks = [...r.current.marks, now()];
    setMarks(r.current.marks);
  }, [now]);

  const release = useCallback(async () => {
    r.current.running = false;
    stopTick();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  }, []);

  /** Finish, transcribe and hand back the recording. */
  const stop = useCallback(async (): Promise<Take | null> => {
    const duration = now();
    try {
      await recorder.stop();
    } catch {}
    await release();
    setStatus('idle');
    const uri = recorder.uri;
    if (!uri) return null;
    setTranscribing(true);
    const segs = duration >= 0.5 ? await transcribe(uri) : [];
    setTranscribing(false);
    return { uri, mime: 'audio/mp4', duration, levels: r.current.levels, segs, marks: r.current.marks };
  }, [now, recorder, release]);

  /** Throw the recording away. */
  const cancel = useCallback(() => {
    recorder.stop().catch(() => {});
    release();
    setStatus('idle');
  }, [recorder, release]);

  useEffect(
    () => () => {
      stopTick();
    },
    []
  );

  // The phone writes the transcript after the recording ends, so there's no live text while recording.
  return { status, elapsed, levels, segs: [] as Seg[], interim: '', marks, transcribing, start, pause, resume, stop, cancel, mark };
}
