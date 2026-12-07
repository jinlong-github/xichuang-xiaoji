import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const source = new URL("../artwork/entrance-cinematic.png", import.meta.url);
const destination = new URL("../demo/assets/entrance-cinematic.webp", import.meta.url);
const input = await readFile(source);
const regenerate = process.argv.includes("--write");
const encoded = regenerate ? await sharp(input).webp({
  quality: 88, effort: 6, alphaQuality: 100, smartSubsample: true
}).toBuffer() : await readFile(destination);
const metadata = await sharp(encoded).metadata();
if (metadata.format !== "webp") throw Error("Expected a WebP runtime asset");

async function pixels(bytes) {
  return sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function compare(a, b) {
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) {
    throw Error("Entrance dimensions changed");
  }
  let error = 0;
  let samples = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (a.data[i + 3] !== b.data[i + 3]) throw Error("Entrance alpha changed");
    if (!a.data[i + 3]) continue;
    for (let c = 0; c < 3; c++) error += (a.data[i + c] - b.data[i + c]) ** 2;
    samples += 3;
  }
  return 10 * Math.log10(255 ** 2 / (error / samples));
}

const [before, after] = await Promise.all([pixels(input), pixels(encoded)]);
const psnr = compare(before, after);
const digest = createHash("sha256").update(encoded).digest("hex");
console.log("ENTRANCE_METRICS " + JSON.stringify({ source: input.length, bytes: encoded.length,
  width: after.info.width, height: after.info.height, psnr, digest }));
if (encoded.length > 250000 || psnr < 38) throw Error("Asset budget not met");
if (regenerate) await writeFile(destination, encoded);
