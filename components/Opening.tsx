"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "@/lib/motion";
import { scrollToTarget } from "@/lib/scroll";
import { finishIntro } from "@/lib/intro";
import styles from "./Opening.module.css";

gsap.registerPlugin(ScrollTrigger);

/** Warm space dust around the eclipse, drawn once per size (no per-frame cost). */
function paintDust(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width;
  const h = rect.height;
  const cx = w / 2;
  const cy = h * 0.56;
  const R = Math.min(w * 0.42, h * 0.3);

  let seed = 1989;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  ctx.fillStyle = "#0b0a08";
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = "screen";
  const tones = ["107,90,72", "42,35,28", "138,112,86", "74,61,48"];

  // a wide haze across the top, like the reference's dusty sky
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.45;
    const r = (0.25 + rand() * 0.45) * Math.max(w, h) * 0.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const t = tones[(rand() * tones.length) | 0];
    g.addColorStop(0, `rgba(${t},${0.08 + rand() * 0.1})`);
    g.addColorStop(1, `rgba(${t},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // the bright, swirling ring of dust hugging the eclipse
  for (let i = 0; i < 220; i++) {
    const a = rand() * Math.PI * 2;
    const d = R * (1.02 + Math.pow(rand(), 2.2) * 0.55);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * 0.96;
    const r = R * (0.06 + rand() * 0.22);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const t = tones[(rand() * 3) | 0];
    const top = Math.sin(a) < 0 ? 1.25 : 0.7; // brighter on top, as if lit from above
    g.addColorStop(0, `rgba(${t},${(0.05 + rand() * 0.09) * top})`);
    g.addColorStop(1, `rgba(${t},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // stars
  ctx.globalCompositeOperation = "source-over";
  const stars = Math.round((w * h) / 2600);
  for (let i = 0; i < stars; i++) {
    ctx.globalAlpha = 0.15 + rand() * 0.65;
    ctx.fillStyle = rand() > 0.85 ? "#e8d3b4" : "#ece6dc";
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, rand() * 0.9 + 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Fixed (seeded) so server and browser render the same pieces. Warm palette only.
const CONFETTI = (() => {
  let s = 365;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const colors = ["#ece6dc", "#6b5a48", "#a8907a", "#ece6dc"];
  return Array.from({ length: 64 }, () => ({
    left: 2 + r() * 96,
    w: r() > 0.7 ? 3 : 2,
    h: 6 + Math.round(r() * 9),
    color: colors[(r() * colors.length) | 0],
    dur: 7 + r() * 5,
    delay: r() * 3.5,
    rot: Math.round(r() * 180),
    drift: Math.round((r() - 0.5) * 16),
  }));
})();

export default function Opening() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let t: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => paintDust(c), 100);
    });
    ro.observe(c);
    paintDust(c);
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = gsap.utils.selector(el);
    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        finishIntro();
        gsap.fromTo(q("[data-fade]"), { opacity: 0 }, { opacity: 1, duration: 0.6 });
        return;
      }
      // The intro: "365 days around the sun with / Samuel" over the background.
      // When it ends, the speaker and the Psalm show at once, and the header links 30 ms later (CSS).
      // A slow fade: the words take about 2.6 s to fully appear.
      const INTRO = 2.6;
      const tl = gsap.timeline({ defaults: { ease: "power1.inOut" }, onComplete: finishIntro });
      tl.fromTo(q(`.${styles.scene}`), { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: INTRO, ease: "power2.out" }, 0)
        .fromTo(q(`.${styles.eclipse}`), { opacity: 0 }, { opacity: 1, duration: 2.2 }, 0.2)
        .fromTo(q(`.${styles.eyebrow}`), { opacity: 0, filter: "blur(4px)" }, { opacity: 1, filter: "blur(0px)", duration: 2.1 }, 0.2)
        .fromTo(
          q(`.${styles.title}`),
          { opacity: 0, letterSpacing: "0.14em", filter: "blur(8px)" },
          { opacity: 1, letterSpacing: "0.08em", filter: "blur(0px)", duration: 2.3 },
          0.3
        )
        .fromTo(q(`.${styles.cue}`), { opacity: 0 }, { opacity: 1, duration: 0.6 }, INTRO);

      // Birthday touch: thin slivers of confetti drift down slowly and keep falling, on a loop.
      const confetti = gsap.timeline({ paused: true });
      for (const piece of q(`.${styles.confetti} i`) as HTMLElement[]) {
        const rot = Number(piece.dataset.r);
        confetti.fromTo(
          piece,
          { y: "-12vh", x: 0, rotate: rot, opacity: 0 },
          {
            keyframes: { opacity: [0, 0.85, 0.85, 0] },
            y: "82vh",
            x: `${Number(piece.dataset.x)}vw`,
            rotate: rot + 260,
            duration: Number(piece.dataset.d),
            ease: "none",
            repeat: -1,
            delay: Number(piece.dataset.t) * 3, // staggered so the fall feels continuous, not in waves
          },
          0
        );
      }
      let started = false;
      let onScreen = true;
      gsap.delayedCall(INTRO, () => {
        started = true;
        if (onScreen) confetti.play();
      });
      // Only animate while the opening frame is on screen.
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => {
          onScreen = self.isActive;
          if (!started) return;
          if (onScreen) confetti.play();
          else confetti.pause();
        },
      });

      // As you scroll away, the scene slowly pushes in and dims, like a camera move.
      gsap.to(q(`.${styles.scene}`), {
        scale: 1.18,
        opacity: 0.25,
        ease: "none",
        scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true },
      });
      gsap.to(q(`.${styles.titles}`), {
        yPercent: -40,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: el, start: "top top", end: "60% top", scrub: true },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className={styles.opening} aria-label="Opening">
      <div className={styles.scene} data-fade aria-hidden="true">
        <canvas ref={canvas} className={styles.dust} />
        <div className={styles.eclipse}>
          <span className={styles.corona} />
          <span className={styles.disc} />
        </div>
      </div>

      <div className={styles.titles}>
        <p className={`${styles.eyebrow} caps`} data-fade>
          365 days around the sun with
        </p>
        <h1 className={styles.title} data-fade>
          Samuel
        </h1>
      </div>

      <button
        type="button"
        className={`${styles.cue} caps`}
        data-fade
        onClick={() => scrollToTarget("#note")}
      >
        <span>Begin</span>
        <span className={styles.cueLine} aria-hidden="true" />
      </button>

      <div className={styles.confetti} aria-hidden="true">
        {CONFETTI.map((c, i) => (
          <i
            key={i}
            style={{ left: `${c.left}%`, width: c.w, height: c.h, background: c.color }}
            data-d={c.dur}
            data-t={c.delay}
            data-r={c.rot}
            data-x={c.drift}
          />
        ))}
      </div>
    </section>
  );
}
