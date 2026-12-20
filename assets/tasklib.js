/* 子任务类别库 (Step 3 · Manipulation). Reads window.TASKLIB (data/tasklib.js, encrypted, loaded after sign-in). No content lives in this file. */
(function () {
  "use strict";
  var esc = window.OL.esc;
  var main = document.querySelector("#tasklib");
  var T = window.TASKLIB;
  window.OL.initTheme(document.querySelector("#themeBtn"));
  var steps = (window.STATUS && window.STATUS.pipeline ? window.STATUS.pipeline.steps : []);
  document.querySelector("#tabs").innerHTML =
    '<a class="tab" href="agents.html">Plan &amp; progress</a><a class="tab" href="updates.html">进展快报</a>' +
    '<a class="tab" href="vanguard.html">先锋实验</a><a class="tab" href="progress.html">子任务进度</a><a class="tab" href="orchestration.html">实验任务库</a>' +
    '<a class="tab" aria-selected="true" aria-current="page" href="tasklib.html">子任务类别库</a>' +
    steps.map(function (s) {
      return '<a class="tab ' + esc(s.id) + '" href="index.html#' + encodeURIComponent((s.groups || [""])[0]) + '"><span class="badge">' + esc(s.n) + "</span>" + esc(s.title) + "</a>";
    }).join("");
  if (!T) { main.innerHTML = '<p role="status">子任务类别库的数据没有加载到。请刷新页面，或重新登录。</p>'; main.removeAttribute("aria-busy"); return; }

  var L = T.library, DOM = {};
  L.domains.forEach(function (d) { DOM[d.id] = d; });
  var dcls = function (id) { return DOM[id] ? "d" + id.slice(1) : "dq"; };
  var SECTIONS = [["lib", "类别库"], ["inst", "仪器功能表"], ["exp", "实验对照"], ["basis", "依据与扩充"]];
  var filter = "all";

  function count(expId, dom, verb) {
    var e = T.experiments.filter(function (x) { return x.id === expId; })[0]; if (!e) return 0;
    var fn = function (v) { var t = v.split(".").pop(); return /^SET_/.test(t) ? "SET_PARAM" : /^(START|STOP)/.test(t) ? "START / STOP" : /^POWER/.test(t) ? "POWER_ON / POWER_OFF" : t; };
    return e.rows.filter(function (r) { return r.domain === dom && (!verb || r.verb === verb || (dom === "D5" && fn(r.verb) === verb)); }).length;
  }

  function libView() {
    return '<p class="lede">每个领域一个安全指标；每个行为是一个动词，名字尽量和通用具身基准一致。行为乘上具体物体（带参数）就是原子任务，例如 <code>POUR(去离子水 → 烧杯 A, 30 mL)</code>。右上角的数字是碘钟验收运行 FC35 里用到这一项的行数。</p>' +
      '<div class="tl-grid">' + L.domains.map(function (d) {
        var n = count("iodine_clock", d.id);
        return '<article class="tl-card dom ' + dcls(d.id) + '"><header><span class="tl-id">' + esc(d.id) + "</span><h3>" + esc(d.cn) + '</h3><span class="tl-en">' + esc(d.en) + '</span><span class="tl-count">碘钟 ' + n + " 行</span></header>" +
          "<p>" + esc(d.desc) + "</p>" +
          '<dl class="tl-kv"><dt>安全指标</dt><dd>' + esc(d.metric) + "</dd><dt>执行</dt><dd>" + esc(d.exec) + "</dd><dt>采集训练</dt><dd>" +
          esc(d.learn === true ? "是" : d.learn === false ? "否" : d.learn) + "</dd></dl>" +
          '<ul class="tl-verbs">' + d.behaviors.map(function (b) {
            var c = count("iodine_clock", d.id, b.verb);
            return "<li><code>" + esc(b.verb) + "</code> " + esc(b.cn) + (c ? ' <span class="tl-count">' + c + " 行</span>" : "") +
              (b.desc ? " · " + esc(b.desc) : "") + (b.ref && b.ref !== "—" ? '<span class="ref">参考：' + esc(b.ref) + "</span>" : "") + "</li>";
          }).join("") + "</ul></article>";
      }).join("") + "</div>";
  }

  function instView() {
    return '<p class="lede">Agent 调度仪器的每一个功能都是一行子任务，分两层：功能层写做什么（例如 <code>INST.IKA_RCT.SET_SPEED(300)</code>），控件层写机器人怎么做（按键、转旋钮、面板输入），或者走数字接口（机器人不动）。</p>' +
      L.instruments.map(function (ins) {
        return '<h2>' + esc(ins.cn) + ' <span class="tl-en">' + esc(ins.id) + " · " + esc(ins.cls) + " · " + esc((ins.used_by || []).join("、")) + "</span></h2>" +
          '<div class="tl-scroll"><table class="tl-table"><thead><tr><th>功能</th><th>控件层</th><th>能看到的效果</th><th>怎么验证</th><th>现状</th></tr></thead><tbody>' +
          ins.functions.map(function (f) {
            return "<tr><td class=\"wrapcode\"><code>" + esc(f.f) + "</code></td><td>" + esc(f.control) + "</td><td>" + esc(f.effect) + "</td><td>" + esc(f.verify) + "</td><td>" + esc(f.status) + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      }).join("");
  }

  function expView() {
    return T.experiments.map(function (e) {
      var total = e.rows.length || 1;
      var bar = e.rows.length ? '<div class="tl-bar" role="img" aria-label="各领域行数">' + e.summary.by_domain.filter(function (x) { return x[1]; }).map(function (x) {
        return '<span class="' + dcls(x[0]) + '" style="width:' + (100 * x[1] / total).toFixed(2) + '%" title="' + esc(x[0] + " " + (DOM[x[0]] ? DOM[x[0]].cn : "") + "：" + x[1]) + '"></span>';
      }).join("") + "</div>" + '<div class="tl-legend">' + e.summary.by_domain.map(function (x) {
        return '<span class="' + dcls(x[0]) + '"><i></i>' + esc(x[0] + " " + (DOM[x[0]] ? DOM[x[0]].cn : "未归类")) + " " + x[1] + "</span>";
      }).join("") + "</div>" : "";
      var gaps = e.gaps && e.gaps.length ? '<div class="tl-gaps"><b>和 V1.2 规范比，缺什么</b><ul>' + e.gaps.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul></div>" : "";
      var rows = "", last = null;
      e.rows.forEach(function (r) {
        if (filter !== "all" && r.domain !== filter) return;
        if (r.stage && r.stage !== last) { rows += '<tr class="tl-stage"><td colspan="6">' + esc(r.stage) + "</td></tr>"; last = r.stage; }
        rows += '<tr><td class="n">' + esc(r.n) + "</td><td><code>" + esc(r.row) + "</code></td><td>" + esc(r.label) +
          '</td><td class="' + dcls(r.domain) + '"><code>' + esc(r.domain + " " + r.verb) + "</code></td><td>" + esc(r.object) + (r.params ? "<br><span class=\"tl-en\">" + esc(r.params) + "</span>" : "") +
          "</td><td>" + (r.note ? '<span class="tl-note">' + esc(r.note) + "</span>" : "") + "</td></tr>";
      });
      var chips = e.rows.length ? '<div class="tl-filter" role="group" aria-label="按领域筛选">' + [["all", "全部"]].concat(L.domains.map(function (d) { return [d.id, d.id + " " + d.cn]; })).map(function (c) {
        return '<button type="button" class="tl-chip" data-filter="' + esc(c[0]) + '" aria-pressed="' + (filter === c[0]) + '">' + esc(c[1]) + "</button>";
      }).join("") + "</div>" : "";
      return "<h2>" + esc(e.title) + '</h2><p class="meta">' + esc(e.source) + (e.rows.length ? " · " + e.rows.length + " 条子任务" : "") + "</p>" + bar + gaps + chips +
        (e.rows.length ? '<div class="tl-scroll"><table class="tl-table"><thead><tr><th>#</th><th>行号</th><th>这一行在做什么</th><th>领域 · 行为</th><th>对象 / 参数</th><th>备注</th></tr></thead><tbody>' + (rows || '<tr><td colspan="6">这个领域没有行。</td></tr>') + "</tbody></table></div>" : "");
    }).join("");
  }

  function basisView() {
    var cw = L.crosswalk_orchestration;
    return "<h2>结构：四层</h2><ol class=\"tl-list\">" + L.structure.map(function (s) { return "<li><b>" + esc(s.level) + "</b>：" + esc(s.what) + "</li>"; }).join("") + "</ol>" +
      '<h2>依据</h2><div class="tl-scroll"><table class="tl-table"><thead><tr><th>来源</th><th>借用什么</th></tr></thead><tbody>' + L.basis.map(function (b) {
        return "<tr><td>" + (b.url ? '<a href="' + esc(b.url) + '" target="_blank" rel="noopener">' + esc(b.name) + "</a>" : esc(b.name)) + "</td><td>" + esc(b.use) + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="meta">这些具身基准都没有规定行驶中的平顺度和车头朝向；我们的底盘规范（D1 的安全指标）比它们都严。</p>' +
      "<h2>怎么扩充</h2><ul class=\"tl-list\">" + L.extend_rules.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      "<h2>和实验任务库页的类别对照</h2><p class=\"meta\">" + esc(cw.note) + '</p><div class="tl-scroll"><table class="tl-table"><thead><tr><th>编排页（滴定案例）</th><th>本库</th></tr></thead><tbody>' +
      cw.rows.map(function (r) { return "<tr><td>" + esc(r.theirs) + "</td><td>" + esc(r.ours) + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }

  function render() {
    var sec = (location.hash || "#lib").slice(1);
    if (!SECTIONS.some(function (s) { return s[0] === sec; })) sec = "lib";
    var body = ({ lib: libView, inst: instView, exp: expView, basis: basisView })[sec]();
    main.innerHTML = '<h1>子任务类别库 <span class="tl-en">' + esc(T.version) + "</span></h1>" +
      '<p class="lede">把完整实验拆成子任务时用的统一分类：领域 → 行为 → 原子任务 → 组合任务。两条先锋线和以后的实验共用，只增不改，随实验扩充。</p>' +
      '<p class="meta">更新于 ' + esc(T.updated_utc) + " · " + L.domains.length + " 个领域 · " + L.domains.reduce(function (a, d) { return a + d.behaviors.length; }, 0) + " 个行为 · " + L.instruments.length + " 台仪器</p>" +
      '<nav class="tl-sec" aria-label="本页内容">' + SECTIONS.map(function (s) {
        return '<a href="#' + s[0] + '"' + (s[0] === sec ? ' aria-current="page"' : "") + ">" + esc(s[1]) + "</a>";
      }).join("") + "</nav>" + body;
    main.removeAttribute("aria-busy");
    var up = document.querySelector("#updated"); if (up) up.textContent = "子任务类别库 · " + T.updated_utc;
  }
  main.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-filter]"); if (!b) return;
    filter = b.getAttribute("data-filter"); render();
  });
  window.addEventListener("hashchange", function () { filter = "all"; render(); });
  render();
})();
