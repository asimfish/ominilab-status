/* F2 release viewer. Only the signed-in loader requests the encrypted release snapshot. */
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
  const hands = {left: "左手", right: "右手"};
  const phases = {PRELOAD: "预载", AIR_HOLD: "悬停", CARRY: "搬运"};
  const fmt = (x, n = 2) => Number(x).toFixed(n);
  const param = new URLSearchParams(location.hash.slice(1));
  let state = {asset: param.get("asset"), side: param.get("hand"), view: param.get("view") === "candidates" ? "candidates" : "samples",
    sample: param.get("sample"), phase: Object.hasOwn(phases, param.get("phase")) ? param.get("phase") : "AIR_HOLD",
    candidate: Number(param.get("candidate")) || 0};
  let data, assets;
  const sampleRows = () => data.samples.filter(r => r.asset === state.asset && r.hand_binding.handedness === state.side);
  const batch = () => data.batches.find(b => b.asset === state.asset && b.side === state.side);
  const recorded = (asset, side) => data.samples.find(r => r.asset === asset && (!side || r.hand_binding.handedness === side) && data.videos[r.sample_id]);
  function choose(asset, side, sampleId) {
    const all = data.samples.filter(r => r.asset === asset);
    const selected = all.find(r => r.sample_id === sampleId && (!side || r.hand_binding.handedness === side));
    const preferred = selected || recorded(asset, side) || all.find(r => !side || r.hand_binding.handedness === side);
    state.asset = asset;
    state.side = side || preferred.hand_binding.handedness;
    state.sample = preferred ? preferred.sample_id : "";
  }
  function syncUrl() {
    const query = new URLSearchParams({view: state.view, asset: state.asset, hand: state.side});
    if (state.view === "samples" && state.sample) { query.set("sample", state.sample); query.set("phase", state.phase); }
    if (state.view === "candidates") query.set("candidate", state.candidate);
    history.replaceState(null, "", "#" + query);
  }
  function metric(label, value) { return '<div><dt>' + label + '</dt><dd>' + value.toLocaleString("zh-CN") + '</dd></div>'; }
  function info(rows) { return '<dl class="gs-kv">' + rows.map(([k,v]) => '<dt>'+esc(k)+'</dt><dd>'+esc(String(v))+'</dd>').join("")+'</dl>'; }
  function table(head, rows) {
    return '<div class="gs-tablewrap"><table><thead><tr>' + head.map(h => '<th scope="col">'+esc(h)+'</th>').join("") +
      '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(v => '<td>'+esc(String(v))+'</td>').join("")+'</tr>').join("") + '</tbody></table></div>';
  }
  function options(entries, current) {
    return entries.map(([v, label]) => '<option value="'+esc(String(v))+'"'+(String(v)===String(current) ? " selected" : "")+'>'+esc(label)+'</option>').join("");
  }
  function buttons(items, attr, selected) {
    return Object.entries(items).map(([k,v]) => '<button type="button" data-'+attr+'="'+esc(k)+'" aria-pressed="'+(selected===k)+'">'+esc(v)+'</button>').join("");
  }
  function poseCount(asset, side) {
    const row = data.samples.find(r => r.asset === asset);
    return data.coverage.poses_by_category_side_asset[row.category][side][asset] || 0;
  }
  function heading(title, detail) {
    return '<div class="gs-head"><h2>'+esc(title)+'</h2><span class="gs-meta">'+esc(detail)+'</span></div>';
  }
  function showPhase(row) {
    const p = row.phases[state.phase];
    $("gs-phase").innerHTML = buttons(phases, "phase", state.phase);
    $("gs-points").innerHTML = '<p class="gs-note">第 '+p.tick+' 步 · '+p.keypoints.length+' 个关键点 · 物体坐标系</p>' +
      table(["指垫", "X / mm", "Y / mm", "Z / mm", "法向力 / N"], p.keypoints.map(k =>
        [k.pad.split("/").pop(), ...k.position_object_m.map(v => fmt(v*1000)), fmt(k.measured_normal_force_N)]));
  }
  function showSample(row) {
    const clip = data.videos[row.sample_id];
    const other = recorded(state.asset, state.side) || recorded(state.asset);
    let media;
    if (clip) {
      media = '<figure class="gs-video"><video controls playsinline preload="metadata" poster="'+esc(clip.poster)+'" src="'+esc(clip.src)+'" aria-label="'+esc(hands[state.side]+' · '+labels[state.asset]+' 双视角取放回放')+'"></video><figcaption>Isaac Sim 双视角回放 · '+clip.frames+' 帧 · 当前样本 '+esc(row.sample_id.slice(0,10))+'</figcaption></figure>';
    } else {
      media = '<div class="gs-absent"><p>当前样本尚无已发布视频。</p>'+(other ? '<button type="button" class="gs-linkbtn" data-recording="'+esc(other.sample_id)+'">查看该物体的'+hands[other.hand_binding.handedness]+'回放样本 →</button>' : '')+'</div>';
    }
    const transform = row.measured_world_from_object_at_placement;
    const surface = data.surfaces[row.asset];
    $("gs-detail").innerHTML = heading(labels[state.asset], hands[state.side]+' / '+row.hand_binding.arm_id+' · '+row.hand_binding.hand_id) + media +
      '<div class="gs-body"><div class="gs-stats"><span>抬升 <strong>'+fmt(row.max_lift_mm,1)+'</strong> mm</span><span>原生仿真 <strong>'+row.native_steps.toLocaleString()+'</strong> 步</span><span>接触记录 <strong>'+row.source_witnesses.toLocaleString()+'</strong> 条</span></div>'+
      '<h3>接触关键点</h3><fieldset class="gs-phase"><legend>取放阶段</legend><div class="gs-segment" id="gs-phase"></div></fieldset><div id="gs-points"></div>'+
      '<details><summary>实测初始位姿与关节</summary><p>世界坐标系下的物体变换矩阵，平移单位为米。</p><pre>'+
      transform.map(line => line.map(x => fmt(x,5).padStart(9)).join(" ")).join("\n")+'</pre>'+
      table(["主动关节","闭合目标 / rad"], row.active_joint_order.map((name,i) => [name,fmt(row.closure_target_rad[i],4)]))+'</details>'+
      '<details><summary>物体表面标注</summary><p>允许整面 '+surface.allowed+' 个 · 避让面 '+surface.avoid+' 个'+(surface.clipped?' · 使用经裁剪的外表面':'')+'</p><code>'+esc(surface.mesh)+'</code></details>'+
      '<details><summary>独立复跑校验值</summary><p>首次运行与独立复跑的解压数据逐字节一致。</p><pre>'+Object.entries(row.stream_sha256).map(([k,v])=>esc(k)+'  '+esc(v)).join("\n")+'</pre></details>'+
      '<button type="button" class="gs-linkbtn gs-dl" id="gs-download">下载当前样本 JSON</button></div>';
    showPhase(row);
  }
  function showCandidate(b) {
    const c = b.candidates[state.candidate];
    $("gs-detail").innerHTML = heading(labels[state.asset], hands[state.side]+' · 候选 '+(state.candidate+1)+' / '+b.candidates.length) +
      '<div class="gs-body"><h3>候选关节姿态</h3><p class="gs-note">同手参考计划生成的候选，仍需原生取放与独立复跑验收。</p>'+
      table(["源模型主动关节","张手 / rad","闭合 / rad"], b.joint_order.map((j,i)=>[j,fmt(c.open[i],4),fmt(c.q[i],4)])) +
      '<p class="gs-note">参与抓取的手指编号：'+esc(c.digits.join("、"))+'</p><details><summary>本批候选校验值</summary><pre>'+esc(b.sha256)+'</pre></details></div>';
  }
  function render() {
    const sampled = state.view === "samples", rows=sampleRows(), b=batch();
    $("gs-asset").value=state.asset;
    $("gs-hands").innerHTML=buttons(hands,"hand",state.side);
    document.querySelectorAll("[data-view]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.view===state.view)));
    const selector=$("gs-selector");
    selector.innerHTML="";
    if (sampled && rows.length) {
      selector.innerHTML='<label for="gs-record">已验收样本</label><select id="gs-record">'+options(rows.map((r,i)=>[r.sample_id,
        (i+1)+' · '+r.sample_id.slice(0,9)+(data.videos[r.sample_id]?' · 有回放':'')]),state.sample)+'</select>';
    } else if (!sampled && b) {
      if (!Number.isInteger(state.candidate) || state.candidate<0 || state.candidate>=b.candidates.length) state.candidate=0;
      selector.innerHTML='<label for="gs-candidate">采样候选</label><select id="gs-candidate">'+options(b.candidates.map((_,i)=>[i,'候选 '+(i+1)]),state.candidate)+'</select>';
    }
    $("gs-context").innerHTML = sampled ? info([["验收样本",rows.length],["不同位姿",poseCount(state.asset,state.side)],["复跑要求","四条物理记录一致"]]) :
      info([["本批候选",b ? b.candidates.length : 0],["随机种子",b ? b.seed : "—"],["手别来源",state.side==="left"?"arm1 / hand1":"arm2 / hand2"]]);
    if (sampled && rows.length) showSample(rows.find(r=>r.sample_id===state.sample));
    else if (!sampled && b) showCandidate(b);
    else $("gs-detail").innerHTML=heading(labels[state.asset],hands[state.side])+'<div class="gs-body"><p>'+ (sampled?"该物体的这只手暂无已验收样本。":"本次线上采样验收未覆盖该物体与手别组合。")+'</p></div>';
    syncUrl();
  }
  function download() {
    const row=sampleRows().find(r=>r.sample_id===state.sample);
    const blob=new Blob([JSON.stringify({release:data.release,sample:row},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob), link=document.createElement("a");
    link.href=url; link.download="grasp-"+row.sample_id+".json"; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  try {
    const response=await fetch("data/grasp-sampling.json"+(window.OL_BUILD ? "?v="+encodeURIComponent(window.OL_BUILD) : ""));
    if (!response.ok) throw Error("HTTP "+response.status);
    data=await response.json();
    assets=[...new Set(data.samples.map(r=>r.asset))].sort((a,b)=>Object.keys(labels).indexOf(a)-Object.keys(labels).indexOf(b));
    for (const a of assets) if (!labels[a]) labels[a]=a;
    choose(assets.includes(state.asset)?state.asset:assets[0], Object.hasOwn(hands,state.side)?state.side:null,state.sample);
    $("gs-metrics").innerHTML=metric("双手达标类别",data.coverage.qualified_categories.length)+metric("已验收样本",data.samples.length)+
      metric("原生取放运行",data.totals.native_runs)+metric("线上采样候选",data.batches.reduce((n,b)=>n+b.candidates.length,0));
    $("gs-asset").innerHTML=options(assets.map(a=>[a,labels[a]]),state.asset);
    $("gs-coverage").innerHTML='<p class="gs-note">同一资产的指令与实测位姿均相差至少 1 mm 或 1°，计为不同位姿。每手各通过至少两个位姿，计入双手达标类别。</p>'+
      '<p class="gs-note">F1 标签索引包含 '+Object.keys(data.surfaces).length+' 个资产，当前 F2 验收目录收录 '+assets.length+' 个资产。</p>'+
      table(["物体","左手位姿","右手位姿","双手达标"],assets.map(a=>[labels[a],poseCount(a,"left"),poseCount(a,"right"),
        Math.min(poseCount(a,"left"),poseCount(a,"right"))>=2 ? "已达标" : "单手覆盖"]))+
      '<small>验收目录 '+esc(data.release)+'</small><small>蒙特卡洛采样器 '+esc(data.sampler)+'</small>';
    $("gs-panel").addEventListener("change",e=>{
      if (e.target.id==="gs-asset") {choose(e.target.value,null,null);state.candidate=0;}
      else if (e.target.id==="gs-record") state.sample=e.target.value;
      else if (e.target.id==="gs-candidate") state.candidate=Number(e.target.value);
      else return;
      render();
    });
    $("gs-panel").addEventListener("click",e=>{
      const btn=e.target.closest("button");if (!btn) return;
      if (btn.dataset.phase) {
        state.phase=btn.dataset.phase;showPhase(sampleRows().find(r=>r.sample_id===state.sample));syncUrl();
        $("gs-phase").querySelector('[data-phase="'+state.phase+'"]').focus({preventScroll:true});return;
      }
      if (btn.dataset.view) state.view=btn.dataset.view;
      else if (btn.dataset.hand) {choose(state.asset,btn.dataset.hand,null);state.candidate=0;}
      else if (btn.dataset.recording) choose(state.asset,null,btn.dataset.recording);
      else if (btn.id==="gs-download") {download();return;}
      else return;
      render();
      if (btn.dataset.hand) $("gs-hands").querySelector('[data-hand="'+state.side+'"]').focus({preventScroll:true});
    });
    render();$("gs-status").hidden=true;$("gs-panel").hidden=false;
  } catch (e) {
    $("gs-status").textContent="F2 发布数据加载失败，请刷新页面重试。";
    console.error("F2 grasp sampling",e);
  }
})();
