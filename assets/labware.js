/* Protected records are loaded by secure.js. Keep test scope separate from F1 and the live runtime. */
(function () {
  "use strict";
  const C = window.CATALOG, e = window.OL.esc;
  if (!C?.labware) return;
  const meta = C.labware, items = C.assets.filter(a => a.labware);
  const byID = new Map(items.map(a => [a.id, a]));
  const codes = a => meta.relationships[a.labware.key];
  const allCodes = [...new Set(items.flatMap(codes))].sort();
  const route = id => "orchestration.html#portfolio/" + encodeURIComponent(id);
  const external = (url, text) => '<a rel="noopener noreferrer" target="_blank" href="' + e(url) + '">' + e(text) + ' ↗</a>';
  // The protected index supplies only presentation hints. Keep every lookup on
  // the exact original ID, including two legacy IDs which differ only in case.
  const variants = C.variants || {};
  const catalog = new Map(C.assets.map(a => [a.id, a]));
  const family = new Map();
  for (const [name, ids] of Object.entries(variants.families || {})) {
    const group = {name, ids};
    for (const id of ids) family.set(id, group);
  }
  const title = a => variants.titles?.[a.id] || a.name;
  const scope = a => variants.scope?.[a.id] || "";
  const scopeLine = a => scope(a) ? '<span class="lw-scope">仅验 ' + e(scope(a)) + '</span>' : "";
  const fold = value => value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  // Match copied display labels before parsing a source as a search filter.
  const qualified = new Map(Object.entries(variants.titles || {}).map(([id, label]) => [fold(label), id]));
  const sourceNames = new Set(C.assets.map(a => fold(a.src)));
  function matches(query) {
    const raw = query.trim();
    if (!raw) return () => true;
    if (catalog.has(raw)) return a => a.id === raw;
    const copied = qualified.get(fold(raw));
    if (copied) return a => a.id === copied;
    const parts = raw.split(/\s+/);
    const source = parts.findIndex(t => sourceNames.has(fold(t)));
    const origin = source < 0 ? "" : fold(parts.splice(source, 1)[0]);
    const needle = fold(parts.join(" "));
    return a => (!origin || origin === fold(a.src)) && (!needle ||
      [a.name, title(a), a.id, a.fn, a.sub, a.sub_zh, a.src, scope(a), family.get(a.id)?.name, search(a)]
        .some(value => value && fold(value).includes(needle)));
  }
  function compare(a) {
    const group = family.get(a.id);
    if (!group) return "";
    const identical = (variants.same_previews || []).find(ids => ids.includes(a.id));
    let hint = "按资产 ID 选择。每件的评级、验收范围和场景绑定独立保留。";
    if (identical) {
      hint += " " + identical.map(id => title(catalog.get(id))).join("、") +
        " 的外观和碰撞预览文件相同，场景记录不同。";
    }
    return '<details class="lw-compare" lang="zh-CN"><summary>同类对照 · ' + e(group.name) +
      '（' + group.ids.length + ' 件）</summary><p>' + e(hint) + '</p><div class="lw-options">' +
      group.ids.map(id => {
        const r = catalog.get(id), current = id === a.id;
        const start = current ? '<div class="lw-option" aria-current="true">' :
          '<button class="lw-option" type="button" data-go="assets:' + e(id) + '">';
        const verdict = {A:"已测用途", B:"待修复", C:"仅展示", D:"暂不可操作", N:"尚未入库"};
        const grade = [title(r).includes(" · " + r.src) ? "" : r.src, r.grade,
          r.lv === "L1s" ? "L1-S" : r.lv, verdict[r.grade]].filter(Boolean).join(" · ");
        return start + (r.th ? '<img loading="lazy" alt="" src="' + e(r.th) + '">' : '<span></span>') +
          '<span><b>' + e(title(r)) + '</b><small>' + e(grade) + '</small>' + scopeLine(r) +
          '<code>' + e(id) + '</code></span><span>' + (current ? "当前" : "查看") + '</span>' +
          (current ? "</div>" : "</button>");
      }).join("") + '</div></details>';
  }

  const assetLink = a => '<button type="button" class="chip link" data-go="assets:' + e(a.id) + '">' + e(title(a)) + '</button>';
  const mark = a => '<span class="lw-grade">' + e(a.grade) + ' · ' + e(a.lv) + '</span>';
  const num = (n, ndec = 3) => n == null ? '—' : (Math.abs(n) < .5 * Math.pow(10,-ndec) ? 0 : Number(n)).toLocaleString("en-US", {maximumFractionDigits: ndec});
  const microns = n => num(1000 * n, 4);
  let planned;
  function search(a) {
    if (!planned && window.OMINILAB_LIBRARY) {
      planned = new Map(window.OMINILAB_LIBRARY.records.filter(k=>k.plan_ids).map(k=>[k.id,k.plan_ids]));
    }
    return " " + [...(planned?.get(a.id) || []),
      ...(a.labware ? [...a.labware.terms, ...codes(a), a.src, a.labware.value] : [])].join(" ");
  }
  const fresh = items.filter(a=>a.labware.recent);
  const replica = items.filter(a=>a.src === "LabReplica");
  const repaired = items.filter(a=>a.labware.repaired);
  const domains = rows => [...new Set(rows.map(a=>a.cls))].map(k=>{
    const group = rows.filter(a=>a.cls===k);
    return group.length + " 件" + (k==="Tools" ? "工具" : k==="Instruments" ? "仪器" : "器皿");
  });
  function thumbnails(rows) {
    const ranked = [...rows].sort((a,b)=>b.labware.roles-a.labware.roles);
    const unique = key=>ranked.filter((a,i)=>ranked.findIndex(b=>b[key]===a[key])===i);
    // Show distinct classes and subcategories before similar sizes of one tool.
    const picks = [...new Set([...unique("cls"), ...unique("sub"), ...ranked])].slice(0,4);
    return picks.map(a=>
      '<button type="button" data-go="assets:' + e(a.id) + '" title="' + e(title(a)) + '" aria-label="' + e(title(a)) +
      '"><img decoding="async" alt="" src="' + e(a.th) + '"></button>').join("");
  }
  function recent(active) {
    if (!fresh.length && !repaired.length) return "";
    const rows = active === "repaired" ? repaired : active === "labreplica" ? replica : fresh;
    return '<section class="lw-latest" aria-label="本批入库" lang="zh-CN"><div class="lw-new-pics">' + thumbnails(rows) + '</div>' +
    '<div><h3>' + (active === "repaired" ? "本批修复 " : active === "labreplica" ? "LabReplica 新增 " : "本批新增 ") + rows.length + ' 件</h3><span>' + e(domains(rows).join("、")) + ' · ' +
    e(meta.checked) + ' 验收</span></div><div class="lw-choices"><button type="button" id="lwNew" aria-pressed="' + (active === "recent") + '">' +
    (active === "recent" ? "查看全部资产" : "本批新增 " + fresh.length + " 件") + '</button>' +
    (replica.length ? '<button type="button" id="lwReplica" aria-pressed="' + (active === "labreplica") + '">' +
      (active === "labreplica" ? "查看全部资产" : "LabReplica " + replica.length + " 件") + '</button>' : "") +
    (repaired.length ? '<button type="button" id="lwFix" aria-pressed="' + (active === "repaired") + '">' +
      (active === "repaired" ? "查看全部资产" : "查看修复 " + repaired.length + " 件") + '</button>' : "") + '</div></section>';
  }
  const filter = (on, active) => recent(active) + '<div class="lw-strip" lang="zh-CN"><label><input id="lwOnly" type="checkbox"' + (on ? " checked" : "") +
    '> 仅看 CPU 验收器具 <b>' + items.length + '</b></label><span>评级限于已测用途。未授予实验执行权限。</span><a href="#accept">查看物理验收 →</a></div>';
  const metric = (title,value) => '<div><b>' + e(value) + '</b><span>' + e(title) + '</span></div>';
  const stats = inner => '<div class="lw-stats">' + inner + '</div>';
  const note = value => '<p class="lw-note">' + e(value) + '</p>';
  const code = value => '<code>' + e(value) + '</code>';
  const pre = value => '<pre>' + code(value) + '</pre>';
  const disclosure = (title,body,open) => '<details class="lw-more"' + (open ? " open" : "") + '><summary>' +
    e(title) + '</summary>' + body + '</details>';
  function table(headers, rows, title) {
    return '<div class="lw-table" role="region" aria-label="' + e(title) + '" tabindex="0"><table><thead><tr>' +
      headers.map(x => '<th scope="col">' + e(x) + '</th>').join("") + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + r.map(x => '<td>' + e(x) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
  }
  function plotShell(series) {
    const chooser = series.length > 1 ? '<select aria-label="选择测量量">' +
      series.map((d,i)=>'<option value="' + i + '">' + e(d.label) + '</option>').join("") + '</select>' :
      '<b>' + e(series[0].label) + '</b>';
    return disclosure("查看实测曲线", '<div class="lw-plot"><div class="lw-tools">' + chooser +
      '<span class="lw-clock"></span></div><div class="lw-lines"></div>' +
      '<input type="range" min="0" step="1" aria-label="选取实测样本"><output></output></div>');
  }
  function bindPlot(box,series) {
    const choose = box.querySelector("select"), scrub = box.querySelector("input");
    const colors=["#138680","#c36726","#5378d4","#9850bd","#b84062"];
    const current = () => series[Number(choose?.value || 0)];
    function inspect() {
      const d = current(), idx = Number(scrub.value), row = d.points[idx];
      const tick = d.first + idx * d.stride;
      const time = (tick / d.hz).toFixed(3) + " s";
      box.querySelector(".lw-clock").textContent = time + " · " + tick + " 帧";
      box.querySelector(".lw-cursor").setAttribute("transform","translate(" + (100*idx/(d.points.length-1)) + " 0)");
      const label = row.map((y,i)=>(row.length>1 ? "粒 " + (i+1) + "　" : "") + num(y,7) + " " + d.unit);
      scrub.setAttribute("aria-valuetext",time + " · " + label.join(", "));
      box.querySelector("output").innerHTML = label.map((v,i)=>'<span style="--signal:' + colors[i] + '">' + e(v) + '</span>').join("");
    }
    function render() {
      const d = current(), v = d.points.flat(), lo=Math.min(0,...v), hi=Math.max(...v,1e-6);
      const n = d.points.length - 1, first = d.first / d.hz, last = (d.first+n*d.stride)/d.hz;
      let lines = d.points[0].map((_,col)=>{
        const xy = d.points.map((p,i)=>(100*i/n).toFixed(3)+","+(96 - 92*(p[col]-lo)/(hi-lo)).toFixed(3));
        return '<polyline vector-effect="non-scaling-stroke" stroke="' + colors[col] + '" points="' + xy.join(" ") + '"/>';
      }).join("");
      box.querySelector(".lw-lines").innerHTML =
        '<div class="lw-scale"><span>' + num(hi,7) + ' ' + e(d.unit) + '</span><span>' + num(lo,7) + '</span></div>' +
        '<div><svg preserveAspectRatio="none" viewBox="0 0 100 100" role="img" aria-label="' + e(d.label) + '">' + lines +
        '<line class="lw-cursor" x1="0" x2="0" y1="0" y2="100" vector-effect="non-scaling-stroke"/></svg>' +
        '<div class="lw-scale-x"><span>' + first.toFixed(3) + ' s</span><span>每 ' + e(d.stride) + ' 帧采样 · ' + e(d.hz) +
        ' Hz</span><span>' + last.toFixed(3) + ' s</span></div></div>';
      scrub.max = n;
      scrub.value = Math.round(.72*n);
      inspect();
    }
    choose?.addEventListener("change",render);
    scrub.addEventListener("input",inspect);
    render();
  }
  function assembly(v) {
    const groups = [v, v.additional_fit].filter(x=>x?.alignment);
    if (!groups.length) return "";
    return '<div class="lw-assembly">' + groups.map((g,i)=>{
      const trials = g.alignment, ctrl = trials.flatMap(t=>t.obstruction_mm);
      const body = g.closure || g.physx;
      const tabs = trials[0].tabs;
      const label = i ? "第二组配合" : (g.closure ? "上盖落座" : "装配落座");
      return disclosure(label + " · " + trials.length + " 个位置",
        note("末段连续支撑 " + Math.min(...trials.map(t=>t.loaded_ticks)) + " 帧。偏位对照 " + ctrl.length +
          " 次，最小干涉 " + num(Math.min(...ctrl),4) + " mm。首位 PhysX 位置误差 " + num(body.target_error_mm,5) + " mm。") +
        (g.group ? note("同时加载 " + g.group.seats.length + " 件，逐件核对支撑、姿态和间距。") : "") +
        (tabs ? table(["托片", "承托帧数", "最小反力 mN", "平均反力 mN"],
          tabs.ticks_per_tab.map((ticks,j)=>[j+1, ticks, num(tabs.min_force_n[j]*1000,4),
            num(tabs.mean_force_n[j]*1000,4)]), "三个托片分别受力") : "") +
        table(["位置 mm", "底高误差 mm", "横向误差 mm", "倾角 °"],trials.map(t=>
          [t.origin_mm.join(", "), num(t.max_depth_error_mm,4), num(t.max_lateral_mm,4), num(t.max_tilt_deg,4)]),
          label + "逐位对照"));
    }).join("") + '</div>';
  }
  function clearance(c) {
    if (!c) return "";
    const rows=[];
    const add = (name,read) => rows.push([name,read("visual"),read("collision")]);
    if (c.lid_visual) {
      add("筛盖净孔数", k=>c["lid_"+k].count);
      add("最小直径 mm", k=>num(c["lid_"+k].min_mm,4));
      add("实盖阻断点数", k=>c["stopper_"+k].blocked);
    } else if (c.visual.min_depth_mm) {
      add("勺底厚度 mm", k=>num(c[k].floor_mm,4));
      add("最小深度 mm", k=>num(c[k].min_depth_mm,4));
      add("检测线数", k=>c[k].rays);
    } else if (c.visual.mouth_mm) {
      add("盘口内径 mm", k=>num(c[k].mouth_mm,2));
      add("盘底厚度 mm", k=>num(c[k].floor_mm,3));
      add("检测线数", k=>c[k].rays);
    } else if (c.visual.tabs) {
      add("内托片数量", k=>c[k].tabs);
      add("承托面高度 mm", k=>num(c[k].tab_height_mm,2));
      add("中央净空测线", k=>c[k].clear_rays);
      add("外环测线", k=>c[k].ring_rays);
      add("把手高度 mm", k=>num(c[k].grip_mm,2));
    } else if (c.visual.opening_mm) {
      add("内口长 × 宽 mm", k=>c[k].opening_mm.join(" × "));
      add("内底高度 mm", k=>num(c[k].floor_mm,4));
      add("内壁测线数", k=>c[k].spans);
      add("底面测点数", k=>c[k].floor_rays);
    } else if (c.visual.window_spacing_mm) {
      add("窗口间距 mm",k=>c[k].window_spacing_mm.map(n=>num(n,4)).join(" / "));
    } else if (c.visual.free_radius_mm) {
      add("入口净半径 mm", k=>num(c[k].free_radius_mm,4));
      add("提梁顶高 mm", k=>num(c[k].bail_top_mm,4));
    } else {
      add("净孔数", k=>c[k].count);
      add("最小直径 mm", k=>num(c[k].min_mm,4));
      if (c.visual.seat) {
        add("承台内径 mm", k=>num(c[k].seat.min_mm,4));
        add("承台高度 mm", k=>num(c[k].ledge_mm,4));
      }
    }
    return table(["几何复核","可视模型","碰撞模型"], rows, "几何净空对照");
  }
  function observations(v, media) {
    let html = clearance(media.clearance) + assembly(v);
    if (v.cycle_axis) {
      const x = v.cycle_axis, unit = x.config.units === "mm" ? "mm" : "°";
      const [lo,hi] = x.config.range, target = [0,lo*.98,hi*.98,lo*.98,0];
      html += note((x.fixed ? "原固定基座" : "台架夹紧基座") + " · " + x.config.joint +
        " · 取上下限的 98%，按 120 Hz 逐帧复核。无指令对照的最大偏移为 " + num(x.result.control_peak,5) + " " + unit + "。");
      html += table(["阶段", "目标 " + unit, "读回 " + unit],
        ["初始","下限侧","上限侧","返回下限侧","归零"].map((s,i)=>[s,num(target[i],5),num(x.observed[i],5)]), "单轴行程与回位");
      html += note("在 " + x.sweep.samples + " 个姿态下逐对比较碰撞凸包，相对初始姿态的最大新增重叠为 " +
        num(x.sweep.added_mm,5) + " mm。未验证连续路径或其他轴。");
    }
    if (v.catch_bead) {
      const b = v.catch_bead.result;
      html += note("直径 4 mm、质量 0.1 g 的干球从器内和器外分别释放。末段 1 秒，器内由内底支撑，器外对照仅由台面支撑。");
      html += table(["支撑帧", "内底高度 mm", "平均承托力 mN", "最小间距 μm"],
        [[b.loaded_ticks + " / 720", num(b.bottom_mm,5), num(b.mean_load_n*1000,5), microns(b.min_gap_mm)]],
        "干球接收与器外对照");
    }
    if (v.level) {
      const tests = Object.values(v.transfer_contact);
      html += note("夹具平移 100 mm，每次预装 5 颗半径 " + num(tests[0].radius_mm,2) +
        " mm 的干粒。每次核对 " + tests[0].substeps + " 个子步，三次最小接触间距 " +
        num(Math.min(...tests.map(t=>t.min_gap_mm)),5) + " mm。未验证粉末和剂量。");
      html += table(["倾角", "平移后携带", "落入接收杯", "留在匙内"], [v.left, v.level, v.right].map(r =>
        [r.tilt_deg + "°", r.carried + "/" + r.loaded, r.landed, r.retained]), "预装颗粒转移");
    }
    if (v.push) {
      html += table(["路径", "接触帧", "前移 mm", "侧移 mm"], [v.push, v.bypass].map((r,i) =>
        [i ? "偏置" : "对准", r.touch_ticks, num(r.travel_mm), num(r.sideways_mm)]), "台面推动");
    }
    if (v.hold || v.pair_hold) {
      const tests = [["探针", v.hold], ["外侧对照",v.miss], ["配对工具",v.pair_hold], ["偏位对照",v.pair_miss]];
      html += table(["末 120 帧", "器具支撑帧", "台面支撑帧", "峰值 N"], tests.filter(t => t[1]).map(([name,r]) =>
        [name, r.support_ticks, r.table_settled_ticks, num(r.peak_N, 5)]), "探针或配对工具的接触");
    }
    if (v.slots) {
      const tests=v.slots.filter(s=>!s.offset_mm);
      const controls=v.slots.filter(s=>s.offset_mm);
      html += stats(metric("居中落座", tests.filter(t=>t.seated).length + "/" + tests.length) +
        metric("偏位误判", controls.filter(t=>t.seated).length + "/" + controls.length) +
        metric("最大水平误差 μm", microns(Math.max(...tests.map(t=>t.max_lateral_mm)))) +
        metric("最大倾角 °", num(Math.max(...tests.map(t=>t.max_tilt_deg)),4))) +
        '<div class="lw-seat"><label>逐位置复核 <select aria-label="查看孔位或槽位">' +
        tests.map(s=>'<option>'+e(s.slot)+'</option>').join("") + '</select></label>' +
        '<div aria-live="polite"></div></div>' +
        note("偏位件也可能被隔条托住。落座同时要求正确位置、底部高度和姿态。每次只放一件。");
      if (media.gauge?.visual?.holes) {
        html += note("全部孔道的最小净半径　可见网格 " + num(media.gauge.visual.min_radius_mm,4) +
          " mm，碰撞网格 " + num(media.gauge.collision.min_radius_mm,4) + " mm。");
      }
    }
    if (v.hold?.coupon_floor_mm) {
      html += note("末段试片底面高度 " + num(v.hold.coupon_floor_mm[0],5) +
        " mm，最大倾角 " + num(v.hold.coupon_tilt_deg,5) + "°。上盖和预填内容物均已停用。");
    }
    if (v.wells) {
      html += table(["位置 mm", "支承位置", "高度 mm", "支撑帧"], v.wells.map(r =>
        [r.x_mm, r.on_tray ? "槽内" : "盒外", num(r.z_mm), r.ticks]), "槽位对照");
    }
    if (v.loads) {
      html += table(["载荷 g", "去皮前 g", "去皮后 g", "有效按压", "秤盘接触帧"], v.loads.map(r =>
        [(r.off_pan ? "盘外 " : "") + r.reference_g, num(r.before_g,6), num(r.after.net_g,6),
          r.after.tare_ticks.length, r.pan_ticks]), "称重与去皮对照") +
        note("按秤盘接触冲量计算。最小有效行程 " + num(Math.min(...v.loads.flatMap(r=>r.strokes_mm)), 6) +
          " mm，弱按最大行程 " + num(Math.max(...v.loads.map(r=>r.weak_peak_mm)), 6) + " mm。");
    }
    if (v.catch_bead) {
      const o = v.catch_bead.config, s = v.catch_bead.stopper_held_mm;
      html += note("器口局部高度 " + num(o.rim_mm) + " mm，内底判定区间 " +
        o.floor_range_mm.map(x=>num(x,5)).join(" – ") + " mm。" +
        (s ? "另行保持瓶塞抬起 " + s.map(x=>num(x,5)).join(" – ") + " mm。" : ""));
    } else if (media.opening) {
      const o = media.opening;
      html += disclosure("开口几何复核 · 局部高度 mm", table(["采样线", "可视表面", "碰撞表面"], o.visual_floor_mm.map((x,i)=>
        [i+1, num(x,5), num(o.collision_floor_mm[i],5)]),"内底对齐"));
    }
    return html;
  }
  function seatControl(node, trials) {
    const select=node.querySelector("select"), results=node.querySelector("div");
    const update=()=> {
      results.innerHTML=table(["位置","偏移 mm","支撑帧","底高误差 mm","判定"],
        trials.filter(s=>s.slot===select.value).map(s=>[s.slot,num(s.offset_mm),s.loaded_ticks,num(s.max_depth_error_mm,4),s.seated?"落座":"偏位"]),
        "居中和偏位的对照");
    };
    select.addEventListener("change",update); update();
  }
  function detail(a) {
    const t = a.labware, m = t.metrics;
    return '<section class="dsec lw" lang="zh-CN"><h3>物理验收 · CPU · ' + e(t.checked) + ' UTC</h3><p>' + e(t.value) + '</p>' +
      stats(("coverage" in m ?
        metric("行程覆盖",num(100*m.coverage,2) + "%") + metric("停稳误差 " + m.units,num(m.error,5)) :
        metric("末段支撑帧",m.ticks) + metric("最小间距 μm",microns(m.gap))) +
        metric(m.subject + "漂移 μm",microns(m.drift)) + metric("单轮轨迹",m.traces)) +
      '<p>' + e(t.summary) + '</p><div class="lw-flow" id="lwReview" aria-live="polite">正在读取对照结果…</div></section>' +
      '<section class="dsec lw" id="lwLinks" lang="zh-CN"></section>';
  }
  function related(a,r) {
    const links = r.links.slice().sort((x,y) =>
      Number(a.labware.context.includes(y.id)) - Number(a.labware.context.includes(x.id)) || x.id.localeCompare(y.id));
    const line = l => '<div class="lw-relation">' + external(route(l.id), l.id + " · " + l.title) +
      (l.roles.length ? disclosure("待绑定 " + l.roles.length + " 个步骤角色",
        '<ul>' + l.roles.map(([step,role,term])=>'<li>' + code(step) + " · " + e(role) + ' · ' + e(term) + '</li>').join("") + '</ul>') :
        '<span class="lw-note">用途参考</span>') + '</div>';
    const n = a.labware.context.length;
    if (!links.length) return '<h3>配套关系</h3><p>'+e(r.relation)+'</p>';
    return '<h3>实验关联 · ' + links.length + '</h3><p>' + e(r.relation) + '</p>' +
      note("优先显示核对用途的实验。名称匹配仍需核实规格、实例与洁净状态。") +
      links.slice(0,n).map(line).join("") + (links.length > n ?
        disclosure("另外 " + (links.length-n) + " 项实验",links.slice(n).map(line).join("")) : "");
  }
  function evidence(a,r) {
    const v = r.observations, g = r.engines;
    const partners = r.partners.map(id=>byID.get(id)).filter(Boolean);
    const parts = (r.assembly_parts || []).map(id=>byID.get(id)).filter(Boolean);
    const paths = [["功能卡","card"],["放置","placement"],["API","manual"],["物理验收","receipt"],["IFI","ifi"]];
    const list = paths.filter(p=>r.reference[p[1]]).map(([name,k])=>'<dt>'+name+'</dt><dd>'+code(r.reference[k])+'</dd>').join("");
    return observations(v,r.media) + plotShell(r.series) +
      (partners.length ? '<div class="chips"><span class="lw-note">已测配对</span>' + partners.map(assetLink).join("") + '</div>' : "") +
      '<p class="lw-limit">' + e(r.excluded) + '</p>' +
      disclosure("几何、坐标与材质", '<p>' + e(r.frame) + '</p><p>' + e(r.material) + " · " + e(r.mark) + '</p>' +
        note("可视包围盒 " + r.media.dimension_mm.join(" × ") + " mm") +
        note("碰撞包围盒 " + r.media.collision_mm.join(" × ") + " mm") +
        (r.host_mdl.length ? note("需由宿主环境提供 " + r.host_mdl.join("、")) : "")) +
      disclosure("复验条件与引擎提示", '<p>' + e(r.repeats) + ' 轮独立启动 · Isaac Sim ' + e(g.isaacsim_kernel) +
        (g.mujoco ? ' · MuJoCo ' + e(g.mujoco) : ' · CPU PhysX') + '</p>' + note("台架检查可复现指定几何与接触结果。未通过正式 GPU、机器人或实验放行。") +
        '<ul>' + r.warnings.map(w=>'<li>' + e(w) + '</li>').join("") + '</ul>' + pre(JSON.stringify(v,null,2))) +
      disclosure("来源、许可与工程路径", '<p>' + e(r.credit) + '</p><p>' + e(r.license) + '</p>' +
        (r.source_link ? '<p>' + external(r.source_link, r.source) + " · " + external(r.terms, "许可条款") + '</p>' : "") +
        (parts.length ? note("装配视图同时包含以下器具。各自的来源、署名与许可请查对应版本。") +
          '<div class="chips">' + parts.map(assetLink).join("") + '</div>' : "") +
        '<dl class="lw-paths"><dt>来源入口</dt><dd>' + code(r.original) + '</dd><dt>版本</dt><dd>' + code(r.revision) +
        '</dd><dt>SHA-256</dt><dd>' + code(r.sha256) + '</dd>' +
        (r.derived ? '<dt>派生层摘要</dt><dd>' + code(r.derived) + '</dd>' : "") + list + '</dl>') +
      (r.ifina ? note("IFI 不适用。" + r.ifina) : "");
  }
  function operation(a,d) {
    return '<h3>IOP · 功能与通用 API</h3><p>' + e(d.purpose) + '</p>' + d.ops.map(op=>
      disclosure(op.l + ' · ' + op.id, note(op.pre.join(" ")) +
        '<ol>' + op.s.map(t=>'<li>' + e(t) + '</li>').join("") + '</ol><p>输入示例</p>' +
        pre(JSON.stringify(op.args,null,2)) + '<p>观测字段</p>' + code(op.observes.join(", ")) +
        disclosure("查看参数约束",pre(JSON.stringify(op.input,null,2))) +
        pre("ominilab playbook '" + a.id + "' --operation " + op.id + "\nominilab observe '" + a.id + "' " + op.id + " --recorded") +
        disclosure("复算输入长度与输出",note("实测字段及采样数") + pre(JSON.stringify(op.sample_fields,null,2)) +
          note("由实测输入重算的结果") + pre(JSON.stringify(op.recorded,null,2))) +
        note("用于核对操作契约与离线读数。不会下发执行指令。"), d.ops.length === 1)).join("");
  }
  function instrument(d) {
    const x = d.val;
    return '<h3>IFI · 机构与读回</h3><p>' + code(d.status) + '</p>' +
      table(["机构","关节","范围","单位"], d.mech.map(m=>[m.id,m.joint,m.travel.lower+" … "+m.travel.upper,m.unit]),"机构行程") +
      '<p>' + e(x.reachable) + '/' + e(x.total) + ' 个位置可达，扫过 ' + e(x.positions) + ' 个采样位置。' +
      (d.fixture ? '无指令对照通过。另在行程中加入虚拟挡块，初始位净空，首次检测到超限重叠的采样编号为 ' +
        e(x.first_sample) + '（从 0 计）。这是离散几何检查。' :
        e(d.ctrls[0][1]) + '，首次接触的样本编号为 ' + e(x.first_sample) + '。') + '</p>' +
      (d.fixture ? disclosure("挡块几何对照",note("目标位移或角度 " + num(d.fixture.pair.position,5) + " " +
        d.fixture.setup.units + "，相交内切球半径 " + num(d.fixture.pair.intersection_inradius_mm,5) +
        " mm。") + code(d.fixture.code) + pre(JSON.stringify(d.fixture,null,2))) : "") +
      '<ul>' + d.fun.map(f=>'<li>' + e(f.label) + ' · ' + code(f.iop.join(", ")) + '</li>').join("") + '</ul>' + note(d.lim.join(" "));
  }
  function fill(a, parent) {
    const links = parent.querySelector("#lwLinks");
    function mount(selector,path,show) {
      const el = parent.querySelector(selector);
      el.classList.add("lw");
      el.lang = "zh-CN";
      fetch(new URL(path,document.baseURI).href).then(res=>{
        if (!res.ok) throw Error("missing");
        return res.json();
      }).then(d=>{
        if (!parent.contains(el)) return;
        el.innerHTML = show(d);
        if (d.series) bindPlot(el.querySelector(".lw-plot"), d.series);
        if (d.observations?.slots) seatControl(el.querySelector(".lw-seat"), d.observations.slots);
        el.dataset.loaded = "yes";
      }).catch(()=>{
        if (parent.contains(el)) el.textContent = "未能读取验收附件，请核对当前版本与访问权限。";
      });
    }
    mount("#lwReview",a.labware.review,r=>{
      if (r.id !== a.id || r.execution_allowed !== false || r.formal !== false) throw Error("scope");
      links.innerHTML = related(a,r);
      return evidence(a,r);
    });
    mount("#iopsec",a.iop,d=>operation(a,d));
    if (a.ifi) mount("#ifisec",a.ifi,instrument);
  }
  function board() {
    const n = test => items.filter(test).length;
    const traces = items.reduce((s,a)=>s+a.labware.metrics.traces,0);
    return '<section class="lw lw-board" lang="zh-CN"><header><div><h2>器具物理验收</h2>' +
      note("本批为 CPU 台架验收，下方保留 F1 原始验收计划。功能评级限于操作文档内的正反对照。") +
      '</div><a href="#experiments">实验关联 →</a></header>' +
      stats(metric("器具",items.length) + metric("单轮轨迹",traces) + metric("操作文档",n(a=>a.iop)) +
        metric("仪器 IFI",n(a=>a.ifi)) + metric("机器人放行",0)) +
      '<div class="lw-tools"><input id="lwFind" type="search" aria-label="检索物理验收" placeholder="名称、编号或实验">' +
      '<select id="lwOrder" aria-label="验收排序"><option value="default">登记顺序</option><option value="drift">最大漂移优先</option>' +
      '<option value="roles">待绑定角色多的优先</option></select><span id="lwCount" aria-live="polite"></span></div>' +
      '<div class="lw-grid" id="lwList"></div></section>';
  }
  function bindBoard() {
    const query = document.getElementById("lwFind"), order = document.getElementById("lwOrder");
    function draw() {
      const rows = items.filter(matches(query.value));
      if (order.value === "roles") rows.sort((a,b)=>b.labware.roles - a.labware.roles);
      if (order.value === "drift") rows.sort((a,b)=>b.labware.metrics.drift - a.labware.metrics.drift);
      document.getElementById("lwCount").textContent = rows.length + " / " + items.length;
      document.getElementById("lwList").innerHTML = rows.map(a=>{
        const t = a.labware, m = t.metrics;
        return '<button type="button" class="lw-row" data-go="assets:' + e(a.id) + '"><img width="100" height="75" loading="lazy" alt="" src="' +
          e(a.th) + '"><span><b>' + e(title(a)) + '</b>' + scopeLine(a) + '<small>' + e(a.src) + ' · ' + e(a.sub_zh) + '</small><small>' +
          e(m.subject) + '漂移 ' + microns(m.drift) + ' μm · ' + ('coverage' in m ? '行程 ' + num(100*m.coverage,2) + '%' : e(m.ticks) + ' 帧') + ' · ' + e(m.traces) + ' 条轨迹</small></span>' + mark(a) + '</button>';
      }).join("") || note("没有符合条件的器具。");
    }
    order.addEventListener("change",draw);
    query.addEventListener("input",draw);
    draw();
  }
  function experiments() {
    return '<section class="lw lw-board" lang="zh-CN"><header><div><h2>按实验核对器具</h2>' +
      note(meta.experiments + " 项用途参考或候选关联，包含 " + meta.roles + " 个去重后的待绑定步骤角色。下方沿用原实验清单。") +
      '</div><a href="#accept">物理验收 →</a></header><div class="lw-tools"><label>基准实验 <select id="lwExp">' +
      allCodes.map(id=>'<option>' + e(id) + '</option>').join("") + '</select></label><span id="lwDest"></span></div>' +
      '<div id="lwMatches" class="chips" aria-live="polite"></div></section>';
  }
  function bindExperiments() {
    const menu = document.getElementById("lwExp");
    function draw() {
      document.getElementById("lwDest").innerHTML = external(route(menu.value),"查看实验计划");
      document.getElementById("lwMatches").innerHTML = items.filter(a=>codes(a).includes(menu.value)).map(assetLink).join("");
    }
    menu.addEventListener("change",draw);
    draw();
  }
  window.OLLabware = { title, scopeLine, compare, matches, inFamily:a => family.has(a.id), count:items.length, filter, search, detail, fill, board, bindBoard, experiments, bindExperiments };
})();
