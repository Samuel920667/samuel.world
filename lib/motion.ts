export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Run `animate` normally, or `still` (final state, no motion) when the visitor asked for reduced motion. */
export function withMotion<T>(animate: () => T, still: () => T): T {
  return prefersReducedMotion() ? still() : animate();
}
