"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { loadGsap } from "@/lib/gsap";
import styles from "./CakeStory.module.css";

// THE VIDEO FILE: save it as  public/video/cake.mp4
export const CAKE_VIDEO = "/video/cake.mp4";

export default function CakeStory() {
  const root = useRef<HTMLElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoMissing, setVideoMissing] = useState(false);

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
      // the words arrive one paragraph at a time, top to bottom
      gsap.fromTo(
        q("[data-reveal]"),
        { opacity: 0, y: 26 },
        { opacity: 1, y: 0, duration: 1.4, ease: "power3.out", stagger: 0.35, delay: 0.5 }
      );
      // as you read on, the video eases back slightly
      gsap.to(q(`.${styles.media}`), {
        opacity: 0.8,
        scale: 1.04,
        ease: "none",
        scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: true },
      });
      }, el);
    });
    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, []);

  return (
    <main ref={root} className={styles.cake}>
      <div className={`${styles.media} ${videoReady ? styles.ready : ""}`} aria-hidden="true">
        {!videoMissing && (
          <video
            className={styles.video}
            src={CAKE_VIDEO}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onCanPlay={() => setVideoReady(true)}
            onError={() => setVideoMissing(true)}
          />
        )}
      </div>
      {/* Black fade under the words so every line stays readable */}
      <div className={styles.shade} aria-hidden="true" />

      <article className={styles.story}>
        <p className={`${styles.eyebrow} caps`} data-reveal>
          The cake
        </p>
        <p data-reveal>
          Chizu went out of her way to get me a birthday cake, even after we had our little fight the day before and
          had only just made up (I&rsquo;m troublesome). She didn&rsquo;t even care that I wasn&rsquo;t staying in
          Abuja; she simply wanted to make me happy.
        </p>
        <p data-reveal>
          While we might have some of the most interesting opposing debates and constantly try to get on each
          other&rsquo;s nerves, there&rsquo;s never a conversation with Chizuluoke Desire&egrave; that I&rsquo;d miss.
        </p>
        <p className={styles.love} data-reveal>
          Love you!
        </p>
      </article>
    </main>
  );
}
