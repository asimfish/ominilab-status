import { readWorkcellGeometry } from "./f3-geometry.js";
import * as THREE from "three";

const palette = {
  Cube: 0x5b99c6,
  Sphere: 0xfaaf5d,
  Cylinder: 0x61b591,
  none: 0x8f9bdf,
  convexHull: 0xe3bf63,
  convexDecomposition: 0xc389bc,
};

// The renderer's wireframe index expands every triangle into six line
// indices. BatchedMesh retains triangle offsets for each draw, so feeding
// those offsets to the expanded index can connect unrelated shapes. Draw
// the original triangles and select just their edges in the fragment shader.
function collisionMaterial() {
  const material = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  material.userData.overlay = { value: false };
  material.onBeforeCompile = shader => {
    shader.uniforms.f3Overlay = material.userData.overlay;
    shader.vertexShader = "varying vec3 f3Bary;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      int corner = gl_VertexID % 3;
      f3Bary = vec3(corner == 0, corner == 1, corner == 2);`,
    );
    shader.fragmentShader = "uniform bool f3Overlay;\nvarying vec3 f3Bary;\n" + shader.fragmentShader.replace(
      "#include <clipping_planes_fragment>",
      `#include <clipping_planes_fragment>
      if (f3Overlay) {
        vec3 edges = smoothstep(vec3(0.0), max(vec3(0.000001), fwidth(f3Bary)) * 0.95, f3Bary);
        if (min(edges.x, min(edges.y, edges.z)) > 0.62) discard;
      }`,
    );
  };
  return material;
}

export async function loadColliders(base, identity, dynamicOwners, files = {}) {
  async function request(name) {
    const r = await fetch(new URL(files[name] || name, base));
    if (!r.ok) throw Error("无法载入碰撞体 " + r.status);
    return r;
  }
  const [info, bytes] = await Promise.all([
    request("colliders.json").then(r => r.json()),
    files.collisionParts
      ? readWorkcellGeometry(base, files.collisionParts)
      : request("colliders.bin.gz").then(r => new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),
  ]);
  if (identity !== info.physical_identity || bytes.byteLength !== info.bytes)
    throw Error("碰撞场景签名不一致");
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== info.sha256) throw Error("碰撞数据校验失败");
  const uint = ([o, n]) => new Uint32Array(bytes, o, n);
  const floats = ([o, n]) => new Float32Array(bytes, o, n);
  const geometries = info.shapes.map((sh) => {
    let g;
    switch (sh.kind) {
      case "Cube":
        g = new THREE.BoxGeometry();
        break;
      case "Cylinder":
        g = new THREE.CylinderGeometry(1, 1, 1, 10);
        break;
      case "Sphere":
        g = new THREE.SphereGeometry(1, 10, 8);
        break;
      default:
        g = new THREE.BufferGeometry();
        g.setAttribute(
          "position",
          new THREE.BufferAttribute(floats(sh.points), 3),
        );
        g.setIndex(new THREE.BufferAttribute(uint(sh.faces), 1));
        g.computeVertexNormals();
    }
    g.deleteAttribute("uv");
    return g;
  });
  const indices = geometries.reduce((s, g) => s + g.index.count, 0);
  const mesh = new THREE.BatchedMesh(
    info.count,
    indices,
    0,
    collisionMaterial(),
  );
  mesh.sortObjects = false;
  mesh.perObjectFrustumCulled = false;
  mesh.frustumCulled = false;
  const instances = [],
    moving = new Map(),
    local = new THREE.Matrix4(),
    matrix = new THREE.Matrix4();
  const partColors = info.owners.map((_, i) =>
    new THREE.Color().setHSL((i * 0.618) % 1, 0.55, 0.52),
  );
  for (const [i, sh] of info.shapes.entries()) {
    const g = geometries[i].toNonIndexed(),
      group = mesh.addGeometry(g);
    geometries[i].dispose();
    geometries[i] = null;
    g.dispose();
    const owners = uint(sh.owners),
      transforms = floats(sh.transforms);
    const color = new THREE.Color(palette[sh.kind]);
    for (let j = 0; j < owners.length; j++) {
      const instance = mesh.addInstance(group),
        owner = owners[j],
        path = info.owners[owner];
      local.fromArray(transforms, 16 * j);
      mesh.setMatrixAt(instance, local);
      instances.push({ instance, owner, path, color, kind: sh.kind });
      if (dynamicOwners.has(path)) {
        if (!moving.has(path)) moving.set(path, []);
        moving.get(path).push([instance, local.clone()]);
      }
    }
  }
  if (instances.length !== info.count) throw Error("碰撞体数量不符");
  return {
    mesh,
    count: info.count,
    style(mode, by, visible) {
      mesh.visible = mode === "col" || mode === "both";
      if (!mesh.visible) return;
      mesh.material.userData.overlay.value = mode === "both";
      for (const row of instances) {
        mesh.setVisibleAt(row.instance, visible(row.path));
        mesh.setColorAt(
          row.instance,
          by === "part" ? partColors[row.owner] : row.color,
        );
      }
    },
    move(path, delta) {
      for (const [idx, rest] of moving.get(path) || [])
        mesh.setMatrixAt(idx, matrix.multiplyMatrices(delta, rest));
    },
  };
}
