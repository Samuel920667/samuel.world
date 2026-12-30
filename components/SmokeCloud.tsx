"use client";

import { useEffect } from "react";
import styles from "./SmokeCloud.module.css";

const LIFETIME_MS = 4600; // appear, linger, then drift off like smoke

/** A little cloud that puffs in over the globe after a message is sent, then dissolves. */
export default function SmokeCloud({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, LIFETIME_MS);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <div className={styles.cloud}>
        {/* soft puffs that make up the cloud */}
        <span className={styles.puff} style={{ ["--x" as string]: "-38%", ["--y" as string]: "8%", ["--s" as string]: 0.9 }} />
        <span className={styles.puff} style={{ ["--x" as string]: "-14%", ["--y" as string]: "-14%", ["--s" as string]: 1.15 }} />
        <span className={styles.puff} style={{ ["--x" as string]: "16%", ["--y" as string]: "-10%", ["--s" as string]: 1.05 }} />
        <span className={styles.puff} style={{ ["--x" as string]: "38%", ["--y" as string]: "10%", ["--s" as string]: 0.85 }} />
        <span className={styles.puff} style={{ ["--x" as string]: "0%", ["--y" as string]: "16%", ["--s" as string]: 1.2 }} />
        <p className={styles.text}>
          Spot yourself on Sammy&rsquo;s globe&hellip;
          <span className={styles.giggle}>*giggles*</span>
        </p>
      </div>
      {/* wisps left behind as it blows away */}
      <span className={styles.wisp} style={{ ["--d" as string]: "0s", ["--x" as string]: "-30%" }} />
      <span className={styles.wisp} style={{ ["--d" as string]: "0.15s", ["--x" as string]: "8%" }} />
      <span className={styles.wisp} style={{ ["--d" as string]: "0.3s", ["--x" as string]: "34%" }} />
    </div>
  );
}
