"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Footer.module.css";

/* ------------------------------------------------------------------
   A line-drawn birthday scene: piles of gift boxes, balloons, a party
   hat on the tallest stack, curly ribbons, sparkles and confetti.
   Strokes only, in the site's off-white and sepia, so every line can
   draw itself in. viewBox 800 x 260, ground at y = 250.
------------------------------------------------------------------- */

const GROUND = 250;

type Gift = { x: number; w: number; h: number; base: number; ribbon: "cross" | "single" | "dots"; bow?: boolean; tone?: "sepia" };

const GIFTS: Gift[] = [
  // centre stack (the party hat sits on top)
  { x: 330, w: 140, h: 90, base: GROUND, ribbon: "cross", bow: false },
  { x: 350, w: 100, h: 62, base: 160, ribbon: "single", bow: false, tone: "sepia" },
  { x: 373, w: 54, h: 40, base: 98, ribbon: "cross", bow: false },
  // left of centre
  { x: 214, w: 104, h: 72, base: GROUND, ribbon: "dots" },
  { x: 232, w: 66, h: 46, base: 178, ribbon: "single", bow: false, tone: "sepia" },
  { x: 245, w: 40, h: 30, base: 132, ribbon: "cross", bow: true },
  // right of centre
  { x: 482, w: 112, h: 64, base: GROUND, ribbon: "cross" },
  { x: 504, w: 72, h: 50, base: 186, ribbon: "dots", bow: false },
  { x: 520, w: 40, h: 30, base: 136, ribbon: "single", bow: true, tone: "sepia" },
  { x: 606, w: 60, h: 44, base: GROUND, ribbon: "single", bow: false, tone: "sepia" },
  { x: 616, w: 40, h: 30, base: 206, ribbon: "cross", bow: true },
  // far left
  { x: 118, w: 82, h: 56, base: GROUND, ribbon: "cross", bow: false },
  { x: 130, w: 58, h: 40, base: 194, ribbon: "dots", bow: false, tone: "sepia" },
  { x: 142, w: 34, h: 26, base: 154, ribbon: "single", bow: true },
  { x: 40, w: 56, h: 40, base: GROUND, ribbon: "single", bow: false, tone: "sepia" },
  { x: 50, w: 36, h: 28, base: 210, ribbon: "dots", bow: true },
  { x: 99, w: 17, h: 16, base: GROUND, ribbon: "single", bow: true, tone: "sepia" },
  { x: 4, w: 30, h: 24, base: GROUND, ribbon: "single", bow: true },
  // far right
  { x: 680, w: 86, h: 60, base: GROUND, ribbon: "dots" },
  { x: 694, w: 52, h: 36, base: 190, ribbon: "single", bow: false, tone: "sepia" },
  { x: 702, w: 36, h: 26, base: 154, ribbon: "cross", bow: true },
  { x: 770, w: 28, h: 22, base: GROUND, ribbon: "single", bow: true, tone: "sepia" },
];

// strings end on the top of a gift
const BALLOONS = [
  { cx: 196, cy: 58, rx: 19, ry: 24, to: [262, 102], tone: "sepia" },
  { cx: 288, cy: 30, rx: 17, ry: 21, to: [272, 102] },
  { cx: 556, cy: 40, rx: 19, ry: 24, to: [540, 106] },
  { cx: 640, cy: 96, rx: 16, ry: 20, to: [636, 176], tone: "sepia" },
  { cx: 744, cy: 50, rx: 17, ry: 22, to: [720, 128] },
  { cx: 86, cy: 108, rx: 15, ry: 19, to: [68, 182] },
] as const;

const SPARKLES = [
  [128, 34, 6], [330, 22, 5], [470, 30, 7], [690, 100, 5], [24, 150, 5],
  [604, 150, 4], [178, 112, 4], [786, 200, 4], [445, 14, 4], [16, 60, 4],
] as const;

const CONFETTI = [
  [60, 22, 20], [110, 150, -30], [300, 60, 45], [318, 110, -20], [492, 96, 60],
  [586, 112, -40], [660, 26, 30], [770, 120, -60], [226, 96, 10], [420, 40, -50],
] as const;

function ellipsePath(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
}

const delayStyle = (s: number) => ({ ["--d" as string]: `${s.toFixed(2)}s` });

function GiftShape({ g, delay }: { g: Gift; delay: number }) {
  const top = g.base - g.h;
  const lid = Math.max(6, Math.round(g.h * 0.2));
  const cx = g.x + g.w / 2;
  const loop = Math.max(6, g.w * 0.17);
  const lines = [
    `M${g.x - 3} ${top}h${g.w + 6}v${lid}h${-(g.w + 6)}Z`, // lid
    `M${g.x} ${top + lid}V${g.base}H${g.x + g.w}V${top + lid}`, // box
    `M${cx} ${top}V${g.base}`, // ribbon
  ];
  if (g.ribbon === "cross") lines.push(`M${g.x} ${top + lid + (g.h - lid) / 2}H${g.x + g.w}`);

  const dots: [number, number][] = [];
  if (g.ribbon === "dots") {
    for (const fy of [0.32, 0.72])
      for (const fx of [0.2, 0.8]) dots.push([g.x + g.w * fx, top + lid + (g.h - lid) * fy]);
  }
  const bow = [
    `M${cx} ${top}C${cx - loop * 0.6} ${top - loop * 1.1} ${cx - loop * 1.5} ${top - loop * 0.9} ${cx - loop * 1.1} ${top - loop * 0.2}C${cx - loop * 0.8} ${top + 1} ${cx} ${top} ${cx} ${top}Z`,
    `M${cx} ${top}C${cx + loop * 0.6} ${top - loop * 1.1} ${cx + loop * 1.5} ${top - loop * 0.9} ${cx + loop * 1.1} ${top - loop * 0.2}C${cx + loop * 0.8} ${top + 1} ${cx} ${top} ${cx} ${top}Z`,
  ];
  return (
    <g className={g.tone === "sepia" ? styles.sepia : undefined}>
      {lines.map((d, i) => (
        <path key={i} d={d} pathLength={1} style={delayStyle(delay + i * 0.1)} />
      ))}
      {dots.map(([x, y], i) => (
        <circle key={`d${i}`} className={styles.dot} cx={x} cy={y} r={1.8} style={delayStyle(delay + 0.6)} />
      ))}
      {g.bow !== false &&
        bow.map((d, i) => (
          <path key={`b${i}`} className={styles.accent} d={d} pathLength={1} style={delayStyle(delay + 0.5 + i * 0.1)} />
        ))}
    </g>
  );
}

// ground row first, then each layer above it
const ORDER = GIFTS.map((_, i) => i).sort((a, b) => GIFTS[b].base - GIFTS[a].base || GIFTS[a].x - GIFTS[b].x);

export default function Footer() {
  const root = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);

  // The scene draws itself once the footer scrolls into view.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <footer ref={root} className={`${styles.footer} ${seen ? styles.seen : ""}`}>
      <p className={styles.line}>And yes, I own the world.</p>

      <div className={styles.scene} aria-hidden="true">
        <svg viewBox="0 0 800 260" preserveAspectRatio="xMidYMax slice" focusable="false">
          {/* balloons first, so the gifts sit in front of their strings */}
          {BALLOONS.map((b, i) => (
            <g key={`bl${i}`} className={`${styles.balloon} ${"tone" in b ? styles.sepia : ""}`} style={{ ["--i" as string]: i }}>
              <path
                className={styles.string}
                d={`M${b.cx} ${b.cy + b.ry + 3}C${b.cx - 10} ${(b.cy + b.to[1]) / 2} ${b.to[0] + 12} ${(b.cy + b.to[1]) / 2 + 16} ${b.to[0]} ${b.to[1]}`}
                pathLength={1}
                style={delayStyle(1.9 + i * 0.12)}
              />
              <path d={ellipsePath(b.cx, b.cy, b.rx, b.ry)} pathLength={1} style={delayStyle(1.7 + i * 0.12)} />
              <path d={`M${b.cx - 3} ${b.cy + b.ry + 3}L${b.cx} ${b.cy + b.ry - 1}L${b.cx + 3} ${b.cy + b.ry + 3}Z`} pathLength={1} style={delayStyle(2 + i * 0.12)} />
              <path
                className={styles.shine}
                d={`M${b.cx - b.rx * 0.55} ${b.cy - b.ry * 0.25}C${b.cx - b.rx * 0.5} ${b.cy - b.ry * 0.6} ${b.cx - b.rx * 0.2} ${b.cy - b.ry * 0.75} ${b.cx} ${b.cy - b.ry * 0.78}`}
                pathLength={1}
                style={delayStyle(2.2 + i * 0.12)}
              />
            </g>
          ))}

          {ORDER.map((gi, k) => (
            <GiftShape key={gi} g={GIFTS[gi]} delay={0.2 + k * 0.07} />
          ))}

          {/* party hat on the tallest stack */}
          <g className={styles.sepia}>
            <path d="M386 58L400 20L414 58Z" pathLength={1} style={delayStyle(2.2)} />
            <path className={styles.textTone} d="M390 47L410 41M393 37L406 33" pathLength={1} style={delayStyle(2.4)} />
            <path d={ellipsePath(400, 16.5, 3.5, 3.5)} pathLength={1} style={delayStyle(2.5)} />
          </g>

          {/* curly ribbons on the ground */}
          {[
            "M154 250c6-10 14-10 12-2s-10 4-6-4 14-8 14 2",
            "M302 250c5-8 12-8 10-1s-8 3-5-3 12-7 12 1",
            "M600 250c-6-10-14-10-12-2s10 4 6-4-14-8-14 2",
            "M672 250c5-8 12-8 10-1s-8 3-5-3",
          ].map((d, i) => (
            <path key={`c${i}`} className={styles.accent} d={d} pathLength={1} style={delayStyle(2.3 + i * 0.1)} />
          ))}

          <path className={styles.ground} d="M0 250.5H800" pathLength={1} style={delayStyle(0)} />

          {SPARKLES.map(([x, y, s], i) => (
            <path
              key={`s${i}`}
              className={styles.sparkle}
              d={`M${x} ${y - s}V${y + s}M${x - s} ${y}H${x + s}`}
              pathLength={1}
              style={{ ...delayStyle(2.5 + i * 0.07), ["--i" as string]: i }}
            />
          ))}
          {CONFETTI.map(([x, y, r], i) => (
            <path
              key={`f${i}`}
              className={i % 2 ? styles.accent : undefined}
              d={`M${x - 3} ${y}h6`}
              transform={`rotate(${r} ${x} ${y})`}
              pathLength={1}
              style={delayStyle(2.7 + i * 0.05)}
            />
          ))}
        </svg>
      </div>
    </footer>
  );
}
