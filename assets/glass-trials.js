(() => {
  "use strict";
  const root = document.getElementById("front-content");
  const names = {glass_beaker_50ml:"玻璃烧杯 · 50 mL", glass_beaker_100ml:"玻璃烧杯 · 100 mL",glass_beaker_250ml:"玻璃烧杯 · 250 mL",glass_beaker_500ml:"玻璃烧杯 · 500 mL",erlenmeyer_flask:"锥形瓶",glass_test_tube_20ml:"玻璃试管 · 20 mL",three_neck_flask:"三颈烧瓶",clear_reagent_bottle_small:"透明试剂瓶 · 小",clear_reagent_bottle_large:"透明试剂瓶 · 大",brown_reagent_bottle_small:"棕色试剂瓶 · 小",brown_reagent_bottle_large:"棕色试剂瓶 · 大",Glass_Graduated_Cylinder_500ml:"玻璃量筒 · 500 mL"};
  Object.assign(names,{burette:"滴定管",Mercury_Thermometer:"玻璃温度计",Funnel:"漏斗",glass_cylinder_100ml:"玻璃量筒 · 100 mL",glass_test_tube_50ml:"玻璃试管 · 50 mL",Erlenmeyer_Flask_With_Stopper:"带塞锥形瓶",straight_condenser:"直形冷凝管",spherical_condenser:"球形冷凝管",coiled_condenser:"蛇形冷凝管",dropper:"滴管",Pipette:"移液管",Alcohol_Lamp:"酒精灯",brown_volumetric_flask_250ml:"棕色容量瓶 · 250 mL",clear_volumetric_flask_250ml:"透明容量瓶 · 250 mL",clear_volumetric_flask_500ml:"透明容量瓶 · 500 mL",clear_volumetric_flask_1000ml:"透明容量瓶 · 1000 mL",Thermometer_Sleeve:"温度计套管",Sample_Tube_With_Stopper:"带塞样品管"});
  const sideName = side => side === "right" ? "右手" : "左手";
  const reasons={DIGIT_PRESSURE_LIMIT:"单指受力超限",ASSEMBLY_DIGIT_PRESSURE_LIMIT:"抓取组合器皿时单指受力超限",CUP_TILT:"器皿倾斜超限",NO_CONFIRMED_LANDING_SUPPORT:"未确认台面承托",PLACEMENT_OR_RELEASE_FAILED:"放置或松手失败",NO_STABLE_MEASURED_OPPOSED_GRAVITY_CERTIFICATE:"对向接触未能稳定承重",UNEXPECTED_ROBOT_CONTACT:"出现计划外机器人接触",CARRY_LOST:"搬运中失去抓持",AIR_HOLD_FAILED:"悬停未通过"};
  const outcome=code=>reasons[code]||code||"—";
  function recordingLabel(row) {
    let label=sideName(row.side)+" · 第 "+row.n+" 次";
    if(row.thumb_axis_offset_rad) {
      label+=row.thumb_axis_offset_rad.some(v=>v!==0)?" · 调整拇指后":" · 原始拇指角度";
    } else if(row.id.startsWith("guarded_bottle_right_")) {
      label+=" · 减速闭合";
    } else if(row.id.startsWith("room_retarget_") || row.id.startsWith("wide_")) {
      if(row.yaw!=null)label+=" · 偏航 "+row.yaw+"°";
    } else if(row.relative_to_source_wrist) {
      label+=" · 按实测腕位施加采样偏移";
    } else if(row.empirical_after_certificate) {
      label+=" · 关键点预检后的实抓对照";
    } else if(row.id.includes("_ranked")) {
      label+=" · 新采样手势";
    }
    return label;
  }
  function node(tag, value, cls) {
    const el=document.createElement(tag);
    if (value!==undefined) el.textContent=value;
    if (cls) el.className=cls;
    return el;
  }
  function select(label,options,onchange) {
    const wrap=node("label",label+" "), input=node("select");
    for(const [id,title] of options){const opt=node("option",title);opt.value=id;input.append(opt);}
    input.onchange=()=>onchange(input.value);wrap.append(input);return wrap;
  }
  function rotationDegrees(matrix) {
    if(!matrix)return '—';
    const [a,b,c]=matrix;
    const pitch=Math.atan2(-c[0],Math.hypot(a[0],b[0]));
    const aligned=Math.hypot(a[0],b[0])>1e-8;
    const roll=aligned?Math.atan2(c[1],c[2]):Math.atan2(-b[2],b[1]);
    const yaw=aligned?Math.atan2(b[0],a[0]):0;
    return [roll,pitch,yaw].map(v=>(v*180/Math.PI).toFixed(1)+'°').join(' / ');
  }
  function table(headers,rows) {
    const box=node("div",undefined,"front-overflow"),t=node("table"),head=node("thead"),tr=node("tr"),body=node("tbody");
    headers.forEach(h=>tr.append(node("th",h)));head.append(tr);t.append(head,body);
    for(const row of rows){const tr=node("tr");for(const x of row){const td=node("td");if(x instanceof Node)td.append(x);else td.textContent=x;tr.append(td);}body.append(tr);}
    box.append(t);return box;
  }
  
  function showFrameMeasurements(figure, video, trace) {
    const phases={INITIALIZE:"静置",APPROACH:"接近",REGISTER_OPEN:"张手对位",CLOSE:"闭合",PRELOAD:"预载",LIFT:"抬升",AIR_HOLD:"悬停",CARRY:"搬运",PLACE:"放回",SETTLE:"落稳",OPEN:"松开",CLEAR_FINGERS:"手指撤离",RETREAT:"退回",OBSERVE:"观察"};
    const values=node("p",undefined,"front-readout");
    function draw(time) {
      const index=Math.min(trace.samples.length-1,Math.max(0,Math.floor(time*trace.fps+1e-6)));
      const [phase,height,thumb,force]=trace.samples[index];
      const parts=[phases[phase]||phase,"物体质心抬升 "+height.toFixed(1)+" mm"];
      if(thumb!=null)parts.push("拇指尖相对指根 "+thumb.toFixed(1)+" mm");
      parts.push("最大单指受力 "+force.toFixed(2)+" N");
      values.textContent=parts.join("　·　");
    }
    for(const event of ["timeupdate","seeked","loadedmetadata"])video.addEventListener(event,()=>draw(video.currentTime));
    if(video.requestVideoFrameCallback){
      function frame(_,meta){
        if(!video.isConnected)return;
        if(!video.seeking && (!video.paused || Math.round(meta.mediaTime*trace.fps)===Math.floor(video.currentTime*trace.fps+1e-6)))draw(Math.round(meta.mediaTime*trace.fps)/trace.fps);
        video.requestVideoFrameCallback(frame);
      }
      video.requestVideoFrameCallback(frame);
    }
    draw(0);figure.append(values);
    const jumps=node("div",undefined,"front-jump");
    for(const [phase,title] of [["CLOSE","闭合"],["LIFT","抬升"],["AIR_HOLD","悬停"],["PLACE","放回"]]){
      const first=trace.samples.findIndex(r=>r[0]===phase);
      if(first<0)continue;
      const jump=node("button","看"+title);jump.type="button";
      jump.onclick=()=>{video.currentTime=(first+.25)/trace.fps;draw(video.currentTime);};
      jumps.append(jump);
    }
    if(jumps.childElementCount)figure.append(jumps);
  }
  const pct=(n,d)=>d?n+" / "+d+"（"+Math.round(100*n/d)+"%）":"—";
  const fmt=(v,n=1)=>Number.isFinite(v)?v.toFixed(n):"—";
  const title=id=>names[id]||id;
  const groupRows=g=>Object.values(g.assets).flatMap(a=>a.trials);
  function disclosure(label,...content){
    const d=node("details");d.append(node("summary",label),...content);return d;
  }
  function cameraDownload(row) {
    const link=node("a","下载本次 Isaac Sim 录像（MP4）");
    link.href=row.video;
    link.download=row.id+"_"+row.side+".mp4";
    if(location.protocol!=="file:")link.onclick=async event=>{
      event.preventDefault();
      try{
        const response=await fetch(row.video);
        if(!response.ok)throw Error();
        const bytes=await response.arrayBuffer();
        if(row.video_sha256){
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
          if(hash!==row.video_sha256)throw Error();
        }
        const url=URL.createObjectURL(new Blob([bytes],{type:"video/mp4"}));
        const save=node("a");save.href=url;save.download=link.download;save.click();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch{link.textContent="下载失败，点击重试";}
    };
    return link;
  }
  function mouthDown(asset,row){
    return /^glass_test_tube_(20|50)ml$/.test(asset) && row.initial_world_from_object?.[2]?.[2]<0;
  }
  function contactPlayer(row){
    const figure=node("figure",undefined,"front-film");
    const layer=node("div",undefined,"front-visual");
    const video=node("video");video.controls=true;video.playsInline=true;video.preload="metadata";video.src=row.video;
    if(row.poster)video.poster=row.poster;
    layer.append(video);figure.append(layer,cameraDownload(row));
    if(row.capture_revision)figure.append(node("figcaption",(row.capture_revision==="worktop-optics-v6"?"Isaac Sim RTX 路径追踪。":"")+"主画面显示本次试验的手、器皿与台面。右上角记录同一时刻的完整实验室工位。"));
    const trace=row.contact_review;
    if(trace){
      const canvas=node("canvas");canvas.width=1280;canvas.height=720;canvas.setAttribute("aria-hidden","true");layer.append(canvas);
      const ctx=canvas.getContext("2d"),readout=node("p",undefined,"front-contact-readout");
      let mode="retained";
      const choices=[["retained","简化后"],["both","原始和保留点"],["raw","原始接触"]];
      if(trace.planned_targets)choices.push(["planned","采样参考目标与实际保留点"]);
      choices.push(["off","关闭标记"]);
      const modes=select("接触点图层",choices,v=>{mode=v;draw(video.currentTime);});
      function draw(time){
        const index=Math.max(0,Math.min(trace.samples.length-1,Math.floor(time*trace.fps+1e-6)));
        const [raw,n,points,kept]=trace.samples[index],set=new Set(kept);
        ctx.clearRect(0,0,1280,720);
        function marker(p,keep){
          if(!p || p[0]<51 || p[0]>1229 || p[1]<30 || p[1]>720 || (p[0]>955 && p[1]>=35 && p[1]<=215))return;
          const [x,y]=p;
          ctx.beginPath();ctx.arc(x,y,keep?6:4,0,Math.PI*2);
          ctx.fillStyle=keep?"#00f5bf":"#ffbd40";ctx.fill();ctx.lineWidth=2;ctx.strokeStyle="#10212d";ctx.stroke();
        }
        if(mode==="raw"||mode==="both")points.forEach(p=>marker(p,false));
        if(mode==="planned"){
          for(const p of trace.planned_targets.pixels[index]){
            if(!p||p[0]<51||p[0]>1229||p[1]<30||p[1]>720||(p[0]>955&&p[1]<=215))continue;
            const [x,y]=p;ctx.beginPath();ctx.moveTo(x-8,y);ctx.lineTo(x+8,y);ctx.moveTo(x,y-8);ctx.lineTo(x,y+8);
            ctx.lineWidth=5;ctx.strokeStyle="#172730";ctx.stroke();ctx.lineWidth=2.5;ctx.strokeStyle="#ff8fe5";ctx.stroke();
          }
        }
        if(mode==="both"||mode==="retained"||mode==="planned")points.forEach((p,i)=>{if(set.has(i))marker(p,true);});
        readout.textContent="物理步 "+index*80+" · 原始 "+raw+" 点 · "+(n!=null?"保留 "+n+" 点，抗重力检验通过":raw?"未形成通过抗重力检验的子集":"尚无受力接触");
      }
      for(const ev of ["timeupdate","seeked","loadedmetadata"])video.addEventListener(ev,()=>draw(video.currentTime));
      if(video.requestVideoFrameCallback){const next=(_,m)=>{if(!video.isConnected)return;if(!video.seeking && (!video.paused || Math.round(m.mediaTime*trace.fps)===Math.floor(video.currentTime*trace.fps+1e-6)))draw(Math.round(m.mediaTime*trace.fps)/trace.fps);video.requestVideoFrameCallback(next);};video.requestVideoFrameCallback(next);}
      draw(0);figure.append(modes,readout);figure.append(node("p","橙点是原始受力接触，绿点是保留点。标记投影于手部主画面，同一物理步取样。"+(trace.planned_targets?" 粉色十字是该候选使用的参考接触目标，随原器皿移动，可与实际保留点比较。":"")+"","gs-note"));
      const first=trace.samples.findIndex(s=>s[1]!=null&&s[1]<s[0]);
      if(first>=0){const jump=node("button","看首次减少接触点");jump.type="button";jump.onclick=()=>{video.pause();video.currentTime=(first+.1)/trace.fps;draw(video.currentTime);};figure.append(jump);}
    }
    if(row.frame_measurements)showFrameMeasurements(figure,video,row.frame_measurements);
    return figure;
  }
  function evidence(row){
    const div=node("div",undefined,"front-evidence");const trace=row.contact_review;
    const prop=trace?.proposal;
    if(prop){
      div.append(node("p","种子 "+prop.seed+" · "+prop.draws+" 次抽样 → "+prop.valid+" 个有效候选 → 执行第 "+prop.rank+" 名 · "+sideName(row.side)+" "+row.actual_hand+" / "+row.actual_arm));
      if(trace.wrist_samples){
        const cloud=trace.wrist_samples,box=node("details"),summary=node("summary","查看本次腕部采样分布");
        const c=node("canvas");c.width=400;c.height=274;c.style.maxWidth="100%";c.setAttribute("aria-label","本次所有腕部样本相对各自关键点参考腕位的 XY 偏移，单位毫米");
        const g=c.getContext("2d");g.fillStyle="#17272e";g.fillRect(0,0,c.width,c.height);g.strokeStyle="#52646a";
        g.beginPath();g.moveTo(48,132);g.lineTo(350,132);g.moveTo(200,14);g.lineTo(200,248);g.stroke();
        const point=(i,color,r)=>{const [x,y]=cloud.xy_mm[i];g.beginPath();g.arc(200+x*226,132-y*226,r,0,Math.PI*2);g.fillStyle=color;g.fill();};
        cloud.xy_mm.forEach((_,i)=>point(i,"#95a4aa",2));cloud.valid_indices.forEach(i=>point(i,"#20dbc0",3));point(cloud.executed_index,"#ffd15c",6);
        g.fillStyle="#fff";g.font="13px sans-serif";g.fillText("X  +0.5 mm",294,151);g.fillText("Y  +0.5 mm",210,22);g.fillText("0",184,147);
        box.append(summary,c,node("p","灰色为原始抽样，绿色为通过筛选的候选，黄色为录像实际执行的候选。坐标表示腕部相对各自参考腕位的 X、Y 偏移；筛选同时检查三维腕姿与手指关节。","gs-note"));div.append(box);
      }
      div.append(disclosure("核对这次采样与录像",node("code","采样版本 "+prop.release+"\n候选 "+prop.candidate_sha256+"\n计划 "+trace.plan_sha256+"\n物理记录 "+trace.native_sha256+"\n录像 "+trace.video_sha256)));
    }else if(row.proposal_draws!=null){
      div.append(node("p","本次抽样 "+row.proposal_draws+" 次，得到 "+row.proposal_valid+" 个候选"+(row.seed!=null?"，种子 "+row.seed:"")+(row.selected_rank?"，执行排名第 "+row.selected_rank+" 的候选。":"。")));
    }else{div.append(node("p","本次执行已保存的"+sideName(row.side)+"控制器。抓姿和位姿使用本次计划，物理记录随录像核验。","gs-note"));}
    if(trace){
      const save=node("button","下载本次采样与逐帧接触数据");save.type="button";
      save.onclick=()=>{
        const doc={trial:row.id,hand:row.actual_hand,arm:row.actual_arm,seed:row.seed,initial_world_from_object:row.initial_world_from_object,stage_pass:row.stage_pass,frame_measurements:row.frame_measurements,...trace};
        const url=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:"application/json"}));
        const a=node("a");a.download=row.id+".json";a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      };
      div.append(save);
    }
    if(trace?.endpoints.length){
      const labels={PRELOAD:"预载",AIR_HOLD:"悬停",CARRY:"搬运"};
      div.append(disclosure("控制器保存的阶段关键点",table(["阶段","物理步","原始接触","保留点"],trace.endpoints.map(q=>[labels[q.phase]||q.phase,q.tick,q.raw,q.retained]))));
    }else if(row.keypoints && Object.values(row.keypoints).some(k=>k.retained!=null)){
      div.append(disclosure("本次物理执行保存的关键点",table(["阶段","原始","保留"],Object.entries(row.keypoints).filter(([,q])=>q.retained!=null).map(([p,q])=>[p,q.raw,q.retained]))));
    }
    return div;
  }
  function render(data){
    const previous=document.getElementById("previous-experiments");
    function openSection(){
      const target=document.getElementById(location.hash.slice(1));
      if(previous && target && (target===previous || previous.contains(target)))previous.open=true;
    }
    openSection();window.addEventListener("hashchange",openSection);
    root.replaceChildren();
    const sets=data.series,sampled=sets.find(g=>g.id==="room_sampled"),fixed=sets.find(g=>g.id==="room_ten"),room=sets.find(g=>g.id==="room");
    let group=sampled||room||sets[0],asset="clear_reagent_bottle_large",trial=null,tab="efficiency",rateGroup="room_sampled";
    const controls=node("div",undefined,"front-control"),viewer=node("section"),nav=node("div",undefined,"front-report-tabs"),report=node("section");
    root.append(controls,viewer,nav,report);
    function open(g,a,id){group=g;asset=a;trial=id||null;refresh();}
    function action(label,fn){const b=node("button",label);b.type="button";b.onclick=fn;return b;}
    function refresh(){
      const ids=Object.keys(group.assets);if(!group.assets[asset])asset=ids[0];
      const trials=group.assets[asset].trials,films=trials.filter(r=>r.video);
      const best=films.find(r=>r.capture_revision==="worktop-optics-v6" && r.complete && r.side==="right")||films.find(r=>r.capture_revision==="worktop-optics-v6" && r.pickup)||films.find(r=>r.capture_revision==="worktop-optics-v6")||films.find(r=>r.contact_review?.proposal&&r.complete&&r.side==="right")||films.find(r=>r.contact_review&&r.pickup)||films.find(r=>r.contact_review)||films.find(r=>r.complete)||films[0];
      const selected=films.find(r=>r.id===trial)||best;trial=selected?.id;
      const make=(label,opts,value,fn)=>{const w=select(label,opts,fn);w.querySelector("select").value=value;return w;};
      controls.replaceChildren(make("实验",sets.map(g=>[g.id,g.title]),group.id,v=>open(sets.find(g=>g.id===v),asset)),make("器皿",ids.map(k=>[k,title(k)]),asset,v=>open(group,v)));
      if(films.length)controls.append(make("录像",films.map(r=>[r.id,recordingLabel(r)+" · "+(r.complete?"完整取放":r.pickup?"已抓起":"未抓起")]),trial,v=>open(group,asset,v)));
      viewer.replaceChildren();
      if(selected){
        viewer.append(contactPlayer(selected),evidence(selected));
        if(mouthDown(asset,selected))viewer.append(node("p","本次初始位姿的试管开口朝下。正向抓放验收须从开口朝上开始。"));
        const v=selected;viewer.append(node("p",sideName(v.side)+" · 峰值抬升 "+fmt(v.peak)+" mm · 合格悬停 "+fmt(v.hold,2)+" s · "+(v.complete?"完整取放":(v.pickup?"已抓起":"未抓起")+" · "+outcome(v.outcome))+(v.thumb_tip_to_base==null?"":" · 拇指尖相对指根最低 "+fmt(v.thumb_tip_to_base)+" mm")));
        const links=node("div",undefined,"front-jump");
        function add(text,clip){if(clip){const a=node("a",text);a.href=clip.video;links.append(a);}}
        if(group.id==="room_sampled")add("五类器皿的采样、接触点与实抓合集",data.sampled_optical_movie);
        if(["room","room_ten","room_sampled"].includes(group.id)){add("同手不同摆位",data.wide_room_pairs?.[asset]);add("两个摆位并排播放",data.room_pose_pairs?.[asset]);add("原始与调整后的右手",data.thumb_comparisons?.[asset]);}
        const side=data.right_closeups?.[v.id];if(side&&side.native_sha256===v.native_sha256)add("右手拇指侧面特写",side);
        const cap=data.cap_comparison;
        if(cap && cap.trial===v.id && cap.native_sha256===v.native_sha256){
          const a=node("a","同一悬停帧的瓶盖与手指渲染对照");a.href=cap.photo;links.append(a);
        }
        if(data.bottle_variants && asset.includes("reagent_bottle")){
          const a=node("a","四种试剂瓶的原生渲染对照");a.href=data.bottle_variants.photo;links.append(a);
        }
        if(location.protocol.startsWith("http")){
          const url=new URL(location.href);url.searchParams.set("trial",v.id);url.searchParams.set("group",group.id);url.hash="front-camera";
          const link=node("a","这次试验的固定链接");link.href=url.href;links.append(link);
        }
        if(links.childElementCount)viewer.append(links);
      }else{viewer.append(node("p","该组当前没有已核验的录像。"));}
      showReport();
    }
    const tabs=[["efficiency","效率"],["generalization","测试泛化范围"],["stages","不同阶段的成功率"]];
    nav.setAttribute("aria-label","实验统计");nav.setAttribute("role","group");
    function showReport(){
      nav.replaceChildren();for(const [id,label] of tabs){const btn=action(label,()=>{tab=id;showReport();});btn.setAttribute("aria-pressed",String(id===tab));nav.append(btn);}
      report.replaceChildren(node("h3",tabs.find(t=>t[0]===tab)[1]));
      const csvName={efficiency:"review-efficiency.csv",generalization:"review-generalization.csv",stages:"review-stage-rates.csv"}[tab];
      const csv=data.review_exports?.[csvName];
      if(csv){
        const link=node("a","下载"+tabs.find(t=>t[0]===tab)[1]+"表（CSV）");
        link.href=csv.path;link.download=csvName;report.append(link);
      }
      if(tab==="efficiency"){
        const times=[];
        for(const [id,stats] of Object.entries(data.timing))for(const side of ["left","right"]){
          const warm=stats.find(s=>s.side===side&&s.method==="正式快速入口 · 已载入"),cold=stats.find(s=>s.side===side&&s.method==="正式快速入口 · 冷启动");
          if(warm?.draws && cold)times.push([title(id),sideName(side),warm.valid+" / "+warm.draws,fmt(warm.median_s*1000,2)+" ms",fmt(cold.median_s,2)+" s",Math.round(warm.rate)]);
        }
        report.append(node("p","正式采样版本 "+data.sampler_release.slice(0,12)+"。每个种子请求 256 个抓姿。每批耗时取三个种子的中位数，吞吐量用三批有效候选总数除以三批热运行总耗时。"),table(["器皿","源手","三批有效 / 总抽样","已载入 · 每批","冷启动 · 每批","有效候选 / 秒"],times));
        const catalog=data.inventory_batch;
        if(catalog){
          const actual=catalog.results.filter(r=>r.draws>0),valid=catalog.results.filter(r=>r.valid>0);
          report.append(disclosure("全部玻璃器皿的同手采样覆盖",node("p","本批共请求 "+catalog.results.length+" 个器皿与手的组合，其中 "+actual.length+" 个实际开始抽样，"+valid.length+" 个得到有效候选。整批 "+fmt(catalog.wall_s,2)+" s，包含载入 "+fmt(catalog.load_s,2)+" s。"),
            table(["器皿","源手","请求 / 实抽","有效候选","状态"],catalog.results.map(r=>[title(r.asset.replace(/^sl:/,"")),sideName(r.hand),r.requested_draws+" / "+r.draws,r.valid,r.status==="no_same_hand_anchor"?"缺少同手参考":r.valid?"有候选":"零候选"]))));
        }
        const work=data.sampled_batch_latency;
        if(work)report.append(disclosure("五类器皿相同十个请求的批量用时",node("p","各行包含启动至写完候选文件的时间。版本 "+work.version.slice(0,12)+"。"),table(["调用方式","进程","实际抽样","有效候选","总用时"],work.runs.map(r=>[r.method==="batch"?"批量":"逐次启动",r.launches,r.results.reduce((n,s)=>n+s.draws,0),r.results.reduce((n,s)=>n+s.valid,0),fmt(r.wall_s,2)+" s"]))));
        if(sampled){
          const timeRows=Object.entries(sampled.assets).map(([id,a])=>{
            const trials=a.trials.filter(r=>r.state==="measured");
            function median(key){
              const values=trials.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b);
              if(!values.length)return "—";
              const mid=Math.floor(values.length/2);
              const seconds=values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
              return fmt(key==="proposal_compute_s"?seconds*1000:seconds,2);
            }
            const timed=trials.filter(r=>Number.isFinite(r.native_wall_s));
            return [title(id),timed.length+" / "+a.trials.length,...["proposal_compute_s","arm_ik_s","native_wall_s"].map(median),
              timed.length?fmt(timed.reduce((sum,r)=>sum+r.native_wall_s,0)/60,2):"—","未记录"];
          });
          const version=groupRows(sampled).find(r=>r.proposal_release)?.proposal_release;
          const heading=node("h4","从采样出手势到 Isaac Sim 完成验证");
          const note=node("p","纯采样从已载入的采样器收到种子起，到候选手势生成并排好序为止。前三个耗时列取各试次的中位数，失败试次也纳入计时。累计列将各次验证相加。十次整组墙钟需要记录整组首次启动和最后结束的时刻；这批历史试次缺少该记录。采样版本 "+(version||"").slice(0,12)+"。");
          const summary=table(["器皿","实跑计时 / 预排","纯采样（ms）","机械臂规划（s）","单次原生验证（s）","累计原生验证（min）","十次整组墙钟"],timeRows);
          report.prepend(heading,note,summary);
        }
      }else if(tab==="generalization"){
        const models=Object.entries(data.inventory).filter(([id])=>id!=="burette");
        report.append(node("p","物化实验室耗材台已实测 "+models.filter(([,r])=>r.lab_executions>0).length+" / "+models.length+" 个独立玻璃模型。五类器皿各做 10 个固定抓姿摆位，并另做每类 10 个独立采样种子。"));
        report.append(table(["验证范围","模型 / 摆位","手与物体如何变化"],[
          ["固定抓姿的小扰动","5 类 × 10 位姿","X、Y 各 ±2 mm，偏航 ±3°。20 mL 试管、试剂瓶、移液管、漏斗左右各五次，250 mL 容量瓶这组十次用左手。"],
          ["重新采样","5 类 × 10 种子","每次重新抽样，X、Y 各 ±2 mm，偏航 ±3°。前四类左右手各五次，250 mL 容量瓶十次用左手。"],
          ["平移与旋转","5 类同手录像对照","另测横移 14 至 18 mm 的摆位，偏航 −20° 或 +18°。"],
          ["器皿覆盖",models.length+" 个独立源模型","按原 USD 和物理回执核验。带塞等组合仪器要求所有部件同时离台。"]]));
        report.append(disclosure("查看各器皿的耗材台结果",table(["器皿","实跑","录像","抓起 / 实跑","完整 / 实跑"],models.map(([k,i])=>{
          const seen=new Map();for(const g of [room,fixed,sampled].filter(Boolean))for(const r of (g.assets[k]?.trials||[]))if(r.state==="measured")seen.set(r.native_sha256,r);
          const rows=[...seen.values()],g=[room,fixed,sampled].find(b=>b?.assets[k]?.trials.some(r=>r.video));return [g?action(title(k),()=>open(g,k)):title(k),rows.length,i.lab_recordings,pct(rows.filter(r=>r.pickup).length,rows.length),pct(rows.filter(r=>r.complete).length,rows.length)];
        }))),node("p","滴定管目录与移液管使用同一份模型，待有独立几何和标注后另行计入。","gs-note"));
      }else{
        const g=rateGroup==="room_ten"?fixed:sampled;
        if(!g)return;
        const chooser=makeGroup();report.append(chooser,node("p","累计成功率的分母是已判定试次，规划失败也计入。悬停要求带载离台 ≥25 mm 并连续保持 ≥0.5 s；搬运要求水平移动 ≥20 mm。"));
        const inverted=Object.entries(g.assets).flatMap(([id,a])=>a.trials.filter(r=>mouthDown(id,r)));
        if(inverted.length)report.append(node("p","本组有 "+inverted.length+" 次试管开口朝下。下表记录当时工况的成功率，这些试次在开口朝上的验收中计为未验证。"));
        const stages=[["lift","带载离台 ≥25 mm"],["hold","悬停 ≥0.5 s"],["carry","搬运 ≥20 mm"],["release","放稳、松手并撤回"]];
        const passes=(r,key)=>key==="sample"?r.proposal_valid>0:key==="route"?r.selected_rank>0:r.stage_pass?.[key];
        const pipeline=g===sampled?[["sample","采到同手候选"],["route","候选通过机械臂轨迹检查"],...stages]:stages;
        const total=groupRows(g),terminal=total.filter(r=>["measured","no_candidates","no_arm_route"].includes(r.state));
        report.append(table(["阶段","通过 / 已判定","通过 / 上一阶段"],pipeline.map(([key,name],i)=>{const pass=terminal.filter(r=>passes(r,key)).length;const prev=i?terminal.filter(r=>passes(r,pipeline[i-1][0])).length:terminal.length;return [name,pct(pass,terminal.length),pct(pass,prev)];})));
        report.append(table(["器皿","已判定 / 预排","离台","悬停","搬运","完整取放"],Object.entries(g.assets).map(([id,a])=>{const ran=a.trials.filter(r=>["measured","no_candidates","no_arm_route"].includes(r.state));return [action(title(id),()=>open(g,id)),ran.length+" / "+a.trials.length,...stages.map(([key])=>pct(ran.filter(r=>r.stage_pass?.[key]).length,ran.length))];})));
        const byHand=Object.entries(g.assets).flatMap(([id,a])=>["left","right"].map(hand=>{
          const rows=a.trials.filter(r=>r.side===hand&&["measured","no_candidates","no_arm_route"].includes(r.state));
          const pose=rows.filter(r=>r.thumb_tip_to_base!=null);
          return [title(id),sideName(hand),rows.length,pct(rows.filter(r=>r.pickup).length,rows.length),pct(rows.filter(r=>r.complete).length,rows.length),pct(pose.filter(r=>r.thumb_tip_to_base>0).length,pose.length)];
        }));
        report.append(disclosure("按左右手查看结果",table(["器皿","源手","已判定","合格悬停","完整取放","接近至悬停拇指尖高于指根 / 有记录"],byHand)));
        function makeGroup(){const w=select("统计组",[["room_sampled","每次重新蒙特卡洛采样"],["room_ten","固定抓姿、改变物体摆位"]],v=>{rateGroup=v;showReport();});w.querySelector("select").value=rateGroup;return w;}
      }
      const trials=group.assets[asset].trials;
      report.append(disclosure("所选器皿的逐次记录",node("p",group.protocol),table(["试次","手","X / Y mm","偏航","悬停","完整取放","终止原因"],trials.map(r=>[r.video?action(String(r.n),()=>open(group,asset,r.id)):r.n,sideName(r.side),r.dx==null?"—":fmt(r.dx)+" / "+fmt(r.dy),r.yaw==null?"—":fmt(r.yaw)+"°",r.state==="measured"?(r.pickup?"通过":"未通过"):"—",r.state==="measured"?(r.complete?"通过":"未通过"):"—",r.complete?"—":outcome(r.outcome||r.state)]))));
    }
    const query=new URLSearchParams(location.search);
    if(query.has("trial")){
      const wanted=query.get("trial");const match=sets.find(g=>(!query.get("group")||g.id===query.get("group"))&&groupRows(g).some(r=>r.id===wanted&&r.video));
      if(match){group=match;asset=Object.keys(group.assets).find(k=>group.assets[k].trials.some(r=>r.id===wanted));trial=wanted;}
    }
    refresh();
  }
  fetch("data/glass-trials.json"+(window.OL_BUILD?"?v="+encodeURIComponent(window.OL_BUILD):""))
    .then(r=>{if(!r.ok)throw Error(r.status);return r.json();}).then(render).catch(()=>{root.textContent="暂时无法读取玻璃仪器实验记录，请刷新重试。";});
})();
