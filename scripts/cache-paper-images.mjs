// Download the original remote images recorded in thumbnailSource.
// Local Markdown images are selected automatically by build-site.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = path.join(root, 'data/content.json');
const data = JSON.parse(fs.readFileSync(catalog, 'utf8'));
const directory = 'images/papers';
fs.mkdirSync(path.join(root, directory), { recursive: true });
const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };
for (const post of data.posts.filter(p => p.section === 'papers')) {
  const url = post.thumbnailSource?.image;
  if (!url || !/^https:\/\//.test(url)) continue;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${post.id}: image returned HTTP ${response.status}`);
  const type = response.headers.get('content-type')?.split(';')[0];
  const extension = extensions[type];
  if (!extension) throw new Error(`${post.id}: unsupported image response ${type}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error(`${post.id}: empty image`);
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  const filename = `${directory}/${post.id}-${hash}.${extension}`;
  fs.writeFileSync(path.join(root, filename), bytes);
  post.thumbnail = filename;
  console.log(`${post.id}: ${filename} (${bytes.length} bytes)`);
}
// Do not change article timestamps or source hashes when caching images.
fs.writeFileSync(catalog, JSON.stringify(data, null, 2) + '\n');
