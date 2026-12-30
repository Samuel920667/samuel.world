// Hand-turning the globe: maths kept separate from the 3D code so it can be tested.

/** The globe's normal tilt toward the viewer (radians). */
export const TILT_BASE = 0.32;
/** How far visitors may tilt: enough to see each pole, never upside down. */
export const TILT_MIN = -1.15;
export const TILT_MAX = 1.35;
/** Fastest spin a flick can give (radians per second). */
export const MAX_FLICK = 6;
/** After this long without touching it, a hand-tilted globe drifts back to its usual tilt. */
export const TILT_RETURN_AFTER_MS = 2500;

/** Turn a pointer movement into spin (sideways) and tilt (up and down), in radians. */
export function dragToRotation(dx: number, dy: number, width: number, height: number) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return { spin: (dx / w) * Math.PI, tilt: (dy / h) * Math.PI * 0.75 };
}

/** Keep the tilt offset inside the allowed range. */
export function clampTilt(offset: number): number {
  return Math.min(TILT_MAX, Math.max(TILT_MIN, TILT_BASE + offset)) - TILT_BASE;
}

/** Spin speed from the last bit of a drag, capped so a wild flick stays pleasant. */
export function flickVelocity(spin: number, dtSeconds: number): number {
  if (dtSeconds <= 0) return 0;
  return Math.max(-MAX_FLICK, Math.min(MAX_FLICK, spin / dtSeconds));
}

/** Ease a hand-set tilt back toward the usual tilt once the visitor has let go for a while. */
export function easeTiltBack(offset: number, dtSeconds: number, idleMs: number): number {
  if (idleMs < TILT_RETURN_AFTER_MS) return offset;
  const next = offset * (1 - Math.min(1, dtSeconds * 0.9));
  return Math.abs(next) < 1e-4 ? 0 : next;
}
