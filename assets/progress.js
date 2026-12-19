(function () {
  "use strict";
  var B = window.PROGRESS_BOARD;
  var view = document.getElementById("view");
  if (!B) { view.textContent = "进度台账数据未加载。"; return; }
  var GATES = [["physics_formal", "①", "物理正式"], ["frozen", "②", "题已冻结"], ["blind_pair", "③", "双盲通过"], ["signed", "④", "已签收"]];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function dot(state, why, label) {
    var d = el("span", "pg-dot " + (state === "v" ? "v" : state === "u" ? "u" : "n"), state === "v" ? "✓" : state === "u" ? "?" : "·");
    d.title = label + (state === "v" ? "：已核验" : state === "u" ? "：已声明，未能核验（" + (why || "") + "）" : "：未完成");
    return d;
  }
  function bar(n, d) {
    var b = el("span", "pg-bar"), i = el("i");
    i.style.width = (d ? Math.round(100 * n / d) : 0) + "%";
    b.append(i);
    return b;
  }
  function cell(n, d) {
    var td = el("td", "num");
    td.append(document.createTextNode(d ? n + " / " + d : "—"));
    if (d) td.append(bar(n, d));
    return td;
  }

  document.getElementById("asof").textContent = "台账核验于 " + B.generated_utc.replace("T", " ");

  var rules = el("section", "pg-rules");
  rules.append(el("strong", "", "规则"));
  var ol = el("ol");
  B.rules.forEach(function (r) { ol.append(el("li", "", r)); });
  rules.append(ol);
  var lg = el("div", "pg-legend");
  GATES.forEach(function (g) { var s = el("span"); s.append(el("b", "", g[1]), document.createTextNode(g[2])); lg.append(s); });
  [["v", "已核验"], ["u", "已声明、未能核验"], ["n", "未完成"]].forEach(function (x) { var s = el("span"); s.append(dot(x[0], "", ""), document.createTextNode(x[1])); lg.append(s); });
  rules.append(lg);
  view.textContent = "";
  view.append(rules);

  // Overview
  var wrap = el("div", "pg-table-wrap"), t = el("table", "pg-table pg-overview"), hr = t.createTHead().insertRow();
  ["实验", "题数", "① 物理正式", "② 冻结", "③ 双盲", "④ 签收", "现在做"].forEach(function (h) { hr.append(el("th", "", h)); });
  var tb = t.createTBody();
  B.lanes.forEach(function (L) {
    var r = tb.insertRow(), name = el("td"), a = el("a", "", L.name);
    a.href = "#" + L.lane; name.append(a);
    if (L.formula) name.append(el("span", "pg-note", " " + L.formula));
    r.append(name);
    var q = L.questions || 0;
    var qc = el("td", "num", q ? String(q) : "待提交（" + L.target + "）");
    if (q && L.cap) { qc.append(el("span", "pg-note", " / 上限 " + L.cap)); if (q > L.cap) qc.className = "num pg-over"; }
    r.append(qc);
    GATES.forEach(function (g) { r.append(cell(q ? L.done[g[0]] : 0, q)); });
    var now = el("td");
    if (L.current) now.append(el("span", "pg-code", L.current.q + " "), document.createTextNode(L.current.title));
    else if (q && L.physics_filled) now.textContent = "全部物理段已正式";
    else now.append(el("span", "pg-note", q ? "台账尚未记录物理正式 · " : "台账待本线填写 · "), document.createTextNode(L.headline.split("。")[0]));
    r.append(now);
  });
  wrap.append(t);
  view.append(wrap);

  // V13 acceptance alignment: which tool each line uses for each gate (from data_standard/acceptance/profiles/<line>.json)
  var A = B.acceptance;
  if (A) {
    var sec = el("section", "pg-acc");
    sec.id = "acceptance";
    sec.append(el("h2", "", "验收标准对齐（总部 V13）"));
    var lead = el("p", "pg-note");
    lead.textContent = "七个实验统一按 " + A.standard + "（" + A.standard_sha + "…，" + A.issued_utc + "）验收。每条线要在 data_standard/acceptance/profiles/<线>.json 里为每道门登记本线用的工具（路径 + SHA-256）；" +
      "下表逐格核对文件存在且指纹一致。P 物理与运动、R 画面与输入、Q 题目、T 盲测、S 签收；本线专用门限须经总部批准才生效。";
    sec.append(lead);
    var gw = el("div", "pg-table-wrap"), gt = el("table", "pg-table pg-acc-table"), gh = gt.createTHead().insertRow();
    gh.append(el("th", "", "实验"), el("th", "", "门限档"));
    A.gates.forEach(function (g) { var th = el("th", "pg-acc-g", g.id); th.title = g.id + " " + g.name; gh.append(th); });
    gh.append(el("th", "", "专用门限（待批）"), el("th", "", "按 V13 自检"));
    var gb = gt.createTBody();
    B.lanes.forEach(function (L) {
      var r = A.lanes[L.lane] || {}, tr = gb.insertRow(), a = el("a", "", L.name);
      a.href = "#" + L.lane;
      var c0 = el("td"); c0.append(a); tr.append(c0);
      tr.append(el("td", r.profile ? "" : "pg-flag-inline", r.profile ? "已交" : "未交"));
      A.gates.forEach(function (g) {
        var c = el("td", "pg-acc-c"), x = (r.cells || {})[g.id];
        if (!x) c.append(dot("n", "", g.id + " " + g.name + "：未登记工具"));
        else if (x.st === "na") { var s = el("span", "pg-dot n", "–"); s.title = g.id + " 不适用：" + x.why; c.append(s); }
        else { var d = dot(x.st, x.why, g.id + " " + g.name); d.title += "\n" + x.path; c.append(d); }
        tr.append(c);
      });
      tr.append(el("td", "num", r.profile ? r.thresholds + "（" + r.pending + "）" : "—"));
      var sc = r.self_check, sct = el("td");
      if (sc) {
        sct.append(document.createTextNode("连续通过 " + sc.prefix + " / " + sc.total + " 段"));
        var f = sc.first_failure || {};
        if (f.gate) sct.append(el("div", "pg-note", "首个不过：" + (f.segment || "") + " " + f.gate + " · " + String(f.value || "").slice(0, 60) + "（限 " + (f.limit || "") + "）"));
      } else sct.textContent = "—";
      tr.append(sct);
    });
    gw.append(gt);
    sec.append(gw);
    var dv = Object.keys(A.divergent || {});
    if (dv.length) sec.append(el("p", "pg-flag", "同一道门各线用的工具不同：" + dv.map(function (g) { return g + "（" + Object.keys(A.divergent[g]).length + " 种）"; }).join("、") + "。口径须由总部统一。"));
    view.append(sec);
  }

  // Per experiment
  B.lanes.forEach(function (L) {
    var d = el("details", "pg-lane");
    d.id = L.lane;
    var s = el("summary"), h = el("h2", "", L.name);
    if (L.formula) h.append(el("span", "f", L.formula));
    s.append(h);
    var q = L.questions || 0;
    s.append(el("span", "counts", q ? q + " 题（含整题" + (L.merged_rows ? "，另有 " + L.merged_rows + " 行已并入相邻题" : "") + "）· ① " + L.done.physics_formal + " · ② " + L.done.frozen + " · ③ " + L.done.blind_pair + " · ④ " + L.done.signed : "子任务清单待本线提交 · 目标 " + L.target));
    d.append(s);
    var body = el("div", "pg-body");
    var head = el("p", "pg-head", L.headline + " ");
    head.append(el("small", "", "（" + L.as_of + "）"));
    body.append(head);
    if (L.current) {
      var now = el("div", "pg-now");
      now.append(el("b", "", "现在做：第 " + L.current.seq + " 题"), el("span", "pg-code", L.current.q + " "), document.createTextNode(L.current.title));
      if (L.current.note) now.append(el("div", "pg-note", L.current.note));
      body.append(now);
    }
    if (q && !L.physics_filled) body.append(el("p", "pg-note", "本线台账里还没有已正式的物理段，所以「现在做」取自上面的最新情况；有了正式段后按台账自动定位。"));
    if (q && L.cap && q > L.cap) body.append(el("p", "pg-flag", "题数 " + q + " 超过总部 17:15Z R5b 上限 " + L.cap + "，需按裁定重切。"));
    if (L.flagged) body.append(el("p", "pg-flag", L.flagged + " 行顺序有问题：题目关卡超前于物理整链，或缺前置关卡（见下表红字）。"));
    if (L.unverified) body.append(el("p", "pg-note", L.unverified + " 个关卡已声明但证据未能核验（黄色 ?）。"));
    var src = el("p", "pg-note", (L.crosswalk ? "题目清单：" + L.crosswalk + "（" + L.crosswalk_sha + "…，总部 R5 对照表）· " : "") + "关卡证据：" + L.ledger);
    body.append(src);
    if (!q) {
      body.append(el("p", "pg-empty", "本线尚未提交题目清单（总部 R5 对照表）。按总部拆题裁定，目标 " + L.target + "。"));
    } else {
      L.groups.forEach(function (g) {
        var rows = L.rows.filter(function (r) { return r.sci === g.id; });
        var gh = el("h3", "pg-group", g.id);
        if (g.name) gh.append(el("small", "", g.name));
        body.append(gh);
        var w = el("div", "pg-table-wrap"), tt = el("table", "pg-table"), th = tt.createTHead().insertRow();
        ["序", "题号", "子任务", "执行码", "①", "②", "③", "④", "说明"].forEach(function (x, i) { var c = el("th", i === 3 ? "pg-hide-sm" : "", x); th.append(c); });
        var b2 = tt.createTBody();
        rows.forEach(function (r) {
          var tr = b2.insertRow();
          if (r.merged) tr.className = "pg-row-merged";
          if (L.current && r.q === L.current.q) tr.className = "pg-row-current";
          tr.append(el("td", "num", String(r.seq)), el("td", "pg-code", r.q), el("td", "", r.title));
          var ex = el("td", "pg-code pg-hide-sm", r.exec); tr.append(ex);
          GATES.forEach(function (gg) {
            var c = el("td");
            if (r.merged) c.textContent = "";
            else c.append(dot(r.st[gg[0]], r.why[gg[0]], gg[2]));
            tr.append(c);
          });
          var note = el("td");
          if (r.merged) note.append(el("span", "pg-note", "并入 " + r.merged + " "));
          r.flags.forEach(function (f) { note.append(el("span", "pg-flag", f)); });
          if (r.note) note.append(el("span", "pg-note", r.note));
          tr.append(note);
        });
        w.append(tt);
        body.append(w);
      });
    }
    d.append(body);
    view.append(d);
  });

  function openHash() {
    var id = decodeURIComponent(location.hash.slice(1)), t2 = id && document.getElementById(id);
    if (t2 && t2.tagName === "DETAILS") { t2.open = true; t2.scrollIntoView({ block: "start" }); }
  }
  window.addEventListener("hashchange", openHash);
  openHash();
})();
