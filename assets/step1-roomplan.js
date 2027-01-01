/* Top-down lab plans for the experiment pages (step 1, 2026-12-09).
 * Data: data/step1_lab_maps.json (tools/step1/build_lab_maps.py). Exposes window.OL.roomPlan:
 *   load(url?)                    -> Promise<{scene: map}>
 *   plan(map, opts?)              -> SVG string of the whole room: scale bar and axes, walls, every instrument box with label
 *                                    and size, stations (standpoint, heading), storage, parked pose, fixed arms, lane corridors
 *                                    (usable width band + centreline), planned route legs, robot footprint, legend-friendly classes
 *   birdseye(map, focus)          -> SVG string cropped around one sub-task: robot pose, the station, the instruments and
 *                                    objects it acts on (highlighted, labelled with size)
 *   legend()                      -> HTML string
 *   leg(map, start, end)          -> the planned leg record or null
 * Plan frame: +x east, +y north, metres; heading = base yaw about +z, counter-clockwise from +x.
 */
(function(){
  "use strict";
  const OL=window.OL=window.OL||{};
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const f1=v=>(+v).toFixed(1), f2=v=>(+v).toFixed(2);
  const ST_FIXED={bench_north:"北侧实验台",bench_east:"东侧实验台",bench_west:"西侧实验台",bench_island:"中央岛台",bench_1:"实验台 1",bench_2:"实验台 2",
    floor_eppendorf_cellxpertc170i_1:"CO2 培养箱",floor_eppendorf_cryocubef570n_1:"超低温冰箱",floor_esco_ac24s8_1:"生物安全柜",storage_SolventCabinet:"试剂柜",storage_Storage:"储物架",storage_WeighingRoomContents:"储物架"};
  const ST_WORDS={Moisture:"水分测定",Balances:"天平",Atomic:"原子光谱",Electrochem:"电化学",Furnaces:"高温炉",Spectroscopy:"光谱",Chromatography:"色谱",Battery:"电池",MolecularSpec:"分子光谱",SampleHub:"样品中转",Synthesis:"合成",Vibrational:"振动光谱",Workup:"后处理",GC:"气相色谱",Rotavap:"旋转蒸发",SolidDosing:"固体加样",FlowMicrowave:"连续流与微波",LC:"液相色谱",LiquidDosing:"液体加样",ThinFilm:"薄膜",MS:"质谱",HeadspaceGC:"顶空气相色谱",Photocatalysis:"光催化",Centrifuge:"离心",Slurry:"浆料",Weighing:"称量",Drying:"干燥",Elemental:"元素分析",Sonication:"超声",Characterization:"表征",XRay:"X 射线",Titration:"滴定"};
  function stationLabel(id){
    if(!id)return "";if(id==="parked")return "停靠位";if(ST_FIXED[id])return ST_FIXED[id];
    let m=id.match(/^FH_(\w+)$/);if(m)return "通风橱 "+m[1];
    m=id.match(/^([A-Z]+\d*)_([A-Za-z]+?)(?:_Shelf(\d))?$/);
    if(m&&ST_WORDS[m[2]])return m[1]+" "+ST_WORDS[m[2]]+(m[3]!=null?" 储物架 "+m[3]:"");
    return id;
  }
  const STATUS={STATIC_LAYOUT_CANDIDATE:["rp2-ok","已规划并通过底盘净空校核"],PLANNED_DOCK_TIGHT:["rp2-tight","通道已校核，停靠段净空不足 5 cm"],
    PLANNED_UNCERTIFIED:["rp2-unc","已规划，部分路段未通过净空校核"],ENDPOINT_IN_COLLISION:["rp2-col","站位或停靠位与障碍物重叠"],
    NO_CORRIDOR:["rp2-none","无满足底盘宽度的通道"],ENDPOINT_UNBOUND:["rp2-none","端点位姿未登记"]};
  const KIND={bench:"实验台",instrument:"仪器",fixture:"设施",hood:"通风橱",sink:"水槽",storage:"储存柜架",gas:"气瓶",waste:"废液站",safety:"安全设施"};

  function frame(map,box,width){
    const [x0,y0,x1,y1]=box,pad=28,k=(width-2*pad)/(x1-x0),H=Math.round((y1-y0)*k+2*pad);
    return {x0,y0,x1,y1,k,pad,W:width,H,X:x=>+((x-x0)*k+pad).toFixed(1),Y:y=>+((y1-y)*k+pad).toFixed(1)};
  }
  function rectPath(F,c,size,yaw){
    const a=yaw*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),hx=size[0]/2,hy=size[1]/2;
    return [[hx,hy],[-hx,hy],[-hx,-hy],[hx,-hy]].map(([dx,dy])=>F.X(c[0]+ca*dx-sa*dy)+","+F.Y(c[1]+sa*dx+ca*dy)).join(" ");
  }
  function chassis(F,map,pose,cls,title){
    const [L,Wd]=map.chassis_xy_m||[0.932,0.702];
    const a=(pose[2]||0)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
    const tip=[pose[0]+ca*L*0.42,pose[1]+sa*L*0.42],l=[pose[0]+ca*L*0.12-sa*Wd*0.22,pose[1]+sa*L*0.12+ca*Wd*0.22],r=[pose[0]+ca*L*0.12+sa*Wd*0.22,pose[1]+sa*L*0.12-ca*Wd*0.22];
    return '<g class="'+cls+'"><polygon points="'+rectPath(F,pose,[L,Wd],pose[2]||0)+'"/><polygon class="rp2-nose" points="'+[tip,l,r].map(p=>F.X(p[0])+","+F.Y(p[1])).join(" ")+'"/>'+(title?'<title>'+esc(title)+'</title>':'')+'</g>';
  }
  function grid(F){
    const out=[],step=1;
    for(let x=Math.ceil(F.x0);x<=F.x1;x+=step)out.push('<line class="rp2-grid" x1="'+F.X(x)+'" y1="'+F.Y(F.y1)+'" x2="'+F.X(x)+'" y2="'+F.Y(F.y0)+'"/><text class="rp2-axis" x="'+F.X(x)+'" y="'+(F.H-8)+'">'+x+'</text>');
    for(let y=Math.ceil(F.y0);y<=F.y1;y+=step)out.push('<line class="rp2-grid" x1="'+F.X(F.x0)+'" y1="'+F.Y(y)+'" x2="'+F.X(F.x1)+'" y2="'+F.Y(y)+'"/><text class="rp2-axis rp2-axis-y" x="12" y="'+(F.Y(y)+3)+'">'+y+'</text>');
    const sx=F.pad+6,sy=F.pad+12;
    out.push('<g class="rp2-scale"><line x1="'+sx+'" y1="'+sy+'" x2="'+(sx+F.k)+'" y2="'+sy+'"/><line x1="'+sx+'" y1="'+(sy-4)+'" x2="'+sx+'" y2="'+(sy+4)+'"/><line x1="'+(sx+F.k)+'" y1="'+(sy-4)+'" x2="'+(sx+F.k)+'" y2="'+(sy+4)+'"/><text x="'+(sx+F.k/2)+'" y="'+(sy-6)+'">1 m</text></g>');
    return out.join("");
  }
  function arrowsAlong(F,poses,cls){
    const out=[];
    for(let i=1;i<poses.length;i++){
      const a=poses[i-1],b=poses[i],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);
      if(L<0.6)continue;
      const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,ang=-Math.atan2(dy,dx)*180/Math.PI;
      out.push('<path class="'+cls+'" d="M5 0 L-4 -4 L-4 4 Z" transform="translate('+F.X(mx)+' '+F.Y(my)+') rotate('+f1(ang)+')"/>');
    }
    return out.join("");
  }
  function legRecord(map,a,b){
    const matches = leg => leg.start === a && leg.end === b;
    return map.routes?.legs?.find(matches) || map.routes?.supplemental_legs?.find(matches) || null;
  }
  function stationPose(map,id){
    if(id==="parked"&&map.parked)return [map.parked.x_m,map.parked.y_m,map.parked.heading_deg||0];
    const s=map.stations?.[id];return s&&s.x_m!=null?[s.x_m,s.y_m,s.heading_deg||0]:null;
  }

  function draw(map,F,o){
    const hi=new Set(o.highlight?.instruments||[]),hiObj=new Set(o.highlight?.objects||[]),hiSt=new Set(o.highlight?.stations||[]);
    const out=['<rect class="rp2-floor" x="'+F.X(map.bounds_m[0])+'" y="'+F.Y(map.bounds_m[3])+'" width="'+f1((map.bounds_m[2]-map.bounds_m[0])*F.k)+'" height="'+f1((map.bounds_m[3]-map.bounds_m[1])*F.k)+'"/>'];
    if(o.grid!==false)out.push(grid(F));
    for(const w of map.walls||[]){const a=w.aabb;out.push('<rect class="rp2-wall" x="'+F.X(a[0])+'" y="'+F.Y(a[3])+'" width="'+f1((a[2]-a[0])*F.k)+'" height="'+f1((a[3]-a[1])*F.k)+'"/>');}
    if(map.door_xy_m)out.push('<g class="rp2-door"><circle cx="'+F.X(map.door_xy_m[0])+'" cy="'+F.Y(map.door_xy_m[1])+'" r="6"/><text x="'+F.X(map.door_xy_m[0])+'" y="'+(F.Y(map.door_xy_m[1])-9)+'">门</text></g>');
    if(o.lanes!==false)for(const l of map.lanes||[]){
      // band = usable corridor width (capped at 1.6 m so open floor does not flood the plan), with edge lines
      const pts=l.polyline_xy_m.map(p=>F.X(p[0])+","+F.Y(p[1])).join(" "),w=Math.max(4,Math.min(l.corridor_width_m?.min||1,1.6)*F.k);
      out.push('<g class="rp2-lane"><polyline class="rp2-lane-edge" points="'+pts+'" stroke-width="'+f1(w)+'"/><polyline class="rp2-lane-band" points="'+pts+'" stroke-width="'+f1(Math.max(2,w-2.4))+'"><title>'+esc(l.id+" · 通道净宽 "+f2(l.corridor_width_m.min)+"–"+f2(l.corridor_width_m.median)+" m · 长 "+f1(l.length_m)+" m"+(l.turn_in_place?" · 可原地转向":""))+'</title></polyline><polyline class="rp2-lane-line" points="'+pts+'"/></g>');
    }
    if(o.keepout)for(const ko of map.keepout||[]){const a=ko.aabb_m;out.push('<rect class="rp2-keepout" x="'+F.X(a[0])+'" y="'+F.Y(a[3])+'" width="'+f1((a[2]-a[0])*F.k)+'" height="'+f1((a[3]-a[1])*F.k)+'"/>');}
    const items=[...(map.instruments||[])].sort((a,b)=>(a.kind==="bench"?0:1)-(b.kind==="bench"?0:1));
    for(const it of items){
      const on=hi.has(it.name)||(it.station&&hiSt.has(it.station));
      const sz=it.size_m;
      out.push('<g class="rp2-item rp2-'+esc(it.kind)+(on?" rp2-hi":"")+'"><polygon points="'+rectPath(F,it.centre_m,sz,it.yaw_deg||0)+'"/><title>'+esc((it.label_zh?it.label_zh+" · ":"")+it.name+(it.asset?" · "+it.asset:"")+" · "+f2(sz[0])+" × "+f2(sz[1])+" × "+f2(sz[2])+" m"+(it.station?" · 工位 "+stationLabel(it.station):"")+(KIND[it.kind]?" · "+KIND[it.kind]:""))+'</title></g>');
    }
    // labels for instruments big enough (or highlighted)
    for(const it of items){
      if(it.kind==="bench")continue;
      const on=hi.has(it.name)||(it.station&&hiSt.has(it.station)),wpx=Math.max(it.size_m[0],it.size_m[1])*F.k;
      if(!on&&(wpx<o.labelMin||!it.label_zh))continue;
      const txt=(it.label_zh||it.name.replace(/_\d+$/,""));
      out.push('<text class="rp2-ilabel'+(on?" rp2-hi":"")+'" x="'+F.X(it.centre_m[0])+'" y="'+(F.Y(it.centre_m[1])+3)+'">'+esc(txt)+(on||o.sizes?'<tspan class="rp2-size" x="'+F.X(it.centre_m[0])+'" dy="11">'+f2(it.size_m[0])+"×"+f2(it.size_m[1])+' m</tspan>':'')+'</text>');
    }
    if(o.objects!==false)for(const ob of map.objects||[]){
      const on=hiObj.has(ob.name);
      out.push('<g class="rp2-obj'+(on?" rp2-hi":"")+'"><polygon points="'+rectPath(F,ob.centre_m,[Math.max(ob.size_m[0],0.02),Math.max(ob.size_m[1],0.02)],ob.yaw_deg||0)+'"/><title>'+esc(ob.name+" · "+f2(ob.size_m[0])+" × "+f2(ob.size_m[1])+" × "+f2(ob.size_m[2])+" m")+'</title></g>');
      if(on)out.push('<text class="rp2-olabel" x="'+F.X(ob.centre_m[0])+'" y="'+(F.Y(ob.centre_m[1])-6)+'">'+esc(ob.name.replace(/_\d+$/,""))+'</text>');
    }
    for(const [id,s] of Object.entries(map.stations||{})){
      if(s.worktop_box_m){const [[a,b],[c,d]]=s.worktop_box_m;
        out.push('<rect class="rp2-st'+(s.kind==="storage"?" rp2-storage":"")+(hiSt.has(id)?" rp2-hi":"")+'" x="'+F.X(a)+'" y="'+F.Y(d)+'" width="'+f1((c-a)*F.k)+'" height="'+f1((d-b)*F.k)+'"><title>'+esc(stationLabel(id)+" · "+id+(s.top_z_m?" · 台面高 "+f2(s.top_z_m)+" m":""))+'</title></rect>');}
      if(s.fixed_arm_base_m)out.push('<g class="rp2-arm"><circle cx="'+F.X(s.fixed_arm_base_m[0])+'" cy="'+F.Y(s.fixed_arm_base_m[1])+'" r="7"/><title>'+esc(stationLabel(id)+" 固定机械臂底座")+'</title></g>');
    }
    const used=new Set(o.stations||[]);
    for(const [id,s] of Object.entries(map.stations||{})){
      if(s.x_m==null)continue;
      const on=used.has(id)||hiSt.has(id);
      if(o.standpoints==="used"&&!on&&s.kind!=="storage")continue;
      out.push(chassis(F,map,[s.x_m,s.y_m,s.heading_deg||0],"rp2-stand"+(on?" rp2-on":"")+(s.stand_clearance_m!=null&&s.stand_clearance_m<0.3?" rp2-tightstand":""),stationLabel(id)+" 站位 ("+f2(s.x_m)+", "+f2(s.y_m)+") 朝向 "+f1(s.heading_deg||0)+"°"));
      if(on||s.kind==="storage")out.push('<text class="rp2-slabel'+(s.kind==="storage"?" rp2-storelabel":"")+'" x="'+F.X(s.x_m)+'" y="'+(F.Y(s.y_m)-((map.chassis_xy_m?.[0]||0.93)*F.k*0.55))+'">'+esc(s.kind==="storage"?"储存位":stationLabel(id))+'</text>');
    }
    if(map.parked&&o.parked!==false){const p=map.parked;out.push(chassis(F,map,[p.x_m,p.y_m,p.heading_deg||0],"rp2-parked","停靠位 ("+f2(p.x_m)+", "+f2(p.y_m)+")")+'<text class="rp2-slabel rp2-parkedlabel" x="'+F.X(p.x_m)+'" y="'+(F.Y(p.y_m)+4)+'">P</text>');}
    // routes
    const legs=o.legs==="all"?(map.routes?.legs||[]).map(l=>[l.start,l.end]):(o.legs||[]);
    legs.forEach((pair,i)=>{
      const rec=legRecord(map,pair[0],pair[1]),cur=o.activeLeg!=null&&o.activeLeg===i;
      let poses=rec?.poses?.length?rec.poses:null;
      const [cls,txt]=STATUS[rec?.status]||["rp2-none","未规划"];
      if(!poses){const a=stationPose(map,pair[0]),b=stationPose(map,pair[1]);if(!a||!b)return;poses=[a,b];}
      const pts=poses.map(p=>F.X(p[0])+","+F.Y(p[1])).join(" ");
      out.push('<g class="rp2-route '+cls+(cur?" rp2-active":"")+(rec?.poses?.length?"":" rp2-sketch")+'" data-leg="'+i+'"><polyline points="'+pts+'"><title>'+esc((o.legNumbers===false?"":"第 "+(i+1)+" 段 · ")+stationLabel(pair[0])+" → "+stationLabel(pair[1])+" · "+txt+(rec?.length_m?" · "+f1(rec.length_m)+" m":"")+(rec?.clearance_lower_bound_m!=null?" · 净空下界 "+f2(rec.clearance_lower_bound_m)+" m":""))+'</title></polyline>'+arrowsAlong(F,poses,"rp2-dir")+'</g>');
      if(o.legNumbers!==false){const p=poses[Math.min(1,poses.length-1)];out.push('<g class="rp2-legno"><circle cx="'+F.X(p[0])+'" cy="'+F.Y(p[1])+'" r="8"/><text x="'+F.X(p[0])+'" y="'+(F.Y(p[1])+3.5)+'">'+(i+1)+'</text></g>');}
    });
    if(o.robot)out.push(chassis(F,map,[o.robot.x,o.robot.y,o.robot.heading||0],"rp2-robot","机器人位置"));
    return out.join("");
  }
  function plan(map,o={}){
    o={labelMin:34,...o};
    const F=frame(map,map.bounds_m,o.width||960);
    return '<svg class="rp2-svg" viewBox="0 0 '+F.W+' '+F.H+'" role="img" aria-label="'+esc((map.name||"")+"俯视平面图")+'" data-x0="'+F.x0+'" data-y1="'+F.y1+'" data-k="'+F.k+'" data-pad="'+F.pad+'">'+draw(map,F,o)+'</svg>';
  }
  function birdseye(map,focus={}){
    const pts=[];
    const st=focus.station&&map.stations?.[focus.station];
    if(focus.pose)pts.push([focus.pose.x,focus.pose.y]);
    if(st?.worktop_box_m)pts.push(...st.worktop_box_m);
    if(st?.x_m!=null)pts.push([st.x_m,st.y_m]);
    for(const n of focus.instruments||[]){const it=(map.instruments||[]).find(x=>x.name===n);if(it){pts.push([it.aabb_min_m[0],it.aabb_min_m[1]],[it.aabb_max_m[0],it.aabb_max_m[1]]);}}
    for(const n of focus.objects||[]){const ob=(map.objects||[]).find(x=>x.name===n);if(ob)pts.push(ob.centre_m);}
    if(!pts.length)return plan(map,focus);
    const m=focus.margin??1.0,b=map.bounds_m;
    let box=[Math.min(...pts.map(p=>p[0]))-m,Math.min(...pts.map(p=>p[1]))-m,Math.max(...pts.map(p=>p[0]))+m,Math.max(...pts.map(p=>p[1]))+m];
    box=[Math.max(b[0],box[0]),Math.max(b[1],box[1]),Math.min(b[2],box[2]),Math.min(b[3],box[3])];
    const F=frame(map,box,focus.width||640);
    const o={labelMin:18,sizes:true,legNumbers:false,standpoints:"used",parked:false,...focus,
      highlight:{stations:focus.station?[focus.station]:[],instruments:focus.instruments||[],objects:focus.objects||[]},
      stations:focus.station?[focus.station]:[],robot:focus.pose,legs:focus.leg?[focus.leg]:[]};
    return '<svg class="rp2-svg rp2-birdseye" viewBox="0 0 '+F.W+' '+F.H+'" role="img" aria-label="'+esc("子任务俯视图 "+(focus.title||""))+'"><clipPath id="rp2clip"><rect x="0" y="0" width="'+F.W+'" height="'+F.H+'"/></clipPath><g clip-path="url(#rp2clip)">'+draw(map,F,o)+'</g></svg>';
  }
  function legend(){
    const row=(cls,txt)=>'<span class="rp2-lg"><i class="'+cls+'"></i>'+esc(txt)+'</span>';
    return '<div class="rp2-legend">'+row("rp2-lg-bench","实验台")+row("rp2-lg-inst","仪器（标注名称与尺寸）")+row("rp2-lg-fix","通风橱、水槽、柜架等设施")+row("rp2-lg-obj","器皿与小件")+
      row("rp2-lg-lane","通道（色带为净宽，虚线为中心线）")+row("rp2-lg-stand","机器人站位与朝向")+row("rp2-lg-store","储存位")+row("rp2-lg-arm","固定机械臂")+
      row("rp2-lg-ok","已校核路线")+row("rp2-lg-tight","停靠段净空不足")+row("rp2-lg-bad","未通过校核或端点冲突")+row("rp2-lg-robot","机器人当前位置")+'</div>';
  }
  let req=null;
  function load(url="data/step1_lab_maps.json"){req??=fetch(url).then(r=>r.ok?r.json():{}).catch(()=>({}));return req;}
  OL.roomPlan={load,plan,birdseye,legend,leg:legRecord,stationLabel,stationPose};
})();
