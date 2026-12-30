import { safeImageUrl } from "@/lib/url";
import styles from "./Avatar.module.css";

type Props = {
  name: string;
  imageUrl?: string | null;
  size?: number;
  glow?: boolean;
  className?: string;
};

export function initialOf(name: string): string {
  const ch = Array.from(name.trim())[0];
  return ch ? ch.toLocaleUpperCase() : "✦";
}

/** Round profile picture (or initial) inside an Instagram-style story ring. */
export default function Avatar({ name, imageUrl, size = 44, glow = true, className = "" }: Props) {
  const safe = safeImageUrl(imageUrl);
  return (
    <span
      className={`${styles.avatar} ${glow ? styles.glow : ""} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      <span className={styles.gap}>
        {safe ? (
          <img className={styles.photo} src={safe} alt="" draggable={false} loading="lazy" decoding="async" />
        ) : (
          <span className={styles.initial} aria-hidden="true">
            {initialOf(name)}
          </span>
        )}
      </span>
    </span>
  );
}
