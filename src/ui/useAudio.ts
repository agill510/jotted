import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { blobUrl } from '../lib/blobs';

/** Plays a stored recording (web). `ok` is false when the audio isn't on this device. */
export function useAudio(key?: string, duration = 0) {
  const el = useRef<HTMLAudioElement | null>(null);
  const [ok, setOk] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    if (!key || Platform.OS !== 'web') return;
    let live = true;
    let a: HTMLAudioElement | null = null;
    const onTime = () => a && setPos(a.currentTime);
    const onEnd = () => {
      setPlaying(false);
      setPos(0);
    };
    blobUrl(key).then((url) => {
      if (!live || !url) return;
      a = new Audio(url);
      a.preload = 'metadata';
      a.addEventListener('timeupdate', onTime);
      a.addEventListener('ended', onEnd);
      el.current = a;
      setOk(true);
    });
    return () => {
      live = false;
      a?.pause();
      a?.removeEventListener('timeupdate', onTime);
      a?.removeEventListener('ended', onEnd);
      el.current = null;
    };
  }, [key]);

  const toggle = () => {
    const a = el.current;
    if (!a) return;
    if (a.paused) {
      a.play().then(() => setPlaying(true), () => setPlaying(false));
    } else {
      a.pause();
      setPlaying(false);
    }
  };
  const seek = (sec: number) => {
    const a = el.current;
    if (!a) return;
    a.currentTime = sec;
    setPos(sec);
    if (a.paused) a.play().then(() => setPlaying(true), () => {});
  };
  return { ok, playing, pos, progress: duration ? Math.min(1, pos / duration) : 0, toggle, seek };
}
