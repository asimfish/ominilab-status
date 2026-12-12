/* F2 grasp viewer: hand -> object -> object pose -> grasp gesture and simplified contact keypoints.
   Only the signed-in loader requests the encrypted release snapshot. */
(async function () {
  "use strict";
  const $ = id => document.getElementById(id);
  OL.initTheme($("themeBtn"));
  const esc = OL.esc;
  const labels = {
    "sl:glass_beaker_100ml": "玻璃烧杯 · 100 mL",
    "sl:Plastic_Graduated_Cylinder_100ml": "塑料量筒 · 100 mL",
    "sl:Plastic_Graduated_Cylinder_500ml": "塑料量筒 · 500 mL",
    "sl:clear_reagent_bottle_large": "透明试剂瓶 · 大号",
    "sl:brown_reagent_bottle_large": "棕色试剂瓶 · 大号",
    "sl:Centrifuge_Tube": "离心管",
    "sl:Plastic_Test_Tube_20ml": "塑料试管 · 20 mL",
    "sl:glass_test_tube_20ml": "玻璃试管 · 20 mL",
    "sl:Funnel": "漏斗"
  };
  const categories = {beaker: "烧杯", graduated_cylinder: "量筒", reagent_bottle: "试剂瓶", labware_other: "离心管",
    test_tube: "试管", funnel: "漏斗"};
  const hands = {left: {name: "左手", model: "arm1 / hand1"}, right: {name: "右手", model: "arm2 / hand2"}};
  const families = {all: "全部", wrap: "包握", pinch: "指尖捏（旧版）"};
  const phases = {PRELOAD: "预载", AIR_HOLD: "悬停", CARRY: "搬运"};
  const digits = {"1": "拇指", "2": "食指", "3": "中指", "4": "无名指", "5": "小指", palm: "手掌"};
  const fmt = (x, n = 1) => Number(x).toFixed(n);
  const signed = (x, unit) => (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x) + unit;
  const param = new URLSearchParams(location.hash.slice(1));
  const state = {side: param.get("hand"), asset: param.get("asset"), family: param.get("family") || "all",
    pose: Number(param.get("pose")) || 0, sample: param.get("sample"),
    phase: Object.hasOwn(phases, param.get("phase")) ? param.get("phase") : "AIR_HOLD"};
  let data, byId, assets;

  const sideOf = r => r.hand_binding.handedness;
  const familyOk = r => state.family === "all" || r.family === state.family;
  const samplesFor = (asset, side) => data.samples.filter(r => r.asset === asset && sideOf(r) === side && familyOk(r));
  function posesFor(asset, side) {
    return (data.poses[asset + "|" + side] || []).map((p, i) => ({...p, index: i, rows: p.samples.map(id => byId[id]).filter(familyOk)}))
      .filter(p => p.rows.length);
  }
  function poseLabel(p) {
    const parts = [];
    if (p.dx_mm || p.dy_mm) parts.push("x " + signed(p.dx_mm, "") + " · y " + signed(p.dy_mm, " mm"));
    if (p.dyaw_deg) parts.push("朝向 " + signed(p.dyaw_deg, "°"));
    return parts.length ? parts.join("，") : "基准位姿";
  }
  function syncUrl() {
    const q = new URLSearchParams({hand: state.side, asset: state.asset, family: state.family, pose: state.pose,
      sample: state.sample || "", phase: state.phase});
    history.replaceState(null, "", "#" + q);
  }
  function metric(label, value) { return '<div><dt>' + label + '</dt><dd>' + value.toLocaleString("zh-CN") + '</dd></div>'; }
  function table(head, rows) {
    return '<div class="gs-tablewrap"><table><thead><tr>' + head.map(h => '<th scope="col">' + h + '</th>').join("") +
      '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(v => '<td>' + v + '</td>').join("") + '</tr>').join("") +
      '</tbody></table></div>';
  }
  function pressed(cond) { return ' aria-pressed="' + (cond ? "true" : "false") + '"'; }

  /* ---------- drawing ---------- */
  function polygon(pts, flipY) { return pts.map(([x, y]) => x.toFixed(1) + "," + (flipY ? -y : y).toFixed(1)).join(" "); }
  function drawView(row, which) {
    const v = row.view, kps = v.keypoints[state.phase].points, side = which === "side";
    const pick = p => side ? [p[0], p[2]] : [p[0], p[1]];
    const shapes = [];
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    const grow = pts => pts.forEach(([x, y]) => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); });
    const vessel = v.vessel[which];
    grow(vessel);
    const links = Object.entries(v.links).map(([name, l]) => ({name, digit: l.digit, pts: l[which]})).filter(l => l.pts.length >= 3);
    // Palm and wrist first, then fingers, so the digits stay visible on top.
    links.sort((a, b) => (a.digit === "palm" ? 0 : 1) - (b.digit === "palm" ? 0 : 1));
    links.forEach(l => grow(l.pts));
    const pad = 8;
    minx -= pad; maxx += pad; miny -= pad; maxy += pad;
    const w = maxx - minx, h = maxy - miny;
    shapes.push('<polygon class="gs-vessel" points="' + polygon(vessel, true) + '"/>');
    for (const l of links) shapes.push('<polygon class="gs-link gs-d' + l.digit + '" points="' + polygon(l.pts, true) + '"><title>' + esc(digits[l.digit] || l.digit) + ' · ' + esc(l.name) + '</title></polygon>');
    kps.forEach((k, i) => {
      const [x, y] = pick(k.p), n = side ? [k.n[0], k.n[2]] : [k.n[0], k.n[1]];
      const len = Math.hypot(n[0], n[1]);
      if (len > .2) {
        const sx = x + 14 * n[0] / len, sy = y + 14 * n[1] / len;
        shapes.push('<line class="gs-force" x1="' + sx.toFixed(1) + '" y1="' + (-sy).toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + (-y).toFixed(1) + '" marker-end="url(#gs-arrow)"/>');
      }
      shapes.push('<circle class="gs-kp gs-d' + k.digit + '" cx="' + x.toFixed(1) + '" cy="' + (-y).toFixed(1) + '" r="3.2"><title>' +
        (i + 1) + ' · ' + esc(digits[k.digit]) + ' · ' + fmt(k.f, 2) + ' N</title></circle>');
      // Put the number outside the vessel, along the contact normal, so neighbouring contacts stay readable.
      const lx = len > .2 ? x + 19 * n[0] / len : x + 4, ly = len > .2 ? y + 19 * n[1] / len : y + 4;
      shapes.push('<text class="gs-kplabel" text-anchor="middle" dominant-baseline="middle" x="' + lx.toFixed(1) + '" y="' + (-ly).toFixed(1) + '">' + (i + 1) + '</text>');
    });
    const title = side ? "侧视（手掌在左，竖直向上为 z）" : "俯视（手掌在左，物体轴线为原点）";
    const scale = '<line class="gs-scale" x1="' + (minx + 4).toFixed(1) + '" y1="' + (-miny - 4).toFixed(1) + '" x2="' + (minx + 24).toFixed(1) + '" y2="' + (-miny - 4).toFixed(1) + '"/>' +
      '<text class="gs-scaletext" x="' + (minx + 4).toFixed(1) + '" y="' + (-miny - 7).toFixed(1) + '">20 mm</text>';
    return '<figure class="gs-view"><svg viewBox="' + minx.toFixed(1) + ' ' + (-maxy).toFixed(1) + ' ' + w.toFixed(1) + ' ' + h.toFixed(1) +
      '" role="img" aria-label="' + esc(title) + '"><defs><marker id="gs-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="gs-arrowhead"/></marker></defs>' +
      shapes.join("") + scale + '</svg><figcaption>' + esc(title) + '</figcaption></figure>';
  }
  function legend(row) {
    const used = new Set(row.view.keypoints[state.phase].points.map(k => k.digit));
    return '<ul class="gs-legend">' + ["1", "2", "3", "4", "5", "palm"].map(d => '<li><span class="gs-swatch gs-d' + d + '"></span>' +
      digits[d] + (used.has(d) ? ' <em>接触</em>' : '') + '</li>').join("") + '<li><span class="gs-swatch gs-vesselswatch"></span>物体轮廓</li><li><span class="gs-arrowkey"></span>指向物体的接触力方向</li></ul>';
  }

  /* ---------- panels ---------- */
  function renderHands() {
    $("gs-hands").innerHTML = Object.entries(hands).map(([k, h]) => {
      const n = data.samples.filter(r => sideOf(r) === k && familyOk(r)).length;
      return '<button type="button" class="gs-handbtn" data-hand="' + k + '"' + pressed(state.side === k) + '><strong>' + h.name +
        '</strong><span>' + h.model + ' · ' + n + ' 个样本</span></button>';
    }).join("");
    // The grasp-type filter only matters once wrap grasps have been qualified next to the legacy pinches.
    $("gs-families").hidden = !data.samples.some(r => r.family === "wrap");
    $("gs-families").innerHTML = Object.entries(families).map(([k, label]) => {
      const n = data.samples.filter(r => k === "all" || r.family === k).length;
      return '<button type="button" data-family="' + k + '"' + pressed(state.family === k) + (n ? '' : ' disabled') + '>' + label + ' <span class="gs-count">' + n + '</span></button>';
    }).join("");
  }
  function renderObjects() {
    $("gs-objects").innerHTML = assets.map(a => {
      const rows = samplesFor(a, state.side), poses = posesFor(a, state.side);
      const cat = categories[(data.samples.find(r => r.asset === a) || {}).category] || "";
      const wraps = rows.filter(r => r.family === "wrap").length;
      return '<button type="button" class="gs-objcard" data-asset="' + esc(a) + '"' + pressed(state.asset === a) + (rows.length ? '' : ' disabled') + '>' +
        '<span class="gs-objcat">' + esc(cat) + '</span><strong>' + esc(labels[a] || a) + '</strong>' +
        '<span class="gs-objmeta">' + (rows.length ? poses.length + ' 个位姿 · ' + rows.length + ' 个样本' + (wraps ? ' · 包握 ' + wraps : '') : '该手暂无样本') + '</span></button>';
    }).join("");
  }
  function renderPoses() {
    const poses = posesFor(state.asset, state.side);
    if (!poses.some(p => p.index === state.pose)) state.pose = poses.length ? poses[0].index : 0;
    $("gs-poses").innerHTML = '<p class="gs-note">位姿按物体在台面上的实测摆放分组：相对基准位姿的平移和绕竖直轴的朝向。</p><ol class="gs-poselist">' +
      poses.map((p, n) => '<li><button type="button" data-pose="' + p.index + '"' + pressed(p.index === state.pose) + '><span class="gs-posenum">位姿 ' + (n + 1) + '</span>' +
        '<span class="gs-posedesc">' + esc(poseLabel(p)) + '</span><span class="gs-posecount">' + p.rows.length + ' 个样本' +
        (p.rows.some(r => r.family === "wrap") ? ' · 包握' : '') + '</span></button></li>').join("") + '</ol>';
    return poses.find(p => p.index === state.pose);
  }
  function renderDetail(pose) {
    if (!pose) { $("gs-detail").innerHTML = '<div class="gs-body"><p>该物体的这只手在当前筛选下暂无已验收样本。</p></div>'; return; }
    if (!pose.rows.some(r => r.sample_id === state.sample)) state.sample = (pose.rows.find(r => data.videos[r.sample_id]) || pose.rows[0]).sample_id;
    const row = byId[state.sample];
    const p = row.phases[state.phase], kp = row.view.keypoints[state.phase].points;
    const variants = pose.rows.length > 1 ? '<div class="gs-variants" role="group" aria-label="同一位姿下的样本">' + pose.rows.map((r, i) =>
      '<button type="button" data-sample="' + r.sample_id + '"' + pressed(r.sample_id === state.sample) + '>样本 ' + (i + 1) + (data.videos[r.sample_id] ? ' · 有回放' : '') + '</button>').join("") + '</div>' : '';
    const fam = row.family === "wrap" ? '<span class="gs-badge gs-wrap">包握</span>' : '<span class="gs-badge gs-pinch">指尖捏（旧版）</span>';
    const clip = data.videos[row.sample_id];
    const video = clip ? '<details class="gs-videobox"><summary>Isaac Sim 双视角回放（' + clip.frames + ' 帧）</summary><figure class="gs-video"><video controls playsinline preload="none" poster="' + esc(clip.poster) + '" src="' + esc(clip.src) + '"></video></figure></details>' : '';
    const pl = row.view.placement;
    $("gs-detail").innerHTML =
      '<div class="gs-head"><div><h3>' + esc(labels[row.asset] || row.asset) + ' · ' + hands[sideOf(row)].name + ' · ' + esc(poseLabel(pose)) + '</h3>' +
      '<p class="gs-meta">' + fam + ' 样本 ' + esc(row.sample_id.slice(0, 10)) + ' · 抬升 ' + fmt(row.max_lift_mm) + ' mm · ' + row.native_steps.toLocaleString() + ' 步原生仿真</p></div></div>' +
      '<div class="gs-body">' + variants +
      '<div class="gs-segment gs-phase" role="group" aria-label="取放阶段">' + Object.entries(phases).map(([k, v]) => '<button type="button" data-phase="' + k + '"' + pressed(state.phase === k) + '>' + v + '</button>').join("") + '</div>' +
      '<h4>抓取手势</h4><div class="gs-views">' + drawView(row, "top") + drawView(row, "side") + '</div>' + legend(row) +
      '<h4>抓取后精简关键点 <span class="gs-meta">第 ' + p.tick + ' 步 · ' + kp.length + ' 个接触 · 物体坐标系</span></h4>' +
      table(["编号", "手指", "指段", "X / mm", "Y / mm", "Z / mm", "法向力 / N"], p.keypoints.map((k, i) => {
        const d = k.pad.split("_link_")[1].split("_")[0];
        return ['<span class="gs-dot gs-d' + d + '"></span>' + (i + 1), digits[d], esc(k.pad.split("/").pop()), ...k.position_object_m.map(x => fmt(x * 1000)), fmt(k.measured_normal_force_N, 2)];
      })) +
      '<p class="gs-note">关键点是该阶段维持抓取所需的最少接触（由原生仿真实测的全部接触精简得到）；图中箭头为接触力方向。物体摆放：台面 x ' + fmt(pl.x_mm) + ' mm，y ' + fmt(pl.y_mm) + ' mm，朝向 ' + fmt(pl.yaw_deg) + '°，抓取高度 ' + fmt(pl.grasp_z_mm) + ' mm。</p>' +
      video +
      '<details><summary>关节目标与校验值</summary>' + table(["主动关节", "闭合目标 / rad"], row.active_joint_order.map((n, i) => [esc(n), fmt(row.closure_target_rad[i], 4)])) +
      '<pre>' + Object.entries(row.stream_sha256).map(([k, v]) => esc(k) + "  " + esc(v)).join("\n") + '</pre>' +
      '<button type="button" class="gs-linkbtn" id="gs-download">下载当前样本 JSON</button></details></div>';
  }
  function render() {
    renderHands(); renderObjects();
    const pose = renderPoses();
    renderDetail(pose);
    syncUrl();
  }
  function firstAsset(side) { return assets.find(a => samplesFor(a, side).length); }
  function download() {
    const row = byId[state.sample];
    const blob = new Blob([JSON.stringify({release: data.release, sample: row}, null, 2)], {type: "application/json"});
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = "grasp-" + row.sample_id + ".json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  try {
    const response = await fetch("data/grasp-sampling.json" + (window.OL_BUILD ? "?v=" + encodeURIComponent(window.OL_BUILD) : ""));
    if (!response.ok) throw Error("HTTP " + response.status);
    data = await response.json();
    byId = Object.fromEntries(data.samples.map(r => [r.sample_id, r]));
    assets = [...new Set(data.samples.map(r => r.asset))].sort((a, b) => Object.keys(labels).indexOf(a) - Object.keys(labels).indexOf(b));
    if (!Object.hasOwn(hands, state.side)) state.side = "left";
    if (!Object.hasOwn(families, state.family)) state.family = "all";
    if (!assets.includes(state.asset) || !samplesFor(state.asset, state.side).length) state.asset = firstAsset(state.side);
    const wraps = data.samples.filter(r => r.family === "wrap").length;
    $("gs-metrics").innerHTML = metric("物体", assets.length) + metric("已验收样本", data.samples.length) +
      metric("包握样本", wraps) + metric("物体位姿", Object.values(data.poses).reduce((n, v) => n + v.length, 0));
    $("gs-coverage").innerHTML = table(["物体", "左手位姿", "右手位姿", "左手样本", "右手样本"], assets.map(a => [esc(labels[a] || a),
      (data.poses[a + "|left"] || []).length, (data.poses[a + "|right"] || []).length,
      data.samples.filter(r => r.asset === a && sideOf(r) === "left").length, data.samples.filter(r => r.asset === a && sideOf(r) === "right").length])) +
      '<small>验收目录 ' + esc(data.release) + '</small><small>蒙特卡洛采样器 ' + esc(data.sampler) + '</small>';
    $("gs-panel").addEventListener("click", e => {
      const btn = e.target.closest("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.hand) {
        state.side = btn.dataset.hand;
        if (!samplesFor(state.asset, state.side).length) state.asset = firstAsset(state.side);
        state.pose = 0; state.sample = null;
      } else if (btn.dataset.family) {
        state.family = btn.dataset.family;
        if (!samplesFor(state.asset, state.side).length) state.asset = firstAsset(state.side) || state.asset;
        state.sample = null;
      } else if (btn.dataset.asset) { state.asset = btn.dataset.asset; state.pose = 0; state.sample = null; }
      else if (btn.dataset.pose) { state.pose = Number(btn.dataset.pose); state.sample = null; }
      else if (btn.dataset.sample) state.sample = btn.dataset.sample;
      else if (btn.dataset.phase) state.phase = btn.dataset.phase;
      else if (btn.id === "gs-download") { download(); return; }
      else return;
      render();
    });
    render(); $("gs-status").hidden = true; $("gs-panel").hidden = false;
  } catch (e) {
    $("gs-status").textContent = "F2 发布数据加载失败，请刷新页面重试。";
    console.error("F2 grasp sampling", e);
  }
})();
