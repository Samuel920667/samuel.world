// Checks the Supabase setup without printing any keys.
// Run: node scripts/check-supabase.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    })
);

const url = env.SUPABASE_URL;
const key = env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log("FAIL  .env.local needs SUPABASE_URL and SUPABASE_SECRET_KEY");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let ok = true;
const report = (pass, label, detail = "") => {
  if (!pass) ok = false;
  console.log(`${pass ? "OK  " : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};

for (const table of ["messages", "reactions", "reaction_counts"]) {
  const { error, count } = await db.from(table).select("*", { count: "exact", head: true });
  report(!error, `table ${table}`, error ? error.message : `${count ?? 0} rows`);
}

const { data: bucket, error: bErr } = await db.storage.getBucket("photos");
report(!bErr && bucket?.public === true, "storage bucket photos (public read)", bErr?.message ?? `limit ${bucket?.file_size_limit} bytes`);

// Without any key, the database must refuse.
const anon = await fetch(`${url}/rest/v1/messages?select=id&limit=1`);
report(anon.status === 401 || anon.status === 403, "no-key access refused", `HTTP ${anon.status}`);

process.exit(ok ? 0 : 1);
