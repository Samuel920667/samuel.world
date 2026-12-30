import { describe, expect, it, vi } from "vitest";
import { latLngToVector, vectorToLatLng, normalizeLng, facing, visibilityFromFacing, spreadPins, angularDistanceDeg } from "@/lib/geo";
import { toggleReaction, isReaction, totalReactions } from "@/lib/reactions";
import { fadedByOverlap, stepIndex } from "@/lib/overlap";
import {
  MAX_FLICK,
  TILT_BASE,
  TILT_MAX,
  TILT_MIN,
  TILT_RETURN_AFTER_MS,
  clampTilt,
  dragToRotation,
  easeTiltBack,
  flickVelocity,
} from "@/lib/drag";
import { relativeTime } from "@/lib/time";
import { compressToLimit } from "@/lib/image";
import { withMotion } from "@/lib/motion";
import { messageSchema, sniffImageType } from "@/lib/validation";
import { rateLimit, resetRateLimits } from "@/lib/rateLimit";

describe("geo", () => {
  it("round-trips lat/lng through a 3D vector", () => {
    for (const [lat, lng] of [[0, 0], [6.5, 3.4], [-33.9, 18.4], [51.5, -0.1], [35.7, 139.7], [-45, -170]]) {
      const back = vectorToLatLng(latLngToVector(lat, lng));
      expect(back.lat).toBeCloseTo(lat, 6);
      expect(back.lng).toBeCloseTo(lng, 6);
    }
  });

  it("handles the poles", () => {
    expect(latLngToVector(90, 0).y).toBeCloseTo(1);
    expect(latLngToVector(-90, 0).y).toBeCloseTo(-1);
    expect(vectorToLatLng({ x: 0, y: 1, z: 0 }).lat).toBeCloseTo(90);
    expect(vectorToLatLng({ x: 0, y: -2, z: 0 }).lat).toBeCloseTo(-90);
  });

  it("handles the dateline", () => {
    const a = vectorToLatLng(latLngToVector(0, 179.9));
    const b = vectorToLatLng(latLngToVector(0, -179.9));
    expect(a.lng).toBeCloseTo(179.9, 5);
    expect(b.lng).toBeCloseTo(-179.9, 5);
    expect(normalizeLng(190)).toBeCloseTo(-170);
    expect(normalizeLng(-190)).toBeCloseTo(170);
    expect(normalizeLng(360)).toBe(0);
  });

  it("matches three.js SphereGeometry: longitude 0 sits on +x, longitude -90 faces +z", () => {
    const p0 = latLngToVector(0, 0);
    expect(p0.x).toBeCloseTo(1);
    const pm90 = latLngToVector(0, -90);
    expect(pm90.z).toBeCloseTo(1);
  });

  it("hides points on the far side and fades near the edge", () => {
    expect(facing({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 5 })).toBeCloseTo(1);
    expect(facing({ x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 5 })).toBeCloseTo(-1);
    expect(visibilityFromFacing(-0.5)).toBe(0);
    expect(visibilityFromFacing(0.05)).toBe(0);
    expect(visibilityFromFacing(0.2)).toBeGreaterThan(0);
    expect(visibilityFromFacing(0.2)).toBeLessThan(1);
    expect(visibilityFromFacing(0.9)).toBe(1);
  });
});

describe("turning the globe by hand", () => {
  it("a full-width sideways drag spins half a turn; dragging down tilts it toward you", () => {
    const r = dragToRotation(400, 0, 400, 400);
    expect(r.spin).toBeCloseTo(Math.PI);
    expect(r.tilt).toBe(0);
    expect(dragToRotation(0, 100, 400, 400).tilt).toBeGreaterThan(0);
    expect(dragToRotation(-200, 0, 400, 400).spin).toBeCloseTo(-Math.PI / 2);
  });

  it("never tilts past the poles", () => {
    expect(TILT_BASE + clampTilt(10)).toBeCloseTo(TILT_MAX);
    expect(TILT_BASE + clampTilt(-10)).toBeCloseTo(TILT_MIN);
    expect(clampTilt(0.2)).toBeCloseTo(0.2);
  });

  it("a flick keeps spinning, capped so it stays pleasant", () => {
    expect(flickVelocity(0.1, 0.02)).toBeCloseTo(5);
    expect(flickVelocity(10, 0.01)).toBe(MAX_FLICK);
    expect(flickVelocity(-10, 0.01)).toBe(-MAX_FLICK);
    expect(flickVelocity(1, 0)).toBe(0);
  });

  it("a hand-set tilt stays while recently touched, then drifts back to normal", () => {
    expect(easeTiltBack(0.5, 0.016, 1000)).toBe(0.5);
    let tilt = 0.5;
    for (let i = 0; i < 180; i++) tilt = easeTiltBack(tilt, 0.016, TILT_RETURN_AFTER_MS + 1); // ~3 s
    expect(tilt).toBeLessThan(0.05); // visibly back to normal
    for (let i = 0; i < 800; i++) tilt = easeTiltBack(tilt, 0.016, TILT_RETURN_AFTER_MS + 1);
    expect(tilt).toBe(0);
  });
});

describe("spreading stacked avatars", () => {
  it("leaves avatars that are far apart where they are", () => {
    const out = spreadPins([
      { id: "lagos", lat: 6.5, lng: 3.4 },
      { id: "london", lat: 51.5, lng: -0.1 },
    ]);
    expect(out.get("lagos")).toEqual({ lat: 6.5, lng: 3.4 });
    expect(out.get("london")).toEqual({ lat: 51.5, lng: -0.1 });
  });

  it("fans out two people who tapped the exact same spot", () => {
    const out = spreadPins([
      { id: "a", lat: 9.08, lng: 7.4 },
      { id: "b", lat: 9.08, lng: 7.4 },
    ], 8);
    expect(angularDistanceDeg(out.get("a")!, out.get("b")!)).toBeGreaterThanOrEqual(7.9);
  });

  it("keeps a crowd on one spot at least the minimum distance apart", () => {
    const pins = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, lat: 6.5 + i * 0.01, lng: 3.4 }));
    const out = spreadPins(pins, 8);
    const spots = pins.map((p) => out.get(p.id)!);
    let closest = Infinity;
    for (let i = 0; i < spots.length; i++)
      for (let j = i + 1; j < spots.length; j++) closest = Math.min(closest, angularDistanceDeg(spots[i], spots[j]));
    expect(closest).toBeGreaterThanOrEqual(7.5);
  });

  it("measures distance on the globe correctly", () => {
    expect(angularDistanceDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 90 })).toBeCloseTo(90);
    expect(angularDistanceDeg({ lat: 0, lng: 179 }, { lat: 0, lng: -179 })).toBeCloseTo(2);
  });
});

describe("reactions", () => {
  it("toggles on and off", () => {
    const a = toggleReaction({ counts: { "❤️": 2 }, mine: [] }, "❤️");
    expect(a).toEqual({ counts: { "❤️": 3 }, mine: ["❤️"] });
    const b = toggleReaction(a, "❤️");
    expect(b).toEqual({ counts: { "❤️": 2 }, mine: [] });
  });

  it("drops a count that reaches zero and never goes negative", () => {
    expect(toggleReaction({ counts: { "🎉": 1 }, mine: ["🎉"] }, "🎉").counts).toEqual({});
    expect(toggleReaction({ counts: {}, mine: ["🎉"] }, "🎉").counts).toEqual({});
  });

  it("allows only one emoji per person: a new one replaces the old", () => {
    const start = { counts: { "❤️": 2, "🎉": 1 }, mine: ["❤️"] } as const;
    const s = toggleReaction({ counts: { ...start.counts }, mine: [...start.mine] }, "🎉");
    expect(s).toEqual({ counts: { "❤️": 1, "🎉": 2 }, mine: ["🎉"] });
    expect(s.mine).toHaveLength(1);
  });

  it("only accepts the birthday set", () => {
    expect(isReaction("🙏")).toBe(true);
    expect(isReaction("👍")).toBe(false);
    expect(totalReactions({ "❤️": 2, "🔥": 3 })).toBe(5);
  });
});

describe("overlap and stepping", () => {
  it("fades the avatar that faces away more when two overlap", () => {
    const faded = fadedByOverlap(
      [
        { id: "a", x: 100, y: 100, facing: 0.4 },
        { id: "b", x: 110, y: 105, facing: 0.9 },
        { id: "c", x: 300, y: 300, facing: 0.5 },
      ],
      34
    );
    expect([...faded]).toEqual(["a"]);
  });

  it("wraps prev/next around the list", () => {
    expect(stepIndex(0, 1, 3)).toBe(1);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(0, 1, 0)).toBe(-1);
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  it("formats like Instagram", () => {
    expect(relativeTime("2026-12-30T11:59:40Z", now)).toBe("now");
    expect(relativeTime("2026-12-30T11:55:00Z", now)).toBe("5m");
    expect(relativeTime("2026-12-30T10:00:00Z", now)).toBe("2h");
    expect(relativeTime("2026-12-27T12:00:00Z", now)).toBe("3d");
    expect(relativeTime("2026-12-02T12:00:00Z", now)).toBe("4w");
    expect(relativeTime("not a date", now)).toBe("");
  });
});

describe("photo compression", () => {
  it("lowers quality, then size, until it fits", async () => {
    const calls: [number, number][] = [];
    const encode = async (scale: number, quality: number) => {
      calls.push([scale, quality]);
      return new Blob([new Uint8Array(Math.round(3_000_000 * scale * scale * quality))]);
    };
    const blob = await compressToLimit(encode, 1_000_000);
    expect(blob.size).toBeLessThanOrEqual(1_000_000);
    expect(calls[0]).toEqual([1, 0.85]);
    expect(calls.at(-1)![0]).toBeLessThan(1);
  });

  it("gives up with a friendly error", async () => {
    const encode = async () => new Blob([new Uint8Array(2_000_000)]);
    await expect(compressToLimit(encode, 1_000_000)).rejects.toThrow(/too large/);
  });
});

describe("motion", () => {
  it("skips animation when reduced motion is on", () => {
    const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    expect(withMotion(() => "animate", () => "still")).toBe("still");
    spy.mockReturnValue({ matches: false } as MediaQueryList);
    expect(withMotion(() => "animate", () => "still")).toBe("animate");
    spy.mockRestore();
  });
});

describe("validation", () => {
  const base = { name: "Ada", message: "Happy birthday!", memorable: "", lat: 6.5, lng: 3.4 };

  it("accepts a valid message and trims it", () => {
    const r = messageSchema.parse({ ...base, name: "  Ada  ", memorable: "“His laugh.”" });
    expect(r.name).toBe("Ada");
    expect(r.memorable).toBe("His laugh.");
  });

  it("turns an empty memorable sentence into null", () => {
    expect(messageSchema.parse(base).memorable).toBeNull();
  });

  it("rejects empty and too-long fields", () => {
    expect(messageSchema.safeParse({ ...base, name: "   " }).success).toBe(false);
    expect(messageSchema.safeParse({ ...base, message: "" }).success).toBe(false);
    expect(messageSchema.safeParse({ ...base, name: "x".repeat(61) }).success).toBe(false);
    expect(messageSchema.safeParse({ ...base, message: "x".repeat(1001) }).success).toBe(false);
    expect(messageSchema.safeParse({ ...base, memorable: "x".repeat(201) }).success).toBe(false);
  });

  it("rejects bad coordinates", () => {
    expect(messageSchema.safeParse({ ...base, lat: 91 }).success).toBe(false);
    expect(messageSchema.safeParse({ ...base, lng: -181 }).success).toBe(false);
    expect(messageSchema.safeParse({ ...base, lat: NaN }).success).toBe(false);
  });

  it("recognises real image bytes only", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
  });
});

describe("rate limit", () => {
  it("blocks after the limit within the window", () => {
    resetRateLimits();
    expect(rateLimit("k", 2, 1000, 0)).toBe(true);
    expect(rateLimit("k", 2, 1000, 10)).toBe(true);
    expect(rateLimit("k", 2, 1000, 20)).toBe(false);
    expect(rateLimit("k", 2, 1000, 1500)).toBe(true);
  });
});
