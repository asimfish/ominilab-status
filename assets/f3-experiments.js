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
  function verificationLabel(status, mode, short = false) {
    const label = verdicts[status][0];
    if (mode === "continuation") return "接续" + label;
    if (short || ["unsupported", "not_run"].includes(status)) return label;
    return "冷启动" + label;
  }
  function badge(v, parent, short = false) {
    const status = verdicts[v.status] ? v.status : "not_run";
    const icon = verdicts[status][1];
    const el = node("span", undefined, parent);
    el.className = "vbadge v-" + status;
    node("i", icon, el).setAttribute("aria-hidden", "true");
    node(
      "span",
      verificationLabel(status, v.mode, short),
      el,
    );
    return el;
  }
  function warmBadge(parent) {
    const el = node("span", undefined, parent);
    el.className = "vbadge v-pass warm";
    node("i", "↻", el).setAttribute("aria-hidden", "true");
    node("span", "热启动通过", el);
    el.title = "从阶段原始入口重放前序行后，本子场景逐 tick 复现原链";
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
    worldVersion = 0,
    edited = {};
  const images = new Map();
  const clip = $("clip");
  let playingChapter = null, requestedSeconds = null;
  const review = window.F3Review({
    save: push => { if (exp && scope) address(push); },
    pause: () => stop(),
    enterFlow() {
      if (!data || !scope) return;
      selectMedia(ix);
      if (mode === "video") seekClip();
      review.movieUI(mode, scope, playingChapter, data.frames[ix].t);
      requestAnimationFrame(fitSequence);
    },
    pick(id, switchTo = null) {
      const select = $("exec-task");
      if (![...select.options].some(o => o.value === id)) {
        $("exec-recorded").checked = false;
        $("exec-recorded").onchange();
      }
      if ([...select.options].some(o => o.value === id)) {
        select.value = id;
        if (switchTo) {
          showExecution(false,switchTo);
          address(true);
        } else select.onchange();
      }
    },
    changeRig(spec) { showExecution(false, spec); },
    refreshLinks() {
      if (!data || !scope) return;
      const t = requestedSeconds ?? (playingChapter && clip.readyState && clipKey === clip.currentSrc ?
        playingChapter.start + clip.currentTime : data.frames[ix].t);
      review.movieUI(mode,scope,playingChapter,t);
    },
    captureFromStage(execution,take,at) {
      const native = new URLSearchParams({panel:"capture",source:"replay",side:"subscene",take,at});
      selectExperiment(exp.id, {execution,native}, true).then(() =>
        $("native-nav").scrollIntoView({block:"start"}));
    },
    parent(execution, sample, index, debug = false) {
      const tick = sample.ticks[index];
      const target = review.parentPosition(execution, sample, tick);
      const candidates = data.tasks.filter(t => execution.model.tasks.includes(t.id) && (!target || target.id===t.scene));
      const active = candidates.find(t => t.first_tick <= tick && tick <= t.last_tick) || candidates[0];
      if (!active) return;
      const frames = data.frames.slice(active.start, active.start + active.count);
      const closest = frames.reduce((a,b) => Math.abs(tick-a.tick) <= Math.abs(tick-b.tick) ? a : b);
      selectScene(active.scene, data.frames.indexOf(closest), true, debug ? "debug" : "video");
      if (!debug && target && playingChapter?.id===target.id) {
        seekClip(target.seconds);
        review.movieUI(mode,scope,playingChapter,target.seconds);
        address();
      }
      $("monitor-title").scrollIntoView({block:"start"});
    },
    trial(id, execution, take, rig) {
      const native = new URLSearchParams({panel:"capture",source:"physical",side:"pair"});
      if (take) native.set("take",take);
      if (rig === "3.2") native.set("rig", rig);
      selectExperiment(id, {execution, native}, true).then(() =>
        $("native-nav").scrollIntoView({block:"start"}));
    },
    switchChapter() {
      const resume = !clip.paused;
      const seconds = (playingChapter?.start ?? data.frames[start].t) + clip.currentTime;
      selectMedia(ix);
      seekClip(seconds);
      if (resume) playClip();
    },
    seekOverview(seconds) { overviewTime(seconds); },
    adjacent(delta) { shiftChapter(delta, !clip.paused); }
  });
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
      img.src = review.poster(scene.id) || mediaUrl(media.poster);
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
      node("span", scene.tasks.length + (isComplex() ? " 个控制片段" : " 项任务"), chips);
      if (scene.stations?.length) {
        const st = node("span", scene.stations.length + " 个工位", chips);
        st.title = "工位：" + scene.stations.join(" / ");
      }
      if (scene.verification && scene.verification.status !== "unsupported") {
        const b = badge(scene.verification, chips);
        b.title = verifyNote(scene.verification, true) || "";
        if (scene.verification.warm_start && scene.verification.status !== "pass")
          warmBadge(chips);
      } else if (scene.entry_snapshot) node("span", "含入口快照", chips);
      const actions = node("div", undefined, info);
      actions.className = "card-actions";
      function open(view) {
        selectScene(scene.id, undefined, true, view);
        $("monitor-title").scrollIntoView({ block: "start" });
        if (view === "video") playClip();
      }
      poster.onclick = () => open("video");
      node("button", "播放视频", actions).onclick = poster.onclick;
      node("button", "在线 3D", actions).onclick = () => open("debug");
    }
  }
  function verifyNote(v, withHung = false, withWarm = true) {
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
    if (withWarm && v.warm_start?.segments)
      parts.push(
        "阶段入口热启动通过：" +
          v.warm_start.segments
            .map(
              (g) =>
                g.stage +
                " 段从原始入口 " +
                g.entry_row +
                (g.warmup ? " 预热 " + g.warmup + " 行后" : " 起") +
                "，本子场景 " +
                g.rows +
                " 行",
            )
            .join("；") +
          "，与原链逐 tick 一致",
      );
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
    const continuation = {};
    for (const scene of exp.scenes) {
      const v = scene.verification;
      if (v?.mode === "continuation") continuation[v.status] = (continuation[v.status] || 0) + 1;
    }
    $("verify-count").replaceChildren();
    function showCount(status, mode, count) {
      if (!count) return;
      const chip = node("span", undefined, $("verify-count"));
      chip.className = "vcount v-" + status;
      node("b", count + (status === "pass" ? " / " + total : ""), chip);
      node("span", verificationLabel(status, mode), chip);
    }
    for (const status of ["pass", "mixed", "fail", "not_run", "unsupported"]) {
      const resumed = continuation[status] || 0;
      showCount(status, "cold", (counts[status] || 0) - resumed);
      showCount(status, "continuation", resumed);
    }
    if (ver.warm_start) {
      const chip = node("span", undefined, $("verify-count"));
      chip.className = "vcount v-pass warm";
      node("b", ver.warm_start.proven + " / " + ver.warm_start.subscenes, chip);
      node("span", "热启动通过", chip);
    }
    $("verify-method").textContent = ver.method;
    $("warm-download").hidden = !ver.warm_start?.download;
    if (ver.warm_start?.download) $("warm-download").href = ver.warm_start.download;
    const notes = $("verify-notes");
    notes.replaceChildren();
    const ws = ver.warm_start;
    for (const [label, text] of [
      ["后续", ver.finding],
      ["确定性", ver.determinism],
      [
        "热启动",
        ws
          ? ws.stages_bit_identical +
            "/" +
            ws.stages +
            " 个阶段包从各自原始入口重放与原链逐 tick 一致，" +
            ws.proven +
            "/" +
            ws.subscenes +
            " 个子场景可用“阶段入口 + 预热行”精确复现；配方与阶段入口快照见热启动配方包。"
          : null,
      ],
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
      if (v.warm_start) warmBadge(top);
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
      const verdictCell = node("td", undefined, tr);
      verdictCell.className = "verdict";
      badge(sv, verdictCell, true);
      if (sv.warm_start) warmBadge(verdictCell);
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
      const why = node("td", verifyNote(sv, false, false) || (sv.hung ? "" : "—"), tr);
      why.className = "why";
      if (sv.hung) node("small", hungNote(sv), why);
    });
  }
  function selectMedia(frame = ix) {
    const m = videos.scopes[scope];
    const label =
      scope === "all" ? "完整实验" : stages[scope] || scopeScene().title;
    $("monitor-title").textContent = label;
    $("scope-debug").textContent =
      "在线调试" + (scope === "all" ? "完整场景" : "此子场景") + " ↗";
    $("clip-name").textContent =
      label + (isComplex() ? " · 实验回放视频" : " · 四机位同步视频");
    $("clip-caption").textContent =
      (isComplex()
        ? (data.telemetry_meta?.room_label || data.room) + "　·　视频时间 "
        : "全室 / 工位 / 秤盘 / 腕部　·　原生 ") +
      m.start_s.toFixed(2) +
      "–" +
      m.end_s.toFixed(2) +
      " s";
    if (exp.id === "iodine_clock_c28" && exp.receipt.audit_disclosure?.render_note?.includes("OpenGL replay")) {
      $("clip-caption").textContent += " · 根据原始位姿做 OpenGL 回放，液面和仪表读数由实验日志重建。";
      $("picture").setAttribute("aria-label", "碘钟轨迹回放的当前画面");
    } else {
      $("picture").setAttribute("aria-label", "所选实验的当前画面");
    }
    playingChapter = review.chapter(scope, frame);
    requestedSeconds = null;
    $("clip-save").href = mediaUrl(m.file);
    $("clip-save").download = exp.id + "-" + scope + ".mp4";
    for (const card of $("scene-gallery").children)
      card.setAttribute("aria-current", String(card.dataset.scene === scope));
    if (playingChapter) {
      const sc = exp.scenes.find(s => s.id === playingChapter.id);
      const recording = playingChapter.clip;
      $("clip-name").textContent = sceneShort(sc) + " · 原始轨迹重渲染";
      $("clip-caption").textContent = "Isaac Sim 5.1 · RTX　" + recording.width + " × " + recording.height +
        "　" + playingChapter.fps.toFixed(1) + " fps · 按记录位姿播放，非本次重新执行";
      $("clip-save").href = playingChapter.url;
      $("clip-save").download = exp.id + "-" + sc.id + "-" + playingChapter.axis + ".mp4";
    }
    $("clip-save").textContent = playingChapter && scope === "all" ? "下载本阶段 MP4 ↓" : "下载 MP4 ↓";
    review.movieUI(mode, scope, playingChapter, data.frames[frame]?.t || 0);
    if (review.activePage !== "workflow") {
      clip.pause();
      clip.removeAttribute("src");
      clip.removeAttribute("poster");
      clipKey = null;
      return;
    }
    if (clipKey === $("clip-save").href) return;
    clipKey = $("clip-save").href;
    clip.poster = playingChapter?.clip.poster || mediaUrl(m.poster);
    clip.src = clipKey;
    clip.load();
  }
  function seekClip(seconds) {
    if (!data || review.activePage !== "workflow") return;
    if (review.chapter(scope, ix)?.id !== playingChapter?.id) selectMedia(ix);
    if (Number.isFinite(seconds)) requestedSeconds = seconds;
    if (!clip.readyState || clip.currentSrc !== clipKey) return;
    const at = requestedSeconds ?? data.frames[ix].t;
    requestedSeconds = null;
    const t = Math.min(Math.max(0, clip.duration - .01), Math.max(0, at - (playingChapter?.start ?? data.frames[start].t)));
    if (Math.abs(clip.currentTime - t) > 0.002) clip.currentTime = t;
    review.movieUI(mode,scope,playingChapter,at);
  }
  function overviewTime(seconds) {
    if (scope !== "all" || !playingChapter || !data) return;
    const resume = !clip.paused;
    let next = data.frames.findIndex(f => f.t > seconds + .00055);
    ix = next === -1 ? end : Math.max(start,next - 1);
    edited = {};
    seekClip(seconds);
    draw();
    if (resume && clip.paused) playClip();
  }
  function shiftChapter(delta, play) {
    if (mode !== "video" || !playingChapter || scope !== "all") return;
    const pos = exp.scenes.findIndex(s => s.id === playingChapter.id);
    const next = exp.scenes[pos + delta];
    if (!next) return;
    ix = data.tasks.find(t => t.scene === next.id).start;
    edited = {};
    selectMedia(ix);
    seekClip();
    draw();
    address();
    if (play) playClip();
  }
  clip.addEventListener("ended", () => shiftChapter(1, true));
  function followVideo() {
    if (
      mode !== "video" ||
      !data ||
      !clip.readyState ||
      clip.currentSrc !== clipKey
    )
      return;
    const t = clip.currentTime + (playingChapter?.start ?? data.frames[start].t) + 0.00055;
    review.movieUI(mode,scope,playingChapter,t);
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
    data.tasks.filter((t) => (scope === "all" || t.scene === scope) && (!executionGeometry || executionGeometry.tasks.includes(t.id)));
  const taskLabel = (t) =>
    exp.scenes.flatMap((s) => s.tasks).find((k) => k.id === t.id)
      ?.instruction || t.id;
  const here = () =>
    data.tasks.find((t) => ix >= t.start && ix < t.start + t.count) ||
    data.tasks[0];
  let trainingDebug = false;
  let trainingCellByTask = new Map();
  let shownCell, shownTrainingTask;
  let executionItem, executionPlan, executionGeometry, executionEpoch = 0;
  let executionLibrary, orchestrationSource;
  function planSource() {
    if (!orchestrationSource) orchestrationSource = (async () => {
      if (typeof DecompressionStream !== "undefined") {
        try {
          const r = await fetch("data/orchestration.json.gz");
          if (r.ok) return await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
        } catch (_) { /* Some browsers serve the expanded JSON directly. */ }
      }
      return json("data/orchestration.json");
    })().catch(e => { orchestrationSource = null; throw e; });
    return orchestrationSource;
  }
  function sameDefinition(a,b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && sameDefinition(a[k],b[k]));
  }
  function scrollToWorkspacePanel(panel) {
      panel.scrollIntoView({block:"start"});
      const host = window.frameElement;
      const header = embedded && host && host.ownerDocument.querySelector("header.top");
      if (header) {
        const panelTop = host.getBoundingClientRect().top + panel.getBoundingClientRect().top;
        parent.scrollBy(0, panelTop - header.getBoundingClientRect().bottom - 12);
      }
  }
  function openExecutionScope(shape, frame, push) {
    const first=data.tasks.find(t=>t.id===shape.tasks[0]);
    selectScene(first.scene, Number.isInteger(frame)?frame:first.start, push, "debug", true, shape);
  }
  function showExecution(initial = false, switchTo = null) {
    const pick = $("exec-task"), plan = executionPlan;
    const row = plan.rows.find(x => x.id === pick.value);
    if (!row) return;
    executionItem = row.id; executionGeometry = null;
    const ref = plan.reference.find(x => x.id === row.id);
    const binding = sameDefinition(ref,row) && plan.bindings[row.id];
    const historical = plan.legacyModels[row.id];
    review.render(row, binding, initial, switchTo);
    const activeModel = review.time.execution;
    const shape = binding && (activeModel?.model || plan.models[row.id]);
    const archives = binding ? exp.scenes.filter(sc=>sc.tasks.some(t=>binding.native.includes(t.id))) : [];
    $("exec-plan").href = "/ominilab-status/orchestration.html#portfolio/"+encodeURIComponent(plan.code)+"/hierarchy/"+encodeURIComponent(row.owner)+"/"+encodeURIComponent(row.id);
    $("exec-criterion").textContent = "验收条件 · " + row.success;
    $("exec-binding").textContent = binding ? binding.note : row.actor==="compute" ? "计算任务可直接复用冻结观测与仪器回执，目前未绑定独立数据。" : "当前执行定义尚无经核对的历史轨迹绑定。";
    $("exec-definition").onclick=()=>{
      const record={execution:row, plan:plan.code, historicalComponents:binding?.native||[],
        sourceArchives:archives.map(sc=>({scene:sc.id,url:sc.download})),
        coverage:binding?.note||null, capture:shape ? {nativeTasks:shape.captureTasks,
          sceneSHA256:shape.usd_sha256,portableUSD:shape.download,manifest:shape.manifest} : null};
      if (review.isMeasured(row.id)) {
        const take = review.time.selected;
        record.capture.cameraVersion = activeModel.camera_version;
        record.capture.cameraSHA256 = activeModel.camera_hash;
        record.capture.observations = {
          source:take.seed ? "physical" : "recorded trajectory",
          firstTick:take.ticks[0],lastTick:take.ticks.at(-1),cameraHz:take.fps,
          key:take.key,seed:take.seed,action:take.task,timed:take.timed,full:take.full.zip,crop:take.subscene.zip,replay:take.parts,
          videoFrames:take.ticks.length,sourceCode:review.proof
        };
      } else if(shape?.capture) {
        const cap=shape.capture;
        record.capture.observations={nativeHz:120,sampleIntervalRows:cap.stride,frames:cap.frames,
          sourceTasks:cap.nativeTasks,archives:cap.raw,preview:cap.preview,fullRoomComparison:cap.quality};
      } else if(shape && row.id===plan.featured && plan.benchmark) {
        const cap=plan.benchmark;
        record.capture.observations={nativeHz:120,sampleIntervalRows:12,frames:cap.expertFrames,
          sourceTasks:shape.captureTasks,index:cap.expert,archives:cap.expertParts,preview:cap.preview,
          initialInputs:cap.entry,independentReplay:cap.sample,benchmark:cap.report};
      }
      const file=new Blob([JSON.stringify(record,null,2)],{type:"application/json"});
      const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=row.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    const nativeLinks=$("exec-native-data");nativeLinks.replaceChildren();
    for(const sc of archives) {
      const a=node("a","下载 "+sceneShort(sc)+" 源轨迹",nativeLinks);a.href=sc.download;
    }
    $("exec-clips").replaceChildren();
    if (binding) for (const id of binding.native) {
      const t = data.tasks.find(x=>x.id===id);
      if (!t) continue;
      const b = node("button",id+" · 历史片段",$("exec-clips"));
      b.type="button"; b.onclick=()=>{executionGeometry=null;selectScene(t.scene,t.start,true,"video",false);};
    }
    $("exec-scope").hidden=!shape;
    if (shape) {
      $("exec-geometry").textContent = "可渲染几何 "+shape.fullVisual.toLocaleString()+" → "+shape.visual.toLocaleString()+" 件，活动碰撞形状 "+shape.fullColliders.toLocaleString()+" → "+shape.colliders.toLocaleString()+" 个。"+shape.coverage;
      $("exec-usd").href=shape.download;
      const collector=$("exec-collector");
      const code = review.proof?.url || plan.benchmark?.report;
      collector.hidden=!code;
      if (code) collector.href=code;
      $("exec-command").textContent=["python ag1_v12_render/pro6000_rtx_launch.py --gpu 0",
        "--target-script f3_atomic/complex/scout_execution_views.py --",
        "cell/models/"+shape.portableModel,"stages/","cell/workcells/"+shape.manifest,
        "data_standard/efe_pioneer_build/work_v3/render/CAMERAS_chem_v31.json",
        "captured/"+row.id,"--tasks",...shape.captureTasks,"--gpu 0 --rig-scale 1 --replay-every 12"].join(" ");
      const batch=$("exec-batch");
      batch.replaceChildren();
      batch.hidden=!review.isMeasured(row.id);
      if (!batch.hidden) {
        const command = names => ["python f3_atomic/complex/collect_workcell.py","cell","stages",
          "captured/"+names.join("-"),"--tasks",...names,"--gpu","0","--run"].join(" ");
        $("exec-command").textContent=command([row.id]);
        const peers=activeModel.members.filter(id=>review.isMeasured(id));
        if (peers.length>1) {
          node("p","需要这个子场景内的全部 "+peers.length+" 项时，把各项源轨迹包放入同一目录。下方命令会复用一次场景加载。",batch);
          node("pre",command(peers),batch).tabIndex=0;
        }
        node("p","省略 --run 可先检查输入与任务对应。重渲染保留历史姿态与七路观测，不生成新的物理验收结果。",batch);
      } else {
        $("exec-command").textContent=$("exec-command").textContent.replace("data_standard/efe_pioneer_build/work_v3/render/","./");
      }
      const sample=$("exec-scope-sample");
      sample.hidden=!shape.sample;
      if(shape.sample){sample.href=shape.sample;sample.textContent="下载此场景的七路样本 · "+shape.sampleTask;}else sample.removeAttribute("href");
      $("exec-debug").onclick=()=>{
        if (activeModel) {
          review.debugScope();
          $("n-three").scrollIntoView({block:"center"});
          return;
        }
        openExecutionScope(shape,null,true);
        $("world").scrollIntoView({block:"center"});
      };
    }
    const bench = row.id===plan.legacyFeatured && shape && plan.benchmark;
    const curve = binding && historical?.capture;
    $("exec-legacy").hidden=!(bench || curve);
    $("exec-legacy").open=false;
    $("exec-video").pause();
    $("exec-media").hidden=!(bench || curve);
    $("exec-bench").hidden=$("exec-expert-downloads").hidden=!bench;
    $("exec-curve-downloads").hidden=!curve;
    if (bench || curve) {
      const source=bench || curve;
      const video=$("exec-video");
      if (video.getAttribute("poster")!==source.poster) video.poster=source.poster;
      if (video.getAttribute("src")!==source.preview) video.src=source.preview;
    } else $("exec-video").pause();
    if (curve) {
      $("exec-video-label").textContent=row.id+" · 原生轨迹七路采样 · "+curve.frames+" 个时刻";
      const qa=curve.quality;
      $("exec-curve-quality").textContent="与完整场景在 "+qa.timepoints+" 个相同时刻比较，七视角最差深度 MAE 为 "+(qa.maxDepthMAE*1000).toFixed(2)+" 毫米，RGB MAE 为 "+qa.maxRGBMAE.toFixed(2)+"/255。";
      const parts=$("exec-curve-parts");parts.replaceChildren();
      for(const [i,file] of curve.raw.entries())node("a",curve.raw.length===1?"下载任务数据":"下载分卷 "+(i+1),parts).href=file.url;
    }
    if (bench) {
      $("exec-protocol").textContent=bench.protocol;
      $("exec-results").replaceChildren();
      for (const r of bench.rows) {
        const tr=node("tr","",$("exec-results"));
        for (const value of [r.label,r.envs,r.peak.toLocaleString(),r.render.toFixed(2),r.end.toFixed(2)]) node("td",String(value),tr);
        const td=node("td","",tr);
        for(const [idx,url] of r.downloads.entries()){const a=node("a",r.downloads.length===1?"下载":"分卷 "+(idx+1),td);a.href=url;}
      }
      $("exec-capacity").textContent=bench.capacity;
      $("exec-fidelity").textContent=bench.quality;
      $("exec-video-label").textContent="原实验轨迹 · 七路同步视频 · "+bench.expertFrames+" 个采样时刻";
      const parts=$("exec-parts");parts.replaceChildren();
      for(const [i,url] of bench.expertParts.entries())node("a","分卷 "+(i+1),parts).href=url;
      $("exec-entry").href=bench.entry; $("exec-expert").href=bench.expert; $("exec-replay").href=bench.replay;
      $("exec-raw").href=bench.sample; $("exec-proof").href=bench.report;
    }
  }
  async function initExecutions(requested, restoreGeometry) {
    const epoch=++executionEpoch;
    executionItem=null;executionGeometry=null;executionPlan=null;
    const panel=$("executions"), jump=$("exec-jump");
    const supported = review.enabled;
    jump.hidden = !supported;
    panel.hidden = !supported || review.activePage!=="capture";
    if (!supported) { $("exec-video").pause(); return; }
    const id=exp.id, select=$("exec-task");
    select.replaceChildren();select.disabled=true;
    $("exec-count").textContent="正在读取编排目录";
    jump.textContent="按编排执行子任务采集 ↓";
    jump.onclick=()=>review.setPage("capture",true,true);
    try {
      if (!executionLibrary) executionLibrary=json("data/f3-execution-training.json").catch(e=>{executionLibrary=null;throw e;});
      const lib=(await executionLibrary)[id];
      let rows=lib.reference, label="已冻结的编排版本";
      try {
        const orch=await planSource(), entry=orch.portfolio.entries[lib.code];
        if (!Array.isArray(entry.method_plan.instances)) throw Error("missing execution plan");
        rows=entry.method_plan.instances;label="当前编排";
      } catch (_) { /* Keep the identified published snapshot available offline. */ }
      if(epoch!==executionEpoch)return;
      executionPlan={...lib,rows,legacyFeatured:lib.featured,legacyModels:lib.models,models:{...lib.models},bindings:{...lib.bindings}};
      const unchanged = rows.filter(row=>sameDefinition(lib.reference.find(ref=>ref.id===row.id),row));
      review.bindPlan(executionPlan, unchanged.map(row=>row.id));
      const matched=unchanged.filter(row=>executionPlan.bindings[row.id]);
      const collected=new Set(matched.filter(row=>review.isMeasured(row.id)).map(row=>row.id));
      const filter=$("exec-recorded");filter.checked=false;filter.disabled=!collected.size;
      const withModel=matched.filter(row=>executionPlan.models[row.id]).length;
      function fillOptions(preferred) {
        const choices=filter.checked?rows.filter(row=>collected.has(row.id)):rows;
        select.replaceChildren();
        for(const item of choices)node("option",item.id+" · "+item.title,select).value=item.id;
        select.value=choices.some(item=>item.id===preferred)?preferred:choices.some(item=>item.id===executionPlan.featured)?executionPlan.featured:choices[0].id;
      }
      fillOptions(requested);
      jump.textContent="执行子任务 · "+collected.size+" 项有七路观测 ↗";
      select.disabled=false;
      $("exec-count").textContent=label+" · "+rows.length+" 项执行定义 · "+matched.length+" 项有源轨迹关联 · "+withModel+" 项有采集范围 · "+collected.size+" 项有七路观测";
      select.onchange=()=>{
        const debugging=review.activePage==="workflow" && !!executionGeometry && mode==="debug";
        showExecution();
        if(debugging && !$("exec-scope").hidden)openExecutionScope(executionPlan.models[executionItem],null,true);
        else if(debugging)selectScene("all",ix,true,"debug");
        else address(true);
      };
      filter.onchange=()=>{
        const before=select.value;fillOptions(before);
        if(select.value!==before)select.onchange();
      };
      showExecution(true);
      address();
      if(restoreGeometry && mode==="debug" && requested===executionItem && !$("exec-scope").hidden)
        openExecutionScope(executionPlan.models[requested],ix,false);
    } catch (err) {
      if(epoch===executionEpoch)$("exec-count").textContent="编排目录读取失败 · "+err.message;
    }
  }

  function spatialTarget() {
    if (trainingDebug && executionGeometry?.tasks.includes(here().id)) return executionGeometry;
    return trainingDebug && trainingCellByTask.get(here().id) || scopeScene()?.spatial;
  }
  function playClip() {
    clip.play().catch((e) => {
      if (e.name !== "AbortError") showError("请点击播放器开始播放");
    });
  }
  function initTraining() {
    const lib = exp.training;
    $("training").open = !review.enabled;
    trainingCellByTask = new Map();
    shownCell = shownTrainingTask = null;
    $("training").hidden = $("training-jump").hidden = !lib;
    if (!lib) return;
    const cells = Object.values(lib.cells);
    $("training-cell").replaceChildren();
    for (const c of cells) {
      node("option", c.station + (c.family === "approach" ? " · 移动路径" : " · 操作工位"), $("training-cell")).value = c.id;
      for (const id of c.tasks) trainingCellByTask.set(id, c);
    }
    const uniqueModels = new Set(cells.map((c) => c.usd_sha256)).size;
    $("training-count").textContent = cells.length + " 个工位分组 · " + uniqueModels +
      " 个独立 USD · " + trainingCellByTask.size + " 项任务";
    const budget = $("training-budget");
    budget.replaceChildren();
    $("training-capacity").hidden = !lib.capacity;
    if (lib.capacity) {
      for (const gib of Object.keys(lib.capacity)) node("option", gib + " GiB", budget).value = gib;
      budget.value = lib.capacity["12"] ? "12" : budget.options[0].value;
      const showBudget = () => {
        const measured = lib.capacity[budget.value];
        for (const mode of ["full", "workcell"]) {
          $("budget-bar-" + mode).style.width = (100 * measured[mode] / Math.max(1, measured.full, measured.workcell)) + "%";
          $("budget-" + mode).value = measured[mode] ? measured[mode] + " 个环境" : "暂无通过档位";
        }
      };
      budget.onchange = showBudget;
      showBudget();
    }
    const tested = lib.runs.find((run) => run.mode === "workcell");
    $("training-benchmark-title").textContent = tested ? lib.cells[tested.workcell].station + " 工位与整室的头部单相机实测" : "并行采集实测";
    $("training-protocol").textContent = lib.protocol;
    $("training-coverage").textContent = lib.coverage;
    $("training-runs").replaceChildren();
    for (const run of lib.runs) {
      const row = node("tr", undefined, $("training-runs"));
      const scopeLabel = run.mode === "full" ? "整室" : lib.cells[run.workcell].station + " 工位";
      for (const value of [scopeLabel + (run.replicate ? " · 复测" : ""), run.envs, run.peak_mib.toLocaleString() + " MiB",
        run.startup_to_first_frame_s?.toFixed(1) || "—", run.transitions_per_s.toFixed(1), run.camera_frames_per_render_read_s?.toFixed(1) || "—", run.observations_per_s.toFixed(1)]) node("td", value, row);
      const link = node("a", "下载", node("td", undefined, row));
      link.href = run.data.url;
      link.setAttribute("aria-label", scopeLabel + " " + run.envs + " 环境动作、状态和 RGB-D 原始数据");
    }
    $("training-materials").href = lib.materials;
    $("training-full").href = lib.fullRoom;
    $("training-evidence").hidden = !lib.evidence;
    if (lib.evidence) {
      $("training-evidence").href = lib.evidence;
      $("training-evidence").textContent = lib.completeBenchmark ? "下载对照数据与显存采样 ↓" : "查看已发布的采集数据 ↗";
    }
    $("training-film").closest("details").hidden = !lib.preview;
    if (lib.preview) {
      const sample = lib.runs.find((run) => run.mode === "workcell" && run.envs === 2);
      $("training-film-title").textContent = (sample ? lib.cells[sample.workcell].station + " 工位 · " : "") + "双环境实采 RGB-D · 2 fps 回放";
      $("training-film").src = "assets/f3-training/" + exp.id + ".mp4";
    }
    else $("training-film").removeAttribute("src");
    const goToTask = (id) => {
      const t = data.tasks.find((x) => x.id === id);
      if (t) selectScene(t.scene, t.start, true, mode, trainingDebug);
    };
    const examples = Object.keys(lib.episodes || {});
    $("training-example").hidden = !examples.length;
    $("training-example").onclick = () => {
      goToTask(examples[0]);
      $("training-launch").open = $("episode-preview").open = true;
      $("episode-preview").scrollIntoView({block:"center"});
    };
    $("training-cell").onchange = () => goToTask(lib.cells[$("training-cell").value].tasks[0]);
    $("training-task").onchange = () => goToTask($("training-task").value);
    $("training-stage-preview").onclick = () => {
      const task = here();
      if (scope !== task.scene) selectScene(task.scene, ix, true, mode, trainingDebug);
      const stage = scopeScene()?.spatial;
      if (!stage?.preview) return;
      const sample = $("workcell-sample"), capture = $("workcell-preview");
      sample.open = true;
      if (capture.getAttribute("src") !== stage.preview) capture.src = stage.preview;
      sample.scrollIntoView({block:"center"});
      capture.play().catch(e => { if (e.name !== "AbortError") showError("请点击播放器开始播放"); });
    };
    $("training-video").onclick = () => {
      const task = here();
      selectScene(task.scene, task.start, true, "video");
      $("monitor-title").scrollIntoView({block:"center"});
      playClip();
    };
    $("training-debug").onclick = () => {
      const t = here();
      selectScene(t.scene, ix, true, "debug", true);
      $("monitor-title").scrollIntoView({block:"center"});
    };
  }
  function updateTraining(task) {
    if (shownTrainingTask === task.id) return;
    const c = trainingCellByTask.get(task.id);
    if (!c) return;
    if (shownCell !== c.id) {
      $("training-cell").value = c.id;
      $("training-task").replaceChildren();
      const scenes = new Set();
      for (const id of c.tasks) {
        const t = data.tasks.find((x) => x.id === id);
        if (!t) throw Error("训练工位引用了未知任务 " + id);
        scenes.add(t.scene);
        node("option", id + " · " + taskLabel(t), $("training-task")).value = id;
      }
      const stats = $("training-stats");
      stats.replaceChildren();
      for (const [name, count, full] of [["已加载场景节点", c.prims, exp.training.source.prims],
          ["已启用碰撞体", c.colliders, exp.training.source.colliders]]) {
        const box = node("div", undefined, stats);
        node("span", name, box);
        node("strong", count.toLocaleString(), box);
        node("small", "整室 " + full.toLocaleString() + " · 减少 " + (100 * (1 - count / full)).toFixed(1) + "%", box);
      }
      $("training-origin").textContent = c.tasks.length + " 项任务共用这个 USD。对应实验阶段为 " +
        [...scenes].map((id) => stages[id] || id).join("、") + "。" +
        (c.stationaryVisualBodies ? "其中 " + c.stationaryVisualBodies + " 个远处道具仅用于画面，复位后固定在原位。" : "");
      $("training-download").href = c.download;
      shownCell = c.id;
    }
    $("training-task").value = task.id;
    const [first, last, rows] = c.boundaries[task.id];
    $("training-entry").textContent = task.id + " · 原实验物理步 " + first.toLocaleString() + "–" +
      last.toLocaleString() + " · " + (rows > 1 ? (rows - 1).toLocaleString() + " 个相邻状态转移" : "单帧事件，可检查工位初态");
    $("training-launch").hidden = !exp.training.completeBenchmark;
    const stage = exp.scenes.find(s => s.id === task.scene);
    $("training-launch-source").href = stage.download;
    $("training-stage-preview").hidden = !stage.spatial?.preview;
    $("training-sensor-data").hidden = !stage.spatial?.sensor_download;
    if (stage.spatial?.sensor_download) $("training-sensor-data").href = stage.spatial.sensor_download;
    $("training-launch-code").href = exp.training.evidence;
    const episode = exp.training.episodes?.[task.id];
    const downloadEpisode = $("training-episode");
    downloadEpisode.hidden = !episode;
    const episodeFilm = $("episode-film");
    episodeFilm.pause();
    $("episode-preview").hidden = !episode;
    if (episode) episodeFilm.src = episode.video;
    else episodeFilm.removeAttribute("src");
    if (episode) {
      downloadEpisode.href = episode.url;
      downloadEpisode.textContent = "下载本任务完整实采 · " + episode.envs + " 环境 × " + episode.steps + " 步 ↓";
    } else {
      downloadEpisode.removeAttribute("href");
    }
    const quoteArg = (value) => "'" + value.replaceAll("'", "'\\''") + "'";
    const argv = ["python ag1_v12_render/pro6000_rtx_launch.py --gpu 0",
      "--target-script f3_atomic/complex/training_rollout.py --",
      quoteArg("./cell/workcells/" + c.id + ".json") + " ./native_stage_zips " + quoteArg("./collected/" + task.id),
      "--gpu 0 --envs 2 --tasks " + quoteArg(task.id) + " --steps " + (rows - 1)];
    $("training-command").textContent = rows > 1 ? argv.join(" ") : "此任务是单帧事件，阶段 ZIP 含入口状态。";
    shownTrainingTask = task.id;
  }
  function address(push = false) {
    const params = new URLSearchParams({
      experiment: exp.id,
      scene: scope,
      frame: String(ix),
      view: mode,
      camera: data.cameras[cam] || data.cameras[0],
    });
    if (executionItem) params.set("execution", executionItem);
    review.writeUrl(params);
    if (executionGeometry && mode==="debug") params.set("scopeModel","execution");
    if (mode === "debug") params.set("focus", focus);
    if (mode === "debug" && trainingDebug) params.set("workcell", "1");
    const url = new URL(location.href);
    url.hash = params.toString();
    if (embedded) {
      const home = new URL("/ominilab-status/index.html", document.baseURI);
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
    worldVersion++;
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
    const spatial = spatialTarget();
    const wantRoom = spatial?.room || roomUrlFor(exp);
    if (worldRoomUrl && worldRoomUrl !== wantRoom) {
      disposeWorld();
    }
    if (!worldPromise) {
      worldRoomUrl = wantRoom;
      const roomTarget = wantRoom;
      const revision = worldVersion;
      worldPromise = import("./f3-debug.js")
        .then((m) =>
          m.mount(
            $("world"),
            (name) => {
              $("picked").textContent = "选中对象 · " + name;
              $("object-pick").value = name.split(" · ")[0];
            },
            roomTarget,
            () => revision === worldVersion,
            spatial?.files,
          ),
        )
        .catch((e) => {
          if (revision === worldVersion) {
            worldPromise = null;
            worldRoomUrl = null;
          }
          throw e;
        });
    }
    try {
      const mounted = await worldPromise;
      if (!mounted || worldRoomUrl !== wantRoom) return;
      world = mounted;
      if (mode !== "debug") return;
      $("world-tools").inert = false;
      if (world.identity !== (spatial?.geometry || data.geometry))
        throw Error("三维场景和采集场景签名不一致");
      const t = here();
      world.trail(data.frames, trainingDebug ? t.start : start, trainingDebug ? t.start+t.count-1 : end);
      $("world").dataset.scope = exp.id + "/" + (trainingDebug ? spatial.id : scope);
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
      if (mode === "debug" && (spatialTarget()?.room || roomUrlFor(exp)) === wantRoom) showError("三维场景加载失败 · " + e.message);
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
    if(executionGeometry && mode!=="debug"){
      executionGeometry=null;trainingDebug=false;renderSelection();
    }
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
    review.movieUI(mode,scope,playingChapter,data.frames[ix].t);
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
    updateTraining(task);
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
        ? (trainingDebug ? "3D · 训练工位" : "3D · USD 工程视图")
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
          mode==="video" && playingChapter ? "遥测采样步 / 仿真时刻" : "物理步 / 仿真时刻",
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
    selectMedia(Math.max(start,Math.min(end,ix)));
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
    $("crumb-scope").textContent = executionGeometry ? sceneShort(scene)+" / "+executionItem : scene ? sceneShort(scene) : "完整实验";
    $("data-title").textContent = scene ? scene.title : exp.title;
    const rows = list.reduce((a, t) => a + t.rows, 0);
    const count = end - start + 1;
    $("metrics").replaceChildren();
    for (const [v, k] of [
      [scene ? 1 : exp.scenes.length, "子场景"],
      [list.length, isComplex() ? "原生控制片段" : "任务"],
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
    const atomic = $("atomic-download");
    atomic.hidden = !exp.atomic_capture;
    if (exp.atomic_capture) {
      atomic.href = exp.atomic_capture.url;
      atomic.textContent = "下载逐任务 RGB-D · 全实验 " + exp.atomic_capture.tasks + " 项 ↓";
    } else atomic.removeAttribute("href");
    const spatial = scene?.spatial;
    const capture = $("workcell-preview");
    const sample = $("workcell-sample");
    capture.pause();
    capture.removeAttribute("src");
    capture.load();
    sample.open = false;
    sample.hidden = !spatial?.preview;
    sample.ontoggle = () => {
      if (sample.open && spatial?.preview && !capture.hasAttribute("src"))
        capture.src = spatial.preview;
      if (!sample.open) capture.pause();
    };
    for (const [id, url] of [["workcell-download", spatial?.download], ["sensor-download", spatial?.sensor_download]]) {
      const link = $(id);
      link.hidden = !url;
      if (url) link.href = url; else link.removeAttribute("href");
    }
    if (spatial)
      $("data-note").textContent += " 独立 USD 保留 " + format(spatial.prims) + " / " + format(spatial.full_prims) + " 个场景节点。";
    if (spatial?.benchmark) {
      const b = spatial.benchmark;
      $("data-note").textContent += " 三机位几何采集（含写盘）实测由 " +
        b.full_fps.toFixed(2) + " 提高到 " + b.workcell_fps.toFixed(2) + " 组/秒。";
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
    if(executionGeometry)$("task-title").textContent=executionItem+" · 原生执行片段";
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
  function selectScene(id, frame, push = true, nextMode = mode, useWorkcell = false, geometry = null) {
    if (review.enabled && review.activePage !== "workflow") {
      review.setPage("workflow");
      if (nextMode === mode && !geometry && !useWorkcell) nextMode = "video";
    }
    executionGeometry = geometry;
    stop();
    trainingDebug = useWorkcell;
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
      const [pack, media, native] = await Promise.all([
        json(item.studio.timeline),
        json(item.studio.videos),
        ["iodine_clock_c28","solgel_limn2o4"].includes(item.id) ? review.data() : null,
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
        const spatial = item.scenes.find((s) => s.id === sid)?.spatial;
        if (spatial && (spatial.source_geometry !== pack.geometry ||
            spatial.dataset_sha256 !== item.receipt.subscene_archives.find((a) => a.scene === sid)?.sha256))
          throw Error("空间子场景与实验回执不匹配 · " + sid);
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
      review.open(item,pack,opts,native);
      trainingDebug = !!(item.training && opts.workcell && opts.view === "debug");
      initTraining();
      initExecutions(opts.execution,opts.executionModel);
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
      const [stage,n] = (opts.native?.get("rtx") || "").split("/");
      const at = Number(n);
      if (mode === "video" && stage && playingChapter?.id===stage &&
          Number.isInteger(at) && at>=0 && at<playingChapter.clock.length) {
        const seconds=playingChapter.start+at/playingChapter.fps;
        seekClip(seconds);
        review.movieUI(mode,scope,playingChapter,seconds);
        address();
      }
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
      id: q.get("experiment") || (!query.includes("=") && query) || null,
      native: q,
      scene: q.get("scene"),
      execution: q.get("execution"), executionModel:q.get("scopeModel")==="execution",
      frame: q.has("frame") ? Number(q.get("frame")) : null,
      view: q.get("view"),
      workcell: q.get("workcell") === "1",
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
        geometry: scopeScene()?.spatial?.geometry || data.geometry,
        source_geometry: data.geometry,
        workcell: scopeScene()?.spatial || null,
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
      trainingDebug = false;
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
    $("training-jump").onclick = () => {
      $("training").open = true;
      scrollToWorkspacePanel($("training"));
    };
    $("training").ontoggle = () => {
      if (!$("training").open) {
        $("episode-film").pause();
        $("training-film").pause();
      }
    };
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
      selectExperiment(opts.id || "solgel_limn2o4", opts);
    });
    window.addEventListener("popstate", () => {
      const p = locationOptions();
      selectExperiment(p.id || "solgel_limn2o4", p);
    });
    const p = locationOptions();
    await selectExperiment(p.id || "solgel_limn2o4", p);
  } catch (e) {
    $("load").textContent = "实验目录读取失败 · " + e.message;
  }
})();
