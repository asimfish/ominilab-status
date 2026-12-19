/* Object-labelling acceptance board (F1's ACCEPTANCE_PLAN, by experiment priority). Rendered by catalog.js into #view
   when the "acceptance" sub-tab is open. Rows link to the catalog's asset drawer through data-go="assets:<id>". */
(function () {
  var D = window.F1_ACCEPT;
  var engineering = window.F1_OPERABILITY;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var PRIO = { 1: "M1 称量", 2: "滴定稀释", 3: "已批准的 4 间基础实验室", 4: "其余 8 间基础实验室", 5: "论文自动搭建（色谱与进样）", 6: "其他资产" };
  var OWN = { DIRECTION_USER_REVIEW: "等你确认正面", REVIEW_PREPOPULATED_CANDIDATE: "预填朝向待复核", STATIC_OR_OTHER_COMBINED: "静置等多项", SUPPORT_OR_FIXTURE_AND_STATIC: "承托/夹具 + 静置", LINK_MASS_AND_FRONT: "补质量 + 正面", F1: "F1" };
  var SST = { PASS_STATIC_PROFILE: "通过", FAIL_STATIC_PROFILE: "未通过", NEEDS_FIXTURE: "需要夹具", PENDING_MASS_SOURCE: "缺质量来源", REVIEW_RUNTIME_OR_SOURCE: "待复核运行或源文件", REVIEW_SOURCE_COLLISION_DEFINITION: "待复核碰撞定义" };
  var CHK = { metric_dimensions_bottom_footprint: "尺寸与底面", semantic_upright_reference: "朝上", operating_front_reference: "正面", static_rest_pose: "静置", support_or_verified_fixture: "承托或夹具" };
  var OK = "#1f9d55", NO = "#d6336c", WAIT = "#f08c00", GREY = "#8a8f98";
  var chip = function (t, c, tip) { return '<span class="opst" style="--c:' + c + '"' + (tip ? ' title="' + esc(tip) + '"' : "") + ">" + esc(t) + "</span>"; };
  var f = { p: "", s: "", q: "" };

  function md(s) {
    var out = [], list = false;
    String(s || "").split("\n").forEach(function (l) {
      var t = l.trim();
      var li = /^(?:- |\d+\. )(.*)$/.exec(t);
      if (li) { if (!list) { out.push("<ul>"); list = true; } out.push("<li>" + esc(li[1]) + "</li>"); return; }
      if (list) { out.push("</ul>"); list = false; }
      if (!t || /^# /.test(t)) return;
      if (/^## /.test(t)) out.push("<h4>" + esc(t.slice(3)) + "</h4>"); else out.push("<p>" + esc(t) + "</p>");
    });
    if (list) out.push("</ul>");
    return out.join("");
  }
  function hrs(r) { return r ? (r[0] === r[1] ? r[0] : r[0] + "–" + r[1]) : "?"; }
  function pass(r) {
    if (f.p && String(r.p) !== f.p) return false;
    if (f.s === "static" && r.st) return false;
    if (f.s === "scene" && r.sc) return false;
    if (f.s === "user" && !r.pend.some(function (p) { return p[1] === "DIRECTION_USER_REVIEW" || p[1] === "LINK_MASS_AND_FRONT"; })) return false;
    if (f.s === "both" && !(r.st && r.sc)) return false;
    if (f.q && (r.name + " " + r.id).toLowerCase().indexOf(f.q) < 0) return false;
    return true;
  }
  function rowHtml(r) {
    var pend = r.pend.filter(function (p) { return p[0] !== "实体操作"; }), op = r.pend.filter(function (p) { return p[0] === "实体操作"; })[0];
    var model = engineering && engineering.models[r.id];
    var replay = engineering && engineering.spx_tare && engineering.spx_tare.asset_id === r.id;
    var miss = Object.keys(CHK).filter(function (k) { return r.chk[k] === false; }).map(function (k) { return CHK[k]; });
    return "<tr><td class=\"num\">" + esc(r.rank) + "</td>" +
      "<td>" + (r.th ? '<img class="f1a-th" loading="lazy" decoding="async" alt="" src="' + esc(r.th) + '">' : "") + "</td>" +
      '<td><a href="#assets/' + encodeURIComponent(r.id) + '" data-go="assets:' + esc(r.id) + '"><b>' + esc(r.name) + '</b></a><br><span class="muted small">' + esc(r.g) + " · " + esc(r.lvl || "—") + "</span></td>" +
      '<td class="small">' + esc(PRIO[r.p] || r.p) + "</td>" +
      "<td>" + (r.st ? chip("通过", OK) : chip(r.sst === "PASS_STATIC_PROFILE" ? "仅有 GPU 记录" : (SST[r.sst] || r.sst || "未通过"), r.sst === "PASS_STATIC_PROFILE" ? WAIT : NO, r.sf.join("；") || (r.sst === "PASS_STATIC_PROFILE" ? "只有 GPU 结果，还缺正式 CPU 原姿态静置" : ""))) + "</td>" +
      "<td>" + (r.sc ? chip("通过", OK) : chip("缺 " + (miss.join("、") || "?"), WAIT)) + "</td>" +
      "<td>" + (r.op ? chip("就绪", OK) : chip(replay ? "整机待验" : "未做", GREY, op ? op[2] : "")) + (replay ? ' <span class="small">指定房间去皮已复验</span>' : "") + (r.tare ? ' <span class="muted small">软件去皮已接收</span>' : "") + "</td>" +
      '<td class="small">' + (model ? (model.complete ? "套件全过" : "套件待补") + " · " + esc(model.passed) + "/" + esc(model.recorded) + " 条已记录用例<br>" +
        (model.reference ? "参考周期已验证" : "参考周期待验") : (engineering ? "无登记模型" : "数据未加载")) + "</td>" +
      '<td class="small">' + (pend.length ? pend.map(function (p) {
        return "<div><b>" + esc(p[0]) + "</b> · " + esc(OWN[p[1]] || p[1]) + ' <span class="muted">CPU ' + hrs(p[4]) + " 小时" + (p[5] && p[5][1] ? "，GPU " + hrs(p[5]) + " 卡时" : "") + '</span><div class="muted">' + esc(p[2]) + "</div></div>";
      }).join("") : '<span class="muted">静置和场景都已通过</span>') +
      (op ? '<div class="muted">实体操作：CPU ' + hrs(op[4]) + " 小时，GPU " + hrs(op[5]) + " 卡时 · " + esc(op[1]) + "</div>" : "") + "</td></tr>";
  }
  function table(box) {
    var rs = D.rows.filter(pass);
    box.querySelector("#f1a-n").textContent = rs.length + " / " + D.rows.length + " 件";
    box.querySelector("#f1a-body").innerHTML = rs.map(rowHtml).join("") || '<tr><td colspan="9" class="muted">没有符合条件的资产。</td></tr>';
  }

  function engineeringHtml() {
    if (!engineering) return "";
    var e = engineering;
    return '<h3 class="r2c-h">试剂柜取放与仪器模型</h3><p>legacy_l1 的 FR3 基座固定在柜体坐标 [' +
      esc(e.position.join(", ")) + '] 米，偏航 ' + esc(e.yaw) + '°。CPU PhysX 独立复跑通过 ' + esc(e.open) + '/' + esc(e.bottles) +
      ' 个瓶位，关门时拦截 ' + esc(e.closed) + '/' + esc(e.bottles) + ' 条轨迹。放回误差最大 ' +
      esc(e.max_return_mm.toFixed(3)) + ' 毫米。上述单瓶测试各自从接近姿态起步。</p>' +
      (e.sequence ? '<p>同一场景内连续取放 ' + esc(e.sequence.bottles) + ' 瓶，机械臂完成 ' + esc(e.sequence.transfers) +
        ' 段柜外移动。每次完整运行 ' + esc(e.sequence.ticks) + ' 拍，两次独立运行的逐拍采样一致。两扇柜门在测试中固定打开。</p>' : '') +
      (e.filled_sequence ? '<p>带液场景另做了两次五瓶连续取放。BDH7540 试剂、Merck 1.09261 卢戈液和 1% 淀粉指示剂都带有对应标签。装液后单瓶总质量分别为 ' +
        ['bdh7540_3ww','merck109261_lugol','starch_1wv_indicator'].map(function (k) { return esc(e.filled_sequence.mass_g[k]); }).join('、') +
        ' g，每次运行 ' + esc(e.filled_sequence.ticks) + ' 个物理步。两扇柜门固定打开，房间实际供应批次待核对。</p>' : '') +
      (e.tube_guides ? '<p>为 20 mL 玻璃管和塑料管分别安装数字导向套后，两次独立 CPU 复测均通过全部落座要求的孔位分别为 ' +
        esc(e.tube_guides.glass.passed) + '/12 和 ' + esc(e.tube_guides.plastic.passed) + '/12。每次先用 960 步落座，再按 480 Hz 观察 960 步。' +
        '玻璃管和塑料管在静置窗口分别通过 ' + esc(e.tube_guides.glass.rest) + '/12 和 ' + esc(e.tube_guides.plastic.rest) +
        '/12。另有到位、承重和末速检查。结果适用于装有相应导向套的支架。</p>' : '') +
      (e.large_tube_seated === 0 ? '<p>50 mL 玻璃管另做两轮对照，12 个孔位均在到底托之前卡住。</p>' : '') +
      '<p>工程模型测试套件通过 ' +
      esc(e.complete) + '/' + esc(e.total) + ' 套，已验证离线参考周期 ' + esc(e.references) + '/' + esc(e.total) +
      ' 台。下表列出正式资产的模型结果，下载清单另含 ' + esc(e.supplemental) + ' 件补充资产。</p>' +
      (e.rack_followup ? '<p>20 mL 塑料管换用双环导向套后，两次独立复测均通过 ' + esc(e.rack_followup.plastic_two_ring) +
        '/12 个孔位。玻璃管逐孔选型在默认求解设置下通过 ' + esc(e.rack_followup.glass_selected) +
        '/12，在 32 次位置与 8 次速度迭代下通过 ' + esc(e.rack_followup.glass_solver32) + '/12。每个孔位单独放置一支管。</p>' : '') +
      (e.spx_joint ? '<p>SPX2201 去皮键在 ' + esc(e.spx_joint.rooms) + ' 个房间版本的 CPU 关节试验中，实测行程为 ' +
        esc(e.spx_joint.min_mm) + '–' + esc(e.spx_joint.max_mm) + ' 毫米，回程残差均为零。</p>' : '') +
      (e.spx_tare ? '<p>SPX2201 在 ' + esc(e.spx_tare.room) + ' 的修正外壳和空烧杯场景中完成了两次独立的 FR3 指尖去皮。' +
        '每次按键行程 ' + esc(e.spx_tare.peak_mm) + ' 毫米，带力接触 ' + esc(e.spx_tare.force_steps) +
        ' 个物理步。秤上读数从 ' + esc(e.spx_tare.display.vessel_settle) + ' g 变为 ' + esc(e.spx_tare.display.restored) +
        ' g，卸载后为 ' + esc(e.spx_tare.display.unloaded) + ' g。悬停对照保持 ' + esc(e.spx_tare.hover.restored) + ' g。' +
        (e.spx_tare.access_pass ? '另一次运行核对了接近、按键和撤回的 ' + esc(e.spx_tare.access_steps) + ' 个物理步，只有目标键出现承力接触。' : '') +
        '全实验室操作准入仍待核定按压力、通过规则和同一任务的 F2、F3、F4 回执。</p>' : '') +
      (e.source_readback ? '<p>目录服务在 ' + esc(e.source_readback.at.slice(0, 19).replace('T',' ')) + ' UTC 核对了 ' +
        esc(e.source_readback.assets) + '/' + esc(e.official) + ' 件正式资产的源文件身份。</p>' : '') +
      (e.operation_gaps ? '<p>目录登记的 ' + esc(e.operation_gaps.proposals) + ' 项操作提议中，' +
        esc(e.operation_gaps.geometry) + ' 项绑定了当前几何，' + esc(e.operation_gaps.ready) +
        ' 项通过全实验室操作准入。逐件清单列出目标、场景、机器人、工具及任务协议等字段各有多少项操作缺证。</p>' : '') +
      (e.instrument_http ? '<p>PRO6000 本机目录支持 ' + esc(e.instrument_http.count) + ' 台仪器的 HTTP 软件测量。访问 <code>http://127.0.0.1:' +
        esc(e.instrument_http.port) + esc(e.instrument_http.path) + '</code> 查看设备 ID，再向同一路径 POST JSON，例如 <code>{&quot;asset_id&quot;:&quot;cl:mt_xpr204e&quot;,&quot;case&quot;:&quot;sample&quot;}</code>。使用 <code>empty</code> 可复现设备的故障对照。</p>' : '') +
      (e.quantitative ? '<p>这 ' + esc(e.quantitative.assets) + ' 台仪器的样品响应在 <code>result.reported_values</code> 中返回模型读数。' +
        'AQUALAB 4TE 在 ' + esc(e.quantitative.temperature_k) + ' K 下读出水活度 ' + esc(e.quantitative.water_activity) +
        '。JASCO FVS-6000 返回 ' + esc(e.quantitative.spectral_points) + ' 个波数点的红外吸光度与圆二色差值。' +
        '仪器 HTTP 回执保留各台读数和对应的故障结果。</p>' : '') +
      (e.balance_sessions ? '<p>在 PRO6000 的同一端口向 <code>' + esc(e.balance_sessions.path) +
        '</code> POST <code>{&quot;asset_id&quot;:&quot;cl:mt_xpr204e&quot;}</code> 可创建独立的 XPR204E 软件会话。向返回的 <code>commands</code> 路径 POST ' +
        '<code>{&quot;request_id&quot;:&quot;on&quot;,&quot;operation&quot;:&quot;power.set&quot;,&quot;arguments&quot;:{&quot;enabled&quot;:true}}</code> 可开机。' +
        'GET 返回的 <code>state</code> 路径可读状态。两次会话使用相同的模拟负载，已对空容器去皮的会话读出 ' +
        esc(e.balance_sessions.a_g) + ' g，保留毛重的会话读出 ' + esc(e.balance_sessions.b_g) + ' g。</p>' : '') +
      (e.balance_net_mg ? '<p>XPR204E 天平对已知模拟载荷去皮后，两次独立运行都读出净重 ' +
        esc(e.balance_net_mg) + ' mg。断电去皮由设备拒绝。</p>' : '') +
      '<p><a href="data/f1/legacy_l1_station_cpu.zip" download>下载五瓶取放轨迹和原始采样</a> · ' +
      (e.sequence ? '<a href="data/f1/cabinet_sequence_cpu.zip" download>下载五瓶连续取放轨迹和对照</a> · ' : '') +
      (e.filled_sequence ? '<a href="data/f1/filled_cabinet_sequence.zip" download>下载带液五瓶取放轨迹、质量绑定和碰撞对照</a> · ' : '') +
      (e.suite_collections ? '<a href="data/f1/model-suite-collections.json" download>下载长耗时模型的逐项测试回执清单</a> · ' : '') +
      (e.balance_net_mg ? '<a href="data/f1/balance-reference.json" download>下载天平称量与去皮对照</a> · ' : '') +
      (e.balance_sessions ? '<a href="data/f1/operator-session-readback.json" download>下载天平双会话的命令、读数与异常对照</a> · ' : '') +
      (e.tube_guides ? '<a href="data/f1/tube-guide-trials.zip" download>下载两种导向套模型、逐孔轨迹与对照</a> · ' : '') +
      (e.isotherms ? '<a href="data/f1/adsorption-source-receipt.json" download>下载 Autosorb 的 NIST 原始数据核验清单</a> · ' : '') +
      (e.rack_followup ? '<a href="data/f1/rack-followup.zip" download>下载新导向套、逐孔轨迹及失败条件</a> · ' : '') +
      (e.spx_tare ? '<a href="data/f1/spx-tare-replay.json" download>下载去皮操作验收记录</a> · <a href="data/f1/spx-tare-traces.zip" download>下载按键、悬停与整臂接触的原始轨迹</a> · ' : '') +
      (e.spx_joint ? '<a href="data/f1/spx-room-joints.json" download>下载五个房间的去皮键行程与碰撞体差异</a> · ' : '') +
      (e.porosimetry ? '<a href="data/f1/porosimetry-source-receipt.json" download>下载 PoreMaster 60 的 ' + esc(e.porosimetry.records) + ' 条曲线、' + esc(e.porosimetry.points) + ' 个数据点的原始表格核验清单</a> · ' : '') +
      (e.model_gaps ? '<a href="data/f1/model-suite-gaps.csv" download>下载 ' + esc(e.model_gaps) + ' 个未通过模型用例及原始报错</a> · ' : '') +
      (e.material_refs ? '<a href="data/f1/materials-reference-evidence.json" download>下载材料仪器参考测量的读数及对照</a> · ' : '') +
      (e.instrument_http ? '<a href="data/f1/instrument-http-readback.json" download>下载仪器 HTTP 调用与故障对照回执</a> · ' : '') +
      (e.source_readback ? '<a href="data/f1/catalog-source-readback.json" download>下载目录服务源文件核验记录</a> · ' : '') +
      (e.operation_gaps ? '<a href="data/f1/operation-gaps.csv" download>下载 267 件资产的原生操作缺项清单</a> · ' : '') +
      '<a href="data/f1/asset-evidence.csv" download>下载全库验收清单</a> · ' +
      (e.optical_count ? '<a href="data/f1/optical-reference-evidence.json" download>下载三台光学仪器的读数与对照回执</a> · ' : '') +
      '<a href="f1-direction-review.html">填写待确认资产的方向</a></p>';
  }

  function dirHtml() {
    var P = D.dir; if (!P || !P.items || !P.items.length) return "";
    var CONF = { high: ["把握大", OK], medium: ["把握中等", WAIT], low: ["约定或待定", GREY] };
    var ax = function (a) { return a === "rotationally_symmetric" ? "对称，不分正面" : a ? a + " 面" : ""; };
    var dl = P.created ? P.created.replace("T", " ").replace("Z", " UTC") : "";
    return '<h3 class="r2c-h" id="f1a-dir">正面方向：HQ 的提议 <span class="muted small">' + P.items.length + " 件 · " + esc(dl) + "</span></h3>" +
      '<p class="small">HQ 已按六向视图提出方向建议，11 月 26 日的登记回执将这批提议置于异议复核状态。每张卡片的大图是从提议的正面看过去的样子，小图是俯视图（图上方是 +Y，右边是 +X）。有不同意见直接告诉 HQ 编号和正确的面即可。</p>' +
      '<div class="f1a-dirgrid">' + P.items.map(function (x) {
        var c = CONF[x.conf] || CONF.low, prop = [];
        if (x.front) prop.push("正面：<b>" + esc(ax(x.front)) + "</b>");
        if (x.up) prop.push("朝上：<b>" + esc(x.up) + "</b>");
        if (!x.front && x.ctx) prop.push('<span class="muted">（正面已有：' + esc(ax(x.ctx)) + "）</span>");
        return '<figure class="f1a-dc"><div class="f1a-dimg">' + (x.img ? '<img loading="lazy" src="' + esc(x.img) + '" alt="' + esc(x.name) + '">' : "") + (x.top ? '<img class="f1a-dtop" loading="lazy" src="' + esc(x.top) + '" alt="俯视">' : "") + "</div>" +
          '<figcaption><span class="muted small">' + esc(x.doc) + '</span> <a href="#assets/' + encodeURIComponent(x.id) + '" data-go="assets:' + esc(x.id) + '"><b>' + esc(x.name) + "</b></a><br>" + prop.join(" · ") + " " + chip(c[0], c[1]) + '<div class="muted small">' + esc(x.why) + "</div></figcaption></figure>";
      }).join("") + "</div>";
  }
  function html() {
    if (!D) return '<p class="muted">验收看板数据还没有生成。</p>';
    var c = D.counts || {}, R = D.rows, n = c.assets || R.length;
    var tile = function (t, v, note, col) { return '<div class="f1a-tile"><span class="muted small">' + esc(t) + '</span><b class="num">' + v + '<small> / ' + n + '</small></b><i class="f1a-bar"><i style="width:' + (v / n * 100).toFixed(1) + "%;background:" + col + '"></i></i><span class="muted small">' + esc(note) + "</span></div>"; };
    var prios = Object.keys(PRIO).map(Number).filter(function (p) { return R.some(function (r) { return r.p === p; }); });
    var sceneGap = {}, userN = 0;
    R.forEach(function (r) { r.pend.forEach(function (p) { if (p[0] === "场景搭建") sceneGap[p[1]] = (sceneGap[p[1]] || 0) + 1; if (p[1] === "DIRECTION_USER_REVIEW" || p[1] === "LINK_MASS_AND_FRONT") userN++; }); });
    var s35 = D.static35 || {};
    return '<div class="f1a"><div class="block-head"><h2>物体标注验收看板</h2><p>F1 在 11-25 交的验收计划（' + esc(D.sha) + "）：267 件正式资产按实验需要排了先后，每件写明现在缺哪一级、要什么证据、下一步要多少 CPU 和 GPU 工作量。点名称打开这件资产的详细记录。</p></div>" +
      '<div class="f1a-tiles">' +
        tile("CPU 原姿态静置", c.CPU_static_formal || 0, "放在原来的姿态，960 步不倒、不滑", OK) +
        tile("场景搭建", c.strict_scene_A || 0, "尺寸、底面、朝上、正面、承托都已确认", "#2f6fdb") +
        tile("整件资产操作就绪", c.operation_ready || 0, "每项必需操作均通过全实验室准入", "#6c5ce7") +
        (engineering && engineering.spx_tare ? '<div class="f1a-tile"><span class="muted small">房间内复验通过的操作</span><b class="num">1 项</b><span class="muted small">SPX2201 空烧杯去皮 · 两次冷启动和悬停对照</span></div>' : "") +
        '<div class="f1a-tile"><span class="muted small">软件去皮</span><b class="num">' + esc(D.tare || 0) + '</b><span class="muted small">SPX2201 天平的去皮按软件接口单独接收</span></div>' +
      "</div>" +
      '<h3 class="r2c-h">按实验优先级</h3><div class="tscroll"><table class="cmp f1a-pt"><thead><tr><th>优先级</th><th>件数</th><th>静置通过</th><th>场景通过</th><th>实体操作就绪</th></tr></thead><tbody>' +
        prios.map(function (p) {
          var rs = R.filter(function (r) { return r.p === p; }), k = function (fn) { return rs.filter(fn).length; };
          return '<tr><td><a href="#accept" data-f1p="' + p + '">' + p + " · " + esc(PRIO[p]) + '</a></td><td class="num">' + rs.length + '</td><td class="num">' + k(function (r) { return r.st; }) + '</td><td class="num">' + k(function (r) { return r.sc; }) + '</td><td class="num">' + k(function (r) { return r.op; }) + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
      '<p class="muted small">一件资产可能同时服务几条实验线，这里按它最靠前的那条计。优先级 5 的 4 件（1260 HPLC、1260 SFC、1290 GPC/SEC、8697）已经算在前面的房间里。</p>' +
      '<div class="f1a-gaps"><div><h4>场景搭建还差 ' + (n - (c.strict_scene_A || 0)) + " 件</h4><ul>" +
        Object.keys(sceneGap).sort(function (a, b) { return sceneGap[b] - sceneGap[a]; }).map(function (k) { return "<li><b>" + esc(OWN[k] || k) + "</b> " + sceneGap[k] + " 件</li>"; }).join("") + "</ul></div>" +
        "<div><h4>静置还差 " + (n - (c.CPU_static_formal || 0)) + " 件</h4><ul>" +
        Object.keys(s35).sort(function (a, b) { return s35[b] - s35[a]; }).map(function (k) { return "<li><b>" + esc(k === "PASS_STATIC_PROFILE" ? "仅有 GPU 记录" : (SST[k] || k)) + "</b> " + s35[k] + " 件" + (k === "PASS_STATIC_PROFILE" ? '<span class="muted">（原生 GPU 静置已通过，还缺正式 CPU 记录）</span>' : "") + "</li>"; }).join("") + "</ul>" +
        '<p class="muted small">其中 32 件用 SDF 碰撞体：CPU 会退化成三角网格，结果不算正式证据。F1 已提一个合并的原生 GPU 作业，等 F 线导师排期签批。</p></div>' +
        '<div class="f1a-you"><h4>需要你决定：' + userN + " 件的正面方向</h4><p class=\"small\">这些资产要先确认哪一面是“正面”（操作面），场景才能摆对方向。HQ 的提议和可填写的六视图复核页见下方。</p></div></div>" +
      engineeringHtml() + dirHtml() +
      (D.summary_md ? '<details class="f1a-sum"><summary><b>F1 的说明和最新修复</b> <span class="muted small">试管架、旋光仪盖、真空泵按钮、仪器代理的修复层、进样器</span></summary>' + md(D.summary_md) + "</details>" : "") +
      '<h3 class="r2c-h">逐件清单</h3><div class="f1a-filters">' +
        '<label>优先级 <select id="f1a-p"><option value="">全部</option>' + prios.map(function (p) { return '<option value="' + p + '">' + p + " · " + esc(PRIO[p]) + "</option>"; }).join("") + "</select></label>" +
        '<label>状态 <select id="f1a-s"><option value="">全部</option><option value="static">静置未通过</option><option value="scene">场景未通过</option><option value="user">等你确认方向</option><option value="both">静置和场景都已通过</option></select></label>' +
        '<label>搜索 <input id="f1a-q" type="search" placeholder="名称或编号"></label><span class="muted small" id="f1a-n"></span></div>' +
      '<div class="tscroll"><table class="cmp f1a-t"><thead><tr><th>#</th><th></th><th>资产</th><th>优先级</th><th>静置</th><th>场景</th><th>实体操作</th><th>离线模型</th><th>还缺什么 · 下一步工作量</th></tr></thead><tbody id="f1a-body"></tbody></table></div>' +
      '<p class="muted small">' + esc(D.est_note) + " 工作量是规划区间，不能逐件相加当预算。</p></div>";
  }
  function bind(box) {
    if (!D) return;
    var sp = box.querySelector("#f1a-p"), ss = box.querySelector("#f1a-s"), sq = box.querySelector("#f1a-q");
    sp.value = f.p; ss.value = f.s; sq.value = f.q;
    sp.addEventListener("change", function () { f.p = sp.value; table(box); });
    ss.addEventListener("change", function () { f.s = ss.value; table(box); });
    sq.addEventListener("input", function () { f.q = sq.value.trim().toLowerCase(); table(box); });
    box.querySelectorAll("[data-f1p]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); f.p = a.getAttribute("data-f1p"); sp.value = f.p; table(box); box.querySelector(".f1a-filters").scrollIntoView({ block: "start" }); }); });
    table(box);
  }
  window.F1ACC = { html: html, bind: bind, count: D ? D.rows.length : 0 };
})();
