import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Guest photos come from Supabase Storage at arbitrary sizes; plain <img> is intentional.
      "@next/next/no-img-element": "off",
    },
  },
  { ignores: [".next/**", "node_modules/**", "_legacy/**", "next-env.d.ts"] },
];

export default config;
