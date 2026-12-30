"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import styles from "./Note.module.css";

/** Psalm 65:11 and Samuel's note. No animation: it is simply there. */
export default function Note() {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const text = useRef<HTMLDivElement>(null);

  // Open to the note's real height (it's long, and wraps to many lines on phones);
  // the CSS caps the collapsed excerpt.
  useLayoutEffect(() => {
    const el = text.current;
    if (!el) return;
    const fit = () => {
      el.style.maxHeight = open ? `${el.scrollHeight}px` : "";
    };
    fit();
    if (!open) return;
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);

  return (
    <section id="note" className={styles.note} aria-labelledby="note-ref">
      <p id="note-ref" className={`${styles.ref} caps`}>
        Psalm 65:11 <span className={styles.version}>(NKJV)</span>
      </p>

      <blockquote className={styles.verse}>
        {/* The opening quote hangs outside the text edge. */}
        <span className={styles.hang} aria-hidden="true">
          &ldquo;
        </span>
        <p>You crown the year with Your goodness, And Your paths drip with abundance.&rdquo;</p>
      </blockquote>

      <div className={styles.body}>
        <div ref={text} id={bodyId} className={`${styles.text} ${open ? styles.open : ""}`}>
          <p>
            Every year, I am guided by pillars that define how I see, approach and live my life:{" "}
            <strong>
              My Case Is Different, Dominion, A New Dawn, Breaking Limits, Turnaround Encounter, More Than a Conqueror,
              Covenant Highways, Redeemed to Flourish in Hard Times, Ever-Winning Wisdom, Breaking New Grounds and Far
              Above.
            </strong>
          </p>
          <p>
            These are more than words; they are convictions rooted in Christ, a declaration that my story will never
            follow the ordinary, that I am called to set the pace, exercise dominion, cross bridges, break boundaries,
            flourish even in difficult seasons and continually step into territories beyond my imagination.
          </p>
          <p>
            I believe every new day is another script written by God, and such a script cannot be dented. I am above and
            not beneath, a breath of fresh air, and always winning through the wisdom and grace of God.
          </p>
          <p>
            As I step into another year, I know the best is not behind me; with my Father in heaven, I am seated in
            heavenly places, and you are not even ready for what is ahead.
          </p>
          <p>
            Thank you for watching me take another year head-on. We shall return here to celebrate again. Happy birthday
            to me! I own the world, by faith. <em className={styles.cite}>(1 John 5:4)</em>
          </p>
          <p>
            Thank You, God. Thank you to my family (Peters), Chizu, Emeka, Victor, Nadine, Ene, Anoka, Nzube, SDP, Ayo,
            Stephanie, Zion Danjuma, PAUDC, ISACA, Orchestra, and everyone who became part of my 2026 story.
          </p>
          <p className={`${styles.sign} caps`}>Samuel</p>
        </div>
        <button
          type="button"
          className={`${styles.more} caps`}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "See less" : "See more"}
        </button>
      </div>
    </section>
  );
}
