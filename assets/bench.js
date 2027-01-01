/* OminiLab-Bench 任务分级 view for catalog.html (data: window.BENCH_TAX from data/bench_taxonomy.js, v2).
   Benchmark experiments are the leaves (own operation sequence, tier, readiness); task categories group them.
   Exposes window.benchView() -> HTML and window.bindBench(root) for filters, sorting and row details. */
(function () {
  "use strict";
  var B = window.BENCH_TAX;
  if (!B) return;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var TC = { T0: "var(--good)", T1: "var(--s1)", T2: "var(--warn)", T3: "var(--bad)", T4: "var(--muted)" };
  var OPN = {}; B.ops.forEach(function (o) { OPN[o.k] = o; });
  var TN = {}; B.tiers.forEach(function (t) { TN[t.k] = t; });
  var DORD = {}; B.tree.forEach(function (d, i) { DORD[d.code] = i; });
  var FAM = {}; B.fams.forEach(function (f) { FAM[f.code] = f; });
  var EXP = {}; B.exps.forEach(function (x) { EXP[x.code] = x; });
  var SD = window.BENCH_SUB || null, SUBX = {}; if (SD) SD.exps.forEach(function (e) { SUBX[e.code] = e; });
  var SCC = { R: "var(--good)", P: "var(--warn)", B: "var(--bad)" }, CLC = { m: "var(--vs1)", e: "var(--vs2)", i: "var(--vs3)", c: "var(--vs4)" };
  function sceneBadge(st) { return st ? '<span class="bx-tier s" style="--tc:' + SCC[st[0]] + '">' + esc(B.ui.scene_map[st[0]]) + "</span>" : ""; }
  function clsChip(c) { return '<span class="bx-cls" style="--cc:' + CLC[c] + '">' + esc(B.ui.sub_cls[c]) + "</span>"; }
  var DCOL = { F: "var(--vs1)", C: "var(--vs2)", M: "var(--vs3)", B: "var(--vs4)", X: "var(--muted)" };
  function pct(x) { return x >= 0.995 ? "≥99%" : (x * 100 >= 10 ? Math.round(x * 100) : (x * 100).toFixed(1)) + "%"; }
  var U = B.ui;
  function badge(t) { return '<span class="bx-tier" style="--tc:' + TC[t] + '">' + t + " " + esc(TN[t].zh) + "</span>"; }
  function short(s) { return String(s).replace(/（.*$/, ""); }
  function css() {
    if (document.getElementById("bx-css")) return;
    var s = document.createElement("style"); s.id = "bx-css";
    s.textContent = [
      ".wf{padding:8px 0 14px;overflow-wrap:anywhere}.wf h4{margin:8px 0;font-size:16px}.wf details{padding:5px 0}.wf summary{cursor:pointer;font-weight:600}.wf small{display:block;color:var(--muted);font-size:12px}.wf details>p,.wf ul{margin:5px 0}.wf-tasks{margin:8px 0}.wf-tasks>details{border-top:1px solid var(--border)}.wf details details{margin-left:12px}.wf .wf-chips{display:flex;flex-wrap:wrap;gap:5px;margin:7px 0}.wf button,.wf-overview select,.wf input{font:inherit;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:5px;padding:3px 7px;max-width:100%}.wf button{cursor:pointer}.wf-overview select{width:min(100%,37em)}.wf-calc label{display:block;margin:5px 0}.wf-calc input{width:7em}.wf output{font-weight:600}.wf summary:focus-visible{outline:2px solid var(--accent)}",
      ".bx{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}.bx>*{min-width:0}.bx h3{margin:0 0 6px;font-family:var(--display);font-size:16px}",
      ".bx-tier{display:inline-block;white-space:nowrap;font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px;color:var(--tc);border:1px solid var(--tc);background:color-mix(in srgb,var(--tc) 10%,transparent)}",
      ".bx-tier.s{font-size:11px;padding:0 6px}",
      ".bx-tree .bx-domain{background:var(--surface-2);font-weight:700}.bx-tree .bx-group{padding-left:22px}.bx-tree .bx-range{white-space:nowrap}",
      ".bx-taxonomy{list-style:none;padding:0;margin:12px 0;max-width:46rem}.bx-tax-line{display:flex;align-items:baseline;min-width:0;gap:0;line-height:1.6}.bx-tax-line>span:nth-child(2){overflow-wrap:anywhere}.bx-tax-prefix{white-space:pre;flex:none;font-family:monospace;color:var(--muted)}.bx-tax-value{margin-left:auto;padding-left:.65em;white-space:nowrap;font-variant-numeric:tabular-nums}.bx-tax-level-0{font-weight:650}.bx-tree h2{margin:0}",
      ".bx-docs{display:flex;flex-wrap:wrap;gap:8px 18px;margin:8px 0 0}.bx-docs a{color:var(--accent)}",
      ".bx-review summary{cursor:pointer;padding:7px 0;font-weight:600}.bx-review p{margin:5px 0 10px}.bx-review td:first-child{white-space:nowrap}.bx-reviews details+details{border-top:1px solid var(--border)}",
      ".bx-sec{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:14px 16px}",
      ".bx-tbl{width:100%;border-collapse:collapse;font-size:13.5px}.bx-tbl th,.bx-tbl td{text-align:left;padding:6px 8px;border-top:1px solid var(--border);vertical-align:top}",
      ".bx-tbl th{font-size:12px;color:var(--muted);font-weight:600;border-top:0;cursor:default;white-space:nowrap}.bx-tbl th[data-sort]{cursor:pointer}",
      ".bx-tbl th.n{text-align:right}.bx-tbl td.n{font-family:var(--mono);text-align:right;white-space:nowrap}.bx-tbl tr.r{cursor:pointer}.bx-tbl tr.r:hover td{background:var(--surface-2)}",
      ".bx-code{font-family:var(--mono);font-weight:700;white-space:nowrap}.bx-en{display:block;color:var(--muted);font-size:12px}",
      ".bx-ops{display:flex;flex-wrap:wrap;gap:3px}.bx-op{font-family:var(--mono);font-size:11.5px;padding:0 5px;border-radius:5px;background:var(--surface-2);white-space:nowrap}",
      ".bx-filters{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px}.bx-filters .lab{color:var(--muted);font-size:12px;margin-right:2px}",
      ".bx-f{font:inherit;font-size:12.5px;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:2px 10px;cursor:pointer}",
      ".bx-f[aria-pressed=true]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);font-weight:600}",
      ".bx-det td{background:var(--surface-2);font-size:13px;line-height:1.55}.bx-det ul{margin:4px 0 0;padding-left:18px}",
      ".bx-bar{display:flex;height:6px;border-radius:3px;overflow:hidden;gap:1px;min-width:90px}.bx-bar i{display:block}",
      ".bx-scroll{overflow-x:auto}.bx-method li{margin:3px 0;line-height:1.55}",
      ".bx-stats{grid-template-columns:repeat(5,minmax(0,1fr))}",
      ".bx-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.bx-fact{display:grid;gap:2px;padding:10px 12px;background:var(--surface-2);border-radius:9px}",
      ".bx-fact b{font-family:var(--display);font-size:20px;line-height:1.2}.bx-fact span{font-weight:600;font-size:13px}.bx-fact small{color:var(--muted);font-size:12px;line-height:1.45}",
      ".bx-rc{display:flex;flex-wrap:wrap;gap:4px 8px;font-size:12px}.bx-rc span{white-space:nowrap}",
      ".bx-cls{display:inline-block;white-space:nowrap;font-size:11px;font-weight:600;padding:0 6px;border-radius:5px;color:var(--text);background:color-mix(in srgb,var(--cc) 22%,transparent)}",
      ".bx-subt{width:100%;border-collapse:collapse;margin-top:6px;font-size:12.5px}.bx-subt td,.bx-subt th{padding:3px 6px;border-top:1px solid var(--border);vertical-align:top;text-align:left}.bx-subt th{color:var(--muted);font-weight:600;font-size:11.5px}",
      ".bx-subt td.n{font-family:var(--mono);text-align:right;white-space:nowrap}.bx-why{display:block;color:var(--muted);font-size:11.5px}",
      ".bx-top{margin:6px 0 0;padding-left:18px;font-size:13px;line-height:1.55}.bx-top b{font-family:var(--mono)}",
      "@media (max-width:900px){.bx-facts{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:520px){.bx-facts{grid-template-columns:minmax(0,1fr)}}",
      "@media (max-width:640px){.bx-hide-s{display:none}.bx-tbl{font-size:12.5px}.bx-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}"
    ].join("\n");
    document.head.appendChild(s);
  }
  function taxonomyRows(selection) {
    var rows = [];
    var branch = function (last) { return last ? "└─ " : "├─ "; };
    var stem = function (last) { return last ? "   " : "│  "; };
    var domains = B.tree.map(function (d) {
      var groups = d.groups.map(function (g) {
        var members = selection ? B.exps.filter(function (x) {
          return Object.hasOwn(selection, x.code) && g.codes.includes(x.cat);
        }) : [];
        return {group:g, members:members, count:selection ? members.length : g.nx};
      }).filter(function (g) { return g.count > 0; });
      return {domain:d, groups:groups};
    }).filter(function (d) { return d.groups.length > 0; });
    function row(prefix, label, value, level) {
      rows.push('<li class="bx-tax-line bx-tax-level-' + level + '"><span class="bx-tax-prefix" aria-hidden="true">' +
        prefix + '</span><span>' + esc(label) + '</span><span class="bx-tax-value">' + esc(value) + '</span></li>');
    }
    domains.forEach(function (entry,i) {
      var last = i === domains.length - 1;
      row(branch(last), entry.domain.code + " " + entry.domain.zh,
        entry.groups.reduce(function (n,g) { return n + g.count; },0), 0);
      entry.groups.forEach(function (group,j) {
        var end = j === entry.groups.length - 1;
        var range = selection ? group.group.codes.filter(function (code) {
          return group.members.some(function (e) { return e.cat === code; });
        }).join("、") : group.group.range;
        row(stem(last) + branch(end), group.group.zh, range, 1);
        group.members.forEach(function (e,k) {
          row(stem(last) + stem(end) + branch(k === group.members.length - 1), selection[e.code], e.code, 2);
        });
      });
    });
    return '<ul class="bx-taxonomy">' + rows.join("") + '</ul>';
  }
  function minimumRoster() {
    return '<section class="bx-sec" aria-labelledby="bx-minimum-title"><h3 id="bx-minimum-title">OminiLab 现有场景 taxonomy（2 项任务）</h3>' +
      taxonomyRows({"C04.1":"已分取试份的酸碱电位滴定","M04.3":"96 孔配板、封板与读板机装载"}) +
      '<p><b>C04.1 · 酸碱电位滴定。</b>分析化学室已有 OMNIS、pH 计、搅拌器和烧杯。以已分取试份开始，本次仪器模型记录 51 点，终点 10.00 mL。<a href="#scenes/rebuilt_analytical_chem">查看分析化学室</a></p>' +
      '<p><b>M04.3 · 96 孔配板、封板和送读板。</b>CdS 专用工作站的归档仿真覆盖至板装入 Cytation 5。96/96 个孔位符合参考板图，装载位置误差 0.3 mm。原任务的实测光谱与材料排序待验。<a href="#scenes/auto_sbl_cds">查看 CdS 工作站</a></p>' +
      '<p>这两段可沿用现有资产与场景。原任务卡的完整实物实验仍有待验证。</p>' +
      '<p class="bx-docs"><a href="data/bench_documents/minimum.pdf" download="现有场景最小实验清单.pdf">最小清单 PDF</a>' +
      '<a href="data/bench_documents/minimum.docx" download="现有场景最小实验清单.docx">最小清单 Word</a>' +
      '<a href="data/bench_documents/minimum_evidence.zip" download="最小清单核验记录.zip">场景依据与仪器模型回执</a><span role="status" class="muted small"></span></p></section>';
  }
  function admission() {
    return '<section class="bx-sec" aria-labelledby="bx-run-heading"><h3 id="bx-run-heading">OminiLab 复跑任务 taxonomy（4 项）</h3>' +
      taxonomyRows({"F03.1":"单组分粉末自动定量分配","F03.2":"三组分前驱体粉末的自动配料","M01.1":"固相合成配方 118 的模型流程","B01.1":"Bradford 蛋白定量读数复算"}) +
      '<p>总册的复跑包收入 4 项现有候选。F03.1、F03.2 可在现有 Quantos 仪器模型上重做给料，M01.1 可运行配方 118 的模型批次，B01.1 可用已发表读数复算浓度。当前取得实物整链验收的实验为 0 项。</p>' +
      '<p>论文参照 P 单列。它从 99 点模型曲线取得滴定终点，再由原调度器报告酸度。碘钟 C28.1 可复查归档，新版 FC36e 停在首笔倒水。</p>' +
      '<p class="bx-docs"><a href="data/bench_documents/run_guide.pdf" download="实验执行清单与复跑记录.pdf">执行清单 PDF</a>' +
      '<a href="data/bench_documents/run_guide.docx" download="实验执行清单与复跑记录.docx">执行清单 Word</a>' +
      '<a href="data/bench_documents/replay_kit.zip" download="实验准入与复跑包.zip">复跑程序、输入与原始回执</a>' +
      '<a href="data/bench_documents/admission.csv" download="203项实验准入表.csv">203 项准入表</a>' +
      '<a href="orchestration.html#PMC9222609_titration/hierarchy">果汁滴定五层参照</a><span role="status" class="muted small"></span></p></section>';
  }
  function tree() {
    var groups = B.tree.reduce(function (n, d) { return n + d.groups.length; }, 0);
    var domains = B.tree.map(function (d) {
      var codes = d.groups.flatMap(function (g) { return g.codes; });
      var rows = d.groups.map(function (g) {
        return '<tr><td class="bx-group">' + esc(g.zh) + '</td><td class="bx-range">' + esc(g.range) +
          '</td><td class="n">' + g.codes.length + '</td><td class="n">' + g.nx + '</td></tr>';
      }).join("");
      return '<tbody><tr class="bx-domain"><th scope="rowgroup">' + esc(d.code + "　" + d.zh) +
        '</th><td class="bx-range">' + esc(codes[0] + "–" + codes[codes.length - 1]) +
        '</td><td class="n">' + d.n + '</td><td class="n">' + d.nx + '</td></tr>' + rows + '</tbody>';
    }).join("");
    return '<section class="bx-sec bx-tree" aria-labelledby="bx-tax-heading"><h2 id="bx-tax-heading">OminiLab taxonomy（' + B.nx + ' 项候选实验，逐步扩充）</h2>' +
      taxonomyRows(null) + '<details><summary>各分组实验数</summary><p>' + B.tree.length + ' 个领域，' + groups + ' 个分组，' + B.n + ' 个方法类别。</p><div class="bx-scroll"><table class="bx-tbl">' +
      '<thead><tr><th>领域与分组</th><th>类别编号</th><th class="n">类别数</th><th class="n">实验数</th></tr></thead>' +
      domains + '</table></div></details><p>本版复核 203 项候选实验，另附果汁滴定论文范例。当前实物整链准入为 0 项。各实验的科学评级、可复用配方与缺项见下方五层链路。</p><p class="bx-docs"><a href="data/bench_documents/catalog.pdf" download="实验任务目录与任务卡.pdf">下载 PDF</a>' +
      '<a href="data/bench_documents/catalog.docx" download="实验任务目录与任务卡.docx">下载 Word</a>' +
      '<a href="data/bench_documents/priority_libraries.xlsx" download="资产优先实验编排与四层任务库.xlsx">评级与四层任务库（Excel）</a>' +
      '<a href="data/bench_documents/priority_evidence.zip" download="完整编排与仪器回执.zip">五层链路 JSON 与回执</a>' +
      '<a href="data/bench_documents/experiment_index.csv" download="实验编号与名称对照.csv">实验编号对照表（CSV）</a>' +
      '<a href="data/bench_documents/scientific_tasks.csv" download="科学子任务与验收记录.csv">科学子任务与验收记录（CSV）</a><span role="status" class="muted small"></span></p></section>';
  }
  async function downloadDocument(event) {
    var link = event.target.closest("a[download]");
    if (!link) return;
    event.preventDefault();
    var status = event.currentTarget.querySelector('[role="status"]');
    status.textContent = "";
    try {
      // A download navigation can skip the site's decrypting service worker. Fetch the file in the signed-in page.
      var response = await fetch(link.href);
      if (!response.ok) throw new Error("HTTP " + response.status);
      var url = URL.createObjectURL(await response.blob());
      var save = document.createElement("a");
      save.href = url;
      save.download = link.download;
      save.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (err) {
      status.textContent = "文件下载失败，请刷新页面后重试。";
    }
  }
  function reviewBody(review) {
    var html = review.location ? '<p class="muted">' + esc(review.location) + '</p>' : '';
    html += '<p>' + esc(review.intro) + '</p>';
    if (review.steps) {
      var rows = review.steps.map(function (step) {
        return '<tr><td class="bx-code">' + esc(step[0]) + '</td><td>' + esc(step[1]) + '</td><td>' + esc(step[2]) + '</td></tr>';
      }).join('');
      html += '<div class="bx-scroll"><table class="bx-tbl"><thead><tr><th>片段编号</th><th>操作</th><th>核对记录</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }
    if (review.result) html += '<p><b>结果判定</b>　' + esc(review.result) + '</p>';
    if (review.pending) html += '<p><b>待核验</b>　' + esc(review.pending) + '</p>';
    return html;
  }
  function reviewSection() {
    var labels = { card: "称量任务卡", revision: "测量任务修订稿", note: "待修订的模板" };
    var sections = Object.keys(labels).map(function (kind) {
      var items = B.exps.filter(function (x) { return x.review && x.review.kind === kind; }).map(function (x) {
        return '<details class="bx-review" data-review="' + esc(x.code) + '"><summary>' + esc(x.code + "　" + x.zh) +
          '</summary>' + reviewBody(x.review) + '</details>';
      }).join('');
      return items ? '<h4>' + labels[kind] + '</h4>' + items : '';
    }).join('');
    return sections ? '<section class="bx-sec bx-reviews"><h3>任务卡与模板修订</h3>' + sections + '</section>' : '';
  }
  function tierTable() {
    var rows = B.tiers.map(function (t) {
      var ex = B.exps.filter(function (x) { return x.tier === t.k; }).sort(function (a, b) { return b.ready - a.ready || FAM[b.cat].sig - FAM[a.cat].sig || (a.code < b.code ? -1 : 1); }).slice(0, 4)
        .map(function (x) { return '<span class="bx-code">' + x.code + "</span> " + esc(short(x.zh)); }).join("；");
      var bar = ["F", "C", "M", "B", "X"].map(function (d) { return t.by[d] ? '<i title="' + d + " " + t.by[d] + '" style="flex:' + t.by[d] + ";background:" + DCOL[d] + '"></i>' : ""; }).join("");
      return "<tr><td>" + badge(t.k) + '</td><td class="n">' + esc(t.band) + "</td><td>" + esc(t.desc) + (t.steps ? '<span class="bx-en">' + esc(U.steps_label) + " " + esc(t.steps) + "</span>" : "") + '</td><td class="n">' + t.n + '</td><td class="bx-hide-s"><div class="bx-bar">' + bar + '</div><span class="muted small">F ' + t.by.F + " · C " + t.by.C + " · M " + t.by.M + " · B " + t.by.B + " · X " + t.by.X + "</span></td><td>" + ex + "</td></tr>";
    }).join("");
    var c = U.tiers_cols; return '<section class="bx-sec"><h3>' + esc(U.tiers_title) + '</h3><p class="muted small">' + esc(B.targets) + '</p><div class="bx-scroll"><table class="bx-tbl"><thead><tr><th>' + c[0] + "</th><th>" + c[1] + "</th><th>" + c[2] + '</th><th class="n">' + c[3] + '</th><th class="bx-hide-s">' + c[4] + "</th><th>" + c[5] + '</th></tr></thead><tbody>' + rows + "</tbody></table></div></section>";
  }
  function opChips(ops) {
    var ks = Object.keys(ops); if (!ks.length) return '<span class="muted small">' + esc(U.campaign) + "</span>";
    return '<div class="bx-ops">' + ks.sort(function (a, b) { return ops[b] - ops[a]; }).map(function (k) { return '<span class="bx-op" title="' + esc(OPN[k].zh) + "，p=" + OPN[k].p + '">' + k + "×" + ops[k] + "</span>"; }).join("") + "</div>";
  }
  function opText(ops) { return Object.keys(ops).map(function (k) { var o = OPN[k]; return esc(o.zh) + " ×" + ops[k] + "（p=" + o.p + "）"; }).join("；"); }
  function isGo(x) { return x.scene !== "BLOCKED" && !x.campaign; }
  function operText(x) { return (U.s_map[x.s] || x.s) + (x.caps.length ? "；" + x.caps.join("、") : ""); }
  function fb(st, name, val, label) { return '<button type="button" class="bx-f" data-f="' + name + '" data-v="' + val + '" aria-pressed="' + (st[name] === val) + '">' + esc(label) + "</button>"; }
  function thS(st, k, label, cls) { return '<th data-sort="' + k + '"' + (cls ? ' class="' + cls + '"' : "") + ">" + esc(label) + (st.sort === k ? (st.dir > 0 ? " ▲" : " ▼") : "") + "</th>"; }
  function byCode(a, b) { return DORD[a.dom] - DORD[b.dom] || (a.cat < b.cat ? -1 : a.cat > b.cat ? 1 : 0) || (parseInt(a.code.split(".")[1], 10) - parseInt(b.code.split(".")[1], 10)); }

  // ---- benchmark experiments ----
  var xs = { dom: "all", tier: "all", oper: "all", scene: "all", sort: "code", dir: 1 };
  function expRows() {
    var list = B.exps.filter(function (x) {
      return (xs.dom === "all" || x.dom === xs.dom) && (xs.tier === "all" || x.tier === xs.tier) &&
        (xs.oper === "all" || (xs.oper === "go" ? isGo(x) : xs.oper === "exp" ? x.ready === 3 : !isGo(x) && !x.campaign)) &&
        (xs.scene === "all" || (SUBX[x.code] && SUBX[x.code].status[0] === xs.scene));
    });
    var k = xs.sort;
    list.sort(function (a, b) {
      var v = k === "S" ? a.S - b.S : k === "n" ? a.n - b.n : k === "tier" ? (a.tier < b.tier ? -1 : a.tier > b.tier ? 1 : b.S - a.S) : byCode(a, b);
      return v * xs.dir;
    });
    return list.map(function (x) {
      var s3 = x.S3 != null ? '<span class="bx-en">×3 ' + pct(x.S3) + "</span>" : "";
      return '<tr class="r" data-x="' + x.code + '"><td class="bx-code">' + x.code + "</td><td>" + esc(x.zh) + '<span class="bx-en">' + esc(x.en) + '</span></td><td class="small bx-hide-s">' + esc(short(FAM[x.cat].zh)) +
        '</td><td class="small bx-hide-s">' + esc(U.lv_map[x.lv] || "—") + '</td><td class="n">' + (x.campaign ? "—" : x.n) + '</td><td class="n">' + (x.campaign ? "≈0%" : pct(x.S)) + s3 + "</td><td>" + badge(x.tier) + "</td><td>" + sceneBadge(x.scene) +
        '</td><td class="bx-hide-s">' + opChips(x.ops) + '</td><td class="small">' + esc(operText(x)) + (x.labs.length ? '<span class="bx-en">' + esc(x.labs.join(" ")) + "</span>" : "") + "</td></tr>";
    }).join("") || '<tr><td colspan="10" class="muted">' + esc(U.none_match) + "</td></tr>";
  }
  function subTable(x) {
    var e = SUBX[x.code]; if (!e) return "";
    var rows = e.subtasks.map(function (t) {
      var what = t.c === "i" ? esc((t.inst || "").replace("程序", "")) + (t.calls > 1 ? " ×" + t.calls : "") : t.c === "c" ? '<span class="bx-code">' + esc(t.f || "") + "</span>" : t.c === "m" && !Object.keys(t.ops).length ? "" : opChips(t.ops);
      return '<tr><td class="bx-code">' + esc(t.k.split("-").pop()) + "</td><td>" + clsChip(t.c) + '</td><td class="bx-hide-s">' + esc(SD.stages[t.st] || t.st) + "</td><td>" + esc(t.zh) +
        (t.ref ? '<span class="bx-why">' + esc(U.sub_ref) + " " + esc(t.ref) + "</span>" : "") + '</td><td class="bx-hide-s">' + what + '</td><td class="n">' + pct(t.p) + "</td><td>" + sceneBadge(t.s) +
        (t.why.length ? '<span class="bx-why">' + esc(t.why.join("；")) + "</span>" : "") + "</td></tr>";
    }).join("");
    return "<br><b>" + esc(U.d_subs) + "</b>（" + e.subtasks.length + "；" + esc(U.d_lab) + " " + esc(e.lab || "—") + (x.tier_chain && x.tier_chain !== x.tier ? "；" + esc(U.d_tier_chain) + " " + x.tier_chain : "") + "）" +
      '<div class="bx-scroll"><table class="bx-subt"><tbody>' + rows + "</tbody></table></div>";
  }
  function expDetail(x) {
    var f = FAM[x.cat];
    var subs = subTable(x);
    if (x.review) {
      subs = '<div class="bx-review"><h4>任务复核</h4>' + reviewBody(x.review) +
        (subs ? '<details><summary>原版操作片段与房间初筛</summary>' + subs + '</details>' : '') + '</div>';
    }
    if (!x.review && subs) subs = '<details><summary>原版操作片段与房间初筛</summary>' + subs + '</details>';
    return '<tr class="bx-det"><td></td><td colspan="9">' + window.benchWorkflows.render(x.code) + '<b>' + esc(U.d_cat) + "</b>：" + f.code + " " + esc(f.zh) + "（" + "★".repeat(f.sig) + "）" +
      (x.note ? "<br><b>" + esc(U.d_note) + "</b>：" + esc(x.note) : "") +
      "<br><b>" + esc(U.d_chain) + "</b>：" + (opText(x.ops) || esc(U.campaign)) +
      (x.campaign ? "" : "<br><b>" + esc(U.d_pred) + "</b>：" + pct(x.S) + (x.S3 != null ? "（" + esc(U.d_rep3) + " " + pct(x.S3) + "）" : "")) +
      "<br><b>" + esc(U.d_agent) + "</b>：" + esc(x.agent.join("、") || "—") + (x.caps.length ? "<br><b>" + esc(U.d_caps) + "</b>：" + esc(x.caps.join("、")) : "") +
      "<br><b>" + esc(U.d_state) + "</b>：" + esc(U.s_map[x.s] || x.s) + (x.labs.length ? "；" + esc(U.d_labs) + " " + esc(x.labs.join(" ")) : "") +
      "<br><b>" + esc(U.d_lib) + "</b>：" + (x.lib ? '<span class="bx-code">' + esc(x.id) + "</span>" : esc(U.d_new)) + subs + "</td></tr>";
  }
  function expTable() {
    var f = '<div class="bx-filters"><span class="lab">' + esc(U.f_dom) + "</span>" + fb(xs, "dom", "all", U.f_all) + B.tree.map(function (d) { return fb(xs, "dom", d.code, d.code + " " + d.zh + " " + d.nx); }).join("") + "</div>" +
      '<div class="bx-filters"><span class="lab">' + esc(U.f_tier) + "</span>" + fb(xs, "tier", "all", U.f_all) + B.tiers.map(function (t) { return fb(xs, "tier", t.k, t.k + " " + t.zh + " " + t.n); }).join("") + "</div>" +
      '<div class="bx-filters"><span class="lab">' + esc(U.f_oper) + "</span>" + fb(xs, "oper", "all", U.f_all) + fb(xs, "oper", "exp", U.f_exp) + fb(xs, "oper", "go", "房间初筛可进入编排") + fb(xs, "oper", "gap", U.f_gap) + "</div>" +
      (SD ? '<div class="bx-filters"><span class="lab">' + esc(U.f_scene) + "</span>" + fb(xs, "scene", "all", U.f_all) + ["R", "P", "B"].map(function (k) { return fb(xs, "scene", k, U.scene_map[k] + " " + SD.exps.filter(function (e) { return e.status[0] === k; }).length); }).join("") + "</div>" : "");
    var c = U.exps_cols; return '<section class="bx-sec" id="bx-exps"><h3>' + esc(U.exps_title) + "（" + B.nx + "）</h3>" +
      '<p class="muted small">' + esc(U.exps_note) + "</p>" + f +
      '<div class="bx-scroll"><table class="bx-tbl"><thead><tr>' + thS(xs, "code", c[0]) + "<th>" + esc(c[1]) + '</th><th class="bx-hide-s">' + esc(c[2]) + '</th><th class="bx-hide-s">' + esc(c[3]) + "</th>" +
      thS(xs, "n", c[4], "n") + thS(xs, "S", c[5], "n") + thS(xs, "tier", c[6]) + "<th>" + esc(U.col_scene) + '</th><th class="bx-hide-s">' + esc(c[7]) + "</th><th>" + esc(c[8]) + '</th></tr></thead><tbody>' + expRows() + "</tbody></table></div></section>";
  }

  // ---- task categories ----
  var fs = { dom: "all", sort: "code", dir: 1 };
  function rcText(f) {
    var r = f.rc, out = [];
    if (r.exp) out.push(U.f_exp + " " + r.exp); if (r.go) out.push(U.f_go + " " + r.go); if (r.gap) out.push(U.f_gap + " " + r.gap); if (r.camp) out.push("T4 " + r.camp);
    return '<div class="bx-rc">' + out.map(function (s) { return "<span>" + esc(s) + "</span>"; }).join("") + "</div>";
  }
  function trText(f) { return Object.keys(f.tr).sort().map(function (t) { return '<span style="color:' + TC[t] + '">' + t + "×" + f.tr[t] + "</span>"; }).join(" "); }
  function famRows() {
    var list = B.fams.filter(function (f) { return fs.dom === "all" || f.dom === fs.dom; });
    var k = fs.sort;
    list.sort(function (a, b) {
      var v = k === "sig" ? a.sig - b.sig : k === "nx" ? a.nx - b.nx : (DORD[a.dom] - DORD[b.dom] || (a.code < b.code ? -1 : 1));
      return v * fs.dir;
    });
    return list.map(function (f) {
      return '<tr class="r" data-c="' + f.code + '"><td class="bx-code">' + f.code + "</td><td>" + esc(f.zh) + '<span class="bx-en">' + esc(f.en) + '</span></td><td class="n">' + "★".repeat(f.sig) +
        '</td><td class="n">' + f.nx + '</td><td class="small" style="font-family:var(--mono)">' + trText(f) + '</td><td class="bx-hide-s">' + opChips(f.ops) +
        '</td><td class="bx-hide-s small">' + esc(f.agent.join("、") || "—") + "</td><td>" + rcText(f) + "</td></tr>";
    }).join("");
  }
  function famDetail(f) {
    var items = f.xs.map(function (c) {
      var x = EXP[c];
      return '<li><span class="bx-code">' + x.code + "</span> " + esc(x.zh) + " " + '<span class="bx-tier s" style="--tc:' + TC[x.tier] + '">' + x.tier + "</span>" +
        ' <span class="muted">（' + (x.campaign ? "≈0%" : pct(x.S)) + "，" + esc(operText(x)) + (x.labs.length ? "，" + esc(x.labs.join(" ")) : "") + "）</span></li>";
    }).join("");
    return '<tr class="bx-det"><td></td><td colspan="7"><b>' + esc(U.d_sig) + " " + "★".repeat(f.sig) + "</b>：" + esc(B.sig[String(f.sig)] || "") +
      (f.note ? "<br><b>" + esc(U.d_note) + "</b>：" + esc(f.note) : "") + "<br><b>" + esc(U.d_typ) + "</b>：" + (opText(f.ops) || esc(U.campaign)) +
      (f.campaign ? "" : "（" + esc(U.d_pred) + " " + pct(f.S) + "）") +
      "<br><b>" + esc(U.d_exps) + "</b>：<ul>" + items + "</ul></td></tr>";
  }
  function famTable() {
    var f = '<div class="bx-filters"><span class="lab">' + esc(U.f_dom) + "</span>" + fb(fs, "dom", "all", U.f_all) + B.tree.map(function (d) { return fb(fs, "dom", d.code, d.code + " " + d.zh + " " + d.n); }).join("") + "</div>";
    var c = U.fams_cols; return '<section class="bx-sec" id="bx-fams"><h3>' + esc(U.fams_title) + "（" + B.n + "）</h3>" +
      '<p class="muted small">' + esc(U.fams_note) + "</p>" + f +
      '<div class="bx-scroll"><table class="bx-tbl"><thead><tr>' + thS(fs, "code", c[0]) + "<th>" + esc(c[1]) + "</th>" + thS(fs, "sig", c[2], "n") + thS(fs, "nx", c[3], "n") + "<th>" + esc(c[4]) +
      '</th><th class="bx-hide-s">' + esc(c[5]) + '</th><th class="bx-hide-s">' + esc(c[6]) + "</th><th>" + esc(c[7]) + '</th></tr></thead><tbody>' + famRows() + "</tbody></table></div></section>";
  }

  function opsTable() {
    var cats = []; B.ops.forEach(function (o) { if (cats.indexOf(o.cat) < 0) cats.push(o.cat); });
    var rows = B.ops.map(function (o) {
      return '<tr><td class="bx-code">' + o.k + "</td><td>" + esc(o.zh) + '<span class="bx-en">' + esc(o.en) + "</span></td><td class=\"small\">" + esc(o.cat) + '</td><td class="n">' + o.p.toFixed(2) + '</td><td class="n">' + o.n +
        '</td><td class="n bx-hide-s">' + ["F", "C", "M", "B", "X"].map(function (d) { return o.by[d] || "·"; }).join(" / ") + '</td><td class="small bx-hide-s">' + esc(o.eg) + "</td></tr>";
    }).join("");
    var c = U.ops_cols; return '<section class="bx-sec"><h3>' + esc(U.ops_title) + "（" + B.ops.length + " / " + cats.length + "）</h3>" +
      '<p class="muted small">' + esc(U.ops_note) + "</p>" +
      '<div class="bx-scroll"><table class="bx-tbl"><thead><tr><th>' + c[0] + "</th><th>" + c[1] + "</th><th>" + c[2] + '</th><th class="n">' + c[3] + '</th><th class="n">' + c[4] + '</th><th class="bx-hide-s n">' + c[5] + '</th><th class="bx-hide-s">' + c[6] + '</th></tr></thead><tbody>' + rows + "</tbody></table></div></section>";
  }
  function method() {
    var c = U.anchors_cols; return '<section class="bx-sec"><h3>' + esc(U.method_title) + '</h3><ol class="bx-method">' + B.method.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ol>" +
      '<h3 style="margin-top:10px">' + esc(U.anchors_title) + '</h3><div class="bx-scroll"><table class="bx-tbl"><thead><tr><th>' + c[0] + "</th><th>" + c[1] + "</th><th>" + c[2] + '</th></tr></thead><tbody>' +
      B.anchors.map(function (a) { return "<tr><td><b>" + esc(a.zh) + "</b></td><td>" + esc(a.fact) + "</td><td>" + esc(a.use) + "</td></tr>"; }).join("") + "</tbody></table></div></section>";
  }
  function statusSec() {
    var S = B.status, c = U.matrix_cols;
    var facts = S.facts.map(function (f) { return '<div class="bx-fact"><b>' + esc(f.value) + "</b><span>" + esc(f.label) + "</span><small>" + esc(f.note) + "</small></div>"; }).join("");
    var rows = S.matrix.map(function (m) { return "<tr><td>" + badge(m.k) + '</td><td class="n">' + m.n + '</td><td class="n">' + m.exp + '</td><td class="n">' + m.go + '</td><td class="n">' + m.gap + '</td><td class="n">' + m.camp + "</td></tr>"; }).join("");
    var stages = S.stages.map(function (st) { var ts = st.tiers.split("–"); return "<li><b>" + esc(st.label) + "</b> " + ts.map(badge).join(" – ") + "：" + esc(st.text) + "</li>"; }).join("");
    return '<section class="bx-sec"><h3>' + esc(U.status_title) + '</h3><p class="muted small">' + esc(U.status_note) + '</p><div class="bx-facts">' + facts + "</div>" +
      '<h3 style="margin-top:12px">' + esc(U.matrix_title) + '</h3><div class="bx-scroll"><table class="bx-tbl"><thead><tr>' + c.map(function (x, i) { return "<th" + (i ? " class=\"n\"" : "") + ">" + esc(x) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<p class="muted small">' + esc(S.missing) + "</p>" +
      '<h3 style="margin-top:12px">' + esc(U.stages_title) + "</h3>" + (S.scale ? "<p>" + esc(S.scale) + "</p>" : "") + '<ol class="bx-method">' + stages + "</ol></section>";
  }
  function subSec() {
    if (!SD) return "";
    var T = SD.totals, st = SD.status, c = U.sub_stats;
    var vals = [T.mobile + T.embodied + T.instrument + T.compute, SD.units, st.READY, st.PARTIAL, st.BLOCKED, B.sub.moved];
    var facts = vals.map(function (v, i) { return '<div class="bx-fact"><b>' + v + "</b><span>" + esc(c[i]) + "</span></div>"; }).join("");
    var cls = ["m", "e", "i", "c"].map(function (k) { var n = T[{ m: "mobile", e: "embodied", i: "instrument", c: "compute" }[k]]; return clsChip(k) + " <b>" + n + "</b>"; }).join("　");
    var top = SD.top_reasons.slice(0, 8).map(function (r) { return "<li>" + esc(r[0]) + " <b>" + r[1] + "</b></li>"; }).join("");
    return '<section class="bx-sec"><h3>' + esc(U.sub_title) + '</h3><p class="muted small">' + esc(U.sub_note) + '</p><div class="bx-facts">' + facts + "</div>" +
      '<p style="margin:10px 0 0">' + cls + "</p>" + '<h3 style="margin-top:12px">' + esc(U.sub_gap) + '</h3><p class="bx-rc">' +
      SD.gap_items.map(function (g) { return "<span>" + esc(g[0]) + " <b>" + g[1] + "</b></span>"; }).join("") + '</p><p class="muted small">' + SD.labware_only + " " + esc(U.sub_only) + "</p>" +
      '<h3 style="margin-top:12px">' + esc(U.sub_top) + '</h3><ol class="bx-top">' + top + "</ol></section>";
  }
  window.benchView = function () {
    css();
    var stats = B.tiers.map(function (t) { return '<div class="lx-stat"><span class="lx-dot" style="background:' + TC[t.k] + '"></span><b>' + t.n + "</b><span>" + t.k + " " + esc(t.zh) + "</span><small>" + esc(U.stat_band) + " " + esc(t.band) + "</small></div>"; }).join("");
    return '<div class="lx bx" lang="zh">' + tree() + window.benchPriority.view() + '<section class="lx-head"><div class="lx-title"><h2>' + esc(B.title) + '</h2><span class="muted small">' + esc(B.updated) + '</span></div><p class="lx-answer">' + esc(B.summary) +
      '</p><div class="lx-stats bx-stats">' + stats + "</div></section>" + '<details class="bx-sec"><summary>前版核验记录与单项复跑材料</summary>' + minimumRoster() + admission() + '</details>'  + window.benchWorkflows.overview() + reviewSection() + statusSec() + subSec() + tierTable() + expTable() + famTable() + opsTable() + method() + "</div>";
  };
  function wire(root, id, st, build, rowAttr, lookup, detail) {
    var box = root.querySelector("#" + id); if (!box) return;
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-f]");
      if (b) { st[b.getAttribute("data-f")] = b.getAttribute("data-v"); rerender(); return; }
      var h = e.target.closest("th[data-sort]");
      if (h) { var k = h.getAttribute("data-sort"); st.dir = st.sort === k ? -st.dir : 1; st.sort = k; rerender(); return; }
      var r = e.target.closest("tr.r");
      if (r) {
        var nx = r.nextElementSibling;
        if (nx && nx.classList.contains("bx-det")) { nx.remove(); return; }
        r.insertAdjacentHTML("afterend", detail(lookup[r.getAttribute(rowAttr)]));
      }
    });
    function rerender() { var tmp = document.createElement("div"); tmp.innerHTML = build(); box.replaceWith(tmp.firstChild); wire(root, id, st, build, rowAttr, lookup, detail); }
  }
  window.bindBench = function (root) {
    root = root || document;
    window.benchPriority.bind(root);
    root.querySelectorAll(".bx-docs").forEach(function (docs) { docs.addEventListener("click", downloadDocument); });
    wire(root, "bx-exps", xs, expTable, "data-x", EXP, expDetail);
    wire(root, "bx-fams", fs, famTable, "data-c", FAM, famDetail);
  };
})();
