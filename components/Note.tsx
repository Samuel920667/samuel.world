"use client";

import { useId, useState } from "react";
import styles from "./Note.module.css";

/** Psalm 65:11 and Samuel's note. No animation: it is simply there. */
export default function Note() {
  const [open, setOpen] = useState(false);
  const bodyId = useId();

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
        <div id={bodyId} className={`${styles.text} ${open ? styles.open : ""}`}>
          <p>
            When people ask me how I feel about my birthday, the truth is, I see it as more than another year added to
            my life. I see a story God is writing, a purpose He is unfolding, and generations He intends to reach
            through me. <strong>God isn&rsquo;t just allowing me to live a story; He is using my life to define one.</strong>
          </p>
          <p>
            I am grateful for the years, but even more grateful for the grace, the assignment, and the goodness that
            continues to crown them.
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
