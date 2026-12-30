// Spam limits, tuned for a birthday: many guests often share one IP (party Wi-Fi, and
// mobile networks that put lots of phones behind one address). So the per-IP limits are
// generous, and the tighter limits are per browser (the anonymous visitor ID).
// Counts live in server memory; see lib/rateLimit.ts.

const MINUTE = 60_000;

export const RATE_LIMITS = {
  /** Messages from one IP address (a whole party on one Wi-Fi). */
  messagesPerIp: { max: 40, windowMs: 10 * MINUTE },
  /** Messages from one browser. */
  messagesPerVisitor: { max: 4, windowMs: 10 * MINUTE },
  /** Reaction taps from one IP address. */
  reactionsPerIp: { max: 240, windowMs: MINUTE },
  /** Reaction taps from one browser. */
  reactionsPerVisitor: { max: 60, windowMs: MINUTE },
  /** Times one IP can add the same emoji to the same message in a day (stops count inflation
   *  with made-up visitor IDs, while still letting a room full of friends all react). */
  sameEmojiPerIpPerMessage: { max: 30, windowMs: 24 * 60 * MINUTE },
} as const;
