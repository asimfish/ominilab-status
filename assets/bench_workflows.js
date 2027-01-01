/* Experiment task library and its inverse operation index. All evidence stays in the catalog data. */
(function () {
  "use strict";
  const data = window.BENCH_WORKFLOWS;
  if (!data) return;
  const segments = new Map(window.BENCH_SUB.exps.flatMap(e => e.subtasks.map(s => [s.k, s])));
  const titles = new Map(window.BENCH_TAX.exps.map(x => [x.code, x.zh]));
  const actors = {e:"工位机械臂", m:"移动平台", i:"仪器控制", c:"数据处理"};
  const stateNames = {PARTIAL:"待核验", BLOCKED:"受阻", READY:"局部通过"};
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  // Numeric checks operate only on values entered on this page. Empty fields never become zero.
  const calculations = {
    indication: {fields:["同一砝码的稳定示值（g）","该砝码证书参考质量（g）"], unit:"g", label:"示值误差", rule:"稳定示值减证书参考质量。", run:([v,ref]) => ref>0 ? v-ref : null},
    net: {fields:["去皮并加样后的稳定示值（g）"], unit:"g", label:"登记净质量", rule:"从称量记录抄入去皮后的示值，保留符号。", run:([v]) => v},
    difference: {fields:["倾出前称量瓶总质量（g）","倾出后同瓶总质量（g）"],unit:"g",label:"本份称样量",rule:"逐份复算。同瓶同盖、同一称量基准，取前值减后值。",run:([a,b]) => a>=b && b>0 ? a-b : null},
    tlc: {fields:["起点至斑点中心（mm）","同泳道起点至溶剂前沿（mm）"],unit:"",label:"比移值 Rf",rule:"两段距离从同一起点量取，斑点应位于起点和前沿之间。",run:([a,b]) => b>0 && a>=0 && a<=b ? a/b : null},
    moisture: {fields:["恒重空皿（g）","皿加初始样品（g）","皿加恒重干样（g）"],unit:"%",label:"湿基干燥失重",rule:"失去的质量除以初始净样品质量。三次读数取自同一只皿。",run:([t,w,d]) => t>0 && w>t && d>=t && d<=w ? 100*(w-d)/(w-t) : null},
    interval: {fields:["混合时刻（同一时基，s）","显色时刻（同一时基，s）"],unit:"s",label:"诱导时间",rule:"从显色时刻减去同一时钟记录的混合时刻。",run:([start,end]) => end>=start ? end-start : null},
    ash: {fields:["恒重空坩埚（g）","坩埚加原样（g）","坩埚加恒重残灰（g）"],unit:"%",label:"原样基准灰分",rule:"残灰净质量除以实际称入的原样净质量。",run:([t,w,d]) => t>0 && w>t && d>=t && d<=w ? 100*(d-t)/(w-t) : null},
    angle: {fields:["扣除溶剂空白后的旋光角（°）","管长（dm）","溶液质量浓度（g/mL）"],unit:"°·mL/(g·dm)",label:"比旋光度",rule:"旋光角除以管长和质量浓度的乘积。波长和温度随原始读数登记。",run:([a,l,c]) => l>0 && c>0 ? a/l/c : null}
  };
  const byExperiment = {"C28.1":"interval","F01.1":"indication","F02.1":"net","F02.2":"difference","C26.2":"tlc","C27.2":"angle","C06.1":"moisture","C36.1":"moisture","C36.3":"moisture","C36.4":"ash"};
  const calcTask={"F01.1":4,"F02.1":4,"F02.2":3,"C06.1":3,"C26.2":3,"C27.2":3,"C28.1":5,"C36.1":3,"C36.3":3,"C36.4":3};
  function calculator(code) {
    const k=byExperiment[code], spec=calculations[k];
    if (!spec) return "";
    return '<details class="wf-calc"><summary>用自己的读数复算 · '+esc(spec.label)+'</summary><p>'+esc(spec.rule)+'</p><form data-wf-calc="'+k+'">'+
      spec.fields.map(label => '<label>'+esc(label)+' <input type="number" step="any" required></label>').join("")+
      '<button type="submit">计算</button> <output aria-live="polite"></output></form></details>';
  }
  function uses(card, exp) {
    return [...new Set(card.ordered.length ? card.ordered : card.segments.flatMap(id=>exp.segments[id].skills))];
  }
  function phaseText(id) {
    return data.skills[id][1].map(ph=>esc(data.phaseNames[ph] || ph)).join(" → ");
  }
  function skillChips(ids) {
    return '<div class="wf-chips">'+ids.map(k=>'<button type="button" data-wf-skill="'+esc(k)+'">'+esc(data.skills[k][0])+'</button>').join("")+'</div>';
  }
  function cardHTML(card, i, exp) {
    let body = '<p><strong>完成时核对</strong>　'+esc(card.receipt)+'</p>';
    if (i===0 && exp.input) body='<p><strong>开始前备齐</strong>　'+esc(exp.input)+'</p>'+body;
    if (i>0 && card.from) body='<p><strong>沿用记录</strong>　'+card.from.map(n=>esc(exp.tasks[n-1].title)).join("、")+'</p>'+body;
    if (card.note) body+='<p>'+esc(card.note)+'</p>';
    if (card.scope==="records") {
      body+='<p class="muted">本条从已有原始记录开始。需取得对应文件和样品清单后才能复核。</p>';
    } else if (card.scope==="software") {
      body+='<p>同一套网页计算可直接接受实测时间戳。原库的速率常数公式另行保留在未采用片段中。</p>';
    } else if (card.scope==="gap") {
      body+='<p class="muted">现有交接缺少专用执行片段。验收所需的观测已列在上方。</p>';
    } else {
      if(card.scope==="protocol") body+='<p><strong>专用编排行</strong>　'+card.ordered.map(k=>esc(data.skills[k][0])).join(" → ")+'。展开下方技能可查原始行号。</p>';
      else if(card.ordered.length) body+='<p><strong>拟定操作顺序</strong>　'+card.ordered.map(k=>esc(data.skills[k][0])).join(" → ")+'</p>';
      if(card.segments.length) body+='<ul>'+card.segments.map(id=>{
        const s=exp.segments[id], original=segments.get(id);
        return '<li><code>'+esc(id)+'</code> '+esc(actors[s.actor])+' · '+esc(original.zh)+'<small>'+
          (s.state?esc(stateNames[s.state])+' · '+esc(s.reasons.map(r=>data.reasons[r]).join("，")):"缺单房间交接，执行者和工位待绑定")+'</small></li>';
      }).join("")+'</ul>';
    }
    if(card.designActor) body+='<p><strong>'+ (card.scope==="gap"?"拟补步骤":"复核顺序")+'</strong>　'+esc(actors[card.designActor])+' · '+phaseText(card.ordered[0])+'</p>';
    body+=skillChips(uses(card,exp));
    if(i+1===calcTask[exp.code])body+='<button type="button" data-wf-calculate>输入读数复算</button>';
    return '<details data-wf-task="'+(i+1)+'"><summary>'+esc(card.title)+'</summary>'+body+'</details>';
  }
  function recipeHTML() {
    const r=data.recipe;
    return '<details><summary>配方 118 的模拟批次 '+esc(r.batch)+'</summary><p>同批复跑了 14 项模型操作。谱文件含 1,801 个模拟采样点，物相身份和相分数均未取得实测结论。</p>'+
      r.groups.map((group,i)=>'<p><strong>'+esc(data.experiments["M01.1"].tasks[i].title)+'</strong>　'+group.map(n=>esc(r.ops[n-1].id+' '+r.ops[n-1].title)).join(' → ')+'</p>').join("")+
      '<p>批次准备与结案由 '+esc(r.support.map(n=>r.ops[n-1].id).join("、"))+' 记录。各步保存了回执摘要，可与原始批次核对。</p><details><summary>查看 14 份回执</summary>'+
      r.ops.map(o=>'<p>'+esc(o.id+" "+o.title)+'<small>'+esc(o.actions.join(" → ") || o.files.join("、"))+'</small><code>'+esc(o.sha)+'</code></p>').join("")+'</details></details>';
  }
  function supportHTML(exp) {
    const groups=[[exp.support,"另列的移动与收尾片段"],[exp.unused,"未采用的原版片段"]];
    return groups.filter(([ids])=>ids.length).map(([ids,label])=>'<details><summary>'+label+'（'+ids.length+'）</summary><p>'+
      ids.map(id=>esc(id)).join("、")+'</p></details>').join("");
  }
  function hierarchy(code) {
    const library = window.BENCH_CHAINS;
    const exp = library?.experiments[code];
    if (!exp) return "";
    function renderType(id) {
      const type = library.types[id];
      const skills = type.skill_ids.map(key => {
        const skill = library.skills[key];
        const atoms = skill.pattern.map(token => {
          if (token === "@route") return "按实际航段展开直行、弧行或转向";
          const [operation, variant] = token.split(":");
          return esc(library.operations[operation].title) + (variant ? " · " + esc(variant) : "");
        });
        return "<li>" + esc(skill.title) + "　" + atoms.join(" → ") + "</li>";
      });
      return "<details><summary>" + esc(type.name) + "</summary><p>进入条件　" + esc(type.entry_text) + "<br>完成条件　" + esc(type.goal_text) + "</p><ol>" + skills.join("") + "</ol></details>";
    }
    const steps = exp.tasks.map(t => "<details><summary>" + esc(t.type + "　" + t.title) + "</summary><p>" + esc(t.order) + "　" + esc(t.gap) + "</p>" + t.execution_types.map(renderType).join("") + "<p>验收　" + esc(t.receipt) + "</p></details>");
    const resources = [exp.scene, ...exp.assets, ...exp.asset_actions].filter(Boolean);
    const plan = exp.plan?.length ? "<details><summary>逐行条件配方</summary><ol>" + exp.plan.map(s =>
      "<li>" + esc(s.title + "　" + s.subject) + "<br>" + esc(s.accept) +
      (s.bindings.loop ? "　" + esc(s.bindings.loop) : "") + "</li>"
    ).join("") + "</ol></details>" : "";
    return '<section data-five-level="' + esc(code) + '"><h4>实验评级与五层链路</h4><p>' + esc([exp.difficulty, exp.meaning, exp.status].join("　·　")) + "</p><p>" + esc(exp.blocked) + "</p>" +
      (resources.length ? "<p>场景和资产　" + esc(resources.join("　")) + "</p>" : "") + steps.join("") + plan + "</section>";
  }


  function render(code) {
    const exp=data.experiments[code]; if(!exp) return "";
    const used=new Map();
    exp.tasks.forEach((t,i)=>uses(t,exp).forEach(k=>{if(!used.has(k))used.set(k,[]);used.get(k).push(i+1);}));
    const skills=[...used].map(([id,refs])=>'<details data-wf-op="'+esc(id)+'"><summary>'+esc(data.skills[id][0])+'</summary><p>'+phaseText(id)+'</p><small>'+esc(id)+'</small><div class="wf-chips">'+
      refs.map(n=>'<button type="button" data-wf-back="'+n+'">'+esc(exp.tasks[n-1].title)+'</button>').join("")+'</div></details>').join("");
    const atoms=new Map();
    used.forEach((refs,key)=>data.skills[key][1].forEach(ph=>{
      if(!atoms.has(ph))atoms.set(ph,new Set());
      for(const n of refs) atoms.get(ph).add(n);
    }));
    const reverse=[...atoms].map(([ph,ns])=>'<details><summary>'+esc(data.phaseNames[ph]||ph)+'</summary><div class="wf-chips">'+[...ns].map(n=>'<button type="button" data-wf-back="'+n+'">'+esc(exp.tasks[n-1].title)+'</button>').join("")+'</div></details>').join("");
    const index=skills?'<details data-wf-index><summary>旧版操作索引 · '+used.size+' 项技能或拟补步骤</summary><p>展开技能可核对动作顺序和使用它的子任务。开关门、装卸样等组合编码还需在工位选定具体方向。</p>'+skills+
      '<details><summary>按底层动作反查（'+atoms.size+'）</summary>'+reverse+'</details></details>':"";
    let handoff=exp.handoff?"已有单房间交接。旧文件的类别库摘要仍待更新，以下局部状态按 2.1 版在内存中复核。":"目录中尚无本实验的单房间交接文件。";
    if(exp.tasks.every(c=>c.scope==="records")) handoff="此处列出可以凭原始文件完成的数据复核任务。该项的湿实验执行仍待验收。";
    const field=data.fieldEvidence[code];
    const evidence=field?'<p>'+esc(field.text)+' <a href="'+esc(field.href)+'">'+esc(field.title)+'</a></p>':"";
    return '<div class="wf" data-wf-code="'+esc(code)+'"><h4>'+esc(code+'　'+titles.get(code))+'</h4>'+(runEvidence[code]?'<p><b>本轮回执　</b>'+esc(runEvidence[code])+'</p>':(code==='C28.1'?'<p><b>归档复核　</b>FC36e 第 17 行 A.w.2 倒水中止，A 杯为 0 mL。FC35 是另一次归档运行。</p>':''))+'<p class="muted">'+esc(handoff)+'</p>'+evidence+hierarchy(code)+'<div class="wf-tasks">'+
      exp.tasks.map((c,i)=>cardHTML(c,i,exp)).join("")+'</div>'+calculator(code)+index+(code==="M01.1"?recipeHTML():"")+supportHTML(exp)+'</div>';
  }
  const runEvidence = {
    "F03.1": "C-02 · Quantos Q2 仪器模型。独立接收瓶收到 100.0 mg，12 次命令。修改转移账的收料瓶后拒收。装料头和放瓶由模型宿主完成。",
    "F03.2": "C-02 · Quantos Q2 仪器模型。三笔独立读回为 156.8、431.7、738.3 mg，同瓶合计 1326.8 mg。32 次命令，改错瓶号后拒收。实体换头待验证。",
    "M01.1": "批次 SIM-118-02 完成 14 个模型步骤，原生执行 0 步。模拟衍射谱共 1801 点，得到 4 个测试峰。产物物相和收率尚无实测结论。",
    "B01.1": "SER​VA 表 2 第一列读数。五点拟合后，用 0.402 AU 反算出 10.62429 mg/L。读数单位错误和超出标曲范围均被拒绝。取样和读板待同批回执。"
  };
  function listedMethod(code) {
    const status = window.BENCH_CHAINS?.experiments[code]?.status;
    return ["给料仪器模型已复跑", "仿真操作链", "模型编排", "整链未验收", "可复用方法配方", "有条件称量配方"].includes(status);
  }
  function overview() {
    const requested=new URLSearchParams(location.search).get("experiment");
    const initial=titles.has(requested)?requested:"F03.1";
    const showAll = !runEvidence[initial];
    const choices=[...titles].filter(([k])=>showAll || runEvidence[k]).map(([k,v])=>'<option value="'+esc(k)+'"'+(k===initial?' selected':'')+'>'+esc(k+'　'+v)+'</option>').join("");
    const tasks=Object.values(data.experiments).flatMap(exp=>exp.tasks);
    const count=scope=>tasks.filter(t=>t.scope===scope).length;
    return '<section class="bx-sec wf-overview"><h3>实验子任务与操作依据</h3><p>'+titles.size+' 项实验共 '+tasks.length+' 步。'+count("candidate")+' 步有候选执行片段，'+count("protocol")+' 步另有专用编排行，'+count("gap")+' 步缺专用片段，'+count("records")+' 步从原始文件复核，另有 '+count("software")+' 步直接用网页计算替代原片段。房间初筛、预测成功率与真机验收分开记录。</p><div class="wf-chips"><label>显示　<select data-wf-filter><option value="verified">本轮复跑（仪器模型、流程模型或数据）</option><option value="covered">有专用编排或条件配方</option><option value="all"'+(showAll?' selected':'')+'>全部候选与缺项</option><option value="calc">可用自己的读数复算</option><option value="model">已有仿真运行记录</option></select></label></div><label>实验　<select data-wf-select>'+choices+'</select></label><div data-wf-selected>'+render(initial)+'</div></section>';
  }
  function openDetail(detail) {
    if(!detail)return;
    let node=detail;while(node && node.closest(".wf")) {if(node.tagName==="DETAILS")node.open=true;node=node.parentElement;}
    const summary=detail.querySelector("summary");summary.focus({preventScroll:true});summary.scrollIntoView({block:"nearest"});
  }
  document.addEventListener("change",e=>{
    if(e.target.matches("[data-wf-filter]")) {
      const selector=e.target.closest(".wf-overview").querySelector("[data-wf-select]");
      const match=k=>e.target.value==="all" || (e.target.value==="verified"?Boolean(runEvidence[k]):e.target.value==="covered"?listedMethod(k):e.target.value==="calc"?Boolean(byExperiment[k]):(k==="M01.1"||Boolean(data.fieldEvidence[k])));
      const options=[...titles].filter(([k])=>match(k));
      const chosen=match(selector.value)?selector.value:options[0][0];
      selector.replaceChildren(...options.map(([k,v])=>new Option(k+"　"+v,k,false,k===chosen)));
      selector.dispatchEvent(new Event("change",{bubbles:true}));
    }
    if(e.target.matches("[data-wf-select]")) {
      const code=e.target.value, url=new URL(location.href);
      url.searchParams.set("experiment",code);
      history.replaceState(null,"",url);
      e.target.closest(".wf-overview").querySelector("[data-wf-selected]").innerHTML=render(code);
    }
  });
  document.addEventListener("click",e=>{
    if(e.target.closest("[data-wf-calculate]")) {
      const calc=e.target.closest(".wf").querySelector(".wf-calc");
      openDetail(calc);calc.querySelector("input").focus();return;
    }
    const b=e.target.closest("[data-wf-skill],[data-wf-back]");if(!b)return;
    const w=b.closest(".wf"), key=b.dataset.wfSkill;
    openDetail(key?w.querySelector('[data-wf-op="'+CSS.escape(key)+'"]'):w.querySelector('[data-wf-task="'+b.dataset.wfBack+'"]'));
  });
  document.addEventListener("submit",e=>{
    const form=e.target;if(!form.matches("[data-wf-calc]"))return;e.preventDefault();
    const spec=calculations[form.dataset.wfCalc], xs=Array.from(form.querySelectorAll("input"),el=>el.valueAsNumber);
    const v=xs.every(Number.isFinite)?spec.run(xs):null;
    form.querySelector("output").textContent=Number.isFinite(v)?spec.label+'　'+Number(v.toPrecision(9))+' '+spec.unit:"请核对读数的顺序、单位和取值范围。";
  });
  document.addEventListener("input",e=>{const f=e.target.closest("[data-wf-calc]");if(f)f.querySelector("output").textContent="";});
  window.benchWorkflows={overview,render};
})();
