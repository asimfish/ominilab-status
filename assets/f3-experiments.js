(async function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const defaultCameraNames = ["全室", "工位", "秤盘", "腕部"];
  const stages = {
    setup: "准备与归零",
    pickup: "抓取样品",
    load: "放置上秤",
    measure: "称量与打印",
    retrieve: "从秤盘取样",
    return: "归还样品",
    finish: "收尾核验",
    cabinet_open: "开柜准备",
    prep_water_ab: "取水配 A/B",
    dose_vitc_a: "A 杯加维 C",
    dose_lugol_a: "A 杯加碘液",
    dose_h2o2_b: "B 杯加过氧化氢",
    dose_starch_b: "B 杯加淀粉",
    cabinet_close: "归还与关柜",
    beaker_a_stir: "A 杯上台搅拌",
    transfer_mix_b: "B 杯倾倒混合",
    observe_clock_stop: "变蓝计时收尾",
    room01_fetch: "ROOM01 领料",
    sg01_beaker_stir: "SG01 烧杯搅拌",
    sg02_citric_acid: "SG02 柠檬酸",
    sg03_li_mn_salts: "SG03 锂锰盐",
    sg04_ammonia_ph: "SG04 氨水调 pH",
    sg05_heat_gel: "SG05 加热溶胶",
    room02_return: "ROOM02 归柜",
    sg06_oven_dry: "SG06 干燥箱",
    sg07_grind_xerogel: "SG07 研磨干胶",
    sg08_load_crucible: "SG08 转入坩埚",
    sg09_furnace_calcine: "SG09 高温煅烧",
    room03_closeout: "ROOM03 归位",
  };
  const repo = "https://github.com/asimfish/ominilab-status-src";
  const format = (n) => Number(n).toLocaleString("en-US");
  const shortTitles = {
    iodine_clock_c28: "维生素 C 碘钟（多工位）",
    solgel_limn2o4: "溶胶-凝胶 LiMn₂O₄（7 工位）",
  };
  const stageZh = {
    SGC4_FETCH: "领料段",
    SGC4_SYNTH: "配液段",
    SGC4_LOW: "低温段",
    SGC4_RETURN: "归柜段",
    SGC4_HEAT: "干燥研磨段",
    SGC4_RIM: "煅烧段",
    SGC4_RETRIEVE4: "收尾段",
  };
  const verdicts = {
    pass: ["通过", "✓"],
    fail: ["未通过", "✕"],
    mixed: ["部分通过", "◐"],
    not_run: ["未验证", "·"],
    unsupported: ["暂不可冷启动", "·"],
  };
  const modes = {
    single: "单段冷启动",
    chain: "跨阶段接缝续跑",
    continuation: "由前一子场景接续",
  };
  const mm = (v) =>
    v == null ? "—" : (v < 10 ? v.toFixed(3) : v.toFixed(1)) + " mm";
  const megabytes = (n) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + " MB";
  const codeOf = (scene) =>
    ((stages[scene.id] || "").match(/^(ROOM\d+|SG\d+)/) || [])[1] || "";
  const nameOf = (scene) =>
    (stages[scene.id] || scene.title).replace(/^(ROOM\d+|SG\d+)\s*/, "");
  const descOf = (scene) =>
    scene.title.replace(/^(ROOM\d+|SG\d+)\s*·\s*/, "");
  function badge(v, parent, short = false) {
    const status = verdicts[v.status] ? v.status : "not_run";
    const [label, icon] = verdicts[status];
    const el = node("span", undefined, parent);
    el.className = "vbadge v-" + status;
    node("i", icon, el).setAttribute("aria-hidden", "true");
    node(
      "span",
      short || status === "unsupported" ? label : "冷启动" + label,
      el,
    );
    return el;
  }
  function syncTheme() {
    let t = null;
    try {
      t = localStorage.getItem("theme");
    } catch {}
    if (t === "light" || t === "dark")
      document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
  }
  syncTheme();
  addEventListener("storage", (e) => {
    if (e.key === "theme") {
      syncTheme();
      if (data) trend();
    }
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.(
    "change",
    () => data && trend(),
  );
  function node(tag, text, parent) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (parent) parent.append(el);
    return el;
  }
  function pressed(el, on) {
    el.setAttribute("aria-pressed", String(on));
  }
  async function json(url) {
    const r = await fetch(url);
    if (!r.ok) throw Error("HTTP " + r.status);
    return r.json();
  }
  let catalog,
    exp,
    data,
    scope,
    cam = 0,
    mode = "replay",
    focus = "room",
    appliedFocus = null,
    ix = 0,
    start = 0,
    end = 0,
    active,
    version = 0,
    renderId = 0,
    timer = null,
    until = null,
    world = null,
    worldPromise = null,
    worldRoomUrl = null,
    edited = {};
  const images = new Map();
  const clip = $("clip");
  const embedded =
    parent !== window &&
    new URLSearchParams(location.search).get("panel") === "1";
  let videos,
    clipKey,
    layerRevision = 0;
  if (embedded) {
    document.body.classList.add("f3-embedded");
    new ResizeObserver(() =>
      parent.postMessage(
        { type: "f3-height", height: document.body.offsetHeight },
        location.origin,
      ),
    ).observe(document.body);
  }
  const isComplex = () => data?.kind === "complex_multistation";
  const roomUrlFor = (item) => item?.studio?.room || "assets/f3-room/";
  const cameraLabels = () =>
    data?.camera_labels || (data?.cameras?.length === 1 ? ["多机位合成实录"] : defaultCameraNames);
  function mediaUrl(file) {
    return new URL(file, new URL(exp.studio.videos, document.baseURI)).href;
  }
  function sceneShort(scene) {
    return stages[scene.id] || scene.title;
  }
  function renderGallery() {
    const gallery = $("scene-gallery");
    gallery.replaceChildren();
    $("gallery-count").textContent = exp.scenes.length + " 段 · 按实验顺序";
    for (const scene of exp.scenes) {
      const media = videos.scopes[scene.id];
      const card = node("article", undefined, gallery);
      card.className = "scene-card";
      card.dataset.scene = scene.id;
      const poster = node("button", undefined, card);
      poster.className = "poster";
      poster.setAttribute("aria-label", "播放视频 · " + scene.title);
      const img = node("img", undefined, poster);
      img.src = mediaUrl(media.poster);
      img.alt = "";
      img.loading = "lazy";
      node(
        "i",
        "▶  " + (media.end_s - media.start_s).toFixed(1) + " s",
        poster,
      );
      const info = node("div", undefined, card);
      info.className = "card-info";
      const head = node("div", undefined, info);
      head.className = "card-head";
      if (codeOf(scene)) node("span", codeOf(scene), head).className = "card-code";
      node("h3", nameOf(scene), head);
      if (descOf(scene) !== nameOf(scene))
        node("p", descOf(scene), info).className = "card-desc";
      const chips = node("div", undefined, info);
      chips.className = "chips";
      node("span", scene.tasks.length + " 项任务", chips);
      if (scene.stations?.length) {
        const st = node("span", scene.stations.length + " 个工位", chips);
        st.title = "工位：" + scene.stations.join(" / ");
      }
      if (scene.verification && scene.verification.status !== "unsupported") {
        const b = badge(scene.verification, chips);
        b.title = verifyNote(scene.verification, true) || "";
      } else if (scene.entry_snapshot) node("span", "含入口快照", chips);
      const actions = node("div", undefined, info);
      actions.className = "card-actions";
      function open(view) {
        selectScene(scene.id, undefined, true, view);
        $("monitor-title").scrollIntoView({ block: "start" });
        if (view === "video")
          clip.play().catch((e) => {
            if (e.name !== "AbortError") showError("请点击播放器开始播放");
          });
      }
      poster.onclick = () => open("video");
      node("button", "播放视频", actions).onclick = poster.onclick;
      node("button", "在线 3D", actions).onclick = () => open("debug");
    }
  }
  function verifyNote(v, withHung = false) {
    const parts = [];
    if (v.first_fail)
      parts.push(
        v.first_fail.row + " " + v.first_fail.skill + " · " + v.first_fail.code,
      );
    if (v.cause) parts.push(v.cause);
    if (v.seams?.length)
      parts.push(
        "接缝 " +
          v.seams
            .map(
              (s) =>
                s.row +
                (s.base_mm != null
                  ? "（与原链接缝入口差：底盘 " +
                    mm(s.base_mm) +
                    (s.body_max_mm != null
                      ? "，物体最大 " + mm(s.body_max_mm)
                      : "") +
                    "）"
                  : ""),
            )
            .join("、"),
      );
    if (v.mode === "continuation")
      parts.push("ZIP 不含入口快照，从前一子场景入口接续运行（执行行含前一子场景）");
    if (withHung && v.hung) parts.push(hungNote(v));
    return parts.join("；");
  }
  const hungNote = (v) =>
    "Isaac 并发启动卡死 " + v.hung + " 次（运行未开始），错峰后重跑";
  function renderVerify() {
    const ver = exp.verification;
    $("verify").hidden = !ver;
    $("verify-jump").hidden = !ver;
    if (!ver) return;
    const counts = ver.counts || {};
    const total = exp.scenes.length;
    $("verify-count").replaceChildren();
    for (const k of ["pass", "mixed", "fail", "not_run", "unsupported"]) {
      if (!counts[k]) continue;
      const chip = node("span", undefined, $("verify-count"));
      chip.className = "vcount v-" + k;
      node("b", counts[k] + (k === "pass" ? " / " + total : ""), chip);
      node("span", verdicts[k][0], chip);
    }
    $("verify-method").textContent = ver.method;
    const notes = $("verify-notes");
    notes.replaceChildren();
    for (const [label, text] of [
      ["后续", ver.finding],
      ["确定性", ver.determinism],
    ])
      if (text) {
        const p = node("p", undefined, notes);
        node("b", label, p);
        p.append(text);
      }
    const scene = scopeScene(),
      v = scene?.verification;
    const detail = $("verify-detail");
    detail.replaceChildren();
    detail.hidden = !(v && v.checks);
    detail.dataset.v = v?.status || "";
    if (v && v.checks) {
      const top = node("div", undefined, detail);
      top.className = "vd-head";
      node("h3", sceneShort(scene), top);
      badge(v, top);
      node(
        "span",
        [
          modes[v.mode],
          v.rows ? v.rows[0] + "/" + v.rows[1] + " 行" : null,
          v.wall_s ? "墙钟 " + Math.round(v.wall_s / 60) + " min" : null,
          v.deterministic
            ? v.attempts + " 次运行逐行一致"
            : v.attempts > 1
              ? v.attempts + " 次运行"
              : null,
        ]
          .filter(Boolean)
          .join(" · "),
        top,
      ).className = "vd-meta";
      const list = node("ul", undefined, detail);
      list.className = "vd-checks";
      for (const c of v.checks) {
        const li = node("li", undefined, list);
        li.className = c.ok ? "ok" : "bad";
        node("i", c.ok ? "✓" : "✕", li).setAttribute("aria-hidden", "true");
        node("span", c.label + (c.ok ? "" : "（未满足）"), li);
      }
      const nums = node("dl", undefined, detail);
      nums.className = "vd-nums";
      for (const [k, val] of [
        ["入口还原误差", mm(v.post_restore_mm)],
        ["出口底盘误差", mm(v.end_base_mm)],
        ["被搬运物体出口最大误差", mm(v.body_end_max_mm)],
      ]) {
        node("dt", k, nums);
        node("dd", val, nums);
      }
      const note = verifyNote(v);
      if (note) node("p", note, detail).className = "vd-note";
      if (v.hung) node("p", hungNote(v), detail).className = "vd-aside";
    }
    const rows = $("verify-rows");
    rows.replaceChildren();
    const tableUseful = exp.scenes.some(
      (s) => s.verification && s.verification.status !== "unsupported",
    );
    $("verify-table").hidden = !tableUseful;
    if (!tableUseful) return;
    exp.scenes.forEach((s, i) => {
      const sv = s.verification || { status: "not_run" };
      const tr = node("tr", undefined, rows);
      tr.setAttribute("aria-current", String(s.id === scope));
      const name = node("button", undefined, node("td", undefined, tr));
      node("span", String(i + 1).padStart(2, "0"), name).className = "num";
      node("span", sceneShort(s), name);
      name.onclick = () => {
        selectScene(s.id);
        $("verify").scrollIntoView({ block: "start" });
      };
      node("td", modes[sv.mode] || "—", tr);
      badge(sv, node("td", undefined, tr), true);
      for (const [label, value] of [
        ["执行行", sv.rows ? sv.rows[0] + "/" + sv.rows[1] : "—"],
        ["入口还原", mm(sv.post_restore_mm)],
        ["出口底盘", mm(sv.end_base_mm)],
        ["物体出口最大", mm(sv.body_end_max_mm)],
      ]) {
        const td = node("td", value, tr);
        td.className = "n";
        td.dataset.label = label;
      }
      const why = node("td", verifyNote(sv) || (sv.hung ? "" : "—"), tr);
      why.className = "why";
      if (sv.hung) node("small", hungNote(sv), why);
    });
  }
  function selectMedia() {
    const m = videos.scopes[scope];
    const label =
      scope === "all" ? "完整实验" : stages[scope] || scopeScene().title;
    $("monitor-title").textContent = label;
    $("scope-debug").textContent =
      "在线调试" + (scope === "all" ? "完整场景" : "此子场景") + " ↗";
    $("clip-name").textContent =
      label + (isComplex() ? " · 原生多视角同步视频" : " · 四机位同步视频");
    $("clip-caption").textContent =
      (isComplex()
        ? (data.telemetry_meta?.room_label || data.room) + "　·　原生视频 "
        : "全室 / 工位 / 秤盘 / 腕部　·　原生 ") +
      m.start_s.toFixed(2) +
      "–" +
      m.end_s.toFixed(2) +
      " s";
    $("clip-save").href = mediaUrl(m.file);
    $("clip-save").download = exp.id + "-" + scope + ".mp4";
    for (const card of $("scene-gallery").children)
      card.setAttribute("aria-current", String(card.dataset.scene === scope));
    if (clipKey === $("clip-save").href) return;
    clipKey = $("clip-save").href;
    clip.poster = mediaUrl(m.poster);
    clip.src = clipKey;
    clip.load();
  }
  function seekClip() {
    if (!clip.readyState || clip.currentSrc !== clipKey) return;
    const t = Math.max(0, data.frames[ix].t - data.frames[start].t);
    if (Math.abs(clip.currentTime - t) > 0.002) clip.currentTime = t;
  }
  function followVideo() {
    if (
      mode !== "video" ||
      !data ||
      !clip.readyState ||
      clip.currentSrc !== clipKey
    )
      return;
    const t = clip.currentTime + data.frames[start].t + 0.00055;
    let lo = start,
      hi = end;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (data.frames[mid].t <= t) lo = mid;
      else hi = mid - 1;
    }
    if (ix !== lo) {
      ix = lo;
      edited = {};
      draw();
    }
  }
  clip.addEventListener("loadedmetadata", () => {
    if (data) seekClip();
  });
  clip.addEventListener("timeupdate", followVideo);
  clip.addEventListener("seeked", () => {
    followVideo();
    if (mode === "video" && exp) address();
  });
  clip.addEventListener("pause", () => {
    if (mode === "video" && exp && clip.currentSrc === clipKey) {
      followVideo();
      address();
    }
  });
  clip.addEventListener("error", () => {
    if (mode === "video" && clip.error)
      showError("视频读取失败 · " + clip.error.message);
  });

  const scopeScene = () => exp.scenes.find((s) => s.id === scope);
  const inScope = () =>
    data.tasks.filter((t) => scope === "all" || t.scene === scope);
  const taskLabel = (t) =>
    exp.scenes.flatMap((s) => s.tasks).find((k) => k.id === t.id)
      ?.instruction || t.id;
  const here = () =>
    data.tasks.find((t) => ix >= t.start && ix < t.start + t.count) ||
    data.tasks[0];
  function address(push = false) {
    const params = new URLSearchParams({
      experiment: exp.id,
      scene: scope,
      frame: String(ix),
      view: mode,
      camera: data.cameras[cam] || data.cameras[0],
    });
    if (mode === "debug") params.set("focus", focus);
    const url = new URL(location.href);
    url.hash = params.toString();
    if (embedded) {
      const home = new URL("index.html", document.baseURI);
      home.hash = "subtasks?" + params;
      $("share").href = home.href;
      parent.postMessage(
        { type: "f3-location", query: params.toString(), push },
        location.origin,
      );
      return;
    }
    if (url.href !== location.href)
      history[push ? "pushState" : "replaceState"](null, "", url);
    $("share").href = url.href;
  }
  function stop() {
    clip.pause();
    clearTimeout(timer);
    timer = null;
    until = null;
    $("play").textContent = "播放";
  }
  function tick() {
    if (ix >= end || ix === until) {
      const hit = ix === until;
      stop();
      if (hit) $("break-status").textContent = "已暂停在所选任务首帧";
      return;
    }
    const delay =
      ((data.frames[ix + 1].t - data.frames[ix].t) * 1000) /
      Number($("speed").value);
    timer = setTimeout(
      () => {
        setFrame(ix + 1);
        tick();
      },
      Math.max(12, Math.min(1200, delay)),
    );
  }
  function play(target = null) {
    stop();
    if (target === null && ix === end) setFrame(start);
    until = target;
    $("play").textContent = "暂停";
    tick();
  }
  function showError(text) {
    $("view-error").textContent = text;
    $("view-error").hidden = !text;
  }
  function sheet(url) {
    if (images.has(url)) return images.get(url);
    const im = new Image();
    im.src = url;
    const load = im
      .decode()
      .then(() => im)
      .catch((e) => {
        images.delete(url);
        throw e;
      });
    images.set(url, load);
    if (images.size > 5) images.delete(images.keys().next().value);
    return load;
  }
  function bundle(path) {
    return new URL(path, new URL(exp.studio.timeline, document.baseURI)).href;
  }
  async function renderPicture() {
    const token = ++renderId,
      frame = ix,
      camera = cam;
    const block = Math.floor(frame / data.block),
      tile = frame % data.block;
    try {
      const im = await sheet(bundle(data.sheets[block]));
      if (token !== renderId || mode !== "replay") return;
      const w = data.width,
        h = data.height;
      const pic = $("picture");
      if (pic.width !== w || pic.height !== h) {
        pic.width = w;
        pic.height = h;
      }
      const multiCam = data.cameras.length > 1;
      const sx = multiCam ? ((tile % 4) * 2 + (camera % 2)) * w : (tile % 4) * w;
      const sy = multiCam
        ? (Math.floor(tile / 4) * 2 + Math.floor(camera / 2)) * h
        : Math.floor(tile / 4) * h;
      pic.getContext("2d").drawImage(im, sx, sy, w, h, 0, 0, w, h);
      const strip = $("filmstrip");
      if (!multiCam) {
        strip.hidden = true;
        strip.replaceChildren();
        strip.dataset.camera = "single";
      } else {
        strip.hidden = false;
        const labels = cameraLabels();
        if (strip.dataset.camera !== String(camera)) {
          strip.replaceChildren();
          strip.dataset.camera = String(camera);
          labels.forEach((name, j) => {
            if (j === camera) return;
            const b = node("button", undefined, strip);
            b.setAttribute("aria-label", "切换到" + name + "机位");
            b.dataset.cam = j;
            const c = node("canvas", undefined, b);
            c.width = 160;
            c.height = 120;
            node("span", name, b);
            b.onclick = () => $("cameras").children[j].click();
          });
        }
        for (const b of strip.children) {
          const j = Number(b.dataset.cam),
            c = b.firstElementChild;
          c.getContext("2d").drawImage(
            im,
            ((tile % 4) * 2 + (j % 2)) * w,
            (Math.floor(tile / 4) * 2 + Math.floor(j / 2)) * h,
            w,
            h,
            0,
            0,
            160,
            120,
          );
        }
      }
      pic.dataset.frame = String(frame);
      pic.dataset.camera = data.cameras[camera] || data.cameras[0];
      showError("");
      if (timer && tile > 10 && data.sheets[block + 1])
        sheet(bundle(data.sheets[block + 1])).catch(() => {});
    } catch (e) {
      if (token === renderId && mode === "replay")
        showError("画面读取失败。可切换机位或重新载入。");
    }
  }
  function disposeWorld() {
    if (world) {
      world.dispose?.();
      world = null;
    }
    worldPromise = null;
    worldRoomUrl = null;
    layerRevision++;
    $("layer").value = "model";
    $("col-color").disabled = true;
    pressed($("robot"), true);
    pressed($("shell"), false);
    pressed($("path-toggle"), true);
    const pick = $("object-pick");
    while (pick.options.length > 1) pick.remove(1);
    $("picked").textContent = "";
    $("world-meta").textContent = "";
  }
  async function renderWorld() {
    const wantRoom = roomUrlFor(exp);
    if (worldRoomUrl && worldRoomUrl !== wantRoom) {
      disposeWorld();
    }
    if (!worldPromise) {
      worldRoomUrl = wantRoom;
      const roomTarget = wantRoom;
      worldPromise = import("./f3-debug.js")
        .then((m) =>
          m.mount(
            $("world"),
            (name) => {
              $("picked").textContent = "选中对象 · " + name;
              $("object-pick").value = name.split(" · ")[0];
            },
            roomTarget,
          ),
        )
        .catch((e) => {
          if (worldRoomUrl === roomTarget) {
            worldPromise = null;
            worldRoomUrl = null;
          }
          throw e;
        });
    }
    try {
      const mounted = await worldPromise;
      if (worldRoomUrl !== wantRoom) return;
      world = mounted;
      if (mode !== "debug") return;
      $("world-tools").inert = false;
      if (world.identity !== data.geometry)
        throw Error("三维场景和采集场景签名不一致");
      world.trail(data.frames, start, end);
      $("world").dataset.scope = exp.id + "/" + scope;
      if (!$("object-pick").options[1]) {
        for (const path of world.paths)
          node("option", path.replace("/World/", ""), $("object-pick")).value =
            path;
        $("world-meta").textContent =
          world.paths.length +
          " 个场景对象 · " +
          world.tunableCount +
          " 个可试调机械臂关节";
      }
      world.update(data.frames[ix], edited);
      if (appliedFocus !== focus) {
        world.focus(focus);
        appliedFocus = focus;
        for (const button of $("world-tools").querySelectorAll("[data-focus]"))
          pressed(button, button.dataset.focus === focus);
      }
      showError("");
    } catch (e) {
      if (mode === "debug") showError("三维场景加载失败 · " + e.message);
    }
  }
  function refreshAngle() {
    const j = Number($("joint").value) || 0;
    const limits = world?.limits(j) || [-3, 3];
    $("angle").min = limits[0];
    $("angle").max = limits[1];
    $("angle").value = edited[j] ?? data.frames[ix].q[j] ?? 0;
    $("angle-value").textContent =
      ((Number($("angle").value) * 180) / Math.PI).toFixed(1) + "°";
  }
  function setMode(v, push = false) {
    stop();
    mode = ["debug", "replay"].includes(v) ? v : "video";
    const debug = mode === "debug",
      replay = mode === "replay",
      film = mode === "video";
    $("world-tools").inert = debug && !world;
    for (const name of ["world", "world-tools", "pose-editor"])
      $(name).hidden = !debug;
    $("picture").hidden = !replay;
    $("filmstrip").hidden = !replay || (data?.cameras?.length || 0) <= 1;
    $("cameras").hidden = !replay;
    for (const name of ["clip", "clip-info"]) $(name).hidden = !film;
    for (const name of ["view-label", "view-scope", "transport"])
      $(name).hidden = film;
    pressed($("debug"), debug);
    pressed($("replay"), replay);
    pressed($("film"), film);
    if (film) seekClip();
    showError("");
    draw();
    address(push);
  }
  function trendValue(f) {
    if (isComplex()) {
      const field = data.telemetry_meta?.trend_field || "force_n";
      if (field === "force_n") return f.force_n ?? null;
      return f.metrics?.[field] ?? null;
    }
    return f.net == null ? null : f.net * (f.unit === "kg" ? 1000 : 1);
  }
  function trend() {
    const c = $("trend"),
      ctx = c.getContext("2d"),
      w = c.width,
      h = c.height;
    const frames = data.frames.slice(start, end + 1);
    const values = frames.map(trendValue).filter((v) => v !== null);
    const unit = isComplex() ? data.telemetry_meta?.trend_unit || "" : "g";
    const css = getComputedStyle(document.body),
      color = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    ctx.clearRect(0, 0, w, h);
    if (!values.length) {
      $("trend-span").value = "无有效示值";
      return;
    }
    const low = Math.min(...values),
      high = Math.max(...values),
      span = high - low || 1;
    const x = (i) => 6 + ((i - start) / Math.max(1, end - start)) * (w - 12),
      y = (v) => (high === low ? h / 2 : h - 9 - ((v - low) / span) * (h - 18));
    $("trend-span").value =
      low === high
        ? low.toFixed(1) + " " + unit
        : low.toFixed(1) + " ～ " + high.toFixed(1) + " " + unit;
    ctx.beginPath();
    ctx.strokeStyle = color("--trend-grid", "#dce6dd");
    ctx.lineWidth = 1;
    for (const a of [0.2, 0.5, 0.8]) {
      ctx.moveTo(0, a * h);
      ctx.lineTo(w, a * h);
    }
    ctx.stroke();
    ctx.beginPath();
    let pen = false;
    frames.forEach((f, i) => {
      const v = trendValue(f);
      if (v === null) {
        pen = false;
        return;
      }
      ctx[pen ? "lineTo" : "moveTo"](x(i + start), y(v));
      pen = true;
    });
    ctx.strokeStyle = color("--trend-line", "#238064");
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x(ix), 2);
    ctx.lineTo(x(ix), h - 2);
    ctx.strokeStyle = color("--trend-cursor", "#824d18");
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  function draw() {
    const frame = data.frames[ix],
      task = here(),
      id = task.id;
    const changed = active !== id;
    active = id;
    trend();
    for (const b of $("sequence").children) {
      b.classList.toggle("at-frame", b.dataset.scene === task.scene);
      b.style.setProperty(
        "--cursor",
        Math.max(
          0,
          Math.min(
            100,
            ((frame.t - Number(b.dataset.first)) /
              (Number(b.dataset.last) - Number(b.dataset.first) || 1)) *
              100,
          ),
        ) + "%",
      );
    }
    const camNames = cameraLabels();
    $("view-label").textContent =
      mode === "debug"
        ? "3D · USD 工程视图"
        : "CAM " +
          String(cam + 1).padStart(2, "0") +
          " / " +
          (camNames[cam] || camNames[0]);
    $("view-scope").textContent = stages[task.scene] || task.scene;
    $("seek").value = ix;
    $("time").value = frame.t.toFixed(2) + " s";

    let details;
    if (isComplex()) {
      const m = frame.metrics || {};
      $("primary-label").textContent =
        data.telemetry_meta?.primary_label || "工艺状态";
      $("trend-label").textContent =
        data.telemetry_meta?.trend_label || "遥测曲线";
      if (exp.id === "iodine_clock_c28") {
        $("reading").classList.add("compact-reading");
        $("reading").textContent =
          "A " +
          Number(m.beaker_a_ml || 0).toFixed(1) +
          " mL · B " +
          Number(m.beaker_b_ml || 0).toFixed(1) +
          " mL";
        $("balance-status").textContent =
          "A 杯颜色：" +
          (m.colour_a === "blue" ? "深蓝（碘钟终点）" : "无色透明") +
          " · 搅拌 " +
          (m.stirring ? m.stir_rpm + " rpm" : "停止") +
          (m.timer_s > 0 ? " · 计时 " + m.timer_s.toFixed(1) + " s" : "");
      } else {
        $("reading").classList.add("compact-reading");
        $("reading").textContent = m.phase || frame.station || "合成执行中";
        const parts = ["温度 " + (m.temp_c ?? 25) + " °C"];
        if (m.stir_rpm) parts.push("搅拌 " + m.stir_rpm + " rpm");
        if (m.ph != null) parts.push("pH " + m.ph);
        if (m.powder_g > 0) parts.push("干料 " + m.powder_g + " g");
        $("balance-status").textContent = parts.join(" · ");
      }
      details = [
        [
          "当前任务",
          frame.stage ? (stageZh[frame.stage] || frame.stage) + " · " + id : id,
        ],
        ["任务说明", taskLabel(task)],
        ["工位 / 执行臂", (frame.station || "—") + " / " + (frame.arm || "—")],
        [
          "物理步 / 仿真时刻",
          frame.tick + " / " + (frame.sim_t ?? frame.t).toFixed(2) + " s",
        ],
        ["指尖接触力峰值", Number(frame.force_n ?? 0).toFixed(2) + " N"],
        [
          "移动底盘位置 / m",
          frame.base
            .slice(0, 2)
            .map((v) => v.toFixed(2))
            .join(", "),
        ],
      ];
    } else {
      $("primary-label").textContent = "天平示值";
      $("trend-label").textContent = "净质量轨迹";
      $("reading").classList.remove("compact-reading");
      const reading =
        frame.net == null
          ? "—"
          : Number(frame.net).toLocaleString("en-US", {
              maximumFractionDigits: 3,
            });
      $("reading").replaceChildren(document.createTextNode(reading));
      node("small", frame.net == null ? "" : frame.unit, $("reading"));
      $("balance-status").textContent =
        frame.status === "OFF"
          ? "天平已关闭"
          : frame.stable
            ? "示值稳定"
            : "示值稳定中";
      details = [
        ["当前任务", id],
        ["原生帧 / 物理步", frame.frame + " / " + frame.tick],
        ["夹爪状态", frame.held ? "持有样品" : "未持有"],
        [
          "样品位置 / m",
          frame.sample
            .slice(0, 3)
            .map((v) => v.toFixed(3))
            .join("  "),
        ],
      ];
    }
    const dl = $("telemetry");
    dl.replaceChildren();
    for (const [k, v] of details) {
      node("dt", k, dl);
      node("dd", v, dl);
    }
    if (changed) {
      for (const row of $("tasks").rows)
        row.setAttribute("aria-current", String(row.dataset.task === id));
      const proofObj = {
        task: id,
        request: task.request,
        measured: task.measured,
      };
      if (task.before) proofObj.observation_before = task.before;
      if (task.after) proofObj.observation_after = task.after;
      if (exp.receipt?.audit_disclosure)
        proofObj.experiment_audit = exp.receipt.audit_disclosure;
      $("proof").textContent = JSON.stringify(proofObj, null, 2);
    }
    if (mode === "replay") renderPicture();
    else if (mode === "debug") {
      refreshAngle();
      renderWorld().then(() => {
        if (mode === "debug") refreshAngle();
      });
    }
  }
  function setFrame(frame, push = false) {
    ix = Math.max(start, Math.min(end, frame));
    if (mode === "video") seekClip();
    edited = {};
    draw();
    address(push);
  }
  function renderSelection() {
    const list = inScope(),
      scene = scopeScene();
    start = list[0].start;
    const last = list.at(-1);
    end = last.start + last.count - 1;
    selectMedia();
    $("seek").min = start;
    $("seek").max = end;
    $("scope-time").value =
      data.frames[start].t.toFixed(2) +
      " – " +
      data.frames[end].t.toFixed(2) +
      " s";
    $("parent-exp").textContent = exp.title;
    $("locate").hidden = !scene;
    for (const b of $("sequence").children)
      pressed(b, b.dataset.scene === scope);
    $("whole").setAttribute("aria-current", String(!scene));
    for (const b of $("stages").children)
      b.setAttribute("aria-current", String(b.dataset.scene === scope));
    $("crumb-scope").textContent = scene ? sceneShort(scene) : "完整实验";
    $("data-title").textContent = scene ? scene.title : exp.title;
    const rows = list.reduce((a, t) => a + t.rows, 0);
    const count = end - start + 1;
    $("metrics").replaceChildren();
    for (const [v, k] of [
      [scene ? 1 : exp.scenes.length, "子场景"],
      [list.length, "任务"],
      [format(rows), isComplex() ? "120 Hz 物理步" : "状态与动作"],
      [format(count), isComplex() ? "同步关键帧" : "任务帧组"],
    ]) {
      const div = node("div", undefined, $("metrics"));
      node("b", v, div);
      node("span", k, div);
    }
    if (isComplex()) {
      const extra = [];
      if (scene?.entry_snapshot) extra.push("内含冷启动快照 " + scene.entry_snapshot);
      if (exp.audit_badge) extra.push(exp.audit_badge);
      $("data-note").textContent =
        (scene
          ? "本子场景完整 120 Hz 原生状态动作 NPZ、入口/出口边界态、任务账本与关键帧 PNG。"
          : "完整实验清单、子场景交接连续性检验、任务账本与全部子场景冷启动快照。") +
        (extra.length ? " " + extra.join(" · ") + "。" : "");
    } else {
      $("data-note").textContent =
        (scene ? "本段" : "全实验") +
        "的动作、仪器回执、前后观测和四路原始 PNG。";
      if (!scene)
        $("data-note").textContent +=
          " 完整包另含 " +
          (exp.receipt.camera_packets - count) +
          " 组初始化画面。";
    }
    $("download").href = scene ? scene.download : exp.download;
    const zipBytes = scene
      ? exp.receipt?.subscene_archives?.find((a) => a.scene === scene.id)?.bytes
      : exp.receipt?.archive_bytes;
    $("download").textContent =
      (scene ? "下载此子场景 ZIP" : "下载完整实验 ZIP") +
      (zipBytes ? " · " + megabytes(zipBytes) : "") +
      " ↓";
    $("receipt").href = exp.receipt_url;
    $("job").href = exp.run_url;
    $("task-title").textContent = scene
      ? sceneShort(scene) + " · 任务序列"
      : "完整任务序列";
    $("task-total").textContent = list.length + " 项";
    $("tasks").replaceChildren();
    $("breakpoint").replaceChildren();
    list.forEach((t) => {
      const row = node("tr", undefined, $("tasks"));
      row.dataset.task = t.id;
      const button = node("button", taskLabel(t), node("td", undefined, row));
      button.title = t.id;
      button.onclick = () => {
        stop();
        setFrame(t.start, true);
      };
      node(
        "td",
        data.frames[t.start].t.toFixed(1) +
          "–" +
          data.frames[t.start + t.count - 1].t.toFixed(1),
        row,
      );
      node("td", format(t.rows), row);
      node("td", t.count, row);
      const option = node("option", taskLabel(t), $("breakpoint"));
      option.value = t.start;
    });
    $("breakpoint").selectedIndex = Math.min(1, list.length - 1);
    $("break-status").textContent = "";
    active = null;
    renderVerify();
  }
  function fitSequence() {
    const buttons = [...$("sequence").children];
    for (const b of buttons) delete b.dataset.tight;
    for (const b of buttons) {
      const label = b.querySelector("b");
      if (label && label.scrollWidth > label.clientWidth + 1)
        b.dataset.tight = "";
    }
  }
  new ResizeObserver(() => {
    if ($("sequence").children.length) fitSequence();
  }).observe($("sequence"));
  function selectScene(id, frame, push = true, nextMode = mode) {
    stop();
    scope = exp.scenes.some((s) => s.id === id) ? id : "all";
    focus = scope === "all" ? "room" : "work";
    appliedFocus = null;
    renderSelection();
    const target = Number.isInteger(frame) ? frame : start;
    ix = Math.max(start, Math.min(end, target));
    edited = {};
    setMode(nextMode, push);
  }
  async function selectExperiment(id, opts = {}, push = false) {
    stop();
    const token = ++version;
    const item =
      catalog.experiments.find((v) => v.id === id) || catalog.experiments[0];
    $("load").hidden = false;
    $("load").textContent = "正在读取实验记录…";
    $("desk").inert = true;
    try {
      const [pack, media] = await Promise.all([
        json(item.studio.timeline),
        json(item.studio.videos),
      ]);
      if (token !== version) return;
      if (
        pack.archive_sha256 !== item.receipt.archive_sha256 ||
        pack.run !== item.receipt.run_id ||
        pack.profile !== item.id ||
        pack.frames.length !== item.studio.frames
      )
        throw Error("实验与采集数据签名不匹配");
      if (
        media.archive_sha256 !== pack.archive_sha256 ||
        media.run !== pack.run ||
        media.profile !== item.id
      )
        throw Error("视频与实验回执不匹配");
      for (const sid of ["all", ...item.scenes.map((s) => s.id)]) {
        const tasks = pack.tasks.filter((t) => sid === "all" || t.scene === sid);
        const first = tasks[0].start,
          last = tasks.at(-1).start + tasks.at(-1).count - 1,
          m = media.scopes[sid];
        if (
          !m ||
          m.first !== first ||
          m.last !== last ||
          m.frames !== last - first + 1 ||
          Math.abs(m.start_s - pack.frames[first].t) > 0.001 ||
          Math.abs(m.end_s - pack.frames[last].t) > 0.001
        )
          throw Error("子场景视频边界不匹配 · " + sid);
      }
      if (worldRoomUrl && worldRoomUrl !== roomUrlFor(item)) {
        disposeWorld();
      }
      videos = media;
      appliedFocus = null;
      exp = item;
      data = pack;
      images.clear();
      renderId++;
      $("experiment").value = exp.id;
      $("title").textContent = exp.title;
      $("goal").textContent = exp.goal;
      $("rail-room").textContent = exp.room_name || "FR3 称量工位";
      $("rail-tier").textContent = exp.tier || "Isaac Sim 5.1 · 固定大场景";
      $("path-toggle").textContent = isComplex() ? "底盘/物体轨迹" : "样品轨迹";
      $("run").textContent = exp.receipt.run_id.startsWith("issue-")
        ? exp.receipt.run_id.replace("issue-", "采集单 #")
        : exp.source_label || exp.receipt.run_id;
      const url = new URL(repo + "/issues/new");
      url.searchParams.set("template", "f3-collection.yml");
      url.searchParams.set("experiment", exp.id);
      $("rerun").href = url;
      $("rerun").hidden = isComplex();
      $("stages").replaceChildren();
      exp.scenes.forEach((s, i) => {
        const b = node("button", undefined, $("stages"));
        b.dataset.scene = s.id;
        b.title = s.title;
        node("span", String(i + 1).padStart(2, "0"), b).className = "num";
        node("span", sceneShort(s), b);
        if (s.verification) {
          const dot = node("i", undefined, b);
          dot.className = "vdot v-" + s.verification.status;
          dot.title = "冷启动" + (verdicts[s.verification.status] || verdicts.not_run)[0];
          b.title = s.title + " · " + dot.title;
        }
        node("small", String(s.tasks.length), b);
        b.onclick = () => selectScene(s.id);
      });
      $("experiment").title = exp.title;
      $("run").href = exp.run_url;
      $("sequence").replaceChildren();
      for (const [i, s] of exp.scenes.entries()) {
        const tt = pack.tasks.filter((t) => t.scene === s.id),
          first = pack.frames[tt[0].start].t,
          last = pack.frames[tt.at(-1).start + tt.at(-1).count - 1].t;
        const b = node("button", undefined, $("sequence"));
        b.dataset.scene = s.id;
        b.dataset.first = first;
        b.dataset.last = last;
        b.style.flexGrow = Math.max(1, last - first);
        b.title =
          s.title +
          " · " +
          first.toFixed(1) +
          "–" +
          last.toFixed(1) +
          " s" +
          (s.verification
            ? " · 冷启动" + (verdicts[s.verification.status] || verdicts.not_run)[0]
            : "");
        if (s.verification) b.dataset.v = s.verification.status;
        node("span", String(i + 1).padStart(2, "0"), b);
        node("b", nameOf(s), b);
        b.onclick = () => selectScene(s.id);
      }
      requestAnimationFrame(fitSequence);
      cam = Math.max(0, pack.cameras.indexOf(opts.camera));
      $("cameras").replaceChildren();
      cameraLabels().forEach((n, i) => {
        const b = node("button", n, $("cameras"));
        pressed(b, i === cam);
        b.onclick = () => {
          cam = i;
          [...$("cameras").children].forEach((k, j) => pressed(k, j === i));
          draw();
          address(true);
        };
      });
      $("joint").replaceChildren();
      if (pack.tunable_joints?.length) {
        pack.tunable_joints.forEach((tj) => {
          const o = node("option", tj.label, $("joint"));
          o.value = tj.dof;
        });
      } else {
        data.joints.slice(0, 7).forEach((n, i) => {
          const o = node("option", n, $("joint"));
          o.value = i;
        });
      }
      scope = exp.scenes.some((s) => s.id === opts.scene) ? opts.scene : "all";
      focus = ["room", "work"].includes(opts.focus)
        ? opts.focus
        : scope === "all"
          ? "room"
          : "work";
      renderGallery();
      renderSelection();
      ix = Math.min(
        end,
        Math.max(start, Number.isSafeInteger(opts.frame) ? opts.frame : start),
      );
      edited = {};
      $("load").hidden = true;
      $("desk").hidden = false;
      $("desk").inert = false;
      setMode(opts.view, push);
    } catch (e) {
      if (token === version) {
        $("desk").hidden = true;
        $("load").textContent = "实验记录未能载入 · " + e.message;
      }
    }
  }
  function locationOptions(query = location.hash.slice(1)) {
    const q = new URLSearchParams(query);
    return {
      id: q.get("experiment") || location.hash.slice(1),
      scene: q.get("scene"),
      frame: q.has("frame") ? Number(q.get("frame")) : null,
      view: q.get("view"),
      camera: q.get("camera"),
      focus: q.get("focus"),
    };
  }
  try {
    catalog = await json("data/f3-experiments.json");
    for (const e of catalog.experiments) {
      const prefix = e.tier ? "[" + e.tier.split(" ")[0] + "] " : "[L1] ";
      const option = node(
        "option",
        prefix + (shortTitles[e.id] || e.title),
        $("experiment"),
      );
      option.value = e.id;
      option.title = e.title;
    }
    $("verify-jump").onclick = () =>
      $("verify").scrollIntoView({ block: "start" });
    $("verify-export").onclick = () => {
      const exported = {
        schema: "ominilab.f3.subscene-verification/1",
        experiment: exp.id,
        title: exp.title,
        verification: exp.verification,
        scenes: exp.scenes.map((s) => ({
          id: s.id,
          title: s.title,
          download: s.download,
          entry_snapshot_sha256: s.entry_snapshot_sha256,
          verification: s.verification || null,
        })),
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(exported, null, 2)], {
          type: "application/json",
        }),
      );
      const a = node("a", undefined, document.body);
      a.href = url;
      a.download = exp.id + "-coldstart-verification.json";
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    };
    $("export-trace").onclick = () => {
      const tasks = inScope().map((t) => ({ ...t, start: t.start - start }));
      const exported = {
        schema: isComplex()
          ? "ominilab.f3.debug-selection/2"
          : "ominilab.f3.debug-selection/1",
        run: data.run,
        experiment: exp.id,
        room: data.room || "f3-room",
        scene: scope,
        archive_sha256: data.archive_sha256,
        geometry: data.geometry,
        cameras: data.cameras,
        joints: data.joints,
        first_experiment_frame: start,
        original_data: $("download").href,
        tasks,
        frames: data.frames.slice(start, end + 1),
      };
      const blob = new Blob([JSON.stringify(exported)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = node("a", undefined, document.body);
      a.href = url;
      a.download = data.run + "-" + exp.id + "-" + scope + ".json";
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    };
    const locate = () => selectScene("all", ix);
    $("parent-exp").onclick = locate;
    $("locate").onclick = locate;
    $("scope-debug").onclick = () => {
      setMode("debug", true);
      $("viewport").scrollIntoView({ block: "center" });
    };
    $("trend").onclick = (e) => {
      const b = $("trend").getBoundingClientRect();
      stop();
      setFrame(
        start + Math.round(((e.clientX - b.left) / b.width) * (end - start)),
      );
    };
    $("experiment").onchange = () =>
      selectExperiment($("experiment").value, {}, true);
    $("gallery-jump").onclick = () =>
      $("gallery-title").scrollIntoView({ block: "center" });
    $("full-debug").onclick = () => {
      selectScene("all", ix, true, "debug");
      $("monitor-title").scrollIntoView({ block: "center" });
    };
    $("whole").onclick = () => selectScene("all");
    $("film").onclick = () => setMode("video", true);
    async function updateLayer() {
      if (!world) return;
      const revision = ++layerRevision,
        layer = $("layer").value;
      const coll = ["col", "both"].includes(layer);
      $("col-color").disabled = !coll;
      if (coll) $("world-meta").textContent = "正在载入 USD 碰撞体…";
      try {
        const count = await world.display(layer, $("col-color").value);
        if (revision !== layerRevision) return;
        const cd = world.convexDecompCount || 0;
        $("world-meta").textContent = coll
          ? count.toLocaleString() +
            " 个 USD 碰撞体" +
            (cd > 0 ? " · 其中 " + cd + " 个凸分解网格显示其输入表面" : "")
          : world.paths.length +
            " 个场景对象 · " +
            world.tunableCount +
            " 个可试调机械臂关节";
      } catch (e) {
        if (revision === layerRevision)
          $("world-meta").textContent = "图层载入失败 · " + e.message;
      }
    }
    $("layer").onchange = updateLayer;
    $("col-color").onchange = updateLayer;
    $("robot").onclick = () => {
      if (world) pressed($("robot"), world.toggleRobot());
    };
    $("object-pick").onchange = () => {
      if (world && $("object-pick").value) world.locate($("object-pick").value);
    };
    $("fs").onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await $("world").closest(".monitor").requestFullscreen();
      } catch (e) {
        showError(e.message);
      }
    };
    $("replay").onclick = () => setMode("replay", true);
    $("debug").onclick = () => setMode("debug", true);
    $("play").onclick = () => (timer ? stop() : play());
    $("seek").oninput = () => {
      stop();
      setFrame(Number($("seek").value));
    };
    $("prev").onclick = () => {
      stop();
      setFrame(ix - 1);
    };
    $("next").onclick = () => {
      stop();
      setFrame(ix + 1);
    };
    $("go-break").onclick = () => {
      if (mode === "video") setMode("replay", true);
      const target = Number($("breakpoint").value);
      if (ix >= target) setFrame(start);
      $("break-status").textContent = "正在运行至断点…";
      play(target);
    };
    for (const b of $("world-tools").querySelectorAll("[data-focus]"))
      b.onclick = () => {
        focus = b.dataset.focus;
        appliedFocus = null;
        renderWorld();
        address(true);
      };
    $("shell").onclick = () => {
      if (world) pressed($("shell"), world.toggleShell());
    };
    $("path-toggle").onclick = () => {
      if (world) pressed($("path-toggle"), world.togglePath());
    };
    $("joint").onchange = refreshAngle;
    $("angle").oninput = () => {
      stop();
      edited[Number($("joint").value)] = Number($("angle").value);
      refreshAngle();
      world?.update(data.frames[ix], edited);
    };
    $("restore").onclick = () => {
      edited = {};
      refreshAngle();
      world?.update(data.frames[ix], edited);
    };
    $("share").onclick = async (e) => {
      if (navigator.clipboard) {
        e.preventDefault();
        try {
          await navigator.clipboard.writeText($("share").href);
          $("share").textContent = "视图链接已复制";
          setTimeout(() => {
            $("share").textContent = "当前视图链接 ↗";
          }, 1600);
        } catch {
          location.assign($("share").href);
        }
      }
    };
    window.addEventListener("message", (e) => {
      if (
        !embedded ||
        e.origin !== location.origin ||
        e.source !== parent ||
        e.data?.type !== "f3-route"
      )
        return;
      const opts = locationOptions(e.data.query);
      selectExperiment(opts.id, opts);
    });
    window.addEventListener("popstate", () => {
      const p = locationOptions();
      selectExperiment(p.id, p);
    });
    const p = locationOptions();
    await selectExperiment(p.id, p);
  } catch (e) {
    $("load").textContent = "实验目录读取失败 · " + e.message;
  }
})();
