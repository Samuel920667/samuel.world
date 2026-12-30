import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Guard: anything named NEXT_PUBLIC_* is shipped to every visitor's browser.
// Refuse to build if a Supabase secret ever ends up under such a name.
for (const [name, value] of Object.entries(process.env)) {
  if (name.startsWith("NEXT_PUBLIC_") && (/SECRET|SERVICE_ROLE/i.test(name) || /^sb_secret_/.test(value ?? ""))) {
    throw new Error(`${name} looks like a Supabase secret. Remove the NEXT_PUBLIC_ prefix; it must stay server-only.`);
  }
}

// Guest photos are served from Supabase Storage, so its origin is allowed for images.
const supabaseOrigin = (() => {
  try {
    return process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "";
  } catch {
    return "";
  }
})();

// Content Security Policy (Next.js "without nonces" setup, so pages stay static and fast).
// 'unsafe-inline' for scripts is needed by Next's inline bootstrap and our intro script;
// everything else is locked to this site.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://va.vercel-scripts.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin}`.trim(),
  "font-src 'self'",
  "media-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""} https://va.vercel-scripts.com`,
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  // A pnpm-workspace.yaml in the home folder would otherwise confuse the project root.
  turbopack: { root: process.cwd() },
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
        ],
      },
      {
        source: "/textures/(.*)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
