import * as THREE from "three";
import { OrbitControls } from "./vendor/three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "./vendor/three/addons/loaders/GLTFLoader.js";

import { navigation } from "./viewer3d.js";
import { readWorkcellGeometry } from "./f3-geometry.js";
import { loadColliders } from "./f3-collisions.js";

export async function mount(host, onPick, roomRelUrl = "assets/f3-room/", isCurrent = () => true, files = {}) {
  const base = new URL(roomRelUrl, document.baseURI);
  const [model, metadata] = await Promise.all([
    files.visualParts
      ? readWorkcellGeometry(base, files.visualParts).then(bytes => new GLTFLoader().parseAsync(bytes, base.href))
      : new GLTFLoader().loadAsync(new URL(files["room.glb"] || "room.glb", base).href),
    fetch(new URL("room.json", base)).then((r) => {
      if (!r.ok) throw Error("无法读取 USD 索引");
      return r.json();
    }),
  ]);
  if (!isCurrent()) return null;
  const isV2 = metadata.schema === 2;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  host.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(model.scene);
  const camera = new THREE.PerspectiveCamera(39, 1, 0.025, 140);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 0.12;
  controls.maxDistance = 55;
  controls.maxPolarAngle = Math.PI * 0.91;
  controls.enableDamping = false;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8f88, 1.65));
  const light = new THREE.DirectionalLight(0xfff1d7, 2.4);
  light.position.set(-3, -6, 13);
  scene.add(light);
  const fill = new THREE.DirectionalLight(0xcce1ff, 0.95);
  fill.position.set(5, 7, 7);
  scene.add(fill);

  const objects = new Map(),
    enclosure = [];
  let showShell = false,
    showPath = true;
  const shellPattern =
    /^\/World\/Room\/(Walls|Ceiling|Doors|Partitions|Raceway|Skirting)(\/|$)/;
  model.scene.traverse((o) => {
    const path = metadata.objects[o.name];
    if (!path) return;
    objects.set(path, o);
    o.userData.usd = path;
    if (o.isMesh) {
      if (!o.geometry.getAttribute("normal")) o.geometry.computeVertexNormals();
      if (o.material.isMeshStandardMaterial) {
        o.material.metalness = 0.08;
        o.material.roughness = 0.78;
      }
    }
    if (shellPattern.test(path)) {
      enclosure.push(o);
      o.visible = false;
    }
  });

  const rootPath = isV2 ? metadata.robot_root : metadata.joints[0].ends[0];
  const dynamicBodies = isV2 ? metadata.dynamic_bodies || [] : [];
  const rest = new Map(
    Object.entries(metadata.poses).map(([k, v]) => [
      k,
      new THREE.Matrix4().fromArray(v),
    ]),
  );
  const inverses = new Map([...rest].map(([k, v]) => [k, v.clone().invert()]));

  function transformXyzw(frame) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(frame[0], frame[1], frame[2]),
      new THREE.Quaternion(frame[3], frame[4], frame[5], frame[6]),
      new THREE.Vector3(1, 1, 1),
    );
  }
  function transformWxyz(frame) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(frame[0], frame[1], frame[2]),
      new THREE.Quaternion(frame[4], frame[5], frame[6], frame[3]),
      new THREE.Vector3(1, 1, 1),
    );
  }

  const joints = metadata.joints.map((j) => ({
    ...j,
    a: transformXyzw(j.frames[0]),
    b: transformXyzw(j.frames[1]).invert(),
    vector: new THREE.Vector3(
      ...({ X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[j.axis] || [0, 0, 1]),
    ),
    index: isV2
      ? j.dof_index
      : j.name.includes("finger_joint")
        ? 6 + Number(j.name.at(-1))
        : Number(j.name.replace("fr3_joint", "")) - 1,
  }));

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(isV2 ? 0.032 : 0.012, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xf0ab39 }),
  );
  scene.add(marker);
  const line = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x00865d, depthTest: false }),
  );
  line.renderOrder = 2;
  scene.add(line);

  let cachedFrames,
    lastFrame = null,
    lo = -1,
    hi = -1,
    activePoints = [],
    disposed = false,
    rafId = 0;
  let pending = false;

  function render() {
    if (pending || disposed) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!disposed && host.clientWidth && host.clientHeight)
        renderer.render(scene, camera);
    });
  }
  function resize() {
    if (disposed || !host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    render();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  controls.addEventListener("change", render);

  function focus(which) {
    scopeFocus = which;
    if (which === "room") {
      if (isV2 && metadata.bounds) {
        const mn = new THREE.Vector3(...metadata.bounds.min);
        const mx = new THREE.Vector3(...metadata.bounds.max);
        const center = mn.clone().add(mx).multiplyScalar(0.5);
        center.z = Math.min(1.0, Math.max(0.4, center.z * 0.45));
        const span = mx.clone().sub(mn).length();
        controls.target.copy(center);
        camera.position.set(
          center.x + span * 0.46,
          center.y - span * 0.62,
          Math.max(8.5, span * 0.56),
        );
      } else {
        controls.target.set(0, 0, 0.5);
        camera.position.set(12, -15, 13);
      }
    } else {
      if (cachedFrames && hi >= lo) {
        if (isV2) {
          const cur = lastFrame || cachedFrames[lo];
          const center = new THREE.Vector3(cur.base[0], cur.base[1], 1.02);
          const dx = center.x > 0.5 ? -2.05 : 2.05;
          const dy = center.y > 0.5 ? -2.25 : 2.25;
          controls.target.copy(center);
          camera.position.copy(center).add(new THREE.Vector3(dx, dy, 1.85));
        } else {
          const middle = new THREE.Box3()
            .setFromPoints(
              cachedFrames
                .slice(lo, hi + 1)
                .map((f) => new THREE.Vector3(...f.sample.slice(0, 3))),
            )
            .getCenter(new THREE.Vector3());
          controls.target.copy(middle);
          controls.target.z += 0.1;
          camera.position
            .copy(controls.target)
            .add(new THREE.Vector3(1.3, -1.42, 1.05));
        }
      } else {
        const def = metadata.focus_default || [2.52, -2.18, 1.03];
        controls.target.set(...def);
        camera.position
          .copy(controls.target)
          .add(
            isV2
              ? new THREE.Vector3(2.2, -2.4, 2.2)
              : new THREE.Vector3(1.3, -1.42, 1.05),
          );
      }
    }
    controls.update();
    render();
  }

  let scopeFocus = "work",
    layer = "model",
    by = "type",
    showRobot = true;
  let colliders, colliderPromise;
  const shellPaths = new Set(enclosure.map((o) => o.userData.usd));
  const robotPrefix = metadata.robot_prefix || "/World/Lab/Robots/";
  const robotPath = (path) =>
    isV2
      ? path.startsWith(robotPrefix)
      : path.startsWith("/World/Lab/Robots/") &&
        !path.includes("/OpenBalance") &&
        path !== metadata.sample;
  const allowed = (path) =>
    (showShell || !shellPattern.test(path)) && (showRobot || !robotPath(path));

  function applyLayers() {
    for (const [path, obj] of objects)
      obj.visible =
        allowed(path) &&
        layer !== "col" &&
        (layer !== "active" || rest.has(path));
    colliders?.style(layer, by, allowed);
    host.dataset.layer = layer;
    render();
  }

  async function display(next, colors) {
    layer = next;
    by = colors;
    if (["col", "both"].includes(layer) && !colliders) {
      if (!colliderPromise)
        colliderPromise = loadColliders(
          base,
          metadata.physical_identity,
          new Set(rest.keys()),
          files,
        )
          .then((result) => {
            if (disposed) return result;
            colliders = result;
            for (const [p, obj] of objects)
              if (rest.has(p)) result.move(p, obj.matrix);
            scene.add(result.mesh);
            host.dataset.colliders = String(result.count);
            return result;
          })
          .catch((e) => {
            colliderPromise = null;
            throw e;
          });
      await colliderPromise;
    }
    applyLayers();
    return colliders?.count || 0;
  }

  const pickable = () => [...objects.values()].filter((o) => o.visible);
  const nav = navigation(
    host,
    camera,
    controls,
    renderer,
    pickable,
    () => Math.max(0.3, camera.position.distanceTo(controls.target) * 0.65),
    () => focus(scopeFocus),
  );
  let prev = performance.now();
  function animate(now) {
    if (disposed) return;
    if (host.clientHeight && host.clientWidth)
      nav.tick(Math.min(0.08, (now - prev) / 1000));
    prev = now;
    rafId = requestAnimationFrame(animate);
  }
  rafId = requestAnimationFrame(animate);

  function locate(path) {
    const obj = objects.get(path);
    if (!obj) return;
    const bounds = new THREE.Box3().setFromObject(obj);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new THREE.Vector3());
    const direction = camera.position.clone().sub(controls.target).normalize();
    controls.target.copy(center);
    camera.position
      .copy(center)
      .addScaledVector(
        direction,
        Math.max(0.3, bounds.getSize(new THREE.Vector3()).length() * 1.45),
      );
    controls.update();
    render();
    onPick(path);
  }

  const ray = new THREE.Raycaster();
  let pointerStart;
  const onDown = (e) => {
    pointerStart = [e.clientX, e.clientY];
  };
  const onUp = (e) => {
    if (
      !pointerStart ||
      Math.hypot(e.clientX - pointerStart[0], e.clientY - pointerStart[1]) > 4
    )
      return;
    const b = host.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        1 - ((e.clientY - b.top) / b.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(
      [...objects.values()].filter((o) =>
        layer === "col" ? allowed(o.userData.usd) : o.visible,
      ),
      false,
    )[0];
    if (hit)
      onPick(
        hit.object.userData.usd +
          " · " +
          hit.point
            .toArray()
            .map((v) => v.toFixed(3))
            .join(", ") +
          " m",
      );
  };
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointerup", onUp);

  function move(path, pose) {
    const obj = objects.get(path);
    if (!obj) return;
    const inv = inverses.get(path);
    if (!inv) return;
    obj.matrixAutoUpdate = false;
    obj.matrix.multiplyMatrices(pose, inv);
    obj.matrixWorldNeedsUpdate = true;
    colliders?.move(path, obj.matrix);
  }

  focus("work");
  resize();

  return {
    schema: metadata.schema || 1,
    roomUrl: roomRelUrl,
    identity: metadata.physical_identity,
    paths: [...objects.keys()].sort(),
    tunableCount: isV2 ? (metadata.tunable_joints || []).length : 7,
    convexDecompCount: isV2 ? metadata.convex_decomposition_meshes || 0 : 7,
    display,
    locate,
    attachMeasurements(group) {
      if (disposed) return;
      scene.add(group);
      render();
      return render;
    },
    toggleRobot() {
      showRobot = !showRobot;
      applyLayers();
      return showRobot;
    },
    focus,
    limits(i) {
      const v = joints.find((j) => j.index === i)?.limits;
      return v?.length === 2 && v.every(Number.isFinite)
        ? v
        : [-Math.PI, Math.PI];
    },
    toggleShell() {
      showShell = !showShell;
      applyLayers();
      return showShell;
    },
    togglePath() {
      showPath = !showPath;
      line.visible = showPath;
      render();
      return showPath;
    },
    trail(frames, start, end) {
      host.dataset.interval = start + "-" + end;
      if (frames === cachedFrames && lo === start && hi === end) return;
      cachedFrames = frames;
      lo = start;
      hi = end;
      const slice = frames.slice(start, end + 1);
      let pts;
      if (isV2) {
        const basePts = slice.map(
          (f) => new THREE.Vector3(f.base[0], f.base[1], f.base[2] + 0.14),
        );
        const baseBox = new THREE.Box3().setFromPoints(basePts);
        const baseSpan = baseBox.getSize(new THREE.Vector3()).length();
        pts = basePts;
        if (baseSpan < 0.2 && dynamicBodies.length && slice[0]?.bodies?.length) {
          let bestIdx = -1,
            bestSpan = 0.03;
          for (const bi of metadata.body_indices || slice[0].bodies.keys()) {
            const bPts = slice.map(
              (f) =>
                new THREE.Vector3(
                  f.bodies[bi][0],
                  f.bodies[bi][1],
                  f.bodies[bi][2],
                ),
            );
            const sp = new THREE.Box3()
              .setFromPoints(bPts)
              .getSize(new THREE.Vector3())
              .length();
            if (sp > bestSpan) {
              bestSpan = sp;
              bestIdx = bi;
            }
          }
          if (bestIdx >= 0) {
            pts = slice.map(
              (f) =>
                new THREE.Vector3(
                  f.bodies[bestIdx][0],
                  f.bodies[bestIdx][1],
                  f.bodies[bestIdx][2],
                ),
            );
          }
        }
        activePoints = [
          ...pts,
          ...slice.map((f) => new THREE.Vector3(f.base[0], f.base[1], 0.95)),
        ];
      } else {
        pts = slice.map((f) => new THREE.Vector3(...f.sample.slice(0, 3)));
        activePoints = pts;
      }
      line.geometry.dispose();
      line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      render();
    },
    update(frame, edits) {
      lastFrame = frame;
      const poses = new Map();
      if (isV2) {
        const basePose = transformXyzw(frame.base);
        poses.set(rootPath, basePose);
        move(rootPath, basePose);
      } else {
        poses.set(rootPath, rest.get(rootPath));
      }
      for (const j of joints) {
        const parentPose = poses.get(j.ends[0]);
        if (!parentPose) continue;
        const action = new THREE.Matrix4();
        if (j.index !== null && j.index !== undefined) {
          const val = edits[j.index] ?? frame.q[j.index] ?? 0;
          if (j.type === "PhysicsRevoluteJoint")
            action.makeRotationAxis(j.vector, val);
          else if (j.type === "PhysicsPrismaticJoint")
            action.makeTranslation(
              j.vector.x * val,
              j.vector.y * val,
              j.vector.z * val,
            );
        }
        const pose = parentPose
          .clone()
          .multiply(j.a)
          .multiply(action)
          .multiply(j.b);
        poses.set(j.ends[1], pose);
        move(j.ends[1], pose);
      }
      if (isV2) {
        const arr = frame.bodies || [];
        for (let i = 0; i < dynamicBodies.length && i < arr.length; i++) {
          move(dynamicBodies[i], transformXyzw(arr[metadata.body_indices?.[i] ?? i]));
        }
        marker.position.set(frame.base[0], frame.base[1], frame.base[2] + 0.16);
      } else {
        const [x, y, z] = frame.sample;
        move(metadata.sample, transformWxyz(frame.sample));
        marker.position.set(x, y, z);
      }
      render();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerup", onUp);
      nav.dispose();
      controls.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
      delete host.dataset.colliders;
      delete host.dataset.layer;
      delete host.dataset.scope;
      delete host.dataset.interval;
    },
  };
}
