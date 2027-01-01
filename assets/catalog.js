/* catalog.html — Assets & scenes. Routes: #assets[/<id>], #scenes[/<id>], #experiments[/<id>]. */
(function () {
  "use strict";
  var C = window.CATALOG, S = window.STATUS, OL = window.OL, esc = OL.esc;
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  OL.initTheme($("#themeBtn"));
  if (!C) { $("#updated").textContent = "Catalog data failed to load."; return; }
  // real2sim reconstructions (11-29) come from their own feed, so a catalog rebuild cannot drop them
  if (window.R2S_SCENES && window.R2S_SCENES.length) { var _have = {}; C.scenes.forEach(function (x) { _have[x.id] = 1; }); C.scenes = C.scenes.concat(window.R2S_SCENES.filter(function (x) { return !_have[x.id]; })); }
  (S && S.groups || []).forEach(function (group) {
    group.items.forEach(function (item) {
      if (item.catalogScene && !C.scenes.some(function (scene) { return scene.id === item.catalogScene.id; })) C.scenes.push(item.catalogScene);
    });
  });
  var LW = window.OLLabware;
  $("#updated").textContent = "Census · " + C.updated + " (UTC+8)" + (C.labware ? " · CPU tests · " + C.labware.checked + " (UTC)" : "");
  var benchCount = C.assets.filter(function (a) { return a.labware; }).length;
  if (C.labware) {
    $("#sources").textContent = benchCount + " CPU-tested items have candidate links to " +
      C.labware.experiments + " experiments. Open a card to see which uses passed and what still needs testing.";
  }
  var sources = $("#baselineSources");
  if (sources) {
    sources.textContent = "The baseline covers " + C.sources.assets + " and " + C.sources.scenes + "." +
      (C.labware ? " The separate CPU tests cover the uses listed on each card. Experiment links still require scene validation." : "");
  }

  /* top tabs (same as the other pages) */
  var steps = S && S.pipeline ? S.pipeline.steps : [];
  $("#tabs").innerHTML = '<a class="tab" href="agents.html">Plan &amp; progress</a><a class="tab" href="updates.html">进展快报</a><a class="tab" href="vanguard.html">先锋实验</a><a class="tab" href="progress.html">子任务进度</a><a class="tab" href="/ominilab-subtasks/">子任务拆分系统</a><a class="tab" href="orchestration.html">实验任务库</a>' + steps.map(function (s) {
    return '<a class="tab ' + esc(s.id) + '" href="index.html#' + esc(s.groups[0]) + '"><span class="badge" aria-hidden="true">' + esc(s.n) + "</span>" + esc(s.title) + "</a>";
  }).join("") + '<a class="tab" aria-selected="true" href="catalog.html">Assets &amp; scenes</a><a class="tab" href="real2sim.html">Real2sim</a><a class="tab" href="index.html#summary">Goals &amp; timeline</a>';

  // Reveal the active tab without scrolling away from a deep-linked asset.
  function showCatalogTab() {
    var strip = $("#tabs"), current = $("#tabs [aria-selected=true]");
    if (!current || strip.scrollWidth <= strip.clientWidth) return;
    var bar = strip.getBoundingClientRect(), tab = current.getBoundingClientRect();
    if (tab.left < bar.left || tab.right > bar.right) {
      strip.scrollLeft += tab.left - bar.left - (bar.width - tab.width) / 2;
    }
  }
  document.fonts.ready.then(showCatalogTab);
  window.addEventListener("resize", showCatalogTab);

  var A = C.assets, SC = C.scenes, EX = C.experiments;
  var byA = {}, byS = {}, byE = {};
  A.forEach(function (a) { byA[a.id] = a; }); SC.forEach(function (s) { byS[s.id] = s; }); EX.forEach(function (e) { byE[e.id] = e; });

  var GNAME = { A: "Operable in scope", B: "Fixable", C: "Display only", D: "Not yet operable", N: "Not in library yet" };
  var GTIP = { A: "The stated function passed its positive and negative checks in the recorded setup.", B: "Has the parts it needs; a known fix or wiring step remains, then a function test.",
               C: "Only a static model for its intended function.", D: "Missing parts or proof of function that cannot be fixed automatically yet.",
               N: "A usable SafeLab model the census found that F1 has not annotated yet, so it has no verdict." };
  var LVL = { L0: "Fails to load, or not stable", L1: "Loads and rests stably", L1s: "Only a surface", L2: "Operable as an object",
              L3: "Annotated: usable for scenes", L4: "Robot-confirmed parts or grasps", L5: "Performs its function" };
  var LVL_ORDER = ["L0", "L1", "L1s", "L2", "L3", "L4", "L5"];
  var LVL_HOW = [["L0", "Fails to load or has no geometry, or does not stay still when placed on a table."],
    ["L1", "Loads at the right size and rests stably when placed. If it has moving parts, none has yet been shown to open fully."],
    ["L1s", "Only a surface: it looks right, but the structure its use needs is missing. Examples: an instrument with no door, lid, button or knob that moves; a cabinet that cannot open; an object with no collision body; a vessel whose collision body fills the inside. These are repair candidates."],
    ["L2", "Operable as an object, though not necessarily by a robot. It has a collision body. Vessels also need an open cavity, and anything with moving parts (doors, lids, drawers, buttons; levelling feet do not count) needs at least one part shown opening through 90% or more of its range in F1's physics test."],
    ["L3", "L2, plus all five scene checks from object annotation (F1) pass: size and footprint, support surface, upright, stable at rest, and front direction. It can be placed in a scene correctly."],
    ["L4", "Its moving parts or grasps are confirmed working in Isaac Sim: three full cycles with contact reports shown to be active and no engine errors, or a confirmed grasp library. None yet: the 2026-11-22 re-check found no cycle record that proves contact reporting was active."],
    ["L5", "It performs its experimental function end to end, for example a balance giving the right reading. None yet."]];
  var SRC = ["ChemLab", "ChemLab-Assets", "SafeLab", "LabAtlas", "LabReplica", "OminiLab", "Other"];
  var CLS = ["Glassware & vessels", "Instruments", "Tools"];
  var CLS_TIP = { "Glassware & vessels": "Transparent or fragile containers that hold, measure or transfer liquids and powders",
                  Instruments: "Equipment with actuated parts (doors, lids, buttons) or force and signal sensing",
                  Tools: "Hand tools, supports, racks, clamps, pipettes, benches and cabinets that position or carry other objects" };
  var SRC_TIP = { ChemLab: "ChemLab · CC BY-NC 4.0", "ChemLab-Assets": "MBZUAI ChemLab-Assets · CC BY-NC 4.0", SafeLab: "Our own SafeLab models", LabAtlas: "LabAtlas · Apache-2.0", LabReplica: "ScienceOL / LabReplica Contributors · CC BY 4.0", OminiLab: "Team-authored research models", Other: "Any other source" };
  var COLNAME = { mesh: "exact mesh", primitive: "primitive shape", convexHull: "convex hull", convexDecomposition: "convex pieces", none: "exact mesh", meshSimplification: "simplified mesh", sdf: "signed-distance field",
                  boundingCube: "bounding box", boundingSphere: "bounding sphere", shape: "primitive shape" };
  var COLHEX = { mesh: "#f39c33", primitive: "#e6a1b5", convexHull: "#4a90e2", convexDecomposition: "#2bb673", none: "#f39c33", meshSimplification: "#f39c33", sdf: "#a66bd6", boundingCube: "#e0c341", boundingSphere: "#e0c341", shape: "#e6a1b5" };
  var REPAIR = { "关节状态元数据补全": "Joint states annotated", "EXISTING_GEOMETRY_OR_SUPPORT_OVERLAY": "Support or geometry overlay" };
  function gpill(g) { return '<span class="gpill g-' + esc(g) + '" title="' + esc(GTIP[g] || "") + '">' + esc(g) + " · " + esc(GNAME[g] || g) + "</span>"; }
  function assetTitle(a) { return LW ? LW.title(a) : a.name; }
  function scopeLine(a) { return LW ? LW.scopeLine(a) : ""; }
  function assetPill(a) {
    return a.labware ? '<span class="gpill g-A" title="仅适用于手册列出的 CPU 试验和限制">A · 已测用途</span>' : gpill(a.grade);
  }
  function lname(l) { return l === "L1s" ? "L1-S" : l; }
  function lchip(l) { return l ? '<span class="lvl l-' + esc(l) + '" title="' + esc(LVL[l] || "") + '">' + esc(lname(l)) + "</span>" : '<span class="lvl" title="Not assessed yet">?</span>'; }
  function srcTag(s) { return '<span class="srctag s-' + esc(s) + '" title="' + esc(SRC_TIP[s] || "") + '">' + esc(s) + "</span>"; }
  function go(kind, id, label, extra) { return '<button type="button" class="chip link' + (extra ? " " + extra : "") + '" data-go="' + esc(kind) + ":" + esc(id) + '">' + esc(label) + "</button>"; }
  function aChip(id) { var a = byA[id]; return a ? go("assets", id, LW?.inFamily(a) ? assetTitle(a) : a.name.split(" · ").pop()) : '<span class="chip">' + esc(id) + "</span>"; }
  function stdLabel(id) { var l = (window.LAB_FAMILIES && window.LAB_FAMILIES.labs || []).filter(function (x) { return x.id === id; })[0]; return l ? l.code + " " + l.zh : (byS[id] ? byS[id].name : id); }
  function sChip(id) { var s = byS[id]; return s ? go("scenes", id, stdLabel(id)) : '<span class="chip">' + esc(id) + "</span>"; }
  /* the classification row for a catalog experiment (same grade/level/pick as the 代表实验与评级 page) */
  function lxRowOf(eid) {
    var L = window.LAB_FAMILIES, hit = null; if (!L) return null;
    L.disciplines.forEach(function (d) { d.groups.forEach(function (g) { g.types.forEach(function (t) { if (!hit && t.exps && t.exps.indexOf(eid) >= 0) hit = { t: t, d: d, g: g }; }); }); });
    return hit;
  }
  function eChip(id) { var e = byE[id]; return e ? go("experiments", id, e.name) : '<span class="chip">' + esc(id) + "</span>"; }
  function count(list, f) { var n = 0; list.forEach(function (x) { if (f(x)) n++; }); return n; }
  function thumb(a, cls) { if (a.labware) cls += " lw-thumb"; return a.th ? '<img class="' + cls + '" loading="lazy" decoding="async" alt="" src="' + esc(a.th) + '">' : '<span class="' + cls + ' none" aria-hidden="true"></span>'; }
  function dims(s) { return s ? (s[0] * 100).toFixed(0) + " × " + (s[2] * 100).toFixed(0) + " × " + (s[1] * 100).toFixed(0) + " cm" : ""; }

  /* view switcher */
  var views = $("#views");
  var LF = window.LAB_FAMILIES;
  views.innerHTML = [["assets", "Assets", A.length], ["scenes", "Scenes", SC.length], ["experiments", "Experiments", EX.length]].concat(LF ? [["families", "代表实验与评级", 50]] : []).concat(window.BENCH_TAX ? [["bench", window.BENCH_TAX.ui.tab, window.BENCH_TAX.n]] : []).concat(window.F1ACC ? [["accept", "验收看板", window.F1ACC.count + (LW ? " + " + LW.count : "")]] : []).map(function (v) {
    return '<button class="subtab" type="button" data-view="' + v[0] + '">' + v[1] + ' <span class="cnt">' + v[2] + "</span></button>";
  }).join("");
  views.addEventListener("click", function (e) { var b = e.target.closest("[data-view]"); if (b) location.hash = "#" + b.getAttribute("data-view"); });

  /* ---------- assets ---------- */
  var batch = new URLSearchParams(location.search).get("batch");
  var af = { q: "", cls: "", sub: "", grade: "", lvl: "", src: "", orient: false, labware: false, batch: ["recent", "repaired", "labreplica"].includes(batch) ? batch : "" }, aview = OL.store.get("catalogView") === "grid" ? "grid" : "list";
  function assetsView() {
    var subs = {}; A.forEach(function (a) { if (!af.cls || a.cls === af.cls) subs[a.sub] = (subs[a.sub] || 0) + 1; });
    var clsbar = CLS.map(function (c) {
      return '<button type="button" class="clsseg' + (af.cls === c ? " on" : "") + '" data-cls="' + esc(c) + '" title="' + esc(CLS_TIP[c]) + '"><b>' + count(A, function (a) { return a.cls === c; }) +
        "</b><span>" + esc(c) + '</span><small>' + esc(CLS_TIP[c]) + "</small></button>";
    }).join("");
    var tiles = "ABCDN".split("").map(function (g) {
      return '<button type="button" class="vtile g-' + g + (af.grade === g ? " on" : "") + '" data-grade="' + g + '"><span class="vt-n">' + count(A, function (a) { return a.grade === g; }) +
        '</span><span class="vt-l">' + esc(GNAME[g]) + '</span><span class="vt-d">' + esc(GTIP[g]) + "</span></button>";
    }).join("");
    var lv = LVL_ORDER.map(function (l) {
      var n = count(A, function (a) { return a.lv === l; });
      return '<button type="button" class="lseg l-' + l + (af.lvl === l ? " on" : "") + '" data-lvl="' + l + '" style="flex-grow:' + Math.max(n, 22) + '"><b>' + lname(l) + " · " + n + "</b><span>" + esc(LVL[l]) + "</span></button>";
    }).join("");
    var na = count(A, function (a) { return !a.lv; });
    var srcbar = SRC.map(function (s) {
      var n = count(A, function (a) { return a.src === s; });
      return '<button type="button" class="srcseg s-' + s + (af.src === s ? " on" : "") + '" data-src="' + s + '"' + (n ? "" : " disabled") + ' title="' + esc(SRC_TIP[s]) + '"><b>' + n + "</b><span>" + s + "</span></button>";
    }).join("");
    return (LW ? LW.filter(af.labware, af.batch) : "") + '<div class="clsbar">' + clsbar + "</div>" + '<div class="srcrow"><span class="srchead">Where the models come from</span><div class="srcbar">' + srcbar + '</div><span class="muted small">' + A.length + " assets in total</span></div>" +
      '<div class="vtiles s5">' + tiles + "</div>" +
      '<div class="lvlbar-wrap"><div class="lvlbar-head">Readiness level <span class="muted">(how far each asset has been checked' + (na ? "; " + na + " not assessed yet" : "") + ')</span></div><div class="lvlbar">' + lv + "</div>" +
      '<details class="lvlhow"><summary>How levels are decided</summary><dl>' + LVL_HOW.map(function (x) { return "<dt>" + lchip(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") +
      '</dl><p class="muted small">CPU cards are graded separately, using the recorded contact, cavity and motion tests in each card. The baseline L2 is decided from F1\'s records: moving joints for instruments, collision bodies (and F1\'s cavity check for vessels) for everything else. That a joint exists does not yet prove it moves well; confirmed motion is L4.</p></details></div>' +
      '<div class="filters"><input id="aq" type="search" placeholder="名称、型号、来源或 ID" value="' + esc(af.q) + '" aria-label="Search assets">' +
      '<select id="asub" aria-label="Subcategory"><option value="">' + (af.cls ? esc(af.cls) + ": all" : "All subcategories") + "</option>" + Object.keys(subs).sort().map(function (c) { return '<option value="' + esc(c) + '"' + (af.sub === c ? " selected" : "") + ">" + esc(c) + " (" + subs[c] + ")</option>"; }).join("") + "</select>" +
      '<select id="agrade" aria-label="Verdict"><option value="">All verdicts</option>' + "ABCDN".split("").map(function (g) { return '<option value="' + g + '"' + (af.grade === g ? " selected" : "") + ">" + g + " · " + GNAME[g] + "</option>"; }).join("") + "</select>" +
      '<select id="alvl" aria-label="Readiness level"><option value="">All levels</option>' + LVL_ORDER.map(function (l) { return '<option value="' + l + '"' + (af.lvl === l ? " selected" : "") + ">" + lname(l) + " · " + LVL[l] + "</option>"; }).join("") + "</select>" +
      '<select id="asrc" aria-label="Source"><option value="">All sources</option>' + SRC.map(function (s) { return '<option value="' + s + '"' + (af.src === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select>" +
      '<label class="chk"><input id="aor" type="checkbox"' + (af.orient ? " checked" : "") + "> Needs your orientation decision (" + count(A, function (a) { return a.orient && a.orient.length; }) + ")</label>" +
      '<button type="button" class="linkish" id="areset">Clear filters</button>' +
      '<span class="vswitch" role="group" aria-label="Layout"><button type="button" data-av="list" aria-pressed="' + (aview === "list") + '">☰ List</button><button type="button" data-av="grid" aria-pressed="' + (aview === "grid") + '">▦ Gallery</button></span></div>' +
      '<div class="rcount" id="acount"></div><div class="rows" id="arows" role="list"></div>';
  }
  function assetRows() {
    var q = af.q.trim().toLowerCase();
    var matches = LW ? LW.matches(af.q) : function (a) {
      return !q || [a.name, a.id, a.fn, a.sub, a.sub_zh, a.src].join(" ").toLowerCase().includes(q);
    };
    var list = A.filter(function (a) {
      return matches(a) && (!af.cls || a.cls === af.cls) && (!af.sub || a.sub === af.sub) && (!af.grade || a.grade === af.grade) &&
        (!af.batch || (a.labware && (af.batch === "labreplica" ? a.src === "LabReplica" : a.labware[af.batch]))) && (!af.labware || a.labware) && (!af.lvl || a.lv === af.lvl) && (!af.src || a.src === af.src) && (!af.orient || (a.orient && a.orient.length));
    });
    $("#acount").textContent = "Showing " + list.length + " of " + A.length + " assets";
    // grouped by class, then subcategory, so the list is not one long crowd
    var groups = [];
    CLS.concat(["Other"]).forEach(function (c) {
      var inC = list.filter(function (a) { return (CLS.indexOf(a.cls) >= 0 ? a.cls : "Other") === c; });
      if (!inC.length) return;
      var subs = {}; inC.forEach(function (a) { (subs[a.sub] = subs[a.sub] || []).push(a); });
      groups.push([c, inC.length, Object.keys(subs).sort().map(function (s) { return [s, subs[s]]; })]);
    });
    var row = function (a) {
      return '<button type="button" class="arow" role="listitem" data-go="assets:' + esc(a.id) + '"><span class="an withthumb">' + thumb(a, "ath") + "<span><b>" + esc(assetTitle(a)) + (a.labware ? ' <small class="lw-flag">' + (a.labware.recent ? '新增 · CPU' : a.labware.repaired ? '修复 · CPU' : 'CPU') + '</small>' : "") + '</b>' + scopeLine(a) + '<code>' + esc(a.id) + "</code></span></span>" +
        '<span class="ac">' + esc(a.sub) + "<br>" + srcTag(a.src) + '</span><span class="af">' + esc(a.fn) + "</span><span>" + assetPill(a) + "</span><span>" + lchip(a.lv) + "</span>" +
        '<span class="am">' + (a.joints ? a.joints + " movable" + (a.fj && a.fj[0] ? " · " + a.fj[1] + " open fully" : "") : '<span class="muted">none</span>') + "</span>" +
        '<span class="as">' + (a.scenes.length || '<span class="muted">0</span>') + (a.orient && a.orient.length ? ' <span class="flag" title="Needs your orientation decision">⚑</span>' : "") + "</span></button>";
    };
    var card = function (a) {
      return '<button type="button" class="acard" role="listitem" data-go="assets:' + esc(a.id) + '">' + thumb(a, "acthumb") +
        '<span class="acbody"><b>' + esc(assetTitle(a)) + (a.labware ? ' <small class="lw-flag">' + (a.labware.recent ? '新增 · CPU' : a.labware.repaired ? '修复 · CPU' : 'CPU') + '</small>' : "") + "</b>" + scopeLine(a) + "<code>" + esc(a.id) + '</code><span class="acmeta">' + assetPill(a) + lchip(a.lv) + srcTag(a.src) +
        (a.orient && a.orient.length ? ' <span class="flag" title="Needs your orientation decision">⚑</span>' : "") + "</span></span></button>";
    };
    var many = list.length > 40;
    $("#arows").className = "agroups";
    $("#arows").innerHTML = groups.map(function (g) {
      return '<section class="aclass"><h3 class="aclass-h">' + esc(g[0]) + ' <span class="muted">' + g[1] + "</span></h3>" + g[2].map(function (s) {
        return '<details class="asub"' + (many && g[2].length > 1 && s[1].length > 12 ? "" : " open") + '><summary><b>' + esc(s[0]) + '</b> <span class="muted">' + s[1].length + "</span></summary>" +
          (aview === "grid" ? '<div class="agrid">' + s[1].map(card).join("") + "</div>"
            : '<div class="rows"><div class="rhead arow"><span>Asset</span><span>Subcategory</span><span>What it is for</span><span>Verdict</span><span>Level</span><span>Moving parts</span><span>Scenes</span></div>' + s[1].map(row).join("") + "</div>") +
          "</details>";
      }).join("") + "</section>";
    }).join("") || '<p class="muted">No asset matches these filters.</p>';
  }
  function bindAssets() {
    $("#view").querySelectorAll("[data-grade]").forEach(function (b) { b.addEventListener("click", function () { af.grade = af.grade === b.getAttribute("data-grade") ? "" : b.getAttribute("data-grade"); render(); }); });
    $("#view").querySelectorAll("[data-lvl]").forEach(function (b) { b.addEventListener("click", function () { af.lvl = af.lvl === b.getAttribute("data-lvl") ? "" : b.getAttribute("data-lvl"); render(); }); });
    $("#view").querySelectorAll("[data-src]").forEach(function (b) { b.addEventListener("click", function () { af.src = af.src === b.getAttribute("data-src") ? "" : b.getAttribute("data-src"); render(); }); });
    $("#asrc").addEventListener("change", function () { af.src = this.value; render(); });
    $("#aq").addEventListener("input", function () { af.q = this.value; assetRows(); });
    $("#asub").addEventListener("change", function () { af.sub = this.value; assetRows(); });
    $("#view").querySelectorAll("[data-cls]").forEach(function (b) { b.addEventListener("click", function () { var c = b.getAttribute("data-cls"); af.cls = af.cls === c ? "" : c; af.sub = ""; render(); }); });
    $("#agrade").addEventListener("change", function () { af.grade = this.value; render(); });
    $("#alvl").addEventListener("change", function () { af.lvl = this.value; render(); });
    $("#aor").addEventListener("change", function () { af.orient = this.checked; assetRows(); });
    function selectBatch(id, kind) {
      var button = $(id);
      if (!button) return;
      button.addEventListener("click", function () {
        var group = af.batch === kind ? "" : kind;
        af = { q: "", cls: "", sub: "", grade: "", lvl: "", src: "", orient: false, labware: false, batch: group };
        var url = new URL(location.href);
        if (group) url.searchParams.set("batch", group); else url.searchParams.delete("batch");
        history.replaceState(history.state, "", url);
        render();
        $(id).focus({preventScroll:true});
      });
    }
    selectBatch("#lwNew", "recent");
    selectBatch("#lwFix", "repaired");
    selectBatch("#lwReplica", "labreplica");
    if ($("#lwOnly")) $("#lwOnly").addEventListener("change", function () { af.labware = this.checked; assetRows(); });
    $("#areset").addEventListener("click", function () {
      if (af.batch) { $(af.batch === "recent" ? "#lwNew" : af.batch === "labreplica" ? "#lwReplica" : "#lwFix").click(); return; }
      af = { q: "", cls: "", sub: "", grade: "", lvl: "", src: "", orient: false, labware: false }; render(); });
    $("#view").querySelectorAll("[data-av]").forEach(function (b) { b.addEventListener("click", function () {
      aview = b.getAttribute("data-av"); OL.store.set("catalogView", aview);
      $("#view").querySelectorAll("[data-av]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      assetRows();
    }); });
    assetRows();
  }
  function assetDetail(record) {
    // Only the drawer gets a display name. Keep the original row for scene and API lookups.
    var label = assetTitle(record);
    var a = label === record.name ? record : Object.assign({}, record, { name: label });
    var sec = function (t, body) { return body ? '<section class="dsec"><h3>' + t + "</h3>" + body + "</section>" : ""; };
    var types = a.col_types ? Object.keys(a.col_types) : [];
    var assembly = a.labware && a.labware.assembly;
    var media = a.th || a.glb || a.col ? '<div class="amedia" id="amedia">' + (a.th ? '<img class="abig" alt="' + esc(a.name) + '" src="' + esc(a.th) + '">' : "") +
      '<span class="v3dstat" id="v3dstat"></span>' + (a.ar ? '<div class="fpanel" id="fpanel" hidden></div>' : "") +
      (a.glb ? '<div class="v3dbar" id="v3dbar" hidden><span class="seg" role="group" aria-label="Show"><button type="button" data-m="model" aria-pressed="true">' + (a.labware ? "单件" : "Model") + '</button>' +
        (assembly ? '<button type="button" data-m="assembly" aria-pressed="false">装配</button>' : "") +
        (a.col ? '<button type="button" data-m="both" aria-pressed="false">' + (a.labware ? "叠加碰撞" : "Model + collision") +
          '</button><button type="button" data-m="col" aria-pressed="false">' + (a.labware ? "仅碰撞" : "Collision only") + '</button>' : "") +
        '</span>' + (a.labware && a.labware.view ? '<span class="seg"><button type="button" data-inspect="near">勺头近看</button><button type="button" data-inspect="full">完整器具</button></span>' : "") + (a.jm ? '<button type="button" class="tgl" id="jtgl" aria-pressed="false">Moving parts (' + a.jm.length + ")</button>" : "") +
        (a.col ? '<span class="seg cby" role="group" aria-label="Colour" hidden><button type="button" data-cb="kind" aria-pressed="true">Colour by type</button><button type="button" data-cb="part" aria-pressed="false">By part</button></span>' : "") +
        (a.ar ? '<button type="button" class="tgl" id="ptgl" aria-pressed="true" hidden>Parts &amp; functions</button><button type="button" class="tgl" id="opentgl" aria-pressed="false" hidden>Open doors &amp; lids</button>' : "") + '<button type="button" class="tgl fsbtn" data-fs aria-pressed="false">⛶ Full screen</button>' +
        '<span class="hint">Left-drag: orbit · right-drag: look around · right-drag + W A S D Q E: fly · middle-drag: pan · wheel: zoom · F: frame · double-click: fly to a point</span></div>' : "") + "</div>" +
      (a.ar ? '<div class="plegend" id="plegend" hidden></div>' : "") +
      (a.jm ? '<div class="jlegend" id="jlegend" hidden><span><i style="background:#0b5d2e"></i>confirmed in a formal run</span><span><i style="background:#1f9d55"></i>opened fully in F1 test</span><span><i style="background:#f08c00"></i>moved partly</span><span><i style="background:#d6336c"></i>did not move</span><span><i style="background:#8a94a6"></i>not tested</span><span class="muted">ring = hinge, arrow = slide</span></div>' : "") +
      (a.col ? '<div class="collegend" id="collegend" hidden>' + types.map(function (k) { return '<span><i style="background:' + (COLHEX[k] || "#888") + '"></i>' + esc(COLNAME[k] || k) + " × " + a.col_types[k] + "</span>"; }).join("") +
        '<span class="muted">Model + collision: green outlines, as in Isaac Sim · Collision only: the solid shapes the physics engine uses</span></div>' : "") +
      (assembly ? '<div hidden id="lwAssemblyNote" class="ameta muted small" lang="zh-CN">标称位置的静态装配。尺寸和碰撞仅对应单件。其余配对试验见下方记录。</div>' : "") +
      '<div class="ameta muted small">' + [dims(a.size), a.tris ? a.tris.toLocaleString("en-US") + " triangles" : "", a.kb ? a.kb + " KB" : ""].filter(Boolean).join(" · ") +
      (a.glb ? " · lightweight preview; the simulation uses the full model" : (a.no3d ? " · " + esc(a.no3d) : "")) + "</div>" : "";
    var colTxt = a.col_n == null ? "" : (a.col_n ? a.col_n + " collision shape" + (a.col_n === 1 ? "" : "s") + ": " + types.map(function (k) { return a.col_types[k] + " " + (COLNAME[k] || k); }).join(", ") + "." : "No collision body.") +
      (a.col_rep ? " After repair: " + a.col_n + " shapes, " + a.col_rep + "." : "") +
      (a.cavity ? " Cavity (F1 check): " + ({ OPEN_INTERIOR_FLOOR_AND_WALL_SAMPLED: "open, floor and walls sampled", UNRESOLVED_COOKED_SURFACES: "not resolved yet", GEOMETRY_WITNESS_INCOMPLETE: "evidence incomplete" }[a.cavity] || a.cavity) + "." : "");
    return media + '<div class="dhead"><div class="dkind">' + esc(a.cls) + " · " + esc(a.sub) + (a.sub_zh ? " (" + esc(a.sub_zh) + ")" : "") + " · " + srcTag(a.src) + '</div><h2>' + esc(a.name) + "</h2><code>" + esc(a.id) + "</code></div>" +
      '<div class="dverdict g-' + esc(a.grade) + '">' + assetPill(a) + scopeLine(a) + "<p>" + esc(a.labware ? a.fn : (C.grade_long[a.grade] || GTIP[a.grade])) + "</p>" + (a.disp ? '<p class="muted">' + esc(a.labware && a.todo?.length ? a.todo[0] : a.disp) + "</p>" : "") + "</div>" +
      (LW ? LW.compare(a) : "") +
      (a.labware && LW ? LW.detail(a) : "") +
      (a.grasp || a.trials || a.chk ? sec("Grasps and Studio rehearsals", chkAsset(a) +
        (a.grasp ? "<p><b>" + a.grasp[0] + " grasp candidates</b> from F2 (" + Object.keys(a.grasp[1]).map(function (k) { return a.grasp[1][k] + " " + k.toLowerCase().replace(/_/g, " "); }).join(", ") + ")" +
          (a.grasp[2] ? "; Studio held " + a.grasp[3] + " of " + a.grasp[2] + " tried in its CPU physics rehearsal" : "") + ". " + studioLink(a.grasp[4], "See the grasps in Studio") + "</p>" : "") +
        (a.trials ? trialCards(a.trials) : "") + '<p class="muted small">Studio rehearsals run in CPU physics (MuJoCo). They show the operation can work; the formal demonstration for G5 is a separate GPU run in Isaac Sim, approved by the manipulation lead.</p>') : "") +
      (a.ifi ? '<section class="dsec" id="ifisec"><h3>' + (a.labware ? "IFI · CPU" : "Automated functions an agent can call") + '</h3><p class="muted small">Loading…</p></section>' :
        (a.auto ? sec("Automation", "<p>" + esc(AUTOTXT[a.auto[0]] || a.auto[0]) + (a.auto[1] ? " · " + esc(a.auto[1].replace(/_/g, " ")) : "") + (a.auto[2].length ? " · missing axes: " + esc(a.auto[2].join(", ")) : "") +
          '</p><p class="muted small">Its function interface (axes, named positions, callable functions) is not written yet' + (a.auto[3] ? " (priority " + esc(a.auto[3]) + ")" : "") + ".</p>") : "")) +
      (a.iop ? '<section class="dsec" id="iopsec"><h3>How it works and what it can do</h3><p class="muted small">Loading…</p></section>' : sec("What it is for", "<p>" + esc(a.fn || "—") + "</p>")) +
      sec("Readiness", "<p>" + lchip(a.lv) + " " + esc(LVL[a.lv] || "Not assessed yet") + "</p><p>" + esc(a.lv_why || "") + "</p>" + (a.lvl_note ? '<p class="muted">Census detail: ' + esc(a.lvl_note) + "</p>" : "")) +
      sec("Lid, cap or stopper", a.lid ? "<ul>" + a.lid.map(function (l) { return "<li><b>" + esc(l[0].replace(/_/g, " ")) + "</b>: " + esc(LIDTXT[l[1]] || l[1]) + "</li>"; }).join("") + "</ul>" +
        (a.glb && a.lidm ? '<p><button type="button" class="tgl" id="lidtgl" aria-pressed="false">Show the lid in 3D</button></p>' : "") +
        (a.lid.some(function (l) { return l[1] === "same"; }) ? '<p class="small warn">So in simulation this lid cannot be opened or removed. F1 is preparing a fix that makes it a separate part.</p>' : "") +
        '<p class="muted small">From the asset\'s USD. Check it with <b>Collision only</b> and <b>By part</b>: pieces in different colours are separate rigid bodies.</p>' : "") +
      sec("Used together with", a.used ? a.used.map(function (g) { return '<p class="small"><b>' + esc(g[0]) + '</b></p><div class="chips">' + g[1].map(aChip).join("") + "</div>"; }).join("") +
        '<p class="muted small">Draft pairing from your 11-22 rule (round vessels go with the equipment they are used in); F1 will confirm it.</p>' : "") +
      sec("Used in scenes", a.scenes.length ? '<div class="chips">' + a.scenes.map(sChip).join("") + "</div>" : '<p class="muted">Not placed in any scene yet.</p>') +
      sec("Needed by experiments", a.exps.length ? '<div class="chips">' + a.exps.map(eChip).join("") + "</div>" : "") +
      sec("Still needed", a.todo.length ? "<ul>" + a.todo.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
      sec("Already fixed", a.repairs.length ? "<ul>" + a.repairs.map(function (t) { return "<li>" + esc(REPAIR[t] || t) + "</li>"; }).join("") + "</ul>" : "") +
      (a.orient && a.orient.length ? sec("Needs your decision", "<p>Which way is " + esc(a.orient.join(" and ")) + " for this asset. F1 has a picture pack for it.</p>") : "") +
      '<details class="techd"><summary><b>Technical details</b> <span class="muted small">' + (a.labware ? "CPU checks, collision and physics" : "F1 verdict text, joint test results, collision and physics numbers") + '</span></summary>' +
      sec(a.labware ? "Tested function" : "F1 summary of its function", "<p>" + esc(a.fn || "—") + "</p>") +
      sec("Why this verdict", a.why ? "<p>" + esc(a.why) + "</p>" : "") +
      sec("Does it open?", a.fj && a.fj[0] ? "<p>" + a.fj[1] + " of " + a.fj[0] + " moving parts opened through at least 90% of their range in F1's physics test" + (a.fj[2] > a.fj[1] ? "; " + (a.fj[2] - a.fj[1]) + " more moved partly" : "") + ".</p>" +
        '<ul class="jlist">' + a.fj_list.map(function (j) { return "<li><code>" + esc(j[0]) + "</code> " + (j[1] ? (j[2] != null ? Math.round(j[2] * 100) + "% of its range" : "moved") : '<span class="muted">no motion seen</span>') + "</li>"; }).join("") + "</ul>"
        : (a.joints ? '<p class="muted">Has moving parts, but they have not been through F1\'s physics test.</p>' : "")) +
      sec("Collision body", colTxt ? "<p>" + esc(colTxt) + (a.parts ? " Rigid bodies: " + a.parts + (a.parts === 1 ? " (everything moves as one piece)." : ".") : "") + "</p>" + (a.col ? '<p class="muted">Use <b>Model + collision</b> above to see the shapes the physics engine uses, and <b>By part</b> to see which pieces are separate bodies.</p>' : "") : "") +
      sec("Moving parts and physics", '<dl class="kv"><dt>Movable joints</dt><dd>' + (a.joints || 0) + "</dd><dt>Joints with a drive</dt><dd>" + (a.driven || 0) + "</dd><dt>Full cycles observed (contacts unverified)</dt><dd>" + (a.cycles || 0) +
        "</dd><dt>Collision shapes</dt><dd>" + (a.colliders == null ? "—" : a.colliders) + "</dd><dt>Function tests passed / failed</dt><dd>" + (a.tests[0] || 0) + " / " + (a.tests[1] || 0) + "</dd><dt>" + (a.labware ? "Simulation model mass" : "Mass") + "</dt><dd>" + esc(a.mass) + "</dd></dl>" +
        (a.confirmed ? '<p class="muted">Confirmed in scenes: ' + esc(a.confirmed) + "</p>" : "")) +
      "</details>";
  }

  /* ---------- scenes ---------- */
  var MAT = ["Ready", "Usable", "Building", "Draft", "Superseded"];
  var MAT_TIP = { Ready: "Has every instrument, moving part and piece of labware at least one experiment needs, and passes the formal stability check. Robot skills are not counted.",
                  Usable: "Passes the formal stability check; some items for its experiments are still missing.", Building: "Being built or checked; development evidence only.",
                  Draft: "An early layout that fails its checks. Kept for reference.", Superseded: "Replaced by a newer scene; kept for history." };
  var MATCLS = { Ready: "g-A", Usable: "g-B", Building: "g-D", Draft: "g-C", Superseded: "g-N" };
  function mechTxt(s) {
    if (s.mech && s.mech[2]) {
      var u = (s.mech[3] || 0) + (s.mech[4] || 0);
      return (s.mech[0] || 0) + "/" + s.mech[2] + " moving parts confirmed" + (s.mech[1] ? " (+" + s.mech[1] + " dev check)" : "") +
        (u ? " · " + u + " moved fully, contacts unverified" + (s.mech[4] ? " (" + s.mech[4] + " dev only)" : "") : "");
    }
    return s.mp && s.mp[1] ? (s.mp[0] || 0) + "/" + s.mp[1] + " moving parts confirmed" : "";
  }
  var sf = { q: "", kind: "", disc: "", origin: "", mat: "" };
  function opCount(ids) { var o = 0; ids.forEach(function (id) { var a = byA[id]; if (a && /^L[2-5]$/.test(a.lv)) o++; }); return o; }
  var SLV = [["L0", "Foundation", "A bare room, or a room built straight from a paper or a video that has not passed inspection."],
    ["L1", "Furnished for its experiments", "Instruments arranged from the experiments' needs, with a function analysis (which experiments it serves, what each one is missing)."],
    ["L2", "Physically sound", "Structure checks and the strict static-stability run pass in a formal run: nothing falls, sinks, floats or overlaps."],
    ["L3", "Operable for mobile manipulation", "Every instrument its experiments need has those operations confirmed in physics; a mobile robot can reach each station; operating one thing does not hit another."],
    ["L4", "Atomic tasks evaluated", "The atomic tasks at every station (open, close, pick, place, pour, press, …) pass repeated robot evaluation."],
    ["L5", "Closed-loop experiment", "At least one complete experiment has run end to end in this room, from plan to checked result."]];
  var SLVC = { L0: "#8a94a6", L1: "#d08700", L2: "#2f7fd8", L3: "#1f9d55", L4: "#7c4dff", L5: "#c2185b" };
  function slchip(lv) { var d = SLV.filter(function (x) { return x[0] === lv; })[0]; return lv ? '<span class="slchip" style="--c:' + SLVC[lv] + '" title="' + esc(d ? d[1] + ": " + d[2] : "") + '">' + esc(lv) + "</span>" : ""; }
  var baseRelease = window.BASE_ROOM_ACCEPTANCE;
  var layoutFollowup = window.BASE_ROOM_LAYOUT_FOLLOWUP;
  function releasedOperation(r) {
    var op = window.BASE_ROOM_OPERATION;
    if (!op || !baseRelease || op.releaseManifestSha !== baseRelease.releaseManifestSha) return null;
    var evidence = op.bySource ? op.bySource[r.sha] : op;
    return evidence && evidence.sourceSha === r.sha ? evidence : null;
  }
  function operationReplay(r) {
    var op = releasedOperation(r);
    if (!op) return "";
    return '<figure><video controls playsinline preload="none" style="max-width:100%;height:auto" poster="' +
      esc(op.poster) + '" src="' + esc(op.video) + '"></video><figcaption class="small">' +
      esc(op.caption) + ' <a href="' + esc(op.evidence) + '" download>下载测量记录</a>' +
      (op.chart ? ' · <a href="' + esc(op.chart) + '">查看校准和复核曲线</a>' : '') + '</figcaption></figure>';
  }
  function currentLayoutFollowup() {
    return layoutFollowup && baseRelease && layoutFollowup.releaseManifestSha === baseRelease.releaseManifestSha;
  }
  function defaultRoom(r) {
    return currentLayoutFollowup() && layoutFollowup.defaults && layoutFollowup.defaults.byPrimary[r.sha];
  }
  function stationRevision38(v) {
    var m = v.stationRevision38;
    if (!m) return '';
    var details = m.legs == null ? '本版没有为此房间登记移动航段。' :
      '本房 ' + m.legs + ' 条航段均通过 50 毫米静态净空检查。双臂几何复核有 ' + m.passed +
      ' 个工位的登记目标全部可达，' + m.open + ' 个工位仍有未通过目标，另有 ' + m.unassigned + ' 个工位尚无登记操作目标。';
    var physical = m.scene ? '<p>此次修订的 USD 通过 600 步 CPU 静稳检查，最大漂移 ' +
      Number(m.drift).toFixed(2) + ' 毫米。' + m.cycles + ' 个关节完成往返。正式 GPU、RTX 外观与整房签收待回执。</p><a download href="' + esc(m.scene) + '">下载本次机构复测的 USD 入口</a> · ' : '';
    var service = m.service ? '<p class="service-docks-r381">另有 ' + m.service + ' 个目标通过补充泊位的双臂几何检查，进出路线都已查验。<a href="' + esc(m.serviceFile) + '">查看泊位和往返净空</a></p>' : '';
    var shutter = m.shutter ? '<p>r38.3 功能源中的快门按钮距 E1 石英池中心 20.4 厘米。M13.1 的四次按键均停靠在 E1。<a href="' + esc(m.shutter) + '">查看位置和双臂测量</a></p>' : '';
    return '<section class="station-review-r38"><h4>历史版本 r38.3 的工位与航段复核</h4><p>' + details + '</p>' + shutter + service + (m.racks ? '<p class="thermal-racks">已用两份 USD 核对北侧工作台的试管架位置。DSC 和 TGA 的泊位、进场和返回路线均通过复测。<a href="' + esc(m.racks) + '">查看位置和净空测量</a></p>' : '') + (m.l2Positions ? '<p class="l2-positions">精密天平和 Metrohm 914 的网页位置已与两份 USD 对齐。双臂在原泊位均可及精密天平。<a href="' + esc(m.l2Positions) + '">查看双臂距离与 32 条路线</a></p>' : '') + physical +
      '<a href="' + esc(m.reach) + '">查看逐工位可达性</a> · <a href="' + esc(m.archive) + '" download>下载场景档案和测量记录</a></section>';
  }

  function integratedRoomTrial(c) {
    if (!c) return '';
    var n = c.native;
    var geometry = c.restored ? '按原位置恢复了 4 个供气面板。' :
      '已验证 ' + c.controls + ' 个新增双臂几何目标及 ' + c.primary + ' 条原登记主路线。' +
      (c.new_legs ? '另有 ' + c.new_legs + ' 条新泊位进出路线通过复测。' : '');
    if (!n) return '<details class="integrated-room-trial"><summary>整房修订候选 · 待终验</summary><p>' +
      geometry + '<a href="' + esc(c.record) + '">查看几何记录</a></p></details>';
    var photos = n.views.map(function (v) {
      var title = v.view === 'overview' ? '房间总览' : (v.view.indexOf('closeup_') === 0 ? '仪器近景' : '工作台');
      return '<li><a href="' + esc(v.photo) + '">' + title + '</a> · 亮度 ' + Number(v.median).toFixed(1) +
        '/255 · 高光 ' + Number(v.high).toFixed(2) + '% · ' + (v.photometricPass === false ? '亮度或高光未达标' : v.photometricPass ? '亮度与高光达标' : (v.passed ? '通过' : '待修正')) + (v.materialLoadFinished === false ? '，材质加载待确认' : '') + '</li>';
    }).join('');
    var failure = n.tested > n.passed ? '<p>关节复测尚有 ' + (n.tested - n.passed) +
      ' 项未通过。详见关节往返记录。</p>' : '';
    var cpu = n.cpuViews ? '<p>独立 CPU 渲染的 3 个登记机位' + (n.cpuAllPass ? '均达到' : '部分未达到') + '照明标准。<a href="' + esc(n.files['cpu-optics.json'].path) + '">查看测量</a>。</p>' : '';
    if (n.cpuViews) cpu += '<ul class="integrated-cpu-views">' + Object.entries(n.cpuViews).map(function (entry) {
      var view = entry[0], metric = entry[1];
      return '<li><a href="' + esc(metric.photo) + '">CPU ' + (view === 'overview' ? '房间总览' : view.indexOf('closeup_') === 0 ? '仪器近景' : '工作台') + '</a> · 亮度 ' + Number(metric.median).toFixed(1) + '/255</li>';
    }).join('') + '</ul>';
    var cycle = n.tested == null ? '关节往返待复测。' : '关节往返通过 ' + n.passed + '/' + n.tested + '，引擎记录 ' + n.cycleErrors + ' 项错误。';
    var prior = c.previousNative ? '<p>前一版' + (c.repairedDoor ? '冷却机柜门' : '球磨机盖') + '与压片机发生干涉。<a href="' + esc(c.previousNative) +
      '">查看原失败记录</a>。当前版调整了压片机在原台面上的位置。</p>' : '';
    if (c.previousLighting) prior = '<p>已调高现有天花线光源。<a href="' + esc(c.previousLighting) + '">查看原顶灯条件下的三张对照图</a>。</p>';
    var blocked = n.blockedValves ? '<p>按阀门实际活动件与已核对的碰撞模型测量，现有北侧台面布局无法提供满足底盘净空的阀门操作泊位。4 个阀门保留为不可达。</p>' : '';
    return '<details class="integrated-room-trial"><summary>整房修订候选 · 原生复测结果</summary><p>' +
      geometry + '</p><p>原生 CPU 物理静稳 ' + n.steps + ' 步（' + (n.rest==='PASS'?'通过':'待复核') + '），最大漂移 ' + Number(n.drift).toFixed(3) +
      ' mm，静稳测试记录 ' + n.restErrors + ' 项引擎错误。' + cycle + '正式 GPU、启动接触和整房操作待签收。</p>' + failure + prior + blocked + cpu +
      (photos ? '<p>当前版本 RTX 登记机位</p><ul class="integrated-views">' + photos + '</ul>' : '<p>当前版本的 RTX 登记机位尚待复测。</p>') + '<p><a href="' + esc(c.nativeRecord) +
      '">逐项复测记录</a>' + (n.files['cycle.json'] ? ' · <a href="' + esc(n.files['cycle.json'].path) + '">关节往返明细</a>' : '') + ' · <a href="' +
      esc(c.record) + '">几何与泊位</a> · <a download href="' + esc(c.usd) + '">下载对应 USD 入口</a></p></details>';
  }
  function sourceOperationReview(m) {
    var item = window.BASE_ROOM_LAYOUT_FOLLOWUP.defaults.operationsR384;
    var room = m && item && item.current[m.source_sha256];
    if (!room) return '';
    var route = room.baseline_count ? '底盘基准通过 ' + room.baseline_pass + '/' + room.baseline_count +
      ' 条，最小净空 ' + (1000 * room.minimum_chassis_gap_m).toFixed(2) + ' mm。' : '本房尚无登记基准航段。';
    return '<details class="r384-room" data-scene-sha="' + esc(m.source_sha256) + '"><summary>底盘与双臂任务复核</summary><p>' +
      route + (room.dual_platform ? '送验 USD 已定位两只移动 FR3 臂。' : '送验 USD 尚缺同一移动底盘的双臂构型。') +
      '本源双臂同步操作通过 ' + room.simultaneous_operations_verified + ' 项，待验目标 ' + room.targets +
      ' 个。已登记无目标工位 ' + room.no_task_targets + ' 个，登记外工位 ' + room.outside_target_register +
      ' 个。</p><a href="' + esc(item.manifest) + '">逐房交付清单</a>' +
      (m.source_sha256 === '7d2dc85f34d4405a68b44b08e2589419dd46eab3cd961cae48016e6c15793891' ?
        '<section class="l2-unload"><h4>L2 压片机卸载候选</h4><p>两次独立整房 CPU 复位均完成无载开罩回程。对已出模的惰性样片，Arm0 放至中转托座，Arm1 接到输出托座。闭合模具取片仍被柱塞和模体阻挡，待补退出环与配合数据。</p>' +
        '<p><a href="assets/base-room-acceptance/r38-4-1/l2-unload/L2_UNLOAD_REPLAY.mp4">观看两段实测轨迹</a> · <a href="assets/base-room-acceptance/r38-4-1/l2-unload/RESULT.json">复位读数</a> · <a href="assets/base-room-acceptance/r38-4-1/l2-unload/PARTS.json">设备方补件</a> · <a href="assets/base-room-acceptance/r38-4-1/l2-unload/L2_UNLOAD.zip" download>下载 L2 候选证据</a></p></section>' : '') +
      (m.source_sha256 === '32c8198419ef7c7e601fed5437596226384bc5e50f37d589fea6460d85148d45' ?
        '<p>另行提交的 L0 候选已完成持池与快门同步操作。<a class="r384-replay" href="assets/base-room-acceptance/r38-4-1/L0_SHUTTER_REPLAY.mp4">观看实测轨迹回放</a></p><p>专用泵的补充泊位已通过底盘往返和持杯转向，载物包络净空 301.11 mm。原泊位两臂的指端最低为 393.19 mm，均高于落地泵的两个控件。<a href="assets/base-room-acceptance/r38-4-1/PUMP_IK.json">查看原始泊位试验</a></p><section class="l0-pump-controls"><h4>L0 专用泵操作复核</h4><p>两次独立 CPU 复位均读回开关 20°、气镇旋钮 180° 的设备关节行程。独立抬高 700 mm 后，Arm0 托杯，Arm1 在按压阶段带动开关 0.112°，转腕时旋钮仍为 0°。双臂操作通过 0/2。主机端软管净空、实装尺寸和控件操作力待核。</p><p><a href="assets/base-room-acceptance/r38-4-1/l0-pump-controls/L0_PUMP_REPLAY.mp4">观看机械行程与指端接触回放</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-controls/RESULT.json">查看两次复位读数</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-controls/INSTALL_REQUIREMENTS.json">核对实装待件</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-controls/L0_PUMP.zip" download>下载轨迹与复跑包</a></p></section><section class="l0-pump-agent"><h4>Agent 调用专用泵控件</h4><p>F1 入口候选在原装 L0 整房完成两次独立复位。刚体读回开关 20.000°、回程 0.056°，旋钮 180.000°、回程 0.040°。错房、错控件、零位移和半程均被拒绝。电源通断、抽气及整房签收仍待验证，F1 正式入口待负责人合并。</p><p>同一手推轨迹中，原驱动转动 0.112°，释放刚度和阻尼后转到 20°，此时摇臂与机壳几何重叠 1.653 mm。原装双臂操作通过 0/2。</p><p><a href="assets/base-room-acceptance/r38-4-1/l0-pump-agent/README.md">调用用法与范围</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-agent/RESULT.json">逐项角度及失败回执</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-agent/F1_MERGE.patch" download>F1 源码补丁</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-agent/L0_PUMP_AGENT.zip" download>下载轨迹、源码与证据包</a></p></section><section class="l0-pump-robot"><h4>机器人持杯操作专用泵</h4><p>legacy_l0 专用泵抬高 700 mm 的候选在两次独立 CPU 复位中有 2/2 个控件满足持杯手部操作、撤手保持与净空条件。原落地安装的机器人仍为 0/2，F1 候选入口可调用两个机构，正式合并待资产负责人签收。L0 共 76 条航段的底盘净空均未下降。实装、供电与抽气待核，整房正式签收为 0/13。</p><p><a href="assets/base-room-acceptance/r38-4-1/l0-pump-robot/README.md">操作与复跑说明</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-robot/RESULT.json">逐项读数与净空</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-robot/F1_MERGE.patch" download>资产入口补丁</a> · <a href="assets/base-room-acceptance/r38-4-1/l0-pump-robot/L0_PUMP_ROBOT.zip" download>下载 CPU 轨迹和回执</a></p></section>' : '') + '</details>';
  }
  function submittedRoomPhysics(m, seating) {
    if (!m) return '';
    var rest = m.rest, cycles = m.cycle;
    var text = rest ? esc(rest.method) + '，最大漂移 ' + Number(rest.drift_mm).toFixed(4) +
      ' mm，限值 ' + rest.distance_threshold_mm + ' mm，' + (rest.passed ? '通过' : '未通过') +
      '。<a href="' + esc(rest.source_record.web) + '">静稳原始记录</a>。' : '静稳实测待回传。';
    text += cycles ? ' 关节往返通过 ' + cycles.passed + '/' + cycles.tested + '。<a href="' +
      esc(cycles.source_record.web) + '">关节逐项结果</a>。' : ' 关节往返实测待回传。';
    if (cycles && cycles.excluded_internal.length) text += ' 此配置未测试 ' + cycles.excluded_internal.length + ' 个内部关节。';
    var mantle = m.mantleReview ? '<p class="mantle-review">加热套登记近景隔着通风柜玻璃。柜内补拍可辨认仪器，中央亮度为 40.8/255，偏暗。' +
      '<a href="' + esc(m.mantleReview.photo) + '">柜内补拍（' + esc(m.mantleReview.backend) + '）</a> · <a href="' +
      esc(m.mantleReview.originalCPU) + '">同一渲染器的原机位</a> · <a href="' + esc(m.mantleReview.record) + '">视线核对记录</a>。</p>' : '';
    var repair = '';
    if (m.repair || m.candidateRepair) {
      var r = m.repair || m.candidateRepair;
      var link = (url, label) => '<a href="' + esc(url) + '">' + label + '</a>';
      var photos = r.views.map(v => '<li>' + link(v.photo, v.view.indexOf('station_') === 0 ? '工位' : v.view === 'overview' ? '总览' : '近景') +
        ' · 两次亮度 ' + Number(v.first).toFixed(1) + '、' + Number(v.median).toFixed(1) + '/255 · 高光 ' + Number(v.high).toFixed(2) +
        '% · ' + (v.passed ? '亮度与高光达标' : '亮度或高光未达标') + (v.materialReady ? '' : '，材质加载待确认') + '</li>').join('');
      repair = '<p class="equipment-review"><strong>' + esc(r.title) + '</strong> · ' + esc(r.description) +
        (r.addedJoints ? '。配件共有 ' + r.addedJoints + ' 个活动关节。' : '') + (m.candidateRepair && r.addedJoints ? '当前送验入口尚缺这些配件。' : '') + ' ' + link(r.report,'变更与版本记录') + ' · ' + link(r.usd,'下载此修订版 USD') + '</p>' +
        (photos ? '<p>该修订版的 RTX 登记机位</p><ul class="revised-native-views">' + photos + '</ul>' : '<p>该修订版的 RTX 登记机位待测。</p>') +
        (r.cpuViews.length ? '<p>CPU 独立测量 · ' + r.cpuViews.map(v => link(v.photo, esc(v.view) + ' ' + Number(v.median).toFixed(1))).join(' · ') + '</p>' : '');
    }
    if (seating) {
      var describe = (label, x) => x.length ? ' ' + label + ' 登记机位通过 ' + x.filter(v => v.passed).length + '/' + x.length +
        '。' + x.map(v => '<a href="' + esc(v.photo) + '">' + (v.view === 'overview' ? '总览' : v.view.indexOf('closeup_') === 0 ? '近景' : '工位') + '</a>').join(' · ') + '。' : ' ' + label + ' 机位待测。';
      repair = '<p>' + (seating.current ? '本次送验的水分室摆放修订版' : '另有水分室摆放修订版') + '将 3 件器皿各下移 0.5 mm，600 步最大漂移降至 ' +
        Number(seating.drift_mm).toFixed(4) + ' mm，关节往返通过 ' + seating.joint_counts.PASS + '/' +
        seating.jointTested + '。' + describe('CPU', seating.cpuViews) + describe('RTX', seating.nativeViews) +
        ' <a href="' + esc(seating.record) + '">修订版复测</a> · <a href="' + esc(seating.usd) + '">对应 USD</a>。</p>';
    }
    return '<details class="submitted-physics"><summary>送验版本的机构与静稳实测</summary><p>' + text +
      ' 整房正式签收待回传。</p><p>用例 <code>' + esc(m.case_id) + '</code> · <a data-submitted-usd download href="' + esc(m.usd) + '">下载本房送验 USD</a></p>' + repair + mantle + '</details>';
  }
  function thermalOutletInfo(c) {
    if (!c) return '';
    return '<p class="thermal-outlet-repair">默认 USD 缺少 4 个已登记供气面板。恢复版已按原始布局核对位置及 4 个阀门关节，机器人操作仍待验收。' +
      '<a href="' + esc(c.record) + '">查看三份源模型的比对</a> · <a href="' + esc(c.proof) +
      '">查看恢复结果</a> · <a href="' + esc(c.usd) + '" download>下载恢复版 USD 入口</a></p>';
  }
  function verifiedSurveyCandidate(c) {
    if (!c) return '';
    var rows = c.views.map(function (v) {
      var title = v.view === 'overview' ? '房间总览' : (v.view.indexOf('closeup_') === 0 ? '仪器近景' : '工作台');
      return '<li><a href="' + esc(v.photo) + '">' + title + '</a> · 中央亮度 ' +
        Number(v.median).toFixed(1) + '/255 · 高光 ' + Number(v.high).toFixed(2) + '%</li>';
    }).join('');
    return '<details class="verified-survey-candidate" open><summary>' + (c.type === 'housing_texture_addressing' ? '仪器外壳纹理修订版' : '顶灯修订版') + ' · 全部登记机位通过照明复测</summary>' +
      '<p>' + (c.type === 'housing_texture_addressing' ? '外壳与上盖现按原始贴图边缘颜色显示，保留原有标识和顶灯。' : '') + '已按固定曝光完成 RTX 与 CPU 两组测量，整房验收待签收。</p><ul>' + rows +
      '</ul><p><a href="' + esc(c.usd) + '" download>下载修订版 USD 入口</a> · <a href="' +
      esc(c.record) + '">查看逐机位测量与源哈希</a></p></details>';
  }
  function nativeSurveyDetails(views) {
    if (!views || !views.length) return '';
    var rows = views.map(function (v) {
      var title = v.view === 'overview' ? '房间总览' : (v.view.indexOf('closeup_') === 0 ? '仪器近景' : '工作台');
      return '<li><a href="' + esc(v.photo) + '">' + title + '</a> · 中央亮度 ' +
        Number(v.median).toFixed(1) + '/255 · 高光 ' + Number(v.high).toFixed(2) + '% · ' +
        (v.passed ? '通过' : '待修正') + '</li>';
    }).join('');
    return '<details class="native-survey"><summary>查看默认版全部登记机位（' + views.length +
      '）</summary><ul>' + rows + '</ul></details>';
  }
  function currentRtxOverview(v) {
    var p = v.currentRtxOverview;
    if (!p) return '';
    return '<section class="native-rtx-overview"><h4>发布版 RTX 全景渲染</h4><a href="' +
      esc(p.photo) + '" target="_blank" rel="noopener"><img src="' + esc(p.photo) +
      '" loading="lazy" style="max-width:100%;height:auto" alt="此房间的 RTX 总览照明复核图"></a><p>固定总览机位，1920 × 1080。中央区域亮度中位数 ' +
      Number(p.median).toFixed(1) + '/255，高光像素占 ' + p.hiPercent + '%。' + (p.hiPercent >= 3 ? '高光超过 3% 上限，外观复核仍有缺口。' : '') + (p.median < 65 ? '中央亮度低于 65/255 参考线。' : '') + (p.warnings ? '渲染器报告 ' + p.warnings + ' 处材质绑定问题。' : '') + '外观负责人待签收。<a href="' +
      esc(p.record) + '">核对图像、相机和源版本记录</a></p>' + (p.materialRepair ?
      '<p class="native-material-repair">磷酸盐室候选版已修复 4 处引用，同机位复拍未再报告这些材质问题。候选版待签收。' +
      '<a href="' + esc(p.materialRepair.photo) + '">查看复拍</a> · <a href="' + esc(p.materialRepair.record) + '">核对修复</a> · ' +
      '<a href="' + esc(p.materialRepair.usd) + '" download>下载候选 USD</a></p>' : '') + (p.cellTrial ?
      '<p class="native-cell-light">已用总览、工作台和仪器近景复测顶灯。候选版总览高光占 ' +
      Number(p.cellTrial.high).toFixed(2) + '%。' + (p.cellTrial.passed ? '三个机位均通过亮度及高光检查，候选版待签收。' : '候选版仍有机位高光超标。') +
      '<a href="' + esc(p.cellTrial.photo) + '">查看候选版总览</a> · <a href="' + esc(p.cellTrial.record) + '">查看三机位测量</a>' +
      (p.cellTrial.usd ? ' · <a href="' + esc(p.cellTrial.bench) + '">工作台</a> · <a href="' + esc(p.cellTrial.close) +
      '">仪器近景</a> · <a href="' + esc(p.cellTrial.usd) + '" download>下载复测版 USD</a>' : '') + '</p>' : '') + nativeSurveyDetails(p.nativeSurvey) + verifiedSurveyCandidate(p.verifiedSurveyCandidate) + thermalOutletInfo(p.outletRestore) + integratedRoomTrial(p.integratedTrial) + submittedRoomPhysics(p.submittedPhysics, p.seatingCandidate) + '</section>';
  }

  function defaultRoomDetails(r) {
    var v = defaultRoom(r);
    if (!v) return "";
    var review = v.review;
    var evidence = review ? '<p class="default-evidence">已核验 ' + review.still_views + ' 个静帧机位和 ' + review.walk_keys +
      ' 个漫游关键机位。' + (review.points ? '启动前三步记录到 ' + review.points.toLocaleString() + ' 个接触点。' :
      '启动前三步未报告带测量点的接触。') + (review.below_minus_1mm ? '有 ' + review.below_minus_1mm +
      ' 对碰撞体的间距低于 −1 mm，其中 ' + review.fixed_below_minus_1mm + ' 对存在固定关节连接，待正式裁定。' : '') +
      ' <a href="' + esc(review.record) + '">本版相机与接触记录</a></p>' : '';
    var route = v.experimentRouting;
    var coverage = layoutFollowup.defaults.primaryExperimentCoverage;
    var admission = layoutFollowup.defaults.experimentAdmission;
    var admissionEvidence = route && admission ? '<p class="experiment-admission">实验准入表将此房间列为 ' +
      route.admissionCandidates + ' 个实验的候选场景。' +
      (route.movedIn.length ? '其中 ' + esc(route.movedIn.join('、')) + ' 的 Step 3 主场景在其他房间。' : '') +
      (route.movedOut.length ? '本房间原交接的 ' + esc(route.movedOut.join('、')) + ' 在准入表中另列候选房间。' : '') +
      ' <a href="' + esc(admission.record) + '">核对两份记录</a></p>' : '';
    var routeEvidence = route && coverage ? '<p class="experiment-routing">' + (route.methods ?
      'Step 3 v4 的 ' + route.methods + ' 份实验交接单以此房间为主场景，当前可正式派发 ' + route.dispatchable + ' 份。' :
      'Step 3 v4 仍缺以此房间为主场景的实验交接单。') +
      ' <a href="' + esc(coverage.record) + '">逐房实验登记</a></p>' : '';
    var light = v.ceilingLighting, program = layoutFollowup.defaults.ceilingLighting;
    var lighting = light && program ? '<section class="ceiling-lighting"><h4>操作区照明</h4><p>' +
      (light.count ? '已在天花板安装 ' + light.count + ' 条线形灯。' : '保留现有顶灯。') +
      '已按发布版 USD 的世界坐标复测照明。' + (light.dark.length ? '画面中央仍偏暗的机位有 ' + esc(light.dark.join('、')) + '，待 RTX 复核。' : '') +
      '正式 RTX 外观待签收。<a href="' + esc(light.formalUrl) + '">复验 ' + esc(light.requestId) + '</a>。</p><img loading="lazy" style="max-width:100%;height:auto" src="' +
      esc(light.image) + '" alt="房间全景及工作区照明的 CPU 渲染检查"><p><a href="' + esc(light.root) +
      '" download>下载此房当前照明场景 USD</a> · <a href="' + esc(program.index) + '">逐房亮度测量</a> · <a href="' + esc(light.raw) + '" download>下载线性 EXR 原图</a> · <a href="' + esc(program.capture) +
      '" download>下载全部房间 RTX 拍摄包</a></p></section>' : '';
    var enrich = v.roomEnrichment;
    var enrichmentDetails = enrich ? '<section class="room-enrichment"><h4>场景功能补齐与全量仪器操作验收（CPU）</h4><p>' +
      esc(enrich.summary) + '</p><p>全量非机械臂仪器关节开合测试 <b>' + enrich.jointsPassed + '/' + enrich.jointsTotal +
      '</b> 通过（0 失败、0 跳过、0 PhysX 报错、0 外部穿透），新版布局安全规则 ' + enrich.layoutPassed + '/' + enrich.layoutPassed +
      ' 通过。</p><p><a href="' + esc(enrich.cyclesRecord) + '">本房全量关节开合逐项记录</a> · <a href="' +
      esc(enrich.layoutPlan) + '">新版布局图</a> · <a href="' + esc(enrich.layoutRecord) + '">布局核查结果</a> · <a href="' +
      esc(enrich.cyclesIndex) + '">8 间全量操作汇总</a></p></section>' : '';
    var motion = v.motionAudit;
    var motionDetails = motion ? '<section class="room-motion"><h4>整房静稳预检（CPU）</h4><p>' + esc(motion.summary) +
      '</p><p>' + esc(motion.contacts) + '</p><p><a href="' + esc(motion.record) + '">本房逐项结果</a> · <a href="' +
      esc(motion.archive) + '" download>刚体轨迹与启动接触记录</a>' + (motion.contactReview ? ' · <a href="' + esc(motion.contactReview) + '">5 对碰撞体的固定关节与接触点</a>' : '') + ' · <a href="' + esc(motion.index) + '">13 间预检汇总</a></p></section>' : '';
    var corner = v.cornerClearance;
    var cornerDetails = corner ? '<section class="corner-clearance"><h4>当前版本的 E1 往返与 S4 转弯净空</h4><p>' + esc(corner.summary) +
      '</p><video controls playsinline preload="none" style="width:100%;max-width:860px" src="' + esc(corner.video) + '" poster="' + esc(corner.poster) +
      '"></video><p><a href="' + esc(corner.record) + '">路线分段与净空复测结果</a> · <a href="' + esc(corner.archive) +
      '" download>下载本次轮驱轨迹与控制参数</a></p></section>' : '';
    if (light && light.viewRecord) {
      lighting += '<p><a href="' + esc(light.viewRecord) + '">本房相机、曝光与逐机位测量</a></p>';
    }
    if (light && light.repeatAudit) {
      var repeatLight = light.repeatAudit;
      lighting += '<p class="lighting-repeat">' + esc(repeatLight.summary) + ' <a href="' + esc(repeatLight.record) +
        '">机位亮度与补光对比</a> · <a href="' + esc(repeatLight.archive) + '" download>下载线性 EXR 画面</a></p>';
    }
    var registered = v.registeredBerth;
    var longRoute = registered ? '<section class="registered-berth"><h4>E1 登记泊位往返历史测量</h4><p>' + esc(registered.summary) +
      '</p><img loading="lazy" style="max-width:100%;height:auto" src="' + esc(registered.figure) + '" alt="登记路线与实测底盘轨迹，首个转弯的放大图含 20 毫米位置限值">' +
      '<video controls playsinline preload="none" style="display:block;width:100%;max-width:860px" aria-label="l2 底盘俯视轨迹回放" src="' + esc(registered.video) + '"></video>' +
      '<p><a href="' + esc(registered.record) + '">逐段误差与停机记录</a> · <a href="' + esc(registered.archive) +
      '" download>下载原生轨迹</a> · <a href="' + esc(registered.prior) + '">上一版转向测量</a> · <a href="' + esc(registered.priorArchive) + '" download>上一版原始轨迹</a></p></section>' : '';
    var hw = v.accessories;
    var accessoryNote = hw ? '<p class="room-accessories">房间已确认配有' + esc(hw.names.join('、')) +
      '。对应的 ' + hw.names.length + ' 项软件接口检查已通过。 <a href="' + esc(hw.record) + '">设备配置与操作记录</a></p>' : '';
    var berth = v.berth, berthSet = layoutFollowup.defaults.berths;
    var berthReview = berth && berthSet ? '<p class="berth-review">' + (berth.registered ?
      berth.registered + ' 个登记泊位已在本版场景复核。参考底盘在 ' + berth.endpoint + ' 个终点有净空，沿原方向直线驶入 1 米时有 ' +
      berth.approach + ' 条通路通过包络检查。' + (berth.alternatives ? '另有 ' + berth.alternatives + ' 个偏移候选点待实测。' : '') :
      '交接档案没有移动底盘泊位。') + ' <a href="' + esc(berthSet.archive) + '" download>下载坐标与障碍物记录</a></p>' : '';
    var wheel = v.wheelRoute;
    var wheelRoute = wheel ? '<section class="wheel-route"><h4>E1 工位驶离、返回与取杯</h4><video controls playsinline preload="none" ' +
      'style="max-width:100%;height:auto" src="' + esc(wheel.video) + '" poster="' + esc(wheel.poster) + '"></video><p>' + esc(wheel.caption) +
      '</p><p><a href="' + esc(wheel.record) + '">行驶、停靠与抓取结果</a> · <a href="' + esc(wheel.archive) +
      '" download>下载逐步轨迹和接触记录</a></p></section>' : '';
    var tare = v.tare;
    var replay = tare ? '<figure class="tare-replay"><video controls preload="none" style="max-width:100%;height:auto" src="' +
      esc(tare.video) + '" poster="' + esc(tare.poster) + '"></video><figcaption>实体去皮键复测。校准后，两次复测的按键峰值行程均为 ' +
      tare.strokeMm + ' mm。两次试验中，500 g 参考砝码均保持在盘上，稳定净示值从 500.0 g 变为 0.0 g。悬停对照保持 500.0 g。' +
      '</figcaption></figure>' +
      '<p><a href="' + esc(tare.record) + '">按键、示值与对照结果</a> · <a href="' + esc(tare.archive) +
      '" download>下载物理测量</a> · <a href="' + esc(tare.request) + '">正式 GPU 申请</a></p>' : '';
    var vessel = v.vessel;
    var vesselTrial = vessel ? '<section class="vessel-trial"><h4>100 mL 空烧杯取放与去皮</h4>' +
      '<figure><video controls playsinline preload="none" style="max-width:100%;height:auto" src="' + esc(vessel.video) +
      '" poster="' + esc(vessel.poster) + '"></video><figcaption>机器人将登记空杯放到秤盘。夹持时两指与手部均有接触。独立取放试验中，空杯抬高 ' +
      vessel.liftMm + ' mm，杯心距盘心 ' + vessel.centerMm + ' mm。两次实体按键均将稳定净示值从 100.0 g 归零。' +
      '悬停对照保持 100.0 g。实验仍待验证防风门、样品转移及获准技能的整套执行。</figcaption></figure>' +
      '<p><a href="' + esc(vessel.record) + '">示值、接触与对照记录</a> · <a href="' + esc(vessel.fixture) +
      '" download>实验用空杯场景根层</a> · <a href="' + esc(vessel.archive) + '" download>下载原生物理测量</a></p></section>' : '';
    var trial = v.legacyTrial;
    var legacyTrial = trial ? '<section class="legacy-manipulation"><h4>' + esc(trial.title) + '</h4>' +
      (trial.video ? '<video playsinline controls preload="none" style="max-width:100%;height:auto" src="' + esc(trial.video) +
        '" poster="' + esc(trial.poster) + '"></video>' : '') + '<p>' + esc(trial.caption) + '</p><p><a href="' +
      esc(trial.record) + '">查看结果与对照</a> · <a href="' + esc(trial.archive) +
      '" download>下载原生测量</a>' + (trial.previous ? ' · <a href="' + esc(trial.previous.record) +
        '">修正前的停靠测量</a> · <a href="' + esc(trial.previous.video) + '">查看修正前回放</a>' : '') + '</p></section>' : '';
    return '<section class="dsec default-room" style="min-width:0;max-width:min(100%,calc(100vw - 44px));overflow-wrap:anywhere"><h3>当前场景与验收</h3>' + sourceOperationReview(v.currentRtxOverview && v.currentRtxOverview.submittedPhysics) + stationRevision38(v) + currentRtxOverview(v) + lighting + enrichmentDetails + motionDetails + '<p>物理基线布局通过 ' + v.layout +
      ' 项，原生关节往返通过 ' + v.joints + '/' + v.joints + '。项目 G4 通过，' + v.human + ' 项指定为人工执行。</p>' +
      '<p>RTX 外观待签收，正式 GPU 申请 <code>' + esc(light ? light.requestId : v.request) + '</code> 待回执。' +
      (v.replay ? '已有部分操作回放，整房代表实验待验。' : '整房代表实验待验。') +
      '</p>' + evidence + routeEvidence + admissionEvidence + accessoryNote + '<p class="small">场景 SHA-256 <code>' + esc(v.sha) + '</code></p><p><a href="' + esc(v.root) +
      '" download>下载已登记的物理基线 USD</a> · <a href="' + esc(layoutFollowup.defaults.archive) +
      '" download>13 间默认场景与验收记录</a></p>' + cornerDetails + longRoute + berthReview + replay + vesselTrial + legacyTrial + wheelRoute + '</section>';
  }
  function mechanismRepairDetails(r) {
    if (!currentLayoutFollowup() || !layoutFollowup.mechanismRepairs) return "";
    var group = layoutFollowup.mechanismRepairs, revision = layoutFollowup.bySource[r.sha];
    var rows = group.bySource[revision ? revision.sha : r.sha];
    if (!rows) return "";
    var modes = {catalog: '默认配置', recipe118: '历史任务入口', development: '先前开发版', clamp: '夹具修正后的默认配置'};
    return '<details class="mechanism-repairs"><summary>机械修正版及复测结果</summary>' + rows.map(function(row) {
      var note = row.mode === 'clamp' ? '整房往返复测两次，芯片夹具两次均达到 37.34 mm，通过下限为 36.86 mm，回程残差为零。该版本已申请正式 GPU 复验。' :
        row.mode === 'development' ? '收集器 Y 轴和隔离手柄已通过。芯片夹具达到 34.36 mm，通过区间为 36.86–40.74 mm。' :
        row.mode === 'recipe118' ? '衍射仪门实际开合通过。项目 G4 仍有 1 个门角度操作待绑定。' :
        '已提交该版本的正式 GPU 复验，等待通道回执。';
      return '<p><b>' + esc(modes[row.mode]) + '</b> · 原生关节往返 ' + row.passed + '/' + row.joints +
        ' 通过，布局通过 ' + row.layout + ' 项。项目 G4 ' + (row.G4 === 'PASS' ? '通过' : '待补验') + '。' + note +
        '</p><p class="muted small">版本 <code>' + esc(row.sha) + '</code></p><p><a href="' + esc(row.root) +
        '" download>下载此配置 USD 根层</a> · <a href="' + esc(row.details) + '">逐项机械测量</a>' +
        (row.mode === 'catalog' || row.request ? ' · <a href="' + esc(row.request || group.request) + '">正式复验申请</a>' : '') + '</p>';
    }).join('') + '</details>';
  }
  function operationRecheckDetails(r) {
    if (!currentLayoutFollowup() || !layoutFollowup.operationRecheck) return "";
    var revision = layoutFollowup.bySource[r.sha];
    var sha = revision ? revision.sha : r.sha;
    var row = layoutFollowup.operationRecheck.bySource[sha];
    if (!row) return "";
    var counts = row.counts;
    var reach = row.reach_rows ? '<p>涉及机器人可达性的 ' + row.reach_rows + ' 项中，' +
      row.geometric_ik + ' 项在该版本上复核了末端位置和方向，' + row.additional_geometry_pending +
      ' 项仍缺几何证据。已复核项中，' + (counts.authored_fixed || 0) + ' 项使用原位固定臂，' +
      (counts.chassis_route_and_ik || 0) + ' 项通过移动底盘全程净空检查，' + (counts.chassis_endpoint_and_ik || 0) +
      ' 项仅确认停靠位置的底盘净空。</p>' : '';
    var extras = row.optional_joint_failures ? '<p>整房巡检另有 ' + row.optional_joint_failures +
      ' 个清单外关节未通过，具体部件和原因见记录。</p>' : '';
    return '<details class="operation-recheck"><summary>该版本的 G4 仪器操作复验</summary><p>按项目 G4 规则通过。' +
      row.required + ' 项必检操作中，' + row.passed + ' 项有通过证据，' + row.human + ' 项指定由人工执行。整房原生回程测试覆盖 ' +
      row.native_joints + ' 个关节。</p>' + reach + extras +
      '<p>机器人实际抓取、载荷转移和完整实验另按 G5 记录。</p><p class="muted small">复验版本 <code>' +
      esc(sha) + '</code></p><p><a href="' + esc(row.record) + '">逐项结果与未通过部件</a></p></details>';
  }
  function measuredStartupDetails(r) {
    if (!currentLayoutFollowup() || !layoutFollowup.measuredStartup) return "";
    var revision = layoutFollowup.bySource[r.sha];
    var pin = revision ? revision.sha : r.sha;
    var item = layoutFollowup.measuredStartup.bySource[pin];
    if (!item) return "";
    var contact = item.points ? "前三步记录 " + item.points.toLocaleString("zh-CN") + " 个接触点，" +
      item.pairs.toLocaleString("zh-CN") + " 对碰撞体。最小有符号间距 " + (item.minimum_m * 1000).toFixed(4) + " mm。" :
      "前三步没有带点的 SDK 接触报告，仍待正式裁定。";
    if (item.below_minus_1mm) contact += "低于 −1 mm 的 " + item.below_minus_1mm + " 对均位于 HX204 内部，已附固定关节路径。";
    var correction = item.comparison ? ' · <a href="' + esc(item.comparison) + '">相机遮挡对照</a>' : '';
    return '<details class="measured-startup"><summary>布局通过版的启动间距与验收相机</summary><p>' + esc(contact) +
      '</p><p>' + esc(item.camera_views) + ' 个静帧机位、' + esc(item.walkthrough_keyframes) +
      ' 个漫游关键机位已按该版本复核。RTX 成片和外观签收待验。</p><p class="muted small">测量版本 <code>' +
      esc(pin) + '</code></p><p><a href="' + esc(item.details) + '">逐房测量与相机记录</a>' + correction + '</p></details>';
  }
  function layoutFollowupDetails(r) {
    if (!currentLayoutFollowup()) return "";
    var record = layoutFollowup.bySource[r.sha];
    if (!record) return "";
    var links = '<a href="' + esc(record.evidence) + '" download>下载复核记录</a>';
    if (record.plan) links += ' · <a href="' + esc(record.plan) + '">查看候选平面图</a>';
    if (record.native) links += ' · <a href="' + esc(record.native) + '" download>下载修正版 USD</a>';
    var requestLink = record.request || layoutFollowup.request;
    var requestId = record.requestId || layoutFollowup.requestId;
    if (requestLink) links += ' · <a href="' + esc(requestLink) + '">正式 GPU 复验申请 ' + esc(requestId) + '</a>';
    if (record.clearance) links += ' · <a href="' + esc(record.clearance) + '">查看通风柜净空对照</a>';
    var media = record.video ? '<figure style="margin:0.8em 0"><video controls preload="none" style="width:100%;max-width:42rem" poster="' +
      esc(record.poster) + '" src="' + esc(record.video) + '"></video><figcaption>修正版原生物理轨迹回放（加速播放）</figcaption></figure>' : '';
    return '<section class="small"><p><b>' + esc(record.label) + '</b>　' + esc(record.text) + '</p>' +
      (record.sha ? '<p class="muted">修正版 SHA-256 <code>' + esc(record.sha) + '</code></p>' : '') +
      '<p>' + links + '</p>' + media + '</section>';
  }
  function isBaseLab(s) {
    if (baseRelease) return Object.prototype.hasOwnProperty.call(baseRelease.rooms, s.id);
    return s.kind === "Room" && (s.origin === "Hand-built" || s.origin === "Rebuilt") && s.mat !== "Draft" && s.mat !== "Superseded";
  }
  function gate(ok, txt, tip) { return '<span class="gate ' + ok + '" title="' + esc(tip || "") + '">' + esc(txt) + "</span>"; }
  // step1's acceptance report (G1–G5) uses these status words
  var GW = { pass: ["ok", "Passed"], pass_dev: ["part", "Passed (dev only)"], review: ["wait", "Your review"], open: ["no", "Open"], fail: ["no", "Failed"],
    ready: ["part", "Ready to demo"], demonstrated: ["ok", "Demonstrated"] };
  var GATES = [["G1", "Structure"], ["G2", "Appearance"], ["G3", "Stability"], ["G4", "Moving parts"], ["G5", "Experiments"]];
  function g3Text(a) {
    var d = a[2];
    return (a[1] ? "Formal run: " + a[1] + "." : "") + (d ? " With the new look, dev machine: " + d.steps + " steps, " + d.dynamic_bodies + " loose objects, peak drift " + d.peak_drift_mm + " mm / " + d.peak_rotation_deg + "°, " + d.engine_errors + " engine errors." : "");
  }
  function g4Text(a) { return a[2] + " of " + a[1] + " confirmed in a formal run, " + a[3] + " on the dev machine with a contact probe. " + (a[4] || ""); }
  function g5Text(a) {
    return (a[0] === "demonstrated" ? "A robot has completed an operation here in physics. " : "No robot operation demonstrated yet (needed to pass). ") +
      (a[3] && a[3].length ? "Ready to demonstrate: " + a[3].join("; ") + ". " : "") +
      (a[4] && a[4].length ? "Candidates: " + a[4].map(function (c) { return c[0] + (c[1].length ? " (blocked: " + c[1].join("; ") + ")" : ""); }).join(" | ") + ". " : "") +
      (a[2].length ? "Closest experiments: " + a[2].join("; ") : "");
  }
  function startupEvidence(r) {
    var set = window.BASE_ROOM_STARTUP;
    return set && baseRelease && set.releaseManifestSha === baseRelease.releaseManifestSha ? set.bySource[r.sha] : null;
  }
  function releaseCameraViews(r) {
    var row = startupEvidence(r);
    if (!row || !row.views) return "";
    var images = row.views.map(function (v) {
      var label = v.id === "overview" ? "房间全景" : "工位视角";
      return '<figure style="margin:0.6em 0"><a href="' + esc(v.src) + '"><img loading="lazy" style="max-width:100%;height:auto" src="' +
        esc(v.src) + '" alt="' + label + '"></a><figcaption>' + label + '</figcaption></figure>';
    });
    return '<p class="small"><a href="' + esc(row.native) + '" download>下载本房间的 USD 根层</a>　使用 Isaac Sim 打开，需挂载项目共享盘。</p>' +
      '<details><summary>查看当前发布版本的两张几何预览</summary>' + images.join("") + '</details>';
  }
  function startupDetails(r) {
    var row = startupEvidence(r);
    if (!row) return "";
    var set = window.BASE_ROOM_STARTUP;
    var note = row.complete ? "开发机跟踪了 " + row.bodies + " 个指定刚体，启动前三步记录到 " + row.pairs + " 对带接触点的碰撞体，其中 " + row.matched + " 对在正式申请的复核清单中。" + (row.steps === 660 ? "本次全室运行共 660 步。" : "本次启动专项运行共 3 步。")
      : "本版的开发机复测尚缺完整的前三步接触记录。";
    if (row.witnesses) note += "静态几何检查检出的 " + row.witnesses + " 对相交中，有 " + row.reportedWitnesses + " 对在启动时报告了接触点。";
    return '<p class="small"><b>启动接触复测</b>　' + esc(note) + '正式裁定待回执。 <a href="' + esc(set.report) +
      '">逐房记录</a> · <a href="' + esc(set.archive) + '" download>下载原始接触包</a></p>';
  }
  function releaseChecks(r) {
    var layout = r.layoutIssues.length, operation = releasedOperation(r);
    return [
      [layout ? "wait" : "part", layout ? layout + " 项布局待复核" : "结构预检完成",
        r.layers + " 个依赖层、" + r.assets + " 个外部文件均已解析。布局规则通过 " + r.layoutPass + " 项。" + (layout ? "复核项包括 " + r.layoutIssues.map(function (x) { return x.rule.split("_")[0]; }).join("、") + "。" : "")],
      ["wait", "待签收", "本版已提供同机位几何预览。" + (r.fixed ? "已恢复 " + r.fixed + " 处移动平台材质绑定。" : "") + "待原生 RTX 彩图与逐房签收。"],
      ["wait", "已申请 · 待回执", "正式请求 " + baseRelease.formalRequest.id + "，已提交排期。CPU 预检 " + r.steps + " 步，跟踪 " + r.bodies + " 个动态刚体，峰值位移 " + r.driftMm + " mm。原始 L0 为 " + r.rawL0 + "，日志有 " + r.engineErrors + " 条引擎错误。待正式运行并裁定启动接触。"],
      ["ok", "通过 · " + r.passed + " 项", r.passed + " 项有通过证据，" + r.manual + " 项由人工执行。"],
      operation ? ["part", operation.status || "已演示抓放 · 整房实验待验", operation.description] : ["no", "待演示", "待当前版本的绑定实验、技能运行日志和视频。" + r.g5Note]
    ];
  }
  function releaseSummary(rooms) {
    var passed = 0, manual = 0, layoutRooms = 0, issues = 0, demonstrations = 0, startups = 0;
    rooms.forEach(function (s) {
      var r = baseRelease.rooms[s.id];
      passed += r.passed; manual += r.manual;
      if (releasedOperation(r)) demonstrations++;
      var startup = startupEvidence(r);
      if (startup && startup.complete) startups++;
      if (r.layoutIssues.length) layoutRooms++;
      issues += r.layoutIssues.length;
    });
    var defaults = currentLayoutFollowup() && layoutFollowup.defaults;
    var summary = defaults ? '<p class="default-summary"><b>13 间默认场景已上线，整房终验 0/13</b>。物理基线的布局和项目 G4 均为 13/13，' +
      defaults.totals.native_joints_passed.toLocaleString() + ' 个活动关节全部通过往返测试。当前默认版本中已有 ' + Object.values(defaults.byPrimary).filter(function(v){ return v.replay; }).length + ' 间有机器人操作回放。' +
      '<a href="' + esc(defaults.archive) + '" download>下载 13 间默认场景与验收记录</a> · <a href="' +
      esc(defaults.index) + '">查看物理基线版本与申请编号</a>' +
      (defaults.stationRevision38 ? '。r38.3 的 12 间有登记路线的房间共 259 条航段，全部通过 50 毫米静态净空检查。另有 11 个目标在 10 个不同的补充泊位通过检查，按目标核实了 22 次进出路线。266 个双臂目标已有 250 个通过几何复核，仍有 16 个待解决。' +
        '<a href="' + esc(defaults.stationRevision38.rooms) + '">逐房结果</a> · <a href="' + esc(defaults.stationRevision38.openTargets) +
        '">双臂未通过目标</a> · <a href="' + esc(defaults.stationRevision38.record) + '">航段前后对照</a>' : '') +
      (defaults.currentRtxOverview ? '。当前发布版已有 ' + defaults.currentRtxOverview.rooms + '/13 间的 RTX 总览照片，' + defaults.currentRtxOverview.median_pass + ' 个总览机位通过中央亮度检查，' + defaults.currentRtxOverview.highlights_pass + ' 个通过高光检查。<a href="' + esc(defaults.currentRtxOverview.record) + '">查看 RTX 测量</a>' : '') +
      (defaults.currentRtxOverview && defaults.currentRtxOverview.verifiedCellCandidate ? '。细胞培养室调灯版的总览、工作台、仪器近景均已通过亮度和高光复测，已送签收。<a href="' + esc(defaults.currentRtxOverview.verifiedCellCandidate) + '">查看复测记录</a>' : '') +
      (defaults.currentRtxOverview && defaults.currentRtxOverview.surveySummary ?
        '。默认版的 38 个登记机位已全部完成 RTX 实测，其中 ' + defaults.currentRtxOverview.surveySummary.passing +
        ' 个同时满足亮度和高光要求，' + defaults.currentRtxOverview.surveySummary.rooms +
        ' 间房的登记机位全部通过这两项检查。<a href="' + esc(defaults.currentRtxOverview.surveySummary.csv) +
        '">下载逐机位复核表</a>' : '') +
      (defaults.currentRtxOverview && defaults.currentRtxOverview.surveySummary && defaults.currentRtxOverview.surveySummary.corrected ?
        '。此前照明专项按 7 间默认版和 6 间照明修订版测得，达到亮度及高光要求的机位共 ' +
        defaults.currentRtxOverview.surveySummary.corrected.views + '/38 个，' + defaults.currentRtxOverview.surveySummary.corrected.rooms +
        '/13 间房的全部机位均通过。本轮整房修订使用各房间卡列出的新源与复测图片。' : '') +
      (defaults.operationsR384 ? '。<span class="r384-delivery">r38.4.1 底盘基准 259/259 条、补充支线 42/42 条通过。送验源双臂同步操作通过 0 项，L0 修复候选通过 1 项。29 个已登记工位无任务目标，另有 13 个工位待登记。' +
        '<a href="' + esc(defaults.operationsR384.profile) + '">房间配置</a> · <a href="' + esc(defaults.operationsR384.manifest) +
        '">版本与验收清单</a> · <a href="' + esc(defaults.operationsR384.bundle) + '" download>下载双臂与路线交接包</a> · <a href="assets/base-room-acceptance/r38-4-1/ORIGINAL_28.csv">原 28 项逐目标结果</a></span>' : '') +
      '。<a href="assets/base-room-acceptance/r38-light-fixes/ROOM_STATUS.csv" download>13 间逐房验收状态表</a> · <a class="appearance-book" href="assets/base-room-acceptance/r38-light-fixes/ROOM_APPEARANCE.pdf" download>13 间外观送审册（38 个登记机位）</a> · <a href="assets/base-room-acceptance/r38-light-fixes/ROOM_PHYSICS.csv" download>逐房物理测量与限值</a> · <a href="assets/base-room-acceptance/r38-light-fixes/FORMAL_CASES.csv" download>正式用例与送验版本</a> · <a href="assets/base-room-acceptance/r38-light-fixes/FORMAL_ENTRY_LAYERS.zip" download>下载 13 间送验 USD 入口（需项目资源挂载）</a>' +
      (defaults.currentSurvey ? '。当前照明版的 ' + defaults.currentSurvey.litViews + '/' + defaults.currentSurvey.views +
        ' 个 CPU 抽测机位达到亮度参考线，' + defaults.currentSurvey.stableRooms + '/' + defaults.currentSurvey.rooms +
        ' 间通过 660 步整房静稳预检。<a href="' + esc(defaults.currentSurvey.record) + '">当前版本逐房测量与正式申请</a>' : '') +
      (defaults.currentSurvey && defaults.currentSurvey.enrichedRooms ? '。第 176 轮对 ' + defaults.currentSurvey.enrichedRooms +
        ' 间重建实验室完成功能资产补齐（新增 ' + defaults.currentSurvey.enrichmentInstrumentsAdded + ' 台可操作仪器、共 ' +
        defaults.currentSurvey.enrichmentInstrumentsTotal + ' 台），全量 ' + defaults.currentSurvey.enrichmentJointsPassed + '/' +
        defaults.currentSurvey.enrichmentJointsTotal + ' 个非机械臂仪器关节通过开合预检。<a href="' +
        esc(defaults.currentSurvey.cyclesRecord) + '">全量操作验收汇总</a> · <a href="' +
        esc(defaults.currentSurvey.enrichmentRecord) + '">补齐清单</a>' : '') +
      (defaults.dependencies ? ' · <a href="' + esc(defaults.dependencies) + '">13 间共享资产依赖检查</a>' : '') +
      (defaults.primaryExperimentCoverage ? '。G5 实验交接单覆盖 ' + defaults.primaryExperimentCoverage.rooms +
        '/13 间，当前可正式派发 ' + defaults.primaryExperimentCoverage.dispatchable + ' 份。<a href="' +
        esc(defaults.primaryExperimentCoverage.record) + '">逐房实验登记</a>' : '') +
      (defaults.integratedExperimentReadiness ? '。本次复核时，整房实验执行登记中可派发 ' + defaults.integratedExperimentReadiness.dispatchable + '/' + defaults.integratedExperimentReadiness.total + ' 项。<a href="' + esc(defaults.integratedExperimentReadiness.record) + '">查看首个阻塞步骤与技能适用范围</a>' : '') +
      (defaults.experimentAdmission ? '。实验准入表与原交接单有 ' + defaults.experimentAdmission.changed +
        ' 个实验的房间选择不同。<a href="' + esc(defaults.experimentAdmission.record) + '">查看对应关系</a>' : '') +
      (defaults.ceilingLighting ? '。已在 ' + defaults.ceilingLighting.rooms + ' 间增设 ' + defaults.ceilingLighting.total +
        ' 条线形顶灯。<a href="' + esc(defaults.ceilingLighting.archive) + '" download>下载 13 间当前照明场景</a> · <a href="' +
        esc(defaults.ceilingLighting.request) + '">首批照明修订版复验申请</a> · <a href="' + esc(defaults.ceilingLighting.tuning) + '">三间房的调光对照</a>' : '') +
      (defaults.berths ? '。' + defaults.berths.registered + ' 个登记泊位已复核，' + defaults.berths.clear +
        ' 条 1 米直线通路通过底盘包络检查。<a href="' + esc(defaults.berths.index) + '">逐房泊位结果</a>' : '') +
      (defaults.review ? ' · <a href="' + esc(defaults.review.archive) + '" download>下载默认版本相机与启动接触证据</a>' : '') + '</p>' : '';
    return summary + '<p class="small"><b>第 ' + baseRelease.release + ' 轮 · 主发布版本记录</b>　' +
      '主发布版首次布局复核记录了 ' + layoutRooms + ' 间的 ' + issues + ' 项待处理规则。' + rooms.length + ' 间已通过 G4。' + passed.toLocaleString() + ' 项有通过证据，' + manual + ' 项由人工执行。' + demonstrations + ' 间有主发布版本的机器人操作回放。' +
      (startups ? startups + ' 间已记录启动前三步的原生接触。' : '') + '正式 GPU 待回执。 ' +
      '<a href="' + esc(baseRelease.review) + '">逐房图册（PDF）</a> · <a href="' +
      esc(baseRelease.operations) + '" download>操作清单（CSV）</a>' +
      (window.BASE_ROOM_OPERATION && window.BASE_ROOM_OPERATION.ledger && window.BASE_ROOM_OPERATION.releaseManifestSha === baseRelease.releaseManifestSha ? ' · <a href="' + esc(window.BASE_ROOM_OPERATION.ledger) + '" download>逐房验收记录</a> · <a href="' + esc(window.BASE_ROOM_OPERATION.archive) + '" download>下载原始证据包</a>' : '') +
      (window.BASE_ROOM_STARTUP && window.BASE_ROOM_STARTUP.releaseManifestSha === baseRelease.releaseManifestSha ? ' · <a href="' + esc(window.BASE_ROOM_STARTUP.nativeArchive) + '" download>下载全部 13 间 USD 根层</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.qualified ? '</p><p><b>布局通过版本覆盖 ' + esc(String(layoutFollowup.qualified)) + '/13 间</b>　其中 ' +
        esc(String(layoutFollowup.primaryQualified)) + ' 间采用主发布版，另 ' + esc(String(layoutFollowup.qualified - layoutFollowup.primaryQualified)) + ' 间采用已上线的修正版。逐房终验继续按版本追踪。' : '') +
      (currentLayoutFollowup() ? ' · <a href="' + esc(layoutFollowup.report) + '" download>布局版本清单</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.archive ? ' · <a href="' + esc(layoutFollowup.archive) + '" download>下载布局通过版 USD 与平面图</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.latestEvidence ? ' · <a href="' + esc(layoutFollowup.latestEvidence) + '" download>l0–l3 实测证据</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.mechanismRepairs ? '</p><p><b>' +
        layoutFollowup.mechanismRepairs.previous + ' 个曾未通过的清单外关节中，' + layoutFollowup.mechanismRepairs.passed +
        ' 个已在修正版复测通过</b>。l1 最新版的 177 个关节已两次全部通过。' +
        '<a href="' + esc(layoutFollowup.mechanismRepairs.index) + '">首批修正记录</a> · <a href="' +
        esc(layoutFollowup.mechanismRepairs.archive) + '" download>下载原始机械测量</a> · <a href="' +
        esc(layoutFollowup.mechanismRepairs.request) + '">l3 与磷酸盐室复验申请</a> · <a href="' +
        esc(layoutFollowup.mechanismRepairs.clamp.index) + '">l1 夹具复测结果</a> · <a href="' +
        esc(layoutFollowup.mechanismRepairs.clamp.archive) + '" download>l1 两次整房测量</a> · <a href="' +
        esc(layoutFollowup.mechanismRepairs.clamp.request) + '">l1 正式复验申请</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.operationRecheck ? '</p><p><b>13 间布局通过版均已通过项目 G4 仪器操作复验</b>。' +
        '机器人可达性另按当前场景复核，' + layoutFollowup.operationRecheck.totals.geometric_ik + '/' +
        layoutFollowup.operationRecheck.totals.reach_rows + ' 项获得几何证据。' +
        '<a href="' + esc(layoutFollowup.operationRecheck.index) + '">逐房 G4 清单</a> · <a href="' +
        esc(layoutFollowup.operationRecheck.archive) + '" download>下载操作与关节测量</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.measuredStartup ? '</p><p><b>13 间布局通过版已补采启动接触间距</b> · <a href="' +
        esc(layoutFollowup.measuredStartup.index) + '">逐房清单</a> · <a href="' + esc(layoutFollowup.measuredStartup.archive) +
        '" download>接触点与间距</a> · <a href="' + esc(layoutFollowup.measuredStartup.cameras) + '" download>212 个静帧机位与漫游相机</a>' : '') +
      (currentLayoutFollowup() && layoutFollowup.priorEvidence ? ' · <a href="' + esc(layoutFollowup.priorEvidence) + '" download>第 156 轮实测证据</a>' : '') + '</p>';
  }
  function releaseDetails(r, name) {
    var gates = releaseChecks(r);
    var names = { A1: "主通道净宽", A2: "支通道净宽", W1: "工位前操作空间", H2: "通风橱前净空", E1: "洗眼器通路", C2: "柜门开启空间" };
    var layout = r.layoutIssues.map(function (x) {
      var code = x.rule.split("_")[0];
      return "<li><b>" + esc(names[code] || x.rule) + "</b> · " + esc(x.targets.join("、")) + "</li>";
    }).join("");
    var plan = '<details><summary>查看本版布局检查与平面图</summary>' + (layout ? "<ul>" + layout + "</ul>" : "") +
      '<a href="' + esc(r.plan) + '"><img style="max-width:100%;height:auto" loading="lazy" alt="本版工位、通道和障碍物平面图" src="' + esc(r.plan) + '"></a></details>';
    return defaultRoomDetails(r) + '<section class="dsec"><h3>' + esc(name) + ' · 主发布版本记录 · 第 ' + baseRelease.release +
      ' 轮</h3><dl class="kv acc">' + gates.map(function (v, i) {
        return '<dt>' + GATES[i][0] + ' ' + GATES[i][1] + '</dt><dd>' + gate(v[0], v[1], v[2]) + ' ' + esc(v[2]) + '</dd>';
      }).join('') + '</dl>' + plan + (r.accessories.length ? '<p class="small">已确认附件 · ' + esc(r.accessories.join("、")) + '</p>' : '') +
      releaseCameraViews(r) + startupDetails(r) + operationReplay(r) + layoutFollowupDetails(r) + operationRecheckDetails(r) + mechanismRepairDetails(r) + measuredStartupDetails(r) + '<p class="muted small">场景 SHA-256 <code>' + esc(r.sha) + '</code></p><p><a href="' +
      esc(baseRelease.review) + '">逐房图册（PDF）</a> · <a href="' + esc(baseRelease.operations) + '" download>操作清单（CSV）</a></p></section>';
  }
  function boardRow(s) {
    var A = s.acc, st = s.stab || {}, m = s.mech || [], u = (m[3] || 0) + (m[4] || 0), g1, g2, g3, g4, g5;
    var aw = function (a) { return GW[a && a[0]] || ["na", "–"]; };
    var current = baseRelease && baseRelease.rooms[s.id];
    var selected = current && defaultRoom(current);
    if (selected) {
      g1 = gate("ok", "布局通过", selected.layout + " 项适用规则通过");
      g2 = gate("wait", "待签收", "待本版本的 RTX 外观及所需签收");
      g3 = gate("wait", "已申请 · 待回执", selected.request);
      g4 = gate("ok", "项目 G4 通过", selected.passed + " 项通过，" + selected.human + " 项由人工执行");
      g5 = gate(selected.replay ? "part" : "wait", selected.replay ? "部分回放" : "整房实验待验", "待当前版本完成代表实验");
    } else if (current) {
      var cells = releaseChecks(current).map(function (v) { return gate(v[0], v[1], v[2]); });
      g1 = cells[0]; g2 = cells[1]; g3 = cells[2]; g4 = cells[3]; g5 = cells[4];
    } else if (A) {
      g1 = gate(aw(A.G1)[0], aw(A.G1)[1], A.G1[1]);
      g2 = gate(aw(A.G2)[0], aw(A.G2)[1], A.G2[1]);
      g3 = gate(aw(A.G3)[0], aw(A.G3)[1], g3Text(A.G3));
      g4 = A.G4[1] ? gate(A.G4[2] >= A.G4[1] ? "ok" : (A.G4[2] || A.G4[3] ? "part" : "no"), A.G4[2] + "/" + A.G4[1] + (A.G4[3] ? " · +" + A.G4[3] + " dev" : " confirmed"), g4Text(A.G4)) : gate("na", "none planned");
      g5 = '<span class="gcell">' + gate(aw(A.G5)[0], aw(A.G5)[1] + (!s.chk && s.trials ? " · " + s.trials.filter(function (t) { return t.ok; }).length + " rehearsed" : ""), g5Text(A.G5) +
        (s.chk ? " Studio's whole-room CPU rehearsal passed " + s.chk.p + " of " + s.chk.t + " operations (not formal)." : "") + (s.trials ? " Studio CPU rehearsals of demo tasks passed: " + s.trials.filter(function (t) { return t.ok; }).map(function (t) { return t.label; }).join("; ") + "." : "")) +
        (s.chk ? '<span class="gsub">' + s.chk.p + "/" + s.chk.t + " rehearsed</span>" : "") + "</span>";
    } else {
      g1 = gate("na", "–", "No G1–G5 report from step 1 for this room yet");
      g3 = st.status === "pass" ? gate(st.ev === "formal" ? "ok" : "part", st.ev === "formal" ? "Passed (formal)" : "Passed (dev only)", st.batch) : gate("no", st.status ? "Not passed" : "Not run");
      g4 = m[2] ? gate(m[0] >= m[2] ? "ok" : (m[0] || m[1] ? "part" : "no"), (m[0] || 0) + "/" + m[2] + " confirmed" + (m[1] ? " (+" + m[1] + " dev)" : ""), u ? u + " moved fully, contacts unverified" : "") : gate("na", "none planned");
      g2 = gate(s.signed ? "ok" : "wait", s.signed ? "Approved" : "Your review", s.appearance || "");
      g5 = s.ready.length ? gate("ok", s.ready.length + " ready") : gate(s.close.length ? "part" : "no", s.close.length ? "close to " + s.close.length : "none yet");
    }
    return '<button type="button" class="brow" data-go="scenes:' + esc(s.id) + '"><span class="bthumb">' + (s.img ? '<img loading="lazy" alt="" src="' + esc(s.img) + '">' : "") + "</span>" +
      '<span class="bname"><b>' + esc(stdLabel(s.id)) + '</b><span class="muted small">' + (stdLabel(s.id) !== s.name ? esc(s.name) + " · " : "") + esc(s.disc) + (s.room ? " · 3D" : "") + "</span></span>" +
      '<span title="' + esc(s.slv_why + " " + s.slv_next) + '">' + slchip(s.slv) + "</span>" + g1 + g2 + g3 + g4 + g5 + "</button>";
  }
  // step1 round 10: new room types built and checked, not yet on the board (candidate_rooms)
  function candBlock() {
    var cs = C.cands || []; if (!cs.length) return "";
    return '<div class="cands"><h3 class="sgroup g-B">New room types in progress <span class="muted">' + cs.length + " · built by step 1 on 11-23, not yet on the board above</span></h3>" +
      '<div class="candgrid">' + cs.map(function (c) {
        return '<div class="cand"><b>' + esc(c.name) + "</b>" +
          '<div class="small">' + (c.l0 ? '<span class="opst" style="--c:' + (c.l0 === "PASS" ? "#1f9d55" : "#f08c00") + '">L0 ' + esc(c.l0) + (c.drift_mm != null ? " · " + c.drift_mm + " mm" : "") + "</span> " : "") +
          (c.lay ? '<span class="opst" style="--c:' + (c.lay[0] === c.lay[1] ? "#1f9d55" : "#f08c00") + '">layout rules ' + c.lay[0] + "/" + c.lay[1] + "</span> " : "") +
          (c.g1 ? '<span class="opst" style="--c:#1f9d55">G1 passed</span>' : "") + "</div>" +
          '<div class="small muted">' + esc(c.note) + "</div></div>";
      }).join("") + '</div><p class="muted small">' + esc((cs[0] && cs[0].arch) || "") + " Photos come next; each joins the board once it has a 3D export and pictures.</p></div>";
  }
  function scenesView() {
    var auto = SC.filter(function (s) { return s.build && s.build.mode; });
    var base = SC.filter(function (s) { return isBaseLab(s) && auto.indexOf(s) < 0; }), paper = SC.filter(function (s) { return !isBaseLab(s) && s.origin === "From a paper" && s.mat !== "Draft" && auto.indexOf(s) < 0; });
    var r2s = SC.filter(function (s) { return s.origin === "Real2sim"; });
    var rest = SC.filter(function (s) { return base.indexOf(s) < 0 && paper.indexOf(s) < 0 && auto.indexOf(s) < 0 && r2s.indexOf(s) < 0; });
    var orig = base.filter(function (s) { return s.origin === "Hand-built"; }), rebuilt = base.filter(function (s) { return s.origin === "Rebuilt"; });
    var fromPaper = base.filter(function (s) { return s.origin === "From a paper"; });
    return '<section class="board" aria-labelledby="coverageTitle"><h2 id="coverageTitle" class="sgroup g-A">场景实验覆盖</h2><div data-base-stock>正在读取基础房候选库存…</div><div data-base-routes></div><div data-coverage-panel>正在读取覆盖台账…</div></section>' +
      '<section class="board"><h2 class="sgroup g-A">Base labs to accept <span class="muted">' + base.length + " rooms · the original labs set the quality bar; a room is accepted when all five checks pass, including a robot completing an operation in it (G5)</span></h2>" +
      (baseRelease ? releaseSummary(base) : "") +
      '<div class="brows"><div class="brow bhead"><span></span><span>Room</span><span>Catalog level</span>' + GATES.map(function (g) { return "<span>" + g[1] + " (" + g[0] + ")</span>"; }).join("") + "</div>" +
      (orig.length ? '<div class="bsub">Original labs</div>' + orig.map(boardRow).join("") : "") +
      (rebuilt.length ? '<div class="bsub">Rebuilt labs</div>' + rebuilt.map(boardRow).join("") : "") +
      (fromPaper.length ? '<div class="bsub">Paper-derived base labs</div>' + fromPaper.map(boardRow).join("") : "") + "</div>" +
      '<p class="muted small">Hover a check for its evidence; open a room for the full report. To sign off a room\'s appearance, open it, check the pictures, the Isaac collision picture and the 3D view, then tell HQ "approve &lt;room&gt;" or "reject &lt;room&gt; because …". "–" = step 1 has not reported this check for the room yet.</p></section>' +
      (r2s.length ? '<section class="board"><h2 class="sgroup g-A">Real2sim：从真实实验室视频重建的场景 <span class="muted">' + r2s.length + " 间 · 每件物体都能点选、删除（被删的红色标出）；仪器换成资产库或代理导出的带关节模型，能开关门、盖、抽屉；版本：有仪器 / 无仪器 / 房型版 / 删改版</span></h2>" +
        '<div class="brows"><div class="brow bhead"><span></span><span>Room</span><span>Level</span>' + GATES.map(function (g) { return "<span>" + g[1] + " (" + g[0] + ")</span>"; }).join("") + "</div>" +
        r2s.map(boardRow).join("") + "</div>" +
        '<p class="muted small">打开一间，点“View the room in 3D”：上方选版本；点一件物体后用“删除这件”删除，红色的点一下可放回；仪器点 Operate 操作。和原视频的同视角对比在 <a href="real2sim.html">Real2sim 页</a>。场景等级按证据：还没有功能卡和正式平台运行，所以是 L0；到 L3（可操作）还差的见每间的 Scene level。</p></section>' : "") +
      (auto.length ? '<section class="board autoboard"><h2 class="sgroup g-auto">Built automatically from papers <span class="muted">' + auto.length + " · one command from a paper to a lab where the robot runs the paper's experiment; not base labs</span></h2>" +
        '<p class="small">What the pipeline does by itself: reads the paper (text, figures, video frames) into a cited lab spec, chooses, collects or generates each instrument and repairs it to the project standard, lays out the lab, plans the robot, checks collisions and physics, and renders. Each card says what was still refined by the agent and why. In a scene built into a base lab, the 3D view\'s <b>Auto-built?</b> button colours what the build added.</p>' +
        '<div class="scards">' + auto.map(sceneCard).join("") + "</div></section>" : "") +
      candBlock() +
      levelsBlock() +
      '<details class="sgroup-d"><summary><h3 class="sgroup g-B">Rooms and benches built from papers <span class="muted">' + paper.length + " · generated from a paper by the auto scene builder</span></h3></summary>" +
      '<div class="scards">' + paper.map(sceneCard).join("") + "</div></details>" +
      '<details class="sgroup-d"><summary><h3 class="sgroup g-C">Floor, stations, drafts and history <span class="muted">' + rest.length + "</span></h3></summary>" +
      '<div class="scards">' + rest.map(sceneCard).join("") + "</div></details>";
  }
  function levelsBlock() {
    var n = {}; SC.forEach(function (s) { n[s.slv] = (n[s.slv] || 0) + 1; });
    return '<details class="slvbox"><summary><b>Scene levels</b> ' + SLV.map(function (x) { return slchip(x[0]) + '<span class="muted small"> ' + (n[x[0]] || 0) + "</span>"; }).join(" ") + ' <span class="muted small">· how levels are decided</span></summary>' +
      '<ol class="slvlist">' + SLV.map(function (x) { return "<li>" + slchip(x[0]) + " <b>" + esc(x[1]) + "</b> — " + esc(x[2]) + "</li>"; }).join("") + "</ol>" +
      '<p class="muted small">Each level needs all the ones below it. Appearance (your review, G2) is tracked separately: a room you have approved still climbs the levels by evidence. No room is above L2 yet: no moving part has been confirmed in a formal run and no robot task has been evaluated in a room.</p></details>';
  }
  function sceneCard(s) {
    var mt = mechTxt(s), mp = mt ? '<span class="sfact">' + esc(mt).replace(/^(\d+\/\d+)/, "<b>$1</b>") + "</span>" : "";
    var n = s.assets.length, op = opCount(s.assets), strip = s.assets.filter(function (id) { return byA[id] && byA[id].th && byA[id].cat === "Instrument"; }).slice(0, 7);
    return '<button type="button" class="scard" data-go="scenes:' + esc(s.id) + '">' +
      (s.img ? '<span class="sthumb"><img loading="lazy" alt="" src="' + esc(s.img) + '">' + (s.room ? '<span class="has3d">3D</span>' : "") + "</span>" : '<span class="sthumb none">No picture yet</span>') +
      '<span class="sbody"><span class="stitle">' + (stdLabel(s.id) !== s.name ? "<b>" + esc(stdLabel(s.id)) + '</b> <span class="muted small">' + esc(s.name) + "</span>" : esc(s.name)) + "</span>" +
      '<span class="smeta">' + slchip(s.slv) + '<span class="gpill ' + MATCLS[s.mat] + '">' + esc(s.mat) + '</span>' + (s.build && s.build.mode ? '<span class="autob">' + esc(s.build.badge || "Auto-built from paper") + "</span>" : "") + '<span class="tag">' + esc(s.kind) + " · " + esc(s.disc) + " · " + esc(s.origin) + "</span></span>" +
      '<span class="sfacts">' + (n ? '<span class="sfact"><b>' + op + "/" + n + "</b> assets operable</span>" : (s.n_instr ? '<span class="sfact"><b>' + s.n_instr + "</b> instruments (list pending)</span>" : "")) +
      mp + (s.pick != null ? '<span class="sfact"><b>' + s.pick + "</b> objects to pick up</span>" : "") + (s.robot ? '<span class="sfact">Robot: ' + esc(s.robot) + "</span>" : "") + "</span>" +
      (strip.length ? '<span class="astrip">' + strip.map(function (id) { return '<img loading="lazy" alt="" title="' + esc(assetTitle(byA[id])) + '" src="' + esc(byA[id].th) + '">'; }).join("") + "</span>" : "") +
      (s.ready.length ? '<span class="ready">Ready for: ' + s.ready.map(esc).join(", ") + "</span>" : (s.close.length ? '<span class="close">Close to ' + s.close.length + " experiment" + (s.close.length > 1 ? "s" : "") + "</span>" : "")) +
      "</span></button>";
  }
  var coverageRequest;
  var coverageLevels = ["U", "P", "B", "V", "X", "A"];

  function coverageTable(ids, data) {
    if (!ids.length) return "";
    return '<div class="coverage-scroll"><table><thead><tr><th scope="col">实验</th><th scope="col">等级</th><th scope="col">执行实例</th>' +
      coverageLevels.map(function (lv) { return '<th scope="col">' + lv + '</th>'; }).join("") +
      '</tr></thead><tbody>' + ids.map(function (id) {
        var e = data.experiments[id];
        var url = new URL(e.orchestration_url);
        if (url.origin !== "https://asimfish.github.io" || url.pathname !== "/ominilab-status/orchestration.html" ||
            !url.hash.startsWith("#portfolio/" + id + "/scene/")) throw new Error("Invalid orchestration link");
        return '<tr><th scope="row"><a href="' + esc(url.href) + '">' + esc(id) + ' · ' + esc(e.title) +
          '</a></th><td>' + esc(e.level) + '</td><td>' + e.instances + '</td>' +
          coverageLevels.map(function (lv) { return '<td>' + (e.instance_levels[lv] || 0) + '</td>'; }).join("") + '</tr>';
      }).join("") + '</tbody></table></div>';
  }

  function coverageRoom(key, data) {
    var room = data.scenes[key];
    var grouped = { published: [], candidate: [] };
    room.experiments.forEach(function (id) {
      var group = data.experiments[id].placement === "published" ? "published" : "candidate";
      grouped[group].push(id);
    });
    var name = key === "(unplaced)" ? "未落房" : stdLabel(key);
    return '<details class="coverage-room"><summary>' + esc(name) + ' · ' + room.n_experiments + ' 项实验</summary>' +
      '<p>场景充分 ' + room.scene_sufficient + ' · 可执行（候选） ' + room.executable_candidate +
      ' · 交叉复核 ' + room.cross_verified + ' · 正式采用 ' + room.adopted + '</p>' +
      '<p class="small">主要缺口　' + (room.top_gaps.map(function (g) { return esc(g[0]) + ' × ' + g[1]; }).join(' · ') || '无') + '</p>' +
      coverageTable(grouped.published, data) + (grouped.candidate.length ? '<h4>候选编排 / 拟议落房</h4>' +
        coverageTable(grouped.candidate, data) : '') + '</details>';
  }

  // Keep the exact report bytes that supplied the visible room paths. A native
  // download of a protected URL can bypass the page's service worker in Chromium.
  function bindBaseRoutes(stock, stockBlob) {
    var host = document.querySelector("[data-base-routes]");
    if (!host || host.dataset.pending) return;
    host.dataset.pending = "1";
    var path = "data/base_route_review.json";
    host.textContent = "正在核对路线与库存版本…";
    Promise.all([fetch(path).then(function (res) {
      if (!res.ok) throw new Error("Missing route report");
      return res.blob();
    }), stockBlob.arrayBuffer().then(function (data) { return crypto.subtle.digest("SHA-256", data); })]).then(async function (objects) {
      var file = objects[0], data = JSON.parse(await file.text());
      var fingerprint = Array.from(new Uint8Array(objects[1]), function (n) { return n.toString(16).padStart(2, "0"); }).join("");
      var keys = Object.keys(stock.rooms), stats = data.totals;
      if (data.schema !== "ominilab.dry-route-review/1" || data.stock_sha256 !== fingerprint ||
          data.profile_sha256 !== stock.profile_sha256 || data.stock_revision !== stock.revision ||
          Object.keys(data.rooms).length !== keys.length || !keys.every(function (id) {
            var r = data.rooms[id];
            return r && r.stock_composition === stock.rooms[id].composition_sha256 &&
              r.embedded.root === stock.rooms[id].workspace_scene && r.embedded.root_sha === stock.rooms[id].scene_sha256;
          })) throw new Error("Mismatched scene revisions");
      if (!host.isConnected) return;
      host.innerHTML =
        '<details class="dry-routes"><summary>双臂候选路径与路线图 · ' + keys.length + ' 间房 · ' + stats.dry_dual + ' 条房内路线</summary>' +
        '<div class="dry-body"><p>2026-12-13 · ' + esc(stock.revision) + ' · 空载几何复核 · 净空要求 ' + data.rule_mm + ' mm · 整房待签收</p>' +
        '<div class="dry-choose"><label>房间<select data-nav-room></select></label>' +
        '<label>场景版本<select data-nav-source><option value="dual">双臂候选</option><option value="embedded">现有库存版</option></select></label>' +
        '<label>房内路线<select data-nav-leg></select></label></div>' +
        '<div class="dry-file"><code data-nav-root></code><button type="button" class="jchip" data-nav-copy>复制路径</button></div>' +
        '<div data-nav-note class="small"></div><div data-nav-playback><div class="dry-stats">' +
        '<span data-nav-title></span><b data-nav-gap></b></div>' +
        '<div class="dry-map"></div><div class="dry-key"><strong data-nav-motion></strong><span>起点</span><span>终点</span><span>底盘朝向</span><span>障碍投影</span></div>' +
        '<div class="dry-controls"><button type="button" class="jchip" data-nav-play>播放示意</button><input type="range" min="0" max="1000" step="1" value="0" aria-label="路线位置"><output></output></div></div>' +
        '<details class="dry-method"><summary>核查范围与跨房间缺口</summary><p>原 ' + stats.legacy_count + ' 条路线按双臂底盘保留 ' +
        stats.legacy_dual_retained + ' 条，调整 ' + stats.legacy_dual_adjusted + ' 条，另增 ' + stats.extra + ' 条。图中按距离和转角插值，进度只表示几何位置。双臂候选叠加了收臂外廓。未核验载物行驶、手臂操作或跨房通道。</p>' +
        '<p>' + stats.plans + ' 张卡共有 ' + stats.requests + ' 次路线引用，' + stats.dry_choices + ' 次已匹配空载房内路径。' +
        stats.interroom + ' 次跨房间转运待核对，共涉及 ' + stats.interroom_pairs + ' 组起止点。带物通行、手臂操作和整房签收仍待验证。</p><ul></ul></details>' +
        '<a href="' + path + '" download="base_route_review.json">下载路线、路径和版本记录</a></div></details>';
      function el(s) { return host.querySelector(s); }
      function option(select, value, label) {
        var o = document.createElement("option");
        o.value = value; o.textContent = label; select.appendChild(o);
      }
      var panel = el(".dry-routes"), room = el("[data-nav-room]"), mode = el("[data-nav-source]"), pick = el("[data-nav-leg]");
      var slider = el("input"), play = el("[data-nav-play]"), surface = el(".dry-map"), copy = el("[data-nav-copy]");
      var raf = 0, poseAt = null, duration = 0, timer;
      var groups = { primary:"基准", optional:"支线", stock_extension:"新增停靠", thermal_side_candidate:"侧向通道" };
      var fits = { unchanged:"沿用", refit:"改道", measured_access:"按实测布置", joined:"同姿态接续" };
      function stop() {
        cancelAnimationFrame(raf); raf = 0; play.textContent = "播放示意";
      }
      function draw() {
        stop();
        var item = data.rooms[room.value], view = item[mode.value], row = view.paths[Number(pick.value)];
        el("[data-nav-playback]").hidden = !row;
        surface.replaceChildren(); poseAt = null; slider.value = 0;
        if (!row) return;
        el("[data-nav-title]").textContent = groups[row.t] + " · " + fits[row.fit] + " · " + row.a + " → " + row.b;
        el("[data-nav-gap]").textContent = "净空下界 " + (Math.floor(row.g * 100 + 1e-6) / 100).toFixed(2) + " mm";
        var box = item.plan.bounds, w = box[2] - box[0], h = box[3] - box[1];
        var svgNS = "http://www.w3.org/2000/svg";
        function node(type, att, parent) {
          var n = document.createElementNS(svgNS, type);
          Object.keys(att).forEach(function (k) { n.setAttribute(k, att[k]); });
          (parent || surface).appendChild(n);
          return n;
        }
        var svg = node("svg", {viewBox:[box[0] - .1, -box[3] - .1, w + .2, h + .2].join(" "), role:"img",
          "aria-label":room.value + " 从 " + row.a + " 到 " + row.b + " 的空载路径，北向上"});
        node("rect", {x:box[0], y:-box[3], width:w, height:h, class:"dry-floor"}, svg);
        var obstacles = node("g", {class:"dry-block"}, svg);
        item.plan.boxes.forEach(function (b) {
          node("rect", {x:b[0], y:-b[3], width:b[2]-b[0], height:b[3]-b[1]}, obstacles);
        });
        var pts = row.p, weights = [], total = 0;
        node("polyline", {points:pts.map(function (p) { return p[0] + "," + -p[1]; }).join(" "), class:"dry-line"}, svg);
        [pts[0], pts[pts.length-1]].forEach(function (p, i) {
          node("circle", {cx:p[0], cy:-p[1], r:.135, class:i ? "dry-to" : "dry-from"}, svg);
        });
        var vehicle = node("g", {class:"dry-vehicle"}, svg), dims = view.vehicle;
        node("rect", {x:-dims[0]/2, y:-dims[1]/2, width:dims[0], height:dims[1], rx:.06}, vehicle);
        node("path", {d:"M-.19 -.05 L.04 -.05 L.04 -.17 L.27 0 L.04 .17 L.04 .05 L-.19 .05 Z"}, vehicle);
        for (var i=1; i<pts.length; i++) {
          var a=pts[i-1], b=pts[i], turn=((b[2]-a[2]+540)%360)-180;
          var size = Math.hypot(b[0]-a[0],b[1]-a[1]) + Math.abs(turn)*Math.PI/180*.42;
          if (size>0) { weights.push({a:a,b:b,turn:turn,start:total,size:size}); total += size; }
        }
        duration = Math.max(4000, Math.min(18000, total * 1000));
        poseAt = function (ratio) {
          var v=total*ratio, seg=weights.find(function (s) {return s.start+s.size>=v;}) || weights[weights.length-1];
          var t=Math.max(0, Math.min(1,(v-seg.start)/seg.size)), x=seg.a[0]+(seg.b[0]-seg.a[0])*t;
          var y=seg.a[1]+(seg.b[1]-seg.a[1])*t, angle=seg.a[2]+seg.turn*t;
          vehicle.setAttribute("transform", "translate(" + x + " " + -y + ") rotate(" + -angle + ")");
          slider.value = Math.round(ratio*1000);
          var ax=seg.b[0]-seg.a[0],ay=seg.b[1]-seg.a[1],heading=seg.a[2]*Math.PI/180;
          var motion=ratio>=1 ? "示意终点" : (ratio===0 ? "示意起点" : (Math.hypot(ax,ay)<1e-7 ? "原地转向" : (ax*Math.cos(heading)+ay*Math.sin(heading)>0 ? "前进" : "倒车")));
          var indicator=el("[data-nav-motion]");
          if (indicator.textContent!==motion) indicator.textContent=motion;
          el("output").textContent = Math.round(ratio*100) + "%";
        };
        poseAt(0);
      }
      function selectRoom() {
        var item=data.rooms[room.value], view=item[mode.value];
        el("[data-nav-root]").textContent=view.root;
        clearTimeout(timer); copy.textContent="复制路径";
        pick.replaceChildren();
        var note = mode.value === "dual" ? (item.existing_dual ? "沿用现有双臂。" : "独立候选层，保留原库存版。") :
          "原地图中 " + item.old_lower + "/" + item.old + " 条满足实测底盘下部净空。图中已包含改道。";
        if (view.paths.length) {
          note += "房内路线 " + view.paths.length + " 条。";
          view.paths.forEach(function (r,i) { option(pick, String(i),r.a+" → "+r.b); });
          pick.disabled=false;
        } else {
          note = view.open ? "原场景未读到移动底盘，" + view.open + " 条原路线待核对。请选择双臂候选。" :
            "此版只有固定臂，尚无登记的移动路线。请选择双臂候选。";
          option(pick,"","无可选路线"); pick.disabled=true;
        }
        el("[data-nav-note]").textContent=item.label+" · "+note;
        draw();
      }
      keys.forEach(function (id) { option(room,id,id+" · "+data.rooms[id].label); });
      data.open_handoffs.forEach(function (h) {
        var li=document.createElement("li");
        li.textContent=h.id+" · "+h.from_station+" → "+h.to_station+" · "+h.room;
        el(".dry-method ul").appendChild(li);
      });
      room.onchange=mode.onchange=selectRoom; pick.onchange=draw;
      slider.oninput=function () {stop(); if (poseAt) poseAt(Number(slider.value)/1000);};
      panel.ontoggle=function () {if (!panel.open) stop();};
      play.onclick=function () {
        if (raf) { stop(); return; }
        if (!poseAt) return;
        var start=performance.now()-(Number(slider.value)%1000)/1000*duration;
        play.textContent="暂停";
        function tick(now) {
          if (!host.isConnected || !panel.open) { stop(); return; }
          var f=Math.max(0,Math.min(1,(now-start)/duration)); poseAt(f);
          if (f<1) raf=requestAnimationFrame(tick);else stop();
        }
        raf=requestAnimationFrame(tick);
      };
      copy.onclick=async function () {
        var code=el("[data-nav-root]"),value=code.textContent;
        try {
          await navigator.clipboard.writeText(value);
          if (code.textContent!==value) return;
          copy.textContent="已复制";
        } catch (error) {
          if (code.textContent!==value) return;
          var selection=window.getSelection(),range=document.createRange(); range.selectNodeContents(code);
          selection.removeAllRanges(); selection.addRange(range);copy.textContent="请复制选区";
        }
        clearTimeout(timer);timer=setTimeout(function () {copy.textContent="复制路径";},2500);
      };
      el("a[download]").onclick=function (event) {
        if (event.defaultPrevented || event.button!==0) return;
        event.preventDefault();
        var a=document.createElement("a"),url=URL.createObjectURL(file);
        a.href=url; a.download=this.download;document.body.appendChild(a);a.click();a.remove();
        setTimeout(function () {URL.revokeObjectURL(url);},60000);
      };
      selectRoom();
    }).catch(function () {
      if (!host.isConnected) return;
      host.innerHTML='路线文件与库存版本未能核对。 <button type="button">重试</button>';
      host.querySelector("button").onclick=function () {delete host.dataset.pending;bindBaseRoutes(stock,stockBlob);};
    });
  }


  function bindBaseStock() {
    var host = document.querySelector("[data-base-stock]");
    if (!host || host.dataset.pending) return;
    host.dataset.pending = "1";
    fetch("data/base_room_stock.json").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.blob();
    }).then(async function (blob) {
      var report = JSON.parse(await blob.text());
      if (!["ominilab.base-room-stock/1","ominilab.base-room-stock/2"].includes(report.schema)) throw new Error("Unsupported inventory schema");
      bindBaseRoutes(report, blob);
      var names = Object.keys(report.rooms), units = 0, retained = 0, approvals = 0;
      function describe(check, title) {
        if (!check || check.status === "BLOCKED_ENGINE") return title + "加载中断";
        if (check.status === "FAIL") return title + "未通过";
        return title + (check.numerical_threshold === true ? "数值达标" : "待复核");
      }
      function summary(check, title) {
        if (!check) return "";
        return title + "数值达标 " + Number(check.numeric_gate_met) + "/" + names.length +
          "，未通过 " + Number(check.failed) + "，加载中断 " + Number(check.interrupted);
      }
      var totals = report.full_room_totals;
      var counts = totals ? '<p class="small stock-counts">' + summary(totals.ordinary, "普通") +
        '<br>' + summary(totals.strict, "严格") + '<br>数值达标仅覆盖 CPU 检查。引擎报错仍需复核。</p>' : "";
      var contact = report.contact_scope;
      if (contact && contact.fixed_bases != null) {
        counts += '<p class="small stock-note">新增库存 · ' + Number(contact.positive) + ' / ' + Number(contact.pairs) +
          ' 组空载静置测得接触冲量。其中有 ' + Number(contact.pairs - contact.proxy) +
          ' 组落在同一台面的另一层碰撞面上。' +
          (contact.fixed_bases ? '另有 ' + Number(contact.fixed_bases) + ' 个固定架座。' : '') + '</p>';
      } else if (contact) {
        counts += '<p class="small stock-contact">接触复核 · ' + Number(contact.positive) + ' / ' + Number(contact.pairs) +
          ' 组记录到非零冲量，另有 ' + Number(contact.withheld) + ' 组只测到近接。每件按两种频率分别计数。</p>';
      }
      var filters = '<div class="stock-filters"><input type="search" data-stock-search aria-label="按房间、工位、器皿或实验编号筛选库存" placeholder="房间、工位或器皿标识">' +
        '<select data-stock-state aria-label="按整房回执筛选"><option value="">全部状态</option><option value="limit">超限</option><option value="blocked">加载中断</option>' +
        '<option value="contact">接触待核</option><option value="pending">引擎待复核</option></select><output aria-live="polite">' + names.length + ' 间</output></div>';
      var rows = names.map(function (name) {
        var room = report.rooms[name], n = room.stock.filter(function (u) { return u.qualified; }).length;
        var gap = room.chassis_minimum_m == null ? "无登记航段" : "原地图净空 " + (room.chassis_minimum_m * 1000).toFixed(2) + " mm";
        var checks = room.full_room || {}, strict = checks.strict || {}, ordinary = checks.ordinary || {};
        var failed = strict.status === "FAIL" || ordinary.status === "FAIL";
        var blocked = strict.status === "BLOCKED_ENGINE" || ordinary.status === "BLOCKED_ENGINE";
        var verdict = failed ? "整房未通过" : blocked ? "整房加载中断" : room.formal_room_approval === true ? "整房已签收" : "整房待复核";
        var diagnostic = describe(ordinary, "普通") + " · " + describe(strict, "严格");
        var witness = strict.limit_witness;
        if (failed && witness) {
          var parts = String(witness.body).split("/");
          var part = parts.pop();
          if (part === "Base") part = parts.pop();
          var title = part === "PrecisionElectronicBalance001_Switch" ? "电子天平开关" : part;
          diagnostic += " · " + title + " 第 " + Number(witness.first[0]) + " 步首次超限，记录峰值 " +
            Number(witness.peak_deg).toFixed(6) + "°，限值 " + Number(witness.limit_deg) + "°";
          if (witness.room_peak_deg != null) diagnostic += " · 整房峰值 " + Number(witness.room_peak_deg).toFixed(6) + "°";
        }
        var notes = [];
        if (room.added > 0) notes.push("新增 " + Number(room.added) + " 件");
        if (room.probe_check) {
          var peaks = room.probe_check.peak_deg;
          notes.push("探头复测 " + peaks.length + " 次，最大偏转 " + Math.max.apply(null, peaks).toFixed(6) + "°，配合公差待核");
        }
        if (room.stand_check) {
          var stand = room.stand_check;
          notes.push("探头环托 " + Number(stand.resets) + " 次复测，侧向净空约 " +
            Number(stand.min_cap_side_clearance_mm).toFixed(3) + " mm，实物公差待核");
        }
        if (room.extra_approach) {
          var ext = room.extra_approach;
          notes.push("补充空载接近 " + esc(ext.id) + " 共 " + Number(ext.legs) +
            " 段，净空下界 " + (Math.floor(ext.min_mm * 100) / 100).toFixed(2) + " mm，未验载物");
        }
        if (room.overhead != null) notes.push("顶部长条灯 " + Number(room.overhead) + " 盏，本版亮度待复测");
        var detail = (room.contact_review || []).map(function (x) {
          if (x.observed_points != null) {
            return '<span class="stock-diagnostic stock-contact">接触待核 · ' + esc(x.path) + ' · ' + Number(x.hz) +
              ' Hz 下，简化面未测到冲量。另一层启用的台面接触点 ' + Number(x.observed_points) +
              ' 个。两层表面需设备方核对。</span>';
          }
          return '<span class="stock-diagnostic stock-contact">接触待核 · ' + esc(x.path) + ' · ' + Number(x.hz) +
            ' Hz 静置子集无非零冲量，最近间距 ' + Number(x.gap_mm).toFixed(5) + ' mm</span>';
        }).join("");
        var index = [name, room.workspace_scene].concat(room.stock.map(function (u) {
          return stockText(u);
        })).join(" ").toLowerCase();
        var state = failed ? "limit" : blocked ? "blocked" : "pending";
        units += room.stock.length; retained += n; approvals += Number(room.formal_room_approval === true);
        return '<li data-state="' + state + '" data-stock-index="' + esc(index) + '"><b>' + esc(name) + '</b><span>库存静置 ' + n + '/' + room.stock.length + ' · ' + gap + ' · ' +
          '<strong class="' + (failed ? 'stock-failed' : blocked ? 'stock-blocked' : '') + '">' + verdict + '</strong>' +
          '<span class="stock-diagnostic">' + esc(diagnostic) + '</span>' +
          (notes.length ? '<span class="stock-diagnostic">' + esc(notes.join(" · ")) + '</span>' : '') + detail + '</span>' +
          (room.workspace_scene ? '<code>' + esc(room.workspace_scene) + '</code><button type="button" class="jchip" data-copy-path aria-label="复制 ' + esc(name) + ' 路径">复制路径</button>' : '') +
          '<details class="stock-items"><summary>查看库存 · ' + room.stock.length + ' 件</summary>' +
          '<p class="small">每次复位列出 60 Hz 与 120 Hz 两次静置中的较大峰值位移。设备操作与整房验收另计。</p>' +
          '<div class="stock-controls" hidden><button class="jchip" type="button" data-stock-step="-1">上一页</button>' +
          '<output aria-live="polite"></output><button class="jchip" type="button" data-stock-step="1">下一页</button></div>' +
          '<div role="list" class="stock-list" aria-label="' + esc(name) + ' 库存"></div>' +
          '<p class="small">场景 SHA-256 <code>' + esc(room.scene_sha256) + '</code><br>库存 SHA-256 <code>' +
          esc(room.inventory_sha256) + '</code></p></details></li>';
      }).join("");
      if (!host.isConnected) return;
      host.innerHTML = '<details class="stock-paths"><summary>基础房库存版路径与静置验收 · ' + esc(report.revision) + ' · ' +
        names.length + ' 间房</summary><p>库存静置 ' + retained + '/' + units + ' · 整房签收 ' + approvals + '/' + names.length +
        '</p>' + counts + '<p class="small">库存更新于 2026-12-13。路径相对项目根目录。打开 scene.usda 时请保留同目录的 inventory.usda 并挂载父场景。按 L2 或 M13.2 等编号查找。展开库存可查看工位、物件路径与静置位移。下载表的复位数值按 cpu_reset_columns 所列顺序排列。</p>' + filters + '<ul>' + rows +
        '</ul></details><p><a href="data/base_room_stock.json" download="base_room_stock.json">下载候选库存与 CPU 静置回执（JSON）</a></p>';
      var search = host.querySelector("[data-stock-search]"), status = host.querySelector("[data-stock-state]");
      function stockText(unit) {
        return [unit.asset, unit.station, unit.prim, unit.key, unit.profile_ref, unit.case].join(" ").toLowerCase();
      }
      function readReset(unit, key) {
        var row = unit.cpu_static_resets[key];
        if (!Array.isArray(row)) return row;
        if (!report.cpu_reset_columns || row.length !== report.cpu_reset_columns.length) throw new Error("Incomplete reset");
        return Object.fromEntries(report.cpu_reset_columns.map(function (field, i) { return [field, row[i]]; }));
      }
      function showInventory(row, rewind) {
        var name = row.querySelector("b").textContent;
        var info = report.rooms[name], fold = row.querySelector(".stock-items");
        var term = search.value.trim().toLowerCase(), width = 12;
        var whole = !term || term === name.replace(/^legacy_/, "") || name.indexOf(term) !== -1 ||
          info.workspace_scene.toLowerCase().indexOf(term) !== -1;
        var list = whole ? info.stock : info.stock.filter(function (item) { return stockText(item).includes(term); });
        if (rewind) fold.dataset.page = "0";
        var pages = Math.max(1, Math.ceil(list.length / width));
        var page = Math.max(0, Math.min(pages - 1, Number(fold.dataset.page || 0)));
        fold.querySelector("summary").textContent = (whole ? "查看库存" : "匹配库存") + " · " + list.length + " 件";
        if (!fold.open || row.hidden) return;
        var first = page * width, last = Math.min(first + width, list.length);
        var controls = fold.querySelector(".stock-controls");
        controls.hidden = pages < 2;
        controls.querySelector("output").textContent = (first + 1) + "–" + last + " / " + list.length;
        controls.querySelector("[data-stock-step='-1']").disabled = page === 0;
        controls.querySelector("[data-stock-step='1']").disabled = page === pages - 1;
        fold.querySelector(".stock-list").innerHTML = list.slice(first, last).map(function (item) {
          var dims = ["1", "2"].map(function (key) {
            var s = readReset(item, key);
            return "复位 " + key + "　" + Number(s.peak_origin_shift_mm).toFixed(3) + " mm";
          }).join(" · ");
          return '<div role="listitem"><strong>' + esc(item.asset) + '</strong><span>' + esc(item.station) +
            '</span><code>' + esc(item.prim) + '</code><span>' + esc(dims) + '</span></div>';
        }).join("");
      }
      host.querySelectorAll("[data-stock-index]").forEach(function (row) {
        var fold = row.querySelector(".stock-items");
        fold.ontoggle = function () { showInventory(row, false); };
        fold.querySelectorAll("[data-stock-step]").forEach(function (key) {
          key.onclick = function () {
            fold.dataset.page = String(Number(fold.dataset.page || 0) + Number(key.dataset.stockStep));
            showInventory(row, false);
            if (key.disabled) fold.querySelector("button:not(:disabled)").focus({preventScroll:true});
          };
        });
      });
      function filterStock() {
        var term = search.value.toLowerCase().trim(), visible = 0;
        host.querySelectorAll("[data-stock-index]").forEach(function (row) {
          var matches = !status.value || (status.value === "contact" ? !!row.querySelector(".stock-contact") : status.value === row.dataset.state);
          var exactRoom = /^l[0-3]$/.test(term);
          var found = exactRoom ? row.querySelector("b").textContent === "legacy_" + term : row.dataset.stockIndex.indexOf(term) !== -1;
          row.hidden = !matches || !found;
          if (!row.hidden) showInventory(row, true);
          if (!row.hidden) visible++;
        });
        host.querySelector(".stock-filters output").textContent = visible ? visible + " 间" : "没有匹配的房间";
      }
      search.oninput = status.onchange = filterStock;
      host.querySelector(".stock-paths").onclick = async function (event) {
        var button = event.target.closest("[data-copy-path]");
        if (!button) return;
        var code = button.previousElementSibling;
        try {
          await navigator.clipboard.writeText(code.textContent);
          button.textContent = "已复制";
        } catch (error) {
          var selection = window.getSelection(), range = document.createRange();
          range.selectNodeContents(code);
          selection.removeAllRanges(); selection.addRange(range);
          button.textContent = "请复制选区";
        }
        setTimeout(function () { button.textContent = "复制路径"; }, 2500);
      };
      host.querySelector("a[download]").onclick = function (event) {
        if (event.defaultPrevented || event.button !== 0) return;
        event.preventDefault();
        var a = document.createElement("a"), url = URL.createObjectURL(blob);
        a.href = url; a.download = this.download; document.body.appendChild(a);
        a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      };
    }).catch(function () {
      host.innerHTML = '基础房库存读取失败。 <button type="button">重试</button>';
      host.querySelector("button").onclick = function () { delete host.dataset.pending; bindBaseStock(); };
    });
  }

  function bindScenes() {
    bindBaseStock();
    var panel = document.querySelector("[data-coverage-panel]");
    if (!panel) return;
    if (!coverageRequest) coverageRequest = fetch("data/scene_coverage.json").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).catch(function (err) { coverageRequest = null; throw err; });
    coverageRequest.then(function (data) {
      if (data.schema !== "ominilab.mentor.scene-coverage/1") throw new Error("Unsupported coverage schema");
      var keys = Object.keys(data.scenes).filter(function (key) { return key !== "(unplaced)"; });
      if (data.scenes["(unplaced)"]) keys.push("(unplaced)");
      var emptyRooms = SC.filter(function (scene) { return !data.scenes[scene.id]; });
      var unplaced = data.scenes["(unplaced)"];
      panel.innerHTML = '<p>' + data.totals.experiments + ' 项实验 · ' + data.totals.instances + ' 个执行实例 · ' +
        esc(data.generated_utc) + '</p><p>未落房实验 ' + (unplaced ? unplaced.n_experiments : 0) +
        ' · 未落房执行实例 ' + (data.totals.instance_levels.U || 0) + '</p><p class="small">U 未落房 · P 已落房 · B 已绑定 · V 已验证 · X 交叉复核 · A 正式采用</p>' +
        keys.map(function (key) { return coverageRoom(key, data); }).join("") +
        (emptyRooms.length ? '<details class="coverage-empty"><summary>无承接实验的目录场景 · ' + emptyRooms.length +
          '</summary><ul>' + emptyRooms.map(function (scene) { return '<li>' + go("scenes", scene.id, stdLabel(scene.id)) +
            '</li>'; }).join("") + '</ul></details>' : '');
    }).catch(function () {
      panel.innerHTML = '覆盖台账读取失败。 <button type="button">重试</button>';
      panel.querySelector("button").onclick = bindScenes;
    });
  }
  function assetLine(id, x) {
    var a = byA[id], cnt = x && x.n > 1 ? '<span class="cnt">×' + x.n + "</span>" : "";
    if (!a) return '<div class="sasset other"><span class="ath none"></span><span class="sa-n"><b>' + esc(String(id).replace(/^unknown:/, "").replace(/_/g, " ")) + cnt + "</b><code>" + esc((x && x.role) || "") + " · not in the asset library</code></span></div>";
    return '<button type="button" class="sasset" data-go="assets:' + esc(id) + '">' + thumb(a, "ath") + '<span class="sa-n"><b>' + esc(assetTitle(a)) + cnt + "</b><code>" + esc(a.cat) +
      (x && x.mech ? " · " + x.mech + " moving part" + (x.mech > 1 ? "s" : "") + " confirmed here" : "") + (x && x.mu ? " · " + x.mu + " moved fully, contacts unverified" : "") + "</code></span>" + lchip(a.lv) + assetPill(a) + "</button>";
  }
  function sceneDetail(s) {
    var sec = function (t, body) { return body ? '<section class="dsec"><h3>' + t + "</h3>" + body + "</section>" : ""; };
    var flist = function (xs) { return xs && xs.length ? "<ul>" + xs.map(function (x) { return "<li>" + esc(x.t) + (x.miss && x.miss.length ? '<div class="muted small">Missing: ' + x.miss.map(esc).join("; ") + "</div>" : "") + "</li>"; }).join("") + "</ul>" : ""; };
    var list = function (xs) { return xs.length ? "<ul>" + xs.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; };
    var items = s.alist && s.alist.length ? s.alist : s.assets.map(function (id) { return { id: id }; });
    var isOp = function (x) { return byA[x.id] && /^L[2-5]$/.test(byA[x.id].lv); };
    var ops = items.filter(isOp), lib = items.filter(function (x) { return byA[x.id] && !isOp(x); }), other = items.filter(function (x) { return !byA[x.id]; });
    var nLib = ops.length + lib.length;
    var imgs = s.imgs && s.imgs.length ? s.imgs : (s.img ? [{ src: s.img, cap: "" }] : []);
    var colImg = imgs.reduce(function (r, im, i) { return r < 0 && im.col ? i : r; }, -1);
    var currentRelease = baseRelease && baseRelease.rooms[s.id];
    var accSec = s.acc ? sec(currentRelease ? "Historical acceptance checks" : "Acceptance checks", '<dl class="kv acc">' + GATES.map(function (g) {
        var a = s.acc[g[0]], w = GW[a[0]] || ["na", a[0] || "not reported"];
        var body = g[0] === "G3" ? g3Text(a) : g[0] === "G4" ? g4Text(a) : g[0] === "G5" ? g5Text(a) : (a[1] || "");
        return "<dt>" + g[0] + " " + g[1] + '</dt><dd><span class="gate ' + w[0] + '">' + esc(w[1]) + "</span> " + esc(body) + "</dd>";
      }).join("") + '</dl><p class="muted small">Reported by step 1. "Dev only" = checked on the development machine, not yet in a formal platform run.</p>') : "";
    var media = imgs.length || s.room ? '<div class="amedia smedia" id="smedia">' + (imgs.length ? '<img class="abig cover" id="sbig" alt="' + esc(s.name) + '" src="' + esc(imgs[0].src) + '">' : "") +
        '<span class="v3dstat" id="v3dstat"></span>' + (s.room ? '<button type="button" class="btn v3d" id="room3d">View the room in 3D</button>' : "") +
        '<div class="oplegend" id="oplegend" hidden><b>Can it be operated?</b><span><i style="background:#2f9e44"></i>operable (L2+)</span><span><i style="background:#f08c00"></i>moves, not shown to work</span><span><i style="background:#e03131"></i>not operable</span><span><i style="background:#b8bec8"></i>room fixture</span></div>' +
        (s.build && s.build.auto_ids ? '<div class="oplegend" id="autolegend" hidden><b>What the build added</b><span><i style="background:#12b886"></i>' + esc(s.build.auto_label || 'built automatically from the paper') + '</span><span><i style="background:#b8bec8"></i>' + esc(s.build.base_label || 'the base room it was placed in') + '</span></div>' : '') +
        '<div class="v3dbar" id="v3dbar" hidden><span class="seg" role="group" aria-label="Show"><button type="button" data-rm="model" aria-pressed="true">Model</button><button type="button" data-rm="op" aria-pressed="false">Operable?</button>' + (s.build && s.build.auto_ids ? '<button type="button" data-rm="auto" aria-pressed="false">Auto-built?</button>' : "") + '<button type="button" data-rm="both" aria-pressed="false">Model + collision</button><button type="button" data-rm="col" aria-pressed="false">Collision only</button></span>' + '<span class="seg cby" role="group" aria-label="Colour" hidden><button type="button" data-cb="kind" aria-pressed="true">Colour by type</button><button type="button" data-cb="part" aria-pressed="false">By part</button></span>' +
        '<span class="seg" role="group" aria-label="Ceiling"><button type="button" data-cut="1" aria-pressed="true">Ceiling off</button><button type="button" data-cut="0" aria-pressed="false">On</button></span>' +
        (s.robots3d ? '<button type="button" class="tgl" data-robots aria-pressed="true">Robots (' + s.robots3d.length + ")</button>" : "") +
        '<button type="button" class="tgl fsbtn" data-fs aria-pressed="false">⛶ Full screen</button>' +
        (s.r2s ? '</div><div class="v3dbar r2scbar" id="r2sbar" hidden>' : "") +
        '<span class="hint" id="pick">Left-drag: orbit · right-drag: look around · right-drag + W A S D Q E: fly (wheel = speed) · middle-drag: pan · F: frame · click an object to inspect and operate it</span></div></div>' +
        (imgs.length > 1 ? '<div class="sgal">' + imgs.map(function (im, i) { return '<button type="button" class="sg' + (im.col ? " sgcol" : "") + '" data-img="' + i + '" title="' + esc(im.cap) + '"><img loading="lazy" alt="' + esc(im.cap) + '" src="' + esc(im.src) + '">' + (im.col ? '<span class="sgtag">Isaac collision</span>' : "") + "</button>"; }).join("") + "</div>" +
          '<div class="ameta muted small" id="scap">' + esc(imgs[0].cap || "") + "</div>" : "") +
        (colImg >= 0 ? '<div class="ameta small"><button type="button" class="linkbtn" data-img="' + colImg + '">Isaac Sim\'s own collision view of this room</button> <span class="muted">— the same shapes Isaac draws with Show Collision Shapes (static colliders magenta, loose objects green / yellow). Compare it with "Collision only" in the 3D view.</span></div>' : "") +
        (s.room ? '<div class="ameta muted small">3D room: ' + s.room_n[0] + " objects, " + s.room_n[1] + " with their own 3D model; the rest are grey boxes of the right size." +
        (s.room_col ? " Collision view shows every placed asset plus the room's own colliders (" + Object.keys(s.room_col).map(function (k) { return s.room_col[k] + " " + (COLNAME[k] || k); }).join(", ") + ")." : s.workcell && s.workcell.floor ? " Collision view includes each room shell and the corridor's structural design." : " The room's own walls and benches have no collision export yet.") + "</div>" : "")
      : '<div class="dimg none muted">No picture yet.</div>';
    var stab = s.stab ? OL.pill(s.stab.status === "pass" ? "pass" : (s.stab.status === "fail" ? "fail" : "pending")) + ' <span class="muted small">' + esc((s.stab.ev === "formal" ? "formal run" : s.stab.ev === "dev" ? "development check only" : "") + (s.stab.batch ? " · " + s.stab.batch : "")) + "</span>" : OL.pill(s.status);
    var opsPanel = s.workcell ? '<section class="dsec"><h3>' + esc(s.workcell.size || "移动工作站 · 16 × 10 米") + '</h3>' +
      (s.workcell.floor_link ? '<p><a class="tgl" href="#scenes/' + esc(s.workcell.floor_link) + '">打开五室移动操作实验室 →</a></p>' : "") +
      (s.workcell.floor ? '<p>走廊设计净宽 2.2 米，五间房沿两侧布置。可切换到各房间检查内部。跨门、避让和带载交接尚待原生验证。</p>' : "") +
      (s.workcell.views ? s.workcell.views.map(function (v,i) { return '<button type="button" class="tgl" data-room-view="' + i + '">' + esc(v.name) + '</button>'; }).join(" ") : "") +
      '<p>样品台与 CdS 工位之间有一条 ' + esc(s.workcell.length_m) + ' 米的空载路线。固定朝向、双臂收拢时，CPU 净空下界为 ' + esc(s.workcell.clearance_cm) + ' 厘米。拖动滑块可查看两个停靠位。</p>' +
      (s.workcell.floor ? '<p><label>路线 <select data-travel-route><option value="local">CdS 房内 · 双工位</option><option value="corridor">楼层走廊 · L0 门外至 L2 门外</option></select></label></p><p class="small">走廊段长 31.4 米，按通道净宽与收臂外廓估算，单侧余量约 38 厘米。两段分别预演；中间的门尚未验证。</p>' : "") +
      '<label>移动底盘 <input type="range" min="0" max="100" value="0" step="1" data-travel aria-label="移动底盘路线进度"></label> <output data-travel-state aria-live="polite">打开 3D 后可预演</output> <button class="tgl" type="button" data-travel-reset>返回原始位置</button>' +
      '<p><button class="tgl" type="button" data-arm-stop="0" data-pose="0">样品台 · 接近</button> <button class="tgl" type="button" data-arm-stop="0" data-pose="1">样品台 · 抓取姿态</button> <button class="tgl" type="button" data-arm-stop="1" data-pose="0">CdS 板架 · 接近</button> <button class="tgl" type="button" data-arm-stop="1" data-pose="1">CdS 板架 · 放置姿态</button></p><p class="small">橙线显示机械臂的逆运动学解。两个停靠位都已求得目标和上方 10 厘米的接近姿态。橙线显示原空载方案分别采用的两条手臂；下方抓放回放使用单臂候选。</p>' +
      '<details data-contact-panel><summary><b>样品板抓放 · CPU 接触回放</b></summary>' +
      '<p>从样品台取板，带载移动，在 CdS 板架上承重后松手。可对比原夹指与可拆夹垫，查看每帧的接触力。</p>' +
      '<p><label>试验 <select data-contact-run><option value="nominal">夹垫 · 去程</option><option value="return">夹垫 · 回程</option><option value="original_fingers">原夹指 · 去程</option></select></label> <button type="button" class="tgl" data-contact-inspect>在 3D 中查看</button> <button class="tgl" type="button" data-contact-restore>还原样品板</button></p>' +
      '<p><label>阶段 <select data-contact-phase disabled></select></label> <label>时间 <input data-contact-time type="range" min="0" max="0" value="0" disabled></label></p>' +
      '<p><output data-contact-readout>展开后读取仿真记录</output></p><p class="small" data-contact-summary></p>' +
      '<p class="small">板和夹垫按仿真采样位姿回放。试验使用假定总质量 50 g 的板，手的运动由位置伺服给定。带载跨门、整臂碰撞和原生抓放仍待验证。</p></details>' +
      '<h3>CdS 仪器接口</h3><p><button class="tgl" type="button" data-find="cds:plateloc">定位封板机</button> <button class="tgl" type="button" data-find="cds:cytation5">定位读板机</button> <button class="tgl" type="button" data-find="cds:ot2">定位 OT-2</button></p>' +
      '<p class="small">选中封板机或读板机后点 Operate，可伸缩载台并读回模型位移。OT-2 的 96 孔程序有仿真回放；网页尚未开放移液指令。封膜与光谱测量也未在网页实现。加热器和振荡器在这条实验流程里未启用。房间设备清单可逐台查看已有的关节测试。</p></section>' : "";
    return (currentRelease ? releaseDetails(currentRelease, s.name_zh || s.name) : "") + media + opsPanel +
      '<div class="dhead"><div class="dkind">Scene · ' + esc(s.kind) + " · " + esc(s.disc) + (s.disc2 ? " + " + esc(s.disc2) : "") + " · " + esc(s.origin) + '</div><h2>' + esc(stdLabel(s.id)) + "</h2>" +
      (stdLabel(s.id) !== s.name ? '<div class="muted">' + esc(s.name) + "</div>" : "") +
      (s.name_zh && s.name_zh !== s.name ? '<div class="muted">' + esc(s.name_zh) + "</div>" : "") +
      (s.formerly && s.formerly.length ? '<div class="muted small">Formerly: ' + s.formerly.map(esc).join("; ") + "</div>" : "") + "</div>" +
      '<div class="dverdict ' + MATCLS[s.mat] + '"><span class="gpill ' + MATCLS[s.mat] + '">' + esc(s.mat) + "</span><p>" + esc(MAT_TIP[s.mat]) +
        (s.sup_by ? " Replaced by " + (byS[s.sup_by] ? byS[s.sup_by].name : esc(s.sup_by)) + " (proposed by Step 1; waiting for your confirmation)." : "") + "</p></div>" +
      (function () {
        var L = window.LAB_FAMILIES, sc = L && (L.program || []).filter(function (x) { return x.lab === s.id; })[0];
        if (!sc) return "";
        return sec("代表实验与评级", '<p class="muted small">' + esc(sc.theme) + '（与“代表实验与评级”页一致）</p><ol class="lx-picks">' + sc.picks.map(function (p) {
          return "<li>" + lxGrade(p.grade, p.total) + lxLvBadge(p) + '<span class="lx-pn">' + (p.must ? '<span class="lx-flag">必做</span>' : "") + esc(p.name) + '<span class="lx-pwhy">' + esc(p.why) + "</span></span>" + lxRd(p) + "</li>"; }).join("") + "</ol>");
      })() +
      sec("Scene level", "<p>" + slchip(s.slv) + " <b>" + esc((SLV.filter(function (x) { return x[0] === s.slv; })[0] || [0, ""])[1]) + "</b> — " + esc(s.slv_why) + "</p><p><b>Next:</b> " + esc(s.slv_next) + "</p>" +
        '<p class="muted small">' + (s.slv_src === "step1" ? "Judged by step 1 in its scene catalog." : "Provisional, computed by HQ until step 1 judges this room.") + "</p>" +
        (s.l3c ? '<p class="small"><b>L3 checks so far</b> (step 1, 11-23): robot reach ' + s.l3c.reach[2] + " of " + s.l3c.reach[1] + " operation points tested" +
          (s.l3c.reach[3] ? " (fume hoods " + s.l3c.reach[4] + " of " + s.l3c.reach[3] + ")" : "") + "; door, lid and drawer swing: " + s.l3c.sweep[1] + " of " + s.l3c.sweep[0] + " joints clear" +
          (s.l3c.sweep[2].length ? " — hits: " + esc(s.l3c.sweep[2].map(function (h) { return h[0] + " " + h[1].replace(/_joint$/, "") + (h[2] ? " → " + h[2] : ""); }).join("; ")) : "") + ".</p>" : "") +
        (s.qb && s.qb[0] !== "not_a_base_lab" ? '<p class="small"><b>Quality floor</b> (your four approved rooms): ' + (s.qb[0] === "meets" ? '<span class="ok">meets it</span>' : '<span class="warn">gaps: ' + esc(s.qb[1].join("; ")) + "</span>") + "</p>" : "") +
        '<details><summary class="muted small">How scene levels are decided</summary><ol class="slvlist">' + SLV.map(function (x) { return "<li>" + slchip(x[0]) + " <b>" + esc(x[1]) + "</b> — " + esc(x[2]) + "</li>"; }).join("") + "</ol></details>") +
      buildSection(s) + paperSection(s) + shootSection(s) + laySection(s) +
      chkSection(s) +
      (s.trials ? sec("Robot tasks rehearsed in Studio (demo candidates)", trialCards(s.trials) + '<p class="muted small">CPU physics rehearsals of this room\'s G5 demo candidates. G5 passes only with the formal GPU demonstration in Isaac Sim.</p>') : "") +
      (s.prof ? '<section class="dsec" id="profsec"><h3>Room profile (for task planning)</h3><p class="muted small">Loading…</p></section>' : "") +
      accSec +
      sec(currentRelease ? "Historical stability and moving-part checks" : "Does it move?", '<dl class="kv"><dt>Stability check</dt><dd>' + stab + "</dd><dt>Moving parts</dt><dd>" + esc(mechTxt(s) || "not counted yet") +
        "</dd><dt>Objects that can be picked up</dt><dd>" + (s.pick == null ? "not counted yet" : s.pick) + "</dd><dt>Robot</dt><dd>" + esc(s.robot || "none placed") + "</dd></dl>") +
      sec("What it can do", (s.fr && s.fr.length ? '<p class="ok"><b>Ready for</b></p>' + flist(s.fr) : (s.ready.length ? '<p class="ok"><b>Ready for:</b> ' + s.ready.map(esc).join(", ") + "</p>" : '<p class="muted">Not ready for any experiment yet.</p>')) +
        (s.fc && s.fc.length ? "<p><b>Close to</b></p>" + flist(s.fc) : (s.close.length ? "<p><b>Close to:</b></p>" + list(s.close) : "")) +
        (s.fn_no && s.fn_no.length ? "<details><summary>Not possible here (" + s.fn_no.length + ")</summary>" + flist(s.fn_no) + "</details>" : (s.no.length ? "<p><b>Not possible here:</b></p>" + list(s.no) : ""))) +
      sec("Can each instrument be operated?", opTable(s, items)) +
      sec("What is in it" + (nLib ? " (" + ops.length + " of " + nLib + " library assets operable)" : ""),
        items.length ? (ops.length ? '<p class="muted small">Operable (level L2 or higher)</p><div class="salist">' + ops.map(function (x) { return assetLine(x.id, x); }).join("") + "</div>" : "") +
          (lib.length ? '<p class="muted small">Only a surface, not stable, or not assessed</p><div class="salist">' + lib.map(function (x) { return assetLine(x.id, x); }).join("") + "</div>" : "") +
          (other.length ? '<details><summary class="muted small">Room fixtures and items not in the asset library (' + other.length + ")</summary><div class=\"salist\">" + other.map(function (x) { return assetLine(x.id, x); }).join("") + "</div></details>" : "")
        : '<p class="muted">No asset list for this scene yet.</p>') +
      sec("Used together", s.ut && s.ut.length ? s.ut.map(function (u) {
          var together = u[2].length > 1 ? u[2] : [];
          return '<p class="small"><b>' + esc(u[0]) + "</b> · " + (u[3] ? '<span class="ok">all placed together</span>' : (together.length ? together.length + " of " + u[1].length + " placed together" : "not placed together")) + "</p>" +
            '<div class="chips">' + u[1].map(function (id) { return '<span class="' + (together.indexOf(id) >= 0 || u[3] ? "togeth" : "apart") + '">' + aChip(id) + "</span>"; }).join("") + "</div>";
        }).join("") + '<p class="muted small">Groups from the 11-22 pairing rule. Highlighted = within 1.5 m of each other in this room (step1\'s check).</p>' : "") +
      sec("Status", "<p>" + esc(s.summary) + "</p>") +
      sec("Appearance", s.appearance ? "<p>" + esc(s.appearance) + "</p>" : "");
  }
  // one row per instrument placed in the room: is it operable, which of its moving parts were shown to work, which
  // parts it has by function, whether its lid comes off, and a button that finds it in the 3D room
  function opTable(s, items) {
    var seen = {}, rows = items.filter(function (x) { var a = byA[x.id]; if (!a || a.cls !== "Instruments" || seen[x.id]) return false; seen[x.id] = 1; return true; });
    if (!rows.length) return "";
    var order = { ok: 0, part: 1, no: 2, fixture: 3 };
    rows.sort(function (x, y) { return order[opStatus(byA[x.id])[0]] - order[opStatus(byA[y.id])[0]] || byA[x.id].name.localeCompare(byA[y.id].name); });
    var n = { ok: 0, part: 0, no: 0, fixture: 0 }; rows.forEach(function (x) { n[opStatus(byA[x.id])[0]]++; });
    return '<p class="small"><span class="opdot" style="background:#2f9e44"></span>' + n.ok + ' operable · <span class="opdot" style="background:#f08c00"></span>' + n.part +
      ' move but not shown to work · <span class="opdot" style="background:#e03131"></span>' + n.no + " not operable" + (s.room ? ' · in the 3D view choose <b>Operable?</b> to see them coloured' : "") + "</p>" +
      '<div class="optable"><div class="oprow ophead"><span>Instrument</span><span>Level</span><span>Moving parts shown to work (F1 test)</span><span>Parts by function</span><span></span></div>' +
      rows.map(function (x) {
        var a = byA[x.id], st = opStatus(a);
        return '<div class="oprow"><span><i class="opdot" style="background:' + st[1] + '"></i><a href="#assets/' + encodeURIComponent(a.id) + '">' + esc(assetTitle(a)) + "</a></span><span>" + lchip(a.lv) + "</span><span>" +
          (a.fj && a.fj[0] ? a.fj[1] + " of " + a.fj[0] : '<span class="muted">none tested</span>') + "</span><span>" + (a.ar_n ? a.ar_n + " working part" + (a.ar_n === 1 ? "" : "s") : '<span class="muted">none</span>') +
          (a.lid ? ' · lid ' + esc(a.lid[0][1] === "same" ? "fused" : a.lid[0][1] === "free" ? "comes off" : a.lid[0][1]) : "") + "</span><span>" +
          (s.room ? '<button type="button" class="tgl" data-find="' + esc(a.id) + '">Find in 3D</button>' : "") + "</span></div>";
      }).join("") + "</div>" +
      '<p class="muted small">Operable = level L2 or higher: collision body, and for instruments at least one moving part opened in F1\'s physics test. Whether the robot can reach and use each one is checked per room by step 1 (acceptance G5).</p>';
  }
  function fillProfile(s) {
    fetch(new URL(s.prof, document.baseURI).href).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (p) {
      var el = $("#profsec"); if (!el || !p) return;
      var vc = function (ops) { var n = {}; ops.forEach(function (o) { n[o[2]] = (n[o[2]] || 0) + 1; }); return Object.keys(n).map(function (k) { return opv(k) + " " + n[k]; }).join(" "); };
      var fit = p.stations.filter(function (x) { return x.robot && x.robot.chassis_fits !== false; }).length;
      el.innerHTML = "<h3>Room profile (for task planning)</h3>" +
        '<p><b>' + esc(p.type) + "</b> · functions: " + esc(p.functions.join(", ")) + "</p>" +
        '<p class="small">' + p.stations.length + " stations (" + fit + " where a mobile base fits) · " + p.instruments.length + " instruments · " + p.experiments.length + " experiments · safety: " +
          esc(Object.keys(p.safety).map(function (k) { return k.replace(/_/g, " ") + " " + p.safety[k]; }).join(", ")) + "</p>" +
        (p.interference.length ? '<div class="small"><b>Interference and access</b><ul>' + p.interference.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>" : "") +
        (p.proposals && p.proposals.length ? '<div class="small propbox"><b>Layout proposals, waiting for your approval</b> (where a mobile robot cannot reach a station)<ul>' +
          p.proposals.map(function (x) { return "<li><b>" + esc(x[0]) + "</b>: " + esc(x[1]) + "</li>"; }).join("") + '</ul><span class="muted">Nothing changes until you approve. Tell HQ "approve the layout proposals" (or which ones).</span></div>' : "") +
        "<details><summary><b>Stations</b> (" + p.stations.length + ')</summary><div class="optable">' + p.stations.map(function (x) {
          var r = x.robot || {};
          return '<div class="oprow prow"><span><b>' + esc(x.id) + "</b></span><span>" + esc(r.kind || "") + "</span><span>" + (r.chassis_fits === false ? '<span class="warn">base does not fit (' + esc(String(r.clearance_m)) + " m)</span>" : r.kind ? '<span class="ok">fits</span>' : "") +
            "</span><span>" + esc(x.inst.join(", ")) + "</span></div>";
        }).join("") + "</div></details>" +
        "<details><summary><b>Instruments and their operations</b> (" + p.instruments.length + ')</summary><ul class="oplist">' + p.instruments.map(function (x) {
          var a = byA[x.id];
          return "<li><b>" + (a ? '<a href="#assets/' + encodeURIComponent(x.id) + '">' + esc(assetTitle(a)) + "</a>" : esc(x.id)) + "</b> <span class=\"muted small\">@ " + esc(x.st) + "</span> " + vc(x.ops) + '<div class="small muted">' + esc(x.role) + "</div></li>";
        }).join("") + "</ul></details>" +
        "<details><summary><b>Experiments</b> (" + p.experiments.length + ')</summary><ul>' + p.experiments.map(function (x) {
          return "<li>" + esc(x.t) + ' <span class="muted small">(' + esc(x.pre || "") + ")</span>" + (x.miss.length ? '<div class="small muted">Missing: ' + esc(x.miss.join("; ")) + "</div>" : "") + "</li>";
        }).join("") + "</ul></details>" +
        '<p class="muted small">Machine-readable profile by step 1 (ROOM_PROFILES v1), built from today\'s scene measurements and F1\'s instrument operation profiles; the task planner reads the same file. Stand-points are a geometric pre-check; reach per operation point (IK) and door-swing checks come next.</p>';
    });
  }
  function bindPlateContact(panel) {
    if (!panel) return;
    var run = panel.querySelector("[data-contact-run]"), phase = panel.querySelector("[data-contact-phase]");
    var range = panel.querySelector("[data-contact-time]"), info = panel.querySelector("[data-contact-readout]");
    var summary = panel.querySelector("[data-contact-summary]"), data, pending, inspecting = false;
    var names = {settle:"起始支撑",approach:"接近样品板",grip:"夹紧",lift:"提起",carry0:"收臂进入运输姿态",carry1:"带载行驶一段",carry2:"带载行驶二段",carry3:"到达目标工位",approach_holder:"接近放置位",lower:"下降",seat:"确认承重",release:"松手",clear:"离开",rest:"静置"};
    function frame(focus) {
      if (!data) return;
      var record = data.runs[run.value], row = record.rows[Number(range.value)];
      phase.value = row[0];
      info.textContent = names[row[0]] + " · " + row[1].toFixed(2) + " s · 左指 " + row[8].toFixed(2) + " N / 右指 " + row[9].toFixed(2) + " N · 样品台 " + row[10].toFixed(2) + " N / 板架 " + row[11].toFixed(2) + " N · 板底高度 " + (row[4]*1000).toFixed(1) + " mm";
      summary.textContent = (record.first_failure === "open_approach_clear" ? "已停在接近阶段：原指尖在夹紧指令前就与板接触。" : "接触试验通过 · 运输时最大相对偏移 " + record.max_slip_mm.toFixed(2) + " mm。") + "单臂候选有 " + data.kinematics.waypoints + " 个位置与姿态解，最小关节余量 " + data.kinematics.min_margin_rad.toFixed(3) + " rad。";
      if (inspecting && viewer) viewer.showPlateContact(row, run.value !== "original_fingers", focus);
    }
    function choose() {
      if (!data) return;
      var rows = data.runs[run.value].rows;
      phase.replaceChildren();
      rows.forEach(function (r,i) {
        if (i && r[0] === rows[i-1][0]) return;
        var opt = document.createElement("option");
        opt.value = r[0]; opt.textContent = names[r[0]]; phase.appendChild(opt);
      });
      range.max = String(rows.length-1); range.value = 0; range.disabled = phase.disabled = false; frame(true);
    }
    function load() {
      if (pending) return pending;
      pending = fetch(new URL("assets/scenes/auto_sbl_cds/plate_contact.json", document.baseURI)).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (record) {
        if (record.schema !== "cds-plate-contact/1") throw new Error("回放版本不匹配");
        data = record; choose();
      }).catch(function (err) { pending = null; info.textContent = "接触记录未载入 · " + err.message; });
      return pending;
    }
    panel.addEventListener("toggle", function () {
      if (panel.open) load(); else { inspecting = false; if (viewer) viewer.resetPlateContact(); }
    });
    run.addEventListener("change", choose);
    range.addEventListener("input", function () { frame(false); });
    phase.addEventListener("change", function () {
      var rows=data.runs[run.value].rows, selected=phase.value;
      var i=rows.findIndex(function (r) { return r[0] === selected; });
      while (i+1 < rows.length && rows[i+1][0] === selected) i++;
      range.value=String(i); frame(true);
    });
    panel.querySelector("[data-contact-inspect]").addEventListener("click", function () {
      inspecting = true;
      var sceneButton = document.querySelector("#room3d");
      if (sceneButton && !viewer) sceneButton.click();
      load().then(function () { frame(true); });
      var media = document.querySelector("#smedia"); if (media) media.scrollIntoView({block:"nearest"});
    });
    panel.querySelector("[data-contact-restore]").addEventListener("click", function () {
      inspecting = false; if (viewer) viewer.resetPlateContact();
    });
    // The user can request inspection before room geometry finishes loading.
    panel.addEventListener("roomready", function () { if (inspecting) frame(true); });
  }
  function bindScene(s) {
    if (!s) return;
    bindPlateContact(dbody.querySelector('[data-contact-panel]'));
    if (s.prof) fillProfile(s);
    var big = $("#sbig");
    var range = dbody.querySelector("[data-travel]");
    if (range) {
      dbody.querySelectorAll("[data-room-view]").forEach(function (button) {
        button.disabled = true;
        button.addEventListener("click", function () {
          if (viewer) {
            var v = s.workcell.views[Number(button.dataset.roomView)];
            viewer.setCut(!v.eye);
            dbody.querySelectorAll("[data-cut]").forEach(function (b) { b.setAttribute("aria-pressed", String((b.dataset.cut === "1") === !v.eye)); });
            if (v.eye) viewer.viewpoint(v.eye, v.target); else viewer.frame(v.box);
          }
        });
      });
      var feedback = dbody.querySelector("[data-travel-state]");
      var routeSelect = dbody.querySelector("[data-travel-route]");
      if (routeSelect) {
        routeSelect.disabled = true;
        routeSelect.addEventListener("change", function () {
          if (viewer && viewer.chooseRoute(routeSelect.value)) {
            range.value = 0; range.dispatchEvent(new Event("input"));
          }
        });
      }
      range.disabled = true;
      dbody.querySelectorAll("[data-arm-stop]").forEach(function (button) {
        button.disabled = true;
        button.addEventListener("click", function () {
          var stop = Number(button.dataset.armStop), pose = Number(button.dataset.pose);
          var result = viewer && viewer.previewArm(stop, pose);
          if (result) {
            if (routeSelect) routeSelect.value = "local";
            range.value = 100 * stop;
            feedback.textContent = button.textContent + " · " + result.arm + " · 最小关节余量 " + result.margin.toFixed(3) + " rad";
          }
        });
      });
      range.addEventListener("input", function () {
        var xy = viewer && viewer.previewTravel(Number(range.value) / 100);
        feedback.textContent = xy ? range.value + "% · x " + xy[0].toFixed(2) + " m / y " + xy[1].toFixed(2) + " m" : "移动底盘尚未载入";
      });
      dbody.querySelector("[data-travel-reset]").addEventListener("click", function () {
        if (viewer) viewer.resetTravel();
        range.value = 0; feedback.textContent = "已恢复场景的初始位置";
      });
    }
    dbody.querySelectorAll("[data-find]").forEach(function (b) { b.addEventListener("click", function () {
      var id = b.getAttribute("data-find"), box = $("#smedia");
      if (box) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      if (viewer && viewer.selectId) { if (viewer.selectId(id)) viewer.focus(); return; }
      pendingFind = id; var r3 = $("#room3d"); if (r3 && !r3.hidden) r3.click();
    }); });
    dbody.querySelectorAll("[data-img]").forEach(function (b) { b.addEventListener("click", function () {
      var im = (s.imgs || [])[+b.getAttribute("data-img")]; if (!im || !big) return;
      stopViewer(); var box = $("#smedia"); box.classList.remove("live"); big.hidden = false; big.src = im.src; var cap = $("#scap"); if (cap) cap.textContent = im.cap || "";
      if (b.classList.contains("linkbtn")) box.scrollIntoView({ block: "nearest", behavior: "smooth" }); var r = $("#room3d"); if (r) r.hidden = false; var bar = $("#v3dbar"); if (bar) bar.hidden = true;
    }); });
    // ---- real2sim scenes: versions (with / without instruments, room type, removals) and deleting objects
    var R2 = { ver: 0, removed: {}, ghost: true, room: null };
    function r2sNames() { var n = {}; if (R2.room) (R2.room.items || []).concat(R2.room.instances || []).forEach(function (x) { n[x.rid] = x.name; }); return n; }
    function r2sDraw() {
      var el = $("#r2sbar"); if (!el || !R2.room) return;
      var vs = R2.room.versions || [], cur = vs[R2.ver] || vs[0] || { hide: [], label: "" }, names = r2sNames();
      var rm = Object.keys(R2.removed), inV = {}; (cur.hide || []).forEach(function (r) { inV[r] = 1; });
      var extra = rm.filter(function (r) { return !inV[r]; }), back = (cur.hide || []).filter(function (r) { return !R2.removed[r]; });
      var cnt = {}; rm.forEach(function (r) { var k = String(names[r] || r).split(" ")[0]; cnt[k] = (cnt[k] || 0) + 1; });
      var summ = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 14).map(function (k) { return esc(k) + (cnt[k] > 1 ? " ×" + cnt[k] : ""); }).join("、");
      el.innerHTML = '<span class="seg" role="group" aria-label="版本">' + vs.map(function (v, i) {
          return '<button type="button" data-r2v="' + i + '" aria-pressed="' + (i === R2.ver) + '" title="' + esc(v.note || "") + '">' + esc(v.label) + (v.l0 === "PASS" ? " · L0 PASS" : (v.id === "full" ? "" : " · 物理检查待做")) + "</button>"; }).join("") + "</span>" +
        '<button type="button" class="tgl" data-r2g aria-pressed="' + R2.ghost + '">被删物件：' + (R2.ghost ? "红色标出" : "隐藏") + "</button>" +
        '<span class="small r2srm">' + (rm.length ? '<i class="r2sdot"></i><b>删掉 ' + rm.length + " 件</b>：" + summ + (Object.keys(cnt).length > 14 ? " 等" : "") : "这个版本没有删掉物件。") +
        (extra.length || back.length ? ' <span class="muted">（在“' + esc(cur.label) + '”上你又删了 ' + extra.length + " 件" + (back.length ? "、放回 " + back.length + " 件" : "") + '）</span> <button type="button" class="jchip" data-r2undo>撤销我的修改</button> <button type="button" class="jchip" data-r2req>保存为新版本（生成请求）</button>' : ' <span class="muted">点一件物体，再点“删除这件”；红色的点一下可放回。</span>') +
        "</span><div id=\"r2sreq\" class=\"r2sreq\"></div>";
    }
    function r2sApply() { if (viewer && viewer.setHidden) viewer.setHidden(Object.keys(R2.removed), R2.ghost); r2sDraw(); }
    function r2sSetVersion(i) { R2.ver = i; R2.removed = {}; ((R2.room.versions[i] || {}).hide || []).forEach(function (r) { R2.removed[r] = 1; }); r2sApply(); var c = $("#sinfo"); if (c) c.remove(); }
    function r2sReady() {
      var el = $("#r2sbar"); if (!el) return; el.hidden = false;
      if (R2.room) { r2sApply(); return; }
      fetch(new URL(s.room, document.baseURI).href).then(function (r) { return r.json(); }).then(function (room) { R2.room = room; r2sSetVersion(0); });
      el.addEventListener("click", function (e) {
        var b = e.target.closest("[data-r2v],[data-r2g],[data-r2undo],[data-r2req],[data-r2copy]"); if (!b || !R2.room) return;
        if (b.hasAttribute("data-r2v")) { r2sSetVersion(+b.getAttribute("data-r2v")); return; }
        if (b.hasAttribute("data-r2g")) { R2.ghost = !R2.ghost; r2sApply(); return; }
        if (b.hasAttribute("data-r2undo")) { r2sSetVersion(R2.ver); return; }
        if (b.hasAttribute("data-r2copy")) { var ta = el.querySelector("textarea"); if (ta) { ta.select(); try { navigator.clipboard.writeText(ta.value); } catch (x) { document.execCommand("copy"); } b.textContent = "已复制"; } return; }
        if (b.hasAttribute("data-r2req")) {
          var cur = R2.room.versions[R2.ver] || { id: "full" }, rm = Object.keys(R2.removed);
          var req = { lab: s.r2s.lab, from: "full", base_version: cur.id, remove: rm, name: "custom-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, ""), requested_utc: new Date().toISOString().slice(0, 19) + "Z" };
          var txt = JSON.stringify(req, null, 1), blob = URL.createObjectURL(new Blob([txt], { type: "application/json" }));
          $("#r2sreq").innerHTML = '<p class="small">把这段发给 HQ（或下载文件发过来）：代理会在完整版上把这 ' + rm.length + " 件设为不激活，重导 3D、跑 5.1 物理检查，完成后它会出现在上面的版本按钮里。</p>" +
            '<textarea readonly rows="5">' + esc(txt) + '</textarea><div class="small"><button type="button" class="jchip" data-r2copy>复制</button> <a class="jchip" download="' + esc(req.name) + '.json" href="' + blob + '">下载 JSON</a></div>';
        }
      });
    }
    var btn = $("#room3d"); if (!btn) return;
    btn.addEventListener("click", function () {
      var box = $("#smedia"), st = $("#v3dstat"), bar = $("#v3dbar"), pick = $("#pick");
      btn.hidden = true; st.textContent = "Loading the room…";
      import(new URL("assets/viewer3d.js" + (window.OL_BUILD ? "?v=" + window.OL_BUILD : ""), document.baseURI).href).then(function (m) {
        stopViewer();
        viewer = window.__olViewer = m.mountRoom(box, new URL(s.room, document.baseURI).href, function (msg) {
          st.textContent = msg;
          if (!msg) { var contact = dbody.querySelector("[data-contact-panel]"); if (contact) contact.dispatchEvent(new Event("roomready")); if (range) { if (routeSelect) routeSelect.disabled = false; range.disabled = false; dbody.querySelectorAll("[data-arm-stop],[data-room-view]").forEach(function (b) { b.disabled = false; }); feedback.textContent = "可拖动预演"; } box.classList.add("live"); if (big) big.hidden = true; bar.hidden = false; if (s.r2s) r2sReady(); if (pendingFind && viewer && viewer.selectId(pendingFind)) { viewer.focus(); } pendingFind = null; }
        }, function (hit) {
          var card = $("#sinfo"); if (card) card.remove();
          if (!hit) return;
          if (hit.robot) {
            var rdiv = document.createElement("div"); rdiv.className = "sinfo"; rdiv.id = "sinfo";
            rdiv.innerHTML = '<button type="button" class="sx" data-si="close" aria-label="Close">✕</button><b>Robot: ' + esc(ROBOTNAME[hit.robot.model] || hit.robot.model) + "</b>" +
              '<div class="muted small">' + esc(String(hit.id).replace(/^robot:/, "")) + " · " + (hit.robot.kind === "fixed" ? "fixed on its stand" : "mobile base") + (hit.robot.reach ? " · arm reach " + hit.robot.reach + " m" : "") + "</div>" +
              '<div class="small muted">Simplified model for viewing (step 1, at most 30,000 triangles), placed and posed as in the simulation scene.</div>';
            box.appendChild(rdiv);
            rdiv.addEventListener("click", function (e) { if (e.target.closest('[data-si="close"]')) { viewer.clearSelection(); rdiv.remove(); } });
            return;
          }
          var a = byA[hit.id], nm = a ? assetTitle(a) : String(hit.name || hit.id).replace(/^unknown:/, "").replace(/_/g, " ");  // room.json names the extra items
          var aa = a || (hit.art ? { id: hit.id, ar: hit.art, jm: null, name: nm, ar_n: 1 } : null);   // real2sim: agent-exported joint file
          if (s.r2s && hit.name) nm = hit.name;
          var div = document.createElement("div"); div.className = "sinfo"; div.id = "sinfo";
          div.innerHTML = '<button type="button" class="sx" data-si="close" aria-label="Close">✕</button><b>' + esc(nm) + "</b>" +
            (a ? '<div class="sim">' + lchip(a.lv) + assetPill(a) + srcTag(a.src) + '</div><div class="muted small">' + esc(a.sub) + " · " + esc(a.lv_why || "") + "</div>" +
              (a.fj && a.fj[0] ? '<div class="small">Moving parts: ' + a.fj[1] + " of " + a.fj[0] + " opened fully in F1's test</div>" : "") +
              (a.col_n != null ? '<div class="small">Collision: ' + a.col_n + " shape" + (a.col_n === 1 ? "" : "s") + (a.parts ? " · " + a.parts + " rigid bod" + (a.parts === 1 ? "y" : "ies") : "") + "</div>" : "") +
              '<div class="small"><i class="opdot" style="background:' + opStatus(a)[1] + '"></i>' + esc(opStatus(a)[2]) + "</div>" +
              (a.lid ? '<div class="small">Lid: ' + a.lid.map(function (l) { return esc(LIDTXT[l[1]] || l[1]); }).filter(function (x, i, r) { return r.indexOf(x) === i; }).join("; ") + "</div>" : "")
              : (hit.art ? '<div class="small">载入的模型含关节接口，可在网页预演。</div>' : '<div class="muted small">Not in the asset library (room fixture or extra item).</div>')) +
            (s.r2s && hit.rid ? '<div class="small muted">' + (R2.removed[hit.rid] ? "这件在当前版本里已删除（红色）" : "") + "</div>" : "") +
            '<div class="sbtns"><button type="button" class="tgl" data-si="iso" aria-pressed="false">Show only this</button>' +
            (a && a.col ? '<button type="button" class="tgl" data-si="col" aria-pressed="false">Its collision</button>' : "") +
            (a && a.jm ? '<button type="button" class="tgl" data-si="jm" aria-pressed="false">Moving parts</button>' : "") +
            (aa && aa.ar_n ? '<button type="button" class="tgl" data-si="ops" aria-pressed="false">Operate' + (a ? " (" + a.ar_n + ")" : "") + "</button>" : "") +
            (s.r2s && hit.rid ? '<button type="button" class="tgl" data-si="del">' + (R2.removed[hit.rid] ? "放回" : "删除这件") + "</button>" : "") +
            '<button type="button" class="tgl" data-si="focus">Focus</button>' + (a ? '<a class="tgl" href="#assets/' + encodeURIComponent(hit.id) + '">Details →</a>' : "") + "</div>" +
            '<div class="sfun" hidden></div>';
          box.appendChild(div);
          div.addEventListener("click", function (e) {
            var b = e.target.closest("[data-si]"); if (!b || !viewer) return;
            var k = b.getAttribute("data-si"), on = b.getAttribute("aria-pressed") !== "true";
            if (k === "close") { viewer.clearSelection(); div.remove(); return; }
            if (k === "focus") { viewer.focus(); return; }
            if (k === "del") { if (R2.removed[hit.rid]) delete R2.removed[hit.rid]; else R2.removed[hit.rid] = 1; r2sApply(); b.textContent = R2.removed[hit.rid] ? "放回" : "删除这件"; return; }
            b.setAttribute("aria-pressed", String(on));
            if (k === "iso") viewer.isolate(on);
            if (k === "col") viewer.selCollision(on);
            if (k === "jm") viewer.selJoints(a.jm, on);
            if (k === "ops") {
              var pan = div.querySelector(".sfun"); pan.hidden = !on;
              if (on && !pan.innerHTML) getArtic(aa).then(function (ar) {
                if (!ar) { pan.textContent = "No moving-part data for this asset."; return; }
                pan.innerHTML = functionsHtml(ar, aa);
                bindFunctions(pan, ar, aa, { open: function (i, o2) {
                  if (!viewer) return;
                  var n = viewer.selSet(ar, i, o2);
                  if (ar.controls === "web_kinematic" && typeof i === "number") {
                    var out = pan.querySelector("output");
                    if (!out) { out = document.createElement("output"); pan.appendChild(out); }
                    var update = function () {
                      if (!out.isConnected || !viewer || !n) return;
                      var q = viewer.selectedJointPosition(i);
                      if (q != null) out.textContent = "载台位移 " + (1000*q).toFixed(1) + " mm（模型读回）";
                    };
                    update(); [250, 650, 1250, 2500].forEach(function (ms) { setTimeout(update, ms); });
                  }
                }, highlight: function (i) { return viewer ? viewer.selHighlight(ar, i) : 0; } });
              });
            }
          });
        });
        bar.addEventListener("click", function (e) {
          var rb = e.target.closest("[data-robots]");
          if (rb && viewer && viewer.setRobots) { var on = rb.getAttribute("aria-pressed") !== "true"; rb.setAttribute("aria-pressed", String(on)); viewer.setRobots(on); return; }
          var b = e.target.closest("[data-cut],[data-rm],[data-cb]"); if (!b || !viewer) return;
          var attr = b.hasAttribute("data-cut") ? "data-cut" : b.hasAttribute("data-rm") ? "data-rm" : "data-cb";
          bar.querySelectorAll("[" + attr + "]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          if (attr === "data-cut") viewer.setCut(b.getAttribute("data-cut") === "1");
          else if (attr === "data-cb") viewer.colourBy(b.getAttribute("data-cb"));
          else {
            var mode = b.getAttribute("data-rm"), cby = bar.querySelector(".cby"), ol = $("#oplegend");
            var al = $("#autolegend");
            if (cby) cby.hidden = !(mode === "both" || mode === "col"); if (ol) ol.hidden = mode !== "op"; if (al) al.hidden = mode !== "auto";
            if (mode === "op") viewer.setOpColours(opMap(s));
            if (mode === "auto") { var am = {}; (s.build.auto_ids || []).forEach(function (id) { am[id] = 0x12b886; }); viewer.setOpColours(am); viewer.setMode("op"); return; }
            viewer.setMode(mode);
          }
        });
      }).catch(function () { st.textContent = "3D viewing is not supported in this browser."; });
    });
    if (s.open3d && new URLSearchParams(location.search).get("view") === "3d") btn.click();
  }

  /* ---------- experiments ---------- */
  function expView() {
    return '<div class="rcount">' + EX.length + ' experiments and plans. "Scene ready in" means a room has everything except qualified robot skills; none can yet run end to end.</div>' +
      '<div class="rows"><div class="rhead erow"><span>Experiment</span><span>Steps</span><span>Scene ready in</span><span>What is missing</span></div>' +
      EX.map(function (e) {
        var r = lxRowOf(e.id), badges = r ? '<span class="lx-ebadges">' + lxLvBadge(r.t) + (r.t.grade ? lxGrade(r.t.grade, r.t.grade_total) : "") + (r.t.pick ? '<span class="lx-tag lx-pick">代表 · ' + esc(r.t.pick.code) + "</span>" : "") + "</span>" : "";
        return '<button type="button" class="erow" data-go="experiments:' + esc(e.id) + '"><span class="an"><b>' + esc(e.name) + "</b>" + badges + "<code>" + esc(e.suite) + "</code></span><span>" + esc(e.steps || "—") +
          "</span><span>" + (e.scene_ready_in.length ? e.scene_ready_in.map(function (id) { return '<span class="okchip">' + esc(stdLabel(id)) + "</span>"; }).join(" ") : '<span class="muted">none yet</span>') +
          '</span><span class="af">' + esc(e.gaps || e.missing) + "</span></button>";
      }).join("") + "</div>";
  }
  function expDetail(e) {
    var sec = function (t, body) { return body ? '<section class="dsec"><h3>' + t + "</h3>" + body + "</section>" : ""; };
    return '<div class="dhead"><div class="dkind">Experiment · ' + esc(e.suite) + '</div><h2>' + esc(e.name) + "</h2><code>" + esc(e.id) + "</code></div>" +
      '<dl class="kv"><dt>Steps</dt><dd>' + esc(e.steps || "—") + "</dd><dt>Runs end to end today</dt><dd>" + esc(e.runnable) + "</dd></dl>" +
      (function () {
        var r = lxRowOf(e.id); if (!r) return "";
        var t = r.t;
        return sec("在实验分类中", '<dl class="kv"><dt>分类</dt><dd>' + esc(r.d.n + " " + r.d.zh) + (r.g.label ? " · " + esc(r.g.label) : "") + " · " + esc(t.name) + "</dd>" +
          "<dt>学段 / 层次</dt><dd>" + lxLvBadge(t) + " " + esc(LF.tiers[t.tier]) + "</dd>" +
          (t.grade ? "<dt>评级</dt><dd>" + lxGrade(t.grade, t.grade_total) + " " + t.grade_total + " 分" + (t.pick ? "（" + esc(t.pick.code) + " 的代表实验）" : "") + "</dd>" : "") +
          "<dt>支持的实验室</dt><dd>" + (t.lab_ids.length ? t.lab_ids.map(sChip).join("") : '<span class="muted">' + esc(t.note || "暂无") + "</span>") + "</dd></dl>");
      })() +
      sec("Scene ready in", e.scene_ready_in.length ? '<div class="chips">' + e.scene_ready_in.map(sChip).join("") + "</div>" : '<p class="muted">No room has everything yet.</p>') +
      sec("Candidate scenes", e.scenes.length ? '<div class="chips">' + e.scenes.map(sChip).join("") + "</div>" : "") +
      sec("What is missing", "<p>" + esc(e.missing || "—") + "</p>") +
      sec("Instruments it needs", e.instruments.length ? '<div class="chips">' + e.instruments.map(aChip).join("") + "</div>" : "") +
      sec("Source check", e.source ? "<p>" + esc(e.source) + "</p>" : "");
  }

  /* ---------- drawer + routing ---------- */
  var drawer = $("#drawer"), dbody = $("#dbody"), lastFocus = null, viewer = null;
  function stopViewer() { exitFull(); if (viewer) { try { viewer.dispose(); } catch (e) { /* already gone */ } viewer = null; } }
  // which parts move with each joint (HQ export from the asset's USD), fetched when a 3D view needs it
  var articCache = {};
  function getArtic(a) {
    if (!a || !a.ar) return Promise.resolve(null);
    if (!articCache[a.id]) articCache[a.id] = fetch(new URL(a.ar, document.baseURI).href).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return articCache[a.id];
  }
  // readable part names from joint or mesh names: "Oven065_Button001_joint" → "Button 1", "door_left_joint" → "Door left"
  function jname(n) {
    var t = String(n).replace(/_(joint|slide|hinge)$/i, "");
    var parts = t.split("_");
    if (parts.length > 1 && /^[A-Za-z]+\d{2,}$/.test(parts[0])) parts.shift();          // drop an asset prefix such as Oven065
    t = parts.join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\bbtn\b/gi, "button").replace(/([A-Za-z])0*(\d+)\b/g, "$1 $2").replace(/\s+/g, " ").trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : String(n);
  }
  // moving parts grouped by what they are for (until F1's instrument operation profiles name each operation)
  var FGROUPS = [
    ["control", "Press & switch", /button|switch|key|power|start|stop|trigger|toggle|pedal|touch|mains/i],
    ["adjust", "Turn & adjust (knobs, valves, latches, clamps)", /knob|dial|valve|clamp|lever|screw|tighten|lock|latch|thumb|regulat/i],
    ["access", "Open & close (doors, lids, drawers)", /door|lid|hatch|cover|flap|window|sash|drawer|tray|gate|cap|shield|hood|panel|bezel/i],
    ["sample", "Sample holders & loading", /rack|holder|slot|carrier|cuvette|tube|plate|well|sample|probe|needle|syringe|magazine|carousel|cassette/i],
    ["mech", "Mechanisms (rotors, stages, arms, pumps)", /rotor|spindle|arm|stage|shaker|platform|head|carriage|plunger|piston|pump|drive|motor|wheel|slide|press|lift|elevat|sunwheel|^[xyz]_|_[xyz]_/i]];
  var NONFUNC = /foot|feet|level|caster|wheel_base|_height$/i;
  function fgroup(name) { for (var i = 0; i < FGROUPS.length; i++) if (FGROUPS[i][2].test(name)) return FGROUPS[i][0]; return "other"; }
  function jfull(j) {
    if (j.free) return j.type === "revolute" ? 90 : 0;
    var lo = j.lo == null ? 0 : j.lo, hi = j.hi == null ? 0 : j.hi; return Math.abs(hi) >= Math.abs(lo) ? hi : lo;
  }
  function jfunc(j) { var t = Math.abs(jfull(j)); if (j.reviewed === true) return !j.loop && j.links.length > 0 && t > 0; return !j.loop && j.links.length > 0 && !NONFUNC.test(j.name) && (j.type === "revolute" ? t >= 3 : t >= 0.004); }
  function groupIdx(ar, g) { return ar.joints.map(function (j, i) { return i; }).filter(function (i) { return jfunc(ar.joints[i]) && fgroup(ar.joints[i].name) === g; }); }
  // F1's per-joint physics test, from the joint markers: open / partly / none / untested
  var JST = { bench: ["#12707d", "isolated CPU cycle and no-command control verified"], formal: ["#0b5d2e", "confirmed in a formal contact-probe run"], open: ["#1f9d55", "opened fully in F1's physics test"], partly: ["#f08c00", "moved only partly in F1's test"], none: ["#d6336c", "did not move in F1's test"], untested: ["#8a94a6", "not tested by F1 yet"] };
  function jstatus(a, name) { if (a && a.src === "LabReplica" && a.labware && a.ar) return "bench"; var r = (a && a.jm || []).filter(function (x) { return x[0] === name; })[0]; return r ? r[4] : "untested"; }
  function jdesc(a, j) {
    var t = jfull(j), st = JST[jstatus(a, j.name)];
    return jname(j.name) + ": " + (j.type === "revolute" ? "hinge, " + (j.free ? "turns freely" : "0 → " + Math.round(t) + "°") : "slide, 0 → " + Math.round(t * 1000) + " mm") + " · " + st[1];
  }
  function functionsHtml(ar, a) {
    var groups = FGROUPS.map(function (g) { return [g[0], g[1]]; }).concat([["other", "Other moving parts"]]);
    var out = groups.map(function (g) {
      var idx = groupIdx(ar, g[0]); if (!idx.length) return "";
      return '<div class="fg"><div class="fgh"><b>' + esc(g[1]) + "</b>" + (idx.length > 1 ? '<button type="button" class="jchip fgall" data-fg="' + g[0] + '" aria-pressed="false">all ' + idx.length + "</button>" : "") + "</div><div class=\"fgc\">" +
        idx.slice(0, 40).map(function (i) {
          var j = ar.joints[i];
          return '<button type="button" class="jchip" data-j="' + i + '" aria-pressed="false" title="' + esc(jdesc(a, j)) + '"><i class="jst" style="background:' + JST[jstatus(a, j.name)][0] + '"></i>' + esc(jname(j.name)) + "</button>";
        }).join("") + "</div></div>";
    }).join("");
    if (!out) return '<p class="muted small">No working moving parts.</p>';
    return '<div class="fhead"><label class="small"><input type="checkbox" data-one checked> One part at a time</label><button type="button" class="jchip" data-reset>Close all</button></div>' +
      '<div class="fgroups">' + out + '</div><div class="fstat small" aria-live="polite">Point at a part to see it highlighted; click to operate it.</div>' +
      '<div class="jkey small"><span><i class="jst" style="background:#0b5d2e"></i>formally confirmed</span><span><i class="jst" style="background:#1f9d55"></i>works in F1 test</span><span><i class="jst" style="background:#f08c00"></i>partly</span><span><i class="jst" style="background:#d6336c"></i>no motion</span><span><i class="jst" style="background:#8a94a6"></i>untested</span></div>';
  }
  // ---- automated instruments: instrument function interface (IFI, OL-12) ----
  var AUTOTXT = { agent_call: "Operated by calling its functions (an agent drives its internal mechanism)", external_robot: "Operated directly by the robot (doors, lids, keys)",
    agent_call_axes_missing: "Automated, but the asset lacks the axes its functions need", agent_call_process_only: "Automated process (rotor or pump only)" };
  var POSKIND = { park: "Park", slot: "Deck slots", well: "Wells", handoff: "Hand-off points", station: "Stations" };
  function fillIfi(a) {
    var target = $("#ifisec");
    Promise.all([fetch(new URL(a.ifi, document.baseURI).href).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }), getArtic(a)]).then(function (r) {
      var d = r[0], ar = r[1], el = $("#ifisec"); if (!el || el !== target || !d) return;
      var jidx = function (name) { return ar ? ar.joints.map(function (j) { return j.name; }).indexOf(name) : -1; };
      var fmt = function (v) { return v == null ? "—" : (Math.round(v * 1000) / 1000).toString(); };
      var byk = {}; d.pos.forEach(function (p) { (byk[p.kind] = byk[p.kind] || []).push(p); });
      el.innerHTML = "<h3>Automated functions an agent can call</h3>" +
        "<p>" + esc(AUTOTXT[a.auto && a.auto[0]] || "Operated by calling its functions") + ". " + d.fun.length + " functions, " + d.pos.length + " named positions (" + d.val.reachable + " reachable), " + d.handoffs + " hand-off points · " +
          '<span class="muted small">' + esc(d.status === "cpu_kinematic_validated" ? "checked in CPU kinematics (all positions, collision with the housing and deck)" : "draft") + "</span></p>" +
        '<h4 class="opcat">Moving axes</h4><div class="optbl">' + d.mech.map(function (m) {
          return '<div class="oprow2 axrow"><span><code>' + esc(m.id) + "</code>" + (m.virtual ? ' <span class="muted small">virtual</span>' : "") + "</span><span>" + esc(m.type) + ", travel " + fmt(m.travel && m.travel.lower) + " – " + fmt(m.travel && m.travel.upper) + " " + esc(m.unit || "") +
            ", home " + fmt(m.home) + '</span><span class="small muted">speed ' + fmt(m.speed) + ", accel " + fmt(m.accel) + "</span><span class=\"small muted\">" + esc(m.src ? "default (no source)" : "") + "</span></div>";
        }).join("") + "</div>" +
        '<h4 class="opcat">Functions</h4><div class="optbl">' + d.fun.map(function (f) {
          return '<div class="oprow2 fnrow"><span><code>' + esc(f.id) + "</code></span><span>" + esc(f.label) +
            '<div class="small muted">' + f.params.map(function (p) { return esc(p[0]) + (p[4] ? " (" + esc(p[4].slice(0, 6).join("/")) + (p[4].length > 6 ? "…" : "") + ")" : p[2] ? " [" + esc(p[2]) + "]" : "") + (p[3] != null ? " = " + esc(String(p[3])) : ""); }).join(", ") + "</div>" +
            (f.pre.length ? '<div class="small muted">Needs: ' + esc(f.pre.join("; ")) + "</div>" : "") + "</span>" +
            '<span class="small muted">' + esc(f.avail === "implemented_by_runtime" ? "works in the instrument program" : (f.avail || "").replace(/_/g, " ")) + "</span>" +
            '<span class="small">' + studioLink("#asset=" + encodeURIComponent(a.id) + "&op=" + encodeURIComponent((f.iop && f.iop[0]) || f.id), "Studio") + "</span></div>";
        }).join("") + "</div>" +
        '<h4 class="opcat">Named positions</h4><p class="small muted">Click a position to drive the axes there in the 3D view above.</p>' +
        Object.keys(byk).map(function (k) {
          var xs = byk[k];
          return '<details class="posd"' + (k !== "well" ? " open" : "") + "><summary>" + esc(POSKIND[k] || k) + " (" + xs.filter(function (p) { return p.ok; }).length + " of " + xs.length + ' reachable)</summary><div class="fgc">' +
            xs.slice(0, 120).map(function (p) { return '<button type="button" class="jchip" data-pos="' + esc(p.id) + '" title="' + esc(Object.keys(p.t).map(function (k2) { return k2 + " = " + fmt(p.t[k2]); }).join(", ")) + '">' + (p.ok ? "" : "✗ ") + esc(p.id.replace(/^(well|slot|station|park|handoff)\./, "")) + "</button>"; }).join("") +
            (xs.length > 120 ? '<span class="muted small">+' + (xs.length - 120) + " more</span>" : "") + "</div></details>";
        }).join("") +
        (d.rules && d.rules.length ? "<details><summary><b>How it was checked</b> (" + d.rules.length + " collision rules, " + (d.ctrls || []).length + ' negative tests)</summary><ul class="small">' +
          d.rules.map(function (r) { return "<li><b>" + esc(r[0].replace(/_/g, " ")) + "</b> <span class=\"muted\">(" + esc(r[1].replace(/_/g, " ")) + (r[4] != null ? ", applied " + r[4] : "") + ")</span>: " + esc(r[2]) + ' <span class="muted">— ' + esc(r[3]) + "</span></li>"; }).join("") +
          (d.ctrls || []).map(function (c) { return "<li>" + (c[2] ? "✓" : "✗") + " negative test <b>" + esc(c[0].replace(/_/g, " ")) + "</b>: " + esc(c[1]) + "</li>"; }).join("") + "</ul></details>" : "") +
        (d.plans || []).map(function (P) {
          var c = P.check || {}, mins = c.s ? Math.round(c.s / 60) : null;
          return '<h4 class="opcat">Planned use in an experiment</h4><div class="planbox"><p><b>' + esc(P.step) + "</b></p>" +
            (c.ok != null ? '<p class="small">' + (c.ok ? '<span class="ok">✓ Runs end to end in the CPU kinematic check</span>' : '<span class="warn">✗ Does not run end to end yet</span>') +
              (c.trips ? " · " + c.trips + " pipetting trips" : "") + (c.tips ? ", " + c.tips + " tips" : "") + (c.col != null ? ", " + c.col + " collisions" : "") + (mins ? ", about " + mins + " minutes" : "") + "</p>" : "") +
            '<p class="small"><b>Deck:</b> ' + P.deck.map(function (x) { return "<code>" + esc(x[0]) + "</code> " + esc(x[1]); }).join(" · ") + "</p>" +
            '<ol class="small planseq">' + P.seq.map(function (x) { return "<li><code>" + esc(x[1]) + "</code>" + (x[4] ? " · " + x[4] + " trips" : "") + (x[2] ? ' <span class="muted">' + esc(x[2]) + "</span>" : "") +
              (x[3] && x[3] !== "可以" ? ' <span class="warn small">' + esc(x[3]) + "</span>" : ' <span class="ok small">ready</span>') + "</li>"; }).join("") + "</ol>" +
            (P.cannot.length ? '<p class="small"><b>Not possible yet</b></p><ul class="small">' + P.cannot.map(function (x) { return "<li>" + (x[3] ? '<span class="warn">blocking</span> ' : "") + "<b>" + esc(x[0]) + "</b> — " + esc(x[1]) + ' <span class="muted">(' + esc(x[2]) + ")</span></li>"; }).join("") + "</ul>" : "") +
            '<p class="muted small">' + esc(P.scope) + " · " + esc(P.at) + "</p></div>";
        }).join("") +
        (d.repairs && d.repairs.length ? "<details><summary><b>Repairs requested from F1</b> (" + d.repairs.length + ')</summary><ul class="small">' + d.repairs.map(function (x) {
          return "<li><b>" + esc(x[0]) + "</b> " + esc(x[1]) + (x[3] ? ' <div class="muted">For the titration: ' + esc(x[3]) + "</div>" : "") + "</li>"; }).join("") + "</ul></details>" : "") +
        (d.sugg.length || d.lim.length ? "<details><summary><b>Findings and limitations</b> (" + (d.sugg.length + d.lim.length) + ")</summary><ul>" + d.sugg.concat(d.lim).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></details>" : "") +
        '<p class="muted small">From the automated-instrument agent\'s function interface (OL-12). Speeds marked default come from engineering defaults, not the maker. Positions are checked in CPU kinematics, not yet in Isaac Sim.</p>';
      el.addEventListener("click", function (e) {
        var b = e.target.closest("[data-pos]"); if (!b || !viewer || !viewer.setJointValue) return;
        var p = d.pos.filter(function (x) { return x.id === b.getAttribute("data-pos"); })[0]; if (!p) return;
        var moved = 0;
        d.mech.forEach(function (m) { if (m.virtual || p.t[m.id] == null) return; var i = jidx(m.joint); if (i >= 0) { viewer.setJointValue(i, p.t[m.id]); moved++; } });
        el.querySelectorAll("[data-pos]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        var box = $("#amedia"); if (box) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
        if (!moved) b.title = "Its axes were not found in the web model";
      });
    });
  }
  // ---- F1 instrument operation profiles (IOP v1) ----
  var iopCache = {};
  function getIop(a) {
    if (!a || !a.iop) return Promise.resolve(null);
    if (!iopCache[a.id]) iopCache[a.id] = fetch(new URL(a.iop, document.baseURI).href).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return iopCache[a.id];
  }
  var OPCAT = [["access", "Open & close"], ["load_unload", "Load & unload"], ["control", "Control & set"], ["adjust", "Adjust"], ["observe", "Read & observe"], ["maintenance", "Maintain"], ["other", "Other"]];
  var OPV = { FUNCTIONAL: ["#1f9d55", "works"], PARTIAL: ["#f08c00", "partly shown"], DECORATIVE: ["#8e44ad", "decorative: moves, no effect"], MISSING: ["#d6336c", "part missing"], SOFTWARE_ONLY: ["#2f7fd8", "software interface only"] };
  var OPI = { physical_contact: "by hand", physical_button: "button", physical_knob: "knob", touchscreen: "touch screen", software_interface: "software", display: "display", unverified_interface: "interface unverified", unverified_readout: "readout unverified", scene_configuration_only: "scene setup" };
  function opv(v) { var x = OPV[v] || ["#8a94a6", v || "?"]; return '<span class="opv" style="--c:' + x[0] + '">' + esc(x[1]) + "</span>"; }
  function jointIdx(ar, names) { var out = []; if (!ar) return out; ar.joints.forEach(function (j, i) { if (names.indexOf(j.name) >= 0) out.push(i); }); return out; }
  // ---- Studio (debug console). Its address stays in this browser only (the site carries no host names). ----
  function studioLink(hash, label) { return hash ? '<a href="#" class="studiolink" data-studio="' + esc(hash) + '">' + esc(label || "Open in Studio") + " ↗</a>" : ""; }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-studio]"); if (!a) return; e.preventDefault();
    var base = ""; try { base = localStorage.getItem("olStudioBase") || ""; } catch (x) { /* storage blocked */ }
    if (!base) {
      base = (window.prompt("Address of the Studio debug console (for example …/studio/). It is kept only in this browser.") || "").trim();
      if (!base) return; if (!/\/$/.test(base)) base += "/"; try { localStorage.setItem("olStudioBase", base); } catch (x) { /* ignore */ }
    }
    window.open(base + a.getAttribute("data-studio"), "_blank", "noopener");
  });
  // Studio whole-room checkups: failure groups are HQ's reading of Studio's measured travel and hold
  var CHKCLS = {
    multiturn: ["Needs several turns", "Studio's rehearsal stops after about three quarters of a turn, so knobs and levelling feet rated for 2–10 turns cannot reach 85 % of their range. A limit of the rehearsal, not a fault in the model.", "Studio: turn multi-turn parts with repeated grips"],
    spin: ["Turns freely, no end stop", "Rotors, screws and endless knobs have no end stop, so the rule “reach 85 % of the range” cannot be met.", "Studio: judge free-turning parts by the turns made"],
    nostop: ["Lid or door without an end stop", "In our joint data this lid or door can swing without limit, so no rehearsal can judge it. A fault in the model, not counted as a rehearsal failure; Studio re-tests once F1 fixes it.", "F1: give these hinges their real opening angle"],
    hold: ["Did not stay at the target", "The part reached its target but did not hold it for the 10 frames required.", "Studio and F1: check the part's stop and damping"],
    short: ["Moved only part of its range", "The part was driven but stopped short of 85 % of its range.", "Check the part in Studio"],
    other: ["Other", "", "Check in Studio"]
  };
  var ROBOTNAME = { fr3_fixed: "Franka FR3 on a fixed stand", fr3_fixed_r2cell: "Franka FR3, fixed cell (R2)", fr3_fixed_r3cell: "Franka FR3, fixed cell (R3)",
    fr3_fixed_titrationcell: "Franka FR3, titration cell", fr3_arm: "Franka FR3 arm", mobile_umr_dual: "Dual-arm mobile robot (UMR)", mobile_single: "Single-arm mobile robot", mobile_driven: "Mobile base with arm" };
  // step1's layout rules (LAYOUT_RULES_v1): per-room checks, plan image, and any proposed layout layer
  function layList(checks) {
    return '<div class="optbl">' + checks.map(function (c) {
      var ok = c[1] === "pass";
      return '<div class="oprow2 layrow"><span><span class="opst" style="--c:' + (ok ? "#1f9d55" : c[1] === "fail" ? "#d6336c" : "#8a8f98") + '">' + (ok ? "✓ Pass" : c[1] === "fail" ? "✗ Fail" : esc(c[1])) + "</span></span><span>" +
        esc(LAYNAME[c[0]] || c[0]) + (c[2].length ? '<div class="muted small">' + c[2].map(esc).join("; ") + (c[3] > c[2].length ? " … (" + c[3] + " in all)" : "") + "</div>" : "") + "</span></div>";
    }).join("") + "</div>";
  }
  var LAYNAME = { A1_main_aisle: "Main aisle at least 1.2 m", A2_secondary_aisle: "Secondary aisles at least 0.9 m", W1_station_work_zone: "0.9 m work zone in front of each bench",
    H1_hood_against_wall: "Fume hood backed against a wall", H2_hood_front_zone: "1.0 m clear in front of each fume hood", H3_hood_away_from_door: "Fume hood at least 3 m from the door",
    B1_bsc_away_from_entry: "Biosafety cabinet at least 1.52 m from the entry", B2_bsc_front_zone: "Clear zone in front of the biosafety cabinet", C1_cabinets_against_wall: "Cabinets against a wall",
    C2_cabinet_doors_open_clear: "Cabinet doors can open fully", E1_eyewash_10s: "Eyewash and shower reachable within 10 s", F1_flammables_gas_away_from_heat: "Flammables and gas at least 0.9 m from heat",
    F2_flammables_not_at_exit: "Flammables cabinet at least 1.5 m from the exit", S1_heat_instrument_service_gap: "Service gap of 0.15 m around furnaces and ovens" };
  function laySection(s) {
    var L = s.lay; if (!L) return "";
    return '<section class="dsec" id="laysec"><h3>Laboratory layout rules</h3>' +
      "<p><b>" + L.p + " of " + (L.p + L.f) + " checks pass</b> in the current layout" + (L.na.length ? ' <span class="muted small">(not applicable: ' + esc(L.na.join("; ")) + ")</span>" : "") + "</p>" +
      (L.prop ? '<p class="propbox small"><b>Proposed new layout: ' + L.prop.p + " of " + (L.prop.p + L.prop.f) + " pass.</b> Step 1 moved fume hoods and cabinets to the walls by these rules. The room switches to it only after it passes the strict stability check (L0)" +
        (s.id.indexOf("legacy_") === 0 ? " and you approve it" : "") + ".</p>" : "") +
      (L.rearr ? '<div class="propbox small"><b>Rearrangement waiting for your decision: ' + (L.rearr.before ? L.rearr.before[0] + "/" + L.rearr.before[1] : "") + " → " + (L.rearr.after ? L.rearr.after[0] + "/" + L.rearr.after[1] : "?") + " rules pass</b>" +
        (L.rearr.l0 ? " · strict L0 " + esc(L.rearr.l0) + (L.rearr.drift_mm != null ? " (drift " + L.rearr.drift_mm + " mm)" : "") : "") + (L.rearr.carried ? " · " + L.rearr.carried + " items move with their bench" : "") +
        '<ul>' + L.rearr.moves.map(function (m) { return "<li><b>" + esc(m[0]) + "</b>: " + esc(m[1]) + "</li>"; }).join("") + "</ul>" +
        (L.rearr.checks.length ? '<details><summary>Checks after the rearrangement</summary>' + layList(L.rearr.checks) + "</details>" : "") +
        '<span class="muted">Built as a separate layout layer; the room switches only when you say so.</span></div>' : "") +
      '<div class="layplans">' + (L.plan ? '<figure><img loading="lazy" src="' + esc(L.plan) + '" alt="Layout check plan, current layout"><figcaption class="small muted">Current layout, checked</figcaption></figure>' : "") +
        (L.prop && L.prop.plan ? '<figure><img loading="lazy" src="' + esc(L.prop.plan) + '" alt="Layout check plan, proposed layout"><figcaption class="small muted">Proposed layout</figcaption></figure>' : "") + "</div>" +
      "<details" + (L.f ? " open" : "") + '><summary class="small"><b>Checks, current layout</b></summary>' + layList(L.checks) + "</details>" +
      (L.prop ? '<details><summary class="small"><b>Checks, proposed layout</b></summary>' + layList(L.prop.checks) + "</details>" : "") +
      (L.moves && L.moves.length ? '<details><summary class="small"><b>What the proposal moves</b> (' + L.moves.length + ')</summary><ul class="small">' + L.moves.map(function (m) { return "<li><b>" + esc(m[0]) + "</b>" + (m[2] != null ? " · moved " + m[2] + " m" : "") + ' <span class="muted">' + esc(m[1]) + "</span></li>"; }).join("") + "</ul></details>" : "") +
      (L.note ? '<p class="muted small">' + esc(L.note) + "</p>" : "") +
      '<p class="muted small">Rules from ADA 2010, the NIH Design Requirements Manual, NFPA 45, ANSI/ISEA Z358.1, OSHA and BMBL, checked by step 1 on a 5 cm floor grid. NFPA and ANSI texts are paywalled, so their section numbers are not confirmed; values marked as recommendations or design values are design choices, not legal minimums.</p></section>';
  }
  function shootSection(s) {
    var S = s.shoot; if (!S) return "";
    var st = S.st || {};
    return '<section class="dsec" id="shootsec"><h3>' + esc(S.title || "Photos from the simulation (shoot v1)") + "</h3>" +
      (S.vid ? '<video class="shootvid" controls preload="none" playsinline src="' + esc(S.vid) + '"' + (S.poster || S.ph.length ? ' poster="' + esc(S.poster || S.ph[0][0]) + '"' : "") + "></video>" : "") +
      (S.ph.length ? '<div class="shoot">' + S.ph.map(function (p) { return '<a href="' + esc(p[0]) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(p[1]) + '" alt="' + esc(p[2]) + '"><span>' + esc(p[2]) + "</span></a>"; }).join("") + "</div>"
        : '<p class="small">' + (S.n || 0) + " photos" + (S.video ? " and a walkthrough video" : "") + " recorded on the GPU machine; they reach this page when step 1 copies them to the shared catalog.</p>") +
      '<p class="muted small">' + esc(S.res || "Isaac Sim 5.1, RTX path tracing, 1920×1080") + (S.skip ? " · " + S.skip + " camera position" + (S.skip === 1 ? "" : "s") + " skipped (inside objects)" : "") +
        (st.video ? " · video: " + esc(st.video === "RECORDED" ? "recorded" : st.video.toLowerCase().replace(/_/g, " ")) : "") + (S.note ? " · " + esc(S.note) : "") + "</p></section>";
  }
  // scenes built from a paper: what the paper's experiment needs against what this scene has (status.json scene3d.paper, written by the builder)
  function buildSection(s) {
    var B = s.build; if (!B || !B.mode) return "";
    var li = function (a) { return "<ul>" + a.map(function (x) { return Array.isArray(x) ? "<li><b>" + esc(x[0]) + "</b> — " + esc(x[1]) + "</li>" : "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; };
    return '<section class="dsec autosec" id="buildsec"><h3>How this scene was built <span class="autob">' + esc(B.badge || "Auto-built from paper") + "</span></h3>" +
      (B.summary ? "<p>" + esc(B.summary) + "</p>" : "") +
      (B.automatic && B.automatic.length ? "<p><b>Done by the pipeline on its own</b></p>" + li(B.automatic) : "") +
      (B.refined_by_agent && B.refined_by_agent.length ? "<p><b>Refined by the agent, with the reason</b></p>" + li(B.refined_by_agent) : "") +
      (B.not_simulated && B.not_simulated.length ? "<p><b>Not simulated</b></p>" + li(B.not_simulated) : "") +
      (B.auto_ids ? '<p class="muted small">In the 3D view, <b>Auto-built?</b> colours what this build added.</p>' : "") + "</section>";
  }
  function paperSection(s) {
    var P = s.paper; if (!P) return "";
    var W = { ok: ["ok", "Yes"], part: ["part", "Partly"], no: ["no", "No"] };
    var rows = function (R) { return '<dl class="kv acc">' + R.map(function (r) { var w = W[r[1]] || ["na", r[1]]; return "<dt>" + esc(r[0]) + '</dt><dd><span class="gate ' + w[0] + '">' + esc(w[1]) + "</span> " + esc(r[2]) + "</dd>"; }).join("") + "</dl>"; };
    return '<section class="dsec" id="papersec"><h3>' + esc(P.title || "The paper's experiment in this scene") + "</h3>" + (P.intro ? "<p>" + esc(P.intro) + "</p>" : "") + rows(P.rows || []) +
      (P.ops && P.ops.length ? "<p><b>" + esc(P.ops_title || "Can each instrument be operated?") + "</b></p>" + rows(P.ops) : "") + (P.note ? '<p class="muted small">' + esc(P.note) + "</p>" : "") + "</section>";
  }
  function chkSection(s) {
    var c = s.chk; if (!c) return "";
    var groups = {}, catn = {};
    c.fails.forEach(function (f) { (groups[f[0]] = groups[f[0]] || []).push(f); });
    OPCAT.forEach(function (x) { catn[x[0]] = x[1]; });
    return '<section class="dsec" id="chksec"><h3>Whole-room check in Studio</h3>' + (
      "<p><b>" + c.p + " of " + c.t + " operations pass</b> (" + Math.round(100 * c.p / c.t) + " %) across " + c.inst + " instruments · " + esc(c.at) + "</p>" +
      (c.ver === "v2" ? '<p class="small">' + (c.pstd != null ? c.pstd + " by the standard rule" + (c.cont.length ? ", " + c.cont.length + " free-turning part" + (c.cont.length === 1 ? "" : "s") + " judged by full turns" : "") : "") +
        " · " + (c.ndef ? '<span class="warn">' + c.ndef + " model fault" + (c.ndef === 1 ? "" : "s") + " (no end stop)</span>" : "no model faults") + " · " + (c.nfail ? '<span class="warn">' + c.nfail + " rehearsal failures</span>" : "no rehearsal failures") +
        (c.v1 ? ' <span class="muted">(first run earlier on 11-23: ' + c.v1[0] + "/" + c.v1[1] + ", before Studio fixed its rules for multi-turn and free-turning parts)</span>" : "") + "</p>" : "") +
      '<div class="rckcats">' + c.cats.map(function (x) {
        return '<span class="rckcat"><span>' + esc(catn[x[0]] || x[0]) + '</span><span class="bar"><i style="width:' + (100 * x[1] / x[2]).toFixed(1) + '%"></i></span><span class="small">' + x[1] + "/" + x[2] + "</span></span>";
      }).join("") + "</div>" +
      (c.fails.length ? '<h4 class="rckh">' + (c.ver === "v2" ? "Not passing (" + c.fails.length + ")" : "Why " + c.fails.length + " failed") + "</h4>" + Object.keys(CHKCLS).filter(function (k) { return groups[k]; }).map(function (k) {
        var g = groups[k], d = CHKCLS[k];
        return '<details class="rckg"><summary><b>' + esc(d[0]) + "</b> · " + g.length + ' <span class="muted small">→ ' + esc(d[2]) + "</span></summary>" + (d[1] ? '<p class="small muted">' + esc(d[1]) + "</p>" : "") +
          '<div class="optbl">' + g.map(function (f) {
            var a = byA[f[2]];
            return '<div class="oprow2 rckrow"><span>' + (a ? '<a href="#assets/' + encodeURIComponent(f[2]) + '">' + esc(assetTitle(a)) + "</a>" : esc(f[1])) + '<div class="muted small">' + esc(f[1]) + "</div></span><span>" + esc(f[3]) +
              '<div class="muted small">' + esc(f[5]) + "</div>" + (f[8] ? '<a href="' + esc(f[8]) + '" target="_blank" rel="noopener"><img class="rckfilm" loading="lazy" alt="filmstrip" src="' + esc(f[8]) + '"></a>' : "") + "</span><span>" + studioLink(f[6], "Replay in Studio") + "</span><span>" +
              (s.room && a ? '<button type="button" class="tgl" data-find="' + esc(f[2]) + '">Find in 3D</button>' : "") + "</span></div>";
          }).join("") + "</div></details>";
      }).join("") : "") +
      (c.cont && c.cont.length ? '<details class="rckg"><summary><b>Free-turning parts</b> · ' + c.cont.length + ' <span class="muted small">rotors, screws and endless knobs, passed by turning a full turn or more without sticking</span></summary><div class="optbl">' + c.cont.map(function (f) {
        var a = byA[f[1]];
        return '<div class="oprow2 rckrow"><span>' + (a ? '<a href="#assets/' + encodeURIComponent(f[1]) + '">' + esc(assetTitle(a)) + "</a>" : esc(f[0])) + '<div class="muted small">' + esc(f[0]) + "</div></span><span>" + esc(f[2]) +
          (f[3] != null ? '<div class="muted small">' + Number(f[3]).toFixed(2) + " turns</div>" : "") + "</span><span>" + studioLink(f[4], "Replay in Studio") + "</span><span>" + (s.room && a ? '<button type="button" class="tgl" data-find="' + esc(f[1]) + '">Find in 3D</button>' : "") + "</span></div>";
      }).join("") + "</div></details>" : "") +
      '<details class="rckg"><summary><b>Per instrument</b> (' + c.rows.length + ')</summary><div class="optbl">' + c.rows.map(function (r) {
        var a = byA[r[1]];
        return '<div class="oprow2 rckrow"><span>' + (a ? '<a href="#assets/' + encodeURIComponent(r[1]) + '">' + esc(assetTitle(a)) + "</a>" : esc(r[1])) + '</span><span class="muted small">' + esc(r[0]) +
          '</span><span><span class="opst" style="--c:' + (r[2] === r[3] ? "#1f9d55" : "#f08c00") + '">' + r[2] + "/" + r[3] + " passed</span></span><span>" +
          (s.room && a ? '<button type="button" class="tgl" data-find="' + esc(r[1]) + '">Find in 3D</button>' : "") + "</span></div>";
      }).join("") + "</div></details>" +
      '<p class="muted small">Studio drives every moving part of every instrument in this room by physical contact in CPU physics (' + esc(c.sim || "MuJoCo") + ") and checks travel, contact and hold; parts that need several turns are re-gripped. It is a rehearsal, not a formal result and not yet a robot demonstration. " +
        (c.reach ? "Studio's reach pre-check (straight-line distance of at most 0.90 m from where the room's robots stand now; not full inverse kinematics): " + c.reach[0] + " of " + c.reach[1] + " targets." : "No robot is placed in this room yet, so reach is not checked.") + "</p>") + "</section>";
  }
  function chkAsset(a) {
    var c = a.chk; if (!c) return "";
    var m = {}, keys = [];
    c[2].forEach(function (f) { var k = f[1] + "|" + f[2]; if (!m[k]) { m[k] = { f: f, rooms: {} }; keys.push(k); } var rn = byS[f[0]] ? byS[f[0]].name : f[0]; m[k].rooms[rn] = (m[k].rooms[rn] || 0) + 1; });
    return "<p><b>Whole-room checks in Studio:</b> " + c[0] + " of " + c[1] + " operation rehearsals passed in the rooms where it stands" + (keys.length ? ". Failed:" : ".") + "</p>" +
      (keys.length ? '<ul class="small">' + keys.map(function (k) {
        var x = m[k], f = x.f;
        return "<li><b>" + esc(f[1]) + "</b> — " + esc(f[2]) + ' <span class="muted">(' + esc((CHKCLS[f[3]] || CHKCLS.other)[0].toLowerCase()) + "; " + esc(Object.keys(x.rooms).map(function (r) { return r + (x.rooms[r] > 1 ? " ×" + x.rooms[r] : ""); }).join(", ")) + ")</span> " + studioLink(f[4], "Replay") + "</li>";
      }).join("") + "</ul>" : "");
  }
  function trialCards(list) {
    return '<div class="trials">' + list.map(function (t) {
      return '<div class="trial"><div class="trh"><span class="opst" style="--c:' + (t.ok ? "#1f9d55" : "#d6336c") + '">' + (t.ok ? "✓ Passed" : "✗ Failed") + "</span> <b>" + esc(t.label) + "</b>" +
        ' <span class="muted small">' + esc(t.prim) + " · " + (t.formal ? "formal" : "CPU rehearsal, not the formal demo") + "</span></div>" +
        (t.media.film ? '<img class="trfilm" loading="lazy" alt="filmstrip" src="' + esc(t.media.film) + '">' : "") +
        '<div class="small">' + t.stages.map(function (x) { return (x[1] ? "✓ " : "✗ ") + esc(x[0]); }).join(" → ") + "</div>" +
        '<div class="small muted">' + esc(t.why) + "</div>" +
        '<div class="small">' + (t.media.video ? '<a href="' + esc(t.media.video) + '" target="_blank" rel="noopener">Play the video</a> · ' : "") + studioLink(t.link) + "</div></div>";
    }).join("") + "</div>";
  }
  // one status per operation: formally confirmed beats F1's verdict
  var OPRANK = { CONFIRMED: 0, FUNCTIONAL: 1, PARTIAL: 2, SOFTWARE_ONLY: 3, DECORATIVE: 4, MISSING: 5 };
  var OPSTAT = { CONFIRMED: ["#0b5d2e", "✓ Works", "confirmed with a contact probe in a formal run"], FUNCTIONAL: ["#1f9d55", "✓ Works", "F1: the full chain works"],
    PARTIAL: ["#f08c00", "◐ Partly", "the part moves, but the effect on the experiment is not proven yet"], SOFTWARE_ONLY: ["#2f7fd8", "⌁ Software only", "done through the instrument's program interface, no physical part"],
    DECORATIVE: ["#8e44ad", "◌ Decorative", "moves, but changes nothing"], MISSING: ["#d6336c", "✗ Missing part", "the part needed for this operation is not modelled"] };
  var ZHPART = { button: "按钮", switch: "开关", knob: "旋钮", door: "门", lid: "盖", drawer: "抽屉", handle: "把手", latch: "门闩", cover: "盖", tray: "托盘", key: "按键" };
  function zhPart(raw) {
    var t = jname(raw).toLowerCase(), m = /^([a-z]+)\s*(\d*)\s*(.*)$/.exec(t);
    if (m && ZHPART[m[1]]) return ZHPART[m[1]] + (m[2] ? " " + m[2] : "") + (m[3] ? "（" + m[3] + "）" : "");
    return jname(raw);
  }
  function cleanOpLabel(o) {
    var l = String(o.l || ""), m = /^验证\s*(.+?)\s*的独立操作行程$/.exec(l);
    if (m) { var part = m[1].split(/[./]/).pop(); return (/button|key|switch/i.test(part) ? "按下 " : /knob/i.test(part) ? "转动 " : /door|lid|cover|drawer/i.test(part) ? "打开/关上 " : "操作 ") + zhPart(part); }
    if (/^mechanical\.|^[\w.]+_joint$/.test(l)) return o.j.length ? "操作 " + zhPart(o.j[0]) : l;
    return l;
  }
  function opState(o, a) {
    var conf = a.fconf ? a.fconf[2] : [];
    if (o.j.length && o.j.every(function (j) { return conf.indexOf(j) >= 0; })) return "CONFIRMED";
    return o.v || "PARTIAL";
  }
  function fillIop(a) {
    var target = $("#iopsec");
    Promise.all([getIop(a), getArtic(a)]).then(function (r) {
      var d = r[0], ar = r[1], el = $("#iopsec"); if (!el || el !== target) return;
      if (!d) { el.innerHTML = "<h3>How it works and what it can do</h3><p class=\"muted\">No operation profile.</p>"; return; }
      var core = {}; d.core.forEach(function (k) { core[k[1]] = 1; });
      // clean, merge duplicates, sort: category order, core first, status, name
      var rows = {}, order = OPCAT.map(function (c) { return c[0]; });
      d.ops.forEach(function (o) {
        var lab = cleanOpLabel(o), key = o.c + "|" + lab, st = opState(o, a);
        var x = rows[key] || (rows[key] = { c: o.c, l: lab, st: st, i: o.i, j: [], core: false, s: o.s, a: o.a, pre: o.pre, id: o.id });
        if (OPRANK[st] < OPRANK[x.st]) x.st = st;
        o.j.forEach(function (j) { if (x.j.indexOf(j) < 0) x.j.push(j); });
        if (core[o.id]) x.core = true;
      });
      var list = Object.keys(rows).map(function (k) { return rows[k]; });
      list.sort(function (x, y) { return (order.indexOf(x.c) < 0 ? 99 : order.indexOf(x.c)) - (order.indexOf(y.c) < 0 ? 99 : order.indexOf(y.c)) || (y.core - x.core) || (OPRANK[x.st] - OPRANK[y.st]) || x.l.localeCompare(y.l); });
      var n = {}; list.forEach(function (x) { n[x.st] = (n[x.st] || 0) + 1; });
      var CAN = { yes: ["ok", "Yes"], partial: ["part", "Partly"], no: ["no", "No"] }, c = CAN[d.can] || ["na", d.can || "unknown"];
      var phys = list.filter(function (x) { return x.j.length; }).length;
      el.innerHTML = "<h3>How it works and what it can do</h3><p>" + esc(d.purpose) + "</p>" +
        (d.labs.length || d.exps.length ? '<p class="small muted">' + (d.labs.length ? "Used in: " + esc(d.labs.join(", ").replace(/_/g, " ")) : "") + (d.exps.length ? " · Experiments: " + esc(d.exps.join("; ")) : "") + "</p>" : "") +
        '<div class="iopcan"><span class="gate ' + c[0] + '">' + esc(c[1]) + "</span> <b>Can it do its job in simulation?</b> " + esc(d.reason || "") + "</div>" +
        '<p class="small">' + list.length + " operations: " + Object.keys(OPSTAT).filter(function (k) { return n[k]; }).map(function (k) { return '<span class="opst" style="--c:' + OPSTAT[k][0] + '">' + OPSTAT[k][1] + " " + n[k] + "</span>"; }).join(" ") +
          (phys ? ' · <span class="muted">' + phys + " move a part you can try in 3D</span>" : "") + "</p>" +
        OPCAT.map(function (cat) {
          var xs = list.filter(function (x) { return x.c === cat[0]; }); if (!xs.length) return "";
          return '<h4 class="opcat">' + esc(cat[1]) + '</h4><div class="optbl">' + xs.map(function (x) {
            var idx = jointIdx(ar, x.j), stt = OPSTAT[x.st] || ["#8a94a6", x.st, ""];
            return '<div class="oprow2"><span class="opst" style="--c:' + stt[0] + '" title="' + esc(stt[2]) + '">' + esc(stt[1]) + "</span>" +
              "<span>" + (x.core ? "<b>" : "") + esc(x.l) + (x.core ? "</b>" : "") + (x.core ? ' <span class="muted small">core</span>' : "") +
                ((x.s && x.s.length) || x.a ? '<details class="opd"><summary class="small muted">how</summary><div class="small muted">' + (x.s && x.s.length ? "By hand: " + esc(x.s.join(" → ")) : "") + (x.a ? "<br>Robot: " + esc(x.a) : "") + (x.pre && x.pre.length ? "<br>Needs first: " + esc(x.pre.join(", ")) : "") + "</div></details>" : "") + "</span>" +
              '<span class="small muted">' + esc(OPI[x.i] || x.i || "") + "</span>" +
              "<span>" + (idx.length ? '<button type="button" class="jchip" data-try="' + idx.join(",") + '">Try in 3D</button>' : "") + " " + studioLink("#asset=" + encodeURIComponent(a.id) + "&op=" + encodeURIComponent(x.id), "Studio") + "</span></div>";
          }).join("") + "</div>";
        }).join("") +
        (d.gaps.length ? '<details><summary><b>What is missing</b> (' + d.gaps.length + ")</summary><ul>" + d.gaps.map(function (g) { return "<li>" + esc(g[0]) + ' <span class="muted small">fix: ' + esc(g[1]) + "</span></li>"; }).join("") + "</ul></details>" : "") +
        '<p class="muted small">Status per operation: ✓ Works = confirmed (formal contact-probe run, or F1 proved the whole chain); ◐ Partly = the part moves but its effect on the experiment is not proven; ⌁ Software only = via the instrument\'s program; ◌ Decorative = moves, changes nothing; ✗ Missing part. Source: F1\'s operation profile and the formal runs.</p>';
      el.addEventListener("click", function (e) {
        var b = e.target.closest("[data-try]"); if (!b || !viewer || !viewer.open) return;
        var idx = b.getAttribute("data-try").split(",").map(Number), on = b.getAttribute("aria-pressed") !== "true";
        el.querySelectorAll("[data-try]").forEach(function (x) { if (x !== b && x.getAttribute("aria-pressed") === "true") { x.setAttribute("aria-pressed", "false"); x.getAttribute("data-try").split(",").map(Number).forEach(function (k) { viewer.open(k, false); }); } });
        b.setAttribute("aria-pressed", String(on)); idx.forEach(function (k) { viewer.open(k, on); }); if (viewer.highlight) viewer.highlight(on ? idx[0] : null);
        var box = $("#amedia"); if (box) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    });
  }
  function opsHtml(d, ar) {
    var rows = d.ops.map(function (o) { return [o, jointIdx(ar, o.j)]; }).filter(function (x) { return x[1].length; });
    if (!rows.length) return "";
    var byc = {}; rows.forEach(function (x) { (byc[x[0].c] = byc[x[0].c] || []).push(x); });
    return OPCAT.map(function (cat) {
      var xs = byc[cat[0]]; if (!xs) return "";
      return '<div class="fg"><div class="fgh"><b>' + esc(cat[1]) + '</b></div><div class="fgc">' + xs.map(function (x) {
        return '<button type="button" class="jchip" data-js="' + x[1].join(",") + '" aria-pressed="false" title="' + esc(x[0].l + " · " + (OPV[x[0].v] || [0, x[0].v])[1] + (x[0].s.length ? " · " + x[0].s.join(" → ") : "")) + '"><i class="jst" style="background:' + (OPV[x[0].v] || ["#8a94a6"])[0] + '"></i>' + esc(x[0].l) + "</button>";
      }).join("") + "</div></div>";
    }).join("");
  }
  // ops = { open(i, on), highlight(i | null) }
  function bindFunctions(panel, ar, a, ops) {
    var stat = panel.querySelector(".fstat"), one = panel.querySelector("[data-one]");
    var press = function (i, on) { panel.querySelectorAll('[data-j="' + i + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(on)); }); };
    var openIdx = function () { return Array.prototype.map.call(panel.querySelectorAll('[data-j][aria-pressed="true"]'), function (x) { return +x.getAttribute("data-j"); }); };
    panel.addEventListener("click", function (e) {
      var tab = e.target.closest("[data-tab]");
      if (tab) { panel.querySelectorAll("[data-tab]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === tab)); }); panel.querySelectorAll("[data-pane]").forEach(function (x) { x.hidden = x.getAttribute("data-pane") !== tab.getAttribute("data-tab"); }); return; }
      var opb = e.target.closest("[data-js]");
      if (opb) {
        e.stopPropagation(); var on0 = opb.getAttribute("aria-pressed") !== "true", js = opb.getAttribute("data-js").split(",").map(Number);
        if (on0 && one && one.checked) { openIdx().forEach(function (k) { if (js.indexOf(k) < 0) { ops.open(k, false); press(k, false); } }); panel.querySelectorAll('[data-js][aria-pressed="true"]').forEach(function (x) { if (x !== opb) x.setAttribute("aria-pressed", "false"); }); }
        opb.setAttribute("aria-pressed", String(on0)); js.forEach(function (k) { ops.open(k, on0); press(k, on0); });
        stat.textContent = (on0 ? "Doing: " : "Undoing: ") + opb.title; return;
      }
      var b = e.target.closest("[data-j],[data-fg],[data-reset]"); if (!b) return; e.stopPropagation();
      if (b.hasAttribute("data-reset")) { openIdx().forEach(function (i) { ops.open(i, false); press(i, false); }); panel.querySelectorAll("[data-js]").forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); panel.querySelectorAll("[data-fg]").forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); stat.textContent = "All parts closed."; return; }
      var on = b.getAttribute("aria-pressed") !== "true";
      if (b.hasAttribute("data-j")) {
        var i = +b.getAttribute("data-j");
        if (on && one && one.checked) openIdx().forEach(function (k) { if (k !== i) { ops.open(k, false); press(k, false); } });
        ops.open(i, on); press(i, on); stat.textContent = (on ? "Opening " : "Closing ") + jdesc(a, ar.joints[i]);
      } else {
        var idx = groupIdx(ar, b.getAttribute("data-fg")); b.setAttribute("aria-pressed", String(on));
        idx.forEach(function (k) { ops.open(k, on); press(k, on); }); stat.textContent = (on ? "Opening " : "Closing ") + idx.length + " parts together.";
      }
    });
    panel.addEventListener("mouseover", function (e) {
      var ob = e.target.closest("[data-js]"); if (ob) { ops.highlight(+ob.getAttribute("data-js").split(",")[0]); stat.textContent = ob.title; return; }
      var b = e.target.closest("[data-j]"); if (b) { var n = ops.highlight(+b.getAttribute("data-j")); stat.textContent = jdesc(a, ar.joints[+b.getAttribute("data-j")]) + (n ? "" : " · (not found in the web model)"); } });
    panel.addEventListener("mouseout", function (e) { if (e.target.closest("[data-j],[data-js]")) ops.highlight(null); });
  }
  var PART_HEX = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#86bcb6", "#8cd17d", "#d4a6c8"];
  var HOWTXT = { base: "main body", loose: "separate part, not attached", fixed: "fixed (welded) to", revolute: "hinged on", prismatic: "slides on" };
  var LIDTXT = { same: "part of the same rigid body as the vessel, so it cannot come off", free: "a separate part, not attached, so it can be lifted off",
    fixed: "a separate part but welded on with a fixed joint, so it cannot come off", hinge: "hinged, so it opens on its hinge", slide: "slides open" };
  function partsLegend(ar) {
    if (!ar || !ar.bodies || !ar.bodies.length) return '<span class="muted small">No rigid-body data.</span>';
    if (ar.scope === "CPU_FIXTURE") return '<b class="small">Collision links (' + ar.bodies.length + ')</b>' +
      ar.bodies.map(function (b,i) { return '<span><i style="background:' + PART_HEX[i % PART_HEX.length] + '"></i>' +
        esc(b.name.replace(/_/g," ")) + (b.moving ? ' · reviewed axis' : '') + '</span>'; }).join("");
    var main = -1;
    return '<b class="small">Rigid bodies (' + ar.bodies.length + "):</b>" + ar.bodies.slice(0, 24).map(function (b, i) {
      var how = b.how === "base" || b.how === "loose" ? (main < 0 ? (main = i, "main body") : HOWTXT.loose) : (HOWTXT[b.how] || b.how + " joint to") + (b.to ? " " + b.to.replace(/_/g, " ") : "");
      return '<span><i style="background:' + PART_HEX[i % PART_HEX.length] + '"></i>' + esc(b.name.replace(/_/g, " ")) + ' <span class="muted">' + esc(how) + "</span></span>";
    }).join("") + (ar.bodies.length > 24 ? '<span class="muted">+' + (ar.bodies.length - 24) + " more</span>" : "") +
      '<span class="muted small">Same colour = one rigid body. A cap in the bottle\'s colour is fused to it.</span>';
  }
  // can it be operated? from the readiness level (v2): L2 and up = operable as an object
  function opStatus(a) {
    if (!a) return ["fixture", "#b8bec8", "Room fixture, not in the asset library"];
    if (a.src === "LabReplica" && a.labware) return ["part", "#12707d", "Only the documented dry CPU test passed (L2)"];
    if (/^L[2-5]$/.test(a.lv)) return ["ok", "#2f9e44", "Operable (" + a.lv + ")" + (a.fj && a.fj[0] ? ": " + a.fj[1] + " of " + a.fj[0] + " moving parts opened in F1's test" : "")];
    if (a.lv === "L1") return ["part", "#f08c00", "Moves, but no part shown to work yet (L1)"];
    if (a.lv === "L1s" || a.lv === "L0") return ["no", "#e03131", "Not operable (" + (a.lv === "L1s" ? "only a surface" : "fails to load or not stable") + ")"];
    return ["fixture", "#b8bec8", "Not assessed"];
  }
  function opMap(s) {
    var m = {}; (s.alist || []).forEach(function (x) { if (byA[x.id]) m[x.id] = parseInt(opStatus(byA[x.id])[1].slice(1), 16); });
    (s.debugOperable || []).forEach(function (id) { m[id] = 0x2f9e44; });
    if (s.workcell) { m["cds:plateloc"] = 0xf08c00; m["cds:cytation5"] = 0xf08c00; }
    return m;
  }
  var pendingFind = null;
  // Show the verified interval. This slider changes a GLB pose only.
  function setupFixture(a, ar, target, panel, pt, tg) {
    var j = ar.joints[0], factor = j.type === "prismatic" ? 1000 : 1;
    var unit = factor === 1 ? "°" : " mm", end = jfull(j);
    var display = function (v) { return (Math.round(v * factor * 1000) / 1000) + unit; };
    panel.innerHTML = '<div class="fptitle"><b>' + esc(jname(j.name)) + '</b><output></output></div>' +
      '<input class="lw-travel" aria-label="模型行程预演" type="range" step="any" value="0" min="' + j.lo + '" max="' + j.hi + '">' +
      '<div class="fhead"><span class="small">' + display(j.lo) + '</span>' +
      '<button type="button" class="jchip" data-reset>归零</button><span class="small">' + display(j.hi) + '</span></div>' +
      '<div class="muted small">模型预演 · 实测曲线见下方</div>';
    var slider = panel.querySelector(".lw-travel"), readout = panel.querySelector("output");
    function update(value) {
      if (!panel.isConnected || target !== viewer) return;
      if (value !== null) target.setJointValue(0, value);
      slider.value = value || 0;
      readout.textContent = display(+slider.value);
      slider.setAttribute("aria-valuetext",readout.textContent);
      tg.setAttribute("aria-pressed",String(Math.abs(+slider.value) > 1e-9));
      tg.textContent = Math.abs(+slider.value) > 1e-9 ? "回到原位" : "预演动作";
    }
    update(null);
    slider.addEventListener("input",function () { update(+slider.value); });
    panel.querySelector("[data-reset]").addEventListener("click",function () { update(0); });
    tg.hidden = pt.hidden = false;
    tg.addEventListener("click",function () { update(tg.getAttribute("aria-pressed") === "true" ? 0 : end); });
    panel.hidden = window.matchMedia("(max-width: 680px)").matches;
    pt.textContent = "调节行程";
    pt.setAttribute("aria-pressed",String(!panel.hidden));
    pt.addEventListener("click",function () {
      panel.hidden = !panel.hidden;
      pt.setAttribute("aria-pressed",String(!panel.hidden));
    });
  }
  function setupOpen(a, rig) {
    var tg = $("#opentgl"), pt = $("#ptgl"), panel = $("#fpanel");
    if (!rig || !rig.parts() || !tg || !panel) return;
    getArtic(a).then(function (ar) {
      if (!ar) return;
      if (!panel.isConnected) return;
      if (ar.scope === "CPU_FIXTURE") return setupFixture(a,ar,viewer,panel,pt,tg);
      var acc = groupIdx(ar, "access"), all = ar.joints.map(function (j, i) { return i; }).filter(function (i) { return jfunc(ar.joints[i]); });
      if (!all.length) return;
      var quick = acc.length ? acc : all;
      getIop(a).then(function (iop) {
        var oh = iop ? opsHtml(iop, ar) : "";
        panel.innerHTML = '<div class="fptitle"><b>Parts &amp; functions</b><span class="muted small">' + all.length + " working part" + (all.length === 1 ? "" : "s") + "</span></div>" +
          (oh ? '<div class="ftabs"><button type="button" class="jchip" data-tab="ops" aria-pressed="true">By operation</button><button type="button" class="jchip" data-tab="parts" aria-pressed="false">By part</button></div>' +
            '<div data-pane="ops"><div class="fgroups">' + oh + '</div><p class="muted small">Operations from F1\'s profile that move a part; the dot is F1\'s verdict.</p></div><div data-pane="parts" hidden>' + functionsHtml(ar, a) + "</div>"
            : functionsHtml(ar, a));
        if (oh) { var ps = panel.querySelector('[data-pane="parts"]'), hd = ps.querySelector(".fhead"); if (hd) panel.insertBefore(hd, panel.querySelector(".ftabs")); var fs = ps.querySelector(".fstat"); if (fs) panel.appendChild(fs); }
        panel.hidden = false; pt.hidden = false;
        bindFunctions(panel, ar, a, { open: function (i, on) { if (viewer) viewer.open(i, on); }, highlight: function (i) { return viewer ? viewer.highlight(i) : 0; } });
      });
      pt.addEventListener("click", function () { var on = pt.getAttribute("aria-pressed") !== "true"; pt.setAttribute("aria-pressed", String(on)); panel.hidden = !on; });
      tg.hidden = false; tg.textContent = (acc.length ? "Open all doors & lids (" : "Move all parts (") + quick.length + ")";
      tg.addEventListener("click", function () {
        if (!viewer) return; var on = tg.getAttribute("aria-pressed") !== "true";
        tg.setAttribute("aria-pressed", String(on)); quick.forEach(function (i) { viewer.open(i, on); panel.querySelectorAll('[data-j="' + i + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(on)); }); });
      });
    });
  }
  // full screen: the 3D box fills the window (Esc or the button to leave)
  function exitFull() {
    var f = document.querySelector(".vfull"); if (!f) return;
    f.classList.remove("vfull"); document.body.classList.remove("v3d-full");
    f.querySelectorAll("[data-fs]").forEach(function (b) { b.setAttribute("aria-pressed", "false"); b.textContent = b.closest(".lw-preview") ? "全屏" : "⛶ Full screen"; });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-fs]"); if (!b) return;
    var box = b.closest(".amedia"); if (!box) return;
    if (box.classList.contains("vfull")) { exitFull(); return; }
    box.classList.add("vfull"); document.body.classList.add("v3d-full"); b.setAttribute("aria-pressed", "true"); b.textContent = box.classList.contains("lw-preview") ? "退出全屏" : "✕ Exit full screen";
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.querySelector(".vfull")) { e.stopPropagation(); exitFull(); } }, true);
  function bindViewer(a) {
    if (a && !a.glb && a.col) return bindCollisionOnly(a);
    if (!a || !a.glb) return;
    var box = $("#amedia"), st = $("#v3dstat"), bar = $("#v3dbar"), leg = $("#collegend");
    st.textContent = "Loading 3D model…";
    import(new URL("assets/viewer3d.js" + (window.OL_BUILD ? "?v=" + window.OL_BUILD : ""), document.baseURI).href).then(function (m) {
      if (!box.isConnected) return;
      stopViewer();
      var rigged = false, stage = box;
      if (a.labware && bar) {
        // Keep the measured model and its toolbar in separate rows, also in fullscreen.
        box.classList.add("lw-preview");
        stage = document.createElement("div");
        stage.className = "lw-stage";
        box.appendChild(stage);
        bar.querySelector("[data-fs]").textContent = "全屏";
      }
      viewer = window.__olViewer = m.mount(stage, new URL(a.glb, document.baseURI).href, function (s) {
        st.textContent = s;
        if (!s) { box.classList.add("live"); var img = box.querySelector(".abig"); if (img) img.hidden = true; if (bar) bar.hidden = false; }
        if (!s && a.ar && !rigged) { rigged = true; getArtic(a).then(function (ar) { if (ar && viewer && box.isConnected) setupOpen(a, viewer.setArtic(ar)); }); }
      }, a.labware ? {
        bench: true, inspection: a.labware.view,
        assembly: a.labware.assembly ? new URL(a.labware.assembly, document.baseURI).href : null
      } : undefined);
      var lt = $("#lidtgl");
      if (lt) lt.addEventListener("click", function () {
        if (!viewer || !viewer.highlightNames) return; var on = lt.getAttribute("aria-pressed") !== "true";
        lt.setAttribute("aria-pressed", String(on)); var n = viewer.highlightNames(on ? a.lidm : null);
        lt.textContent = on ? (n ? "Hide the lid highlight" : "Lid not found in the preview model") : "Show the lid in 3D";
      });
      var jt = $("#jtgl");
      if (jt) jt.addEventListener("click", function () {
        if (!viewer) return; var on = jt.getAttribute("aria-pressed") !== "true";
        jt.setAttribute("aria-pressed", String(on)); viewer.setJoints(a.jm, on); var lg = $("#jlegend"); if (lg) lg.hidden = !on;
      });
      if (bar) bar.addEventListener("click", function (e) {
        var focus = e.target.closest("[data-inspect]");
        if (focus && viewer) { viewer.inspect(focus.getAttribute("data-inspect") === "near"); return; }
        var cb = e.target.closest("[data-cb]");
        if (cb && viewer) {
          bar.querySelectorAll("[data-cb]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === cb)); });
          var part = cb.getAttribute("data-cb") === "part"; viewer.colourBy(part ? "part" : "kind");
          if (leg) leg.hidden = part; var pl = $("#plegend");
          if (pl) { pl.hidden = !part; if (part && !pl.innerHTML) getArtic(a).then(function (ar) { pl.innerHTML = partsLegend(ar); }); }
          return;
        }
        var b = e.target.closest("[data-m]"); if (!b || !viewer) return;
        var mode = b.getAttribute("data-m"), byPart = !!bar.querySelector('[data-cb="part"][aria-pressed="true"]');
        bar.querySelectorAll("[data-m]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        var plain = mode === "model" || mode === "assembly";
        var caption = $("#lwAssemblyNote"); if (caption) caption.hidden = mode !== "assembly";
        var cbs = bar.querySelector(".cby"); if (cbs) cbs.hidden = plain;
        if (leg) leg.hidden = plain || byPart; var pl2 = $("#plegend"); if (pl2) pl2.hidden = plain || !byPart;
        viewer.setMode(mode, a.col ? new URL(a.col, document.baseURI).href : null);
      });
    }).catch(function () { st.textContent = "3D viewing is not supported in this browser; showing the picture."; });
  }
  // very large models have no visual preview; show their collision bodies so the collision can still be checked
  function bindCollisionOnly(a) {
    var box = $("#amedia"), st = $("#v3dstat"); if (!box) return;
    st.textContent = "Loading its collision bodies…";
    import(new URL("assets/viewer3d.js" + (window.OL_BUILD ? "?v=" + window.OL_BUILD : ""), document.baseURI).href).then(function (m) {
      stopViewer();
      viewer = window.__olViewer = m.mount(box, new URL(a.col, document.baseURI).href, function (s) {
        if (!s && viewer) { viewer.styleAsCollision(); box.classList.add("live"); var img = box.querySelector(".abig"); if (img) img.hidden = true;
          st.textContent = ""; var cap = document.createElement("div"); cap.className = "colcap small"; cap.textContent = "No visual preview (the model is too large to simplify): showing its " + (a.col_n || "") + " collision bodies. Drag to turn, scroll to zoom."; box.appendChild(cap); }
        else st.textContent = s;
      });
    });
  }
  function openDrawer(html, a) {
    stopViewer();
    dbody.innerHTML = html; drawer.hidden = false; document.body.classList.add("drawer-open"); bindViewer(a);
    if (a && a.labware && LW) LW.fill(a, dbody);
    else { if (a && a.iop) fillIop(a); if (a && a.ifi) fillIfi(a); }
    lastFocus = document.activeElement; $("#dclose").focus(); dbody.scrollTop = 0;
  }
  function closeDrawer() {
    stopViewer();
    drawer.hidden = true; document.body.classList.remove("drawer-open");
    var v = (location.hash.replace(/^#/, "").split("/")[0]) || "assets";
    history.replaceState(null, "", "#" + v);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $("#dclose").addEventListener("click", closeDrawer);
  $("#dback").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !drawer.hidden) closeDrawer(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (!b) return;
    var p = b.getAttribute("data-go"), i = p.indexOf(":");
    location.hash = "#" + p.slice(0, i) + "/" + encodeURIComponent(p.slice(i + 1));
  });

  /* ---------- lab classification (step 1, data/lab_families.js v5) ----------
     Two views over one data set: by lab (standard code + name, role, instruments, experiments it supports)
     and by experiment (field -> discipline -> method -> named experiment, with the labs that support it). */
  var LX_ST = { exp: ["已开展", "目录里的论文实验、排头兵实验或论文场景"], ready: ["仪器齐备", "一间基础实验室内仪器齐全，只差流程"],
                partial: ["部分具备", "仪器分散在不同房间，或只在草稿房间"], none: ["缺关键仪器", "所有场景都没有关键仪器"] };
  var LX_TIER = { F: "前沿", A: "应用", S: "标准", R: "常规", T: "经典" }, LX_ORDER = { F: 0, A: 1, S: 2, R: 3, T: 4 }, LX_TK = ["F", "A", "S", "R", "T"];
  var LX_RD = { 3: "机构已验证", 2: "模型可用", 1: "模型待完善", 0: "模型待完善" };
  function lxLab(id) { return (LF.labs || []).filter(function (l) { return l.id === id; })[0]; }
  function lxTier(t) { return '<span class="lx-tier t-' + t.tier + '" title="' + esc(LF.tiers[t.tier]) + '">' + LX_TIER[t.tier] + "</span>"; }
  var LX_LV = { HS: "高中", UG: "大学", PG: "研究生" };
  function lxLvBadge(t) { return '<span class="lx-lvb l-' + t.lv + '">' + LX_LV[t.lv] + "</span>"; }
  function lxRd(t) { return t.rd == null ? '<span class="muted">—</span>' : '<span class="lx-rd r' + t.rd + '">' + LX_RD[t.rd] + "</span>"; }
  function lxBasis(t) { return t.ref ? esc(t.ref) : (t.std ? esc(t.std) : ""); }
  function lxIdx() { var m = {}; LF.disciplines.forEach(function (d) { d.groups.forEach(function (g) { g.types.forEach(function (t) { m[t.id] = { t: t, d: d }; }); }); }); return m; }
  function lxDot(s) { return '<i class="lx-dot s-' + s + '" aria-hidden="true"></i>'; }
  function lxCodes(ids) {
    var ls = ids.map(lxLab).filter(Boolean);
    return ls.map(function (l) { return '<abbr class="lx-code" title="' + esc(l.zh) + '">' + esc(l.code) + "</abbr>"; }).join("");
  }
  function refStats() {
    var L = LF, st = L.status;
    var stats = ["exp", "ready", "partial", "none"].map(function (k) {
      return '<div class="lx-stat">' + lxDot(k) + "<b>" + st[k] + "</b><span>" + LX_ST[k][0] + "</span><small>" + LX_ST[k][1] + "</small></div>";
    }).join("");
    return '<section class="lx-box"><h3>完整实验分类 <span class="muted small">' + L.n_types + ' 项，作为参考</span></h3><div class="lx-stats">' + stats + "</div>" +
      '<p class="lx-tierline">层次：' + LX_TK.map(function (k) { return '<span class="lx-tier t-' + k + '">' + LX_TIER[k] + "</span> " + L.tier_count[k]; }).join("　") +
      '<span class="lx-sep"></span>系统就绪度：<span class="lx-rd r3">机构已验证</span> ' + L.rd_count.L3 + '　<span class="lx-rd r2">模型可用</span> ' + L.rd_count.L2 + '　<span class="lx-rd r1">模型待完善</span> ' + L.rd_count.low + "</p>" + "</section>";
  }
  function mdStats() {
    var L = LF, M = L.mustdo, ML = L.mustdo_lab;
    var done = M.filter(function (m) { return m.steps.every(function (x) { return x[3] === "done"; }) || /已跑通|跑验收/.test(m.status); });
    var gr = {}; M.forEach(function (m) { gr[m.grade] = (gr[m.grade] || 0) + 1; });
    var tile = function (n, t, sub) { return '<div class="lx-stat"><b>' + n + "</b><span>" + t + "</span><small>" + sub + "</small></div>"; };
    var P = L.program || [], n = 0, g2 = {};
    P.forEach(function (sc) { sc.picks.forEach(function (p) { n++; g2[p.grade] = (g2[p.grade] || 0) + 1; }); });
    return tile(P.length, "个场景", "每间实验室选五项代表实验") +
      tile(n, "项代表实验", ["S", "A", "B", "C", "D"].filter(function (g) { return g2[g]; }).map(function (g) { return g + " " + g2[g]; }).join(" · ")) +
      tile(M.length, "必做实验", "全部安排在 " + esc(ML.code) + " " + esc(ML.name)) +
      tile(ML.add.length, "台仪器加入 " + esc(ML.code), esc(ML.build_note || ""));
  }
  function famView() {
    var L = LF, st = L.status;
    var stats = ["exp", "ready", "partial", "none"].map(function (k) {
      return '<div class="lx-stat">' + lxDot(k) + "<b>" + st[k] + "</b><span>" + LX_ST[k][0] + "</span><small>" + LX_ST[k][1] + "</small></div>";
    }).join("");
    return '<div class="lx" lang="zh">' +
      '<section class="lx-head"><div class="lx-title"><h2>' + esc(L.title) + '</h2><span class="muted small">' + esc(L.updated) + "</span></div>" +
      '<p class="lx-answer">' + esc(L.summary) + '</p><div class="lx-stats">' + mdStats() + "</div></section>" +

      '<div class="lx-mode" role="group" aria-label="查看方式"><button type="button" data-lxmode="top">代表实验与评级</button><button type="button" data-lxmode="labs">按实验室（参考）</button><button type="button" data-lxmode="exps">按实验（参考）</button></div>' +
      '<div class="lx-pane" data-pane="top">' + topPane() + "</div>" +
      '<div class="lx-pane" data-pane="labs">' + refStats() + labView() + "</div>" +
      '<div class="lx-pane" data-pane="exps">' + refStats() + expPane() + "</div>" +
      '<section class="lx-box"><h3>任务层级</h3><p class="muted small">按机器人要完成的任务长度分级，目录里 ' + L.n_exps + " 个条目（" + L.n_cat + " 个实验、" + (L.n_exps - L.n_cat) + ' 条操作链）的分布：</p><div class="lx-levels">' +
      L.levels.map(function (v) { return '<div class="lx-lv"><span class="muted small">L' + v.n + "</span><b>" + esc(v.name) + '</b><span class="lx-lvn">' + v.count + ' <small>个</small></span><small class="muted">' + esc(v.eg) + (v.note ? "；" + esc(v.note) : "") + "</small></div>"; }).join('<span class="lx-arrow" aria-hidden="true">→</span>') + "</div></section>" +
      '<section class="lx-box"><h3>分类与命名依据</h3><dl class="lx-basis">' + L.basis.map(function (x) { return "<dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") + "</dl></section>" +
      '<section class="lx-box lx-decide"><h3>需要你定</h3><ul>' + L.decide.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section></div>";
  }
  /* By experiment: one section per field, one card per discipline, one row per named experiment. */
  function expPane() {
    var L = LF, D = L.disciplines;
    var byN = {}; D.forEach(function (d) { byN[d.n] = d; });
    var count = function (d) { var c = { exp: 0, ready: 0, partial: 0, none: 0, n: 0 }; d.groups.forEach(function (g) { g.types.forEach(function (t) { c[t.s]++; c.n++; }); }); return c; };
    var bar = function (c) { return '<span class="lx-bar" title="已开展 ' + c.exp + " · 仪器齐备 " + c.ready + " · 部分具备 " + c.partial + " · 缺关键仪器 " + c.none + '">' +
      ["exp", "ready", "partial", "none"].map(function (k) { return c[k] ? '<i class="s-' + k + '" style="flex:' + c[k] + '"></i>' : ""; }).join("") + "</span>"; };
    var row = function (t) {
      var side = t.lab_ids.length ? lxCodes(t.lab_ids.slice(0, 3)) + (t.lab_ids.length > 3 ? '<span class="lx-more-n">+' + (t.lab_ids.length - 3) + "</span>" : "")
        : '<span class="lx-meta">' + esc(t.note || "") + "</span>";
      var tag = t.extra[0] ? '<span class="lx-tag">' + esc(t.extra[0]) + "</span>" : "";
      var more = "<dt>层次</dt><dd>" + esc(LF.tiers[t.tier]) + (lxBasis(t) ? "（" + lxBasis(t) + "）" : "") + "</dd>" +
        (t.exps.length ? "<dt>目录记录</dt><dd>" + t.exps.map(eChip).join("") + "</dd>" : "") +
        (t.rd != null ? "<dt>系统就绪度</dt><dd>" + lxRd(t) + "（" + esc(lxLab(t.rd_lab).code) + "）</dd>" : "") +
        "<dt>支持的实验室</dt><dd>" + (t.lab_ids.length ? t.lab_ids.map(function (id) { var l = lxLab(id); return '<span class="lx-labline"><b>' + esc(l.code) + "</b> " + esc(l.zh) + "</span>"; }).join("") : '<span class="muted">' + esc(t.note || "暂无") + "</span>") + "</dd>" +
        (t.near.length ? "<dt>差一件仪器</dt><dd>" + t.near.map(function (x) { var l = lxLab(x.lab); return '<span class="lx-labline"><b>' + esc(l.code) + "</b> 缺" + esc(x.miss) + "</span>"; }).join("") + "</dd>" : "");
      var flag = t.flag ? '<span class="lx-flag" title="必做实验 ' + t.flag.n + '">必做</span>' : "";
      var pick = t.pick ? '<span class="lx-tag lx-pick">代表 · ' + esc(t.pick.code) + "</span>" : "";
      if (t.grade) more = "<dt>评级</dt><dd>" + lxGrade(t.grade, t.grade_total) + " " + t.grade_total + " 分" + (t.grade_scores ? ' <span class="muted small">' + LF.rubric.map(function (r) { return esc(r.name.slice(0, 2)) + " " + t.grade_scores[r.k]; }).join(" · ") + "</span>" : "") + (t.pick ? "（按 " + esc(t.pick.code) + " 计算）" : "") + "</dd>" + more;
      if (t.flag) more = "<dt>必做实验</dt><dd>第 " + t.flag.n + ' 项 · <a href="' + esc(t.flag.video) + '" target="_blank" rel="noopener">参考视频</a>' + (t.flag.lane ? " · " + esc(t.flag.lane) + "在 " + esc(lxLab(t.flag.home).code) + " 进行" : "") + "</dd>" + more;
      if (t.src) more += "<dt>依据</dt><dd>" + esc(t.src) + "</dd>";
      return '<li data-tier="' + t.tier + '" data-lv="' + t.lv + '"' + (t.pick ? ' data-pick="1"' : "") + (t.flag ? ' class="is-flag"' : "") + '><details><summary>' + lxDot(t.s) + lxLvBadge(t) + (t.grade ? lxGrade(t.grade, t.grade_total) : "") + '<span class="lx-name">' + flag + esc(t.name) + tag + pick + '</span><span class="lx-side">' + side + '</span></summary><dl class="lx-more">' + more + "</dl></details></li>";
    };
    var legend = '<section class="lx-box lx-legend"><h3>实验室代码</h3><div class="lx-codes">' + L.labs.map(function (l) {
      return '<span><b>' + esc(l.code) + "</b>" + esc(l.zh) + "</span>"; }).join("") + "</div></section>";
    var doms = L.domains.map(function (dm) {
      var cards = dm.ns.map(function (n) {
        var d = byN[n], c = count(d);
        return '<section class="lx-card" id="lx-d' + esc(d.n) + '"><header><span class="lx-num">' + esc(d.n) + '</span><div class="lx-ht"><h3>' + esc(d.zh) + '</h3><span class="muted small">' + esc(d.en) + '</span></div><span class="lx-cnt">' + c.n + " 项</span></header>" + bar(c) +
          d.groups.map(function (g) { return (g.label ? '<h4 class="lx-glabel">' + esc(g.label) + "</h4>" : "") + '<ul class="lx-types">' + g.types.slice().sort(function (a, b) { return LX_ORDER[a.tier] - LX_ORDER[b.tier]; }).map(row).join("") + "</ul>"; }).join("") + "</section>";
      }).join("");
      var jump = dm.ns.map(function (n) { return '<button type="button" class="lx-jbtn" data-lxjump="' + esc(n) + '"><b>' + esc(n) + "</b>" + esc(byN[n].zh) + "</button>"; }).join("");
      return '<section class="lx-dom"><div class="lx-domhead"><h3>' + esc(dm.zh) + ' <span class="muted">' + esc(dm.en) + '</span></h3><span class="lx-cnt">' + dm.count + ' 项实验</span></div><nav class="lx-jump">' + jump + '</nav><div class="lx-grid">' + cards + "</div></section>";
    }).join("");
    var filt = '<div class="lx-filter" role="group" aria-label="按层次筛选"><span class="lx-k">按层次筛选</span><button type="button" data-lxtier="all" aria-pressed="true">全部</button>' +
      LX_TK.map(function (k) { return '<button type="button" data-lxtier="' + k + '" aria-pressed="false">' + esc(LF.tiers[k]) + " " + LF.tier_count[k] + "</button>"; }).join("") + "</div>";
    var lvf = '<div class="lx-filter" role="group" aria-label="按学段筛选"><span class="lx-k">按学段筛选</span><button type="button" data-lxlv="all" aria-pressed="true">全部</button>' +
      ["HS", "UG", "PG"].map(function (k) { return '<button type="button" data-lxlv="' + k + '" aria-pressed="false">' + esc(LF.levels_edu[k]) + " " + LF.level_count[k] + "</button>"; }).join("") +
      '<button type="button" data-lxlv="PICK" aria-pressed="false">只看代表实验 ' + (LF.program || []).reduce(function (n, sc) { return n + sc.picks.length; }, 0) + "</button></div>";
    return legend + skillStrip() + lvf + filt + '<div class="lx-doms">' + doms + "</div>";
  }
  /* Must-do experiments in C-01 and our own grading of them and of the frontier candidates. */
  var LX_STEP = { ok3: ["机构已确认", "r3"], ok2: ["已具备·模型可用", "r2"], ok1: ["已具备·模型待完善", "r1"], add: ["已加入新版本·待检查", "add"], miss: ["缺资产", "miss"], done: ["已跑通", "done"] };
  function lxGrade(g, tot) { return '<span class="lx-grade g-' + g + '" title="综合 ' + tot + ' 分">' + g + "</span>"; }
  function lxBars(sc) {
    return '<span class="lx-dims">' + LF.rubric.map(function (r) { return '<span class="lx-dim" title="' + esc(r.name + "：" + sc[r.k] + "/5") + '"><i style="height:' + (sc[r.k] * 20) + '%"></i><b>' + esc(r.name.slice(0, 2)) + "</b></span>"; }).join("") + "</span>";
  }
  /* Ten scenes x five representative experiments: what we chose as most worth doing. */
  function programView() {
    var L = LF, P = L.program || [];
    var lvc = { HS: 0, UG: 0, PG: 0 }; P.forEach(function (sc) { sc.picks.forEach(function (p) { lvc[p.lv]++; }); });
    var cards = P.map(function (sc) {
      var rows = sc.picks.map(function (p) {
        return '<li title="' + esc(p.why) + '">' + lxGrade(p.grade, p.total) + lxLvBadge(p) + '<span class="lx-pn">' + (p.must ? '<span class="lx-flag">必做</span>' : "") + esc(p.name) +
          (p.miss ? ' <span class="lx-st s-miss">本间缺' + esc(p.miss) + "</span>" : "") +
          '<span class="lx-skc">' + (p.skills || []).map(function (k) { return "<i>" + esc(k) + "</i>"; }).join("") + "</span>" +
          '<span class="lx-pwhy">' + esc(p.note || "") + "</span></span>" + lxRd(p) + "</li>";
      }).join("");
      var poolTxt = sc.pool === undefined ? "负责人指定" : (sc.pool ? "本间可选 " + sc.pool + " 项" : "本间没有仪器齐备的合格实验，以下为差一件仪器的候选");
      return '<section class="lx-scene"><header><span class="lx-codebig">' + esc(sc.code) + '</span><div class="lx-ht"><h3>' + esc(sc.name) + '</h3><span class="muted small">' + esc(sc.theme) + " · " + poolTxt + "</span></div></header><ol class=\"lx-picks\">" + rows + "</ol></section>";
    }).join("");
    return '<section class="lx-box lx-prog"><h3>十个场景 · 五十项代表实验 <span class="muted small">每间实验室选五项最值得做的实验；高中 ' + lvc.HS + " · 大学 " + lvc.UG + " · 研究生及以上 " + lvc.PG + "</span></h3>" +
      '<p class="muted small">作为具身操作基准的候选：按下方七项评分自动排序，优先选机器人要完成多类真实操作（称量、移液、开关门盖、离心、研磨、高温取放、手套箱等）、成败能由仿真里的物理状态判定的实验；只靠现象或显微观察的实验不入选；同一方法、同一组技能的实验每间只取一项。每项下方是它用到的操作技能。C-01 的五项是负责人指定的必做实验，详细步骤见下文。</p>' +
      '<div class="lx-scenes">' + cards + "</div></section>" + skillCov();
  }
  /* which embodied skills the fifty picks exercise, per scene */
  function skillCov() {
    var L = LF, cov = L.skill_cov || [], codes = (L.program || []).map(function (sc) { return sc.code; });
    if (!cov.length) return "";
    var head = "<tr><th>操作技能</th><th>项数</th>" + codes.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr>";
    var rows = cov.map(function (k) {
      return "<tr" + (k.n ? "" : ' class="lx-zero"') + "><th>" + esc(k.label) + (k.w > 1 ? ' <span class="muted small">接触丰富</span>' : "") + '</th><td class="num">' + k.n + "</td>" +
        codes.map(function (c) { return '<td class="c' + (k.labs.indexOf(c) >= 0 ? " on" : "") + '">' + (k.labs.indexOf(c) >= 0 ? "●" : "") + "</td>"; }).join("") + "</tr>";
    }).join("");
    var covered = cov.filter(function (k) { return k.n; }).length;
    return '<section class="lx-box"><h3>具身技能覆盖 <span class="muted small">五十项代表实验覆盖 ' + covered + " / " + cov.length + ' 类操作技能</span></h3>' +
      '<p class="muted small">技能由实验用到的仪器、器皿和方法推出；空行是代表实验里还没有用到的技能，可据此补选实验或补建资产。</p>' +
      '<div class="lx-tblwrap"><table class="lx-mx lx-skt"><thead>' + head + "</thead><tbody>" + rows + "</tbody></table></div></section>";
  }
  function topPane() {
    var L = LF, ML = L.mustdo_lab, lab = lxLab(ML.lab);
    var head = '<section class="lx-box lx-mdhead"><div class="lx-mdtitle"><span class="lx-codebig">' + esc(ML.code) + "</span><h3>五项必做实验 · " + esc(ML.name) + "</h3></div>" +
      '<p class="lx-role">' + esc(ML.why) + "</p>" +
      (ML.build ? '<p class="lx-build"><span class="lx-st s-add">新房间版本</span> ' + esc(ML.build.check) + ' <span class="muted small">叠加层 ' + esc(ML.build.sha8) + "，不改动先锋 T 正在用的场景</span></p>" : "") +
      '<div class="lx-mdgrid"><div><span class="lx-k">加入的仪器</span><ul>' + ML.add.map(function (x) { return "<li><b>" + esc(x.what) + "</b> → " + esc(x.where) + ' <span class="muted small">（' + esc(x.for) + "）</span></li>"; }).join("") + "</ul></div>" +
      '<div><span class="lx-k">还缺的小件</span><ul>' + ML.small_gaps.map(function (x) { return "<li>" + esc(x.what) + ' <span class="muted small">' + esc(x.state) + "</span></li>"; }).join("") + "</ul></div></div></section>";
    var cards = L.mustdo.map(function (m) {
      var rows = m.steps.map(function (st, i) {
        var s = LX_STEP[st[3]];
        return '<tr><td class="num">' + (i + 1) + "</td><td>" + esc(st[0]) + '</td><td class="small">' + esc(st[1]) + '</td><td class="small">' + esc(st[2]) + '</td><td><span class="lx-st s-' + s[1] + '">' + s[0] + "</span></td></tr>";
      }).join("");
      return '<section class="lx-box lx-md"><div class="lx-mdtop"><span class="lx-mdn">' + m.n + "</span><div class=\"lx-ht\"><h3>" + esc(m.name) + '</h3><span class="muted small">' + esc(ML.code) + " · " + esc(m.where) + ' · <a href="' + esc(m.video) + '" target="_blank" rel="noopener">参考视频</a></span></div>' +
        lxGrade(m.grade, m.total) + '<span class="lx-tot">' + m.total + "</span></div>" +
        '<p class="lx-mdstatus">' + esc(m.status) + "</p>" + lxBars(m.scores) +
        '<p class="lx-skc lx-mdsk"><span class="lx-k">操作技能</span>' + (m.skill_labels || []).map(function (k) { return "<i>" + esc(k) + "</i>"; }).join("") + "</p>" +
        '<p class="muted small lx-why">' + esc(m.why) + "</p>" +
        '<div class="lx-tblwrap"><table class="lx-rt lx-steps"><thead><tr><th>#</th><th>步骤</th><th>机器人动作</th><th>仪器 / 物品（位置）</th><th>状态</th></tr></thead><tbody>' + rows + "</tbody></table></div></section>";
    }).join("");
    var rub = '<dl class="lx-basis">' + L.rubric.map(function (r) { return "<dt>" + esc(r.name) + " · " + Math.round(r.w * 100) + "%</dt><dd>" + esc(r.anchors) + "</dd>"; }).join("") + "</dl>" +
      '<p class="muted small">综合分 = 各项分数按权重相加（满分 5）。等级：' + L.grade_cuts.map(function (c) { return c[1] + (c[0] ? " ≥ " + c[0] : ""); }).join("，") + "。实验室条件与机构就绪由场景数据计算，其余五项是我们的判断，理由写在每行。</p>";
    var gt = L.graded.map(function (g) {
      var l = g.lab ? lxLab(g.lab) : null;
      return "<tr><td>" + lxGrade(g.grade, g.total) + '</td><td class="num">' + g.total + "</td><td>" + esc(g.name) + '<span class="muted small lx-disc">' + esc(g.kind) + (g.ref ? " · " + esc(g.ref) : "") + "</span></td><td>" + (l ? lxCodes([g.lab]) : "—") + "</td>" +
        L.rubric.map(function (r) { return '<td class="num lx-sc s' + g.scores[r.k] + '">' + g.scores[r.k] + "</td>"; }).join("") + '<td class="small">' + esc(g.why) + "</td></tr>";
    }).join("");
    return programView() + head + cards + coverage() +
      '<section class="lx-box"><h3>实验评级 <span class="muted small">我们自己的七项评分，必做实验与前沿候选用同一标准</span></h3>' + rub +
      '<div class="lx-tblwrap"><table class="lx-rt lx-gt"><thead><tr><th>等级</th><th>分</th><th>实验</th><th>实验室</th>' + L.rubric.map(function (r) { return '<th title="' + esc(r.name) + '">' + esc(r.name.slice(0, 2)) + "</th>"; }).join("") + "<th>评语</th></tr></thead><tbody>" + gt + "</tbody></table></div></section>";
  }
  /* School-to-research coverage: classic high-school and university experiments across the three fields. */
  function coverage() {
    var L = LF, D = L.disciplines, by = {};
    D.forEach(function (d) { d.groups.forEach(function (g) { g.types.forEach(function (t) {
      var k = d.dom + "|" + t.lv; by[k] = by[k] || { n: 0, ok: 0 }; by[k].n++; if (t.s === "exp" || t.s === "ready") by[k].ok++;
    }); }); });
    var cell = function (dm, lv) { var c = by[dm + "|" + lv] || { n: 0, ok: 0 }; return '<td class="num"><b>' + c.n + '</b> <span class="muted small">其中 ' + c.ok + " 项可做</span></td>"; };
    var tbl = '<div class="lx-tblwrap"><table class="lx-rt lx-cov"><thead><tr><th>领域</th><th>高中</th><th>大学</th><th>研究生及以上</th></tr></thead><tbody>' +
      L.domains.map(function (dm) { return "<tr><th>" + esc(dm.zh) + "</th>" + cell(dm.id, "HS") + cell(dm.id, "UG") + cell(dm.id, "PG") + "</tr>"; }).join("") + "</tbody></table></div>";
    var hs = function (field) {
      var items = [];
      D.forEach(function (d) { if (field.indexOf(d.dom) < 0) return; d.groups.forEach(function (g) { g.types.forEach(function (t) {
        if (t.lv === "HS") items.push('<li>' + lxDot(t.s) + esc(t.name) + ' <span class="lx-hsl">' + (t.lab_ids.length ? lxCodes(t.lab_ids.slice(0, 3)) : '<span class="lx-meta">' + esc(t.note || "") + "</span>") + "</span></li>");
      }); }); });
      return items.join("");
    };
    return '<section class="lx-box"><h3>经典实验覆盖 <span class="muted small">高中、大学到研究生，化学、材料、生物</span></h3>' +
      '<p class="muted small">高中实验取自教育部《普通高中化学课程标准》附录 3 的 18 个学生必做实验（不含搭建球棍模型）和《普通高中生物学课程标准》各模块教学提示中的实验（不含建模、调查与讨论类活动）；电镀、原电池、燃料电池归在材料领域的能源材料与电化学。大学实验取自各门实验课程的常见题目和标准方法。“可做”指一间基础实验室内仪器齐备，或已开展。</p>' + tbl +
      '<div class="lx-mdgrid"><div><span class="lx-k">高中化学与材料 · 学生必做实验</span><ul class="lx-hs">' + hs(["C", "M"]) + '</ul></div><div><span class="lx-k">高中生物 · 课程标准实验</span><ul class="lx-hs">' + hs(["B"]) + "</ul></div></div></section>";
  }
  /* Basic robot skills: used by every experiment, listed apart from the experiments. */
  function skillStrip() {
    var S = LF.skills || [], chains = [];
    S.forEach(function (k) { chains = chains.concat(k.exps); });
    return '<section class="lx-box lx-skills"><h3>机器人基础技能 <span class="muted small">每项实验都要用，不计入实验</span></h3><div class="lx-sk">' +
      S.map(function (k) { return '<span class="lx-skill">' + esc(k.name) + "</span>"; }).join("") + "</div>" +
      (chains.length ? '<p class="muted small">已有操作链：</p><div class="chips">' + chains.map(eChip).join("") + "</div>" : "") + "</section>";
  }
  /* By lab: lab x discipline matrix (grouped by field), then one card per base lab. */
  function labView() {
    var L = LF, D = L.disciplines, max = 1;
    var short = function (n) { return n.replace(/（[^）]*）/g, ""); };
    L.labs.forEach(function (l) { D.forEach(function (d) { max = Math.max(max, l.by[d.n] || 0); }); });
    var head1 = '<tr><th rowspan="2">实验室</th>' + L.domains.map(function (dm) { return '<th class="lx-domcol" colspan="' + dm.ns.length + '">' + esc(dm.zh) + "</th>"; }).join("") + '<th rowspan="2">合计</th><th rowspan="2" title="代表实验">代表</th></tr>';
    var head2 = "<tr>" + D.map(function (d) { return '<th title="' + esc(d.n + " " + d.zh) + '">' + esc(d.short) + "</th>"; }).join("") + "</tr>";
    var rows = L.labs.map(function (l) {
      return '<tr><th><button type="button" class="lx-lablink" data-lxlab="' + esc(l.id) + '"><b>' + esc(l.code) + "</b> " + esc(l.zh) + "</button></th>" +
        D.map(function (d) {
          var n = l.by[d.n] || 0, pct = Math.round(14 + 56 * n / max);
          return n ? '<td class="c" title="' + esc(l.code + " " + l.zh + " · " + d.zh + "：" + n + " 项") + '" style="background:color-mix(in srgb, var(--accent) ' + pct + '%, transparent)">' + n + "</td>" : '<td class="c z"></td>';
        }).join("") + '<td class="num">' + l.n + '</td><td class="num">' + ((LF.program || []).filter(function (sc) { return sc.lab === l.id; }).map(function (sc) { return sc.picks.length; })[0] || "") + "</td></tr>";
    }).join("");
    var cards = L.labs.map(function (l) {
      var s0 = byS[l.id] || {}, near = [], lines = [];
      D.forEach(function (d) {
        var ts = [];
        d.groups.forEach(function (g) { g.types.forEach(function (t) {
          if (t.lab_ids.indexOf(l.id) >= 0) ts.push('<span class="lx-tp">' + lxDot(t.s) + esc(short(t.name)) + "</span>");
          t.near.forEach(function (x) { if (x.lab === l.id) near.push("<li><b>" + esc(short(t.name)) + "</b><span>缺" + esc(x.miss) + "</span></li>"); });
        }); });
        if (ts.length) lines.push('<div class="lx-dl"><span class="lx-dk">' + esc(d.zh) + ' <span class="muted">' + ts.length + '</span></span><span class="lx-dv">' + ts.join("") + "</span></div>");
      });
      var ins = l.instruments, insShow = ins.slice(0, 10);
      var sc = (LF.program || []).filter(function (x) { return x.lab === l.id; })[0];
      var picks = sc ? '<div class="lx-lsec lx-lpicks"><span class="lx-k">代表实验 · ' + sc.picks.length + " 项（" + esc(sc.theme) + '）</span><ol class="lx-picks">' + sc.picks.map(function (p) {
        return "<li>" + lxGrade(p.grade, p.total) + lxLvBadge(p) + '<span class="lx-pn">' + (p.must ? '<span class="lx-flag">必做</span>' : "") + esc(p.name) + "</span>" + lxRd(p) + "</li>"; }).join("") + "</ol></div>" : "";
      var added = (l.added && l.added.length) ? '<p class="lx-build"><span class="lx-st s-add">新房间版本加入</span> ' + esc(l.added.join("、")) + ' <span class="muted small">（已计入下面的可开展实验）</span></p>' : "";
      return '<section class="lx-lab" id="lx-lab-' + esc(l.id) + '"><header>' + (s0.img ? '<img class="lx-lthumb" loading="lazy" alt="" src="' + esc(s0.img) + '">' : '<span class="lx-lthumb none"></span>') +
        '<div class="lx-ht"><h3><span class="lx-codebig">' + esc(l.code) + "</span>" + esc(l.zh) + '</h3><span class="muted small">' + esc(l.en) + '</span></div><span class="lx-cnt">' + l.n + " 项</span></header>" +
        '<p class="lx-role">' + esc(l.role) + "</p>" + added + picks +
        (ins.length ? '<div class="lx-lsec"><span class="lx-k">主要仪器 · ' + ins.length + ' 台套</span><p class="lx-ins">' + esc(insShow.join("、")) +
          (ins.length > 10 ? '<details class="lx-insmore"><summary>其余 ' + (ins.length - 10) + " 台套</summary>" + esc(ins.slice(10).join("、")) + "</details>" : "") + "</p></div>" : "") +
        (function () { var fr = []; D.forEach(function (d) { d.groups.forEach(function (g) { g.types.forEach(function (t) { if (t.tier === "F" && t.lab_ids.indexOf(l.id) >= 0) fr.push(t); }); }); });
          return fr.length ? '<div class="lx-lsec lx-frline"><span class="lx-k">可开展的前沿实验 · ' + fr.length + ' 项</span><ul>' + fr.map(function (t) { return "<li>" + esc(t.name) + ' <span class="muted small">' + esc(t.ref) + "</span></li>"; }).join("") + "</ul></div>" : ""; })() +
        '<div class="lx-lsec"><span class="lx-k">已放在这间的目录实验</span>' + (l.exps_here.length ? '<div class="chips">' + l.exps_here.map(eChip).join("") + "</div>" : '<span class="muted small">还没有</span>') + "</div>" +
        '<div class="lx-lsec"><span class="lx-k">能开展的实验（仪器齐备）</span>' + (lines.length ? lines.join("") : '<span class="muted small">本间仪器不足以独立开展实验，需与其他实验室配合</span>') + "</div>" +
        (near.length ? '<details class="lx-lsec lx-nearbox"><summary><span class="lx-k">差一件仪器就能开展 · ' + near.length + ' 项</span></summary><ul class="lx-near">' + near.join("") + "</ul></details>" : "") +
        (l.skills.length ? '<p class="lx-skl"><span class="lx-k">基础技能</span> ' + esc(l.skills.join("、")) + "</p>" : "") +
        '<p class="lx-lfoot">' + (byS[l.id] ? go("scenes", l.id, "场景记录与三维预览 →") : "") + "</p></section>";
    }).join("");
    return '<section class="lx-box"><h3>实验室能力矩阵</h3><p class="muted small">数字为该实验室内仪器齐备、可独立开展的实验项数，颜色越深越多。点击实验室名称查看详情。</p>' +
      '<div class="lx-tblwrap"><table class="lx-mx"><thead>' + head1 + head2 + "</thead><tbody>" + rows + "</tbody></table></div></section>" +
      '<div class="lx-labs">' + cards + "</div>";
  }
  function bindFam() {
    var root = $("#view").querySelector(".lx");
    if (!root) return;
    var setMode = function (m) {
      root.querySelectorAll("[data-lxmode]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-lxmode") === m ? "true" : "false"); });
      root.querySelectorAll(".lx-pane").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== m; });
      try { localStorage.setItem("ol.lx.mode3", m); } catch (e) { /* storage unavailable */ }
    };
    var saved = "top";
    try { saved = localStorage.getItem("ol.lx.mode3") || "top"; } catch (e) { /* storage unavailable */ }
    setMode(["top", "labs", "exps"].indexOf(saved) >= 0 ? saved : "top");
    var doms = root.querySelector(".lx-doms");
    root.querySelectorAll("[data-lxlv]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-lxlv");
        root.querySelectorAll("[data-lxlv]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        if (doms) { if (k === "all") doms.removeAttribute("data-lv"); else doms.setAttribute("data-lv", k); }
      });
    });
    root.querySelectorAll("[data-lxtier]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-lxtier");
        root.querySelectorAll("[data-lxtier]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        if (doms) { if (k === "all") doms.removeAttribute("data-tier"); else doms.setAttribute("data-tier", k); }
      });
    });
    root.querySelectorAll("[data-lxmode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-lxmode")); }); });
    root.querySelectorAll("[data-lxjump]").forEach(function (b) {
      b.addEventListener("click", function () { var t = document.getElementById("lx-d" + b.getAttribute("data-lxjump")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
    });
    root.querySelectorAll("[data-lxlab]").forEach(function (b) {
      b.addEventListener("click", function () { var t = document.getElementById("lx-lab-" + b.getAttribute("data-lxlab")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
    });
  }

  var current = "";
  function render() {
    var v = current;
    views.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-current", b.getAttribute("data-view") === v ? "true" : "false"); });
    if (v === "scenes") { $("#view").innerHTML = scenesView(); bindScenes(); }
    else if (v === "experiments") { $("#view").innerHTML = (LW ? LW.experiments() : "") + expView(); if (LW) LW.bindExperiments(); }
    else if (v === "families" && LF) { $("#view").innerHTML = famView(); bindFam(); }
    else if (v === "bench" && window.BENCH_TAX) { $("#view").innerHTML = window.benchView(); window.bindBench($("#view")); }
    else if (v === "accept" && window.F1ACC) { $("#view").innerHTML = (LW ? LW.board() : "") + window.F1ACC.html(); window.F1ACC.bind($("#view")); if (LW) LW.bindBoard(); }
    else { $("#view").innerHTML = assetsView(); bindAssets(); }
  }
  function route() {
    var h = location.hash.replace(/^#/, ""), k = h.indexOf("/");
    var v = (k < 0 ? h : h.slice(0, k)) || "assets", id = k < 0 ? "" : decodeURIComponent(h.slice(k + 1));
    if (["assets", "scenes", "experiments", "families", "bench", "accept"].indexOf(v) < 0) v = "assets";
    if (v !== current) { current = v; render(); }
    if (id) {
      var item = v === "assets" ? byA[id] : v === "scenes" ? byS[id] : byE[id];
      if (item) { openDrawer(v === "assets" ? assetDetail(item) : v === "scenes" ? sceneDetail(item) : expDetail(item), v === "assets" ? item : null); if (v === "scenes") bindScene(item); }
    } else if (!drawer.hidden) { stopViewer(); drawer.hidden = true; document.body.classList.remove("drawer-open"); }
  }
  window.addEventListener("hashchange", route);
  route();
})();
