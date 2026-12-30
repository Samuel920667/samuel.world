// Intro sequence on the home page.
// While <html data-intro="pending">, anything marked [data-intro-step] is hidden (see globals.css).
// The opening fade is pure CSS and lasts 2.6 s, so this script simply waits that long, then:
//   - "now" steps (speaker button, Psalm) show at once,
//   - "later" steps (social icons, Cake) show 30 ms after.

/** Runs before the page paints (inline in <head>), so it works even before any other
 *  JavaScript has downloaded on a slow connection. Only the home page waits for the intro. */
export const INTRO_BOOT_SCRIPT = `(() => {
  if (location.pathname !== "/") return;
  var d = document.documentElement;
  d.setAttribute("data-intro", "pending");
  setTimeout(function () { d.setAttribute("data-intro", "done"); }, 2600);
})();`;

export function finishIntro() {
  document.documentElement.setAttribute("data-intro", "done");
}
