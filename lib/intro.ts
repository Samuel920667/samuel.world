// Intro sequence on the home page.
// While <html data-intro="pending">, anything marked [data-intro-step] is hidden (see globals.css).
// The opening animation calls finishIntro() when its 2.6 s fade ends, and then:
//   - "now" steps (speaker button, Psalm) show at once,
//   - "later" steps (social icons, Cake) show 30 ms after.

/** Runs before the page paints (inline in <head>). Only the home page waits for the intro.
 *  A 4 s fallback makes sure nothing stays hidden if scripts are slow. */
export const INTRO_BOOT_SCRIPT = `(() => {
  if (location.pathname !== "/") return;
  var d = document.documentElement;
  d.setAttribute("data-intro", "pending");
  setTimeout(function () { d.setAttribute("data-intro", "done"); }, 4000);
})();`;

export function finishIntro() {
  document.documentElement.setAttribute("data-intro", "done");
}
