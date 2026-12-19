(async function () {
  "use strict";
  const el = id => document.getElementById(id);
  const esc = OL.esc;
  const number = (v, n=1) => Number(v).toFixed(n);
  const pct = (n, d) => d ? n + "/" + d + " (" + Math.round(100*n/d) + "%)" : "—";
  const arms = {left:"左手 · arm1 / hand1",right:"右手 · arm2 / hand2"};
  const prettySide = s => s === "left" ? "左手" : "右手";
  const unique = a => Array.from(new Set(a));
  function options(node, entries, preferred) {
    node.replaceChildren(...entries.map(([id, label]) => new Option(label, id)));
    if (entries.some(([id]) => id === preferred)) node.value=preferred;
  }
  function table(head, rows) {
    return '<div class="gb-scroll"><table class="gb-table"><thead><tr>'+head.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td'+(i===r.length-1?' class="gb-reason"':'')+'>'+esc(String(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  try {
    const response=await fetch("data/grasp-benchmark.json"+(window.OL_BUILD?"?v="+encodeURIComponent(window.OL_BUILD):""));
    if(!response.ok) throw new Error("HTTP "+response.status);
    const d=await response.json();
    const name=x=>d.names[x]||x.replace(/^sl:/,"");
    const films=d.films;
    const outcomes=new Map([...d.trials,...(d.holdout||[]),...(d.fresh||[]),...(d.pilots||[]),...(d.tracking||[]),...(d.guarded||[])].filter(t=>t.film).map(t=>[t.film,t]));
    const film=el("gb-film"), asset=el("gb-asset"), side=el("gb-side"), pose=el("gb-pose");
    const assets=unique(films.map(r=>r.asset)).sort((a,b)=>name(a).localeCompare(name(b),"zh"));
    const describe=r=>r.kind==="strict"?"关键点验收回放":r.kind==="trial"?"扰动试验 "+r.trial:r.kind==="holdout"?"调压复测 "+r.trial:r.kind==="pilot"?"调压开发试验":r.kind==="tracking"?"按位姿重新规划 "+r.trial:r.kind==="guarded"?"新候选 · 预抓反馈":r.kind==="centered"?"接触位置校正试验":r.kind==="fresh"?"新采样候选 1":"位姿 "+r.pose;
    function trialLabel(r){
      const t=outcomes.get(r.id);
      return t?(t.complete?"完成取放":t.pickup?"悬停后中断":t.lifted?"抓起后未稳持":"未达抓起标准"):"";
    }
    function attitude(r){
      const tilt=Math.acos(Math.max(-1,Math.min(1,r.matrix[2][2])))*180/Math.PI;
      return {tilt,label:tilt<=20?"正立":tilt>=160?"倒置":Math.abs(tilt-90)<=20?"侧放":"倾斜"};
    }
    function showFilm() {
      const r=films.find(x=>x.id===pose.value);
      if(!r) return;
      film.pause();film.poster=r.poster;film.src=r.src;film.load();
      const m=r.matrix;
      const yaw=number(Math.atan2(m[1][0],m[0][0])*180/Math.PI);
      const stats=[["实际机构",arms[r.side]],["初始 X / Y / Z",r.xyz.map(x=>number(1000*x)).join(" / ")+" mm"],["初始偏航",yaw+"°"],["器皿轴与竖直夹角",attitude(r).label+" · "+number(attitude(r).tilt)+"°"],[r.kind==="rtx"?"抬升结束时高度增量":"最大抬升",number(r.lift)+" mm"],["记录帧数",r.frames]];
      if(r.hold!=null) stats.push(["悬停",number(r.hold,2)+" s"]);
      if(r.carry!=null) stats.push(["搬运距离",number(r.carry)+" mm"]);
      el("gb-film-info").innerHTML="<h3>"+esc(name(r.asset))+"</h3><p class='gb-info'>"+esc(describe(r)+" · "+({rtx:"PhysX 实测轨迹 · Isaac RTX 回放",strict:"原生取放与独立复跑",trial:"本轮原生试验 · 实测轨迹回放",holdout:"新种子 · 调压后的实测轨迹",pilot:"控制器调压开发试验",fresh:"冷启动新候选 · 实测轨迹",guarded:"同一新候选 · 预抓控制复测",tracking:"已知物体位姿 · 对应机械臂重新规划",centered:"按本手实测接触位置调整"}[r.kind]))+"</p><dl>"+stats.map(([k,v])=>"<dt>"+esc(k)+"</dt><dd>"+esc(String(v))+"</dd>").join("")+"</dl>";
      const link=document.createElement("a"),url=new URL(location.href);
      url.searchParams.set("clip",r.id);url.hash="simulation";link.href=url.href;link.textContent="此回放的链接";el("gb-film-info").appendChild(link);
      const trial=outcomes.get(r.id);
      if(trial?.trace && trial.plan_file){
        const links=document.createElement("p");
        for(const [label,path] of [["实测轨迹 CSV.gz",trial.trace],["本次控制计划 JSON",trial.plan_file]]){
          const a=document.createElement("a");a.href=path;a.download="";a.textContent=label;
          links.append(a,"　");
        }
        el("gb-film-info").append(links);
      }
      if(trial && trial.keypoints) {
        const box=document.createElement("div");
        const phaseNames={PRELOAD:"预载",AIR_HOLD:"悬停",CARRY:"搬运"};
        for(const [phase,frame] of Object.entries(trial.keypoints)){
          const btn=document.createElement("button");btn.type="button";
          btn.textContent=(phaseNames[phase]||phase)+" · "+frame.raw+" → "+frame.retained+" 个接触点";
          btn.addEventListener("click",()=>{
            const seek=()=>{film.pause();film.currentTime=Math.min(frame.tick/480,film.duration);};
            if(film.readyState>=1) seek();else film.addEventListener("loadedmetadata",seek,{once:true});
            points.innerHTML=table(["指垫","世界 XYZ (mm)","法向力 (N)"],frame.points.map(p=>[p[0].split("/").pop(),p[1].map(x=>number(1000*x)).join(" / "),number(p[3],2)]));
          });
          box.appendChild(btn);
        }
        const points=document.createElement("div");box.appendChild(points);
        el("gb-film-info").appendChild(box);
      }
    }
    function changeHand(){
      options(pose,films.filter(r=>r.asset===asset.value&&r.side===side.value).map(r=>[r.id,[describe(r),attitude(r).label,trialLabel(r)].filter(Boolean).join(" · ")]),pose.value);
      showFilm();
    }
    function changeAsset(){
      options(side,unique(films.filter(r=>r.asset===asset.value).map(r=>r.side)).sort().map(s=>[s,arms[s]]),side.value);
      changeHand();
    }
    const requested=films.find(r=>r.id===new URLSearchParams(location.search).get("clip"));
    options(asset,assets.map(a=>[a,name(a)]),requested?requested.asset:"sl:glass_beaker_250ml");
    asset.addEventListener("change",changeAsset);side.addEventListener("change",changeHand);pose.addEventListener("change",showFilm);
    el("gb-view").hidden=false;el("gb-status").textContent=films.length+" 段回放 · "+assets.length+" 种器材";changeAsset();
    if(requested){side.value=requested.side;changeHand();pose.value=requested.id;showFilm();}
    const trialAssets=unique(d.trials.map(r=>r.asset));
    const measured=d.trials.filter(r=>r.state==="measured");
    el("gb-count").textContent="本次发布已记录 "+measured.length+" / "+d.trials.length+" 次。其中 "+measured.filter(r=>r.lifted).length+" 次抓起，"+measured.filter(r=>r.pickup).length+" 次连续悬停，"+measured.filter(r=>r.complete).length+" 次完成取放。更新于 "+d.as_of.replace("T"," ").replace("+00:00"," UTC")+"。";
    const byAsset=trialAssets.map(a=>{
      const jobs=d.trials.filter(r=>r.asset===a), m=jobs.filter(r=>r.state==="measured");
      const n=m.length;
      const rate=field=>pct(m.filter(r=>r[field]).length,n);
      const handRate=s=>{const rows=m.filter(r=>r.side===s);return pct(rows.filter(r=>r.pickup).length,rows.length);};
      const missing=jobs.filter(r=>r.state==="unavailable").length;
      return [name(a),n+"/10",rate("lifted"),rate("pickup"),rate("complete"),handRate("left"),handRate("right"),missing?"缺少经核对的同手控制计划":n<10?"试验待完成":"已测完"];
    });
    el("gb-trials").innerHTML=table(["器皿","已测","抓起","连续悬停","完整取放","左手悬停","右手悬停","状态"],byAsset);
    if(d.holdout && d.holdout.length){
      const rows=[];
      for(const [method,set] of [["固定控制轨迹",d.holdout],["按物体位姿重新规划",d.tracking||[]]]) {
        if(!set.length)continue;
        for(const side of ["left","right"]){
          const assigned=set.filter(r=>r.side===side),ended=assigned.filter(r=>r.state!=="pending"),ran=ended.filter(r=>r.state==="measured");
          rows.push([method,prettySide(side),ended.length+"/"+assigned.length,ran.length,pct(ran.filter(r=>r.lifted).length,ended.length),pct(ran.filter(r=>r.pickup).length,ended.length),pct(ran.filter(r=>r.complete).length,ended.length)]);
        }
      }
      el("gb-load").innerHTML="<h3>500 mL 玻璃量筒调压复测</h3><p class='gb-info'>提高预载力后，用十个新种子复测。两种方法使用同一组物体位姿，各自独立执行。表中成功率以已结束尝试为分母，包含路径规划失败。</p>"+table(["控制方式","手别","已结束","进入仿真","抓起","连续悬停","完整取放"],rows);
    }
    el("gb-runs").innerHTML='<label>器皿 <select id="gb-trial-asset"></select></label><div id="gb-trial-detail"></div>';
    const trialsFilter=el("gb-trial-asset");
    options(trialsFilter,trialAssets.map(a=>[a,name(a)]),asset.value);
    function playButton(trial,label){
      const btn=document.createElement("button");btn.type="button";btn.textContent=label;
      btn.addEventListener("click",()=>{
        asset.value=trial.asset;changeAsset();side.value=trial.side;changeHand();pose.value=trial.film;showFilm();
        el("simulation").scrollIntoView();film.focus();
        film.play().catch(()=>{film.controls=true;});
      });
      return btn;
    }
    el("gb-trials").querySelectorAll("tbody tr").forEach((row,i)=>{
      const btn=document.createElement("button");btn.type="button";btn.textContent=name(trialAssets[i]);
      btn.title="查看逐次录像、位姿和轨迹";btn.addEventListener("click",()=>{
        trialsFilter.value=trialAssets[i];showTrials();
        const detail=trialsFilter.closest("details");detail.open=true;detail.scrollIntoView();trialsFilter.focus();
      });row.cells[0].replaceChildren(btn);
    });
    function showTrials(){
      const jobs=d.trials.filter(r=>r.asset===trialsFilter.value);
      const rows=jobs.map(r=>{
        const ok=r.state==="measured",m=r.initial_world_from_object;
        return [r.trial,prettySide(r.side),[r.dx_mm,r.dy_mm].map(x=>number(x,2)).join(" / "),number(r.yaw_deg,2)+"°",
          m?[0,1,2].map(i=>number(m[i][3]*1000,1)).join(" / "):"—",ok?number(r.peak_lift_mm):"—",ok?number(r.hold_ticks/480,2):"—",
          ok?(r.complete?"完成取放":r.pickup?"悬停后中断":r.lifted?"抓起后未稳持":"未达到抓起标准"):(r.state==="unavailable"?"缺少控制计划":"待测"),ok?r.outcome:"—",r.film?"播放本次":"—",r.trace?"下载 CSV":"—",r.plan_file?"计划 JSON":"—"];
      });
      el("gb-trial-detail").innerHTML=table(["次数","手","ΔX / Y (mm)","Δ偏航","实测 X / Y / Z (mm)","抬升 (mm)","连续稳持 (s)","结果","仿真终态 / 原因","回放","轨迹","复现计划"],rows);
      Array.from(el("gb-trial-detail").querySelectorAll("tbody tr")).forEach((tr,i)=>{
        const trial=jobs[i];
        if(trial.trace) {
          const a=document.createElement("a");a.href=trial.trace;a.download=trial.id+".csv.gz";a.textContent="CSV.gz";
          tr.children[tr.children.length-2].replaceChildren(a);
        }
        if(trial.plan_file){
          const a=document.createElement("a");a.href=trial.plan_file;a.download=trial.id+".plan.json";a.textContent="计划 JSON";
          tr.lastElementChild.replaceChildren(a);
        }
        if(!trial.film) return;
        tr.children[tr.children.length-3].replaceChildren(playButton(trial,"播放本次"));
      });
    }
    trialsFilter.addEventListener("change",showTrials);showTrials();
    if(d.contact_speed?.length){
      const rows=d.contact_speed.map(r=>[name(r.asset),prettySide(r.side),r.batches,r.valid,number(r.cold_per_s,1),number(r.warm_per_s,0),number(1000*r.warm_median_s,1)]);
      el("gb-near").innerHTML="<h3>在实测接触点附近生成新抓姿</h3><p>随机改变腕姿和手指关节角，用对应手的运动学筛选接触误差和拇指朝向。表中列出通过几何筛选的候选速度，实际抓取结果见上方仿真相机的关键点局部采样试验。</p>"+table(["器材","源手","批次","通过筛选","冷启动 · 候选/秒","已载入 · 候选/秒","已载入 · 每批中位毫秒"],rows);
    }
    if(d.contact_api){
      const live=d.contact_api,entries=live.results,groups=unique(entries.map(r=>r.asset+"|"+r.hand));
      const ready=unique(entries.filter(r=>r.valid>0).map(r=>r.asset+"|"+r.hand)),count=entries.reduce((n,r)=>n+r.valid,0);
      const summary=document.createElement("p");summary.className="gb-note";
      summary.textContent="正式批量接口复测（"+live.version.slice(0,8)+"）：一次冷启动提交 "+entries.length+" 个请求，覆盖 "+groups.length+" 个器材与手别组合；"+ready.length+" 个组合产生了新关节候选。共写出 "+count+" 个候选，用时 "+number(live.wall_s,2)+" s，包含加载、筛选和文件写出。";
      el("gb-near").append(summary);
    }
    if(d.timing.length)el("gb-version").textContent="完整冷启动基准固定使用版本 "+d.timing[0].version.slice(0,8)+"。";
    const speedAssets=unique([...trialAssets,...Object.keys(d.source_surfaces),...d.timing.map(r=>r.asset)]);
    const speed=speedAssets.map(a=>{
      const rows=d.timing.filter(r=>r.asset===a),times=rows.map(r=>r.wall_s).sort((x,y)=>x-y),n=rows.length;
      const total=times.reduce((x,y)=>x+y,0),count=rows.reduce((x,r)=>x+r.count,0);
      const median=n?(times[(n-1)>>1]+times[n>>1])/2:0;
      const source=d.source_surfaces[a];
      return [name(a),n+"/6",n?count:"—",n?number(median)+" s":"—",n?number(60*count/total,2):"—",n?rows.filter(r=>!r.count).length:"—",
        n?rows.filter(r=>r.returncode).length:!source?"此资产尚未接入此采样器":!source.allowed&&!source.clipped?"缺少可采表面":"待测"];
    });
    el("gb-speed").innerHTML=table(["物体","已测批次","生成候选","每批中位耗时","候选/分钟","零候选批次","异常 / 数据范围"],speed);
    const stages={pending:"待测",measured:"已测",sampling_error:"采样异常",no_candidate:"无候选",compile_rejected:"未找到可行路径",pipeline_error:"执行异常"};
    function outcome(r){
      if(!r)return "—";
      if(r.state==="measured")return r.complete?"完成取放":r.pickup?"达到悬停":"未达到悬停";
      return stages[r.state]||r.reason||r.state;
    }
    el("gb-fresh").innerHTML=table(["器皿","手","本批候选","首个候选","预抓反馈复测","仿真终态 / 原因"],(d.fresh||[]).map(r=>{
      const guard=(d.guarded||[]).find(t=>t.asset===r.asset&&t.side===r.side);
      return [name(r.asset),prettySide(r.side),r.candidate_count??"—",outcome(r),outcome(guard),r.reason||r.outcome||"—"];
    }));
    el("gb-fresh").querySelectorAll("tbody tr").forEach((row,i)=>{
      const trial=d.fresh[i],guard=(d.guarded||[]).find(t=>t.asset===trial.asset&&t.side===trial.side);
      for(const [result,index] of [[trial,3],[guard,4]]){
        if(result?.film)row.cells[index].replaceChildren(playButton(result,outcome(result)+" · 播放"));
      }
    });
    const comp=d.comparison||[],cache=d.cache_comparison||[];
    el("gb-comparison").innerHTML="<p>三版使用同一物体、手别、随机种子、参考抓姿和拟合预算。缓存版本复用优化器内未移动指节的几何计算。时间均为完整采样进程的实测耗时。</p>"+table(["物体","手","逐指 (s)","整手批量 (s)","指节缓存 (s)","缓存候选/分钟","输出逐字节一致"],comp.map(r=>{
      const v=cache.find(x=>x.asset===r.asset&&x.side===r.side);
      return [name(r.asset),prettySide(r.side),number(r.base_s),number(r.batched_s),v?number(v.batched_s):"—",v?number(60*v.count/v.batched_s,2):"—",r.identical&&(!v||v.identical)?"是":"否"];
    }));
    if(d.local_sampling) {
      const rows=d.local_sampling.timing;
      const stats=unique(rows.map(r=>r.asset)).map(a=>{
        const group=rows.filter(r=>r.asset===a), count=group.reduce((n,r)=>n+r.count,0), ms=group.reduce((n,r)=>n+r.wall_ms,0);
        return [name(a),unique(group.map(r=>prettySide(r.side))).join("、"),count,number(ms,1),number(1000*count/ms,0)];
      });
      el("gb-local-speed").innerHTML=table(["物体","有模板的手","生成新位姿","合计耗时 (ms)","位姿/秒"],stats);
      const db=await fetch("data/grasp-sampling.json"+(window.OL_BUILD?"?v="+encodeURIComponent(window.OL_BUILD):"")).then(r=>r.json());
      const sampler=window.OLGraspPose,groups=sampler.compile([...db.samples,...(d.observed_pose_templates||[])]),choice=el("gb-local-choice");
      options(choice,[...groups.keys()].map(k=>{const [a,s]=k.split("|");return [k,name(a)+" · "+prettySide(s)];}));
      let download;
      el("gb-local-generate").addEventListener("click",()=>{
        const input=el("gb-local-seed");if(!input.reportValidity()) return;
        const c=sampler.draw(groups.get(choice.value),sampler.random(Number(input.value)));
        if(download) URL.revokeObjectURL(download);
        download=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:"application/json"}));
        const a=document.createElement("a");a.href=download;a.download="grasp-pose-"+c.hand+".json";a.textContent="下载关节、腕姿与接触点";
        const reference=c.template_phase==="AIR_HOLD"?"原生悬停实测模板":"预载关键点验收模板";
        el("gb-local-result").replaceChildren(document.createTextNode(arms[c.side]+" · "+reference+" · 手掌 XYZ "+c.world_from_palm.slice(0,3).map(r=>number(1000*r[3])).join(" / ")+" mm · "+c.contacts.length+" 个指垫接触点　"),a);
      });
    } else el("gb-local").hidden=true;
  } catch (e) {
    el("gb-status").textContent="仿真记录加载失败。请刷新重试。"+e.message;
  }
}());
