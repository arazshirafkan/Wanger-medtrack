/* global fetch */
import { createReadStream, createWriteStream } from "node:fs";
import { createHash } from "node:crypto";
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env, stdout } from "node:process";

const supabaseUrl = env.SUPABASE_URL?.replace(/\/$/, "");
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const outputDir = env.BACKUP_OUTPUT_DIR ?? "backup-output/storage";
if (!supabaseUrl || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");

const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
async function api(url, init) {
  const response = await fetch(url, { ...init, headers: { ...headers, ...init?.headers } });
  if (!response.ok) throw new Error(`Supabase Storage API request failed with HTTP ${response.status}.`);
  return response;
}
function safeSegment(value) {
  if (typeof value !== "string" || !value || value === "." || value === ".." || value.includes("/") || value.includes("\\") || value.includes("\0")) {
    throw new Error("Storage returned an unsafe path segment; backup aborted.");
  }
  return value;
}
async function listPage(bucket, prefix, offset) {
  const response = await api(`${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
  });
  return response.json();
}

const buckets = await (await api(`${supabaseUrl}/storage/v1/bucket`)).json();
const manifest = { format: 1, createdAt: new Date().toISOString(), buckets: [], objects: [] };
const visited = new Set();
async function sha256(filePath) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

async function walk(bucket, prefix) {
  let offset = 0;
  while (true) {
    const entries = await listPage(bucket, prefix, offset);
    if (!Array.isArray(entries)) throw new Error("Unexpected Storage listing response.");
    for (const entry of entries) {
      const name = safeSegment(entry.name);
      const objectKey = prefix ? `${prefix}/${name}` : name;
      const identity = `${bucket}/${objectKey}`;
      if (visited.has(identity)) throw new Error("Duplicate Storage object path; backup aborted.");
      visited.add(identity);
      if (entry.id == null && entry.metadata == null) {
        await walk(bucket, objectKey);
        continue;
      }
      const destination = path.join(outputDir, safeSegment(bucket), ...objectKey.split("/").map(safeSegment));
      await mkdir(path.dirname(destination), { recursive: true });
      const objectUrl = `${supabaseUrl}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${objectKey.split("/").map(encodeURIComponent).join("/")}`;
      const response = await api(objectUrl);
      await pipeline(Readable.fromWeb(response.body), createWriteStream(destination, { flags: "wx", mode: 0o600 }));
      const fileStat = await stat(destination);
      manifest.objects.push({ bucket, key: objectKey, size: fileStat.size, sha256: await sha256(destination), createdAt: entry.created_at ?? null, updatedAt: entry.updated_at ?? null, metadata: entry.metadata ?? null });
    }
    if (entries.length < 1000) break;
    offset += entries.length;
  }
}
for (const bucket of buckets) {
  const name = safeSegment(bucket.name);
  manifest.buckets.push({ name, public: Boolean(bucket.public), fileSizeLimit: bucket.file_size_limit ?? null, allowedMimeTypes: bucket.allowed_mime_types ?? null });
  await walk(name, "");
}
await mkdir(outputDir, { recursive: true });
await writeFile(path.join(outputDir, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
stdout.write(`Storage export completed: ${manifest.buckets.length} buckets, ${manifest.objects.length} objects.\n`);
