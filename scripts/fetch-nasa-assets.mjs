// Downloads the NASA (public domain) source imagery into assets-src/ (then run make-textures.mjs).
// Run: node scripts/fetch-nasa-assets.mjs
// Each entry lists fallbacks; the first URL that works is used.
import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const OUT = path.join(process.cwd(), "assets-src");

const assets = [
  {
    file: "earth-day.jpg",
    credit: "NASA Visible Earth – Blue Marble",
    urls: [
      "https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57752/land_shallow_topo_2048.jpg",
      "https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/earth-blue-marble.jpg",
    ],
  },
  {
    file: "earth-night.jpg",
    credit: "NASA Earth Observatory – Black Marble",
    urls: [
      "https://eoimages.gsfc.nasa.gov/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg",
      "https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/earth-night.jpg",
    ],
  },
];

await mkdir(OUT, { recursive: true });

for (const a of assets) {
  const dest = path.join(OUT, a.file);
  let done = false;
  for (const url of a.urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(dest, buf);
      const { size } = await stat(dest);
      console.log(`OK   ${a.file}  ${(size / 1024).toFixed(0)} KB  <- ${url}`);
      done = true;
      break;
    } catch (err) {
      console.log(`FAIL ${a.file}  ${url}  (${err.message})`);
    }
  }
  if (!done) console.log(`MISSING ${a.file}`);
}
