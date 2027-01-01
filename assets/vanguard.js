/* vanguard.html — 先锋实验直播控制台.
   Three views over the vanguard experiments:
   - 直播控制台 (console): an "on air" program monitor + a multiview wall (one preview monitor per experiment × channel:
     plan, scene 3D, collection, training, evaluation, full run) + a shared timeline + a merged live feed.
     Layout ideas from Foxglove (panel layouts), Rerun (one shared timeline) and LeRobot's dataset visualizer (episode video + plots).
   - 对比 (compare): both experiments side by side on one channel.
   - 十步详情 (detail): the 10 stages with their tables.
   Data: window.VANGUARD (data/vanguard.js), refreshed by polling data/vanguard.json every 60 s. */
(function () {
  "use strict";
  var V = window.VANGUARD, S = window.STATUS, OL = window.OL, esc = OL.esc;
  var $ = function (sel) { return document.querySelector(sel); };
  OL.initTheme($("#themeBtn"));
  var steps = S && S.pipeline ? S.pipeline.steps : [];
  $("#tabs").innerHTML = '<a class="tab" href="agents.html">Plan &amp; progress</a><a class="tab" href="updates.html">进展快报</a><a class="tab" aria-selected="true" href="vanguard.html">先锋实验</a><a class="tab" href="progress.html">子任务进度</a><a class="tab" href="datasets.html">数据集</a><a class="tab" href="orchestration.html">实验任务库</a>' + steps.map(function (s) {
    return '<a class="tab ' + esc(s.id) + '" href="index.html#' + esc(s.groups[0]) + '"><span class="badge" aria-hidden="true">' + esc(s.n) + "</span>" + esc(s.title) + "</a>";
  }).join("") + '<a class="tab" href="catalog.html">Assets &amp; scenes</a><a class="tab" href="real2sim.html">Real2sim</a><a class="tab" href="index.html#summary">Goals &amp; timeline</a>';
  if (!V || !V.experiments || !V.experiments.length) { $("#updated").textContent = "先锋数据加载失败。"; return; }

  // ---------------- vocabulary ----------------
  var STAGE = {
    paper: ["论文与方案", "选一篇开放全文的论文，把实验写成机器人能执行的步骤"],
    scene: ["场景搭建", "在已批准的实验室里，用叠加层加上实验要用的东西，原场景不改"],
    assets: ["资产选择", "每一步用哪件资产：房间里原有的，还是叠加层新加的"],
    labels: ["资产标注", "关节和限位、药品位置、抓取点、操作名"],
    areas: ["原子任务区域", "把实验室分成工位：机器人站在哪、在那里做哪些原子任务"],
    scripted: ["脚本完整跑通", "先不用学习策略，用规划器把整个实验从头到尾跑一遍"],
    collect: ["数据采集", "每个技能用脚本示教，批量采集训练数据"],
    train: ["策略训练", "用 DP（扩散策略）学每个技能"],
    eval: ["单项评测", "每个技能单独测成功率"],
    fullrun: ["完整执行", "调度器按步骤调用学到的技能和移动，完整做一次实验"]
  };
  var CH = [["plan", "方案"], ["scene", "场景 3D"], ["collect", "采集"], ["train", "训练"], ["eval", "评测"], ["fullrun", "完整执行"]];
  var CHN = {}; CH.forEach(function (c) { CHN[c[0]] = c[1]; });
  var STAGE2CH = { paper: "plan", scene: "scene", assets: "scene", labels: "scene", areas: "scene", scripted: "fullrun", collect: "collect", train: "train", eval: "eval", fullrun: "fullrun" };
  var ST = { done: ["✓", "已完成", "--good"], run: ["●", "进行中", "--run"], todo: ["○", "未开始", "--idle"], block: ["▲", "卡住了", "--bad"] };
  var AST = { ok: ["正常", "--good"], stand_in: ["替身", "--warn"], missing: ["缺", "--bad"], done: ["已完成", "--good"], run: ["进行中", "--run"], todo: ["未开始", "--idle"], partial: ["部分", "--warn"], no: ["够不到", "--bad"] };
  var KIND = { ok: ["✓", "--good", "完成"], info: ["•", "--run", "进展"], warn: ["!", "--warn", "注意"], fail: ["✕", "--bad", "失败"] };
  var MCAT = { scripted: "脚本运行", collect: "数据采集", eval: "评测", fullrun: "完整执行", scene: "场景", labels: "标注", areas: "工位", train: "训练", assets: "资产" };
  var SCOL = ["--vs1", "--vs2", "--vs3", "--vs4"];   // stream identity colours (validated palette, light and dark)
  var ADDED = 0x1baf7a, USED = 0xeda100;              // 3D highlight: added = aqua, used = amber (not the stream colours)

  // ---------------- helpers ----------------
  function chip(s) { var x = ST[s] || ST.todo; return '<span class="upd-st" style="--c:var(' + x[2] + ')"><i aria-hidden="true">' + x[0] + "</i>" + x[1] + "</span>"; }
  function achip(s) { var x = AST[s]; return x ? '<span class="upd-st" style="--c:var(' + x[1] + ')">' + x[0] + "</span>" : esc(s || ""); }
  function meter(v, t) { var p = t ? Math.max(0, Math.min(100, v / t * 100)) : 0; return '<span class="upd-meter" role="img" aria-label="' + v + " / " + t + '"><i style="width:' + p.toFixed(1) + '%"></i></span>'; }
  function tms(t) { var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)Z$/.exec(t || ""); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function when(t) { var ms = tms(t); if (ms == null) return ""; var d = new Date(ms), b = new Date(ms + 8 * 3600e3); return (d.getUTCMonth() + 1) + "-" + d.getUTCDate() + " " + p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + " UTC（北京 " + p2(b.getUTCHours()) + ":" + p2(b.getUTCMinutes()) + "）"; }
  function hm(t) { var ms = tms(t); if (ms == null) return ""; var d = new Date(ms), b = new Date(ms + 8 * 3600e3); return p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + "<small>（" + p2(b.getUTCHours()) + ":" + p2(b.getUTCMinutes()) + "）</small>"; }
  function ago(t) { var ms = tms(t); if (ms == null) return ""; var n = Math.round((Date.now() - ms) / 60000); return n < 1 ? "刚刚" : n < 60 ? n + " 分钟前" : n < 2880 ? Math.round(n / 60) + " 小时前" : Math.round(n / 1440) + " 天前"; }
  function dur(ms) { var m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? m + " 分钟" : Math.floor(m / 60) + " 小时 " + (m % 60) + " 分"; }
  function done(e) { return e.stages.filter(function (s) { return s.status === "done"; }).length; }
  function current(e) { var c = e.stages.filter(function (s) { return s.status === "run" || s.status === "block"; })[0] || e.stages.filter(function (s) { return s.status !== "done"; })[0]; return c ? c.id : "fullrun"; }
  function stage(e, id) { return e.stages.filter(function (s) { return s.id === id; })[0] || { status: "todo" }; }
  function exps() { return V.experiments; }
  function byId(id) { return exps().filter(function (e) { return e.experiment === id; })[0]; }
  function scol(e) { var i = exps().map(function (x) { return x.experiment; }).sort().indexOf(e.experiment); return SCOL[i < 0 ? 0 : i % SCOL.length]; }
  function short(e) { return (e.owner || "").replace("先锋 ", "") || e.experiment.slice(0, 1).toUpperCase(); }
  function evs(e) { return ((e.live || {}).events || []).slice().sort(function (a, b) { return a.t < b.t ? 1 : -1; }); }
  function started(e) { var t = evs(e).map(function (x) { return tms(x.t); }).filter(function (x) { return x != null; }); return t.length ? Math.min.apply(null, t) : tms(e.updated_utc); }
  function ring(v, t, col, size) {
    var r = (size || 44) / 2 - 4, c = 2 * Math.PI * r, f = t ? v / t : 0, s = size || 44;
    return '<svg class="vc-ring" width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + " " + s + '" role="img" aria-label="' + v + " / " + t + '"><circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" class="tr"/><circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" class="fg" style="stroke:var(' + col + ')" stroke-dasharray="' + (c * f).toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 ' + s / 2 + " " + s / 2 + ')"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle">' + v + "</text></svg>";
  }
  function media(e) {
    var lv = e.live || {}, out = (lv.media_wall || []).map(function (m) { return { file: m.file, caption: m.caption, cat: m.stage || m.cat || "", result: m.result || "", primitive: m.primitive || "" }; });
    e.stages.forEach(function (s) { (s.media || []).forEach(function (m) { if (!out.some(function (x) { return x.file === m.file; })) out.push({ file: m.file, caption: m.caption, cat: s.id, result: "" }); }); });
    if (e.fullrun && e.fullrun.video && !out.some(function (x) { return x.file === e.fullrun.video; })) out.push({ file: e.fullrun.video, caption: "完整执行", cat: "fullrun", result: e.fullrun.status === "done" ? "ok" : "" });
    return out;
  }
  function isVid(f) { return /\.mp4$/i.test(f || ""); }
  function fig(m, big) {
    return '<figure class="vc-fig">' + (isVid(m.file) ? '<video muted playsinline controls preload="metadata" src="' + esc(m.file) + '"></video>' : '<a href="' + esc(m.file) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(m.file) + '" alt="' + esc(m.caption || "") + '"></a>') +
      "<figcaption>" + (m.result ? '<span class="upd-st" style="--c:var(' + (m.result === "ok" ? "--good" : "--bad") + ')">' + (m.result === "ok" ? "成功" : "失败") + "</span> " : "") + '<span class="muted">' + esc(MCAT[m.cat] || m.cat || "") + "</span> " + esc(m.caption || "") + "</figcaption></figure>";
  }
  function overview(e) {
    var im = media(e).filter(function (m) { return !isVid(m.file) && (m.cat === "scene" || m.cat === "areas"); })[0];
    return im ? im.file : "assets/scenes/" + e.room + "/overview.jpg";
  }
  function empty(t) { return '<p class="vc-empty">' + esc(t) + "</p>"; }

  // ---------------- charts ----------------
  function chart(curves, opt) {
    opt = opt || {};
    var keys = Object.keys(curves || {}).filter(function (k) { return curves[k].points.length > 1; }).slice(0, 4);
    if (!keys.length) return opt.spark ? "" : empty("训练开始后，这里实时显示每个技能的损失曲线。");
    var W = opt.spark ? 220 : 620, H = opt.spark ? 70 : 250, L = opt.spark ? 4 : 46, R = opt.spark ? 4 : 78, T = opt.spark ? 6 : 12, B = opt.spark ? 6 : 30, xs = [], ys = [];
    keys.forEach(function (k) { curves[k].points.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y1 = Math.max.apply(null, ys) * 1.05, y0 = 0;
    var X = function (v) { return L + (v - x0) / ((x1 - x0) || 1) * (W - L - R); }, Y = function (v) { return T + (1 - (v - y0) / ((y1 - y0) || 1)) * (H - T - B); };
    var paths = keys.map(function (k, i) { return '<path class="s" style="stroke:var(--vs' + (i + 1) + ')" d="' + curves[k].points.map(function (p, j) { return (j ? "L" : "M") + X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join("") + '"/>'; }).join("");
    if (opt.spark) return '<svg class="vc-spark" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true">' + paths + "</svg>";
    var ticks = function (a, b, n) { var r = []; for (var i = 0; i <= n; i++) r.push(a + (b - a) * i / n); return r; };
    var f = function (v) { return v === 0 ? "0" : Math.abs(v) >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : Math.abs(v) >= 1 ? v.toFixed(1) : v.toFixed(Math.abs(v) >= 0.1 ? 2 : 3); };
    var ly = keys.map(function (k) { var p = curves[k].points; return Y(p[p.length - 1][1]); }), ord = ly.map(function (v, i) { return i; }).sort(function (a, b) { return ly[a] - ly[b]; });
    for (var oi = 1; oi < ord.length; oi++) { if (ly[ord[oi]] - ly[ord[oi - 1]] < 13) ly[ord[oi]] = ly[ord[oi - 1]] + 13; }
    var svg = '<svg class="van-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="训练损失曲线">' +
      ticks(y0, y1, 4).map(function (v) { return '<line class="g" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="t" x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + f(v) + "</text>"; }).join("") +
      ticks(x0, x1, 4).map(function (v) { return '<text class="t" x="' + X(v) + '" y="' + (H - 10) + '" text-anchor="middle">' + f(v) + "</text>"; }).join("") + paths +
      keys.map(function (k, i) { var last = curves[k].points[curves[k].points.length - 1]; return '<text class="dl" x="' + (X(last[0]) + 6) + '" y="' + (ly[i] + 4) + '">' + esc(k) + "</text>"; }).join("") +
      '<line class="xh" y1="' + T + '" y2="' + (H - B) + '" x1="-10" x2="-10"/><rect class="hit" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '"/></svg>';
    var legend = '<div class="van-legend">' + keys.map(function (k, i) { return '<span><i style="background:var(--vs' + (i + 1) + ')"></i>' + esc(k) + "</span>"; }).join("") + '<span class="muted small">横轴：训练步数；纵轴：损失</span></div>';
    return '<div class="van-chartbox" data-keys="' + esc(JSON.stringify(keys)) + '" data-geo="' + [L, R, W, x0, x1].join(",") + '">' + legend + svg + '<div class="van-tip" hidden></div></div>';
  }
  function bindCharts(root, getCurves) {
    root.querySelectorAll(".van-chartbox").forEach(function (cb) {
      var curves = getCurves(cb), keys = JSON.parse(cb.getAttribute("data-keys")), g = cb.getAttribute("data-geo").split(",").map(Number), svg = cb.querySelector("svg"), tip = cb.querySelector(".van-tip"), xh = svg.querySelector(".xh");
      var L = g[0], R = g[1], W = g[2], x0 = g[3], x1 = g[4], hit = svg.querySelector(".hit");
      hit.addEventListener("mousemove", function (ev) {
        var r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) / r.width * W, v = x0 + (sx - L) / (W - L - R) * (x1 - x0);
        xh.setAttribute("x1", sx); xh.setAttribute("x2", sx);
        tip.hidden = false; tip.style.left = Math.min(r.width - 170, Math.max(0, ev.clientX - r.left + 12)) + "px";
        tip.innerHTML = "<b>第 " + Math.round(v).toLocaleString() + " 步</b>" + keys.map(function (k, i) {
          var best = curves[k].points[0]; curves[k].points.forEach(function (p) { if (Math.abs(p[0] - v) < Math.abs(best[0] - v)) best = p; });
          return '<div><i style="background:var(--vs' + (i + 1) + ')"></i>' + esc(k) + "：" + best[1].toFixed(4) + "</div>";
        }).join("");
      });
      hit.addEventListener("mouseleave", function () { tip.hidden = true; xh.setAttribute("x1", -10); xh.setAttribute("x2", -10); });
    });
  }
  function evalBars(e) {
    var r = e.eval || [];
    if (!r.length) return empty("训练完成后，这里显示每个技能的成功率和 95% 置信区间。");
    return r.map(function (x) { if (!x.trials) return '<div class="van-evr"><b>' + esc(x.primitive) + "</b>" + pchip(x.status || "run") + '<span class="small">' + esc(x.note || "") + "</span></div>"; var p = x.trials ? x.success / x.trials : 0, w = x.wilson95 || [0, 0]; return '<div class="van-evr"><b>' + esc(x.primitive) + '</b><span class="van-ci"><i style="left:' + (w[0] * 100).toFixed(1) + "%;width:" + ((w[1] - w[0]) * 100).toFixed(1) + '%"></i><b style="left:' + (p * 100).toFixed(1) + '%"></b></span><span class="num">' + Math.round(p * 100) + "%（" + x.success + "/" + x.trials + "）</span></div>"; }).join("") + '<p class="muted small">竖线是成功率，浅色条是 95% 置信区间（Wilson）。</p>';
  }

  // F4's chain-level report (评测智能体): robot steps vs interface / check / stand-in steps, counted separately
  var ECAT = { robot_mobile: ["机器人（移动）", 1], robot_fixed: ["机器人（固定）", 1], robot_reach_unverified: ["机器人（可达未核）", 0], api_confirmed: ["接口（已确认）", 0], api_product: ["接口（产品级）", 0],
    api_panel_standin: ["接口（面板替身）", 0], check: ["判定", 0], human: ["人工", 0], move_standin: ["移动替身（瞬移）", 0], state: ["状态步骤（含快进）", 0], robot_work_standin: ["机器人操作替身", 0], unresolved: ["方式未定（预检拒绝）", 0], api_unconfirmed: ["接口未确认（预检拒绝）", 0] };
  var ESTAT = { SAMPLE_FROM_A_SCRIPTED_RUN: "脚本运行的基线（不是策略成绩）", PREVIEW: "预览", FINAL: "正式", UNDER_REVIEW: "⚠ 核查中：回放视频有误，结果暂不作数" };
  function reviewedExperiment(e) {
    var r = (window.F4_REVIEWS || {})[e.experiment];
    if (!r) return "";
    var h = r.headline, c = r.checklist, p = r.policy, items = [];
    function item(label, value) {
      items.push("<tr><th scope='row'>" + esc(label) + "</th><td>" + esc(value) + "</td></tr>");
    }
    item("F4 机器人步骤", h.robot_passed_first_attempt + " 通过 / " + h.robot_failed_first_attempt + " 失败 / " + h.robot_missing + " 缺证");
    item("同次清单 C", c.pass + " 通过 / " + c.fail + " 未通过" + (c.unmeasured == null ? "" : " / " + c.unmeasured + " 未测"));
    if (p) {
      item("A1u 开盖采集与训练", p.episodes + " 条示范，" + p.frames + " 帧，训练 " + p.steps + " 步");
      item("开盖策略独立留出", p.wins + " / " + p.trials + "，95% 精确区间 " +
        (100 * p.ci95[0]).toFixed(1) + "% 至 " + (100 * p.ci95[1]).toFixed(1) + "%，登记判定 " + p.decision);
      item("第二轮开盖脚本基线", r.scripted_baseline_r2.wins + " / " + r.scripted_baseline_r2.trials +
        " 个新种子通过冻结版 F4 和邻瓶倾角检查");
      if (r.policy_r2) {
        var p2 = r.policy_r2;
        item("第二轮 A1u 采集与训练", p2.episodes + " 条示范，" + p2.frames.toLocaleString("zh-CN") + " 帧，CROP=" +
          p2.crop + " 训练 " + p2.steps.toLocaleString("zh-CN") + " 步（loss " + p2.final_loss + "）");
        item("第二轮前置门禁（seen8）", p2.seen8_wins + " / " + p2.seen8_trials + "（门禁要求 >= " + p2.seen8_min_pass +
          "/8；完整闭环 " + p2.seen8_dp_rollouts_completed + " 试均未通过），判定 " + p2.decision +
          "，已消耗留出种子 " + p2.heldout_used + " 个");
      }
    } else if (r.collection) {
      item("已核验采集（纳入 / 尝试）", r.collection.map(function (b) { return b.task + " " + b.admitted + "/" + b.attempted; }).join(" · "));
      item("分段连续性", r.joins + " 处衔接的快照逐字节一致");
    }
    var whole = r.workflow && r.workflow.whole_execution;
    if (whole) {
      if (whole.native_acceptance) {
        var verdict36 = whole.native_acceptance;
        item("全程仿真验收 · " + whole.collection.plant, verdict36.passed ? "已通过 · 36 路关节反馈 · 同初态复测" :
          (verdict36.status === "failed" ? "未通过" : verdict36.status === "archiving" ? "归档核对中" : "复验中") + " · " +
          (whole.scene ? "核对 26 层场景与全程执行" : "核对 15 段连续执行与成品终态"));
        if (whole.nominal_steps) {
          var verifiedRows = whole.nominal_steps.totals;
          item("独立评测已核验", verifiedRows.reviewed + "/" + verifiedRows.rows + " 行流程，" +
            verifiedRows.reviewed_scored + "/" + verifiedRows.scored + " 项评分，" +
            verifiedRows.commands.toLocaleString("zh-CN") + " 条模型指令");
        }
      }
      var verdict = whole.evaluation;
      if (whole.scene && !whole.scene.passed) {
        item("关节反馈策略 · " + whole.collection.plant, "原运行 F4 " + motorStatus(verdict) + "，完整场景登记复验中");
      } else {
        if (whole.scene) verdict = whole.scene.evaluation;
        if (whole.corrected_36) verdict = whole.corrected_36.evaluation;
        item("关节反馈策略 · " + whole.collection.plant, motorStatus(verdict));
      }
    }
    item("整链视觉策略验收", "待完整视觉策略从初态连续执行并通过验收");
    return '<div class="van-chain"><h4 class="van-h4">' + esc(r.run + " · F4 " + r.tool) +
      '</h4><p class="small">' + esc(r.status === "PREVIEW_FROM_SECTION_RUNS" ? "分段原生轨迹复评" : "原生脚本整链复评") +
      '</p>' + table(["核验项目", "本次结果"], items) + '<p class="muted small">报告 SHA-256 ' +
      esc(r.report_sha256.slice(0, 12)) + ' · 清单 C ' + esc(r.checklist_sha256.slice(0, 12)) +
      '</p><p class="small"><a href="f4-review.html?experiment=' + encodeURIComponent(e.experiment) +
      '">从原始记录复跑评分并下载报告</a></p></div>';
  }
  function learningEvidence(e, stage) {
    var r = (window.F4_REVIEWS || {})[e.experiment];
    if (!r || !r.grasp_test) return "";
    var g = r.grasp_test;
    var lines = [];
    function row(label, value) {
      lines.push("<tr><th scope='row'>" + esc(label) + "</th><td>" + esc(value) + "</td></tr>");
    }
    if (stage === "train") {
      if (r.policy) row("A1u 开盖策略", r.policy.episodes + " 条示范，" + r.policy.steps + " 次更新，独立留出 " +
        r.policy.wins + "/" + r.policy.trials + "，检查点 " + r.policy.checkpoint_sha256.slice(0, 12));
      if (r.policy_r2) row("A1u 第二轮开盖策略", r.policy_r2.episodes + " 条示范，" + r.policy_r2.steps +
        " 次更新（CROP=" + r.policy_r2.crop + "），前置门禁 seen8 " + r.policy_r2.seen8_wins + "/" +
        r.policy_r2.seen8_trials + "（" + r.policy_r2.decision + "，留出 " + r.policy_r2.heldout_used +
        " 消耗），检查点 " + r.policy_r2.checkpoint_sha256.slice(0, 12));
      row("抓瓶训练冒烟测试", g.episodes + " 条示范，" + g.frames + " 帧，" + g.updates +
        " 次更新，检查点 " + g.checkpoint_sha256.slice(0, 12));
      row("抓瓶闭环冒烟测试", g.trials + " 个独立种子共调用模型 " + g.policy_queries + " 次，通过 " + g.wins + "/" + g.trials);
    } else {
      if (r.policy) row("已用于开盖策略训练", r.policy.episodes + " 条，" + r.policy.frames + " 帧，数据集 " +
        r.policy.dataset_sha256.slice(0, 12));
      if (r.policy_r2) row("第二轮已用于开盖策略训练", r.policy_r2.episodes + " 条，" +
        r.policy_r2.frames.toLocaleString("zh-CN") + " 帧，数据集 " + r.policy_r2.dataset_sha256.slice(0, 12));
      if (r.collection) row("示范质检（纳入 / 尝试）", r.collection.map(function (b) {
        return b.task + " " + b.admitted + "/" + b.attempted;
      }).join(" · "));
      if (r.paired_example) {
        var a = r.paired_example;
        row("A4 双视角原生指令样本", "种子 " + a.seed + "，" + a.frames + " 帧，" + a.transitions +
          " 组相邻帧，每组含 4 拍 " + a.action_hz + " Hz 的指令，每拍保留 26 个关节的位置和速度目标");
      }
    }
    var audit = r.training_audit;
    if (stage === "collect" && audit) {
      var counts = audit.counts;
      if (e.experiment === "iodine_clock") {
        row("第二轮新增开盖示范", (counts.F4_AND_TILT_PASS || 0) + "/" + audit.registered +
          " 条通过 F4 与 5° 邻瓶倾角检查，" + (counts.NATIVE_PENDING || 0) + " 条待采集");
      } else {
        row("A4 训练数据配对", (counts.PAIRED || 0) + "/" + audit.registered + " 条已配齐双视角与原生指令，" +
          (counts.CAMERAS_PENDING || 0) + " 条有指令待录像，" + (counts.COMMANDS_PENDING || 0) + " 条待指令");
        var baseline = audit.scripted_baseline;
        if (baseline) {
          row("A4 脚本基线初态", "从 C69 的 " + baseline.initial_station + " 恢复，首个操作工位为 " +
            baseline.first_manipulation_station + "。登记 SHA-256 " + baseline.binding_sha256.slice(0, 12));
          var b = baseline.counts;
          row("A4 独立脚本基线", "已登记 " + baseline.registered + " 个种子，" + (b.PASS || 0) + " 通过，" +
            (b.FAIL || 0) + " 失败，" + (b.NO_RESULT || 0) + " 无结果，" + (b.STARTED || 0) +
            " 已启动待回执，" + (b.UNSTARTED || 0) + " 待启动");
        }
      }
      var file = "data/f4-training-" + encodeURIComponent(e.experiment) + ".json";
      return table(["核验项目", "实测记录"], lines) +
        '<p class="small">' + esc(audit.snapshot_utc) + ' · <button type="button" class="jchip" data-dl="' + file +
        '">下载逐种子训练数据核验记录</button> · SHA-256 ' + esc(audit.sha256.slice(0, 12)) + '</p>';
    }
    return table(["核验项目", "实测记录"], lines);
  }
  function chainHtml(e, compact) {
    var c = e.eval_chain; if (!c) return "";
    if (c.status === "VOIDED") return '<p class="van-void"><b>✗ 这份整链报告已作废</b>' + (c.hq_note ? "：" + esc(c.hq_note) : "") + "</p>";
    var h = c.headline || {}, ff = c.first_failure, cats = Object.keys(c.by_category || {});
    var ffs = !ff ? "无" : typeof ff === "string" ? ff : [ff.step_id || ff.step || ff.id, ff.skill || ff.primitive, ff.outcome, ff.reason || (ff.evidence_reasons || []).slice(0, 1).join("")].filter(Boolean).join(" · ");
    var m = '<div class="van-metrics"><span><small>机器人步骤首试通过</small><b>' + esc(h.robot_passed_first_attempt != null ? h.robot_passed_first_attempt : "—") + " / " + esc(h.robot_steps != null ? h.robot_steps : "—") + "</b></span>" +
      (h.robot_missing_no_evidence != null ? "<span><small>缺接触证据（记为缺失）</small><b>" + esc(h.robot_missing_no_evidence) + "</b></span>" : "") +
      "<span><small>整链（无干预）</small><b>" + (h.chain_completed_no_intervention ? "走完" : "没走完") + "</b></span><span><small>首次失败</small><b>" + esc(ffs) + "</b></span></div>";
    if (compact) return m;
    var rows = cats.map(function (k) { var x = c.by_category[k] || {}, n = ECAT[k] || [k, 0]; return "<tr><td>" + esc(n[0]) + '</td><td class="num">' + esc(x.steps) + '</td><td class="num">' + esc(x.passed) + '</td><td class="num">' + esc(x.failed) + '</td><td class="num">' + esc(x.missing) + "</td><td>" + (n[1] ? "✓ 计入" : '<span class="muted">另计</span>') + "</td></tr>"; });
    return '<div class="van-chain"><h4 class="van-h4">评测智能体的整链报告 <span class="muted small">F4 · ' + esc(ESTAT[c.status] || c.status) + (c.updated_utc ? " · " + esc(when(c.updated_utc)) : "") + "</span></h4>" + m +
      table(["步骤类别", "步数", "通过", "失败", "缺失", "计入机器人"], rows) + '<p class="muted small">只有机器人（移动、固定）的步骤算机器人能力；走仪器接口、判定和各种替身的步骤单独统计。主数字只看第一次尝试。报告 sha ' + esc(c.sha) + "。</p></div>";
  }

  // ---------------- detail view (十步详情) ----------------
  function stepper(e, clickable) {
    return '<ol class="van-steps">' + e.stages.map(function (s, i) {
      var x = ST[s.status] || ST.todo;
      return '<li class="st-' + esc(s.status) + '"><a href="#detail/' + esc(e.experiment) + "/" + esc(s.id) + '" data-go="detail/' + esc(e.experiment) + "/" + esc(s.id) + '"><span class="van-dot" style="--c:var(' + x[2] + ')" aria-hidden="true">' + (s.status === "done" ? "✓" : i + 1) + '</span><span class="van-sl">' + esc(STAGE[s.id][0]) + '</span><span class="sr">' + x[1] + "</span></a></li>";
    }).join("") + "</ol>";
  }
  function table(head, rows) { return rows.length ? '<div class="tscroll"><table class="cmp van-t"><thead><tr>' + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>" : ""; }
  function extra(e, id) {
    if (id === "assets") return table(["", "资产", "用途", "数量", "来源", "位置", "状态"], (e.assets || []).map(function (a) {
      var nm = a.incat ? '<a href="catalog.html#assets/' + encodeURIComponent(a.id) + '">' + esc(a.name) + "</a>" : esc(a.name);
      return "<tr><td>" + (a.th ? '<img class="f1a-th" loading="lazy" alt="" src="' + esc(a.th) + '">' : "") + "</td><td>" + nm + '<br><code class="small">' + esc(a.id) + '</code></td><td class="small">' + esc(a.role) + '</td><td class="num">' + esc(a.count) + "</td><td>" + (a.source === "overlay" ? "叠加层新加" : "房间原有") + '</td><td class="small">' + esc(a.where) + "</td><td>" + achip(a.status) + (a.note ? '<div class="muted small">' + esc(a.note) + "</div>" : "") + "</td></tr>";
    }));
    if (id === "labels") return table(["资产", "标注内容", "状态"], (e.labels || []).map(function (l) { return '<tr><td><code class="small">' + esc(l.asset) + '</code></td><td class="small">' + esc(l.what) + (l.note ? '<div class="muted">' + esc(l.note) + "</div>" : "") + "</td><td>" + achip(l.status) + "</td></tr>"; }));
    if (id === "areas") return areasTable(e) + '<h4 class="van-h4">原子任务</h4>' + tasksTable(e);
    if (id === "collect") return learningEvidence(e, id) + taskPipe(e, "collect") + legacyCollect(e);
    if (id === "train") return learningEvidence(e, id) + taskPipe(e, "train") + trainTable(e);
    if (id === "eval") return reviewedExperiment(e) + chainHtml(e) + taskPipe(e, "eval") + ((e.eval || []).length ? evalBars(e) : "");
    if (id === "scripted") return scriptedRun(e);
    if (id === "fullrun") { var f = e.fullrun || {}; return f.steps_total ? '<div class="upd-lp">' + meter(f.steps_ok || 0, f.steps_total) + '<span class="num">' + esc(f.steps_ok || 0) + " / " + esc(f.steps_total) + " 步完成</span></div>" + (f.note ? '<p class="small">' + esc(f.note) + "</p>" : "") : ""; }
    return "";
  }
  function areasTable(e) {
    var tk = {}; (e.tasks || []).forEach(function (t) { tk[t.id] = t; });
    return table(["工位", "机器人站位", "在这里做的原子任务", "可达"], (e.areas || []).map(function (a) {
      return "<tr><td><b>" + esc(a.id) + '</b><div class="muted small">' + esc(a.name) + '</div></td><td class="small num">' + esc(a.base_pose || "—") + '</td><td class="small">' + (a.tasks || []).map(function (t) { return "<b>" + esc(t) + "</b> " + esc((tk[t] || {}).name || ""); }).join("<br>") + "</td><td>" + achip(a.reach) + (a.note ? '<div class="muted small">' + esc(a.note) + "</div>" : "") + "</td></tr>";
    }));
  }
  function tasksTable(e) {
    return table(["#", "任务", "工位", "技能", "执行方式", "成功判据"], (e.tasks || []).map(function (t) {
      return "<tr><td><b>" + esc(t.id) + "</b></td><td>" + esc(t.name) + '</td><td class="small">' + esc(t.area) + '</td><td class="small">' + esc(t.primitive) + "</td><td>" + (t.backend === "dp" ? "DP 策略" : "脚本") + '</td><td class="small muted">' + esc(t.success) + "</td></tr>";
    }));
  }
  function legacyCollect(e) { return (e.collect || []).length ? '<details class="van-legacy"><summary class="small">旧的采集（' + (e.task_chain ? "按技能、简化初态，没有按完整实验拆分" : "按技能") + "）</summary>" + collectTable(e) + "</details>" : ""; }
  function collectTable(e) { return table(["技能", "已采 / 目标", "", "示教成功率", "数据格式"], (e.collect || []).map(function (c) { return "<tr><td><b>" + esc(c.primitive) + '</b></td><td class="num">' + esc(c.episodes_ok) + " / " + esc(c.episodes_target) + '</td><td style="min-width:120px">' + meter(c.episodes_ok || 0, c.episodes_target || 0) + '</td><td class="num">' + esc(c.demo_success || "—") + '</td><td class="small">' + esc(c.dataset) + "</td></tr>"; })); }
  function trainTable(e) { return table(["技能", "配置", "步数", "用时", "卡时", "状态"], (e.train || []).map(function (t) { return "<tr><td><b>" + esc(t.primitive) + '</b></td><td class="small">' + esc(t.config) + '</td><td class="num">' + esc(t.steps != null ? Number(t.steps).toLocaleString() : "—") + '</td><td class="num">' + (t.wall_min != null ? esc(t.wall_min) + " 分钟" : "—") + '</td><td class="num">' + (t.gpu_h != null ? esc(t.gpu_h) : "—") + "</td><td>" + achip(t.status) + "</td></tr>"; })); }

  // ---------------- task pipeline (HQ 11-28): the complete experiment split into its tasks, each with collect → train → evaluate ----------------
  (function () {
    var css = ".van-pipe td,.van-pipe th{vertical-align:top}.van-pipe .fc{background:color-mix(in srgb,var(--run) 9%,transparent)}.van-pipe .nm b{display:block}.van-pipe .sk{font-size:12px;color:var(--muted,#667)}" +
      ".van-pipe .cell{display:grid;gap:2px}.van-pipe .note{font-size:12px;color:var(--muted,#667);line-height:1.35}.van-pipe tr.auto td{opacity:.72}" +
      ".van-film{display:grid;gap:10px}.van-film video{width:100%;max-width:100%;aspect-ratio:16/9;background:#000;border-radius:6px}.van-chap{list-style:none;margin:0;padding:0;display:grid;gap:4px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}" +
      ".van-chap li{display:flex;gap:8px;align-items:baseline;padding:6px 8px;border:1px solid var(--line,#ddd);border-radius:6px;font-size:13px}.van-chap li.on{border-color:var(--run);background:color-mix(in srgb,var(--run) 10%,transparent)}" +
      ".van-chap button{all:unset;cursor:pointer;display:flex;gap:8px;align-items:baseline;width:100%}.van-chap button:focus-visible{outline:2px solid var(--run);outline-offset:2px}.van-chap .t{font-variant-numeric:tabular-nums;color:var(--muted,#667);min-width:3.2em}" +
      ".van-pend{border:1px dashed var(--line,#ccc);border-radius:6px;padding:12px 14px;display:grid;gap:6px}";
    var s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
  })();
  var PST = { done: ["✓ 完成", "--good"], run: ["● 进行中", "--run"], plan: ["◇ 已计划", "--warn"], todo: ["○ 未开始", "--idle"], na: ["— 不需要", "--idle"], block: ["▲ 卡住", "--bad"] };
  function pchip(s) { var x = PST[s] || PST.todo; return '<span class="upd-st" style="--c:var(' + x[1] + ')">' + x[0] + "</span>"; }
  function motorStatus(run) {
    var labels = { registered: "已登记，等待可核验结果", partial: "仅完成部分复核，未通过整链验收",
      pending_audit: "运行结束，等待独立评分", incomplete: "执行中断", failed: "未通过", passed: "通过" };
    return (labels[run.state] || "待核验") + (run.segments ? " · 已复核 " + run.segments + "/15 段" : "") +
      (run.rows ? " · " + run.rows + " 行" : "") + (run.stopped_at ? " · 停在 " + run.stopped_at : "");
  }
  function jointForecast(info) {
    if (!info) return "";
    var labels = { iodine_clock: "碘钟", solgel_m2: "Sol-gel M2" };
    var rows = [], wins = [0, 0];
    info.measurements.forEach(function (a) {
      ["arm_rad", "finger_mm"].forEach(function (part, i) {
        var m = a[part], unit = i ? "夹爪 mm" : "机械臂 mrad";
        if (m.ridge < m.command_delta) wins[i]++;
        var values = ["ridge","command_delta","hold","constant_velocity","terminal_command"].map(function (k) {
          return "<td>" + esc((m[k] * (i ? 1 : 1000)).toFixed(4)) + "</td>";
        });
        rows.push("<tr><th scope='row'>" + esc((a.seconds * 1000).toFixed(1) + " ms · " + unit) +
          "</th><td>" + esc(a.windows.toLocaleString("zh-CN")) + "</td>" + values.join("") + "</tr>");
      });
    });
    return '<details class="van-chain"><summary>跨实验关节预测 · ' +
      esc(labels[info.train] + " 训练 → " + labels[info.test] + " 测试") + '</summary>' +
      '<p class="small">给定最近三次关节读数和未来控制指令，预测双臂与夹爪位置。表中为各坐标的平均绝对误差，越小越好。' +
      '各时间跨度仅统计长度足够的操作，不跨操作取样。测试实验的样本未参与拟合。该离线测试不预测画面、物体或实验成败。</p>' +
      table(["预测间隔与单位","窗口数","岭回归","指令增量","维持原位","匀速外推","末帧指令"],rows) +
      '<p class="small muted">' + esc("相较指令增量，岭回归在机械臂 " + wins[0] + "/4、夹爪 " + wins[1] +
      "/4 个时间跨度上误差更低。审计 " + info.audit_sha256.slice(0,12)) + "</p></details>";
  }
  function nominalSteps(info) {
    if (!info) return "";
    var total=info.totals, rows=[], options=[], limit=20;
    var fmt=function(n) {return n.toLocaleString("zh-CN");};
    function span(t) {return fmt(t[0])+"–"+fmt(t[1]);}
    function gate(v) {return v==="aux"?"流程检查":v+" 通过";}
    info.segments.forEach(function (part, i) {
      options.push('<option value="'+i+'">'+esc(part.name)+'</option>');
      part.steps.forEach(function (s) {
        var seen=Boolean(s.ticks), source=seen?s.gate:s.source_gate;
        var notes=seen?s.notes:s.source_notes, kind=seen?(s.commands?"model":"program"):"pending";
        var controls=seen?(s.commands?fmt(s.commands)+" 次控制":"脚本"):"待核验";
        var note=notes.length?notes.map(function(t) {
          return t==="no_collateral_disturbance"?"物体位移":t;
        }).join("、"):"无";
        rows.push('<tr data-segment="'+i+'" data-mode="'+kind+'" data-warn="'+(notes.length?1:0)+'"'+
          (rows.length>=limit?' hidden':'')+'><th scope="row">'+esc(s.id)+'<br><small>'+esc(part.name)+'</small></th>'+
          '<td>'+esc(s.skill)+'<br><small>'+esc(s.station)+'</small></td><td>'+esc(span(s.source_ticks))+'</td>'+
          '<td>'+(seen?esc(span(s.ticks)):"待核验")+'</td><td>'+esc((seen?"评测 · ":"示范 · ")+gate(source))+'</td>'+
          '<td>'+esc(controls)+(s.commands?'<br><small>修正 '+fmt(s.corrections)+' 次</small>':'')+'</td>'+
          '<td>'+esc(note)+'</td></tr>');
      });
    });
    return '<details class="van-chain" data-f4-steps data-limit="'+limit+'"><summary>36 路整链逐行核验 · '+
      total.reviewed+'/'+total.rows+' 行已复核</summary><p class="small">示范覆盖 '+total.rows+' 行，独立评测已核对 '+
      total.reviewed+' 行、'+total.operations+' 个模型控制操作，共 '+fmt(total.commands)+' 条指令。'+
      '时刻为段内 120 Hz 采样序号。未完成复核的行仅展示示范结果。记录类位移告警单列，不改变原判定。</p>'+
      '<p><label>查找 <input type="search" data-step-query placeholder="行号、动作或工位" autocomplete="off"></label> '+
      '<label>段落 <select data-step-seg><option value="">全部段落</option>'+options.join("")+'</select></label> '+
      '<label>筛选 <select data-step-mode><option value="">所有行</option><option value="model">模型控制</option>'+
      '<option value="program">脚本执行</option><option value="warn">记录告警</option>'+
      '<option value="pending">待核验</option></select></label></p>'+
      '<p><button type="button" data-step-back disabled>上一页</button> '+
      '<span data-step-count role="status">1–'+Math.min(limit,total.rows)+' / '+total.rows+'</span> '+
      '<button type="button" data-step-more'+(total.rows<=limit?' disabled':'')+'>下一页</button></p>'+
      table(["行号与段落","动作与工位","采集时刻","评测时刻","评分","控制来源","记录告警"],rows)+'</details>';
  }
  function filterSteps(ev) {
    var t=ev.target, d=t.closest("[data-f4-steps]");
    if (!d || !t.matches("[data-step-query],[data-step-seg],[data-step-mode],[data-step-back],[data-step-more]")) return;
    if ((ev.type==="input" && t.tagName!=="INPUT") || (ev.type==="change" && t.tagName!=="SELECT") ||
        (ev.type==="click" && t.tagName!=="BUTTON")) return;
    var q=d.querySelector("[data-step-query]").value.trim().toLowerCase();
    var seg=d.querySelector("[data-step-seg]").value, mode=d.querySelector("[data-step-mode]").value;
    var n=Number(d.dataset.limit), page=Number(d.dataset.page||0);
    var start=n*(t.hasAttribute("data-step-more")?page+1:t.hasAttribute("data-step-back")?Math.max(0,page-1):0);
    var count=0;
    d.querySelectorAll("tr[data-segment]").forEach(function (row) {
      var hit=(!seg || row.dataset.segment===seg) && (!mode || (mode==="warn"?row.dataset.warn==="1":row.dataset.mode===mode)) &&
        (!q || (row.cells[0].textContent+" "+row.cells[1].textContent).toLowerCase().includes(q));
      row.hidden=!hit || count<start || count>=start+n;
      if(hit) count++;
    });
    d.dataset.page=String(start/n);
    d.querySelector("[data-step-count]").textContent=count?(start+1)+"–"+Math.min(count,start+n)+" / "+count:"没有匹配的行";
    d.querySelector("[data-step-back]").disabled=!start;
    d.querySelector("[data-step-more]").disabled=start+n>=count;
  }
  ["input","change","click"].forEach(function(e){document.addEventListener(e,filterSteps);});
  function wristEvidence(w) {
    if (!w) return "";
    var dev = w.attempts[1], labels = {PASS: "通过", FAIL: "未通过", NO_RESULT: "无结果", PENDING: "待核验"};
    function arm(c) {
      return c.PASS + " 通过、" + c.FAIL + " 未通过、" + c.NO_RESULT + " 无结果、" + c.PENDING + " 待核验";
    }
    function point(c) {
      var end = c.rows && c.rows[c.rows.length-1];
      return labels[c.state] + (c.state === "FAIL" && end ? " · " + end[0] : "") +
        (c.commands ? " · " + c.commands.toLocaleString("zh-CN") + " 条指令" : "");
    }
    var rows = w.cases.map(function(p) {
      return "<tr><th scope='row'>" + esc(p.seed) + "</th><td>" + esc(point(p.script)) +
        "</td><td>" + esc(point(p.wrist)) + "</td></tr>";
    });
    return '<div class="van-chain"><h4 class="van-h4">A4 腕部视觉控制 · 开发对照</h4>' +
      "<p>" + esc("C69 从 I2_NL 出发，到 I2_R 后采样一次腕部图像，再用关节和底盘反馈完成取放。定位模型用 " +
        w.training + " 条训练示范拟合，逐条留一验证的平均误差为 " + w.localization.mean_mm.toFixed(2) +
        " mm，固定位置基线为 " + w.localization.baseline_mm.toFixed(2) + " mm。") + "</p>" +
      "<p>" + esc("开发种子 " + w.development + " 未参与拟合。初版在收到图像前失败。修正制动后 6/6 行通过，" +
        "独立回放核对 " + dev.commands.toLocaleString("zh-CN") + " 条指令。下表另用 8 组开发扰动，每组起点相同。" +
        "这些试次不计入正式留出评测。") + "</p>" +
      "<p>" + esc("脚本 " + arm(w.counts.script) + "。腕部控制 " + arm(w.counts.wrist) + "。双方都有实测结果 " +
        w.measured_pairs + " 组，其中共同通过 " + w.both_pass + " 组。") + "</p>" +
      table(["开发种子","脚本对照","腕部视觉控制"],rows) +
      (w.archive ? "<p>" + esc("配对归档已回读，核对 " + w.archive.files + " 个文件。清单 " +
        w.archive.manifest_sha256.slice(0,12) + "。缺失的试次未补跑，当前配对结果不足以判定哪种控制方式更好。") + "</p>" : "") +
      '<p class="small muted">' + esc("登记 " + w.enrollment_sha256.slice(0,12) + " · 模型 " +
        w.model_sha256.slice(0,12) + " · 开发复核 " + dev.receipt_sha256.slice(0,12)) + "</p></div>";
  }
  function cameraTransfer(v) {
    if (!v) return "";
    var label = {iodine_clock:"碘钟",solgel_m2:"Sol-gel M2"};
    var actionGain = [v.action.arm_rad,v.action.finger_mm].filter(function(a) { return a[2] < a[1]; }).length;
    var worldGain = [v.world.head_rgb,v.world.wrist_rgb].filter(function(a) { return a[2] < a[0]; }).length;
    function metric(title, values, precision) {
      return "<tr><th scope='row'>" + esc(title) + "</th>" + values.map(function(value) {
        return "<td>" + esc(value.toFixed(precision)) + "</td>";
      }).join("") + "</tr>";
    }
    return '<div class="van-chain"><h4 class="van-h4">跨实验视觉预测 · 离线开发</h4>' +
      "<p>" + esc("用" + label[v.train] + "的 " + v.training_clips + " 个窗口训练，在" +
        label[v.test] + "的 " + v.operations + " 个操作、" + v.clips + " 个窗口上测试。" +
        "其中 " + v.unseen_skill_clips + " 个窗口的技能未出现在训练集。每次实验只有一条示范，窗口可能重叠。") + "</p>" +
      "<p>动作预测使用两次关节读数、技能和手臂标签，比较加入头部和腕部画面前后的误差。每隔 100 毫秒预测一个指令，直至 500 毫秒。表内为均方根误差，越低越好。</p>" +
      table(["动作指令","保持当前值","无图像","加入双视角"],[
        metric("手臂（rad）",v.action.arm_rad,5),metric("夹爪（mm）",v.action.finger_mm,3)]) +
      "<p>画面预测将当前两幅画面各缩为 8 × 8 色块，预测半秒后的变化。最后一列额外提供随后实际发出的指令，误差按 0–255 色阶计算。</p>" +
      table(["画面变化","保持当前画面","无后续指令","提供后续指令"],[
        metric("头部相机",v.world.head_rgb,3),metric("腕部相机",v.world.wrist_rgb,3)]) +
      "<p>" + esc("加入图像后，" + actionGain + "/2 项动作误差低于无图像模型。提供后续指令后，" +
        worldGain + "/2 个视角的预测误差低于保持当前画面的基线。") + "</p>" +
      "<p>画面按实测位姿重建，不含液体和仪表读数的动态复现。测试不涉及在线控制，也未占用正式留出试次。</p>" +
      '<p class="small muted">' + esc("两条实验共 " + v.frames + " 张图 · 报告 " +
        v.report_sha256.slice(0,12) + " · 回读清单 " + v.manifest_sha256.slice(0,12)) + "</p></div>";
  }
  function motorEvidence(whole) {
    if (!whole) return "";
    var c = whole.collection, m = whole.training, a = whole.evaluation, iodine = c.plant === "FC37a";
    var num = function (n) { return n.toLocaleString("zh-CN"); };
    var rows = [];
    function row(title, value) {
      rows.push("<tr><th scope='row'>" + esc(title) + "</th><td>" + esc(value) + "</td></tr>");
    }
    var pair = ["iodine_clock", "solgel"].map(function (key) {
      var review = (window.F4_REVIEWS || {})[key];
      return review && review.workflow && review.workflow.whole_execution;
    });
    if (pair.every(function (run) {
      return run && run.native_acceptance && run.native_acceptance.passed &&
        run.training_readback && run.training_readback.verified &&
        run.evaluation_readback && run.evaluation_readback.verified;
    })) {
      var left = pair[0].native_acceptance, right = pair[1].native_acceptance;
      row("历史同初态复测 · 2/2", "碘钟与 Sol-gel 均已完成历史采集、训练和同初态仿真复测。共 " +
        (left.rows_required + right.rows_required) + " 行，" + (left.scored_required + right.scored_required) +
        " 项评分，" + (left.operations_required + right.operations_required) + " 个学习控制操作，核对 " +
        num(pair[0].evaluation_readback.controls + pair[1].evaluation_readback.controls) +
        " 条模型指令。两次复测均未使用视觉留出集。");
    }
    if (whole.native_acceptance) {
      var gate = whole.native_acceptance;
      row("全程仿真验收", (gate.passed ? "已通过" : gate.status === "failed" ? "未通过" :
        gate.status === "archiving" ? "归档核对中" : "复验中") +
        "。36 路关节反馈，需完成 " + gate.rows_required + " 行流程、" + gate.scored_required +
        " 项评分和 " + gate.operations_required + " 个学习控制操作。" +
        (gate.passed ? "试次 " + gate.trial + "，模型 " + gate.model_sha256.slice(0,12) +
          "，验收凭证 " + gate.verification_sha256.slice(0,12) + "。" :
          gate.status === "archiving" ? "冷启动评测已通过，等待回读独立评测归档。" :
          iodine ? (whole.scene && whole.scene.training ? "26 层场景已完成采集和训练，等待冷启动验收。" :
            "需在完整登记的 26 层场景重新采集、训练和冷启动评测。") :
          "需逐段核验实测交接及最终成品。"));
    }
    if (whole.training_readback) {
      var store = whole.training_readback;
      row("36 路模型与采集归档", "已回读核对 " + num(store.source_files) + " 个采集及证据文件（" +
        (store.source_bytes / 1000000).toFixed(1) + " MB），模型 " + store.weight_files + " 个文件（" +
        (store.weight_bytes / 1000000).toFixed(1) + " MB）。清单 " + store.manifest_sha256.slice(0,12) + "。");
    }
    if (whole.interruption) {
      var prior = whole.interruption;
      row("中断记录", prior.trial + (prior.segments ? " 完成 " + prior.segments + " 段，下一段记录 " : " 记录 ") +
        prior.rows + " 行后中断，未计入通过。新试次 " + whole.native_acceptance.trial +
        " 沿用原模型，从初态重新执行。凭证 " + prior.receipt_sha256.slice(0,12) + "。");
    }
    if (whole.evaluation_readback) {
      var archive = whole.evaluation_readback;
      row("独立评测归档", "已回读 " + archive.segments + " 段、" + num(archive.controls) + " 条模型控制指令，核对 " +
        num(archive.raw_files) + " 个原始文件（" + (archive.raw_bytes / 1000000).toFixed(1) +
        " MB）和 " + num(archive.proof_files) + " 个验收文件。清单 " + archive.manifest_sha256.slice(0,12) + "。");
    }
    row(iodine ? "原始场景采集" : "18 路基线采集", c.demos + " 条完整示范 · " + c.rows + " 行 · " + num(c.ticks) +
      " 个 120 Hz 样本。" + (iodine ? "F4 机器人操作 " + c.scored + "/" + c.scored +
      " 通过，仿真变蓝用时 " + c.terminal.clock_s.toFixed(1) + " 秒，计时器 " + c.terminal.timer_s.toFixed(3) + " 秒。"
      : "贯通 " + c.segments + " 段，动作检查 " + c.scored + " 行。两份同轨迹记录已去重，研磨和煅烧两段的控制标签经复跑比对补齐。"));
    row("模型训练", num(m.n) + " 个控制样本，覆盖 " + m.policy_rows + " 个操作。学习 " +
      m.position_joint_count + " 路关节位置" + (m.velocity_joint_count ? "和 " + m.velocity_joint_count + " 路速度" : "，速度前馈沿用脚本") +
      "。输入扰动检查有 " + m.responds + "/" + m.policy_rows + " 个操作响应。");
    row(iodine ? "原场景独立冷启动" : "18 路独立冷启动", (iodine ? "F4 " : "") + motorStatus(a) +
      "。每次从初态执行，逐条核对实际下发的指令。");
    if (a.interrupted) row("前次运行中断", a.interrupted.trial + " 完成 " +
      a.interrupted.rows + "/" + a.interrupted.expected + " 行后收到 " + a.interrupted.signal +
      "，原因未确定。保留至 " + a.interrupted.last + " 的记录，同一模型已从头重启。");
    if (a.challenge) {
      var stop = a.challenge.stop;
      row("关节读数扰动", motorStatus(a.challenge) + "。" + (stop ?
        "在 " + stop.row + "，" + stop.dof + " 偏差 " + stop.residual.toFixed(6) +
        " rad，超过 " + stop.limit.toFixed(2) + " rad 上限。该指令未下发，此前 " +
        num(stop.prior_commands_verified) + " 条指令已逐条核对。" : "固定种子，单独统计。"));
    }
    if (a.observer) {
      var obs = a.observer;
      row("观察器复测", motorStatus(obs) + "。使用相同噪声强度、新种子和原安全限值。只对反馈误差应用 " +
        obs.band.toFixed(6) + " 的噪声带。" + (obs.servo ? "已核对 " + num(obs.servo.controlled_ticks) +
        " 条指令，机器人检查通过 " + obs.successful + "/" + obs.scored + "。" : "") + "两次扰动测试独立列示。");
    }
    if (a.servo) row("控制核对", num(a.servo.controlled_ticks) + " 个控制时刻，" +
      a.servo.operations + " 个操作，" + a.successful + "/" + a.scored + " 项机器人检查通过。");
    if (whole.reproducibility) {
      var comp = whole.reproducibility;
      row("复现与差异", "示范、常规复测和观察器复测分别启动，共 " + comp.separate_launches +
        " 次，按物理轨迹摘要去重后有 " + comp.distinct_physical_traces + " 条。两次复测的 " + comp.operations +
        " 个操作中，" + comp.different_inputs + " 个输入不同，" + comp.different_outputs +
        " 个输出不同。常规和观察器复测分别触发 " + num(comp.nominal_corrections) + " 次和 " +
        num(comp.observer_corrections) + " 次反馈修正。");
    }
    if (whole.scene) {
      var sc = whole.scene;
      row("原场景登记不一致", "原记录登记 " + sc.original_layers + " 层，实际运行 " + sc.actual_layers +
        " 层。与 FC37a 参考运行一致，但登记遗漏了球面轮碰撞层。前述结果只计入 F4 和控制核对。");
      var phase = { collecting: "重新采集中", trained: "已重新训练，等待独立冷启动",
        pending_audit: "新采集已完成 124 行，等待场景、接触与独立评分复核",
        evaluating: "独立评测中", passed: "已通过", incomplete: "执行中断", failed: "未通过" };
      row("26 层完整登记复验", phase[sc.state] + "。保留原始物理层与加载顺序，登记 " +
        sc.registration_sha256.slice(0,12) + "。" + (sc.training ? "训练 " + num(sc.training.n) +
        " 个样本，模型 " + sc.training.checkpoint_sha256.slice(0,12) + "。" : "") +
        (sc.passed ? "新冷启动通过 " + sc.evaluation.successful + "/" + sc.evaluation.scored +
        " 项，逐条核对 " + num(sc.evaluation.servo.controlled_ticks) + " 个控制时刻，场景审计 " +
        sc.scene_audit_sha256.slice(0,12) + "。" : ""));
      if (sc.continuation_sha256) row("启动凭证", "上次试次在首次复制登记时写入失败，恢复后执行至第 91 行中断。恢复凭证 " +
        sc.continuation_sha256.slice(0,12) + "。");
      if (sc.passed) {
        var end = sc.evaluation.terminal;
        row("独立评测终态", "仿真" + (end.state === "blue" ? "变蓝" : end.state) + "用时 " +
          end.clock_s.toFixed(1) + " 秒，计时器读数 " + end.timer_s.toFixed(3) + " 秒，A 杯 " +
          end.volume_A_ml.toFixed(1) + " mL，搅拌" + (end.stirring ? "运行中" : "已停止") + "。");
      }
      if (sc.passed) row("新采集与冷启动对照", sc.same_physical_trace ?
        "两次运行独立启动，物理轨迹文件完全一致。只验证了同一初态的复现性。" :
        "两次运行独立启动，物理轨迹文件不同。仍属于同一初态复测。");
    }
    if (!iodine && a.segments) row("分段证据", "已复核 " + a.scored + " 行动作和 " + a.contacts +
      " 个接触操作，逐点核对 " + num(a.controls) + " 次控制。记录类告警 " + a.record_only +
      " 条，附加检查失败 " + a.secondary_failures.length + " 项。");
    if (whole.transport) {
      var g = whole.transport.groups;
      row("示范行驶告警", "保留 " + whole.transport.recorded_rows + " 行告警。瓶体相对底盘最大位移 " +
        g.mobile_base.max_relative_mm.toFixed(3) + " mm，盖相对坩埚 " + g.carried_crucible.max_relative_mm.toFixed(3) +
        " mm，研杵竖直位移 " + g.world.max_vertical_mm.toFixed(3) + " mm。位移分析不改变原评分。");
    }
    if (a.terminal && iodine && a.terminal.clock_s != null && a.terminal.timer_s != null) row("评测终态", (a.terminal.state === "blue" ? "蓝色" : a.terminal.state) +
      " · 变色 " + Number(a.terminal.clock_s).toFixed(1) + " 秒 · 计时器 " + Number(a.terminal.timer_s).toFixed(3) +
      " 秒 · A 杯 " + Number(a.terminal.volume_A_ml).toFixed(1) + " mL · " + (a.terminal.stirring ? "仍在搅拌" : "搅拌已关闭"));
    if (a.terminal && !iodine) row("评测终态", "仿真固体 " + a.terminal.solids_g.toFixed(2) + " g，残余 " +
      a.terminal.residual_g.toFixed(2) + " g，放行时 " + a.terminal.indicated_c + " °C。");
    if (a.prior) row("先前启动记录", "首次在执行前发现控制器校验值不符。第二次执行 5 行后因 k05b 收臂分类不一致中断。两次记录均保留。");
    if (whole.c69_diagnostic) {
      var diag = whole.c69_diagnostic;
      row("C69 整链诊断未通过", "重新采集 " + diag.rows + " 行、" + num(diag.ticks) + " 个时刻。F4 " +
        diag.successful + "/" + diag.scored + "。s46 碰撞峰值 " + diag.collision_failures[0].peak_N +
        " N，s50 使用替代操作。终态未确认面板停止、炉门关闭及冷却达标。审计 " +
        diag.audit_sha256.slice(0,12) + "。");
    }
    if (whole.s12_development) {
      var prod = whole.s12_development;
      row("S12 训练采集 · 失败记录", "第一次取坩埚时，盖子相对滑移 " + prod.original_mm.toFixed(3) +
        " mm，超过 8 mm。抓取高度从 " + (prod.before_m*1000).toFixed(0) + " 降至 " +
        (prod.after_m*1000).toFixed(0) + " mm 后，滑移降至 " + prod.adjusted_mm.toFixed(3) +
        " mm。第二次完成 " + prod.rows + " 行，成品终态合格，但研磨压力达标占比为 " +
        (prod.pressure.fraction*100).toFixed(2) + "%，低于 90% 要求。第三次采用 " + prod.orbit_rejection.target_N +
        " N 目标，第 " + prod.orbit_rejection.orbit + " 圈反转 " + prod.orbit_rejection.reverse_rad.toFixed(3) +
        " 弧度，超过 π/4 限值。");
      if (prod.pickup_rejection) {
        var carry = prod.pickup_rejection;
        row("末次搬运 · 训练失败记录", "第四次研磨压力达标率 " + (carry.pressure.fraction*100).toFixed(2) +
          "%。按坩埚自身坐标系计算，抓取和搬运结束时盖子偏心 " + carry.ends[0].toFixed(3) + " 和 " +
          carry.ends[1].toFixed(3) + " mm，超过 " + carry.limit_mm + " mm 限值。四次失败均保留，未用于训练。");
      }
    }
    if (whole.corrected_36) {
      var alt = whole.corrected_36, b = alt.evaluation, t = alt.training, d = alt.collection;
      row("36 路模型采集", "前 " + d.exact_prefix_segments + " 段逐点核对原始轨迹，末 " +
        d.direct_tail_segments + " 段采用修正撤手动作后的连续实测交接。共 1 条示范，" +
        num(d.ticks) + " 个采样时刻，覆盖 " + d.rows + " 行。");
      if (d.relocated && d.relocated.length) row("训练交接复核", d.relocated.join("、") +
        " 的入口记录仅步骤文件路径不同，逐字段核对状态及步骤文件哈希均一致。独立评测直接使用前一段的实测出口。");
      if (d.pressure) row("研磨示范复核", "调整力反馈目标后重新采集，0.1 秒平均压力在 1–5 N 内的比例为 " +
        (d.pressure.fraction * 100).toFixed(2) + "%，原始峰值 " + d.pressure.peak_N.toFixed(3) + " N。");
      if (d.pickup) row("末次搬运示范", "抓取高度 " + (1000*d.pickup.effective_m).toFixed(1) +
        " mm。抓取、移动、放置结束时盖子偏心依次为 " +
        d.pickup.rows.map(function (p) { return p.dxy_end_mm.toFixed(3); }).join("、") + " mm，限值 3 mm。");
      row("36 路模型训练", "双臂和夹爪的 18 路位置与 18 路速度共同训练，共 " + num(t.n) +
        " 个控制样本。扰动响应 " + t.responds + "/" + t.policy_rows + "。模型 " +
        t.checkpoint_sha256.slice(0,12) + "。");
      row("36 路独立冷启动", motorStatus(b) + "。" + (b.segments ? "动作检查 " + b.scored +
        " 行，接触操作 " + b.contacts + " 个，核对 " + num(b.controls) + " 次控制。接触数据截断 " +
        b.clipped_contacts + " 次，记录类告警 " + b.record_only + " 条，附加检查失败 " +
        b.secondary_failures.length + " 项。审计 " + b.strict_sha256.slice(0,12) + "。" :
        "登记 " + b.registered_sha256.slice(0,12) + "。"));
      if (b.segments && b.same_physical_traces != null) row("36 路复现性", "已核对的 " + b.segments +
        " 段中，" + b.same_physical_traces + " 段物理轨迹文件与示范完全一致。反馈修正 " +
        num(b.state_corrections) + " 次，重新对齐 " + num(b.realignments) + " 次。");
      else row("36 路复现性", "等待独立评测段通过审计后，再与示范轨迹逐段比对。");
      if (b.unloading) row("取出坩埚", "抓取高度 " + (1000 * b.unloading.effective_m).toFixed(1) +
        " mm。盖子相对滑移 " + b.unloading.drift_mm.toFixed(3) + " mm，限值 8 mm。");
      if (b.pickup) row("末次搬运复测", "抓取、移动、放置结束时盖子偏心依次为 " +
        b.pickup.rows.map(function (p) { return p.dxy_end_mm.toFixed(3); }).join("、") + " mm，限值 3 mm。");
      if (b.grinding) row("研磨压力复测", "共 " + num(b.grinding.samples) + " 次采样，0.1 秒平均值在 1–5 N 内的比例为 " +
        (b.grinding.fraction * 100).toFixed(2) + "%。原始峰值 " + b.grinding.peak_N.toFixed(3) + " N。");
      if (b.terminal) row("36 路终态", b.terminal.phase + "，固体 " + b.terminal.solids_g.toFixed(2) +
        " g，残余 " + b.terminal.residual_g.toFixed(2) + " g，放行时 " + b.terminal.indicated_c + " °C。");
    }
    row("验收范围", "模型用实测关节位置和相邻读数的差值控制双臂与夹爪。流程、导航、安全检查、设备调用和等待由脚本执行。" +
      (iodine ? "" : "整链采用 M2，视觉 A4 沿用 C69。") + "同初态仿真复测不计入视觉策略留出集。");
    return '<div class="van-chain"><h4 class="van-h4">' + esc(c.plant) +
      ' · 完整实验关节反馈评测</h4>' + table(["验收环节", "已核验证据"], rows) +
      '<p class="small muted">' + esc(whole.snapshot_utc + " · 采集 " + c.audit_sha256.slice(0,12) + " · 模型 " +
      m.checkpoint_sha256.slice(0,12) + " · " + (a.audit_sha256 ? "审计 " + a.audit_sha256.slice(0,12)
        : "登记 " + a.registered_sha256.slice(0,12))) + "</p></div>" + nominalSteps(whole.nominal_steps) +
      jointForecast(whole.transfer) + cameraTransfer(whole.offline_vision);
  }
  function verifiedStages(e) {
    var review = (window.F4_REVIEWS || {})[e.experiment];
    if (!review || !review.workflow) return "";
    var rows = review.workflow.stages.map(function (t) {
      var c = t.collection, tr = t.training, ev = t.learned_evaluation;
      var dataText = "待核验";
      if (c && c.camera_ready) {
        dataText = c.episodes + " 条 · " + c.frames.toLocaleString("zh-CN") + " 帧";
        if (c.qc_rejected) dataText += "（另有 " + c.qc_rejected + " 条质检未过）";
        if (c.bottle_framing) {
          var f = c.bottle_framing.counts;
          dataText += "。中央 84×84 裁剪会丢失瓶体参考点，头部 " + (f.overview.full_256 - f.overview.center_84).toLocaleString("zh-CN") +
            " 帧，腕部 " + (f.wrist.full_256 - f.wrist.center_84).toLocaleString("zh-CN") + " 帧";
        }
        if (c.expert_preflight) {
          var contact = Object.entries(c.expert_preflight.contacts).sort(function (a, b) { return b[1][0] - a[1][0]; })[0];
          if (contact) dataText += "。脚本预检发生双臂碰撞，" + contact[0].replace("->", " 与 ") + " 接触力 " + contact[1][0] + " N（上限 10 N）";
        }
        if (c.retraction_controls) {
          var retreat = c.retraction_controls;
          dataText += "。退手路径训练对照已登记 " + retreat.registered + " 条，已有结果 " + retreat.trials.length + " 条，其中通过 " + retreat.passed + " 条";
        }
      } else if (c && c.native_registered != null) {
        dataText = "登记 " + c.native_registered + " 条 · 原生 F4 通过 " + c.native_passed + " 条";
        if (c.dispositions.length > c.native_passed) dataText += " · 另有 " + (c.dispositions.length - c.native_passed) + " 条未通过或无结果";
        if (c.start_station) dataText += "。起点 " + c.start_station + "，首个操作工位 " + c.first_manipulation_station;
        if (c.nominal_reproduction) dataText += "。原始起点复现 " + c.nominal_reproduction.state;
        if (c.typed_writer) dataText += "。开盖与回盖检查的 JSON 类型已修正，同起点复测" +
          (c.typed_writer.nominal_reproduction ? "结果为 " + c.typed_writer.nominal_reproduction.state : "待出结果");
      } else if (c) {
        dataText = "原生示范 " + c.native_admitted + "/" + c.native_attempted + " · 配对样本已核验 " + c.paired_examples + " 条";
        if (c.full_commands) dataText += " · 52 通道原生驱动已核对 " + c.full_commands.length + " 条";
        if (c.render_calibration) {
          var checks = c.render_calibration.profiles;
          var passed = checks.reduce(function (n, p) { return n + p.native_pass; }, 0);
          var total = checks.reduce(function (n, p) { return n + p.native_checks; }, 0);
          dataText += "。Isaac 4.5 跨设备图像校准 " + passed + "/" + total + " 达标（4 组渲染设置）";
        }
        if (c.qualified_runtime) {
          var rt = c.qualified_runtime, shots = rt.images;
          var psnr = Math.min.apply(null, shots.map(function (x) { return x.psnr_db; }));
          var ssim = Math.min.apply(null, shots.map(function (x) { return x.ssim; }));
          dataText += "。Isaac " + rt.version.split("-")[0] + " 原始对照图 " + shots.length + "/" + shots.length +
            " 达标，最低 PSNR " + psnr.toFixed(2) + " dB、SSIM " + ssim.toFixed(3);
          if (c.paired_examples < c.native_admitted) dataText += "。已提交 " + rt.scheduled_training_episodes + " 条训练轨迹的双视角渲染";
          if (c.paired_examples < c.native_admitted && rt.continuations && rt.continuations.length) {
            var resume = rt.continuations[rt.continuations.length - 1];
            dataText += "。云作业停止后保留 " + resume.previously_rendered + " 条新轨迹，剩余 " + resume.remaining + " 条已提交续跑";
          }
        }
      }
      var trainText = tr ? tr.steps.toLocaleString("zh-CN") + " 次更新" : t.training_submission ?
        "已提交 " + t.training_submission.world_size + " 卡训练，计划 " + t.training_submission.requested_steps.toLocaleString("zh-CN") + " 次更新" : "待核验";
      var evalText = ev ? ev.wins + "/" + ev.trials + " · " + (ev.decision === "inconclusive" ? "结论不确定" : ev.decision) : "待核验";
      if (ev && ev.no_result) evalText += "（" + ev.no_result + " 个试次无结果）";
      if (t.corrected) {
        var x = t.corrected, dev = x.dev;
        trainText += "。x0 修订版用 " + x.examples + " 条示范在 " + x.world_size + " 卡完成 " +
          x.steps.toLocaleString("zh-CN") + " 次更新。训练集 " + x.training_decisions.toLocaleString("zh-CN") +
          " 个决策点的四项平均绝对误差均低于保持和均值基线。";
        evalText = "初版 " + evalText + "。x0 训练种子 " + dev.seed + " 的图像对照 " + dev.images +
          "/8 通过，前 90 个输入峰值 " + dev.first_90_peak.toFixed(3) + "。训练闭环" +
          ({ TRAINING_NATIVE_PASS: "通过", TRAINING_NATIVE_FAIL: "未通过", NO_RESULT: "无结果" }[dev.state] || "待核验") +
          "，不计入独立评测。";
        if (dev.failed_at) evalText += "已到 I2_R，" + dev.failed_at + " 双指连续达标 " + dev.grip_ticks +
          " 个时刻，抬升 " + dev.lift_mm.toFixed(1) + " mm。";
      }
      if (t.round2) {
        var r2 = t.round2;
        if (r2.collection && r2.collection.camera_ready) dataText += "。第二轮：" + r2.collection.episodes + " 条 · " + r2.collection.frames.toLocaleString("zh-CN") + " 帧";
        if (r2.training) trainText += "；第二轮：" + r2.training.steps.toLocaleString("zh-CN") + " 次更新";
        if (r2.seen8_gate) evalText += "；第二轮前置门禁 seen8 " + r2.seen8_gate.seen8_wins + "/" + r2.seen8_gate.seen8_trials + "（" + r2.seen8_gate.decision + "，未消耗留出集）";
      }
      return "<tr><th scope='row'>" + esc(t.id + " · " + t.name) + "</th>" +
        (t.robot ? "<td>" + esc(dataText) + "</td><td>" + esc(trainText) + "</td><td>" + esc(evalText) + "</td>"
                 : '<td colspan="3">按原协议由设备或导航执行，列入整链检查</td>') + "</tr>";
    });
    var nativeRun = review.workflow.whole_execution;
    return motorEvidence(nativeRun) + wristEvidence(nativeRun && nativeRun.wrist_development) + '<div class="van-chain"><h4 class="van-h4">完整实验逐任务验收</h4>' +
      table(["登记任务", "采集", "策略训练", "独立策略评测"], rows) + "</div>";
  }
  function taskPipe(e, focus) {
    var tc = e.task_chain || {}, ts = tc.tasks || [];
    if (!ts.length) return empty("先锋还没把完整实验拆成任务表。");
    var fc = function (k) { return focus === k ? ' class="fc"' : ""; };
    var rows = ts.map(function (t, i) {
      var fr = t.fullrun || {}, c = t.collect || {}, lg = t.legacy || null, tr = t.train || {}, ev = t.eval || {};
      var frc = '<div class="cell">' + (fr.total ? '<span class="num">' + esc(fr.ok != null ? fr.ok : "…") + " / " + esc(fr.total) + " 行</span>" : "") + (fr.note ? '<span class="note">' + esc(fr.note) + "</span>" : "") + "</div>";
      var cc = '<div class="cell">' + pchip(c.status) + (c.target ? '<span class="num">' + esc(c.ok || 0) + " / " + esc(c.target) + " 条</span>" + meter(c.ok || 0, c.target) : "") + (c.note ? '<span class="note">' + esc(c.note) + "</span>" : "") +
        (lg ? '<span class="note">已有旧数据：' + esc(lg.ok) + " 条 · " + esc(lg.what) + "</span>" : "") + "</div>";
      var trc = '<div class="cell">' + pchip(tr.status) + (tr.note ? '<span class="note">' + esc(tr.note) + "</span>" : "") + "</div>";
      var evr = ev.n ? '<span class="num">' + esc(ev.k) + " / " + esc(ev.n) + (ev.ci ? "（95% 区间 " + Math.round(ev.ci[0] * 100) + "–" + Math.round(ev.ci[1] * 100) + "%）" : "") + "</span>" : "";
      var evc = '<div class="cell">' + pchip(ev.status) + evr + (ev.decision ? '<span class="note">判定：' + esc(ev.decision) + "</span>" : "") + (ev.note ? '<span class="note">' + esc(ev.note) + "</span>" : "") + "</div>";
      return '<tr class="' + (t.robot === false ? "auto" : "") + '"><td class="num">' + (i + 1) + '</td><td class="nm"><b>' + esc(t.name) + '</b><span class="sk">' + esc((t.skills || []).join(" · ")) + "</span></td><td" + fc("fullrun") + ">" + frc + "</td><td" + fc("collect") + ">" + cc + "</td><td" + fc("train") + ">" + trc + "</td><td" + fc("eval") + ">" + evc + "</td></tr>";
    });
    var legacy = '<div class="van-pipe"><h4 class="van-h4">完整实验拆成的任务 <span class="muted small">' + esc(tc.source || "") + "</span></h4>" + (tc.note ? '<p class="small">' + esc(tc.note) + "</p>" : "") +
      table(["#", "任务（按实验顺序）", "在完整实验里", "采集（按任务）", "训练", "评测（按任务）"], rows) + (tc.foot ? '<p class="muted small">' + esc(tc.foot) + "</p>" : "") + "</div>";
    var current = verifiedStages(e);
    return current ? current + '<details class="van-legacy"><summary>原始任务进度表</summary>' + legacy + "</details>" : legacy;
  }
  function fmtT(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + p2(s % 60); }
  function scriptedRun(e, key, title) {
    var r = e[key || "scripted_run"]; if (!r) return "";
    var film = r.film || {}, chaps = film.chapters || [], parts = film.parts || (film.video ? [{ file: film.video, start_s: 0 }] : []);
    var head = r.metrics ? '<div class="van-metrics">' + r.metrics.map(function (m) { return "<span><small>" + esc(m[0]) + "</small><b>" + esc(m[1]) + "</b></span>"; }).join("") + "</div>" + (r.note ? '<p class="small">' + esc(r.note) + "</p>" : "") : '<div class="van-metrics"><span><small>脚本整链（' + esc(r.label || "") + '）</small><b>' + esc(r.rows_ok != null ? r.rows_ok : "…") + " / " + esc(r.rows_total) + ' 行</b></span>' +
      (r.robot_rows != null ? "<span><small>机器人步骤</small><b>" + esc(r.robot_rows) + "</b></span>" : "") + (r.standins != null ? "<span><small>替身</small><b>" + esc(r.standins) + "</b></span>" : "") +
      (r.f4 ? "<span><small>整链评测（F4）</small><b>" + esc(r.f4) + "</b></span>" : "") + (r.sim_min ? "<span><small>仿真时长</small><b>" + esc(r.sim_min) + " 分钟</b></span>" : "") + "</div>" + (r.note ? '<p class="small">' + esc(r.note) + "</p>" : "");
    var player = parts.length ? '<div class="van-film" data-film="' + esc(e.experiment) + (key ? "|" + esc(key) : "") + '"><video controls controlsList="nodownload" playsinline preload="metadata" src="' + esc(parts[0].file) + '"></video>' +
      (film.download ? '<p class="small"><button type="button" class="jchip" data-dl="' + esc(film.download) + '" data-dl-name="' + esc(film.download_name || "") + '">下载完整影片' + (film.download_label ? "（" + esc(film.download_label) + "）" : "") + "</button>" + (film.extra_downloads ? film.extra_downloads.map(function (d) { return ' <button type="button" class="jchip" data-dl="' + esc(d.file) + '" data-dl-name="' + esc(d.name || "") + '">' + esc(d.label || "下载") + "</button>"; }).join("") : "") + "</p>" : "") +
      (chaps.length ? '<ol class="van-chap">' + chaps.map(function (c, i) { return '<li data-i="' + i + '"><button type="button" data-seek="' + esc(c.t) + '"><span class="t">' + fmtT(c.t) + "</span><span>" + esc(c.title) + "</span></button></li>"; }).join("") + "</ol>" : "") +
      (film.note ? '<p class="small muted">' + esc(film.note) + "</p>" : "") +
      (film.highlight ? '<details class="van-legacy"><summary class="small">60 秒精华</summary><video controls playsinline preload="none" style="width:100%;max-width:100%;aspect-ratio:16/9;background:#000;border-radius:6px" src="' + esc(film.highlight) + '"></video></details>' : "") + "</div>" :
      '<div class="van-pend"><b>完整执行影片：' + esc(film.status_text || "还没有") + "</b>" + (chaps.length ? '<span class="small">影片会按下面的顺序一镜到底播完整条实验，每一章对应一个任务：</span><ol class="van-chap">' + chaps.map(function (c) { return "<li><span>" + esc(c.title) + "</span></li>"; }).join("") + "</ol>" : "") + "</div>";
    return '<div class="van-chain"><h4 class="van-h4">' + esc(title || "完整实验（脚本整链）") + " " + pchip(r.status) + "</h4>" + head + player + "</div>";
  }
  // Published files are encrypted (<path>.enc), so the browser's own download cannot work. Fetch through the decrypting
  // service worker instead and save the decrypted bytes.
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-dl]"); if (!b || b.disabled) return;
    var label = b.textContent, path = b.getAttribute("data-dl");
    b.disabled = true; b.textContent = "正在准备下载…";
    fetch(new URL(path, document.baseURI).href).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); }).then(function (blob) {
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = b.getAttribute("data-dl-name") || path.split("/").pop();
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
      b.textContent = label;
    }).catch(function () {
      b.textContent = "下载失败，请刷新页面后重试"; setTimeout(function () { b.textContent = label; }, 5000);
    }).then(function () { b.disabled = false; });
  });
  // one continuous film from several parts (each ≤16 MB): play them back to back, chapter list seeks across parts
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-seek]"); if (!b) return;
    var box = b.closest(".van-film"), x = filmBox(box), e = x.e; if (!e) return;
    filmSeek(box, e, +b.getAttribute("data-seek"), x.key);
  });
  // data-film is "<experiment>" or "<experiment>|<run key>" (default run key: scripted_run)
  function filmBox(box) { var id = (box.getAttribute("data-film") || "").split("|"); return { e: byId(id[0]), key: id[1] || "scripted_run" }; }
  function filmParts(e, key) { var f = (e[key || "scripted_run"] || {}).film || {}; return f.parts || (f.video ? [{ file: f.video, start_s: 0 }] : []); }
  function filmSeek(box, e, t, key) {
    var ps = filmParts(e, key), v = box.querySelector("video"), k = 0;
    ps.forEach(function (p, i) { if (t >= p.start_s) k = i; });
    var go = function () { v.currentTime = Math.max(0, t - ps[k].start_s); v.play().catch(function () {}); };
    if (v.getAttribute("src") !== ps[k].file) { v.setAttribute("src", ps[k].file); v.addEventListener("loadedmetadata", go, { once: true }); v.load(); } else go();
  }
  document.addEventListener("ended", function (ev) {
    var v = ev.target; if (!v.closest || !v.closest(".van-film")) return;
    var box = v.closest(".van-film"), x = filmBox(box), e = x.e; if (!e) return;
    var ps = filmParts(e, x.key), i = ps.map(function (p) { return p.file; }).indexOf(v.getAttribute("src"));
    if (i >= 0 && i + 1 < ps.length) { v.setAttribute("src", ps[i + 1].file); v.load(); v.play().catch(function () {}); }
  }, true);
  document.addEventListener("timeupdate", function (ev) {
    var v = ev.target; if (!v.closest || !v.closest(".van-film")) return;
    var box = v.closest(".van-film"), x = filmBox(box), e = x.e; if (!e) return;
    var ps = filmParts(e, x.key), i = ps.map(function (p) { return p.file; }).indexOf(v.getAttribute("src")), t = (i >= 0 ? ps[i].start_s : 0) + v.currentTime;
    var ch = ((e[x.key] || {}).film || {}).chapters || [], on = -1; ch.forEach(function (c, j) { if (t >= c.t) on = j; });
    box.querySelectorAll(".van-chap li").forEach(function (li) { li.classList.toggle("on", +li.getAttribute("data-i") === on); });
  }, true);
  function stageHtml(e, s, i) {
    var x = STAGE[s.id], open = s.status !== "todo";
    var body = (s.summary ? "<p>" + esc(s.summary) + "</p>" : "") +
      (s.metrics && s.metrics.length ? '<div class="van-metrics">' + s.metrics.map(function (m) { return "<span><small>" + esc(m[0]) + "</small><b>" + esc(m[1]) + "</b></span>"; }).join("") + "</div>" : "") +
      (s.media && s.media.length ? '<div class="van-media">' + s.media.map(function (m) { return fig({ file: m.file, caption: m.caption, cat: "" }); }).join("") + "</div>" : "") + extra(e, s.id) +
      (s.next ? '<p class="van-next"><b>下一步：</b>' + esc(s.next) + "</p>" : "");
    return '<details class="van-stage st-' + esc(s.status) + '" id="' + esc(e.experiment) + "-" + esc(s.id) + '"' + (open ? " open" : "") + '><summary><span class="van-n">' + (i + 1) + "</span><span class=\"van-sn\"><b>" + esc(x[0]) + '</b><small>' + esc(x[1]) + "</small></span>" + chip(s.status) + "</summary>" +
      '<div class="van-body">' + (body || '<p class="muted">还没开始。</p>') + (s.updated_utc && open ? '<p class="muted small">更新于 ' + esc(when(s.updated_utc)) + "</p>" : "") + "</div></details>";
  }
  function paperLine(e) { var p = e.paper || {}; return p.title ? '<p class="small">论文：<a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' + esc(p.title) + "</a> · " + esc(p.authors) + (p.year ? "，" + esc(p.year) : "") + (p.license ? ' <span class="muted">（' + esc(p.license) + "）</span>" : "") + "</p>" : ""; }
  // One evidence level per tab. Preserve the original technical report under “证据”.
  const flowSteps = ['split','collect','train','eval','full-data','tune','final'];
  const flowLabels = ['场景拆分','子任务采集','子任务训练','子任务评测','整链采集','联合微调','整链评测'];
  const flowStage = () => state.stage || 'collect';
  function flowData(e) {
    const review = (window.F4_REVIEWS || {})[e.experiment];
    return review && review.workflow && review.workflow.curriculum;
  }
  function flowRoute(e) {
    return state.view==='detail' && flowData(e) &&
      [...flowSteps,'proof','s1','matrix'].includes(flowStage());
  }
  function flowButton(id, label, selected) {
    return '<button type="button" aria-pressed="'+!!selected+'" data-go="detail/'+esc(id)+'">'+label+'</button>';
  }
  function flowTag(text, cls='') {return '<span class="tag '+cls+'">'+esc(text)+'</span>';}
  function flowNotice(heading, body) {
    return '<section class="focus"><h2>'+esc(heading)+'</h2><p>'+esc(body)+'</p></section>';
  }
  function flowTile(title, body, note) {
    return '<article class="tile"><h3>'+esc(title)+'</h3><div>'+body+'</div>'+
      (note?'<p class="dim">'+esc(note)+'</p>':'')+'</article>';
  }
  function flowPair(c,id) {
    return c.policies?.results[id] || (c.place?.task===id ? c.place.models : null);
  }
  function flowPlace(p,stage) {
    if(!p)return '';
    const fmt=v=>v.toLocaleString('zh-CN');
    const methods=[['DP',p.models.dp],['Flow',p.models.flow]];
    const inputs='<p>五个入口共 '+p.records+' 条原生示范，'+fmt(p.frames)+' 帧双视角观测与 '+fmt(p.actions)+' 组动作均已回读。'+
      p.mismatches+' 条记录的手臂标签有误，按实际操作臂、腕部相机和夹爪读数核对后使用，原档保留。</p>';
    if(stage==='collect')return '<div data-place>'+inputs+'</div>';
    if(stage==='eval'){
      const c=p.controls, a=c.comparison[0], b=c.rows.find(r=>r.seed===c.source_seed);
      return '<div data-place><h3>退手路径 · 训练集脚本对照</h3>'+
        '<p>两次执行均在第 '+fmt(a.release)+' 步释放。关节与物体位姿到第 '+fmt(c.first_divergence.q)+' 步才出现差异。将退手从 130 mm 缩至 80 mm 后，同一初态通过，手部实测水平移动 '+b.travel.xy_mm.toFixed(1)+' mm。</p>'+
        table(['种子','初始扰动','入场偏航','原生检查'],c.rows.map(r=>'<tr><td>'+r.seed+'</td><td>'+r.input_yaw.toFixed(2)+'°</td><td>'+
          (r.timeout?'缺测':r.yaw_deg.toFixed(2)+'°')+'</td><td>'+(r.timeout?'超时':r.passed?'通过':!r.within?'入场超界':'未通过')+'</td></tr>'))+
        '<p>入场偏航上限为 ±5°。表中是原始四次脚本试验，两种学习策略均未取得独立成绩。</p><small>核验记录 '+esc(p.control_report.slice(0,12))+'</small></div>';
    }
    if(stage!=='train')return '';
    const m=(r,k)=>r.scores[k].active_arm_mrad.toFixed(3);
    return '<details class="pane" data-place><summary>A3 放回试剂瓶 · '+p.fit+' 条训练 / '+p.dev+' 条开发 · 各 '+fmt(p.steps)+' 步</summary>'+
      inputs+'<p>每次先等概率抽取入口，再抽轨迹与时间窗。输入两帧工作区和腕部画面、双臂与底盘状态、入口、操作臂和已用时间。模型预测未来 8 帧相对当前位置的双臂和手指位移。</p>'+
      '<h3>各入口的操作臂误差</h3><p>单位为 mrad，每条开发轨迹等权。开发集共 '+p.models.dp.scores.pair.windows+' 个窗口，仅用于离线诊断。</p>'+
      table(['入口','操作臂','训练 / 开发','窗口','DP','Flow'],p.entries.map(e=>'<tr data-place-entry><td>'+esc(e.id)+'</td><td>'+esc(e.active)+'</td><td>'+e.fit+' / '+e.dev+'</td><td>'+e.dp.windows+'</td><td>'+e.dp.arm.toFixed(3)+'</td><td>'+e.flow.arm.toFixed(3)+'</td></tr>'))+
      '<h3>画面与张爪检查</h3>'+
      table(['方法','双视角','缺工作区','缺腕部','双路置灰','张爪检出','误报'],methods.map(([name,r])=>{
        const v=r.scores.pair;
        return '<tr><td>'+name+'</td>'+['pair','no_overview','no_wrist','gray'].map(k=>'<td>'+m(r,k)+'</td>').join('')+'<td>'+v.hits+' / '+v.opening+'</td><td>'+v.false_openings+'</td></tr>';
      }))+
      '<p>以第 8 帧夹爪总开度增加超过 3 mm 标记张爪窗口。相邻窗口可重叠。两种策略的独立成功率均待测，原正式方案仍需通过退手检查。</p>'+
      '<small>权重 '+methods.map(([n,r])=>n+' '+esc(r.checkpoint.slice(0,12))).join(' · ')+'　评测 '+esc(p.report.slice(0,12))+'</small></details>';
  }
  function verifiedTable(labels,rows){
    const marked=rows.map(row=>{
      let i=0;
      return row.replace(/<td>/g,()=>'<td data-label="'+esc(labels[i++])+'">');
    });
    return '<div class="readings">'+table(labels,marked)+'</div>';
  }
  function flowEntryStatus(r){
    const control=r.records.find(x=>x.seed===null);
    const runs=r.records.filter(x=>x.seed!==null);
    const wins=runs.filter(x=>x.state==='PASS').length;
    const state=({waiting:'待采集',captured:'已保存',verified:'通过',failed:'待复核'})[r.state];
    const restored=control?(control.state==='PASS'?'通过':control.state==='NO_RESULT'?'无结果':'未通过'):'待回传';
    return {state,restored,attempts:runs.length,wins,
      next:r.state!=='verified'?'核对起点与连续轨迹':!control?'验证独立恢复':control.state!=='PASS'?'复查恢复与操作':'采集扰动轨迹并验证画面'};
  }
  function weighingStudy(study){
    const fmt=n=>n.toLocaleString('zh-CN');
    if(!study)return '';
    const records=study.rows;
    const ready=Object.keys(study.weights).length>0;
    const names=['手臂 mrad','手指 mm','转向 mrad','车轮 rad/s'];
    const rows=(values)=>verifiedTable(['训练方式',...names],values.map(([name,v])=>
      '<tr><td>'+esc(name)+'</td>'+study.terms.map(field=>'<td>'+v[field].toFixed(4)+'</td>').join('')+'</tr>'));
    const count=(a,b,k)=>records.filter(x=>a(x)[k]<b(x)[k]).length;
    const vs=(a,b)=>verifiedTable(['误差较低的组数',...names],[[a,b],[b,a]].map(([x,y])=>
      '<tr><td>'+x[0]+'</td>'+study.terms.map(k=>'<td>'+count(x[1],y[1],k)+' / '+records.length+'</td>').join('')+'</tr>'));
    const label=r=>r.seed===23006?'锂盐':'锰盐';
    const seeds=[...new Set(records.map(x=>x.seed))];
    return '<details class="pane" data-transfer><summary>称量训练对照 · '+seeds.length+' 条开发轨迹，每个模型 '+fmt(records.filter(x=>x.method==='dp').reduce((s,x)=>s+x.windows,0))+' 个窗口</summary>'+
      '<p>每条轨迹分别测 DP 和 Flow Matching。每组共用初态、观测窗口、动作标签和采样噪声。下表按每组的平均绝对误差比较，越小越好。组数不能换算为闭环成功率。</p>'+
      (ready?'<h4>同样训练 4,000 步，预训练数据如何选</h4>'+
        '<p>前 2,000 步分别使用五项子任务或当前称量任务。后 2,000 步都在当前任务继续训练，使用相同的抽样顺序和学习率，保留各自的归一化参数。</p>'+
        vs(['联合后专项',r=>r.matched.joint_then_single.mae.task],['只用专项',r=>r.matched.single_then_single.mae.task])+
        '<p>只有三条开发轨迹和一组初始化，整链训练配比还需用连续采集的数据检验。</p>':
        '<h4>已有模型的表现</h4>'+vs(['联合训练',r=>r.mae.joint],['专项训练',r=>r.mae.specialist])+
        '<p>联合模型训练 2,000 步，专项模型训练 8,000 步。轮速误差与手指误差的表现不同，训练步数也可能影响结果。</p>')+
      records.map(r=>{
        const m=r.matched;
        const values=[['保持指令',r.mae.hold],['专项 · 8,000 步',r.mae.specialist],['联合 · 2,000 步',r.mae.joint],['联合 · 去任务编号',r.mae.blind]];
        if(ready)values.push(['专项 · 2,000 步',m.single.mae.task],['联合后专项 · 4,000 步',m.joint_then_single.mae.task],['只用专项 · 4,000 步',m.single_then_single.mae.task]);
        return '<details data-transfer-row="'+r.seed+'-'+r.method+'"><summary>'+label(r)+' · '+r.seed+' · '+modelName(r.method)+' · '+fmt(r.windows)+' 个窗口</summary>'+
          rows(values)+'<small>开发记录 '+esc(r.receipt.slice(0,12))+' · 同源噪声 '+esc(r.noise.slice(0,12))+'</small></details>';
      }).join('')+
      '<small>开发对照 '+esc(study.receipt.slice(0,12))+' · 22030 复算包 '+esc(study.mn_b.slice(0,12))+'</small></details>';
  }
  function gripProbes(b){
    if(!b?.s25)return '';
    return '<p>两个已见初态都在 43 mm 高度、2° 俯角下通过了前三步。其余动作仍要分别验证，诊断不计入训练或正式评测。</p>'+
       verifiedTable(['种子','抓取设置','碰撞峰值 N','手中滑移 mm','s23 至 s25'],b.s25.map(r=>'<tr><td>'+r.seed+'</td><td>'+esc(r.label)+'</td><td>'+r.peak.toFixed(1)+'</td><td>'+r.drift.toFixed(1)+'</td><td>'+(r.state==='PASS'?'通过':'未通过')+'</td></tr>'))+
       '<h4>早期俯角对照</h4>';
  }
  function furnaceTrialReview(b){
    const a=b?.recovered;
    if(!a)return '';
    const t=a.terminal, fmt=n=>n.toLocaleString('zh-CN'), presses=t.presses;
    const pass=a.cases.filter(r=>r.state==='PASS').length;
    const fails=a.cases.filter(r=>r.state==='FAIL').length;
    const missed=a.cases.length-pass-fails;
    const why=r=>({NO_ROUTE:'没有可行路线',OK:'通过',GATE_FAILED:'终态核验失败'}[r.code]||r.code||'缺测');
    return '<section data-furnace-trials><h4>原始初态通过 · 扰动采集已回传 '+a.cases.length+' / 25</h4>'+
      '<p>调整二次抓取高度，并在两次按键时按接触力微调位置后，20 个步骤通过全部 7 项检查。炉门打开 '+t.open_deg.toFixed(2)+'°，关闭后为 '+t.closed_deg.toFixed(2)+'°。编程和启动均收到设备回执。</p>'+
      verifiedTable(['步骤','峰值','接触步数','设备响应'],presses.map(p=>'<tr><td>'+esc(p.row)+'</td><td>'+p.peak.toFixed(2)+' N</td><td>'+p.count+'</td><td>'+esc(p.api)+' · 成功</td></tr>'))+
      '<p>新初态分为 5 条开发和 20 条训练。脚本通过 '+pass+' 条，失败 '+fails+' 条，缺测 '+missed+' 条。尚未汇入模型成功率。</p>'+
      verifiedTable(['初态','用途','结果','停止位置','原因','记录摘要'],a.cases.map(r=>'<tr><td>'+r.seed+'</td><td>'+(r.split==='development'?'开发':'训练')+'</td><td>'+({PASS:'通过',FAIL:'失败'}[r.state]||'缺测')+'</td><td>'+esc(r.state==='PASS'?'—':r.row||'—')+'</td><td>'+esc(why(r))+'</td><td>'+esc(r.receipt.slice(0,12))+'</td></tr>'))+
      '<details data-wrist-timing><summary>参考轨迹 · '+fmt(a.commands+1)+' 个观测时刻，'+a.switches.length+' 次换手</summary>'+
      '<p>Arm0 和 Arm1 分别对应 '+fmt(a.views.Arm0)+' 和 '+fmt(a.views.Arm1)+' 个观测时刻。逐条核对 '+fmt(a.commands)+' 组动作，每组含 4 个物理步。这里仅核对相机位姿和时序，图像验收另计。</p>'+
      verifiedTable(['动作','切换后首个物理步','腕相机'],a.switches.map(x=>'<tr><td>'+esc(x[0])+'</td><td>'+fmt(x[1])+'</td><td>'+esc(x[2])+'</td></tr>'))+
      '<small>原始初态回执 '+esc(a.receipt.slice(0,12))+'</small></details>'+
      (b.changes?'<p>另测 15° 侧向接近。71003 原先碰移邻杯 '+b.changes.a7.old.beaker_max_mm.toFixed(1)+
        ' mm，调整后通过到站和抓取。仅测已见初态的前两步，原始失败保留。回执 '+esc(b.changes.a7.prefix.slice(0,12))+'</p>'+
        '<p>溶解调酸 · s25 改为 43 mm 和 2°。原始初态已通过 '+fmt(b.changes.a3.actions)+' 组动作的时间对齐，扰动与双视角另验。</p>':'')+'</section>';
  }

  function capReturns(b){
    if(!b?.returns)return '';
    return '<h4>两条复跑轨迹都停在旋盖</h4><p>30001 调整水瓶的接近方向后通过了 s27 和倾倒。30004 保留 40 mm 高腕位方案。以下为已见初态的脚本诊断。</p>'+
      verifiedTable(['初态','已通过记录','首处失败','原因','记录摘要'],b.returns.map(r=>'<tr><td>'+r.seed+'</td><td>'+r.passed+'</td><td>'+esc(r.last)+'</td><td>'+(r.code==='ARM_CLEARANCE'?'持瓶手碰到邻瓶，峰值 '+r.peak.toFixed(1)+' N':'瓶盖在手中滑移')+'</td><td>'+esc(r.receipt.slice(0,12))+'</td></tr>'))+
      '<h4>早期取瓶检查</h4>';
  }

  function pressProbes(b){
    if(!b?.more)return '';
    const press=x=>x?x[0].toFixed(2)+' N / '+x[1]+' 步':'未执行';
    return '<h4>同一初态整段复跑</h4><p>每次从 s51 开始。按键须有设备回执、1 至 10 N 的峰值和至少 10 个接触步。没有触发的步骤单列。</p>'+
       verifiedTable(['调整','最后一步','s69 峰值与接触','s70 峰值与接触','整段判定'],b.more.map(x=>'<tr><td>'+esc(x.label)+'</td><td>'+esc(x.end)+'</td><td>'+press(x.presses[0])+'</td><td>'+press(x.presses[1])+'</td><td>'+esc(x.reason)+'</td></tr>'));
  }

  function flowSources(c){
    const v=c.verification;
    if(!v)return '';
    const fmt=n=>n.toLocaleString('zh-CN');
    if(v.recovery){
      const a=v.recovery, n=a.rows.reduce((s,r)=>s+r.frames,0);
      const rows=a.rows.map(r=>'<tr><td>'+r.seed+'</td><td>'+esc(r.chosen_arm)+'</td><td>'+fmt(r.frames)+'</td><td>'+r.both_head+'</td><td>'+r.target_in_wrist+'</td></tr>');
      const photos=(a.images||[]).filter(q=>q.origin==='recovery'&&q.intact);
      return '<details class="pane" data-recovery><summary>A0 柜门 · 补采通过 '+rows.length+' 条，双路画面完整 '+photos.length+' 条</summary>'+
        '<p>首次启动中断的 5 条记录单独补跑。A0 有 '+fmt(n)+' 帧可核对，A6 因碰撞失败，A1r 未取得结果。原始试次统计不变。</p>'+
        verifiedTable(['种子','操作臂','总帧数','全景内手和把手同框','腕部画面内有把手'],rows)+
        '<p>表中按实际位姿计算取景范围，无法判断遮挡。另有 '+fmt(photos.reduce((n,x)=>n+x.frames,0))+' 对渲染画面通过时间同步、手部位置与空帧检查。S_CABD 仍在诊断，尚未计入训练数据。</p><small>补采记录 '+esc(a.source.slice(0,12))+'</small></details>';
    }
    if(!v.origins)return '';
    const origin=v.origins, names={s14:'换烧杯',s19:'称量柠檬酸',s23:'溶解、混合与调节 pH'};
    const done=origin.entries.filter(r=>r.state==='verified').length;
    const rows=origin.entries.map(r=>{
      const a=flowEntryStatus(r);
      return '<tr><td>'+r.first+' · '+names[r.first]+'</td><td>'+esc(r.base||'待核对')+' → '+esc(r.operation)+'</td><td>'+a.state+(r.tick?' · '+fmt(r.tick):'')+'</td><td>'+a.restored+'</td><td>'+a.wins+' / '+a.attempts+' / '+r.planned+'</td></tr>';
    });
    const f=v.furnace, bad=f.rows.reduce((n,x)=>n+x.blank,0), hit=f.rows.reduce((n,x)=>n+x.overlap,0);
    const b=v.boundary_checks;
    const audit=b?'<details class="pane" data-boundary-checks><summary>入炉与柜门 · A7 原始初态通过，A0 版本待统一</summary>'+
       furnaceTrialReview(b)+'<details><summary>此前的抓取与按键诊断</summary><p>从 '+esc(b.start)+' 还原 s50 的材料转移。第 181 个物理步的 22 个物体位姿、26 个关节、10 份容器账本和设备状态均一致。从 s51 前往 '+esc(b.first)+'，登记的 '+b.rows+' 步包括 '+b.operated+' 个机器人动作，最后一步 '+esc(b.terminal)+' 是加热和冷却的状态推进。</p>'+
       (b.nominal?'<p>原始初态复跑时，s51 抓取滑移 '+b.drift[0]+' mm，超过 5 mm 上限。s52 放置时滑移 '+b.drift[1]+' mm，碰撞峰值 '+b.impact+' N。坩埚未坐稳，机器人停止松手操作。本条未进入训练集。</p><small>原始初态 '+esc(b.nominal.slice(0,12))+'</small>':'')+
       (b.chain?'<h4>首次抓取调整 · 两次均未通过</h4>'+
        '<p>增加闭合量后，开门在 s57 停止。把首次抓取点抬高 4 mm 后，运行器执行了全部 20 步，但 s60 二次抓取滑移达到 '+b.chain[1].drift.s60+' mm，超过 5 mm 上限。按键峰值为 '+b.chain[1].press.map(n=>n.toFixed(2)).join(' 和 ')+' N。</p>'+
        verifiedTable(['调整','最后一步','s51 滑移 mm','s52 滑移 mm','s60 滑移 mm','记录摘要'],b.chain.map((z,j)=>'<tr><td>'+(j?'抓取点抬高 4 mm':'闭合量增加 2 mm')+'</td><td>'+z.last+'</td><td>'+z.drift.s51+'</td><td>'+z.drift.s52+'</td><td>'+(z.drift.s60??'—')+'</td><td>'+esc(z.receipt.slice(0,12))+'</td></tr>')):'')+
       pressProbes(b)+(b.control?'<h4>末端按键 · 单独诊断</h4>'+
         '<p>在同一已见快照重放 s69 和 s70。每次按压的峰值须为 1 至 10 N，接触至少 10 个物理步。下表保留整步峰值，包括移动过程。</p>'+
         verifiedTable(['方案','s69 峰值 / 接触步','s70 峰值 / 接触步','按键检查'],b.control.map(z=>{
           const cell=x=>x?x.peak_N.toFixed(2)+' N / '+x.contact_ticks:'—';
           return '<tr><td>'+({horizontal:'沿面板移动',hold:'保持接触指令',damped:'降低刚度'})[z.label]+'</td><td>'+cell(z.samples[0])+'</td><td>'+cell(z.samples[1])+'</td><td>'+({PASS:'通过',FAIL:'未通过',NO_RESULT:'启动停滞，缺测'})[z.state]+'</td></tr>';
         }))+'<p>保持接触指令的方案通过了按键检查。该快照从按键前开始，未覆盖取放和炉门操作。</p>':'')+
       '</details><h4>A0 · 柜门</h4><p>C69 整链没有这组操作。C70 的 44 个步骤编号一致，其中 8 项参数和 3 项执行手臂有变化。以下 '+b.missing.length+' 个零时长路点缺少接触证据，F4 未通过。</p>'+
       '<p>'+b.missing.map(esc).join('、')+'</p><small>A7 起点 '+esc(b.furnace.slice(0,12))+' · A0 复核 '+esc(b.cabinet.slice(0,12))+'</small></details>':'';
    const pitch=b?.pitch?'<details class="pane" data-pickup-probe><summary>溶解混合 · 取瓶和旋盖检查</summary>'+capReturns(b)+
      (b.followup?'<p>在 '+b.followup.seed+' 上复跑整段时，s27 取水瓶使邻瓶移动 '+b.followup.moved.toFixed(1)+' mm，整段未通过。回执 '+esc(b.followup.receipt.slice(0,12))+'</p>':'')+gripProbes(b)+
      '<p>保留两次开发试次的起点与扰动，将抓取俯角改为 12°。两次都停在 s25，未加入训练集。</p>'+
      verifiedTable(['种子','碰撞峰值','停止原因','证据'],b.pitch.map(x=>'<tr><td>'+x.seed+'</td><td>'+x.peak.toFixed(1)+' N</td><td>'+esc(x.code)+' · '+(x.code==='LIFT_IK'?'抬升无解':'抓取无解')+'</td><td>'+esc(x.receipt.slice(0,12))+'</td></tr>'))+'</details>':'';
    return audit+pitch+'<details class="pane" data-origins><summary>连续操作与子任务起点 · '+done+' / '+rows.length+' 已核验</summary>'+
      '<p>从 s09p 连续执行，保留每段首次移动前的空手状态。核对每个起点的 26 个关节与 22 个刚体位姿，再从该状态单独运行子任务。</p>'+
      verifiedTable(['子任务','实际起点 → 首个操作工位','核验结果 · 仿真步','独立恢复与执行','扰动通过 / 回传 / 登记'],rows)+
      '<p>独立恢复使用原始初态，通过后才采集扰动示范。两者均不计入模型成功率。</p>'+
      (origin.entries.every(r=>r.aligned?.some(a=>a.role==='control'))?
        '<h3>相机与动作时刻</h3>'+verifiedTable(['子任务','原始初态观测','腕部取景','已对齐的扰动示范'],origin.entries.map(r=>{
          const ctrl=r.aligned.find(a=>a.role==='control');
          return '<tr><td>'+r.first+'</td><td>'+fmt(ctrl.frames)+'</td><td>'+esc(ctrl.arms.join(' → '))+'</td><td>'+r.aligned.filter(a=>a.role!=='control').length+'</td></tr>';
        }))+'<p>以上数字只统计与物理步对齐的相机位姿。双视角图像仍需逐帧检查。</p>':'')+
      origin.entries.map(r=>{
        const rows=r.records.filter(x=>x.seed!==null);
        const body=rows.map(x=>'<tr><td>'+x.seed+'</td><td>'+(x.split==='development'?'开发':'训练')+'</td><td>'+
          (x.state==='PASS'?'通过':x.state==='NO_RESULT'?'缺测':'未通过')+'</td><td>'+(x.windows?fmt(x.windows):'—')+
          '</td><td>'+esc((x.why||[]).join(' · ')||'—')+'</td></tr>');
        return body.length?'<details data-perturbed="'+esc(r.first)+'"><summary>'+names[r.first]+' · '+rows.length+' 条扰动记录</summary>'+
          verifiedTable(['种子','划分','原生检查','窗口','失败位置与原因'],body)+'</details>':'';
      }).join('')+
      '<small>起点核验 '+esc(origin.receipt.slice(0,12))+'</small></details>'+
      '<details class="pane" data-furnace><summary>A8 冷却取出 · 腕相机缺帧和复测</summary>'+mountChecks(f.mount)+'<h4>前 '+f.rows.length+' 条 · '+bad+' 个近空白时刻的几何检查</h4>'+
      '<p>异常都在 s79。按实测手腕姿态回算，'+hit+' 帧的镜头中心位于炉体或炉腔网格内。其余 '+(bad-hit)+' 帧的原因仍待核查。</p>'+
      verifiedTable(['种子','s79 帧数','异常帧','其中进入网格'],f.rows.map(x=>'<tr><td>'+x.seed+'</td><td>'+x.total+'</td><td>'+x.blank+'</td><td>'+x.overlap+'</td></tr>'))+
      (f.preview?'<h3>换机位后的视频复查</h3><p>开发种子 '+f.preview.seed+' 的同一段 '+f.preview.n+' 对画面中，腕相机近空白帧从 '+f.preview.prior+' 降至 0。编码后在两种输入尺寸上复核，尚未通过全片验收。</p>':'')+
      '<p>原始机位按 64 和 256 像素两种输入逐帧检查。主视角可用，腕部画面不完整，原始数据只用于开发诊断。</p><small>相机核验 '+esc(f.source.slice(0,12))+'</small></details>';
  }
  function evalCount(c){
    return stageStatus(c).scored;
  }
  function modelName(k){return k==='dp'?'DP':'Flow Matching'}
  function pairedScore(g){
    return g.scored?g.wins+' / '+g.scored+' · '+(100*g.wins/g.scored).toFixed(1)+'%':'未测';
  }
  function auditedTrials(study){
    if(!study?.evidence||!study.decisions)return '';
    const trials=Object.entries(study.models).flatMap(([key,summary])=>summary.rows.filter(r=>r.decisions).map(r=>({...r,key})));
    const intervals=Object.entries(study.models).filter(([,v])=>v.interval).map(([k,v])=>modelName(k)+' '+v.interval.map(a=>(a*100).toFixed(1)+'%').join(' – '));
    const failed=trials.filter(t=>t.state==='FAIL');
    const format=(x,u)=>x.toFixed(1)+' '+u;
    const plot=f=>{
      const nav=f.navigation;
      let chart='';
      if(nav){
        const cap=Math.ceil(Math.max(nav.radius,...failed.filter(t=>t.ordinal===f.ordinal&&t.navigation).flatMap(t=>t.navigation.trace.map(a=>a[1])))/50)*50;
        const x=t=>46+474*t/f.ticks, y=m=>140-125*m/cap;
        const path=nav.trace.map(([a,b])=>x(a).toFixed(2)+','+y(b).toFixed(2)).join(' ');
        const text=(a,b,t)=>'<text x="'+a+'" y="'+b+'" fill="currentColor" font-size="14">'+t+'</text>';
        chart='<div class="trial-plot"><svg viewBox="0 0 540 170" role="img" aria-label="底盘与目标工位的距离，横轴为仿真时间，绿色区域为位置容差">'+
          '<rect x="46" y="'+y(nav.radius)+'" width="474" height="'+(140-y(nav.radius))+'" fill="#17ae88" opacity=".18"/>'+
          [0,nav.radius,cap].map(v=>'<path stroke="currentColor" opacity=".24" d="M46 '+y(v)+'H520"/>'+text(5,y(v)+(v===0?9:v===nav.radius?0:4),v)).join('')+
          '<polyline stroke="var(--accent)" stroke-width="2.5" fill="none" points="'+path+'"/>'+text(46,162,'0 秒')+
          text(455,162,(f.ticks/120).toFixed(1)+' 秒')+'</svg><small>横轴为仿真时间，纵轴为距 I2_R 的水平距离（毫米）。绿色区域为允许范围。</small></div>';
      }
      return '<div data-trial-plot="'+f.key+'-'+f.ordinal+'"><h4>'+modelName(f.key)+' · '+esc(f.failure)+' 未通过</h4>'+
        (nav?'<p>距工位最近 '+format(nav.closest,'mm')+'，结束时偏差 '+format(nav.final,'mm')+'、'+format(nav.yaw,'°')+
          '。到站要求为 '+nav.radius+' mm 以内，朝向偏差不超过 '+nav.angle+'°。</p>':'')+
        (f.peak!=null?'<p>碰撞峰值 '+format(f.peak,'N')+'，上限 '+f.limit+' N。'+(f.reason==='POLICY_HORIZON'?'已用完决策步数。':'')+'</p>':'')+chart+
        '<p class="dim">'+f.decisions.toLocaleString('zh-CN')+' 次决策 · '+f.ticks.toLocaleString('zh-CN')+' 个物理步 · 回放最大偏差 '+Math.max(...f.errors).toPrecision(3)+' · 回执 '+esc(f.receipt.slice(0,12))+'</p></div>';
    };
    const order=[...new Set(failed.map(t=>t.ordinal))].sort((a,b)=>b-a);
    const panels=order.map((id,i)=>{
      const pair=failed.filter(f=>f.ordinal===id);
      return '<details data-audit-pair="'+id+'"'+(i?'':' open')+'><summary>第 '+id+' 组 · 初态 '+pair[0].seed+' · '+pair.length+' 条失败记录</summary>'+
        '<div class="trial-pair">'+pair.map(plot).join('')+'</div></details>';
    }).join('');
    return '<div data-trial-audit><p>当前有效试次的 95% 精确区间为 '+intervals.join('，')+'。区间仅描述当前样本，顺序判定另按登记规则执行。</p>'+panels+'</div>';
  }
  const motionTracks={};
  function poseMap(c,phase){
    const report=c.verification?.paths;
    if(!report||phase!=='split')return '';
    const rows=motionTracks[c.plant]=report.rows;
    const options=rows.map((r,i)=>'<option value="'+i+'">'+esc(r.entry)+' · '+esc(r.key.endsWith('-nominal')?'原始初态':r.key)+'</option>').join('');
    return '<details class="pane" data-position-map="'+esc(c.plant)+'"><summary>全室轨迹 · '+rows.length+' 条记录 · '+rows.reduce((n,x)=>n+x.times,0).toLocaleString('zh-CN')+' 个观测时刻</summary>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:12px">'+
      '<select data-track-key aria-label="选择采集轨迹" style="min-width:0;max-width:100%;font-size:14px;padding:8px">'+options+'</select>'+
      '<select data-plane aria-label="投影方向" style="font-size:14px;padding:8px"><option>俯视 XY</option><option>侧视 XZ</option><option>侧视 YZ</option></select></div>'+
      '<section data-track-drawing>'+poseDiagram(rows[0],0)+'</section>'+
      '<p class="dim">按 30 Hz 同步底盘、操作手和相机位姿。图中按比例抽样，保留首尾和所有换手边界。换手时断开腕相机曲线。此图用于核对运动范围，画面质量、裁剪物理等价和模型成绩另行验收。</p></details>';
  }
  function poseDiagram(r,axis){
    const a=new Int16Array(Uint8Array.from(atob(r.xyz),ch=>ch.charCodeAt(0)).buffer);
    if(a.length!==r.count*14)return '<p>坐标记录不完整</p>';
    const [x,y]=[[1,2],[1,3],[2,3]][axis];
    const hue=['#38506a','#307ad0','#bc661b','#008675'],labels=['底盘','头部相机','操作手','腕相机'];
    const pts=labels.map((_,j)=>Array.from({length:r.count},(z,i)=>[a[i*14+x+3*j]/1000,a[i*14+y+3*j]/1000,a[i*14+13]]));
    const series=pts.flat(), u=series.map(p=>p[0]),v=series.map(p=>p[1]);
    const lo=Math.min(...u),hi=Math.max(...u),bot=Math.min(...v),top=Math.max(...v);
    const scale=Math.min(514/Math.max(hi-lo,.05),225/Math.max(top-bot,.05));
    const X=p=>320+(p-(lo+hi)/2)*scale,Y=p=>139-(p-(bot+top)/2)*scale;
    const spacing=[.01,.02,.05,.1,.2,.5,1,2,5,10].find(d=>d*scale>=56)||20;
    let grid='';
    for(let u=Math.ceil(lo/spacing)*spacing;u<=hi+.000001;u+=spacing){
      grid+='<path d="M'+X(u)+' 12V265" stroke="#dce6eb"/><text text-anchor="middle" x="'+X(u)+'" y="285">'+Number(u.toFixed(2))+'</text>';
    }
    for(let v=Math.ceil(bot/spacing)*spacing;v<=top+.000001;v+=spacing){
      grid+='<path d="M48 '+Y(v)+'H596" stroke="#dce6eb"/><text text-anchor="end" x="43" y="'+(Y(v)+5)+'">'+Number(v.toFixed(2))+'</text>';
    }
    const paths=pts.map((p,j)=>{
      const d=p.map(([x,y,arm],i)=>(!i||j>=2&&arm!==p[i-1][2]?'M':'L')+X(x).toFixed(2)+' '+Y(y).toFixed(2)).join('');
      const markers=[p[0],p[p.length-1]].map(([x,y],i)=>'<circle cx="'+X(x)+'" cy="'+Y(y)+'" r="4" stroke="'+hue[j]+'" stroke-width="2" fill="'+(i?hue[j]:'white')+'"/>').join('');
      return '<path data-xyz="'+j+'" d="'+d+'" stroke="'+hue[j]+'" fill="none" stroke-width="2.4" stroke-linejoin="round"/>'+markers
    }).join('');
    const key=labels.map((n,i)=>'<span style="color:'+hue[i]+'">● '+n+'</span>').join('　');
    return '<div style="max-width:680px;margin:auto"><svg role="img" aria-label="按米绘制的轨迹" viewBox="0 0 614 296" style="width:100%;display:block;background:#fafcfd;font-size:16px;fill:#476482">'+grid+paths+'</svg>'+
      '<p style="text-align:center;font-size:13px">'+key+'</p></div>'+
      '<p>网格单位为米。空心为起点，实心为终点。物理步 '+r.lo+' 至 '+r.hi+'，显示 '+r.count+' / '+r.times+' 个时刻，共换手 '+r.flips.length+' 次。</p>'+
      '<p>'+(r.matched?'历史候选场景中查到该记录全部 31 个连杆和具名物体路径。':'这个入口尚无核实过的历史裁剪版本映射。')+'　原生轨迹 '+esc(r.trace.slice(0,12))+'</p>';
  }
  document.addEventListener('change',ev=>{
    const el=ev.target.closest('[data-track-key],[data-plane]');
    if(!el)return;
    const box=el.closest('[data-position-map]');
    const r=motionTracks[box.dataset.positionMap][box.querySelector('[data-track-key]').selectedIndex];
    box.querySelector('[data-track-drawing]').innerHTML=poseDiagram(r,box.querySelector('[data-plane]').selectedIndex);
  });

  function mountChecks(m){
    if(!m)return '';
    const total=m.rows.reduce((n,z)=>n+z.probe,0);
    return '<section data-mount-screen><p>6 条原始轨迹共 76 个腕部画面近空白时刻。其中 51 个在原分辨率就能看到，另 25 个出现在 64 像素的模型输入中。</p>'+
       '<h4>换机位后 · 片段与整段分开检查</h4><p>备选机位在 '+total.toLocaleString('zh-CN')+' 个片段时刻的两路视频和两种分辨率下都没有空帧。该结果仅覆盖下面的片段。</p>'+
       verifiedTable(['种子','原空帧时刻','复测片段','完整轨迹','新机位全片检查'],m.rows.map(r=>'<tr><td>'+r.seed+'</td><td>'+r.old+'</td><td>'+r.probe+'</td><td>'+r.frames+'</td><td>'+(r.result?r.result.no_blank?'无空帧':'仍有空帧':'待回传')+'</td></tr>'))+'</section>';
  }
  function matchedRecap(r){
    if(!r)return '';
    const stat=(kind,m)=>r.arms[kind].result.scores[m];
    const rows=['dp','flow'].flatMap(m=>['joint','single'].map(key=>{
      const z=stat(key,m);
      return '<tr><td>'+modelName(m)+'</td><td>'+(key==='joint'?'先联合再专训':'全程单任务')+'</td><td>'+z.raw.arm_mrad.toFixed(2)+
        '</td><td>'+z.relative.arm_mrad.toFixed(2)+'</td><td>'+z.absolute.arm_mrad.toFixed(2)+'</td><td>'+z.relative.finger_mm.toFixed(4)+'</td></tr>';
    }));
    return '<div data-recap-steps><h4>训练方式对照 · 各 4,000 步</h4>'+
     '<p>前 2,000 步用其他四个子任务联合训练，或只训练回盖。后 2,000 步同用一条回盖示范，样本顺序、学习率和评测噪声相同。</p>'+
     verifiedTable(['模型','训练顺序','手臂 · 限幅前','手臂 · 相对范围','手臂 · 原绝对范围','手指 · 相对范围'],rows)+
     '<p>手臂单位为 mrad，手指为 mm。相对范围取自相同的回盖训练示范。绝对范围及归一化保留各自第一阶段的设置。保持动作的手臂误差为 '+
     r.arms.joint.result.hold.arm_mrad.toFixed(2)+' mrad。</p><p class="dim">B.w.r 单条开发轨迹 · '+r.windows+
     ' 个重叠窗口 · 只比较离线误差。复算包 '+esc(r.package.slice(0,12))+'</p></div>';
  }
  function stageStatus(c){
    const v=c.verification;
    let paired=0,closed=0,scored=0,started=0;
    for(const id of Object.keys(c.gate.scores)){
      const z=currentTrials(c,id);
      if(!z)continue;
      scored+=z.dp.scored+z.flow.scored;
      if(z.dp.scored||z.flow.scored)started++;
      if(!z.dp.scored||!z.flow.scored)continue;
      paired++;
      if(completedRate(c,id))closed++;
    }
    return {paired,closed,scored,started,required:c.gate.required};
  }
  function liveTrialRow(c,id){
    return c.verification?.current_activity?.verified_status?.rows?.[id];
  }
  function rateLine(s){
    const rate=m=>s.methods[m].scored?s.methods[m].wins+'/'+s.methods[m].scored:s.methods[m].missing?'缺测':'未测';
    return 'DP '+rate('dp')+'，Flow '+rate('flow');
  }
  function interruptionRecords(c,id) {
    const now=c.verification.current_activity;
    const gap=id==='A2'&&now.retrieve_scores?.gap, oven=id==='A8'&&now.cold_scores?.camera_gap;
    if(!gap&&!oven)return '';
    const x=gap||oven;
    const description=gap?'相机首帧超时，图像、决策和控制目标均为 0。':'相机初始化超时，未记录模型决策，缺少 5 项输出。';
    const digest=gap?gap.proof:oven.record;
    const second=gap&&now.retrieve_scores.second_gap;
    const note='<div data-camera-interruption><p>原组第 '+x.ordinal+' 次 Flow 缺测。'+description+'核验 '+esc(digest.slice(0,12))+'</p>'+
      (second?'<p>原组第 '+second.ordinal+' 次 DP 缺测。相机已初始化，等待首帧超时，观测和控制目标均为 0。核验 '+esc(second.proof.slice(0,12))+'</p>':'')+
      '<p>缺测保留原始记录，不计入成功率。</p></div>';
    const panel=gap&&now.retrieve_replication;
    if(!panel)return note;
    const done=panel.rows.filter(x=>x.receipt), pending=panel.rows.filter(x=>x.start&&!x.receipt);
    const stage=q=>q.reason==='ROBOT_KIT_COLLISION'&&q.phase==='EP.base'?'前置中断 · 靠站碰撞':q.receipt?caseStatus(q.state):q.start?'执行中':'未启动';
    const script=panel.counts?'脚本通过 '+panel.counts.PASS+' / '+done.length+(panel.binding?' · 首个 DP 已复核':' · 首个 DP 已启动'):'已核验 '+done.length+' / '+panel.rows.length+'，执行中 '+pending.length;
    return note+'<details data-retrieve-rep><summary>复核组脚本 · '+script+'</summary>'+
      (panel.binding?'<p data-reader-proof>15 次通过，4 次失败，1 次前置中断。首个水瓶初态 '+panel.binding.seed+'，DP 在 '+panel.binding.audit.decisions+' 次决策内未抓稳，判定失败。Flow 已在同一初态启动。</p>'+
       '<p>原始结果把启动文件的摘要记为评分器摘要。用登记的评分器重算后，其余字段逐一吻合。原始结果保留，计为一次失败。</p><small>启动 '+esc(panel.first_dp.slice(0,12))+' · 评分器 '+esc(panel.binding.assessor.slice(0,12))+' · 对照 '+esc(panel.binding.proof.slice(0,12))+' · 复核 '+esc(panel.binding.review.slice(0,12))+'</small>':panel.first_dp?'<p>15 次通过，4 次失败，1 次前置中断。首个 DP 试次从水瓶初态 '+panel.rows[0].seed+' 启动，成绩待核。核验 '+esc(panel.first_dp.slice(0,12))+'。</p>':'')+
      '<p>20 个独立初态，按登记顺序执行。模型沿用原权重，脚本结果单列。复核组采用单独的成功率。登记 '+esc(panel.registration.slice(0,12))+' · 模型方案 '+esc(panel.plan.slice(0,12))+'</p>'+
      verifiedTable(['序号','初态编号','入口','脚本','记录'],panelCases(panel.rows,q=>
        [q.ordinal,q.seed,q.entry,stage(q),(q.receipt||q.start||'—').slice(0,12)]))+'</details>';
  }
  function openingFifth(d){
    if(!d)return '';
    const [ref,dp,flow]=d.rows;
    const clock=x=>x.toLocaleString('zh-CN');
    return '<details class="rule" data-open-fifth><summary>第五组 · 过氧化氢瓶未能开盖</summary>'+
      '<p>同一初态，DP 没有双指夹住瓶身。Flow 在检查窗口内双指均保持接触，但瓶身相对手掌滑移超过 10 mm 的时间有 '+clock(flow.exceeded)+' 个物理步，瓶盖螺纹未脱开。脚本仅作对照。</p>'+
      verifiedTable(['方法','瓶身双指达标步','瓶盖双指达标步','最大滑移 mm','螺纹','结果'],panelCases(d.rows,(r)=>[
        r.method==='script'?'脚本':modelName(r.method),...r.sensors.map(q=>clock(q.both_at_1)+' / '+clock(q.ticks)),
        r.peak==null?'无夹持窗口':r.peak.toFixed(3),r.engaged?'未脱开':'已脱开',r.code]))+
      '<p>双指达标指两指同时达到 1 N。表中计数覆盖整个动作，滑移按原生夹持窗口计算。</p>'+
      '<small>初态 '+d.seed+' · 力记录 '+esc(d.forces.slice(0,12))+' · 位移 '+esc(d.proof.slice(0,12))+'</small></details>';
  }
  function openerScene(p){
    const state={MATCH:'一致',PENDING:'待核',DIFFERENCE:'有差异',NO_RESULT:'缺测'};
    const n=p.rows.filter(r=>r.state==='MATCH').length;
    return '<details class="pane" data-opener-scene><summary>开盖场景核验 · 原片 6 / 6 · 物理一致 '+n+' / 6 · 裁剪画面待核</summary>'+
      '<p>六个入口共 4,184 对头部与腕部原片，逐帧匹配训练缓存。开盖用 Arm1，持瓶用 Arm0。物理对照单独核验同一初态在全场和子场景的运动、接触和评分。</p>'+
      verifiedTable(['开发轨迹','入口','原片帧对','物理对照','物理步','裁剪画面','原片凭证','物理凭证'],panelCases(p.rows,r=>
        [r.tag,r.entry,r.frames,state[r.state],r.ticks,'待核',r.proof.slice(0,12),r.review?.slice(0,12)]))+
      '<small>开发集登记 '+esc(p.proof.slice(0,12))+' · 不计独立试次</small></details>';
  }
  function scoreGroups(c,rates) {
    const source=c.verification?.current_activity?.verified_status?.rows;
    if(!source)return '';
    const groups=Object.values(source);
    const stat=key=>{
      const rows=groups.flatMap(x=>x[key]?.rows||[]);
      return {valid:rows.filter(r=>['PASS','FAIL'].includes(r.state)).length,
        missing:rows.filter(r=>r.state==='NO_RESULT').length,wins:rows.filter(r=>r.state==='PASS').length};
    };
    const p=stat('primary'),q=stat('replication');
    const line=(name,v)=>'<p><b>'+name+'</b>　'+v.valid+' 次有效，'+v.wins+' 次成功，'+v.missing+' 次缺测</p>';
    return '<details data-score-breakdown><summary>独立评测 · '+(p.valid+q.valid)+' 次有效 · '+(p.wins+q.wins)+' 次成功 · '+(p.missing+q.missing)+' 次缺测</summary>'+
      '<div class="score-list" data-score-groups>'+line('原组',p)+line('复核组',q)+
      '<p>原组已有有效评分 '+rates.started+' / '+rates.required+' 项</p>'+
      '<p>双模型均已评分 '+rates.paired+' / '+rates.required+' 项</p><p>最终成功率齐全 '+rates.closed+' / '+rates.required+' 项</p>'+
      '<small>总数只统计执行记录。缺测单列。每项任务按组、按模型分别计算成功率，脚本与开发回放不计入。</small></div></details>';
  }
  function beforeBatch(c,full) {
    const now=c.verification?.current_activity, q=now?.whole_check?.pre_batch;
    if(!q)return '';
    const final=stageStatus(c),fullFit=q.tasks.length-q.missing.length;
    const ready=q.models?'两套联合权重均已恢复':'待补 '+q.missing.length+' 项训练数据';
    const keys={A0:'试剂柜',A12_swap_beaker_b50_2:'换杯',A12_weigh_CA:'称柠檬酸'};
    const joint=q.models?'两种模型均已从已保存权重恢复。联合训练清单有 '+q.fit+' 条训练轨迹和 '+q.dev+' 条开发轨迹，补充开发集另列。':
        '当前子任务联合版覆盖 '+fullFit+' / '+q.tasks.length+' 项。'+q.missing.map(k=>keys[k]||esc(k)).join('、')+'仍缺联合训练样本。全部任务进入训练清单后，再核对两种模型的权重和开发结果。';
    const summary='整链准备 · '+ready+' · 还差 '+(final.required-final.closed)+' 项最终成绩';
    return '<details class="pane" data-chain-plan'+(full?' open':'')+'><summary>'+summary+'</summary>'+
      '<p>'+joint+'</p>'+
      '<p>相机配置已核对。已为首批分开预留 '+q.distinct+' 个初态，未启动整链采集。每条轨迹从头连续执行，独立评测的两个模型使用同一组初态。</p>'+
      verifiedTable(['阶段','首批计划','实测完成'],panelCases([
        ['连续采集',q.counts.fit+' 条训练 + '+q.counts.dev+' 条开发','0 条'],
        ['两阶段微调','子任务与整链样本从 70 / 30 调整到 30 / 70','0 步'],
        ['独立整链评测',q.counts.count+' 个初态 × 2 种模型','0 次']],r=>r))+
      '<small>程序与输入复核 '+esc(q.proof.slice(0,12))+' · 相机 '+esc(q.rig.slice(0,12))+'</small></details>';
  }
  function specialistReview(q){
    const s=q.specialist;
    if(!s)return '';
    const n=x=>x.toLocaleString('en-US');
    const rows=s.training.map(r=>[r.seed,n(r.draws),n(r.distinct)+' / '+n(r.windows)]);
    const m=s.weights;
    const metrics=s.dev?'<p>开发初态 '+s.dev+' · '+n(s.windows)+' 个窗口，已用保存权重逐项复算。</p>'+
      verifiedTable(['模型','手臂 mrad','手指 mm','转向 mrad','轮速 rad/s'],panelCases([['保持原位',s.reference],['DP',m.dp.metrics],['Flow',m.flow.metrics]],([name,x])=>
        [name,...['arm_mrad','finger_mm','steer_mrad','wheel_rad_s'].map(k=>x[k].toFixed(3))])):'<p>只有一条合格训练轨迹，暂无独立开发集。训练误差不计作评测结果。</p>';
    return '<div data-specialist-fit><p>DP 和 Flow 各完成 8,000 步。每批 32 个窗口，两者的 256,000 次采样顺序一致。</p>'+
      verifiedTable(['训练初态','抽样次数','已抽到 / 可用窗口'],panelCases(rows,r=>r))+metrics+
      '<small>DP '+esc(m.dp.checkpoint.slice(0,12))+' · Flow '+esc(m.flow.checkpoint.slice(0,12))+' · 复核 '+esc(s.proof.slice(0,12))+'</small></div>';
  }
  function streamReview(q,rows){
    if(!q)return '';
    const n=v=>v.toLocaleString('en-US');
    const audit=rows.map(r=>{
      const item=q.tasks[r.id];
      return [r.name,item?.trained?'已训练':'未训练',item?.dev||0,item?.fit||0,item?n(item.decisions/2):'—',item?n(item.decisions/2):'—',item?'一致':'缺输入'];
    });
    return '<details data-joint-stream><summary>连续推理核验 · '+n(q.decisions)+' 次动作输出</summary>'+
      '<p>使用 '+q.counts.dev+' 条开发轨迹'+(q.counts.fit?'，另取 '+q.counts.fit+' 条训练轨迹做输入对照':'')+'。从每条轨迹的开头、中间和结尾各取 4 次连续观测，隐藏任务编号。表内次数按模型分别统计。</p>'+
      verifiedTable(['子任务','联合版','开发轨迹','训练对照','DP 次数','Flow 次数','与逐次推理对比'],panelCases(audit,r=>r))+
      '<p>每次用全景、腕部画面和 59 维状态预测动作，逐项比对输出。没有时间戳的轨迹只检查相对步序。动作未回传仿真，闭环成绩见独立评测。</p>'+
      '<small>连续推理 '+esc(q.proof.slice(0,12))+' · 方案 '+esc(q.plan.slice(0,12))+'</small></details>';
  }
  function commandGap(h,label){
    if(!h)return '';
    const r=h.alignment,f=r.ranges[0],timing=r.first_arm_mrad['10'];
    return '<section data-drive-gap><h4>偏差从什么时候开始</h4><p>两条轨迹的手臂初始位置接近。第 '+timing+' 步，手臂七个关节的平均绝对位置差首次达到 10 mrad，距首次决策 '+((timing-r.start)/120).toFixed(2)+' 秒。首秒的夹爪读数如下。</p>'+
      verifiedTable(['轨迹','目标 mm','实测 mm','接触力 N','双指接触'],panelCases([['示范',f.reference],[label,f.policy]],([name,u])=>
         [name,u.mean_command_mm.toFixed(2),u.mean_position_mm.toFixed(2),u.mean_peak_N.toFixed(2),u.bilateral_samples+' / '+u.samples]))+
      '<small>目标和实测位置按两指取平均。接触力取每次采样中较大的一个指力，再取均值。前 '+f.decisions+' 次决策，60 Hz 接触记录。核验 '+esc(h.proof.slice(0,12))+'。</small></section>';
  }
  function driveInputs(h) {
    if(!h)return '';
    const n=h.rows.reduce((a,r)=>a+r.command_ticks,0);
    return '<details class="pane" data-drive-inputs><summary>放瓶电机指令 · 核对 '+h.rows.length+' / '+h.total+' 条轨迹</summary>'+
      '<p>训练集 26 条，开发集 7 条。核对同一初态的物理记录，再读取电机目标。已验证 '+n.toLocaleString('en-US')+' 个物理步。下表比较每组第 4 步的电机目标与实测位置。</p>'+
      verifiedTable(['轨迹','划分','操控臂','指令步','手臂 mrad','夹爪 mm','核验'],panelCases(h.rows,r=>[r.tag,r.split==='fit'?'训练':'开发',r.arm,r.command_ticks,
        r.difference.active_arm_mrad.toFixed(3),r.difference.grip_mm.toFixed(3),r.proof.slice(0,12)]))+
      '<p>待齐后，两种模型各训练 10,000 步。每次观测后预测接下来 4 个物理步的电机目标，以及第 8、16、24、32 步的辅助目标。仍用原来的 594 个开发窗口复核，闭环得分另计。</p>'+
      '<small>方案 '+esc(h.plan.slice(0,12))+' · 复核登记 '+esc(h.test.slice(0,12))+'</small></details>';
  }
  function waterCourse(w,h){
    const flow=w.method==='flow',label=flow?'Flow':'DP';
    if(flow)h={alignment:h.flow,proof:h.flow_proof};
    const end=Math.max(...w.curves.map(seq=>seq.at(-1)[0]));
    const top=Math.ceil(Math.max(...w.curves.flat().map(r=>r[1]))/200)*200;
    const x=t=>50+400*(t-w.begin)/(end-w.begin),y=m=>164-140*m/top;
    const a=w.contact,marker=x(a.sustained_until_end),d=w.rows[1].points.find(q=>q.tick===a.sustained_until_end);
    const polylines=w.curves.map((seq,i)=>'<polyline fill="none" stroke="'+(i?'#ce5937':'#087f88')+'" stroke-width="3" '+
      (i?'':'stroke-dasharray="7 3" ')+'points="'+seq.map(([t,v])=>x(t).toFixed(1)+','+y(v).toFixed(1)).join(' ')+'"/>').join('');
    const graph='<svg viewBox="0 0 485 205" width="100%" style="max-width:640px;display:block" role="img" aria-label="水瓶到目标的水平距离。虚线为示范，实线为模型，竖线为持续失去接触的时刻。">'+
      '<g fill="currentColor" font-size="15" font-family="inherit">'+
      [0,top/2,top].map(m=>'<line x1="50" x2="450" y1="'+y(m)+'" y2="'+y(m)+'" stroke="currentColor" opacity=".2"/><text x="44" y="'+(5+y(m))+'" text-anchor="end">'+m+'</text>').join('')+
      '<line x1="'+marker+'" y1="15" x2="'+marker+'" y2="164" stroke="currentColor" stroke-dasharray="3 3"/>'+
      [w.begin,a.sustained_until_end,end].map(t=>'<text x="'+x(t)+'" y="186" text-anchor="middle">'+t+'</text>').join('')+
      '</g>'+polylines+'</svg>';
    return '<details class="pane" data-water-course data-water-method="'+w.method+'"><summary>水瓶为什么没落座 · '+label+' 最近仍距目标 '+w.rows[1].nearest_mm.toFixed(1)+' mm</summary>'+
      '<p>训练初态 '+w.seed+' · 横轴为物理步，纵轴为瓶身原点到目标的水平距离（mm）。蓝绿虚线为示范，橙色实线为 '+label+'。每 12 步取一点，各自画到最后一帧。</p>'+graph+
      verifiedTable(['轨迹','最近距离 mm','最近时刻','结束距离 mm','落座'],panelCases(w.rows,r=>[r.role==='expert'?'示范':label,r.nearest_mm.toFixed(2),r.nearest_tick,r.final_mm.toFixed(2),r.gate.seated?'是':'否']))+
      '<p>第 '+a.first+' 步首次失去接触，短暂恢复 '+a.recontacts.length+' 次。从第 '+d.tick+' 步到结束再无接触。此时瓶底仍高于支撑面 '+((d.bottom_m-w.rows[1].gate.support)*1000).toFixed(1)+' mm，水平偏差 '+d.xy_mm.toFixed(1)+' mm。</p>'+
      commandGap(h,label)+'<small>开发回放 '+esc(w.proof.slice(0,12))+' · 不计独立成功率</small></details>';
  }
  function driveStudy(p){
    const d=p.motor,f=d.difference,q=p.position;
    const rows=['dp','flow'].flatMap(name=>['relative','position'].map(kind=>{
      const a=q.results[name].observations;
      return [name==='dp'?'DP':'Flow',kind==='relative'?'原版':'位置版',...['clean','plus','minus'].map(k=>a[k+'_'+kind].active_arm_mrad.toFixed(3)),a['clean_'+kind].active_grip_mm.toFixed(4)];
    }));
    return '<details class="pane" data-position-study><summary>动作标签对照 · 两种模型均保留原版</summary>'+
      '<p>7 条开发轨迹，共 594 个窗口。位置版用 7/8 的当前关节位置和 1/8 的训练集位置中位数作为预测基准。对关节输入施加 ±15 mrad 扰动后，位置版的手臂误差更小，但原始输入下两种模型的误差都增大了。表中手臂单位为 mrad，夹爪为 mm。</p>'+
      verifiedTable(['模型','版本','原始输入','+15','−15','原始夹爪'],panelCases(rows,r=>r))+
      '<p>水瓶 '+esc(d.tag)+' 的 '+d.packets+' 组动作覆盖 '+d.command_ticks.toLocaleString('en-US')+' 步电机指令。回放轨迹与原片对应的物理记录完全一致。每组末步的电机目标与实测位置相比，手臂平均相差 '+f.active_arm_mrad.toFixed(2)+' mrad，夹爪平均相差 '+f.grip_mm.toFixed(2)+' mm，最大相差 '+f.peak_finger_mm.toFixed(2)+' mm。</p>'+
      '<small>输入对照 '+esc(q.proof.slice(0,12))+' · 电机核验 '+esc(d.proof.slice(0,12))+' · 尚无新模型闭环成绩</small></details>';
  }
  function recordedChecks(c,id,step){
    const a=c.verification?.current_activity;
    if(c.plant!=='FC35'||!a)return '';
    if(id==='A3'&&step==='train'&&a.placement_bound?.motor)return driveStudy(a.placement_bound)+driveInputs(a.placement_bound.drive_rows);
    if(id==='A3'&&step==='eval'&&a.placement_bound?.water)return [a.placement_bound.water,a.placement_bound.water_flow].filter(Boolean).map(w=>waterCourse(w,a.placement_bound.drive_rows)).join('');
    const s=a.sampling_interruption;
    if(id!=='A4'||step!=='eval'||!s)return '';
    return '<details class="pane" data-sampling-break><summary>新采样组 · 第 '+s.ordinal+' 号脚本起点不合格</summary>'+
      '<p>抓持条件未通过，随后在机械臂净空检查中断。关节和接触记录各缺第 '+s.tick+' 步，连杆时钟完整。保留原序号和不合格判定，继续后续脚本。</p>'+
      '<small>'+esc(s.code)+' · '+esc(s.proof.slice(0,12))+' · 不计模型试次</small></details>';
  }
  function coldGaps(q){
    const types={observation_check:'观测校验',guard_start_timeout:'接触检查初始化超时',camera_start_timeout:'相机初始化超时'};
    return '<details class="pane" data-missing-review><summary>Flow 原组 · '+q.rows.length+' 次缺测原因与最后进度</summary>'+
      verifiedTable(['序号','中断环节','启动次数','最后记录的决策','试次凭证'],panelCases(q.rows,r=>[
        r.ordinal,types[r.failure],r.attempts,r.last_logged_decision?.toLocaleString('en-US'),r.record.slice(0,12)]))+
      '<p>启动重试合并计数。进度日志只能确认决策数的下限。第 5、7、11 组未保存被拒绝的输入，无法区分是图像还是状态异常。缺测全部排除在成功率分母之外。</p>'+
      '<p>新增记录功能已在开发回放中验证。DP 和 Flow 各复现 6 次决策，遇到模拟异常的第 7 组输入时均先留存证据并停止发出动作。</p>'+
      '<small>缺测复查 '+esc(q.proof.slice(0,12))+' · 离线测试 '+esc(q.test.slice(0,12))+'</small></details>';
  }
  function placementScene(c,id){
    if(c.plant==='FC35'&&id==='A1u'&&c.verification?.current_activity?.uncap_scene)return openerScene(c.verification.current_activity.uncap_scene);
    const p=c.verification?.current_activity?.placement_bound?.replays;
    if(c.plant!=='FC35'||id!=='A3'||!p)return '';
    const names={MATCH:'一致',DIFFERENCE:'有差异',PENDING:'待核对'};
    const result=p.rows.map(r=>[r.tag,r.entry,r.seed,names[r.state],r.ticks??'—',r.link??'—',r.contact??'—',r.source_pairs??'—',r.proof?.slice(0,12)||'—']);
    return '<details class="pane" data-placement-scene><summary>放瓶场景对照 · '+p.rows.filter(v=>v.state==='MATCH').length+' / 7 组一致</summary>'+
      '<p>五个放瓶入口各自从全场和裁剪场景运行同一段脚本。核对关节、物体和连杆姿态、接触力与脚本评分。原片帧对是原始两路视频与训练缓存逐帧核对的数量。裁剪画面的相似度另行检查。</p>'+
      verifiedTable(['开发轨迹','入口','种子','对照','物理步','连杆帧','接触帧','原片帧对','核对凭证'],panelCases(result,r=>r))+
      '<small>登记 '+esc(p.proof.slice(0,12))+'</small></details>';
  }
  function placementHandoff(h){
    if(!h)return '';
    const state={PENDING:'待启动',STARTED:'已启动',MATCHED:'交接一致',PASS:'通过',FAIL:'失败',START_MISMATCH:'起点不符',NO_RESULT:'缺测'};
    const rows=h.rows.filter(r=>r.model==='dp').map(r=>{
      const flow=h.rows.find(v=>v.ordinal===r.ordinal&&v.model==='flow');
      return [r.ordinal,r.key,r.arm,r.seed,r.begin,r.at,r.at-r.begin,state[r.state],state[flow.state]];
    });
    const n=h.rows.filter(t=>['PASS','FAIL'].includes(t.state)).length;
    return '<details class="pane" data-place-entry><summary>放瓶交接复核 · 已计分 '+n+' / 16</summary>'+
      '<p>旧组首个 DP 试次在维生素 C 瓶交接时，59 个状态量与原轨迹逐项一致。等到首帧时已过 3 个物理步，示范已运动，最大差值为 '+h.old.maximum.toFixed(6)+'。保留起点不符的原判，模型没有出手。</p>'+
      '<p>新组使用另外 8 个训练初态。先核对交接时刻，再用首帧实测状态决策。每种模型须有 8 个有效结果且至少 6 次成功。表中均为开发检查，独立评测另计。</p>'+
      verifiedTable(['序号','入口','操作臂','训练种子','交接步','首帧步','等待步','DP','Flow'],panelCases(rows,r=>r))+
      h.rows.filter(r=>r.verification).map(r=>{
        const v=r.verification;
        return '<p>第 '+r.ordinal+' 组 '+(r.model==='dp'?'DP':'Flow')+' · '+esc(r.key)+' · '+(r.code==='NOT_SEATED'?'瓶底未落座':esc(r.code))+
          '。'+v.decisions+' 次决策，'+v.views+' 张画面，'+v.commands+' 个控制步。动作复算最大差值 '+v.replay_error+'。<br><small>凭证 '+esc(r.receipt.slice(0,12))+'</small></p>';
      }).join('')+
      '<small>原判复核 '+esc(h.proof.slice(0,12))+' · 新组登记 '+esc(h.plan.slice(0,12))+'</small></details>';
  }
  function placementFit(c,id,step){
    const p=c.verification?.current_activity?.placement_bound;
    if(!p||c.plant!=='FC35'||id!=='A3'||!['train','eval'].includes(step))return '';
    const result=['dp','flow'].map(m=>{
      const q=p.methods[m],r=q.aggregate;
      return [m==='dp'?'DP':'Flow Matching',q.steps.toLocaleString('zh-CN'),r.windows,r.active_arm_mrad.toFixed(3),
        r.active_grip_mm.toFixed(3),r.hits+' / '+r.opening,r.false_openings,q.checkpoint.slice(0,12)];
    });
    return (step==='eval'?placementHandoff(p.handoff):'')+'<details class="pane" data-place-bound'+(step==='train'?' open':'')+'><summary>放瓶专项 · 两种模型各训练 10,000 步</summary>'+
      '<p>训练集 '+p.train+' 条轨迹，包含 '+p.windows.toLocaleString('zh-CN')+' 个可用窗口。每批均衡抽取五个入口，16 个样本取自松手前后，48 个从完整动作中均匀抽取。两种模型的抽样顺序相同。</p>'+
      '<p>开发集 '+p.dev+' 条轨迹。表中比较操作臂和夹爪的预测误差，松手命中按第 8 步的夹爪开度计算。两种模型都只看当前和上一时刻的画面与状态。</p>'+
      verifiedTable(['模型','训练步','开发窗口','手臂 mrad','夹爪 mm','松手命中','误报','权重'],panelCases(result,row=>row))+
      '<p>20 个独立脚本中 5 个通过，7 个起点越界，5 个未到达起点，1 个放瓶失败，2 个缺测。均未参与训练。第 20 个在取淀粉瓶时碰动其他物体。放瓶成功率待独立闭环核验。</p>'+
      '<small>双模型预测复算 '+esc(p.proof.slice(0,12))+' · 训练登记 '+esc(p.design.slice(0,12))+'</small></details>';
  }
  function clockDecision(t){
    if(!t)return '';
    return '<div class="rule" data-clock-decision><h4>首个复核起点 · DP 缺测</h4>'+
      '<p>水瓶在第 '+t.start+' 步交接，第 '+t.first+' 步才收到第一帧。7 项起点检查均通过，但首帧晚了 1 个物理步，主评测保留为缺测。Flow 已在相同初态启动。</p>'+
      '<p>预先登记的时序复核允许对齐到下一帧。复核确认 '+t.decisions+' 次决策、'+t.views+' 张图像、'+t.targets+' 个控制步，'+esc(t.step)+' 倒液失败。目标 '+t.target_ml+' mL，实际倒入 '+t.actual_ml+' mL。该结果单列，主评测分母不变。</p>'+
      '<small>主记录 '+esc(t.result.slice(0,12))+' · 复核方案 '+esc(t.rule.slice(0,12))+' · 时序复核 '+esc(t.proof.slice(0,12))+'</small></div>';
  }
  function pourSupport(c,id){
    const s=c.verification?.current_activity?.pour_support;
    if(!s||c.plant!=='FC35'||id!=='A4')return '';
    return '<details class="pane" data-pour-support><summary>复核组 · 60 个脚本已收齐，23 个起点合格</summary>'+
       '<p>全部脚本中 10 次通过，12 次失败，36 次起点越界，2 次缺测。按登记顺序取前 20 个合格起点，其中 7 次通过、12 次失败、1 次缺测。第 2 号起点通过了 7 项入场检查，脚本随后中断，仍排在第一位。</p>'+
       '<p>20 个交接时刻中，3 个正好落在采样点，另 17 个需要等 1 至 3 个物理步。表中按脚本时刻推算，实测时刻以模型记录为准。原判与时序复核分列，均不与 72 个新初态合并。</p>'+
       clockDecision(s.recheck)+verifiedTable(['配对序号','脚本序号','入口','脚本结果','交接步','预计首帧','间隔步'],panelCases(s.rows,r=>
        [r.ordinal,r.source_ordinal,r.entry,caseStatus(r.state),r.script_start,r.expected_first,r.offset]))+
       '<small>起点核验 '+esc(s.proof.slice(0,12))+' · 首次 DP 启动 '+esc(s.issued.slice(0,12))+'</small></details>';
  }
  function bottleScenes(c,id){
    const rows=c.verification?.current_activity?.mask_comparison;
    if(c.plant!=='FC35'||id!=='A2'||!rows)return '';
    const matched=rows.filter(r=>r.equal&&r.score).length;
    const bottle={R1:'维生素 C',R2:'碘液',R3:'过氧化氢',R4:'淀粉',R5:'水'};
    const same=v=>v==null?'—':v?'一致':'有差异';
    return '<details data-pick-scenes class="pane"><summary>取瓶场景 · '+matched+' / '+rows.length+' 个入口的轨迹和评分一致</summary>'+
      '<p>按相同初态运行原生脚本。裁剪时保留全场景刚体、关节、碰撞体和材质绑定，按物理步比较关节、物体位姿、连杆位姿、接触力及间距。每个入口仅比较一条轨迹，尚未验证双视角画面。</p>'+
      verifiedTable(['入口','轨迹','复现','关节记录','轨迹对照','评分对照','凭证'],panelCases(rows,r=>[r.name+' '+bottle[r.name],r.id+' · '+(r.split==='dev'?'开发':'训练'),
        r.status==='WAIT'?'未启动':r.status==='RUN'?'核验中':caseStatus(r.status),r.ticks?.toLocaleString('zh-CN')||'—',same(r.equal),same(r.score),(r.review||r.registration).slice(0,12)]))+
      (c.verification?.current_activity?.mask_physics?'<p>任务段共 7,862 个物理时刻，覆盖 10 个抓取与搬运动作。全轨迹含前置步骤，共 385,819 个关节记录。五条原始轨迹文件均与对应复现文件逐字节一致。</p><small>复算 '+esc(c.verification.current_activity.mask_physics.proof.slice(0,12))+'</small>':'')+
      '<p>相同初态复现不计入独立模型试次。</p></details>';
  }
  function samplingReview(c,id){
    const live=c.verification?.current_activity;
    if(c.plant!=='FC35'||!live)return '';
    if(id==='A3'&&live.placement_axis){
      const s=live.placement_axis;
      const format=n=>Number.isFinite(n)?n.toFixed(3):'—';
      return '<details class="pane" data-placement-angles><summary>放瓶初态 · '+s.measured+' 次有姿态记录，'+s.out_yaw+' 次偏航越界</summary>'+
        '<p>在放瓶动作开始时，瓶子相对手爪的轴向偏移须在 ±5 毫米内，偏航须在 ±5° 内。已核验的 '+s.records.length+' 次脚本中，'+
        s.out_axis+' 次轴向越界，'+s.outside_and_terminal+' 次虽终态合格，仍因初态越界未通过。未到起点或缺测的姿态留空。</p>'+
        verifiedTable(['组次','初态编号','上游偏航 °','实测偏航 °','轴向 mm','脚本结果'],panelCases(s.records,r=>
        [r.ordinal,r.seed,format(r.upstream),format(r.yaw_deg),format(r.axis_mm),caseStatus(r.state)]))+
        '<small>姿态复算 '+esc(s.proof.slice(0,12))+' · 仅作脚本诊断</small></details>';
    }
    const panel=live.pour_sampling;
    if(id!=='A4'||!panel)return '';
    const completed=panel.rows.filter(r=>r.proof).length,active=panel.rows.filter(r=>r.start&&!r.proof).length;
    const good=panel.rows.filter(r=>r.eligible).length,z=panel.sixth;
    return '<details class="pane" data-pour-sampling><summary>新组 · 采样时序核验　脚本 '+completed+' / '+panel.rows.length+'，执行中 '+active+'</summary>'+
      '<p>这组固定使用 72 个新初态，每个入口 12 个。已核对 '+good+' 个合格起点。全部脚本核验后按顺序取前 20 个合格起点，保留脚本失败。模型尚未启动。</p>'+
      '<p>原组第 6 次 DP 在物理步 '+z.entry+' 开始，于 '+z.first+' 首次采样，原判缺测。目标 120 mm，脚本抬升 '+z.script.toFixed(1)+' mm。同一时刻 DP 抬升 '+z.at.toFixed(1)+' mm，结束时为 '+z.dp.toFixed(1)+' mm。复算不改变原判。</p>'+
      '<p>新组取交接后的第一个 30 Hz 采样点，最多等 3 个物理步。之后每 4 个物理步决策一次，逐步检查全部控制。保持同一权重和成功条件，各组独立统计。</p>'+
      '<details><summary>查看 72 个初态和脚本记录</summary>'+
      verifiedTable(['组次','入口','初态编号','进度','起点','记录'],panelCases(panel.rows,r=>
        [r.ordinal,r.entry,r.seed,r.proof?caseStatus(r.state):r.start?'执行中':'未启动',r.eligible==null?'—':r.eligible?'合格':'排除',(r.proof||r.start||'—').slice(0,12)]))+
      '</details><small>初态 '+esc(panel.plan.slice(0,12))+' · 评测 '+esc(panel.evaluator.slice(0,12))+' · 抬升核验 '+esc(z.proof.slice(0,12))+'</small></details>';
  }
  function checkedCohorts(c,id){
    const row=liveTrialRow(c,id);
    if(!row?.primary&&!row?.replication)return '';
    const groups=[['primary','原组'],['replication','复核组']].filter(([k])=>row[k]);
    const unit=(group,title)=>{
      const b=row[group],items=b.rows.slice().sort((x,y)=>x.ordinal-y.ordinal||x.method.localeCompare(y.method));
      const summary=['dp','flow'].map(k=>{
        const m=b.methods[k],rate=m.scored?(m.wins/m.scored*100).toFixed(1)+'%':'—';
        return '<tr><td>'+modelName(k)+'</td><td>'+m.claimed+'</td><td>'+m.scored+'</td><td>'+m.missing+
          '</td><td>'+m.wins+'</td><td>'+rate+'</td></tr>';
      });
      const label={PASS:'通过',FAIL:'失败',NO_RESULT:'缺测'};
      return '<div data-trial-set="'+group+'"><h4>'+title+' · '+(b.final?'最终成绩已核验':'阶段记录')+'</h4>'+
         verifiedTable(['模型','已核对','有效','缺测','成功','成功率'],summary)+
         '<details><summary>逐次结果与凭证 · '+items.length+' 次</summary>'+
         verifiedTable(['组次','模型','初态编号','结果','记录'],panelCases(items,r=>
            [r.ordinal,modelName(r.method),r.seed,label[r.state],r.record.slice(0,12)]))+
         '<small>登记 '+esc(b.registration.slice(0,12))+' · 报告 '+esc(b.report.slice(0,12))+' · 复算 '+esc(b.proof.slice(0,12))+'</small></details></div>';
    };
    return '<details class="pane" data-trial-ledger><summary>核对独立评测 · '+(row.complete?'最终成绩已核验':'尚无最终成绩')+'</summary>'+
      '<p>成功率按成功次数除以有效次数计算。缺测不计入分母。'+(row.required==='replication'?(c.plant==='FC35'&&id==='A4'?'原组、复核组与新采样组分开列示。新组需独立通过时序和成绩核验。':'原组和复核组分开计分，整链准入看复核组。'):'')+'</p>'+
      interruptionRecords(c,id)+groups.map(x=>unit(...x)).join('')+'</details>';
  }
  function completedRate(c,id){
    const row=liveTrialRow(c,id);
    if(row)return row.complete;
    const v=c.verification, live=v.current_activity;
    if(c.plant==='FC35')return id==='A2'&&live?.retrieve_scores?.done===true||id==='A1u'&&live?.opening_scores?.done===true;
    return id==='A4'&&v.latest_receipts?.pairs?.final_rates===true||id==='A8'&&live?.cold_scores?.done===true;
  }
  function currentTrials(c,id){
    const row=liveTrialRow(c,id);
    const active=row?.complete?row[row.required]:row?.primary;
    if(active)return Object.fromEntries(['dp','flow'].map(m=>[m,{...active.methods[m],started:active.methods[m].claimed}]));
    if(c.plant==='FC35'&&id==='A4'){
      const q=c.verification?.current_activity?.pour_missing?.fourth;
      if(q)return Object.fromEntries(['dp','flow'].map(m=>[m,{...q.scores[m],started:q.scores[m].claimed}]));
    }
    if(c.plant==='FC35'&&id==='A1u')return c.verification?.current_activity?.opening_scores?.models;
    if(c.plant==='FC35'&&id==='A2')return c.verification?.current_activity?.retrieve_scores?.models;
    if(c.plant!=='C69')return null;
    if(id==='A4')return c.verification?.paired_a4?.models;
    const cold=c.verification?.current_activity?.cold_scores;
    if(id!=='A8'||!cold)return null;
    return Object.fromEntries(['dp','flow'].map(m=>{
      const rows=cold.rows[m],r=trialFacts(rows);
      return [m,{scored:r.valid,wins:r.wins,missing:r.lost,started:rows.length}];
    }));
  }
  function clearanceEvidence(g) {
    if(!g)return '';
    const rows=g.rows.map(r=>[r.tag,r.preparation?'已收拢':'未收拢',r.minimum.toFixed(2),r.first==null?'无':r.first.toFixed(3),
      r.slip==null?'无':r.slip.toFixed(3),r.lost==null?'无':r.lost.toFixed(3),r.drift.toFixed(2),r.trace.slice(0,10)]);
    return '<div data-cup-clearance><h4>运输途中，杯子何时开始滑动？</h4>'+
      '<p>三次掉杯前，烧杯与 500 mL 量筒的网格先相交。83 至 125 毫秒后，杯子在夹爪内滑动超过 10 mm。通过的 Ft7014 最小间距为 422.73 mm。</p>'+
      '<details><summary>核对四次运输的间距和夹持时间</summary><p>从 S3 开始计时。三次失败的收臂姿态均因另一条机械臂的碰撞风险被拒绝，底盘仍开始行驶。相交按实测位姿和原场景网格逐步计算。没有两件器材之间的接触力记录，尚不能确定掉杯原因。</p>'+
      table(['轨迹','出发姿态','间距 mm','首交 s','滑移超限 s','持续失握 s','最大滑移 mm','轨迹凭证'],rows)+
      '<small>位姿和受力 '+esc(g.inputs.slice(0,12))+' · 几何复核 '+esc(g.proof.slice(0,12))+' · Ft7012 '+esc(g.extra.slice(0,12))+'</small></details></div>';
  }
  function fixedBaseReview(s){
    const g=s.base_pose;
    if(!g)return '';
    const summary=panelCases(g.rows,r=>[r.ordinal,r.method==='script'?'脚本':modelName(r.method),r.closest_mm.toFixed(2),
       r.fixed_min_mm.toFixed(2),r.translation_mm.toFixed(2),r.rotation_deg.toFixed(2),r.bilateral_ticks+' / 30']);
    return '<details data-base-probe><summary>把底盘对齐后，手离把手还有多远？</summary>'+
       '<p>第 1 组实测最近距离为 DP 342 mm、Flow 295 mm。把每帧的底盘对齐到脚本最接近把手的姿态后，两者最近仍有 334 mm 和 285 mm。脚本约为 45 mm。</p>'+
       '<p>距离从两指连杆中点算到把手目标。底盘位移和转角取各自实测最近的时刻。对齐只用于几何分析，双指受力步数和评测结果均保留实测值。</p>'+
       verifiedTable(['组次','方法','实测 mm','对齐后 mm','底盘位移 mm','转角 °','连续达标步数'],summary)+
       '<small>复核 '+esc(g.proof.slice(0,12))+'</small></details>';
  }
  function replicationProgress(s){
    const cold=s.task==='A8', rows=s.rows, closed=rows.filter(r=>r.receipt);
    const wins=closed.filter(r=>r.state==='PASS').length, active=rows.filter(r=>r.state==='OPEN').length;
    const eligible=closed.filter(r=>r.eligible===true).length, lost=closed.filter(r=>r.state==='NO_RESULT').length;
    const label={WAIT:'待启动',OPEN:'进行中',PASS:'通过',FAIL:'失败',NO_RESULT:'缺测',START_STATE_OUT_OF_BOUNDS:'起点超限',PREFIX_FAIL:'未到起点'};
    const report=panelCases(rows,r=>[r.ordinal,r.entry,r.seed,label[r.state]||r.state,cold?r.wheel_ticks:r.eligible==null?'—':r.eligible?'合格':'排除',
       r.note||'—',(r.receipt||r.claim)?.slice(0,10)]);
    const r=s.first, test=r&&r.rows[1];
    const next=s.second?'<div data-rep-second><h4>复核组第 2 个起点 · 脚本、DP 与 Flow 均失败</h4>'+
       '<p>脚本连续抓稳 30 步，但 s72.move 缺少底盘移动证据。DP 在 s72 未抓住把手，已核对 '+s.second.decisions.toLocaleString('en-US')+' 次决策。'+(s.second_flow?'Flow 在 s72 抓持失败，已执行 7,500 次决策。'+(s.second_flow.verified?'独立重放已核验。':'等待独立重放核验。'):'Flow 尚无结果。')+'</p>'+fixedBaseReview(s)+
       verifiedTable(['方法','最近距离 mm','双指连续达标','碰撞峰值 N','未通过环节','凭证'],panelCases(s.second.rows,z=>[z.method==='script'?'脚本':'DP',z.closest.toFixed(2),z.best+' / 30 步',z.impact.toFixed(1),z.method==='script'?'移动证据':'抓持',z.record.slice(0,10)]))+
       '<small>同一初态 '+s.second.rows[0].seed+' · 复核 '+esc(s.second.proof.slice(0,12))+'</small></div>':'';
    const reviewed=s.pair?'<div data-rep-first><h4>复核组首个起点 · DP 0 / 1 · Flow 0 / 1</h4>'+
       '<p>同一起点下脚本通过。DP 和 Flow 均移至炉前，在 s72 抓门环时失败。两者各复核 7,500 次决策、15,000 张图像与 30,000 次控制。</p>'+
       verifiedTable(['方法','最近距离 mm','双指连续达标','碰撞峰值 N','结果','凭证'],panelCases(s.pair.rows,z=>[z.method==='script'?'脚本':z.method==='dp'?'DP':'Flow',z.closest.toFixed(2),z.best+' / 30 步',z.impact.toFixed(1),label[z.outcome],z.record.slice(0,12)]))+
       '<small>复核 '+esc(s.pair.proof.slice(0,12))+' · 原组成绩单独保留</small></div>':r?'<div data-rep-first><h4>复核组首个起点 · DP 0 / 1 · Flow 未评分</h4>'+
       '<p>脚本通过。DP 移动到位，随后抓门环失败。双指连续达标 '+test.best+' / 30 步，手指中点最近距目标 '+test.closest.toFixed(2)+' mm，碰撞峰值 '+test.impact.toFixed(1)+' N。</p>'+
       '<p>7,500 次决策、15,000 张图像和 30,000 次控制已复核。两组试次分开计分。</p><small>记录 '+esc(test.record.slice(0,12))+' · 复核 '+esc(r.review.slice(0,12))+'</small></div>':'';
    return '<section class="pane" data-replication><h4>独立复核 · 脚本已核验 '+closed.length+' / '+rows.length+'</h4>'+
      '<p>通过 '+wins+' 次，缺测 '+lost+' 次，运行中 '+active+' 次。'+(cold?'共 20 个新初态。其中已复核的模型成绩为 '+rateLine(s)+'。':'起点合格 '+eligible+' 个。按序取前 20 个合格起点，脚本失败也保留。')+'</p>'+
      '<p>原组缺测原因与逐次记录见上方独立评测明细。复核沿用同一组权重，单独计分。'+(r?'':s.clock?'复核组首个 DP 试次缺测，Flow 已启动，时序复核另列。':'复核组 DP 和 Flow 均未评分。')+'</p>'+reviewed+next+
      '<details><summary>核对 '+rows.length+' 个新初态与失败原因</summary>'+
      verifiedTable(['序号','入口','初态','脚本',cold?'车轮有效步数':'起点','检查结果','结果或启动凭证'],report)+
      '<p>两个模型按各自的第 8、18、20 次检查停止条件。缺测单列，脚本通过数不计入模型成功率。</p>'+
      '<small>原组记录 '+esc(s.original.slice(0,12))+' · 复核登记 '+esc(s.protocol.slice(0,12))+' · 模型方案 '+esc(s.precommit.slice(0,12))+'</small></details>'+
      '<small>核对时间 '+esc(s.observed)+'</small></section>';
  }
  function transportProgress(id,step,v) {
    const q=v?.transport_training?.[id];
    if(!q||step==='split')return '';
    const group=(role)=>q.rows.filter(r=>r.role===role);
    const label={WAIT:'未开始',RUNNING:'采集中',PASS:'原生通过',FAIL:'未通过',NO_RESULT:'缺测',PREFIX_FAIL:'前置中断',START_STATE_OUT_OF_BOUNDS:'初态越界'};
    const overview=(a)=>'已启动 '+a.filter(r=>r.capture).length+' / '+a.length+'，原生通过 '+a.filter(r=>r.state==='PASS').length+'，双视角通过 '+a.filter(r=>r.paired).length;
    const header=step==='collect'?'新一批烧杯轨迹':step==='train'?'DP 与 Flow 的训练安排':'模型等待独立评测';
    const intro=step==='collect'?'<p>训练组 · '+overview(group('training'))+'</p><p>开发组 · '+overview(group('development'))+'</p>':
      step==='train'?'<p>各计划训练 4,200 步。每批 32 个窗口，24 个按时间均匀抽取，8 个覆盖动作切换。两种模型使用相同的轨迹、窗口顺序和噪声。</p><p>输入连续两帧的头部、腕部图像和机器人状态，预测未来 8 步。等 20 次脚本和全部候选轨迹核验完再训练。</p>':
      '<p>当前记录是脚本参考。模型将分别报告通过数、有效试次和缺测数。</p>'+
      (q.impact?'<p>脚本第 14 次抓杯后发生机械臂碰撞。烧杯 B 最大倾角 '+q.impact.tilt.toFixed(2)+'°，超过 5° 上限。末帧已回到 '+q.impact.end.toFixed(2)+'°。凭证 '+esc(q.impact.receipt.slice(0,12))+'</p>':'');
    const video=r=>r.paired?'通过':({PASS:'待验',WAIT:'未开始',RUNNING:'采集中'}[r.state]||'已排除');
    const selected=q.checked_video;
    const accepted=step==='collect'&&selected?'<div data-transport-pair><strong>'+esc(selected.tag)+' · '+(selected.role==='training'?'训练组':'开发组')+'双视角通过</strong>'+
      '<p>'+selected.pairs.toLocaleString('en-US')+' 对画面，'+selected.held.toLocaleString('en-US')+' 对处于夹持状态。256 像素原图和 64 像素模型输入均无空白帧。</p>'+
      '<small>物理时刻 '+selected.first+' 至 '+selected.last+' · 每秒 30 对 · 凭证 '+esc(selected.proof.slice(0,12))+'</small></div>':'';
    const f=q.excluded,e=q.evaluation;
    const reason=step==='collect'&&f?'<p data-transport-failure><strong>'+esc(q.rows[0].tag)+' 已排除</strong> · '+(id==='A6'?
      '双指连续夹持 '+f.grip+' 步，提起 '+f.lift+' mm。'+esc(f.row)+' 机械臂连杆 5 碰撞峰值 '+f.peak+' N，限值 '+f.limit+' N。':
      '底盘到站，位置误差 '+f.error.toFixed(1)+' mm。运输中双指有效夹持占 '+(100*f.held).toFixed(2)+'%，烧杯相对手部移动 '+f.drift+' mm，途中掉落。')+'</p>':'';
    const moved=q.second_impact;
    const collision=step==='collect'&&moved?'<p><strong>'+esc(moved.tag)+' 已排除</strong> · 抓起 A 杯后，手部碰到 B 杯，峰值 '+moved.hand+' N。B 杯移动 '+moved.moved+' mm，限值 '+moved.limit+' mm。</p>':'';
    const registered=step==='eval'&&e?'<p>DP 与 Flow Matching 各登记 '+e.count+' 个相同初态。每次覆盖 '+e.actions.length+' 个操作步骤。登记凭证 '+esc(e.protocol.slice(0,12))+'。</p>':'';
    const rows=q.rows.map(r=>'<tr><td>'+esc(r.tag)+'</td><td>'+(r.role==='training'?'训练':'开发')+'</td><td>'+esc(label[r.state]||r.state)+'</td><td>'+video(r)+'</td><td>'+esc(r.capture?.slice(0,10)||'—')+'</td></tr>');
    const close=step==='collect'&&q.closed_native?'<p data-cup-closed>原生采集 16 条，3 条通过，11 条失败，2 条缺测。最后回传的 Ft7007 已进入仿真，运行超时后未得到可判轨迹。核验 '+esc(q.closed_native.proof.slice(0,12))+' · 缺测凭证 '+esc(q.closed_native.timeout.slice(0,12))+'</p>':'';
    return '<section class="pane" data-transport-batch="'+step+'"><h4>'+header+'</h4>'+intro+close+accepted+(step==='collect'?clearanceEvidence(q.geometry):'')+(step==='collect'?cupContacts(q):'')+reason+collision+(step==='collect'&&q.rows.some(r=>r.contact===402)&&q.rows.some(r=>r.contact===138.9)?'<p>Ft6007 和 Ft6008 在 A6.1 和 A6.2 触发第 5 连杆碰撞，峰值分别为 402 N 和 138.9 N，均超过 10 N 上限，已排除。</p>':'')+registered+
       (step==='collect'?'<details data-cup-batch><summary>查看 16 条候选记录</summary>'+verifiedTable(['轨迹','用途','采集','双视角','启动凭证'],rows)+
       '<p>沿用 FC35 工位。头部相机朝右 50°、下倾 45°，腕部安装不变。此前侧向机位样本继续排除。</p></details>':'')+
       '<small>采集登记 '+q.registration.slice(0,12)+'　训练方案 '+q.recipe.slice(0,12)+'</small></section>';
  }
  function matchingCases(d,grip){
    if(!d)return '';
    const rows=d.rows.map(q=>{
      const fields=grip?[q.ordinal,q.method==='script'?'脚本':modelName(q.method),q.closest.toFixed(2)+' mm',q.tick,q.best+' / 30',q.impact.toFixed(1)+' N',q.record.slice(0,10)]:
        [q.ordinal,q.bottle==='R4_starch'?'淀粉瓶':'水瓶',q.position_mm.toFixed(1)+' mm',q.dist_mm.toFixed(2)+' mm',q.peak_N.toFixed(2)+' N',q.neighbor.toFixed(2)+'°',q.state==='PASS'?'通过':q.over?'碰门':!q.withdrawal?'撤手失败':'邻瓶倾斜'];
      return '<tr>'+fields.map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>';
    });
    const title=grip?'抓门前的距离和抓持检查':'放瓶后，机械手退开了吗？';
    const head=grip?['起点','方法','最近距离','物理步','连续达标','碰撞峰值','凭证']:['序号','瓶子','放置误差','松手后位移','碰门峰值','邻瓶倾角','脚本结果'];
    const results=(m,code)=>d.rows.filter(p=>p.method===m&&p.code===code).length;
    const desc=grip?'脚本有 '+results('script','OK')+' 次抓住炉门。第三组在 s78 提起时打滑，第四组在 s79 未松开且漂移超限。第五组缺少底盘移动证据，s75 碰撞峰值 725.8 N。第六组脚本后续在 s75、s78 和 s82 碰撞超限。DP '+results('dp','POLICY_HORIZON')+' 次、Flow '+results('flow','POLICY_HORIZON')+' 次到达工位后，在抓门时用完决策次数。第六组 Flow 和第七组 DP 最近距把手分别为 168.18 mm、153.32 mm。第八组 DP 最近 635.27 mm，双指连续达标 0 步，原组 DP 已按规则结束。':'前 16 次脚本中的 7 次水瓶或淀粉瓶归柜，放置均在 15 mm 以内，2 次通过全部检查。第 15 次末帧只退了 1.30 mm。';
    return '<section class="pane" data-case-comparison="'+(grip?'reach':'return')+'"><h4>'+title+'</h4><p>'+desc+'</p><details><summary>对照 '+rows.length+' 条记录</summary>'+
      verifiedTable(head,rows)+'<p>'+(grip?'在抓门阶段按 30 Hz 计算双指连杆原点的中点到固定把手目标的距离。距离只用于诊断，接触和碰撞采用原生判定。首轮判定需要每种模型各 8 次。':
       '从两指最后一次同时达到 1 N 后的首个采样点量到末帧。碰门上限 10 N，邻瓶倾角上限 5°。这组脚本不计入模型成绩。')+'</p>'+
      '<small>复核记录 '+esc(d.proof.slice(0,12))+'</small></details></section>';
  }

  function sectionLink(name,heading,note){
    return '<div class="fx spread task-jump" tabindex="-1" data-bookmark="'+name+'"><h3>'+esc(heading)+'</h3>'+
       '<button type="button" class="link" data-move="'+(name==='tasks'?'proof':'tasks')+'">'+esc(note)+'</button></div>';
  }


  function recapTransfer(a){
    if(!a)return '';
    const q=a.diagnostics, m=q.models, floor=m.dp.floor.arm_mrad;
    const cells=(title,x)=>'<tr><td>'+esc(title)+'</td><td>'+x.arm_mrad.toFixed(4)+'</td><td>'+x.finger_mm.toFixed(4)+'</td></tr>';
    return '<section data-recap-transfer><h4>跨入口开发 · '+a.train_entry+' 训练，'+a.entry+' 验证</h4>'+
      '<p>新轨迹 '+a.report.seed+' 有 '+a.frames+' 对图像。冻结两种权重，在同样的 '+a.report.windows+' 个八步窗口上比较。每项是动作预测平均绝对误差，越小越好。</p>'+
      verifiedTable(['方法','手臂 mrad','手指 mm'],[cells('保持指令',q.held),cells('DP · 原范围',m.dp.frozen),cells('Flow · 原范围',m.flow.frozen),cells('DP · 相对范围',m.dp.relative),cells('Flow · 相对范围',m.flow.relative)])+
      '<p>'+(100*m.dp.outside/m.dp.count).toFixed(1)+'% 的手臂目标超出训练轨迹的关节范围。在此绝对范围内，最低可能误差为 '+floor.toFixed(2)+' mrad。改为限制每一步相对当前姿态的变化后，两个模型仍高于保持指令的误差。</p>'+
      '<p class="dim">相对范围从训练轨迹推导，仅作事后诊断。尚无本任务的独立闭环成绩。复算包 '+esc(a.package.slice(0,12))+'</p></section>';
  }

  function recapEvidence(c){
    const item=c.verification?.recap;
    if(!item)return '';
    const r=item.report;
    return '<details class="pane" data-recap><summary>回盖 A1r · 训练复算和跨入口开发</summary>'+matchedRecap(item.matched)+recapTransfer(item.dev)+'<h4>原训练轨迹</h4>'+
      '<p>同一条原生轨迹的 '+item.frames+' 对全景与腕部图像，覆盖 '+r.windows+' 个八步窗口。Arm0 扶瓶，Arm1 回盖，腕相机随 Arm1。</p>'+
      verifiedTable(['方法','手臂误差 · mrad','手指误差 · mm'],['dp','flow','hold'].map(k=>'<tr><td>'+(k==='hold'?'保持':modelName(k))+'</td><td>'+r.scores[k].arm_mrad.toFixed(4)+'</td><td>'+r.scores[k].finger_mm.toFixed(4)+'</td></tr>'))+
      '<p class="dim">训练轨迹 '+r.seed+' · 报告 '+esc(item.receipt.slice(0,12))+' · 复算包 '+esc(item.bundle.slice(0,12))+'</p></details>';
  }

  function currentComparison(v,phase){
    const study=v?.paired_a4;
    if(!study||!['eval','train'].includes(phase))return '';
    const short=h=>esc(h.slice(0,12));
    if(phase==='train'){
      const group=study.calibration.development;
      const a=group.models;
      const rows=[['arm_mrad','手臂位置','mrad'],['finger_mm','手指位置','mm'],['steer_mrad','转向位置','mrad'],
        ['arm_rad_s','手臂与夹爪速度','原通道单位'],['wheel_rad_s','轮速','rad/s']].map(([key,title,unit])=>{
          const p=a.dp.mae[key],f=a.flow.mae[key];
          return '<tr><td>'+title+' · '+unit+'</td>'+[p.hold,p.mean,p.base,p.feedback,f.base,f.feedback].map(n=>'<td>'+n.toFixed(4)+'</td>').join('')+'</tr>';
        });
      return '<details class="pane" data-calibration><summary>成胶 · 两种模型的动作校准与开发误差</summary>'+
        '<p>使用 20 条训练轨迹的 '+study.calibration.fit.n.toLocaleString('zh-CN')+' 次决策拟合一组共享参数。每个模型保留自己的速度与目标预测，结合实测关节运动校正手臂和转向。夹爪位置和轮速沿用原预测。</p>'+
        '<p>下表在另外 4 条开发轨迹上逐次回放，覆盖 '+group.n.toLocaleString('zh-CN')+' 次决策。数字为平均绝对误差，越小越好。手臂与夹爪速度按原始通道汇总，仅供同一行内对照。</p>'+
        verifiedTable(['通道','保持位置','均值','DP 原始','DP 校准后','Flow 原始','Flow 校准后'],rows)+
        '<small>校准参数 '+short(study.inputs)+' · 离线评测 '+short(study.study)+'</small></details>';
    }
    const methods=Object.entries(study.models);
    const stopping=methods.map(([k,r])=>{
      const look=r.look||{};
      const label=look.decision==='low'?'低成功率，已停止':look.decision==='high'?'高成功率，已停止':look.decision==='continue'?'继续评测':'等待判定';
      return '<span>'+esc(modelName(k))+' · '+r.scored+' 次 · '+label+'</span>';
    }).join('　');
    const list=methods.map(([k,r])=>'<tr><td>'+modelName(k)+'</td><td>'+r.started+' / '+study.trials+'</td><td>'+r.scored+
      '</td><td>'+r.missing+'</td><td>'+pairedScore(r)+'</td><td>'+short(r.checkpoint)+'</td></tr>');
    const trials=methods.flatMap(([k,r])=>r.rows.map(row=>({...row,key:k}))).sort((a,b)=>a.ordinal-b.ordinal);
    const log=trials.map(x=>'<tr><td>'+x.ordinal+'</td><td>'+x.seed+'</td><td>'+modelName(x.key)+'</td><td>'+
      esc(({STARTED:'已启动，待复核',PASS:'通过',FAIL:'失败',NO_RESULT:'缺测'})[x.state])+'</td><td>'+esc(x.failure||'—')+'</td><td>'+short(x.receipt)+'</td></tr>');
    return '<section class="pane" data-registered><div class="fx spread"><h3>成胶 A4 · 独立闭环评测</h3>'+
      flowTag(study.started?'已启动 '+study.started+' 次，已评分 '+study.decisions+' 次':'已登记 · 等待首个试次','warn')+'</div>'+
      verifiedTable(['策略','已启动 / 上限','已评分','缺测','通过 / 已评分','权重摘要'],list)+
      '<p data-model-stop>'+stopping+'</p>'+
      (study.final?'<div class="rule" data-gel-result><h3>两种模型均为 0 / 8 · 到站失败</h3>'+
          '<p>8 组同初态全部计分，无缺测。16 次均在 s38.move 超时，后续操作没有执行。最近一次距目标中心 '+study.final.closest_mm.toFixed(2)+' mm，要求进入 30 mm 范围。另有 '+study.final.excess+' 次接触力超过 10 N。</p>'+
          '<p>每种模型的成功率为 0%。按 8 次有效试次计算，二项分布 95% 精确置信区间为 0%–'+(100*study.final.interval[1]).toFixed(1)+'%。停止判定采用预登记的分阶段规则。</p>'+
          '<small>最终记录 '+short(study.final.report)+' · 轨迹复核 '+short(study.final.proof)+'</small></div>':'')+auditedTrials(study)+
      '<details><summary>试次顺序与验收规则</summary><p>从 I2_NL 出发，在 I2_R 开始操作。两种策略按相同顺序使用 20 个留出初态，各自按第 8、18、20 次的预定条件决定是否停止。第 8 次均触发低成功率停止条件，剩余 12 组按计划不执行。</p>'+
      '<p>每个试次需通过物理检查、F4 评分和扰动复现检查。前 8 个初态也用于历史模型，版本之间共享测试条件。脚本基线通过 18 次，缺测 2 次。</p>'+
      (log.length?verifiedTable(['序号','初态','策略','结果','首个失败步骤','记录摘要'],log):'<p>首个试次通过相机检查后才会登记启动。</p>')+
      '<small>登记 '+short(study.receipt)+' · '+esc(study.stamp.slice(0,16).replace('T',' '))+' UTC</small></details></section>';
  }
  function arrivalCompare(v){
    const items=Object.values(v.arrival_pair);
    const rows=items.map(r=>'<tr><td>'+modelName(r.method)+'</td><td>'+r.start+'</td><td>'+(r.first/30).toFixed(2)+' 秒</td><td>'+
      r.peak.toFixed(1)+' N</td><td>'+r.grip+' / 30</td><td>'+r.last.toFixed(1)+' mm</td></tr>');
    const views=items.map(r=>'<figure data-view="'+r.method+'"><figcaption><b>'+modelName(r.method)+'</b><span>'+r.positions[0].toFixed(1)+' mm</span></figcaption>'+
      '<img width="256" height="128" loading="lazy" alt="'+modelName(r.method)+' 的工作区与腕部画面" src="data:image/png;base64,'+
      r.shots[0].image+'"><figcaption><small>工作区</small><small>腕部</small></figcaption></figure>');
    return '<details class="pane" data-incomplete><summary>成胶开发回放 · 两种策略都到站，抓取均失败</summary>'+
      '<p>开发种子 41001，校准前的两种模型各执行 2,490 次决策。从 I2_NL 到达 I2_R 后，二者先后偏离 30 mm 容差范围，在 s38 抓取时都未达到连续 30 个物理步的双指接触要求。接触峰值都超过 10 N 上限。</p>'+
      verifiedTable(['策略','到站物理步','首次超出容差','接触峰值','连续抓持步数','结束时偏差'],rows)+
      '<div class="paired-views" data-gel-views><div class="fx spread"><b>以各自到站为零点 · 底盘水平偏差</b><output aria-live="polite">到站后 0.0 秒</output></div>'+
      '<div class="paired-images">'+views.join('')+'</div><div class="paired-times" role="group" aria-label="到站后的回放时刻">'+
      items[0].shots.map((q,i)=>'<button type="button" data-shot="'+i+'" aria-pressed="'+(i===0)+'">'+(i?q.index/30+' 秒':'到站')+'</button>').join('')+'</div></div>'+
      '<p>Flow 首轮在 s38.move 后中断，缺少后续轨迹，单独记为缺测。上表使用同一开发初态的完整补跑。开发回放不计入独立成功率。</p>'+
      '<small>'+items.map(r=>modelName(r.method)+' '+esc(r.receipt.slice(0,12))).join(' · ')+' · 首轮中断 '+esc(v.interruption.evidence.slice(0,12))+'</small></details>';
  }
  document.addEventListener('click',ev=>{
    const target=ev.target.closest('[data-gel-views] [data-shot]');
    if(!target)return;
    const section=target.closest('[data-gel-views]');
    const pair=window.F4_REVIEWS.solgel.workflow.curriculum.verification.arrival_pair;
    const i=Number(target.dataset.shot);
    section.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===target)));
    for(const el of section.querySelectorAll('figure')){
      const r=pair[el.dataset.view],q=r.shots[i];
      el.querySelector('img').src='data:image/png;base64,'+q.image;
      el.querySelector('span').textContent=r.positions[q.index].toFixed(1)+' mm';
      section.querySelector('output').textContent='到站后 '+(q.index/30).toFixed(1)+' 秒';
    }
  });
  function flowVerification(c,phase){
    const v=c.verification;
    if(!v)return '';
    const fmt=n=>n.toLocaleString('zh-CN');
    const receipt=id=>'<small>核验记录 '+esc(id.slice(0,12))+'</small>';
    if(phase==='collect'&&v.grind){
      const a=v.grind, pass=a.rows.filter(x=>x.state==='PASS'), lacking=a.rows.filter(x=>x.state==='NO_RESULT').length;
      const n=a.nominal, invalid=a.rows.filter(x=>x.state==='RESTORE_FAILED').length;
      return '<details class="pane" data-grind><summary>A6 研磨 · '+(n?(n.state==='PASS'?'原始初态通过':'原始初态未通过'):'原始初态待复核')+
        ' · 扰动采集已回传 '+a.rows.length+' / '+a.registered+'</summary>'+
        '<p>从 I2_K 空手出发，到 I2_Kp 操作，再行驶到 S1_front。两次导航和五个动作一同评分。原始初态复现与扰动试次分开统计。</p>'+
        (n?.state==='PASS'?'<p>原始初态已核对 '+fmt(n.windows)+' 个动作窗口，每个窗口含 4 次 120 Hz 指令。已核对 '+fmt(n.poses)+' 组底盘与手腕位姿，图像和模型尚待验证。</p>':'')+
        '<p>已回传的扰动试次中，通过 '+pass.length+' 条，初态不合格 '+invalid+' 条，动作或评分失败 '+(a.rows.length-pass.length-lacking-invalid)+' 条，无结果 '+lacking+' 条。此前种子 61001 在首次导航失败，单独保留。</p>'+
        (pass.length?'<p>通过的扰动轨迹共 '+fmt(pass.reduce((total,r)=>total+r.windows,0))+' 个动作窗口。已核验原生指令，双视角另行检查。</p>':'')+
        (n?verifiedTable(['初态','原生结果','通过步骤','待复查'],[n,...a.rows].map(x=>'<tr><td>'+(x.seed??'原始')+'</td><td>'+esc(({PASS:'通过',FAIL:'失败',NO_RESULT:'无结果',RESTORE_FAILED:'初态不合格'})[x.state]||x.state)+
         '</td><td>'+(x.steps||[]).filter(s=>s.ok).length+' / 7</td><td>'+esc(x.state==='RESTORE_FAILED'?(x.settle_mm?'烧杯偏移 '+x.settle_mm.toFixed(2)+' mm，限值 5 mm':'烧杯在初态稳定时移动超过 5 mm'):(x.steps||[]).filter(s=>!s.ok).map(s=>s.id+' '+s.code).join('、')||(x.failed||[]).join('、')||'—')+'</td></tr>')):'')+
        receipt(a.registration)+'</details>';
    }
    if(phase==='train'&&v.small){
      const s=v.small,m=s.models;
      const done=m.dp&&m.flow;
      const row=(name,x)=>'<tr><td>'+name+'</td><td>'+x.arm_mrad.toFixed(3)+'</td><td>'+x.finger_mm.toFixed(3)+'</td><td>'+x.wheel_rad_s.toFixed(4)+'</td></tr>';
      return '<details class="pane" data-size-study><summary>称量准备 · 5 条训练与 2 条开发 · '+(done?'两种模型均已复核':'等待两种模型复核')+'</summary>'+
        '<p>使用首批通过双视角检查的 7 条轨迹。先等概率选轨迹，再抽取时间窗，共 '+fmt(s.starts)+' 个合法起点。与原定 20 条训练、4 条开发的批次共享数据划分。</p>'+
        '<p>每次读取两帧双视角图像和实测状态，预测接下来 32 个控制时刻。每种模型的训练计划为 8,000 次更新。</p>'+
        (done?'<p>两种模型使用同一批次顺序和评测噪声。每种模型评测 '+fmt(m.dp.windows)+' 个窗口，按开发轨迹等权计算平均绝对误差。</p>'+
         verifiedTable(['方法','手臂 (mrad)','夹爪 (mm)','轮速 (rad/s)'],[row('保持姿态',s.hold),row('DP',m.dp.metrics),row('Flow',m.flow.metrics)])+
         '<p>已从保存的权重和双视角观测复算 '+fmt(s.replay.windows)+' 个窗口，最大预测差异为零。独立初态的闭环成功率尚未测得。</p>':'')+receipt(s.receipt||s.spec)+'</details>';
    }
    if(phase==='eval'&&v.known){
      const models=Object.entries(v.known.models);
      const total=models.reduce((n,[,a])=>n+a.measured,0);
      const trials=models.flatMap(([k,a])=>a.rows.map(x=>'<tr><td>'+(k==='dp'?'DP':'Flow')+'</td><td>'+x.seed+'</td><td>'+
        (x.passed===null?'无结果':x.passed?'通过':'失败')+'</td><td>'+(x.decisions??'—')+'</td><td>'+(x.contact?x.contact.both+' / '+fmt(x.contact.ticks):'—')+'</td><td>'+esc(x.reason||'—')+'</td></tr>'));
      const below=models.filter(([,a])=>a.pass_count+8-a.rows.length<6).map(([k])=>modelName(k));
      return '<details class="pane" data-known><summary>开盖 · 已知初态验证 '+total+' / 16 次 · 独立成绩待测</summary>'+
        '<p>每种策略各跑 8 次，使用 2 个训练初态和 6 个开发初态。至少通过 6 次才能锁定模型。这些结果不计入独立成功率。</p>'+
        verifiedTable(['策略','实测','通过','失败','缺测','未运行'],models.map(([k,a])=>'<tr><td>'+(k==='dp'?'DP':'Flow')+'</td><td>'+a.measured+' / 8</td><td>'+a.pass_count+'</td><td>'+(a.measured-a.pass_count)+'</td><td>'+(a.rows.length-a.measured)+'</td><td>'+(8-a.rows.length)+'</td></tr>'))+
        (v.holder?.missing.length?'<p>Flow 第 '+v.holder.missing.map(t=>t.ordinal).join('、')+' 条初态在执行动作前停滞。保留原始缺测记录，未重复启动。</p>':'')+
        (below.length?'<p>'+below.join(' 和 ')+' 已无法达到 6 / 8。余下试次保留用于分析失败原因。</p>':'')+
        (trials.length?'<p>双侧接触按两指同时达到 1 N 的时刻计数。每次控制决策对应四个物理时刻。</p>'+verifiedTable(['策略','种子','结果','决策','双侧接触','判定代码'],trials):'')+receipt(v.known.registration)+'</details>';
    }
    if(phase==='eval'&&v.interruption){
      if(v.arrival_pair)return arrivalCompare(v);
      const a=v.arrival;
      return '<details class="pane" data-incomplete><summary>成胶 · '+(a?'DP 到站后抓取失败，':'')+'Flow 首轮中断</summary>'+
        (a?'<h3>DP 开发试次 · '+fmt(a.decisions)+' 次决策</h3><p>种子 '+a.seed+' 从 I2_NL 出发，在第 '+fmt(a.start)+' 个物理步到达 I2_R。到站 '+a.outside.toFixed(2)+' 秒后，底盘离开 30 mm 位置容差范围。</p>'+
          '<p>第 '+fmt(a.collision)+' 步，手与加热套的接触力达到 '+a.peak.toFixed(1)+' N，超过 '+a.limit+' N 上限。此时底盘偏离目标 '+a.peak_mm.toFixed(1)+' mm。该试次未完成抓取。</p>'+receipt(a.receipt)+'<h3>Flow Matching 首轮开发试次</h3>':'')+
        '<p>开发种子 41001 已从 I2_NL 导航到 I2_R。原节点中断，仅保留 s38.move 的成功记录，缺少后续完整轨迹和回读。该次不计入成功或失败。</p>'+receipt(v.interruption.evidence)+'</details>';
    }
    return '';
  }

  function flowInspection(c,stage){
    const v=c.inspection;
    if(!v)return '';
    if(stage==='collect'){
      const rows=v.station_review, projection=c.verification.projection;
      const projected=projection.rows.map(r=>'<tr><td>'+r.seed+'</td><td>'+r.chosen_arm+'</td><td>'+r.target_central+' / '+r.frames+'</td><td>'+r.active_hand+' / '+r.frames+' · '+(r.active_hand*100/r.frames).toFixed(1)+'%</td><td>'+r.target_in_wrist+' / '+r.frames+'</td></tr>');
      const reasons=rows.map(q=>{
        const other=q.stages.filter(r=>!r.camera_station);
        const stations=[...new Set(other.map(x=>x.station))].join(' · ');
        return '<tr><td>'+esc(q.task)+'</td><td>'+q.seed+'</td><td>'+q.arm+'</td><td>'+q.frames+'</td><td>'+esc(stations)+'</td></tr>';
      });
      return '<details class="pane" data-review-stations><summary>柜门与过渡工位 · '+rows.length+' 条原生通过，暂缓配对</summary>'+
        '<p>'+rows.reduce((n,r)=>n+r.frames,0).toLocaleString('zh-CN')+' 帧底盘与腕部位姿已逐帧对齐。FC35 现行相机导出只接收 WS 和 S_CAB，以下记录均经过范围外的工位。</p>'+
        verifiedTable(['任务','种子','操作臂','帧数','待复核工位'],reasons)+
        '<h3>逐帧取景检查</h3><p>用底盘相对运动复核操作臂。开门后退手和关门前伸手时，操作手常在画外。两次柜门移动的 533 帧均入画。三条归还试剂记录还需检查遮挡。</p>'+
        verifiedTable(['种子','操作臂','目标在中心区域','手在全景内','目标在腕部画面内'],projected)+
        '<p>柜门使用把手中心，归还试剂使用瓶体原点。这里只计算几何投影，尚未取得双路图像准入。</p>'+'<small>复核 '+esc(v.station_receipt.slice(0,12))+'</small></details>';
    }
    if(stage==='train'){
      const rows=c.system_audit.subtask_capture.rows;
      const done=v.planned.filter(x=>rows.some(t=>x.tag===t.tag&&t.image_receipt));
      const check=c.verification?.retrieval;
      const summary=check?Object.entries(check.models).flatMap(([m,x])=>[
        ['双视角','pair'],['遮住腕部','no_wrist'],['遮住全景','no_overview'],['遮住双路','gray']
      ].map(([input,k])=>{
        const b=x.metrics[k];
        return '<tr><td>'+(m==='dp'?'DP':'Flow')+'</td><td>'+input+'</td><td>'+b.arm_mrad.toFixed(3)+'</td><td>'+b.finger_mm.toFixed(3)+'</td><td>'+b.hits+' / '+b.closing+'</td><td>'+b.false_positive+'</td></tr>';
      })):[];
      return '<details class="pane" data-retrieve><summary>A2 取试剂瓶 · '+done.length+' / '+v.planned.length+' 条已核验双视角'+(check?' · 两种模型已复算':'')+'</summary>'+
        '<p>4 条训练、1 条开发。先取瓶，再将瓶子拉出柜体。第二次取水瓶只用于开发检查，仍缺维生素 C 入口。</p>'+
        (check?'<p>共 '+check.coverage.toLocaleString('zh-CN')+' 对图像。每次输入相邻两帧的双视角、机器人状态、工位、手臂和已用时间，预测接下来 8 帧的关节位置。两种模型各训练 4,200 步。</p>'+
          '<h3>视角对预测误差的影响</h3><p>同一条开发轨迹共 87 个窗口。表中为平均绝对误差。遮挡时，将对应图像的归一化输入置零。</p>'+
          verifiedTable(['模型','输入','手臂 (mrad)','夹爪 (mm)','闭合命中','误报'],summary)+
          '<h3>两种模型都漏掉了第 192 帧起始的窗口</h3><p>收紧量超过 3 mm 才判定闭合。这 5 个窗口来自同一次抓取，彼此重叠。双视角下两种模型各命中 4 个，独立抓取成功率待测。</p>'+
          verifiedTable(['起始帧','实测 (mm)','DP (mm)','Flow (mm)'],check.starts.map(r=>'<tr><td>'+r.frame+'</td><td>'+r.expert.toFixed(3)+'</td><td>'+r.dp.toFixed(3)+'</td><td>'+r.flow.toFixed(3)+'</td></tr>'))+
          '<small>复算 696 个窗口预测，最大差异为零 · 记录 '+esc(check.receipt.slice(0,12))+'</small><h3>训练与开发划分</h3>':'')+
        verifiedTable(['入口','种子','操作臂','用途','双路回读'],v.planned.map(x=>'<tr><td>'+esc(x.entry)+'</td><td>'+x.seed+'</td><td>'+x.arm+
          '</td><td>'+(x.group==='fit'?'训练':'开发')+'</td><td>'+(done.includes(x)?'通过':'待回读')+'</td></tr>'))+
        '<small>数据划分 '+esc(v.sample_sha.slice(0,12))+'</small></details>';
    }
    if(stage!=='eval')return '';
    const points=v.controls.filter(r=>r.view==='overview');
    const panel=(name,data,avg)=>'<figure><img width="256" height="256" alt="'+name+'" loading="lazy" src="data:image/png;base64,'+data+'">'+
      '<figcaption>'+name+' · 均值 '+avg.toFixed(1)+'</figcaption></figure>';
    const a=c.verification.optical, r=c.verification.control, live=c.verification.place;
    const names=c.verification.placement_pair?'DP 和 Flow':'Flow';
    const metric=(k,label)=>'<tr><td>'+label+'</td><td>'+a.views[k].count+' / '+a.views[k].count+'</td><td>'+a.views[k].min_psnr.toFixed(2)+' dB</td><td>'+a.views[k].min_ssim.toFixed(3)+'</td></tr>';
    return '<details class="pane" data-optics><summary>A3 放瓶 · 相机校准通过，'+names+' 开发试次未松开</summary>'+
      '<p>'+names+' 在开发初态 '+live.seed+' 各执行 '+live.decisions+' 次决策。瓶子没有松开，目标台面支撑力为 '+live.support+' N，判定为 '+esc(live.code)+'。逐次复算的状态和指令误差均为零。</p>'+
      '<h3>连续校准 · 682 / 682 通过</h3>'+
      '<p>按时间顺序重渲染 341 个时刻。工作区和腕部的每一帧都通过图像检查，包括之前偏暗的第 163 和 263 帧。</p>'+
      verifiedTable(['视角','通过','最低 PSNR','最低 SSIM'],[metric('overview','工作区'),metric('wrist','腕部')])+
      '<p>原先超时的脚本对照单独补跑。种子 '+r.seed+' 的退手行程合格，但入场持瓶偏航 '+r.yaw.toFixed(2)+'° 超过 ±5°，本次未通过。策略独立成功率仍待测。</p>'+
      '<h3>初次分段校准 · 6 / 8 通过</h3>'+
      '<p>33 条示范的 '+v.frames.toLocaleString('zh-CN')+' 帧相机位姿已复核。分段渲染时，工作区视角在移动与释放阶段偏暗。腕部四处均通过，两种策略的正式成功率仍缺测。</p>'+
      '<p class="dim">同帧画面需同时达到 PSNR 24 dB 和 SSIM 0.85。分段序列每段连续渲染四帧，以下展示第四帧。</p>'+
      verifiedTable(['帧序号','工作区 PSNR / SSIM','腕部 PSNR / SSIM','结果'],points.map(p=>{
        const a=v.controls.find(x=>x.view==='wrist'&&x.index===p.index);
        const metrics=x=>x.psnr.toFixed(2)+' / '+x.ssim.toFixed(3);
        return '<tr><td>'+p.index+'</td><td>'+metrics(p)+'</td><td>'+metrics(a)+'</td><td>'+(a.pass_frame&&p.pass_frame?'通过':'未通过')+'</td></tr>';
      }))+
      v.examples.map(x=>'<h3>工作区 · 第 '+x.index+' 帧</h3><div class="camera-pair">'+panel('原始录像',x.ref,x.ref_mean)+panel('分段渲染',x.live,x.live_mean)+panel('连续渲染',x.continuous,x.continuous_mean)+'</div>').join('')+
      '<small>图像均值按全部 RGB 通道计算，范围 0–255。校准记录 '+esc(v.source.slice(0,12))+'</small></details>';
  }
  function jointPanel(c,tasks,phase){
    const j=c.verification?.joint;
    if(!j||!['train','tune'].includes(phase))return '';
    const group=tasks.filter(t=>j.rows[t.id]), tested=group.filter(t=>j.rows[t.id].dev);
    const count=n=>n.toLocaleString('zh-CN'), hash=x=>esc(x.slice(0,12));
    const fields=[['arm_mrad','手臂 · mrad'],['finger_mm','手指 · mm'],['wheel_rad_s','轮速 · rad/s']];
    const extra=c.verification.current_activity?.supplement;
    const supplement=t=>t.id==='A12_weigh_LiOAc'&&extra;
    const first=phase==='train', pending=group.filter(t=>!j.rows[t.id].dev&&!supplement(t));
    const tick=first?'早期联合训练对照':'早期子任务模型';
    const datum=(title,value)=>'<div><span class="mini">'+title+'</span><strong>'+value+'</strong></div>';
    const metric=(key,title,index)=>{
      const points=group.map(t=>{
        const r=j.rows[t.id], s=supplement(t)?extra.scores:r.scores;
        const cell=n=>'<td>'+n.toFixed(4)+'</td>';
        return '<tr><td>'+esc(t.name)+'</td><td>'+r.fit+' / '+(supplement(t)?'1 补测':r.dev)+'</td>'+
          (r.dev||supplement(t)?cell(s.dp.task[key])+cell(s.flow.task[key])+cell(s.dp.hold[key])+cell(s.dp.plant[key])+cell(s.flow.plant[key]):
            '<td colspan="5">缺开发轨迹</td>')+'</tr>';
      });
      return '<details data-joint-field="'+key+'"'+(!index?' open':'')+'><summary>'+title+'</summary>'+
        verifiedTable(['子任务','训练 / 开发','DP','Flow','保持','DP 无标签','Flow 无标签'],points)+'</details>';
    };
    return '<section class="pane joint-report" data-joint><h3>'+tick+' · '+esc(c.plant)+'</h3>'+
      '<div class="joint-stats">'+datum('训练轨迹',j.fit+' 条')+datum('开发轨迹',j.dev+' 条'+(extra?' ＋ 1 补测':''))+
      datum('覆盖子任务',group.length+' / '+tasks.length)+datum('各模型更新',count(j.steps)+' 步')+'</div>'+
      '<p>DP 和 Flow Matching 使用相同的 '+count(j.draws)+' 个训练窗口，按任务、轨迹、窗口依次抽样。'+
      '仅使用子任务数据。'+(first?'两种方法各有 '+(tested.length+(extra?1:0))+' 项可比较离线误差。':'整链采集与微调均未开始。')+'</p>'+
      (extra?'<p data-supplement>乙酸锂称量补测沿用原权重，增加 1 条预留开发轨迹，共 '+count(extra.windows)+' 个窗口。与训练时的开发集分列。</p>':'')+
      (pending.length?'<p>缺开发轨迹 · '+pending.map(t=>esc(t.name)).join('、')+'。这些任务只参与训练。</p>':'')+
      '<details data-joint-score'+(first?' open':'')+'><summary>离线预测误差 · 同一批开发轨迹</summary>'+
      '<p>对每条轨迹每隔 4 步预测一次，先求平均绝对误差，再按轨迹等权平均。保持列沿用实测位置、速度置零。无标签列只去掉子任务名称，仍使用双视角和实测状态。数值越小越好。</p>'+
      fields.map((x,i)=>metric(...x,i)).join('')+
      '<p class="dim">这里比较记录轨迹上的动作预测。新初态下的执行结果见子任务评测。</p></details>'+
      '<details data-expanded-joint><summary>逐项抽样与上版对照 · '+group.length+' 项</summary>'+
      '<p>每种方法的窗口数相同。手臂误差单位为毫弧度。箭头前后只比较两版共同的开发轨迹，横线表示缺少共同记录。训练数据与标定同时有变化。</p>'+
      verifiedTable(['子任务','每模型训练窗口','共同开发轨迹','DP 上版 → 本版','Flow 上版 → 本版'],group.map(t=>{
        const r=j.rows[t.id], match=m=>m?m.before.toFixed(3)+' → '+m.now.toFixed(3):'—';
        return '<tr><td>'+esc(t.name)+'</td><td>'+count(r.draws)+'</td><td>'+(r.comparison.dp?.n||'—')+'</td><td>'+match(r.comparison.dp)+'</td><td>'+match(r.comparison.flow)+'</td></tr>';
      }))+
      (c.plant==='C69'?'<p>摆杯的两种模型在带标签时，手臂误差都高于保持原位。炉区使用候选机位，两条开发轨迹只作诊断。</p>':'')+
      '<small>双精度复核 '+hash(j.reader)+' · 模型登记 '+hash(j.source)+'</small></details>'+
      '<details data-joint-input><summary>模型输入、输出与抽样依据</summary>'+
      '<p>每次输入相邻两帧。每帧含全景和腕部两幅 64 × 64 彩色图像及 59 维机器人状态。每种方法在本实验内共享一个动作输出层，预测未来 8 步，'+
      (c.plant==='C69'?'每步输出 4 组 52 维控制量。':'每步输出 26 维控制量。')+
      '训练时随机隐藏任务标识，共 '+count(j.hidden)+' 次。后续整链训练只提供实验标识，避免泄露分步答案。</p>'+
      '<p class="dim">DP '+hash(j.weights.dp)+'　Flow '+hash(j.weights.flow)+'　开发报告 '+hash(j.receipt)+'　复核包 '+hash(j.archive)+'</p></details></section>';
  }

  function flowCoverage(c,tasks) {
    const v=c.verification, reg=v?.coverage;
    if(!reg)return '';
    const fmt=n=>n.toLocaleString('zh-CN');
    const order=tasks.filter(t=>reg[t.id]);
    const count=kind=>order.filter(t=>reg[t.id].scope===kind).length;
    const standard=order.filter(t=>reg[t.id].development&&reg[t.id].scope!=='缺帧诊断').length;
    const rows=order.map(t=>{
      const r=reg[t.id];
      return '<tr><td>'+esc(t.name)+'</td><td>'+r.training+' / '+r.development+'</td><td>'+fmt(r.steps)+
        '</td><td>'+esc(r.scope)+'</td><td class="mono">'+esc(r.weights.dp.slice(0,10))+' · '+esc(r.weights.flow.slice(0,10))+'</td></tr>';
    });
    let report='<details data-coverage class="pane"><summary>早期版本与专项训练 · '+order.length+' 项有双模型权重</summary>'+
      '<p>'+standard+' 项有画面完整的开发集'+(count('单条复算')?'，'+count('单条复算')+' 项仅复算训练轨迹':'')+
      (count('实验内联合')?'，'+count('实验内联合')+' 项仅有联合训练权重':'')+
      (count('缺帧诊断')?'，'+count('缺帧诊断')+' 项只用于缺帧诊断':'')+'。同一联合模型覆盖多项任务时，每个任务只计一次。</p>'+
      verifiedTable(['子任务','训练 / 开发轨迹','每种模型的步数','用途','权重摘要 · DP / Flow'],rows)+
      '<p>这里只计算权重可核验的任务。独立初态的成功率见子任务评测。</p></details>';
    if(!v.grind_fit||!v.degraded)return report;
    const compare=(obj,breakdown)=>{
      const rows=[];
      for(const [method,rec] of Object.entries(obj.models)){
        for(const s of rec.scores){
          const subsets=breakdown?Object.entries(s.breakdown):[['fit',{n:s.windows,model:s.model,hold:s.hold}]];
          for(const [name,x] of subsets){
            const set=({fit:'训练复算',both_available:'双路完整',camera_outage:'含缺帧'})[name];
            rows.push('<tr><td>'+s.seed+' · '+(method==='dp'?'DP':'Flow')+'</td><td>'+set+'</td><td>'+fmt(x.n)+
              '</td><td>'+x.model.arm_mrad.toFixed(3)+'</td><td>'+x.model.finger_mm.toFixed(3)+'</td><td>'+x.hold.arm_mrad.toFixed(3)+'</td></tr>');
          }
        }
      }
      return verifiedTable(['种子与模型','输入','窗口','手臂 mrad','手指 mm','保持姿态 mrad'],rows)+
        '<small>离线复算包 '+esc(obj.archive.slice(0,12))+'</small>';
    };
    report+='<details class="pane" data-grind-fit><summary>研磨 · 1 条训练轨迹，开发集待验证</summary>'+
        '<p>种子 60003 有 5,085 对同步图像和 5,084 个动作窗口。表中仅复算训练轨迹。部分采集结果已知后、训练开始前，将训练池内序号为 5 的倍数的轨迹单列作开发验证。</p>'+
        compare(v.grind_fit,false)+'</details>'+
        '<details class="pane" data-degraded><summary>冷却取出 · 6 条视频均有缺帧，仅作诊断</summary>'+
        '<p>共 '+fmt(v.degraded.frames)+' 个观测时刻，'+v.degraded.missing+' 个时刻的腕部画面近乎空白。保留原始缺帧，4 条训练、2 条开发。下表按开发窗口中任一输入帧是否缺失分组，显示平均绝对误差。</p>'+
        compare(v.degraded,true)+'<p>两组窗口所处动作阶段不同。差异不能单独归因于画面缺失。处于缺帧区间的轨迹未通过采集验收。</p></details>';
    return report;
  }

  function flowStats(t, c) {
    const data=t.collection || {}, tr=t.training, score=c.gate.scores[t.id], d=c.details[t.id];
    const n=(data.dispositions||[]).length, missing=(data.dispositions||[]).filter(x=>x.state==='NO_RESULT').length;
    const fresh=c.system_audit?.subtask_capture?.[t.id];
    const pair=fresh?.paired??data.paired_examples, admitted=data.native_admitted;
    const usable=!!(fresh ? fresh.intact===admitted && admitted>0 : data.camera_ready && data.episodes || pair && pair===admitted);
    const receipt=score ? (score.rate*100).toFixed(1)+'%':'待评测';
    const outcome=score && ({low:'偏低',inconclusive:'未定',high:'达标'}[String(score.decision).toLowerCase()]||score.decision);
    let volume='待采集', progress='缺少合格回执', next='登记入口并核验场景';
    if (data.camera_ready) {
      volume=data.episodes+' 条已配对';progress=data.frames.toLocaleString('zh-CN')+' 帧';
      next='训练并做开发集验证';
    } else if (pair!=null) {
      volume='配对 '+pair+'/'+admitted;progress='原生通过 '+admitted+'/'+data.native_attempted;
      next=usable?'验证策略闭环':'补齐图像与动作配对';
      if(fresh){
        progress='双路完整 '+fresh.intact+' 条';
        if(fresh.intact<pair)next='复查 '+(pair-fresh.intact)+' 条画面异常';
      }
    } else if (data.native_registered) {
      volume='原生通过 '+data.native_passed+'/'+n;
      progress='登记 '+data.native_registered+' · 无结果 '+missing;
      next=n===data.native_registered?'复核失败与无结果试次':'完成剩余原生采集';
    }
    const paired=flowPair(c,t.id);
    if(data.native_registered && c.plant==='FC35'){
      const pairs=c.system_audit.subtask_capture.rows.filter(r=>r.task===t.id&&r.image_receipt).length;
      progress='双路核验 '+pairs+' 条 · 无结果 '+missing;
    }
    if(paired)next='进行开发闭环验证';
    if (data.expert_preflight && data.expert_preflight.state==='FAIL') next='复核退手碰撞';
    if(c.inspection&&t.id==='A3')next='复核入场偏航与松手';
    if(c.verification?.grind&&t.id==='A6'){
      const x=c.verification.grind;
      volume='扰动回传 '+x.rows.length+' / '+x.registered;
      progress=x.nominal?.state==='PASS'?'原始初态复现通过':x.nominal?'原始初态未通过':'原始初态待复核';
      next=x.nominal?.state==='PASS'?'核验扰动采集与双视角':'核验初始导航与研磨动作';
    }
    const retrieval=t.id==='A2'&&c.verification?.retrieval;
    if(c.inspection&&t.id==='A2')next=retrieval?'补采维生素 C，验证取瓶闭环':'补齐取瓶双视角';
    const weighing=c.weighing?.items[t.id];
    if(weighing){
      const frames=weighing.records.reduce((total,e)=>total+e.frames,0);
      volume='原生通过 '+weighing.passed+'/'+n;
      const qualified=(c.verification?.weigh_rgb||[]).filter(x=>x.task===t.id&&x.strict_pass).length;
      progress=frames.toLocaleString('zh-CN')+' 帧状态 · 双路完整 '+qualified+' / '+weighing.passed;
      next=weighing.dev?'核验双视角后训练':'补充开发轨迹与双视角';
      if(t.id==='A12_weigh_MnOAc'&&c.verification?.mn_dev){
        next='复核底盘误差并继续补采';
        progress+=c.verification.transfer?' · 新增训练 22041，开发 22028、22030':' · 补采开发 22028';
      }
      if(t.id==='A12_weigh_LiOAc'&&c.verification?.lithium)next='复核转向误差并安排独立闭环';
    }
    const entry=c.verification?.origins?.entries.find(s=>s.task===t.id);
    if(entry){
      const a=flowEntryStatus(entry);
      volume=entry.first+' 起点核验'+a.state+' · 独立运行'+a.restored;
      progress='扰动回传 '+a.attempts+' / '+entry.planned+' · 通过 '+a.wins;
      next=a.next;
    }
    if(t.id==='A0'&&c.verification?.recovery){
      progress+=' · 补采通过 '+c.verification.recovery.rows.length;
      next='复查柜门工位视角和遮挡';
    }
    if (score)next=outcome==='偏低'?'修复失败，另作开发验证':'检查失败分布与泛化';
    if(paired?.dp.live&&paired?.flow.live)next=(paired.dp.live.passed&&paired.flow.live.passed)?'扩大开发验证':c.plant==='C69'?'复核到站与碰撞':'复核握瓶与旋盖';
    if(t.id==='A4'&&c.verification?.paired_a4)next='按登记顺序核验两种模型';
    if(t.id==='A3'&&c.verification?.placement_pair)next='复查张爪时机与台面支撑';
    const curve=t.id==='A12_b50_3_setup'&&c.verification?.small;
    const pilot=curve?.models?.dp&&curve.models.flow;
    if(t.id==='A1u'&&c.verification?.known)next='核验已知初态与两侧接触';
    const cover=c.verification?.coverage?.[t.id];
    if(cover&&t.id==='A6'&&c.plant==='C69'){
      progress='原生通过 '+c.verification.grind.rows.filter(x=>x.state==='PASS').length+' 条 · 已用 1 条双视角训练';
      next='补齐研磨开发集图像';
    }
    if(t.id==='A1r'&&c.verification?.recap)next=c.verification.recap.dev?'补齐不同入口的示范，检查回盖动作范围':'补齐回盖开发轨迹';
    if(t.id==='A7'&&c.verification?.boundary_checks?.nominal){
      const clean=c.verification.boundary_checks.more?.some(x=>x.state==='PASS');
      const cases=c.verification.boundary_checks.recovered?.cases;
      progress=clean?(cases?'原始初态通过 · 扰动回传 '+cases.length+' / 25':'起点及整段原始初态已通过'):'已恢复 s51 起点 · 整段复核仍未通过';
      next=clean?'核验扰动示范和双路图像':'核查两次按键的接触力与持续时间';
    }
    if(t.id==='A7'&&c.verification?.boundary_checks?.recovered){
      const rs=c.verification.boundary_checks.recovered.cases;
      volume='扰动回传 '+rs.length+' / 25';
      progress='通过 '+rs.filter(r=>r.state==='PASS').length+' · 失败 '+rs.filter(r=>r.state==='FAIL').length+' · 原始初态通过';
    }
    if(t.id==='A0'&&c.verification?.boundary_checks)next='核对柜门版本及路点接触证据';
    if(c.verification?.development_runs?.[t.id]){
      next=t.id==='A1r'?'复查接手时的夹持指令':'检查让位动作与闭爪时机';
    }
    if(t.id==='A12_b50_3_setup'&&c.verification?.joint)next='复测移动和摆杯动作';
    if(t.id==='A3_dissolve_mix_pH'&&c.verification?.current_activity?.mix_review)next='补采独立开发组，核对腕相机切换';
    if(c.verification?.current_activity?.station116?.[t.id])next='核验新增轨迹双视角，复训两种策略';
    if(t.id==='A8'&&c.verification?.mount)next=c.verification.current_activity?.cold_scores?'按登记顺序核验抓门与取出':'复核调整后的双路画面';
    if(entry){
      const inputs=(c.verification.segment_pairs||[]).filter(x=>x.task===t.id&&x.ok);
      progress+=' · 双路完整 '+inputs.length;
    }
    return {score,d,n,missing,usable,tr,volume,progress,next,receipt,outcome,cover,
      trained:t.id==='A0'&&c.verification?.current_activity?.door_joint?'DP 与 Flow · 七项联合试训':t.id==='A2r'&&c.verification?.current_activity?.joint_six?'DP 与 Flow · 六项联合试训':c.verification?.current_activity?.station116?.[t.id]?'无图像对照已训练':cover?'DP 与 Flow · '+cover.scope:t.id==='A12_weigh_MnOAc'&&c.verification?.mn_training?'DP 与 Flow · 单条示范':retrieval?'DP 与 Flow · 开发版':pilot?'DP 与 Flow · 子集':curve?'子集训练复核中':paired?'DP 与 Flow':tr?tr.steps.toLocaleString('zh-CN')+' 步':d.offline?'离线对照':'待训练',
      status:t.id==='A0'&&c.verification?.current_activity?.door_joint?'各 2,000 步 · 专项待配齐':t.id==='A2r'&&c.verification?.current_activity?.joint_six?'各 2,000 步 · 专项待配齐':c.verification?.current_activity?.station116?.[t.id]?'各 4,200 步 · 双视角待验':cover?'各 '+cover.steps.toLocaleString('zh-CN')+' 步 · '+cover.training+' 条训练 / '+cover.development+' 条开发':retrieval?'各 4,200 步 · 87 个开发窗口':curve?'5 条训练，2 条开发':c.place?.task===t.id?'开发版各 4,200 步':paired?(tr?'开发版 · 另有正式版':'开发版各 8,000 步'):tr?'正式检查点':d.offline?'无闭环成绩':data.expert_preflight?'预检受阻':usable?'待开发验证':'先补齐数据',
      measured:score?score.wins+'/'+score.measured+' · '+outcome:'没有有效成绩'};
  }
  function flowApproach(r) {
    const a=r.dp.live?.audit, b=r.flow.live?.audit;
    if(!a?.distance_series||!b?.distance_series)return '';
    const left=a.distance_series.points,right=b.distance_series.points;
    if(left.length!==right.length||left.some((row,i)=>row[0]!==right[i][0]))return '';
    const hz=a.distance_series.hz, n=left.length-1, duration=left[n][0]/hz;
    const max=5*Math.ceil(Math.max(...left.concat(right).map(d=>d[1]))/5);
    const x=t=>Number((33+430*t/left[n][0]).toFixed(2)), y=d=>Number((162-147*d/max).toFixed(2));
    const line=(arr,color,dash)=>'<polyline fill="none" stroke="'+color+'" stroke-width="2.5" stroke-linejoin="round" '+dash+
      ' points="'+arr.map(([t,d])=>x(t)+','+y(d)).join(' ')+'"/>';
    const levels=[0,max/4,max/2,3*max/4,max];
    const axis=levels.map(v=>'<path d="M33 '+y(v)+'H463" stroke="var(--border)"/>'+
      '<text x="25" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>').join('');
    const times=[0,Math.round(duration/4),Math.round(duration/2),Math.round(3*duration/4),duration];
    return '<div class="approach" data-approach><div class="fx spread"><b>距 I2_R 的水平距离 · cm</b>'+
      '<small>越低越好 · 虚线为 '+a.tolerance_cm+' cm 到站要求</small></div>'+
      '<svg viewBox="0 0 485 193" role="img" aria-label="DP 与 Flow Matching 的到站距离，单位厘米">'+axis+
      times.map(t=>'<text x="'+x(t*hz)+'" text-anchor="middle" y="182">'+t+'s</text>').join('')+
      '<rect x="33" y="'+y(a.tolerance_cm)+'" width="430" height="'+(162-y(a.tolerance_cm))+'" fill="var(--good)" opacity="0.1"/>'+
      '<path d="M33 '+y(a.tolerance_cm)+'H463" stroke="var(--hint)" stroke-dasharray="4 4"/>'+
      line(left,'var(--accent)','')+line(right,'var(--good)','')+
      '<path data-marker d="M0 12V162" transform="translate(463 0)" stroke="var(--text)" opacity=".7"/></svg>'+
      '<input aria-label="查看各时刻到站距离" type="range" min="0" max="'+n+'" value="'+n+'"/>'+
      '<div class="fx spread" aria-live="polite"><output>'+duration.toFixed(1)+' 秒</output>'+
      '<b class="method-dp">DP '+left[n][1].toFixed(1)+' cm</b><b class="method-flow">Flow '+right[n][1].toFixed(1)+' cm</b></div></div>';
  }
  document.addEventListener('input',ev=>{
    const box=ev.target.closest('[data-approach]');
    if(!box||ev.target.type!=='range')return;
    const r=window.F4_REVIEWS.solgel.workflow.curriculum.policies.results.A4;
    const a=r.dp.live.audit.distance_series,b=r.flow.live.audit.distance_series;
    const i=Number(ev.target.value), t=a.points[i][0];
    box.querySelector('output').textContent=(t/a.hz).toFixed(1)+' 秒';
    box.querySelector('.method-dp').textContent='DP '+a.points[i][1].toFixed(1)+' cm';
    box.querySelector('.method-flow').textContent='Flow '+b.points[i][1].toFixed(1)+' cm';
    box.querySelector('[data-marker]').setAttribute('transform','translate('+(33+430*t/a.points[a.points.length-1][0])+ ' 0)');
  });
  function flowPolicies(c,tasks,phase) {
    const p=c.policies;
    if(!p)return '';
    const methods=[['dp','Diffusion Policy'],['flow','Flow Matching Policy']];
    const small=id=>esc(id.slice(0,12));
    const runs=tasks.filter(t=>p.results[t.id]);
    if(phase==='eval'){
      function trialDetails(d) {
        if(!d)return '';
        const a=d.audit;
        const detail=a.distance_cm!=null?'距工位 '+a.distance_cm.toFixed(1)+' cm，要求 ≤ '+a.tolerance_cm+
          ' cm。偏航 '+a.yaw_deg.toFixed(2)+'°，要求 ≤ '+a.yaw_limit_deg+'°。':'';
        const hit=a.peak_N!=null?'碰撞峰值 '+a.peak_N.toFixed(1)+' N，限值 '+a.limit_N+' N。':'';
        const tilt=a.peak_tilt_deg!=null?'邻物最大倾角 '+a.peak_tilt_deg.toFixed(2)+'°。':'';
        return '<p class="trial-caption">'+esc(d.reason)+'。'+esc(detail+hit+tilt)+'</p>'+
          '<small>逐帧复核 '+a.decisions.toLocaleString('zh-CN')+' 帧 · 模型 '+small(d.checkpoint)+' · 凭证 '+small(a.proof)+'</small>'+
          (d.interrupted?'<details><summary>另有 '+d.interrupted.length+' 次无结果</summary>'+
            d.interrupted.map(x=>'<p class="dim">'+esc(x.reason)+'。凭证 '+small(x.receipt)+'</p>').join('')+'</details>':'');
      }
      const cards=runs.map(t=>{
        const r=p.results[t.id];
        const pending=methods.every(([m])=>!r[m].live);
        return '<div class="trial"><b>'+esc(t.id+' · '+t.name)+'</b>'+
          (pending?'<p class="dim">已在 '+r.development+' 条开发轨迹上完成动作预测。定量倾倒的闭环控制与评分接口尚未验证。</p>':'')+
          methods.map(([m,name])=>{
          const d=r[m].live;
          const result=d?(d.passed?'通过':'失败'):'待执行';
          return '<div class="fx spread"><span>'+esc(name)+'</span><span>'+flowTag(result,d&&!d.passed?'warn':'')+
            (d?'　'+d.decisions.toLocaleString('zh-CN')+' 帧':'')+'</span></div>'+
            (d?trialDetails(d):'<small>离线配对降噪 · 手臂 '+r[m].metrics.combined.arm_mrad.toFixed(3)+
              ' mrad　夹爪 '+r[m].metrics.combined.finger_mm.toFixed(3)+' mm</small>');
        }).join('')+'</div>';
      }).join('');
      return '<section class="pane policy" data-policy-live><div class="fx spread"><h3>新模型 · 仿真开发试次 · 首轮</h3>'+
        flowTag('单一初态 · 正式留出 0 次')+'</div><div class="columns">'+cards+
        (c.plant==='C69'?flowApproach(p.results.A4):'')+'</div>'+
        '<p class="dim">每项任务固定一个开发初态。每帧读取双视角与关节状态，取四次预测的均值并按训练范围截断，只执行第一帧。'+
        (c.plant==='FC35'?'开盖开发试次将首帧等待上限从 550 秒延长至 1,800 秒。':'')+
        '配对降噪尚未闭环验证。结果不计入上方独立成绩。</p></section>';
    }
    const actions=c.plant==='C69'?'每帧保留 4 个物理时刻，每个时刻 26 路位置和 26 路速度。':'每帧 22 路位置与 4 路轮速。开盖闭环沿用原控制器，只执行双臂和夹爪的 18 路命令。';
    const variants=[['single','单次预测'],['mean4','四次平均'],['combined','配对降噪'],['gray','遮挡图像']];
    const results=runs.map(t=>{
      const r=p.results[t.id];
      const head='<div class="fx spread"><h4>'+esc(t.id+'　'+t.name)+'</h4><small>训练 '+r.fit+' 条　开发 '+r.development+' 条　'+r.windows.toLocaleString('zh-CN')+' 个窗口</small></div>';
      const rows=[['dp','DP'],['flow','Flow Matching'],['hold','保持原位']].map(([m,name])=>{
        const values=variants.map(([v])=>m==='hold'?r.dp.metrics.hold:r[m].metrics[v]);
        const cell=(key,prec)=>'<span class="metric">'+values.map((a,i)=>'<span data-variant="'+variants[i][0]+'"'+(i?' hidden':'')+'>'+a[key].toFixed(prec)+'</span>').join('')+'</span>';
        return '<div class="comparison">'+(m==='hold'?'<span>'+esc(name)+'</span>':'<b class="method-'+m+'">'+esc(name)+'</b>')+cell('arm_mrad',3)+cell('finger_mm',3)+'</div>';
      }).join('');
      return '<div class="metric-block" data-policy-task="'+esc(t.id)+'">'+head+
        '<div class="comparison dim"><span>模型</span><span>手臂 · mrad</span><span>夹爪 · mm</span></div>'+rows+'</div>';
    }).join('');
    const specs=methods.map(([m,name])=>'<div><b class="method-'+m+'">'+esc(name)+'</b><p>'+
      (m==='dp'?'余弦噪声调度，预测扩散速度，使用 DDIM 采样。':'从高斯噪声到动作做线性插值，学习速度场，使用欧拉积分。')+
      '</p><small class="mono">SHA-256　'+small(p.models[m].checkpoint)+'</small></div>').join('');
    return '<section class="pane policy" data-policy><div class="fx spread"><h3>Diffusion Policy 与 Flow Matching Policy</h3>'+
      flowTag('训练完成 · 各 8,000 步')+'</div>'+
      '<p>首轮共享模型采用相同的训练划分与抽样顺序。下表按轨迹平均未来 8 帧的绝对误差，越低越好。</p>'+
      '<div class="fx spread"><div class="fx" role="group" aria-label="比较预测方式">'+variants.map(([v,s],i)=>
        '<button data-policy-mode="'+v+'" aria-pressed="'+(i===0)+'">'+s+'</button>').join('')+'</div>'+
      '<small aria-live="polite" data-policy-note>每个窗口采样一次，两个模型使用相同的起始噪声。</small></div>'+
      '<div class="columns">'+results+'</div>'+
      '<details><summary>模型输入、动作与训练记录</summary>'+
      '<p>使用当前与上一帧的工作区、腕部两张 64 × 64 彩图，配合 59 路关节与底盘状态以及任务编号。共用视觉和状态编码器，各子任务有独立动作层。'+actions+'</p>'+
      '<p>三任务合计 60 条训练、16 条开发。每批各取 32 个窗口，任务内等概率选轨迹。每个模型有 '+p.models.dp.parameters.toLocaleString('zh-CN')+' 个参数，每次采样计算 16 步。配对降噪仅用训练集拟合主成分，按任务保留 99.5% 的动作方差。</p>'+
      '<div class="columns">'+specs+'</div><small>抽样记录 '+small(p.models.dp.order)+'　·　评测报告 '+small(p.report)+'</small></details></section>';
  }
  document.addEventListener('click',ev=>{
    const btn=ev.target.closest('[data-policy-mode]');
    if(!btn)return;
    const box=btn.closest('[data-policy]'), mode=btn.dataset.policyMode;
    box.querySelectorAll('[data-policy-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el===btn)));
    box.querySelectorAll('[data-variant]').forEach(el=>{el.hidden=el.dataset.variant!==mode;});
    box.querySelector('[data-policy-note]').textContent={
      single:'每个窗口采样一次，两个模型使用相同的起始噪声。',
      combined:'用正、负成对噪声采样两次，再投影到训练集的主要动作方向。',
      mean4:'每个窗口做四次独立预测后取平均，采样计算量约为四倍。',
      gray:'双视角换成灰色图像，保留状态与噪声，检查视觉输入的影响。'
    }[mode];
  });
  function flowOffline(d) {
    const a=d.offline;
    if(!a)return '';
    const values=['hold','single','shared','heads'].filter(m=>a.metrics[m]).map((m,i)=>'<tr><td>'+['保持原位','单任务','三任务共享','共享特征，分任务输出'][i]+
      '</td><td>'+a.metrics[m].arm_rad.toFixed(5)+'</td><td>'+a.metrics[m].finger_mm.toFixed(3)+'</td></tr>');
    return '<h3>离线对照 · '+a.fit+' 条拟合，'+a.development+' 条开发验证</h3>'+
      table(['预测方式','臂关节 MAE / rad','夹爪 MAE / mm'],values)+
      '<p class="dim">误差越低越好。预测未来第 5 帧的关节目标，不代表任务是否成功。单任务权重 '+
      esc(a.checkpoints.single.slice(0,12))+' · 共享权重 '+esc(a.checkpoints.shared.slice(0,12))+'</p>';
  }
  function flowWeighing(c,step) {
    const w=c.weighing;
    if(!w || !['collect','train'].includes(step))return '';
    const collect=step==='collect', fmt=n=>n.toLocaleString('zh-CN');
    const model=c.verification?.mn_training;
    let metrics='';
    if(!collect&&model){
      const fit=model.report;
      const rows=[['保持当前位置',fit.hold],['DP',fit.dp],['Flow Matching',fit.flow]].map(([label,r])=>
        '<tr><td>'+label+'</td><td>'+r.arm_mrad.toFixed(3)+'</td><td>'+r.finger_mm.toFixed(3)+'</td><td>'+r.steer_mrad.toFixed(3)+'</td><td>'+r.wheel_rad_s.toFixed(3)+'</td></tr>');
      metrics='<details class="pane" data-mn-fit><summary>锰盐称量 · 训练轨迹复算 · 每个模型 '+fmt(model.steps)+' 步</summary>'+
        '<p>种子 '+fit.training_seed+'，共 7,841 对图像。每次用相邻两个时刻的测量值与图像预测后续 32 个物理步。两种模型使用相同的采样顺序和复算噪声。</p>'+
        '<h3>训练轨迹的平均绝对误差</h3>'+
        verifiedTable(['方法','手臂 mrad','手指 mm','转向 mrad','车轮 rad/s'],rows)+
        '<p>在训练用的同一条示范上复算 '+fmt(fit.window_count)+' 组重叠预测。这里仅列训练误差。补采另登记了 25 条训练和 25 条开发试次。</p>'+
        '<small>DP '+esc(fit.dp.checkpoint.slice(0,12))+' · Flow '+esc(fit.flow.checkpoint.slice(0,12))+' · 复算包 '+esc(model.archive.slice(0,12))+'</small></details>';
    }
    const mn=c.verification?.mn_dev;
    if(!collect&&mn){
      const vals=['hold','dp','flow'].map(k=>'<tr><td>'+(k==='hold'?'保持指令':modelName(k))+'</td>'+
        ['arm_mrad','finger_mm','steer_mrad','wheel_rad_s'].map(x=>'<td>'+mn.scores[k][x].toFixed(4)+'</td>').join('')+'</tr>');
      metrics='<details class="pane" data-mn-dev><summary>锰盐称量 · 首条开发轨迹 22028</summary>'+
        '<p>在 22005 上训练的两份权重已冻结。补采开发种子 '+mn.seed+' 提供 7,548 对完整画面。以下为 '+fmt(mn.windows)+' 个窗口的平均绝对误差，数值越小越好。</p>'+
        verifiedTable(['方法','手臂 mrad','手指 mm','转向 mrad','车轮 rad/s'],vals)+
        '<p>两种模型的手臂和手指误差均小于保持指令，转向和轮速误差均高于基线。独立闭环成功率待测。</p>'+
        '<small>复核 '+esc(mn.receipt.slice(0,12))+' · 复算包 '+esc(mn.archive.slice(0,12))+'</small></details>'+metrics;
    }
    const li=c.verification?.lithium;
    if(!collect&&li){
      const rows=['hold','dp','flow'].map(k=>'<tr><td>'+(k==='hold'?'保持指令':modelName(k))+'</td>'+
        ['arm_mrad','finger_mm','steer_mrad','wheel_rad_s'].map(x=>'<td>'+li.scores[k][x].toFixed(4)+'</td>').join('')+'</tr>');
      metrics='<details class="pane" data-li-fit><summary>锂盐称量 · 2 条训练、1 条开发，DP 转向误差偏高</summary>'+
        '<p>训练种子 23002、23004。留出的 '+li.seed+' 含 8,679 对同步画面，两种模型各训练 8,000 步。下表为 '+fmt(li.windows)+' 个开发窗口的平均绝对误差，数值越小越好。</p>'+
        verifiedTable(['方法','手臂 mrad','手指 mm','转向 mrad','车轮 rad/s'],rows)+
        '<p>两种模型的手臂、手指和轮速误差均低于保持指令。DP 的转向误差高于基线。独立闭环成功率待测。</p>'+
        '<small>开发复核 '+esc(li.receipt.slice(0,12))+' · 复算包 '+esc(li.archive.slice(0,12))+'</small></details>'+metrics;
    }
    const pairs=(c.verification?.weigh_rgb||[]).filter(r=>r.strict_pass);
    const rows=Object.entries(w.items).map(([k,x])=>{
      const verified=pairs.filter(r=>r.task===k);
      const name=k.endsWith('MnOAc')?'锰盐':'锂盐';
      return '<tr data-weigh="'+esc(k)+'"><td>'+name+'</td>'+(collect?
        '<td>'+x.passed+' / '+x.failed+' / '+x.missing+'</td><td>'+fmt(x.records.reduce((n,e)=>n+e.transitions,0))+'</td><td>'+verified.length+' / '+x.passed+(verified.length?' · '+fmt(verified.reduce((n,r)=>n+r.frames,0))+' 帧':'')+'</td>':
        '<td>'+x.records.filter(e=>e.role==='fit').map(e=>e.seed).join('、')+'</td><td>'+(x.dev?x.records.find(e=>e.role==='dev').seed:mn&&k.endsWith('MnOAc')?'补采 '+mn.seed:'缺少独立轨迹')+'</td><td>'+((k.endsWith('MnOAc')?model:li)?'已完成':'计划')+'各 '+fmt(x.steps)+' 步</td>')+'</tr>';
    });
    return (collect?'':weighingStudy(c.verification?.transfer))+metrics+'<details class="pane" data-weighing><summary>两项称量 · '+(collect?fmt(w.observations)+' 帧状态已核验，双路完整 '+pairs.length+' 条':li&&model?'锂盐与锰盐均有留出开发结果':model?'锰盐单条训练完成，锂盐等待画面':'已登记训练划分，等待数据')+'</summary>'+
      table(collect?['子任务','通过 / 失败 / 无结果','动作窗口','双视角']:['子任务','训练种子','开发种子','DP、Flow 训练'],rows)+
      '<p>'+(collect?'每个观测时刻取之后 4 个连续物理步的控制指令，共 '+fmt(w.actions)+' 个动作窗口。相机计划已匹配底盘与腕部位姿，图像质检通过后才计入配对数。':
       '每个任务分别训练两种模型。输入相邻两帧的双路画面和 59 维实测状态，预测未来 8 帧动作。锰盐仅用一条示范训练，使用另外补采的 22028 验证。')+'</p>'+
      (collect&&model?.extra?.length?'<h3>锰盐补采 · 单独统计</h3>'+
        verifiedTable(['种子','划分','原生检查','合格窗口'],model.extra.map(x=>'<tr><td>'+x.seed+'</td><td>'+(x.role==='development'?'开发':'训练')+'</td><td>'+(x.state==='PASS'?'通过':x.state==='NO_RESULT'?'缺测':'未通过')+'</td><td>'+(x.windows?fmt(x.windows):'—')+'</td></tr>'))+
        '<p>补采开发种子 22028、22030 已通过双视角检查，未进入训练集。</p>':'')+
      '<p class="dim">沿用原 50 次采集记录 · 新增正式试次 0 · 归档 '+esc(w.archive.slice(0,12))+'</p></details>';
  }
  function flowContact(c,step) {
    const trials=c.contact_trials;
    if(!trials||step!=='eval')return '';
    const methods=Object.values(trials),label=t=>t.method==='dp'?'DP':'Flow Matching';
    const rows=methods.map(t=>'<tr data-contact-run="'+esc(t.method)+'"><td>'+label(t)+'</td><td>'+t.trigger+'</td><td>'+t.previous+' → '+t.current+' 步</td><td>'+
      (t.drift_mm==null?'未形成稳定抓握':t.drift_mm.toFixed(2)+' mm')+'</td><td>'+(t.passed?'通过':'失败')+'</td></tr>');
    return '<details class="pane" data-contact><summary>开盖 · 保持握瓶臂后，'+methods.filter(t=>t.passed).length+'/'+methods.length+' 次开发试次通过</summary>'+
      '<p>夹爪开度连续 9 帧低于 65 mm 后，固定握瓶臂与手指的目标位置。两指各达到 1 N 并持续 30 个物理步才算抓稳。表内对比第二轮与保持版的最长连续接触。</p>'+
      table(['策略','触发帧','双指接触','瓶身漂移','开发结果'],rows)+
      methods.map(t=>'<details><summary>'+label(t)+' · 查看触发帧与记录</summary>'+
        '<div class="fx">'+t.images.map((b,i)=>'<div><img style="width:112px;max-width:100%;image-rendering:pixelated" width="112" height="112" alt="'+(i?'腕部':'工作区')+'模型输入" src="data:image/png;base64,'+b+'"><br>'+(i?'腕部':'工作区')+'</div>').join('')+'</div>'+
        '<p>开发种子 '+t.seed+' · '+t.frames.toLocaleString('zh-CN')+' 次决策 · 正式留出 0 次。'+
        (t.identical?'触发前的画面和控制指令一致。':'触发前已有观测或指令差异，不能单独归因于保持动作。')+
        (t.wrist_signal_peak>1e8?'腕部力矩记录量级异常，抓握判定仅用双指接触力。':'')+'</p>'+
        '<p class="dim">输入 64 × 64 · 权重 '+esc(t.checkpoint.slice(0,12))+' · 回读 '+esc(t.readback.slice(0,12))+'</p></details>').join('')+'</details>';
  }
  function flowStudy(c,step) {
    const p=c.progress_study;
    if(!p)return '';
    const bottle=c.plant==='FC35', dp=p.models.dp, flow=p.models.flow;
    const pairs=[['DP',dp],['Flow Matching',flow]];
    if(step==='eval' && bottle && dp.live && flow.live) {
      return '<section class="pane" data-latest><div class="fx spread"><h3>开盖 · 第二次开发闭环</h3>'+
        flowTag('开发初态 '+dp.live.seed+' · 正式留出 0 次')+'</div>'+
        '<p>两种策略从同一初态执行，各完成 '+dp.live.decisions.toLocaleString('zh-CN')+' 次决策。两者都未通过瓶身保持检查，允许的最大漂移为 10 mm。</p>'+
        table(['方法','最小开度','瓶身漂移','螺纹脱离','开发结果'],pairs.map(([n,r])=>{
          const v=r.live;
          return '<tr><td>'+n+'</td><td>'+v.measurement.min_finger_sum_mm.toFixed(2)+' mm</td><td>'+
           v.hold.drift_mm.toFixed(2)+' mm</td><td>'+(v.thread?'通过':'未通过')+'</td><td>'+(v.passed?'通过':'失败')+'</td></tr>';
        }))+
        '<details><summary>检查执行记录与模型版本</summary>'+
        '<p>用原生轨迹复核传感器，再用实测状态和当时的双视角画面逐帧复算。两次回读的最大状态与指令误差均为零。</p>'+
        pairs.map(([n,r])=>'<p>'+n+'　'+esc(r.live.code)+' · 权重 '+esc(r.ckpt.slice(0,12))+
            ' · 回读 '+esc(r.live.receipt.slice(0,12))+'</p>').join('')+'</details></section>';
    }
    if(step==='collect' && p.camera_review){
      const sizes=['64','96','128','192','256'];
      return '<details class="pane" data-resolution><summary>腕部画面复查 · 冷却取出第 79 步</summary>'+
        '<p>统计单帧 RGB 像素极差不超过 2 的图像。每列为输入边长，单位为像素。表中数字为异常帧数。</p>'+
        table(['种子',...sizes],p.camera_review.concat(c.camera_fit_review||[]).map(a=>'<tr><td>'+a.seed+'</td>'+sizes.map(n=>'<td>'+a.measurements[n].blank+'</td>').join('')+'</tr>'))+
        '<p>81001 在 256 像素原片中就有 51 帧异常。81006 与 81015 在 256 像素时没有触发阈值，缩到模型使用的 64 像素后分别出现 3 帧和 4 帧异常。81018 在 64 像素时有 10 帧异常，影响 3 个窗口。三条轨迹均未通过双路完整性检查。</p></details>';
    }
    if(step!=='train')return '';
    const arm=v=>'<td>'+v.arm_mrad.toFixed(3)+'</td><td>'+v.jaw_mm.toFixed(3)+'</td>';
    const wheel=v=>'<td>'+v.hits+' / 202</td><td>'+v.false_activations+' / 1,000</td>';
    const rows=bottle ? table(['开盖 · 方法','手臂误差 (mrad)','夹爪误差 (mm)'],
      [['保持姿态',dp.results.hold],['仅按时间',dp.results.clock_only],...pairs.map(([name,r])=>[name,r.results.policy])]
      .map(([n,v])=>'<tr><td>'+n+'</td>'+arm(v)+'</tr>')):
      table(['成胶 · 方法','应动时启动','静止时误启动'],pairs.flatMap(([n,r])=>[
        '<tr><td>'+n+' · 原版配对降噪</td>'+wheel(r.prior)+'</tr>',
        '<tr><td>'+n+' · 新版限幅</td>'+wheel(r.results.bounded)+'</tr>',
        '<tr><td>'+n+' · 加启停判断</td>'+wheel(r.detector)+'</tr>']));
    return '<details class="pane" data-study><summary>改进实验　'+(bottle?'开盖 · 命令与实测位置':'成胶 · 轮速与误启动')+'</summary>'+
      '<p>每种策略各训练 '+p.steps.toLocaleString('zh-CN')+' 步。'+p.fit+' 条训练轨迹，'+dp.dev+' 条开发轨迹，'+dp.windows.toLocaleString('zh-CN')+' 个重叠窗口。训练窗口的抽样顺序一致。</p>'+
      '<p>'+(bottle?'52 条碘钟轨迹的 1,409,122 个位置标签均等于下一帧实测位置。新版利用已执行步数与实测状态预测未来 8 帧，表中为控制修正前的平均绝对误差。':
      '每次预测 8 帧，每帧 4 组指令。检查首帧任一轮速是否超过 0.1 rad/s。辅助分类器只根据已观测的状态和时间判断是否允许转动。')+'</p>'+rows+
      '<p>'+(bottle?'两种策略的平均误差均高于保持姿态。能否抓住瓶身需要实际仿真验证。':'启停判断减少误启动，同时漏掉部分动作。开发集使用示范中的当前观测，需另测底盘能否从静止起步。')+'</p>'+
      '<p class="dim">仅供开发验证 · DP '+esc(dp.ckpt.slice(0,12))+' · Flow '+esc(flow.ckpt.slice(0,12))+' · 报告 '+esc(p.report.slice(0,12))+'</p></details>';
  }
  function developmentNote(t,c,step){
    if(step==='split') return '';
    const v=c.verification,controls=v?.development_runs?.[t.id];
    const section=(title,content)=>'<section data-development="'+esc(t.id)+'"><h3>'+esc(title)+'</h3>'+content+'</section>';
    const small=d=>esc(d.slice(0,12));
    const fmt=n=>n.toLocaleString('zh-CN');
    const label=k=>k==='dp'?'DP':'Flow';
    if(controls && step==='eval'){
      const cap=t.id==='A1r';
      const tableRows=Object.entries(controls).map(([method,a])=>{
        const pending=a.state==='PENDING';
        const result=pending?'等待回执':a.state==='PASS'?'通过':({HELD_CAP_DRIFT:'瓶盖滑移',GRIP_NOT_READY:'未形成抓持'})[a.code]||a.code;
        const detail=pending?'—':cap?a.stats.cap.last_mm.toFixed(2)+' mm':a.peak_contact.map(q=>q.toFixed(1)).join(' / ')+' N';
        return '<tr><td>'+label(method)+'</td><td>'+esc(result)+'</td><td>'+(pending?'—':fmt(a.decisions))+
          '</td><td>'+detail+'</td><td>'+small(a.receipt)+'</td></tr>';
      });
      const note=cap?'两次运行都是瓶身先滑移，随后瓶盖偏移超过 5 mm。下表可核对各次越限的物理时刻。':
        'DP 在 2,160 个物理时刻中，双指均未接触瓶身。下表用相同时刻的示范对照双臂运动，数值为关节平均绝对偏差。';
      const more=cap?verifiedTable(['策略','瓶身首次超限','瓶盖首次超限'],Object.entries(controls).map(([m,a])=>
          '<tr><td>'+label(m)+'</td><td>'+a.stats.bottle.first_over_five+'</td><td>'+a.stats.cap.first_over_five+'</td></tr>')):
        verifiedTable(['第几次决策（从 0 计）','取瓶臂 mrad','让位臂 mrad'],controls.dp.tracking.filter(row=>row.decision%50===0).map(row=>
          '<tr><td>'+row.decision+'</td><td>'+row.arm0.toFixed(2)+'</td><td>'+row.arm1.toFixed(2)+'</td></tr>'));
      return section('开发闭环 · '+(cap?'扶瓶与回盖':'R5 取瓶'),
        '<p>'+note+'</p>'+verifiedTable(['策略','结果','决策数',cap?'瓶盖末端偏移':'两指峰值','回执摘要'],tableRows)+
        '<details><summary>'+(cap?'查看滑移时序':'查看双臂偏差')+'</summary>'+more+'</details>'+
        '<p class="dim">已见初态 '+controls.dp.seed+'。已完成试次核对了传感器和发出的动作。本组缺少执行器目标回读，仅用于开发诊断。独立成绩见本任务的取瓶闭环记录。</p>');
    }
    if(t.id==='A2'&&step==='train'&&v?.lag){
      const runs=v.lag.runs;
      const study=v.current_activity.entry_targets;
      return section('R5 与 R2 · 动作滞后训练对照',
        '<p data-entry-correction>已更正 R2 的入口编号。按训练时保存的入口表重算了两种原版模型的 89 个窗口，R5 和滞后对照组沿用已核验的编号。仅统计开发误差。</p>'+
        '<p>两版都使用相同 4 条示范、相同采样顺序，各训练 4,200 步。对照版模拟最多 12 帧的状态滞后。两个工位的平均误差都升高，保留原版。</p>'+
        verifiedTable(['工位与策略','原版 mrad','对照 mrad','原版闭爪','对照闭爪'],runs.map(r=>{
          const cell=x=>x.hits+'/'+x.closing+'，误报 '+x.false_positive;
          return '<tr><td>'+r.station+' · '+label(r.method)+'</td><td>'+r.base.arm_mrad.toFixed(2)+'</td><td>'+r.lag.arm_mrad.toFixed(2)+'</td><td>'+cell(r.base)+'</td><td>'+cell(r.lag)+'</td></tr>';
        }))+'<p class="dim">R5 取 87 个窗口，R2 取 89 个。闭爪列为命中与应检窗口数。离线开发对照 '+small(v.lag.receipt)+'</p>'+
        '<details data-entry-target><summary>更换动作参考姿态的结果</summary><p>输入和开发窗口相同，两种模型各重新训练 4,200 步。相对入场姿态预测在两条轨迹上都增大了误差，保留相对当前姿态的版本。下表为手臂平均绝对误差，单位毫弧度。</p>'+
        verifiedTable(['开发轨迹','策略','当前姿态','入场姿态'],study.rows.map(r=>{
          const err=k=>r.results.find(q=>q.target===k&&q.delay===0).arm_mrad.toFixed(2);
          return '<tr><td>'+esc(r.id)+'</td><td>'+label(r.method)+'</td><td>'+err('delta')+'</td><td>'+err('entry')+'</td></tr>';
        }))+'<small>入口更正 '+small(study.correction)+' · 模型对照 '+small(study.report)+'</small></details>');
    }
    if(t.id==='A7' && v?.angles && step==='collect'){
      const a=v.angles;
      const rows=a.cohorts.map((q,i)=>{
        const done=q.cases.filter(t=>t.state==='PASS').length;
        const bad=q.cases.filter(t=>t.state==='FAIL').length;
        return '<tr><td>'+(i?'15° 抓取':'原方案补采')+'</td><td>'+q.registered+'</td><td>'+done+'</td><td>'+bad+'</td><td>'+(q.cases.length-bad-done)+'</td><td>'+(q.registered-q.cases.length)+'</td></tr>';
      });
      return section('入炉 · 训练数据与开发检查',
        '<p>通过整段检查且已导出动作的训练样本有 '+a.inputs.length+' 条，共 '+fmt(a.inputs.reduce((s,x)=>s+x.actions,0))+' 个动作。双视角另行验收。</p>'+
        '<p>调整至 15° 后，已见初态 71003 通过全部 7 项检查。含移动在内共 22 步，两个按键分别记录 '+a.terminal.join(' 和 ')+' 个接触时刻。另取新初态检查。</p>'+
        verifiedTable(['开发组','登记','通过','失败','缺测','待回传'],rows)+
        '<small>各组单独保留。开发试次不计入训练条数与策略成功率。复测凭证 '+small(a.receipt)+'</small>');
    }
    if(t.id==='A8' && v?.mount && step==='collect'){
      return section('冷却取出 · 相机位置复查','<p>原始相机配置仍有空帧。下列结果使用调整后的安装位置，单独记账。</p>'+
        verifiedTable(['种子','成对画面','两种分辨率','回执摘要'],v.mount.map(r=>'<tr><td>'+r.seed+'</td><td>'+fmt(r.frames)+'</td><td>'+(r.no_blank?'未检出空帧':'仍有空帧')+'</td><td>'+small(r.receipt)+'</td></tr>')));
    }
    return '';
  }

  function clearanceScreen(c){
    const b=c.verification?.clearance;
    if(!b)return '';
    const groups=b.variants;
    return '<details class="rule" data-clearance><summary>历史场景的静态碰撞体排查 · '+b.traces+' 条轨迹，'+b.exact+' 条精确对应 · 待原生验收</summary>'+
      '<p>从全室轨迹每秒取 30 帧，共 '+b.frames.toLocaleString('zh-CN')+' 个时刻。比对 '+b.masks+' 套裁剪场景，共 '+b.pairs+' 组。26 个关节、31 个连杆及跟踪物体均能找到。</p>'+
      (groups?'<p>按设备检查历史场景，发现 6 条轨迹附近缺少桌面或支撑垫碰撞组件。在三个候选副本补齐后，复查的 37 条轨迹未再发现这些遗漏。旧版动作编号仍待绑定，当前版本按任务另行裁剪。</p>'+
       verifiedTable(['历史场景','补入组件','轨迹数','有遗漏的轨迹'],groups.map(v=>'<tr><td>'+esc(v.chapters.map(k=>k.split('/')[1].split('_')[0]).join(' / '))+'</td><td>'+v.added+'</td><td>'+v.traces+'</td><td>'+v.before+' → '+v.after+'</td></tr>'))+
       '<small>副本复查 '+esc(b.review.slice(0,12))+' · 生产环境继续使用全室</small>':
       '<p>按行号、技能和工位匹配到的 36 组中，未发现距连杆原点 250 mm 内的静态碰撞组件遗漏。</p>')+
      '<p class="dim">用包围盒定位 100 和 250 mm 范围内的遗漏。实际碰撞、连续运动、相机与性能仍待核验。回执 '+esc(b.receipt.slice(0,12))+'</p></details>';
  }
  function liftGraph(q,key,name){
    const max=Math.max(...q.points.map(r=>Math.max(r[key],r[key+3]||0)),1),limit=Math.ceil(max/20)*20;
    const series=(k,ref)=>{
      const pts=q.points.filter(r=>r[k]!==null).map(r=>(35+280*r[0]/1800).toFixed(1)+','+(116-101*r[k]/limit).toFixed(1));
      return '<polyline fill="none" stroke="'+(ref?'currentColor':'var(--accent)')+'" stroke-width="2.5" '+(ref?'stroke-dasharray="4 3" opacity=".62"':'')+' points="'+pts.join(' ')+'"/>';
    };
    return '<div><b>'+name+' · mm</b><svg style="width:100%;display:block" viewBox="0 0 330 144" role="img" aria-label="'+name+'随时间的变化">'+
       '<path fill="none" stroke="currentColor" opacity=".24" d="M35 15V116H315M35 15H315M35 65H315"/>'+
       '<g font-size="12" fill="currentColor"><text x="4" y="20">'+limit+'</text><text x="4" y="70">'+limit/2+'</text><text x="6" y="118">0</text><text x="34" y="137">0</text><text x="160" y="137">0.9</text><text x="282" y="137">1.8 s</text></g>'+
       series(key+3,true)+series(key,false)+'</svg></div>';
  }
  function liftEvidence(z){
    const label=q=>(q.method==='dp'?'DP':'Flow')+(q.variant==='relative'?' · 相对起点':' · 70/30');
    return '<p>开发种子 927491618，模型只接管提瓶臂的七个关节。下表只列已复核结果。完整 A4 独立成功率仍待测。</p>'+
      verifiedTable(['策略','判定','提起 mm','横移 mm'],z.results.map(q=>'<tr><td>'+label(q)+'</td><td>'+(q.gate==='PASS'?'通过':'失败')+'</td><td>'+q.lift_floor_mm.toFixed(1)+'</td><td>'+q.end[3].toFixed(2)+'</td></tr>'))+
      z.results.map(q=>'<details data-motion><summary>'+label(q)+' · '+esc(q.reason)+' · 查看实测轨迹</summary>'+
        '<p>原生判定要求瓶底提起至少 100 mm。终点倾斜 '+q.end[4].toFixed(2)+'°，双指力 '+q.grip_N.join(' / ')+' N，滑移 '+q.slip_mm.toFixed(2)+' mm。</p>'+
        '<div class="columns">'+liftGraph(q,1,'瓶身高度变化')+liftGraph(q,2,'横向位移')+'</div>'+
        '<p>实线为策略，虚线为示范。两者从首次决策对齐到各自提瓶结束。曲线记录瓶身原点变化，判定读取瓶底高度。起点差 '+q.start_diff_mm.toFixed(3)+' mm。</p>'+
        '<small>48 次决策 · 96 张输入 · 217 个物理时刻 · 已复核发送记录'+(q.actuator_trace_verified?'与执行器目标':'，缺少独立执行器目标记录')+' · '+esc(q.receipt.slice(0,12))+'</small></details>').join('');
  }
  function driveEvidence(t,study,step) {
    const v=study.tasks[t.id];
    const nf=n=>n.toLocaleString('zh-CN'), fmt=n=>n==null?'—':n.toFixed(4);
    const note='<small>仅用状态做离线诊断 · 本次新增双视角 0 对，独立闭环 0 次 · '+esc(study.receipt.slice(0,12))+'</small>';
    const title=step==='collect'?'底盘轮速 · 原生信号检查':step==='train'?'状态输入 · 六组训练对照':'轮速误差 · 开发轨迹 '+esc(v.tag);
    const block=content=>'<section data-drive="'+step+'"><h3>'+title+'</h3>'+content+note+'</section>';
    if(step==='collect')return block('<p>本项使用 '+(v.fit+1)+' 条通过检查的轨迹，共 '+nf(v.frames)+' 帧。核对 120 Hz 原始轮角后，修正了 '+v.labels+' 个动作值与 '+v.raw_obs+' 个观测值。'+(v.labels?'轮角跨越 ±2π 时，直接相减会产生瞬时跳变。':'这组数据没有发现轮角回绕。')+'</p><p>四项合计修正 '+study.total.labels+' 个动作值与 '+study.total.raw_obs+' 个观测值，'+nf(study.total.positions)+' 个位置标签保持不变。原始记录另存。</p>');
    if(step==='train')return block('<p>本项训练 '+v.fit+' 条，开发 1 条。四项合并共 13 条训练、4 条开发。每一步给每项各抽 8 个窗口，共 '+nf(study.steps)+' 步、'+nf(study.draws)+' 次抽样。</p>'+
      '<p>DP 与 Flow 各训练三版。原始版直接读轮速，修正版处理角度回绕，变化量版根据相邻两帧估计速度变化，并预测相对当前状态的动作。每版读取 2 帧状态和任务编号，预测后续 8 帧。</p>');
    if(step!=='eval')return '';
    function results(a) {
      const cells=([k,name])=>{
        const m=a.methods[k];
        return '<tr><td>'+name+'</td><td>'+fmt(m.wheel)+'</td><td>'+fmt(m.moving)+'</td><td>'+fmt(m.slow)+'</td></tr>';
      };
      const keys=[['keep','保持当前轮速'],['zero','保持为零'],['original-dp','原始 DP'],['original-flow','原始 Flow'],['periodic-dp','修正 DP'],['periodic-flow','修正 Flow'],['noise-dp','变化量 DP · 单次'],['noise-flow','变化量 Flow · 单次'],['pair-dp','变化量 DP · 成对'],['pair-flow','变化量 Flow · 成对'],['center-dp','变化量 DP · 零噪声'],['center-flow','变化量 Flow · 零噪声']];
      return verifiedTable(['预测方式','全部','运动','低速'],keys.map(cells));
    }
    return block('<p>'+nf(v.windows)+' 个重叠窗口，其中 '+v.crossing_windows+' 个包含轮角回绕。平均绝对误差单位为 rad/s，越低越好。按目标绝对轮速区分运动和低速，分界为 0.1 rad/s。无样本处显示横线。</p>'+
      '<p>保持轮速 '+fmt(v.methods.keep.wheel)+'　成对 DP '+fmt(v.methods['pair-dp'].wheel)+'　成对 Flow '+fmt(v.methods['pair-flow'].wheel)+'</p>'+
      '<details data-drive-local><summary>查看本项 12 种预测方式</summary>'+results(v)+'</details><details data-drive-overall><summary>查看四项合计 · '+nf(study.overall.windows)+' 个窗口</summary>'+results(study.overall)+
        '<p>按所有窗口汇总。成对预测的总体误差低于保持轮速，低速时仍落后。每项只有一条开发轨迹，重叠窗口不能当作独立试次。</p></details>'+
        '<p>成对预测使用正负两组噪声，在变换后的动作空间取平均。每个窗口需要 '+(2*study.nfe)+' 次网络计算，单次预测需要 '+study.nfe+' 次。</p>');
  }
  function holderEvidence(a) {
    const metric=q=>q?q.peak_mm.toFixed(2):'—';
    const rows=a.rows.map(r=>'<tr><td>'+(r.method==='dp'?'DP':'Flow')+' '+r.ordinal+'</td><td>'+metric(r.bottle)+'</td><td>'+metric(r.cap)+'</td><td>'+(r.thread?'通过':'未通过')+'</td></tr>');
    const sample=a.rows.find(r=>r.method==='flow' && r.ordinal===1);
    return '<section data-holder><h3>开盖 · 6 次已知初态接触复核</h3><p>比较抓稳后瓶身与瓶盖的最大相对漂移，单位为 mm。横线表示未建立有效抓持。瓶身和瓶盖的漂移上限均为 10 mm。</p>'+
      verifiedTable(['模型与序号','瓶身','瓶盖','螺纹脱开'],rows)+
      '<p>Flow 第 1 次旋转 '+sample.angle.toFixed(2)+'°，螺纹已脱开。瓶身从物理时刻 '+sample.bottle.first_tick+' 开始超限，最大漂移 '+metric(sample.bottle)+' mm，最终失败。</p>'+
      '<small>25,200 个物理时刻 · 腕部力矩信号异常，本表仅使用接触和几何判据 · '+esc(a.receipt.slice(0,12))+'</small></section>';
  }

  function nativeRow(c,t){
    const report=c.verification?.subset, rec=report?.tasks[t.id];
    if(!report)return '';
    if(!rec){
      const q=c.verification.cabinet_entry;
      return q&&t.id==='A0'?'<section data-native-task="A0"><h3>试剂柜 · 缺少合格轨迹</h3><p>任务表登记了 '+q.total+' 步。旧记录在 '+esc(q.first)+' 放瓶时无法求解中转姿态，缺少位置和速度指令。柜体专用场景尚未与 C69 的 s01 入口对齐。'+(q.nominal?'本次无扰动复测保留了 '+q.nominal.ticks.toLocaleString('zh-CN')+' 个物理时刻的指令。k19、k27 移动时碰撞检查失败，k28 的放瓶姿态求解仍失败，未加入训练。':'')+'新快照的 '+q.bodies+' 个物体与 C70 初态相比，最大位置差 '+q.max_gap.toFixed(2)+' mm。</p><small>动作表 '+esc(q.table.slice(0,12))+' · 开发登记 '+esc(q.control.slice(0,12))+'</small></section>':'';
    }
    const fmt=n=>n.toLocaleString('zh-CN'), rows=Object.entries(rec.cells);
    return '<section data-native-task="'+esc(t.id)+'"><h3>裁剪范围 · '+rec.traces+' 条轨迹</h3>'+
      '<p>'+rec.entries.length+' 个入口，共 '+fmt(rec.frames)+' 个时刻。'+(rec.failed?'其中 '+rec.failed+' 条为开发失败记录，仅用于核对覆盖范围。':'')+
      '候选场景保留 '+report.rigid+' 个刚体和清单中的 '+report.joint+' 个常规关节，另含 '+c.verification.coupled.count+' 个瓶盖耦合关节。物理等价待验。</p>'+
      verifiedTable(['候选编号','保留碰撞组件','占原场景'],rows.map(([tok,r])=>'<tr><td>'+esc(tok.slice(0,10))+'</td><td>'+fmt(r.retained)+' / '+fmt(report.total)+'</td><td>'+(100*r.retained/report.total).toFixed(1)+'%</td></tr>'))+
      '<small>核对入口　'+esc(rec.entries.map(e=>e.split('@')[1]).join('、'))+'</small></section>';
  }
  function nativePair(c,tasks){
    const s=c.verification?.subset,p=c.verification?.direct;
    if(!s||!p)return '';
    const couplers=c.verification.coupled,repeat=c.verification.repeat,door=c.verification.current_activity?.door_repeat;
    const iodine=c.plant==='FC35', fmt=n=>n.toLocaleString('zh-CN'),name=id=>tasks.find(t=>t.id===id)?.name||id;
    const state={PASS:'通过',FAIL:'失败',PENDING:'待复核',NO_RESULT:'无结果',RESTORE_FAILED:'恢复失败'};
    const trial=(key,label)=>{
      const q=p[key],r=q.counts;
      return '<tr><td>'+label+'</td><td>'+esc(state[q.state]||q.state)+'</td><td>'+(r?fmt(r.collision):'—')+'</td><td>'+(r?r.rigid+' / '+r.joint:'—')+'</td></tr>';
    };
    const names={q:'关节位置',poses:'物体位姿',link_poses:'连杆位姿',cl_F:'接触力',cl_sep:'接触间距',q_cmd:'位置指令',v_cmd:'速度指令'};
    const motion=p.streams?verifiedTable(['信号','采样数 · 全室 / 裁剪','逐值核对','最大位置差'],Object.entries(p.streams).map(([k,r])=>
      '<tr><td>'+esc(names[k])+'</td><td>'+r.counts.map(fmt).join(' / ')+'</td><td>'+(!r.names?'名称不同':!r.ticks?'时间轴不同':r.same===undefined?'无法比较':r.same?(r.nonfinite?'有效值及空位一致':'一致'):'有差异')+'</td><td>'+(r.max_position_mm==null?'—':r.max_position_mm.toFixed(4)+' mm')+'</td></tr>')):'';
    const taskRows=tasks.map(t=>{
      const a=s.tasks[t.id];
      return '<tr><td>'+esc(t.name)+'</td><td>'+(a?fmt(a.traces):'未覆盖')+'</td><td>'+(a?fmt(a.frames):'—')+'</td><td>'+
        (a?(a.failed?'含 '+a.failed+' 条开发失败':'范围已核对'):'待核对柜体版本')+'</td></tr>';
    });
    return '<section class="pane" data-native-scope><div class="fx spread"><h3>'+esc(c.plant)+' · 当前场景</h3>'+
      flowTag('已查范围 '+Object.keys(s.tasks).length+' / '+tasks.length,'warn')+'</div>'+
      '<p>按 '+s.traces+' 条轨迹核对 '+fmt(s.frames)+' 个时刻。'+
      (iodine?'其中 '+s.failures+' 条开发失败记录只用于查漏。按登记动作定位到 '+s.candidates+' 套候选场景。':
       '10 个任务各自生成候选场景。试剂柜 A0 暂未纳入。')+'正式采集仍使用原场景。</p>'+
      '<details class="rule" data-native-summary><summary>逐项查看覆盖范围 · '+s.checks+' 次结构加载通过</summary>'+
      verifiedTable(['任务','轨迹数','采样时刻','核对情况'],taskRows)+
      '<p>每秒采样 30 次，检查 31 个连杆原点周围 250 mm 内的静态碰撞体。'+
      (iodine?'7 套装配均用物理层和渲染层加载。':'按动作入口每秒计算轨迹范围，外扩 400 mm。每项均用物理层和渲染层加载。')+
      '另查 '+couplers.total+' 套装配，均保留 '+couplers.count+' 个瓶盖耦合关节及其 '+couplers.targets+' 组引用。</p><small>记录 '+esc((s.masks||s.receipt).slice(0,12))+(s.failure_source?' · 失败轨迹 '+esc(s.failure_source.slice(0,12)):'')+'</small></details>'+
      '<details class="rule" data-native-pair><summary>'+esc(name(p.task))+' · 同初态对照　'+esc(state[p.full.state])+' / '+esc(state[p.cropped.state])+'</summary>'+
      '<p>开发用脚本对照，种子 '+p.seed+'。表中列出仿真实际加载的组件。'+(iodine?'运行时还识别到瓶盖耦合关节。':'原场景沿用 C69 采集时的加载范围。')+'</p>'+
      verifiedTable(['环境','执行与评分','碰撞组件','刚体 / 关节'],[trial('full','原场景'),trial('cropped','裁剪场景')])+motion+
      (repeat?'<p>两次全室对照的五组信号逐值相同。裁剪后，最大物体位置差出现在第 '+repeat.subset.tick+' 个物理时刻的 '+esc(repeat.subset.body)+'。3 个接触窗口的评分相同，来源文件不同。'+fmt(repeat.positive)+' 个非零力样本均有间距读数。</p>':
      (p.full.ticks?'<p>原场景记录 '+fmt(p.full.ticks)+' 个物理时刻，'+Object.values(p.full.gates).filter(Boolean).length+' / 7 项检查通过。</p>':''))+
      (door?'<p data-door-repeat><b>补充对照 · K1 开门</b>　两个初态分别记录 9,415 和 13,111 个物理步。关节、物体与连杆位姿、接触力和间距各按原频率采样，五组记录和评分均与全室一致。本次未录制图像。核验 '+esc(door.proof.slice(0,12))+' · '+esc(door.second.proof.slice(0,12))+'</p>':'')+
      '<p class="dim">仅用于本地诊断。独立成功率、双视角相似度、集群物理等价和采集性能均不计入。</p>'+
      '<small>'+(p.receipt?'核对记录 '+esc(p.receipt.slice(0,12)):'登记 '+esc(p.registration.slice(0,12)))+'</small></details></section>';
  }
  function referenceControls(v){
    return Object.values(v.setup_controls||{}).map(m=>'<p data-reference="'+esc(m.method)+'">'+modelName(m.method)+' 使用共用缓存复查，通过 '+m.passed+' / '+m.total+' 张，最低 '+m.minimum.toFixed(2)+' dB。'+
       (m.decisions==null?'尚无可复核的动作成绩。':('开发闭环'+(m.success?'通过':'失败于 '+esc(m.first||'终态检查'))+'，'+m.decisions+' 次决策。'))+'</p>').join('');
  }

  function stageShortcut(c,step){
    const fmt=n=>n.toLocaleString('zh-CN');
    const o=c.verification?.observed;
    if(!o)return '';
    const p=o.setup, s=o.speed, m=o.mn.stats.supplement;
    const notice={
      split:[o.swap.task,'换杯','两种场景都通过脚本检查，时长相差 '+fmt(o.swap.ticks[1]-o.swap.ticks[0])+' 步','核对轨迹'],
      collect:[o.mn.task,'锰盐称量','追加 '+m.n+' 次，通过 '+m.PASS+' 次，缺测 '+m.NO_RESULT+' 次','查看分组'],
      train:['A12_b50_3_setup','摆杯','已复核 '+s.tasks.A12_b50_3_setup.episodes+' 条轨迹的轮速，查看两种模型的分段误差','查看输入'],
      eval:['A12_b50_3_setup','摆杯','脚本已回传 '+p.events.length+' / '+p.total+'，DP 和 Flow 的独立成绩待测','查看试次']
    }[step];
    if(!notice)return '';
    const [id,name,note,cta]=notice;
    return '<div class="rule fx spread" data-update="'+esc(step)+'"><div><b>'+esc(name)+'</b>　'+esc(note)+'</div>'+
        '<button class="link" type="button" data-check-task="'+esc(id)+'">'+esc(cta)+' ↓</button></div>';
  }
  function fieldStrip(label,values){
    let path='',i=0;
    while(i<values.length){
      if(!values[i]){i++;continue}
      const start=i;
      while(i<values.length&&values[i])i++;
      path+='M'+start+' 0H'+i+'V10H'+start+'Z';
    }
    const ratio=values.filter(Boolean).length+' / '+values.length;
    return '<div class="f4field"><span>'+esc(label)+'</span><strong>'+ratio+'</strong>'+
      '<svg focusable="false" role="img" aria-label="'+esc(label)+' '+ratio+'" viewBox="0 0 '+values.length+' 10" preserveAspectRatio="none"><path fill="#08786a" d="'+path+'"/></svg></div>';
  }
  function fieldCases(q,task){
    const sg=task==='A8',selected=sg?q.rows:q.rows.filter(x=>x.task===task);
    const strips=selected.map(x=>{
      const name=sg?x.seed:x.key,role=x.role==='fit'?'训练':x.role==='development'?'开发':'历史对照';
      const pos=sg?'帧 '+x.indices[0]+' 至 '+x.indices[x.indices.length-1]:'物理步 '+x.tick+' 至 '+(x.tick+4*(x.bits.length-1));
      const report=sg?['旧机位','调整后','候选机位'].map((label,j)=>fieldStrip(label,x.codes.map(v=>v&(1|(2<<j))))):
        [fieldStrip('头部 · 源杯',x.bits.map(v=>v&1)),fieldStrip('腕部 · 源杯',x.bits.map(v=>v&2)),
         fieldStrip('源与目标均覆盖',x.bits.map(v=>(v&3)&&(v&12)))];
      return '<div data-case-strip><b>'+esc(String(name))+' · '+role+'</b> <small>'+pos+'</small>'+report.join('')+'</div>';
    });
    return '<details data-coverage="'+task+'"><summary>查看 '+selected.length+' 条轨迹的覆盖时间线</summary>'+
      '<p class="f4legend"><i></i>有投影　<i></i>无投影。'+(sg?'两路相机只要一路有坩埚投影就记为有。每条轨迹先连续检查 128 帧，再每 12 帧抽查。横轴按抽查顺序排列。':
        '连续 30 Hz。头部和腕部合计覆盖源杯与目标时，第三行记为有。历史 FC37a 单列，不参与统计。')+'</p>'+strips.join('')+
      '<small>核验记录 '+esc(q.hash.slice(0,12))+'</small></details>';
  }
  function fieldReview(q){
    const row=q.rows.find(r=>r.seed===81001);
    return '<h3>另选机位 · 开发轨迹仍有 35 个遮挡时刻</h3>'+
      '<p>把腕部机位沿手部 Z 轴后移 15 mm。4 条训练轨迹抽查 708 个时刻，双视角均被挡的时刻由 38 个降至 0 个。两条开发轨迹抽查 356 个时刻，由 56 个降至 35 个。</p>'+
      '<p>35 个时刻都在 81001。头部视角主要被手挡住，腕部视角中有 30 个时刻主要被炉体挡住。第 '+row.frame+' 帧的镜头中心离炉腔面仅 '+row.closest.toFixed(2)+' mm，未计外壳。候选机位未采用。</p>'+
      fieldCases(q,'A8');
  }
  let recapPath;
  function gapLabels(a,i){
    const v=a.pairs[i];
    const section=(label,j)=>'<tr><td>'+label+'</td>'+[0,1,2].map(k=>'<td>'+v[j+k].toFixed(2)+'</td>').join('')+'</tr>';
    return '<b>物理步 '+(a.offset+i)+'</b> · 同一种子 '+a.seed+
      verifiedTable(['控制','横向 mm','高度差 mm','夹角 °'],[section('脚本',0),section('DP',3)]);
  }
  function recapGeometry(a){
    recapPath=a;
    const n=a.pairs.length;
    const from=a.first-a.offset;
    const px=i=>15+670*i/(n-1);
    const mx=Math.ceil(Math.max(...a.pairs.map(x=>Math.max(x[0],x[3])))/100)*100;
    const path=(k,color)=>'<polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+
        a.pairs.map((row,i)=>px(i).toFixed(2)+','+(148-136*row[k]/mx).toFixed(2)).join(' ')+'"/>';
    return '<details data-gap><summary>回盖偏差 · 对照 '+n.toLocaleString('zh-CN')+' 个物理步</summary>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,465px),1fr));gap:12px 22px;align-items:center;margin:8px 0 12px"><div style="min-width:0">'+
      '<p><span style="color:#0e998b">● 脚本</span>　<span style="color:#5386ee">● DP 保持夹指</span>　横向偏差 0 至 '+mx+' 毫米</p>'+
      '<svg role="img" aria-label="脚本横向偏差降至接近零，保持夹指的 DP 未对准瓶口" viewBox="0 0 700 160" style="display:block;width:100%">'+
      [12,80,148].map(y=>'<line x1="15" x2="685" y1="'+y+'" y2="'+y+'" stroke="currentColor" opacity=".18"/>').join('')+
      path(3,'#5386ee')+path(0,'#0e998b')+
      '<line data-cursor x1="'+px(from)+'" x2="'+px(from)+'" y1="4" y2="154" stroke="currentColor" stroke-dasharray="5,3" stroke-width="2"/></svg>'+
      '<input data-compare-gap type="range" aria-label="对照回盖物理步" min="0" max="'+(n-1)+'" value="'+from+'" style="display:block;width:98%;margin:6px 1%;accent-color:#4171cd">'+
      '<p><button type="button" data-first-aligned>定位到脚本首次对准</button></p>'+
      '</div><div style="min-width:0" data-show-gap>'+gapLabels(a,from)+'</div></div>'+
      '<p class="dim">高度差相对瓶口上方 23 毫米的入口。脚本先扶正瓶子，DP 从交接开始控制双臂。曲线只画两次都有位姿记录的时段。只用于开发诊断。</p></details>';
  }
  document.addEventListener('input',ev=>{
    if(!ev.target.matches('[data-compare-gap]'))return;
    const e=ev.target,root=e.closest('[data-gap]'),i=Number(e.value);
    const x=15+670*i/Number(e.max);
    const bar=root.querySelector('[data-cursor]');
    bar.setAttribute('x1',x);bar.setAttribute('x2',x);
    root.querySelector('[data-show-gap]').innerHTML=gapLabels(recapPath,i);
  });
  document.addEventListener('click',ev=>{
    const button=ev.target.closest('[data-first-aligned]');
    if(!button)return;
    const slider=button.closest('[data-gap]').querySelector('[data-compare-gap]');
    slider.value=recapPath.first-recapPath.offset;
    slider.dispatchEvent(new Event('input',{bubbles:true}));
  });
  function scriptProgress(rows){
    const n=rows.filter(r=>r.state!=='PENDING').length;
    const counts=[['PASS','通过'],['PREFIX_FAIL','准备失败'],['START_STATE_OUT_OF_BOUNDS','越界'],['NO_RESULT','缺测'],['FAIL','操作失败']];
    const parts=counts.map(([k,title])=>[rows.filter(r=>r.state===k).length,title]).filter(([v])=>v);
    return ['脚本已核 '+n+' / 20',parts.map(([v,title])=>v+' 次'+title).join(' · ')];
  }
  function recapTraining(a,row){
    const d=a.water_pairs;
    if(!d)return '';
    const score=k=>d.scores.find(r=>r.key===k).chunk.toFixed(2);
    return '<div data-water-fit><h3>回盖专项 · 用两条轨迹重新训练</h3>'+
      '<p>R1 与水瓶分别抽取 20,208 和 19,792 个窗口，两种模型各训练 2,000 步。下表比较开发轨迹 Ea1r007 的 '+d.windows+' 个重叠窗口。手臂关节角均方根误差越低越好，单位为毫弧度。</p>'+
      verifiedTable(['限制方式','DP','Flow Matching'],[row(['绝对关节范围',score('dp_abs'),score('flow_abs')]),row(['相对动作范围',score('dp_rel'),score('flow_rel')])])+
      '<p>保持当前姿态的误差为 '+score('hold')+'。即使使用示范动作，套用绝对范围仍会产生 '+score('absolute_floor')+' 的误差。两种范围均从训练数据计算。仅用于离线诊断。</p>'+
      '<small>离线核验 '+esc(d.hash.slice(0,12))+'</small></div>';
  }
  // A2 native measurements. Never interpolate missing 60 Hz readings.
  const tiltEvidence=new Map();
  function tiltCurrent(d,i){
    const s=d.series,t=d.start+i,k=(t-s.first_force_tick)/2;
    const force=Number.isInteger(k)&&s.force[k]!==undefined?s.force[k].toFixed(3)+' N':'未采样';
    return '第 '+t+' 帧 · '+((t-d.start)/120).toFixed(3)+' 秒 · '+(t<=d.split?'抓取':'拉出')+
      '<br><b style="color:#9f4326">'+s.tilt[i].toFixed(3)+'°'+(s.tilt[i]>5?' 超限':'')+'</b>　接触力 '+force;
  }
  function tiltPlot(d){
    if(!d)return '';
    tiltEvidence.set(d.sha,d);
    const n=d.end-d.start,s=d.series,idx=d.peak_tick-d.start;
    const X=t=>+(30+292*t/n).toFixed(2),Y=(a,b,v)=>+(b-61*v/a).toFixed(2);
    const line=(a,b,x,y,c,w=1)=>'<line x1="'+a+'" y1="'+b+'" x2="'+x+'" y2="'+y+'" stroke="'+c+'" stroke-width="'+w+'"/>';
    const plot=(series,start,step,top,y,color)=>'<polyline stroke="'+color+'" fill="none" stroke-width="1.35" points="'+
      series.map((f,i)=>X(start+i*step)+','+Y(top,y,f)).join(' ')+'"/>';
    const text=(x,y,z)=>'<text x="'+x+'" y="'+y+'">'+z+'</text>';
    const danger=d.over[0];
    const buttons=[[d.first,'初次接触'],[danger[0],'首次超限'],[d.peak_tick,'最大倾角'],[d.force_tick,'最大接触力'],[d.end,'终点']];
    return '<div data-tilt="'+d.sha+'" style="max-width:680px;min-width:0;margin:12px auto">'+
      '<svg role="img" aria-label="R2 邻瓶倾角和手掌接触瓶盖的力随时间变化。阴影为倾角超限区间" viewBox="0 0 332 212" style="width:100%;display:block;background:#fafbf9;border-radius:10px;font:10px sans-serif;fill:#344455">'+
      '<rect x="'+X(danger[0]-d.start)+'" y="24" width="'+(X(danger[1]-d.start)-X(danger[0]-d.start))+'" height="158" fill="#f9e3db"/>'+
      line(X(d.split-d.start),19,X(d.split-d.start),182,'#929ca4')+text(120,14,'抓取')+text(278,14,'拉出')+
      text(7,30,'8°')+text(7,53,'5°')+text(7,85,'0°')+text(30,105,'手掌与瓶盖接触力 / N')+
      text(5,125,'1.6')+text(11,182,'0')+text(34,35,'邻瓶倾角')+text(147,209,'时间 / 秒')+
      line(30,85,322,85,'#c1cace')+line(30,182,322,182,'#c1cace')+
      '<g stroke-dasharray="4 3">'+line(30,Y(8,85,5),322,Y(8,85,5),'#b84922')+'</g>'+
      plot(s.tilt,0,1,8,85,'#bf4e22')+plot(s.force,s.first_force_tick-d.start,2,1.6,182,'#087969')+
      [0,2,4,6,8,10,11.7].map(q=>text(X(q*120)-(q>11?18:7),195,q)).join('')+
      '<line data-time-cursor x1="'+X(idx)+'" x2="'+X(idx)+'" y1="22" y2="183" stroke="#25314c" stroke-width="1.25"/></svg>'+
      '<input type="range" aria-label="第 14 次取瓶的物理帧" min="0" max="'+n+'" value="'+idx+'" style="width:100%;margin:5px 0;accent-color:#006d61">'+
      '<div data-tilt-readout style="font-variant-numeric:tabular-nums;line-height:1.65">'+tiltCurrent(d,idx)+'</div>'+
      '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px">'+buttons.map(([tick,label])=>
        '<button type="button" data-time-jump="'+(tick-d.start)+'" style="border:1px solid #b7d4ce;color:#16544d;background:#f5fbf9;border-radius:6px;min-height:36px;padding:5px 10px;cursor:pointer">'+label+'</button>').join('')+
      '</div><p>姿态每秒 120 次，接触力每秒 60 次。空缺时刻显示“未采样”。浅色区间内，倾角连续 '+danger[2]+' 帧超过 5°。终点已回正，仍计失败。</p>'+
      '<small>原始记录复核 '+d.sha.slice(0,12)+'</small></div>';
  }
  document.addEventListener('input',ev=>{
    const root=ev.target.closest('[data-tilt]');
    if(!root||ev.target.type!=='range')return;
    const d=tiltEvidence.get(root.dataset.tilt),i=+ev.target.value;
    const x=(30+292*i/(d.end-d.start)).toFixed(2);
    for(const a of ['x1','x2'])root.querySelector('[data-time-cursor]').setAttribute(a,x);
    root.querySelector('[data-tilt-readout]').innerHTML=tiltCurrent(d,i);
  });
  document.addEventListener('click',ev=>{
    const btn=ev.target.closest('[data-time-jump]');
    if(!btn)return;
    const input=btn.closest('[data-tilt]').querySelector('input');
    input.value=btn.dataset.timeJump;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });

  const pourData=new Map();
  function eventValue(q,i){
    const t=q.start+4*i;
    return '第 '+t+' 步 · '+(i/30).toFixed(2)+' 秒 · 工具高度 '+q.height[i].toFixed(1)+' mm · 瓶身相对手掌位移 '+q.drift[i].toFixed(1)+' mm'+
      (t===q.collision?' · 手掌接触峰值 '+q.peak.toFixed(1)+' N':'');
  }
  function pourCurve(q){
    const id=q.prior.slice(0,16),last=q.height.length-1;
    pourData.set(id,q);
    const X=i=>(36+274*i/last).toFixed(2), at=t=>(t-q.start)/4;
    const def=at(q.collision),events=[[q.start,'开始'],[q.first['15'],'位移超限'],[q.min_tick,'最低点'],[q.collision,'碰台'],[q.first['100'],'脱手后'],[q.start+last*4,'结束']];
    const series=(a,y,stroke)=>'<polyline fill="none" stroke-width="1.65" stroke="'+stroke+'" points="'+a.map((v,i)=>X(i)+','+y(v).toFixed(2)).join(' ')+'"/>';
    return '<div data-pour-sample="'+id+'" style="max-width:620px;margin:10px auto 0">'+
      '<svg role="img" viewBox="0 0 324 187" aria-label="倾倒时工具高度与瓶身相对手掌位移，横轴为经过秒数" style="display:block;width:100%;background:#f7fafc;border-radius:8px;font-size:9px;fill:#27364b">'+
      '<text x="36" y="12">工具高度 / mm</text><text x="36" y="94">瓶身相对手掌位移 / mm</text>'+
      '<text x="7" y="25">1300</text><text x="11" y="74">600</text><text x="7" y="108">1200</text><text x="22" y="160">0</text>'+
      '<path d="M36 18 V75 H310 M36 102 V160 H310" stroke="#bfcddd" fill="none"/>'+
      series(q.height,v=>75-(v-600)*57/700,'#08736d')+series(q.drift,v=>160-v*58/1200,'#b94429')+
      [0,4,8,12,16].map(t=>'<text x="'+X(30*t)+'" y="176" text-anchor="middle">'+t+'s</text>').join('')+
      '<line data-pour-marker x1="'+X(def)+'" x2="'+X(def)+'" y1="16" y2="161" stroke="#293650" stroke-width="1.3" /></svg>'+
      '<input aria-label="倾倒开发试次时间轴" type="range" min="0" max="'+last+'" value="'+def+'" style="margin:8px 0;width:100%;accent-color:#08736d">'+
      '<output style="display:block;line-height:1.55;font-variant-numeric:tabular-nums">'+eventValue(q,def)+'</output>'+
      '<div style="display:flex;flex-wrap:wrap;gap:5px;margin:10px 0">'+events.map(([t,label])=>'<button type="button" style="min-height:36px;padding:4px 9px;cursor:pointer;background:#f6fbff;border:1px solid #bad1e1;border-radius:6px;color:#244f73" data-pour-seek="'+at(t)+'">'+label+'</button>').join('')+'</div></div>';
  }
  document.addEventListener('input',e=>{
    const parent=e.target.closest('[data-pour-sample]');
    if(!parent||e.target.type!=='range')return;
    const i=Number(e.target.value),q=pourData.get(parent.dataset.pourSample),line=parent.querySelector('[data-pour-marker]');
    for(const k of ['x1','x2'])line.setAttribute(k,(36+274*i/(q.height.length-1)).toFixed(2));
    parent.querySelector('output').textContent=eventValue(q,i);
  });
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-pour-seek]');
    if(!button)return;
    const input=button.closest('[data-pour-sample]').querySelector('input');
    input.value=button.dataset.pourSeek;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });

  function acquisitionUpdate(t,c,step){
    const a=c.verification?.current_activity;
    if(!a)return '';
    const section=(h,b,r)=>'<section class="rule" data-activity="'+esc(t.id)+'"><h3>'+h+'</h3>'+b+'<small>核验记录 '+esc(r.slice(0,12))+'</small></section>';
    const key=step+'/'+t.id;
    const row=items=>'<tr>'+items.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>';
    const name=k=>({dp:'DP',flow:'Flow Matching',control:'原脚本',retreat:'调整退手',script:'原始示范'})[k];
    if(key==='train/A12_weigh_LiOAc'&&a.supplement){
      const d=a.supplement,s=d.scores;
      return section('联合模型 · 乙酸锂称量补测',
        '<p>沿用原权重，使用预留初态 '+d.seed+' 的 '+d.windows.toLocaleString('zh-CN')+' 个窗口。下表为离线平均绝对误差，数值越小越好。</p>'+
        verifiedTable(['模型','手臂 mrad','夹指 mm','轮速 rad/s'],[['DP',s.dp.task],['Flow',s.flow.task],['保持原位',s.dp.hold]].map(([label,r])=>row([label,r.arm_mrad.toFixed(3),r.finger_mm.toFixed(3),r.wheel_rad_s.toFixed(3)]))),d.report);
    }
    if(step==='train'&&a.cabinet_new?.tasks[t.id]){
      const x=a.cabinet_new.tasks[t.id], m=x.models;
      const subject=t.id==='A0'?'柜门':'还瓶';
      return section(subject+' · 状态输入对照已完成',
        '<p data-cabinet-control>各训练 4,200 步，3 条训练、1 条开发。开发初态 '+esc(x.split.dev[0])+'，共 '+m[0].n+' 个预测窗口。双视角训练单独记录，以下仅为状态输入的离线误差。</p>'+
        verifiedTable(['策略','操作臂 mrad','转向 mrad','轮速 rad/s'],[[m[0].hold,'保持姿态'],...m.map(z=>[z.eval,name(z.method)])].map(([a,label])=>row([label,a.active_mrad.toFixed(2),a.steer_mrad.toFixed(2),a.rate_rad_s.toFixed(4)])))+
        '<details><summary>查看数据来源与轮速修正</summary>'+
        verifiedTable(['轨迹','入口','时刻','修正标签'],x.samples.map(r=>row([r.tag,r.entry,r.frames,r.labels])))+
        '<p>按 120 Hz 原始轮角复算跨界转速。只在当前对照中采用上述划分。'+(t.id==='A0'?'开发集重复 003 号柜门入口，使用不同初态。':'训练包含 R1、R2、R3，开发使用不同的 R5 水瓶。')+'原始记录和旧版训练集不变。</p></details>',a.cabinet_new.report);
    }
    if(key==='train/A12_weigh_MnOAc'&&a.retrained){
      const d=a.retrained, methods=['dp','flow'];
      const mean=(m,k,j)=>d.rows.filter(x=>x.model===m).reduce((p,x)=>p+x.windows*x[k][j],0)/d.windows;
      return section('乙酸锰 · 增加第 2 条示范后的变化',
        '<p data-mn-retrain>在 22005 基础上加入 22041。每个模型重新训练 8,000 步，抽样顺序相同。用 22028、22030 的 3,915 个窗口复核手臂误差，按窗口加权，单位毫弧度。</p>'+
        verifiedTable(['模型','单条示范','两条示范','保持原位'],methods.map(m=>row([name(m),...['prior','new','hold'].map(k=>mean(m,k,'arm_mrad').toFixed(3))])))+
        '<details><summary>逐条查看开发结果与底盘转向</summary>'+
        verifiedTable(['轨迹','方法','手臂 mrad','转向 mrad'],d.rows.map(x=>row([x.seed,name(x.model),x.new.arm_mrad.toFixed(3),x.new.steer_mrad.toFixed(3)])))+
        '<p>两种模型的手臂误差均下降。DP 转向误差 '+mean('dp','new','steer_mrad').toFixed(2)+' 毫弧度，高于保持原位的 '+mean('dp','hold','steer_mrad').toFixed(2)+'。每个模型从两条训练轨迹分别抽取 '+d.draws.map(x=>x.toLocaleString('zh-CN')).join(' 和 ')+' 个窗口。仅计开发对照。</p></details>',d.receipt);
    }
    if(key==='train/A8'&&a.views){
      const d=a.views, rows=d.results.filter(x=>x.variant==='original');
      const study=a.furnace_pair;
      const paired=a.furnace_pairs||[];
      const replicas=paired.filter(x=>x.role==='fit');
      const valid=paired.filter(x=>x.role==='dev');
      const sumFrames=paired.reduce((acc,v)=>acc+v.frames,0);
      const value=(m,i,j)=>study.summary.find(x=>x.method===m&&x.train===i&&x.observe===j).arm_mrad.toFixed(3);
      return section('冷却取出 · 机位与训练对照',
        '<p data-furnace-pair>先单独用 81015 的两版画面训练，各 8,000 步。用另两条开发轨迹的 2,474 个相同窗口，对照更换相机和重新训练的效果。手臂平均误差以毫弧度计，越低越好。</p>'+
        verifiedTable(['模型','训练画面','原机位测试','新机位测试'],['dp','flow'].flatMap(m=>['original','candidate'].map(i=>row([name(m),i==='original'?'原机位':'新机位',value(m,i,'original'),value(m,i,'candidate')]))))+
        '<p data-rendered-furnace>新机位双视角已复采 '+replicas.length+' / 4 条训练、'+valid.length+' / 2 条开发。共 '+sumFrames.toLocaleString('en-US')+' 对画面，原片和模型输入均未检出空帧。表中结果只使用 81015 训练。</p>'+
        '<p data-furnace-ready>全部新机位输入已核验。训练组 '+a.furnace_inputs.totals.fit.windows.toLocaleString('en-US')+' 个动作窗口，开发组 '+a.furnace_inputs.totals.dev.windows.toLocaleString('en-US')+' 个。正式训练等待本项 20 次脚本核验完成。</p>'+
        '<details><summary>原四条示范模型 · 单独更换输入</summary>'+
        '<p data-camera-shift>81001 和 81006 原有 51 和 3 帧腕部画面近空白，复采后均为 0。固定原模型，在 2,474 个开发窗口上更换图像。下表为手臂平均误差，单位毫弧度。</p>'+
        verifiedTable(['初态与模型','原机位','只换腕部','两路复采'],rows.map(q=>row([q.seed+' · '+name(q.method),...['original','wrist','both'].map(k=>d.results.find(x=>x.seed===q.seed&&x.method===q.method&&x.variant===k).metrics.arm_mrad.toFixed(3))])))+
        '<details><summary>查看原来受空帧影响的 15 个窗口</summary>'+
        verifiedTable(['初态','模型','输入','手臂 mrad'],d.results.map(x=>row([x.seed,name(x.method),({original:'原机位',wrist:'仅腕部',both:'两路复采'})[x.variant],x.groups.original_outage.arm_mrad.toFixed(3)])))+
        '<p>两个时刻组成一次观测。81001 有 13 个预测窗口涉及空帧，81006 有 2 个。新机位的训练轨迹另行复采，当前结果沿用旧权重。</p></details></details>',study.report);
    }
    if(key==='eval/A1u'&&a.expanded_seen){
      const d=a.expanded_seen,b=a.cap_pair,g=b.records.flow;
      return section('开盖 · 91 条示范训练后的已知初态测试',
       '<p data-known-progress>仅用于检查抓瓶和开盖流程。每种方法计划运行 8 次，尚未完成。新权重没有独立成功率。</p>'+
       '<details data-first-cap><summary>第 1 组 · 两种策略停在不同阶段</summary>'+
       '<p>相同初态 '+b.seed+'，每种模型的两路相机各 1,050 帧。DP 未抓住瓶身。Flow 抓住瓶身后，瓶盖双指接触占比低于 95% 的要求。</p>'+
       verifiedTable(['Flow 接触对象','双指接触占比','最大相对位移'],[['瓶身',g.bottle],['瓶盖',g.cap]].map(([label,z])=>row([label,(100*z.held).toFixed(2)+'%',z.peak_mm.toFixed(2)+' 毫米'])))+
       '<small>同初态诊断 '+esc(b.report.slice(0,12))+'</small></details>'+
       verifiedTable(['模型','序号','状态'],d.rows.map(x=>row([name(x.method),x.ordinal,x.passed?'通过':x.reason==='NO_BOTTLE_GRASP'?'未抓住瓶身':x.reason||x.status]))),d.receipt);
    }
    if(c.plant==='C69'&&key==='eval/A4'&&a.docking){
      const d=a.docking,hit=d.rows.filter(r=>r.arrived).length;
      return section('首段移动 · '+hit+' / '+d.rows.length+' 到站',
        '<p>从 I2_NL 前往 I2_R。同时要求位置误差 ≤ 30 毫米、朝向误差 ≤ 2°。只列有评分的试次。到站只完成成胶的第一步。</p>'+
        '<details><summary>每次到站误差与决策数</summary>'+
        verifiedTable(['策略与序号','决策','位置 mm','朝向 °','超限项'],d.rows.map(r=>row([name(r.method)+' · '+r.ordinal,
          r.decisions.toLocaleString('zh-CN'),r.mm.toFixed(2),r.degrees.toFixed(2),[r.mm>30?'位置':'',Math.abs(r.degrees)>2?'朝向':''].filter(Boolean).join('、')||'无'])) )+
        '</details>',d.verified);
    }
    if(key==='collect/A4'&&a.pour_checks){
      const z=a.pour_checks,report=scriptProgress(z.rows);
      const status={START_STATE_OUT_OF_BOUNDS:'起点越界',FAIL:'操作失败',PASS:'通过',NO_RESULT:'缺测'};
      return section('倒液 · '+report[0],
        '<p>'+report[1]+'。持瓶和持盖的角度偏差须在 ±5° 内，连杆接触力上限 10 N。</p>'+
        verifiedTable(['试次','判定','瓶 / 盖偏差','手部与器具 · 60 Hz','臂节 · 10 Hz'],z.rows.map(r=>row([r.ordinal+' · '+r.row,status[r.state]||r.state,
          r.held?r.held.map(h=>h.yaw_deg.toFixed(2)+'°').join(' / '):'缺测',r.missing?.length?'缺测':r.collisions?.length?Math.max(...r.collisions.map(x=>x.peak_N)).toFixed(1)+' N':'未记录超限',
          r.missing?.length?'缺测':r.arm_limits?.length?r.arm_limits.map(h=>'第 '+h.link+' 节 '+h.peak_N.toFixed(1)+' N').join('、'):'未记录超限'])))+
        '<details><summary>查看接触记录</summary>'+
        verifiedTable(['试次','操作','物理步','超限采样'],z.rows.flatMap(r=>(r.collisions||[]).map(c=>row([r.ordinal,c.step,c.tick,c.samples_above_limit]))))+
        '<p>上表为手部与器具接触，每秒 60 次采样。机械臂第 1 至 6 节另按每秒 10 次采样，日志只给步骤峰值，接触对象与时刻未确认。</p>'+
        verifiedTable(['试次','操作','机械臂','超限峰值'],z.rows.flatMap(r=>(r.arm_limits||[]).map(h=>row([r.ordinal,h.step,'第 '+h.link+' 节',h.peak_N.toFixed(1)+' N']))))+
        '<small>机械臂复核 '+esc(z.arm_review.slice(0,12))+'</small><p>第 2、9 次超时。第 5 次盖偏差 6.08°，起点越界。仅统计脚本试次。</p></details>',z.report);
    }
    if(step==='train'&&a.bounds?.rows.some(r=>r.task===t.id)){
      const b=a.bounds,rows=b.rows.filter(r=>r.task===t.id);
      const trials=rows.filter(x=>x.method==='dp'&&x.source.endsWith('LiOAc'));
      const n=trials.reduce((s,r)=>s+r.windows,0);
      const avg=(arr,k)=>(arr.reduce((s,r)=>s+r.windows*r[k],0)/n).toFixed(2);
      const labels=r=>(r.source.endsWith('LiOAc')?'乙酸锂':'乙酸锰')+' · '+(r.method==='dp'?'DP':'Flow');
      const groups=rows.filter(r=>r.seed===trials[0].seed).map(r=>rows.filter(y=>y.method===r.method&&y.source===r.source));
      const ca=t.id==='A12_weigh_CA',fresh=a.fresh_cases[t.id];
      return section((ca?'柠檬酸称量':'换杯')+' · 跨任务动作误差',
        '<p>开发集 '+trials.length+' 条，共 '+n.toLocaleString('zh-CN')+' 个窗口。保持当前姿态的误差为 '+avg(trials,'hold')+' 毫弧度。表内数值越小越好。</p>'+
        verifiedTable(['模型来源','原范围','扩展后'],groups.map(g=>row([labels(g[0]),avg(g,'prior'),avg(g,'new')])))+
        '<p>'+(ca?'仅乙酸锰 Flow 略低于保持姿态的误差。':'乙酸锂 Flow 的平均误差最低，仍有轨迹高于保持姿态的误差。')+'本任务的专门训练与独立评测仍待完成。</p>'+
        '<details><summary>按轨迹核对相同输入下的预测</summary>'+
        '<p>仅用训练轨迹 '+trials[0].fit.join('、')+' 的动作记录扩展模型输出范围。复现原预测后，保持权重、输入和噪声不变。表中按窗口加权计算机械臂平均绝对误差。</p>'+
        verifiedTable(['开发种子','来源','超范围窗口','扩展后'],rows.map(r=>row([r.seed,labels(r),r.affected+' / '+r.windows,r.new.toFixed(3)])))+
        '<p>超范围指原输出范围未覆盖至少一个机械臂目标。开发集未参与范围计算。</p></details>'+
        '<details data-fresh-pair><summary>新增双视角开发轨迹 '+fresh.seed+' · '+fresh.windows.toLocaleString('zh-CN')+' 个窗口</summary>'+
        '<p>单独复算，未并入上表。权重、预测噪声和范围计算方法沿用原对照。保持姿态的误差为 '+fresh.hold.toFixed(3)+' 毫弧度。下表越小越好。</p>'+
        verifiedTable(['模型来源','原范围','扩展后'],fresh.results.map(x=>row([labels(x),x.prior.toFixed(3),x.extended.toFixed(3)])))+
        '<small>双视角 '+esc(fresh.camera.slice(0,12))+' · 复核 '+esc(fresh.receipt.slice(0,12))+'</small></details>',b.report);
    }
    if(key==='collect/A1u'&&a.extended){
      const e=a.extended;
      return section('开盖 · 115 条双视角轨迹已核验',
        '<p>6 个入口，合计 80,218 个时刻。原有 25 条保留原划分，新增 90 条在每个入口按登记顺序每五条留一条开发。正式留出的 20 个种子均未使用。</p>'+
        verifiedTable(['用途','轨迹','头部和腕部配对时刻'],['fit','development'].map(k=>row([k==='fit'?'训练':'开发',e.episodes[k],e.frames[k].toLocaleString('zh-CN')])))+
        '<p>每段均检查两路画面、动作标签和物理时钟。下方原批次与本表重叠，请勿相加。</p>',e.receipt);
    }
    if(c.plant==='FC35'&&a.placing){
      if(key==='eval/A3'){
        const d=a.placing;
        return section('放瓶 · 两种模型都在松爪前倾斜',
          '<p>四次运行在放瓶前的 '+d.count.toLocaleString('zh-CN')+' 组关节与物体记录相同。DP 松爪时倾斜 30.36°，Flow Matching 倾斜 22.00°，最终都倒瓶。属于开发对照。</p>'+
          verifiedTable(['运行','松爪角度','末态角度','判定'],d.rows.map(r=>row([name(r.method),r.release_state[1].toFixed(2)+'°',
            r.end_state[1].toFixed(2)+'°',r.passed?'通过':({control:'手臂碰撞',flow:'倒瓶、碰撞',dp:'偏位、倒瓶'})[r.method]])))+
          '<details><summary>瓶体原点、外框中心与碰撞</summary><p>原点偏差上限 15 毫米。倒瓶后外框中心会偏移，该项单列记录。手臂碰撞阈值为 10 N，整步峰值没有时间标记。</p>'+
          verifiedTable(['运行','原点 mm','外框中心 mm','超限峰值'],d.rows.map(r=>row([name(r.method),r.end_state[2].toFixed(2),r.box_mm.toFixed(1),
            r.over.fr3_link5?r.over.fr3_link5.toFixed(1)+' N':'未超限'])))+
          '<p>两条脚本都把瓶子放直了，松爪后第 28 个物理步才出现轨迹差异。调整退手路径的这一次通过全部检查。</p></details>',d.verified);
      }
      if(key==='split/A2'){
        const d=a.relative;
        return section('R3 取瓶 · 子场景和原场景均取出成功',
          '<p>原场景重跑与原始记录一致。裁剪版晚 '+d.offset+' 步启动，按动作起点对齐后，抓取耗时同为 '+d.pick_ticks[0].toLocaleString('zh-CN')+' 步。拉出用时从 '+d.carry_ticks[0]+' 步变为 '+d.carry_ticks[1]+' 步。</p>'+
          '<p>前 '+d.n.toLocaleString('zh-CN')+' 个共同采样时刻内，瓶体位置最大相差 '+d.object_mm[1].toFixed(2)+' 毫米。接触力采样时刻错开，保留作开发诊断，未计入训练。</p>',d.verified);
      }
      if(key==='collect/A2'){
        const d=a.a2_scripted,w=d.rows[0],report=scriptProgress(d.rows),hits=a.door_phases.phases;
        return section('取瓶 · '+report[0],
         '<p>'+report[1]+'。前 '+a.door_phases.checked+' 次中，以下试次记录到 1 号臂手掌与 003 号柜门接触。上限 10 N，每秒采样 60 次。</p>'+
         verifiedTable(['试次','阶段','峰值','超限采样'],hits.map(x=>row([x.ordinal,x.stage==='EP.base'?'底盘就位':'抓取',x.peak_N.toFixed(1)+' N',x.over])))+
         '<details data-all-entries open><summary>5 个入口 · 脚本通过 '+a.enrollment.total.passed+' / '+a.enrollment.n+'，仅作环境基线</summary>'+
         verifiedTable(['入口','通过','靠站失败','操作失败','通过率'],Object.entries(a.enrollment.by_entry).map(([tag,x])=>row([tag.split('.')[1].split('_')[0],x.passed+' / '+x.count,x.outcomes.PREFIX_FAIL||0,x.outcomes.FAIL||0,(100*x.passed/x.count).toFixed(0)+'%'])))+
         '<p>19 次进入操作。脚本成绩不计入 DP 或 Flow 成功率。</p></details>'+
         '<details data-collect-r1><summary>R1 补采 · 预分配 8 条训练、2 条开发</summary>'+
         '<p>原队列前 3 次有 2 次碰撞、1 次超时。新增编号独立保留，先核对抓取与拉出，再检查总览和 1 号臂腕相机。双视角验收前不入训。</p>'+
         verifiedTable(['编号','用途','原生结果','状态采样'],a.r1.rows.map(x=>row([x.tag,x.split==='training'?'训练':'开发',({PENDING:'排队',RUNNING:'采集中',PASS:'通过',FAIL:'操作未通过',PREFIX_FAIL:'靠站失败',NATIVE_OR_F4_FAIL:'操作未通过',PREFIX_FAILED:'准备失败',NO_RESULT:'缺测'})[x.state]||x.state,x.frames??'—'])))+
         '<p data-r1-force>'+esc(a.r1_contact.tag)+' 抓取时，1 号臂手掌碰到 003 号柜门。每秒采样 '+a.r1_contact.hz+' 次，'+a.r1_contact.samples+' 个采样中有 '+a.r1_contact.over+' 个超过 10 N，峰值 '+a.r1_contact.peak_N.toFixed(1)+' N。这条轨迹已排除。</p>'+
         '<details data-door-clocks><summary>前六条 · 碰门发生在夹住瓶子之前还是之后</summary>'+
         '<p>以双指稳定夹持开始为零点。每秒测量 60 次，共 3,426 次。3 次碰门的峰值都在夹持前。超过 10 N 的采样中，夹持前 177 个，夹持中 55 个。</p>'+
         verifiedTable(['轨迹','采样','峰值 N','峰值提前秒数','夹持前超限','夹持中超限'],a.clocked.rows.map(x=>row([x.tag,x.samples,x.peak.toFixed(1),x.lead===null?'—':x.lead.toFixed(2),x.before,x.during])))+
         '<small>接触记录 '+esc(a.clocked.report.slice(0,12))+'。</small></details>'+
         '<small>补采登记 '+esc(a.r1.registration.slice(0,12))+'</small></details>'+
         '<details data-four-r3><summary>四次取 R3 · 邻瓶 R2 两次倾斜超限</summary>'+
         '<p>从开始抓取计时。姿态每秒采样 120 次，接触力每秒采样 60 次。第 14 次在结束前回正，第 19 次结束时仍超过 5°。</p>'+
         verifiedTable(['试次','首次接触','接触采样','倾角峰值','结束倾角','超限采样'],a.neighbors.rows.map(r=>row([r.ordinal,r.contact==null?'未检出':(r.contact/a.neighbors.hz).toFixed(2)+' 秒',r.contact_count,r.peak.toFixed(2)+'°',r.final.toFixed(2)+'°',r.over])))+
         '<small>四次取瓶 '+esc(a.neighbors.report.slice(0,12))+' · 已复核 '+a.enrollment.n+' 次脚本结果</small></details>'+
         '<details><summary>已启动的脚本试次和取瓶位移</summary><p>首次提起 '+w.lift.toFixed(1)+' 毫米，沿目标方向拉出 '+w.pull.toFixed(2)+' 毫米。仅统计脚本基线。</p>'+
         verifiedTable(['操作','初态种子','结果'],d.rows.map(r=>row([r.tag,r.seed,({PASS:'通过',PREFIX_FAIL:'靠站失败',FAIL:'失败',NO_RESULT:'缺测',PENDING:'已启动'})[r.state]||r.state])))+'</details>'+
         '<details data-doors-16><summary>第 16 次拉出碰到 004 号柜门 · 查看峰值</summary>'+
         '<p>0 号臂手掌接触力超过 10 N 的采样有 83 个。两种采样频率会记录到不同峰值，均判为失败。</p>'+
         verifiedTable(['记录','物理步','峰值'],[['柜门 60 Hz','dense'],['每 12 步抽样','low']].map(([label,k])=>{const z=a.clock_compare.events[2][k];return row([label,z.peak_tick,z.peak_N.toFixed(1)+' N']);}))+
         '<small>原始记录 '+esc(a.clock_compare.report.slice(0,12))+'</small></details>'+
         '<details data-neighbor-report><summary>第 14 次因邻瓶倾斜 7.19° 失败 · 查看接触过程</summary>'+
         '<p>R3 拉出 '+a.neighbor.pull_mm.toFixed(2)+' 毫米，原生动作和 F4 均通过。抓取时，0 号臂手掌接触了 R2 瓶盖。邻瓶向一侧倾斜超过 5°，触发额外的防扰动判据。</p>'+
         tiltPlot(a.neighbor)+'</details>',d.protocol);
      }
      if(key==='eval/A2'){
        const d=a.reach;
        return section('取水瓶 · 两种模型都未形成接触',
         '<p>同一开发初态下，原始示范成功。DP 和 Flow Matching 各执行 540 次决策。两次的双指接触力各有 1,081 次采样，读数都为零。原版仅核验发送指令。</p>'+
         '<p>手臂指令提前两步后，两个模型各复核 2160 步执行器目标，仍未接触水瓶。下表比较夹指中点与瓶体原点的最近距离。</p>'+
         verifiedTable(['模型','原版 mm','提前两步 mm','接触峰值'],a.lead_new.map(x=>row([name(x.method),x.before.toFixed(2),x.after.toFixed(2),Math.max(...x.contact).toFixed(1)+' N'])))+
         '<details><summary>展开夹指位置与接触力</summary><p>距离取两指连杆原点中点到瓶体原点的三维距离，不能直接当作表面间隙。</p>'+
         verifiedTable(['运行','最近距离 mm','左指峰值 N','右指峰值 N'],Object.entries(d.rows).map(([k,r])=>row([name(k),r.min_mm.toFixed(2),...r.max_N.map(x=>x.toFixed(2))])))+
         '</details>',d.verified);
      }
      if(step==='train'&&a.ratio.rows.some(r=>r.task===t.id)){
        const d=a.ratio,items=d.rows.filter(r=>r.task===t.id);
        const pct={parent:'续训前',recap_only:'只练回盖',balanced:'回盖 20%',recap40:'回盖 40%'};
        const detail=items.flatMap(x=>Object.entries(pct).filter(([k])=>x[k]).map(([k,title])=>
          row([name(x.method),title,x[k][0].toFixed(4),x[k][1].toFixed(4)])));
        const w=a.water;
        const e=t.id==='A1u'&&a.extended;
        const offset=t.id==='A2'&&a.motion_compare?'<details data-motion-offset><summary>取瓶专项 · 三个入口的运动预测对照</summary>'+
          '<p>从前两帧估计手臂运动，再让模型学习修正量。训练顺序、图像与预测噪声保持一致，每种方法训练 4,200 步。误差以毫弧度计，越小越好。</p>'+
          verifiedTable(['目标','策略','原模型','运动修正','线性外推'],a.motion_compare.rows.map(x=>row([x.entry.split('.')[1].split('_')[0],name(x.method),x.measurements.delta.arm.toFixed(2),x.measurements.motion.arm.toFixed(2),x.linear.arm.toFixed(2)])))+
          '<p>补采 R3 使用入口编号 1，84 个窗口。两种策略在两指同时达到 5 N 前的预测占手臂总误差约 67%。运动修正减小了 R2、R3 的手臂误差，但增大了 R5 误差，R3 仍各误报一次闭爪。未更换闭环策略。</p></details>':'';
        const expansion=e?'<div data-uncap-expanded><h3>开盖专项 · 训练集从 19 条增至 91 条</h3>'+
          '<p>开发集 24 条。模型结构、窗口采样规则和每种方法 4,200 步的预算不变。当前'+
          (Object.keys(e.models).length===2?'两种权重均已保存':Object.keys(e.models).length===1?' DP 已保存，Flow Matching 待完成':' DP 训练中，Flow Matching 排在其后')+'。</p>'+
          (e.rows?'<details><summary>同批开发轨迹上的离线误差</summary><p>每个模型复算 '+e.windows.toLocaleString('zh-CN')+' 个重叠窗口。按轨迹等权平均，数值越小越好。抓瓶与抓盖按示范夹指首次闭合前后各一秒统计。</p>'+
          verifiedTable(['策略','指标','19 条','91 条'],e.rows.filter(r=>r.subset==='all'&&['policy','bottle','cap'].includes(r.region)&&['arm_mrad','jaw_mm'].includes(r.metric)).map(r=>row([name(r.method),({policy:'全段',bottle:'抓瓶',cap:'抓盖'})[r.region]+(r.metric==='arm_mrad'?'手臂 mrad':'夹指 mm'),r.old.toFixed(3),r.expanded.toFixed(3)])))+'</details>':'<p>待两种权重复算完成后比较开发误差。</p>')+
          '<small>独立成功率待测 · 专项记录 '+esc((e.assessment||e.spec).slice(0,12))+'</small></div>':'';
        return section(t.id==='A1r'?'回盖训练与配比对照':'五项联合续训 · '+items[0].trajectories+' 条开发轨迹',
          (t.id==='A1r'?recapTraining(a,row)+'<h3>早期对照 · 五项联合续训</h3>':'')+
          '<p>从各自相同的初始权重出发，DP 与 Flow Matching 每个模型在每组中各续训 2,000 步，采样 40,000 个窗口。回盖以外的份额由取瓶、放瓶、开盖和倾倒均分。</p>'+
          '<details data-ratio><summary>查看本任务的手臂与夹指误差</summary>'+
          verifiedTable(['策略','采样方案','手臂 mrad','夹指 mm'],detail)+
          '<p>同一批 '+items[0].windows.toLocaleString('zh-CN')+' 个开发窗口，先按轨迹计算平均绝对误差，再对轨迹取平均。数值越小越好。仅供比较采样配比，独立成功率见评测页。</p></details>'+
          (t.id==='A1r'?'<p>从 20% 调到 40% 时，两种模型在回盖上的手臂与夹指误差都下降，但其他四项的手臂误差升高。这轮配比实验用一条训练和一条开发轨迹。新程序已对旧样本复算 '+w.windows+' 个窗口。</p>':'')+expansion+offset,d.verified);
      }
    }


    if(c.plant==='FC35'){
      if(key==='eval/A1r'){
        const q=a.geometry,v=q.pairs[q.first-q.offset];
        return section('开发回放失败 · 瓶盖未对准瓶口',
        '<p>原 DP 第 '+q.original+' 次决策后瓶盖滑移。保持夹指目标后，DP 执行 '+q.decisions+' 次决策，核对了 '+q.physics.toLocaleString('zh-CN')+' 个物理步的驱动目标。全程未满足对准条件，未进入螺纹接合阶段。</p>'+
        '<p data-water-distance>水瓶开发回放中，DP 用两条示范训练后，持盖阶段最近距离从 '+a.distance.prior.distance.toFixed(2)+' 毫米降到 '+a.distance.current.distance.toFixed(2)+' 毫米。此时高度差 '+a.distance.current.height.toFixed(2)+' 毫米，轴夹角 '+a.distance.current.axis_deg.toFixed(2)+'°，仍未对准。</p>'+
        '<p>脚本在第 '+q.first+' 步首次对准，横向偏差 '+v[0].toFixed(2)+' 毫米。此时 DP 偏差 '+v[3].toFixed(2)+' 毫米。两次都使用已见初态，不计入独立成功率。</p>'+recapGeometry(q),q.receipt);
      }
      if(key==='collect/A1r'){
        const w=a.water, ready=new Set(a.water_pairs.pairs.map(r=>r.tag));
        return section('水瓶回盖 · 10 条试采中 7 条原生通过',
          '<p>5 条训练和 2 条开发合计 3,553 个时刻。已核验 '+ready.size+' 条双视角轨迹，剩余 '+(7-ready.size)+' 条待核。两条在前置倒液时未命中。Ea1r067 启动中断，原记录保留缺测，单列恢复通过的 471 个时刻。</p>'+
          verifiedTable(['记录','用途','最后一步','状态采样','双视角'],a.water_batch.map(r=>row([r.tag,({training:'训练',development:'开发'})[r.split]||'排除',r.last,r.frames?r.frames+' 个状态采样':'缺测',ready.has(r.tag)?'已核验':r.frames?'待核验':'—'])))+
          '<p>本批登记 '+w.train+' 条训练和 '+w.dev+' 条开发。下方保留原批次数据。</p>',a.water_stop.verified);
      }
      if(['collect/A6','collect/A7'].includes(key)){
        const e=a.fixed,load=t.id==='A6',part=load?'A6.3':'A7.3',rows=e.rows.filter(r=>r.step===part);
        const intro=load?'Ea6008 的原始头部与腕部共 58 次都未拍入源杯中心。该次原生和 F4 检查通过，启动程序返回超时码 124。':'Ea7006 原始工位通过。改用正面停靠后，首次抓杯的逆运动学求解失败，未形成双指接触。后续原工位试采 Ea7008 通过抓取和搬运，但 A7.3 倒液未命中。';
        return section((load?'放杯':'倾倒')+' · 手臂挡住了目标中心',
          '<p>'+intro+' 保留作开发诊断。</p>'+
          verifiedTable(['记录','时刻','原机位','只转镜头','抬高再转'],rows.map(r=>row([r.tag,r.n,r.original,r.turned,r.moved])))+
          '<details><summary>怎样判断视线</summary>'+
          verifiedTable(['记录','转场时刻','抬高后手杯同框'],e.rows.filter(r=>r.step===(load?'S1':'S3')).map(r=>row([r.tag,r.n,r.carry])))+'<p>统计源杯、目标点和手部中心同框，且两条目标视线避开双臂的 22 个可见网格的时刻。目标点取'+(load?'放置平台上的指定位置':'接液杯中心')+'。原位与只转镜头检查全画面，抬高后要求中心落在内侧 90% 范围。</p>'+
          '<p>6 条拟合轨迹比较了 936 组参数，选中抬高 20 厘米、偏航 −60°、俯视 20° 的固定相机。它在 A6 转场丢失手杯同框，未采用。几何检查未覆盖家具、其他器材和光照，未计入双视角训练。</p></details>',e.proof);
      }
    }else if(c.plant==='C69'){
      if(key==='collect/A0'){
        const r=a.cabinet,z=a.settled,extra=a.dock_observed,span=a.dock_stream;
        return section('试剂柜 · 44 步走完，验收仍未通过',
          '<p data-repeat-10001>开发初态 10001。第 20 步直线下降，第 26 步调整抬瓶路径后，连杆接触峰值降至 '+extra.lift.force.toFixed(1)+' N，低于 10 N 上限。瓶子抬升 '+extra.lift.lift.toFixed(1)+' 毫米，滑移 '+extra.lift.drift.toFixed(1)+' 毫米。</p>'+
          verifiedTable(['开发路径','第 20 步瓶身滑移','第 26 步碰撞','验收'],[...a.dock_review.map((x,i)=>row([i?'直线下降':'调整靠站',x.drift.toFixed(1)+' mm',x.collision.toFixed(1)+' N','未通过'])),
          row(['调整抬瓶路径',extra.k20.toFixed(1)+' mm',extra.lift.force.toFixed(1)+' N','60 / 70 · 缺 10 项'])])+
          '<p>连续补测覆盖 10 段微调，共 1,755 次采样。5 段持瓶全程有接触。开发参照下通过 70 / 70，历史参照只含 47 行，行数不符。仅用于开发诊断。</p>'+
          '<details data-dock-span><summary>查看微调距离与持瓶接触</summary>'+
          verifiedTable(['路点','采样数','移动 mm','到位误差 mm','持瓶最低力 N'],span.rows.map(u=>row([u.id,u.samples,u.distance_mm.toFixed(2),u.final_mm.toFixed(2),u.contact?u.contact.min_N.toFixed(2):'空手'])))+
          '<small>860 个持瓶采样。记录 '+esc(span.report.slice(0,12))+'。</small></details>'+
          '<details data-marker-contact><summary>查看 10 个零时长路点的补测</summary>'+
          '<p>5 次空手，5 次持瓶。读数来自路点登记时刻，不能证明全程稳定抓持。补测前后 '+extra.identical+' 组轨迹数组完全一致。原评分与历史记录均保留。</p>'+
          verifiedTable(['路点','物理步','手臂','左指 / 右指 N','间隔步数'],extra.rows.map(q=>row([q.id,q.tick,q.hold?q.hold.arm:'双臂空手',q.hold?q.hold.force.map(y=>y.toFixed(2)).join(' / '):'均为 0',q.gap])))+
          '<small>间隔从主移动结束算到路点登记。补测记录 '+esc(extra.report.slice(0,12))+'。</small></details>'+
          '<details><summary>历史参考和旧路径的失败原因</summary>'+
          '<p>无扰动复测中，调整起步和退手路径后，碰撞、物体位移、门角及逐步检查均通过。历史参考止于第 28 步，10 个零时长路点没有单独的接触记录。整条轨迹未入训。</p>'+
          '<p>开发初态 10001 下，第 26 步取瓶三次碰门，均超过 10 N。调整停车点后第 28 步放瓶成功，第 33 步抓门把手失败。</p>'+
          verifiedTable(['条件','第 26 步峰值','首个操作失败'],[...a.swing.rows,a.park].map((q,i)=>row([['扰动','无扰动','扰动改道','调整停车点'][i],q.peak.toFixed(1)+' N',q.first||'无'])))+
          '<p data-arrival-offset>开发初态第 26 步结束时，柜门角为 '+a.correction.angles.k26_end.toFixed(2)+'°。与原停车方案相比，实测到站位置沿 X、Y 分别偏移 '+a.correction.offset[0].toFixed(2)+' 和 '+a.correction.offset[1].toFixed(2)+' 毫米。</p>'+
          '</details><details><summary>逐个核对路点与持物记录</summary>'+
          verifiedTable(['路点','最大偏差 mm','最大偏航 °','前段持物'],z.rows.map(q=>row([q.id,q.peak_mm.toFixed(2),q.peak_yaw.toFixed(2),q.carried_contact?'有接触':'空手'])))+
          '<p>偏差取到站至记录路点之间的最大值。5 段持物接触窗口均在路点前结束。</p></details>'+
          '<details><summary>查看前两版的失败记录</summary>'+
          verifiedTable(['步骤','首版问题','测量'],[row(['首次移动','研杵位移',r.pestle+' mm']),...r.link_events.map(([k,v])=>row([k,k==='k39'?'连杆碰门':'掌部碰门',v.toFixed(1)+' N']))])+
          '<p>第二版第 42 步碰门峰值降至 0 N，第 39 步仍为 73.2 N。上限 10 N。</p></details>',z.report);
      }
      if(key==='split/A12_swap_beaker_b50_2'){
        const d=a.population,proof=a.swap_proof;
        const names={population:'裁去远端设备',surfaces:'保留碰撞体',shelves:'补回货架',bindings:'补全材质引用'};
        return section('换杯 · '+proof.length+' 个开发初态的物理记录一致',
          '<p>每个初态均分别运行全室与子场景。两路相机的拍摄时刻和位姿一致。裁剪画面只完成了 24001 的抽查，整段待核验。</p>'+
          '<details><summary>查看五个初态和四种裁剪方式</summary>'+
          verifiedTable(['初态','物理步','双视角时刻','全室图像','裁剪图像'],proof.map(q=>row([q.seed,q.ticks.toLocaleString('zh-CN'),q.timestamps.toLocaleString('zh-CN'),q.control?q.frames.toLocaleString('zh-CN')+' 张':'待核验','待核验'])))+
          '<p>初态 24001。补回瓶盖材质所在分支后，子场景与全室各运行 9,973 步，动作、关节、连杆和物体位姿逐项相同。双视角的连续画面待核验。</p>'+
          '<h4>裁剪范围对照</h4>'+verifiedTable(['保留范围','碰撞体','总步数','首个关节差异'],d.map(r=>row([names[r.key],r.geometry.toLocaleString('zh-CN'),r.ticks.toLocaleString('zh-CN'),r.first==null?'无':r.first.toLocaleString('zh-CN')])))+
          '<p>各组都通过 7 项原生检查。上述四组对照只看 24001。尚未确认裁剪画面等价，未计入训练。</p></details>'+
          '<details data-sparse-qa><summary>抽帧对照 64 / 64 · 与连续原片对照 53 / 64</summary>'+
          '<p>8 段动作各取 4 个时刻，每个时刻核对头部和腕部两路。使用相同抽帧时刻，完整场景和子场景共 64 张均达标。将完整场景抽帧与原始连续录像比，11 张未达标。两边都连续渲染后再核验。</p>'+
          '<p>要求峰值信噪比至少 24 dB，结构相似度至少 0.85。以下为未通过的完整场景自身对照。</p>'+
          verifiedTable(['阶段','物理步','视角','峰值信噪比','结构相似度'],a.sparse.rows.filter(x=>!x.anchor_ok).map(x=>row([x.step,x.tick,x.view==='wrist'?'腕部':'头部',x.anchor_psnr.toFixed(2),x.anchor_ssim.toFixed(3)])))+
          '<small>连续对照登记 '+esc(a.sparse.plan.slice(0,12))+'</small></details>',d[d.length-1].sha);
      }
      if(key==='train/A12_b50_3_setup'){
        const d=a.response;
        const diff=(r,k)=>r.base[k].toFixed(3)+' → '+r.new[k].toFixed(3);
        return section('轮组专项 · 轮速更准，转向角误差增大',
          '<p>DP 和 Flow 各训练 5,400 步。对照用 5 条训练轨迹，轮组专项用 8 条，均用同样 2 条开发轨迹。表内为平均绝对误差，越小越好。这里只比较离线动作预测。</p>'+
          '<details><summary>逐个查看两种策略的动作误差</summary>'+verifiedTable(['模型与初态','轮速 rad/s','转向 rad'],d.folds.map(r=>row([(r.method==='dp'?'DP':'Flow')+' '+r.seed,diff(r,'wheel_rad_s'),diff(r,'steer_rad')])))+
          '</details><details><summary>为什么还要做闭环评测</summary><p>取前 200 次决策，按目标轮速计算转角。使用示范的观测与使用此前偏航的 DP 观测，结果差异很大。下表只做指令复算，不代表底盘实际转了这些角度。</p>'+
          verifiedTable(['模型','示范输入','偏航输入'],d.folds.filter(r=>r.seed===21211).map(r=>row([name(r.method),...r.yaw.map(n=>n.toFixed(1)+'°')])))+'</details>',d.plan);
      }
      if(key==='eval/A12_b50_3_setup'){
        return section('摆杯 · 两种策略都未到达天平',
          '<p>同一开发初态 21211，各运行 2,700 次决策、读取 5,400 张画面。首次移动未到站，仍缺独立评测。</p>'+
          '<details><summary>三次原生运行的到站误差</summary>'+verifiedTable(['策略','到站误差 m','朝向误差 °'],a.routes.map(r=>row([name(r.method),r.metres.toFixed(3),r.degrees.toFixed(2)])))+
          '<p>修正轮速并约束四轮指令后的 DP 仍未到站，最终距离 '+a.response.grades.corrected.pos_err_m.toFixed(3)+' 米，朝向误差 '+a.response.grades.corrected.yaw_err_deg.toFixed(2)+'°。</p></details>'+
          '<details><summary>前 200 次决策转了多少</summary>'+
          verifiedTable(['控制器','指令推算','实际转角'],a.response.start.map((r,i)=>row([['示范','原 DP','修正 DP'][i],r.ideal_deg.toFixed(2)+'°',r.turn_deg.toFixed(2)+'°'])))+
          '<p>实测角度来自底盘姿态。指令推算假设车轮理想滚动。负值表示顺时针。</p></details>',a.response.report);
      }
      if(key==='collect/A3_dissolve_mix_pH'){
        const q=a.a3,cap=a.cap_exit,n=a.new_carry;
        const test=a.carry_latest;
        const latest=a.mix_review,mix=a.mix_native,place=mix.rows.at(-1).placement;
        const names={move_to:'移动',pick_top:'上方抓取',pick_side:'侧向抓取',uncap_hold:'开盖',recap_hold:'回盖',place:'放置',pour:'倾倒',state:'写入状态'};
        return section('溶解混合 · 训练组 1 / 20 通过原生检查',
          '<p data-mix-native>初态 '+mix.seed+' 完成 19 步。含移动在内的 26 项机器人操作全部通过，另有 1 项仿真状态。第 36 步的 pH 4.0 由程序写入，未做探头测量。</p>'+
          '<p>最后放瓶偏差 '+place.seat_mm.toFixed(1)+' 毫米。松手后 '+place.ticks+' 个物理步均有支撑力，中位数 '+place.support.toFixed(3)+' N。开发组 0 / 5。最后一条 31105 在开盖时瓶盖偏移。成功率栏只统计独立模型评测。</p>'+
          '<p data-mix-return>开发初态 31026 已走完 19 步。第一次放瓶时手掌碰到邻瓶，峰值 13.7 N。调整手腕朝向后，碰撞峰值降至 0 N，7 项检查全部通过。两次沿用相同初态，单列复测，不计训练和独立评测。</p>'+
          '<details data-seating-proof><summary>放瓶前后 · 对照 74,735 个相同物理采样后的变化</summary>'+
          verifiedTable(['方案','手掌碰撞 N','落位误差 mm','邻瓶位移 mm','支撑力 N','支撑采样'],a.mix_turn.rows.map((x,i)=>row([i?'调整朝向':'原路径',x.collision.toFixed(1),x.xy_mm.toFixed(1),x.neighbor_max_mm.toFixed(4),x.support.toFixed(3),x.reporting])))+
          '<small>同初态对照 '+esc(a.mix_turn.report.slice(0,12))+'。</small></details>'+
          '<details data-additional-mix><summary>补采开发组 · 两条在 s35u 持瓶搬运前中止</summary>'+
          '<p>两条都在开盖位的路径规划中断。31202 在上一步抓取时还有 5.1 毫米滑移，超过 5 毫米上限。两条均已排除。</p>'+
          verifiedTable(['初态','抓取滑移 mm','规划关节跳变 rad','记录'],a.additional_mix.map(q=>row([q.seed,q.drift.toFixed(1),q.jump.toFixed(3),q.result.slice(0,12)])))+'</details>'+
          '<p data-render-stop>31125 首次渲染中断。已存 '+a.mix_retry.images.toLocaleString('en-US')+' 张，逐帧记录只覆盖 '+a.mix_retry.frame_events.toLocaleString('en-US')+' 张。中断批次入训 0 张。重新渲染的 19,316 对画面已通过检查。</p>'+
          '<details data-mix-pours><summary>查看 4 次仿真倾倒</summary>'+
          verifiedTable(['步骤','源 → 目标','倒入 mL','溢出步数','滑移 mm'],mix.rows.filter(x=>x.dose).map(x=>row([x.id,x.dose.source+' → '+x.dose.dest,x.dose.volume,x.dose.spill,x.dose.slip.toFixed(1)])))+'</details>'+
          '<details data-mix-steps><summary>逐项核对 27 条记录和相机计划</summary>'+
          '<p>状态和指令已对齐。双视角已覆盖 '+mix.observations.toLocaleString('zh-CN')+' 个时刻，生成 '+mix.actions.toLocaleString('zh-CN')+' 次动作转换。第 27 步移动时切换至 1 号臂腕相机。单轨迹开发训练已完成。</p>'+
          verifiedTable(['步骤','执行内容','工位','腕相机','计划时刻数','检查数'],mix.rows.map(x=>row([x.id,names[x.skill]||x.skill,x.station,x.wrist,x.last-x.first+1,x.checks])))+
          '<small>记录 '+esc(mix.report.slice(0,12))+'。时刻按当前步骤开始到下个步骤开始分配，包含停靠微调。</small></details>'+
          '<details data-previous-mix><summary>单独开发复测 · 31026 曾在最后放瓶失败</summary>'+
          '<p data-mix-recheck>开发初态 31026，'+latest.passed+' / '+latest.total+' 步通过。增加 '+latest.lift.commands+' 个抬升指令后，倾倒的 '+latest.checks+' 项检查通过，倒入 '+latest.volume+' 毫升，瓶子滑移 '+latest.slip.toFixed(1)+' 毫米。回盖完成，最后一步规划出现 '+latest.stop.jump_rad.toFixed(3)+' 弧度的关节跳变，未松手。</p>'+
          '<p>第 36 步使用仿真状态记录 pH。整条开发轨迹未入训。</p>'+
          '<p>上一次复测也使用 31026。取瓶后退 9 厘米，开盖及回位 9 项检查通过。倾倒前工具降至 '+test.min_z.toFixed(3)+' 米，瓶子滑脱，目标杯收到 0 / 2 毫升。</p>'+
          '<details data-lift-timeline><summary>查看 544 个采样点与碰台时刻</summary>'+pourCurve(test)+
          '<p>先在第 '+test.first['15']+' 步测到瓶身相对手掌位移超过 15 毫米，随后手掌在第 '+test.collision+' 步接触台面，峰值 '+test.peak.toFixed(1)+' N。曲线每秒采样 30 次，工具高度由关节指令推算，位移来自实测姿态。</p>'+
          '<p>原路径第五关节转动 '+test.q5.toFixed(2)+' 弧度。新路径通过三组运动学检查，工具最低高度 '+Math.min(...test.lift.map(r=>r.min_z)).toFixed(3)+' 米。该次开发复测未完成。</p></details>'+
          '<p>此前的送瓶试次仍按失败保留。</p>'+
          '<p>开发初态 31026。下移抓点后瓶身抬升 '+n.step34.lift+' 毫米。送瓶时先碰到邻瓶，随后瓶身滑脱，连杆碰台峰值 '+n.step35.peaks[1].peak+' N。</p>'+
          '<details><summary>查看送瓶时序与此前试次</summary>'+
          verifiedTable(['物理步','测量'],[row([n.step35.peaks[0].tick,'掌部碰邻瓶 '+n.step35.peaks[0].peak+' N']),row([n.first_above_5mm.relative,'首次测得瓶身相对手部位移超过 5 mm']),row([n.step35.peaks[1].tick,'连杆碰台 '+n.step35.peaks[1].peak+' N'])])+
          '<p>相对位移每秒采样 30 次，接触力每秒采样 60 次。记录 '+esc(n.report.slice(0,12))+'。</p></details>'+
          '<p>种子 31108，螺纹脱离后的 14 个采样中，瓶盖相对夹爪移动 '+cap.peak.toFixed(2)+' 毫米。同期瓶身移动 '+cap.body.toFixed(3)+' 毫米。8 条通过该步的记录中最大滑移 '+cap.other.toFixed(2)+' 毫米，其中 5 条只有前段记录。</p>'+
          '<p>另一次开发复测中，种子 '+a.s34.seed+' 在第 34 步推移 CA 容器 '+a.s34.moved.toFixed(1)+' 毫米，仍超过 5 毫米上限。未进入训练。</p>'+
          '<p>旧批次 4 条超时。'+Object.entries(q.old).map(([k,v])=>k+' 最后完成 '+esc(v)).join('，')+'。90 分钟内均未取得末态，保留无结果。另登记 20 条训练、5 条开发，时限 '+q.seconds/3600+' 小时，沿用同一动作表和七项检查。首条训练种子 '+q.first+'。</p></details>',mix.report);
      }
      if(key==='train/A6'){
        const z=a.a6;
        return section('研磨 · 4 份训练权重已读回','<p>两条训练轨迹共 10,301 个动作窗口，修正 13 处轮速。四组使用相同的采样顺序，各训练 8,000 步。损失仅在同一模型内比较，不能换算成成功率。</p>'+
         verifiedTable(['模型','输入','前 200 步','末 200 步'],z.rows.map(r=>'<tr><td>'+modelName(r.method)+'</td><td>'+(r.group==='corrected'?'修正轮速':'原始')+'</td><td>'+r.first200.toFixed(4)+'</td><td>'+r.last200.toFixed(4)+'</td></tr>')),z.receipt);
      }
      if(key==='collect/A7'){
        return section('入炉 · 抓取时碰动邻杯','<p>两次都在 s51 停止，均未进入训练。'+a.a7.map(r=>'种子 '+r.seed+' 的 b50_2 烧杯位移为 '+r.moved.toFixed(1)+' 毫米').join('，')+'。</p>',a.a7[1].receipt);
      }
    }
    return '';
  }
  function recentEvidence(t,c,step){
    const campaign=c.verification?.current_activity?.six;
    const q=campaign?.rows.find(r=>r.task===t.id);
    let out='';
    const live=c.verification?.current_activity;
    const oven=live?.furnace_scripts;
    const batch=oven?.records.find(r=>r.task===t.id);
    const aligned=live?.wrist_alignment?.rows.filter(r=>r.task===t.id)||[];
    const totals=k=>aligned.reduce((s,v)=>s+v[k],0).toLocaleString('en-US');
    const wrist=aligned.length?'<p data-wrist-proof>'+aligned.length+' 条轨迹、'+totals('count')+' 个时刻。腕相机跟随操作臂，下表列出每条轨迹的切换次数。相机位置和朝向已对齐，在线图像仍待比对。</p>'+
      '<details><summary>按初态核对腕相机</summary>'+
      verifiedTable(['初态','Arm0','Arm1','换臂次数'],aligned.map(r=>'<tr>'+[r.seed,r.count-r.arm1,r.arm1,r.switches].map(v=>'<td>'+v.toLocaleString('en-US')+'</td>').join('')+'</tr>'))+
      '<small>位姿核对 '+esc(live.wrist_alignment.proof.slice(0,12))+'</small></details>':'';
    if(batch&&['eval','train','collect'].includes(step)){
      const passed=batch.pass_count, fail=batch.claims-passed-batch.missing;
      const summary='脚本已核验 '+batch.claims+' / 20 次，'+passed+' 次通过，'+fail+' 次失败，'+batch.missing+' 次缺测。';
      const evidence=batch.rows.map(r=>{
        const action=r.state!=='PASS'?(r.first==='s51.move'?'前往坩埚工位失败':r.code==='LIFT_SLIP'?(r.peak?'s78 抬起打滑，碰撞峰值 '+r.peak+' N':'s51 抬起打滑，手内位移超过 5 mm'):
          r.base_missing?'s72 缺底盘移动证据'+(r.drift?'，放置偏差也超限':''):(r.excess?.length?r.excess.map(z=>z[0]+' 碰撞 '+z[1]+' N').join('、'):r.first?(r.first+' · '+(r.code||'检查失败')):r.drift?'手内位移或放置偏差超限':'未取得完整记录')):
           r.peaks?'设定和启动按键峰值 '+r.peaks.join('、')+' N，接触 '+r.contacts.join('、')+' 步':'落点偏差 '+r.mm+' mm，倾角 '+r.tilt+'°';
        const values=[r.ordinal+' · '+r.seed,{PASS:'通过',FAIL:'失败',NO_RESULT:'缺测'}[r.state],action,r.closed==null?'—':r.closed+'°'];
        return '<tr>'+values.map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>';
      });
      const proof=t.id==='A8'&&live.furnace_fit;
      const panel=step==='train'?(proof?'训练完成':'训练计划'):step==='eval'?'独立评测':'采集复核';
      const preflight=proof&&live.cold_control?.verified?live.cold_control:null;
      const message=step==='eval'?(preflight?(live.cold_scores.done?'两种模型均已达到停止条件。':'尚未取得两种模型的最终成功率。')+'DP 第 1 次和 Flow 第 1 次从相同初态出发，均完成移动，在第 72 步抓门时用尽 7,500 次决策。要求双指各施力至少 5 N 并维持 30 步，最长连续达标均为 0 步。':'DP 和 Flow Matching 均待测，当前没有模型成功率。'):
        step==='train'?(proof?'4 条训练轨迹、2 条开发轨迹。DP 和 Flow Matching 在 19,726 个可用窗口中按相同顺序采样，各训练 8,000 步。':'20 次脚本已核验。待双视角数据核齐，DP 和 Flow Matching 将各训练 '+oven.steps.toLocaleString('en-US')+' 步。'):'脚本试次和训练数据分开登记。';
      out='<section class="rule" data-furnace-script="'+esc(t.id)+'"><h3>'+panel+' · '+(t.id==='A7'?'入炉':'冷却取出')+'</h3>'+
         '<p>'+message+'</p>'+(preflight&&step==='eval'?coldTrials(live.cold_scores)+'<p data-dp-seven>第 7 组 DP 抓门未通过，距门把最近 153.32 mm，持续接触 0 步。登记 '+esc(live.cold_scores.seventh.slice(0,12))+'。</p>':'')+'<p>'+summary+'</p>'+
         (preflight&&step==='eval'?'<p data-cold-block>相机复核通过 · 通用、切臂各 8 / 8。首次切臂检查时，s87 腕部画面偏暗。按原时序加入此前 24 帧后，峰值信噪比从 21.12 dB 升至 '+preflight.verified.at(-1).psnr.toFixed(2)+' dB。</p>'+
          '<details data-camera-history><summary>对比同一时刻的 8 组画面指标</summary><p>仅使用训练轨迹 81015 校验相机。模型看不到校验帧。每组画面均要求 PSNR 达到 24 dB 且 SSIM 达到 0.85。</p>'+
          verifiedTable(['步骤','相机','首次 dB','复核 dB','首次 SSIM','复核 SSIM'],preflight.verified.map((r,j)=>{
             const old=preflight.rows[j];
             return '<tr>'+[r.row,r.view==='wrist'?'腕部':'头部',old.psnr.toFixed(2),r.psnr.toFixed(2),old.ssim.toFixed(3),r.ssim.toFixed(3)].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>';
          }))+ '<small>首次 '+esc(preflight.proof.slice(0,12))+' · 复核 '+esc(preflight.proof2.slice(0,12))+' · 首次执行登记 '+esc(preflight.first.proof.slice(0,12))+'</small></details>':'')+
         (step==='eval'?'<details><summary>核对脚本结果与关门角度</summary>'+
         verifiedTable(['序号 · 初态','脚本','现场记录','关门'],evidence)+
         '<small>脚本登记 '+esc(oven.registration.slice(0,12))+' · 复核 '+esc(oven.proof.slice(0,12))+' · 模型评测登记 '+esc(batch.precommit.slice(0,12))+'</small></details>':'')+
         (proof&&step==='train'?'<details data-a8-fit><summary>开发集误差 · 2,474 个评估窗口</summary>'+
           '<p>9,892 个开发窗口按步长 4 评估。手臂和夹爪列为平均绝对误差。静止列为维持当前臂关节位置时的误差。</p>'+
           verifiedTable(['模型','初态','窗口','手臂 mrad','夹爪 mm','静止 mrad','权重'],proof.models.flatMap(m=>m.records.map(r=>
             '<tr>'+[m.method==='dp'?'DP':'Flow Matching',r.seed,r.windows,r.model.arm_mrad.toFixed(3),r.model.finger_mm.toFixed(3),r.hold.arm_mrad.toFixed(3),m.checkpoint.slice(0,10)].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>')))+
           '<small>开发误差与独立评测分列。核验记录 '+esc(proof.source.slice(0,12))+'</small></details>':'')+
         (proof&&step==='collect'?'<p data-a8-calibrated>校准机位后，6 条轨迹共 29,666 对画面，缺帧从 76 个时刻降至 0。已按训练输入逐条核对。</p>'+
           '<details><summary>检查每条输入</summary>'+verifiedTable(['初态','用途','画面对数','原缺帧','现缺帧','输入摘要'],proof.pairs.map(r=>
            '<tr>'+[r.seed,r.split==='fit'?'训练':'开发',r.pairs,r.prior_outage,r.new_outage,r.inputs[2].slice(0,10)].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>'))+
           '<small>输入核验 '+esc(proof.verified.slice(0,12))+'</small></details>':'')+
         (step==='collect'?wrist:'')+'</section>';
    }
    if(q&&['collect','train','eval'].includes(step)){
      const states={PASS:'通过',FAIL:'失败',NO_RESULT:'缺测'};
      const view=v=>[v.paired,v.views,v.waiting,v.excluded+v.rejected];
      const lines=rows=>rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>');
      const headline={collect:'本轮数据',train:q.specialist?'专项训练完成':'本轮训练计划',eval:'本轮独立评测'}[step];
      const passed=q.pass_count+' 次通过，'+(q.claims-q.pass_count-q.missing)+' 次失败，'+q.missing+' 次缺测';
      const ca=t.id==='A12_weigh_CA'&&live.citrate_timeout;
      const li=t.id==='A12_weigh_LiOAc'&&live.lithium_place;
      const script=(li?'<p data-li-place>第 14 次在 s13q 放回试剂瓶前停止。计划路径低于安全高度，该步未执行，记为脚本失败。核验 '+esc(li.proof.slice(0,12))+'</p>':'')+(ca?'<p data-trial-timeout>第 14 次在仿真初始化阶段超时，尚未恢复实验起点。按登记记为缺测，保留原编号。核验 '+esc(ca.proof.slice(0,12))+'</p>':'')+'<p>脚本基线已记录 '+q.claims+' / 20 次。'+(q.claims?passed+'。':'')+(q.open?'第 '+q.open.ordinal+' 次进行中。':'')+'</p>';
      const data=verifiedTable(['分组','双视角齐','待画面','待采集结果','已排除'],lines([['训练',...view(q.fit)],['开发',...view(q.dev)]]));
      const why=r=>{
        const z=r.outcome;
        if(!z)return '尚未核验';
        if(r.state==='NO_RESULT')return z.reason||'缺测，原编号保留';
        if(r.state==='PASS')return '7 项通过';
        const names={NO_ROUTE:'路线规划失败',BACK_TO_PICK_FAILED:'返回取瓶位失败',SINGLE_STROKE_WRIST_LIMIT:'手腕超限'};
        const gates={row_ids_match:'步骤不齐',rows_ok_and_code_ok:'执行异常',all_checks_ok:'物理检查未通过',link_collision_ok:'碰撞超限',drift_ok:'漂移超限',door_angle_ok:'柜门角度超限',f4_pass:'复核未通过'};
        const summary=z.checks.map(v=>{
          const messages=z.forces.filter(h=>h.step===v.id).map(h=>{
            const counterpart=h.targets.map(s=>s.type==='balance'?'天平外壳':s.type==='table'?(s.area==='I2_Synthesis'?'合成台':'称量台'):s.name).join('、')||'接触物未识别';
            const arm=h.link.replace(/^Arm([01])\/fr3_link/,'$1 号臂第 ').replace(/^Arm([01])\/fr3_hand$/,'$1 号臂手掌')+(/link[0-9]+$/.test(h.link)?' 节':'');
            const time=h.offset==null?'':h.offset===0?'，夹持开始时':'，夹持'+(h.offset<0?'前':'后')+' '+(Math.abs(h.offset)/120).toFixed(2)+' 秒';
            return arm+'碰到'+counterpart+' '+h.N.toFixed(1)+' N'+time;
          });
          if(v.code!=='OK')messages.push(z.reason||names[v.code]||v.code);
          if(!messages.length)messages.push(...v.failed);
          return v.id+' '+messages.join('，');
        });
        return summary.join('。')||Object.entries(z.gates||{}).filter(x=>!x[1]).map(x=>gates[x[0]]||x[0]).join('、')||'未通过';
      };
      const trace=r=>!r.outcome?'—':r.state==='NO_RESULT'?'缺测':r.outcome.stop?'停在 '+r.outcome.stop:r.outcome.complete?'已跑完':'步骤未齐';
      const training=q.specialist?specialistReview(q):'<p>等 20 次脚本和本轮数据逐条核验后，DP 与 Flow Matching 各自从头训练 8,000 步。每批 32 个窗口，先均匀抽轨迹，再抽起点。开发组不参与更新。</p>';
      const model=q.specialist?'<p>评测权重已锁定，暂无成功率。独立记录核验后更新。</p>':'<p>DP 和 Flow 均未开始本轮独立评测，暂无成功率。</p>';
      const swap=t.id==='A12_swap_beaker_b50_2'&&step==='eval'?c.verification.current_activity.swap_check:null;
      const measured=swap?'<div data-swap-physical><p>换杯评分已锁定。两只杯子分别取放到指定位置后才能去皮。限 '+swap.limit.toLocaleString('en-US')+' 步，动作未完成即超时。第 '+swap.windows.join('、')+' 次检查停止条件。</p>'+
        '<p>用 23 条采集轨迹核对判定，46 次落位的最大偏差 '+Math.max(...swap.placements.map(r=>r.xy_mm)).toFixed(2)+' 毫米。互换目标后，46 次全部被拒绝。这里仅检查评分程序。</p><small>评测登记 '+esc(swap.plan.slice(0,12))+' · 判定复核 '+esc(swap.sensor.slice(0,12))+'</small></div>':'';

      const grinding=t.id==='A6'&&step==='eval'?c.verification.current_activity.grind_check:null;
      const controls=grinding?'<div data-grind-audit><h4>研磨怎么判</h4>'+
        (grinding.extra?'<p>训练候选 60013 的 5,511 对图像对应 5,510 次动作。两路图像在 64 和 256 两种分辨率下均无空帧。凭证 '+esc(grinding.extra.proof.slice(0,12))+'。</p>':'')+
        '<p>依次取杯、倾倒、放杯、研磨 20 圈、放回研杵。确认松手、支撑和物料守恒后，才记录粉末状态。上限 '+grinding.limit.toLocaleString('en-US')+' 次决策，在第 '+grinding.windows.join('、')+' 次检查停止条件。</p>'+
        '<details><summary>评分程序复核 · 15 条原脚本通过，追加检查通过 '+grinding.rows.filter(x=>x.passed).length+' 条</summary>'+
        '<p>用已采集轨迹回放。杯口对准研钵前就倾斜到 75° 的 5 条会在 s46 中止。保留原脚本成绩，回放不计模型得分。</p>'+
        verifiedTable(['初态','提前倾斜步数','追加检查','研钵最大位移 mm','结束位移 mm'],lines(grinding.rows.map(x=>[x.seed,x.early,x.passed?'通过':'停在 s46',x.peak.toFixed(2),x.final.toFixed(2)])))+
        '<p>每秒 120 个物理步。位移来自原轨迹的研磨阶段。研钵是操作对象，4 条轨迹峰值超过 5 毫米，单独列出。</p>'+
        '<small>评测登记 '+esc(grinding.plan.slice(0,12))+' · 复核 '+esc(grinding.review.slice(0,12))+'</small></details></div>':'';
      const w=step==='eval'&&c.verification.current_activity.weigh_review?.[t.id];
      const scale=w?'<div data-scale-report><h4>称量怎么判</h4>'+
        '<p>取瓶、双臂开盖、倾倒、回盖、读数和归位都要通过。目标 '+w.rows[0].amount+' 克。' +
        (t.id==='A12_weigh_LiOAc'?'锂盐还要先把瓶子移到近侧，结束后放回原位。':'')+
        '读数等 1 秒'+(t.id==='A12_weigh_CA'?'':'，去皮再等 0.5 秒')+'。等待时仍由模型控制。上限 '+w.limit.toLocaleString('en-US')+' 次决策。</p>'+
        '<details><summary>核对评分程序 · '+w.rows.length+' 条原生轨迹，追加检查通过 '+w.rows.filter(r=>r.extra).length+' 条</summary>'+
        '<p>这些轨迹来自训练或开发组。原记录缺少天平等待期间的持瓶力，复核时按空杯 40 克计算。结果不计入独立成功率。</p>'+
        (t.id==='A12_weigh_LiOAc'?'<p>23004 的最终质量正确，但出料前有 521 个物理步倾角达到 75° 且瓶口未对准。原始判定保留。</p>':'')+
        verifiedTable(['初态','用途','实际转移 g','读数 g','去皮后 g','可能的出料起点数','追加检查'],lines(w.rows.map(z=>[z.seed,z.role==='fit'?'训练':'开发',z.amount,z.read,z.tare??'无此步',z.possible,z.extra?'通过':'提前倾斜'])))+
        '<p>多个出料起点都能复现记录精度下的转移量，无法确定唯一时刻。</p>'+
        '<small>评测登记 '+esc(w.plan.slice(0,12))+' · 复核 '+esc(w.review.slice(0,12))+'</small></details></div>':'';
      const dev=step==='collect'&&t.id==='A3_dissolve_mix_pH'?c.verification.current_activity.height_dev:null;
      const mix=t.id==='A3_dissolve_mix_pH'&&step==='eval'?c.verification.current_activity.liquid_review:null;
      let liquid='';
      if(mix){
        const labels={s28:'水 → 3 号杯',s29:'水 → 2 号杯',s32:'3 号杯 → 2 号杯',s35:'氨水 → 2 号杯'};
        const rows=mix.groups.flatMap(g=>g.items.map(p=>[g.seed+' · '+(g.split==='training'?'训练':'开发'),p.id+' '+labels[p.id],p.ml+' mL',p.active+' 步',p.early? p.early+' 步':'无',p.tilt.toFixed(2)+'°']));
        const count=rows.filter(q=>q[4]!=='无').length;
        liquid='<div data-liquid-review><h4>混合判分复核 · 不计入模型成绩</h4><p>3 条轨迹的 12 次转移量与记录一致。'+count+' 次在对准前倾角已达到 75°。在线评测遇到这一情况会判失败。原脚本只在指定倾倒阶段检查，原成绩保留。</p>'+
          '<p>最终体积 35.5 mL。pH 4 由仿真写入，未使用探头。原始记录缺少状态切换时的夹持力，在线评测另查这 12 步。</p>'+
          '<details><summary>逐次核对倾角和转移量</summary>'+
          verifiedTable(['初态','路径','转移量','转移时长','提前倾斜','峰值倾角'],lines(rows))+
          '<p>每秒 120 个物理步。将目标杯横移 15 厘米再复算，12 次转移量都为 0。两类瓶盖共核对 6 组开盖和回盖。</p>'+
          '<p>独立评测上限为 '+mix.horizon.toLocaleString('en-US')+' 次决策，按第 '+mix.windows.join('、')+' 次试验分别检查是否停止。六组任务共 '+mix.roster+' 个独立初态。</p>'+
          wrist+'<small>评测登记 '+esc(mix.plan.slice(0,12))+' · 原登记 '+esc(mix.previous.slice(0,12))+' · 复核记录 '+esc(mix.proof.slice(0,12))+'</small></details></div>';
      }
      const routes=dev?'<div data-height-routes><h4>开发集取瓶路线复测</h4><p>按取瓶高度选择路径。两条调试轨迹均通过七项检查，仅用于开发。新一批登记 5 条开发和 20 条训练。</p>'+
        verifiedTable(['初态','路线','动作转换','记录'],lines(dev.map(z=>[z.seed,z.seed===31026?'低位':'高位',z.transitions.toLocaleString('en-US'),z.receipt.slice(0,10)])))+'</div>':'';
      out='<section class="rule" data-six-step="'+step+'"><h3>'+headline+' · '+esc(q.start)+' → '+esc(q.station)+'</h3>'+
        (step==='collect'?'<p>双视角已配齐 '+q.fit.paired+' 条训练、'+q.dev.paired+' 条开发，另有 '+(q.fit.views+q.dev.views)+' 条待画面。</p>':step==='train'?q.specialist?'<p>专项训练完成 · DP 与 Flow 各 8,000 步。'+(q.specialist.dev?'开发窗口已复算。':'缺开发轨迹。')+'</p>':'<p>待核验数据和 20 份脚本结果。DP 和 Flow 各计划训练 8,000 步。</p>':script+model)+
        '<details><summary>查看分组、初态与记录</summary>'+measured+controls+scale+routes+liquid+(step==='train'?training:'')+(step==='eval'?'':data+script)+'<p>实际起点 '+esc(q.start)+'，首个操作站 '+esc(q.station)+'。共 '+q.steps+' 个任务步骤。两个模型按同一顺序使用相同初态。脚本不计模型分。</p>'+
        (q.rows.length?'<div data-script-outcomes><p>每个初态只计一次。启动次数包含初态恢复前的重启。跑完所有动作后仍须核对 7 项检查。碰撞上限 10 N，时间相对本次抓取的稳定夹持起点。</p>'+
          verifiedTable(['序号','初态','脚本','执行进度','验收明细','启动次数','记录'],lines(q.rows.map(r=>[r.ordinal,r.seed,states[r.state],trace(r),why(r),r.attempts,r.receipt.slice(0,10)])))+
          '<small>逐次复核 '+esc(campaign.script_proof.slice(0,12))+'</small></div>':'')+
        '<small>计划 '+esc(campaign.method.slice(0,12))+' · 记录 '+esc(campaign.proof.slice(0,12))+'</small></details></section>';
    }
    const fresh=live?.paired_fit;
    if(fresh&&fresh.task===t.id&&['collect','train','eval'].includes(step)){
      const mix=t.id==='A3_dissolve_mix_pH';
      const source=mix?'31125 单条轨迹，19,316 对画面、19,315 次动作转换。总览和腕相机在原图与 64 像素输入中均无空帧。':'6 个入口，21 条训练与 6 条开发轨迹。36,410 个训练窗口包含回盖和动作衔接。';
      const summary=mix?'仅有一个训练初态，缺少独立开发轨迹。':'6 条独立开发轨迹共 2,493 个预测窗口。手臂误差越小越好。';
      const title={collect:'已核验训练输入',train:mix?'单轨迹开发训练完成':'倾倒专项训练完成',eval:'模型闭环成功率待测'}[step];
      const cols=['模型','训练步数',...(mix?[]:['手臂 mrad','手指 mm']),'权重摘要'];
      const rows=fresh.methods.map(z=>'<tr>'+[z.method==='dp'?'DP':'Flow Matching',z.steps.toLocaleString('en-US'),...(mix?[]:[z.arm.toFixed(3),z.finger.toFixed(4)]),z.weight.slice(0,10)].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>');
      out='<section class="rule" data-new-fit="'+esc(step)+'"><h3>'+title+'</h3><p>'+source+'</p>'+
        (step==='train'?'<p>'+summary+'</p>'+verifiedTable(cols,rows)+(mix?'':'<small>保持原位的手臂误差为 '+fresh.methods[0].hold.toFixed(3)+' mrad。</small>'):
        step==='eval'?'<p>双模型各完成 8,000 步训练。开发训练与脚本都不计入成功率。</p>':'')+
        '<small>输入 '+esc(fresh.inputs.slice(0,12))+' · 训练 '+esc(fresh.proof.slice(0,12))+'</small></section>'+out;
    }
    if(c.plant==='FC35'&&live?.pour_development&&t.id==='A4'&&['train','eval'].includes(step)){
      const q=live.pour_development,d=q.liquid,train=step==='train';
      const rows=q.fit.map(r=>'<tr>'+[r.method==='dp'?'DP':'Flow Matching',r.previous.arm_mrad.toFixed(3),r.current.arm_mrad.toFixed(3),r.current.finger_mm.toFixed(4),r.weight.slice(0,10)].map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>');
      const trainInfo='<p>同样的 21 条示范，各训练 8,000 步。加入当前操作和已执行时间，训练时给关节读数加轻微扰动。6 条开发轨迹的 2,493 个窗口上，两项手臂误差都升高。</p>'+
        verifiedTable(['模型','原版 mrad','计时版 mrad','计时版手指 mm','计时版权重'],rows)+
        '<small>手臂为 14 个关节的平均绝对误差。采样顺序和噪声逐项一致。复算 '+esc(q.proof.slice(0,12))+'</small>';
      const sp=live.lift_specialist;
      const label=m=>m==='dp'?'DP':'Flow Matching';
      const list=cells=>'<tr>'+cells.map(d=>'<td>'+esc(String(d))+'</td>').join('')+'</tr>';
      const liftSummary=sp.records.map(r=>list([label(r.method),...['original','clock','unconditional','initial_only','predicted'].map(k=>r.aggregates[k].toFixed(3))]));
      const physical=sp.controls.map(r=>list([(r.clock?'计时版 ':'原版 ')+label(r.method),r.elevation.toFixed(1)+' mm',
         r.clock?'未倾倒':r.liquid.peak_deg.toFixed(2)+'°',r.clock?'—':r.liquid.amount_ml+' / 30 mL',
         r.pairs.toLocaleString('en-US'),r.targets.toLocaleString('en-US'),r.proof.slice(0,10)]));
      const evalInfo='<p>同一初态下，脚本完成 30 mL 转移。两种原版都进入倾倒，转移 0 mL。计时版均未抬到要求高度，未进入倾倒。</p>'+
        verifiedTable(['模型','抬高','最大倾角','转移量','画面对数','控制步','核验记录'],physical)+
        '<p data-lift-control>抬瓶专项 DP 通过抬瓶，转移 0 / 30 mL。最大倾角 '+live.water_handoff.liquid.peak_deg.toFixed(2)+'°，瓶口边缘最近偏差 '+live.water_handoff.liquid.min_lip_xy_mm.toFixed(2)+' mm。复算 '+live.water_handoff.controls.toLocaleString('en-US')+' 次决策。</p>'+
        '<p>原版 DP 有 4 个物理步达到 75°，但瓶口偏离杯心约 34 cm。原版 Flow Matching 的倾角不足 75°，最小边缘偏差 '+d.min_lip_xy_mm.toFixed(2)+' mm，限值 15.6 mm。</p>'+
        '<small>初态 '+q.seed+' · 4 组开发回放的输入与动作均已复算。各模型都未执行回盖和放回。</small>';
      const liftInfo='<p>抬瓶专项使用 21 条示范的 999 个时刻，每种模型训练 4,000 步。模型预测相对起点的机械臂位移，执行时按实测关节角和双视角更新。</p>'+
        verifiedTable(['模型','原版','计时版','平均动作','只给初态','专项'],liftSummary)+
        '<p>6 条开发轨迹共 283 帧，表中为 7 个关节当前指令的平均绝对误差，单位为毫弧度，越低越好。只给初态时，用起始观测代替后续观测。持续反馈的收益尚不明确。</p>'+
        '<small>专项核验 '+esc(sp.proof.slice(0,12))+' · 以下为原版和计时版的整段误差，计算范围不同。</small>';
      const stop=live.water_handoff;
      const gate='<p data-seen-gate>训练初态复测覆盖 6 个入口。原版 Flow Matching 首次复测转移 0 mL，最大倾角 '+stop.known.liquid.peak_deg.toFixed(2)+'°。第 2 次触发双臂间距保护，已记失败。停止前的 1,003 次决策通过复算，末步实测状态缺失。原版两种模型各需通过至少 6 / 8 才能独立评测。</p>';
      const summary=train?'抬瓶专项与整段训练 · 查看误差对照':'开发试次 · 原版转移 0 / 30 mL，计时版抬瓶失败';
      out=out.replace('</section>',(train?'':gate)+'<details data-water-clock="'+step+'"><summary>'+summary+'</summary>'+(train?liftInfo+trainInfo:evalInfo)+'</details></section>');
    }
    if(live?.cabinet_test&&t.id==='A0'&&step==='eval'){
      const rec=live.cabinet_test;
      const info=trialFacts(rec.script);
      const rows=rec.script.map(q=>{
        const check=q.terminal==null?'—':q.terminal?'通过':'失败';
        const show=q.state==='FAIL'&&q.terminal?'终态通过，过程失败':caseStatus(q.state);
        return '<tr>'+[q.ordinal,q.seed,show,q.command??'—',q.records??'—',q.step||'—',q.peak==null?'—':q.peak.toFixed(1)+' N',check,q.receipt?.slice(0,10)||'—'].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>';
      });
      out='<section class="rule" data-cabinet-script><h3>独立脚本 · 已复核 '+info.closed+' / 20 次，'+info.wins+' 次通过</h3>'+
        '<p data-cabinet-closed>失败 '+info.failed+' 次，缺测 '+info.lost+' 次。第 '+rec.terminal_only.join('、')+' 次终态合格，但操作过程未通过。第 12 次缺少可评分结果。脚本与模型分别统计。</p>'+
        (live.cabinet_checks?'<p data-cabinet-control>双模型评测已登记。参考轨迹的 24,402 帧、59 个状态通道与 97,604 个动作步均已核对，覆盖 6 次切腕。等待双视角采集和双模型训练。登记 '+live.cabinet_checks.proof.slice(0,12)+'</p>':'')+
        '<p>首个工位 '+esc(rec.station)+'，初始快照无工位名。第 1 次在 k20 时瓶底距支撑面 9.4 mm，超过 4 mm，未松手。第 2、3 次终态合格，但分别在 k30、k32 发生碰撞，峰值 153.9 N、13.5 N，超过 10 N。</p>'+
        '<details><summary>查看全部 20 个初态与终态核验</summary><p>共 '+info.failed+' 次失败，'+info.lost+' 次缺测，'+info.pending+' 次待回读。必须同时满足 44 个操作、70 条过程记录、5 瓶落点和两扇门的角度要求。仅评估 cab_v4 柜体布局。</p>'+
        verifiedTable(['序号','初态','脚本','操作数','记录数','异常步骤','接触峰值','终态','核验记录'],rows)+
        '<small>登记 '+esc(rec.registration.slice(0,12))+' · 终审 '+esc(rec.summary.slice(0,12))+'</small></details></section>'+out;
    }
    if(live?.cabinet_test&&t.id==='A0'&&step==='train'){
      const rec=live.cabinet_test;
      out='<section class="rule" data-cabinet-plan><h3>试剂柜 · 训练方案已登记</h3><p>20 次独立脚本已复核。25 条候选中已有 '+rec.intake.filter(x=>x.paired).length+' 条通过双视角核验。10007–10026 仅供训练，10002–10006 只做开发验证，10001 只校验相机。</p><p>DP 与 Flow Matching 各计划训练 8,000 步，每批 32 个窗口。先等概率抽取轨迹，再抽时刻。取两帧头部、腕部画面与机器人状态，预测后续 32 个控制时刻。</p><small>训练登记 '+esc(rec.recipe.slice(0,12))+'</small></section>'+out;
    }
    if(live?.retrieve_five&&t.id==='A2'&&['train','eval','collect'].includes(step)){
      const r=live.retrieve_five;
      const draw=Object.entries(r.draws).map(([tag,q])=>'<tr>'+[q.entry,tag,q.windows,q.draws.toLocaleString('en-US'),(q.draws/2016).toFixed(2)+'%'].map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>');
      const losses=['dp','flow'].flatMap(m=>Object.entries(r.rows[m]).map(([tag,q])=>{
        const metric=q.values.pair;
        return '<tr>'+[m==='dp'?'DP':'Flow',q.entry,q.windows,metric.arm_mrad.toFixed(2),metric.finger_mm.toFixed(3),metric.hits+' / '+metric.closing,metric.false_positive].map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>';
      }));
      const table=step==='eval'?verifiedTable(['模型','入口','窗口','手臂 mrad','夹爪 mm','命中闭合','误报'],losses):verifiedTable(['入口','轨迹','窗口','抽样','占比'],draw);
      const message=step==='collect'?'补齐 R1 的 455 对双视角画面后，5 个取瓶入口各有 1 条训练轨迹。另留 3 条开发轨迹，覆盖 R2、R3、R5。':step==='train'?'DP 与 Flow 各训练 4,200 步。每批 48 个窗口，先等概率选入口，再选时刻。两组实际抽样均与预先复算的 201,600 次顺序一致。':'每种模型在 260 个开发窗口中识别出 11 / 13 次闭合，各误报 2 次。独立成功率待测。';
      out='<section class="rule" data-five-entries="'+step+'"><h3>取瓶 · 五入口模型</h3><p>'+message+'</p><details><summary>'+(step==='eval'?'开发集误差与夹爪闭合':'训练轨迹和抽样比例')+'</summary>'+table+'<p>输入为连续两帧全景、腕部画面及机器人状态，预测双臂与夹爪未来 8 步的位置变化。R1、R4 缺少单独的开发验证轨迹。</p><small>复核 '+esc(r.proof.slice(0,12))+' · DP '+esc(r.weights.dp.slice(0,12))+' · Flow '+esc(r.weights.flow.slice(0,12))+'</small></details></section>'+out;
    }
    if(live?.water_steps&&t.id==='A4'&&step==='eval'){
      const x=live.water_steps;
      out='<section class="rule" data-pour-stages><h3>水瓶开发闭环 · 抬瓶与倾倒</h3><p>同一开发初态，两种专项模型都用 37 次决策通过抬瓶。</p>'+verifiedTable(['专项模型','抬瓶','倾倒','终值'],['<tr><td>DP</td><td>通过</td><td>偏离杯口</td><td>0 / 30 mL</td></tr>','<tr><td>Flow</td><td>通过</td><td>双臂间距中断</td><td>缺测</td></tr>'])+'<details><summary>Flow 中断记录与原版复测</summary><p>Flow 共 '+x.controls+' 次双视角决策，'+x.targets+' 个控制目标。液量最后记录为第 '+x.ledger+' 步的 0 mL，第 '+x.stop+' 步缺少实测状态。保留失败。</p><p>原版 Flow 的第 3 次训练初态复测在抬瓶时失败。前 3 次均失败，余下 5 次即使全通过也达不到 6 / 8 的要求。</p><small>DP '+esc(x.dp.slice(0,12))+' · Flow '+esc(x.flow.slice(0,12))+'</small></details></section>'+out;
    }
    const baseline=c.plant==='FC35'&&live?.transport_scripts?.[t.id];
    if(step==='collect'&&live?.side_gaps&&['A6','A7'].includes(t.id)){
      const parts=live.side_gaps.filter(q=>q.task===t.id);
      const total=k=>parts.reduce((n,x)=>n+x[k],0).toLocaleString('zh-CN');
      out='<div class="rule" data-side-legacy><h3>侧向工位 · '+parts.length+' 条旧轨迹待重采</h3><p>按原相机位置检查了 '+total('frames')+' 个观测时刻，其中 '+total('outside')+' 个时刻的源杯中心落在两路视野之外。几何投影仅供定位问题，未计入训练配对。</p></div>'+out;
    }
    if(baseline&&step==='eval'){
      const q=baseline, txt={
        A0:'开发样本打开 004 号柜门至 87.48°，双指最大间隙 0.234 mm。已登记开门、关门各 10 次。第 1 次在控制开始前超时，记为缺测。',
        A1r:'前两次回盖通过。第 3 次在前置倾倒时碰撞，未到达回盖起点。第 4、5 次进入回盖时瓶身和瓶盖均偏转超限。',
        A3:'第 1 次从柜中取出水瓶时碰撞，未到达工作台放瓶起点。',
        A2r:'第 6 次归瓶时手部碰到 004 号门。手指仍握住水瓶，接触峰值 '+live.held_contact.peak.toFixed(2)+' N，超过 10 N 限值。第 10 次放回淀粉瓶时，相邻 R3 瓶倾斜 '+live.neighbor_tilt.maximum.toFixed(2)+'°。第 11 次放回水瓶时，相邻 R4 瓶倾斜 6.53°。两次均超过 5°。',
        A6:'第 1 次取杯时第 5 连杆碰撞，峰值 402.5 N。第 2 次完成 6 步，搅拌器启动至 300 rpm。第 4 次 6 步均完成，但 B 杯倾斜超过 5° 共 '+live.cup_tilt.count+' 个物理步，峰值 '+live.cup_tilt.maximum.toFixed(2)+'°。第 5 次峰值 '+live.tilt_five.maximum.toFixed(2)+'°，超限 '+live.tilt_five.count+' 个物理步。',
        A7:'第 1 次在 S3 运送 B 杯时掉杯。第 2 次通过，目标和实际均为 42.5 mL，528 个物理步未见越界。第 3 次倒入 0 / 42.5 mL，第 4 次没有抓稳杯子。'
      }[t.id];
      const note={A0:'基于操作参数和双指接触核对实际用臂，另存关节设定角和稳定后的实测门角。',
         A1r:'开发初态瓶身和瓶盖的偏航误差分别为 0.53° 和 0.31°，两者均在 5° 以内。',
         A2r:'第 6 次在第 '+live.held_contact.tick+' 个物理步达到峰值，距最后一次双指受力还有 '+(live.held_contact.last-live.held_contact.tick)+' 步。开发样本另有一次门接触，峰值 24.9 N。',
         A3:'水瓶退手指令由 130 mm 缩至 80 mm。4 个开发起点中，指定样本通过，另有 2 个姿态超限、1 个超时。',
         A6:'另一个开发样本在搬运时发生碰撞，接触峰值 121.5 N。',
         A7:'开发样本也在 S3 掉杯。最终体积和放回都需核验。'}[t.id];
      const stateText={PASS:'通过',FAIL:'未通过',NO_RESULT:'缺测',PREFIX_FAIL:'未到达起点',START_STATE_OUT_OF_BOUNDS:'起点超限'};
      const nOK=q.rows.filter(r=>r.state==='PASS').length;
      const lines=q.rows.map(r=>'<tr>'+[r.ordinal,r.seed,stateText[r.state]||r.state,r.last||'—',r.state==='START_STATE_OUT_OF_BOUNDS'?'交接角超限':t.id==='A6'&&[4,5].includes(r.ordinal)?'B 杯倾斜':t.id==='A2r'&&r.ordinal===10?'R3 瓶倾斜':t.id==='A2r'&&r.ordinal===11?'R4 瓶倾斜':r.reason||'—',r.proof.slice(0,10)].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>');
      out='<section class="rule" data-bridge-result="'+esc(t.id)+'"><h3>脚本基线 · 已复核 '+q.rows.length+' / 20 次，'+nOK+' 次通过</h3><p>'+txt+
        (q.frozen_summary?' 其中 '+q.frozen_summary.counts.FAIL+' 次失败、'+q.frozen_summary.counts.NO_RESULT+' 次缺测。总表 '+esc(q.frozen_summary.proof.slice(0,12))+'。':'')+' 正式双模型成功率待测。</p>'+displayAttempt(q.next_attempt)+
        (q.neighbor?'<div data-neighbor-peak><h4>A6.1 · 取 A 杯时 B 杯的倾角</h4>'+
        '<p>第 18 次的 6 个动作都完成了。B 杯一度倾斜超过 5°，随后回正，按最大倾角判为失败。</p>'+
        verifiedTable(['试次','最大倾角','结束倾角','接触峰值 N','脚本结果'],panelCases(q.neighbor.rows,v=>[v.ordinal,v.max_tilt_deg.toFixed(3)+'°',v.final_tilt_deg.toFixed(3)+'°',v.max_contact_N.toFixed(2),stateText[q.rows[v.ordinal-1].state]]))+
        '<small>逐步复核 '+esc(q.neighbor.proof.slice(0,12))+'</small></div>':'')+
        (t.id==='A7'&&live.s3_carry?'<details data-carry-drop><summary>S3 掉杯 · 第 1 次和第 10 次</summary>'+
         '<p>两次都在搬运约 1.17 米后，杯子相对夹爪的位移首次超过 10 mm。双指接触按整个 S3 的采样点统计。</p>'+
         verifiedTable(['序号','首次超限','已搬运','双指接触 / 采样点'],panelCases(live.s3_carry.rows,r=>[r.ordinal,r.seconds.toFixed(3)+' 秒',r.travel_m.toFixed(3)+' 米',r.bilateral+' / '+r.samples]))+
         '<small>核验 '+esc(live.s3_carry.proof.slice(0,12))+'</small></details>':'')+
        (q.timeout_review?'<p data-script-timeout>第 '+q.rows.find(v=>v.proof===q.timeout_review.result).ordinal+' 次在初始化阶段超时，已等待 '+q.timeout_review.elapsed.toLocaleString('en-US')+' 秒。该次缺测，未补跑。</p>':'')+'<details><summary>逐次结果与开发记录</summary><p>'+note+' 开发初态 '+q.seed+' 单列。</p>'+
        (lines.length?verifiedTable(['序号','初态','脚本','结束步骤','状态码','核验记录'],lines):'')+
        (t.id==='A1r'?'<p>上游瓶身扰动限值为 ±10°，交接时瓶身和瓶盖各自相对夹爪的偏角限值为 ±5°。</p>'+verifiedTable(['试次','上游瓶身','交接瓶身','交接瓶盖'],live.grip_angles.rows.map(k=>'<tr>'+[k.ordinal,k.upstream_deg.toFixed(3)+'°',...([0,1].map(i=>k.measurements[i]?k.measurements[i].yaw_deg.toFixed(2)+'°':'未进入'))].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>')):'')+
       '<small>脚本登记 '+esc(q.plan.slice(0,12))+' · 开发记录 '+esc(q.control.slice(0,12))+'</small></details></section>'+out;
    }
    if(c.plant==='C69'&&t.id==='A0'&&step==='collect'&&live?.cabinet_trials){
      const x=live.cabinet_trials;
      const records=x.rows.map(r=>'<tr>'+[r.seed,r.split==='development'?'开发':'训练候选',r.tick,r.force.toFixed(1)+' N',r.proof.slice(0,10)].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>');
      const rows=live.cabinet_test.intake, facts=trialFacts(rows);
      const contents=rows.map(r=>'<tr>'+[r.seed,r.role==='training'?'训练':'开发',caseStatus(r.state),r.records??'—',r.times?.toLocaleString('en-US')||'—',r.state==='PASS'?(r.camera?(r.paired?'通过':'缺帧'):'待核对'):'—',r.reason||'—',r.proof?.slice(0,10)||'—'].map(z=>'<td>'+esc(String(z))+'</td>').join('')+'</tr>');
      out='<section class="rule" data-cabinet-new><h3>试剂柜 · 已核验 '+facts.closed+' / 25 条，'+facts.wins+' 条通过原生检查</h3>'+
        '<p>通过的训练候选 '+rows.filter(r=>r.role==='training'&&r.state==='PASS').length+' 条，开发样本 '+rows.filter(r=>r.role==='development'&&r.state==='PASS').length+' 条。双视角通过 '+rows.filter(r=>r.paired).length+' 条。</p>'+
        '<p>10002、10004、10007 取瓶时 Arm1 第 5 连杆碰到 003 号门。10013 未能求得抬升姿态。10016 的 44 个操作均已执行，k32.move 手中滑移 10.1 mm，超过 10 mm。10006 在仿真启动阶段连续 4 次超时，记为缺测。以上均未进入训练。</p>'+
        '<details><summary>查看 25 条候选的采集与画面状态</summary>'+verifiedTable(['初态','用途','原生','记录','观测时刻','双视角','原因码','核验记录'],contents)+'</details>'+
        '<details><summary>第 26 步的接触时刻与峰值</summary>'+verifiedTable(['初态','用途','物理步','峰值','核验记录'],records)+
        '<p>开发样本 10002 在第 59,534 步碰门，夹爪在第 59,677 步才开始闭合。侧向接近复测中，手部碰门峰值为 '+live.cabinet_plus.peak+' N，已排除。该复测单列。此前补记停靠的 70 / 70 来自单独的参考样本。</p>'+
        '<small>通过记录 '+esc(live.cabinet_plus.receipt.slice(0,12))+' · 登记 '+esc(x.registration.slice(0,12))+' · 时序复核 '+esc(x.clock.slice(0,12))+'</small></details></section>'+out;
    }
    if(live?.pour_approach&&t.id==='A4')out=approachChecks(live.pour_approach,step)+(live.anchored?anchoredComparison(live.anchored,live.pour_approach,step):'')+out;
    if(live?.shelf_panel&&t.id==='A2')out=shelfChecks(live.shelf_panel,step)+out;
    if(live?.independent_inputs?.[t.id]){
      if(t.id==='A4'&&step==='eval')out=waterResult(live.anchored)+out;
      out=entryAudit(live.independent_inputs[t.id],t.id,step,live.opening_scores)+out;
    }
    if(t.id==='A2r'&&step==='eval')out=matchingCases(live?.return_comparison,false)+out;
    if(t.id==='A8'&&step==='eval')out=matchingCases(live?.cold_scores?.reach,true)+out;
    const study=t.id==='A4'&&step==='eval'&&live?.independent_inputs?.A4?.yaw;
    const miss=study&&live.pour_missing;
    const failure=miss?'<section class="pane" data-first-frame><h4>第 1 组 · DP 和 Flow 均缺测</h4>'+
       '<p>提瓶时，两次试验都在等待首帧 '+miss.clock+' 秒后超时。每次收到 0 张输入图像，模型发出 0 条动作，成功率暂时无法计算。</p>'+
       '<p>第 2 组 DP 在 B.h.l 提瓶时也未收到首帧。第 2 组 Flow 提瓶失败，首个控制时刻与原评分规则相差 3 步，正式成绩记为缺测。第 3 组两种模型均在交接后 2 步首次决策，记缺测。</p>'+
       measuredWater(miss.fourth)+starchCheck(miss.third_pair)+
       (live.late_evidence?'<p data-pour-fifth>第 5 组提取维生素 C 瓶时，DP 的控制时序不完整，Flow 的渲染器未能创建设备，等待图像超时。两次均记缺测。记录 '+esc(live.late_evidence.pour.slice(0,12))+'、'+esc(live.late_evidence.flow.slice(0,12))+'。渲染依赖已恢复，两张卡均可识别。设备检查 '+esc(live.late_evidence.dependency.slice(0,12))+'，未重跑原试次。</p>':'')+
       '<details data-lift-alignment><summary>第 2 组 Flow · 提起 '+miss.aligned.measured_mm+' mm，目标 '+miss.aligned.target_mm+' mm</summary>'+
       '<p>第 '+miss.aligned.entry+' 步交接，等待相机同步，第 '+miss.aligned.first+' 步开始控制。收到 '+miss.aligned.audit.views+' 张图像，完成 '+miss.aligned.audit.decisions+' 次决策和 '+miss.aligned.audit.targets+' 步控制。传感器、模型输出和指令复算误差均为 0。</p>'+
       '<p>新组另行核对相机同步，最多允许交接后等待 3 步，此后每 4 步必须有一次决策。保留原评分，禁止重跑补分。</p><small>时序核对 '+esc(miss.aligned.proof.slice(0,12))+' · 新组登记 '+esc(miss.aligned.rule.slice(0,12))+' · DP 启动 '+esc(miss.aligned.next_dp.slice(0,12))+'</small></details>'+
       '<small>初态 '+miss.next_seed+' · DP '+esc(miss.second.slice(0,12))+' · Flow 启动 '+esc(miss.second_flow.slice(0,12))+' · 环境检测 '+esc(miss.test.slice(0,12))+'</small><br>'+
       '<small>初态 '+miss.seed+' · DP '+esc(miss.receipt.slice(0,12))+' · Flow '+esc(miss.flow_missing.slice(0,12))+' · Flow 启动 '+esc(miss.flow.slice(0,12))+'</small></section>':'';
    const rep=step==='eval'&&live?.replication?.task===t.id?replicationProgress({...live.replication,clock:live.pour_support?.recheck}):'';
    return rep+failure+(study?pourStartFigure(study):'')+transportProgress(t.id,step,live)+controlProgress(t.id,step,live)+verifiedIntake(t,c,step,live)+out+acquisitionUpdate(t,c,step)+previousEvidence(t,c,step);
  }
  const retrievalFrames=new Map();
  function pairViews(q,j){
    const x=q.rows[1].images[j],i=x.index;
    const timeline=q.rows.map((r,k)=>['脚本','DP','Flow'][k]+' '+(r.curve[i]?r.curve[i][1].toFixed(1)+' mm':'已结束')).join('　');
    return '<p style="font-variant-numeric:tabular-nums">'+timeline+'</p>'+
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">'+
      q.rows.slice(1).map((r,k)=>{
        const name=k?'Flow Matching':'DP',v=r.images[j];
        return '<div><b>'+name+'</b>'+v.views.map((data,n)=>{
          const label=n?'Arm0 腕部':'头部';
          return '<figure style="margin:6px 0"><img width="256" height="256" style="display:block;width:100%;height:auto;max-width:256px;border-radius:6px" src="data:image/png;base64,'+data+'" alt="'+name+' '+label+' · 物理步 '+v.tick+'"><figcaption>'+label+'</figcaption></figure>';
        }).join('')+'</div>';
      }).join('')+'</div><small>物理步 '+x.tick+' · 第 '+(i+1)+' / 540 次决策</small>';
  }
  const bottleWindows=new Map();
  function bottleOutput(item,tick){
    const a=item.data;
    const parts=item.signals.map((arr,k)=>{
      const r=a.rows[k],d=arr[tick-r.start];
      return (k?'DP ':'脚本 ')+(d==null?'已结束':d.toFixed(2)+' mm');
    });
    return '物理步 '+tick+' · '+((tick-a.rows[1].action)/a.hz).toFixed(2)+' 秒\n'+parts.join('　');
  }
  function fourthDrift(d) {
    if(!d)return '';
    const [s,p,f]=d.rows;
    const fmt=(v,places=2)=>v.toFixed(places);
    const sec=t=>fmt((t-86950)/120,2);
    const peak=Math.ceil(Math.max(s.max_mm,p.max_mm)/5)*5;
    const lo=Math.min(s.start,p.start,f.start),hi=Math.max(s.end,p.end,f.end);
    const x=t=>30+270*(t-lo)/(hi-lo),y=mm=>142-111*mm/peak;
    const curve=(v,color)=>'<polyline fill="none" stroke="'+color+'" stroke-width="1.65" points="'+v.series.map((a,i)=>fmt(x(v.start+i))+','+fmt(y(a))).join(' ')+'"/>';
    const line=(r,tag)=>[tag,r.longest,r.exceeded,fmt(r.max_mm),fmt(r.last_mm),r.detach==null?'未脱开':sec(r.detach)];
    return '<details class="rule" data-fourth-drift><summary>第四组 · 握住了碘液瓶，为什么仍判失败</summary>'+
      '<p>DP 从抓稳到结束，两指始终有接触。瓶身相对夹爪的位移在瓶盖脱开前 '+fmt(p.seconds_lead)+' 秒超过 10 mm，峰值 '+fmt(p.max_mm)+' mm。脚本峰值 '+fmt(s.max_mm)+' mm。</p>'+
      '<svg viewBox="0 0 320 171" role="img" aria-label="第四组持瓶位移，纵轴为毫米，横轴为开盖开始后的秒数" style="display:block;width:100%;max-width:590px;border-radius:9px;margin:10px auto;background:#f4f8fb;font:10px sans-serif;fill:#253b50">'+
      '<text x="6" y="15">mm</text><text x="49" y="15" fill="#007760">━ 脚本</text><text x="113" y="15" fill="#b24218">━ DP</text><text x="162" y="15" fill="#5648ab">━ Flow</text><text x="302" y="15" text-anchor="end">虚线为 DP 脱盖</text>'+
      [0,5,10,15].map(v=>'<text x="23" y="'+(y(v)+3)+'" text-anchor="end">'+v+'</text><path d="M30 '+y(v)+'H300" stroke="'+(v===10?'#b24218':'#c1d1db')+'"/>').join('')+
      curve(s,'#007760')+curve(p,'#b24218')+curve(f,'#5648ab')+
      '<path d="M'+x(p.detach)+' 26V142" stroke="#253b50" stroke-dasharray="3 2"/><circle cx="'+x(p.first_high)+'" cy="'+y(p.series[p.first_high-p.start])+'" r="3" fill="#b24218"/>'+
      [lo,p.detach,hi].map(t=>'<text x="'+x(t)+'" y="158" text-anchor="middle">'+sec(t)+' s</text>').join('')+'</svg>'+
      '<p>时间从开盖动作开始计算。位移以各自抓稳时的相对位置为准。脚本先结束，曲线随之停止。</p>'+
      verifiedTable(['方法','持续受力步数','超限步数','峰值 mm','结束 mm','脱开时间 s'],panelCases([line(s,'脚本'),line(p,'DP'),line(f,'Flow')],v=>v))+
      '<p>持瓶检查共五项。DP 的持续步数、受力占比、平均接触力和最大间距都达标，位移有 '+p.exceeded.toLocaleString('zh-CN')+' 步超限。每秒记录 120 步。</p><p>Flow 持瓶五项达标，首次旋盖时瓶盖接触检查失败。旋盖手双指同时受力 '+d.turn.both_at_1.toLocaleString('zh-CN')+' 步，最长连续 '+d.turn.longest.toLocaleString('zh-CN')+' 步。</p>'+
      '<small>初态 '+d.seed+' · 轨迹复算 '+esc(d.proof.slice(0,12))+'</small></details>';
  }
  function bottlePlot(a){
    if(!a)return '';
    const [s,d,f]=a.rows;
    const lo=d.start,hi=d.end,x=t=>32+266*(t-lo)/(hi-lo),y=mm=>149-8*mm;
    const item={data:a,signals:[s,d].map(r=>r.series.split(',').map(Number)),x};
    bottleWindows.set(a.proof,item);
    const colors=['#007760','#b24218'];
    const targets=[['首次超限',d.first],['峰值',d.maximum],['瓶盖脱开',d.thread],['结束',hi]];
    return '<section data-grip-window="'+a.proof+'" style="max-width:610px;margin:16px auto 12px">'+
      '<h4>第一组 · 水瓶在手中的位移</h4>'+
      '<p>脚本峰值 '+s.peak.toFixed(2)+' mm，全程满足 10 mm 限值。DP 峰值 '+d.peak.toFixed(2)+' mm，超限累计 '+(d.exceeded/a.hz).toFixed(2)+' 秒，结束时回落到 '+d.last.toFixed(2)+' mm。</p>'+
      '<svg role="img" aria-label="DP 在瓶盖脱开前已经超过瓶身位移限值，脚本始终在限值内" viewBox="0 0 320 175" style="display:block;width:100%;border-radius:8px;background:#f6f9fb;font-size:10px;fill:#27384d">'+
      '<text x="9" y="15">mm</text><text x="49" y="15" fill="'+colors[0]+'">━ 脚本</text><text x="115" y="15" fill="'+colors[1]+'">━ DP</text><text x="299" y="15" text-anchor="end">限值 10 mm</text>'+
      [0,5,10,15].map(v=>'<text x="24" text-anchor="end" y="'+(y(v)+3)+'">'+v+'</text><path d="M32 '+y(v)+'H298" stroke="'+(v===10?'#933509':'#cbd5df')+'" '+(v===10?'stroke-dasharray="4 3"':'')+'/>').join('')+
      [10,15,20,25,30,35].map(t=>'<text x="'+x(t*a.hz+d.action)+'" y="165" text-anchor="middle">'+t+'s</text>').join('')+
      item.signals.map((arr,k)=>'<polyline fill="none" stroke-width="1.8" stroke="'+colors[k]+'" points="'+arr.map((v,j)=>x(a.rows[k].start+j).toFixed(2)+','+y(v).toFixed(2)).join(' ')+'"/>').join('')+
      '<line data-held-position x1="'+x(d.maximum)+'" x2="'+x(d.maximum)+'" y1="22" y2="149" stroke="#23364e" stroke-dasharray="3 2"/></svg>'+
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">'+targets.map(([v,t])=>'<button type="button" data-held-step="'+t+'" aria-pressed="'+(t===d.maximum)+'" style="border-radius:6px;padding:5px 10px;min-height:36px;border:1px solid #abc0d1;cursor:pointer;background:'+(t===d.maximum?'#ddedf7':'#fff')+';color:#15364b;font-size:13px">'+v+'</button>').join('')+'</div>'+
      '<output data-held-values style="display:block;white-space:pre-line;color:#1f3648;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums">'+bottleOutput(item,d.maximum)+'</output>'+
      '<p>时间从开盖动作开始计算，曲线从各自建立夹持时开始。DP 首次超限比瓶盖脱开早 '+((d.thread-d.first)/a.hz).toFixed(2)+' 秒。</p>'+
      '<p><strong>Flow Matching 未建立夹持</strong>。左指接触力峰值 '+f.force_max[0].toFixed(2)+' N，右指始终为 0 N。没有可计算位移的夹持窗口。</p>'+
      '<small>初态 '+a.seed+' · 120 Hz · 轨迹凭证 '+a.proof.slice(0,12)+'</small></section>';
  }
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-held-step]');
    if(!btn)return;
    const section=btn.closest('[data-grip-window]'),item=bottleWindows.get(section.dataset.gripWindow);
    const tick=Number(btn.dataset.heldStep),mark=section.querySelector('[data-held-position]');
    section.querySelectorAll('[data-held-step]').forEach(b=>{
      b.setAttribute('aria-pressed',String(b===btn));
      b.style.background=b===btn?'#ddedf7':'#fff';
    });
    ['x1','x2'].forEach(k=>mark.setAttribute(k,item.x(tick)));
    section.querySelector('[data-held-values]').textContent=bottleOutput(item,tick);
  });
  function retrievalPlot(q){
    retrievalFrames.set(q.proof,q);
    const colors=['#086e57','#a63c17','#3054b5'];
    const x=t=>(29+269*(t-13996)/2160).toFixed(2),y=d=>(141-119*d/400).toFixed(2);
    return '<div style="max-width:540px;margin:12px auto 0" data-reach-pair="'+q.proof+'">'+
      '<svg viewBox="0 0 320 166" style="display:block;width:100%;background:#f7fafc;border-radius:8px;fill:#253347;font-size:10px" role="img" aria-label="双指连杆中点至瓶体原点的距离。脚本接近水瓶，两个模型逐渐远离。">'+
      colors.map((c,i)=>'<text x="'+[29,113,185][i]+'" y="14" fill="'+c+'" font-weight="bold">'+['脚本','DP','Flow Matching'][i]+'</text>').join('')+
      [0,100,200,300,400].map(v=>'<path d="M29 '+y(v)+' H298" stroke="#cfd9e3"/><text x="24" y="'+(+y(v)+3)+'" text-anchor="end">'+v+'</text>').join('')+
      [0,3,6,9,12,15,18].map(v=>'<text x="'+x(13996+120*v)+'" y="157" text-anchor="middle">'+v+'s</text>').join('')+
      q.rows.map((r,k)=>'<polyline fill="none" stroke-width="2.1" stroke="'+colors[k]+'" points="'+r.curve.map(([t,d])=>x(t)+','+y(d)).join(' ')+'"/>').join('')+
      '<line data-pick-mark x1="29" x2="29" y1="22" y2="141" stroke="#354866" stroke-dasharray="3 3"/></svg>'+
      '<p>单位为毫米。距离取两指连杆中点到瓶体原点，接触由独立力传感器判定。脚本在 8.5 秒结束，曲线止于实测末帧。</p>'+
      '<label>对照时刻　<select aria-label="取瓶双视角对照时刻" data-pick-time style="font:inherit;padding:5px 8px">'+
      q.rows[1].images.map((v,j)=>'<option value="'+j+'" data-x="'+x(v.tick)+'">'+['开始 · 0 秒','中段 · 9 秒','末次决策 · 17.97 秒'][j]+'</option>').join('')+'</select></label>'+
      '<div data-pick-rgb aria-live="polite">'+pairViews(q,0)+'</div><small>首轮对照 '+q.proof.slice(0,12)+'</small></div>';
  }
  document.addEventListener('change',e=>{
    if(!e.target.matches('[data-pick-time]'))return;
    const box=e.target.closest('[data-reach-pair]'),q=retrievalFrames.get(box.dataset.reachPair);
    const x=e.target.selectedOptions[0].dataset.x,line=box.querySelector('[data-pick-mark]');
    line.setAttribute('x1',x);line.setAttribute('x2',x);
    box.querySelector('[data-pick-rgb]').innerHTML=pairViews(q,Number(e.target.value));
  });
  function starchCheck(t){
    if(!t)return '';
    const q=t.samples.at(-1);
    return '<details data-third-pour><summary>第 3 组 DP 和 Flow · 提瓶通过，淀粉液入杯 '+t.transferred_ml+' / '+t.commanded_ml+' mL</summary>'+
      '<p>DP 第 '+t.entry+' 步交接，第 '+t.first+' 步首次决策，原规则要求两者同步。正式记为缺测。另行复算 1,682 张图像、841 次决策和 3,364 步指令，误差为 0。</p>'+
      '<p>最后两个时刻，瓶子达到 75°，瓶口仍在杯口外。最后一步的水平偏差为 '+q[2].toFixed(2)+' mm，限值 '+t.limit_mm.toFixed(1)+' mm。倾倒没有通过原生检查。相同起点的脚本也遇到异常。</p>'+
      verifiedTable(['物理步','倾角','中心偏差','瓶沿偏差','高度差'],panelCases(t.samples,z=>[z[0],z[1].toFixed(3)+'°',...z.slice(2).map(x=>x.toFixed(2)+' mm')]))+
      '<p>相同初态 Flow 提瓶通过，倾倒 4,800 步，最高倾角 '+t.paired.dose.peak_deg.toFixed(2)+'°，低于 75°。水平偏差最小 '+t.paired.dose.min_mouth_xy_mm.toFixed(2)+' mm。入杯 0 / 5 mL。已复算 1,272 次决策。核验 '+esc(t.paired.proof.slice(0,12))+'</p><small>复核 '+esc(t.proof.slice(0,12))+' · 模型记录 '+esc(t.model.slice(0,12))+' · Flow 启动 '+esc(t.flow.slice(0,12))+'</small></details>';
  }
  function fourthRecap(x){
    if(!x)return '';
    return '<section data-recap-four class="rule"><h3>四入口对照 · 开发集</h3>'+
      '<p>加入 B.s.r 的 460 对画面。两种策略的首步手臂误差略降，八步夹爪误差略升。闭环成绩仍对应原评测权重。</p>'+
      '<details><summary>查看训练配比与 958 个开发窗口的误差</summary>'+
      '<p>9 条训练轨迹，2 条开发轨迹。A.c.r 和 B.w.r 各占 40%，B.h.r 与 B.s.r 各占 10%。每个模型训练 4,200 步，和三入口组相比换了 13,440 次抽样。仅在 B.w.r 做开发集比较。</p>'+
      verifiedTable(['策略','预测范围','手臂 mrad · 三 → 四','夹爪 mm · 三 → 四'],panelCases(['dp','flow'].flatMap(m=>['first','eight'].map(k=>[m,k])),([m,k])=>{
        const z=x.compared[m],drift=field=>[z.baseline[k],z.expanded[k]].map(a=>a[field].toFixed(5)).join(' → ');
        return [m==='dp'?'DP':'Flow',k==='first'?'首步':'八步',drift('arm_mrad'),drift('jaw_mm')];
      }))+'<small>训练 '+esc(x.training.slice(0,12))+' · 复算 '+esc(x.proof.slice(0,12))+'</small></details></section>';
  }
  function gripDetails(o){
    if(!o)return '';
    return '<section data-both-hands><h4>第三组 · 为什么没夹住瓶身</h4>'+
      '<p>DP 扶瓶和转盖都只有右指接触。扶瓶右指峰值 8.76 N，转盖右指峰值 34.76 N。两只手的左指均为 0 N。Flow 扶瓶仅左指接触，转盖仅右指接触。</p>'+
      '<details><summary>核对两只手的接触记录</summary>'+
      verifiedTable(['控制','动作','左指峰值 N','右指峰值 N','双指连续达 1 N 的最长步数'],panelCases(o.rows.flatMap(r=>r.sensors.map(x=>[r.method,x])),([m,x])=>
        [m==='script'?'脚本':m==='dp'?'DP':'Flow',x.signal==='hold'?'扶瓶':'转盖',...x.max_N.map(v=>v.toFixed(2)),x.longest]))+
        '<p>脚本的接触记录在动作结束前 3 步截止，DP 覆盖全部 4,200 步。相同时刻的原生接触记录均一致。</p><small>初态 '+o.seed+' · '+esc(o.proof.slice(0,12))+'</small></details></section>';
  }
  function cupContacts(q){
    if(q.timeout)return '<p data-return-timeout>Ft7002 启动后未进入操作，超过 8 小时，记为缺测。没有训练样本，已推进至 Ft7003。核验 '+esc(q.timeout.proof.slice(0,12))+'</p>';
    if(!q.contacts)return '';
    const c=q.contacts,hit=c.rows.filter(v=>v.above.length);
    return '<section data-cup-touch><h4>搬杯 · 抓取 A 杯时的相邻杯接触</h4>'+
      '<p>共 '+c.rows.length+' 条已核验候选，其中 7 条在机械手触碰 B 杯并超过 10 N 后，2 至 12 个仿真步内出现超过 5 mm 的移位。7 条均已排除。</p>'+
      '<details><summary>逐条核对 7 次接触和位移</summary>'+
      verifiedTable(['轨迹','初始杯心距 mm','峰值 N','移位超限滞后步数','末端移位 mm'],panelCases(hit,v=>[v.tag,v.separation.toFixed(1),v.top.toFixed(1),v.movement[0]-v.above[0],v.moved.toFixed(1)]))+
      '<small>位置每秒 120 次，接触每秒 60 次。仅核对首个抓取动作。记录 '+esc(c.proof.slice(0,12))+'</small></details></section>';
  }
  function entryResults(x){
    if(!x)return '';
    return '<section data-entries-fit class="rule"><h3>三入口对照 · 独立于在评模型</h3>'+
      '<p>加入 B.h.r 入口的 493 对画面后，两种模型各训练 4,200 步。开发集仍为 B.w.r 的两条完整轨迹。夹爪首步误差略降，手臂首步误差略升。</p>'+
      '<details><summary>比较 40% / 40% / 20% 抽样与原配比</summary>'+
      '<p>A.c.r 和 B.w.r 各抽 53,760 次，B.h.r 仅有一条示范，抽 26,880 次。每种方法 8 条训练、2 条开发。沿用相同初始参数和噪声。部署核对 1,916 次。</p>'+
      verifiedTable(['策略','预测范围','手臂 mrad · 原 → 新','夹爪 mm · 原 → 新'],panelCases(['dp','flow'].flatMap(m=>['first','eight'].map(k=>[m,k])),([m,k])=>{
        const z=x.compared[m],drift=(field,n)=>[z.baseline[k],z.expanded[k]].map(a=>a[field].toFixed(n)).join(' → ');
        return [m==='dp'?'DP':'Flow',k==='first'?'首步':'八步',drift('arm_mrad',3),drift('jaw_mm',4)];
      }))+'<p>八步误差按全部八个预测动作合计。新入口没有配套开发轨迹。闭环评测仍使用原权重。</p>'+
      '<small>登记 '+esc(x.spec.slice(0,12))+' · 训练 '+esc(x.training.slice(0,12))+' · 部署核对 '+esc(x.proof.slice(0,12))+'</small></details></section>';
  }
  function capSlip(x){
    const s=x.slip,r=x.repeat,reference=s.reference,dp=s.dp,u=x.second_gap;
    const detail=u?'<details data-second-slip><summary>第 2 组 · 两个模型滑移都超过 5 mm</summary>'+
      '<p>同一初态、相同时段，比较脚本和模型最后一刻的瓶盖位移。接触记录保留了越限时刻，全场状态少了最后一步。两次均为缺测。</p>'+
      verifiedTable(['模型','脚本 mm','模型 mm','决策','控制步','缺失末步','凭证'],panelCases(['dp','flow'],m=>{
        const t=u.records[m];
        return [modelName(m),t.reference.end_mm.toFixed(3),t.learned.end_mm.toFixed(3),t.evidence.decisions,t.evidence.targets,t.gaps.ticks,t.receipt.slice(0,10)];
      }))+'<small>初态 '+u.seed+' · 复算 '+esc(u.proof.slice(0,12))+'</small></details>':'';
    const closed=r.rows.filter(q=>q.receipt).length,issued=r.rows.filter(q=>q.start).length;
    const line=(item,stroke)=>'<polyline fill="none" stroke="'+stroke+'" stroke-width="2.5" points="'+item.curve.map(([t,v],i)=>(32+296*i/(item.curve.length-1)).toFixed(1)+','+(139-15*v).toFixed(2)).join(' ')+'"/>';
    return '<section data-recap-slip class="pane"><h4>独立组 01 · 瓶盖从双指间滑出</h4>'+
      '<p>DP 和 Flow 均因瓶盖滑移中断，末步全场状态缺失，正式成绩均为缺测。</p>'+
      (u&&x.latest?'<p data-cap-count>已核对 '+x.latest.claimed+' 次 · 已评分 '+x.latest.scored+' 次 · 缺测 '+x.latest.missing+' 次。'+(x.latest.claimed>=6?'第 3 组两种模型都缺测。':'第 3 组 DP 记录缺失。')+'</p>':x.three?'<p data-cap-count>已启动 4 次 · 已评分 0 次 · 缺测 3 次 · 进行中 1 次。当前没有可计算的成功率。复核 '+esc(x.three.proof.slice(0,12))+'。</p>':'')+
      '<svg viewBox="0 0 352 169" style="width:100%;max-width:550px;display:block;margin:auto" role="img" aria-label="瓶盖相对夹爪漂移，DP 最后一刻超过 5 毫米上限">'+
        '<g fill="currentColor" font-size="11"><text x="4" y="18">mm</text><text x="14" y="68">5</text><text x="14" y="142">0</text><text x="32" y="157">37921</text><text x="180" y="157" text-anchor="middle">物理步</text><text x="328" y="157" text-anchor="end">37985</text></g>'+
        '<path stroke="currentColor" opacity=".3" d="M32 18V139H328" fill="none"/><path d="M32 64H328" stroke="#b17a29" stroke-dasharray="4 3"/>'+
        line(reference,'#099b87')+line(dp,'#cb5639')+'</svg>'+
      '<p><strong style="color:#cb5639">DP '+dp.end_mm.toFixed(2)+' mm</strong>　<strong style="color:#099b87">脚本 '+reference.end_mm.toFixed(2)+' mm</strong>　上限 5 mm</p>'+
      '<p data-flow-slip>Flow 在第 37980 步滑移 '+x.slip_flow.end_mm.toFixed(2)+' mm。第 37978 步缺两项指间距离读数，保留原始缺测。已复算 28 张图像、14 次决策和 56 步指令。核验 '+esc(x.slip_flow.proof.slice(0,12))+'</p>'+
      '<details><summary>查看 61 步控制与缺测原因</summary><p>最后一次双指读数为 0 和 0.006 N。接触记录保留到第 37985 步，全场轨迹停在第 37984 步。两条曲线从同一初态截取相同的 65 个物理时刻。</p>'+
      '<p>32 张图像、16 次决策和 61 步执行器指令已重算。传感器、模型和指令最大误差均为 0。早停发生在最后一组控制的第 1 步。</p><small>初态 '+s.seed+' · 诊断 '+esc(s.proof.slice(0,12))+' · Flow 启动 '+esc(x.flow_start.slice(0,12))+'</small></details>'+
      detail+'<details><summary>新复核组 · 脚本已启动 '+issued+' / 60，完成 '+closed+' 次</summary><p>6 个入口各 10 个新初态，按顺序取前 20 个合格起点。模型权重保持不变。异常时先记录当步状态，再退出。两组分开报告。</p>'+
      '<small>复核登记 '+esc(r.protocol.slice(0,12))+' · 评测登记 '+esc(r.precommit.slice(0,12))+'</small></details></section>';
  }
  function verifiedIntake(t,c,step,a){
    if(!a)return '';
    const num=v=>v.toLocaleString('en-US');
    function panel(key,title,blurb,more,body,proof){
      return '<section class="rule" data-intake="'+esc(key)+'"><h3>'+esc(title)+'</h3><p>'+esc(blurb)+'</p><details><summary>'+esc(more)+'</summary>'+body+'<small>核验记录 '+esc(proof.slice(0,12))+'</small></details></section>';
    }
    if(c.plant==='C69'&&step==='collect'){
      if(t.id==='A12_weigh_MnOAc'&&a.new_pairs){
        const q=a.new_pairs[1];
        return '<section data-mn-extra class="rule"><h3>新增训练轨迹 · '+q.seed+'</h3><p>已核对 '+num(q.pairs)+' 对画面与 '+num(q.actions)+' 条动作。256 和 64 两种分辨率均无空帧。</p><small>画面记录 '+esc(q.proof.slice(0,12))+'</small></section>';
      }
      if(t.id==='A12_weigh_CA'&&a.citrate_prefix){
        const q=a.citrate_prefix;
        return '<section data-ca-loss class="rule"><h3>开发轨迹 25005 · 渲染中断</h3><p>预期 '+num(q.expected)+' 张原图。渲染器在第 '+q.written+' 张后中断，帧时钟为空。这批图片全部排除，原轨迹已重新排队。</p><small>中断记录 '+esc(q.proof.slice(0,12))+'</small></section>';
      }
      if(t.id==='A7'&&a.paired_71006){
        const r=a.paired_71006;
        return panel('furnace','入炉 · 双视角通过','训练轨迹 71006 共 10,409 对画面，开发轨迹 71033 共 10,237 对画面。原图和模型输入均无空帧。','核对时钟与有效动作',
          '<p>开发轨迹 71033 有 10,236 条动作，仅用于开发检查。凭证 '+esc(a.new_pairs[0].proof.slice(0,12))+'</p><p>训练轨迹 71006 从物理步 '+r.first+' 至 '+num(r.last)+'，每 4 步采一对画面。共 10,408 个动作区间。保留两次中断记录，本次通过计作一条训练轨迹。</p><p>解码记录 '+r.decode.slice(0,12)+'</p>',r.proof);
      }
      if(t.id==='A12_swap_beaker_b50_2'&&a.continuous_check){
        const r=a.continuous_check;
        if(r.comparisons){
          const m=r.comparisons['full-crop'],k=r.comparisons['stored-crop'];
          const f=m.failed,lowest=Math.min(...f.map(q=>q.psnr)).toFixed(2);
          return panel('swap','换杯 · 全场通过，裁剪画面未通过','开发轨迹 24001 的全场重渲染与原始记录一致性通过 4,926 / 4,926。裁剪版与全场重渲染对照通过 '+num(m.passed)+' 帧，差异集中在腕部相机。','查看 46 帧差异与原始对照',
            '<p>s16 有 10 帧、s17 有 36 帧低于 24 dB，最低 '+lowest+' dB。全部帧的 RGB SSIM ≥ 0.85，无空白帧。裁剪版与原始记录直接比对通过 '+num(k.passed)+' / 4,926。该组仅用于相机复测，不计入训练或闭环评测。</p>'+
            '<p data-swap-grid>按模型处理方式，将每个 4 × 4 像素块取均值。缩至 64 × 64 后，仍有 12 张腕部画面低于 24 dB，最低 '+r.policy_grid.summary['full-crop'].wrist.min_db.toFixed(2)+' dB。保留原图判定，未使用裁剪画面训练。复核 '+esc(r.policy_grid.proof.slice(0,12))+'。</p>'+
            '<p>首次渲染中断留下 '+num(r.partial)+' 张图片，已排除。复测回执 '+esc(r.complete.slice(0,12))+'。</p>'+
            verifiedTable(['步骤','物理步','腕部 PSNR / dB','RGB SSIM'],f.map(q=>'<tr><td>'+esc(q.row)+'</td><td>'+q.tick+'</td><td>'+q.psnr.toFixed(3)+'</td><td>'+q.ssim.toFixed(4)+'</td></tr>')),r.proof);
        }
        return panel('swap','换杯 · 完整场景复测通过','开发轨迹 24001 的 4,926 张画面全部达到相似度要求。裁剪场景复测未完成。','查看判据和中断记录',
          '<p>逐帧检查 PSNR ≥ 24 dB、RGB SSIM ≥ 0.85 和空白帧。裁剪场景在渲染期间中断，留下的 '+num(r.partial)+' 张图片没有完整时钟凭证，全部排除。两组均只用于场景核验。</p>',r.proof);
      }
    }
    if(c.plant!=='FC35')return '';
    if(t.id==='A1r'&&a.recap_panel&&['collect','train','eval'].includes(step)){
      const x=a.recap_panel, closed=x.claims.filter(r=>r.state!=='OPEN');
      if(step==='eval'){
        const names={PREFIX_FAIL:'上游中断',START_STATE_OUT_OF_BOUNDS:'交接超限'};
        const rows=panelCases(x.claims,r=>[r.i,r.entry,names[r.state]||caseStatus(r.state),r.eligible===null?'待核验':r.eligible?'合格':'排除',r.proof.slice(0,10)]);
        const gap4=x.fourth_gap;
        const latestGap=gap4?'<aside class="rule" data-cap-gap4><b>第 4 组 Flow · 终点少 1 步，记为缺测</b><p>碘液瓶 '+esc(gap4.entry)+' 回盖时检测到瓶盖滑移。记录包含 '+gap4.decisions+' 次决策，执行指令到第 '+gap4.end+' 步，物理状态只到第 '+gap4.last_tick+' 步。没有补帧，未计入成功率分母。</p><small>凭证 '+esc(gap4.proof.slice(0,12))+'</small></aside>':'';
        return latestGap+capSlip(x)+panel('handoff','回盖 · '+closed.length+' 个脚本已结束，'+x.selected.length+' 个合格起点','16 次上游中断，12 次交接超限。合格起点中 3 个来自训练见过的入口，9 个来自新入口。所有初态均与训练隔离。','核查交接和候选初态',
          (x.previous?'<p>原脚本 20 次已结清。通过 6 次，上游中断 8 次，起点超限 5 次，缺测 1 次。凭证 '+esc(x.previous.proof.slice(0,12))+'。下表单列新组。</p>':'')+
          '<p>必须由开盖、倾倒自然到达回盖起点。核对瓶身、瓶盖相对双手的轴向偏差和偏角，分别限 5 mm 和 5°。候选资格由起点决定，保留所有脚本结果。</p>'+
          verifiedTable(['序号','入口','脚本','起点','凭证'],rows)+'<p>先各评 8 次。若需要继续评测，候选不足时保留阶段结果，最终成功率留空。脚本凭证 '+esc(x.baseline.slice(0,12))+'。</p>',x.roster);
      }
      const train=step==='train';
      const rows=panelCases(x.data,r=>[r.entry,r.tag,r.role==='dev'?'开发':'训练',num(r.frames),num(r.windows),r.draws?num(r.draws):'无',r.proof.slice(0,10)]);
      return (train?fourthRecap(x.four)+entryResults(x.comparison):'')+panel(train?'draws':'signals',train?'回盖原组 · 在评权重与部署核对':'回盖原组 · 4,455 对双视角画面已核验',
        train?'DP 和 Flow Matching 各完成 4,200 步，每批 32 个窗口。两个入口各占 50%。部署端共核对 1,916 次输出。':'原组 7 条训练轨迹提供 3,425 个窗口，2 条开发轨迹提供 958 个窗口。按整条轨迹划分。另有 B.h.r 新增 493 对画面，仅用于三入口对照。',
        train?'查看 134,400 次抽样如何分配':'查看每条轨迹、窗口与用途',
        (train?'<p>两种模型使用相同抽样序列。下表为开发集首步均方根误差，不能换算为独立成功率。</p>'+
        verifiedTable(['方法','窗口','手臂 mrad','夹爪 mm','权重'],panelCases(['dp','flow'],m=>[m==='dp'?'DP':'Flow',x.fit.windows.dev,x.fit.errors[m].first.arm_mrad.toFixed(3),x.fit.errors[m].first.jaw_mm.toFixed(3),x.fit.training[m].checkpoint.slice(0,10)]))+
        '<p>部署核对 '+esc(x.fit.calibration.slice(0,12))+' · 训练记录 '+esc(x.fit.proof.slice(0,12))+'</p>':'')+
        verifiedTable(['入口','轨迹','用途','画面对','窗口','每种模型抽样','图像凭证'],rows)+
        '<p>两个入口各抽 67,200 次。A.c.r 的 2 条示范平均分配，B.w.r 的 5 条示范平均分配。A.w.r、A.i.r、B.h.r 和 B.s.r 用于跨入口检验。</p>'+
        '<p>输入为当前和上一时刻的 59 维状态、头部及 Arm1 腕部画面和任务标记。每次预测 8 步，执行首步的双臂与夹爪指令，再读取新观测。</p>',train?x.training:x.signals);
    }
    if(t.id==='A2'&&step==='eval'&&a.retrieve_scores){
      const r=a.retrieve_scores,x=a.shelf_panel.replay,p=a.second_pick;
      const summary=['dp','flow'].map(m=>{
        const z=r.models[m];
        return modelName(m)+' '+(z.scored?pairedScore(z):z.started?'待评分':'未测');
      }).join('　');
      const values=panelCases(r.rows,q=>[q.ordinal,modelName(q.method),q.entry,q.seed,caseStatus(q.reference),caseStatus(q.state),
        q.code||'缺测',q.audit?.decisions??'—',q.audit?.observed_views??'—',q.audit?.targets??'—',q.audit?.longest_bilateral_ticks??'—',q.receipt.slice(0,12)]);
      return panel('grip-score','取瓶 · '+(r.done?'最终成绩':'独立闭环进行中'),summary+(a.matched_pick?'。首轮脚本最近 81.2 mm，两个模型最近均为 270.5 mm，未接触水瓶。':''),
        '查看各初态的抓取距离、接触和评测结果',
        '<p>首个初态 '+x.seed+'，脚本抓取通过。DP 和 Flow Matching 各执行 540 次决策，两指接触力均为 0 N，拉出距离均为 0 mm。图像、模型输出与执行器回读均已核验。</p>'+
        (a.matched_pick?retrievalPlot(a.matched_pick):'')+
        (p?'<p data-second-pick><strong>第二组 · '+p.seed+'</strong>　脚本距目标最近 '+p.script.toFixed(1)+' mm，随后碰到柜门，峰值 '+p.peak+' N。DP 最近 '+p.model.toFixed(1)+' mm，Flow 最近 '+p.flow.toFixed(1)+' mm。两个模型均未接触瓶子，三次均未通过。</p>':'')+
        (a.third_pick?'<p data-third-pick><strong>第三组 · '+a.third_pick.seed+'</strong>　脚本抓住碘液瓶，邻瓶最大倾角 9.25°，结束时仍为 6.10°，超过 5°。DP 最近距瓶子 250.55 mm，两指接触力均为 0 N。'+(a.third_pick.flow?'Flow 最近距离 253.90 mm，两指也均为 0 N。配对复核 '+esc(a.third_pick.pair.slice(0,12))+'。':'')+'复核 '+esc(a.third_pick.proof.slice(0,12))+'。</p>':'')+
        (a.retrieve_repeat?'<p data-pick-repeat>同初态复现 · Ea2008 的 105,451 条关节记录、物体位姿、连杆位姿、接触力、间距与评分均一致。未采相机图像，不增加独立试次。核验 '+esc(a.retrieve_repeat.proof.slice(0,12))+'</p>':'')+
        (a.fifth_pick?'<p data-fifth-pick><strong>第五组 · 淀粉液瓶</strong>　双指中心距瓶身中心最近时，脚本为 '+a.fifth_pick.records[0].geometry.closest_mm.toFixed(2)+' mm，DP 为 '+a.fifth_pick.records[1].geometry.closest_mm.toFixed(2)+' mm。DP 在 1,082 个受力采样点上双指峰值均为 0 N，取瓶失败。脚本有 100 个采样点的双指受力同时达到 5 N。距离以两指连杆原点的中点计算。核验 '+esc(a.fifth_pick.proof.slice(0,12))+'</p>':'')+
        (a.fourth_pick?'<p data-fourth-pick><strong>第四组 · '+a.fourth_pick.seed+'</strong>　同一起点。脚本抓稳后在拉出阶段逆运动学求解失败。两种模型均未碰到瓶子，手指中点最近距瓶心 DP '+a.fourth_pick.records[1].geometry.closest_mm.toFixed(2)+' mm，Flow '+a.fourth_pick.records[2].geometry.closest_mm.toFixed(2)+' mm。核验 '+esc(a.fourth_pick.proof.slice(0,12))+'。</p>':'')+
        verifiedTable(['序号','模型','入口','初态','脚本','模型结果','状态码','决策','图像','控制步','双指最长连续步数','记录'],values)+
        '<p>可比较初态 '+r.paired+' 个。以相同初态的两次有效评分为一组。按每个模型第 8、18、20 次的登记规则判定。缺测单列。</p>'+
        '<p>新脚本组 13 次通过。重训记录 '+x.proof.slice(0,12)+'，DP 权重 '+x.weights.dp.slice(0,12)+'，Flow 权重 '+x.weights.flow.slice(0,12)+'。首次启动 '+x.claim.slice(0,12)+'。</p>',r.proof);
    }
    if(t.id==='A2r'&&step==='eval'&&a.return_complete){
      const r=a.return_complete, labels={R1_vitc:'维 C',R2_lugol:'碘液',R3_h2o2:'过氧化氢',R4_starch:'淀粉',R5_water:'水'};
      const rows=panelCases(Object.entries(r.groups),([k,z])=>[labels[k],z.passed+' / '+z.attempted,
        Object.entries(z.failures).map(([j,why])=>'#'+j+' '+({neighbor:'邻瓶受扰',ROBOT_KIT_COLLISION:'碰门',PLACE_OFF_TARGET:'撤手不足'})[why[0]]).join('，')||'无']);
      const failures=panelCases(r.rows.filter(x=>x.state==='FAIL'),x=>[x.ordinal,labels[x.bottle],x.position_mm.toFixed(1),x.dist_mm.toFixed(1),
         x.peak_N.toFixed(2),x.max_tilt_deg.toFixed(2),x.receipt.slice(0,12)]);
      return panel('return-end','归瓶 · 冻结脚本 15 / 20 次通过','20 次记录均已重算。18 次没有扰动邻瓶，5 次失败集中在淀粉瓶和水瓶。','按瓶查看成绩与失败原因',
          verifiedTable(['归还对象','通过 / 尝试','失败试次'],rows)+
          '<p>第 15 次淀粉瓶落点误差仅 1.9 mm，撤手距离只有 1.3 mm。第 6、16 次仍握着水瓶时手部撞门。第 10、11 次放置成功，但邻瓶倾角超限。</p>'+
          verifiedTable(['序号','对象','落点误差 mm','撤手位移 mm','碰门峰值 N','邻瓶最大倾角 °','记录'],failures)+
          '<p>本表统计冻结脚本。另行登记的模型评测使用独立初态。</p>',r.proof);
    }
    if(t.id==='A0'&&step==='eval'&&a.pitch_study){
      const r=a.pitch_study;
      return panel('closing','关柜 · 45° 俯角通过开发复验','跟随系数取 0.65 和 0.80 时，手掌对 004 号柜门的接触峰值分别从 71.9 N 和 66.3 N 降至 0 N。两组抓取、关门与松手均通过。','核对各组腕部参数和关门结果',
        verifiedTable(['俯角','跟随系数','评分峰值','原始峰值','超限采样 / 总采样','结果','记录'],
          panelCases(r.rows,z=>[z.pitch+'°',z.ratio.toFixed(2),z.peak.toFixed(1)+' N',z.raw.toFixed(2)+' N',z.over+' / '+z.n,caseStatus(z.state),z.proof.slice(0,12)]))+
        '<p>同一训练起点 Ea0007。核对前 104 步、关节、物体和连杆姿态。接触上限为 10 N，原始力以 60 Hz 采样。这里的结果只用于脚本开发。</p>'+
        (a.k6_repeat?'<h4>原始脚本复现 · K6</h4><p>相同起点重放。五组物理信号逐项一致，004 号柜门在移动步骤未通过。两次均未加入训练或模型评测。</p>'+
          verifiedTable(['轨迹','门号','关节记录','复现结果','记录'],panelCases(a.k6_repeat,x=>[x.name,x.door,x.count.toLocaleString('zh-CN'),caseStatus(x.state),x.proof.slice(0,12)])):''),r.proof);
    }
    if(['A6','A7'].includes(t.id)&&step==='collect'&&a.west_projection){
      const x=a.west_projection,rows=x.rows.filter(q=>q.step.startsWith(t.id+'.'));
      const r=rows.find(q=>q.step.endsWith('.3'));
      return panel('west-'+t.id,'侧向工位 · '+r.count+' 条轨迹的投影估计',r.step+' 预计覆盖从 '+num(r.v1)+' 增至 '+num(r.paired)+' 个时刻，共 '+num(r.n)+' 个。尚待实际图像核验。','查看各步骤和连续盲区',
        verifiedTable(['步骤','总时刻','原机位','候选机位','最长连续缺口'],panelCases(rows,q=>[q.step,num(q.n),num(q.v1),num(q.paired),q.gap+' 帧']))+
        '<p>用 6 条训练轨迹筛选机位，再用后续轨迹核对视野与机械臂遮挡。镜头朝向偏航 −50°，下俯 45°，高度 1.645 m。几何估计不计入采集和评测通过数。</p>',x.proof);
    }
    if(t.id==='A2'&&a.shelf_panel?.replay&&['train','eval'].includes(step)){
      const x=a.shelf_panel.replay;
      return panel('refit','取瓶 · 两种模型重训通过','新脚本组 13 次通过，6 次失败，1 次上游中断。随后 DP 与 Flow Matching 各完成 4,200 步。独立闭环进度见「评测」页。','查看重训与权重复核',
        '<p>首次 DP 初态 '+x.seed+'，启动凭证 '+x.claim.slice(0,12)+'。每种模型使用相同的 5 条训练轨迹和 201,600 个样本。重新训练后，模型权重和归一化参数与登记参考逐项一致。</p>'+
        verifiedTable(['模型','重训步数','权重凭证'],panelCases(['dp','flow'],m=>[m==='dp'?'DP':'Flow Matching','4,200',x.weights[m].slice(0,12)])),x.proof);
    }
    return '';
  }
  function attemptText(z){
    const stage={wait:'尚未发出',gpu:'等待 GPU',boot:'正在初始化',stall:'初始化停滞',camera:'正在启动相机',review:'待核验',prefix:'执行前置步骤',acting:'模型执行中'};
    return z?stage[z.status]||caseStatus(z.state):'';
  }
  function displayAttempt(z){
    if(!z)return '';
    const line=z.status==='stall'?'启动记录已 '+Math.floor(z.still_seconds/60)+' 分钟无变化，尚未进入动作。':z.last?'最近记录到 '+esc(z.last)+'。':'尚无已完成的动作记录。';
    return '<p data-attempt="'+esc(z.status)+'"><b>脚本第 '+z.ordinal+' 次 · '+attemptText(z)+'</b>　'+line+'未计入已复核次数。</p>';
  }
  function panelCases(items,render){
    return items.map(r=>'<tr>'+render(r).map(x=>'<td>'+esc(String(x??'—'))+'</td>').join('')+'</tr>');
  }
  function sampleChange(q,step){
    if(!q||!['collect','train'].includes(step))return '';
    const rows=['dp','flow'].flatMap(m=>['original','supplement'].map(g=>({m,g,v:q.models[g][m]})));
    const byTag=Object.keys(q.models.original.dp.rows);
    const detail=['dp','flow'].flatMap(m=>byTag.map(t=>({m,t,old:q.models.original[m].rows[t],now:q.models.supplement[m].rows[t]})));
    const method=m=>m==='dp'?'DP':'Flow';
    const mm=v=>v.finger_mm.toFixed(4);
    const arm=v=>v.arm_mrad.toFixed(3);
    return '<section class="pane" data-six-example><h3>取瓶补训 · 加入第二条碘液瓶示范</h3>'+
      '<p>原组 5 条训练轨迹，补训组 6 条。新增 Ea2012 的 '+q.frames+' 对画面。两组共用 3 条开发轨迹，各评 260 个窗口。当前闭环仍用原组权重。</p>'+
      (step==='train'?verifiedTable(['模型','训练条数','手臂 mrad ↓','夹爪 mm ↓','闭爪命中','误报'],panelCases(rows,({m,g,v})=>[method(m),g==='original'?5:6,arm(v),mm(v),v.hits+' / '+v.closing,v.false_positive]))+
      '<p>手臂与夹爪误差按窗口数加权。两种模型的平均误差略降，碘液瓶单项的手臂误差上升，闭爪命中数不变。独立成功率仍需另测。</p>':'')+
      '<details><summary>核对抽样、权重与逐条开发结果</summary>'+
      '<p>两种模型分别从头训练 4,200 步，每批 48 个窗口。五个入口的抽样总量与原组一致，碘液瓶的两条轨迹各分到 20,347 和 20,136 次。对照使用相同的状态归一化参数与噪声。</p>'+
      verifiedTable(['模型','开发记录','窗口','手臂 mrad · 原组 → 补训','夹爪 mm · 原组 → 补训'],panelCases(detail,({m,t,old,now})=>[method(m),t,old.windows,arm(old.metrics)+' → '+arm(now.metrics),mm(old.metrics)+' → '+mm(now.metrics)]))+
      '<p>已回放双视角、全遮挡、仅全景和仅腕部。存档预测与复算结果一致。</p>'+
      '<small>补训权重　DP '+esc(q.models.supplement.dp.checkpoint.slice(0,12))+'　Flow '+esc(q.models.supplement.flow.checkpoint.slice(0,12))+'　复核 '+esc(q.proof.slice(0,12))+'</small></details></section>';
  }
  function shelfChecks(p,step){
    if(step!=='eval')return sampleChange(p.six_examples,step);
    const list=p.rows, closed=list.filter(q=>q.receipt).length;
    const table=panelCases(list,q=>[q.ordinal,q.entry,q.arm,q.state==='OPEN'?attemptText(q):caseStatus(q.state),q.action||q.last,q.code,
      q.links?Math.max(...Object.values(q.links)).toFixed(1)+' N':'—',q.angle==null?'—':q.angle.toFixed(3)+'°',(q.receipt||q.start)?.slice(0,10)]);
    const dev=panelCases(['dp','flow'],m=>{
      const z=p.dev[m];
      return [m==='dp'?'DP':'Flow',attemptText(z),z.code==='GRIP_NOT_READY'?'双指未抓稳':z.code,z.steps,z.views,z.target_read==null?'—':z.target_read?'已核验':'未记录'];
    });
    return '<section class="rule" data-shelf-panel><h3>新配对评测 · 脚本已核验 '+closed+' / 20 次，'+list.filter(q=>q.state==='PASS').length+' 次通过</h3>'+
      '<p>每个入口 4 个新初态。第 2 次抓取维 C 瓶时，Arm1 手部碰到 003 号门，峰值 19.5 N，超过 10 N，未开始拉出。相邻瓶的接触力为 0 N。</p>'+
      '<details><summary>核对新初态、用臂和结果</summary>'+verifiedTable(['序号','入口','用臂','状态','步骤','状态码','碰撞峰值','邻瓶倾角','记录'],table)+
      '<p>20 次脚本已核验，两种模型均用相同的 5 条示范重训并校验权重。两种模型在相同初态分别执行，记录每秒 30 对画面和 120 组执行器目标。按第 8、18、20 次的规则判定。</p><small>初态登记 '+p.proof.slice(0,12)+' · 评测登记 '+p.plan.slice(0,12)+'</small></details>'+
      '<details><summary>水瓶开发验证 · 不计入独立成功率</summary>'+verifiedTable(['模型','开发验证','原因','决策数','图像帧','执行器目标'],dev)+
      '<p>开发模型每个入口只有 1 条训练轨迹。旧脚本 15 / 20、此次新脚本、原 V2 验收分别统计。双模型通信测试已核验 160 次输出。</p></details></section>';
  }
  function controlProgress(id,step,a){
    if(!a)return '';
    const table=(names,rows)=>verifiedTable(names,rows.map(cells=>'<tr>'+cells.map(v=>'<td>'+esc(String(v??'—'))+'</td>').join('')+'</tr>'));
    if(id==='A3'&&a.placement_starts&&step==='eval'){
      const s=a.placement_starts;
      return '<section class="rule" data-place-starts><h3>开发验证 · 8 个起点已核对，待闭环执行</h3>'+
        '<p>5 个放瓶入口共核对 2,842 帧，59 项状态与原生记录逐项一致。每个模型需在 8 个起点全部可评分且至少通过 6 次，才进入独立评测登记。</p>'+
        '<details><summary>为什么要复核瓶位与底盘？</summary><p>33 条归档轨迹中，同一随机种子按新版规则生成的瓶位和底盘偏移均与原记录不同。开发验证沿用原采集规则，开始前核对位置、时刻和机器人状态。以下为训练起点，不能计入独立成功率。</p>'+
        table(['入口','腕部相机','训练种子','起始步','已核帧数','轨迹凭证'],s.rows.map(r=>[r.entry,r.arm,r.seed,r.tick,r.samples,r.source.slice(0,12)]))+
        '<small>训练起点 '+esc(s.protocol.slice(0,12))+' · 状态复算 '+esc(s.clock.slice(0,12))+'</small></details></section>';
    }
    if(id==='A0'&&a.door_panel&&step==='eval'){
      const p=a.door_panel, f=trialFacts(p.rows), risk=a.transport_scripts?.A0?.collision;
      const angle=v=>v==null?'—':v.toFixed(2)+'°';
      return '<section class="rule" data-door-held><h3>开门与关门 · 新脚本已复核 '+f.closed+' / 20 次</h3>'+
        '<p>通过 '+f.wins+' 次，失败 '+f.failed+' 次，缺测 '+f.lost+' 次。四个入口各有 5 个新初态。起点先跑脚本，模型另测。</p>'+
        (p.force_proof?'<p data-door-forces>5 次失败均为 K6 关闭 Door004。转动时手部接触力为 67.5 至 75.0 N，超过 10 N 上限。另有 3 次在松手时也超限。其余三个入口各通过 5 / 5。</p>':'')+
        (risk?'<p>原冻结组第 4 次关门至 '+angle(risk.after)+'。移动与松手时的手部接触力分别为 61.0 N 和 32.2 N，超过 10 N，原试次判为失败。该组独立列账。</p>':'')+
        '<details><summary>查看每次开合前后的门角和手部接触力</summary>'+
        table(['序号','入口','初态','脚本','开始角度','结束角度','转动峰值','松手峰值','记录'],p.rows.map(r=>[r.ordinal,r.entry,r.seed,caseStatus(r.state),angle(r.before),angle(r.after),...[1,2].map(i=>r.force?.[i]==null?'—':r.force[i].toFixed(1)+' N'),(r.receipt||r.start)?.slice(0,10)]))+
        '<small>横线表示未记录峰值。力值核验 '+esc(p.force_proof.slice(0,12))+'</small><br>'+
        '<small>新脚本登记 '+esc(p.protocol.slice(0,12))+' · 模型标准 '+esc(p.frozen.slice(0,12))+'</small></details></section>';
    }
    if(id==='A1u'&&a.opening_scores&&step==='eval'){
      const z=a.opening_scores;
      const waiting=z.issued.map(r=>modelName(r.method)+' 第 '+r.ordinal+' 次已启动，等待核验').join('。');
      const rows=z.rows.map(r=>[r.ordinal,modelName(r.method),r.seed,caseStatus(r.state),r.decisions,r.views,r.receipt.slice(0,10)]);
      z.issued.forEach(r=>rows.push([r.ordinal,modelName(r.method),r.seed,'等待核验',null,null,r.proof.slice(0,10)]));
      return openingFifth(z.fifth)+fourthDrift(z.fourth_drift)+gripDetails(z.third)+'<section class="rule" data-open-results><h3>开盖 · 独立模型评测</h3><p>DP '+pairedScore(z.models.dp)+'　·　Flow Matching '+pairedScore(z.models.flow)+'</p>'+
        '<p>'+(waiting?esc(waiting)+'。':'')+'脚本通过 20 / 20，仅作同起点参照。模型只统计有完整评分的试次。</p>'+
        (z.second?'<p data-second-opening>第 2 组 DP 保持双指接触，瓶身仍滑移 '+z.second.rows[1].peak.toFixed(2)+' mm，超过 10 mm 限值，瓶盖螺纹未脱开。Flow 滑移 '+z.second.flow.peak.toFixed(2)+' mm，也未旋开。同初态脚本仅滑移 '+z.second.rows[0].peak.toFixed(2)+' mm。配对复核 '+esc(z.second.pair.slice(0,12))+' · 核验 '+esc(z.second.proof.slice(0,12))+'</p>':'')+
        bottlePlot(z.retention)+'<details><summary>查看模型试次与初态</summary>'+table(['序号','模型','初态','结果','决策数','画面数','记录'],rows)+
        '<small>独立评测 '+esc(z.registration.slice(0,12))+'</small></details></section>';
    }
    return '';
  }
  function panelNumbers(p){
    return {n:p.rows.length,claimed:p.rows.filter(r=>r.start).length,closed:p.rows.filter(r=>r.receipt).length,
      legal:p.rows.filter(r=>r.legal).length,wins:p.rows.filter(r=>r.state==='PASS').length};
  }
  if(!customElements.get('fc35-pour-starts'))customElements.define('fc35-pour-starts',class extends HTMLElement {
    connectedCallback(){
      if(this.shadowRoot)return;
      const data=JSON.parse(decodeURIComponent(this.dataset.study)),root=this.attachShadow({mode:'open'}),rows=data.rows;
      const groups={all:'全部',ok:'合格',both:'双侧超限',bottle:'仅瓶身',cap:'仅瓶盖'};
      const status={PASS:'脚本成功',FAIL:'脚本失败',NO_RESULT:'记录不完整',START_STATE_OUT_OF_BOUNDS:'入场未通过'};
      const cause={ARM_COLLISION:'机械臂碰撞',ROBOT_KIT_COLLISION:'机械臂碰到器材',ARM_CLEARANCE:'缺少末帧'};
      root.innerHTML=`<style>
      :host{color:#182d40;display:block;min-width:0;margin:12px 0 16px;font:14px/1.55 system-ui,sans-serif;letter-spacing:0;text-align:left;container-type:inline-size}
      *{box-sizing:border-box}.panel{padding:clamp(12px,3cqw,24px);background:#f6f9fc;border:1px solid #ccdce4;border-radius:16px}
      header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;font-weight:700;color:#3c607d;font-size:12px}
      h3{margin:6px 0;font:700 clamp(18px,3.2cqw,24px)/1.4 system-ui,sans-serif;color:#112938}
      p{margin:6px 0}small{font:12px/1.6 system-ui,sans-serif;color:#405974;overflow-wrap:anywhere}button,select{font:inherit;font-size:13px;min-height:35px;background:white;border-radius:7px;border:1px solid #c5d6e1;color:inherit;padding:5px 10px;cursor:pointer}
      button:hover{border-color:#376a8a}button[aria-pressed=true]{color:white;background:#143e59;border-color:#143e59}button:focus-visible,select:focus-visible{outline:3px solid #46a7cd}
      nav{display:flex;gap:5px;flex-wrap:wrap;margin:14px 0 4px}svg{display:block;width:100%;max-width:410px;overflow:visible;margin:auto}
      .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.93fr);gap:14px;align-items:center}
      .read{border:1px solid #d6e1e9;background:#fff;padding:14px;border-radius:11px;min-width:0}
      @container(max-width:570px){.grid{grid-template-columns:100%;gap:6px}.read{padding:12px}button{font-size:12px;padding:5px 7px}svg{max-width:350px}}
      .num{display:flex;align-items:center;gap:6px}.num select{min-width:0;flex:1;width:100%}
      output{display:block;margin-top:12px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}b{font-size:16px}
      .over{color:#ae4227}.safe{color:#086b5a}.val{display:grid;gap:5px;grid-template-columns:auto 1fr 1fr;margin:12px 0;align-items:baseline;font-size:13px;text-align:right}.val span:nth-child(3n+1){text-align:left}
      circle[data-p]{cursor:pointer}circle[data-p]:hover{stroke:#163c56;stroke-width:2.5}
      </style>
      <div class="panel"><header><span>碘钟 · A4 定量倾倒</span><span>脚本基线　40 个独立起点</span></header>
      <h3>20 个起点合格，其中 14 次倾倒成功</h3>
      <p>其余 20 个起点的瓶身或瓶盖偏航超过 ±5°。最大轴向偏差为 ${data.max_abs_axis.toFixed(3)} mm，均在 ±5 mm 内。</p>
      <nav aria-label="筛选偏航结果"></nav>
      <div class="grid"><div><svg viewBox="0 0 330 311" aria-label="每个点为一次试验，横轴瓶身偏航，纵轴瓶盖偏航。绿色框内为合格范围" role="img"></svg></div>
      <div class="read"><div class="num"><button aria-label="上一个起点">←</button><select aria-label="查看起点"></select><button aria-label="下一个起点">→</button></div><output aria-live="polite"></output></div></div>
      <small>全部起点成功 14/40（35%）。合格起点成功 14/20（70%），另有 4 次失败、2 次缺末帧。配对评测按登记顺序保留全部 20 个合格起点。以上仅为脚本结果。</small>
      </div>`;
      const get=k=>root.querySelector(k),nav=get('nav'),svg=get('svg'),sel=get('select');
      let set=rows,filter='all',id=33;
      const x=n=>178+n*10.5,y=n=>141-n*10.5,fmt=n=>(n>0?'+':'')+n.toFixed(3);
      Object.entries(groups).forEach(([k,s])=>{
        const a=document.createElement('button');a.dataset.kind=k;
        a.textContent=s+' '+(k==='all'?rows.length:data.flags[k]);a.onclick=()=>choose(k);nav.append(a);
      });
      function select(n){
        id=n;sel.value=n;
        const r=rows[n-1],labels=[-10,-5,0,5,10];
        const dots=set.slice().sort((a,b)=>(a.n===n)-(b.n===n)).map(t=>{
          const hit=t.n===id;
          return '<circle data-p="'+t.n+'" cx="'+x(t.bottle.yaw)+'" cy="'+y(t.cap.yaw)+'" r="'+(hit?5.5:4.2)+'" stroke="'+(hit?'#10314b':'white')+'" stroke-width="'+(hit?2.5:1)+'" fill="'+(t.flag==='ok'?'#098671':'#da6845')+'"><title>第 '+t.n+' 组 · '+groups[t.flag]+'</title></circle>';
        }).join('');
        svg.innerHTML='<g font-family="system-ui,sans-serif" font-size="12" fill="#415d74"><rect x="52" y="15" width="252" height="252" rx="4" fill="#fff" stroke="#d4e1e8"/>'+
          labels.map(t=>'<path d="M52 '+y(t)+'H304M'+x(t)+' 15V267" stroke="'+(t===0?'#b8cad7':'#e4edf3')+'"/><text x="44" y="'+(y(t)+4)+'" text-anchor="end">'+t+'</text><text x="'+x(t)+'" y="282" text-anchor="middle">'+t+'</text>').join('')+
          '<rect x="'+x(-5)+'" y="'+y(5)+'" width="105" height="105" fill="#daf4eb" fill-opacity=".63" stroke="#15816c" stroke-dasharray="4 3"/>'+
          '<text text-anchor="middle" transform="translate(13 141) rotate(-90)">瓶盖偏航（°）</text><text x="178" y="304" text-anchor="middle">瓶身偏航（°）</text>'+
          '<circle cx="'+x(r.bottle.yaw)+'" cy="'+y(r.cap.yaw)+'" r="10" fill="none" stroke="#10314b"/>'+dots+'</g>';
        const pair=data.paired_ordinals.indexOf(n)+1;
        const detail=pair?'配对序号 '+pair+' / 20':'未进入配对评测';
        const msg=r.missing?'缺少物理步 '+r.missing:r.code?cause[r.code]||r.code:r.flag==='ok'?'通过全部判定':groups[r.flag]+(r.flag==='both'?'':'超限');
        get('output').innerHTML='<b class="'+(r.state==='PASS'?'safe':'over')+'">第 '+n+' 组 · '+status[r.state]+'</b><p>'+esc(msg)+' · '+detail+'</p>'+
          '<div class="val"><span>抓持</span><span>偏航 °</span><span>轴向 mm</span>'+['bottle','cap'].map((k,i)=>'<span>'+(i?'瓶盖':'瓶身')+'</span><span class="'+(r[k].over?'over':'safe')+'">'+fmt(r[k].yaw)+'</span><span>'+fmt(r[k].axis)+'</span>').join('')+'</div>'+
          '<small>'+esc(r.start)+' · 起步 '+r.tick+'<br>种子 '+r.seed+' · 回执 '+esc(r.receipt.slice(0,10))+'</small>';
      }
      function choose(k){
        filter=k;set=rows.filter(r=>k==='all'||r.flag===k);
        nav.querySelectorAll('button').forEach(a=>a.setAttribute('aria-pressed',String(a.dataset.kind===k)));
        sel.replaceChildren(...set.map(r=>new Option('#'+r.n+'　'+r.start.slice(3),r.n)));
        select(set.some(r=>r.n===id)?id:set[0].n);
      }
      svg.onclick=e=>{let dot=e.target.closest('[data-p]');if(dot)select(+dot.dataset.p)};
      sel.onchange=()=>select(+sel.value);
      root.querySelectorAll('.num button').forEach((a,i)=>a.onclick=()=>select(set[(sel.selectedIndex+set.length+(i?1:-1))%set.length].n));
      choose(filter);
    }
  });
  function pourStartFigure(d){
    return '<fc35-pour-starts data-study="'+encodeURIComponent(JSON.stringify(d))+'"></fc35-pour-starts>';
  }

  function entryAudit(p,id,step,released){
    if(!['eval','train'].includes(step))return '';
    const x=panelNumbers(p),pour=id==='A4',title=pour?'定量倒液':'开盖';
    if(step==='train'){
      if(!pour&&released)return '<section class="rule" data-entry-fit="'+id+'"><h3>开盖 · 两种模型各完成 4,200 步</h3>'+
         '<p>训练 91 条，开发验证 24 条。独立脚本已核验 '+x.closed+' / '+x.n+'，未参与训练。每种模型按相同顺序抽样 '+p.draws.toLocaleString('en-US')+' 次。部署测试共核对 1,536 次推理，输出一致。</p>'+
         '<small>训练方案 '+esc(p.fit.slice(0,12))+' · DP '+esc(released.weights.dp.slice(0,10))+' · Flow Matching '+esc(released.weights.flow.slice(0,10))+'</small></section>';
      if(pour&&p.retrained){
        const fitted=p.retrained.paired;
        return '<section class="rule" data-entry-fit="A4"><h3>倾倒 · DP 与 Flow Matching 均完成 8,000 步</h3>'+
          '<p>独立脚本已核验 '+x.closed+' / '+x.n+'，其中 20 个合格起点留给配对评测。训练和开发沿用各自的 21 条、6 条轨迹，两个模型从头训练，按相同顺序各抽样 256,000 次。</p>'+
          '<p>各自的权重和开发集预测与历史记录一致。闭环成功率按独立试次另计。</p><small>训练方案 '+esc(p.fit.slice(0,12))+' · DP '+esc(fitted.dp.checkpoint.slice(0,10))+' · Flow '+esc(fitted.flow.checkpoint.slice(0,10))+'</small></section>';
      }
      const amount=pour?'21 条训练、6 条开发':'91 条训练、24 条开发';
      return '<section class="rule" data-entry-fit="'+id+'"><h3>下一轮训练 · 等待独立脚本核验</h3>'+
        '<p>已核验 '+x.closed+' / '+x.n+'。封存后，DP 与 Flow Matching 分别从头训练 '+p.steps.toLocaleString('en-US')+' 步，每种模型抽样 '+p.draws.toLocaleString('en-US')+' 次。沿用 '+amount+'，新初态仅用于评测。</p>'+
        '<small>使用最后一步的指数滑动平均权重。两种方法使用相同批次顺序，并与各自的历史权重逐项核对。训练方案 '+p.fit.slice(0,12)+'</small></section>';
    }
    const rows=panelCases(p.rows,r=>[r.ordinal,r.entry,r.seed,r.state==='OPEN'?attemptText(r):({'START_STATE_OUT_OF_BOUNDS':'初态越界','PREFIX_FAIL':'前置失败'})[r.state]||caseStatus(r.state),
       r.receipt?(r.legal?'合格':'未确认合格'):'—',r.code||r.last,r.observations?.[0],(r.receipt||r.start)?.slice(0,10)]);
    const missing=p.rows.filter(r=>r.state==='NO_RESULT');
    const cut=missing.filter(r=>r.legal);
    const gaps=missing.length?'<p>缺测 '+missing.length+' 次，其中 '+cut.length+' 个合格起点保留评测顺序。'+(cut.some(r=>r.ordinal===6)&&pour?'第 6 次触发机械臂间距保护，第 144470 步缺失。':'')+'</p>':'';
    const rule=pour?'按编号选取最早满足 7 项初态检查的至多 20 次，脚本倒液失败也保留。完整实验另测，当前统计只反映子任务。':'每次都核对双臂起点、瓶盖状态和液量。开盖动作开始前的失败单列，模型不获得通过记录。';
    return '<section class="rule" data-entry-panel="'+id+'"><h3>'+title+' · 独立脚本已核验 '+x.closed+' / '+x.n+'</h3>'+
      '<p>已启动 '+x.claimed+' 次，其中 '+(x.claimed-x.closed)+' 次待核验。已核验的记录中，'+x.legal+' 次起点合格，'+x.wins+' 次脚本通过。</p>'+gaps+
      '<p>共 '+p.entries+' 个入口，排除 '+p.excluded+' 个已有初态。'+rule+'</p>'+
      '<details><summary>核对 '+x.n+' 个起点与操作记录</summary>'+verifiedTable(['序号','入口','种子','脚本','起点','动作或结果码','姿态采样数','核验记录'],rows)+
      '<small>独立补充组 · 登记 '+p.protocol.slice(0,12)+' · 此组 DP 和 Flow 尚未开始计分。保留组记录单独显示。</small></details></section>';
  }
  function waterResult(a){
    const rows=panelCases(['dp','flow'],m=>{
      const t=a.models[m].trial,q=t.dose;
      return [m==='dp'?'DP':'Flow',t.phase.lift+' / '+t.phase.pour,q.min_mouth_xy_mm.toFixed(2),t.near_deg.toFixed(2),q.peak_deg.toFixed(2),t.peak_mm.toFixed(2),q.amount_ml+' / '+q.target_ml+' mL'];
    });
    const detail=panelCases(['dp','flow'],m=>{
      const r=a.models[m].trial;
      return [m==='dp'?'DP':'Flow',r.near_tick,r.peak_tick,r.decisions*2,r.targets,r.code,r.receipt.slice(0,12)];
    });
    return '<section class="rule" data-water-dose><h3>绝对关节目标版 · 抬瓶通过，倒液失败</h3>'+
      '<p>开发初态 927491618。两种策略都在瓶口最接近杯口时倾角偏小，继续倾倒时又远离杯口。两次均未进入持瓶回移和放置动作。</p>'+
      verifiedTable(['策略','抬瓶 / 倒液决策','最近偏差 mm','此时倾角 °','最大倾角 °','此时偏差 mm','入杯 / 目标'],rows)+
      '<details><summary>核对物理步、双视角与执行指令</summary>'+verifiedTable(['策略','最近时刻','最大倾角时刻','两路图像总数','执行步数','结果码','核验记录'],detail)+
      '<small>偏差为瓶口与杯口中心的水平距离。按 120 Hz 测量，头部和腕部各 30 Hz。两次状态与指令复算误差均为零。开发初态不计入独立成功率。</small></details></section>';
  }

  function anchoredComparison(a,p,step){
    if(!['train','eval'].includes(step))return '';
    const labels=['策略','运动段','前 64 次','只用回归','遮头部','遮腕部'];
    const errors=panelCases(['dp','flow'],m=>{
      const q=a.models[m],x=q.overall,y=q.early,err=v=>v.moving_mrad.toFixed(2);
      return [m==='dp'?'DP':'Flow',err(x.anchored),err(y.anchored),err(x.regression),err(x.head_hidden),err(x.wrist_hidden)];
    });
    const shape=p.geometry;
    const gaps=panelCases(['scripted','dp','flow'],m=>{
      const g=shape.rows[m],model=m==='scripted'?'脚本':m==='dp'?'DP':'Flow';
      return [model,g.mouth_min.toFixed(2),g.tilt_peak.toFixed(2),g.gap_min.toFixed(2),g.last_link,g.end];
    });
    if(step==='train')return '<section class="rule" data-new-control><h3>绝对关节目标 · 开发误差升高</h3>'+
      '<p>DP 和 Flow 各训练 6,000 步。用抬瓶后的姿态、入口与时间拟合目标，再由双视角策略预测修正量。保留多步位移版做对照。</p>'+
      verifiedTable(labels,errors)+'<small>同一组 660 个运动窗口的平均关节误差，单位为毫弧度，越小越好。第 3 列限各条轨迹起始 64 次决策中的运动窗口。离线误差不计入成功率。核验 '+a.report.slice(0,12)+'</small></section>';
    return '<section class="rule" data-new-control><h3>实测距离 · 多步位移版</h3><p>两种策略都抬起水瓶，瓶口与杯口的水平距离始终超过 245 mm。停机时没有连杆采样，表中为停机前可复算的最小间距。</p>'+
      verifiedTable(['控制器','最小偏差 mm','峰值倾角 °','最小间距 mm','末次采样','结束步'],gaps)+
      '<small>同一起点，30 Hz 采样。脚本最后一帧为倾倒结束。保护阈值 30 mm。核验 '+shape.report.slice(0,12)+'</small>'+
      '</section>';
  }

  function approachChecks(p,step){
    if(!['eval','train'].includes(step))return '';
    const train=step==='train';
    const rows=panelCases(['dp','flow'],m=>{
      const k=p.models[m],x=k.offline,z=k.test,label=m==='dp'?'DP':'Flow';
      const err=v=>x[v].moving_mrad.toFixed(2);
      return train?[label,err('baseline'),err('hold'),err('approach'),err('head_hidden'),err('wrist_hidden')]:
        [label,attemptText(z),z.reason==='ARM_CLEARANCE'?'双臂间距保护':z.reason,z.counts?.lift,z.counts?.pour,z.targets,z.dose==null?(z.status==='reviewed'?'缺测':'—'):z.dose.toFixed(1)+' mL'];
    });
    const message=train?'21 条训练轨迹、6 条开发轨迹。每批 32 个时刻，一半均匀抽取，一半来自运动段。预测 1 至 64 步内的 8 组关节位移。':
        '两者都用 37 次决策通过抬瓶，倾倒时触发间距保护。DP 在第 26928 步、Flow 在第 26544 步最后记录为 0 mL。第 26930、26551 步停机时缺失终态。';
    const labels=train?['模型','原模型','保持','多步位移','遮头部','遮腕部']:['模型','开发结果','原因','抬瓶决策','倾倒决策','目标数','最终液量'];
    return '<section class="rule" data-reach-pour="'+step+'"><h3>'+(train?'倾倒专项 · DP 和 Flow 各训练 6,000 步':'多步位移版 · 水瓶目标 30 mL')+'</h3><p>'+message+'</p>'+
        verifiedTable(labels,rows)+'<small>'+(train?'935 个开发窗口中的 660 个运动窗口。单步误差单位为毫弧度，越小越好。':'同一开发初态复测，不计入独立评测。')+' 核验 '+p.proof.slice(0,12)+'</small></section>';
  }
  function caseStatus(state) {
    return ({WAIT:'未开始',OPEN:'已启动',REVIEW:'待复核',PREFIX_FAIL:'未到起点',START_STATE_OUT_OF_BOUNDS:'初态越界',FAIL:'失败',PASS:'通过',NO_RESULT:'缺测'})[state]||state;
  }
  function operationMap(c,info) {
    if(!info)return '';
    const fc=c.plant==='FC35';
    const names=fc?{A0:'开关柜门',A2:'取瓶',A3:'放瓶',A1u:'开盖',A1r:'回盖',A4:'定量倒液',A2r:'归还试剂',A6:'上搅拌器',A7:'混合与归杯',navigation:'移动',observation:'观察显色与停止搅拌'}:
      {A12_b50_3_setup:'放杯与去皮',A12_weigh_MnOAc:'称量乙酸锰',A12_weigh_LiOAc:'称量乙酸锂',A12_swap_beaker_b50_2:'换杯与去皮',A12_weigh_CA:'称量柠檬酸',A3_dissolve_mix_pH:'混合与调 pH',A4:'上热板与成胶',A5:'加热与干燥',A6:'研磨',transfer_standin:'药匙替代',A7:'装炉与启动',A8:'出炉与关门'};
    const prefix='#detail/'+(fc?'iodine_clock':'solgel')+'/eval/';
    const title=k=>info.labels.includes(k)?'<a href="'+prefix+esc(k)+'">'+esc(names[k]||k)+'</a>':esc(names[k]||k);
    let n=0;
    const rows=info.groups.map(([k,ids])=>{
      const i=n+1;
      n+=ids.length;
      const z=currentTrials(c,k);
      const score=m=>z&&z[m].scored?z[m].wins+'/'+z[m].scored:'—';
      const txt=info.labels.includes(k)?(z?'DP '+score('dp')+' · Flow '+score('flow'):'待评测'):'整链步骤';
      return '<tr><td>'+(i===n?n:i+'–'+n)+'</td><td>'+title(k)+'<br><small style="overflow-wrap:anywhere">'+esc(ids.join(' · '))+'</small></td><td>'+txt+'</td></tr>';
    });
    const transfer=info.transfer;
    return '<details data-procedure-map><summary>逐步对照 · '+n+' 条执行记录与子任务成绩</summary>'+
      '<p>按完整实验的执行顺序排列。点击任务名可查看独立评测。分数为成功次数 / 可判次数，缺测用横线标出。重复出现的任务共用同一组成绩。</p>'+
      (fc?'<p>取瓶与放瓶之间有移动。定量倒液和放回瓶子之间穿插回盖。最后两步检查显色并停止搅拌。</p>':
         '<p><a href="'+prefix+'A0">A0 柜门</a> 的 '+info.external.A0.length+' 条操作另做独立评测。整链从 s01.move 开始，s71 冷却后直接转入 s72。A5 负责干燥。</p>'+
         '<p>s50 使用药匙替代，模拟器只更新物料台账。历史记录中转移 '+transfer.source_mass_g.toFixed(3)+' g，'+transfer.components+' 种成分逐项守恒。未验证真实药匙操作。</p>')+
      verifiedTable(['顺序','任务与步骤','子任务独立评测'],rows)+
      '<p>历史相机位姿 '+info.geometry.pairs.toLocaleString('en-US')+' 对，切换手腕 '+info.geometry.switched+' 次，回读偏差为 0。新整链评测 '+info.trials+' 次。</p>'+
      '<small>步骤 '+esc(info.proof.slice(0,12))+' · 位姿 '+esc(info.camera.slice(0,12))+'</small></details>';
  }
  function measuredWater(x){
    if(!x)return '';
    const d=x.dp,f=x.flow;
    return '<section class="rule" data-fourth-water><h4>第 4 组 · 水瓶倒入 B 杯</h4>'+
      '<p>相同起点下，脚本通过。DP 未达到倒液角度。Flow 触发双臂间距保护，结束时缺少第 '+f.missing_tick+' 步，转移量未知。</p>'+
      verifiedTable(['模型','决策','图像','转移量','判定'],panelCases([['DP',d.decisions,d.views,d.dose.amount_ml+' / '+d.dose.target_ml+' mL','失败'],['Flow',f.decisions,f.views,'未知','缺测']],r=>r))+
      '<p>DP 最大倾角 '+d.dose.peak_deg.toFixed(2)+'°，瓶口到目标的最小水平距离 '+d.dose.min_mouth_xy_mm.toFixed(2)+' mm。两种模型的已记录动作均已复算。</p>'+
      '<small>种子 '+x.seed+' · 核验 '+esc(x.proof.slice(0,12))+'</small></section>';
  }
  function chainPreflight(c) {
    const x=c.verification?.current_activity?.whole_check;
    if(!x)return '';
    const fc=c.plant==='FC35',h=x.old_score,setup=x.readiness;
    const sensors=setup?'<details data-native-setup><summary>整链初始化 · 59 维状态与左右腕挂点已核对</summary>'+
      '<p>原生仿真从独立校验初态开始，停在第 '+setup.settled+' 个物理步。共读取 '+setup.samples+' 个连续状态，未执行实验动作，未出图。</p>'+
      verifiedTable(['状态维度','物体','连杆','腕部挂点索引','起点误差 mm','正式试次'],panelCases([setup],q=>[q.input_width,q.objects,q.links,q.wrist_indices.join(' / '),q.mm.toFixed(4),q.formal_trials]))+
      '<small>运行包 '+esc(setup.native.slice(0,12))+' · 传感器 '+esc(setup.proof.slice(0,12))+'</small></details>':'';
    const ck=x.clock,number=n=>n.toLocaleString('en-US'),io=x.online;
    const control=io?'<details data-bridge-check><summary>控制接口 · 已核对 '+number(io.steps)+' 个物理步</summary>'+
       '<p>逐一重建历史整链的 '+number(io.history)+' 个机器人状态，输入与训练时的读取结果一致。新整链模型仍待训练。</p>'+
       '<p>另用'+(fc?'碘钟取瓶 DP 第 3 次的执行器回读':'炉门 DP 第 6 次的原生命令记录')+'核对控制。每次决策对应 4 个物理步，'+number(io.decisions)+' 次决策，每步 '+io.channels+' 个通道，最大差值 '+io.target_error+'。</p>'+
       '<p>独立推理进程复算了 '+(x.ipc.rows.length/2)+' 项子任务的双模型输出，共 '+(x.ipc.rows.length*4)+' 次决策，指令完全一致。凭证 '+esc(x.ipc.proof.slice(0,12))+'。</p>'+
       '<p>两次子任务均失败。上述检查只验证输入和控制记录，整链评测次数仍为 0。</p><small>原始试次 '+esc(io.source.slice(0,12))+' · 接口检查 '+esc(io.proof.slice(0,12))+'</small></details>':'';
    const timing=ck?'<details data-camera-clock><summary>历史轨迹 · '+number(ck.pairs)+' 个采样时刻，'+ck.switches+' 次换臂</summary>'+
      '<p>每秒记录 120 次物理状态，每隔 4 次取一对画面的位置。'+(fc?'开盖和回盖跟随拧盖手，其他操作跟随执行手。':'保留步骤间隔中的 '+number(ck.interval_pairs)+' 个采样时刻，自动移动时跟随目标工位指定的手臂。')+'</p>'+
      verifiedTable(['已核项目','结果'],[
        '<tr><td>机器人状态</td><td>'+number(ck.observations[0])+' 行 × '+ck.observations[1]+' 维</td></tr>',
        '<tr><td>动作</td><td>'+number(ck.labels[0])+' 行 × '+ck.labels[1]+' 维</td></tr>',
        '<tr><td>子任务相机对照</td><td>'+number(ck.check.pairs)+' 对位姿一致</td></tr>'])+
      '<p>只核对历史时序、位姿和动作。新整链视频 0 对，未加入训练。</p><small>对照凭证 '+esc(ck.proof.slice(0,12))+'</small></details>':'';
    const a=fc?'历史计划缺少三条搅拌指令的设备名，未通过计划预检。新计划已在 A6.4、A6.5、A8.2 标明同一台搅拌器。':'历史记录中 s69 和 s70 按键超力，冷却后炉控仍显示运行。新程序将核对炉门、冷却和程序终态。s50 仍是模拟替代，s71 使用时间快进。';
    return '<section class="pane" data-chain-check><h3>'+esc(c.plant)+' · 新采集程序已预检，尚未采集</h3>'+
      '<p>计划 '+x.steps+' 步'+(fc?'':'，另含 '+(x.logged-x.steps)+' 次移动')+'。3 组种子只做了场景检查。训练、开发和最终评测均未启动。</p>'+
      sensors+operationMap(c,x.procedure)+
      '<details><summary>历史脚本与本轮修改</summary><p>原脚本通过 '+h.robot_passed_first_attempt+' / '+h.robot_steps+' 个机器人步骤。'+a+'</p>'+
      '<small>历史记录 '+esc(x.history.slice(0,12))+' · 新计划 '+esc(x.plan.slice(0,12))+' · 采集程序 '+esc(x.package.slice(0,12))+'</small></details>'+timing+control+
      (x.feedback?'<details data-feedback><summary>双相机与动作回放 · DP 和 Flow 均已核对</summary><p>每个模型使用 9 对存档画面，复算 8 次决策和 32 次执行器读数。未在新场景中执行，整链试次为 0。</p>'+
       verifiedTable(['方法','画面对','决策','控制步','最大回读误差'],panelCases(x.feedback.methods,r=>[r.method==='dp'?'DP':'Flow',r.control.observations,r.control.decisions,r.control.native_ticks,r.control.max_target_error]))+
       (fc?'':'<p>炉门开发相机和整链腕相机的安装位置不同，已分别核对。整链相机仍需用新采集画面验收。</p>')+
       '<small>复核 '+esc(x.feedback.proof.slice(0,12))+'</small></details>':'')+'</section>';
  }
  function trialFacts(rows) {
    const total=state=>rows.filter(item=>item.state===state).length;
    const wins=total('PASS'),failed=total('FAIL'),lost=total('NO_RESULT'),pending=total('REVIEW')+total('OPEN');
    return {wins,failed,lost,pending,valid:wins+failed,closed:wins+failed+lost};
  }
  function pairedReading(cold) {
    return ['dp','flow'].map(m=>{
      const r=trialFacts(cold.rows[m]);
      return (m==='dp'?'DP ':'Flow ')+(r.valid?r.wins+' / '+r.valid:r.pending?'已启动':r.lost?'缺测':'待测');
    }).join(' · ');
  }
  function coldTrials(cold) {
    const rows=['dp','flow'].flatMap(m=>cold.rows[m].map(q=>{
      const metric=q.gates?Object.values(q.gates).filter(Boolean).length+' / 7':'—';
      return '<tr>'+[(m==='dp'?'DP':'Flow')+' 第 '+q.ordinal+' 次',q.seed,caseStatus(q.state),q.first||q.last||'—',q.code||'—',metric,q.decisions?.toLocaleString('en-US')||(q.logged?'已记录 '+q.logged.toLocaleString('en-US'):'—'),(q.proof||q.start).slice(0,10)].map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>';
    }));
    const r=trialFacts(Object.values(cold.rows).flat());
    const tenth=cold.reach?.rows.find(v=>v.ordinal===10&&v.method==='flow');
    const cause=tenth?'<p data-s72-tenth>原组 Flow 第 10 次在 s72 抓门失败。两指连杆原点的中点距把手最近 '+tenth.closest.toFixed(1)+' mm，双侧夹持连续达标 '+tenth.best+' / 30 步。DP 已按规则在第 8 次停止。核验 '+esc(tenth.record.slice(0,12))+'</p>':'';
    const r12=cold.before_grip;
    const approach=r12?'<section class="rule" data-before-grip><h4>原组 Flow 第 12 次 · 靠站时碰撞</h4>'+
      '<p>靠站位置误差 '+r12.error_mm.toFixed(2)+' mm，角度误差 '+r12.error_deg.toFixed(2)+'°，均在允许范围。第 '+r12.tick+' 步，Arm1 的第 2 连杆与右夹指接触，峰值 '+r12.peak+' N，超过 '+r12.threshold+' N 上限。</p>'+
      '<p>本次在 s72.move 判定失败，未进入抓门。下方抓门距离统计只包括实际进入抓门的试次。</p>'+
      '<small>'+r12.audit.decisions+' 次决策 · '+r12.audit.views+' 张图像 · '+r12.audit.command_ticks+' 个控制步 · 复核 '+esc(r12.proof.slice(0,12))+'</small></section>':'';
    return '<div data-cold-trials>'+approach+cause+'<p>'+esc(pairedReading(cold))+'　·　'+r.valid+' 次已计分，'+r.pending+' 次待回读，'+r.lost+' 次缺测。</p>'+
      (cold.review_missing?coldGaps(cold.review_missing):
      (cold.gap?'<p data-cold-gap>第 5 组 Flow 缺测。最后一条进度记录为第 '+cold.gap.last_logged.toLocaleString('en-US')+' 次决策，随后观测校验未通过。缺少控制和轨迹文件，无法确认是状态异常还是图像异常。该次不计入成功率。核验 '+esc(cold.gap.receipt.slice(0,12))+'</p>':'')+
      (cold.guard_gap?'<p data-gap-eight>第 8 组 Flow 缺测。4 次启动在初始化接触检查时均超时，未记录模型决策，缺 6 项输出。4 次启动合计为 1 次缺测。核验 '+esc(cold.guard_gap.record.slice(0,12))+'</p>':'')+
      (cold.gap_rows?'<p data-gap-seven>第 7 组 Flow 也未通过观测校验。最后记录到第 2,900 次决策，缺 5 个输出文件，无法判定状态或图像哪一项异常。核验 '+esc(cold.gap_rows[1].record.slice(0,12))+'</p>':''))+
      '<p>首组接触峰值分别为 DP 1,168.9 N（第 21,968 步）和 Flow 362.9 N（第 3,292 步），都超出 10 N 上限。核验 '+cold.pair.report.slice(0,12)+'</p>'+
      '<details><summary>按模型和初态核对每次独立执行</summary>'+
      verifiedTable(['模型','初态','试次','步骤','原因码','检查通过','决策数','核验记录'],rows)+
      '<p>首组每个模型均核对了 15,000 帧图像、30,000 步控制，传感器和指令复算误差均为 0。DP 恢复初态前 3 次启动超时，第四次进入试验，共计 1 次。缺测单列。两种模型分别在第 8、18、20 次按登记规则判断是否结束。</p></details></div>';
  }
  function previousEvidence(t,c,step){
    const a=c.verification?.latest_receipts;
    if(!a)return '';
    const n=value=>value.toLocaleString('zh-CN');
    const box=(heading,inner,ref)=>'<section class="rule" data-recent="'+esc(t.id)+'"><h3>'+heading+'</h3>'+inner+
      '<small>核验记录 '+esc(ref.slice(0,12))+'</small></section>';
    if(c.plant==='FC35'&&step==='collect'&&a.fields&&['A6','A7'].includes(t.id)){
      const q=a.fields,load=t.id==='A6',samples=q.rows.filter(x=>x.task===t.id&&x.role!=='historical');
      const bits=samples.flatMap(r=>r.bits),count=mask=>n(bits.filter(v=>v&mask).length);
      const ctrl=q.controls.find(x=>x.task===t.id);
      const change=load?'保留 WS 起点，调整搅拌器停靠位置和朝向。':'调整准备台和搅拌器停靠位置，保留原放杯目标，不增加回程步骤。';
      const text=load?'头部相机覆盖源杯 '+count(1)+' 次，目标中心始终在画面外。两路都没有覆盖源杯中心的时刻有 '+n(bits.filter(v=>!(v&3)).length)+' 个。':
        '头部相机没有覆盖任一杯心。腕部覆盖源杯 '+count(2)+' 次，其中 '+n(bits.filter(v=>(v&2)&&(v&8)).length)+' 次也覆盖接收杯。';
      return box((load?'放杯':'倾倒')+' · 侧向工位有视野缺口',
        '<p>'+samples.length+' 条原生轨迹的 '+t.id+'.3 共 '+n(bits.length)+' 个时刻。'+text+'</p>'+
        '<p>按固定相机和实测姿态投影中心点，未检测遮挡。'+(load?'目标点按搅拌器坐标和落位杯心高度计算。':'')+'这批轨迹未获双视角训练准入。</p>'+
        '<p>正向工位开发对照'+(ctrl.started?'已启动':'已登记')+'。'+change+'原路线用冻结评分器复算通过，新路线结果待核验。</p>'+
        fieldCases(q,t.id),q.registration);
    }
    if(c.plant==='FC35'&&step==='eval'&&t.id==='A4'&&a.fixed){
      const q=a.fixed,x=q.first;
      return box('固定脚本对照 · 已结案 '+q.complete+' / '+q.enrolled,
        '<p>按登记顺序启动 '+q.armed+' 次，已通过 '+q.passed+' 次。初态超限和缺测均保留。DP 和 Flow Matching 独立评测另计。</p>'+
        '<p>第 1 次起始抓取偏航 '+x.yaw.toFixed(2)+'°，超过 ±5°。记录出液 '+x.volume+' mL。A.w.2 手部碰撞峰值 '+x.force.toFixed(1)+' N，限值 10 N。后两步未执行，整次未通过。</p>'+
        (q.events?.[1]?.state==='NO_RESULT'?'<p>第 2 次超出 5 小时时限，未写出轨迹。日志已保留，记为缺测。</p>':'')+
        '<small>首次结果 '+esc(x.receipt.slice(0,12))+'</small>',q.registry);
    }
    if(c.plant==='C69'&&step==='collect'&&t.id==='A0'&&a.door){
      const d=a.door;
      return box('试剂柜 · 第 33 步抓把手失败',
        '<p>开发回放前 '+d.valid+' 个操作完成。Arm0 返回此前松手的姿态时撞到柜门，峰值 '+d.peak.toFixed(1)+' N，随后未能抓住把手。</p>'+
        '<p>门角由 '+d.door_before.toFixed(2)+'° 变为 '+d.door_after.toFixed(2)+'°。已启动同一任务表的四点绕行测试。估算最小间隙 '+d.leg_min.toFixed(1)+' mm，需原生回放确认。</p>'+
        '<p>初始静置时的物品位移仍需处理。本次不计入可训练数据。</p>',d.trial);
    }
    if(c.plant==='FC35'&&t.id==='A4'&&step==='collect'&&a.pour){
      const f=a.pour,g=f.geometry;
      const detail=f.holds.map(r=>(r.arm==='Arm0'?'瓶身':'瓶盖')+'轴向 '+r.axis_mm.toFixed(3)+' mm，偏航 '+r.yaw_deg.toFixed(2)+'°').join('。');
      return box('定量倾倒 · 开发脚本'+(f.state==='PASS'?'通过':'未通过'),
        '<p>开发种子 '+f.seed+'。开盖前按登记方式移动瓶组、目标烧杯和邻杯。静置 60 步，在 A.w.l 开始时核对双手。</p><p>'+detail+'。</p>'+
        '<p>目标 '+g.target_ml+' mL，记录 '+g.poured_ml+' mL。出液时核对 '+n(g.flow_ticks_checked)+' 个物理步，几何违规 '+g.violation_ticks+' 步。F4 '+(f.f4?'通过':'未通过')+'。</p>'+
        (a.fixed?'<p>逐步记录中目标烧杯最大位移 '+a.fixed.shift.toFixed(4)+' mm，邻物最大倾角 '+a.fixed.neighbor_tilt.toFixed(3)+'°。本次为开发种子，固定脚本基线和模型成绩见子任务评测。</p>':''),f.receipt);
    }
    if(c.plant!=='C69')return '';
    if(step==='collect'&&a.optics){
      const f=a.optics.find(r=>r.id===t.id);
      if(f){
        const view=(q,title)=>'<figure><img width="256" height="256" loading="lazy" src="data:image/png;base64,'+q.src+'" alt="'+title+'"><figcaption>'+title+' · '+esc(q.sha.slice(0,8))+'</figcaption></figure>';
        const caption=t.id==='A7'?'开始移动炉门':'将坩埚放到炉侧';
        let check='';
        if(t.id==='A8'&&a.s79){
          const r=a.s79;
          const trio=r.cases.map(z=>'<div class="f4compare" data-source-index="'+z.frame+'"><b>第 '+z.frame+' 帧 · 物理步 '+z.tick+'</b>'+
            '<div class="f4thumbs">'+z.images.map((im,j)=>'<figure><img loading="lazy" width="64" height="64" src="data:image/png;base64,'+im.src+'" alt="第 '+z.frame+' 帧 '+['旧腕部','新腕部','头部'][j]+'">'+
            '<figcaption>'+['旧腕部','新腕部','头部'][j]+'<br>极差 '+im.range+'<br>投影 '+z.projected[j]+' px</figcaption></figure>').join('')+'</div></div>').join('');
          check='<div data-occlusion><h3>s79 · 画面有明暗，坩埚仍可能被挡住</h3>'+
            '<p>旧机位在三个时刻接近空白。新机位连续段抽取 192 个时刻，按训练流程编码后缩为 64 × 64，两个视角均未检出近空白。</p>'+
            '<p>按实际关节姿态估算，帧 '+r.blocked[0]+' 至 '+r.blocked[r.blocked.length-1]+' 有 '+r.blocked.length+' 个时刻双视角都看不到坩埚投影，约 '+(r.blocked.length/30).toFixed(2)+' 秒。估算考虑炉体、门、两只手、手指和末端两节连杆。</p>'+
            '<details data-compare-s79><summary>对照三个问题帧和相似度</summary><p>像素极差 ≤ 2 记为近空白。投影为几何估算的坩埚像素数，未做图像分割。</p>'+trio+
            '<p>同一新机位短片与连续段对照。PSNR ≥ 24 dB 且 SSIM ≥ 0.85 时记为符合参考线。</p>'+
            table(['视角','分辨率','符合参考线','最低 SSIM'],r.summary.map(x=>'<tr><td>'+(x.view==='wrist'?'腕部':'头部')+'</td><td>'+x.size+'²</td><td>'+x.passed+' / '+x.n+'</td><td>'+x.low_ssim.toFixed(3)+'</td></tr>'))+
            '<small>相似度 '+esc(r.quality.slice(0,12))+' · 遮挡估算 '+esc(r.geometry.slice(0,12))+'</small></details></div>';
        }
        if(t.id==='A8'&&a.fields)check+=fieldReview(a.fields);
        if(t.id==='A7'&&a.stops){
          const x=a.stops[0];
          check+='<h3>另三次采集 · 两次失败，一次缺测</h3>'+
            '<p>71016 在 s52 停止。坩埚底部高出支撑面 '+x.gap+' mm，容差 '+x.limit+' mm，支撑力 '+x.load+' N。底盘漂移 '+x.base+' mm，连杆碰撞峰值 '+x.force+' N。</p>'+
            '<p>71017 在 s51.move 未找到路线。71018 在模拟器就绪前停止，没有执行动作。三次均未计入可训练数据。</p>';
        }
        if(f.interrupted)check+='<p>首次渲染超时，已单独保留 '+n(f.interrupted.files)+' 个原图文件。该次没有完整视频和时钟回执，未计入训练。重采沿用原计划。</p>';
        return box('双视角原图 · 已检查 '+n(f.times)+' / '+n(f.planned)+' 个时刻',
         '<p>种子 '+f.seed+'，'+esc(f.row)+' '+caption+'。下方两张原图对应计划物理步 '+n(f.tick)+'。</p>'+
         '<div class="raw-shots">'+view(f.images[0],'头部相机')+view(f.images[1],esc(f.wrist)+' 腕部')+'</div>'+
         '<p>'+n(f.times*2)+' 张原图均未检出近空白。此处为抽查记录，完整视频与训练状态请查看本任务的采集和训练明细。</p>'+check,f.review);
      }
    }
    if(step==='collect'&&t.id==='A3_dissolve_mix_pH'&&a.angle){
      const r=a.angle;
      return box('s34 · 抓取成功，邻瓶位移超限','<p>开发种子 '+r.seed+'。水瓶偏移 '+r.change.toFixed(2)+' mm，限值 5 mm。首次超过 0.1 mm 的时刻比稳定抓取窗口早 '+((r.grip-r.first)/120).toFixed(2)+' 秒。</p>'+
        '<p>按关节记录估算，移动前手掌与瓶身相距 '+r.distance.toFixed(2)+' mm。已登记 '+r.probe+'° 接近角对照。保留原始失败记录。</p>',r.review);
    }
    if(step==='train'&&t.id==='A6'&&a.grind){
      const g=a.grind;
      return box('研磨 · 两条轨迹的轮速对照','<p>60003 和 60004 共 '+n(g.inputs.reduce((v,r)=>v+r.windows,0))+' 个动作时刻。两种输入只在 '+g.inputs.reduce((v,r)=>v+r.changed,0)+' 个轮速读数上不同。</p>'+
       '<p>DP 和 Flow Matching 分别使用原始与修正输入，每组计划更新 '+n(g.steps)+' 步。以下仅列已核验的训练权重。开发集验证待完成。</p>'+
       table(['轮速','策略','完成步数','权重摘要'],(g.weights||[]).map(w=>'<tr><td>'+(w.group==='corrected'?'修正':'原始')+'</td><td>'+(w.method==='dp'?'DP':'Flow Matching')+'</td><td>'+n(w.steps)+'</td><td>'+esc(w.weights.slice(0,8))+'</td></tr>')),g.registration);
    }
    if(step==='eval'&&t.id==='A4'&&a.pairs){
      const q=a.pairs,h=q.matches;
      return box('同初态对照 · '+q.comparable+' 组','<p>两种策略均成功 '+h.both_pass+' 组，均失败 '+h.both_fail+' 组。仅 DP 成功 '+h.dp_only+' 组，仅 Flow Matching 成功 '+h.flow_only+' 组。缺测 '+h.missing+' 组。</p>'+
       '<p>实际评测权重为 DP '+esc(q.model.dp.slice(0,12))+' 和 Flow Matching '+esc(q.model.flow.slice(0,12))+'。未达到登记的停止条件，当前成绩不用于启动整链采集。</p>',q.report);
    }
    return '';
  }
  function stageRecord(t,c,step){
    const fmt=n=>n.toLocaleString('zh-CN');
    const o=c.verification?.observed;
    const extra=c.verification?.extra_wheel;
    if(extra&&step==='train'&&t.id==='A2r'){
      const val=key=>extra.wheel[key].toFixed(4);
      return '<section class="rule" data-extra-wheel><h3>额外轨迹 · 轮速预测</h3><p>'+esc(extra.tag)+' 来自原训练和开发划分以外。共 '+fmt(extra.windows)+' 个重叠窗口，涉及跨界的有 '+extra.crossings+' 个。</p>'+
        '<p>轮速平均绝对误差为 DP '+val('pair-dp')+'、Flow Matching '+val('pair-flow')+'、保持当前轮速 '+val('keep')+' rad/s。仅用实测状态预测，未运行闭环。</p><small>复核 '+esc(extra.report.slice(0,12))+'</small></section>';
    }
    if(!o)return '';
    const wrap=(title,text,h)=>'<section class="rule" data-observed="'+esc(t.id)+'"><h3>'+esc(title)+'</h3>'+text+
      '<small>核验记录 '+esc(h.slice(0,12))+'</small></section>';
    const row=a=>'<tr>'+a.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>';
    if(step==='split'&&t.id===o.swap.task){
      const a=o.swap;
      const changes=a.rows.map(d=>row([d.row,fmt(d.full[1]-d.full[0]),fmt(d.cropped[1]-d.cropped[0]),
        (d.difference>0?'+':'')+d.difference]));
      return wrap('早期换杯裁剪 · 补全材质引用前的轨迹差异','<p>原场景 '+fmt(a.ticks[0])+' 步，裁剪复查 '+fmt(a.ticks[1])+' 步，均通过 7 项检查。首次裁剪缺测仍保留。两次全室运行逐值一致。</p>'+
        '<p>首次抓取时，第 '+a.times.q+' 步关节状态出现差异，第 '+a.cup+' 步杯子位置开始偏离。两边的控制指令到第 '+a.times.q_cmd+' 步才出现差异。抓取结束时杯子相距 '+a.at_end.toFixed(2)+' 毫米。</p>'+
        '<details><summary>逐步查看动作时长</summary>'+verifiedTable(['动作','原场景','裁剪复查','差值'],changes)+
        '<p>单位为物理步。各行动作之间还存在未计入行内的过渡时间。开发种子 '+a.seed+'，尚未验证图像与动力学等价。</p></details>',a.receipt);
    }
    if(step==='collect'&&t.id===o.mn.task){
      const a=o.mn, b=a.stats.supplement;
      return wrap('锰盐称量 · 原生采集分组','<p>初批和追加共 '+a.stats.overall.n+' 次，通过 '+a.stats.overall.PASS+' 次。追加数据按预先登记的训练和开发组隔离，开发组不参与拟合。</p>'+
        verifiedTable(['批次','通过','失败','缺测','新增动作'],[['initial','初批'],['training','追加训练'],['development','追加开发']].map(([k,n])=>{
           const s=a.stats[k];return row([n,s.PASS,s.FAIL,s.NO_RESULT,k==='initial'?'—':fmt(s.additional_actions)]);
        }))+'<p>追加的 '+b.n+' 次中，'+b.table+' 次在 s04 抓取时出现 Arm0 第六连杆与合成台接触力超限。'+b.full_rows_rejected+' 次动作行都执行成功，仍未通过整套检查。两组可能重叠。</p>'+
        '<details><summary>核对全部采集试次</summary>'+verifiedTable(['种子','分组','结果','记录'],a.rows.map(r=>row([r.seed,
         ({initial:'初批',training:'训练',development:'开发'})[r.split],({PASS:'通过',FAIL:'失败',NO_RESULT:'缺测'})[r.state],r.receipt.slice(0,10)])))+'</details>',a.receipt);
    }
    if(step==='collect'&&t.id==='A6'){
      return wrap('研磨 · 已复核的双视角样本','<p>下列样本的全景和腕部画面均通过两种分辨率检查。每个动作含四个物理步。</p>'+
        verifiedTable(['种子','每路帧数','动作数','缺帧'],o.grind.map(a=>row([a.seed,fmt(a.frames),fmt(a.actions),0]))),o.grind.at(-1).receipt);
    }
    if(t.id!=='A12_b50_3_setup')return '';
    const s=o.speed, drive=o.driving;
    if(step==='train'){
      const comparison=drive?'<details data-drive-study><summary>双模型轮速误差 · '+drive.scores.dp.groups.all.windows+' 个开发窗口</summary>'+
        '<p>按每个窗口的首组四个控制时刻计算轮速平均绝对误差，单位 rad/s。先修正轮速输入，再把四轮指令向同一个底盘运动收敛。表中使用两条开发轨迹的观测，部分窗口重叠。</p>'+
        verifiedTable(['模型','原始','修正输入','再协调四轮'],Object.entries(drive.scores).flatMap(([m,z])=>Object.entries({all:'全部',first_move:'首段移动',second_move:'持杯移动',manipulation:'其余步骤'}).map(([key,name])=>{
          const v=z.groups[key];return row([modelName(m)+' · '+name,...['before','corrected','projected'].map(k=>v[k].wheel_mae.toFixed(4))]);
        })))+'<small>模型对照 '+esc(drive.compared.slice(0,12))+'</small></details>':'';

      const a=s.tasks.A12_b50_3_setup;
      return wrap('摆杯 · 轮速输入对照','<p>轮角跨界让直接差分产生尖峰。按 120 Hz 原始关节角复核，'+a.episodes+' 条轨迹中有 '+a.frames+' 帧涉及 '+a.changes+' 个轮速读数。最高绝对值从 '+a.peak_raw.toFixed(2)+' 降至 '+a.peak.toFixed(3)+' 弧度／秒。动作标签和图像保持原样。</p>'+
       '<p>开发对照使用相同的 5 条训练和 2 条开发轨迹。快照时 DP 更新 '+fmt(s.progress.dp)+' / '+fmt(s.steps)+' 步，Flow 更新 '+fmt(s.progress.flow)+' / '+fmt(s.steps)+' 步。尚无修正后独立闭环成绩。</p>'+comparison,s.receipt);
    }
    if(step!=='eval')return '';
    const p=o.setup, n=p.counts, last=s.travel.at(-1);
    const causes=x=>x.drift?.length?x.drift.map(d=>d.id+' 漂移 '+d.replay_drift_mm+' mm，参考 '+d.ref_drift_mm+' mm，差值 '+d.delta_mm+' mm 超过 '+d.tol_mm+' mm').join(' · '):x.failed?.join('、')||'';
    const limit=drive?.samples.at(-1);
    const dev=drive?'<div data-drive-development><h4>原版 DP · 开发闭环失败</h4><p>在 '+esc(drive.stage)+' 达到 '+fmt(drive.steps)+' 次决策上限，距目标 '+drive.position.toFixed(3)+' 米，航向误差 '+drive.yaw.toFixed(2)+'°。没有进入抓杯。已回查 '+fmt(drive.views)+' 帧双视角图像与 '+fmt(drive.ticks)+' 个控制时刻。</p>'+
        '<details><summary>指令与实测轮速</summary>'+verifiedTable(['决策','指令','实测','转向限幅'],drive.samples.map(z=>row([z.first+'–'+z.last,z.target.toFixed(4),z.actual.toFixed(4),(100*z.steer_clamped/z.total).toFixed(1)+'%'])))+
        '<p>轮速列为四轮绝对值均值，单位 rad/s。第 201 次以后，相对该点的最大位移为 '+limit.max_mm.toFixed(2)+' 毫米。第 201 至 1,100 次决策中，按无侧滑假设计算的四轮速度相对残差为 DP '+(drive.geometry.model.relative_norm*100).toFixed(1)+'%，示范 '+(drive.geometry.demo.relative_norm*100).toFixed(1)+'%。单次开发运行无法判定停滞原因。</p>'+
        '<small>闭环 '+esc(drive.receipt.slice(0,12))+' · 运动学 '+esc(drive.physics.slice(0,12))+'</small></details></div>':'';

    return wrap('摆杯 · 独立脚本进度','<p>已回传 '+p.events.length+' / '+p.total+'，通过 '+n.PASS+'，失败 '+n.FAIL+'，缺测 '+n.NO_RESULT+'。这是另行登记的脚本组，原冻结试次未动用。两种模型均未在本组评分。</p>'+
      '<details><summary>查看脚本回执</summary>'+verifiedTable(['序号','结果','物理步','回执'],p.events.map(x=>row([x.ordinal,({PASS:'通过',FAIL:'失败',NO_RESULT:'缺测'})[x.state],x.ticks==null?'—':fmt(x.ticks),x.receipt.slice(0,10)])))+
      p.events.filter(x=>x.state==='FAIL').map(x=>'<p>第 '+x.ordinal+' 次　'+esc(causes(x))+'</p>').join('')+'</details>'+dev+
      '<details><summary>原版 DP 移动诊断 · 第 '+last.decision+' 次决策距目标 '+last.policy_goal.toFixed(2)+' 米</summary>'+
      '<p>开发种子 '+s.seed+'，目标 S2_L。第 200 次至第 '+last.decision+' 次决策间，每隔 100 次取样，相对第 200 次的最大位移 '+s.moved.toFixed(2)+' 毫米。仅显示第一段移动。</p>'+
      verifiedTable(['决策','DP 距目标 m','示范距目标 m','两者相距 m'],s.travel.map(r=>row([r.decision,r.policy_goal.toFixed(3),r.expert_goal.toFixed(3),r.gap.toFixed(3)])))+'</details>',p.receipt);
  }


  function stageEvidence(t,c,step){
    const v=c.verification;
    if(c.plant==='C69' && step==='eval' && t.id==='A12_b50_3_setup' && v?.setup_gate){
      const q=v.setup_gate;
      return '<section data-setup-gate><h3>摆杯 · DP 开发相机预检</h3><p>首次独立缓存检查通过 '+q.passed+' / '+q.total+' 张。腕部时刻 '+q.error.tick+' 的 PSNR 为 '+q.error.psnr.toFixed(2)+' dB，低于 24 dB。相机预检中止，策略执行 0 次，未消耗正式试次。</p>'+referenceControls(v)+'<small>预检记录 '+esc(q.receipt.slice(0,12))+'</small></section>';
    }
    if(c.plant!=='FC35')return '';
    const section=(title,body)=>'<section data-retain="'+esc(t.id)+'"><h3>'+title+'</h3>'+body+'</section>';
    const row=items=>'<tr>'+items.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>';
    const fmt=n=>n.toLocaleString('zh-CN'), num=n=>n.toFixed(3), hash=h=>esc(h.slice(0,12));
    if(v?.drive?.tasks[t.id])return driveEvidence(t,v.drive,step);
    if(t.id==='A1u' && step==='eval' && v?.holder)return holderEvidence(v.holder);
    if(t.id==='A3' && step==='eval' && v?.release_event){
      const r=v.release_event;
      return section('DP 放瓶 · 逐时刻读数',
        '<p>瓶身在接触桌面前已经倾斜。松爪后 24 个物理时刻的支撑力中位数为 '+num(r.force)+' N。结束时落点偏差超过 15 mm，瓶身倾倒。</p>'+
        verifiedTable(['事件','物理时刻','倾角 °','离目标 mm'],[['over_5_deg','首次超过 5°'],['support_0.1N','首次支撑超过 0.1 N'],['release','松爪'],['end','结束']].map(([k,n])=>{
          const q=r.events[k];return row([n,q.tick,q.tilt.toFixed(2),q.error_mm.toFixed(2)]);
        }))+'<small>种子 '+r.seed+' · '+r.count+' 次决策 · 开发回执 '+hash(r.receipt)+' · 未计入独立成功率</small>');
    }
    const x=v?.retention;
    if(t.id!=='A4'||!x)return '';
    const phase=['起瓶','定量倾倒','中途复盖 A1r','移回','放瓶','跨动作边界'];
    if(step==='split')return section('实际动作顺序',
      '<p>原登记的四个动作之间还要完成一次复盖。21 条训练轨迹和 6 条开发轨迹均按以下顺序核对。</p>'+
      '<ol class="aseq">'+phase.slice(0,5).map((q,i)=>'<li'+(i===2?' class="insert"':'')+'>'+esc(q)+'</li>').join('')+'</ol>'+
      '<small>复盖属于 A1r。在 A4 连续片段中保留，按四个登记动作统计时单列。</small>');
    if(step==='collect')return section('A4 · 轨迹与双视角核对',
      '<p>训练 21 条，开发 6 条。开发集有 '+fmt(x.sensors)+' 对总览与腕部图像，未发现近空帧，传感器回读与原轨迹一致。</p>'+
      verifiedTable(['窗口归属','训练窗口','开发抽检窗口'],phase.map((name,i)=>row([name,fmt(x.fit[i]),fmt(x.dev[i])])).concat(row(['总计',fmt(x.fit.reduce((a,b)=>a+b,0)),fmt(x.dev[7])])))+
      '<small>用前一帧和当前帧预测后续 8 个状态。开发集每 4 个窗口取 1 个，跨界窗口单列。回执 '+hash(x.sensor_hash)+'</small>');
    if(step==='eval')return section('原生起瓶 · 开发验证',v.lift?liftEvidence(v.lift):'<p>完整 A4 独立成功率仍待测。</p>');
    if(step!=='train')return '';
    const modes={four:'只练四项',continuous:'连续片段','replay-70':'70% / 30%','replay-90':'90% / 10%','replay-100':'100% / 0%'};
    const cards=['dp','flow'].map(m=>{
      const label=m==='dp'?'DP':'Flow Matching', runs=x.curves.filter(a=>a.model===m),best=runs.find(q=>q.pct===70);
      const values=q=>[modes[q.mode],num(q.arm[6]),num(q.arm[2]),num(q.arm[7])];
      return '<div><h4>'+label+'</h4>'+verifiedTable(['四项 / 复盖','四项','复盖','全部'],runs.map(q=>row(values(q))))+
      '<details><summary>核对 70% / 30% 的六条开发轨迹</summary>'+
        verifiedTable(['种子','四项','复盖','全部'],best.paired.map((a,i)=>row([x.traces[i],...a.map(num)])))+
        '<p>权重 '+hash(best.weights)+' · 预测 '+hash(best.receipt)+'</p></details></div>';
    }).join('');
    return section('A4 · 四个登记动作与复盖的配比',
      '<p><b>保留 30% 的复盖样本</b>，两种模型的综合误差都最低。只续训四项时，相比续训前，六条轨迹的四项误差都下降，复盖误差都上升。</p>'+
      '<p><b>第一阶段</b>　各训练 4,200 步，对比只练四项与包含复盖的连续片段。</p>'+
      '<p><b>第二阶段</b>　两种策略各自从第一阶段的连续片段权重续训 1,200 步。每组抽取 38,400 个样本，按四项和复盖分配。</p>'+
      '<small>14 个关节的平均绝对误差，单位 mrad，越低越好。全部 2,493 个窗口含跨界的 52 个。仅为 A4 开发集。</small>'+
      '<div class="columns">'+cards+'</div><small>配比实验回执 '+hash(x.receipt)+' · 完整实验的配比仍待实测</small>'+
      (v.lift?'<details data-specialist><summary>提瓶专项 · 七关节的起点相对动作</summary>'+
      '<p>从 70% / 30% 的两份权重出发，用 21 条轨迹的起瓶段各训练 2,800 步。额外输入为起始关节与步数。对照 6 条开发轨迹中的 60 个窗口，单位为 mrad。</p>'+
      verifiedTable(['模型','原模型','专项','改善轨迹'],['dp','flow'].map(m=>{const q=v.lift.methods[m];return row([m==='dp'?'DP':'Flow',num(q.parent),num(q.current),q.wins+' / 6']);}))+
      '<small>仅比较起瓶臂七关节的预测误差。提瓶高度与滑移见子任务评测。回执 '+hash(v.lift.receipt)+'</small></details>':''));
  }

  function taskLinks(c,t,step){
    const path='#detail/'+(c.plant==='FC35'?'iodine_clock':'solgel')+'/';
    const id=esc(t.id);
    const link=(v,label)=>'<a href="'+path+v+'/'+id+'" data-same-step="'+v+'"'+(v===step?' aria-current="step"':'')+'>'+label+'</a>';
    return '<nav class="task-switch" aria-label="'+esc(t.name)+' · 切换步骤">'+
      link('matrix','↖ 进度表')+flowSteps.slice(0,4).map((s,i)=>link(s,['场景','采集','训练','评测'][i])).join('')+'</nav>';
  }
  function taskFromHash(){
    const parts=location.hash.slice(1).split('/');
    const panel=document.querySelector('#van-body .f4study[data-workflow]');
    if(!panel||parts.length!==4||parts[0]!=='detail'||parts[1]!==panel.dataset.workflow||!parts[3])return;
    if(parts[2]!=='matrix'){
      if(flowSteps.slice(0,4).includes(parts[2]))locateTask(panel,parts[3]);
      return;
    }
    const row=Array.from(panel.querySelectorAll('[data-mx-row]')).find(r=>r.dataset.mxRow===parts[3]);
    if(!row)return;
    row.setAttribute('data-located','');
    row.querySelector('button').focus({preventScroll:true});
    row.scrollIntoView({block:'center',behavior:'instant'});
  }
  function stationStudy(t,c,step){
    const z=c.verification?.current_activity?.station116?.[t.id];
    if(!z||step==='split')return '';
    const parts=z.cases,paired=parts.filter(r=>r.paired===true).length;
    const dev=parts.filter(r=>r.role==='dev').length;
    const num=x=>x.toLocaleString('en-US');
    const total=k=>parts.reduce((n,r)=>n+r[k],0);
    const format=v=>v.toFixed(2);
    const note=t.id==='A0'?'K6 关闭 004 号门仍缺合格训练记录。':'训练涉及五种试剂瓶，开发只覆盖 R1–R4。';
    const table=(fields,rs)=>verifiedTable(fields,rs.map(row=>'<tr>'+row.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>'));
    let out='';
    if(step==='collect'){
      out='<h3>新增 '+parts.length+' 条原生轨迹 · 双视角已验 '+paired+' / '+parts.length+'</h3>'+
       '<p>核对了 '+num(total('observations'))+' 个观测时刻。按 120 Hz 原始轮角重算 '+total('changes')+' 个速度标签和 '+total('sensors')+' 个观测值。'+note+'</p>'+
       '<details><summary>逐条查看入口、操作臂和画面进度</summary>'+
       table(['编号','入口','种子','用途','操作臂','观测数','双视角','凭证'],parts.map(r=>[r.tag,r.entry,r.seed,r.role==='fit'?'训练':'开发',r.arm,num(r.observations),r.paired===true?'通过':r.paired===false?'缺帧':'待核验',r.native.slice(0,10)]))+
       '<small>按完整轨迹划分。排除了前两批机位检查数据。登记 '+z.registration.slice(0,12)+' · 标签 '+z.labels.slice(0,12)+'</small></details>';
    }else if(step==='train'){
      const dp=z.methods.dp,f=z.methods.flow;
      out='<h3>无图像对照 · DP 和 Flow 各 '+num(z.steps)+' 步</h3><p>'+ (parts.length-dev)+' 条训练，'+dev+' 条开发。两种策略各抽样 '+num(z.draws)+' 次，轨迹、时刻和噪声顺序一致。'+note+'</p>'+
        table(['操作臂误差 · mrad','窗口数','保持位置','DP','Flow'],[
          ['未来八步',num(dp.n),format(dp.hold),format(dp.error),format(f.error)],
          ['运动时的第一步',num(dp.moving),format(dp.hold_first),format(dp.first),format(f.first)]])+
        '<details><summary>指标定义和各入口误差</summary><p>每隔 4 帧取一个窗口，取操作臂 7 个关节的绝对误差平均值。运动窗口要求至少一个关节首步目标变化超过 1 毫弧度。</p>'+
        table(['开发轨迹','入口','操作臂','窗口','保持位置','DP','Flow'],dp.rows.map((r,i)=>[r.tag,r.entry,r.arm,r.windows,format(r.held_mrad),format(r.active_mrad),format(f.rows[i].active_mrad)]))+
        '<small>全部开发窗口均从已保存权重复算。DP '+dp.weight.slice(0,10)+' · Flow '+f.weight.slice(0,10)+' · 复核 '+z.proof.slice(0,12)+'</small></details>'+
        '<p class="dim">本对照仅使用相邻两帧的实测状态。独立评测用的专项双视角模型待图像核验后训练。离线误差不计入独立成功率。</p>';
      const six=t.id==='A2r'&&c.verification.current_activity.joint_six;
      if(six){
        const ids=Object.keys(six.windows);
        out='<div data-six-pilot><h3>六项联合试训 · 两种模型各 2,000 步</h3>'+
          '<p>归瓶已加入两条双视角训练轨迹，共 3,773 个可用窗口。暂无归瓶开发样本。专项模型等待余下画面核验。</p>'+
          '<details><summary>查看 40,000 次抽样分配和两份权重</summary>'+
          table(['子任务','训练轨迹','开发轨迹','抽样次数'],ids.map(k=>[k,six.fit[k],six.dev[k],num(six.windows[k])]))+
          '<p>只在训练组抽样。DP 与 Flow 使用相同窗口和噪声，'+num(six.dropped)+' 个窗口隐藏任务标签。未加入整链数据。</p>'+
          table(['模型','权重摘要','训练日志'],six.methods.map(m=>[modelName(m.method),m.checkpoint.slice(0,12),m.log.slice(0,12)]))+
          '<small>训练复核 '+esc(six.proof.slice(0,12))+'</small></details></div>'+out;
      }
      if(z.compare){
        const h=z.compare;
        const rows=[['pick','工作台抓取'],['place','柜内放回'],['both','合计']].map(([key,label])=>{
          const v=h.metrics[key],s=v.scores;
          return [label,v.windows,...['full_dp','phase_dp','full_flow','phase_flow'].map(m=>format(s[m].arm))];
        });
        out+='<div data-return-mix><h4>只训练抓取和放回，误差会更低吗？</h4>'+
          '<p>两种模型的误差都增加了，抓取阶段的变化更大。独立评测保留原来的按时长抽样。</p>'+
          table(['阶段','窗口','DP 原配比','DP 各半','Flow 原配比','Flow 各半'],rows)+
          '<details><summary>如何比较这 523 个窗口</summary><p>原配比从每条训练轨迹的所有时刻抽样，其中 6,941 / 9,583 帧来自规划器移动。各半组每批抓取和放回各抽 16 个窗口，移除所有移动段。模型结构、步数与测试噪声相同。</p>'+
          '<p>两组均在同一批开发窗口上计算未来八步的操作臂平均绝对误差，单位为毫弧度。排除经过移动段的窗口，因此与上方全轨迹误差分开比较。数值越低越好。</p>'+
          '<small>复核 '+esc(h.proof.slice(0,12))+'</small></details></div>';
      }
    }else if(step==='eval'&&z.compare){
      const h=z.compare,r=h.rows;
      out='<h3>独立评测准备 · 5 种试剂瓶各 4 个起点</h3><p>新组脚本已发起 '+r.length+' / 20，已核验 '+r.filter(x=>x.state!=='OPEN').length+' 次。模型等待脚本基线和双视角训练验收。</p>'+
        '<details data-return-panel><summary>查看新组起点和脚本结果</summary>'+
        table(['序号','入口','种子','脚本状态','凭证'],r.map(x=>[x.i,x.entry,x.seed,({OPEN:'待复核',PASS:'通过',FAIL:'失败',NO_RESULT:'缺测',PREFIX_FAIL:'准备失败'})[x.state]||x.state,x.proof.slice(0,10)]))+
        '<p>这组起点与原脚本组及训练轨迹隔离。模型负责抓取和放回，移动沿用原生规划器。脚本成绩单独列示。</p>'+
        '<small>起点登记 '+h.panel.slice(0,12)+' · 训练登记 '+h.refit.slice(0,12)+'</small></details>';
    }else if(step==='eval'&&z.contact){
      const q=z.contact,fail=q.rows.filter(r=>r.entry==='K6.Door004.g');
      out='<h3>K6 关闭 004 号门 · 为什么没有合格样本？</h3><p>4 次均完成关门，但手部与门的接触超过 10 N。另有 1 次未进入任务。这些是训练数据采集记录。</p>'+
        '<details><summary>对照 10 Hz 评分和 60 Hz 原始接触</summary>'+
        table(['轨迹','评分峰值 N','评分步','原始峰值 N','原始步','超限采样','仍保持夹持'],fail.map(r=>[r.tag,r.official.toFixed(1),r.gate_tick,format(r.peak),r.peak_tick,r.active+' / '+r.samples,r.held]))+
        '<p>手部接触按物理步每 12 步评分一次。每 2 步记录一次原始接触。超限采样时，两指各自的把手接触力均达到 1 N。复核 '+q.proof.slice(0,12)+'</p></details>';
    }
    const active=c.verification.current_activity;
    if(t.id==='A0'&&active.door_joint&&['collect','train'].includes(step)){
      const a=active.door_joint, z=active.joint_update.entries.A0;
      const heading=step==='collect'?'七项联合试训 · 另有 4 条双视角轨迹':'七项联合试训 · 双视角 DP 和 Flow';
      const score=step==='train'?'<p>两种模型各训练 2,000 步。单条开发轨迹的 '+num(z.dp.windows)+' 个窗口中，八步手臂平均绝对误差为 DP '+z.dp.current.task_arm_mrad.toFixed(3)+'、Flow '+z.flow.current.task_arm_mrad.toFixed(3)+' 毫弧度。结果仅供开发对照。</p>':'';
      out='<div data-door-joint><h3>'+heading+'</h3><p>K1 和 K6 三条训练轨迹，K6 一条新初态用于开发。共 '+num(a.pairs)+' 对画面。这四条与下方八条专项轨迹分开登记。</p>'+score+
          table(['轨迹','门和操作臂','用途','双视角对数'],a.rows.map(r=>[r.id,r.entry+' · '+r.arm,r.split==='fit'?'训练':'开发',num(r.frames)]))+
          '<small>登记 '+esc(a.registration.slice(0,12))+' · 核验 '+esc(active.joint_update.proof.slice(0,12))+'</small></div>'+out;
    }
    return out?'<section class="rule" data-station-study="'+step+'">'+out+'</section>':'';
  }

  function flowRow(t,c,step) {
    const a=flowStats(t,c),d=a.d,s=a.score,b=t.collection||{},id=esc(t.id),split=step==='split';
    function col(label,first,second){
      return '<div><span class="mini">'+label+'</span><b>'+esc(first)+'</b><small>'+esc(second)+'</small></div>';
    }
    const inputs=d.entries.map(r=>'<li><b>'+esc(r.station)+'</b> · '+esc(r.rows.join(' → '))+'</li>').join('');
    const checks=d.criteria.map(x=>'<li>'+esc(x)+'</li>').join('');
    let audit='';
    if(a.tr)audit+='<p>已训练 '+esc(a.tr.steps)+' 步 · 权重 <span class="mono">'+esc(a.tr.checkpoint_sha256.slice(0,16))+'</span></p>';
    if(s)audit+='<p>独立执行 '+s.wins+' 次成功，'+(s.measured-s.wins)+' 次失败。无结果 '+s.unmeasured+' 次。判定'+esc(a.outcome)+'。评测凭证 '+esc(s.receipt.slice(0,16))+'</p>';
    if(b.expert_preflight)audit+='<p>原正式方案预检未通过 · '+esc(b.expert_preflight.code)+'。退手路径须重新验证。</p>';
    if(b.qc_rejected)audit+='<p>另有 '+b.qc_rejected+' 条未通过质检，已排除。</p>';
    if(t.round2)audit+='<p>第二轮开发检查 '+t.round2.seen8_gate.seen8_wins+'/'+t.round2.seen8_gate.seen8_trials+'，未计入首轮独立成绩。</p>';
    if(t.id==='A4'&&c.plant==='C69')audit+='<p>脚本对照 18/20，含 2 次无结果。腕部视觉开发试次与正式评测分开统计。</p>';
    if(a.n)audit+='<details><summary>逐次采集记录 · '+a.n+'</summary>'+table(['种子','采集结果','回执'],b.dispositions.map(x=>
      '<tr><td>'+esc(x.seed)+'</td><td>'+esc(({PASS:'通过',FAIL:'失败',NATIVE_F4_PASS:'原生与评分通过',NATIVE_OR_F4_FAIL:'原生或评分失败',PREFIX_FAILED:'前置步骤失败',NO_RESULT:'无结果'})[x.state]||x.state)+'</td><td>'+esc(x.receipt_sha256.slice(0,12))+'</td></tr>'))+'</details>';
    const policy=flowPair(c,t.id);
    if(c.place?.task===t.id&&step!=='train')audit+=flowPlace(c.place,step);
    const modelCell=(name,key)=>{
      const r=policy?.[key];
      const known=t.id==='A1u'?c.verification?.known?.models?.[key]:null;
      const curve=t.id==='A12_b50_3_setup'?c.verification?.small:null;
      const official=currentTrials(c,t.id)?.[key];
      if(official)return col(name+' 独立',pairedScore(official),official.claimed!=null?'已核对 '+official.claimed+' · 缺测 '+official.missing:official.started?'已启动 '+official.started+' · 缺测 '+official.missing:'已登记 · 尚未启动');
      const dev=c.verification?.development_runs?.[t.id]?.[key];
      if(dev)return col(name+' 独立','未测',dev.state==='PENDING'?'开发待回传':dev.state==='PASS'?'开发通过':t.id==='A1r'?'开发失败 · 瓶盖滑移':'开发失败 · 未抓稳');
      const note=t.id==='A4'&&c.verification?.arrival?(key==='dp'?'开发抓取失败':'首轮开发中断'):
        a.cover&&!r?a.cover.scope:t.id==='A3'&&(c.verification?.placement_pair?.[key]||key==='flow'&&c.verification?.place)?'开发试次未松开':known?'已知初态 '+known.measured+' / 8 次':curve?(curve.models[key]?'子集离线验证':'子集待复核'):!r?'待训练':!r.live?'仅离线预测':r.live.passed?'开发试次通过':'开发试次失败';
      return col(name+' 独立','未测',note);
    };
    const highlights=step==='eval'?modelCell('DP','dp')+modelCell('Flow','flow')+
        col('历史独立',a.receipt,a.measured)+col('下一步',a.next,d.stations.join(' → ')):
        split?col('工位',d.stations.join(' → '),d.entries.length+' 个入口')+
        col('任务范围',d.entries.reduce((n,r)=>n+r.rows.length,0)+' 行','按登记入口合计')+
        col('裁剪范围',c.verification?.subset?.tasks[t.id]?c.verification.subset.tasks[t.id].traces+' 条轨迹':'待补轨迹','物理等价待验')+col('采集性能','待验证','两组各 200 条'):
        col('采集',a.volume,a.progress)+col('策略训练',a.trained,t.id==='A4'&&c.verification?.retention?'联合 8,000 步 · 专项 4,200 + 1,200 步':a.status)+col('历史独立',a.receipt,a.measured)+col('待办',a.next,d.stations.join(' → '));
    const actual=currentTrials(c,t.id);
    const assessed=actual?Number(actual.dp.scored>0)+Number(actual.flow.scored>0):0;
    return '<details class="line" data-evaluated="'+assessed+'" data-task="'+id+'" data-rated="'+!!s+'" data-trained="'+!!a.tr+'" data-ready="'+a.usable+'">'+
      '<summary class="row"><div><strong>'+esc(t.name)+'</strong><small class="mono">'+id+'</small></div>'+highlights+'</summary>'+
      '<div class="body">'+taskLinks(c,t,step)+recordedChecks(c,t.id,step)+placementFit(c,t.id,step)+(step==='eval'?checkedCohorts(c,t.id)+pourSupport(c,t.id)+samplingReview(c,t.id):'')+stationStudy(t,c,step)+recentEvidence(t,c,step)+stageRecord(t,c,step)+ (split?placementScene(c,t.id)+bottleScenes(c,t.id)+nativeRow(c,t):'')+stageEvidence(t,c,step)+developmentNote(t,c,step)+'<div class="columns"><div><h3>入口与任务边界</h3><p>'+esc(d.stations.join(' → '))+
      (d.starts_holding?' · 入场时已持物':'')+'</p><p>'+esc(d.skills.join(' → '))+'</p><details><summary>查看 '+d.entries.length+
      ' 个入口及动作行</summary><ul>'+inputs+'</ul></details></div><div><h3>通过条件 · 登记原文</h3><ul>'+checks+'</ul></div></div>'+
      '<div class="rule"><p><b>下一步</b>　'+esc(a.next)+'</p>'+audit+'</div>'+flowOffline(d)+'</div></details>';
  }
  function flowS1(ref) {
    const titles=['准备前驱液','加入第二种溶液','完成调节并归还探头','同一坩埚转移与称量','烘箱处理并安全取出','完成热处理并取出','复核皮重与净质量','同一批次连续执行'];
    return flowNotice('独立参考协议 · LiMn₂O₄ S1','7 道子题与 FULL 各有独立入口和报告。下表采用 CP2 v2 题面。候选场景来自 room09 的 SiO₂ 共享布局，仍需绑定 LiMn₂O₄ 的资产、过程和配对回执。与 C69、M2 分开计分。')+
      '<div class="pane"><h3>模型可见输入</h3><p>任务目标、初态说明、操作约束、技能接口与仪器读数。图 1–8 随动作更新，图 9–15 只说明初态。</p>'+
      '<p class="dim">'+esc(ref.tasks[0].cameras.map((v,i)=>(i+1)+' '+v).join(' · '))+'</p>'+
      '<p class="dim">每次 step 或 observe 计一次，拒绝也计入。step 返回最新观测，observe 不推进时间。执行结果以物理回读为准。参考答案与评分器对模型隐藏。</p></div>'+
      '<div class="row head"><b>题目</b><span>候选区域</span><span>调用上限</span><span>物理与性能</span><span>独立成绩</span></div>'+
      ref.tasks.map((t,i)=>'<details class="line" data-s1="'+t.id+'"><summary class="row"><div><b>'+t.id+'　'+esc(t.title)+'</b><small>'+titles[i]+'</small></div>'+
      '<span>'+t.group+' · '+esc(t.station)+'</span><span>'+t.calls+' 次调用</span><span>待配对验收</span><span>未接入成绩</span></summary><div class="body">'+
      '<p>入口 · '+esc(t.entry)+'</p><p>允许技能 · '+esc(t.skills.join(' / '))+'</p><p>验收要求 · '+esc(t.criteria)+'</p><p>报告 · '+esc(t.report)+'</p>'+
      '<p class="dim">'+esc(t.source_task)+' 候选场景 · '+t.collisions.toLocaleString('zh-CN')+' 个碰撞体 · 输入 '+esc(t.inputs.slice(0,12))+' · 题面 '+esc(t.instruction.slice(0,12))+'</p></div></details>').join('');
  }
  function entryLinks(c,tasks,phase){
    const r=c.verification?.entry_reference;
    if(!r||!['split','train'].includes(phase))return '';
    const split=phase==='split', list=r.entries;
    const count=(rows,key)=>rows.filter(x=>x[key]>0).length;
    const columns=split?['入口','登记工位','首个操作','职责行','规划衔接','历史章节匹配']:
      ['入口','训练 / 开发','训练抽样','开发窗口','DP','Flow','保持指令'];
    const total=list.length;
    const items=tasks.map(t=>{
      const group=list.filter(x=>x.task===t.id);
      if(!group.length)return '';
      const rows=group.map(x=>{
        const ids=x.rows.map(esc).join('、');
        const b=x.bridge.length?x.bridge.map(esc).join('、'):'—';
        const station=x.station?esc(x.station):'当前整链缺失';
        const cells=split?[esc(x.start),esc(x.registered),station,ids,b,x.chapters.length?x.chapters.map(esc).join('、'):'未匹配']:
          [esc(x.start),x.fit+' / '+x.dev,x.draws.toLocaleString('zh-CN'),x.dev_windows?x.dev_windows.toLocaleString('zh-CN'):'—',
            ...['dp','flow','hold'].map(m=>x.offline[m]?.arm_mrad.toFixed(3)??'—')];
        return '<tr data-entry-id="'+esc(x.name)+'">'+cells.map(s=>'<td>'+s+'</td>').join('')+'</tr>';
      });
      const used=count(group,'fit'), tested=count(group,'dev');
      return '<details data-entry-group="'+esc(t.id)+'"><summary>'+esc(t.name)+' · '+group.length+' 个入口 · 训练 '+used+' · 开发 '+tested+'</summary>'+
        verifiedTable(columns,rows)+'</details>';
    }).join('');
    return '<details class="pane" data-entries><summary>'+esc(r.plant)+' · '+total+' 个登记入口 · 联合训练覆盖 '+count(list,'fit')+' 个，开发覆盖 '+count(list,'dev')+' 个</summary>'+
      (split?'<p>'+r.chapters+' 个历史章节共用 '+r.masks+' 套裁剪装配，整室另计 1 套。物理层与渲染层共 '+r.checks+' 次结构加载通过。全室与裁剪场景的原生物理等价仍待验证。</p>'+
        '<p>'+(c.plant==='FC35'?'登记的 82 个任务行均能按编号、技能和工位找到对应项。7 个入口另含 12 个规划衔接步骤，单独列出。':'历史 M02.1 采用 k 编号，C69 采用 s 编号，下表不按相似名称匹配。A0 仍在任务登记中，当前 C69 整链没有对应步骤。A7 末尾的 s71 为状态推进。')+'</p>':
        '<p>每个实验的 DP 与 Flow 使用相同的 40,000 个训练窗口。表中按入口汇总，开发误差按轨迹等权平均，单位为 mrad，越小越好。横线表示没有可用的开发数据。</p>')+
      '<p>仅统计本次实验内联合模型。后续专项训练和独立闭环成绩单列。</p>'+items+
      '<small>结构核验 '+esc(r.assembly.slice(0,12))+' · 轨迹与抽样核验 '+esc(r.receipt.slice(0,12))+'</small></details>';
  }
  function flowCells(c) {
    const p=c.spatial, same=c.plant==='FC35';
    const reduction=100*p.cells.reduce((s,z)=>s+1-z.candidate.collisions/z.candidate.full,0)/p.cells.length;
    const diag=p.diagnostics.map(v=>'<tr><td>'+esc(v.model)+'<br><small>'+esc(v.tasks.join(' / '))+'</small></td><td>'+v.wall_ratio.toFixed(2)+'×</td><td>'+v.wheel_rad.toFixed(4)+'</td><td>'+esc(v.object_name)+'<br>'+v.object_mm.toFixed(3)+'</td></tr>');
    return '<section class="pane"><div class="fx spread"><h3>历史子场景 · '+p.cells.length+' 个</h3>'+
      flowTag('可对齐 '+p.matched+' / '+p.historical+' 行',same?'done':'warn')+'</div>'+
      '<p class="dim">记录位姿回放共 '+p.replay_frames.toLocaleString('zh-CN')+' 个时刻。按行号、技能和工位逐行比对，要求行号唯一。'+(same?
      '空间清单与 FC37a 的 124 行一致。下方任务编号按 FC35 登记动作行关联。':
      '旧版 287 行，M2 共有 306 行。任务关联只提示 C69 中的相近操作。例如 C69 的称量与这里的溶液加样使用不同协议，不能共用成绩。')+
      '结构一致不代表物理、视觉或性能验收通过。</p>'+
      '<p><b>v6 · '+p.candidates+' 份候选场景</b>　按章节平均减少 '+reduction.toFixed(1)+'% 碰撞组件。整题并集保留 '+p.full_candidate.collisions.toLocaleString('zh-CN')+' / '+p.full_candidate.full.toLocaleString('zh-CN')+' 个。当前正式采集仍使用全室。</p>'+
      clearanceScreen(c)+
      '<details class="rule"><summary>历史工位对照 · '+diag.length+' 组短测，均未获等价验收</summary><p class="dim">耗时比为全室用时除以裁剪用时。同步列出转向关节及物体位置的最大差异。这些工位沿用旧实验编号，不能把短测加速当作整链采集通过。</p>'+
      table(['工位与任务','耗时比','转向差 / rad','物体差 / mm'],diag)+'</details>'+
      p.cells.map((z,i)=>'<details class="line" data-cell="'+esc(z.id)+'"><summary class="row"><div><b>'+
        (i+1)+'　'+esc(z.name)+'</b><small>'+esc(z.id)+'</small></div><span>'+esc(z.tasks.join(' / ')||'程序或无对应项')+
        '<small>'+(same?'登记任务':'仅功能关联')+'</small></span><span>'+z.same+'/'+z.count+' 行对齐</span><span>'+
        z.observations+' 个回放时刻<small>'+z.ticks.toLocaleString('zh-CN')+' 个物理采样</small></span><span>待原生配对</span></summary><div class="body">'+
        '<p>工位 · '+esc(z.stations.join(' → '))+'</p><p class="dim">场景 '+esc(z.usd.slice(0,12))+
        ' · 入口 '+esc((z.entry||'待绑定').slice(0,12))+' · '+z.colliders.toLocaleString('zh-CN')+' 个碰撞体</p>'+
        '<p>v6 候选 '+esc(z.candidate.key.slice(0,12))+' · '+z.candidate.collisions.toLocaleString('zh-CN')+' / '+z.candidate.full.toLocaleString('zh-CN')+' 个碰撞组件 · CPU 物理层加载耗时比 '+z.candidate.cpu_ratio.toFixed(2)+'×</p>'+
        '<p class="dim">全室耗时除以子场景耗时，只比较打开与遍历。未完成原生运动、连续相机、物理等价与性能复测。</p>'+
        '<details><summary>查看候选缺项与配置标记</summary><p>'+esc(z.candidate.gaps.join(' · '))+'</p></details>'+
        '<a href="index.html#subtasks?experiment='+encodeURIComponent(p.profile)+'&amp;scene='+encodeURIComponent(z.id)+
        '&amp;view=debug">在拆分系统查看场景与轨迹 ↗</a>'+
        table(['原子行','技能','工位','采集单元','回放时刻','整链对照'],z.rows.map(v=>'<tr><td>'+esc(v.row)+'</td><td>'+esc(v.skill)+
        '</td><td>'+esc(v.station)+'</td><td>'+esc(v.cell)+'</td><td>'+v.frames+'</td><td>'+(v.aligned?'结构一致':'需核查')+'</td></tr>'))+'</div></details>').join('')+
      '<p class="dim">空间清单 '+esc(p.sha256.slice(0,12))+' · 逐任务 RGB-D 归档 '+esc(p.atomic_sha256.slice(0,12))+' · 回放覆盖 '+esc(p.coverage_sha256.slice(0,12))+'</p></section>';
  }
  function flowAcquisition(c) {
    const set=c.system_audit?.subtask_capture;
    if(!set)return '';
    const fmt=n=>n.toLocaleString('zh-CN');
    if(c.plant==='FC35'){
      const eligible=set.rows.filter(r=>r.numeric);
      const legacy=eligible.filter(r=>r.collection.startsWith('legacy')).length;
      return '<details data-acquisition class="pane"><summary>相机适配检查　'+set.camera_planned+' / '+eligible.length+' 条已生成采集计划 · '+set.new_visual_pairs+' 条双路核验通过</summary>'+
        '<p>原生轨迹已对齐 '+fmt(set.numeric)+' 个观测时刻。'+legacy+' 条涉及侧向工位，需按更新后的场景重采。'+
        (eligible.length-legacy-set.camera_planned)+' 条需复核工位。生成计划后仍要采集双视角画面并质检。</p>'+
        table(['任务','种子','工位','帧数','图像进度'],eligible.map(r=>'<tr><td>'+esc(r.task)+'</td><td>'+esc(r.seed)+
          '</td><td>'+esc([...new Set(r.stations)].join(' → '))+'</td><td>'+fmt(r.frames)+'</td><td>'+
          (r.image_receipt?'双路核验通过':r.plan?'已制订计划':r.collection.startsWith('legacy')?'侧向，待重采':'待复核工位')+'</td></tr>'))+'</details>';
    }
    const entries=Object.entries(set);
    return '<section class="pane" data-acquisition><h3>新增配对进度</h3><p>每帧观测对应后续四次 120 Hz 动作。配对数统计已从存储读回的视频与动作包，完整数还要求两路画面全程无空帧。</p>'+
      entries.map(([key,x])=>{
        const ctl=x.controls;
        return '<details><summary>'+esc(key==='A8'?'冷却后取出':'空称量杯去皮')+'　'+x.paired+' / '+x.registered+' 条已配对 · '+x.intact+' 条画面完整</summary>'+
          '<p>'+fmt(x.frames)+' 帧观测 · '+fmt(x.transitions)+' 组后续动作 · '+
          (ctl?'校准图 '+ctl.checked+' 张通过，最低 PSNR '+ctl.psnr.toFixed(2)+' dB，最低 SSIM '+ctl.ssim.toFixed(3):'补采相机校准未通过')+'</p>'+
          (x.initial_failure?'<p>首次孤立帧校准中，腕部第 '+x.initial_failure.frame+' 帧的 SSIM 为 '+x.initial_failure.ssim.toFixed(3)+
            '，低于 '+x.initial_failure.threshold+'。'+(ctl?'按原始片段顺序复核相同的八帧，并比对原图和视频。':'需按原始片段的上下文复核同一组画面。')+'</p>':'')+
          x.rows.filter(r=>r.quality?.missing).map(r=>{
            const q=r.quality;
            const views=Object.entries(q.cameras).filter(([,v])=>v['64'].blank||v['256'].blank).map(([v])=>v==='wrist'?'腕部':'总览');
            return '<p><strong>种子 '+r.seed+' · '+views.join('、')+'画面缺失</strong>　'+esc(q.rows.join('、'))+
              ' 第 '+q.intervals.map(a=>a.join('–')).join('、')+' 帧，共 '+q.missing+' 帧。按开发集步长检查，'+q.affected_windows+
              ' / '+fmt(q.development_windows)+' 个输入窗口受到影响。这条轨迹只用于离线分析。</p>';
          }).join('')+
          table(['种子','用途','观测帧','动作组','双视角检查'],x.rows.map(r=>'<tr><td>'+r.seed+'</td><td>'+(r.group==='fit'?'训练':'开发')+
          '</td><td>'+fmt(r.frames)+'</td><td>'+fmt(r.transitions)+'</td><td>'+(r.paired?(r.quality.strict_pass?'完整':'有空帧'):'待补齐')+'</td></tr>'))+'</details>';
      }).join('')+'</section>';
  }
  function flowTransfer(c) {
    const pair=c.system_audit?.historical_transfer;
    if(!pair)return '';
    const {dp,flow}=pair, clock=c.plant==='FC35';
    const arm=s=>(1000*s.arm_rad).toFixed(2), finger=s=>s.finger_mm.toFixed(3);
    const result=(label,score,count)=>'<tr><td>'+label+'</td><td>'+arm(score)+'</td><td>'+finger(score)+'</td><td>'+count+'</td></tr>';
    const better=r=>r.better_than_hold+' / '+r.operations;
    const ranking=dp.rows.map((r,i)=>[r,flow.rows[i]]).sort(([a,f],[b,g])=>
      (b.dp.arm_rad+g.flow.arm_rad)-(a.dp.arm_rad+f.flow.arm_rad));
    return '<section class="pane" data-transfer><h3>历史整链记录 · 跨实验离线测试</h3>'+
      '<p>'+esc(clock?'用 Sol-gel M2 训练，在碘钟 FC37a 上测试':'用碘钟 FC37a 训练，在 Sol-gel M2 上测试')+'。覆盖 '+dp.operations+
      ' 个操作、'+dp.n.toLocaleString('zh-CN')+' 个窗口。每个时刻使用示范观测，未执行预测指令。下表不计入成功率。</p>'+
      table(['预测方法','双臂误差 (mrad)','夹爪误差 (mm)','双臂优于保持原位'],[
        result('保持原位',dp.scores.hold,'基线'), result('DP',dp.scores.dp,better(dp)),
        result('Flow Matching',flow.scores.flow,better(flow))])+
      '<details><summary>训练时见过哪些技能</summary><p>按训练来源是否出现同名技能分组，分别比较双臂均方根误差，单位 mrad。</p>'+
      table(['技能分组','窗口数','保持','DP','Flow'],['seen','unseen'].map(k=>{
        const x=dp.by_skill[k],y=flow.by_skill[k];
        return '<tr><td>'+(k==='seen'?'训练中出现':'训练中未出现')+'</td><td>'+x.clips+'</td><td>'+arm(x.hold)+
          '</td><td>'+arm(x.dp)+'</td><td>'+arm(y.flow)+'</td></tr>';
      }))+'</details><details><summary>查看 '+dp.operations+' 个操作的误差</summary><p>双臂均方根误差，单位 mrad。按两模型误差均值从高到低显示。</p>'+
      table(['操作','技能','保持','DP','Flow'],ranking.map(([x,y])=>'<tr data-transfer-row><td>'+esc(x.id)+'</td><td>'+esc(x.skill)+
        '</td><td>'+arm(x.hold)+'</td><td>'+arm(x.dp)+'</td><td>'+arm(y.flow)+'</td></tr>'))+'</details>'+
      '<details><summary>输入、时间范围与证据</summary><p>两个离线模型各训练 2,400 步。输入双视角图像、相邻关节位置、技能和手臂编号。每个操作抽取 5 个时刻，预测之后 100 至 500 毫秒的关节指令。</p>'+
      '<p>程序、导航、仪器和材料终态未参与这项预测。每个实验只有一条历史示范，无法估计同一实验在新初态上的成功率。</p>'+
      '<p class="dim">报告 '+esc(c.system_audit.transfer_report_sha.slice(0,16))+' · DP '+esc(dp.model.slice(0,12))+
      ' · Flow '+esc(flow.model.slice(0,12))+'</p></details></section>';
  }
  function lossStudy(cur,rows){
    if(!cur.weighted)return '';
    const models=['dp','flow'],profiles=['first','fingers'];
    const labels={first:'提高首步权重',fingers:'提高夹爪位置权重'};
    const values=v=>(v>0?'+':'')+v.toFixed(4);
    const model=m=>m==='dp'?'DP':'Flow';
    const intro=profiles.flatMap(group=>models.map(m=>({group,m,study:cur.weighted[group]})));
    const metrics=r=>['first_arm_mrad','arm_mrad','finger_mm','wheel_rad_s'].map(k=>r?values(r[k]):'待核验');
    const verified=profiles.filter(k=>cur.weighted[k].proof);
    const panel=group=>{
      const s=cur.weighted[group];
      const entries=rows.filter(r=>s.matched.dp.task[r.id]).flatMap(r=>models.map(m=>({m,name:r.name,row:s.matched[m].task[r.id]})));
      return '<details data-loss-profile="'+group+'"><summary>'+labels[group]+' · '+s.count+' 项逐项核对</summary>'+
        verifiedTable(['任务','模型','首步手臂','全段手臂','夹爪','轮速'],panelCases(entries,v=>[v.name,model(v.m),
          ...['first_arm_mrad','arm_mrad','finger_mm','wheel_rad_s'].map(k=>values(v.row[k].difference))]))+
        '<small>复算 '+esc(s.proof.slice(0,12))+' · DP '+esc(s.models.dp.slice(0,12))+' · Flow '+esc(s.models.flow.slice(0,12))+'</small></details>';
    };
    return '<details data-loss-study><summary>训练损失对照 · '+verified.length+' / 2 组已核验开发误差</summary>'+
       '<p>两组都已完成 DP 和 Flow 训练。每次只改一个条件，分别把首步动作或夹爪位置的权重加倍，再把平均权重归一到 1。训练轨迹、抽样顺序、噪声和 2,000 步预算与原版一致。</p>'+
       '<p>表中是相对原版的误差变化。使用任务提示，每项任务等权。负数表示误差下降。手臂用 mrad，夹爪用 mm，轮速用 rad/s。独立评测沿用原登记权重。</p>'+
       verifiedTable(['改动','模型','首步手臂','全段手臂','夹爪','轮速'],panelCases(intro,x=>[labels[x.group],model(x.m),...metrics(x.study.change?.[x.m])]))+
       verified.map(panel).join('')+'<small>训练记录　'+profiles.map(g=>labels[g]+' '+esc(cur.weighted[g].training.slice(0,12))).join(' · ')+'</small></details>';
  }
  function trainingBudget(b,rows,extraReturn) {
    if(!b)return '';
    const models=['dp','flow'],names={dp:'DP',flow:'Flow'};
    const items=rows.filter(t=>Object.hasOwn(b.matched.dp.task,t.id));
    const pair=v=>v.before.toFixed(3)+' → '+v.after.toFixed(3);
    const rowsFor=mode=>items.flatMap(t=>models.map(m=>({name:t.name,model:names[m],...b.matched[m][mode][t.id]})));
    const byTask=mode=>verifiedTable(['任务','模型','手臂 mrad','夹爪 mm','轮速 rad/s'],
       panelCases(rowsFor(mode),r=>[r.name,r.model,pair(r.arm_mrad),pair(r.finger_mm),pair(r.wheel_rad_s)]));
    const mean=(m,axis)=>items.reduce((s,t)=>s+b.matched[m].task[t.id][axis].difference,0)/items.length;
    const change=n=>(n>0?'+':'')+n.toFixed(3);
    const risk=m=>items.filter(t=>b.matched[m].task[t.id].finger_mm.difference>0).map(t=>t.name);
    const more=b.more, matches=more?items.flatMap(t=>models.map(m=>({name:t.name,model:names[m],...more.matched[m].task[t.id]}))):[];
    const extended=more?'<details data-budget-more><summary>固定 2,000 步 · 增加 7 条训练轨迹</summary>'+
      '<p>训练轨迹由 36 条增至 43 条，补入研磨和锰盐称量数据。每项仍抽样 5,000 次。只比较已训练且沿用原开发轨迹的 5 项任务，新增的 3 条开发轨迹单独保留。</p>'+
      '<p>两种模型在 A7 和 A8 的手臂误差均上升。表中使用任务提示，箭头从原训练集指向扩充后的训练集。</p>'+
      verifiedTable(['任务','模型','手臂 mrad','夹爪 mm','轮速 rad/s'],
       panelCases(matches,r=>[r.name,r.model,pair(r.arm_mrad),pair(r.finger_mm),pair(r.wheel_rad_s)]))+
      '<small>补采对照 '+esc(more.proof.slice(0,12))+'</small></details>':'';
    const late=b.late?.scores;
    const series=(m,axis,group=late)=>pair({before:group['cups-01'][m].A2r.mae.task[axis],after:group['exposure-01'][m].A2r.mae.task[axis]});
    return '<details data-budget><summary>训练对照 · 2,000 步与 2,667 步'+(more?'，以及补采效果':'')+'</summary>'+
      '<p>在相同的 '+b.n+' 条开发轨迹上比较 '+items.length+' 项任务。每次训练都从头开始，数据来源相同，每批 20 个窗口，总抽样从 40,000 增至 53,340 次。抽样次序和学习率进度也随之变化。</p>'+
      '<h4>使用任务提示时，误差变了多少</h4><p>每项任务权重相同。负数表示误差下降。夹爪误差上升的任务单列。</p>'+
      verifiedTable(['模型','手臂变化 mrad','夹爪变化 mm','夹爪误差上升'],
        panelCases(models,m=>[names[m],change(mean(m,'arm_mrad')),change(mean(m,'finger_mm')),risk(m).join('、')||'无']))+
      '<p>下面各项均为平均绝对误差，箭头从 2,000 步指向 2,667 步。闭环成功率另计。</p>'+
      '<div data-budget-tasks>'+byTask('task')+'</div><details data-budget-blind><summary>隐藏任务提示后的结果</summary>'+byTask('plant')+'</details>'+
      (late?'<h4>另测归瓶 · Ea2r016</h4><p>这条归瓶轨迹在两次训练完成后采集，486 个窗口单独计算，保持原位的手臂误差为 '+late['cups-01'].dp.A2r.mae.hold.arm_mrad.toFixed(3)+' mrad。</p>'+
        verifiedTable(['模型','手臂 mrad','夹爪 mm'],panelCases(models,m=>[names[m],series(m,'arm_mrad'),series(m,'finger_mm')]))+
        '<small>归瓶核验 '+esc(b.late.proof.slice(0,12))+'</small>':'')+
      (extraReturn?'<div data-return17><h4>另测归瓶 · Ea2r017</h4><p>新增 473 个开发窗口。手臂误差从 2,000 步到 2,667 步继续下降。保持原位为 4.849 mrad。两条补采轨迹均未进入独立成绩。</p>'+
       verifiedTable(['模型','手臂 mrad','夹爪 mm'],panelCases(models,m=>[names[m],series(m,'arm_mrad',extraReturn.scores),series(m,'finger_mm',extraReturn.scores)]))+
       '<small>归瓶核验 '+esc(extraReturn.proof.slice(0,12))+'</small></div>':'')+
      extended+'<p class="dim">对照核验 '+esc(b.proof.slice(0,12))+' · DP '+esc(b.models.dp.slice(0,12))+' · Flow '+esc(b.models.flow.slice(0,12))+'</p></details>';
  }
  function cameraStudy(study,rows) {
    if(!study)return '';
    const {seen,unseen}=study.macro;
    const total=seen.trajectories+unseen.trajectories;
    const title={dp:'DP',flow:'Flow'};
    const methods=Object.keys(title);
    const heads=['双视角','仅全景','仅腕部','全遮挡','固定首帧'];
    const read=(g,m)=>study.modes.map(mode=>g.scores[m+'_plant'][mode].first_arm_mrad.toFixed(4));
    const blocks=[['训练内',seen],['未训练',unseen]];
    const overview=blocks.flatMap(([label,g])=>methods.map(m=>[label+' · '+title[m],...read(g,m)]));
    const taskSections=blocks.map(([label,g],index)=>{
      const group=rows.filter(t=>study.tasks[t.id]?.seen===(index===0));
      return '<details data-camera-group="'+index+'"><summary>'+label+' · '+g.tasks+' 项，'+g.trajectories+' 条轨迹</summary>'+
        group.map(t=>{
          const q=study.tasks[t.id];
          return '<h4>'+esc(t.name)+' · '+q.trajectories+' 条，'+q.windows+' 个窗口</h4>'+
            verifiedTable(['模型',...heads],panelCases(methods,m=>[title[m],...read(q,m)]));
        }).join('')+'</details>';
    });
    return '<details data-camera-study><summary>相机输入对动作预测的影响 · '+total+' 条开发轨迹</summary>'+
      '<p>隐藏任务提示，比较首段机械臂动作的平均绝对误差。单位为毫弧度，越低越好。每个任务等权。</p>'+
      verifiedTable(['任务 / 模型',...heads],panelCases(overview,r=>r))+
      '<p>每条轨迹取 40 个窗口。保持真实状态和采样噪声相同，遮挡的画面填中灰，固定首帧则全程重复起始画面。结果仅用于开发诊断，不计入闭环成功率。</p>'+
      taskSections.join('')+'<p class="dim">方案 '+esc(study.plan.slice(0,12))+' · 复核 '+esc(study.proof.slice(0,12))+'</p></details>';
  }
  function additionalReview(study,rows){
    const fmt=v=>v.toFixed(4);
    if(study.supplement){
      const names=Object.fromEntries(rows.map(t=>[t.id,t.name]));
      return '<details data-added-evaluation><summary>补测 · 归还试剂与 B 杯倾倒</summary>'+
         '<p>原有 44 条开发轨迹覆盖 7 项。再用 3 条已预留的开发轨迹检查原模型，9 项都取得了开发误差。补测的轨迹、种子和数据摘要与原清单无重叠。</p>'+
         verifiedTable(['任务','轨迹','窗口','来源'],panelCases(study.added,r=>[names[r.task],r.id,r.samples,r.hash.slice(0,12)]))+
         '<p>两种模型都使用相同的真实观测和噪声。补测只用来检查动作预测，独立成功率另计。</p>'+
         '<small>预留清单 '+esc(study.extra_inputs.slice(0,12))+' · 回算 '+esc(study.supplement.slice(0,12))+'</small></details>';
    }
    if(!study.comparison)return '';
    const cmp=study.comparison;
    const active=rows.filter(t=>t.seen&&t.dev);
    const data=panelCases(active,t=>{
      const vals=['dp','flow'].map(k=>cmp[k].task[t.id].arm_mrad);
      return [t.name,t.dev,...vals.flatMap(z=>[fmt(z.before),fmt(z.after)])];
    });
    const summary=['dp','flow'].map(k=>active.filter(t=>cmp[k].task[t.id].arm_mrad.difference<0).length);
    return '<details data-added-evaluation><summary>加一条称锰盐轨迹后，各任务误差如何变化？</summary>'+
       '<p>沿用 23 条开发轨迹，在 43 条训练轨迹之外加入 22055 号记录。两次训练的步数与各任务抽样次数相同。含任务提示时，以下 '+active.length+' 项中，DP 有 '+summary[0]+' 项误差下降，Flow 有 '+summary[1]+' 项下降。</p>'+
       verifiedTable(['任务','开发轨迹','DP 之前','DP 本轮','Flow 之前','Flow 本轮'],data)+
       '<p>手臂动作误差以毫弧度计，越低越好。只比较两版都参加训练且有开发数据的任务。单次训练差异还受轨迹抽样影响。</p>'+
       '<small>训练输入 '+esc(study.new_source.slice(0,12))+' · 前次 '+esc(study.previous.slice(0,12))+' · 本次 '+esc(study.proof.slice(0,12))+'</small></details>';
  }
  function startComparison(study,rows){
    const fit=study.starts;
    if(!fit)return '';
    const number=n=>n.toLocaleString('zh-CN');
    const names=Object.fromEntries(rows.map(t=>[t.id,t.name]));
    const models={dp:'DP',flow:'Flow Matching'};
    const parts={arm:'手臂',grip:'夹爪',wheel:'车轮'};
    const flags={arm_start:'手臂启动',grip_start:'夹爪启动',arm_continuation:'动作延续',arm_quiet:'静止误动',first_arm:'手臂误差'};
    const verdict=m=>{
      const s=fit.screen[m];
      const failures=Object.entries(s.criteria).filter(([,yes])=>!yes).map(([k])=>flags[k]);
      return s.passed?'通过开发集筛查':'未通过 · '+failures.join('、');
    };
    const all=fit.tasks.filter(t=>t.task==='all');
    const ratio=(x,k)=>x[k]?number(x[k+'_direction'])+' / '+number(x[k]):'—';
    const delta=(t,k)=>t.before[k]?number(t.before[k+'_direction'])+' → '+number(t.after[k+'_direction'])+' / '+number(t.before[k]):'—';
    const short=all.filter(t=>t.kind==='arm').map(t=>{
      const pair=fit.screen[t.model].arm_error;
      return [models[t.model],ratio(t.before,'start'),ratio(t.after,'start'),pair.map(q=>q.toFixed(3)).join(' → '),verdict(t.model)];
    });
    const list=(items,detail)=>verifiedTable([detail?'任务':'部位','模型','启动命中','延续命中','静止误动','不一致'],panelCases(items,t=>[
      detail?names[t.task]:parts[t.kind],models[t.model],delta(t,'start'),delta(t,'moving'),
      t.before.rest?number(t.before.rest_trigger)+' → '+number(t.after.rest_trigger)+' / '+number(t.before.rest):'—',number(t.before.disagreement)]));
    return '<details data-start-comparison><summary>动作启动 · 两种采样方式对照</summary>'+
      '<p>两种模型各训练 2,000 步。保持 '+number(fit.counts.planned)+' 次抽样的任务和轨迹顺序、初始参数与噪声不变，专项版在原轨迹内换了 '+number(fit.counts.changed)+' 个窗口，增加手臂和夹爪启动时刻的占比。</p>'+
      '<p>开发集 '+fit.episodes+' 条轨迹，隐藏任务提示。手臂启动命中要求第一步预测幅度达到阈值，并与目标、实测位移的方向都一致。误差为轨迹等权的第一步手臂误差。表中结果不计入闭环成功率，当前评测权重保持不变。</p>'+
      verifiedTable(['模型','原版启动命中','专项版启动命中','误差 mrad','开发集筛查'],panelCases(short,v=>v))+
      '<details data-start-detail><summary>查看各部位和各任务的变化</summary>'+
      '<p>表中按“原版次数 → 专项版次数 / 共同样本数”显示。启动和延续看方向命中，静止看误动。目标与实测的运动状态或方向不一致时单列。缺少对应样本时显示横线。</p>'+
      list(all,false)+'<p><b>各任务的手臂动作</b></p>'+list(fit.tasks.filter(t=>t.task!=='all'&&t.kind==='arm'),true)+
      '<p>每隔 4 个时刻取一个窗口，跳过首个没有历史观测的窗口。手臂最大关节位移 5 mrad、夹爪开度变化 1 mm、轮速 0.1 rad/s 为本次分析阈值。前一帧未达标而此时达标记为启动，两帧均达标记为延续。</p>'+
      '<p>通过筛查要求手臂启动命中增加、夹爪启动命中不减少、手臂延续命中率降幅不超过 1 个百分点、静止误动率增幅不超过 0.5 个百分点、手臂误差增幅不超过 2%。</p></details>'+
      '<details data-start-average><summary>探索性对照 · 原版占 75%，专项版占 25%</summary>'+
      '<p>看到碘钟专项版的误差升高后，固定这个比例，在两条实验线上分别混合同类模型的动作预测。沿用上表的五项检查。结果只反映同一开发集上的变化。</p>'+
      verifiedTable(['模型','手臂启动','夹爪启动','手臂延续','静止误动','误差 mrad','筛查'],panelCases(['dp','flow'],m=>{
        const q=fit.blend.summary[m],a=q.candidate.arm;
        return [models[m],ratio(a,'start'),ratio(q.candidate.grip,'start'),ratio(a,'moving'),
          number(a.rest_trigger)+' / '+number(a.rest),q.errors[2].toFixed(3),q.passed?'通过':'未通过'];
      }))+'<small>对照 '+esc(fit.blend.proof.slice(0,12))+' · 方案 '+esc(fit.blend.plan.slice(0,12))+'</small></details>'+
      '<small>方案 '+esc(fit.plan.slice(0,12))+' · 开发集对照 '+esc(fit.proof.slice(0,12))+'</small></details>';
  }
  function overlapReview(study,rows){
    const x=study.overlap;
    if(!x)return '';
    const names=Object.fromEntries(rows.map(t=>[t.id,t.name]));
    const n=v=>v.toLocaleString('zh-CN'), f=v=>v.toFixed(3);
    const cue=v=>v==='plant'?'隐藏':'提供';
    const pair=v=>f(v.current)+' → '+f(v.half);
    const byTask=Object.entries(x.tasks).map(([key,data])=>{
        const [task,model,mode]=key.split('/');
        return {name:names[task],model,mode,...data};
    });
    const total=x.results.reduce((t,v)=>t+v.values.arm_mrad.better,0);
    return '<details data-action-overlap><summary>连续动作对照 · '+n(x.observations)+' 个对齐时刻</summary>'+
      '<p>在 '+x.episodes+' 条开发轨迹上，比较当前预测与两次预测的平均值。'+x.comparisons+' 组对照中有 '+total+' 组的手臂误差下降。本轮保留当前预测。</p>'+
      '<p>每隔 4 个时刻取一段 8 步预测。上一段第 5 步与本段第 1 步指向同一时刻，两者各占一半。每条轨迹的第一段不参与比较，取平均时只使用同一条轨迹。</p>'+
      '<p>数值为当前预测 → 取平均后。先在每项内按轨迹等权平均，再按任务等权平均。隐藏任务提示时也包含未参与训练的任务。</p>'+
      verifiedTable(['方法','提示','任务数','手臂 mrad','手指 mm','转向 mrad','轮速 rad/s'],panelCases(x.results,r=>[r.model==='flow'?'Flow':'DP',cue(r.cue),r.tasks,
        ...['arm_mrad','finger_mm','steer_mrad','wheel_rad_s'].map(key=>pair(r.values[key]))]))+
      '<details data-overlap-tasks><summary>逐项核对手臂误差 · '+x.comparisons+' 组</summary>'+
      verifiedTable(['任务','模型','提示','轨迹','时刻','当前 mrad','上次 mrad','平均后 mrad'],panelCases(byTask,r=>[r.name,r.model==='flow'?'Flow':'DP',cue(r.mode),
        r.episodes,n(r.observations),...['current','prior','half'].map(k=>f(r.means[k].arm_mrad))]))+'</details>'+
      '<p>使用原开发轨迹的观测。没有将预测发给机器人，不计入闭环成功率。复算 '+esc(x.proof.slice(0,12))+' · 数据 '+esc(x.source.slice(0,12))+'</p></details>';
  }
  function rosterReview(c,tasks,key,compact) {
    const cur=c.verification?.current_activity;
    const study=cur?.latest_fit||cur?.roster;
    if(!study)return jointUpdate(c,tasks,key,compact);
    const n=v=>v.toLocaleString('zh-CN');
    const label=t=>t.name.split('：').at(-1);
    const rows=tasks.map(t=>({name:label(t),id:t.id,...study.tasks[t.id]}));
    const missing=rows.filter(t=>!t.fit),seen=rows.filter(t=>t.fit);
    const text=items=>items.map(t=>esc(t.name)).join('、');
    const needed=missing.length?'<p><b>还缺训练轨迹</b>　'+text(missing)+'</p>':'';
    const samples=[...new Set(seen.map(t=>t.draws))].sort((a,b)=>a-b).map(n).join(' 至 ');
    const intro='<p>'+study.fit+' 条训练轨迹，'+study.dev+' 条开发轨迹。DP 和 Flow 各训练 2,000 步，每项抽样 '+samples+' 次。</p>';
    const title=seen.length+' / '+tasks.length+' 项';
    if(compact)return '<details class="pane" data-current-joint><summary>联合训练已覆盖 '+title+(missing.length?' · 查看缺口':' · 查看数据')+'</summary>'+needed+intro+
      '<p>表中单项训练和联合训练分开列出。独立评测使用该项登记的模型。</p>'+flowButton(key+'/train','查看每项的抽样和误差 →')+'</details>';
    const format=v=>Number.isFinite(v)?v.toFixed(3):'未测';
    const perTask=panelCases(rows,t=>[t.name,t.fit+' / '+t.dev,t.seen?n(t.draws):'未训练',t.seen?n(t.unique)+' / '+n(t.windows):'—',
      t.seen?(t.dev?'已测开发误差':'缺开发集'):(t.dev?'仅有开发集':'缺训练数据')]);
    const errors=(items,mode)=>verifiedTable(['任务','开发轨迹','评测窗口','保持原位','DP','Flow'],panelCases(items,t=>[t.name,t.dev,n(t.evaluated),
      ...['hold','dp_'+mode,'flow_'+mode].map(k=>format(t.arm_mrad[k]))]));
    const scored=seen.filter(t=>t.dev),blind=missing.filter(t=>t.dev);
    const worse=scored.filter(t=>['dp','flow'].every(m=>t.arm_mrad[m+'_task']>t.arm_mrad.hold));
    const gap=seen.filter(t=>!t.dev);
    return '<section data-roster class="pane"><h3>联合训练 · '+title+'</h3>'+intro+needed+
      (gap.length?'<p><b>已训练，缺开发集</b>　'+text(gap)+'</p>':'')+streamReview(cur.stream_checks,rows)+additionalReview(study,rows)+startComparison(study,rows)+overlapReview(study,rows)+
      '<details data-roster-data><summary>每项用了多少数据</summary>'+
      '<p>先按任务均分，再从训练轨迹抽取连续 8 步动作。去重窗口按轨迹和起始时刻计数。开发轨迹不参与训练。</p>'+
      verifiedTable(['任务','训练 / 开发','抽样次数','去重窗口 / 可用窗口','开发验证'],perTask)+
      '<p>输入为连续两个时刻的全景图、腕部图和 59 维状态。40,000 次抽样中，'+n(study.hidden)+' 次隐藏任务提示。两种模型使用相同样本和噪声。</p></details>'+
      '<details data-roster-mae><summary>机械臂动作误差 · '+scored.length+' 项有训练和开发数据</summary>'+
      '<p>每隔 4 帧评估一次，先算 8 步平均绝对误差，再按轨迹等权平均。单位为毫弧度，越低越好。保持原位用当前关节角预测未来动作。</p>'+
      (worse.length?'<p><b>两种模型误差都高于保持原位</b>　'+text(worse)+'</p>':'')+
      '<h4>使用任务提示</h4>'+errors(scored,'task')+'<h4>隐藏任务提示</h4>'+errors(scored,'plant')+
      (blind.length?'<h4>未参加训练的任务 · 隐藏任务提示</h4>'+errors(blind,'plant'):'')+
      '<p>这里使用开发轨迹中的真实观测。机器人自主执行的成功率请看子任务评测。</p>'+flowButton(key+'/eval','查看独立闭环评测 →')+
      '<p class="dim">训练核验 '+esc(study.audit.slice(0,12))+' · 开发核验 '+esc(study.proof.slice(0,12))+' · DP '+esc(study.weights.dp.slice(0,12))+' · Flow '+esc(study.weights.flow.slice(0,12))+'</p></details>'+
      (cur.roster_baseline?'<h4>早期八任务版 · 训练对照</h4><p>以下视角、步数和损失权重对照使用八任务版，取杯仅用作未训练任务测试。</p>':study.comparison?'<h4>早期训练对照</h4><p>以下视角和采样方案使用较早的模型，测量条件见各表。</p>':'')+
      cameraStudy(cur.camera_study,rows)+trainingBudget(cur.budget,rows,cur.return17)+lossStudy(cur,rows)+
      '<details data-roster-history><summary>早期版本和训练步数对照</summary>'+jointUpdate(c,tasks,key,false)+'</details></section>';
  }
  function pairedWeights(c,id){
    const v=c.verification, a=v?.current_activity;
    if(!v)return !!flowPair(c,id);
    return !!(a?.roster?.tasks[id]?.fit||a?.joint_update?.entries?.[id]?.fit||a?.joint_six?.fit[id]||v.coverage?.[id]||v.joint?.rows?.[id]||a?.paired_fit?.task===id||
      (id==='A8'&&a?.furnace_fit)||(id==='A1u'&&a?.extended)||(id==='A1r'&&a?.water_pairs));
  }
  function jointUpdate(c,tasks,key,compact){
    const x=c.verification?.current_activity?.joint_update;
    if(!x)return '';
    const n=v=>v.toLocaleString('zh-CN'),water=c.plant==='FC35';
    const label=t=>t.name.split('：').at(-1);
    const missing=tasks.filter(t=>!x.entries[t.id].fit).map(label);
    const heading='<h3>前期联合训练 · '+x.tasks+' / '+tasks.length+' 项</h3>';
    const intro='<p>'+x.fit+' 条训练，'+x.development+' 条开发。DP 和 Flow 各训练 2,000 步。</p>';
    const needs='<p><b>还缺训练轨迹</b>　'+missing.map(esc).join('、')+'</p>';
    if(compact)return '<details class="pane" data-current-joint><summary>联合训练已覆盖 '+x.tasks+' / '+tasks.length+' 项 · 查看缺口</summary>'+intro+needs+
      '<p>本轮只使用子任务数据。各任务独立成功率仍按已登记的模型统计。</p>'+flowButton(key+'/train','查看训练对照 →')+'</details>';
    const rows=tasks.filter(t=>x.entries[t.id].fit);
    const compare=(z,m,mode)=>{
      const v=z[m],col=mode+'_arm_mrad';
      if(!v.current)return '未测';
      const next=v.current[col].toFixed(3);
      return v.prior?v.prior[col].toFixed(3)+' → '+next:'新增 '+next;
    };
    const data=panelCases(rows,t=>{
      const z=x.entries[t.id];
      return [label(t),z.fit+' / '+z.dev,n(z.draws),n(z.dp.windows),compare(z,'dp','task'),compare(z,'flow','task')];
    });
    const note=water?'2,000 步对照只新增柜门。沿用原先的 7,732 个窗口，另测柜门 198 个窗口。归瓶暂无开发轨迹。':
      '炉门误差下降，称量杯上秤、成胶误差上升。入炉和溶解调酸各只有 1 条训练示范。';
    const trial=x.exposure;
    const budgetTable=trial?'<details data-exposure><summary>增加训练步数后，手臂和夹爪的误差怎么变？</summary>'+
      '<p>同一批 156 条训练轨迹和 43 条开发轨迹。保留原有 40,000 次抽样，增加到 46,680 次。每项约 6,669 次。抽样顺序和学习率随训练步数调整。</p>'+
      '<p><b>2,000 → 2,334 步</b>　6 项手臂误差均下降。柜门的两种模型、放杯的 DP 夹爪误差上升。归瓶无开发轨迹，暂不比较。</p>'+
      verifiedTable(['任务','模型','手臂 mrad','夹爪 mm'],panelCases(rows.flatMap(t=>['dp','flow'].map(m=>[t,m])),([t,m])=>{
        const e=trial.methods[m].results[t.id],metric=k=>!e.current?'未测':e.prior[k].toFixed(4)+' → '+e.current[k].toFixed(4);
        return [label(t),modelName(m),metric('task_arm_mrad'),metric('task_finger_mm')];
      }))+
      '<p>表中使用任务提示。两种输入的完整数据见下载表。本对照只报告开发集动作误差。</p>'+
      '<small>复核 '+esc(trial.proof.slice(0,12))+' · DP '+esc(trial.methods.dp.weight.slice(0,12))+' · Flow '+esc(trial.methods.flow.weight.slice(0,12))+'</small></details>':'';
    return '<section data-current-fit class="pane">'+heading+intro+
      '<p>每个模型共抽 40,000 个窗口，按任务均分。在 '+n(x.windows)+' 个开发窗口上核对八步手臂平均绝对误差。'+note+'</p>'+needs+
      budgetTable+'<details><summary>各任务的抽样与误差 · 旧版 → 新版</summary>'+
      '<p>开发轨迹与训练轨迹分开。旧版对照使用完全相同的窗口和噪声，每条轨迹等权。表中单位为毫弧度，越低越好。独立成功率请看评测页。</p>'+
      verifiedTable(['任务','训练 / 开发','抽样次数','开发窗口','DP','Flow'],data)+'</details>'+
      '<details><summary>去掉任务提示后的离线误差</summary><p>仅保留实验标记、相邻两帧双视角和机器人状态。历史动作仍来自开发轨迹。</p>'+
      verifiedTable(['任务','DP · mrad','Flow · mrad'],panelCases(rows,t=>[label(t),...['dp','flow'].map(m=>compare(x.entries[t.id],m,'plant'))]))+
      '<p>原精度复算一致。改用双精度累计后，有 '+x.rounding+' 个指标超过数值核对容差，详见下载数据。当前表格使用双精度值。</p>'+
      '<small>复算 '+esc(x.proof.slice(0,12))+' · DP '+esc(x.weights.dp.slice(0,12))+' · Flow '+esc(x.weights.flow.slice(0,12))+'</small></details></section>';
  }
  function progressMatrix(c,tasks,key){
    const marks=c.verification||{}, steps=flowSteps.slice(0,4);
    const labels=['子场景','数据采集','DP 与 Flow 训练','独立评测'];
    const stats={data:0,train:0,eval:0,stall:0,pending:0,final:0,gaps:0};
    const rows=tasks.map((t,i)=>{
      const a=flowStats(t,c), d=a.d, cover=a.cover, trials=currentTrials(c,t.id);
      const label=esc(t.name), id=esc(t.id);
      const cell=(n,title,line,style='')=>'<button class="mx-item '+style+'" data-mx-step="'+steps[n]+'" data-mx-id="'+id+'" aria-label="'+label+' · '+labels[n]+' · '+esc(title)+'">'+
           '<span>'+labels[n]+'</span><b>'+esc(title)+'</b><small>'+esc(line)+'</small></button>';
      const subset=marks.subset?.tasks[t.id];
      const score=m=>trials?.[m]?.scored?trials[m].wins+'/'+trials[m].scored:'未测';
      const scored=trials?.dp?.scored&&trials?.flow?.scored;
      const dataOk=!!a.usable;
      const now=marks.current_activity||{};
      const e=t.id==='A1u'&&now.extended;
      const water=t.id==='A1r'&&now.water_pairs;
      const oven=now.furnace_scripts?.records.find(r=>r.task===t.id);
      const script=t.id==='A2'?now.a2_scripted:t.id==='A4'?now.pour_checks:null;
      const batch=script?.rows.filter(r=>r.state!=='PENDING');
      const five=t.id==='A2'&&now.retrieve_five,nowJoint=now.roster?.tasks[t.id]||marks.joint?.rows[t.id];
      const update=five?['五入口 · 5 条训练 / 3 条开发','联合训练 '+nowJoint.fit+' 条训练 / '+nowJoint.dev+' 条开发 · 旧脚本通过 '+batch.filter(q=>q.state==='PASS').length+' / '+batch.length]:t.id==='A0'&&now.cabinet_test?['试剂柜原生检查 · '+trialFacts(now.cabinet_test.intake).wins+' / '+trialFacts(now.cabinet_test.intake).closed+' 通过','双视角通过 '+now.cabinet_test.intake.filter(q=>q.paired).length+' 条 · 缺测 '+trialFacts(now.cabinet_test.intake).lost+' 条']:e?['双视角通过 115 条','91 条训练 · 24 条开发']:
         water?['水瓶双视角已核 '+water.pairs.length+' / 7 条','原生通过 7 / 10 · 另有 1 条恢复']:
         batch?[cover?'已用 '+cover.training+' 条训练 / '+cover.development+' 条开发':a.volume,'脚本通过 '+batch.filter(q=>q.state==='PASS').length+' / '+batch.length+' · 共 20 次']:
         oven?[a.volume,'脚本通过 '+oven.pass_count+' / '+oven.claims+' · 共 20 次']:
         now.bounds?.rows.some(r=>r.task===t.id)?['开发集双视角 '+new Set(now.bounds.rows.filter(r=>r.task===t.id).map(r=>r.seed)).size+' 条','训练画面待核验']:
         t.id==='A0'&&now.cabinet?.outcome?['44 步完成 · 原评分通过 60 / 70','连续补测 70 / 70 · 历史参照不匹配']:null;
      const joint=marks.joint?.rows[t.id];
      const late=t.id==='A12_weigh_LiOAc'&&now.supplement;
      const jointLine=joint?'联合 · '+joint.fit+' 条训练 / '+(late?'1 条补测':joint.dev+' 条开发'):null;
      const ss=now.station116?.[t.id];
      const progress=ss?'无图像对照 · 各 4,200 步':water?'回盖专项 · 已保存两组权重':t.id==='A12_b50_3_setup'&&now.response?'轮组专项 · 开发对照':cover?cover.scope:'暂无双模型权重';
      const fit=ss?('双视角已验 '+ss.cases.filter(r=>r.paired).length+' / '+ss.cases.length+' 条 · 等待图像训练'):water?'各 2,000 步 · 2 条训练 / 1 条开发':t.id==='A12_b50_3_setup'&&now.response?'各 5,400 步 · 8 条训练 / 2 条开发':cover?'各 '+cover.steps.toLocaleString('zh-CN')+' 步 · '+cover.training+' 条训练 / '+cover.development+' 条开发':'等待数据核验';
      const test=trials&&(trials.dp.scored||trials.flow.scored)?(t.id==='A8'&&now.replication?.first?'原组 · ':'')+'DP '+score('dp')+' · Flow '+score('flow'):t.id==='A8'&&now.cold_control?.first?pairedReading(now.cold_scores):'待独立评测';
      const curr=now.six?.rows.find(q=>q.task===t.id);
      const extra=now.paired_fit?.task===t.id?now.paired_fit:null;
      const sample=now.transport_scripts?.[t.id];
      const ovenDone=t.id==='A8'&&now.furnace_fit;
      const input=now.independent_inputs?.[t.id],batchStatus=input&&panelNumbers(input);
      const note=input?'新脚本 '+batchStatus.closed+' / '+batchStatus.n+' · 通过 '+batchStatus.wins+' 次':five&&now.shelf_panel?'新脚本 '+now.shelf_panel.rows.filter(r=>r.receipt).length+' / 20 · 通过 '+now.shelf_panel.rows.filter(r=>r.state==='PASS').length+' 次':t.id==='A0'&&now.cabinet_test?'脚本 '+now.cabinet_test.claims.length+' / 20 · 通过 '+trialFacts(now.cabinet_test.claims).wins+' 次':ovenDone?(now.cold_scores.done?'最终成功率已核验':'已计分 '+trialFacts(Object.values(now.cold_scores.rows).flat()).valid+' 次 · 结果未定'):oven?'脚本 '+oven.claims+' / 20 · 通过 '+oven.pass_count+' 次':sample?'脚本 '+sample.rows.length+' / 20 · 通过 '+sample.rows.filter(r=>r.state==='PASS').length+' 次':curr?'脚本 '+curr.claims+' / 20 · 通过 '+curr.pass_count+' 次':scored?(marks.latest_receipts?.pairs?.final_rates?'最终成绩':'评测中 · 未到停止条件'):trials?'DP '+score('dp')+' · Flow '+score('flow'):a.next;
      const q=sample?.next_attempt;
      const stalled=q?.status==='stall';
      const final=!!scored&&completedRate(c,t.id);
      const running=!!(trials?.dp?.scored||trials?.flow?.scored)&&!final;
      const recap=t.id==='A1r'&&now.recap_panel?.fit, missingFirst=(t.id==='A4'&&now.pour_missing)||recap;
      const pilot=t.id==='A2r'&&now.joint_six;
      const doors=t.id==='A0'&&now.door_joint;
      const mixEntry=now.latest_fit?.tasks[t.id]||now.roster?.tasks[t.id]||now.joint_update?.entries[t.id];
      const jointCup=['A6','A7'].includes(t.id)&&mixEntry?.fit;
      const include=[final?'final':running||missingFirst?'pending':'',!dataOk?'data':'',pairedWeights(c,t.id)?'train':'',scored?'eval':'',stalled?'stall':''].filter(Boolean);
      const opening=t.id==='A1u'&&now.opening_scores,transport=now.transport_training?.[t.id];
      const placingDone=t.id==='A3'&&now.placement_bound;
      const poured=t.id==='A4'&&now.independent_inputs?.A4?.retrained;
      const pending=recap&&now.recap_panel.second_gap?(trials.dp.missing+trials.flow.missing)+' 次缺测 · 回盖评测中':recap?'3 次缺测 · 第 2 组 Flow 已启动':poured&&now.pour_missing?'DP 0/1 · Flow 暂无可判结果':poured?'40 个起点已核对 · 20 个合格':opening?(opening.done?'开盖评测已结束':opening.rows.length?'开盖独立评测中':'重训完成 · 模型待评分'):input?'独立组 · 已启动 '+batchStatus.claimed+' / '+batchStatus.n:q?('脚本 #'+q.ordinal+' · '+attemptText(q)):five&&now.retrieve_scores?(now.retrieve_scores.done?'两种模型成绩已齐':scored?'两种模型评测中':'已回传单模型评分'):five&&now.shelf_panel?.replay?'重训通过 · 待闭环评分':five&&now.shelf_panel?'新初态 · 脚本核验中':
        t.id==='A4'&&now.pour_approach?'多步位移版 · 两者均中断':t.id==='A0'&&now.cabinet_test?.summary?'脚本已复核 · 待模型训练':'';
      const study=now.replication?.task===t.id?now.replication:null;
      const ledger=liveTrialRow(c,t.id);
      const lost=ledger?.primary?ledger.primary.methods.dp.missing+ledger.primary.methods.flow.missing:0;
      const missingRepeat=ledger?.replication?ledger.replication.methods.dp.missing+ledger.replication.methods.flow.missing:0;
      if(lost+missingRepeat)include.push('gaps');
      const badge=placingDone?'<span data-attempt-state="active">专项重训完成 · 待闭环</span>':ledger?.replication?'<span data-attempt-state="active">复核组 · '+esc(rateLine(ledger.replication))+'</span>':study?.second?'<span data-attempt-state="active">复核组 · DP 0/2，Flow 0/1</span>':study?.pair?'<span data-attempt-state="active">复核组 · DP 0/1，Flow 0/1</span>':study?.first?'<span data-attempt-state="active">复核组 · DP 0/1，Flow 未评分</span>':study&&now.pour_support&&t.id==='A4'?'<span data-attempt-state="active">复核组 · DP 已启动</span>':study?'<span data-attempt-state="active">独立复核 · 脚本 '+study.rows.filter(q=>q.receipt).length+' / '+study.rows.length+'</span>':pending?'<span data-attempt-state="'+(stalled?'stall':'active')+'">'+esc(pending)+'</span>':'';
      include.forEach(k=>stats[k]++);
      return '<div class="mx-row" data-mx-match="'+include.join(' ')+'" data-mx-row="'+id+'"><div class="mx-name"><small>'+String(i+1).padStart(2,'0')+'　'+id+'</small><b>'+label+'</b>'+badge+'</div>'+
          cell(0,d.entries.length+' 个入口',t.id==='A1u'&&now.uncap_scene?now.uncap_scene.rows.filter(r=>r.state==='MATCH').length+' / 6 物理一致 · 待核画面':placingDone&&now.placement_bound.replays?now.placement_bound.replays.rows.filter(r=>r.state==='MATCH').length+' / 7 物理一致 · 待核画面':five&&now.mask_comparison?now.mask_comparison.filter(r=>r.equal&&r.score).length+' / 5 入口物理一致 · 待核画面':doors&&now.door_repeat?.second?'K1 两次物理一致 · 未核画面':t.id==='A12_swap_beaker_b50_2'&&now.population?now.swap_proof.length+' 个初态物理一致 · 待核画面':subset?subset.traces+' 条轨迹 · 待验等价':'待核验裁剪范围')+
          cell(1,doors?'联合 · 3 条训练 / 1 条开发':recap?'专项 7 条训练 / 2 条开发':ss?'双视角已验 '+ss.cases.filter(r=>r.paired).length+' / '+ss.cases.length+' 条':transport&&transport.rows.every(r=>r.receipt)?'原生通过 '+transport.rows.filter(r=>r.state==='PASS').length+' / '+transport.rows.length+' 条':transport?'新采集 · 启动 '+transport.rows.filter(r=>r.capture).length+' / '+transport.rows.length:five?update[0]:curr?'双视角 '+curr.fit.paired+' 条训练 / '+curr.dev.paired+' 条开发':joint?jointLine:now.mix_native&&t.id==='A3_dissolve_mix_pH'?'训练组原生通过 1 / 20':update?update[0]:a.volume,
              doors?'专项双视角 '+ss.cases.filter(x=>x.paired).length+' / '+ss.cases.length+' 条':recap?'4,455 对画面 · 联合版共用 '+mixEntry.fit+' 条':ss?'专项计划 '+ss.cases.filter(r=>r.role==='fit').length+' 条训练 / '+ss.cases.filter(r=>r.role==='dev').length+' 条开发':transport?'双视角通过 '+transport.rows.filter(r=>r.paired).length+' 条':curr?'待画面 '+(curr.fit.views+curr.dev.views)+' · 待采集结果 '+(curr.fit.waiting+curr.dev.waiting):now.mix_native&&t.id==='A3_dissolve_mix_pH'?'31125 · 19,316 对画面通过':update?update[1]:joint?(dataOk?'原批次配齐':'已用子集配齐 · 原批次待补'):a.progress,dataOk?'mx-ready':'')+
          cell(2,curr?.specialist?'专项 · 各 8,000 步':placingDone?'DP 与 Flow · 各 10,000 步':doors?'联合 · 各 2,000 步':jointCup?'联合 · 各 2,000 步':recap?'DP 与 Flow · 各 4,200 步':pilot?'联合试训 · 各 2,000 步':transport?'计划各 4,200 步':opening?'DP 与 Flow · 各 4,200 步':five?'DP 与 Flow · 各 4,200 步':ovenDone?'DP 与 Flow · 各 8,000 步':extra?'DP 与 Flow · 各 8,000 步':joint?'联合 · 各 '+marks.joint.steps.toLocaleString('zh-CN')+' 步':progress,
              curr?.specialist?(curr.specialist.dev?'已复算 2,168 个开发窗口':'单轨迹训练 · 无开发集'):placingDone?'专项 594 个开发窗口 · 联合 2,000 步':doors?'双视角 3,355 对 · 专项待配齐':jointCup?mixEntry.fit+' 条训练 / '+mixEntry.dev+' 条开发'+(mixEntry.supplement?'补测':'')+' · 专项待配齐':recap?'原组已部署 · 另有三入口对照':pilot?(mixEntry?.supplement?'2 条训练 · 2 条开发补测 · 专项待配齐':'2 条训练 · 暂无开发 · 专项待配齐'):poured?'21 条训练 / 6 条开发 · 重训已核对 · 联合 2,000 步':opening?'重训与部署核对完成 · 联合 2,000 步':five?'五入口双模型已保存 · 联合 2,000 步':ovenDone?'4 条训练 / 2 条开发 · 切臂已复核':extra?(extra.dev?'21 条训练 / 6 条开发'+(now.pour_approach?' · 倾倒专项各 6,000 步':'')+(joint?' · 联合 2,000 步':''):'单轨迹开发 · 无独立验证集'):joint?(e?'开盖专项 · 各 4,200 步':water?'水瓶专项 · 各 2,000 步':t.id==='A12_b50_3_setup'?'轮组专项 · 各 5,400 步':late?'称量专项 · 各 8,000 步':batch&&cover?'另有 '+cover.steps.toLocaleString('zh-CN')+' 步版 · 双模型已保存':'DP 和 Flow 已保存'):fit,pairedWeights(c,t.id)?'mx-dev':'')+cell(3,recap?'复核组 · 14 个合格起点':poured&&now.pour_missing?'DP 0/1 · Flow 未测':test,recap?lost+' 次缺测 · 详见独立评测':poured&&now.pour_missing?lost+' 次缺测 · 3 次首帧超时，余下为时序问题':final?'最终成绩已核验':lost?'原组 '+lost+' 次缺测 · 未计入分母':running?'首轮各需 8 次 · 还差 DP '+Math.max(0,8-trials.dp.scored)+' / Flow '+Math.max(0,8-trials.flow.scored):note,final?'mx-scored mx-final':running?'mx-scored mx-active':'')+'</div>';
    });
    const options=[['all','全部',rows.length],['data','待补配对',stats.data],['train','已有双视角权重',stats.train],['eval','已有双模型评分',stats.eval],['pending','评测中',stats.pending],['gaps','有缺测',stats.gaps],['final','最终成绩已齐',stats.final]];
    if(stats.stall)options.splice(1,0,['stall','初始化停滞',stats.stall]);
    return '<section data-matrix><div class="fx spread"><h2>子任务进度表</h2><small data-mx-count aria-live="polite">显示 '+rows.length+' / '+rows.length+' 项</small></div>'+
      rosterReview(c,tasks,key,true)+'<select class="mx-select" aria-label="筛选子任务">'+options.map(([k,title,n])=>
      '<option value="'+k+'" '+(n?'':'disabled')+'>筛选　'+title+' · '+n+' 项</option>').join('')+'</select><div class="fx mx-tools" role="group" aria-label="筛选子任务">'+options.map(([k,title,n])=>
      '<button type="button" data-mx-mode="'+k+'" aria-pressed="'+(k==='all')+'" '+(n?'':'disabled')+'>'+title+' '+n+'</button>').join('')+'</div>'+
      '<p class="rating-info" data-final-count>整链还需 '+(stageStatus(c).required-stageStatus(c).closed)+' 项最终成绩。采集按整批统计，训练可用已验收的部分轨迹。</p>'+
      '<div class="mx-head" aria-hidden="true"><b>任务</b>'+labels.map(x=>'<b>'+x+'</b>').join('')+'</div>'+
      rows.join('')+beforeBatch(c,false)+'<div class="rule"><h3>完整实验</h3><p>等各子任务的独立成功率齐全并核验交接后，开始连续采集。</p><div class="fx">'+
      flowSteps.slice(4).map((s,i)=>flowButton(key+'/'+s,flowLabels[i+4]+' →')).join('')+'</div></div></section>';
  }
  function locateTask(scope,id){
    const node=Array.from(scope.querySelectorAll('details[data-task]')).find(t=>t.dataset.task===id);
    if(!node)return;
    if(node.hidden)scope.querySelector('[data-subfilter="0"]').click();
    node.open=true;
    node.querySelector('summary').focus({preventScroll:true});
    node.scrollIntoView({block:'start',behavior:'instant'});
    const top=document.querySelector('header.top')?.getBoundingClientRect().bottom||0;
    window.scrollBy({top:node.getBoundingClientRect().top-Math.max(0,top)-12,behavior:'instant'});
  }
  function flowDashboard(e) {
    const key=e.experiment, r=window.F4_REVIEWS[key], w=r.workflow, c=w.curriculum, g=c.gate;
    const names={iodine_clock:'碘钟',solgel:'Sol-gel · LiMn₂O₄'};
    const phase=flowStage(), index=flowSteps.indexOf(phase), run=w.whole_execution, a=run.native_acceptance;
    const all=Object.keys(c.details).map(k=>w.stages.find(t=>t.id===k)), tasks=all.filter(t=>t.robot);
    const app=all.filter(t=>!t.robot).map(t=>t.id+' '+t.name);
    const ready=tasks.filter(t=>flowStats(t,c).usable).length, trained=tasks.filter(t=>t.training).length;
    const learned=tasks.filter(t=>pairedWeights(c,t.id)).length;
    const rates=stageStatus(c);
    const met=[tasks.length,ready,learned,rates.closed];
    const compact=[tasks.length+' 项登记',ready+'/'+tasks.length+' 整批齐',learned+'/'+tasks.length+' 已训',rates.closed+'/'+rates.required+' 已核验','待成绩齐全','待整链数据','待微调'];
    const badge=[tasks.length+' 项已登记',ready+' 项原批次配齐',learned+' 项有双模型权重',rates.closed+' / '+rates.required+' 项已核验','等子任务成绩齐全','待整链采集','待联合微调'];
    const progress=id=>id<4?'<i class="stage-bar" aria-hidden="true"><i style="width:'+Math.round(100*met[id]/tasks.length)+'%"></i></i>':'';
    const summaryCounts=scoreGroups(c,rates)||'<details data-score-breakdown><summary>独立评测 · '+rates.scored+' 次有效，'+rates.closed+' / '+rates.required+' 项已核验</summary>'+
      '<div class="score-list"><p>已有有效评分 '+rates.started+' / '+rates.required+' 项</p>'+
      '<p>双模型均已评分 '+rates.paired+' / '+rates.required+' 项</p><p>最终成功率齐全 '+rates.closed+' / '+rates.required+' 项</p>'+
      '<small>按原登记组统计 DP 和 Flow，缺测单列。复核组和脚本记录见子任务评测。</small></div></details>';
    const tab=(id,s)=>flowButton(key+'/'+id,s,phase===id);
    let body='';
    const modes=['全部','待补数据','待正式训练','缺历史成绩','有历史成绩','待补模型成绩','至少一个模型已评','两个模型均已评'];
    const tabs=phase==='eval'?[0,5,6,7,3,4]:[0,1,2,3,4];
    const offline=tasks.filter(t=>c.details[t.id].offline);
    if(phase==='matrix')body=progressMatrix(c,tasks,key);
    else if(phase==='s1' && c.s1) body=flowS1(c.s1);
    else if(phase==='proof')body=flowNotice('原始记录与复核工具','下方保留历史检查点、脚本对照、开发试次和同初态运行记录。各自使用登记时的评测口径。')+
        '<div class="f4extra">'+learningEvidence(e,'collect')+verifiedStages(e)+reviewedExperiment(e)+'</div>';
    else if(index>=4){
      const prior=run.nominal_steps.totals, old=run.scene||run.corrected_36;
      if(index===4){
        body=flowNotice('新整链采集 · '+(g.complete_rates?'待审查场景与交接':'等待子任务成功率'),
          '本轮有 '+rates.paired+' / '+rates.required+' 个子任务取得两种模型的独立评分。整链采集前还需核对停止条件、失败分布、场景和交接。')+
          '<div class="pane"><h3>本轮尚缺双模型独立成绩的任务</h3><p>'+tasks.filter(t=>{const a=currentTrials(c,t.id);return !a||!a.dp.scored||!a.flow.scored}).map(t=>esc(t.name)).join(' · ')+
          '</p>'+(rates.paired>rates.closed?'<p data-under-review>已有双模型评分，等待最终判定　'+tasks.filter(t=>{const a=currentTrials(c,t.id);return a?.dp.scored&&a.flow.scored&&!(completedRate(c,t.id))}).map(t=>esc(t.name)).join(' · ')+'</p>':'')+tab('eval','查看子任务评测')+'</div>'+chainPreflight(c)+beforeBatch(c,true)+'<div class="columns">'+
          flowTile('01　冻结实验版本','任务、场景、相机、判定器、模型和种子清单统一登记。','训练、开发、最终留出按整条轨迹和来源隔离。')+
          flowTile('02　连续采集','保留同一批次、物体、仪器状态和跨站运动。','每次从初态出发，记录交接时刻。失败轨迹另存，不能拼接成功片段。')+
          flowTile('03　核验数据','核对图像时刻、动作、读数、碰撞、松手与材料终态。','独立保存无结果及其原因。已有同初态记录不计入新批次。')+'</div>';
      } else if(index===5) {
        body=flowNotice('训练方案 · 尚未进行整链微调','先按实验分别训练两种策略，待所有子任务都有独立成绩后再引入连续实验数据。下方以每 1,000 个训练窗口展示拟议比例。')+
          jointPanel(c,tasks,phase)+
          '<div class="pane"><h3>如何衔接两个阶段</h3><p>从对应的子任务权重继续训练。先以 70% 的子任务窗口保留操作技能，再以 70% 的整链窗口学习工位交接。采样比例和缺测拦截已通过软件测试，实际效果待整链验证。</p>'+
          '<p class="dim">早期只用关节状态时，分任务输出在三个任务的六项误差上优于共享输出。这次加入双视角和任务条件，使用实验内共享输出，便于在连续执行时取消分步提示。两种结构仍需在同一视觉数据集上对比。</p></div>'+
        '<div class="columns">'+c.proposal.map((x,i)=>flowTile('0'+(i+1)+'　'+x.label,
           '<div class="num">'+x.percent+'% / '+(100-x.percent)+'%</div><div class="bar"><i style="width:'+x.percent+'%"></i><i style="width:'+(100-x.percent)+'%"></i></div>'+
           '<p>子任务 '+x.example.subtask+'　整链 '+x.example.full+'</p>',
           ['先均匀抽任务，再抽轨迹和有效窗口。保留单任务模型作对照。','保留子任务回放，引入真实交接前后的连续窗口。','增加长时序和故障恢复样本，保留短任务防止遗忘。'][i])).join('')+'</div>'+
        '<div class="pane"><h3>如何选择比例</h3><p>固定模型容量、更新预算和数据切分。比较只用子任务、只用整链、始终各半和分阶段混合。开发集按完整成功率、最弱子任务、交接失败和安全违规选择检查点。若子任务退化，回退并提高回放比重。</p>'+
        '<p>同一来源的相邻窗口只属于一个集合。采样时先选来源，再等概率选任务或整段轨迹。长时间等待不按帧数占满训练批次。最终留出集只用于冻结后的独立评测。</p></div>';
      } else {
        body=flowNotice('整链视觉策略 · 暂无独立成功率','冻结模型后，按新留出初态连续执行到终态。主指标为完整成功次数与有效试次，另报登记数、无结果、首次失败、交接和终态。不能把子任务成功率相乘作为实测成绩。')+
        flowTransfer(c)+'<div class="pane"><h3>历史对照 · '+esc(run.collection.plant)+' 同初态仿真</h3>'+
        '<p>'+flowTag(a.passed?'已通过同初态复测':'未完成',a.passed?'done':'warn')+'　'+esc(a.trial)+'</p>'+
        '<div class="columns">'+flowTile('流程核对','<b class="num">'+prior.reviewed+'/'+prior.rows+'</b>','含程序执行步骤')+
        flowTile('独立评分','<b class="num">'+prior.reviewed_scored+'/'+prior.scored+'</b>',prior.notes+' 条记录类告警')+
        flowTile('模型指令','<b class="num">'+prior.commands.toLocaleString('zh-CN')+'</b>',prior.operations+' 个学习操作')+'</div>'+
        '<p>关节反馈模型控制双臂和夹爪，导航、设备调用与等待使用程序。该次独立运行与示范轨迹相同，不提供跨初态成功率。</p>'+
        '<p class="dim">'+(run.scene?'变蓝 '+old.evaluation.terminal.clock_s+' 秒 · A 杯 '+old.evaluation.terminal.volume_A_ml+' mL':
          '仿真成品 '+old.evaluation.terminal.solids_g.toFixed(2)+' g · 残余 '+old.evaluation.terminal.residual_g.toFixed(2)+' g')+'</p>'+
        nominalSteps(run.nominal_steps)+'</div>';
      }
      const plan=c.verification?.current_activity?.first_batch;
      if(plan){
        const title=['采集起点','训练配比','独立起点'][index-4];
        const size=['训练 '+plan.fit+' 个 · 开发 '+plan.dev+' 个','子任务与整链窗口 70/30 → 30/70',
           '每种模型 '+plan.count+' 次 · 同一组起点'][index-4];
        const desc=['仅接收连续成功的原生轨迹。开发起点不参与训练，独立评测另用 '+plan.count+' 个起点。',
          '各阶段每种模型训练 2,000 步，共抽取 40,000 个窗口。两个阶段分别使用 12,000 和 28,000 个整链窗口。',
          '共 '+(2*plan.count)+' 个模型试次。轮换 DP 和 Flow 的先后顺序，每次最多 '+plan.budget.toLocaleString('en-US')+' 次决策。'][index-4];
        body='<section class="pane" data-first-batch><small>首批计划 · 尚未启动</small><h3>'+title+'　'+size+'</h3>'+
          '<p>'+desc+'</p><small>已核验子任务 '+rates.closed+' / '+rates.required+' · 计划 '+esc(plan.proof.slice(0,12))+'</small></section>'+body;
      }
    } else {
      const info=[
        ['按工位核对 '+tasks.length+' 个机器人子任务','展开每项查看入口、动作行与通过条件。裁剪场景须与全室使用相同种子和入口，比对运动、接触、连续相机和结果，再各测 200 条落盘性能。下方列出空间证据与任务登记。'],
        ['原批次配对齐全　'+ready+' / '+g.required,'按任务查看已核验的图像与动作。按原生批次验收配对。部分任务使用已配齐的子集训练。展开可见失败、无结果和下一步。'],
        ['双模型开发训练　'+learned+' / '+g.required,'新模型仅使用子任务数据。原有正式检查点覆盖 '+trained+' 项。下方可切换预测方式，比较手臂与夹爪误差。'],
        [rates.scored?'独立评测 · 已评分 '+evalCount(c)+' 次，'+rates.closed+' 项已结束':'本轮双模型 · 独立成功率待测','DP 和 Flow Matching 的开发试次单列在下方。历史模型有 '+g.rated+' 项独立成绩，仍缺 '+g.missing.length+' 项。未测项不计作零分。']
      ][Math.max(0,index)];
      body=(phase==='train'?rosterReview(c,tasks,key,false):'')+(phase==='split'?nativePair(c,tasks):'')+poseMap(c,phase)+entryLinks(c,tasks,phase)+jointPanel(c,tasks,phase);
      if(phase==='split')body+=flowCells(c)+'<div class="pane"><h3>模型输入与动作</h3>'+
        '<p>建议将任务目标、当前可用相机、实测关节及变化量、仪器回读作为输入。每个任务保留独立动作接口和终止条件。隐藏参考轨迹、未来指令、评分器与真值状态。</p>'+
        '<p class="dim">已登记任务沿用各自的原始传感器与动作通道。'+(c.s1?'S1 的八路动态图与七张初态图单独登记。':'FC35 图像数据使用工作区与腕部视图。')+'</p>'+
        (c.s1?tab('s1','对照 S1 的 7 道子题与 FULL →'):'')+'</div>';
      if(phase==='collect'){
        const pilots=tasks.filter(t=>t.collection?.native_registered);
        const n=pilots.reduce((v,t)=>v+t.collection.native_registered,0);
        const log=pilots.flatMap(t=>t.collection.dispositions||[]);
        const count=(...states)=>log.filter(x=>states.includes(x.state)).length;
        if(n)body+='<div class="pane"><div class="fx spread"><b>追加采集 · '+pilots.length+' 个任务</b><strong>已回传 '+log.length+' / '+n+'</strong></div>'+
          '<div class="fx">'+[flowTag('通过 '+count('PASS','NATIVE_F4_PASS'),'done'),flowTag('原生或评分失败 '+count('FAIL','NATIVE_OR_F4_FAIL'),'warn'),
          ...(count('PREFIX_FAILED')?[flowTag('前置失败 '+count('PREFIX_FAILED'),'warn')]:[]),flowTag('无结果 '+count('NO_RESULT')),flowTag('未回传 '+(n-log.length))].join('')+'</div></div>';
      }
      if(phase==='collect')body+=flowSources(c)+flowAcquisition(c);
      body+=currentComparison(c.verification,phase)+flowVerification(c,phase)+flowInspection(c,phase);
      if(phase==='train')body+=flowCoverage(c,tasks)+recapEvidence(c)+flowPolicies(c,tasks,phase);
      if(phase==='train'&&c.place)body+=flowPlace(c.place,phase);
      body+=flowStudy(c,phase);
      body+=flowContact(c,phase)+flowWeighing(c,phase);
      if(phase==='train')body+='<details class="pane strategy-history"><summary>早期状态对照 · 单任务与共享训练</summary>'+
        '<p>使用实测双臂与夹爪的 18 路位置、相邻帧差值和子任务类别，预测 30 Hz 数据中未来第 5 帧的关节目标。三任务等权，任务内每条示范等权。按整条示范切分，隔离来源和种子。该对照不含图像。</p>'+
        offline.map(t=>'<details><summary>'+esc(t.name)+' · 查看预测误差</summary>'+flowOffline(c.details[t.id])+'</details>').join('')+
        '<p>共 60 条拟合、16 条开发验证。独立输出层沿用相同的特征变换和正规化参数。按轨迹平均绝对误差比较，预测误差不可折算成独立成功率。</p>'+
        '<p class="dim">对照报告 '+esc(c.offline_report.slice(0,12))+' · 分任务输出 '+esc(c.details[offline[0].id].offline.heads_report.slice(0,12))+'</p></details>';
      const guide=phase==='eval'?
        '<p class="rating-info">独立成功率按成功次数 / 有效试次计算。未测项不计入，历史控制器单列。</p>':
        flowNotice(...info);
      const priority=t=>{const z=currentTrials(c,t.id);return z&&(z.dp.scored||z.flow.scored)?2:c.verification?.development_runs?.[t.id]?1:0};
      const order=phase==='eval'?tasks.slice().sort((u,v)=>priority(v)-priority(u)):tasks;
      const summary=guide+stageShortcut(c,phase)+sectionLink('tasks',phase==='eval'?'子任务独立评测':'子任务清单','查看依据与诊断 ↓');
      const records='<div class="fx spread filters"><div class="fx">'+tabs.map(i=>'<button type="button" data-subfilter="'+i+'" aria-pressed="'+(i===0)+'">'+modes[i]+'</button>').join('')+
        '</div><small aria-live="polite" data-flow-count>'+tasks.length+' 项</small></div>'+
        '<div class="row head">'+(phase==='split'?['子任务','工位','任务范围','物理等价','采集性能']:phase==='eval'?['子任务','DP 独立','Flow 独立','历史独立','下一步']:['子任务','采集','策略训练','历史独立','下一步']).map(v=>'<b>'+v+'</b>').join('')+'</div>'+
        '<p class="pane" hidden data-empty-list>该条件下还没有记录。选择“全部”查看每个子任务的当前进度。</p>'+
        order.map(t=>flowRow(t,c,phase)).join('')+
        '<p class="dim rule">程序与设备步骤单列　'+app.map(x=>esc(x)).join(' · ')+'。在完整运行中核验，不计入机器人子任务分母。</p>';
      body=summary+records+sectionLink('proof',flowLabels[index]+'依据与诊断','返回任务清单 ↑')+body;
      if(phase==='eval')body+=flowPolicies(c,tasks,phase);
    }
    return '<section class="f4study" data-workflow="'+esc(key)+'"><div class="fx spread"><div class="fx">'+
      Object.keys(names).map(id=>flowButton(id+'/'+(phase==='s1'&&id!=='solgel'?'split':phase),names[id],id===key)).join('')+
      '</div><div class="fx">'+tab('matrix','子任务进度表')+(c.s1?tab('s1','S1 参考'):'')+tab('proof','证据与历史')+
      '<button class="link" data-go="console/'+esc(key)+'/plan">实验总览 ↗</button></div></div>'+
      '<div class="fx spread mast"><div><div class="kicker">F4　/　'+esc(c.plant)+'　·　'+esc(c.verified_update||c.reviewed_utc)+'</div>'+
      '<h1>'+names[key]+'　训练与评测</h1></div><div class="fx">'+
      summaryCounts+'<button data-dl="data/f4-training-'+esc(key)+'.json">下载核验数据 ↓</button></div></div>'+
      '<nav class="rail" aria-label="训练与评测流程">'+flowSteps.map((id,i)=>tab(id,'<span>0'+(i+1)+'</span><b>'+flowLabels[i]+'</b><small>'+esc(badge[i])+'</small><small class="rail-compact">'+esc(compact[i])+'</small>'+progress(i))).join('')+'</nav>'+
      body+'<div class="rule fx spread"><small>任务登记 '+esc(w.protocol_sha256.slice(0,12))+' · 下载摘要 '+esc(r.training_audit.sha256.slice(0,12))+'</small>'+
      (index>=0&&index<6?tab(flowSteps[index+1],flowLabels[index+1]+' →'):tab('collect','返回子任务'))+'</div>'+
      '<button class="link" data-go="detail/'+esc(key)+'/paper">原十步详情与影片</button></section>';
  }
  document.addEventListener('change',function(ev){
    const select=ev.target.closest('[data-matrix] .mx-select');
    if(!select)return;
    const match=[...select.closest('[data-matrix]').querySelectorAll('button[data-mx-mode]')].find(b=>b.dataset.mxMode===select.value);
    if(match&&!match.disabled)match.click();
  });
  document.addEventListener('click',function(ev){
    const mode=ev.target.closest('button[data-mx-mode]');
    if(mode){
      const matrix=mode.closest('[data-matrix]'),wanted=mode.dataset.mxMode,rows=[...matrix.querySelectorAll('[data-mx-row]')];
      matrix.querySelector('.mx-select').value=wanted;
      matrix.querySelectorAll('[data-mx-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b===mode)));
      rows.forEach(r=>{r.hidden=wanted!=='all'&&!r.dataset.mxMatch.split(' ').includes(wanted);});
      matrix.querySelector('[data-mx-count]').textContent='显示 '+rows.filter(r=>!r.hidden).length+' / '+rows.length+' 项';
      return;
    }
    const mx=ev.target.closest('[data-mx-step]');
    if(mx){
      const key=mx.closest('[data-workflow]').dataset.workflow;
      const id=mx.dataset.mxId;
      go('detail/'+key+'/'+mx.dataset.mxStep);
      const pane=document.querySelector('#van-body [data-workflow]');
      if(pane)locateTask(pane,id);
      return;
    }
    const link=ev.target.closest('[data-check-task]');
    if(link){
      locateTask(link.closest('.f4study'),link.dataset.checkTask);
      return;
    }
    const jump=ev.target.closest('[data-move]');
    if(jump&&jump.closest('.f4study')){
      const dest=jump.closest('.f4study').querySelector('[data-bookmark="'+jump.dataset.move+'"]');
      if(dest){dest.focus({preventScroll:true});dest.scrollIntoView({block:'start'});}
      return;
    }
    const x=ev.target.closest('[data-subfilter]');
    if(!x)return;
    const k=Number(x.dataset.subfilter),box=x.closest('.f4study');
    let count=0;
    box.querySelectorAll('[data-subfilter]').forEach(el=>el.setAttribute('aria-pressed',String(el===x)));
    box.querySelectorAll('[data-task]').forEach(el=>{
      const d=el.dataset,show=[true,d.ready==='false',d.trained==='false',d.rated==='false',d.rated==='true',Number(d.evaluated)<2,Number(d.evaluated)>0,Number(d.evaluated)===2][k];
      el.hidden=!show;
      if(show)count++;
    });
    box.querySelector('[data-flow-count]').textContent=count+' 项';
    box.querySelector('[data-empty-list]').hidden=count!==0;
  });

  function detailHtml(e) {
    return '<nav class="subtabs vc-exptabs" role="tablist" aria-label="实验">' + exps().map(function (x) { return '<button type="button" class="subtab" data-go="detail/' + esc(x.experiment) + '" aria-current="' + (x === e) + '"><i class="vc-sw" style="background:var(' + scol(x) + ')"></i>' + esc(x.title) + "</button>"; }).join("") + "</nav>" +
      '<section class="van-exp"><div class="van-head"><div><h2>' + esc(e.title) + '</h2><p class="muted">' + esc(e.owner) + " · 实验室 " + esc(e.room) + " · 更新于 " + esc(when(e.updated_utc)) + "</p>" + paperLine(e) +
      '<p class="van-one">' + esc(e.one_line || "") + '</p></div><div class="van-prog"><b class="upd-big">' + done(e) + "<small> / 10</small></b><span class=\"muted small\">个阶段完成</span>" + meter(done(e), 10) + "</div></div>" + stepper(e) +
      e.stages.map(function (s, i) { return stageHtml(e, s, i); }).join("") + "</section>";
  }

  // ---------------- console pieces ----------------
  function streamCard(e) {
    var c = current(e), lv = e.live || {}, last = evs(e)[0], on = state.exp === e.experiment && state.view === "console";
    return '<button type="button" class="vc-stream" data-go="console/' + esc(e.experiment) + "/" + esc(state.ch) + '" aria-pressed="' + on + '" style="--sc:var(' + scol(e) + ')">' +
      ring(done(e), 10, scol(e), 52) + '<span class="vc-sbody"><span class="vc-sname"><span class="van-on" aria-hidden="true"></span><b>' + esc(e.title) + '</b></span><span class="muted small">' + esc(e.owner) + " · " + esc(e.room) + " · 已开工 " + esc(dur(Date.now() - started(e))) + '</span><span class="vc-snow">' + esc(lv.now || e.one_line || "") + '</span><span class="small">现在：<b>' + esc(STAGE[c][0]) + "</b> " + chip(stage(e, c).status) + (last ? ' <span class="muted">· 最近动态 ' + esc(ago(last.t)) + "</span>" : "") + "</span></span></button>";
  }
  function tile(e, ch) {
    var on = state.exp === e.experiment && state.ch === ch, body = "", lv = e.live || {}, md = media(e);
    if (ch === "plan") body = '<div class="vc-mini">' + e.stages.map(function (s) { return '<i class="st-' + esc(s.status) + '" title="' + esc(STAGE[s.id][0]) + '"></i>'; }).join("") + '</div><b class="vc-tbig">' + done(e) + "<small> / 10</small></b><span class=\"small\">" + esc(STAGE[current(e)][0]) + "</span>";
    else if (ch === "scene") body = '<img class="vc-thumb" loading="lazy" alt="" src="' + esc(overview(e)) + '" onerror="this.style.visibility=\'hidden\'"><span class="vc-badge">3D</span><span class="small">新加 ' + (lv.n_added || 0) + " · 要用 " + (lv.n_used || 0) + " · 站位 " + (lv.n_stations || 0) + "</span>";
    else if (ch === "collect" && e.task_chain) { var tl = (e.task_chain.tasks || []).filter(function (t) { return t.robot !== false; }), td = tl.filter(function (t) { return (t.collect || {}).status === "done"; }).length; body = '<b class="vc-tbig">' + td + "<small> / " + tl.length + " 个任务</small></b>" + meter(td, tl.length) + '<span class="small">按完整实验拆分的采集</span>'; }
    else if (ch === "collect") { var ok = 0, tg = 0; (e.collect || []).forEach(function (c) { ok += +c.episodes_ok || 0; tg += +c.episodes_target || 0; }); var cv = md.filter(function (m) { return isVid(m.file) && (m.cat === "collect" || m.cat === "scripted"); }).pop(); body = (cv ? '<video class="vc-thumb" muted playsinline preload="metadata" src="' + esc(cv.file) + '"></video>' : "") + '<b class="vc-tbig">' + ok + "<small> / " + tg + " 条</small></b>" + meter(ok, tg); }
    else if (ch === "train") { var sp = chart(lv.train_curves || {}, { spark: true }); body = sp ? sp + '<span class="small">' + Object.keys(lv.train_curves || {}).length + " 条曲线</span>" : '<span class="vc-none">还没开始</span>'; }
    else if (ch === "eval" && !(e.eval || []).some(function (r) { return r.trials; }) && (e.eval || []).some(function (r) { return r.status === "run"; })) { var hc0 = (e.eval_chain || {}).headline; body = '<span class="vc-tbig" style="font-size:20px">● 运行中</span><span class="small">' + esc((e.eval.filter(function (r) { return r.status === "run"; })[0] || {}).primitive) + (hc0 ? " · 整链 " + esc(hc0.robot_passed_first_attempt) + "/" + esc(hc0.robot_steps) : "") + "</span>"; }
    else if (ch === "eval") { var b = (e.eval || []).filter(function (r) { return r.trials; }).map(function (r) { return r.success / r.trials; }), hc = (e.eval_chain || {}).headline; body = b.length ? '<b class="vc-tbig">' + Math.round(Math.max.apply(null, b) * 100) + '%</b><span class="small">最好的技能 · 共 ' + b.length + " 个</span>" : hc ? '<b class="vc-tbig">' + esc(hc.robot_passed_first_attempt) + "<small> / " + esc(hc.robot_steps) + ' 步</small></b><span class="small">' + (e.eval_chain.status === "UNDER_REVIEW" ? "⚠ 核查中，暂不作数" : e.eval_chain.status === "VOIDED" ? "✗ 已作废，不作数" : "整链报告 · 脚本基线") + "</span>" : '<span class="vc-none">还没开始</span>'; }
    else if (ch === "fullrun" && e.scripted_run) { var sr = e.scripted_run; body = '<b class="vc-tbig">' + esc(sr.rows_ok != null ? sr.rows_ok : "…") + "<small> / " + esc(sr.rows_total) + " 行</small></b>" + meter(+sr.rows_ok || 0, +sr.rows_total || 0) + '<span class="small">脚本整链 · 影片' + esc(((sr.film || {}).parts || []).length || (sr.film || {}).video ? "已上墙" : "渲染中") + "</span>"; }
    else if (ch === "fullrun") { var f = e.fullrun || {}, fv = md.filter(function (m) { return isVid(m.file) && (m.cat === "fullrun" || m.cat === "scripted"); }).pop(); body = (fv ? '<video class="vc-thumb" muted playsinline preload="metadata" src="' + esc(fv.file) + '"></video>' : "") + '<b class="vc-tbig">' + (f.steps_ok || 0) + "<small> / " + (f.steps_total || 0) + " 步</small></b>" + meter(f.steps_ok || 0, f.steps_total || 0); }
    var st = ch === "plan" ? stage(e, current(e)).status : ch === "scene" ? stage(e, "scene").status : ch === "fullrun" ? (stage(e, "fullrun").status !== "todo" ? stage(e, "fullrun").status : stage(e, "scripted").status) : stage(e, ch).status;
    return '<button type="button" class="vc-tile st-' + esc(st) + '" data-go="console/' + esc(e.experiment) + "/" + ch + '" aria-pressed="' + on + '" style="--sc:var(' + scol(e) + ')"><span class="vc-th"><span>' + esc(CHN[ch]) + "</span>" + (on ? '<span class="vc-onair">播出中</span>' : '<i class="vc-dot" style="--c:var(' + (ST[st] || ST.todo)[2] + ')" title="' + (ST[st] || ST.todo)[1] + '"></i>') + '</span><span class="vc-tb">' + body + "</span></button>";
  }
  function iodineEvidence(e, channel) {
    var views = { collect: ["collect", "查看每个采集回合与入库质检"], eval: ["eval", "查看整链与子任务评测"], fullrun: ["run", "查看执行记录与首个失败步骤"] };
    if (e.experiment !== "iodine_clock" || !views[channel]) return "";
    return '<p class="van-next"><a href="iodine-evidence.html?view=' + views[channel][0] + '">' + views[channel][1] + ' →</a></p>';
  }
  function program(e, ch, compact) {
    var lv = e.live || {}, md = media(e), sid = ch === "plan" ? current(e) : ch === "fullrun" ? "fullrun" : ch, s = stage(e, sid);
    var head = '<div class="vc-ph"><span class="vc-onair">● 直播</span><span class="vc-sw" style="background:var(' + scol(e) + ')"></span><b>' + esc(e.title) + '</b><span class="muted">· ' + esc(CHN[ch]) + "</span>" + chip(ch === "plan" ? s.status : stage(e, sid === "fullrun" && stage(e, "fullrun").status === "todo" ? "scripted" : sid).status) +
      (compact ? "" : '<span class="vc-pbtns"><button type="button" class="jchip" data-act="prev" title="上一个机位（←）">‹</button><button type="button" class="jchip" data-act="next" title="下一个机位（→）">›</button><button type="button" class="jchip" data-act="full" title="全屏（F）">⛶ 全屏</button></span>') + "</div>";
    var body = "";
    if (ch === "plan") {
      body = stepper(e) + '<div class="vc-plan"><div><h4>' + esc(STAGE[sid][0]) + " " + chip(s.status) + "</h4>" + (s.summary ? "<p>" + esc(s.summary) + "</p>" : "") +
        (s.metrics && s.metrics.length ? '<div class="van-metrics">' + s.metrics.map(function (m) { return "<span><small>" + esc(m[0]) + "</small><b>" + esc(m[1]) + "</b></span>"; }).join("") + "</div>" : "") + (s.next ? '<p class="van-next"><b>下一步：</b>' + esc(s.next) + "</p>" : "") + paperLine(e) + "</div>" +
        '<div><h4>原子任务</h4>' + ((e.tasks || []).length ? '<ol class="vc-tasks">' + e.tasks.map(function (t) { return '<li><b>' + esc(t.id) + "</b> " + esc(t.name) + ' <span class="muted small">' + esc(t.area) + " · " + (t.backend === "dp" ? "DP" : "脚本") + "</span></li>"; }).join("") + "</ol>" : empty("还没有任务表。")) + "</div></div>";
    } else if (ch === "scene") {
      body = compact ? '<img class="vc-big" loading="lazy" alt="" src="' + esc(overview(e)) + '" onerror="this.style.display=\'none\'"><p class="small muted">新加 ' + (lv.n_added || 0) + " 件 · 实验要用 " + (lv.n_used || 0) + " 件 · 机器人站位 " + (lv.n_stations || 0) + " 个。切到直播控制台可以看 3D。</p>" :
        (lv.room_url ? '<div class="vc-3dbar"><span class="van-3dleg"><span><i style="background:#1baf7a"></i>先锋新加</span><span><i style="background:#eda100"></i>实验要用的原有物件</span><span><i style="background:#b8bec8"></i>其他</span><span>机器人画在每个工位的站位上</span></span><span class="van-3dbtns"><button type="button" class="jchip" data-v3="op" aria-pressed="' + (v3mode === "op") + '">高亮</button><button type="button" class="jchip" data-v3="normal" aria-pressed="' + (v3mode !== "op") + '">原样</button><button type="button" class="jchip" data-v3="robots" aria-pressed="' + v3robots + '">机器人</button><button type="button" class="jchip" data-v3="area">回到实验区</button></span></div>' +
          '<div class="van-stage3d vc-3d" id="van-3d"><p class="van-3dmsg" id="van-3dmsg">正在加载 3D 场景…</p></div><p class="muted small" id="van-pick">拖动旋转，滚轮缩放，点物体看名字。' + (lv.scene3d && lv.scene3d.note ? " " + esc(lv.scene3d.note) : "") + "</p>" : empty("先锋交出场景坐标后，这里显示带新加物品和机器人站位的 3D 实验室。")) +
        (function () { var im = md.filter(function (m) { return ["scene", "areas", "labels", "assets"].indexOf(m.cat) >= 0; }); return im.length ? '<div class="vc-strip">' + im.map(function (m) { return fig(m); }).join("") + "</div>" : ""; })();
    } else if (ch === "collect") {
      var cv = md.filter(function (m) { return m.cat === "collect"; });
      body = learningEvidence(e, ch) + taskPipe(e, "collect") + legacyCollect(e) + (cv.length ? '<div class="vc-wall">' + cv.slice().reverse().map(function (m) { return fig(m); }).join("") + "</div>" : "");
    } else if (ch === "train") {
      body = learningEvidence(e, ch) + chart(lv.train_curves || {}) + taskPipe(e, "train") + trainTable(e);
    } else if (ch === "eval") {
      var ev = md.filter(function (m) { return m.cat === "eval"; });
      body = reviewedExperiment(e) + chainHtml(e) + taskPipe(e, "eval") + ((e.eval || []).length ? evalBars(e) : "") + (ev.length ? '<div class="vc-wall">' + ev.map(function (m) { return fig(m); }).join("") + "</div>" : "");
    } else if (ch === "fullrun") {
      var f = e.fullrun || {}, fv = md.filter(function (m) { return m.cat === "fullrun" || m.cat === "scripted"; });
      var preview = fv.filter(function (m) { return m.file.indexOf("/v12_sample/") >= 0; });
      fv = fv.filter(function (m) { return preview.indexOf(m) < 0; });
      var sample = preview.length ? '<section class="van-chain"><h4 class="van-h4">' + (e.experiment === "iodine_clock" ? "旧版四机位样片（相机验收未通过）" : "V1.2 四机位样片") + '</h4><div class="vc-wall">' + preview.map(function (m) {
        if (e.experiment === "iodine_clock" && m.file.endsWith("/fc35_A6_A8_v12_fixed4.mp4")) {
          return fig(Object.assign({}, m, { caption: "原样片，覆盖最后 15 行。抓杯为 3 倍速，倒液和变蓝前后为原速。" }));
        }
        return fig(m);
      }).join("") + "</div></section>" : "";
      var review = "";
      if (e.experiment === "iodine_clock") {
        var reviewDir = "assets/vanguard/iodine_clock/grip_review/";
        review = '<section class="van-chain"><h4 class="van-h4">碘钟实验逐步核查</h4>' +
          '<p>旧样片的头部视角随工位改变，抓杯画面存在采样错位。新版镜头正在验收。</p>' +
          '<p><a href="' + reviewDir + 'sop.txt">查看 11 步核查与抓持实测</a> · <a href="' + reviewDir +
          'step3.json" download>下载逐行子任务对照（JSON）</a></p></section>';
      }
      body = scriptedRun(e, "engineering_review_run", "最新原生段工程审阅影片（2026-12-03 v4，仅供工程核查）") + scriptedRun(e, "complete_run", e.experiment === "iodine_clock" ? "碘钟实验完整影片" : "完整实验（原料版 · 同一趟原料）") + review + sample + scriptedRun(e) + (f.note ? '<p class="small"><b>学到的技能做完整实验（V3）：</b>' + esc(f.note) + "</p>" : "") +
        (fv.length ? '<details class="van-legacy"><summary class="small">以前的分段片段（不是完整实验）</summary><div class="vc-wall">' + fv.slice().reverse().map(function (m) { return fig(m); }).join("") + "</div></details>" : "");
    }
    body = iodineEvidence(e, ch) + body;
    return '<section class="vc-prog" id="vc-prog" style="--sc:var(' + scol(e) + ')">' + head + '<div class="vc-pb">' + body + "</div></section>";
  }
  function timeline() {
    var all = []; exps().forEach(function (e) { evs(e).forEach(function (x) { var ms = tms(x.t); if (ms != null) all.push({ e: e, x: x, ms: ms }); }); });
    if (!all.length) return "";
    var t0 = Math.min.apply(null, all.map(function (a) { return a.ms; })) - 10 * 60000, t1 = Math.max(Date.now(), Math.max.apply(null, all.map(function (a) { return a.ms; }))) + 5 * 60000;
    var W = 1000, L = 96, R = 14, lane = 30, top = 8, H = top + exps().length * lane + 24, X = function (ms) { return L + (ms - t0) / (t1 - t0) * (W - L - R); };
    var ticks = [], step = (t1 - t0) > 8 * 3600e3 ? 3600e3 * 2 : (t1 - t0) > 3 * 3600e3 ? 3600e3 : 30 * 60000;
    for (var tt = Math.ceil(t0 / step) * step; tt <= t1; tt += step) ticks.push(tt);
    var svg = '<svg class="vc-tl" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="两路直播的共同时间线">' +
      ticks.map(function (tt) { var d = new Date(tt); return '<line class="g" x1="' + X(tt) + '" x2="' + X(tt) + '" y1="' + top + '" y2="' + (H - 20) + '"/><text class="t" x="' + X(tt) + '" y="' + (H - 6) + '" text-anchor="middle">' + p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + "</text>"; }).join("") +
      exps().map(function (e, i) { var y = top + i * lane + lane / 2; return '<line class="ln" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" style="stroke:var(' + scol(e) + ')"/><text class="lb" x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + esc(e.title.split("（")[0].slice(0, 7)) + "</text>"; }).join("") +
      all.map(function (a) { var i = exps().indexOf(a.e), y = top + i * lane + lane / 2, k = KIND[a.x.kind] || KIND.info, ch = STAGE2CH[a.x.stage] || "plan"; return '<g class="ev" tabindex="0" data-go="console/' + esc(a.e.experiment) + "/" + ch + '" data-tip="' + esc(hm(a.x.t).replace(/<[^>]+>/g, " ") + " · " + a.e.title + "：" + a.x.text) + '"><circle cx="' + X(a.ms).toFixed(1) + '" cy="' + y + '" r="6" style="fill:var(' + k[1] + ')"/></g>'; }).join("") +
      '<line class="now" x1="' + X(Date.now()) + '" x2="' + X(Date.now()) + '" y1="' + (top - 4) + '" y2="' + (H - 20) + '"/><text class="nowt" x="' + X(Date.now()) + '" y="' + (top + 2) + '" text-anchor="end" dx="-4">现在</text></svg>';
    return '<section class="vc-panel vc-tlp"><h3>时间线 <span class="muted small">每个点是一条动态，颜色表示类型（' + ["ok", "info", "warn", "fail"].map(function (k) { return '<span class="vc-k"><i style="background:var(' + KIND[k][1] + ')"></i>' + KIND[k][2] + "</span>"; }).join(" ") + "）；点一下跳到相关机位</span></h3>" + svg + '<div class="vc-tltip" hidden></div></section>';
  }
  function feed() {
    var all = []; exps().forEach(function (e) { evs(e).forEach(function (x) { all.push({ e: e, x: x }); }); });
    all.sort(function (a, b) { return a.x.t < b.x.t ? 1 : -1; });
    return '<section class="vc-panel vc-feed"><h3>实时动态 <span class="muted small">两路合在一起，最新的在上</span></h3><ol>' + (all.length ? all.slice(0, 40).map(function (a) {
      var k = KIND[a.x.kind] || KIND.info, ch = STAGE2CH[a.x.stage] || "plan";
      return '<li><button type="button" data-go="console/' + esc(a.e.experiment) + "/" + ch + '"><span class="vc-who" style="--sc:var(' + scol(a.e) + ')">' + esc(short(a.e)) + '</span><span class="van-ek" style="--c:var(' + k[1] + ')" title="' + k[2] + '">' + k[0] + "</span><time>" + hm(a.x.t) + "</time><span class=\"vc-ft\">" + esc(a.x.text) + "</span></button></li>";
    }).join("") : '<li class="muted">还没有动态。</li>') + "</ol></section>";
  }
  function consoleHtml() {
    var e = byId(state.exp) || exps()[0];
    return '<div class="vc-streams">' + exps().map(streamCard).join("") + "</div>" +
      '<div class="vc-main">' + program(e, state.ch) + '<aside class="vc-wallgrid" aria-label="多路监看"><div class="vc-wh"><b>多路监看</b><span class="muted small">点任一画面切到主屏</span></div>' +
        exps().map(function (x) { return '<div class="vc-row" style="--sc:var(' + scol(x) + ')"><span class="vc-rl"><i class="vc-sw" style="background:var(' + scol(x) + ')"></i>' + esc(x.title.split("（")[0]) + '</span><div class="vc-tiles">' + CH.map(function (c) { return tile(x, c[0]); }).join("") + "</div></div>"; }).join("") + "</aside></div>" +
      timeline() + feed();
  }
  function compareHtml() {
    return '<div class="vc-cmpbar"><b>对比机位：</b>' + CH.map(function (c) { return '<button type="button" class="jchip" data-go="compare/' + c[0] + '" aria-pressed="' + (state.ch === c[0]) + '">' + esc(c[1]) + "</button>"; }).join("") + '</div><div class="vc-cmp">' + exps().map(function (e) { return program(e, state.ch, true); }).join("") + "</div>";
  }

  // ---------------- 3D (one viewer, on the program monitor) ----------------
  var v3mode = "op", v3robots = true, viewer = null, viewerKey = "", mod3d = null, framePts = null, applyTimer = null;
  function sceneKey(e) { return e.experiment + "|" + JSON.stringify((e.live || {}).scene3d || {}); }
  function applyMode() {
    if (!viewer) return;
    viewer.setMode(v3mode === "op" ? "op" : "model"); viewer.setRobots(v3robots);
    clearTimeout(applyTimer); applyTimer = setTimeout(function () { if (viewer) { viewer.setMode(v3mode === "op" ? "op" : "model"); viewer.setRobots(v3robots); } }, 4000);
  }
  function drop3d() { if (viewer) { try { viewer.dispose(); } catch (err) { /* already gone */ } } viewer = null; viewerKey = ""; framePts = null; }
  function mount3d(e) {
    var lv = e.live || {}, box = document.getElementById("van-3d"); if (!box || !lv.room_url) return;
    var key = sceneKey(e), msg = document.getElementById("van-3dmsg");
    (mod3d ? Promise.resolve(mod3d) : import(new URL("assets/viewer3d.js" + (window.OL_BUILD ? "?v=" + window.OL_BUILD : ""), document.baseURI).href)).then(function (m) {
      mod3d = m; viewerKey = key;
      var op = {}; ((lv.scene3d || {}).added || []).forEach(function (a) { op["+" + a.asset] = ADDED; });
      viewer = m.mountRoom(box, new URL(lv.room_url, document.baseURI).href, function (t) {
        if (msg) { msg.textContent = t || ""; msg.hidden = !t; }
        if (!t) { applyMode(); if (framePts && viewer && viewer.frame && !viewer.__framed) { viewer.frame(framePts); viewer.__framed = true; } }
      }, function (p) {
        var el = document.getElementById("van-pick"); if (!el) return;
        el.textContent = p ? "选中：" + String(p.name || p.id).replace(/^[+*]/, "") + (p.id && p.id.indexOf("station:") === 0 ? "（机器人工位 " + p.id.slice(8) + "）" : p.id && p.id[0] === "+" ? "（先锋新加）" : p.id && p.id[0] === "*" ? "（实验要用）" : "") : "拖动旋转，滚轮缩放，点物体看名字。";
      });
      fetch(new URL(lv.room_url, document.baseURI).href).then(function (r) { return r.json(); }).then(function (room) {
        var pts = [];
        (room.instances || []).forEach(function (x) { if (x.id[0] === "*") op[x.id] = USED; if (x.id[0] === "*" || x.id[0] === "+") pts.push(x.p); });
        (room.robots || []).forEach(function (r) { if (String(r.id).indexOf("station:") === 0) pts.push([r.m[12], 0.9, -r.m[13]]); });
        if (viewer) { viewer.setOpColours(op); applyMode(); framePts = pts; if (viewer.frame) viewer.frame(pts); }
      });
    });
  }

  // ---------------- state, routing, rendering ----------------
  var state = { view: "console", exp: exps()[0].experiment, ch: "plan", stage: "" };
  function parseHash() {
    var h = location.hash.replace(/^#/, "").split("/");
    if (h[0] === "compare") { state.view = "compare"; if (CHN[h[1]]) state.ch = h[1]; }
    else if (h[0] === "detail") { state.view = "detail"; if (byId(h[1])) state.exp = h[1]; state.stage = h[2] || ""; }
    else if (h[0] === "console" || !h[0]) { state.view = "console"; if (byId(h[1])) state.exp = h[1]; if (CHN[h[2]]) state.ch = h[2]; }
    else if (byId(h[0])) { state.view = "console"; state.exp = h[0]; }   // old links (#iodine_clock)
  }
  function setHash() { var h = state.view === "compare" ? "compare/" + state.ch : state.view === "detail" ? "detail/" + state.exp + (state.stage ? "/" + state.stage : "") : "console/" + state.exp + "/" + state.ch; history.replaceState(null, "", "#" + h); }
  var root = $("#van-body");
  function render(keep3d) {
    var latest = exps().map(function (e) { return e.updated_utc; }).sort().pop();
    var progressDate = document.querySelector("#vp-asof time");
    var pageLatest = progressDate && tms(progressDate.dateTime) > tms(latest) ? progressDate.dateTime : latest;
    $("#updated").textContent = "先锋实验 · " + when(pageLatest);
    $("#van-meta").innerHTML = '<span class="van-on" aria-hidden="true"></span> ' + exps().length + " 路直播 · 数据更新于 " + esc(when(latest)) + " · 页面每分钟自动刷新，比现场晚约 5 分钟";
    document.querySelectorAll("#van-views [data-go]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-go").split("/")[0] === state.view)); });
    var e = byId(state.exp) || exps()[0];
    var reuse = keep3d && state.view === "console" && state.ch === "scene" && viewer && viewerKey === sceneKey(e) && document.getElementById("van-3d");
    var box3d = reuse ? document.getElementById("van-3d") : null;
    if (box3d) box3d.parentNode.removeChild(box3d); else drop3d();
    const inLane=!!flowRoute(e);
    document.body.classList.toggle('f4-lane',inLane);
    if(inLane)$("#updated").textContent='训练与评测 · '+(flowData(e).verified_update||flowData(e).reviewed_utc);
    root.innerHTML = inLane ? flowDashboard(e) : state.view === "compare" ? compareHtml() : state.view === "detail" ? detailHtml(e) : consoleHtml();
    if (box3d) { var nb = document.getElementById("van-3d"); if (nb) nb.replaceWith(box3d); }
    else if (state.view === "console" && state.ch === "scene") mount3d(e);
    bindCharts(root, function (cb) { var pr = cb.closest(".vc-prog"), ex = e; if (pr && state.view === "compare") { var idx = Array.prototype.indexOf.call(root.querySelectorAll(".vc-prog"), pr); ex = exps()[idx] || e; } return (ex.live || {}).train_curves || {}; });
    if (!inLane && state.view === "detail" && state.stage) { var t = document.getElementById(state.exp + "-" + state.stage); if (t) { t.open = true; t.scrollIntoView({ block: "start" }); } }
  }
  function go(path) {
    var p = path.split("/");
    if (p[0] === "console") { state.view = "console"; if (byId(p[1])) state.exp = p[1]; if (CHN[p[2]]) state.ch = p[2]; }
    else if (p[0] === "compare") { state.view = "compare"; if (CHN[p[1]]) state.ch = p[1]; }
    else if (p[0] === "detail") { state.view = "detail"; if (byId(p[1])) state.exp = p[1]; state.stage = p[2] || ""; }
    const fromLane=document.body.classList.contains('f4-lane');
    setHash(); render(false);
    if (flowRoute(byId(state.exp)) || fromLane) window.scrollTo(0,0);
    if (state.view !== "detail") { var pr = document.getElementById("vc-prog"); if (pr && pr.getBoundingClientRect().top < 0) pr.scrollIntoView({ block: "start" }); }
  }
  function stepCh(d) { var i = CH.map(function (c) { return c[0]; }).indexOf(state.ch); go("console/" + state.exp + "/" + CH[(i + d + CH.length) % CH.length][0]); }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-go]");
    if (b) { ev.preventDefault(); go(b.getAttribute("data-go")); return; }
    var a = ev.target.closest("[data-act]");
    if (a) { var act = a.getAttribute("data-act"); if (act === "prev") stepCh(-1); else if (act === "next") stepCh(1); else if (act === "full") { var pr = document.getElementById("vc-prog"); if (pr && pr.requestFullscreen) pr.requestFullscreen(); } return; }
    var v = ev.target.closest("[data-v3]");
    if (v) {
      var k = v.getAttribute("data-v3");
      if (k === "area") { if (viewer && viewer.frame && framePts) viewer.frame(framePts); return; }
      if (k === "robots") { v3robots = !v3robots; v.setAttribute("aria-pressed", String(v3robots)); }
      else { v3mode = k; document.querySelectorAll("[data-v3=op],[data-v3=normal]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-v3") === k)); }); }
      applyMode();
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.target.closest && ev.target.closest("input,textarea,select") || ev.metaKey || ev.ctrlKey || ev.altKey || state.view !== "console") return;
    if (ev.key >= "1" && ev.key <= String(CH.length)) { go("console/" + state.exp + "/" + CH[+ev.key - 1][0]); }
    else if (ev.key === "ArrowRight") stepCh(1); else if (ev.key === "ArrowLeft") stepCh(-1);
    else if (ev.key === "s" || ev.key === "S") { var ids = exps().map(function (x) { return x.experiment; }); go("console/" + ids[(ids.indexOf(state.exp) + 1) % ids.length] + "/" + state.ch); }
    else if (ev.key === "f" || ev.key === "F") { var pr = document.getElementById("vc-prog"); if (pr && pr.requestFullscreen) pr.requestFullscreen(); }
    else if ((ev.key === "Enter" || ev.key === " ") && ev.target.closest && ev.target.closest("g.ev")) { go(ev.target.closest("g.ev").getAttribute("data-go")); }
  });
  // timeline tooltips
  document.addEventListener("mouseover", function (ev) {
    var g = ev.target.closest && ev.target.closest("g.ev"), tip = document.querySelector(".vc-tltip"); if (!tip) return;
    if (!g) { tip.hidden = true; return; }
    var p = tip.parentNode.getBoundingClientRect(), r = g.getBoundingClientRect();
    tip.textContent = g.getAttribute("data-tip"); tip.hidden = false;
    tip.style.left = Math.min(p.width - 300, Math.max(0, r.left - p.left - 20)) + "px"; tip.style.top = (r.bottom - p.top + 6) + "px";
  });

  // poll for new data (the service worker refreshes its manifest every 2 min); re-render in place, keeping the 3D view
  var lastTxt = JSON.stringify(V);
  setInterval(function () {
    fetch(new URL("data/vanguard.json", document.baseURI).href, { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) {
      if (!t || t === lastTxt) return;
      lastTxt = t; V = JSON.parse(t);
      var y = window.scrollY; render(true); window.scrollTo(0, y);
      var m = $("#van-meta"); if (m) m.insertAdjacentHTML("beforeend", ' <b class="vc-new">· 刚收到新数据</b>');
    }).catch(function () {});
  }, 60000);

  const sheet=document.createElement('style');
  sheet.textContent=`body.f4-lane .van > :not(#van-body){display:none!important}
body.f4-lane .van{padding-top:12px;grid-template-columns:minmax(0,1fr)}
body.f4-lane #van-body{min-width:0}
.f4study{--hint:var(--text-2);color:var(--text);font-size:14px;margin:6px 0 32px;overflow-wrap:anywhere}
.f4study *{box-sizing:border-box}
.f4study .readings{min-width:0}
.f4study .pane{scroll-margin-top:155px}
@media(max-width:640px){
 .f4study .readings .tscroll{overflow:visible;border:0}
 .f4study .readings table.van-t,.f4study .readings tbody{display:block;width:100%;min-width:0}
 .f4study .readings thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 .f4study .readings tr{display:block;margin:7px 0;border:1px solid var(--line,#bac5d5);border-radius:9px;overflow:hidden}
 .f4study .readings td[data-label]{display:flex;align-items:baseline;justify-content:space-between;gap:10px;white-space:normal;overflow-wrap:anywhere;max-width:none;width:100%;text-align:right;padding:6px 10px}
 .f4study .readings td[data-label]::before{content:attr(data-label);color:var(--hint);text-align:left;flex-shrink:0;font-size:12px}
 .f4study .readings tr td[data-label]:first-child{background:rgba(95,125,185,.10);font-weight:600}
 .f4study .readings td[data-label]:last-child{border-bottom:0}
}
.f4study .camera-pair{display:grid;grid-template-columns:repeat(3,minmax(0,256px));gap:12px;margin:4px 0 10px}
.f4study .camera-pair figure{margin:0}
.f4study .camera-pair img{display:block;width:100%;height:auto;border-radius:8px}
.f4study .camera-pair figcaption{font-size:12px;color:var(--hint);padding:5px 0}
.f4study h1,.f4study h2,.f4study h3,.f4study p{margin:0}
.f4study h1{font:700 clamp(21px,3vw,29px)/1.4 var(--sans);letter-spacing:-.03em}
.f4study h2{font-size:19px;line-height:1.45}
.f4study h3{font-size:16px}
.f4study small,.f4study .dim{color:var(--hint);font-size:12.5px}
.f4study .dim{line-height:1.75}
.f4study :is(button,summary){cursor:pointer;color:inherit;font:inherit}
.f4study button{background:transparent;padding:7px 11px;border:1px solid var(--border);border-radius:8px}
.f4study button:hover,.f4study summary:hover{background:var(--surface-2)}
.f4study button[aria-pressed=true]{background:var(--text);border-color:var(--text);color:var(--surface)}
.f4study :focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.f4study .fx{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.f4study .spread{justify-content:space-between}
.f4study .mast{margin:20px 0 16px}
.f4study .f4thumbs{display:grid;grid-template-columns:repeat(3,minmax(0,132px));gap:8px;margin:10px 0 18px}
.f4study .f4thumbs figure{min-width:0;margin:0}
.f4study .f4thumbs img{width:100%;height:auto;display:block;image-rendering:pixelated;border-radius:5px}
.f4study .f4thumbs figcaption{font-size:12px;margin-top:4px;overflow-wrap:anywhere;color:var(--muted)}
.f4study [data-case-strip]{margin:11px 0;padding:12px;background:var(--bg,#f2f6f6);border-radius:8px}
.f4study .f4field{display:grid;grid-template-columns:minmax(116px,auto) minmax(60px,1fr) 92px;gap:12px;margin:6px 0;font-size:13px;align-items:center}
.f4study .f4field strong{text-align:right;grid-column:3}
.f4study .f4field svg{grid-area:1/2;width:100%;height:13px;border-radius:2px;background:#dc793e}
.f4study .f4legend i{display:inline-block;width:10px;height:10px;background:#08786a;border-radius:2px;margin-right:4px}
.f4study .f4legend i+i{background:#dc793e}
@media(max-width:760px){.f4study .f4field{grid-template-columns:minmax(0,1fr) auto;gap:3px;margin:10px 0}.f4study .f4field strong{grid-column:2}.f4study .f4field svg{grid-area:2/1/3/-1}}
.f4study .f4compare{margin-top:12px}
.f4study .raw-shots{display:grid;grid-template-columns:repeat(2,minmax(0,256px));gap:12px;margin:14px 0}
.f4study .raw-shots figure{margin:0;min-width:0}
.f4study .raw-shots img{width:100%;height:auto;display:block;border-radius:8px}
.f4study .raw-shots figcaption{margin-top:4px;font-size:12px;color:var(--muted);overflow-wrap:anywhere}
.f4study [data-matrix] h2{margin:0;font-size:19px}
.f4study [data-matrix]>.rating-info{margin:10px 0 14px}
.f4study .task-switch{display:flex;align-items:center;gap:4px;margin:0 0 15px;padding:4px;border-radius:10px;background:var(--surface-2);width:max-content;max-width:100%}
.f4study .task-switch a{font-size:13px;font-weight:600;color:var(--dim);text-decoration:none;border-radius:7px;text-align:center;min-width:46px;line-height:21px;padding:7px 14px}
.f4study .task-switch a:first-child{margin-right:8px}
.f4study .task-switch a[aria-current],.f4study .task-switch a:hover{background:var(--surface);box-shadow:0 1px 3px #25345029;color:var(--text)}
.f4study .task-switch a[aria-current]{color:var(--accent)}
.f4study .task-switch a:focus-visible,.f4study .mx-row[data-located]{outline:2px solid var(--accent);outline-offset:2px}
@media(max-width:600px){.f4study .task-switch{display:grid;grid-template-columns:1.55fr repeat(4,1fr);gap:2px;width:100%}.f4study .task-switch a:first-child{margin-right:0}.f4study .task-switch a{font-size:12px;min-width:0;padding:7px 1px}}

.f4study .mx-item.mx-final{box-shadow:inset 3px 0 0 #15835c}
.f4study .mx-item.mx-active{box-shadow:inset 3px 0 0 #d98f28}
.f4study .mx-row[hidden]{display:none!important}
.f4study .mx-tools{gap:6px;margin:8px 0;flex-wrap:wrap}
.f4study .mx-tools button{font-size:13px;padding:7px 10px;min-height:35px}
.f4study .mx-tools button[aria-pressed=true]{background:var(--ink,#151b28);color:var(--surface,#fff)}
.f4study .mx-tools button:disabled{opacity:.62}
.f4study .mx-name [data-attempt-state]{display:block;font-size:12px;color:var(--hint);line-height:1.4;margin-top:2px}
.f4study .mx-name [data-attempt-state=stall]{color:color-mix(in srgb,#ce7b00 58%,var(--ink,#111));font-weight:650}
.f4study [data-attempt]{padding:8px 12px;background:var(--surface-2);border-radius:6px;overflow-wrap:anywhere}
.f4study button.mx-item{overflow-wrap:anywhere}
@media(max-width:540px){.f4study .mx-tools{gap:6px}.f4study .mx-tools button{font-size:12px;padding:7px 9px}.f4study .mx-name{gap:1px}.f4study .mx-name [data-attempt-state]{font-size:11px}}
.f4study .mx-row,.f4study .mx-head{display:grid;grid-template-columns:1.25fr .83fr 1.35fr 1.12fr 1.1fr;align-items:stretch}
.f4study .mx-row{border-radius:10px;background:var(--surface);border:1px solid var(--border);margin-bottom:6px;overflow:hidden}
.f4study .mx-name,.f4study .mx-head b,.f4study button.mx-item{padding:11px 13px;display:flex;min-width:0;flex-direction:column;align-items:start;justify-content:center;gap:3px;line-height:1.5;text-align:left;white-space:normal}
.f4study button.mx-item{background:transparent;border:0;border-radius:0;border-left:1px solid var(--border);font-size:13px;color:var(--text)}
.f4study .mx-item>span{display:none}
.f4study button.mx-item small,.f4study .mx-head b,.f4study .mx-item>span,.f4study .mx-name small{font-size:12px;color:var(--hint);font-weight:450}
.f4study button.mx-item:is(:hover,:focus-visible){background:var(--surface-2);outline:2px solid var(--accent);outline-offset:-2px}
.f4study .mx-item:is(:hover,:focus-visible) b{text-decoration:underline;text-underline-offset:3px}
.f4study .mx-item.mx-scored,.f4study .mx-item.mx-dev{background:color-mix(in srgb,var(--accent) 4%,var(--surface))}
.f4study .mx-item.mx-ready b:before,.f4study .mx-item.mx-scored b:before,.f4study .mx-item.mx-dev b:before{content:"";display:inline-block;vertical-align:2px;margin-right:6px;border-radius:50%;width:6px;height:6px;background:var(--accent)}
@media(max-width:930px){
.f4study .mx-head{display:none}
.f4study .mx-row{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:12px}
.f4study .mx-name{grid-column:1/-1;padding:10px 12px}
.f4study button.mx-item{border-top:1px solid var(--border);padding:10px;justify-content:start}
.f4study button.mx-item:nth-child(even){border-left:none}
.f4study .mx-item>span{display:block}
}
.f4study .rating-info{color:var(--hint);font-size:13px;line-height:1.6;border-left:3px solid var(--accent);padding-left:10px}
.f4study .rating-info+.task-jump{margin:8px 0 4px}
.f4study .pane,.f4study .tile,.f4study .line{background:var(--surface);border:1px solid var(--border);border-radius:13px;min-width:0}
.f4study .pane,.f4study .tile{padding:18px}
.f4study .rail{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin:15px 0 20px;gap:6px}
.f4study .rail button{padding:12px;text-align:left;background:var(--surface);min-width:0;position:relative}
.f4study .rail small.rail-compact{display:none}
.f4study .rail button:hover{background:var(--surface-2)}
.f4study .rail b,.f4study .rail small,.f4study .rail span{display:block}
.f4study .rail span,.f4study .kicker{font:600 12px var(--mono);color:var(--hint);letter-spacing:.05em}
.f4study .rail b{margin:6px 0 3px}
.f4study .rail button[aria-pressed=true]{color:var(--text);background:color-mix(in srgb,var(--accent) 8%,var(--surface));border-color:var(--accent);box-shadow:inset 0 3px 0 var(--accent)}
.f4study .rail button[aria-pressed=true] span{color:var(--accent)}
.f4study .focus{background:var(--surface);padding:16px 18px;border-radius:0 11px 11px 0;border-left:4px solid var(--accent);margin-bottom:16px}
.f4study .focus p{color:var(--hint);margin-top:4px;line-height:1.75;max-width:90ch}
.f4study .num{font:600 24px var(--mono);letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.f4study .strong{font-weight:600}
.f4study .policy{margin:12px 0 16px}
.f4study .policy h3,.f4study .policy h4{margin:0}
.f4study .policy h3{font-size:17px}
.f4study .policy h4{font-size:15px}
.f4study .policy .columns{grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr))}
.f4study .policy .metric-block,.f4study .policy .trial{min-width:0;border-radius:10px;background:var(--surface-2);padding:14px}
.f4study .policy .metric-block>.fx{margin-bottom:12px}
.f4study .policy .trial>.fx{margin:9px 0 2px}
.f4study .policy .trial{display:block}
.f4study .policy .trial .trial-caption{margin:3px 0;font-size:14px;line-height:1.65}
.f4study .policy .trial>.fx~.fx{margin-top:13px;padding-top:10px;border-top:1px solid var(--border)}
.f4study .policy .trial small{display:block;overflow-wrap:anywhere}
.f4study .policy .trial .dim{margin-top:4px;font-size:12px}
.f4study .trial-plot{max-width:630px;margin:8px auto 12px auto;font-variant-numeric:tabular-nums}
.f4study .trial-plot svg{display:block;width:100%;height:auto;max-height:210px}
.f4study .trial-plot small{font-size:13px}
.f4study .trial-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
.f4study .trial-pair>*{min-width:0;font-variant-numeric:tabular-nums}
.f4study [data-trial-plot]{margin-top:12px;border-top:1px solid var(--border);padding-top:12px}
.f4study [data-trial-plot] h4{margin:0}
.f4study .joint-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;font-variant-numeric:tabular-nums}
.f4study .task-jump{scroll-margin-top:155px;margin:18px 0 8px;padding-top:5px;gap:6px}
.f4study .task-jump h3{margin:0;font-size:16px}
.f4study .line[data-evaluated="2"]{box-shadow:inset 3px 0 var(--accent)}
.f4study [data-empty-list][hidden]{display:none}
.f4study .joint-stats>div{padding:7px 12px;border-left:3px solid var(--accent)}
.f4study .joint-stats strong{display:block;font-size:18px;margin-top:3px}
.f4study .joint-report details{margin-top:12px}.f4study .joint-report td{font-variant-numeric:tabular-nums}
.f4study .joint-report [data-joint-field]>summary{font-size:14px}
@media(max-width:560px){.f4study .joint-stats{grid-template-columns:1fr 1fr}.f4study .joint-stats strong{font-size:16px}}
.f4study .paired-views{margin:14px 0;padding:14px;border:1px solid var(--border);border-radius:10px;font-size:14px;font-variant-numeric:tabular-nums}
.f4study .paired-images{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;max-width:680px;margin:12px auto}
.f4study .paired-images figure{margin:0;min-width:0}
.f4study .paired-images figcaption{display:flex;justify-content:space-between;flex-wrap:wrap;gap:5px}
.f4study .paired-images img{display:block;width:100%;height:auto;border-radius:5px;margin:6px 0}
.f4study .paired-images small{width:46%;text-align:center}
.f4study .paired-times{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.f4study .paired-times button{background:transparent;border:1px solid var(--border);border-radius:7px;padding:7px 10px;cursor:pointer;color:inherit;min-height:36px;font:inherit}
.f4study .paired-times button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:white;font-weight:600}
@media(max-width:520px){.f4study .paired-images{gap:10px}.f4study .paired-images figcaption{font-size:12px}.f4study .paired-images figcaption:first-child{flex-direction:column;gap:1px}.f4study .paired-views{padding:10px}}
.f4study .approach{border:1px solid var(--border);padding:13px;border-radius:10px;font-size:14px}
.f4study .approach svg{display:block;width:100%;font:12px var(--mono);fill:var(--hint);margin:5px 0}
.f4study .approach input[type=range]{display:block;width:100%;padding:0;border:0;margin:4px 0 10px;accent-color:var(--accent);cursor:ew-resize}
.f4study .approach output,.f4study .approach b{font-variant-numeric:tabular-nums}
.f4study .policy .comparison{display:grid;align-items:center;grid-template-columns:1.35fr 1fr 1fr;gap:8px;padding:8px 0;font-size:14px}
.f4study .policy .comparison.dim{font-size:12px}
.f4study .policy .comparison+.comparison{border-top:1px solid var(--border)}
.f4study .policy .comparison>*:nth-child(n+2){text-align:right}
.f4study .policy .metric{font:600 16px var(--mono);font-variant-numeric:tabular-nums}
.f4study .policy .metric [hidden]{display:none}
.f4study .policy .method-dp:before,.f4study .policy .method-flow:before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--accent)}
.f4study .policy .method-flow:before{background:var(--good);border-radius:2px}
.f4study .policy details{padding-top:10px;border-top:1px solid var(--border)}
.f4study .policy summary{cursor:pointer;font-weight:600}
.f4study .policy details p{margin-top:8px}
.f4study .strategy-history>summary{cursor:pointer;font-weight:600}
@media(max-width:520px){
 .f4study .policy{padding:13px}
 .f4study .policy .comparison{font-size:12px;grid-template-columns:1.25fr 1fr 1fr;gap:4px}
 .f4study .policy .metric{font-size:14px}
 .f4study .policy .metric-block{padding:12px}
 .f4study .policy [data-policy-mode]{padding:6px;font-size:12px}
}
.f4study .columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(252px,100%),1fr));gap:12px;margin:12px 0}
.f4study .tile>*+*,.f4study .pane>*+*{margin-top:9px}
.f4study .tag{font-weight:500;font-size:12px;border-radius:5px;padding:4px 8px;display:inline-block;background:var(--surface-2);color:var(--hint)}
.f4study .warn{border-left:3px solid var(--warn)}
.f4study .done{border-left:3px solid var(--good)}
.f4study .aseq{display:flex;flex-wrap:wrap;gap:6px;padding:0;list-style:none;counter-reset:a4}
.f4study .aseq li{counter-increment:a4;background:var(--surface-2);padding:5px 10px;border-radius:7px}
.f4study .aseq li:before{content:counter(a4) " · ";color:var(--hint)}
.f4study .aseq .insert{box-shadow:inset 0 0 0 1px var(--accent);color:var(--accent)}
.f4study :is([data-drive],[data-holder]){margin:0 0 15px;padding-bottom:12px;border-bottom:1px solid var(--border);font-variant-numeric:tabular-nums}
.f4study :is([data-drive],[data-holder]) .readings table.van-t{width:100%;min-width:0;display:table}
.f4study :is([data-drive],[data-holder]) .readings thead{position:static;display:table-header-group;height:auto;width:auto;clip-path:none}
.f4study :is([data-drive],[data-holder]) .readings tbody{display:table-row-group}
.f4study :is([data-drive],[data-holder]) .readings tr{display:table-row;border:0}
.f4study :is([data-drive],[data-holder]) .readings :is(td[data-label],th){display:table-cell;text-align:right;font-size:12px;padding:7px 3px;white-space:normal;width:auto;word-break:normal}
.f4study :is([data-drive],[data-holder]) .readings :is(td[data-label],th):first-child{text-align:left}
.f4study :is([data-drive],[data-holder]) .readings td[data-label]::before{display:none;content:none}
.f4study [data-drive] details{margin:8px 0}
.f4study [data-retain]{margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid var(--border)}
.f4study [data-retain] .columns{grid-template-columns:repeat(auto-fit,minmax(min(370px,100%),1fr))}
.f4study [data-retain] h4{margin:12px 0 4px}
.f4study [data-retain] .readings{font-variant-numeric:tabular-nums}
.f4study [data-retain] .readings table.van-t{min-width:0;width:100%}
.f4study [data-retain] .columns .readings table.van-t{display:table}
.f4study [data-retain] .columns .readings thead{position:static;display:table-header-group;height:auto;width:auto;clip-path:none}
.f4study [data-retain] .columns .readings tbody{display:table-row-group}
.f4study [data-retain] .columns .readings tr{display:table-row;border:0}
.f4study [data-retain] .columns .readings td[data-label],.f4study [data-retain] .columns .readings th{display:table-cell;padding:7px 6px;white-space:nowrap;width:auto;font-size:12px;text-align:right}
.f4study [data-retain] .columns .readings td[data-label]:first-child,.f4study [data-retain] .columns .readings th:first-child{text-align:left}
.f4study [data-retain] .columns .readings td[data-label]:first-child{font-weight:400;background:transparent}
.f4study [data-retain] .columns .readings td[data-label]:before{display:none}
.f4study [data-retain] .columns .readings .tscroll{border:1px solid var(--border);border-radius:10px;overflow:hidden}
.f4study [data-retain] .columns>div>.readings tbody tr:nth-child(3){background:color-mix(in srgb,var(--accent) 10%,var(--surface));font-weight:650}
.f4study [data-retain] .columns details summary{padding:6px 10px;border-radius:6px}
.f4study [data-retain] .columns details[open] summary:after{content:"−"}
@media(max-width:390px){.f4study [data-retain] .columns .readings td[data-label],.f4study [data-retain] .columns .readings th{padding:7px 3px;font-size:11.5px}}

.f4study [data-retain] details summary{cursor:pointer;color:var(--accent);font-size:13px}
.f4study .line{margin:6px 0;border-radius:9px;overflow:hidden}
.f4study .row{display:grid;align-items:center;grid-template-columns:2.1fr 1.28fr 1.13fr 1.04fr 1fr 18px;gap:15px;padding:13px 15px;list-style:none}
.f4study .row>*{min-width:0}
.f4study .row small{display:block;margin-top:2px}
.f4study .row .mini{display:none}
.f4study .line summary::-webkit-details-marker{display:none}
.f4study .line summary:after{content:"＋";color:var(--hint);font-size:18px}
.f4study .line[open] summary:after{content:"−"}
.f4study .line[open]{border-color:var(--accent)}
.f4study .line[open] summary{background:var(--surface-2)}
.f4study .head{color:var(--hint);padding-block:6px;font-size:12px}
.f4study .body{padding:10px 16px 17px;line-height:1.75;border-top:1px solid var(--border)}
.f4study .body li{margin-bottom:5px}
.f4study .body ul{margin:5px 0;padding-left:18px}
.f4study .body h3{margin-bottom:7px}
.f4study .body p+p{margin-top:6px}
.f4study .body details,.f4study .filters{margin:13px 0}
.f4study .bar{height:9px;background:var(--surface-3);border-radius:6px;overflow:hidden;display:flex}
.f4study .bar i{background:var(--accent);min-width:0}
.f4study .bar i+ i{background:#29a493}
.f4study .line[hidden]{display:none}
.f4study .mono{font-family:var(--mono);font-size:12px}
.f4study .rule{margin-top:16px;border-top:1px solid var(--border);padding-top:14px}
.f4study .link{border:0;text-decoration:underline;text-underline-offset:3px;color:var(--hint)}
.f4study .f4extra{padding:12px 0}
@media(max-width:970px){
 .f4study .rail{grid-template-columns:repeat(4,minmax(0,1fr))}
 .f4study .row{gap:7px;font-size:13px;padding:12px}
}
@media(max-width:710px){
 .f4study .head{display:none}
 .f4study .row{grid-template-columns:1fr 1fr;gap:12px;position:relative}
 .f4study .row>*:first-child{grid-column:1/-1;font-size:15px;padding-right:20px}
 .f4study .row .mini{display:block;color:var(--hint);font-size:11px;margin-bottom:2px}
 .f4study .line summary:after{position:absolute;right:12px;top:10px}
 .f4study .rail{display:flex;flex-wrap:wrap;gap:5px}
 .f4study .rail button{flex:1 0 22%;padding:8px 2px;font-size:12px;text-align:center;white-space:normal}
 .f4study .rail small.rail-compact{display:block;font-size:11px;line-height:1.45;color:var(--hint)}
 .f4study .rail small{display:none}
 .f4study .mast{margin:10px 0}
 .f4study .rating-info{font-size:12px}
 .f4study .mast .tag{padding:3px 6px}
 .f4study [data-dl^="data/f4-training-"]{padding:4px 5px}
 .f4study .rail{margin:10px 0 12px}
 .f4study .filters .fx{gap:5px}
 .f4study .filters [data-subfilter]{font-size:12px;padding:6px 7px}
 .f4study .pane,.f4study .tile{padding:13px}
 .f4study button{padding:7px 9px;font-size:13px}
 .f4study .dim,.f4study small{font-size:12px}
 .f4study .line .body{padding:8px 12px}
}
.f4study [data-score-breakdown]{font-size:13px;max-width:100%;line-height:1.65}
.f4study [data-score-breakdown] summary{font-weight:600;padding:5px 0}
.f4study .score-list{padding:10px 14px;background:var(--surface);border:1px solid var(--border);border-radius:8px;max-width:300px}
.f4study .score-list p{margin:0 0 4px}
.f4study .rail button{display:flex;flex-direction:column}
.f4study .rail button small{line-height:1.45;margin-bottom:8px}
.f4study .stage-bar{display:block;width:100%;height:4px;margin-top:auto;border-radius:8px;overflow:hidden;background:var(--border)}
.f4study .stage-bar i{display:block;height:100%;border-radius:inherit;background:var(--accent)}
.f4study .rail button:nth-child(n+5){border-style:dashed}
.f4study [data-current-joint].pane{padding:9px 12px;line-height:1.55;margin:0}
.f4study [data-current-joint] summary{font-size:13px}
.f4study [data-matrix] .mx-select{display:none}
.f4study [data-matrix] [data-final-count]{margin:6px 0 12px;line-height:1.6}
.f4study [data-matrix] .mx-tools{margin:10px 0}
@media(max-width:680px){
 .f4study .rail{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:5px;margin:6px 0 12px}
 .f4study .rail button{display:flex;grid-column:span 3;align-items:center;padding:7px 3px;font-size:12px;text-align:center}
 .f4study .rail button:nth-child(n+5){grid-column:span 4}
 .f4study .rail button small.rail-compact{display:block;font-size:11px;line-height:1.5;color:var(--hint)}
 .f4study .rail button small{display:none;margin-bottom:4px}
 .f4study .rail button:nth-child(n+5) small{margin:0}
 .f4study .rail button span{display:none}
 .f4study .rail b{margin:0 0 2px}
 .f4study .mast .kicker{display:none}
 .f4study .mast{gap:2px;margin:10px 0 6px}
 .f4study .mast .fx{gap:6px;width:100%;justify-content:space-between}
 .f4study [data-score-breakdown]{font-size:12px}
 .f4study .mast [data-dl]{font-size:12px}
 .f4study [data-matrix] .mx-tools{display:none}
 .f4study [data-matrix] .mx-select{display:block;min-height:36px;width:100%;padding:6px 8px;background:var(--surface);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:14px;margin:7px 0}
 .f4study [data-current-joint].pane{padding:7px 9px}
 .f4study [data-matrix] [data-final-count]{line-height:1.5;margin:5px 0 9px}
}`;
  document.head.appendChild(sheet);
  const nav=document.querySelector('#van-views [data-go="detail"]');
  if (nav) nav.textContent='训练与评测';
  const main=document.querySelector('main.van');
  if(main && exps().some(flowData)){
    const entry=document.createElement('div');
    entry.className='f4study';
    entry.innerHTML='<div class="pane fx spread"><div><h3>训练与评测</h3><p class="dim">从子场景到整链评测，逐项查看数据和成功率。</p></div><div class="fx">'+
      exps().filter(flowData).map(x=>flowButton(x.experiment+'/split',x.experiment==='solgel'?'Sol-gel →':'碘钟 →')).join('')+'</div></div>';
    main.prepend(entry);
  }
  window.addEventListener('hashchange',function(){
    if(location.hash.startsWith('#detail/') || location.hash.startsWith('#console/')){
      parseHash();render(false);window.scrollTo(0,0);taskFromHash();
    }
  });
  parseHash(); render(false);taskFromHash();
})();
