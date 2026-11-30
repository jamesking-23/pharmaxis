// Bundles the design lab into one self-contained HTML page (artifact format: no doctype,
// <title> and <style> first) at dist/index.html. `--watch` rebuilds on change.
import * as esbuild from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const FONTS =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;700&family=Fraunces:ital,opsz,wght@0,9..144,300..800;1,9..144,300..700&family=Instrument+Serif:ital@0;1&family=Syne:wght@500;700;800&family=Unbounded:wght@400;600;800&family=JetBrains+Mono:wght@400;600&family=Playfair+Display:ital,wght@0,500;0,800;1,500&family=Archivo+Black&family=Manrope:wght@400;600;800&family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400&family=DM+Serif+Display:ital@0;1&family=Outfit:wght@300;500;700&family=IBM+Plex+Mono:wght@400;600&family=Sora:wght@300;600;800&family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..800;1,6..96,400..800&family=Major+Mono+Display&family=Plus+Jakarta+Sans:wght@400;600;800&display=swap";

async function build() {
  const r = await esbuild.build({
    entryPoints: ["src/main.tsx"],
    bundle: true,
    minify: true,
    write: false,
    outdir: "out",
    jsx: "automatic",
    target: ["es2020"],
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".css": "css" },
    logLevel: "warning",
  });
  const js = r.outputFiles.find((f) => f.path.endsWith(".js")).text.replace(/<\/script/gi, "<\\/script");
  const css = r.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
  const html = `<title>PharmAxis Design Laboratory</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<style>${css}</style>
<div id="root"></div>
<script>${js}</script>
`;
  mkdirSync("dist", { recursive: true });
  writeFileSync("dist/index.html", html);
  // Local preview wrapper with a full document skeleton (the artifact host adds its own).
  writeFileSync("dist/local.html", `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>${html}</body></html>`);
  console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
}
await build();
if (process.argv.includes("--watch")) {
  const { watch } = await import("node:fs");
  watch("src", { recursive: true }, () => build().catch((e) => console.error(e.message)));
}
