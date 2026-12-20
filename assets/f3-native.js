/* Native recordings, indexed by the source USD, execution and trial.
   The signed site unlocks media through the existing membership worker. */
window.F3Review = function F3Review(ui) {
  "use strict";
  const el = id => document.getElementById(id);
  const put = (tag, parent, text, style) => {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (style) item.className = style;
    if (parent) parent.append(item);
    return item;
  };
  const press = (button, value) => button.setAttribute("aria-pressed", String(value));
  const button = (parent, label, click, value, style) => {
    const b = put("button", parent, label, style);
    b.type = "button";
    b.onclick = click;
    if (value !== undefined) press(b, value);
    return b;
  };
  const file = (box, text, record, local = "") => {
    if (!record) return;
    const link = put("a", box, text);
    link.href = record.url || record;
    if (local) link.download = local;
    if (record.sha256) link.title = "SHA-256 " + record.sha256;
    return link;
  };
  const fmt = x => new Intl.NumberFormat("zh-CN").format(x);
  const pct = (value, digits = 1) => (100 * value).toFixed(digits) + "%";
  const gib = x => (x / 1024).toFixed(2);
  const hms = time => {
    const s = Math.round(time);
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .map(n => String(n).padStart(2, "0")).join("∶");
  };
  const compact = id => id.split(".").at(-1);
  const cameras = {
    robot_head_front: "头部前视", robot_head: "头部俯视", robot_overhead: "车载鸟瞰",
    robot_wrist_arm0: "Arm0 腕部", robot_wrist_arm1: "Arm1 腕部",
    robot_fisheye_head: "高位鱼眼", robot_fisheye_low: "低位鱼眼"
  };
  const sides = { subscene: "子场景", full: "完整场景", pair: "并排对照" };
  const pages = ["capture", "workflow", "benchmark"];
  const videos = { full: el("n-full"), subscene: el("n-subscene") };
  const onScreen = Object.values(videos);
  const mediaUrl = clip => "assets/f3-native/" + clip.sha256 + ".mp4";
  const sideLabel = name => sides[name] || name;
  const read = async path => {
    const r = await fetch(path);
    if (!r.ok) throw Error("读取失败 " + r.status);
    return r.json();
  };
  let manifest, requested, item, profile, pack, cached, release, allowed = new Set();
  let taskTitles = new Map(), groups = new Map(), models = {}, current, execution, recordings, takeKey, frame;
  let boardPlan, boardVersion = "3.1";
  const groupEntry = id => models[id]?.group32 || models[id]?.alternate;
  const groupData = () => boardVersion === "3.2" && profile?.grouping32 ?
    Object.fromEntries(Object.keys(models).map(id=>[id,groupEntry(id)])) : models;
  function board(version) {
    const target = version === "3.2" && profile?.grouping32 ? "3.2" : "3.1";
    if (!boardPlan || target === boardVersion) return;
    boardVersion = target;
    workcells(boardPlan);
    groupMatrix(boardPlan);
  }
  function pickGroup(id) {
    if (boardVersion === "3.2" && groupEntry(id)) {
      const first = groupEntry(id).replay[0];
      ui.pick(id,{rig:"3.2",group:true,source:"replay",tick:first.ticks[0],take:first.key});
    } else ui.pick(id);
  }
  const recommendedCamera = id => id === "C28.1.J031" ? "robot_wrist_arm0" : "robot_head_front";
  let pickedView = false;
  let page = "workflow", selectSide = "subscene", camera = "robot_head_front";
  let view = "video", previousSide = "subscene", source = "physical", selected, loading = 0;
  let overview = "inspection", ready = false, wantsPlay = false;
  let gl, disposeRevision = 0, layerRevision = 0, poses, edits = {};
  let depthLayer, depthRequest;
  const depthPicker = el("n-samples");
  for (const [name,title] of Object.entries({ all:"全部七路", ...cameras }))
    put("option", depthPicker, title).value = name;
  let live = [], currentMaster, loopId = 0, skipSave = false;
  const kinds = { physical: "物理实采", replay: "原轨迹重渲染" };
  const playerOpen = () => page === "capture" && !!selected;
  // Adjacent historical segments contain the same observation time at
  // their join. Use one slider position for it. URL frames stay per segment.
  let sequence = null, comparisonScope;
  const indexInTask = () => frame + (sequence?.start.get(selected) ?? 0);
  const lastInTask = () => sequence?.last ?? (selected?.ticks.length - 1);
  const elapsed = () => selected ? (selected.ticks[frame] - (sequence?.firstTick ?? selected.ticks[0])) / 120 : 0;
  const tip = message => {
    el("n-buffer").textContent = message || "";
    el("n-buffer").hidden = !message;
  };
  function save(push = false) {
    if (!skipSave) ui.save(push);
  }
  async function data() {
    if (!cached) cached = read("data/f3-native.json").catch(error => { cached = null; throw error; });
    return cached;
  }
  function writeUrl(q) {
    if (!profile) return;
    q.set("panel", page);
    if (page === "benchmark" && comparisonScope) q.set("test", comparisonScope);
    if (page === "workflow") {
      q.set("angle", overview);
      if (overview !== "archive" && stamp) q.set("rtx", stamp.id + "/" + stamp.index);
    }
    if (page !== "capture" || !selected) return;
    q.set("source", source);
    if (execution?.camera_version === "3.2") {
      q.set("rig","3.2");
      if (execution.measuredGroup) q.set("variant","group");
    }
    q.set("take", takeKey);
    q.set("channel", camera);
    q.set("side", selectSide);
    if (view === "video" && selectSide === "pair" && wipe) q.set("wipe", split);
    q.set("at", frame);
    if (view === "world") {
      q.set("inspect", "3d");
      q.set("layer", el("n-layer").value);
      if (depthPicker.value !== "off") q.set("samples",depthPicker.value);
    }
  }

  function closeWorld() {
    ++disposeRevision;
    ++layerRevision;
    if (gl) gl.dispose();
    gl = poses = null;
    depthLayer = depthRequest = null;
    el("n-sample-note").hidden = true;
    delete el("n-three").dataset.sampleCount;
    edits = {};
    el("n-three").replaceChildren();
  }
  function releasePlayer() {
    ++loading;
    el("n-optical")?.querySelector("video")?.pause();
    pausePlayer(false);
    closeWorld();
    ready = false;
    live = [];
    currentMaster = undefined;
    for (const v of onScreen) {
      v.onloadedmetadata = v.onloadeddata = v.onerror = v.onended = v.onpause = null;
      if (v.hasAttribute("src")) {
        v.removeAttribute("src");
        v.removeAttribute("poster");
        v.load();
      }
    }
    tip("");
  }
  function setPage(next, push = false, scroll = false) {
    if (next === "capture" && !profile) next = "workflow";
    if (next === "benchmark" && !manifest?.benchmark) next = "capture";
    const prior = page;
    page = next;
    if (page !== "capture" && (live.length || gl || poses || wantsPlay || prior === "capture")) releasePlayer();
    if (page !== "workflow") ui.pause();
    if (page !== "capture") el("exec-video").pause();
    document.body.dataset.f3Page = page;
    el("workflow").hidden = page !== "workflow";
    if (page !== "workflow") clearRelated();
    el("native-benchmark").hidden = page !== "benchmark";
    el("executions").hidden = !profile || page !== "capture";
    el("native-nav").hidden = el("rail-capture").hidden = !profile;
    el("rail-sections").textContent = profile ? "实验阶段" : "子场景";
    el("rail-capture").setAttribute("aria-current", String(page === "capture"));
    markCell();
    for (const b of el("native-nav").querySelectorAll("[data-page]")) {
      b.hidden = b.dataset.page === "benchmark" && !manifest?.benchmark;
      press(b, b.dataset.page === page);
    }
    if (page === "workflow" && prior !== "workflow" && !skipSave) ui.enterFlow();
    if (page === "capture" && prior !== page && selected && !skipSave) loadPlayer(false);
    if (page === "benchmark" && prior !== page && !skipSave) benchmark();
    if (push) save(true);
    if (scroll) el("native-nav").scrollIntoView({block: "start"});
  }
  for (const b of el("native-nav").querySelectorAll("[data-page]"))
    b.onclick = () => setPage(b.dataset.page, true);
  el("rail-capture").onclick = () => setPage("capture", true, true);
  el("native-link").onclick = async () => {
    save();
    const a = new URL(el("share").href, location.href);
    try {
      await navigator.clipboard.writeText(a.href);
      el("native-link").textContent = "链接已复制";
      setTimeout(() => { el("native-link").textContent = "复制当前链接"; }, 1800);
    } catch (_) {
      window.prompt("当前视图链接", a.href);
    }
  };
  function open(next, timeline, options, library) {
    skipSave = true;
    releasePlayer();
    item = next;
    pack = timeline;
    manifest = library;
    boardPlan = null;
    boardVersion = "3.1";
    release = manifest?.proof;
    profile = manifest?.profiles?.[item.id];
    requested = new URLSearchParams(options.native || "");
    // Preserve previously shared recordings, including v3.1 links without a rig.
    if (profile?.grouping32 && !["rig","source","take","at","scene","channel","execution"].some(k=>requested.has(k)) &&
        !options.execution && profile.executions[profile.featured]?.alternate?.physical?.length) {
      requested.set("rig","3.2");
    }
    stamp = null;
    clearRelated();
    models = {};
    allowed = new Set();
    groups = new Map();
    if (profile) for (const group of profile.groups)
      for (const id of group.members) groups.set(id, group);
    current = execution = selected = recordings = null;
    frame = 0;
    el("n-cells").replaceChildren();
    el("n-cells").hidden = true;
    el("native-review").hidden = true;
    el("exec-legacy").open = false;
    el("n-grouping").open = false;
    el("n-layer").value = ["model", "both", "col", "active"].includes(requested.get("layer")) ? requested.get("layer") : "model";
    depthPicker.value = [...depthPicker.options].some(o => o.value === requested.get("samples"))
      ? requested.get("samples") : "off";
    el("n-colors").value = "type";
    el("n-rate").value = "1";
    const requestedPage = requested.get("panel");
    comparisonScope = requested.get("test");
    pickedView = Object.hasOwn(cameras, requested.get("channel"));
    camera = pickedView ? requested.get("channel") : recommendedCamera(options.execution || profile?.featured);
    selectSide = Object.hasOwn(sides, requested.get("side")) ? requested.get("side") : "subscene";
    previousSide = selectSide;
    wipe = selectSide === "pair" && requested.has("wipe");
    positionDivider(wipe ? Number(requested.get("wipe")) : 50);
    source = requested.get("source") === "replay" ? "replay" : "physical";
    view = requested.get("inspect") === "3d" ? "world" : "video";
    overview = ["inspection", "robot_head_front", "archive"].includes(requested.get("angle")) ? requested.get("angle") : "inspection";
    const oldRoute = options.scene || options.frame !== null && options.frame !== undefined || options.view;
    setPage(!profile ? "workflow" : pages.includes(requestedPage) ? requestedPage :
      options.executionModel || (oldRoute && !options.execution) || options.view === "debug" ? "workflow" : "capture");
    if (page === "benchmark") benchmark();
    skipSave = false;
  }
  function bindPlan(plan, matches) {
    if (!profile) return;
    taskTitles = new Map(plan.rows.map(row => [row.id,row.title]));
    allowed = new Set(matches);
    models = Object.fromEntries(Object.entries(profile.executions)
      .filter(([key]) => allowed.has(key)));
    for (const [id, execution] of Object.entries(models)) {
      plan.models[id] = execution.model;
      const old = plan.bindings[id];
      plan.bindings[id] = { ...old, native: [...new Set([...execution.model.tasks, ...(old?.native || [])])] };
    }
    if (models[profile.featured]) plan.featured = profile.featured;
    boardPlan=plan;
    boardVersion=profile.grouping32 && requested.get("rig")==="3.2" ? "3.2" : "3.1";
    workcells(plan);
    groupMatrix(plan);
    relatedScene = null;
    if (page === "workflow") ui.refreshLinks();
  }
  function markCell() {
    const collection=groupData();
    for (const b of el("n-cells").querySelectorAll("button"))
      b.setAttribute("aria-current", String(page === "capture" && b.dataset.model === collection[current?.id]?.model.usd_sha256));
  }
  function workcells(plan) {
    const models=groupData();
    const area = el("n-cells");
    area.replaceChildren();
    const cells = new Map();
    for (const row of plan.rows) {
      const info = models[row.id];
      if (!info) continue;
      const hash = info.model.usd_sha256;
      if (!cells.has(hash)) cells.set(hash, []);
      cells.get(hash).push(row.id);
    }
    area.hidden = !cells.size;
    if (!cells.size) return;
    put("h2", area, "采集子场景 · " + cells.size + (profile.grouping32 ? " · v"+boardVersion : ""));
    const names = {
      "C28.1.J022": "水瓶与 A 杯", "C28.1.J023": "维 C 瓶与 A 杯", "C28.1.J024": "碘液瓶与 A 杯",
      "C28.1.J026": "水瓶与 B 杯", "C28.1.J027": "过氧化氢瓶与 B 杯", "C28.1.J028": "淀粉瓶与 B 杯",
      "C28.1.J030": "B 杯移至 A 杯上方", "C28.1.J031": "双杯倾倒",
      "M02.1.J054": "干燥箱 · 放入反应杯", "M02.1.J059": "干燥箱 · 取出反应杯",
      "M02.1.J065": "高温炉 · 装入前开门", "M02.1.J067": "高温炉 · 关门上锁",
      "M02.1.J070": "高温炉 · 冷却后开门", "M02.1.J072": "高温炉 · 取出后关门"
    };
    for (const [hash,ids] of cells) {
      const defaultId = ids.includes(profile.featured) ? profile.featured : ids[0];
      let title = groups.get(defaultId)?.title || compact(defaultId);
      if (ids.length === 1 && names[defaultId]) title = names[defaultId];
      if (ids.join() === "C28.1.J022,C28.1.J026") title = "水瓶与双杯";
      const b = button(area, "", () => {
        const change = execution?.model.usd_sha256 !== hash;
        if (change && page !== "capture") {
          // Avoid starting the previous recording when opening another model.
          selected = null;
        }
        setPage("capture", !change, true);
        if (change) pickGroup(defaultId);
      });
      b.dataset.model = hash;
      const views = (models[defaultId].physical[0] || models[defaultId].replay[0]).subscene.views;
      const preview = views[recommendedCamera(defaultId)].poster || views.robot_head_front.poster;
      if (preview) {
        const image = put("img", b);
        image.src = preview;
        image.alt = "";
        image.loading = "lazy";
      }
      const name = put("span", b);
      put("strong", name, title);
      put("small", name, ids.map(compact).join(" · "));
      b.title = title + " · 复用 " + ids.length + " 项，加载 " +
        fmt(models[defaultId].stats.retained.colliders) + " 个碰撞体";
    }
    markCell();
  }
  function cellSummary(matrix,plan) {
    const models=groupData();
    const compare=boardVersion==="3.2" ? profile.grouping32 : profile;
    const active = plan.rows.map(r => r.id).filter(id => models[id]);
    if (!active.length) return;
    const cells = new Map();
    let loaded = 0,alone = 0,merged = 0;
    for (const id of active) {
      const row = models[id];
      const hash = row.model.usd_sha256;
      if (!cells.has(hash)) cells.set(hash,[]);
      cells.get(hash).push(id);
      loaded += row.stats.retained.colliders;
      alone += row.stats.colliders;
      merged += row.partition.allColliders;
    }
    const block = put("section",matrix,undefined,"n-cell-table");
    const mean = value => (value/active.length).toFixed(1);
    put("h3",block,"当前实验 · "+active.length+" 项七路观测，共 "+cells.size+" 个独立入口");
    put("p",block,"按每项任务各运行一次计算，单项独立裁剪平均加载 "+mean(alone)+" 个碰撞体。按当前分组复用时为 "+
      mean(loaded)+" 个，同工位全部合并时为 "+mean(merged)+" 个。");
    const body = makeTable(block,["工位","执行任务","可见几何","碰撞体","最大增幅","七路时刻"],[]);
    for (const members of cells.values()) {
      const id = members[0],ref=models[id], counts=ref.stats.retained;
      const count = members.reduce((sum,k) => sum+models[k].stats.groups,0);
      const tr=put("tr",body);
      put("td",tr,groups.get(id)?.title || ref.model.id);
      const links=put("td",tr);
      for (const key of members) {
        const b=button(links,compact(key),()=>{
          pickGroup(key);
          el("executions").scrollIntoView({block:"start"});
        },false,"n-link");
        b.title=taskTitles.get(key);
        b.dataset.go=key;
      }
      for (const text of [fmt(counts.visual),fmt(counts.colliders),
        pct(ref.partition.maxOverhead),fmt(count)]) put("td",tr,text);
    }
    if(compare.separation && compare.separation.tasks.every(id=>models[id])) {
      if(compare.portfolio)exploreGrouping(block,compare.portfolio);
      crossGroupMatrix(block,compare.separation);
    }
    const partial=active.filter(id=>models[id]?.opticalGap);
    if (partial.length) put("p",block,partial.map(compact).join("、")+" 的部分转移动作与低位镜头相交，七路数据按有效时段分段，碰撞检查覆盖全程。","n-gap-note");
    put("p",block,"只计 v"+boardVersion+" 已采集的入口和原轨迹帧组。增幅按每项的可见几何、索引前顶点数和碰撞体分别比较，表中取最大值。资源用量和速度见并行实测。","n-muted");
  }
  function exploreGrouping(parent, plan) {
    const box=put("details",parent,undefined,"n-union-lab");
    put("summary",box,"试算合并范围 · 再少一个场景，至少有一项开销要增加 "+pct(plan.nextGrowth,2));
    put("p",box,"已枚举这一实验的 "+fmt(plan.partitions)+" 种完整分组。每组取所有任务需要的可见图元、原始顶点和碰撞体的并集，逐项对比单独裁剪。先减少场景数，同样数量下优先选择各组总增幅较小的方案。");
    const form=put("div",box,undefined,"n-budget-form");
    const label=put("label",form);
    put("strong",label,"每项任务的额外开销上限");
    const value=put("output",label);
    const slider=put("input",label);
    slider.type="range";slider.min=0;slider.max=100;slider.step=1;slider.value=25;
    slider.setAttribute("aria-label","允许可见图元数、原始顶点数和碰撞体数各自增加的百分比");
    const presets=put("div",form,undefined,"n-union-presets");
    const graph=put("div",box,undefined,"n-union-states");
    const feedback=put("div",box,undefined,"n-union-result");
    feedback.setAttribute("aria-live","polite");
    const rows=put("div",box);
    const note=put("p",box,undefined,"n-muted");
    const keys=["可见图元","原始顶点","碰撞体"];
    const choices=[[0,"逐项裁剪"],[25,"当前上限"],[plan.nextLimit,"少一个场景"],[100,"放宽至两倍"]];
    let limit=25,option;
    const select=n=>{
      limit=n;
      slider.value=Math.min(100,n);
      value.textContent="+"+n+"%";
      slider.setAttribute("aria-valuetext",n+"%");
      const scenario=plan.states.filter(s=>s.limit<=n).at(-1);
      for(const b of presets.querySelectorAll("button"))press(b,Number(b.dataset.limit)===n);
      for(const b of graph.querySelectorAll("button"))press(b,Number(b.dataset.groups)===scenario.cells.length);
      if(option===scenario)return;
      option=scenario;
      feedback.replaceChildren();
      put("strong",feedback,scenario.cells.length+" 个场景");
      put("span",feedback,"最大增幅 "+pct(scenario.worst,2));
      put("span",feedback,"平均每项 "+scenario.perUse[2].toFixed(1)+" 个碰撞体");
      put("em",feedback,scenario.current?"与已采集分组一致":"仅试算");
      rows.replaceChildren();
      const body=makeTable(rows,["可共用的任务","可见图元","原始顶点","碰撞体","限制最大的项"],[]);
      for(const group of scenario.cells) {
        const tr=put("tr",body);
        const links=put("td",tr);
        for(const id of group.tasks) {
          const link=button(links,compact(id),()=>{
            pickGroup(id);
            el("executions").scrollIntoView({block:"start"});
          },undefined,"n-link");
          link.dataset.task=id;
          link.title="查看当前线上任务 · "+taskTitles.get(id);
        }
        for(const n of group.counts)put("td",tr,fmt(n));
        const peak=Math.max(...group.growth);
        put("td",tr,peak?keys[group.growth.indexOf(peak)]+" +"+pct(peak,2):"无增加");
      }
      note.textContent=(scenario.current?"当前部署的是这套分组。":"此处只试算场景范围，切换到任务仍打开已部署模型。")+
        "每项按独立运行一次计算。顶点使用索引压缩前的数量。合并后仍需复核关节、支撑、遮挡与轨迹，试算结果不代表实测显存或速度。";
    };
    for(const [n,title] of choices)button(presets,title+" "+n+"%",()=>select(n)).dataset.limit=n;
    put("p",box,"图中百分比表示把当前实验压到对应场景数，至少要容许的单项增幅。灰色列超出 100% 试算范围。","n-muted");
    for(const r of [...plan.bySize].reverse()) {
      const height=Math.min(100,r.extra*100);
      const active=r.extra<=1;
      const btn=button(graph,"",()=>select(Math.ceil(r.extra*100-1e-8)));
      btn.dataset.groups=r.count;
      btn.disabled=!active;
      const suffix=active?"":" · 超过两倍";
      btn.title=r.count+" 个场景，最低允许增幅 "+pct(r.extra,2)+suffix;
      btn.setAttribute("aria-label",btn.title);
      put("span",btn,pct(r.extra,1));
      const lane=put("i",btn);
      lane.style.setProperty("--load",height+"%");
      put("span",btn,r.count+" 个");
    }
    const bar=put("div",box,undefined,"n-actions");
    button(bar,"导出试算分组 CSV ↓",()=>{
      const axes=["允许增幅_百分比","等于线上分组","执行任务","可见图元","索引前顶点","碰撞体","可见图元增幅","顶点增幅","碰撞体增幅"];
      saveCSV(bar,[axes,...option.cells.map(g=>[limit,option.current,g.tasks.join(" "),...g.counts,...g.growth])],"grouping-"+limit+".csv");
    },undefined,"n-union-export");
    slider.oninput=()=>select(Number(slider.value));
    select(25);
  }
  function crossGroupMatrix(parent,proof) {
    const box=put("details",parent,undefined,"n-global-groups");
    put("summary",box,"为什么分成 "+proof.models+" 个场景 · 查看全部 "+proof.pairs.length+" 种两两组合");
    put("p",box,"本实验有 "+proof.tasks.length+" 项完成七机位测量。按相同 USD 路径合并，逐项限制可见几何数、原始顶点数和碰撞体数的增幅不超过 25%。这个上限是本次的设计选择。");
    put("p",box,"跨工位也参与比较。有 "+(proof.pairs.length-proof.within)+" 对仅看几何或碰撞就已超限。剩余 "+
        proof.within+" 对都已共用场景，合并后的整组也满足顶点数限制。点击任意任务对查看数量。");
    const scroll=put("div",box,undefined,"n-pair-scroll");
    const grid=put("table",scroll,undefined,"n-split-grid");
    grid.setAttribute("aria-label","合并到同一场景的最大额外开销");
    const tr=put("tr",put("thead",grid));
    put("th",tr,"任务");
    const tasks=proof.tasks;
    for(const id of tasks) put("th",tr,compact(id)).scope="col";
    const body=put("tbody",grid), row=[];
    tasks.forEach(id=>{
      const line=put("tr",body);
      put("th",line,compact(id)).scope="row";
      row.push(tasks.map(other=>put("td",line,id===other?"—":"")));
    });
    put("p",box,"下三角显示两项合并后，可见几何或碰撞体中较大的增幅。每一栏都以较小的一项为分母。✓ 表示已共用，蓝色边框标出选中项。","n-muted");
    const readout=put("div",box,undefined,"n-pair-notes");
    readout.setAttribute("aria-live","polite");
    let picked;
    const choose=(r,el)=>{
      if(picked)press(picked,false);
      picked=el;
      press(picked,true);
      readout.replaceChildren();
      const label=id=>compact(id)+" "+taskTitles.get(id);
      put("strong",readout,label(r.a)+"  /  "+label(r.b));
      makeTable(readout,["资源",compact(r.a),compact(r.b),"合并后","最大增幅"],
        [["可见几何",r.visual],["碰撞体",r.collision]].map(([name,z])=>[name,fmt(z.left),fmt(z.right),fmt(z.union),pct(z.excess,2)]));
      put("p",readout,r.together ? "两项当前共用一个入口。" : "分开加载。"+[!r.visual.fit?"可见几何":"",!r.collision.fit?"碰撞体":""].filter(Boolean).join("和")+"超过合并上限。");
    };
    const first=proof.pairs.find(v=>v.a.endsWith("030")&&v.b.endsWith("031")||v.a.endsWith("054")&&v.b.endsWith("059"))||proof.pairs[0];
    for(const r of proof.pairs){
      const cell=row[tasks.indexOf(r.b)][tasks.indexOf(r.a)];
      const amount=Math.max(r.visual.excess,r.collision.excess);
      const b=button(cell,pct(amount,1),()=>choose(r,b),false);
      b.title=compact(r.a)+" + "+compact(r.b)+" · "+(r.together?"已共用":"分开加载")+" · "+pct(amount,2);
      b.setAttribute("aria-label",b.title);
      b.dataset.pair=r.a+","+r.b;
      b.dataset.merged=String(r.together);
      if(first===r)choose(r,b);
    }
    put("p",box,"每组各取一项（"+proof.representatives.map(compact).join("、")+"），这些任务两两无法合并。再加入任务只会增加或保持现有范围，因此至少需要 "+
      proof.lower+" 个场景。这个下限仅适用于这里的任务、相机和保留范围。实际耗时见并行实测。","n-muted");
  }
  el("n-locate").onclick=()=>{
    const detail=el("n-grouping");
    detail.open=true;
    detail.scrollIntoView({block:"start"});
    detail.querySelector("summary").focus({preventScroll:true});
  };
  const saveRequest = (box, index, filename) => {
    const blob = new Blob([JSON.stringify(index,null,2)+"\n"],{type:"application/json"});
    const href = URL.createObjectURL(blob);
    const anchor = file(box, "保存", href, filename);
    anchor.hidden = true;
    anchor.click();
    anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(href),5000);
  };
  function batchSelection(parent, plan) {
    const models=groupData();
    const rows = plan.rows.filter(r=>models[r.id]?.assets?.segments?.length);
    if (!rows.length) return;
    const area = put("details",parent,undefined,"n-batch");
    put("summary",area,"批量选择执行任务 · 按共用场景采集");
    put("p",area,"勾选任务后按共用的 USD 分批。每个场景只加载一次，同一份模型和阶段文件只下载一次。当前使用 v"+boardVersion+" 机位和对应的子场景。");
    const tools = put("div",area,undefined,"n-actions");
    const sets = put("div",area,undefined,"n-batch-list");
    const fields = [];
    const lines = new Map();
    for (const r of rows) {
      const ref = models[r.id], name = ref.assets.subscene_sha256;
      if (!lines.has(name)) {
        const row = put("div",sets);
        const legend = groups.get(r.id)?.title || ref.assets.manifest.replace(".json","");
        put("strong",row,legend);
        lines.set(name,put("div",row));
      }
      const label = put("label",lines.get(name));
      const input = put("input",label);
      input.type = "checkbox";
      input.value = r.id;
      label.title = r.title;
      put("span",label,compact(r.id));
      input.setAttribute("aria-label",r.id+" "+r.title);
      fields.push(input);
      input.checked = true;
      input.onchange = refresh;
    }
    const feedback = put("div",area,undefined,"n-batch-counts");
    feedback.setAttribute("aria-live","polite");
    const help = put("div",area,undefined,"n-batch-help");
    const actions = put("div",help,undefined,"n-actions");
    const filename = item.id+"-selection.json";
    const download = button(actions,"保存批量采集清单 ↓",()=>saveRequest(actions,batch,filename),undefined,"n-action");
    file(actions,"下载核对程序与采集器 ↓",boardVersion==="3.2" ? manifest.gridProof : manifest.proof);
    const tabs = put("div",help,undefined,"n-batch-tabs");
    tabs.setAttribute("role","group");
    tabs.setAttribute("aria-label","采集方式");
    const cli = "python f3_atomic/complex/collect_selection.py "+filename+" task-files";
    const phys = "python f3_atomic/complex/collect_parallel.py "+filename+" task-files";
    const mode = put("div",help,undefined,"n-batch-instructions");
    const explanation = put("p",mode);
    put("p",mode,"将清单放入解压后的采集器目录，以项目账号登录 GitHub CLI，然后在该目录运行。","n-muted");
    const script = put("code",mode);
    const copy = button(mode,"复制命令",async()=>{
      try {
        await navigator.clipboard.writeText(script.textContent);
        copy.textContent="已复制";
        setTimeout(()=>{copy.textContent="复制命令";},1800);
      } catch (_) {
        const range=document.createRange();
        range.selectNodeContents(script);
        const selection=window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent="已选中，请手动复制";
      }
    },undefined,"n-link");
    const choices = [
      ["并行物理采集",phys+" --fetch --envs 6 --gpu 0 --run physics"+ "\n"+phys+" --verify physics"],
      ["按原轨迹重渲染",cli+" --fetch --check\n"+cli+" --gpu 0 --run collected"],
      ["下载已有观测",cli+" --include replay --fetch"]
    ];
    let activeMode=0;
    const buttons = choices.map(([name],i)=>button(tabs,name,()=>{
      activeMode=i;
      refresh();
    },i===0));
    let batch;
    function refresh() {
      const requests = fields.filter(i=>i.checked).map(i=>models[i.value].assets);
      batch = {schema:"ominilab.workcell-selection/1",profile:item.id,requests};
      const ids = new Set(requests.map(r=>r.subscene_sha256));
      const files = category=>new Map(requests.flatMap(r=>(r.files[category]||[]).map(f=>[f.name,f.bytes])));
      const sum = dict=>[...dict.values()].reduce((n,x)=>n+x,0);
      const bytes = v=>v<2**30?(v/2**20).toFixed(1)+" MiB":(v/2**30).toFixed(2)+" GiB";
      const inputs = files("inputs");
      const total = requests.flatMap(r=>r.files.inputs).reduce((n,f)=>n+f.bytes,0);
      const times = requests.flatMap(r=>r.segments).reduce((n,r)=>n+r.frames,0);
      for (const [key,line] of lines) line.parentElement.classList.toggle("in-use",ids.has(key));
      help.hidden = requests.length===0;
      download.disabled = help.hidden;
      feedback.replaceChildren();
      put("strong",feedback,help.hidden?"请选择要采集的执行任务。":
        requests.length+" 个任务 · "+ids.size+" 次场景加载 · 原轨迹共 "+fmt(times)+" 个七路时刻");
      if (help.hidden) return;
      buttons.forEach((b,i)=>press(b,i===activeMode));
      copy.textContent="复制命令";
      script.textContent=choices[activeMode][1];
      explanation.textContent=[
        "Isaac Sim 5.1 逐个加载场景。每个场景同时运行 6 个环境，轮流分配所选任务的第一个有效片段。施加关节扰动后，从入口推进 120 步，每个环境取 4 个七路时刻，合计 "+
          fmt(ids.size*6*4*7)+" 对原尺寸 RGB-D。第二条命令会重读观测并核对指令和相机位姿。这是 1 秒采集窗口，未判定任务终态。",
        "按存档姿态在 Isaac Sim 5.1 重渲染所有所选有效片段，共 "+fmt(times)+" 个七路时刻。可用来核对裁剪效果，不会产生新的动作成功率。",
        "直接下载已有子场景的原尺寸七路 RGB-D 和轨迹，按文件摘要去重。不需要启动仿真器。"
      ][activeMode];
      const freed=total-sum(inputs);
      put("p",feedback,"输入 "+inputs.size+" 个文件，共 "+bytes(sum(inputs))+
        (freed?"，合并后少下载 "+bytes(freed):"")+"。可直接取用的观测共 "+bytes(sum(files("replay")))+"。");
    }
    for (const [label,value] of [["全部选择",true],["清空",false]]) button(tools,label,()=>{
      for (const input of fields) input.checked=value;
      refresh();
    },undefined,"n-link");
    refresh();
  }
  function groupMatrix(plan) {
    const matrix = el("n-matrix");
    matrix.replaceChildren();
    if (profile.grouping32) {
      const choices=put("div",matrix,undefined,"n-actions n-rig-group");
      put("span",choices,"采集机位");
      for (const rig of ["3.2","3.1"]) {
        const tab=button(choices,"v"+rig,()=>{
          if (boardVersion===rig) return;
          board(rig);
          const where=el("n-grouping");
          where.open=true;
          markCell();
          where.querySelector(".n-rig-group [aria-pressed=true]")?.focus({preventScroll:true});
        },boardVersion===rig);
        tab.dataset.rig=rig;
      }
      put("span",choices,"分组、场景包和批量清单跟随机位切换。","n-muted");
    }
    cellSummary(matrix,plan);
    batchSelection(matrix,plan);
    const names = { navigation: "通道", manipulation: "操作", record: "读数与计算" };
    put("p", matrix, "每个编号对应编排中的一个执行任务。下表先按工位、执行器和操作范围归组，有录像的任务再按七机位可见面与接触范围确定实际共用的 USD。");
    for (const kind of Object.keys(names)) {
      const sections = profile.groups.filter(group => group.kind === kind);
      put("h3", matrix, names[kind] + " · " + sections.length + " 组");
      for (const group of sections) {
        const row = put("div", matrix, undefined, "n-map-row");
        put("span", row, group.title);
        const members = put("div", row, undefined, "n-members");
        for (const key of group.members) {
          if (!allowed.has(key)) continue;
          const detail = boardVersion==="3.2" ? groupEntry(key) : models[key];
          const label = detail?.physical?.length ? "物理实采" : detail ? "七路重渲染" : "候选范围";
          const b = button(members, compact(key), () => {
            pickGroup(key);
            el("executions").scrollIntoView({block: "start"});
          }, false);
          b.dataset.task = key;
          b.dataset.state = detail?.physical?.length ? "physical" : detail ? "replay" : "plan";
          b.title = label + " · " + plan.rows.find(r => r.id === key)?.title;
          b.setAttribute("aria-label", key + " · " + b.title);
        }
      }
    }
  }
  function pickButtons(parent, labels, value, choose) {
    parent.replaceChildren();
    for (const [key, title] of Object.entries(labels)) {
      const b = button(parent, title, () => { if (key !== value) choose(key); }, key === value);
      b.dataset.value = key;
    }
  }
  function render(row, binding, initial, switchTo) {
    if (!profile) return;
    releasePlayer();
    current = row;
    if (!pickedView) camera = recommendedCamera(row.id);
    const baseline = models[row.id];
    const alternate = baseline?.alternate && (initial ? requested.get("rig") === "3.2" :
      switchTo ? switchTo.rig==="3.2" : boardVersion==="3.2");
    const groupRequested=initial ? requested.get("variant")==="group" : switchTo?.group;
    execution = alternate ? (groupRequested && baseline.group32 ? baseline.group32 : baseline.alternate) : baseline;
    release = execution?.measuredGroup ? manifest.gridProof : alternate && manifest.proof32 ? manifest.proof32 : manifest.proof;
    if (execution) board(execution.camera_version);
    markCell();
    const group = allowed.has(row.id) && groups.get(row.id);
    selected = null;
    el("native-review").hidden = false;
    el("n-recording").hidden = !execution;
    el("n-title").hidden = !!execution;
    el("n-review-label").hidden = !!execution;
    el("n-title").textContent = row.title;
    el("n-kicker").textContent = [group?.title, execution?.physical?.length ? (row.id === "C28.1.J031" ? "历史动作实采" : "已完成实采") : execution ? "七机位重渲染" : group?.kind === "record" ? "复用记录" : "候选范围"].filter(Boolean).join("  /  ");
    const actions = el("n-actions");
    actions.replaceChildren();
    if (execution) {
      button(actions, "原生视频", () => changeMode("video"), view === "video").dataset.mode = "video";
      button(actions, "在线 3D 调试", () => changeMode("world"), view === "world").dataset.mode = "world";
    }
    const groupForFrames=execution?.camera_version==="3.2" ? groupEntry(row.id) : execution;
    const memoryProof=execution?.camera_version==="3.2" ? manifest.benchmark?.workcells32 : manifest.benchmark?.workcells;
    if (groupForFrames && memoryProof?.rows.some(x=>x.entrance && x.members.includes(row.id))) {
      const group=groupForFrames;
      const action=button(actions, group.model.usd_sha256===execution.model.usd_sha256 ?
          "六环境实采帧" : "共用工位实采帧",()=>{
        if (execution.model.usd_sha256!==group.model.usd_sha256) {
          const first=group.replay[0];
          ui.changeRig({rig:"3.2",group:true,source:"replay",take:first.key,tick:first.ticks[0]});
          save(true);
        }
        const panel=el("n-footprint").querySelector(".n-entry-frames");
        if (!panel) return;
        pausePlayer();
        panel.open=true;
        panel.scrollIntoView({block:"start"});
      });
      action.dataset.mode="entry";
    }
    const routes = el("n-routes");
    routes.replaceChildren();
    if (group) {
      if (execution) put("span",routes, group.title, "n-section-title");
      const r = put("div", routes, undefined, "n-route");
      const actual = execution?.members;
      put("span", r, actual ? (actual.length > 1 ? "共用此场景" : "独立范围") : "同组候选");
      const display = actual || group.members;
      for (const id of display.filter(id => allowed.has(id))) {
        const b = button(r, compact(id), () => execution?.measuredGroup ? pickGroup(id) : ui.pick(id), row.id === id);
        b.title = id;
        b.dataset.peer = id;
      }
      if (execution) {
        const stage = item.scenes.find(s => s.tasks.some(t => execution.model.tasks.includes(t.id)));
        if (stage) button(r, stage.title + " ↗", () => ui.parent(execution, selected, frame, false), undefined, "n-link n-jump");
      }
    }
    for (const b of el("n-matrix").querySelectorAll("[data-task],[data-go]"))
      press(b, (b.dataset.task || b.dataset.go) === row.id);
    if (!execution) {
      sequence = null;
      for (const k of ["n-motion","n-files","n-snapshot","n-evidence","n-source-note"]) el(k).replaceChildren();
      const box = el("n-footprint");
      box.replaceChildren();
      put("h3", box, group?.kind === "record" ? "复用已有观测" : "待核验的场景范围");
      put("p", box, group ? group.load : "编排定义已更新，需重新核对采集范围。");
      if (!binding && group?.kind !== "record")
        put("p", box, "尚无与这项定义匹配的轨迹与独立采集包。");
      const b = button(box, "查看有实测数据的任务", () => ui.pick(profile.featured), undefined, "n-link");
      b.hidden = !models[profile.featured];
      return;
    }
    if (!initial) {
      frame = 0;
      source = execution.physical?.length ? "physical" : "replay";
    }
    let targetKey=initial ? requested.get("take") : null;
    if (switchTo) {
      source = switchTo.source;
      const items=execution[source];
      const target = items.find(x=>x.key===switchTo.take) ||
        (switchTo.seed && items.find(x=>x.seed===switchTo.seed)) ||
        items.find(x=>x.ticks[0]<=switchTo.tick && switchTo.tick<=x.ticks.at(-1)) || items[0];
      targetKey=target.key;
      frame = target.ticks.reduce((best,tick,j) =>
        Math.abs(tick-switchTo.tick) < Math.abs(target.ticks[best]-switchTo.tick) ? j : best,0);
    }
    if (source === "physical" && !execution.physical?.length) source = "replay";
    if (source === "replay" && !execution.replay?.length) source = "physical";
    if (initial) frame = Math.max(0, Math.floor(Number(requested.get("at"))) || 0);
    records(targetKey);
    footprint(group);
    save();
  }
  function changeMode(next) {
    if (next === view) return;
    if (next === "world") {
      previousSide = selectSide;
      if (selectSide === "pair") selectSide = "subscene";
    } else if (previousSide === "pair") selectSide = previousSide;
    view = next;
    selectUI();
    loadPlayer(false);
    save(true);
  }
  function records(prefer) {
    const options = { ...kinds };
    const physicalLabel = current.id === "C28.1.J031" ? "历史动作实采" : "物理实采";
    options.physical = physicalLabel;
    const baseline = models[current.id];
    if (!baseline.physical?.length) delete options.physical;
    if (!baseline.replay?.length) delete options.replay;
    if (baseline.alternate) {
      if (options.replay) options.replay = "原轨迹 v3.1";
      if (baseline.alternate.physical?.length) {
        options.physical = physicalLabel + " v3.1";
        options.modern = physicalLabel + " v3.2";
      }
      options.upgraded = "原轨迹 v3.2";
      if (baseline.group32 && baseline.group32.members.length>1) options.shared="共用工位 v3.2";
      if (baseline.group32 && !options.shared) options.shared="工位复测 v3.2";
    }
    const kind = el("n-kind");
    const upgraded = execution.camera_version === "3.2";
    const currentKind = execution===baseline.group32 && options.shared ? "shared" :
      upgraded ? (source === "physical" ? "modern" : "upgraded") : source;
    pickButtons(kind, options, currentKind, key => {
      const newer = key === "upgraded" || key === "modern" || key === "shared";
      if (upgraded || newer) {
        const next = {rig:newer ? "3.2" : "3.1", source:newer ? (key === "modern" ? "physical" : "replay") : key,
          tick:selected.ticks[frame],group:key==="shared",take:takeKey,seed:selected.seed};
        ui.changeRig(next);
        save(true);
        return;
      }
      source = key;
      frame = 0;
      records();
      save(true);
    });
    recordings = execution[source];
    sequence = null;
    if (source === "replay" && recordings.length>1 && recordings.every((r,j) =>
      r.sourceArchive && r.sourceArchive===recordings[0].sourceArchive &&
      r.sourceMember===recordings[0].sourceMember && r.ticks.length>1 &&
      (!j || r.ticks[0]===recordings[j-1].ticks.at(-1)))) {
      let last=0;
      const start=new Map();
      for (const take of recordings) {
        start.set(take,last);
        last+=take.ticks.length-1;
      }
      sequence={start,last,firstTick:recordings[0].ticks[0],lastTick:recordings.at(-1).ticks.at(-1)};
    }
    const t = el("n-take");
    t.replaceChildren();
    for (const choice of recordings) put("option", t, choice.title).value = choice.key;
    t.value = recordings.some(choice => choice.key === prefer) ? prefer : recordings[0].key;
    el("n-take-label").hidden = recordings.length < 2;
    el("n-take-name").textContent = source === "physical" ? "实采样本" : sequence ? "任务连播" : "历史片段";
    t.onchange = () => { frame = 0; selectRecording(t.value); save(true); };
    selectRecording(t.value);
  }
  function selectRecording(key, resume = false) {
    takeKey = key;
    selected = recordings.find(row => row.key === key);
    frame = Math.min(selected.ticks.length - 1, frame);
    if (view === "world" && selectSide === "pair") selectSide = "subscene";
    el("n-take").value=takeKey;
    selectUI();
    loadPlayer(resume);
  }
  function seekInTask(value, resume = false) {
    const pos=Math.min(lastInTask(),Math.max(0,Math.round(value)));
    if (!sequence) { jump(pos); return; }
    const target=recordings.slice().reverse().find(r=>sequence.start.get(r)<=pos);
    const local=pos-sequence.start.get(target);
    if (target===selected) jump(local);
    else {
      frame=local;
      selectRecording(target.key,resume);
      save();
    }
  }
  function nextSegment() {
    if (!sequence) return false;
    const next=recordings[recordings.indexOf(selected)+1];
    if (!next) return false;
    frame=0;
    selectRecording(next.key,true);
    save();
    return true;
  }
  const divider = put("span", el("n-screen"), "↔", "n-divider");
  divider.setAttribute("role","slider");
  divider.setAttribute("aria-label","左侧完整场景，右侧子场景。拖动分界线比较画面");
  divider.setAttribute("aria-valuemin","0");
  divider.setAttribute("aria-valuemax","100");
  divider.tabIndex = 0;
  divider.title = "左右拖动或使用方向键比较原生画面，双击居中";
  divider.hidden = true;
  let wipe = false, split = 50;
  function positionDivider(value) {
    split = Math.min(100,Math.max(0, Math.round(Number.isFinite(value) ? value : 50)));
    el("n-screen").style.setProperty("--split",split + "%");
    divider.setAttribute("aria-valuenow",split);
    divider.setAttribute("aria-valuetext","完整场景 " + split + "%，子场景 " + (100-split) + "%");
  }
  function videoLayout() {
    divider.hidden = view !== "video" || selectSide !== "pair" || !wipe;
    el("n-screen").dataset.view = divider.hidden ? selectSide : "wipe";
  }
  divider.onclick = e => e.stopPropagation();
  divider.ondblclick = e => { e.stopPropagation(); positionDivider(50); save(false); };
  divider.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    divider.setPointerCapture(e.pointerId);
  };
  divider.onpointermove = e => {
    if (!divider.hasPointerCapture(e.pointerId)) return;
    const rect = el("n-screen").getBoundingClientRect();
    positionDivider((e.clientX-rect.left) / rect.width * 100);
  };
  divider.onlostpointercapture = () => save(false);
  divider.onkeydown = e => {
    const move = e.shiftKey ? 10 : 1;
    const values = {ArrowLeft:split-move, ArrowRight:split+move, ArrowUp:split+move, ArrowDown:split-move,
      Home:0, End:100, PageUp:split+10, PageDown:split-10, Enter:50};
    if (!Object.hasOwn(values,e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    positionDivider(values[e.key]);
    save(false);
  };

  function selectUI() {
    for (const b of el("n-actions").querySelectorAll("[data-mode]")) press(b, b.dataset.mode === view);
    const sidesHere = { ...sides };
    if (view === "world") delete sidesHere.pair;
    else sidesHere.wipe = "滑动对比";
    const active = view === "video" && selectSide === "pair" && wipe ? "wipe" : selectSide;
    pickButtons(el("n-side"), sidesHere, active, key => {
      const play = wantsPlay;
      const side = key === "wipe" ? "pair" : key;
      const sameStreams = selectSide === side && view === "video";
      wipe = key === "wipe";
      selectSide = side;
      if (view === "world") previousSide = key;
      selectUI();
      if (!sameStreams) loadPlayer(play);
      save(true);
    });
    videoLayout();
    el("n-screen").hidden = el("n-views").hidden = view === "world";
    el("n-three").hidden = el("n-layers").hidden = view !== "world";
    el("n-scrub").max = lastInTask();
    el("n-scrub").value = indexInTask();
    pickButtons(el("n-views"), cameras, camera, name => {
      const play = wantsPlay;
      pickedView = true;
      camera = name;
      selectUI();
      loadPlayer(play);
      save(true);
    });
    receipts();
    plotMotion();
    nativeFrames();
    files();
    updateReadings();
  }

  function playState() {
    const text = wantsPlay ? "暂停" : "播放";
    el("n-screen").classList.toggle("start-video", ready && !wantsPlay && frame === 0);
    el("n-toggle").textContent = text;
    el("n-toggle").setAttribute("aria-label", text + (view === "video" ? "视频" : "记录姿态"));
    el("n-toggle").disabled = !ready;
    el("n-minus").disabled = !ready || indexInTask() <= 0;
    el("n-plus").disabled = !ready || indexInTask() >= lastInTask();
    el("n-scrub").disabled = !ready && !sequence;
    const seek = el("n-motion-seek");
    if (seek && seek.disabled === ready) {
      seek.disabled = !ready;
      for (const b of el("n-motion").querySelectorAll("button")) b.disabled = !ready;
    }
  }
  function pausePlayer(persist = true) {
    wantsPlay = false;
    cancelAnimationFrame(loopId);
    live.forEach(v => v.pause());
    playState();
    if (persist && selected) save();
  }
  function fail(message, retry) {
    pausePlayer(false);
    ready = false;
    playState();
    tip(message);
    if (retry) button(el("n-buffer"), "重新加载", () => loadPlayer(false));
  }
  function speed() { return Number(el("n-rate").value); }
  async function playPlayer() {
    el("n-optical")?.querySelector("video")?.pause();
    if (!ready || !playerOpen()) return;
    if (frame === selected.ticks.length - 1) {
      if (nextSegment()) return;
      if (sequence) {seekInTask(0,true);return;}
      jump(0);
    }
    const token = loading;
    wantsPlay = true;
    playState();
    if (view === "world") {
      const start = performance.now();
      const initial = frame;
      const rate = speed();
      const loop = now => {
        if (token !== loading || !wantsPlay) return;
        const next = Math.min(selected.ticks.length - 1, initial + Math.floor((now - start) * selected.fps * rate / 1000));
        if (next !== frame) jump(next);
        if (next >= selected.ticks.length - 1) {
          if (!nextSegment()) pausePlayer();
        }
        else loopId = requestAnimationFrame(loop);
      };
      loopId = requestAnimationFrame(loop);
      return;
    }
    try {
      await Promise.all(live.map(v => v.play()));
      if (token !== loading || !wantsPlay) return;
      const loop = () => {
        if (token !== loading || !wantsPlay) return;
        const master = currentMaster;
        const next = Math.min(selected.ticks.length - 1, Math.max(0, Math.floor(master.currentTime * selected.fps + 1e-5)));
        for (const v of live) {
          if (v === master || v.seeking || v.ended) continue;
          const drift = master.currentTime - v.currentTime;
          if (Math.abs(drift) > 0.75 / selected.fps) v.currentTime = master.currentTime;
          v.playbackRate = speed();
        }
        if (next !== frame) { frame = next; updateReadings(); }
        loopId = requestAnimationFrame(loop);
      };
      loopId = requestAnimationFrame(loop);
    } catch (error) {
      if (token !== loading || !wantsPlay) return;
      pausePlayer(false);
      tip("请点击播放以开始。");
    }
  }
  function jump(i) {
    if (!selected) return;
    frame = Math.min(selected.ticks.length - 1, Math.max(0, Math.round(i)));
    if (view === "world" && gl && poses) {
      edits = {};
      gl.update(poses[frame], edits);
      displaySamples();
      jointAngle();
    } else {
      const time = (frame + .2) / selected.fps;
      live.forEach(v => {
        if (v.readyState >= 1) v.currentTime = Math.min(time, Math.max(0, v.duration - .002));
      });
    }
    updateReadings();
  }
  el("n-toggle").onclick = () => {
    tip("");
    if (wantsPlay) pausePlayer(); else playPlayer();
  };
  for (const id of ["n-screen", "n-three"]) el(id).onkeydown = e => {
    if (e.code === "Space") { e.preventDefault(); el("n-toggle").click(); }
  };
  el("n-screen").onclick = () => el("n-toggle").click();
  el("n-screen").tabIndex = 0;
  el("n-screen").setAttribute("role", "group");
  el("n-screen").setAttribute("aria-label", "点击或按空格播放与暂停");
  el("n-scrub").oninput = e => { pausePlayer(false); seekInTask(Number(e.target.value)); };
  el("n-scrub").onchange = () => save();
  el("n-minus").onclick = () => { pausePlayer(false); seekInTask(indexInTask() - 1); save(); };
  el("n-plus").onclick = () => { pausePlayer(false); seekInTask(indexInTask() + 1); save(); };
  el("n-rate").onchange = () => {
    if (view === "world" && wantsPlay) { pausePlayer(false); playPlayer(); }
    else for (const v of live) v.playbackRate = speed();
  };
  el("n-fs").onclick = async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    try { await el("n-deck").requestFullscreen(); }
    catch (_) {
      if (currentMaster?.webkitEnterFullscreen) currentMaster.webkitEnterFullscreen();
      else tip("当前浏览器不支持此视图全屏。");
    }
  };
  document.addEventListener("fullscreenchange", () => {
    el("n-fs").textContent = document.fullscreenElement === el("n-deck") ? "退出" : "全屏";
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && wantsPlay) pausePlayer(); });
  function loadPlayer(play) {
    releasePlayer();
    if (!playerOpen()) return;
    playState();
    if (view === "world") { loadWorld(play); return; }
    const token = loading;
    const names = selectSide === "pair" ? ["full", "subscene"] : [selectSide];
    videoLayout();
    const ratio = selected.full.views[camera];
    el("n-screen").classList.toggle("is-square", ratio.width === ratio.height);
    el("n-screen").classList.toggle("is-wrist", ratio.width * 3 === ratio.height * 4);
    live = names.map(key => videos[key]);
    currentMaster = live[0];
    for (const v of onScreen) v.closest("figure").hidden = !live.includes(v);
    const pending = new Set(names);
    tip("正在读取原生录像…");
    let failed = false;
    for (const key of names) {
      const v = videos[key], clip = selected[key].views[camera];
      v.muted = true;
      v.preload = "auto";
      if (clip.poster) v.poster = clip.poster;
      v.onloadeddata = () => {
        if (failed || token !== loading) return;
        if (!Number.isFinite(v.duration) || v.videoWidth !== clip.width || v.videoHeight !== clip.height ||
            Math.abs(v.duration - selected.ticks.length / selected.fps) > .08) {
          failed = true;
          fail("录像与采集索引不一致，已停止播放。", true);
          return;
        }
        pending.delete(key);
        if (pending.size) return;
        tip("");
        ready = true;
        for (const current of live) current.playbackRate = speed();
        jump(frame);
        if (play) playPlayer();
      };
      v.onerror = () => {
        if (token !== loading || failed || !v.hasAttribute("src")) return;
        failed = true;
        fail("原生录像未能加载，请检查成员登录状态和网络。", true);
      };
      v.onended = () => {
        if (token === loading && currentMaster === v) {
          if (wantsPlay && nextSegment()) return;
          pausePlayer(false);
          jump(selected.ticks.length - 1);
          save();
        }
      };
      v.onpause = () => {
        if (token === loading && v === currentMaster && wantsPlay && v.paused && !v.ended && !v.seeking) pausePlayer();
      };
      v.src = mediaUrl(clip);
      v.load();
    }
  }

  function jointAngle() {
    if (!gl || !poses) return;
    const index = Number(el("n-joint").value);
    const [lo, hi] = gl.limits(index);
    const value = edits[index] ?? poses[frame].q[index];
    el("n-value").min = lo;
    el("n-value").max = hi;
    el("n-value").value = value;
    el("n-angle").value = value.toFixed(3) + " rad";
  }
  async function applyLayer() {
    if (!gl) return;
    const w = gl, epoch = ++layerRevision;
    const layer = el("n-layer").value;
    el("n-colors").disabled = !["both", "col"].includes(layer);
    try {
      await w.display(layer, el("n-colors").value);
      if (gl !== w || epoch !== layerRevision) return;
      gl.update(poses[frame], edits);
      save();
    } catch (e) {
      if (gl === w && epoch === layerRevision) fail("碰撞图层未能加载 · " + e.message, true);
    }
  }
  function displaySamples() {
    if (!depthLayer) return;
    const id = depthPicker.value;
    const edited = Object.keys(edits).length > 0;
    const n = depthLayer.update(frame,edited ? "off" : id);
    el("n-three").dataset.sampleCount = String(n);
    const note = el("n-sample-note");
    note.hidden = id === "off";
    if (note.hidden) return;
    note.textContent = edited ? "试调关节后已隐藏记录视野。回到记录姿态可继续核对。"
      : (cameras[id] || "七路合计") + " · 当前帧 " + fmt(n) +
        " 个有效深度采样点。短线框表示镜头范围，彩色点来自标定外参和径向深度。鱼眼点云已补偿从近裁剪面到光心的 20 mm。完整数据见下载。";
  }
  async function applySamples() {
    if (!gl || !poses) return;
    const w = gl;
    const record = selected[selectSide].depth;
    el("n-sample-label").hidden = !record;
    if (!record) return;
    const note = el("n-sample-note");
    if (depthPicker.value === "off") {
      note.hidden = true;
      displaySamples();
      return;
    }
    note.hidden = false;
    note.textContent = "正在核对相机姿态与深度…";
    try {
      if (!depthRequest) {
        const count = poses.length;
        const layout = execution.sample_layout || manifest.sample_layout;
        depthRequest = import("./f3-depth.js").then(module =>
          module.measurements(record, layout, count, w, () => gl === w));
      }
      const layer = await depthRequest;
      if (gl !== w || !layer) return;
      depthLayer = layer;
      displaySamples();
    } catch (e) {
      if (gl !== w) return;
      depthRequest = null;
      note.textContent = "深度视野不可用 · " + e.message;
    }
  }
  depthPicker.onchange = () => { applySamples(); save(); };
  function scopeReason(path) {
    const record = execution.stats.objects?.[path];
    if (!record) return "excluded";
    if (record[1]) return "contact";
    if (!record[0]) return "shared";
    if (!record[3]) return "visual";
    return "extra";
  }

  function listObjects() {
    if (!gl) return;
    const picker = el("n-object");
    const category = el("n-class");
    const order = ["all", "contact", "visual", "shared", "extra", "excluded"];
    const types = ["全部对象", "本任务有碰撞", "仅保留视觉", "仅同组需要", "同组增加碰撞", "未进入子场景"];
    const groups = new Map(order.map(key => [key,[]]));
    for (const path of gl.paths) {
      groups.get("all").push(path);
      groups.get(scopeReason(path)).push(path);
    }
    const target = groups.get(category.value)?.length ? category.value : "all";
    category.replaceChildren();
    order.forEach((key,i) => {
      const count = groups.get(key).length;
      if (count) put("option",category,types[i] + " · " + count).value = key;
    });
    category.value = target;
    picker.replaceChildren();
    put("option",picker,"定位场景对象…").value = "";
    for (const path of groups.get(target)) put("option",picker,path.replace("/World/","")).value = path;
    el("n-policy").hidden = true;
  }

  function inspectObject(name) {
    const path = name.split(" · ")[0];
    const pick = el("n-object");
    if (![...pick.options].some(o => o.value === path)) {
      el("n-class").value = "all";
      listObjects();
    }
    el("n-picked").textContent = "已选中 " + name;
    pick.value = path;
    const box = el("n-policy");
    box.hidden = false;
    box.replaceChildren();
    const record = execution.stats.objects?.[path];
    if (!record) {
      put("strong",box,"未进入子场景");
      put("span",box,"此路径下没有进入共用范围的视觉几何或碰撞体。");
      return;
    }
    const [visual, contact, totalVis, totalContacts, seen, direct, guard, channels, supplemental=0] = record;
    const caption = { contact:"本任务保留碰撞", visual:"仅保留视觉", shared:"仅同组任务需要", extra:"同组任务增加碰撞" };
    put("strong",box,caption[scopeReason(path)]);
    put("span",box,"此路径及其下级 · 本任务需要 " + visual + " 件视觉几何、" + contact + " 个碰撞体。共用场景加载 " +
        totalVis + " 件视觉几何、" + totalContacts + " 个碰撞体。");
    if (contact) put("span",box,"其中机器人与操作机构 " + direct + " 个，扫掠区和支撑面 " + guard + " 个。");
    if (channels.length) {
      const links = put("div",box);
      put("span",links,"轨迹中命中 " + seen + " 件视觉几何" +
          (supplemental ? "，其中 " + supplemental + " 件通过静态三角面复查补回" : "") + "。点击机位查看深度点云。");
      for (const ch of channels) {
        const b = button(links,cameras[ch],()=>{
          depthPicker.value = ch;
          applySamples();
          save();
        });
        b.dataset.sensor = ch;
        b.title = "查看此机位在当前帧的深度采样";
        b.disabled = !selected[selectSide].depth;
      }
      put("small",box,"点击机位可检查当前帧的视野。物体在其他时刻可能被遮挡。");
    } else if (visual) {
      put("span",box,"本任务扫描时没有直接看到这些几何，因操作或机构关联保留。");
    }
  }

  async function loadWorld(play) {
    const token = ++disposeRevision;
    const host = el("n-three");
    const crop = selectSide === "subscene";
    const model = crop ? execution.model : item.studio;
    tip("正在载入场景和采集姿态…");
    try {
      const [module, motion] = await Promise.all([
        import("./f3-debug.js"),
        read(selected[selectSide].motion)
      ]);
      if (token !== disposeRevision) return;
      if (motion.frames.length !== selected.ticks.length || motion.frames.some((f, i) =>
          f.tick !== selected.ticks[i] || f.q.length !== pack.joints.length || f.base.length !== 7)) {
        throw Error("姿态与视频时间不一致");
      }
      if (motion.model !== (crop ? model.usd_sha256 : execution.full_sha256)) throw Error("模型与姿态不匹配");
      const w = await module.mount(host, inspectObject, model.room, () => token === disposeRevision, model.files || {});
      if (token !== disposeRevision || !w) { w?.dispose(); return; }
      gl = w;
      if (w.identity !== (crop ? model.geometry : pack.geometry)) throw Error("三维文件与采集几何不一致");
      poses = motion.frames;
      host.dataset.scope = crop ? model.id : item.id + "/all";
      w.trail(poses, 0, poses.length - 1);
      w.update(poses[frame], {});
      w.focus("work");
      el("n-class").value = "all";
      listObjects();
      const choice = el("n-joint");
      choice.replaceChildren();
      for (const j of pack.tunable_joints) put("option", choice, j.label).value = j.dof;
      press(el("n-robot"), true);
      press(el("n-shell"), false);
      press(el("n-trail"), true);
      el("n-picked").textContent = fmt(w.paths.length) + " 个对象 · 拖拽旋转，滚轮缩放，双击定位。关节试调只改变当前显示。";
      await applyLayer();
      if (token !== disposeRevision || !gl) return;
      tip("");
      ready = true;
      jump(frame);
      applySamples();
      if (play) playPlayer();
    } catch (e) {
      if (token === disposeRevision) fail("三维调试未能载入 · " + e.message, true);
    }
  }
  for (const name of ["n-layer", "n-colors"]) el(name).onchange = applyLayer;
  el("n-class").onchange = () => {
    listObjects();
    el("n-picked").textContent = "已按当前子场景的保留原因筛选。选择对象定位。";
  };
  el("n-object").onchange = () => {
    if (el("n-object").value) gl?.locate(el("n-object").value);
    else el("n-policy").hidden = true;
  };
  el("n-focus").onclick = () => gl?.focus("work");
  el("n-room").onclick = () => gl?.focus("room");
  for (const [name, method] of [["n-robot","toggleRobot"],["n-shell","toggleShell"],["n-trail","togglePath"]])
    el(name).onclick = () => { if (gl) press(el(name), gl[method]()); };
  el("n-joint").onchange = jointAngle;
  el("n-value").oninput = e => {
    if (!gl || !poses) return;
    pausePlayer(false);
    edits[el("n-joint").value] = Number(e.target.value);
    gl.update(poses[frame], edits);
    displaySamples();
    jointAngle();
  };
  el("n-reset").onclick = () => { if (gl && poses) jump(frame); };

  function stat(parent, label, value, id) {
    const line = put("div", parent, undefined, "n-stat");
    put("span", line, label);
    const number = put("strong", line, value);
    if (id) number.id = id;
    return number;
  }
  function plotMotion() {
    const chart = el("n-motion");
    chart.replaceChildren();
    chart.hidden = source !== "physical" || !selected?.subscene?.motionChart;
    if (chart.hidden) return;
    const key = selectSide === "full" ? "full" : "subscene";
    const data = selected[key].motionChart;
    const ticks = selected.ticks;
    const duration = ticks.at(-1) - ticks[0];
    const title = selected.task === "A7.3" ? "B 杯倾角" : "箱门角度";
    const header = put("div", chart, undefined, "n-motion-title");
    put("strong", header, title + " · 120 Hz");
    const legend = put("span", header);
    const which = selectSide === "pair" ? ["subscene", "full"] : [selectSide];
    for (const side of which)
      put("span", legend, side === "full" ? "完整场景" : "子场景", "n-mark-" + side);
    const go = i => {
      if (!ready) return;
      pausePlayer(false);
      jump(i);
      save(true);
    };
    const area = put("div", chart, undefined, "n-motion-plot");
    const lines = [];
    let limit = 90000;
    for (const side of which) {
      const degrees = selected[side].motionChart.angle_mdeg;
      if (degrees.length !== duration + 1) throw new Error("物理记录与相机时钟不一致");
      limit = Math.max(limit, Math.ceil(Math.max(...degrees) / 15000) * 15000);
      lines.push([side, degrees]);
    }
    const axis = put("div", area, undefined, "n-motion-axis");
    put("span", axis, (limit / 1000) + "°");
    put("span", axis, "0°");
    const lane = put("div", area, undefined, "n-motion-lane");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 1000 50");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    lane.append(svg);
    for (const [side, values] of lines) {
      const path = document.createElementNS(svg.namespaceURI, "polyline");
      path.setAttribute("class", "n-mark-" + side);
      const points = values.map((d, k) => (k * 1000 / duration).toFixed(2) + "," + (49 - d * 48 / limit).toFixed(2));
      path.setAttribute("points", points.join(" "));
      path.setAttribute("vector-effect", "non-scaling-stroke");
      svg.append(path);
    }
    put("i", lane).id = "n-motion-cursor";
    const range = put("input", lane);
    range.type = "range";
    range.id = "n-motion-seek";
    range.setAttribute("aria-label", title + "曲线，跳至最近采集帧");
    range.min = 0;
    range.max = duration;
    range.step = 1;
    range.oninput = () => {
      const pos = Number(range.value) + ticks[0];
      const at = ticks.reduce((best, tick, i) => Math.abs(tick - pos) < Math.abs(ticks[best] - pos) ? i : best, 0);
      if (ready) { pausePlayer(false); jump(at); }
    };
    range.onchange = () => save(true);
    range.onkeydown = e => {
      const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (direction) { e.preventDefault(); go(frame + direction); }
    };
    const markers = put("div", chart, undefined, "n-motion-events");
    for (const mark of data.marks) {
      const b = button(markers, mark.label, () => go(mark.index));
      b.dataset.index = mark.index;
      b.title = "第 " + mark.step + " 步 · " + mark.degrees.toFixed(2) + "° · 录像相差 " + Math.abs(mark.delta) + " 步";
      put("span", b, (mark.step / 120).toFixed(2) + " s");
    }
    put("small", markers, (selectSide === "pair" ? "按子场景时刻同步定位" : "按实测时刻定位") + "至最近采集帧");
  }

  // For physical samples, inspect one pair directly from the two episode ZIPs.
  // Views use the archived JPEGs. The probe reads integer millimetres without
  // interpolating pixels or estimating depth from the displayed image.
  async function unpackSensor(raw) {
    const fetchBytes = async (url, unpack) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("读取观测失败");
      if (!unpack) return response.arrayBuffer();
      return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    };
    const check = async (buffer, expected) => {
      const hash = await crypto.subtle.digest("SHA-256",buffer);
      const actual = Array.from(new Uint8Array(hash),v => v.toString(16).padStart(2,"0")).join("");
      if (expected !== actual) throw new Error("原始帧校验失败");
    };
    const [jpeg,delta] = await Promise.all([fetchBytes(raw.url,false),fetchBytes(raw.depth,true)]);
    const {width:w,height:h} = raw;
    if (delta.byteLength !== 2*w*h) throw new Error("深度尺寸异常");
    const mm = new Uint16Array(delta);
    for (let row=0;row<mm.length;row+=w)
      for (let i=row+1;i<row+w;i++) mm[i]+=mm[i-1];
    await Promise.all([check(jpeg,raw.sha256),check(delta,raw.radialSha256)]);
    const frame = await createImageBitmap(new Blob([jpeg],{type:"image/jpeg"}));
    if (frame.width !== w || frame.height !== h) {
      frame.close();
      throw new Error("原图尺寸异常");
    }
    return {frame,mm,w,h};
  }
  function nativeFrames() {
    const area = el("n-snapshot");
    const keep = area.querySelector("details")?.open;
    area.replaceChildren();
    const still = selected?.still;
    area.hidden = !still || source !== "physical" || view !== "video";
    if (area.hidden) return;
    const key = camera, label = cameras[key];
    const detail = put("details",area);
    put("summary",detail,"七机位同帧 · 检查数据包原图和逐像素深度 · " + still.label + "附近 · " + label);
    detail.ontoggle = async () => {
      if (!detail.open || detail.dataset.state) return;
      detail.dataset.state = "loading";
      const spot = put("div",detail,undefined,"n-raw-info");
      put("strong",spot,"第 "+still.step+" 步 · "+(still.step/120).toFixed(3)+" s");
      const seek = button(spot,"在视频中定位",()=>{
        if (!ready) return;
        pausePlayer(false);
        jump(still.index);
        save(true);
        el("n-screen").scrollIntoView({block:"center"});
      },undefined,"n-link");
      seek.dataset.index = still.index;
      if(still.download)file(spot,"下载两侧七路单帧 RGB-D ↓ · "+(still.download.bytes/1048576).toFixed(1)+" MiB",still.download);
      const strip=put("div",detail,undefined,"n-contact-sheet");
      strip.setAttribute("role","group");
      strip.setAttribute("aria-label","实采包的七路同步图像，选择机位并核对原尺寸深度");
      for (const [cam,title] of Object.entries(cameras)) {
        const item=button(strip,"",()=>{
          pausePlayer(false);
          pickedView=true;
          camera=cam;
          frame=still.index;
          selectUI();
          loadPlayer(false);
          save(true);
          const group=el("n-snapshot").querySelector("details");
          const focus=()=>group.querySelector('[data-sensor="'+cam+'"]')?.focus({preventScroll:true});
          if (group.querySelector(".n-contact-sheet")) focus();
          else group.addEventListener("toggle",focus,{once:true});
        },cam===key);
        item.dataset.sensor=cam;
        item.setAttribute("aria-label",title+" · 同步定位到第 "+still.step+" 步");
        put("strong",item,title);
        for(const side of ["full","subscene"]){
          const raw=still.sides[side][cam];
          const thumbnail=put("img",item);
          thumbnail.alt=sideLabel(side)+" · "+title;
          thumbnail.width=raw.width;
          thumbnail.height=raw.height;
          thumbnail.src=raw.url;
        }
      }
      put("p",detail,"每列同一个机位，上图为完整场景，下图为子场景。选择机位，视频和下方原图会同时定位到该物理步。","n-hint");
      const status = put("p",detail,"正在核对原始图像和深度的 SHA-256…","n-hint");
      status.role = "status";
      const grid = put("div",detail,undefined,"n-raw-grid");
      const items = [];
      try {
        for (const side of ["full","subscene"]) {
          const raw = still.sides[side][key];
          const {frame,mm,w,h} = await unpackSensor(raw);
          if (!detail.isConnected) {frame.close();return;}
          if (items.length && (items[0].w !== w || items[0].h !== h)) {
            frame.close();
            throw new Error("两侧观测尺寸不同");
          }
          const block = put("div",grid);
          const head = put("div",block,undefined,"n-raw-info");
          put("strong",head,sideLabel(side));
          const output = put("output",head);
          const pane = put("div",block,undefined,"n-raw-pane");
          const canvas = put("canvas",pane);
          canvas.width=w;
          canvas.height=h;
          canvas.tabIndex=0;
          canvas.setAttribute("aria-label",sideLabel(side)+" · "+label+"原图，移动指针或用方向键读取两侧深度");
          canvas.getContext("2d",{alpha:false}).drawImage(frame,0,0);
          frame.close();
          const target = put("i",pane);
          target.setAttribute("aria-hidden","true");
          const foot = put("div",block,undefined,"n-raw-info");
          file(foot,w+" × "+h+" 原始 JPEG ↓",raw,
            [current.id,selected.seed,side,still.step,key].join("-")+".jpg");
          put("code",foot,raw.sha256.slice(0,16)+"…").title="SHA-256 "+raw.sha256;
          items.push({canvas,mm,w,h,output,target});
        }
        const {w,h} = items[0];
        let x,y;
        const locate = (u,v) => {
          x=Math.min(w-1,Math.max(0,Math.floor(u)));
          y=Math.min(h-1,Math.max(0,Math.floor(v)));
          const readings=items.map(r=>{
            const value=r.mm[y*w+x];
            r.output.textContent=value ? value+" mm" : "深度无效";
            if (value && key.includes("fisheye")) r.output.textContent+=" · 光心 "+(value+20)+" mm";
            r.target.style.left=((x+.5)/w*100)+"%";
            r.target.style.top=((y+.5)/h*100)+"%";
            return value;
          });
          const difference = readings.every(d=>d>0) ?
            "径向深度相差 "+Math.abs(readings[0]-readings[1])+" mm" : "缺少可比较的深度";
          status.textContent="像素 ("+x+", "+y+") · "+difference+" · 移动指针、轻触或使用方向键";
        };
        for (const r of items) {
          const point = e => {
            const box=r.canvas.getBoundingClientRect();
            locate((e.clientX-box.left)*w/box.width,(e.clientY-box.top)*h/box.height);
          };
          r.canvas.onpointerdown=point;
          r.canvas.onpointermove=e=>{if(e.pointerType!=="touch") point(e);};
          r.canvas.onkeydown=e=>{
            const delta=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]})[e.key];
            if (!delta) return;
            e.preventDefault();
            locate(x+delta[0],y+delta[1]);
          };
        }
        locate(w/2,h/2);
        detail.dataset.state="ready";
        put("p",detail,"两侧均直接读取实采包的 "+still.sides.full[key].member+
          "，已核对 JPEG 和逐像素毫米深度。比较同一时刻的同一像素坐标，独立运行时相机位置可能略有不同。0 值按无效深度处理。"+
          (key.includes("fisheye")?" 鱼眼先显示原始读数，再显示到光心的距离。两侧都补偿同样的 20 mm，差值保持不变。":""),"n-hint");
      } catch(error) {
        if (!detail.isConnected) return;
        detail.dataset.state="error";
        grid.replaceChildren();
        status.textContent="无法核对这一帧。可下载七路 ZIP 检查原始文件。";
        button(detail,"重新读取",nativeFrames,undefined,"n-link");
      }
    };
    if (keep) detail.open=true;
  }

  function receipts() {
    const panel = el("n-evidence");
    panel.replaceChildren();
    const physical = source === "physical";
    const names = selectSide === "pair" ? ["full", "subscene"] : [selectSide];
    put("div", panel, view === "world" ? "3D · 记录姿态" : "ISAAC SIM 5.1  /  RTX", "n-kicker");
    if (physical && selected.task === "A7.3") {
      const outcome = names.map(key => selected[key].outcome);
      const ok = outcome.every(r => r.motion_verified);
      put("h3", panel, ok ? "B 杯倾斜并扶正" : "倾倒动作未通过", ok ? "n-pass" : "n-attention");
      put("p", panel, "历史动作 A7.3 · 120 Hz 物理步进。仅核对杯体运动。现编排的执行器、剂量及放回条件另行验收。");
      put("small", panel, undefined, "n-hint").id = "n-phase";
      if (selectSide === "pair") put("small", panel, "读数顺序　完整场景 / 子场景", "n-hint");
      stat(panel, "B 杯倾角", "", "n-tilt-b");
      stat(panel, "A 杯倾角", "", "n-tilt-a");
      stat(panel, "杯心水平距离", "", "n-spacing");
      stat(panel, "B 杯高度变化", "", "n-height");
      stat(panel, "B 杯最大倾角", outcome.map(r => r.peak_deg.toFixed(2)).join(" / ") + "°");
      stat(panel, "B 杯结束倾角", outcome.map(r => r.final_deg.toFixed(2)).join(" / ") + "°");
      const details = put("details", panel);
      put("summary", details, "查看动作检查范围");
      put("p", details, "以世界竖直方向为零度。B 杯起止倾角不超过 5°，中途达到 70°，离开入口位置至少 100 mm。A 杯倾角全程不超过 5°。该片段不提供液体计量和配方验收。");
      if (selected.agreement) {
        const motion = selected.agreement;
        const other = put("details", panel);
        put("summary", other, "两侧物理实采的差异");
        const b = motion.effects.beaker_B;
        stat(other, "物理时刻", fmt(b.samples));
        stat(other, "B 杯平均角差", b.tilt_mean_deg.toFixed(3) + "°");
        stat(other, "B 杯最大角差", b.tilt_max_deg.toFixed(3) + "°");
        stat(other, "B 杯中心平均偏差", b.pos_mean_mm.toFixed(2) + " mm");
        stat(other, "对照的原始图像", fmt(motion.overall.n) + " 对");
        stat(other, "七路深度平均差", motion.overall.depth_mae_mm.mean.toFixed(2) + " mm");
        stat(other, "七路 RGB 平均差", motion.overall.rgb_mae.mean.toFixed(2) + " / 255");
        put("p", other, "同一组关节目标在两个场景中独立执行。比较全部物理步的杯体运动，并在压缩前按机位和时刻逐像素复核。深度差仅统计双方均有效的区域。");
      }
    } else if (physical) {
      const ok = names.every(key => selected[key].outcome.success);
      put("h3", panel, ok ? "开门验收通过" : "未通过全部判据", ok ? "n-pass" : "n-attention");
      put("p", panel, "种子 " + selected.seed + " · 120 Hz 物理步进 · " +
        (selected.timed ? "来自 200 条计时批次" : "单独录制，未计入计时批次"));
      put("small", panel, undefined, "n-hint").id = "n-phase";
      if (selectSide === "pair") put("small", panel, "读数顺序　完整场景 / 子场景", "n-hint");
      stat(panel, "箱门角度", "", "n-angle-read");
      stat(panel, "左指接触力", "", "n-left");
      stat(panel, "右指接触力", "", "n-right");
      const outcome = names.map(key => selected[key].outcome);
      stat(panel, "最终角度", outcome.map(x => x.final_deg.toFixed(2)).join(" / ") + "°");
      stat(panel, "松手后变化", outcome.map(x => x.change_after_release_deg.toFixed(2)).join(" / ") + "°");
      stat(panel, "双指连续接触", outcome.map(x => x.grip_ticks).join(" / ") + " 步");
      const details = put("details", panel);
      put("summary", details, "查看验收判据");
      put("p", details, "开门读回后，额外检查双指在抓握阶段各达到 5 N 并连续保持至少 30 个物理步。松手时和结束时门角均在 66° ± 3° 内，松手后变化不超过 3°，两指最终均张开超过 30 mm。独立复查还要求第 650 至 1,699 步中至少 75% 的时刻两指均超过 2 N。");
    } else {
      put("h3", panel, "同一轨迹对照");
      put("p", panel, "两侧按相同物理时刻和标定重渲染，供检查裁剪后画面与几何。");
      const q = selected.quality;
      stat(panel, "比较的七路时刻", fmt(selected.ticks.length));
      stat(panel, "深度平均绝对差", (q.mae_m[0] * 1000).toFixed(3) + " mm");
      stat(panel, "相差超过 5 cm", pct(q.bad5cm[0], 4));
      stat(panel, "有效深度交并比", pct(q.iou[0], 3));
      stat(panel, "RGB 平均绝对差", q.rgb[0].toFixed(2) + " / 255");
      put("small", panel, "首尾帧和每隔 10 帧核对全部像素，其余帧横纵各隔 4 像素取样。各机位、各时刻等权。", "n-hint");
      if (view === "video") {
        const row = q.by_camera[camera];
        const details = put("details", panel);
        put("summary", details, cameras[camera] + "的对照结果");
        stat(details, "深度平均绝对差", (row.mae_m[0] * 1000).toFixed(3) + " mm");
        stat(details, "单帧最大平均差", (row.mae_m[2] * 1000).toFixed(3) + " mm");
        stat(details, "有效深度交并比", pct(row.iou[0], 3));
        stat(details, "RGB 平均绝对差", row.rgb[0].toFixed(2) + " / 255");
      }
    }
    if (physical && view === "video" && selected.pairedFrames?.byView?.[camera]) {
      const detail=put("details",panel,undefined,"n-paired-depth");
      const all=selected.pairedFrames.overall;
      const own=selected.pairedFrames.byView[camera];
      const peak=own.worst;
      put("summary",detail,"七路 RGB-D 对照 · "+fmt(all.n)+" 对原始帧");
      put("p",detail,"两边分别执行，按相同机位和物理步逐像素核对采集包中的 JPEG 与毫米深度，逐帧等权。深度只比较两侧都有效的位置。");
      stat(detail,"七路 RGB 平均绝对差",all.rgb_mae.toFixed(2)+" / 255");
      stat(detail,"七路深度平均绝对差",all.depth_mae_mm.toFixed(3)+" mm");
      stat(detail,"七路深度差超过 5 cm",pct(all.bad50,4));
      put("strong",detail,cameras[camera]+" · "+fmt(own.n)+" 帧");
      stat(detail,"本机位深度平均差",own.depth_mae_mm.toFixed(3)+" mm");
      stat(detail,"单帧最大平均差",peak.depth_mae_mm.toFixed(3)+" mm");
      stat(detail,"该帧相机位置差",peak.pose_mm.toFixed(3)+" mm");
      stat(detail,"该帧相机朝向差",peak.pose_deg.toFixed(3)+"°");
      button(detail,"对照该帧的录像 · "+(peak.step/120).toFixed(2)+" s",()=>{
        pausePlayer(false);
        frame=own.index;
        selectSide="pair";
        wipe=true;
        positionDivider(50);
        selectUI();
        loadPlayer(false);
        save(true);
        el("n-screen").scrollIntoView({block:"center"});
      },undefined,"n-link").dataset.frame=own.index;
    }
    if (view === "video" && selected.films?.[camera]) {
      const film=selected.films[camera];
      const details=put("details",panel,undefined,"n-film-compare");
      put("summary",details,"逐帧检查这一路录像");
      put("p",details,"对齐两侧全部 "+fmt(film.n)+" 帧，按原尺寸对比解码后的亮度。包括视频压缩的影响。"+
        (physical ? "两次物理执行也可能存在姿态差异。" : ""));
      stat(details,"亮度均方根误差",film.rms.toFixed(2)+" / 255");
      stat(details,"最大单帧误差",film.maximum.toFixed(2)+" / 255");
      button(details,"滑动对比差异最大帧",()=>{
        pausePlayer(false);
        frame=film.frame;
        selectSide="pair";
        wipe=true;
        positionDivider(50);
        selectUI();
        loadPlayer(false);
        save(true);
        el("n-screen").scrollIntoView({block:"center"});
      },undefined,"n-link").dataset.frame=film.frame;
    }
    if (view==="video" && manifest.engine && names.every(key=>selected[key].session)) {
      const proof=put("details",panel,undefined,"n-kit-proof");
      const engine=manifest.engine;
      put("summary",proof,"核对 Isaac Sim 运行记录");
      const setup=put("div",proof,undefined,"n-engine-settings");
      stat(setup,"Isaac Sim",engine.isaac);
      stat(setup,"Kit",engine.kit.split("+")[0]);
      stat(setup,"Hydra RTX",engine.extensions["omni.hydra.rtx"]);
      stat(setup,"PhysX",engine.extensions["omni.physx"]);
      stat(setup,"Replicator",engine.extensions["omni.replicator.core"]);
      const programs = [...new Set(names.map(key => selected[key].session.program))];
      for (const name of programs) {
        const config = manifest.programs?.[name];
        if (!config) continue;
        stat(setup,"渲染模式",config.renderer);
        const recipe=put("div",proof,undefined,"n-engine-program");
        put("p",recipe,"在采集脚本中，抗锯齿参数设为 "+config.anti_aliasing+
          "，每次 Replicator 步进渲染 "+config.subframes+" 个子帧。网页视频保留采集分辨率，采用 H.264 编码。");
        put("code",recipe,config.file+" · 第 "+config.line+" 行");
        put("code",recipe,"程序 SHA-256 "+config.sha256.slice(0,16)+"…").title=config.sha256;
      }
      const sessions=put("div",proof,undefined,"n-engine-sessions");
      for(const key of names){
        const run=selected[key].session;
        const session=put("div",sessions);
        put("strong",session,sideLabel(key));
        put("code",session,run.start.replace("T"," ").replace("Z"," UTC"));
        put("code",session,run.source);
        put("code",session,"日志 SHA-256 "+run.log.slice(0,16)+"…").title=run.log;
        put("code",session,"结果 SHA-256 "+run.result.slice(0,16)+"…").title=run.result;
      }
      put("p",proof,"以上为当前视频对应的 Kit 启动记录。实采按物理步验收，重渲染使用存档位姿。复核包中的 kit-startup.json 保留日志摘录及完整摘要。","n-hint");
      file(proof,"下载核对程序 ↓",release);
    }
    const timestamp = stat(panel, "数据时刻", "", "n-tick").parentElement;
    const firstDetail = panel.querySelector(":scope > details");
    if (firstDetail) panel.insertBefore(timestamp, firstDetail);
    const viewInfo = selected.subscene.views[camera];
    el("n-source-note").textContent = view === "world"
      ? "浏览器根据 USD 导出的几何和记录位姿进行调试。可切换碰撞图层、定位物体和试调关节。不会重新执行物理求解。"
      : cameras[camera] + " · " + viewInfo.width + " × " + viewInfo.height + " · " + selected.fps + " Hz · " +
        (physical && selected.task === "A7.3" ? "直接从本次物理采集 ZIP 中的 RGB 帧编码。两杯倾角与位置由同一次 PhysX 求解读回。"
         : physical ? "直接读取本次采集 ZIP 里的 RGB 帧编码为 MP4。门由夹爪接触推动，力和角度来自同一条轨迹。"
         : "源轨迹在完整 USD 和裁剪 USD 中分别用 RTX 重渲染。用于核对画面，不计为重新执行的成功次数。");
    if (execution.opticalGap) {
      const g=execution.opticalGap;
      el("n-source-note").append(" " + g.source + " 的低位鱼眼与机械臂几何相交。七机位数据在第 " +
        g.valid_until + " 步截断，从第 " + g.valid_again + " 步恢复。用片段选择器分段查看。");
      if (execution.diagnosis) button(el("n-source-note"),"查看相交期间的录像",()=>{
        const note=el("n-optical");
        note.open=true;
        note.scrollIntoView({block:"start"});
      });
    }
    if (sequence) {
      el("n-source-note").append(" 第 "+(recordings.indexOf(selected)+1)+" / "+recordings.length+
        " 段。进度条覆盖整个任务，衔接时刻只计一次，下载链接对应当前片段。");
    }
    if (execution.camera_version === "3.2") {
      const note = el("n-source-note");
      note.append(" 此处复核 v3.2 的七路机载标定。实验室固定机位和交互环境验收另计。");
      const link = file(note, "交互式环境规范 v1 草案 ↗", "/ominilab-status/datasets.html#interactive");
      link.target = "_blank";
      link.rel = "noopener";
    }
  }
  function updateReadings() {
    if (!selected) return;
    playState();
    el("n-scrub").value = indexInTask();
    const tick = selected.ticks[frame];
    const k = tick - selected.ticks[0];
    const duration=sequence ? sequence.lastTick-sequence.firstTick : selected.ticks.at(-1)-selected.ticks[0];
    el("n-time").value = elapsed().toFixed(2) + " / " + (duration / 120).toFixed(2) + " s";
    el("n-tick").textContent = "tick " + tick;
    const seek = el("n-motion-seek");
    if (seek) {
      seek.value = k;
      seek.setAttribute("aria-valuetext", elapsed().toFixed(2) + " 秒");
      el("n-motion-cursor").style.left = (k * 100 / Number(seek.max)) + "%";
      for (const b of el("n-motion").querySelectorAll("button"))
        b.setAttribute("aria-current", String(Number(b.dataset.index) === frame));
    }
    if (source === "physical") {
      const rows = (selectSide === "pair" ? ["full", "subscene"] : [selectSide]).map(s => selected[s].series[frame]);
      if (selected.task === "A7.3") {
        el("n-phase").textContent = "第 " + k + " 步 · 历史片段 A7.3";
        for (const [i,id] of ["n-tilt-b","n-tilt-a","n-spacing","n-height"].entries())
          el(id).textContent = rows.map(r => r[i].toFixed(i < 2 ? 2 : 1)).join(" / ") + (i < 2 ? "°" : " mm");
        return;
      }
      el("n-phase").textContent = "第 " + k + " 步 · " +
        (k < 548 ? "接近把手" : k < 624 ? "夹持把手" : k < 2076 ? "牵引箱门" : k < 2100 ? "松开夹爪" : "撤离并读回");
      for (const [i,id] of ["n-angle-read","n-left","n-right"].entries())
        el(id).textContent = rows.map(r => r[i].toFixed(i ? 1 : 2)).join(" / ") + (i ? " N" : "°");
    }
  }
  function assetIndex(container, index) {
    const choice = put("details",container,undefined,"n-assets");
    const filename = index.execution+"-v"+index.camera_version+".json";
    const groups = {inputs:"重新采集所需文件",replay:"各片段七路 RGB-D",physical:"实采展示样本",room:"完整场景与材质"};
    const size = bytes => (bytes>=1073741824 ? (bytes/1073741824).toFixed(2)+" GiB" : (bytes/1048576).toFixed(1)+" MiB");
    const available = Object.entries(index.files);
    const count = available.flatMap(([,rows]) => rows).length;
    put("summary",choice,compact(index.execution) + " 文件清单 · " + count + " 个文件");
    const top = put("div", choice, undefined, "n-actions");
    button(top,"保存任务清单 JSON ↓",()=>saveRequest(top,index,filename),undefined,"n-link n-save-assets");
    file(top,"下载核对程序与采集器 ↓",release);
    put("p",choice,"MP4 可用当前站点的成员账号播放或下载。ZIP 存在项目私有发布区，浏览器和命令行需分别用有权限的 GitHub 账号登录。","n-muted");
    const rows = makeTable(choice,["用途","文件数","合计大小","下载"],available.map(([key,assets]) =>
      [groups[key],assets.length,size(assets.reduce((n,a)=>n+a.bytes,0)),""]));
    for (const [i,[key,assets]] of available.entries()) {
      const cell=rows.rows[i].lastElementChild;
      assets.forEach((asset,j)=>{
        const label=key==="inputs" ? (j?"阶段 "+j:"工位包") :
            key==="room" ? (j?"材质":"整室") : String(j+1);
        const link=file(cell,label+" ↓",asset);
        link.title=asset.name+" · "+size(asset.bytes)+" · SHA-256 "+asset.sha256;
        link.setAttribute("aria-label","下载 "+asset.name);
      });
    }
    put("p",choice,"用项目账号登录 GitHub CLI，解压核对程序，再把任务清单放入解压目录。下方命令下载工位包和原始阶段档，并逐个核对 SHA-256。");
    const command=put("code",choice,"python f3_atomic/complex/download_workcell.py "+filename+" task-files --include inputs --fetch");
    const extras=available.filter(([k])=>k!=="inputs").map(([k])=>k+"（"+groups[k]+"）");
    put("p",choice,"按需把 inputs 替换成 "+extras.join("、")+"。去掉 --fetch 可先核对已有文件并查看还需下载的字节数。","n-muted");
    command.title=filename;
  }

  function files() {
    const box = el("n-files");
    box.replaceChildren();
    const optical = selected.full.views[camera];
    put("span", box, "机载 v" + execution.camera_version + (view === "video" ?
      " · "+optical.width+" × "+optical.height+" · "+ Number(selected.fps.toFixed(2))+" fps" : " · 七路标定"), "n-muted");
    if (view === "video") {
      for (const key of (selectSide === "pair" ? ["full", "subscene"] : [selectSide])) {
        const clip = selected[key].views[camera];
        const name = [current.id, "v"+execution.camera_version, selected.key, key, camera].join("-") + ".mp4";
        const link = file(box, sideLabel(key) + " MP4 ↓", mediaUrl(clip), name);
        link.title = "SHA-256 " + clip.sha256;
      }
    }
    if (source === "physical") {
      for (const key of ["full", "subscene"]) file(box, sideLabel(key) + "七路 ZIP ↓", selected[key].zip);
    } else {
      for (const [i, part] of selected.parts.entries())
        file(box, "子场景 RGB-D" + (selected.parts.length > 1 ? " 卷 " + (i+1) : "") + " ↓", part);
    }
    file(box, "子场景 USD 与材质 ↓", execution.model.download);
    file(box, "完整 USD ↓", item.training?.fullRoom);
    file(box, "完整材质 ↓", item.training?.materials);
    if (source === "physical" && view === "video" && selected.encoded) {
      const proof = put("details",box,undefined,"n-encoder");
      put("summary",proof,"核对视频与采集包原始帧");
      put("p",proof,"这些 MP4 由同一次 Isaac Sim 物理采集的相机 JPEG 逐帧编码。验证时重新读取 ZIP，按物理步核对 JPEG、分辨率和编码前 RGB 序列的 SHA-256。录像保留原始时间顺序，没有补帧或缩放。");
      const listing=[];
      for (const key of (selectSide==="pair"?["full","subscene"]:[selectSide])) {
        const clip=selected[key].views[camera], archive=selected[key].zip;
        if (!archive || !selected.encoded[key]) continue;
        const name = [current.id, "v"+execution.camera_version, selected.key, key, camera].join("-") + ".mp4";
        put("strong",proof,sideLabel(key)+" · "+cameras[camera]+" · "+fmt(selected.ticks.length)+" 帧"+
          (selected.encoded[key].includes(camera)?" · 复编码逐字节一致":" · 编码前像素一致"));
        put("code",proof,"python f3_atomic/complex/check_video_source.py "+archive.name+" "+name);
        listing.push([sideLabel(key),"ZIP",archive.sha256],[sideLabel(key),"RGB24",clip.rgb24_sha256],[sideLabel(key),"MP4",clip.sha256]);
      }
      if(listing.length)makeTable(proof,["场景","数据","SHA-256"],listing);
      put("p",proof,"下载当前视角的 MP4 和对应场景的七路 ZIP，在解压后的核对程序目录执行上方命令。可加 --encode 使用本地 FFmpeg 重编码，不同版本可能产生不同码流。","n-muted");
      file(proof,"下载核对程序 ↓",release);
    }
    if (execution.assets) assetIndex(box,execution.assets);
    else file(box, "核对记录 ↓", execution.proof || release);
  }
  function bar(parent, label, full, sub) {
    const row = put("div", parent, undefined, "n-geometry");
    put("span", row, label);
    const track = put("div", row, undefined, "n-track");
    const fill = put("i", track);
    fill.style.width = Math.min(100, 100 * sub / full) + "%";
    put("span", row, fmt(full) + " → " + fmt(sub));
    put("strong", row, "−" + pct(1 - sub / full));
  }
  function compareScopes(parent, partition) {
    const models=groupData();
    const {members, counts} = partition.options;
    if (members.length < 2 || !members.every(k => allowed.has(k) && models[k])) return;
    const selectedMask = ids => ids.reduce((acc, id) => acc | 1 << members.indexOf(id), 0);
    const active = 1 << members.indexOf(current.id);
    const chosen = selectedMask(execution.members);
    const all = (1 << members.length) - 1;
    const box = put("details", parent, undefined, "n-scope-compare");
    put("summary", box, "试选同工位任务，比较合并代价");
    const tools = put("div", box, undefined, "n-scope-tools");
    const choices = put("div", tools, undefined, "n-members");
    const presets = put("div", tools, undefined, "n-scope-presets");
    choices.setAttribute("role","group");
    choices.setAttribute("aria-label","合并任务");
    const buttons = members.map((id, idx) => {
      const bit = 1 << idx;
      const b = button(choices, compact(id), () => update(mask ^ bit), false);
      b.title = taskTitles.get(id) || id;
      b.setAttribute("aria-label", id + " · " + b.title);
      b.disabled = bit === active;
      b.dataset.member = id;
      return b;
    });
    button(presets, "当前分组", () => update(chosen), undefined, "n-link");
    button(presets, "只看本项", () => update(active), undefined, "n-link");
    button(presets, "同工位全选", () => update(all), undefined, "n-link");
    const caption = put("label",presets,"各项增幅上限 ","n-bound");
    const limit = put("select",caption);
    limit.setAttribute("aria-label","每项可见几何、顶点、碰撞体的最大增幅");
    for (const value of [0,5,10,15,20,25,30,40,50])
      put("option",limit,value+"%"+(value===25 ? " · 发布值" : "")).value = value;
    limit.value = 25;
    const outcome = put("div", box, undefined, "n-scope-outcome");
    outcome.setAttribute("aria-live","polite");
    const fields = ["可见几何", "索引前顶点", "碰撞体"];
    const ids = code => members.filter((id,j) => code & (1<<j));
    const overhead = code => fields.map((f,k) => counts[code-1][k] /
      Math.min(...members.flatMap((id,j) => code & (1<<j) ? [counts[(1<<j)-1][k]] : [])) - 1);
    const memo = new Map([[0, {sets:[],cost:0}]]);
    // Same lexicographic objective and smallest-member tie break as the USD builder.
    function solve(code) {
      if (memo.has(code)) return memo.get(code);
      let best;
      for (let sub = code; sub; sub = (sub-1) & code) {
        if (!(sub & (code & -code))) continue;
        const ratios = overhead(sub);
        if (Math.max(...ratios) > Number(limit.value)/100) continue;
        const prev = solve(code ^ sub);
        const sets = prev.sets.concat(sub);
        const cost = prev.cost + ids(sub).length * ratios.reduce((a,b) => a+b,0);
        const diff = best ? sets.findIndex((s,j) => s !== best.sets[j]) : -1;
        if (!best || sets.length < best.sets.length || sets.length === best.sets.length &&
            (cost < best.cost || cost === best.cost && diff >= 0 && sets[diff] < best.sets[diff]))
          best = {sets,cost};
      }
      memo.set(code, best);
      return best;
    }
    let mask;
    function update(next) {
      mask = next | active;
      buttons.forEach((b,idx) => press(b, Boolean(mask & (1<<idx))));
      outcome.replaceChildren();
      const merged = counts[mask-1], ratios = overhead(mask), singles = ids(mask);
      const best = solve(mask).sets, expense = Math.max(...ratios);
      const constraint = fields[ratios.indexOf(expense)];
      outcome.dataset.bound = limit.value;
      outcome.dataset.mask = mask;
      outcome.dataset.groups = best.length;
      outcome.dataset.counts = merged.join(",");
      const verdict = put("div", outcome, undefined, "n-scope-result");
      const flag = best.length > 1 ? "建议拆成 " + best.length + " 个场景" :
        singles.length === 1 ? "单项范围" : "可共用 1 个场景";
      put("strong", verdict, flag);
      put("span", verdict, singles.length === 1 ? "可再选择同工位的任务。" :
        (expense ? "合并后，" + constraint + "最多增加 " + pct(expense) :
          "合并后三项计数均不变") + (best.length > 1 ? "，超过 "+limit.value+"% 上限。" : "。"));
      const delta = (a,b) => a === b ? fmt(a) : fmt(a) + "  (+" + fmt(b-a) + ")";
      const columns = ["任务", ...fields];
      const list = singles.map(id => {
        const base = counts[(1 << members.indexOf(id))-1];
        return [compact(id), ...base.map((n,j) => delta(n,merged[j]))];
      });
      list.push(["直接合并", ...merged.map(fmt)]);
      const body = makeTable(outcome, columns, list);
      [...body.rows].slice(0,-1).forEach((row,j) => row.title = taskTitles.get(singles[j]) || singles[j]);
      if (best.length > 1)
        put("p", outcome, "按 "+limit.value+"% 上限分组　" + best.slice().reverse().map(code =>
          ids(code).map(compact).join(" + ")).join("　/　"));
      put("small", outcome, "括号内为全部合并后，相对该项额外加载的数量。基于 USD 路径并集试算，未切换模型，也未估算显存或耗时。");
      const build = put("details",outcome,undefined,"n-rebuild");
      put("summary",build,"用当前选择生成独立 USD 和采集命令");
      const recipe = ["python f3_atomic/complex/rebuild_execution.py",partition.station,
        "room/ textures/materials stages/ new-cell/","--max-extra",limit.value,
        "--tasks",...singles,"--run"].join(" ");
      const collect = ["python f3_atomic/complex/collect_workcell.py","new-cell/ stages/ captures/",
        "--tasks",...singles,"--gpu 0 --run"].join(" ");
      const links = put("div",build,undefined,"n-actions");
      if (release) file(links, "复核程序 ↓", release);
      const [room,mat] = execution.assets.files.room;
      file(links,"完整 USD ↓",room);
      file(links,"材质 ↓",mat);
      const stages = new Map();
      for (const id of singles)
        for (const r of models[id].assets.files.inputs.slice(1)) stages.set(r.name,r);
      for (const [name,asset] of stages) file(links,name+" ↓",asset);
      put("p",build,"在复核程序的解压目录操作。整室和材质分别解压到 room/、textures/，阶段 ZIP 保持原文件名放在 stages/。使用含 USD、NumPy 和 SciPy 的 Python 3.11。");
      put("strong",build,"1 · 从整室重新裁剪");
      put("pre",build,recipe).tabIndex = 0;
      put("p",build,"复用已核验的七路可见面，按 120 Hz 重算碰撞。生成前核对文件摘要，生成后逐项比对几何与接触集合。输出到新目录，不改动已发布场景。");
      put("strong",build,"2 · 加载新场景采集历史轨迹");
      put("pre",build,collect).tabIndex = 0;
      put("p",build,"第二条命令需要配置 Isaac Sim 5.1。首次可去掉 --run 检查任务和输入，新增分组需要重新检查七路画面和动作。");
    }
    limit.onchange = () => {
      memo.clear();
      memo.set(0,{sets:[],cost:0});
      update(mask);
    };
    update(chosen);
  }

  function opticalClip(root, scene) {
    const d = scene.diagnosis, low = scene.opticalGap.rig;
    const panel = put("details", root, undefined, "n-optical");
    panel.id = "n-optical";
    const m = d.metrics, samples = m.unusable;
    put("summary", panel, "查看相交期间的 Isaac Sim 录像 · 仅供诊断");
    put("p", panel, "相交前后之间仍保留七路相机命中的可见面。共 " + fmt(m.groups) +
      " 个诊断时刻，含两端。低位鱼眼有 " + samples[0].length + " 帧（完整）和 " + samples[1].length +
      " 帧（子场景）没有有效观测。画面有内容也可能位于机械臂内部，整段不计入七路训练数据。");
    const options = put("div",panel,undefined,"n-actions");
    const choose = (entries, title) => {
      const field = put("select",options);
      field.setAttribute("aria-label",title);
      for (const [key, name] of Object.entries(entries)) put("option",field,name).value = key;
      return field;
    };
    const side = choose({full:sides.full,subscene:sides.subscene},"诊断场景");
    const eye = choose(cameras,"诊断机位");
    eye.value = low;
    const now = put("output",options);
    const label = put("div",panel,undefined,"n-diagnostic-screen");
    const movie = put("video",label);
    movie.controls = movie.playsInline = movie.muted = true;
    movie.preload = "metadata";
    let i = 0, src, waiting = false;
    const update = () => {
      now.textContent = "物理步 " + d.ticks[i] + " · " + (i+1) + " / " + m.groups;
    };
    const load = () => {
      const clip = d[side.value][eye.value];
      if (!panel.open || clip.sha256 === src) return;
      movie.pause();
      src = clip.sha256;
      waiting = true;
      movie.onloadedmetadata = () => {
        movie.currentTime = (i+.15)/10;
        waiting = false;
        update();
      };
      movie.src = mediaUrl(clip);
      movie.setAttribute("aria-label", sides[side.value] + " · " + cameras[eye.value] + " · 仅供诊断");
      update();
    };
    movie.ontimeupdate = () => {
      if (waiting) return;
      i = Math.min(m.groups-1,Math.max(0,Math.floor(10*movie.currentTime)));
      update();
    };
    movie.onplay = () => pausePlayer(false);
    movie.onerror = () => {src = null; now.textContent = "加载失败，重新展开可重试";};
    eye.onchange = side.onchange = load;
    panel.ontoggle = () => panel.open ? load() : movie.pause();
    const jump = button(options,"首个无效帧", () => {
      const at = samples[side.value === "full" ? 0 : 1][0];
      i = at === undefined ? 0 : d.ticks.indexOf(at);
      eye.value = low;
      movie.pause();
      load();
      if (!waiting) movie.currentTime = (i+.15)/10;
      update();
    });
    jump.hidden = !samples.some(x=>x.length);
    put("small",panel,"10 Hz · 其他六路共对照 "+fmt(m.otherViews)+" 对图像。深度平均绝对差 "+
      m.mae_mm.toFixed(3)+" mm，RGB 平均绝对差 "+m.rgb.toFixed(2)+"/255。全分辨率检查首尾和每隔 10 帧的画面，其余采用 4 像素间隔。");
  }

  function obstacleCheck(parent, proof) {
    const detail = put("details",parent,undefined,"n-obstacle");
    const rows = proof.cases;
    put("summary",detail,"腕部相机实采对照 · 加热套为何需要固定");
    put("p",detail,"A7.3 倾倒到第 " + fmt(proof.step) + " 步（" + proof.seconds +
      " 秒），左侧的白色加热套占据部分画面。首版裁掉了外壳，整幅腕部深度平均只差 " +
      rows.initial.radial.toFixed(3) + " mm。仅检查深度就会漏掉这个问题。");
    const grid = put("div",detail,undefined,"n-obstacle-grid");
    for (const [key,label] of [["reference","完整场景"],["initial","初版 · 已排除"],["anchored","当前子场景"]]) {
      const row=rows[key], tile=put("figure",grid);
      const image=put("img",tile);
      image.alt=label+" · 机械臂 0 腕部实采图，第 1200 步";
      image.loading="lazy";
      image.width=1280;
      image.height=720;
      image.src=row.url;
      const caption=put("figcaption",tile);
      put("strong",caption,label);
      file(caption,"原图 ↓",row,"A73-"+key+"-wrist-1200.jpg");
      put("span",caption,key==="reference" ? "同一步的对照帧" : "局部 RGB 平均绝对差 "+row.patch.toFixed(2)+" / 255");
    }
    put("p",detail,"补回外壳后，加热套还有两块靠近操作路径的碰撞面。底部支撑已裁掉，重力让它在采集时掉了下去。现在把这件背景设备固定在原位，保留两块邻近碰撞面，两只操作杯的物理设置不变。");
    put("p",detail,"三张图均直接来自 Isaac Sim 实采包。局部误差按编码前的原始 RGB 计算，取左侧 x = 0–399、y = 40–399 的同一区域。完整画面的平均绝对差从 "+
       rows.initial.full.toFixed(2)+" 降至 "+rows.anchored.full.toFixed(2)+" / 255。中间试验和初版已从训练清单排除。","n-muted");
    const controls=put("div",detail,undefined,"n-actions");
    button(controls,"定位至 10 秒 · 并排对照",()=>{
      source="physical";
      view="video";
      camera=proof.camera;
      pickedView=true;
      wipe=false;
      selectSide="pair";
      const recording=execution.physical.find(t=>t.key==="a73");
      frame=recording.ticks.indexOf(recording.ticks[0]+proof.step);
      records(recording.key);
      save(true);
      el("n-screen").scrollIntoView({block:"center"});
    },undefined,"n-link");
    file(controls,"查看补回外壳后仍掉落的帧 ↓",rows.falling,"A73-falling-wrist-1200.jpg");
  }

  function entryFrames(box, measurement) {
    const data = measurement.entrance;
    if (!data) return;
    const card = put("details", box, undefined, "n-entry-frames");
    put("summary", card, "查看六个并行环境的物理实采帧 · 七机位对照");
    put("p", card, "两侧从同一个任务入口运行 1 秒。可逐一核对 6 个环境在 4 个时刻的原生相机画面。这里展示显存测试时保存的帧，完整动作请看上方录像。", "n-muted");
    const form = put("div", card, undefined, "n-frame-fields");
    function field(title, values, initial) {
      const name = put("label",form,title);
      const input = put("select",name);
      for (const [key,value] of values) put("option",input,value).value = key;
      input.value = String(initial);
      return input;
    }
    const slot = field("并行环境", data.executions.map((k,i)=>[i,"环境 "+(i+1)+" · "+compact(k)]),
        Math.max(0,data.executions.indexOf(current.id)));
    const lens = field("机位",Object.entries(cameras),camera);
    const steps = put("div",form,undefined,"n-actions");
    steps.setAttribute("role","group");
    steps.setAttribute("aria-label","物理步");
    let frameIndex = 0, token = 0;
    const picks = data.steps.map((k,index)=>button(steps,"第 "+k+" 步",()=>{
      frameIndex=index;
      show();
    },index===frameIndex));
    const status = put("p",card,undefined,"n-frame-note");
    status.setAttribute("aria-live","polite");
    const grid = put("div",card,undefined,"n-frame-pair");
    const out = ["full","subscene"].map(side=>{
      const tile=put("figure",grid);
      const media=put("video",tile);
      media.playsInline=true;
      media.controls=false;
      media.muted=true;
      media.disablePictureInPicture=true;
      media.tabIndex=-1;
      media.setAttribute("aria-label",sides[side]+"实采帧");
      const label=put("figcaption",tile);
      return {side,media,label};
    });
    const details = put("details",card);
    put("summary",details,"核对环境编号、原始 RGB 和运行日志");
    const sources = put("div",details);
    file(card,"下载六个环境的七路原始 RGB-D、控制指令和状态 ↓",measurement.file);
    if (manifest.gridProof) file(details,"下载逐帧核对程序和哈希清单 ↓",manifest.gridProof);
    function detach() {
      token++;
      for (const {media} of out) {
        media.onseeked=media.onloadeddata=media.onerror=null;
        media.pause();
        if (media.hasAttribute("src")) {
          media.removeAttribute("src");
          media.load();
        }
      }
    }
    function show() {
      if (!card.open || !card.isConnected) return;
      const version=++token;
      const id=Number(slot.value), cam=lens.value;
      const index=frameIndex*data.envs+id;
      const tick=data.ticks[id]+data.steps[frameIndex];
      const clip=data.clips[id]===data.executions[id] ? "" : " · 片段 "+data.clips[id];
      const note=data.executions[id]+clip+" · 源轨迹第 "+tick+" 步 · 采集后 "+
          Number((data.steps[frameIndex]/120).toFixed(3))+" 秒";
      status.textContent=note+" · 读取中…";
      picks.forEach((b,i)=>press(b,i===frameIndex));
      grid.dataset.loaded="false";
      sources.replaceChildren();
      put("p",sources,"原始环境编号 "+id+"，物理步 "+data.steps[frameIndex]+"。下列 SHA-256 对应原始 RGB 数组。页面显示经 H.264 编码的查看副本。");
      const pending = new Set(out.map(v=>v.side));
      for (const {side,media,label} of out) {
        const capture=measurement[side], track=capture.frames[cam];
        const t=(index+.3)/3;
        label.textContent=sides[side]+" · "+track.width+" × "+track.height;
        put("strong",sources,sides[side]+" · RGB");
        put("code",sources,track.samples[index]);
        put("p",sources,capture.provenance.source+" · Kit 日志 SHA-256");
        put("code",sources,capture.provenance.log);
        const fail=()=>{
          if (version!==token) return;
          status.textContent=note+" · 画面加载失败，请重新打开或下载原包。";
          grid.dataset.loaded="error";
        };
        const ready=()=>{
          if (version!==token || media.seeking || media.readyState<2 || Math.abs(media.currentTime-t)>.02) return;
          if (media.videoWidth!==track.width || media.videoHeight!==track.height ||
              Math.abs(media.duration-data.steps.length*data.envs/3)>.02) return fail();
          pending.delete(side);
          if (pending.size || grid.dataset.loaded==="error") return;
          grid.dataset.loaded="true";
          status.textContent=note;
        };
        media.onseeked=ready;
        media.onerror=fail;
        const seek=()=>{
          if (version!==token) return;
          if (media.readyState>=2 && Math.abs(media.currentTime-t)<=.02) ready();
          else media.currentTime=t;
        };
        media.onloadeddata=seek;
        if (media.getAttribute("src")!==mediaUrl(track) || media.error) {
          media.src=mediaUrl(track);
          media.load();
        } else if (media.readyState>=1) seek();
      }
    }
    slot.onchange=lens.onchange=show;
    card.ontoggle=()=>card.open ? show() : detach();
  }

  function footprint(group) {
    const box = el("n-footprint");
    for (const panel of box.querySelectorAll(".n-entry-frames")) panel.open=false;
    box.replaceChildren();
    const d = execution, size = d.stats;
    const intro = put("div", box, undefined, "n-section-header");
    put("h3", intro, "此子场景保留了什么");
    put("span", intro, d.model.manifest.replace(".json","") + " · " + d.members.length + " 项共用");
    const grid = put("div", box, undefined, "n-foot-grid");
    const metrics = put("div", grid, undefined, "n-geometry-set");
    for (const [key,label] of [["prims","USD 节点"],["visual","可见几何"],["colliders","碰撞体"],["bodies","刚体"],["vertices","顶点记录"]])
      bar(metrics, label, size.full[key], size.retained[key]);
    const text = put("div", grid);
    if (d.camera_delta) {
      const [add,cut] = d.camera_delta.visual;
      put("p", text, "机载 v3.2 · 相对 v3.1 同一单项，补回 " + fmt(add) + " 件视觉几何，移除 " +
        fmt(cut) + " 件。操作路径和碰撞集合未变。" + (d.measuredGroup ? "该入口用于 v3.2 六环境对照。" : "已按这套机位生成专用模型。"));
    }
    const extra = d.diagnosis ? "和另行保留的 " + fmt(d.diagnosis.metrics.groups) + " 组诊断画面" : "";
    put("p", text, "视觉 · 扫描本项任务的 " + fmt(size.groups) + " 组七路观测" + extra + "，从首个命中表面共识别 " +
      fmt(size.primary) + " 件几何。静态三角面复查" + (size.guard ? "再补回 " + fmt(size.guard) + " 件" : "未发现额外缺失") +
      "。同时保留操作对象、机器人及必要的关联部件，单项需要 " + fmt(size.visual) +
      " 件，同组取并集后加载 " + fmt(size.retained.visual) + " 件。");
    put("p", text, "碰撞 · 沿 " + fmt(size.steps) + " 个物理时刻检查机器人、操作对象与支撑面，按 " +
      size.margin + " mm 余量保留路径附近的碰撞，单项 " + size.colliders + " 个，同组共 " + size.retained.colliders +
      " 个。仅被看见的背景不启用接触。");
    if (d.opticalGap) {
      const g=d.opticalGap;
      put("p",text,"覆盖限制 · 源动作 "+g.source+" 中有 "+fmt(g.insideCount)+
        " 个物理步的低位鱼眼光心位于机械臂网格内。保留原相机标定、动作与完整碰撞检查，两侧各留至少 0.2 秒余量。共 "+
        ((g.valid_again-g.valid_until)/120).toFixed(2)+" 秒未作为连续七路观测交付。","n-gap-note");
    }
    if (d.diagnosis) opticalClip(box,d);
    if (group) put("p", text, group.load, "n-muted");
    if (d.obstacle) obstacleCheck(box,d.obstacle);
    const table=d.camera_version==="3.2" ? manifest.benchmark?.workcells32 : manifest.benchmark?.workcells;
    const registered = d.camera_version==="3.2" ? groupEntry(current.id) : d;
    const measured = registered?.model.usd_sha256===d.model.usd_sha256 ?
        table?.rows.find(row => registered.model.manifest === row.model+".json") : null;
    if (!measured && d.camera_version==="3.2" && !d.measuredGroup && models[current.id]?.group32) {
      button(box,models[current.id].group32.members.length>1 ? "查看共用工位的六环境显存实测" : "查看工位的六环境显存实测",()=>pickGroup(current.id),undefined,"n-link");
    }
    if (measured) {
      entryFrames(box,measured);
      const detail = put("details",box,undefined,"n-task-memory");
      const m = measured;
      put("summary", detail, "六环境显存实测 · 峰值 " + gib(m.full.peak) + " → " +
        gib(m.subscene.peak) + " GiB · " + memoryChange(m.saving));
      put("p", detail, "实际启动 6 个并行环境、42 路相机。每项任务分配 " +
        (6/m.members.length) + " 个环境，所选入口为 " +
        m.members.map((s,i)=>compact(s)+"（"+m.clips[i]+"）").join("、") +
        "。每个环境从入口运行 120 步，保存 4 组七机位数据。");
      makeTable(detail, ["场景","显存峰值 GiB","采集期均值 GiB","主存峰值 GiB","用时 s"],
        ["full","subscene"].map(k=>[sides[k],gib(m[k].peak),gib(m[k].average),gib(m[k].rss),m[k].wall.toFixed(2)]));
      put("p", detail, "用时只统计这 1 秒模拟的控制、物理、渲染和写盘。该短测核对模型加载与传感器读回，不能说明整条动作成功或 200 条的采集速度。", "n-muted");
      file(detail,"下载双侧 336 组 RGB-D、状态和显存记录 ↓ · "+fmt(Math.round(m.file.bytes/1048576))+" MiB",m.file);
    }
    if (d.parallel) {
      const data=d.parallel;
      const proof=put("details",box,undefined,"n-parallel-proof");
      put("summary",proof,"用网页清单重跑 GPU 物理 · "+data.tasks+" 项任务 · 6 环境");
      put("p",proof,"在新目录从可下载的场景包重新启动，使用相同的 6 组扰动与 7 路机载相机。入口后 120 步的关节目标与上方两组显存短测完全一致。重新采到 "+
        data.pairs+" 对 RGB-D，峰值显存 "+gib(data.peak)+" GiB。仅核对入口与采集链路。");
      put("p",proof,"复核程序包内的 unpacked-parallel 目录保存本次计划、读数和文件摘要。按物理环境编号排序后的关节目标 SHA-256", "n-muted");
      put("code",proof,data.commands);
    }
    if (d.portability) {
      const proof = put("details",box,undefined,"n-portable");
      const m = d.portability.metrics;
      put("summary",proof, "从下载包重新采集 · " + d.members.map(compact).join("、") +
        (d.members.length>1 ? " 共用一次加载" : " 单独加载") + " · " + fmt(d.portability.clock) + " 组七机位观测");
      put("p",proof, "用网页导出的批量清单，在新目录解压项目归档里的 USD 和材质，再按原轨迹以 10 Hz 采集。每个片段保留首尾时刻，逐幅对照同一子场景的原始归档。");
      makeTable(proof,["七路图像对","深度完全一致","深度平均绝对差","RGB 平均绝对差"],[
        [fmt(m.frames), fmt(m.identical_depth), m.mean_depth_mae_mm.toFixed(4)+" mm",
        m.mean_rgb_mae.toFixed(2)+" / 255"]]);
      put("p",proof,"深度按毫米量化后比较，RGB 来自归档的 JPEG。复核程序包的 "+(d.portability.exported?"export-check":"workcell-proof")+" 目录包含采集清单和逐机位结果。本项使用历史位姿，未计入物理采集吞吐量。","n-muted");
    }
    compareScopes(box, d.partition);
    const details = put("details", box);
    put("summary", details, "展开机位、分组依据与适用范围");
    const contact = size.contact;
    makeTable(details, ["机器人碰撞体", "操作对象和机构", "扫掠范围及支撑面", "同组其他任务新增", "加载总数"],
      [[contact.robot, contact.object, contact.swept, contact.shared, size.retained.colliders]]);
    put("p", details, "按 120 Hz 检查物体姿态，每 8 步合并一次扫掠包围盒，按 5 mm 网格向外取整后再加余量。保留可能接触的支撑面与邻近障碍，表中数量按形状统计。");
    const cg = put("div", details, undefined, "n-camera-counts");
    for (const [key,title] of Object.entries(cameras))
      stat(cg, title, fmt(size.byCamera[key]) + (size.guardByCamera[key] ? " ＋ " + fmt(size.guardByCamera[key]) : ""));
    put("p", details, d.camera_version === "3.2" ?
      "v3.2 使用 1280 × 1280 鸟瞰、两路 1280 × 720 头部、两路 1280 × 960 腕部和两路 1024 × 1024 原生鱼眼。鱼眼对角视场 190°。仅检查本任务的七个机载视角。" :
      "v3.1 使用五路 1280 × 720 机载透视和两路 800 × 800 原生等距鱼眼。鱼眼圆形视场 160°。");
    put("p", details, "各机位先按原分辨率的实例分割记录命中路径，加号后是静态几何复查补回的网格数。相同表面可被多个机位看见。");
    put("p", details, "另按每 " + size.pitch + " 像素一条射线，沿全部机位的实测位姿复查了 " +
      fmt(size.rays) + " 条有效视线。在测得的径向深度内（含 0.4 mm 容差），补回静态三角面首次命中的网格。此步骤只补视觉。机械臂和活动目标单独保护，未测过的轨迹与镜头需要重新核验。");
    if (size.optical) {
      const {check,exception,rays,surfaces} = size.optical;
      put("p", details, "光心复核 · 用距离已知的房间做了 " + fmt(check.images) + " 张标定图。两路鱼眼的正值加 20 mm，五路针孔保持原值。"
        + fmt(check.rays) + " 个测距点中，修正后误差超过 1 mm 的有 " + fmt(check.above1) + " 个。此处只校验光心和标定，不代表动作精度或双目估深精度。");
      put("p", details, "用修正后的光心距离重查本任务 " + fmt(rays) + " 条采样射线，符合条件的静态网格共 " + fmt(surfaces) + " 件，" +
        (exception ? "有一件未保留。" : "均已在裁剪场景内。"));
      if (exception) put("p", details, "例外是远处烘箱的透明面板。它与高位鱼眼的一条几何射线相交。切换面板显示与隐藏，在 " +
        exception.pose_count + " 个固定姿态检查 " + fmt(exception.images) + " 张原图，实例均未直接命中，原生深度没有变化。相关 4 个像素的平均通道差为 " +
        exception.strip_mean.toFixed(2) + "/255。原始读数保留在复核包的 pane-test 目录。");
    }
    if (size.raysFile) file(details,"下载该工位的深度采样与相机位姿 ↓ · "+
      (size.raysFile.bytes / 1048576).toFixed(1)+" MiB",size.raysFile);
    put("p", details, "只合并坐标和法线完全相同的顶点，逐角点校验后保留原三角形。非操作设备仅在边缘有接触风险时可以固定在原位，避免移除远处支撑后整件设备下落。");
    const p = d.partition;
    put("p", details, "先按实验、工位与机型分组，再枚举可能的任务组合。共用范围相对每个单项的可见件数、索引前顶点数及碰撞数增幅都要在 25% 以内。在此条件下优先减少场景数，再降低合并开销。");
    put("p", details, "同一工位共 " + p.count + " 项。若全部合并需 " + fmt(p.allVisual) + " 件视觉几何和 " +
      fmt(p.allColliders) + " 个碰撞体。分别允许增加 10%、25%、40% 时，需要 " + p.tight + "、" + p.chosen +
      "、" + p.relaxed + " 个场景。当前场景合并开销最高为 " + pct(p.maxOverhead) + "。");
    if (p.count > 1) {
      makeTable(details, ["工位内实际分组", "视觉几何", "碰撞体", "相对单项的最大增幅"],
        p.alternatives.map(row => [
          row.members.map(compact).join("、") + (row.members.includes(current.id) ? "  ·  当前" : ""),
          fmt(row.visual),fmt(row.colliders),pct(row.maxOverhead)
        ]));
    }
    if (p.core) put("p", details, "这些入口共享 " + fmt(p.core.prims) + " 个相同的 USD 节点。加载入口时只组合该项增量与共用层。每个入口重开后逐节点、属性和连接复核。");
    put("p", details, "适用于已扫描的相机标定、物体布局和动作范围。透明表面、反射和阴影可能产生像素差异。扩大随机化、更换视角或越出操作范围前需重新扫描。");
    const ids = put("div", details, undefined, "n-hashes");
    for (const [name,hash] of [["完整 USD",d.full_sha256],["子场景 USD",d.model.usd_sha256],["七机位标定",d.camera_hash]]) {
      put("span", ids, name);
      put("code", ids, hash);
    }
  }

  function makeTable(parent, columns, values) {
    const wrapper = put("div", parent, undefined, "n-table");
    const table = put("table", wrapper);
    const head = put("tr", put("thead", table));
    columns.forEach(c => { put("th", head, c).scope = "col"; });
    const body = put("tbody", table);
    for (const row of values) {
      const tr = put("tr", body);
      for (const value of row) put("td", tr, value);
    }
    return body;
  }
  function frontPlayer(row, b, initialStep=0) {
    let aligned=false;
    const steps = b.pair.steps;
    const fps = 120 / steps[1];
    const dialog = put("dialog", document.querySelector(".f3"), undefined, "n-front");
    dialog.setAttribute("aria-labelledby", "n-front-title");
    const title = put("div", dialog, undefined, "n-review-head");
    put("h3", title, "种子 " + row.seed + " · 同步前视录像").id = "n-front-title";
    const close = button(title, "关闭", () => dialog.close());
    close.autofocus = true;
    const player = put("div", dialog, undefined, "n-dual");
    const sides = ["完整场景", "子场景"];
    let index = 0, generation = 0, running = false, ended = false;
    let timer, ready = false;
    const films = row.front.map((record, i) => {
      const pane = put("figure", player);
      put("figcaption", pane, sides[i] + " · 结束门角 " + row.angles[i].toFixed(3) + "°");
      const film = put("video", pane);
      film.muted = film.playsInline = true;
      film.preload = "auto";
      film.setAttribute("aria-label", sides[i] + "前视录像");
      return film;
    });
    const controls = put("div", dialog, undefined, "n-front-controls");
    const play = button(controls, "播放", playPause);
    const prev = button(controls, "‹", () => set(index - 1));
    const next = button(controls, "›", () => set(index + 1));
    prev.setAttribute("aria-label", "上一采集帧");
    next.setAttribute("aria-label", "下一采集帧");
    const bar = put("input", controls);
    bar.type = "range";
    bar.min = 0;
    bar.max = steps.length - 1;
    bar.step = 1;
    bar.value = 0;
    bar.setAttribute("aria-label","对齐采集时刻");
    const time = put("output",controls);
    const status = put("p",dialog,"正在核对两路录像…","n-front-note");
    status.setAttribute("role","status");
    put("p", dialog, "Isaac Sim 5.1 · 双侧分别从本条轨迹的头部前视 RGB 编码，均为 1280 × 720。滑块按采样帧对齐，时间从复位后起算。网络较慢时等待两侧一起就绪。", "n-muted");
    const links = put("div", dialog, undefined, "n-actions");
    if (row.take) button(links, "切换到七机位与 3D", () => {
      dialog.close();
      ui.trial(b.profile, b.task, row.take, b.pair.rig);
    }, undefined, "n-action");
    if (row.files) row.files.forEach((link,i) => file(links, "下载" + sides[i] + "数据", link));
    const clipReady = () => films.every(v => v.readyState >= 2 && !v.seeking);
    const update = () => {
      bar.value = index;
      time.textContent = (steps[index] / 120).toFixed(2) + " s · " + (index + 1) + " / " + steps.length;
      prev.disabled = !ready || !index;
      next.disabled = !ready || index === steps.length - 1;
      play.disabled = bar.disabled = !ready;
      play.textContent = running ? "暂停" : index === steps.length - 1 ? "重播" : "播放";
    };
    function pause() {
      generation++;
      running = false;
      clearTimeout(timer);
      films.forEach(v => v.pause());
      update();
    }
    function set(value) {
      if (!ready) return;
      pause();
      index = Math.max(0, Math.min(value, steps.length-1));
      update();
      for (const v of films) v.currentTime = (index + 0.02) / fps;
    }
    async function playPause() {
      if (running) { set(index); return; }
      if (!ready) return;
      if (index === steps.length - 1) set(0);
      const rev = ++generation;
      running = true;
      update();
      try {
        await Promise.all(films.map(v => v.play()));
        if (rev !== generation || ended) return;
        function sync() {
          if (rev !== generation || ended || !running) return;
          const t = Math.min(...films.map(v => v.currentTime));
          index = Math.min(Math.floor(t * fps + .001), steps.length - 1);
          update();
          if (films.every(v => v.ended)) { set(steps.length-1); return; }
          for (const v of films) {
            if (v.currentTime - t > 0.49 / fps && !v.seeking) v.currentTime = t;
          }
          timer = setTimeout(sync, 38);
        }
        sync();
      } catch (e) {
        if (rev !== generation || ended) return;
        pause();
        status.hidden = false;
        status.textContent = "同步播放中断，可以再次播放或逐帧定位。";
      }
    }
    function loaded() {
      if (ended || !clipReady()) return;
      for (const f of films) if (!Number.isFinite(f.duration) || Math.abs(f.duration * fps - steps.length) > .1) {
        status.textContent = "视频时钟与采集时刻不匹配。";
        return;
      }
      status.hidden = true;
      ready = true;
      if (!aligned && initialStep && steps.includes(initialStep)) {
        aligned=true;
        set(steps.indexOf(initialStep));
      } else update();
    }
    function failed() {
      if (ended) return;
      ready = false;
      pause();
      status.hidden = false;
      status.textContent = "录像读取失败。请重新打开本条，或通过下方链接核验原始数据。";
    }
    bar.oninput = () => set(Number(bar.value));
    dialog.onkeydown = e => {
      if (e.target === bar || e.altKey || e.ctrlKey || e.metaKey) return;
      if (["ArrowLeft","ArrowRight"].includes(e.key)) {
        e.preventDefault();
        set(index+(e.key === "ArrowLeft" ? -1 : 1));
      }
    };
    dialog.onclose = () => {
      ended = true;
      pause();
      for (const v of films) {
        v.onloadeddata = v.oncanplay = v.onerror = null;
        v.removeAttribute("src");
        v.load();
      }
      dialog.remove();
    };
    dialog.onclick = e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
        dialog.close();
    };
    update();
    dialog.showModal();
    films.forEach((film, i) => {
      film.onloadeddata = film.oncanplay = loaded;
      film.onerror = failed;
      film.src = mediaUrl(row.front[i]);
      film.load();
    });
  }

  function saveCSV(box,rows,name) {
    const content=rows.map(values=>values.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(",")).join("\r\n");
    const href=URL.createObjectURL(new Blob(["\uFEFF",content,"\r\n"],{type:"text/csv;charset=utf-8"}));
    const a=file(box,"保存",href,name);
    a.hidden=true;
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),5000);
  }
  function progressTable(box,pair) {
    const items=[pair.full,pair.subscene], labels=["完整场景","子场景"];
    const total=items[0].episodes;
    const limit=Math.max(...items.map(r=>r.wall_s));
    const series=items.map(r=>{
      let n=0,pass=0;
      return [...r.schedule.waves].sort((a,b)=>a.end-b.end).map(w=>{
        n+=w.active;
        pass+=w.passed;
        return {...w,n,pass,time:n===total?r.wall_s:w.end};
      });
    });
    const panel=put("details",box,undefined,"n-progress");
    put("summary",panel,"按已保存轨迹数对照时间 · 第 1 至 "+total+" 条");
    put("p",panel,"每级台阶对应一个采集进程完成一批。末点包含整批索引收尾。横轴从首次复位开始，不含预热。拖动滑块可以查看这次实测中达到指定条数的时间。");
    const header=put("div",panel,undefined,"n-progress-read");
    const label=put("label",header);
    const value=put("strong",label);
    const slider=put("input",label);
    slider.type="range";
    slider.min=1;
    slider.max=total;
    slider.value=total;
    slider.setAttribute("aria-label","已保存轨迹条数");
    const entries=labels.map(name=>put("output",header));
    const wrap=put("div",panel,undefined,"n-progress-scroll");
    const svg=(parent,name,attrs,text)=>{
      const el=document.createElementNS("http://www.w3.org/2000/svg",name);
      Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));
      if(text!==undefined)el.textContent=text;
      parent.append(el);
      return el;
    };
    const chart=svg(wrap,"svg",{viewBox:"0 0 790 213",role:"img","aria-label":"按实际写入批次标出累计完成轨迹数，虚线为整室，实线为子场景"});
    const left=45, top=13, w=693, h=162;
    const x=t=>left+w*t/limit, y=n=>top+h-n*h/total;
    for(let j=0;j<=4;++j){
      const n=j*total/4;
      svg(chart,"line",{x1:left,x2:left+w,y1:y(n),y2:y(n),stroke:"var(--line)"});
      svg(chart,"text",{x:left-8,y:y(n)+4,"text-anchor":"end"},String(n));
      svg(chart,"text",{x:x(j*limit/4),y:top+h+24,"text-anchor":"middle"},j?hms(j*limit/4):"0");
    }
    const colors=["#815837","#08755b"];
    const target=svg(chart,"line",{x1:left,x2:left+w,stroke:"#7d8f88","stroke-dasharray":"3 4"});
    const marks=series.map((ticks,index)=>{
      const path="M "+x(0)+" "+y(0)+ticks.map(t=>" H "+x(t.time)+" V "+y(t.n)).join("");
      svg(chart,"path",{d:path,fill:"none",stroke:colors[index],"stroke-width":2.7,
        "stroke-dasharray":index?"none":"6 3","stroke-linejoin":"round"});
      return svg(chart,"circle",{r:5,fill:colors[index],stroke:"#fff","stroke-width":1.5});
    });
    function update() {
      const targetN=Number(slider.value);
      value.textContent="累计 ≥ "+targetN+" 条";
      target.setAttribute("y1",y(targetN));
      target.setAttribute("y2",y(targetN));
      series.forEach((ticks,i)=>{
        const point=ticks.find(t=>t.n>=targetN);
        entries[i].style.color=colors[i];
        entries[i].textContent=labels[i]+"　"+hms(point.time)+" · "+point.n+" 条";
        marks[i].setAttribute("cx",x(point.time));
        marks[i].setAttribute("cy",y(point.n));
      });
    }
    slider.oninput=update;
    update();
    const actions=put("div",panel,undefined,"n-actions");
    button(actions,"下载批次时间表 CSV ↓",()=>{
      const axes=["场景","批次标识","采集进程","进程内批号","环境上限","本批轨迹数","本批通过数","本批开始_秒","本批结束_秒","累计轨迹数","累计通过数","累计用时_秒"];
      const rows=series.flatMap((itemsByRun,i)=>itemsByRun.map(t=>[labels[i],items[i].tag,
        t.worker,t.wave,t.capacity,t.active,t.passed,t.start,t.end,t.n,t.pass,t.time]));
      saveCSV(actions,[axes,...rows],pair.scope+"-batches.csv");
    },undefined,"n-link");
  }
  function entryComparison(box,b,pair) {
    const capture=manifest.profiles[b.profile].executions[b.task];
    const original=(pair.scope.startsWith("v32") ? capture.alternate : capture).replay[0].full.views.robot_head_front;
    const picks=pair.entries;
    put("p",box,"头部前视 · 并发时部分位置偏暗。两侧直接展示轨迹 ZIP 的首帧 JPEG，没做亮度校正。下拉列表按与单环境参照的 RGB 平均绝对差选样，深度和颜色分别核对。");
    const controls=put("div",box,undefined,"n-entry-controls");
    const menu=put("select",controls);
    menu.setAttribute("aria-label","选择入口亮度对照样本");
    for (const [j,item] of picks.entries())
      put("option",menu,item.seed+" · "+item.labels.join("、")).value=j;
    const buttonPlay=button(controls,"看这一条的并排视频",()=>{
      const sample=pair.trials.find(t=>t.seed===picks[+menu.value].seed);
      frontPlayer(sample,b);
    },undefined,"n-link");
    const gallery=put("div",box,undefined,"n-entries");
    function show() {
      const item=picks[+menu.value];
      const sample=pair.trials.find(t=>t.seed===item.seed);
      buttonPlay.disabled=!sample.front;
      gallery.replaceChildren();
      [original.poster,...item.urls].forEach((url,j)=>{
        const f=put("figure",gallery);
        const text=j ? (j===1?"完整场景":"子场景")+" · "+item.mae[j-1].toFixed(2)+" / 255" : "单环境 · 原生录像首帧";
        const a=file(f,"",url);
        const img=put("img",a);
        img.alt=text;
        img.src=url;
        a.download=url.split("/").at(-1);
        a.title="下载 "+text;
        put("figcaption",f,text);
      });
    }
    menu.onchange=show;
    show();
  }
  function rankedFrames(detail,b) {
    const pair=b.pair;
    const labels={median:"RGB 差异中位附近",rgb:"RGB 差异最大",depth:"平均深度差最大"};
    const box=put("div",detail,undefined,"n-ranked");
    put("h4",box,"从全部图像中按误差选帧");
    const actions=put("div",box,undefined,"n-actions");
    const metric=put("p",box);
    const grid=put("div",box,undefined,"n-native-lights n-ranked-shots");
    const more=put("div",box,undefined,"n-actions");
    function show(item) {
      for(const tab of actions.querySelectorAll("button")) press(tab,tab.dataset.kind===item.kind);
      const row=pair.trials.find(r=>r.seed===item.seed);
      metric.textContent="种子 "+item.seed+" · "+cameras[item.camera]+" · 第 "+fmt(item.step)+" 步（"+
        (item.step/120).toFixed(2)+" 秒） · RGB 平均差 "+item.rgb_mae.toFixed(2)+
        " / 255 · 深度平均差 "+item.depth_mae_mm.toFixed(3)+" mm";
      grid.replaceChildren();
      for (const [i,side] of ["full","subscene"].entries()) {
        const pane=put("figure",grid);
        const a=file(pane,"",{url:item.urls[i],sha256:item.hashes[i]},
           [item.seed,side,item.camera,item.step].join("-")+".jpg");
        const img=put("img",a);
        img.alt=sides[side]+" · "+metric.textContent;
        img.src=item.urls[i];
        put("figcaption",pane,sides[side]+" · 下载实采原图 ↓");
      }
      more.replaceChildren();
      if(row.front)button(more,"同步到该时刻的头部前视录像",()=>frontPlayer(row,b,item.step),undefined,"n-link");
      if(row.files)row.files.forEach((href,i)=>file(more,"下载"+(i?"子场景":"完整场景")+"七路数据 ↓",href));
    }
    for(const item of pair.imageCases) {
      const tab=button(actions,labels[item.kind],()=>show(item),false,"n-pill");
      tab.dataset.kind=item.kind;
    }
    put("p",box,"三组选帧均按单图的平均绝对差排序。深度统计使用原始毫米读数，下图显示同机位同一物理步的 RGB。","n-muted");
    detail.addEventListener("toggle",()=>{
      if(detail.open && !grid.childElementCount)show(pair.imageCases[0]);
    });
  }
  function memoryChange(x) {
    return Math.abs(x)<.00005 ? "持平" : (x>0 ? "降低 " : "增加 ")+pct(Math.abs(x),2);
  }
  function memoryTable(parent, measurements) {
    const {overall,rows,byProfile}=measurements;
    const isNew=measurements.camera==="3.2";
    const cameraLabel=isNew ? "v3.2" : "v3.1";
    const prefix=isNew ? "v32-" : "v31-";
    const section=put("section",parent,undefined,"panel n-bench-section n-all-memory");
    put("h3",section,cameraLabel+" · "+overall.count+" 个子场景的显存对照");
    put("p",section,"相同的 6 个环境、42 路相机。按子场景等权统计，平均峰值"+memoryChange(overall.peak)+
      "，采集期均值"+memoryChange(overall.mean)+"。每侧共核对 "+fmt(measurements.frames)+" 组单机位 RGB-D。","n-delta");
    const names={solgel_limn2o4:"溶胶凝胶",iodine_clock_c28:"维生素 C 碘钟"};
    const list=Object.entries(byProfile).map(([id,r])=>[names[id],r]);
    list.push(["全部",overall]);
    makeTable(section,["实验","子场景","执行任务","完整平均峰值 GiB","子场景平均峰值 GiB","峰值平均降幅","采集期平均降幅"],
      list.map(([name,r])=>[name,r.count,r.tasks,gib(r.full),gib(r.subscene),pct(r.peak,2),pct(r.mean,2)]));
    put("p",section,"两侧都在 GPU 0 上测试，从每项任务的第一个有效片段运行 1 秒。两侧各启动 "+overall.count+" 次，按场景分组，交替先运行完整场景或子场景。每组先算相对降幅，再按场景等权平均。短测不计入开门 200 条的用时。","n-muted");
    const modelView=put("details",section,undefined,"n-geometry-memory");
    put("summary",modelView,"平均少加载 "+pct(overall.geometry.visual,2)+" 的可见图元、"+pct(overall.geometry.vertices,2)+
      " 的顶点、"+pct(overall.geometry.colliders,2)+" 的碰撞体");
    put("p",modelView,"按 "+overall.count+" 个共用或独立的 USD 等权统计。每行都是同一套相机、相同物理步数，列出完整场景 → 子场景。相机图像、渲染目标和仿真器也占显存，物体数降幅与显存降幅不成比例。");
    const actions=put("div",modelView,undefined,"n-actions");
    const metrics={saving:"显存降幅",colliders:"碰撞体降幅",visual:"可见图元降幅",vertices:"顶点降幅"};
    const select=put("select",actions);
    select.setAttribute("aria-label","按降幅排序");
    for(const [key,title] of Object.entries(metrics))put("option",select,"按"+title+"排序").value=key;
    const keys=["visual","vertices","colliders","prims","bodies"];
    const change=(r,k)=>k==="saving"?r.saving:1-r.geometry[k][1]/r.geometry[k][0];
    const order=()=>rows.slice().sort((a,b)=>change(b,select.value)-change(a,select.value)||a.model.localeCompare(b.model));
    button(actions,"下载 "+overall.count+" 组测量数据 CSV ↓",()=>{
      const axes=["profile","model","executions","envs","steps",...keys.flatMap(k=>["full_"+k,"subscene_"+k]),
        "full_peak_MiB","subscene_peak_MiB","saving","full_mean_MiB","subscene_mean_MiB","mean_saving","archive","sha256"];
      const data=order().map(r=>[r.profile,r.model,r.members.join(" "),measurements.envs,measurements.steps,...keys.flatMap(k=>r.geometry[k]),
        r.full.peak,r.subscene.peak,r.saving,r.full.average,r.subscene.average,r.averageSaving,r.file.url,r.file.sha256]);
      saveCSV(actions,[axes,...data],prefix+overall.count+"-workcells.csv");
    },undefined,"n-geometry-export");
    const geometry=put("div",modelView);
    const describe=(r,k)=>r.geometry[k].map(fmt).join(" → ")+" · "+pct(change(r,k),1);
    select.onchange=()=>{
      geometry.replaceChildren();
      makeTable(geometry,["实验","执行任务","可见图元","顶点","碰撞体","峰值显存降幅"],
        order().map(r=>[names[r.profile],r.members.map(compact).join(" / "),describe(r,"visual"),describe(r,"vertices"),
          describe(r,"colliders"),pct(r.saving,2)]));
    };
    select.onchange();
    const more=put("details",section,undefined,"n-memory-sources");
    put("summary",more,"按执行任务查看 "+overall.count+" 组读数与原始数据");
    put("p",more,"共用模型的执行任务均分 6 个环境。每个环境保留第 0、40、80、120 步的七路 RGB-D，另存 120 步控制指令与状态。点击任务编号可回到对应的场景和视频。");
    const items=rows.slice().sort((a,b)=>a.members[0].localeCompare(b.members[0]));
    const body=makeTable(more,["实验","执行任务","完整峰值 GiB","子场景峰值 GiB","峰值降幅","采集期均值降幅","两侧数据"],
      items.map(m=>[names[m.profile],"",gib(m.full.peak),gib(m.subscene.peak),pct(m.saving,2),pct(m.averageSaving,2),""]));
    items.forEach((m,i)=>{
      const cells=body.rows[i].cells;
      for (const id of m.members) {
        const hash=new URLSearchParams({experiment:m.profile,execution:id,panel:"capture",side:"pair",source:"replay"});
        if(isNew) { hash.set("rig","3.2");hash.set("variant","group"); }
        const link=file(cells[1],compact(id),location.pathname+"#"+hash);
        link.target="_blank";link.rel="noopener";link.title="新窗口查看 "+id;
      }
      file(cells[6],fmt(Math.round(m.file.bytes/1048576))+" MiB ↓",m.file);
    });
    put("p",more,"下载并解压复核程序包后，可用 check_workcell_memory.py 复算显存，追加任一测量包路径即可验证该组动作、位姿与原生图像。","n-muted");
  }
  function lensTrial(parent, test, baseline) {
    const byKey=Object.fromEntries(test.probes.map(r=>[r.tag,r]));
    const examples=[byKey.stock18,byKey.tile18,byKey.square18];
    const section=put("section",parent,undefined,"panel n-bench-section n-lens-check");
    put("h3",section,"批量渲染鱼眼相机，画面会变形吗？");
    const [standard,bad,fixed]=examples;
    put("p",section,"18 环境直接拼成 5 列 × 4 行时，鱼眼上下边缘出现拉伸。改成两组 3 × 3 后，高位鱼眼相对完整场景的平均深度差从 "+
        bad.head.mm.toFixed(2)+" 毫米降至 "+fixed.head.mm.toFixed(3)+" 毫米。200 条主对照始终独立渲染两路鱼眼。","n-delta");
    const opts=put("div",section,undefined,"n-lens-opts");
    opts.setAttribute("role","group");
    opts.setAttribute("aria-label","切换鱼眼机位");
    const views=["robot_fisheye_head","robot_fisheye_low"];
    const nav=views.map((key,i)=>button(opts,cameras[key],()=>draw(i),i===0));
    const gallery=put("div",section,undefined,"n-lens-gallery");
    const labels=["独立渲染 · 主对照设置","直接拼图 · 已排除","两组方形拼图 · 短测"];
    const blocks=examples.map((r,j)=>{
      const box=put("figure",gallery);
      const link=put("a",box);
      const img=put("img",link);
      img.loading="lazy";
      img.width=img.height=800;
      const caption=put("figcaption",box);
      put("strong",caption,labels[j]);
      const value=put("span",caption);
      return {link,img,value};
    });
    function draw(i) {
      const id=views[i];
      nav.forEach((el,j)=>press(el,i===j));
      blocks.forEach(({link,img,value},j)=>{
        const record=examples[j];
        const item=record[i?"low":"head"];
        link.download="J058-120001-"+id+"-"+record.tag+".jpg";
        link.title="下载原始 JPEG · SHA-256 "+record.sample[id];
        img.src=link.href=record.photos[id];
        img.alt="种子 120001 · "+cameras[id]+" · "+labels[j];
        value.textContent="平均深度差 "+item.mm.toFixed(3)+" mm";
      });
    }
    draw(0);
    put("p",section,"图为同一子场景、相同种子 120001 的 Isaac Sim 原始首帧。点击图片可下载 800 × 800 JPEG。图下数值取该机位全部 18 个环境的首帧平均值，参照单环境完整房间的独立相机。","n-muted");
    const more=put("details",section);
    put("summary",more,"检查渲染用时、显存与运动中的画面差异");
    const renderDelta=fixed.render/standard.render-1;
    const gpuDelta=fixed.peak-standard.peak;
    put("p",more,"18 环境采用方形拼图后，渲染与取图时间"+(renderDelta<0?"减少":"增加")+pct(Math.abs(renderDelta),1)+
      "，峰值显存"+(gpuDelta<0?"减少":"增加")+fmt(Math.abs(gpuDelta))+" MiB。每次只采集 0、40、80 和 120 步的七路 RGB-D，均在 GPU 0。短测只检查投影和资源开销。");
    const arrangement=r=>{
      if (r.variant==="stock")return "独立";
      if (r.tag==="tile18")return "5 × 4 · 已排除";
      const fixed=r.variant==="exact"||r.variant==="direct";
      return (fixed?"七路各 ":"")+r.layout.map(n=>n===1?"1":Math.sqrt(n)+" × "+Math.sqrt(n)).join(" + ")+
        (r.variant==="direct"?" · 关缓存":"");
    };
    makeTable(more,["环境","鱼眼排布","高位深度差 mm","低位深度差 mm","渲染取图 s","短测用时 s","峰值 MiB"],
      test.probes.map(r=>[r.envs,arrangement(r),r.head.mm.toFixed(4),r.low.mm.toFixed(4),r.render.toFixed(2),r.elapsed.toFixed(2),fmt(r.peak)]));
    const stock40=byKey.exact40,uncached=byKey.direct40;
    if(test.stopped&&stock40&&uncached) {
      put("p",more,"单进程开 40 环境时，仅拆分鱼眼的试验预热已达 "+fmt(test.stopped.peak)+" MiB，整卡只剩 "+
        gib(test.stopped.free)+" GiB，已停止。改为七路相机各用 6 × 6 和 2 × 2 两张图后，峰值仍超出预算 "+fmt(stock40.peak-65536)+" MiB。");
      put("p",more,"再关闭直接光照空间缓存，保持每像素 2 个样本。峰值降至 "+fmt(uncached.peak)+
        " MiB。七路入口的 RGB 平均差从 "+stock40.rgb.toFixed(2)+" 降至 "+uncached.rgb.toFixed(2)+
        " / 255，渲染与取图却从 "+stock40.render.toFixed(2)+" 秒增至 "+uncached.render.toFixed(2)+
        " 秒。各次共享负载不同。40 环境主对照采用两个进程和独立鱼眼。","n-muted");
    }
    put("h4",more,"同一物理步，同时读出独立相机与 2 × 2 拼图");
    put("p",more,"另开 4 个环境，按相同控制指令完整运行开门动作。两种光照设置都通过 4 条，逐帧比较同一个相机的两路输出。此处使用 83 个时刻，按两图都有效的像素计算深度差。");
    makeTable(more,["机位","直接光照","图像对","平均深度差 mm","有效深度交并比","平均 RGB 差 / 255"],
      test.motion.map(r=>[cameras[r.camera],r.consistent?"关闭空间缓存，4 样本":"默认，2 样本",r.frames,r.depth_mm.toFixed(4),pct(r.iou,4),r.rgb.toFixed(2)]));
    if (baseline?.length===2&&test.portable?.length===2) {
      put("h4",more,"下载包复跑 · 18 环境的速度和画面亮度");
      put("p",more,"在下载的子场景中，用同一组种子重测四种设置。入口差值覆盖七个机位的 126 对原图，参照同一个独立环境。这里只比较各自的一次短测，机器负载有波动。");
      const archiveTrials=[...baseline,...test.portable];
      makeTable(more,["每路鱼眼","直接光照","入口 RGB 差 / 255","深度差 mm","渲染取图 s","短测用时 s","峰值 GiB"],
        archiveTrials.map((r,i)=>[i<2?"独立":"2 组 3 × 3",r.profile==="stock"?"默认":"关闭缓存，4 样本",r.stats.mean_rgb_mae.toFixed(2),
          r.stats.mean_depth_mae_mm.toFixed(4),r.render.toFixed(2),r.elapsed.toFixed(2),gib(r.peak)]));
    }
    put("p",more,"复核包中的 replay_request.py 支持 --square-fisheye 选项，按环境数将鱼眼分配至尽量少的方形渲染目标。所有试验均使用原始分辨率和 160° 鱼眼标定。","n-muted");
  }
  function benchmark() {
    const source = manifest.benchmark;
    const choices = [source.single, source.modern, source.modernObserved, source.pair, source.control, source.alternate].filter(Boolean);
    const pair = choices.find(x=>x.scope===comparisonScope) || choices[0];
    comparisonScope = pair?.scope;
    const modern = !!pair?.scope?.startsWith("v32");
    const b = {...source, pair, index:pair?.index || source.index};
    if (modern) Object.assign(b, {
      scope:"M02.1.J058 · 机器人打开干燥箱门。完整房间和为新机位单独生成的开门子场景使用同一张共享显卡。",
      tests:pair.tests, maximum:pair.maximum, finished:pair.finished, disclosure:pair.disclosure, evidence:pair.evidence,
      matched:pair.matched, meanReduction:pair.meanReduction, reduction:pair.reduction,
      lenses:null, workcells:source.workcells32, moving:null, lightProbe:null, lighting:null, byCount:null
    });
    const panel = el("native-benchmark");
    panel.replaceChildren();
    const header = put("div", panel, undefined, "n-bench-header");
    put("div", header, "ISAAC SIM 5.1  /  RTX  /  GPU PHYSX", "n-kicker");
    put("h2", header, b.title);
    put("p", header, b.scope);
    put("p", header, modern ?
      "v3.2 七机位 · 鸟瞰 1280 × 1280，两路头部 1280 × 720，两路腕部 1280 × 960，原生双鱼眼 1024 × 1024。七路同步采集 RGB 和径向深度。每个时刻共 8,036,352 个像素。" :
      "v3.1 七机位 · 每环境同步采集五路 1280 × 720 和两路 800 × 800 鱼眼的 RGB 和径向深度。每个时刻共 5,888,000 个像素。","n-muted");
    if (pair) {
      const choose = put("div", header, undefined, "n-actions n-compare-tabs");
      choose.setAttribute("role","group");
      choose.setAttribute("aria-label","选择 200 条采集对照");
      const scopeName = plot => ({v32solo:"v3.2 单进程", v32:"v3.2 子场景双进程", v32observed:"v3.2 含超预算",
        paired:"v3.1 预算内最高", equal:"v3.1 同并发", observed:"v3.1 含超预算"})[plot.scope];
      if (choices.length > 3) choose.classList.add("n-rig-choices");
      for (const option of choices) {
        const title = scopeName(option) + " · " + option.full.envs + " → " + option.subscene.envs;
        if (choices.length === 1) put("strong", choose, title);
        else button(choose, title, () => {
          if (comparisonScope === option.scope) return;
          comparisonScope = option.scope;
          benchmark();
          panel.querySelector(".n-compare-tabs [aria-pressed='true']")?.focus({preventScroll:true});
          save(true);
        }, option === pair).dataset.scope = option.scope;
      }
      if (modern) {
        const emphasis = pair.scope === "v32solo" ? "两侧均用一个进程，子场景减少了重复加载的资源。" :
          pair.scope === "v32observed" ? "两侧各取确实完成 200 条的最多环境数，包含超预算结果。" :
          "按原并发策略，超过 24 个环境后拆成两个进程。";
        put("p",header,emphasis+" 两侧使用同样的 200 组开门初值。不同表格可复用同一批记录，不能相加。","n-muted");
      } else if (source.control) {
        const shared = pair.scope === "equal" ?
          "复用预算内最高并发的完整场景数据。子场景使用同样数量的环境、一个采集进程和相同的 200 个种子，便于比较相同负载下的显存、物理与渲染开销。" :
          "同一批次在不同对照中可重复使用。每张表都核对相同的 200 个种子，切换表格不会新增训练样本。";
        put("p",header,shared,"n-muted");
      }
      const outside = [pair.full,pair.subscene].flatMap((r,i) => r.inBudget ? [] :
        [(i ? "子场景" : "完整场景") + " " + r.envs + " 环境" +
          (r.host_mib > 36864 ? "，主存峰值 " + gib(r.host_mib) + " GiB" : "") +
          (r.peak_mib > 65536 ? "，显存峰值 " + gib(r.peak_mib) + " GiB" : "")]);
      if (outside.length) put("p", header,
        "超预算实测 · " + outside.join("。") + "。本组展示实际用时，不计入预算内并发。" +
        (choices.length === 1 ? "尚无两侧都符合预算的 200 条对照。" : ""),"n-budget-alert");
      else put("p",header,"两侧均完成 200 条，全程测得的显存和主存峰值符合预设的 64 GiB 与 36 GiB 预算。","n-muted");
    }
    const grid = put("div", header, undefined, "n-bench-grid");
    function summary(label, value, note) {
      const card = put("div", grid);
      put("span", card, label);
      put("strong", card, value);
      put("span", card, note);
    }
    if (b.pair) {
      const a = b.pair.full, c = b.pair.subscene;
      const speed = a.wall_s / c.wall_s;
      summary("实采时间比", speed.toFixed(2) + "×", "完整场景用时 ÷ 子场景用时");
      summary("子场景采集 200 条", hms(c.wall_s), "完整场景 " + hms(a.wall_s));
      summary("并行环境数", a.envs + " → " + c.envs, pair.scope === "equal" ? "两侧都用一个进程" : "两侧分别使用实测并发");
      if(pair.scope==="equal") summary("本组峰值显存降幅",pct(1-c.peak_mib/a.peak_mib,2),
        gib(a.peak_mib)+" → "+gib(c.peak_mib)+" GiB");
      else if(b.workcells) summary("子场景平均峰值显存降幅",pct(b.workcells.overall.peak,2),b.workcells.overall.count+" 个场景 · 两侧均开 6 个环境");
      else summary("同并发峰值显存降幅", pct(b.reduction,2), b.matched.length + " 组配对的算术平均");
      const timing = put("section", panel, undefined, "panel n-bench-section");
      put("h3", timing, "两批真实采集 · 各 200 条");
      const rows = [a,c].map((r, i) => [i ? "子场景" : "完整场景", r.envs, r.workers, r.waves,
        hms(r.wall_s), hms(r.process_wall), (3600 * r.episodes / r.wall_s).toFixed(2), gib(r.peak_mib),
        gib(r.host_mib), r.success + " / " + r.episodes]);
      makeTable(timing, ["场景","并行环境","进程","批次","采集用时","含启动退出","条 / 小时","峰值显存 GiB","主存 GiB","验收通过"], rows);
      const plot = put("div", timing, undefined, "n-wall");
      for (const r of [a,c]) {
        const line = put("div", plot);
        put("span", line, r === a ? "完整场景" : "子场景");
        const lane = put("div", line, undefined, "n-track");
        put("i", lane).style.width = (100 * r.wall_s / Math.max(a.wall_s, c.wall_s)) + "%";
        put("strong", line, hms(r.wall_s));
      }
      const delta = a.wall_s - c.wall_s;
      const withStart = a.process_wall - c.process_wall;
      const timeDelta = (s,total) => Math.abs(s)<.5 ? "相差不到一秒" :
        (s>0 ? "节省 " : "多用 ") + hms(Math.abs(s)) + "（" + pct(Math.abs(s)/total) + "）";
      put("p", timing, "采集同样的 200 条，子场景" + timeDelta(delta,a.wall_s) +
        "。计入启动、预热和退出后，子场景" + timeDelta(withStart,a.process_wall) + "。时间格式为时、分、秒。","n-delta");
      put("p", timing, b.pair.method);
      put("p", timing, b.pair.outcome);
      if (modern) put("p",timing,"部分运行使用经过逐文件校验的本地材质与扩展缓存。缓存状态和共享机器负载会影响启动耗时。两侧从复位到写盘的采集计时单独列出。","n-muted");
      if (a.schedule && c.schedule) progressTable(timing,b.pair);
      const phases = put("details", timing);
      put("summary", phases, "查看各进程耗时与实际写盘量");
      makeTable(phases, ["采集进程","完整轨迹","渲染和回读","控制和物理","等待写盘","重置","该进程用时"],
        [a,c].flatMap((row,i) => row.phases.map((w,j) => [(i ? "子场景" : "完整场景") + " " + (j+1), w.episodes,
          hms(w.render_read),hms(w.simulate),hms(w.write_wait),hms(w.reset),hms(w.elapsed)])));
      put("p", phases, "编码与写盘和仿真并行，等待写盘仅统计采集线程的阻塞时间。多个进程的耗时有重叠，总用时从最早开始计至最晚结束。");
      makeTable(phases, ["场景","有效七路时刻","含尾批空位的渲染数","数据量 GiB","有效七路时刻 / 秒"],
        [a,c].map((row,i) => [i ? "子场景" : "完整场景",fmt(row.groups),fmt(row.rendered_groups),
          (row.bytes / 2 ** 30).toFixed(2),(row.groups / row.wall_s).toFixed(2)]));
      if (a.schedule && c.schedule) {
        const active = put("details", timing);
        put("summary", active, "查看并发重叠、尾批和共享负载");
        makeTable(active, ["场景","实测同时运行","平均有效环境","满并发时长","满并发占比","验收通过 / 小时"],
          [a,c].map((r,i) => [i ? "子场景" : "完整场景", r.schedule.maxActive,r.schedule.meanActive.toFixed(2),
              hms(r.schedule.full_s),pct(r.schedule.full_s / r.wall_s), (3600 * r.success / r.wall_s).toFixed(2)]));
        const end = Math.max(a.wall_s,c.wall_s);
        for (const [r,name] of [[a,"完整场景"],[c,"子场景"]]) {
          for (let j=1;j<=r.workers;j++) {
            const strip = put("div",active,undefined,"n-activity");
            put("span",strip,name+" "+j);
            const lane = put("div",strip);
            for (const w of r.schedule.waves.filter(t=>t.worker===j)) {
              const rect = put("span",lane,w.seconds / end > .052 ? String(w.active) : "");
              rect.title = "第 " + w.wave + " 批，实采 " + w.active + " / " + w.capacity +
                " 条，" + hms(w.start) + " 至 " + hms(w.end);
              rect.setAttribute("aria-label",rect.title);
              rect.classList.toggle("tail",w.active < w.capacity);
              rect.style.left = (100*w.start/end) + "%";
              rect.style.width = (100*w.seconds/end) + "%";
            }
          }
        }
        put("p",active,"每行一个采集进程。横轴从各批测试开始时对齐，使用同一时间尺度。色块宽度代表单批时长，数字为实际轨迹条数。斜纹表示尾批有空位。按从复位到写盘结束的区间交集统计并发，空位只计渲染开销。");
        if (a.monitor?.hostHeadroom && c.monitor?.hostHeadroom) {
          makeTable(active, ["场景","进程显存峰值 GiB","其他显存中位 GiB","最低主存余量 GiB","CPU 等待比例中位","采集期显存样本","采样间隔中位 / 最长"],
            [a,c].map((r,i) => [i ? "子场景" : "完整场景", gib(r.active_mib),gib(r.monitor.outside_mib.median),
              gib(r.monitor.hostHeadroom.low),pct(r.monitor.hostCpuStall.median/100),fmt(r.monitor.sampleCount),
              r.monitor.gap_s.median.toFixed(2)+" / "+r.monitor.gap_s.high.toFixed(2)+" s"]));
          put("p",active,"此表的显存只看采集期。其他显存由整卡已用量减去本次所有采集进程用量，包含驱动与其他任务。主存余量和 CPU 等待取进程全程的共享容器指标，分别为可用加不活跃文件缓存，以及 10 秒 CPU 全阻塞比例。显存使用 NVML 定时采样，驱动繁忙时可能漏掉瞬时峰值。");
        }
      }
      if (a.entry && c.entry) {
        put("p",timing,"画面复核 · 并发时部分视角亮度低于单环境。下方可直接查看两侧未调色的首帧。计时和结果统计包含这些轨迹。","n-muted");
        const startProof = put("details",timing);
        put("summary",startProof,"独立相机复核 · 每条轨迹的首帧，共 " + fmt(a.entry.count+c.entry.count) + " 对图像");
        put("p",startProof,"以完整房间单环境、七个独立相机在源轨迹第 34,148 步渲染的原始数组为基准。逐一核对各并发环境复位后、执行首条动作前的画面。深度统一为毫米。");
        makeTable(startProof,["场景","图像对","平均深度差 mm","最差单图平均差 mm","最低有效深度交并比","RGB 平均差 / 255"],
          [a,c].map(({entry:m},i)=>[i?"子场景":"完整场景",fmt(m.count),m.mean_depth_mae_mm.toFixed(3),
            m.max_depth_mae_mm.toFixed(3),pct(m.min_valid_iou,4),m.mean_rgb_mae.toFixed(2)]));
        if (b.lighting?.length) {
          const optics=put("details",startProof);
          put("summary",optics,"排查并发画面偏暗 · 同一相机同时输出两张图");
          put("p",optics,"另开 4 个静止环境，每个环境的 5 个针孔相机同时用独立画面和拼图画面渲染。下表比较同一次更新中这两路输出。每行有 20 对原图。两台鱼眼仍独立渲染。");
          const modes={stock:"默认",no_spatial_cache:"关缓存",per_pixel:"关缓存并增采样",restored:"恢复默认"};
          makeTable(optics,["场景","RTX 直接光照","每像素样本","两路 RGB 差 / 255","两路深度差 mm","拼图与单环境 RGB 差 / 255"],
            b.lighting.map(r=>[r.mode==="full"?"完整场景":"子场景",modes[r.variant],r.samples,r.pinhole.toFixed(2),
              r.radial.toFixed(3),r.tiled.toFixed(2)]));
          put("p",optics,"差值为平均绝对差。这里只改变 RTX 的空间光照缓存和采样数，静止画面无法预测运动中的表现或吞吐量。200 条批次保留默认值。复核包 photometry 目录附未调色的前视 PNG。","n-muted");
        }
        if (b.moving?.length===2) {
          const trial=put("details",startProof,undefined,"n-lighting-motion");
          put("summary",trial,"开门时复测 · 两种直接光照设置");
          put("p",trial,"在子场景另开 4 个环境。每种设置都运行 4 条完整轨迹，按相同指令和种子配对。5 路针孔相机同时输出独立和拼图画面，统计 83 个七机位时刻，2 路鱼眼保持独立。");
          const labels=["默认 · 缓存开启，2 样本","关闭空间缓存，4 样本"];
          makeTable(trial,["RTX 直接光照","开门通过","图像对","平均 RGB 差 / 255","最大单图差 / 255","平均深度差 mm"],
            b.moving.map((r,i)=>[labels[i],r.success+" / 4",fmt(r.n),r.rgb.toFixed(2),r.maximum.toFixed(2),r.radial.toFixed(4)]));
          put("p",trial,"同一相机两种输出之间的差异，按全部机位、环境和时刻等权计算。下图取第 10 秒第二个环境的头部前视，点击下载原始 PNG。");
          const gallery=put("div",trial,undefined,"n-native-lights");
          trial.addEventListener("toggle",()=>{
            if(!trial.open || gallery.childElementCount) return;
            b.moving.forEach((r,j)=>{
              for(const product of ["single","tiled"]){
                const item=put("figure",gallery);
                const title=labels[j]+(product==="single"?" · 独立":" · 拼图");
                const a=file(item,"",r[product]);
                const img=put("img",a);
                img.alt=title; img.src=r[product];
                a.download="J058-"+r.profile+"-"+product+"-1200.png";
                put("figcaption",item,title);
              }
            });
          });
          if (b.lightProbe?.length===2) {
            put("p",trial,"另用下载包启动 18 环境短测，关闭额外的诊断输出。每组核对启动时 126 路图像与单环境参照，再计时 120 步、4 次七路采样，未推进至开门结束。");
            makeTable(trial,["光照设置","入口 RGB 差 / 255","深度差 mm","渲染取图 s","短测用时 s","峰值 GiB"],
              b.lightProbe.map((r,i)=>[labels[i],r.stats.mean_rgb_mae.toFixed(2),r.stats.mean_depth_mae_mm.toFixed(4),r.render.toFixed(2),r.elapsed.toFixed(2),gib(r.peak)]));
            put("p",trial,"本次短测中增加采样后，入口颜色更接近单环境参照，渲染取图用时增加。共享机器上的短测未验证整批速度。");
          }
          put("p",trial,"复核包中的单进程采集命令可加 --consistent-lighting 另行测试。该设置未用于 200 条主对照。下面的原始首帧仍保留当时的光照。","n-muted");
        }
        if (pair.entries?.length) startProof.addEventListener("toggle",()=>{
          if (startProof.open && !startProof.querySelector(".n-entries")) entryComparison(startProof,b,pair);
        });
      }
      const pix = b.pair.pixels;
      if (pix) {
        const diff = put("details", timing);
        put("summary", diff, "核对 200 对轨迹在操作过程中的七路画面");
        put("p", diff, "从复位到松手后读回，每对轨迹全程比较 " + pix.times.length +
          " 个时刻的全部七路原尺寸 RGB 和径向深度，共 " + fmt(pix.overall.n) +
          " 对图像。先逐图计算，再按图等权平均。");
        makeTable(diff, ["机位","图像对","RGB 平均绝对差 / 255","深度平均绝对差 mm","深度差超过 5 cm","有效深度交并比","相机位置差 mm"],
          Object.entries(cameras).map(([k,title]) => {
            const r = pix.by_camera[k];
            return [title,fmt(r.n),r.rgb_mae.mean.toFixed(2),r.depth_mae_mm.mean.toFixed(3),pct(r.bad50.mean,4),
              pct(r.valid_iou.mean,3),r.pose_mm.mean.toFixed(3)];
          }));
        if (pair.imageCases?.length) rankedFrames(diff,b);
        const every = put("details",diff);
        put("summary",every,"按时刻核对全部 " + pix.times.length + " 组画面差异");
        makeTable(every,["仿真时间","物理步","图像对","平均 RGB 差 / 255","平均深度差 mm","深度差超过 5 cm","相机位移差 mm"],
          pix.times.map(t=>{
            const m = pix.by_step[t];
            return [(t/120).toFixed(2)+" s",t,fmt(m.n),m.rgb_mae.mean.toFixed(2),m.depth_mae_mm.mean.toFixed(3),
              pct(m.bad50.mean,4),m.pose_mm.mean.toFixed(3)];
          }));
        put("p", diff, "深度误差只计算两侧都有效的像素。相机位置已扣除环境平移。两边独立执行物理求解，这组差异包含实际动作偏差。单独检查裁剪造成的误差，可在子任务采集页选取原轨迹重渲染。");
        put("p", diff, "对全部 120 Hz 物理状态逐步核对，箱门角度平均绝对差为 " +
          pix.physical.angle_mae_deg.mean.toFixed(4) + "°，最大差为 " + pix.physical.angle_max_deg.maximum.toFixed(4) + "°。");
      }
      const linkbox = put("div", timing, undefined, "n-actions");
      const sample = pair.trials.find(r => r.take);
      button(linkbox, "看同种子的原生视频", () => sample ? ui.trial(b.profile, b.task, sample.take, b.pair.rig) :
        frontPlayer(pair.trials[0], b), undefined, "n-action");
      file(linkbox, "下载验收报告与采集器", b.evidence);
      file(linkbox, "下载两批轨迹索引", b.index);
    } else {
      summary("同并发显存降幅", pct(b.reduction), b.matched.length + " 组配对的算术平均");
      put("p", header, "完整批次仍在验证中。此处只统计已结束的并发测试。");
    }
    if (b.workcells) {
      memoryTable(panel,b.workcells);
      if (modern && pair && source.workcells32) {
        const doorGroup=source.workcells32.rows.find(r=>r.members.includes("M02.1.J058"));
        const door=manifest.profiles.solgel_limn2o4.executions["M02.1.J058"];
        const same=door.group32 || door.alternate;
        if (doorGroup && same) {
          const anchor=panel.querySelector(".n-all-memory");
          const text=put("p",anchor,"干燥箱门的显存普查使用 "+doorGroup.members.length+" 个任务共用的子场景，共 "+
            fmt(same.stats.retained.visual)+" 件可见几何。200 条长测采用开门专用模型，保留 "+
            fmt(door.alternate.stats.retained.visual)+" 件。两种结果分开统计。");
          const hash=new URLSearchParams({experiment:"solgel_limn2o4",execution:"M02.1.J058",panel:"capture",
                                         rig:"3.2",variant:"group",source:"replay",inspect:"3d",layer:"both"});
          const view=file(text," 查看共用工位 3D ↗",location.pathname+"#"+hash);
          view.target="_blank";view.rel="noopener";
        }
      }
    }
    if (b.lenses) lensTrial(panel,b.lenses,b.lightProbe);
    const settings = put("section", panel, undefined, "panel n-bench-section");
    put("h3", settings, "开门及双杯倾倒 · 相同并发下的显存");
    makeTable(settings, ["任务","并行环境","每环境物理步","七路帧组 / 侧","完整峰值 GiB","子场景峰值 GiB","节省 GiB","降幅"],
      b.matched.map(m => [m.label, m.envs, fmt(m.steps),fmt(m.groups),gib(m.full),gib(m.trim),gib(m.full - m.trim),pct(1 - m.trim / m.full)]));
    put("p", settings, b.memoryMethod);
    if (b.byCount?.length) {
      makeTable(settings, ["并行环境","同配置对照组数","平均峰值降幅","采集期平均显存降幅"],
        b.byCount.map(r=>[r.envs,r.count,pct(r.peak,2),pct(r.mean,2)]));
      put("p",settings,"每行只合并并发相同的组。短测、单条完整动作和 200 条连续采集的时长不同。时间以实际完成 200 条的批次为准。","n-muted");
    }
    if (b.matched.every(m => m.active?.length === 2)) {
      const observed = put("details", settings);
      put("summary", observed, "采集期间平均显存下降 " + pct(b.meanReduction, 2) + " · 查看时间加权明细");
      makeTable(observed, ["任务","并发","完整均值 GiB","子场景均值 GiB","降幅","采样点数（完整 / 子）","最大采样间隔（秒）"],
        b.matched.map(m => {
          const [full, trim] = m.active;
          return [m.label, m.envs, gib(full.mean_mib), gib(trim.mean_mib), pct(m.meanSaving, 2),
            fmt(full.samples) + " / " + fmt(trim.samples),full.max_gap_s.toFixed(2) + " / " + trim.max_gap_s.toFixed(2)];
        }));
      put("p", observed, "主表给出包含启动和预热的进程显存峰值。此表只取采集期，自首个有效读数至最后一个读数，对相邻两点的平均显存按其时间间隔加权。每组先计算降幅，再对各组等权平均。采样间隔受驱动和共享负载影响。");
    }
    for (const matched of b.matched.filter(x => x.breakdown)) {
      const detail = put("details", settings, undefined, "n-compare-cost");
      const [left,right] = matched.breakdown;
      put("summary",detail, matched.label + " · 同为 " + matched.envs + " 环境时，物理和渲染分别用时多少");
      const codes = ["simulate", "render", "wait", "other"];
      const titles = ["控制、物理和读回","渲染与取图","等候写盘","复位与其他"];
      const legend = put("div", detail, undefined, "n-time-legend");
      const maximum = Math.max(left.total,right.total);
      titles.forEach((s,i) => put("span",legend,s).dataset.metric = codes[i]);
      for (const [sample, label] of [[left,"完整场景"],[right,"子场景"]]) {
        const line = put("div", detail, undefined, "n-cost-row");
        put("span",line,label);
        const track = put("div",line,undefined,"n-cost-track");
        for (const [i,key] of codes.entries()) {
          const span = put("span",track);
          span.style.width = 100 * sample[key] / maximum + "%";
          span.dataset.metric = key;
          span.title = titles[i] + " " + sample[key].toFixed(2) + " s";
        }
        put("span",line,sample.total.toFixed(2)+" s");
      }
      const toSeconds = key => [left[key].toFixed(2),right[key].toFixed(2),
        (left[key]/right[key]).toFixed(2)+"×"];
      makeTable(detail,["阶段","完整场景 s","子场景 s","完整 ÷ 子场景"],
        [...titles.map((label,i) => [label,...toSeconds(codes[i])]),
        ["采集合计",...toSeconds("total")],["启动、预热与退出",...toSeconds("cold")]]);
      const length = matched.campaign ? "两侧各采 200 条，每条 2,460 个物理步，保留 83 个七路时刻。" : "两侧都推进 120 个物理步，每环境保存 4 组七路数据。";
      put("p",detail,length+"渲染与取图包括相机位姿更新、RTX 和主机读回。图像编码与仿真重叠，写盘栏只统计等待和提交。共享机器的其他作业会影响耗时。");
      makeTable(detail,["峰值显存","完整场景 GiB","子场景 GiB","降幅"],[
        ["预热前","setup"],["七路预热","warm"],["实际采集","capture"]].map(([label,k]) =>
          [label,gib(left.memory[k]),gib(right.memory[k]),pct(1-right.memory[k]/left.memory[k])]));
      put("p",detail,"峰值按采样时所在的阶段统计。预热包含首次渲染、材质和传感器缓冲分配，阶段之间不能相加。");
    }
    if (b.matched.every(m => m.cpuGeometry)) {
      const detail = put("details", settings);
      put("summary", detail, "物理计算中的 CPU 回退");
      const rows = b.matched.map(r => [r.label, r.envs, r.cpuGeometry[0], r.cpuGeometry[1]]);
      if (b.pair && b.pair.scope!=="equal") rows.push(["开门 · 两批 200 条", b.pair.full.envs + " / " + b.pair.subscene.envs,
        b.pair.full.cpuGeometry, b.pair.subscene.cpuGeometry]);
      makeTable(detail, ["任务","并发","完整场景回退路径","子场景回退路径"],rows);
      put("p", detail, "两侧使用 GPU PhysX。部分凸网格不支持 GPU，PhysX 会为这些形状使用 CPU。这里按环境内对象路径去重。开门逐环境核对，倾倒通过 PhysX 复制环境，烘焙日志只列源环境。原始记录见复核包 cpu-convex.json。回退数不能直接换算为节省的时间。");
    }
    const capacity = put("section", panel, undefined, "panel n-bench-section");
    put("h3", capacity, "并发边界与实际资源限制");
    put("p", capacity, b.bound);
    if (b.maximum) {
      const rows = [["短测 · 预算内","inBudget"],["短测 · 含超预算","observed"],
        ["200 条 · 预算内","sustained"],["200 条 · 含超预算","completed"]];
      makeTable(capacity, ["已验证的最高并发","完整场景","子场景"], rows.map(([label,key]) =>
        [label, ...["full","subscene"].map(k=>b.maximum[k][key] ? b.maximum[k][key] + " 环境" : "未验证")]));
      put("p", capacity, "短测只检查并发、资源和七路输出。200 条要求采集到松手后的最终状态，并逐条解码。超预算或启动失败的配置不能算作预算内并发。","n-muted");
    }
    if (b.finished?.length) {
      put("h4", capacity, "持续采集 · 每组 200 条");
      const valid = b.finished.filter(row=>row.mode==="subscene" && row.inBudget && row.success===200);
      if(valid.length>1){
        const best=[...valid].sort((x,y)=>x.wall_s-y.wall_s)[0];
        const cold=[...valid].sort((x,y)=>x.process_wall-y.process_wall)[0];
        put("p",capacity,"在预算内且 200 条全部通过的子场景配置中，采集最快的一组为 "+best.envs+" 环境，用时 "+
          hms(best.wall_s)+"。计入启动、预热和退出后，最快的是 "+cold.envs+" 环境，用时 "+hms(cold.process_wall)+
          "。只比较本次已测配置。");
      }
      makeTable(capacity, ["场景","并行环境","进程分配","峰值显存 GiB","主存峰值 GiB","采集用时","含启动退出","通过","资源预算"],
        [...b.finished].sort((x,y) => x.mode.localeCompare(y.mode) || x.envs-y.envs).map(r => [
          sideLabel(r.mode),r.envs,r.layout.join(" + "),gib(r.peak_mib),gib(r.host_mib),hms(r.wall_s),
          hms(r.process_wall),r.success+" / "+r.episodes,r.inBudget ? "符合" : r.verdict]));
      put("h4", capacity, "短测与未完成的尝试");
    }
    makeTable(capacity, ["场景","并行环境","进程分配","峰值显存 GiB","主存峰值 GiB","七路帧组","结果"],
      b.tests.filter(r=>r.short!==false).map(r => [sideLabel(r.mode), r.envs, r.layout.join(" + "),
        r.peak_mib ? gib(r.peak_mib) : "—", r.host_mib ? gib(r.host_mib) : "—", fmt(r.groups), r.verdict]));
    put("p", capacity, b.disclosure);
    file(capacity, "查看七机位数据规范 ↗", "/ominilab-status/datasets.html#inputs");
    if (b.pair?.trials?.length) {
      const inspect = put("section", panel, undefined, "panel n-bench-section");
      put("h3", inspect, "逐条核对");
      put("p", inspect, "点击种子查看两次独立采集的前视录像。每一对使用相同的种子和关节位置目标。底盘速度由实时位姿反馈决定。门角和接触读数均来自求解器。");
      put("p", inspect, "200 个种子从同一开门入口出发，通过两项关节角偏置（±0.012、±0.018 rad）和夹指位置偏置（±0.25 mm）改变控制序列。每侧核对 200 份互不重复的位置指令，跨场景逐对匹配。此处验证同一任务的采集效率，未测试不同房间和物体布局。","n-muted");
      const controls = put("div", inspect, undefined, "n-actions");
      const exportPairs=button(controls,"导出 200 对结果 CSV ↓",()=>{
        const axes=["种子","完整批次","子场景批次","完整并行数","子场景并行数","完整终态角度_deg","子场景终态角度_deg",
          "完整连续抓握步数","子场景连续抓握步数","完整通过","子场景通过","位置指令_SHA256","完整轨迹_SHA256","子场景轨迹_SHA256",
          "完整场景_ZIP","子场景_ZIP"];
        const rows=b.pair.trials.map(r=>[r.seed,b.pair.full.tag,b.pair.subscene.tag,b.pair.full.envs,b.pair.subscene.envs,
          ...r.angles,...r.grips,...r.outcomes,r.command,...r.digests,...r.files]);
        saveCSV(controls,[axes,...rows],b.pair.scope+"-episodes.csv");
      },undefined,"n-link n-export-pairs");
      exportPairs.disabled=!b.pair.trials.every(r=>r.files?.length===2&&r.digests?.length===2);
      const input = put("input", controls);
      input.type = "search";
      input.placeholder = "按种子筛选";
      input.setAttribute("aria-label","按种子筛选");
      const filter = put("select", controls);
      filter.setAttribute("aria-label","筛选验收结果");
      for (const [id, text] of [["all","全部记录"], ["failed","存在未通过项"], ["video","可切换七机位"]]) put("option", filter, text).value = id;
      const body = makeTable(inspect, ["种子","完整门角","子场景门角","绝对差","双指接触步数","结果","原始数据"], []);
      const footer = put("div", inspect, undefined, "n-actions");
      let index = 0;
      function display() {
        const choice = b.pair.trials.filter(r => String(r.seed).includes(input.value.trim()) &&
          (filter.value === "all" || (filter.value === "failed" ? !r.ok : r.take)));
        const start = 12 * index;
        body.replaceChildren();
        for (const row of choice.slice(start, start + 12)) {
          const tr = put("tr", body);
          const cell = put("td", tr);
          if (row.front) button(cell, row.seed + " ▶", () => frontPlayer(row, b), undefined, "n-link");
          else if (row.take) button(cell, row.seed + " ▶", () => ui.trial(b.profile, b.task, row.take, b.pair.rig), undefined, "n-link");
          else cell.textContent = row.seed;
          for (const x of row.angles) put("td", tr, x.toFixed(3) + "°");
          put("td", tr, Math.abs(row.angles[0] - row.angles[1]).toFixed(3) + "°");
          put("td", tr, row.grips.join(" / "));
          put("td", tr, row.ok ? "两侧通过" : "需复核", row.ok ? "n-pass" : "n-attention");
          const links = put("td", tr);
          if (row.files?.length) {
            file(links, "完整", row.files[0]);
            file(links, "子场景", row.files[1]);
          } else file(links, "查索引", b.index);
        }
        footer.replaceChildren();
        put("span", footer, choice.length ? (start + 1) + "–" + Math.min(start + 12, choice.length) + " / " + choice.length : "无符合条件的记录");
        button(footer, "上一页", () => { index--; display(); }).disabled = index === 0;
        button(footer, "下一页", () => { index++; display(); }).disabled = start + 12 >= choice.length;
      }
      filter.onchange = input.oninput = () => { index = 0; display(); };
      display();
    }
  }

  // The native lab recording is segmented at the true experiment boundaries.
  // Seeking and chapter transitions use the global source clock.
  function chapter(scope, ix) {
    if (!profile?.chapters || overview === "archive") return null;
    let id = scope;
    if (id === "all") id = pack.tasks.find(t => ix >= t.start && ix < t.start + t.count)?.scene || item.scenes[0].id;
    const entry = profile.chapters[id];
    const recording = entry?.[overview];
    if (!recording) return null;
    return { id, ...entry, clip: recording, url: mediaUrl(recording), axis: overview };
  }
  // Link to a reference recording only. A fresh physics trial may follow
  // a different motion even if it uses the same scenario and random seed.
  let relatedScene = null, relatedRoutes = [], stamp = null;
  function nearestIndex(values, tick) {
    return values.reduce((best,t,j) => Math.abs(t-tick)<Math.abs(values[best]-tick) ? j : best,0);
  }
  function parentPosition(execution, sample, tick) {
    if (!profile) return null;
    for (const [id, part] of Object.entries(profile.chapters)) {
      const shots = [sample, ...execution.replay].filter(t => t.sourceArchive===part.source);
      const actions = part.actions.map(([key, member]) => execution.model.tasks.includes(key) &&
          shots.some(t => t.sourceMember===member));
      if (!actions.some(Boolean)) continue;
      let at=-1;
      part.clock.forEach(([t,k],j) => {
        if (actions[k] && (at<0 || Math.abs(t-tick)<Math.abs(part.clock[at][0]-tick))) at=j;
      });
      if (at>=0) return {id, seconds:part.start+at/part.fps};
    }
    return null;
  }
  function clearRelated() {
    const links=el("rtx-related");
    links.hidden=true;
    links.replaceChildren();
    relatedScene=null;
    relatedRoutes=[];
  }
  function related(part, seconds) {
    const box=el("rtx-related");
    if (!part?.clock) { box.hidden=true; stamp=null; return; }
    const index=Math.max(0, Math.min(part.clock.length-1,Math.floor((seconds-part.start)*part.fps+.0001)));
    stamp={id:part.id,index};
    if (relatedScene!==part.id) {
      relatedScene=part.id;
      box.replaceChildren();
      relatedRoutes=[];
      put("span",box,"本阶段子任务");
      for (const [id,task] of Object.entries(models)) {
        const choices=task.replay.filter(r=>r.sourceArchive===part.source &&
          part.actions.some(([key,member])=>task.model.tasks.includes(key) && r.sourceMember===member));
        if (!choices.length) continue;
        const route={id,task,choices};
        const b=button(box,compact(id)+" ↗",()=>ui.captureFromStage(id,route.take.key,route.at),false);
        b.dataset.related=id;
        b.title=id+" · "+taskTitles.get(id)+" · 打开子场景七机位回放";
        route.button=b;
        relatedRoutes.push(route);
      }
      put("span",box,"","n-action-tick");
    }
    box.hidden=!relatedRoutes.length;
    if (box.hidden) return;
    const [tick,k]=part.clock[index];
    const [key,member]=part.actions[k];
    let linked="";
    for (const route of relatedRoutes) {
      const matches=route.task.model.tasks.includes(key) && route.choices.some(t=>t.sourceMember===member);
      const choices=matches ? route.choices.filter(t=>t.sourceMember===member) : route.choices;
      const source=choices.filter(t=>t.sourceId===key || t.key===key);
      const gap=route.task.opticalGap;
      const blocked=matches && gap && gap.sources.includes(key) && tick>gap.valid_until && tick<gap.valid_again;
      const pool=source.length && !blocked ? source : choices;
      const distance=t=>Math.max(0,t.ticks[0]-tick,tick-t.ticks.at(-1));
      route.take=matches ? pool.reduce((a,b)=>distance(a)<=distance(b)?a:b) : pool[0];
      route.at=matches ? nearestIndex(route.take.ticks,tick) : 0;
      press(route.button,matches);
      if (matches) {
        linked=compact(route.id)+(blocked?" · 七路缺帧，定位至最近有效帧":"");
      }
    }
    box.lastElementChild.textContent=linked ? key+" · tick "+tick+" → "+linked : "选择任务查看子场景";
  }
  function movieUI(mode, scope, current, seconds = 0) {
    const visible = !!profile && mode === "video" && page === "workflow";
    const all = visible && scope === "all" && !!current;
    el("rtx-switch").hidden = !visible;
    el("rtx-position").hidden = !all;
    related(visible ? current : null, seconds);
    if (!visible) return;
    const b = el("rtx-switch").querySelector(".native-source");
    b.textContent = current ? "Isaac Sim · RTX" : "历史预览";
    for (const option of el("rtx-switch").querySelectorAll("button"))
      press(option, overview === option.dataset.rtx);
    const order = item.scenes.findIndex(s => s.id === current?.id);
    el("rtx-chapter").textContent = current ? (order + 1) + " / " + item.scenes.length : "";
    if (!all) return;
    const end = profile.duration;
    el("rtx-time").value = hms(seconds) + " / " + hms(end);
    el("rtx-seek").max = end;
    el("rtx-seek").value = seconds;
    el("rtx-prev").disabled = order < 1;
    el("rtx-next").disabled = order === item.scenes.length - 1;
  }
  for (const b of el("rtx-switch").querySelectorAll("button")) b.onclick = () => {
    if (overview === b.dataset.rtx) return;
    overview = b.dataset.rtx;
    ui.switchChapter();
    save(true);
  };
  el("rtx-seek").oninput = () => ui.seekOverview(Number(el("rtx-seek").value));
  el("rtx-seek").onchange = () => save();
  el("rtx-prev").onclick = () => ui.adjacent(-1);
  el("rtx-next").onclick = () => ui.adjacent(1);
  return {
    data, open, bindPlan, render, chapter, movieUI, writeUrl, setPage, parentPosition,
    get enabled() { return !!profile; },
    get feature() { return profile?.featured; },
    get activePage() { return page; },
    get proof() { return release; },
    get time() { return { selected, frame, execution }; },
    debugScope() {
      if (!execution || !selected) return;
      if (view === "world" && selectSide === "subscene") return;
      if (view !== "world") previousSide = selectSide;
      view = "world";
      selectSide = "subscene";
      selectUI();
      loadPlayer(false);
      save(true);
    },
    poster(id) { return profile?.chapters?.[id]?.inspection?.poster; },
    isMeasured(id) { return !!models[id]; }
  };
};
