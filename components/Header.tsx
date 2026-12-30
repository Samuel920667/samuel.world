"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Sound from "@/components/Sound";
import styles from "./Header.module.css";

// EDIT: put Samuel's real profile links here.
export const SOCIAL_LINKS = {
  linkedin: "https://www.linkedin.com/in/samuel-peters27372",
  instagram: "https://www.instagram.com/samueln4s",
};

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const onCake = usePathname() === "/cake";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ""}`}>
      <Sound />

      <div className={styles.right} data-intro-step="later">
        {/* On the Cake page the same spot takes you back home */}
        <Link className={`${styles.word} caps`} href={onCake ? "/" : "/cake"}>
          {onCake ? "Home" : "Cake"}
        </Link>

      <nav className={styles.socials} aria-label="Samuel on social media">
        <a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noopener noreferrer" aria-label="Samuel on LinkedIn">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
          </svg>
        </a>
        <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" aria-label="Samuel on Instagram">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M7.03.08C5.75.14 4.88.34 4.12.64a5.88 5.88 0 0 0-2.12 1.39A5.9 5.9 0 0 0 .62 4.16C.33 4.92.13 5.8.07 7.08.01 8.36 0 8.77 0 12.03c0 3.26.02 3.67.08 4.95.06 1.28.26 2.15.56 2.91.3.79.71 1.46 1.38 2.13a5.9 5.9 0 0 0 2.13 1.38c.76.3 1.64.5 2.91.55 1.28.06 1.69.07 4.95.06 3.26 0 3.67-.01 4.95-.07 1.28-.06 2.15-.27 2.91-.56a5.88 5.88 0 0 0 2.12-1.39 5.88 5.88 0 0 0 1.38-2.13c.3-.76.5-1.64.55-2.91.06-1.28.07-1.69.07-4.95 0-3.26-.02-3.67-.08-4.95-.06-1.28-.26-2.15-.56-2.91a5.9 5.9 0 0 0-1.39-2.12A5.88 5.88 0 0 0 19.84.62C19.08.33 18.2.13 16.92.07 15.64.01 15.23 0 11.97 0 8.71 0 8.3.02 7.03.08Zm.14 21.7c-1.17-.05-1.8-.25-2.23-.41a3.73 3.73 0 0 1-1.38-.9 3.73 3.73 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23-.06-1.26-.07-1.64-.08-4.84 0-3.2.01-3.58.07-4.85.05-1.17.25-1.8.41-2.22.22-.56.48-.96.9-1.38.41-.42.82-.68 1.38-.9.42-.17 1.06-.36 2.23-.42 1.26-.06 1.64-.07 4.84-.08 3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.22.41.56.22.96.48 1.38.9.42.41.68.81.9 1.38.17.42.36 1.05.42 2.22.06 1.27.07 1.65.08 4.85 0 3.2-.01 3.58-.07 4.84-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38a3.73 3.73 0 0 1-1.38.9c-.42.16-1.06.36-2.22.42-1.27.06-1.65.07-4.85.07-3.2 0-3.58-.01-4.84-.07Zm9.77-16.17a1.44 1.44 0 1 0 2.88 0 1.44 1.44 0 0 0-2.88 0ZM5.84 12.02a6.16 6.16 0 1 0 12.32-.02 6.16 6.16 0 0 0-12.32.02Zm2.16 0a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z" />
          </svg>
        </a>
      </nav>
      </div>
    </header>
  );
}
