// Workcells request shared byte ranges and reconstruct the exact exported model.
const cache = new Map();
const byteLimit = 32 * 1024 * 1024;
let cachedBytes = 0;

async function unzip(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error("读取工位几何失败 " + response.status);
  return new Response(response.body.pipeThrough(new DecompressionStream("gzip")));
}

async function packet(url) {
  const key = url.href;
  if (cache.has(key)) {
    const hit = cache.get(key);
    cache.delete(key);
    cache.set(key, hit);
    return hit.pending;
  }
  const entry = { size: 0 };
  entry.pending = unzip(url).then(r => r.arrayBuffer()).then(buffer => {
    entry.size = buffer.byteLength;
    cachedBytes += entry.size;
    for (const [oldKey, old] of cache) {
      if (cachedBytes <= byteLimit) break;
      if (!old.size) continue;
      cache.delete(oldKey);
      cachedBytes -= old.size;
    }
    return new Uint8Array(buffer);
  }).catch(error => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, entry);
  return entry.pending;
}

export async function readWorkcellGeometry(base, layout) {
  const plan = await (await unzip(new URL(layout, base))).json();
  const buffers = await Promise.all(plan.files.map(file => packet(new URL(file, base))));
  const output = new Uint8Array(plan.bytes);
  let dest = 0;
  for (const [index, start, length] of plan.parts) {
    const source = buffers[index].subarray(start, start + length);
    if (source.length !== length) throw Error("工位几何数据段不足");
    output.set(source, dest);
    dest += length;
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", output)),
    b => b.toString(16).padStart(2, "0")).join("");
  if (dest !== plan.bytes || digest !== plan.sha256) throw Error("工位几何校验失败");
  return output.buffer;
}
