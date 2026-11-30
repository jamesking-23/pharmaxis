#!/usr/bin/env node
// Generates every app icon from the official PharmAxis mark (apps/web/src/components/shell/logo.tsx).
// Usage: node scripts/generate-icons.mjs   — re-run after changing the mark below.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// sharp ships with Next.js (image optimisation); resolve it through next's own dependency tree.
const webRequire = createRequire(path.join(root, "apps/web/package.json"));
const sharp = createRequire(webRequire.resolve("next/package.json"))("sharp");

// Emerald & Gold brand (docs/DESIGN-SYSTEM.md): gold tile, deep emerald mark.
const GOLD = "#C9A85C";
const EMERALD = "#0B2E24";
// The mark, in a 32×32 coordinate system (bounding box ≈ x 11–26, y 8–25).
const mark = (fg = EMERALD, accent = EMERALD) =>
  `<path d="M11 8h6.5a5.5 5.5 0 0 1 0 11H14v5h-3V8Zm3 3v5h3.4a2.5 2.5 0 0 0 0-5H14Z" fill="${fg}"/>` +
  `<path d="M20.5 19.5 25 24m0-4.5L20.5 24" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`;

// Mark only, centred and scaled so its height is `fraction` of the canvas.
const centredMark = (fraction, fg, accent) => {
  const s = (32 * fraction) / 17; // mark height is ~17 units
  const tx = 16 - 18.5 * s;
  const ty = 16 - 16.5 * s;
  return `<g transform="translate(${tx} ${ty}) scale(${s})">${mark(fg, accent)}</g>`;
};

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`;
const rounded = svg(`<rect width="32" height="32" rx="7" fill="${GOLD}"/>${mark()}`);
const fullBleed = svg(`<rect width="32" height="32" fill="${GOLD}"/>${centredMark(0.56)}`);
const foreground = svg(centredMark(0.4)); // adaptive icon: content inside the 66% safe zone
const monochrome = svg(centredMark(0.4, "#fff", "#fff")); // Android themed icons recolour this
const solid = svg(`<rect width="32" height="32" fill="${GOLD}"/>`);

async function png(svgText, size, out) {
  const buf = await sharp(Buffer.from(svgText), { density: Math.max(72, (size / 32) * 72) }).resize(size, size).png().toBuffer();
  if (out) writeFileSync(path.join(root, out), buf);
  return buf;
}

// ICO container with embedded PNG images (supported by all modern browsers and Windows).
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

// Android (Expo)
await png(fullBleed, 1024, "apps/mobile/assets/icon.png");
await png(foreground, 1024, "apps/mobile/assets/android-icon-foreground.png");
await png(solid, 1024, "apps/mobile/assets/android-icon-background.png");
await png(monochrome, 1024, "apps/mobile/assets/android-icon-monochrome.png");
await png(rounded, 1024, "apps/mobile/assets/splash-icon.png");
await png(rounded, 48, "apps/mobile/assets/favicon.png");

// Web / PWA
writeFileSync(path.join(root, "apps/web/public/icon.svg"), rounded);
await png(rounded, 192, "apps/web/public/icon-192.png");
await png(rounded, 512, "apps/web/public/icon-512.png");
await png(fullBleed, 512, "apps/web/public/icon-maskable-512.png");
await png(fullBleed, 180, "apps/web/public/apple-touch-icon.png");
const sizes = [16, 32, 48];
writeFileSync(
  path.join(root, "apps/web/src/app/favicon.ico"),
  ico(await Promise.all(sizes.map(async (size) => ({ size, data: await png(rounded, size) })))),
);
// The public website uses the same icons.
for (const f of ["icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]) writeFileSync(path.join(root, "apps/site/public", f), await import("node:fs").then((fs) => fs.readFileSync(path.join(root, "apps/web/public", f))));
console.log("Icons generated. Splash background:", EMERALD);
