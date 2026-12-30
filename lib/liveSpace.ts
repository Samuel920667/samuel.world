// The live opening scene: a black hole with a swirling, glowing ring of dust, light bent over
// the top, drifting haze, twinkling stars and the odd shooting star. Drawn every frame on the
// graphics chip by one small shader (no libraries, a few KB), in the site's warm palette.

export type SpaceGeometry = { cx: number; cy: number; r: number }; // CSS px, relative to the canvas

type Options = {
  /** Where the black hole sits (re-read on resize). */
  measure: () => SpaceGeometry;
  /** Draw one still frame instead of animating. */
  still?: boolean;
  /** Called after the first frame is on screen. */
  onReady?: () => void;
};

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const fragment = (octaves: number) => `
precision mediump float;
#define OCTAVES ${octaves}
uniform vec2 uRes;      // canvas size in pixels
uniform float uTime;    // seconds
uniform vec2 uCenter;   // black hole centre, canvas pixels (origin bottom-left)
uniform float uRadius;  // shadow radius, canvas pixels

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return v;
}

const vec3 SPACE = vec3(0.043, 0.039, 0.031); // #0b0a08
const vec3 SEPIA = vec3(0.42, 0.353, 0.282);  // #6b5a48
const vec3 DUST  = vec3(0.84, 0.72, 0.56);
const vec3 GLOW  = vec3(0.96, 0.89, 0.78);

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 au = vec2(uv.x * aspect, uv.y);
  vec2 p = (frag - uCenter) / uRadius;      // 1.0 = edge of the black hole's shadow
  float t = uTime;

  // drifting dusty haze, heavier toward the top, like the reference sky
  float haze = fbm(au * vec2(1.6, 2.4) + vec2(t * 0.008, -t * 0.005));
  float wisps = fbm(au * vec2(4.0, 5.0) - vec2(t * 0.014, t * 0.003));
  vec3 col = SPACE + SEPIA * (0.13 + 0.48 * haze * haze) * (0.25 + 0.95 * uv.y) + DUST * 0.1 * wisps * wisps * uv.y;

  // twinkling stars
  vec2 sg = au * 150.0;
  vec2 id = floor(sg);
  float h = hash(id);
  if (h > 0.975) {
    vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
    float d = length(fract(sg) - 0.5 - off * 0.5);
    float tw = 0.55 + 0.45 * sin(t * (0.6 + h * 2.4) + h * 60.0);
    col += mix(GLOW, DUST, step(0.993, h)) * smoothstep(0.3, 0.0, d) * tw * 1.4;
  }

  // the accretion disk: a flat ring seen slightly from above, inner orbits faster
  vec2 q = vec2(p.x, p.y / 0.3);
  float r = length(q);
  float ang = atan(q.y, q.x);
  float spin = t * 0.32 / (r * sqrt(r) + 0.15);
  vec2 dir = vec2(cos(ang + spin), sin(ang + spin));
  float swirl = fbm(dir * (2.2 + 0.4 * r) + vec2(r * 1.8, 0.0));
  float band = smoothstep(1.2, 1.65, r) * (1.0 - smoothstep(2.1, 3.7, r));
  float doppler = 1.0 - 0.42 * q.x / max(r, 0.001);           // the side coming toward us is brighter
  float disk = band * (0.35 + 2.4 * swirl * swirl) * (2.3 / max(r, 0.5)) * doppler;
  vec3 diskCol = mix(SEPIA * 1.2, GLOW, clamp(disk * 0.45, 0.0, 1.0)) * disk * 0.62;

  // light from the far side of the disk, bent up and over the shadow
  float lr = length(p);
  float la = atan(p.y, p.x);
  vec2 ldir = vec2(cos(la + t * 0.1), sin(la + t * 0.1));
  float lsw = fbm(ldir * 3.0 + vec2(lr * 2.0, 0.0));
  float lens = smoothstep(1.0, 1.06, lr) * (1.0 - smoothstep(1.15, 2.1, lr)) * (0.4 + 1.5 * lsw);
  lens *= 0.45 + 0.75 * smoothstep(-0.35, 1.0, p.y / max(lr, 0.001));  // strongest over the top
  float photon = exp(-pow((lr - 1.02) / 0.014, 2.0));                  // thin bright ring at the edge

  float behind = smoothstep(-0.04, 0.04, p.y);   // upper half of the disk passes behind the hole
  col += lens * DUST * 0.55 + photon * GLOW * 0.45;
  col += diskCol * behind;
  col += DUST * 0.08 * exp(-max(lr - 1.0, 0.0) * 1.5);               // soft glow around it

  col *= smoothstep(0.965, 1.02, lr);             // the shadow itself
  col += diskCol * (1.0 - behind);                // lower half passes in front of it

  // an occasional shooting star across the upper sky
  float cyc = t / 9.0;
  float k = fract(cyc);
  if (k < 0.1) {
    float n = floor(cyc);
    float s = k / 0.1;
    vec2 sdir = normalize(vec2(1.0, -0.38));
    vec2 head = vec2((0.08 + 0.55 * hash(vec2(n, 1.0))) * aspect, 0.94 - 0.2 * hash(vec2(n, 2.0))) + sdir * s * 0.55;
    vec2 rel = au - head;
    float along = -dot(rel, sdir);
    float across = length(rel + sdir * along);
    float tail = step(0.0, along) * (1.0 - smoothstep(0.0, 0.14, along));
    col += GLOW * tail * smoothstep(0.003, 0.0, across) * sin(s * 3.14159) * 0.9;
  }

  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("[samuels-world] space shader:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

/** Start the live scene on `canvas`. Returns a stop function, or null if WebGL isn't available. */
export function startLiveSpace(canvas: HTMLCanvasElement, { measure, still = false, onReady }: Options): (() => void) | null {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  // Lighter on phones and modest machines: lower resolution, fewer noise layers, 30 fps.
  const smallScreen = Math.min(screen.width, screen.height) < 768;
  const modest = smallScreen || (navigator.hardwareConcurrency ?? 8) <= 4;
  const scale = smallScreen ? 0.55 : 0.75; // soft space haze looks the same at lower resolution
  const frameGap = modest ? 1000 / 30 : 0;

  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment(modest ? 3 : 4));
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  // one triangle that covers the whole screen
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "uRes");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uCenter = gl.getUniformLocation(prog, "uCenter");
  const uRadius = gl.getUniformLocation(prog, "uRadius");

  let cssH = 1;
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    cssH = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(cssH * scale);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.uniform2f(uRes, canvas.width, canvas.height);
    const g = measure();
    gl!.uniform2f(uCenter, g.cx * scale, (cssH - g.cy) * scale);
    gl!.uniform1f(uRadius, Math.max(1, g.r * scale));
  }

  const t0 = performance.now() - 30_000; // start mid-swirl rather than from a uniform first frame
  let raf = 0;
  let last = 0;
  let visible = true;
  let first = true;
  let stopped = false;

  function draw(now: number) {
    gl!.uniform1f(uTime, (now - t0) / 1000);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (first) {
      first = false;
      onReady?.();
    }
  }
  function loop(now: number) {
    raf = 0;
    if (stopped || !visible || document.hidden) return;
    if (now - last >= frameGap) {
      last = now;
      draw(now);
    }
    raf = requestAnimationFrame(loop);
  }
  function wake() {
    if (!still && !raf && !stopped) raf = requestAnimationFrame(loop);
  }

  resize();
  if (still) draw(performance.now());
  else wake();

  const ro = new ResizeObserver(() => {
    resize();
    if (still) draw(performance.now());
  });
  ro.observe(canvas);
  // pause while scrolled away or while the tab is hidden
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    wake();
  });
  io.observe(canvas);
  const onVis = () => wake();
  document.addEventListener("visibilitychange", onVis);
  const onLost = (e: Event) => {
    e.preventDefault();
    stop();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    canvas.removeEventListener("webglcontextlost", onLost);
  }
  return stop;
}
