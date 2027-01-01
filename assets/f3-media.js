/* Service worker extension for the standalone workspace. Each member video is
   addressed by its decoded SHA-256. The media registry is a protected site
   member, like the other catalogs. The public repository only serves ciphertext. */
const videoReads = new Map();
const videoDigest = async (data) => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
  b => b.toString(16).padStart(2, "0")
).join("");

async function readVideoPart(pin, revision) {
  const [hash, size] = pin;
  if (!/^[0-9a-f]{64}$/.test(hash) || !Number.isSafeInteger(size) || size <= 28 || size > 16777244)
    throw new Error("Invalid video part");
  const url = "https://raw.githubusercontent.com/asimfish/ominilab-subtasks/" + revision + "/" + hash + ".enc";
  const answer = await fetch(url, { credentials: "omit", redirect: "error",
    referrerPolicy: "no-referrer", signal: AbortSignal.timeout(90000) });
  if (!answer.ok || !answer.body) throw new Error("Unavailable video part");
  const reader = answer.body.getReader();
  const bytes = new Uint8Array(size);
  let n = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (n + chunk.value.length > size) {
      await reader.cancel();
      throw new Error("Oversized video part");
    }
    bytes.set(chunk.value, n);
    n += chunk.value.length;
  }
  if (n !== size || await videoDigest(bytes) !== hash) throw new Error("Incomplete video part");
  return bytes;
}

// Read only the chunks crossed by a seek. Pin each chunk's ciphertext and
// plaintext, with the entire movie digest and chunk number bound by AES-GCM.
// Keep ciphertext in CacheStorage so a seek still requires a current sign-in.
const videoChunk = 1 << 24;
// Hundreds of paired trials can otherwise fill a member's storage. Keep
// the most recent 16 encrypted blocks, and leave the other site caches alone.
let videoWrites = Promise.resolve();
function cacheVideo(store, url, bytes) {
  const pending = videoWrites.then(async () => {
    const prefix = new URL("__video/", self.registration.scope).href;
    const keys = (await store.keys()).filter(r => r.url.startsWith(prefix));
    const drop = keys.slice(0, Math.max(0, keys.length - 15));
    await Promise.all(drop.map(r => store.delete(r)));
    if (await getKey()) await store.put(url, new Response(bytes));
  });
  // Playback should still work if local storage has been exhausted or disabled.
  videoWrites = pending.catch(() => {});
  return videoWrites;
}
async function videoPart(rel, entry, key, index) {
  const pin = entry.parts[index];
  const [hash, size, plainDigest] = pin;
  const expected = Math.min(videoChunk, entry.size - videoChunk * index);
  if (!/^[0-9a-f]{64}$/.test(hash) || !/^[0-9a-f]{64}$/.test(plainDigest) || size !== expected + 28) {
    throw new Error("Incorrect chunk metadata");
  }
  if (!videoReads.has(hash)) {
    const request = (async () => {
      const url = new URL("__video/" + hash, self.registration.scope);
      const store = await caches.open(STORE);
      const cached = await store.match(url);
      let bytes = cached ? new Uint8Array(await cached.arrayBuffer()) : null;
      if (bytes && (bytes.length !== size || await videoDigest(bytes) !== hash)) {
        await store.delete(url);
        bytes = null;
      }
      if (!bytes) {
        bytes = await readVideoPart(pin, entry.commit);
        await cacheVideo(store, url, bytes);
      }
      return bytes;
    })();
    videoReads.set(hash, request.finally(() => videoReads.delete(hash)));
  }
  const bytes = await videoReads.get(hash);
  const data = new Uint8Array(await crypto.subtle.decrypt({
    name: "AES-GCM", iv: bytes.subarray(0, 12),
    additionalData: new TextEncoder().encode(rel + "#" + index)
  }, key, bytes.subarray(12)));
  if (data.length !== expected || await videoDigest(data) !== plainDigest) {
    throw new Error("Video digest mismatch");
  }
  return data;
}

async function memberVideo(rel, id, range) {
  const denied = () => new Response("Sign in required", {status: 401});
  if (!(await getKey())) return denied();
  try {
    const catalog = await serve("data/f3-native-media.json", "");
    if (!catalog.ok) throw new Error("Member registry unavailable");
    const entry = (await catalog.json()).files[id];
    if (!entry) return new Response("Recording unavailable", {status: 404});
    const total = entry.size;
    if (!/^[0-9a-f]{40}$/.test(entry.commit) || !Number.isSafeInteger(total) ||
        total < 12 || total > (1 << 29) || !Array.isArray(entry.parts) ||
        entry.parts.length !== Math.ceil(total / videoChunk) ||
        (entry.parts.length === 1 && entry.parts[0][2] !== id)) {
      throw new Error("Invalid recording");
    }
    const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    const partial = m && (m[1] || m[2]);
    const a = !partial ? 0 : m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
    const b = partial && m[1] && m[2] ? Math.min(total-1, Number(m[2])) : total - 1;
    if (a > b || a >= total) return new Response(null, {status:416, headers:{"Content-Range":"bytes */"+total}});
    const headers = {"Content-Type":"video/mp4", "Content-Length":String(b-a+1),
      "Cache-Control":"no-store", "Accept-Ranges":"bytes"};
    if (partial) headers["Content-Range"] = "bytes "+a+"-"+b+"/"+total;
    const key = await crypto.subtle.importKey("raw", Uint8Array.from(atob(entry.key), x => x.charCodeAt(0)),
      {name: "AES-GCM"}, false, ["decrypt"]);
    let i = Math.floor(a / videoChunk);
    const last = Math.floor(b / videoChunk);
    const section = async index => {
      const start = index * videoChunk;
      const bytes = await videoPart(rel, entry, key, index);
      if (!(await getKey())) throw new Error("Session expired");
      return bytes.subarray(Math.max(0, a - start), Math.min(bytes.length, b + 1 - start));
    };
    // Verify the first block before sending headers. Later blocks are loaded
    // on demand so closing a player does not download the rest of a chapter.
    const first = await section(i++);
    const body = i > last ? first : new ReadableStream({
      start(controller) { controller.enqueue(first); },
      async pull(controller) {
        controller.enqueue(await section(i++));
        if (i > last) controller.close();
      },
    });
    return new Response(body, {status: partial ? 206 : 200, headers});
  } catch (error) {
    if (!(await getKey())) return denied();
    return new Response("Failed to load authenticated recording", {status: 502});
  }
}
