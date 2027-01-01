/* Decrypts the private OminiLab site in the browser. Every file except the page shells, code, styles, fonts and
   vendor libraries is published as <path>.enc = 12-byte IV + AES-GCM(ciphertext + tag), with the path as
   additional data. The site key comes from IndexedDB, where secure.js stores it after sign-in. */
const PLAIN = /(^|\/)[^/]*\.html$|^(secure\.js|sw\.js|auth\.json|robots\.txt|README\.md)$|^assets\/(fonts|vendor)\/|^assets\/[^/]+\.(js|css)$/;
const TYPES = { js: "application/javascript; charset=utf-8", json: "application/json; charset=utf-8", glb: "model/gltf-binary",
  webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", svg: "image/svg+xml", csv: "text/csv; charset=utf-8",
  pdf: "application/pdf", md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8", mp4: "video/mp4" };
// Both member sites share the sign-in record, but have separate service workers.
const subtaskSite = new URL(self.registration.scope).pathname === "/ominilab-subtasks/";
const mainSite = new URL("/ominilab-status/", self.registration.scope);
if (subtaskSite) importScripts("assets/f3-media.js");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
const STORE = "ominilab-decrypted-v1";
self.addEventListener("message", (e) => { if (e.data === "signout") e.waitUntil(caches.delete(STORE)); });

function getKey() {
  return new Promise((res) => {
    const r = indexedDB.open("ominilab-auth", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("k");
    r.onerror = () => res(null);
    r.onsuccess = () => {
      const q = r.result.transaction("k", "readonly").objectStore("k").get("site");
      q.onsuccess = () => { const v = q.result; r.result.close(); res(v && v.exp > Date.now() ? v.key : null); };
      q.onerror = () => { r.result.close(); res(null); };
    };
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const rel = decodeURIComponent(url.pathname.slice(scope.pathname.length));
  if (!rel || rel.endsWith("/") || rel.endsWith(".enc") || PLAIN.test(rel)) return;
  const native = subtaskSite && /^assets\/f3-native\/([a-f0-9]{64})\.mp4$/.exec(rel);
  if (native) {
    e.respondWith(memberVideo(rel, native[1], req.headers.get("range")));
    return;
  }
  e.respondWith(serve(rel, url.search).then((res) => ranged(res, req.headers.get("range"))));
});

// data/manifest.json (encrypted like the rest) lists a content fingerprint per file for the current build.
let manifest, refresh, manifestAt = 0;
async function readManifest(key, base) {
  const path = "data/manifest.json";
  const url = new URL(path + ".enc?t=" + Date.now(), base);
  const response = await fetch(url, {cache: "no-store", signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error("Missing site manifest");
  const bytes = await response.arrayBuffer();
  const plain = await crypto.subtle.decrypt({
    name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(path)
  }, key, bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(plain));
}

async function getManifest(key) {
  if (manifest && Date.now() - manifestAt < 120000) return manifest;
  if (!refresh) {
    refresh = (async () => {
      const local = await readManifest(key, self.registration.scope);
      // New collection jobs and orchestration edits are published on the main site.
      // The standalone snapshot is sufficient when that site is unavailable.
      let current = local;
      if (subtaskSite) current = await readManifest(key, mainSite).catch(() => local);
      manifest = {local, current};
      manifestAt = Date.now();
      return manifest;
    })().catch(() => manifest || {local: {}, current: {}}).finally(() => { refresh = null; });
  }
  return refresh;
}

async function resolveMemberArchive(rel, key, plain) {
  if (plain.byteLength > 240) return plain;
  const grasp = /^assets\/grasp-benchmark\/([A-Za-z0-9][A-Za-z0-9_.-]{0,180})$/.exec(rel);
  const f3Video = /^assets\/f3-studio\/(?:iodine_clock_c28|solgel_limn2o4|unit_print_return|tare_challenge_return)\/video\/[A-Za-z0-9_-]+\.mp4$/.test(rel);
  const name = grasp || /^assets\/vanguard\/solgel\/workflow\/(A8_81001_(?:paired_rgb|rgb_native_commands)\.zip)$/.exec(rel);
  const text = new TextDecoder().decode(plain);
  const memberPrefix = "OminiLab member file v1\n";
  const member = text.startsWith(memberPrefix);
  if (!member && !name && !f3Video) return plain;
  const prefix = member ? memberPrefix : f3Video ? "OminiLab F3 video v1\n" : grasp ? "OminiLab grasp media v1\n" : "OminiLab solgel sample v1\n";
  if (!text.startsWith(prefix)) return plain;
  const rec = JSON.parse(text.slice(prefix.length));
  if (!/^[0-9a-f]{40}$/.test(rec.commit) || !/^[0-9a-f]{64}$/.test(rec.sha256) ||
      !Number.isSafeInteger(rec.bytes) || rec.bytes <= 28 || rec.bytes > (member ? 100 : 95) * 1024 * 1024 || (member && !/^[0-9a-f]{40}$/.test(rec.oid))) {
    throw new Error("Invalid member archive record");
  }
  const url = "https://raw.githubusercontent.com/asimfish/ominilab-status/" + rec.commit + "/" + (member ? (rec.at === "path" ? rel.split("/").map(encodeURIComponent).join("/") : rec.oid) : f3Video ? rel : name[1]) + ".enc";
  const response = await fetch(url, {credentials: "omit", redirect: "error", referrerPolicy: "no-referrer"});
  if (!response.ok || !response.body) throw new Error("Member archive unavailable");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > rec.bytes) {
      await reader.cancel();
      throw new Error("Member archive exceeds expected size");
    }
    chunks.push(part.value);
  }
  if (size !== rec.bytes) throw new Error("Incomplete Member archive");
  const body = await new Blob(chunks).arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", body)), v => v.toString(16).padStart(2,"0")).join("");
  if (hash !== rec.sha256) throw new Error("Member archive digest mismatch");
  return crypto.subtle.decrypt({name:"AES-GCM",iv:body.slice(0,12),additionalData:new TextEncoder().encode(rel)},key,body.slice(12));
}

async function serve(rel, search) {
  const key = await getKey();
  if (!key) return new Response("Sign in required", { status: 401, headers: { "Content-Type": "text/plain" } });
  // Decrypted copies stay in this browser's Cache Storage (cleared on sign-out), keyed by path + fingerprint, so a model
  // or room opened before loads at once and is refetched only when its content changes.
  const {local, current} = await getManifest(key);
  const fp = current[rel] || local[rel] || "";
  const source = subtaskSite && current[rel] && current[rel] !== local[rel] ? mainSite : self.registration.scope;
  const cache = await caches.open(STORE);
  const ckey = new URL("__dec/" + rel + "?f=" + fp + (search ? "&" + search.slice(1) : ""), self.registration.scope).href;
  if (fp || search) { const hit = await cache.match(ckey); if (hit) return hit; }
  const r = await fetch(new URL(rel + ".enc" + (fp ? "?f=" + fp : search), source).href);
  if (!r.ok) return new Response("Not found", { status: r.status });
  const buf = await r.arrayBuffer();
  try {
    const first = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12), additionalData: new TextEncoder().encode(rel) }, key, buf.slice(12));
    const plain = await resolveMemberArchive(rel, key, first);
    const ext = (rel.split(".").pop() || "").toLowerCase();
    const res = new Response(plain, { headers: { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": "no-store",
      "Accept-Ranges": "bytes", "Content-Length": String(plain.byteLength) } });
    if (fp || search) cache.put(ckey, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    return new Response("Could not decrypt", { status: 403 });
  }
}

// Media elements seek with byte-range requests. Answer them from the decrypted body (206 + Content-Range); a request
// without a Range header gets the full response unchanged. Only single "bytes=a-b", "bytes=a-" and "bytes=-n" ranges.
async function ranged(res, range) {
  const m = range && res.status === 200 ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (!m || (m[1] === "" && m[2] === "")) return res;
  const buf = await res.arrayBuffer(), n = buf.byteLength;
  const a = m[1] === "" ? Math.max(0, n - Number(m[2])) : Number(m[1]);
  const b = m[1] === "" || m[2] === "" ? n - 1 : Math.min(Number(m[2]), n - 1);
  if (!(a <= b && a < n)) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + n } });
  return new Response(buf.slice(a, b + 1), { status: 206, headers: { "Content-Type": res.headers.get("Content-Type") || "application/octet-stream",
    "Content-Range": "bytes " + a + "-" + b + "/" + n, "Content-Length": String(b - a + 1), "Accept-Ranges": "bytes", "Cache-Control": "no-store" } });
}
