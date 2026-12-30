"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Sound.module.css";

// THE SONG FILE: save it as  public/music/song.mp3  (replace that file to change the song)
export const SONG_SRC = "/music/song.mp3";
const VOLUME = 0.8;

/** Speaker button in the header corner: tap to unmute (the song starts), tap again to mute. */
export default function Sound() {
  const audio = useRef<HTMLAudioElement>(null);
  const fade = useRef<number>(0);
  const [on, setOn] = useState(false);
  const [missing, setMissing] = useState(false);

  // Pause when the tab or phone screen is hidden, carry on when back.
  useEffect(() => {
    const onVis = () => {
      const a = audio.current;
      if (!a || !on) return;
      if (document.hidden) a.pause();
      else a.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [on]);

  function rampTo(target: number, done?: () => void) {
    const a = audio.current;
    if (!a) return;
    cancelAnimationFrame(fade.current);
    const from = a.volume;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      a.volume = from + (target - from) * k; // iOS ignores volume; harmless there
      if (k < 1) fade.current = requestAnimationFrame(step);
      else done?.();
    };
    fade.current = requestAnimationFrame(step);
  }

  async function toggle() {
    const a = audio.current;
    if (!a) return;
    if (on) {
      setOn(false);
      rampTo(0, () => a.pause()); // pausing keeps the place, so unmuting resumes the song
      return;
    }
    try {
      a.volume = 0;
      await a.play();
      setMissing(false);
      setOn(true);
      rampTo(VOLUME);
    } catch {
      setMissing(true);
      console.warn(`[samuels-world] Couldn't play ${SONG_SRC}. Is the file in public/music/?`);
    }
  }

  return (
    <>
      <audio ref={audio} src={SONG_SRC} loop preload="none" />
      <button
        type="button"
        className={`${styles.sound} ${on ? styles.on : ""}`}
        onClick={toggle}
        data-intro-step="now"
        aria-pressed={on}
        aria-label={on ? "Mute the music" : "Unmute the music"}
        title={missing ? "The song file hasn't been added yet" : on ? "Mute" : "Unmute"}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path className={styles.speaker} d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
          {on ? (
            <g className={styles.waves}>
              <path d="M15.2 9.4a3.8 3.8 0 0 1 0 5.2" />
              <path d="M17.8 7a7.2 7.2 0 0 1 0 10" />
            </g>
          ) : (
            <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
          )}
        </svg>
      </button>
    </>
  );
}
