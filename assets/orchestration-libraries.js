/* Cross-experiment index of the signed-in orchestration projection. */
(function () {
  "use strict";
  const kinds=["types","skills","operations"];
  const labels={types:"执行子任务库",skills:"组合技能库",operations:"原子操作库"};
  const conditions={source_requires_opening:"仅在来源容器需要开启时",source_requires_closure:"仅在来源容器需要封闭时"};
  const forms={sequence:"多原子组合",single:"单原子技能",variable:"按航段展开"};
  function skillForm(skill){return skill.variable_sequence?"variable":skill.pattern.length===1?"single":"sequence";}
  const href=(kind,id,experiment)=>"#"+["portfolio","libraries",kind,id,experiment].filter(Boolean).map(encodeURIComponent).join("/");

  function createIndex(portfolio,cases,links){
    const index={experiments:new Map(),instanceCount:0};
    for(const kind of kinds){
      index[kind]=new Map(Object.entries(portfolio[kind]).map(([id,definition])=>[id,{
        id,definition,title:definition.name||definition.title,actor:definition.execution_class||definition.recipe_execution_class,
        parents:new Set(),directParents:new Set(),uses:new Map(),count:0
      }]));
    }
    const recipes=new Map();
    for(const [typeId,type] of index.types){
      const atoms=new Map();
      for(const skillId of type.definition.skill_ids){
        const skill=index.skills.get(skillId);
        skill.parents.add(typeId);
        for(const token of skill.definition.pattern){
          const variable=token===skill.definition.variable_sequence?.token;
          const choices=variable?skill.definition.variable_sequence.one_or_more:[token];
          for(const choice of choices){
            const op=choice.split(":")[0];
            index.operations.get(op).parents.add(skillId);
            // A required occurrence takes precedence over a possible occurrence in the same recipe.
            const guard=type.definition.guards?.[op];
            const condition=guard?(conditions[guard]||guard):variable?"按航段选用":"";
            if(!atoms.has(op)||!condition)atoms.set(op,condition);
          }
        }
      }
      for(const token of type.definition.direct_operations||[]){
        const op=token.split(":")[0];
        index.operations.get(op).directParents.add(typeId);
        atoms.set(op,"");
      }
      recipes.set(typeId,atoms);
    }
    function addUse(entry,experiment,row,condition=""){
      if(!entry.uses.has(experiment))entry.uses.set(experiment,[]);
      entry.uses.get(experiment).push({row,condition});
      entry.count++;
    }
    function register(experiment,type,skills,atoms,row,scheduled=true){
      addUse(index.types.get(type),experiment,row);
      for(const id of new Set(skills))addUse(index.skills.get(id),experiment,row);
      for(const [id,condition] of atoms)addUse(index.operations.get(id),experiment,row,condition);
      if(scheduled)index.instanceCount++;
    }
    for(const [id,e] of Object.entries(portfolio.entries)){
      index.experiments.set(id,{title:e.title,pioneer:e.pioneer,reference:!!portfolio.packages[id]});
      if(e.method_plan){
        const owners=new Map(e.science.map(g=>[g.id,g.title]));
        for(const r of e.method_plan.instances){
          const owner=owners.has(r.owner)?r.owner:"support";
          register(id,r.type,index.types.get(r.type).definition.skill_ids,recipes.get(r.type),{
            id:r.id,title:links.rowTitle(r),owner:owners.get(r.owner)||r.owner,scope:r.scope,href:links.routeLink(id,owner,r.id)
          });
        }
        for(const r of e.method_plan.archived_refinement||[]){
          if(!r.type)continue;
          register(id,r.type,index.types.get(r.type).definition.skill_ids,recipes.get(r.type),{
            id:r.archive_instance_id,title:r.title,owner:owners.get(r.owner)||r.owner,scope:"原工站细化记录",
            href:"#portfolio/"+encodeURIComponent(id)+"/evidence"
          },false);
        }
      }else{
        const ref=cases.find(c=>c.id===portfolio.packages[id]?.experiment_id);
        if(!ref)throw Error("Missing plan package: "+id);
        for(const r of ref.science.instances){
          const bound=ref.hierarchy.instances[r.id];
          const atoms=new Map();
          const migration=portfolio.library_migration;
          const type=migration.types[bound.type_id];
          if(!type)continue;
          for(const a of r.atoms){
            const op=migration.operations[a.atom_id];
            if(index.operations.has(op)&&(!atoms.has(op)||!a.when))atoms.set(op,conditions[a.when]||a.when||"");
          }
          const skills=bound.skills.map(s=>migration.skills[s.skill_id]).filter(s=>index.skills.has(s));
          register(id,type,skills,atoms,{
            id:r.id,title:r.title,owner:ref.hierarchy.roots[bound.parent].title,scope:"PINNED_REFERENCE",
            href:"#"+[ref.id,"hierarchy",r.id].map(encodeURIComponent).join("/")
          });
        }
      }
    }
    if(portfolio.counts){
      if(index.instanceCount!==portfolio.counts.total_execution_instances||index.experiments.size!==portfolio.counts.total_experiments){
        throw Error("Orchestration count parity mismatch: web="+index.instanceCount+"/"+index.experiments.size+" json="+portfolio.counts.total_execution_instances+"/"+portfolio.counts.total_experiments);
      }
    }
    return index;
  }

  function createBrowser(portfolio,cases,helpers){
    const {esc,anchor,code,prop,className,scopes,variants}=helpers;
    const index=createIndex(portfolio,cases,helpers);
    const filters=Object.fromEntries(kinds.map(k=>[k,{q:"",actor:"",form:""}]));
    const formCounts={sequence:0,single:0,variable:0};
    for(const item of index.skills.values())formCounts[skillForm(item.definition)]++;
    function entryLink(kind,id,experiment){
      const entry=index[kind].get(id);
      return anchor(href(kind,id,entry.uses.has(experiment)?experiment:""),entry.title);
    }
    function readout(item,kind,experiment){
      const d=item.definition, fields=[],links=[];
      if(kind==="types"){
        fields.push(prop("进入条件",esc(d.entry_text||d.entry)),prop("完成条件",esc(d.goal_text||d.goal)));
        const skills=d.skill_ids.map(id=>'<li>'+entryLink("skills",id,experiment)+'</li>').join("");
        if(skills)links.push('<h3>有序组合技能</h3><ol class="olib-sequence">'+skills+'</ol>');
        if(d.direct_operations?.length)links.push('<h3>直接原子操作</h3><ol>'+d.direct_operations.map(t=>'<li>'+entryLink("operations",t.split(":")[0],experiment)+'</li>').join("")+'</ol>');
        if(d.composition)links.push('<h3>可分解的子任务</h3>'+d.composition.map(t=>entryLink("types",t,experiment)).join(" → "));
        if(d.loop)links.push('<p>重复 '+d.loop.body.map(k=>entryLink("skills",k,experiment)).join(" → ")+(d.loop.until?"，直到达到方法终点。":"，次数由本次计划绑定。")+'</p>');
        const params=Object.entries(d.operation_parameters||{});
        if(params.length)links.push('<h3>本类别的原子操作参数</h3><ul>'+params.map(([k,v])=>'<li>'+entryLink("operations",k,experiment)+' · '+esc(variants[v]||v)+(d.guards?.[k]?' · '+esc(conditions[d.guards[k]]||d.guards[k]):'')+'</li>').join("")+'</ul>');
      }else if(kind==="skills"){
        fields.push(prop("技能目标",esc(d.goal)),prop("技能形式",esc(forms[skillForm(d)])));
        const atom=token=>{const [id,v]=token.split(":");return entryLink("operations",id,experiment)+(v?' · '+esc(variants[v]||v):'');};
        links.push('<h3>原子操作顺序</h3><ol class="olib-sequence">'+d.pattern.map(t=>{
          const variable=d.variable_sequence;
          return '<li>'+(t===variable?.token?'按绑定航段依次选用 '+variable.one_or_more.map(atom).join(" / "):atom(t))+'</li>';
        }).join("")+'</ol>');
        links.push('<h3>使用这项技能的子任务类别</h3><div class="olib-links">'+[...item.parents].map(k=>entryLink("types",k,experiment)).join("")+'</div>');
      }else{
        fields.push(prop("状态变化",esc(d.effect)),prop("控制通道",code(d.channel)));
        if(item.directParents.size)links.push('<h3>直接引用的子任务类别</h3>'+[...item.directParents].map(k=>entryLink("types",k,experiment)).join(" · "));
        links.push('<h3>使用这项操作的组合技能</h3><div class="olib-links">'+[...item.parents].map(k=>entryLink("skills",k,experiment)).join("")+'</div>');
      }
      if(d.resolution)fields.push(prop("定义范围",esc(({REGISTERED_TEMPLATE:"已登记的操作模板",OPAQUE_ADAPTER:"适配器接口，内部动作未展开"})[d.resolution]||d.resolution)));
      return '<dl class="oc-dl">'+fields.join("")+'</dl>'+links.join("");
    }
    function usesPanel(item,kind,requested){
      const priority=id=>{const e=index.experiments.get(id);return e.reference?0:e.pioneer?1:2;};
      const ids=[...item.uses.keys()].sort((a,b)=>priority(a)-priority(b)||a.localeCompare(b,"en",{numeric:true}));
      if(!ids.length)return '<h3>引用实验</h3><p>当前实验尚未引用此条目。</p>';
      const id=item.uses.has(requested)?requested:ids[0];
      return '<section class="olib-uses"><h3>引用实验</h3><label class="op-picker">选择实验<select data-op-route>'+
        ids.map(k=>{const e=index.experiments.get(k),name=(e.reference?"参考实验":k)+(e.pioneer?" · 先锋实验":"")+"　"+e.title;return '<option value="'+esc(href(kind,item.id,k))+'"'+(k===id?' selected':'')+'>'+esc(name)+'</option>';}).join("")+
        '</select></label><ul class="olib-instances">'+item.uses.get(id).map(({row,condition})=>'<li data-use="'+esc(row.id)+'">'+anchor(row.href,row.title)+
          '<small>'+esc(row.owner)+' · '+esc(scopes[row.scope]||(row.scope==="PINNED_REFERENCE"?"参考计划包":row.scope))+(condition?" · "+esc(condition):"")+' · '+code(row.id)+'</small></li>').join("")+'</ul></section>';
    }
    function show(root,kind,target,experiment){
      const lib=index[kind],filter=filters[kind];
      const matches=item=>(!filter.actor||item.actor===filter.actor)&&(!filter.form||skillForm(item.definition)===filter.form)&&
        (item.title+" "+item.id).toLowerCase().includes(filter.q.trim().toLowerCase());
      if(lib.has(target)&&!matches(lib.get(target))){filter.q="";filter.actor="";filter.form="";}
      root.innerHTML='<aside class="oc-list oh-rail"><header><label class="op-picker">查找条目<input type="search" data-lib-search placeholder="中文名称或 ID" value="'+esc(filter.q)+'"></label>'+
        '<label class="op-picker">执行类别<select data-lib-class>'+["","embodied","mobile","instrument","compute"].map(k=>'<option value="'+esc(k)+'"'+(k===filter.actor?' selected':'')+'>'+esc(k?className(k):"全部类别")+'</option>').join("")+'</select></label>'+
        (kind==="skills"?'<label class="op-picker">技能形式<select data-lib-form><option value="">全部形式</option>'+Object.entries(forms).map(([k,v])=>'<option value="'+k+'"'+(k===filter.form?' selected':'')+'>'+esc(v)+'（'+formCounts[k]+'）</option>').join("")+'</select></label>':'')+
        '<small data-lib-count aria-live="polite"></small></header><div class="oc-scroll" data-lib-list></div></aside><article class="oc-panel" data-lib-detail></article>';
      const list=root.querySelector("[data-lib-list]"), detail=root.querySelector("[data-lib-detail]");
      let current=target;
      function update(changingFilters){
        const items=[...lib.values()].filter(matches);
        const item=items.find(x=>x.id===current)||items[0];
        current=item?.id;
        root.querySelector("[data-lib-count]").textContent=items.length+" / "+lib.size+" 个条目";
        list.innerHTML=items.map(x=>'<a class="oh-task" data-entry="'+esc(x.id)+'" aria-current="'+(x===item)+'" href="'+esc(href(kind,x.id))+'"><strong>'+esc(x.title)+'</strong><small>'+esc(className(x.actor))+' · '+x.uses.size+' 项实验</small></a>').join("");
        if(changingFilters)history.replaceState(null,"",href(kind,current));
        if(!item){detail.innerHTML='<p class="op-empty">没有匹配的条目。可更换关键词或执行类别。</p>';return;}
        detail.innerHTML='<small class="op-overline">'+esc(className(item.actor))+' · '+code(item.id)+'</small><h2 data-selected="'+esc(item.id)+'">'+esc(item.title)+'</h2>'+
          '<p class="olib-counts"><strong>'+item.uses.size+'</strong> 项实验引用　<strong>'+item.count+'</strong> 个编排实例引用</p>'+
          readout(item,kind,experiment)+usesPanel(item,kind,experiment);
        const selected=list.querySelector('[aria-current="true"]');
        if(selected&&(selected.offsetTop<list.scrollTop||selected.offsetTop+selected.offsetHeight>list.scrollTop+list.clientHeight))list.scrollTop=selected.offsetTop;
      }
      root.querySelector("[data-lib-search]").oninput=event=>{filter.q=event.target.value;update(true);};
      root.querySelector("[data-lib-class]").onchange=event=>{filter.actor=event.target.value;update(true);};
      if(kind==="skills")root.querySelector("[data-lib-form]").onchange=event=>{filter.form=event.target.value;update(true);};
      update(false);
    }
    return {index,show};
  }

  // v13.1 status of the shared skills on the execution sub-task library (data/skill-v13-status.json, built by
  // tools/build_skill_v13_status.py). Every pass there is development-level; nothing here reads as formal acceptance.
  const skillStatus=(()=>{
    let data=null,request=null;
    const esc=v=>window.OL.esc(String(v??""));
    const tone={reusable:"sv13-ok",owner_dev:"sv13-dev",none:"sv13-none"};
    const line=k=>data.lines[k]||k;
    const perLine=m=>Object.entries(m||{}).map(([k,v])=>esc(line(k))+" "+(Array.isArray(v)?v.length:v)).join(" · ");
    const badge=(status,extra,title)=>'<em class="sv13-badge '+tone[status]+'"'+(title?' title="'+esc(title)+'"':'')+'>'+esc(data.labels[status]+(extra||""))+'</em>';
    function load(){
      return request??=fetch("data/skill-v13-status.json").then(r=>r.ok?r.json():null).catch(()=>null)
        .then(d=>{data=d?.schema==="ominilab.skill-v13-status/1"?d:null;return data;});
    }
    function implementations(s){
      const own=s.registered.filter(r=>!r.support_for).length,support=s.registered.length-own;
      const notes=[own?"已登记 "+own+" 行":"",support?"支撑实现 "+support+" 行":"",s.candidates.length?"候选 "+s.candidates.length+" 行（不计通过）":""].filter(Boolean);
      return (s.passed?'<strong>'+s.passed+'</strong>　'+perLine(s.passed_by_line):'无已过子任务')+(notes.length?'<small>'+esc(notes.join(" · "))+'</small>':'');
    }
    function row(id,opts,withExec){
      const s=data.skills[id];
      const demand=s.demand||s.demand_any?'<strong>'+s.demand+'</strong>'+(s.demand_any>s.demand?'<small>含次要用途 '+s.demand_any+'</small>':''):'0';
      const owner=s.owner.length?'<span title="'+esc(s.owner_text)+'">'+esc(s.owner.join("、"))+'</span>':'—';
      const exec=s.exec.length?s.exec.map(k=>'<a href="'+esc(opts.href(k))+'">'+esc(k+" "+opts.name(k))+'</a>').join("<br>"):'—';
      return '<tr><td><code>'+esc(id)+'</code></td><td>'+badge(s.status)+'</td><td>'+implementations(s)+'</td><td>'+demand+'</td><td>'+owner+'</td>'+(withExec?'<td>'+exec+'</td>':'')+'</tr>';
    }
    const table=(ids,opts,withExec)=>'<div class="sv13-scroll"><table class="oc-table sv13-table"><thead><tr><th>共享技能</th><th>状态</th><th>v13.1 已过子任务（按线）</th><th>未过子任务需求</th><th>负责线</th>'+
      (withExec?'<th>执行子任务类</th>':'')+'</tr></thead><tbody>'+ids.map(id=>row(id,opts,withExec)).join("")+'</tbody></table></div>';
    function summary(opts){
      const t=data.totals;
      const lines=Object.entries(data.confirmations).map(([k,c])=>[k,c,c.confirmed+c.corrected+c.registered]);
      const confirmed=lines.filter(([,,n])=>n).map(([k,c,n])=>esc(line(k))+" "+n+"/"+c.total+(c.corrected?"（更正 "+c.corrected+" 项）":c.registered===n?"（已登记）":"")).join(" · ")||"暂无";
      const open=lines.filter(([,c,n])=>n<c.total).map(([k,c,n])=>esc(line(k))+" "+(c.total-n)).join("、");
      const reviewed=lines.filter(([,c])=>c.open_reviewed).map(([k,c])=>esc(line(k))+" "+c.open_reviewed+" 项"+(c.open_corrected?"（更正 "+c.open_corrected+" 项）":"")).join(" · ");
      return '<section class="sv13-summary" aria-label="v13.1 技能库状态"><header><h2>v13.1 技能库状态</h2><small>数据截至 '+esc(data.as_of)+'</small></header>'+
        '<p><strong>'+t.passed+'</strong> 个已过子任务，全部为开发级（formal_credit = false），均未计正式验收：'+perLine(t.passed_by_line)+'。已登记 v13.1 实现 '+t.registered_rows+' 行，覆盖 '+t.registered_skills+' 项技能'+
        (t.candidate_rows?'；候选 '+t.candidate_rows+' 行不计通过':'')+'。</p>'+
        '<p class="sv13-sub">各线映射确认：'+confirmed+(open?'；'+open+' 项待确认，暂按草案映射':'')+(reviewed?'。未过子任务映射已复核：'+reviewed:'')+'。'+t.skills+' 项共享技能中，'+t.reusable+' 项可复用（开发级），'+t.owner_dev+' 项由负责线开发，'+t.none+' 项无实现。</p>'+
        '<h3>瓶颈技能　<small>按未过子任务需求排序；负责线依 HQ '+esc(data.hq_ruling)+' 裁定</small></h3>'+table(data.bottlenecks,opts,false)+
        '<p class="sv13-rule"><b>规则</b>'+esc(data.rule)+'</p>'+
        '<details class="sv13-all"><summary>全部 '+t.skills+' 项共享技能的 v13.1 状态</summary>'+table(Object.keys(data.skills),opts,true)+'</details></section>';
    }
    function leafBadge(code){
      const x=data.exec[code];if(!x)return "";
      const n=x.skills.length;
      return badge(x.status,n?" · "+x.reusable+"/"+n:"",n?n+" 项共享技能中 "+x.reusable+" 项有 v13.1 开发级实现":"共享技能库中暂无对应技能");
    }
    function execBlock(code,full,opts){
      const x=data.exec[code];if(!x)return "";
      const h=full?"h3":"h4",head='<'+h+'>v13.1 共享技能状态 '+leafBadge(code)+'</'+h+'>';
      if(!x.skills.length)return '<section class="sv13-block">'+head+'<p class="op-note">共享技能库中暂无对应本类的技能。数据截至 '+esc(data.as_of)+'。</p></section>';
      let codes="";
      if(full){
        const corrected=new Set(data.subtasks.filter(s=>s.state==="corrected").map(s=>s.line+":"+s.code));
        const items=x.skills.filter(id=>data.skills[id].passed).map(id=>'<li><code>'+esc(id)+'</code>'+
          Object.entries(data.skills[id].passed_by_line).map(([k,list])=>esc(line(k))+" "+list.map(c=>esc(c)+(corrected.has(k+":"+c)?"（更正）":"")).join(" ")).join("；")+'</li>').join("");
        if(items)codes='<details class="op-support"><summary>查看已过子任务编号</summary><ul class="sv13-codes">'+items+'</ul></details>';
      }
      return '<section class="sv13-block">'+head+table(x.skills,opts,false)+codes+
        '<p class="op-note">数据截至 '+esc(data.as_of)+'。全部为开发级通过；接收线复用后只跑本线正式验证，复用失败回报负责线。</p></section>';
    }
    return {load,ready:()=>!!data,summary,leafBadge,execBlock};
  })();
  window.OL.orchestrationLibraries={labels,href,createBrowser,skillStatus};
})();
