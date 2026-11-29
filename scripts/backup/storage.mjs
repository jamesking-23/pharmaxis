#!/usr/bin/env node
// Backs up or restores Supabase Storage files (staff photos, prescription attachments).
//   node storage.mjs backup  <dir>   # downloads every object of every bucket
//   node storage.mjs restore <dir>   # uploads them again (skips existing objects)
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server-side secret; never ship to clients).
import { mkdir, readFile, readdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { createClient } = require("@supabase/supabase-js");

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".pdf": "application/pdf", ".gif": "image/gif" };
const [mode, dir] = process.argv.slice(2);
if (!["backup", "restore"].includes(mode) || !dir) throw new Error("usage: storage.mjs backup|restore <dir>");
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function list(bucket, prefix = "") {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) out.push(...(await list(bucket, p))); // folder
      else out.push(p);
    }
    if (data.length < 1000) return out;
  }
}

async function walk(root) {
  const out = [];
  for (const e of await readdir(root, { withFileTypes: true })) {
    const p = path.join(root, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

const { data: buckets, error } = await db.storage.listBuckets();
if (error) throw error;
let n = 0;
if (mode === "backup") {
  for (const b of buckets) {
    for (const key of await list(b.id)) {
      const { data, error: e } = await db.storage.from(b.id).download(key);
      if (e) throw new Error(`${b.id}/${key}: ${e.message}`);
      const file = path.join(dir, b.id, key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, Buffer.from(await data.arrayBuffer()));
      n++;
    }
  }
} else {
  for (const b of buckets) {
    const root = path.join(dir, b.id);
    if (!(await stat(root).catch(() => null))) continue;
    for (const file of await walk(root)) {
      const key = path.relative(root, file).split(path.sep).join("/");
      const { error: e } = await db.storage.from(b.id).upload(key, await readFile(file), { upsert: false, contentType: MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream" });
      if (e && !/exists|duplicate/i.test(e.message)) throw new Error(`${b.id}/${key}: ${e.message}`);
      n++;
    }
  }
}
console.log(`${mode === "backup" ? "Downloaded" : "Uploaded"} ${n} file(s) across ${buckets.length} bucket(s)`);
