// Builds the static PharmAxis website into dist/: index.html, hashed JS/CSS, icons, robots and sitemap.
// SITE_URL sets canonical/Open Graph URLs (change it when the custom domain is connected).
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const SITE_URL = (process.env.SITE_URL || "https://pharmaxis-site-navy.vercel.app").replace(/\/$/, "");

// Read the shared marketing copy and contacts (single source of truth) for the static HTML parts.
const contentMod = await build({ entryPoints: ["../design-lab/src/content.ts"], bundle: true, format: "esm", write: false, platform: "neutral" });
const { BRAND, CONTACTS, waLink } = await import("data:text/javascript;base64," + Buffer.from(contentMod.outputFiles[0].text).toString("base64"));

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/assets", { recursive: true });

const result = await build({
  entryPoints: ["src/main.tsx"],
  bundle: true,
  minify: true,
  format: "esm",
  target: ["es2020"],
  jsx: "automatic",
  loader: { ".css": "css" },
  outdir: "dist/tmp",
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
  // Shared concept code lives in ../design-lab; resolve its packages from this app when only the site is installed.
  nodePaths: [resolve("node_modules")],
});
const files = {};
for (const f of result.outputFiles) {
  const ext = f.path.endsWith(".css") ? "css" : "js";
  const hash = createHash("sha256").update(f.contents).digest("hex").slice(0, 10);
  const name = `assets/app.${hash}.${ext}`;
  writeFileSync(`dist/${name}`, f.contents);
  files[ext] = name;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const title = "PharmAxis — Pharmacy management system";
const desc = BRAND.intro;
const ogImage = existsSync("public/og.jpg") ? `<meta property="og:image" content="${SITE_URL}/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:image" content="${SITE_URL}/og.jpg">` : "";
const fonts = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Manrope:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap";
const jsonLd = { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "PharmAxis", applicationCategory: "BusinessApplication", operatingSystem: "Web, Android", description: desc, url: SITE_URL };

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE_URL}/">
<meta name="theme-color" content="#0b2e24">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PharmAxis">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(BRAND.tagline)} ${esc(BRAND.closing)}">
<meta property="og:url" content="${SITE_URL}/">
<meta name="twitter:card" content="summary_large_image">
${ogImage}
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fonts}">
<link rel="stylesheet" href="/${files.css}">
<script type="module" src="/${files.js}"></script>
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
</head>
<body>
<div id="root"><noscript><div class="noscript"><h1>PharmAxis</h1><p>${esc(BRAND.intro)}</p><p>Talk to the PharmAxis team on WhatsApp:</p><ul>${CONTACTS.map((c) => `<li><a href="${esc(waLink(c.number))}">${esc(c.label)}: ${esc(c.display)}</a></li>`).join("")}</ul></div></noscript></div>
</body>
</html>
`;
writeFileSync("dist/index.html", html);
cpSync("public", "dist", { recursive: true });
writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/</loc></url></urlset>\n`);
console.log(`dist/ built for ${SITE_URL}: ${files.js} (${(result.outputFiles.find((f) => f.path.endsWith(".js")).contents.length / 1024).toFixed(0)} KB), ${files.css}`);
