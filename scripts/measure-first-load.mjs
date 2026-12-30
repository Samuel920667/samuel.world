// Measures what a first-time visitor downloads for the home page (after `npm run build`).
// Run: node scripts/measure-first-load.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const kb = (n) => (n / 1024).toFixed(0).padStart(5) + " KB";
const html = fs.readFileSync(".next/server/app/index.html", "utf8");

const refs = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]))];
let gzTotal = 0;
const rows = [];
for (const ref of refs) {
  const file = path.join(".next", ref.replace("/_next/", "").replace(/\?.*/, ""));
  if (!fs.existsSync(file)) continue;
  const buf = fs.readFileSync(file);
  const gz = zlib.gzipSync(buf).length;
  gzTotal += gz;
  rows.push({ gz, raw: buf.length, name: ref.split("/").pop() });
}
rows.sort((a, b) => b.gz - a.gz);
console.log("== Files the home page HTML loads up front ==");
for (const r of rows.slice(0, 12)) console.log(`${kb(r.gz)} gz ${kb(r.raw)} raw  ${r.name}`);
console.log(`total: ${rows.length} files, ${kb(gzTotal)} gzipped | HTML ${kb(zlib.gzipSync(html).length)} gz`);

console.log("\n== Biggest JS chunks overall ==");
const dir = ".next/static/chunks";
const chunks = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".js"))
  .map((f) => {
    const text = fs.readFileSync(path.join(dir, f), "latin1");
    return { f, gz: zlib.gzipSync(Buffer.from(text, "latin1")).length, text };
  })
  .sort((a, b) => b.gz - a.gz);
for (const c of chunks.slice(0, 8)) {
  const tags = [
    c.text.includes("WebGLRenderer") && "three.js",
    c.text.includes("ScrollTrigger") && "gsap",
    /lenis/i.test(c.text) && "lenis",
    c.text.includes("react-dom") && "react-dom",
  ]
    .filter(Boolean)
    .join(", ");
  console.log(`${kb(c.gz)} gz  ${c.f}  ${tags}  ${html.includes(c.f) ? "(up front)" : "(loaded later)"}`);
}
