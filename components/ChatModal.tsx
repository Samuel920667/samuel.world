"use client";

import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { REACTIONS, type Reaction } from "@/lib/reactions";
import { relativeTime } from "@/lib/time";
import { safeImageUrl } from "@/lib/url";
import { lockScroll, unlockScroll } from "@/lib/scroll";
import type { Message } from "@/lib/types";
import styles from "./ChatModal.module.css";

type Props = {
  message: Message | null; // open when set
  anchor: DOMRect | null;
  position: { index: number; total: number };
  onClose: () => void;
  onStep: (dir: 1 | -1) => void;
  onReact: (id: string, emoji: Reaction) => void;
  error?: string;
};

const SIZE = 380;
const DESKTOP = 720;

export function anchorPosition(anchor: DOMRect, vw: number, vh: number, size = SIZE) {
  const gap = 18;
  let left = anchor.right + gap;
  if (left + size > vw - 16) left = anchor.left - gap - size;
  left = Math.min(Math.max(16, left), Math.max(16, vw - size - 16));
  const top = Math.min(Math.max(16, anchor.top + anchor.height / 2 - size / 2), Math.max(16, vh - size - 16));
  return { left, top };
}

export default function ChatModal({ message, anchor, position, onClose, onStep, onReact, error }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [pop, setPop] = useState<{ emoji: Reaction; key: number } | null>(null);
  const open = message !== null;
  // Anchor next to the avatar on wide screens; centred on phones (CSS).
  const place =
    open && anchor && typeof window !== "undefined" && window.innerWidth >= DESKTOP
      ? anchorPosition(anchor, window.innerWidth, window.innerHeight)
      : null;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      lockScroll();
      return () => unlockScroll();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onStep(1);
      else if (e.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onStep]);

  const m = message;

  return (
    <dialog
      ref={dialog}
      className={`${styles.modal} ${place ? styles.anchored : ""}`}
      style={place ? { left: place.left, top: place.top } : undefined}
      aria-label={m ? `Message from ${m.name}` : "Message"}
      data-lenis-prevent
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // tap on the backdrop
      }}
      onPointerDown={(e) => {
        swipe.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) onStep(dx < 0 ? 1 : -1);
      }}
    >
      {m && (
        <div className={styles.inner} key={m.id}>
          <header className={styles.head}>
            <Avatar name={m.name} imageUrl={m.thumbUrl} size={36} glow={false} />
            <div className={styles.who}>
              <span className={styles.name}>{m.name}</span>
              <time className={styles.time} dateTime={m.createdAt}>
                {relativeTime(m.createdAt)}
              </time>
            </div>
            <button type="button" className={styles.icon} onClick={onClose} aria-label="Close">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          <div className={styles.body}>
            {safeImageUrl(m.imageUrl) && (
              <img className={styles.photo} src={safeImageUrl(m.imageUrl)!} alt={`Picture from ${m.name}`} />
            )}
            <p className={styles.bubble}>{m.message}</p>
            {m.memorable && (
              <figure className={styles.memorable}>
                <figcaption className="caps">Most memorable about Samuel</figcaption>
                <blockquote>
                  <p>
                    <span className={styles.hang} aria-hidden="true">
                      &ldquo;
                    </span>
                    <span className="sr-only">&ldquo;</span>
                    {m.memorable}&rdquo;
                  </p>
                </blockquote>
              </figure>
            )}
          </div>

          <footer className={styles.foot}>
            <div className={styles.reactions} role="group" aria-label="React">
              {REACTIONS.map((e) => {
                const count = m.reactions[e] ?? 0;
                const mine = m.mine.includes(e);
                const popping = pop?.emoji === e;
                return (
                  <button
                    key={e}
                    type="button"
                    className={`${styles.react} ${mine ? styles.mine : ""}`}
                    aria-pressed={mine}
                    aria-label={`${mine ? "Remove" : "React with"} ${e}${count ? `, ${count}` : ""}`}
                    onClick={() => {
                      if (!mine) setPop({ emoji: e, key: Date.now() });
                      onReact(m.id, e);
                    }}
                  >
                    <span className={`${styles.emoji} ${popping ? styles.pop : ""}`} key={popping ? pop.key : e} aria-hidden="true">
                      {e}
                    </span>
                    {popping && (
                      <span className={styles.burst} key={`b${pop.key}`} aria-hidden="true">
                        {e}
                      </span>
                    )}
                    <span className={styles.count} aria-hidden="true">
                      {count || ""}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className={styles.nav}>
              <button type="button" className={styles.icon} onClick={() => onStep(-1)} aria-label="Previous message" disabled={position.total < 2}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
              <span className={styles.pos} aria-live="polite">
                {position.index + 1}/{position.total}
              </span>
              <button type="button" className={styles.icon} onClick={() => onStep(1)} aria-label="Next message" disabled={position.total < 2}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </footer>
          {error && (
            <p className={styles.error} role="status">
              {error}
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}
