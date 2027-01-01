/* Discovery-only library. Protected data are supplied by secure.js, never embedded in this module. */
(function () {
  "use strict";
  const root = document.getElementById("research-library");
  if (!root) return;
  const box = root.querySelector(".ol-workspace"), data = window.OMINILAB_LIBRARY;
  if (!data || data.schema !== "ominilab.research-site/1" || data.execution_allowed !== false ||
      data.training_admitted !== false || data.native_accepted !== false || !Array.isArray(data.records)) {
    box.textContent = "资料暂时无法加载。请检查站点版本与访问权限。";
    return;
  }
  const el = (tag, cls, content) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (content != null) n.textContent = String(content);
    return n;
  };
  function button(text, fn, cls) {
    const n = el("button", cls || "ol-button", text);
    n.type = "button";
    n.addEventListener("click", fn);
    return n;
  }
  const sources = {
    "shared": "OminiLab 共享库", "safelab-gallery": "SafeLab", "chemlab-assets": "ChemLab 模型",
    "chemlab-rooms": "ChemLab 实验室", "chemlab-v2": "ChemLab 2.0", "labatlas": "LabAtlas", "labdojo": "LabDojo",
    "labreplica": "LabReplica", "autobio": "AutoBio", "site": "站内存档"
  };
  const kinds = {instrument:"仪器", tool:"工具", labware:"实验用具", model:"模型", proxy:"简化件",
    part:"零部件", accessory:"附件", shared:"共享版本", reference:"目录线索", room:"房间",
    scene:"初始场景", "site-scene":"站内场景", "site-model":"站内器材", robot:"机器人", furniture:"家具"};
  const statuses = {LICENSE_REVIEW:"待核授权", REFERENCE_ONLY:"仅作参考", NEEDS_REPAIR:"待修复",
    CHECK_REQUIRED:"依赖待核", SITE_REFERENCE:"站内存档", INTERNAL_REFERENCE:"内部资料",
    DISCOVERY_ONLY:"候选来源", NO_EXACT_CANDIDATE:"未精确匹配", CANDIDATES_UNBOUND:"有候选 · 未绑定", PARTIAL:"部分匹配"};
  const states = {assets:"器材与零件", scenes:"房间与场景", gaps:"计划缺件"};
  const count = n => Number(n).toLocaleString("zh-CN");
  const norm = v => String(v || "").normalize("NFKC").toLowerCase().trim().replace(/^missing:\s*/, "")
    .replace(/[\s_-]+|(?<!\d)\.|\.(?!\d)/g, "").replace(/ß/g, "ss").replace(/ς/g, "σ");
  const db = new Map(data.records.map(r => [r.id, r]));
  const variants = new Map();
  for (const row of db.values()) {
    if (!row.labware || !row.parent) continue;
    if (!variants.has(row.parent)) variants.set(row.parent, []);
    variants.get(row.parent).push(row);
  }
  const query = new URL(location.href).searchParams;
  const pageSize = 7;
  const allGaps = data.gaps.reduce((n, r) => n + r.count, 0);
  const matched = data.gaps.filter(r => r.status === "CANDIDATES_UNBOUND").reduce((n,r) => n + r.count, 0);
  const tabs = new Map();
  const wanted = db.get(query.get("lib-record"));
  const fresh = new Set(data.intake.admitted), added = new Set(data.intake.added);
  // Source review and CPU admission are separate releases. Some original
  // records already passed an earlier admission, others have derived variants.
  const pending = new Set([...added].filter(id=>!db.get(id)?.labware));
  const newOriginals = [...added].filter(id=>fresh.has(id)).length;
  const scoped = {
    admitted: {label:"本批入库", test: r=>fresh.has(r.id)},
    labreplica: {label:"LabReplica", test: r=>!!r.replica},
    workcells: {label:"工作单元", test: r=>r.replica?.tier === "workcell"},
    sources: {label:"ChemLab 2.0 原始来源", test: r=>added.has(r.id)},
    pending: {label:"仅检索", test: r=>pending.has(r.id)},
    plans: {label:"计划已引用", test: r=>!!r.plan_ids?.length},
    fit: {label:"用途已复核", test: r=>!!r.fit}
  };
  let scope = !wanted && Object.hasOwn(scoped,query.get("lib-scope")) ? query.get("lib-scope") : "";
  let view = wanted ? (wanted.scene ? "scenes" : "assets") :
    Object.hasOwn(states, query.get("lib-view")) ? query.get("lib-view") : "assets";
  let selected = wanted ? wanted.id : "", page = 0, matches = [], initiated = false;
  const assetPriority = r => r.id === data.a05.id ? 0 : r.id === data.a05.alternative ? 1 :
    r.status === "NEEDS_REPAIR" ? 7 : r.status === "LICENSE_REVIEW" ? 6 :
    r.picture ? (r.source === "labatlas" ? 2 : 3) : (r.manual ? 4 : 5);
  // Some source titles repeat even within one collection. Keep the registered
  // headings and source identifiers intact; disambiguate only what is shown.
  const nameCounts = new Map();
  const keyForName = row => (row.scene ? "scene/" : "asset/") + norm(row.heading || galleryLabel(row).name);
  for (const row of data.records) {
    const key = keyForName(row);
    nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
  }
  const items = data.records.map(row => ({row:row, id:norm(row.id),
    keys:[row.name, title(row), row.id, ...row.terms, ...(data.categories[row.category]||[]), ...(row.plan_ids||[]), ...(row.fit?.experiments||[])].map(norm).filter(Boolean)}))
    .sort((a,b) => assetPriority(a.row) - assetPriority(b.row) || a.row.id.localeCompare(b.row.id, "en"));
  const total = {assets:data.totals.assets, scenes:data.totals.scenes, gaps:data.gaps.length};
  const text = root.querySelector(".ol-teaser");
  text.textContent = count(total.assets) + " 条器材与零件记录　·　" + total.scenes + " 条场景记录　·　" + total.gaps + " 类缺件";
  const head = el("div","ol-head"), nav = el("nav","ol-modes");
  nav.setAttribute("aria-label","资料范围");
  function updateView(mode) {
    view = mode;
    scope = "";
    search.value = "";
    resetFilters();
    run();
  }
  for (const [id,label] of Object.entries(states)) {
    const b = button(label, () => updateView(id), "ol-tab");
    b.append(el("span","ol-number",count(total[id])));
    nav.append(b);
    tabs.set(id, b);
  }
  head.append(nav, el("div","ol-legend","检索记录按来源和版本计数，同一器材可能有多条记录。"));
  const controls = el("div", "ol-controls"), field = el("label","ol-field");
  field.append(el("span","ol-sr","检索名称、规格或编号"));
  const search = el("input");
  search.type = "search";
  search.placeholder = "查名称、型号、别名或实验编号";
  search.autocomplete = "off";
  search.maxLength = 200;
  search.value = (query.get("library") || "").slice(0, 200);
  field.append(search);
  const primary = el("select"), type = el("select");
  primary.setAttribute("aria-label","按来源或缺件状态筛选");
  type.setAttribute("aria-label","按类别筛选");
  function options(input, label, entries) {
    input.replaceChildren(new Option(label, ""));
    for (const [value,name] of entries) input.add(new Option(name, value));
  }
  function resetFilters() {
    const gaps = view === "gaps";
    type.hidden = gaps;
    controls.classList.toggle("is-gaps", gaps);
    search.placeholder = gaps ? "查找未绑定的器材名称" : "查名称、型号、别名或实验编号";
    const available = data.records.filter(r => r.scene === (view === "scenes"));
    options(primary, gaps ? "全部状态" : "全部来源", gaps ?
      ["NO_EXACT_CANDIDATE","CANDIDATES_UNBOUND","PARTIAL"].filter(s => data.gaps.some(r => r.status === s)).map(s => [s, statuses[s]]) :
      Object.entries(sources).filter(([s]) => available.some(r => r.source === s)));
    options(type, "全部类别", []);
    const group = (name, pairs) => {
      const g = el("optgroup");
      g.label = name;
      for (const [value,label] of pairs) g.append(new Option(label,value));
      if (g.children.length) type.append(g);
    };
    if (view === "assets") {
      const cats = Object.entries(data.categories);
      for (const d of ["G","T","I","X"]) {
        const groupRows = cats.filter(([key])=>key.startsWith(d) && available.some(r=>r.category===key));
        if (!groupRows.length) continue;
        const name = groupRows[0][1][0];
        group(name, [["@"+d,"全部"+name],...groupRows.map(([k,v])=>["@"+k,v[2]])]);
      }
    }
    group("来源记录类型",Object.entries(kinds).filter(([k]) => available.some(r => r.kind === k)));
  }
  controls.append(field, primary, type, button("重置", () => {updateView(view);search.focus();}));
  const picks = el("div","ol-picks"), meter = el("div","ol-meter"), results = el("div","ol-grid");
  meter.setAttribute("aria-live","polite");
  const list = el("div","ol-list"), rows = el("div","ol-rows"), detail = el("article","ol-detail");
  detail.tabIndex = -1;
  const pager = el("div","ol-pager");
  list.append(rows, pager);
  results.append(list, detail);
  const info = el("details","ol-about"), cite = el("summary",null,"来源、许可与统计口径");
  const intake = el("details","ol-about ol-intake");
  const held = data.intake.deferred.flatMap(g=>g.ids);
  intake.append(el("summary",null,"筛选依据和暂缓清单 · " + held.length + " 件"));
  intake.append(el("p",null,"本批有 " + fresh.size + " 件器具通过限定用途的 CPU 台架验收。" +
    (newOriginals ? "其中 " + newOriginals + " 件沿用 ChemLab 2.0 原始编号。派生版本按独立编号验收。" :
      "本批均为独立编号的派生版本。原件的检索状态与派生件的验收结论分开记录。")));
  intake.append(el("p",null,"ChemLab 2.0 的 " + added.size + " 条原始来源中，" +
    (added.size - pending.size) + " 件已按原编号入库，" + pending.size + " 件仅供检索。"));
  intake.append(el("p",null,"以下型号暂缓引入。它们不占目录名额，也没有随附模型文件。"));
  for (const group of data.intake.deferred) {
    const row=el("div","ol-defer");
    row.append(el("code",null,group.ids.map(id=>id.replace(/^labware\./,"")).join(" · ")),el("span",null,group.reason));
    intake.append(row);
  }
  info.append(cite);
  info.append(el("p",null,"本页整合版本库、操作手册和站内目录。文件已登记、检索命中和原生验收分别记录。对照图来自对应的固定版本，外观不能证明物理行为。"));
  info.append(el("p",null,"缺件取自 " + data.experiments + " 项基准实验所在的计划快照，只统计明确标为缺件的角色。仅计数步骤不展开。旧目录的评级只适用于原配置。"));
  const credits = el("div","ol-links");
  function link(label, url) {
    const a = el("a","ol-link",label);
    if (!url) return a;
    if (/^https:\/\/(github\.com|huggingface\.co)\//.test(url)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.referrerPolicy = "no-referrer";
    } else if (!/^orchestration\.html#portfolio\/(?:P|[A-Z]\d{2}(?:\.\d+)?)$/.test(url) && !/^(catalog\.html#(assets|scenes)\/|data\/research-previews\/[A-Za-z0-9_.-]+\.txt$)/.test(url)) {
      return a;
    }
    a.href = url;
    if (url.startsWith("data/research-previews/")) a.download = url.split("/").pop();
    return a;
  }
  for (const [k,title] of Object.entries(sources)) {
    if (data.sources[k]) credits.append(link(title, data.sources[k]));
  }
  info.append(credits, el("p",null,"LabReplica 原版预览与模型 © 2026 ScienceOL / LabReplica Contributors，使用 CC BY 4.0。中文名称、用途和本地验证由 OminiLab 补充。LabAtlas 作者自制内容按 Apache-2.0 发布。ChemLab 与 LabDojo 原创模型适用 CC BY-NC 4.0。AutoBio 仅收录许可明确的机器人网格。第三方素材各自保留原条款。SafeLab 和团队资料按内部权限访问。"));
  const notices = el("div","ol-links");
  for (const [file,label] of [["labreplica-LICENSE","LabReplica 许可"],["labatlas-license-LICENSE","LabAtlas 许可"],["labatlas-franka_ros_LICENSE","Franka 许可"],
    ["chemlab-assets-LICENSE-ASSETS.md","ChemLab 模型许可"],["chemlab-assets-CITATION.cff","作者与引用"],["chemlab-assets-NOTICE.md","第三方声明"],
    ["chemlab-v2-LICENSE-ASSETS.md","ChemLab 2.0 许可"],["chemlab-v2-CITATION.cff","2.0 引用"],
    ["chemlab-v2-NOTICE.md","2.0 第三方声明"],["chemlab-v2-Opentrons-Apache-2.0","Opentrons 许可"]]) {
    notices.append(link(label,"data/research-previews/" + file + ".txt"));
  }
  const pins = el("div","ol-pins","库版本 " + data.library.slice(0,12) + "　·　计划 " + data.portfolio.slice(0,12) + "　·　" + count(data.files) + " 个来源文件");
  info.append(notices,pins);
  const scopes = el("div","ol-picks ol-scopes");
  scopes.setAttribute("role","group");scopes.setAttribute("aria-label","来源筛选");
  box.replaceChildren(head,scopes,controls,picks,meter,results,intake,info);
  for (const [id,option] of Object.entries(scoped)) {
    const n=data.records.filter(r=>!r.scene && option.test(r)).length;
    const f=button(option.label + " " + count(n),()=>{
      scope = id===scope ? "" : id;
      search.value = "";
      resetFilters();run();
    }, "ol-quick");
    f.dataset.scope=id;
    scopes.append(f);
  }


  function lookup(q) {
    if (view === "gaps") {
      return data.gaps.filter(r => (!primary.value || r.status === primary.value) &&
        (!q || norm(r.name).includes(q) || r.parts.some(p => norm(p.name).includes(q))));
    }
    const exact = db.get(search.value.trim());
    const groups = [[],[],[],[]];
    for (const x of items) {
      const r = x.row;
      if (scope && view === "assets" && !scoped[scope].test(r)) continue;
      if (r.scene !== (view === "scenes") || (primary.value && primary.value !== r.source) ||
          (type.value && (type.value.startsWith("@") ?
            !(type.value.length===2 ? r.category?.startsWith(type.value[1]) : r.category===type.value.slice(1)) :
            type.value!==r.kind))) continue;
      if (exact && r !== exact) continue;
      if (!q) groups[3].push(r);
      else if (x.id === q) groups[0].push(r);
      else if (x.keys.includes(q)) groups[1].push(r);
      else if (x.keys.some(k => k.includes(q))) groups[2].push(r);
    }
    return groups.find(g => g.length) || [];
  }
  const tag = status => {
    const n = el("span", "ol-tag", statuses[status] || status);
    if (["NEEDS_REPAIR","NO_EXACT_CANDIDATE","LICENSE_REVIEW","CHECK_REQUIRED","PARTIAL"].includes(status)) n.classList.add("ol-attention");
    return n;
  };
  function labels(r) {
    return view === "gaps" ? (count(r.count) + " 处 · " + r.experiments + " 项实验") :
      ((sources[r.source] || r.source) + " · " + (data.categories[r.category]?.[2] || kinds[r.kind] || r.kind));
  }
  // Some internal gallery names carry a thumbnail provenance note in the source Markdown.
  // Keep it visible, separate from the actual model name, without rendering source HTML.
  function galleryLabel(r) {
    const parts = r.source === "safelab-gallery" &&
      /^(.*?)<br><small>thumbnail: (.*?)<\/small>$/.exec(r.name);
    return parts ? {name:parts[1], note:parts[2]} : {name:r.name};
  }
  function needsId(r) {
    return r.id && nameCounts.get(keyForName(r)) > 1;
  }
  function title(r) {
    const name = r.heading || galleryLabel(r).name;
    return needsId(r) ? name + " · " + r.id : name;
  }
  function quick(label, textToFind, mode) {
    return button(label, () => {
      if (mode && mode !== view) {view=mode;resetFilters();}
      scope = "";
      search.value = textToFind;
      primary.value = "";type.value = "";
      run();
    }, "ol-quick");
  }
  function showLinks(facts, r) {
    const plans = (label, codes) => {
      if (!codes?.length) return;
      const list=el("div","ol-links");
      codes.forEach(code=> list.append(link(code==="P" ? "P · 参考" : code, "orchestration.html#portfolio/"+encodeURIComponent(code))));
      const line = el(codes.length>9 ? "details" : "section","ol-plan");
      line.append(el(codes.length>9 ? "summary" : "strong",null,label + " · " + codes.length),list);
      facts.append(line);
    };
    plans(r.scene ? "实验场景" : "计划直接引用",r.plan_ids);
    plans(r.source==="labdojo" ? "同系列设备所关联的实验" : "选型参考 · 仍需核对",r.fit?.experiments);
    if (r.related?.length) {
      const box=el("section","ol-plan");
      box.append(el("strong",null,"相关器材与来源"));
      for (const id of r.related) {
        const ref=db.get(id);
        if (ref) box.append(button((sources[ref.source] || ref.source) + " · " + title(ref) + " →",()=>focus(id),"ol-choice"));
      }
      facts.append(box);
    }
  }
  function renderPicks() {
    picks.replaceChildren(el("span",null,"快速查找"));
    const choices = view === "scenes" ? ["实验室","初始场景","lab_001"] :
      view === "gaps" ? data.gaps.slice(0,4).map(r => r.name) : ["A05","药匙","100 mL 烧杯","分析天平","表面皿"];
    choices.forEach(s => picks.append(quick(s,s)));
  }
  function focus(id) {
    const row = db.get(id);
    if (!row) return;
    if (view !== "gaps" && matches.some(value => value.id === id)) {
      run(id);
      if (matchMedia("(max-width: 750px)").matches) detail.scrollIntoView({block:"nearest"});
      return;
    }
    scope = "";
    view = row.scene ? "scenes" : "assets";
    resetFilters();
    search.value = row.id;
    run(row.id);
    if (matchMedia("(max-width: 750px)").matches) detail.scrollIntoView({block:"nearest"});
  }
  function copyBtn(value,label) {
    return button(label, async e => {
      const b = e.currentTarget;
      try {
        await navigator.clipboard.writeText(value);
        b.textContent = "已复制";
        setTimeout(() => { b.textContent = label; }, 1500);
      } catch (_) {
        const manual = el("textarea","ol-manual");
        manual.value = value;
        manual.setAttribute("aria-label","手动复制");
        manual.readOnly = true;
        b.replaceWith(manual);
        manual.focus(); manual.select();
      }
    });
  }
  let disposeViewer = null;
  function closeViewer() {
    if (disposeViewer) disposeViewer();
    disposeViewer = null;
  }
  function addViewer(row, tile) {
    const bar = el("div","ol-3dbar"), stage = el("div","ol-3dstage");
    const photo = tile.querySelector("img"), caption = tile.querySelector("figcaption");
    const original = caption.textContent;
    stage.hidden = true;
    tile.insertBefore(stage,caption);
    tile.insertBefore(bar,caption);
    const showPicture = () => {
      closeViewer();
      if (photo) photo.hidden=false;
      stage.hidden=true;
      stage.replaceChildren();
      caption.textContent=original;
      bar.replaceChildren(startButton);
      startButton.disabled=false;
      startButton.textContent="查看 3D";
    };
    const startButton = button("查看 3D",async () => {
      startButton.disabled=true;startButton.textContent="载入网格…";
      try {
        const [T, controls, room, model] = await Promise.all([
          import("three"), import("three/addons/controls/OrbitControls.js"),
          import("three/addons/environments/RoomEnvironment.js"),
          fetch(row.model).then(response => {
            if (!response.ok) throw new Error("Model unavailable");
            return response.json();
          })
        ]);
        if (!tile.isConnected || !root.open) {showPictureIfCurrent();return;}
        if (model.sha256 !== row.sha256 || model.id !== row.id ||
            model.execution_allowed !== false || model.unit !== "mm") throw new Error("Source mismatch");
        if (photo) photo.hidden=true;
        stage.hidden=false;
        const renderer = new T.WebGLRenderer({antialias:true,alpha:false});
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1,2));
        renderer.toneMapping=T.ACESFilmicToneMapping;
        renderer.toneMappingExposure=1.0;
        const scene=new T.Scene(), pmrem=new T.PMREMGenerator(renderer), env=new room.RoomEnvironment();
        const tex=pmrem.fromScene(env,0.035);
        scene.environment=tex.texture;
        scene.background=new T.Color(0x34434f);
        env.dispose();pmrem.dispose();
        const group=new T.Group(), solids=new T.Group(), wire=new T.Group();
        group.add(solids,wire);scene.add(group);
        const steel=new T.MeshStandardMaterial({color:0xe3e7eb,metalness:0.94,roughness:0.21,side:T.DoubleSide});
        const outline=new T.LineBasicMaterial({color:0x008782,transparent:true,opacity:.21,depthTest:false,depthWrite:false});
        const geos=[];
        function geo(part) {
          const g=new T.BufferGeometry();
          g.setAttribute("position",new T.Float32BufferAttribute(part.points,3));g.setIndex(part.triangles);
          if (part.normals) g.setAttribute("normal",new T.Float32BufferAttribute(part.normals,3));
          else g.computeVertexNormals();
          geos.push(g);
          return g;
        }
        model.visual.forEach(part => solids.add(new T.Mesh(geo(part),steel)));
        const segments=new T.WireframeGeometry(geo(model.collision));
        geos.push(segments);
        wire.add(new T.LineSegments(segments,outline));wire.visible=false;
        // The local long axis differs between tools. Keep render and collision in one frame.
        if (row.id === data.a05.id) group.rotation.setFromQuaternion(new T.Quaternion()
          .setFromAxisAngle(new T.Vector3(1,1,1).normalize(),2*Math.PI/3));
        group.updateMatrixWorld(true);
        const bounds=new T.Box3().setFromObject(solids);
        const center=bounds.getCenter(new T.Vector3());
        group.position.copy(center).multiplyScalar(-1);
        const axis=bounds.getSize(new T.Vector3()), length=Math.max(axis.x,axis.y,axis.z);
        const camera=new T.OrthographicCamera(-1,1,1,-1,.1,2000);
        camera.up.set(0,0,1);
        camera.position.set(105,-310,247);
        camera.lookAt(0,0,0);
        stage.append(renderer.domElement);
        renderer.domElement.setAttribute("aria-label","拖动旋转，滚轮缩放。可用下方按钮切换视角。");
        const orbit=new controls.OrbitControls(camera,renderer.domElement);
        orbit.enablePan=false;orbit.minZoom=.55;orbit.maxZoom=14;
        const draw=()=>renderer.render(scene,camera);
        const resize=()=>{
          if (!stage.clientWidth || !stage.clientHeight) return;
          const w=stage.clientWidth,h=stage.clientHeight;
          const half=Math.max(length*.25,length*.585*h/w);
          camera.left=-half*w/h;camera.right=half*w/h;camera.top=half;camera.bottom=-half;
          camera.updateProjectionMatrix();renderer.setSize(w,h,false);draw();
        };
        orbit.addEventListener("change",draw);
        function setCamera(x,y,z,focus=0,zoom=1) {
          camera.position.set(x+focus,y,z);camera.zoom=zoom;camera.updateProjectionMatrix();
          orbit.target.set(focus,0,0);orbit.update();draw();
        }
        const edge=button("碰撞线框",()=>{
          wire.visible=!wire.visible;
          edge.setAttribute("aria-pressed",String(wire.visible));draw();
        });
        edge.setAttribute("aria-pressed","false");
        bar.replaceChildren(button("原图",showPicture),button("斜视",()=>setCamera(105,-310,247)),
          button("勺头",()=>setCamera(55,-240,245,-length*.378,3.15)),
          button("俯视",()=>setCamera(0,-.01,350)),button("侧视",()=>setCamera(0,-350,0)),edge);
        caption.textContent="拖动旋转 · 滚轮缩放 · " + model.hulls + " 个碰撞体。原始 USD 网格转为三角面，灯光与材质为网页预览。";
        const observer=new ResizeObserver(resize);
        observer.observe(stage);resize();
        disposeViewer=()=>{
          observer.disconnect();orbit.dispose();
          geos.forEach(g=>g.dispose());
          steel.dispose();outline.dispose();tex.dispose();renderer.dispose();renderer.forceContextLoss();
        };
      } catch (_) {
        if (!tile.isConnected) return;
        showPicture();
        caption.textContent=original+" · 3D 加载失败，可重试或查看原件。";
      }
      function showPictureIfCurrent() {
        if (tile.isConnected) showPicture();
      }
    });
    bar.append(startButton);
  }
  function sourcePreview(r) {
    const tile = el("figure","ol-image"), bar = el("div","ol-3dbar"), stage = el("div","ol-3dstage");
    const caption = el("figcaption","ol-caption","ChemLab 2.0 · Song 等 · CC BY-NC 4.0 · 原始外形，未验动作");
    stage.hidden = true;
    const start = button("查看原始 3D", async () => {
      start.disabled = true;
      start.textContent = "加载中…";
      let active = null;
      const stop = () => {
        if (active && active === disposeViewer) closeViewer();
        stage.hidden = true;
        stage.replaceChildren();
        bar.replaceChildren(start);
        start.disabled = false;
        start.textContent = "查看原始 3D";
      };
      try {
        const url = new URL("assets/viewer3d.js" + (window.OL_BUILD ? "?v=" + window.OL_BUILD : ""), document.baseURI);
        const viewer = await import(url.href);
        if (!tile.isConnected || !root.open) { stop(); return; }
        stage.hidden = false;
        const rig = viewer.mount(stage, r.preview_glb, text => {
          if (!stage.isConnected || stage.hidden) return;
          if (!text) bar.replaceChildren(button("收起 3D", stop), el("span","ol-caption","拖动旋转 · 滚轮缩放"));
          else if (text.includes("could not")) { stop(); start.textContent = "重试 3D"; }
        }, {sourceZUp:true});
        active = () => rig.dispose();
        disposeViewer = active;
      } catch {
        stop();
        start.textContent = "暂不可用 · 重试 3D";
      }
    });
    bar.append(start);
    tile.append(stage,bar,caption);
    return tile;
  }
  function imageFor(r) {
    const tile = el("figure","ol-image");
    const img = el("img");
    img.alt = r.name;
    img.loading = "lazy"; img.decoding = "async";
    img.addEventListener("error",() => {
      img.remove();
      tile.prepend(el("span","ol-caption","预览暂时不可用，可查看原始出处。"));
    });
    const bench = !r.model && r.bench_picture;
    img.src = bench || r.picture;
    const caption = bench ? "OminiLab · 本次验收配置渲染 · 署名与许可见验收详情" :
      r.id === data.a05.id ? "OminiLab · 对应几何的原始网格渲染" :
      r.source === "labreplica" ? "ScienceOL / LabReplica Contributors · 原版预览 · CC BY 4.0" :
      r.source === "labatlas" ? "LabAtlas · 原版预览 · Apache-2.0" :
      "ChemLab-Assets · Song 等 · 原版预览 · CC BY-NC 4.0";
    tile.append(img,el("figcaption","ol-caption",caption));
    if (r.model) addViewer(r,tile);
    return tile;
  }
  function gapDetails(r) {
    detail.append(el("p","ol-eyebrow",labels(r)),el("h3",null,r.name),tag(r.status));
    for (const part of r.parts) {
      const section = el("div","ol-part");
      section.append(el("h4",null,part.name));
      if (!part.candidates.length) section.append(el("p",null,"没有精确候选。需核对型号、容量与来源。"));
      for (const [ids,label] of [[part.candidates,"待绑定"],[part.references,"参考"],[part.needs_repair,"待修复"]]) {
        for (const id of ids) {
          section.append(button(label + "　" + id, () => focus(id), "ol-choice"));
        }
      }
      detail.append(section);
    }
    detail.append(el("p","ol-note","候选仅帮你找到源文件。实例、洁净状态和动作验收仍需单独确认。"));
  }
  function show(r) {
    closeViewer();
    detail.replaceChildren();
    if (!r) {
      detail.append(el("h3",null,"没有符合条件的记录"),el("p",null,"可以减少规格限定或查看相邻类别。请保留原计划中的缺件标记。"));
      return;
    }
    if (view === "gaps") {gapDetails(r);return;}
    const meta = el("div","ol-meta");
    meta.append(el("span","ol-eyebrow",labels(r)),r.labware ? el("span","ol-tag","A · L2 · CPU 限定用途") : tag(r.status));
    const main=el("div","ol-overview"), facts=el("div","ol-more");
    detail.append(main, facts);
    main.append(meta,el("h3",needsId(r) ? "ol-distinct" : null,title(r)));
    const label = galleryLabel(r);
    if (r.heading && label.name !== r.heading) main.append(el("div","ol-caption",label.name));
    if (label.note) main.append(el("div","ol-caption","原画廊缩略图说明　" + label.note));
    const idrow = el("div","ol-id");
    idrow.append(el("code",null,r.id),copyBtn(r.id,"复制 ID"));
    main.append(idrow);
    if (r.bench_picture || r.picture) main.append(imageFor(r));
    else if (r.preview_glb) main.append(sourcePreview(r));
    if (r.labware) facts.append(el("p","ol-note","已作为限定用途器具加入主目录。下方保留来源登记信息，点击验收详情可查看试验及限制。"));
    if (r.note) facts.append(el("p","ol-note",r.note));
    if (r.fit && !(r.note||"").includes(r.fit.limit)) facts.append(el("p","ol-note",r.fit.limit));
    if (!r.labware && r.decision && (!r.fit || r.usd_structure)) {
      facts.append(el("p","ol-note",data.reasons[r.decision]));
    }
    if (r.usd_structure) {
      const [bodies, joints, colliders] = r.usd_structure;
      facts.append(el("p","ol-note ol-usd","原件结构复核　" + bodies + " 个刚体 · " + joints + " 个关节 · " +
        colliders + " 个启用的碰撞体。仅核对静态入口，未授予操作资格。"));
    }
    if (r.parent || variants.has(r.id)) {
      const group = el("div","ol-lineage");
      if (r.parent) {
        const parent = db.get(r.parent);
        group.append(button("查看原件　" + title(parent) + " →",()=>focus(parent.id),"ol-choice ol-original"));
      }
      for (const child of (variants.get(r.id) || [])) {
        group.append(button("已验派生件　" + title(child) + " →",()=>focus(child.id),"ol-choice ol-variant"));
      }
      facts.append(group);
    }
    showLinks(facts,r);
    (r.identical_glb || []).forEach(id => {
      facts.append(button("同一 GLB 文件　" + id + " →", () => focus(id), "ol-choice"));
    });
    if (r.compare) {
      const state = el("div","ol-a05");
      state.append(el("h4",null,data.a05.title),
        el("p",null,data.a05.material + " 涉及 " + data.a05.steps.map(s => s.split(".").pop()).join("、") +
          "。" + data.a05.warning),
        button("对照 " + title(db.get(r.compare)) + " →",() => focus(r.compare),"ol-choice"));
      facts.append(state);
    }
    const dl = el("dl","ol-facts");
    function fact(name,value) {
      if (value != null && value !== "") dl.append(el("dt",null,name),el("dd",null,value));
    }
    if (r.category) {
      const [domain,,label] = data.categories[r.category];
      fact("库内分类",domain + " · " + label);
      fact("来源类型",kinds[r.kind] || r.kind);
    }
    if (r.replica) {
      const b = r.replica;
      const types = {real_capture:"实物影像", online_video:"公开视频估算", engineering_standard:"工程规格", concept_design:"概念设计"};
      fact("建模依据", types[b.origin]);
      fact("放置方式", b.fixed ? "固定基座，未验整台搬运" :
        b.free_rest ? "自由放置，末段 120 帧承托稳定" : "原姿态自由放置未通过，先检查朝向或支架");
      fact("机构筛查", b.dof ? b.within + " / " + b.dof + " 轴满足行程与回位门槛。连续轴不计通过。" : "无活动关节");
      fact("证据范围", "两轮 Isaac Sim 5.1 CPU 筛查。未验证整机功能、机器人操作或实验结果。");
      if (b.fixture) {
        const x = b.fixture;
        const verdict = {
          PASS_CPU_SCOPE:"指定动作或干球接收通过，仅限资产卡所列用途。",
          HULL_HOLD:"暂缓。碰撞凸包最大新增重叠 " + x.added + " mm，超过 0.10 mm。",
          AXIS_HOLD:"暂缓。行程或回位未通过，停稳误差 " + x.error + " " + x.units + "。",
          CAVITY_HOLD:"暂缓。干球未由器内底面连续承托。",
          UNSTABLE_HOLD:"暂缓。自由放置未通过稳定性检查。",
          REVIEW_HOLD:"暂缓。" + x.note
        };
        fact("专项验收",x.part + " · " + verdict[x.verdict]);
        if (x.held_axis) fact("未放行的轴", x.held_axis + " 出现新增碰撞重叠。");
      }
      if (b.gpu_warning) fact("碰撞限制","至少一个凸包有 GPU 兼容性提示。不可据此判定颗粒接触。");
    }
    if (r.id === data.a05.id) {
      fact("可视几何",data.a05.extent);
      fact("物理声明",data.a05.physics);
    }
    if (r.inspection) {
      const g = r.inspection;
      if (g.extent_mm) fact("包围盒",g.extent_mm.map(x => String(+x.toFixed(3))).join(" × ") + " mm");
      if (g.check === "instrument") {
        fact("几何",g.issues && g.issues.length ? "有未解析依赖" : "OpenUSD 已读取");
        fact("材质",g.external_mdl && g.external_mdl.length ? "依赖外部 MDL，渲染待核" : "未验收渲染");
        fact("物理声明",g.rigid + " 个刚体 · " + g.collision + " 个碰撞体");
      }
      if (g.check === "glb") {
        fact("文件结构",g.meshes ? count(g.meshes) + " 个网格定义" : "需复查");
        if (g.extensions?.length) fact("解码要求",g.extensions.join(" · "));
      }
      if (g.check === "robot") {
        fact("静态零件",count(g.pieces) + " 个网格文件 · " + count(g.faces) + " 个面");
        fact("装配检查","仅核对网格，关节与装配待核");
      }
      if (g.check === "scene" || g.check === "component") {
        fact("依赖检查",g.issues?.length ? "含未解析路径" : "OpenUSD 已加载全部静态引用");
        fact("数据规模",count(g.layers) + " 个图层 · " + (g.check === "scene" ?
          count(g.mesh) + " 个网格" : count(g.shapes) + " 个几何体"));
        if (g.identifiers?.length) fact("上游标识",g.identifiers.length + " 个仅用于记录原始来源");
        if (g.external_mdl?.length) fact("宿主材质","依赖 MDL，渲染待核");
        if (g.search_path && g.search_path.length) fact("附加搜索路径","须加载独立材质目录，恢复命令已包含该选项");
      }
      if (g.excluded_code && g.excluded_code.length) fact("运行脚本","未收录");
    }
    fact("物理验收",r.labware ? r.labware.grade + " · " + r.labware.lv + " · CPU 台架。场景实例和机器人操作另验。" : "须按具体场景与模型摘要复核");
    fact("许可",r.license === "INTERNAL_ONLY" ? "仅限内部访问" :
      r.license === "REVIEW_REQUIRED" ? "待核授权，未复制模型" : r.license);
    if (r.revision) fact("来源版本",r.revision.slice(0,12));
    if (r.entry) fact("入口",r.entry);
    if (r.sha256) fact(r.source === "shared" && r.id !== data.a05.id ? "卡片摘要" : "文件摘要",r.sha256.slice(0,16) + "…");
    facts.append(dl);
    const actions = el("div","ol-links");
    if (r.source === "labreplica" && r.url) {
      actions.append(link("模型与原始资料 ↗",r.url.replace("/blob/", "/tree/").split("/usd/")[0]));
    }
    if (r.url) actions.append(link("查看原件 ↗",r.url));
    else if (data.sources[r.source]) actions.append(link("查看来源 ↗",data.sources[r.source]));
    if (r.catalog) actions.append(link(r.labware ? "查看功能、IOP 与物理验收" : "站内详情","catalog.html#" + r.catalog + "/" + encodeURIComponent(r.id)));
    if (r.sha256) actions.append(copyBtn(r.sha256,"复制 SHA-256"));
    if (r.url && r.entry) actions.append(copyBtn("python tools/sync_research_assets.py --fetch --asset '" + r.id +
      "' --cache ../research_assets" + (r.inspection?.search_path?.length ?
        " --mdl-root ../research_assets/_derived/labatlas-" + r.revision.slice(0,8) : ""), "复制恢复命令"));
    if (location.protocol !== "file:") {
      const ref = new URL(location.pathname,location.origin);
      ref.searchParams.set("lib-record",r.id);
      actions.append(copyBtn(ref.toString(),"复制链接"));
    }
    facts.append(actions);
  }
  function renderRows() {
    rows.replaceChildren();pager.replaceChildren();
    results.classList.toggle("ol-single",view !== "gaps" && matches.length === 1);
    rows.scrollTop = 0;
    const pages = Math.max(1,Math.ceil(matches.length/pageSize));
    page = Math.min(page,pages-1);
    const subset = matches.slice(page*pageSize,(page+1)*pageSize);
    const key = r => view === "gaps" ? r.name : r.id;
    const current = subset.find(r => key(r) === selected) || subset[0];
    selected = current ? key(current) : "";
    subset.forEach(r => {
      const row = button("",() => {
        selected=key(r);
        rows.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed",String(b === row)));
        show(r);
        if (matchMedia("(max-width: 750px)").matches) {
          detail.focus({preventScroll:true});detail.scrollIntoView({block:"start"});
        }
      },"ol-row");
      row.setAttribute("aria-pressed",String(key(r)===selected));
      row.append(el("b",needsId(r) ? "ol-distinct" : null,title(r)));
      const bottom=el("span","ol-meta");
      bottom.append(el("span",null,labels(r)),r.labware ? el("span","ol-tag",r.labware.grade + " · " + r.labware.lv + " · CPU") : tag(r.status));
      row.append(bottom);
      rows.append(row);
    });
    if (!subset.length) rows.append(el("p","ol-empty","没有匹配项"));
    const prev=button("上一页",()=>{page--;renderRows();});
    const next=button("下一页",()=>{page++;renderRows();});
    prev.disabled=page===0;
    next.disabled=page>=pages-1;
    pager.append(prev,el("span","ol-number",(page+1)+" / "+pages),next);
    pager.hidden=pages<2;
    show(current);
  }
  function run(id) {
    for (const [k,b] of tabs) b.setAttribute("aria-pressed",String(k===view));
    scopes.hidden = view !== "assets";
    for (const f of scopes.children) f.setAttribute("aria-pressed",String(scope===f.dataset.scope));
    renderPicks();
    matches=lookup(norm(search.value));
    selected=typeof id === "string" ? id : "";
    page=Math.max(0,Math.floor(matches.findIndex(r=>r.id===selected)/pageSize));
    meter.textContent = (scope && view === "assets" ? scoped[scope].label + " · " : "") + count(matches.length) + (view === "gaps" ? " 类名称　·　全量 " + count(allGaps) +
       " 处缺件中，" + count(matched) + " 处有候选，" + count(allGaps-matched) + " 处仍需核对" :
       " 条结果　·　" + (view === "scenes" ? "环境、初始场景与站内记录分开列出" : "候选来源须在具体场景中单独验收"));
    renderRows();
  }
  function start() {
    if (!initiated && root.open) {
      initiated=true;
      resetFilters();
      if (wanted && selected===wanted.id && !search.value) search.value=wanted.id;
      run(selected);
    }
  }
  search.addEventListener("input",() => run());
  primary.addEventListener("change",() => run());
  type.addEventListener("change",() => run());
  root.addEventListener("toggle",() => {
    if (!root.open && disposeViewer) {
      closeViewer(); initiated=false;
    }
    start();
  });
  window.addEventListener("pagehide",closeViewer);
  if (scope || wanted || query.has("library") || query.has("lib-view")) root.open=true;
  start();
})();
