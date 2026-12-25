import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { blobUrl } from '../lib/blobs';

/** Plays a stored recording on the phone (expo-audio). `ok` is false when the audio isn't on this phone. */
export function useAudio(key?: string, duration = 0) {
  const player = useRef<AudioPlayer | null>(null);
  const [ok, setOk] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    if (!key) return;
    let live = true;
    let p: AudioPlayer | null = null;
    let sub: { remove: () => void } | null = null;
    blobUrl(key).then((uri) => {
      if (!live || !uri) return;
      p = createAudioPlayer(uri, { updateInterval: 200 });
      sub = p.addListener('playbackStatusUpdate', (st) => {
        setPos(st.currentTime);
        setPlaying(st.playing);
        if (st.didJustFinish) {
          setPlaying(false);
          setPos(0);
          p?.seekTo(0).catch(() => {});
          p?.pause();
        }
      });
      player.current = p;
      setOk(true);
    });
    return () => {
      live = false;
      sub?.remove();
      p?.remove();
      player.current = null;
    };
  }, [key]);

  const toggle = () => {
    const p = player.current;
    if (!p) return;
    if (p.playing) p.pause();
    else {
      setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
      p.play();
    }
  };
  const seek = (sec: number) => {
    const p = player.current;
    if (!p) return;
    setPos(sec);
    p.seekTo(sec).catch(() => {});
    if (!p.playing) p.play();
  };
  return { ok, playing, pos, progress: duration ? Math.min(1, pos / duration) : 0, toggle, seek };
}
