// Latitude/longitude <-> 3D position on a sphere.
// Matches three.js SphereGeometry UVs with an equirectangular texture
// (u = 0 at longitude -180, u = 0.5 at longitude 0).

export type Vec3 = { x: number; y: number; z: number };
export type LatLng = { lat: number; lng: number };

const DEG = Math.PI / 180;

export function latLngToVector(lat: number, lng: number, radius = 1): Vec3 {
  const phi = (lng + 180) * DEG;
  const theta = (90 - lat) * DEG;
  return {
    x: -radius * Math.sin(theta) * Math.cos(phi),
    y: radius * Math.cos(theta),
    z: radius * Math.sin(theta) * Math.sin(phi),
  };
}

export function vectorToLatLng(v: Vec3): LatLng {
  const r = Math.hypot(v.x, v.y, v.z) || 1;
  const lat = 90 - Math.acos(Math.min(1, Math.max(-1, v.y / r))) / DEG;
  let lng = Math.atan2(v.z, -v.x) / DEG - 180;
  lng = normalizeLng(lng);
  return { lat, lng };
}

export function normalizeLng(lng: number): number {
  let l = ((lng + 180) % 360 + 360) % 360 - 180;
  if (Object.is(l, -0)) l = 0;
  return l;
}

/** Great-circle distance between two points, in degrees of arc. */
export function angularDistanceDeg(a: LatLng, b: LatLng): number {
  const p1 = a.lat * DEG;
  const p2 = b.lat * DEG;
  const dp = p2 - p1;
  const dl = (b.lng - a.lng) * DEG;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h)))) / DEG;
}

/**
 * Where to draw each avatar so none hide behind another.
 * Avatars closer than `minDeg` to an earlier one are gathered into a group, and each group
 * is laid out on a small ring around its first spot, spaced at least `minDeg` apart.
 * Saved coordinates never change; this only affects where avatars are drawn.
 */
export function spreadPins<T extends LatLng & { id: string }>(pins: T[], minDeg = 8): Map<string, LatLng> {
  const groups: { centre: LatLng; members: T[] }[] = [];
  for (const p of pins) {
    const g = groups.find((gr) => angularDistanceDeg(gr.centre, p) < minDeg);
    if (g) g.members.push(p);
    else groups.push({ centre: { lat: p.lat, lng: p.lng }, members: [p] });
  }

  const out = new Map<string, LatLng>();
  for (const { centre, members } of groups) {
    const n = members.length;
    if (n === 1) {
      out.set(members[0].id, { lat: members[0].lat, lng: members[0].lng });
      continue;
    }
    // ring radius so neighbours on the ring are minDeg apart: chord = 2R sin(pi/n)
    const r = Math.max(minDeg * 0.6, minDeg / (2 * Math.sin(Math.PI / n)));
    const cosLat = Math.max(0.2, Math.cos(centre.lat * DEG));
    members.forEach((m, k) => {
      const a = (2 * Math.PI * k) / n; // k = 0 sits due north of the spot, then clockwise
      const lat = Math.max(-85, Math.min(85, centre.lat + r * Math.cos(a)));
      const lng = normalizeLng(centre.lng + (r * Math.sin(a)) / cosLat);
      out.set(m.id, { lat, lng });
    });
  }
  return out;
}

/**
 * How directly a point on the sphere faces the viewer:
 * 1 = dead centre, 0 = on the edge, negative = far side.
 */
export function facing(normal: Vec3, toCamera: Vec3): number {
  const nl = Math.hypot(normal.x, normal.y, normal.z) || 1;
  const cl = Math.hypot(toCamera.x, toCamera.y, toCamera.z) || 1;
  return (normal.x * toCamera.x + normal.y * toCamera.y + normal.z * toCamera.z) / (nl * cl);
}

/** Opacity for an avatar given how much it faces the camera. Hidden on the far side. */
export function visibilityFromFacing(f: number): number {
  const lo = 0.08;
  const hi = 0.32;
  if (f <= lo) return 0;
  if (f >= hi) return 1;
  const t = (f - lo) / (hi - lo);
  return t * t * (3 - 2 * t);
}
