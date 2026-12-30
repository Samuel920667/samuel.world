"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Avatar from "@/components/Avatar";
import SmokeCloud from "@/components/SmokeCloud";
import { stepIndex } from "@/lib/overlap";
import { prefersReducedMotion } from "@/lib/motion";
import { toggleReaction, type Reaction } from "@/lib/reactions";
import { getVisitorId } from "@/lib/visitor";
import { loadGsap } from "@/lib/gsap";
import type { LatLng } from "@/lib/geo";
import type { Message } from "@/lib/types";
import type { Pin } from "@/components/globe/Globe";
import styles from "./World.module.css";

// Heavy pieces load only when needed, so first-time visitors on slow connections
// get the page quickly: the 3D Earth (three.js, ~240 KB) when you scroll near it,
// the form and chat window the first time they open.
const loadGlobe = () => import("@/components/globe/Globe");
const loadSheet = () => import("@/components/MessageSheet");
const loadChat = () => import("@/components/ChatModal");
const Globe = dynamic(loadGlobe, {
  ssr: false,
  loading: () => <div className={styles.placeholder} aria-hidden="true" />,
});
const MessageSheet = dynamic(loadSheet, { ssr: false });
const ChatModal = dynamic(loadChat, { ssr: false });

let webglCache: boolean | undefined;
function hasWebGL(): boolean {
  if (webglCache !== undefined) return webglCache;
  try {
    const c = document.createElement("canvas");
    webglCache = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webglCache = false;
  }
  return webglCache;
}

// Browser-only facts read without an effect: null on the server, the real value after hydration.
const noSubscribe = () => () => {};
const useWebGL = () => useSyncExternalStore(noSubscribe, hasWebGL, () => null);
const useReducedMotion = () => useSyncExternalStore(noSubscribe, prefersReducedMotion, () => false);

/** A random spot between 50°S and 65°N, for keyboard users and the no-WebGL fallback. */
function randomSpot(): LatLng {
  return { lat: -50 + Math.random() * 115, lng: -180 + Math.random() * 360 };
}

export default function World() {
  const root = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const webgl = useWebGL();
  const reduceMotion = useReducedMotion();
  const [pending, setPending] = useState<LatLng | null>(null);
  const [draft, setDraft] = useState<{ name: string; previewUrl: string | null }>({ name: "", previewUrl: null });
  const [chat, setChat] = useState<{ id: string; anchor: DOMRect | null } | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [reactError, setReactError] = useState("");
  // Bumped each time a message is sent, so the smoke cloud replays even for back-to-back sends.
  const [cloud, setCloud] = useState(0);
  const hideCloud = useCallback(() => setCloud(0), []);
  // true once the World section is close to the screen
  const [near, setNear] = useState(false);
  const [globeReady, setGlobeReady] = useState(false);
  const onGlobeReady = useCallback(() => setGlobeReady(true), []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setNear(true);
        io.disconnect();
        // warm up the form and chat code in the background, so they open instantly
        void loadSheet();
        void loadChat();
      },
      { rootMargin: "600px 0px" } // start loading a little before it scrolls into view
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Load messages (with this visitor's own reactions marked).
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/messages?visitor=${encodeURIComponent(getVisitorId())}`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error);
        if (!cancelled) {
          setMessages(Array.isArray(data.messages) ? data.messages : []);
          setLoadState("ready");
        }
      })
      .catch(() => !cancelled && setLoadState("error"));
    return () => {
      cancelled = true;
    };
  }, []);

  // Section titles drift in as the world comes into view.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (prefersReducedMotion()) return;
    let cancelled = false;
    let ctx: { revert: () => void } | null = null;
    loadGsap().then(({ gsap }) => {
      if (cancelled) return;
      const q = gsap.utils.selector(el);
      ctx = gsap.context(() => {
      gsap.from(q("[data-reveal]"), {
        opacity: 0,
        y: 24,
        duration: 1.6,
        ease: "power3.out",
        stagger: 0.14,
        scrollTrigger: { trigger: el, start: "top 70%", once: true },
      });
      gsap.fromTo(
        q(`.${styles.stage}`),
        { opacity: 0, scale: 0.92, y: 60 },
        {
          opacity: 1,
          scale: 1,
          y: 0,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top 95%", end: "top 15%", scrub: 1 },
        }
      );
      }, el);
    });
    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, []);

  const pins: Pin[] = useMemo(() => {
    const list: Pin[] = messages.map((m) => ({
      id: m.id,
      name: m.name,
      imageUrl: m.thumbUrl, // the ~10 KB avatar copy, never the full photo
      lat: m.lat,
      lng: m.lng,
      isNew: newIds.has(m.id),
    }));
    if (pending) {
      list.unshift({ id: "__pending", name: draft.name || "+", imageUrl: draft.previewUrl, ...pending, isNew: true });
    }
    return list;
  }, [messages, pending, draft, newIds]);

  const chatIndex = chat ? messages.findIndex((m) => m.id === chat.id) : -1;
  const chatMessage = chatIndex >= 0 ? messages[chatIndex] : null;

  const startMessage = useCallback((at: LatLng) => {
    opener.current = document.activeElement as HTMLElement | null;
    setChat(null);
    setPending(at);
  }, []);

  const closeSheet = useCallback(() => {
    setPending(null);
    opener.current?.focus?.({ preventScroll: true });
  }, []);

  const onSaved = useCallback((m: Message) => {
    setMessages((list) => [m, ...list.filter((x) => x.id !== m.id)]);
    setNewIds((s) => new Set(s).add(m.id));
    setCloud(Date.now());
  }, []);

  const openChat = useCallback((id: string, anchorEl: HTMLElement) => {
    opener.current = anchorEl;
    setReactError("");
    setChat({ id, anchor: anchorEl.getBoundingClientRect() });
  }, []);

  const closeChat = useCallback(() => {
    setChat(null);
    const el = opener.current;
    if (el?.isConnected && el.tabIndex >= 0) el.focus({ preventScroll: true });
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      setReactError("");
      setChat((c) => {
        if (!c) return c;
        const i = messages.findIndex((m) => m.id === c.id);
        const next = messages[stepIndex(i, dir, messages.length)];
        return next ? { id: next.id, anchor: c.anchor } : c;
      });
    },
    [messages]
  );

  const react = useCallback(async (id: string, emoji: Reaction) => {
    let before: Message | undefined;
    let removing = false;
    setReactError("");
    setMessages((list) =>
      list.map((m) => {
        if (m.id !== id) return m;
        before = m;
        removing = m.mine.includes(emoji);
        const s = toggleReaction({ counts: m.reactions, mine: m.mine }, emoji);
        return { ...m, reactions: s.counts, mine: s.mine };
      })
    );
    try {
      const res = await fetch("/api/reactions", {
        method: removing ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: id, emoji, visitorId: getVisitorId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Your reaction didn't save.");
      setMessages((list) => list.map((m) => (m.id === id ? { ...m, reactions: data.counts ?? {}, mine: data.mine ?? [] } : m)));
    } catch (err) {
      if (before) {
        const prev = before;
        setMessages((list) => list.map((m) => (m.id === id ? { ...m, reactions: prev.reactions, mine: prev.mine } : m)));
      }
      setReactError(err instanceof Error ? err.message : "Your reaction didn't save.");
    }
  }, []);

  const count = messages.length;
  const paused = pending !== null || chat !== null;

  return (
    <section ref={root} id="world" className={styles.world} aria-labelledby="world-title">
      <div className={styles.titles}>
        <p className="caps" data-reveal>
          Find your place in his world
        </p>
        <h2 id="world-title" className={styles.title} data-reveal>
          Leave Samuel
          <br />a message
        </h2>
        <p className={styles.sub} data-reveal>
          Tap anywhere on the Earth. Your words will stay there, on his world.
        </p>
      </div>

      <div className={styles.stage}>
        {cloud > 0 && <SmokeCloud key={cloud} onDone={hideCloud} />}
        {/* An 18 KB picture of the Earth that shows instantly, then fades out once the 3D Earth is ready */}
        {webgl !== false && <div className={`${styles.poster} ${globeReady ? styles.posterGone : ""}`} aria-hidden="true" />}
        {webgl === false ? (
          <button type="button" className={styles.fallback} onClick={() => startMessage(randomSpot())} aria-label="Leave a message on the world">
            <span className={styles.fallbackEarth} aria-hidden="true" />
          </button>
        ) : webgl && near ? (
          <Globe
            pins={pins}
            paused={paused}
            reduceMotion={reduceMotion}
            onPick={startMessage}
            onOpen={openChat}
            onReady={onGlobeReady}
          />
        ) : (
          <div className={styles.placeholder} aria-hidden="true" />
        )}
      </div>

      {webgl === false && count > 0 && (
        <ul className={styles.list} aria-label="Messages">
          {messages.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={(e) => openChat(m.id, e.currentTarget)} aria-label={`Read ${m.name}'s message`}>
                <Avatar name={m.name} imageUrl={m.thumbUrl} size={48} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.meta}>
        <p className="caps" aria-live="polite">
          {loadState === "loading"
            ? "Gathering messages…"
            : loadState === "error"
              ? "Messages couldn't load. Please refresh."
              : count === 0
                ? "Be the first message on his world"
                : `${count} ${count === 1 ? "message" : "messages"} on his world`}
        </p>
        <button type="button" className={`${styles.pick} caps`} onClick={() => startMessage(randomSpot())}>
          Or let us choose a place for you
        </button>
      </div>

      {(near || pending) && <MessageSheet at={pending} onClose={closeSheet} onSaved={onSaved} onDraft={setDraft} />}
      {(near || chat) && (
      <ChatModal
        message={chatMessage}
        anchor={chat?.anchor ?? null}
        position={{ index: Math.max(0, chatIndex), total: count }}
        onClose={closeChat}
        onStep={step}
        onReact={react}
        error={reactError}
      />
      )}
    </section>
  );
}
