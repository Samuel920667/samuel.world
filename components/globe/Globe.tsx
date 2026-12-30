"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import Avatar from "@/components/Avatar";
import { latLngToVector, vectorToLatLng, facing, visibilityFromFacing, spreadPins, type LatLng } from "@/lib/geo";
import { fadedByOverlap, type ScreenPoint } from "@/lib/overlap";
import { TILT_BASE, clampTilt, dragToRotation, easeTiltBack, flickVelocity } from "@/lib/drag";
import { atmosphereFragment, atmosphereVertex, earthFragment, earthVertex } from "./shaders";
import styles from "./Globe.module.css";

export type Pin = { id: string; name: string; imageUrl: string | null; lat: number; lng: number; isNew?: boolean };

type Props = {
  pins: Pin[];
  paused: boolean;
  reduceMotion: boolean;
  onPick: (at: LatLng) => void;
  onOpen: (id: string, anchor: HTMLElement) => void;
  onReady?: () => void;
};

const SUN = new THREE.Vector3(-0.85, 0.45, 0.75).normalize();
const START_LNG = 8; // West Africa faces the viewer first
const MAX_PINS = 160;

// Earth texture size by connection and screen (WebP, made by scripts/make-textures.mjs):
//   1k  ~60 KB  slow connections (2G/3G or Data Saver)
//   2k ~230 KB  phones
//   4k ~850 KB  desktops on a good connection
type Conn = { saveData?: boolean; effectiveType?: string };
function textureSize(): "1k" | "2k" | "4k" {
  if (typeof window === "undefined") return "2k";
  const conn = (navigator as Navigator & { connection?: Conn }).connection;
  if (conn?.saveData || /(^|-)2g|3g/.test(conn?.effectiveType ?? "")) return "1k";
  return Math.min(window.screen.width, window.screen.height) < 768 ? "2k" : "4k";
}
const isSmallScreen = () => typeof window !== "undefined" && Math.min(window.screen.width, window.screen.height) < 768;

export default function Globe({ pins, paused, reduceMotion, onPick, onOpen, onReady }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const pinEls = useRef(new Map<string, HTMLButtonElement>());
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState(false);
  const [dragging, setDragging] = useState(false);
  const onDragChange = useCallback((d: boolean) => setDragging(d), []);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "200px" });
    io.observe(el);
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const shown = pins.slice(0, MAX_PINS);

  return (
    <div ref={wrap} className={`${styles.globe} ${ready ? styles.ready : ""} ${hover ? styles.hover : ""} ${dragging ? styles.dragging : ""}`}>
      <Canvas
        className={styles.canvas}
        frameloop={inView && tabVisible ? "always" : "never"}
        dpr={[1, 1.75]}
        flat
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        camera={{ fov: 30, position: [0, 0, 4.6], near: 0.1, far: 20 }}
        style={{ touchAction: "pan-y" }}
      >
        <Suspense fallback={null}>
          <Earth
            pins={shown}
            pinEls={pinEls}
            paused={paused}
            reduceMotion={reduceMotion}
            onPick={onPick}
            onHover={setHover}
            onDragChange={onDragChange}
            onLoaded={() => {
              setReady(true);
              onReady?.();
            }}
          />
        </Suspense>
      </Canvas>

      <div className={styles.pins}>
        {shown.map((p) => (
          <button
            key={p.id}
            type="button"
            className={styles.pin}
            ref={(el) => {
              if (el) pinEls.current.set(p.id, el);
              else pinEls.current.delete(p.id);
            }}
            aria-label={p.id === "__pending" ? "Your message will go here" : `Read ${p.name}'s message`}
            disabled={p.id === "__pending"}
            onClick={(e) => onOpen(p.id, e.currentTarget)}
          >
            <span className={`${styles.pinInner} ${p.isNew ? styles.arrive : ""}`}>
              <Avatar name={p.name || "+"} imageUrl={p.imageUrl} size={40} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

type EarthProps = {
  pins: Pin[];
  pinEls: React.RefObject<Map<string, HTMLButtonElement>>;
  paused: boolean;
  reduceMotion: boolean;
  onPick: (at: LatLng) => void;
  onHover: (over: boolean) => void;
  onDragChange: (dragging: boolean) => void;
  onLoaded: () => void;
};

function Earth({ pins, pinEls, paused, reduceMotion, onPick, onHover, onDragChange, onLoaded }: EarthProps) {
  const [small] = useState(isSmallScreen);
  const [texSize] = useState(textureSize);
  const [day, night] = useLoader(THREE.TextureLoader, [`/textures/earth-day-${texSize}.webp`, `/textures/earth-night-${texSize}.webp`]);
  const { gl, camera, size } = useThree();
  const spin = useRef<THREE.Mesh>(null);
  const tiltGroup = useRef<THREE.Group>(null);
  const velocity = useRef(0);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // ---- Turning the globe by hand (sideways spins it, up and down tilts it) ----
  // It keeps spinning by itself; a drag simply takes over while the visitor holds it,
  // a flick carries on briefly, and then the usual slow spin (and tilt) returns on its own.
  const tilt = useRef(0); // offset from the usual tilt
  const lastTouch = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; t: number; moved: number; lastSpin: number; lastDt: number } | null>(
    null
  );
  useEffect(() => {
    const el = gl.domElement;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, lastSpin: 0, lastDt: 0 };
      try {
        el.setPointerCapture(e.pointerId); // keep turning even if the pointer leaves the globe
      } catch {
        /* not capturable: fine */
      }
    };
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      const mesh = spin.current;
      if (!d || d.id !== e.pointerId || !mesh) return;
      const now = performance.now();
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      const { spin: s, tilt: tl } = dragToRotation(dx, dy, el.clientWidth, el.clientHeight);
      mesh.rotation.y += s;
      tilt.current = clampTilt(tilt.current + tl);
      const wasMoved = d.moved > 4;
      d.moved += Math.abs(dx) + Math.abs(dy);
      if (!wasMoved && d.moved > 4) onDragChange(true);
      d.lastSpin = s;
      d.lastDt = (now - d.t) / 1000;
      d.x = e.clientX;
      d.y = e.clientY;
      d.t = now;
      lastTouch.current = now;
    };
    const onEnd = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      // a flick keeps it spinning for a moment (not when the browser took over to scroll)
      if (e.type === "pointerup" && d.moved > 4 && performance.now() - d.t < 80) {
        velocity.current = flickVelocity(d.lastSpin, Math.max(d.lastDt, 1 / 120));
      }
      if (d.moved > 4) onDragChange(false);
      drag.current = null;
      lastTouch.current = performance.now();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onEnd);
    el.addEventListener("pointercancel", onEnd);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onEnd);
      el.removeEventListener("pointercancel", onEnd);
    };
  }, [gl, onDragChange]);

  useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    for (const t of [day, night]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      t.needsUpdate = true;
    }
  }, [day, night, gl]);

  useEffect(() => {
    onLoaded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const earthMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertex,
        fragmentShader: earthFragment,
        uniforms: {
          dayMap: { value: day },
          nightMap: { value: night },
          sunDir: { value: SUN },
        },
      }),
    [day, night]
  );
  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        uniforms: { sunDir: { value: SUN } },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  // Pin positions on the unit sphere (local space), recomputed only when pins change.
  // Avatars on (nearly) the same spot are fanned out into a small ring so every one stays tappable.
  const local = useMemo(() => {
    const spot = spreadPins(pins);
    return pins.map((p) => {
      const at = spot.get(p.id) ?? p;
      const v = latLngToVector(at.lat, at.lng, 1.0);
      return { id: p.id, v: new THREE.Vector3(v.x, v.y, v.z) };
    });
  }, [pins]);

  const tmp = useMemo(() => ({ w: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3() }), []);
  const lastState = useRef(new Map<string, boolean>());

  useFrame((_, delta) => {
    const mesh = spin.current;
    const group = tiltGroup.current;
    if (!mesh || !group) return;
    if (!drag.current) {
      // its own spin (unchanged); after a flick, the extra speed eases back into it
      const target = pausedRef.current ? 0 : reduceMotion ? 0.02 : 0.07; // radians / second
      velocity.current += (target - velocity.current) * Math.min(1, delta * 2.5);
      mesh.rotation.y += velocity.current * Math.min(delta, 0.05);
      tilt.current = easeTiltBack(tilt.current, Math.min(delta, 0.05), performance.now() - lastTouch.current);
    }
    group.rotation.x = TILT_BASE + tilt.current;
    group.updateMatrixWorld();

    // Place the HTML avatars over the sphere.
    const els = pinEls.current;
    if (!els || !local.length) return;
    const pts: (ScreenPoint & { vis: number })[] = [];
    for (const { id, v } of local) {
      tmp.w.copy(v).applyMatrix4(mesh.matrixWorld);
      tmp.c.copy(camera.position).sub(tmp.w);
      const f = facing(tmp.w, tmp.c);
      tmp.p.copy(tmp.w).project(camera);
      pts.push({
        id,
        x: (tmp.p.x * 0.5 + 0.5) * size.width,
        y: (-tmp.p.y * 0.5 + 0.5) * size.height,
        facing: f,
        vis: visibilityFromFacing(f),
      });
    }
    const pinScale = size.width < 480 ? 0.82 : 1; // slightly smaller avatars on phones
    const faded = fadedByOverlap(pts.filter((p) => p.vis > 0.5), 34 * pinScale);

    for (const p of pts) {
      const el = els.get(p.id);
      if (!el) continue;
      const isFaded = faded.has(p.id);
      const opacity = p.vis * (isFaded ? 0.28 : 1);
      const scale = (0.62 + 0.38 * Math.max(0, p.facing)) * pinScale;
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${(isFaded ? scale * 0.8 : scale).toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(Math.round(p.facing * 100) + (isFaded ? 0 : 200));
      const interactive = p.vis > 0.5 && !isFaded;
      if (lastState.current.get(p.id) !== interactive) {
        lastState.current.set(p.id, interactive);
        el.style.pointerEvents = interactive ? "auto" : "none";
        el.tabIndex = interactive ? 0 : -1;
        el.setAttribute("aria-hidden", interactive ? "false" : "true");
      }
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return; // it was a drag/scroll, not a tap
    e.stopPropagation();
    const mesh = spin.current;
    if (!mesh) return;
    const p = mesh.worldToLocal(e.point.clone());
    onPick(vectorToLatLng(p));
  };

  return (
    <group ref={tiltGroup} rotation={[TILT_BASE, 0, -0.18]}>
      <mesh
        ref={spin}
        rotation={[0, -Math.PI / 2 - THREE.MathUtils.degToRad(START_LNG), 0]}
        material={earthMat}
        onClick={handleClick}
        onPointerOver={() => onHover(true)}
        onPointerOut={() => onHover(false)}
      >
        <sphereGeometry args={small ? [1, 96, 96] : [1, 128, 128]} />
      </mesh>
      <mesh material={atmoMat} scale={1.09} raycast={() => null}>
        <sphereGeometry args={[1, 64, 64]} />
      </mesh>
    </group>
  );
}
