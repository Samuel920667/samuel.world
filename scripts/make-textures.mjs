// Builds the Earth textures the site serves (public/textures), from the NASA JPEGs in assets-src/.
// Run: node scripts/make-textures.mjs
//   earth-{day,night}-{1k,2k,4k}.webp   1k: slow connections, 2k: phones, 4k: desktops
//   earth-poster.webp                    tiny flat map shown instantly while the 3D Earth loads
import sharp from "sharp";
import { stat } from "node:fs/promises";

const src = "assets-src";
const dir = "public/textures";
const sizes = [
  ["1k", 1024, 72],
  ["2k", 2048, 78],
  ["4k", 4096, 80],
];

for (const kind of ["day", "night"]) {
  for (const [name, width, quality] of sizes) {
    const out = `${dir}/earth-${kind}-${name}.webp`;
    await sharp(`${src}/earth-${kind}.jpg`)
      .resize({ width, height: width / 2, fit: "fill" })
      .webp({ quality, effort: 6 })
      .toFile(out);
    console.log(`${out}  ${((await stat(out)).size / 1024).toFixed(0)} KB`);
  }
}

const poster = `${dir}/earth-poster.webp`;
await sharp(`${src}/earth-day.jpg`).resize({ width: 640, height: 320, fit: "fill" }).webp({ quality: 60, effort: 6 }).toFile(poster);
console.log(`${poster}  ${((await stat(poster)).size / 1024).toFixed(0)} KB`);
