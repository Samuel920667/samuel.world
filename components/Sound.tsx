"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./Sound.module.css";

// THE SONG FILE: save it as  public/music/song.mp3  (replace that file to change the song)
export const SONG_SRC = "/music/song.mp3";
const VOLUME = 0.8;
const INTRO_MS = 2700; // first try to play by itself once the opening has faded in

// Browsers only allow sound after the visitor interacts with the page (a tap, click or key).
// These are the moments that count; scroll and wheel are tried too where a browser allows it.
const START_EVENTS = ["pointerdown", "pointerup", "touchend", "click", "keydown", "wheel", "scroll"] as const;

/** Fade the volume smoothly (iOS ignores volume changes, which is harmless). */
function ramp(a: HTMLAudioElement, frame: { current: number }, target: number, done?: () => void) {
  cancelAnimationFrame(frame.current);
  const from = a.volume;
  const start = performance.now();
  const step = (t: number) => {
    // the first frame's timestamp can be a hair before `start`, so clamp: volume outside 0..1 throws
    const k = Math.min(1, Math.max(0, (t - start) / 900));
    a.volume = Math.min(1, Math.max(0, from + (target - from) * k));
    if (k < 1) frame.current = requestAnimationFrame(step);
    else done?.();
  };
  frame.current = requestAnimationFrame(step);
}

/**
 * Speaker button in the header corner: tap to mute or unmute.
 * The song also starts by itself: straight away where the browser allows it, otherwise on the
 * visitor's first tap, click, key press or scroll anywhere (Begin included). Muting stops that.
 */
export default function Sound() {
  const audio = useRef<HTMLAudioElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const fade = useRef(0);
  const playing = useRef(false);
  const mutedByVisitor = useRef(false); // once they mute, never start it again on our own
  const [on, setOn] = useState(false);
  const [missing, setMissing] = useState(false);

  /** Try to play with a fade-in. "blocked" = the browser wants an interaction first. */
  const startMusic = useCallback(async (): Promise<"playing" | "blocked" | "missing"> => {
    const a = audio.current;
    if (!a) return "blocked";
    if (playing.current) return "playing";
    try {
      a.volume = 0;
      await a.play();
      playing.current = true;
      setOn(true);
      setMissing(false);
      ramp(a, fade, VOLUME);
      return "playing";
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") return "blocked";
      setMissing(true);
      console.warn(`[samuels-world] Couldn't play ${SONG_SRC}. Is the file in public/music/?`);
      return "missing";
    }
  }, []);

  // Start by itself, then on the first interaction if the browser blocked that.
  useEffect(() => {
    let finished = false;
    let busy = false;
    let lastTry = 0;

    const stop = () => {
      finished = true;
      for (const ev of START_EVENTS) window.removeEventListener(ev, onInteract, true);
      clearTimeout(timer);
    };

    async function attempt() {
      if (finished || busy) return;
      if (mutedByVisitor.current || playing.current) return stop();
      busy = true;
      const result = await startMusic();
      busy = false;
      if (result !== "blocked") stop();
    }

    function onInteract(e: Event) {
      // The speaker button handles its own taps (so a first tap on it doesn't start then mute).
      if (button.current && e.target instanceof Node && button.current.contains(e.target)) return;
      // scroll and wheel fire constantly; only try those now and then
      if (e.type === "scroll" || e.type === "wheel") {
        const now = performance.now();
        if (now - lastTry < 1500) return;
        lastTry = now;
      }
      void attempt();
    }

    for (const ev of START_EVENTS) window.addEventListener(ev, onInteract, { capture: true, passive: true });
    const timer = setTimeout(() => void attempt(), INTRO_MS);
    return stop;
  }, [startMusic]);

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

  async function toggle() {
    const a = audio.current;
    if (!a) return;
    if (on) {
      mutedByVisitor.current = true;
      playing.current = false;
      setOn(false);
      ramp(a, fade, 0, () => a.pause()); // pausing keeps the place, so unmuting resumes the song
      return;
    }
    mutedByVisitor.current = false;
    await startMusic();
  }

  return (
    <>
      <audio ref={audio} src={SONG_SRC} loop preload="none" />
      <button
        ref={button}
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
