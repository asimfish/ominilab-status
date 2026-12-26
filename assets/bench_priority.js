(function () {
  "use strict";
  const data = window.BENCH_PRIORITY;
  const text = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const rows = data.experiments.filter(e => e.code !== "P");
  const counts = data.labels.map((_, i) => rows.filter(e => e.tier === i).length);
  const line = (label, value) => value ? '<p><b>'+text(label)+'</b>　'+text(value)+'</p>' : '';
  function execution(type) {
    const t = data.types[type];
    if (!t) return '';
    return '<details><summary>'+text(t.name)+' · '+text(type)+'</summary>'+
      line("进入条件",t.entry_text)+line("完成条件",t.goal_text)+
      '<ol>'+t.skill_ids.map(k => {
        const s=data.skills[k];
        return '<li>'+text(s.title)+' <small>'+text(k)+'</small><ol>'+s.pattern.map(p => {
          if (p==='@route') return '<li>'+text(s.variable_sequence.one_or_more.join(' / '))+'　按绑定的航段展开</li>';
          const a=data.atoms[p.split(':')[0]];
          return '<li>'+text(a.title)+' <small>'+text(p)+'</small>　'+text(a.effect)+'</li>';
        }).join('')+'</ol></li>';
      }).join('')+'</ol></details>';
  }
  function content(e) {
    let html=line("完整实验",e.value)+line("起点",e.input)+line("评级",e.difficulty+'　·　科学意义 '+e.meaning+' 级'+(e.degree?'　·　'+e.degree:''))+
      line("同场实例",Object.values(e.objects).flat().join('、'))+line("已核验范围",e.scope)+line("读回",e.result)+line("待解决",e.next);
    html += '<h4>科学子任务与执行依据</h4>'+e.stages.map(s=>{
      const actual=e.run.filter(r=>r.owner===s.id);
      const linked=s.segments.map(id=>e.candidates[id]).filter(Boolean);
      return '<details><summary>'+text(s.id)+'　'+text(s.title)+'</summary>'+line("科学类型",s.type)+line("验收",s.accept)+line("前驱",s.depends.join('、'))+line("当前缺口",s.gap)+
        (linked.length ? '<ul>'+linked.map(c=>'<li>'+text(c.title)+'　'+text(c.role)+'　'+text(c.types.join(' / ')||'待分型')+'</li>').join('')+'</ul>':'')+
        [...new Set([...s.types,...linked.flatMap(c=>c.types)])].map(execution).join('')+
        (actual.length?'<ol>'+actual.map(r=>'<li>'+text(r.actor)+'　'+text(r.skill)+'　'+text(r.calls.join(' → '))+'</li>').join('')+'</ol>':'')+'</details>';
    }).join('');
    const shared=Object.entries(e.candidates).filter(([id])=>!e.stages.some(s=>s.segments.includes(id)));
    if(shared.length) html+='<details><summary>共用物流与其余执行片段</summary><ol>'+shared.map(([id,c])=>'<li>'+text(id)+'　'+text(c.title)+'　'+text(c.role)+(c.types.length?c.types.map(execution).join(''):'　待分型')+'</li>').join('')+'</ol></details>';
    if(e.conditional.length) html+='<details><summary>条件工位配方</summary><ol>'+e.conditional.map(r=>'<li>'+text(r.title)+'　'+text(r.subject)+'　'+text(r.accept)+execution(r.type)+'</li>').join('')+'</ol></details>';
    if(e.native.length) html+='<details><summary>专用源行（'+e.native.length+'）</summary><ol>'+e.native.map(r=>'<li>'+text(r.id)+'　'+text(r.title)+'　'+text(r.owner)+(r.type?execution(r.type):'　待绑定')+'</li>').join('')+'</ol></details>';
    return html;
  }
  function view() {
    return '<section class="bx-sec" id="bx-priority"><h3>完整实验的资产优先序</h3>'+
      '<p>按现有资产和同场回执排列全部 '+rows.length+' 项。展开一项可核对科学子任务、执行类型、技能与原子操作。</p>'+
      '<div class="bx-docs"><a href="data/bench_documents/catalog.docx" download="实验任务目录与任务卡.docx">完整编排 Word</a><a href="data/bench_documents/catalog.pdf" download="实验任务目录与任务卡.pdf">完整编排 PDF</a><a href="data/bench_documents/priority_libraries.xlsx" download="资产优先实验编排与四层任务库.xlsx">实验评级与四层任务库</a><a href="data/bench_documents/priority_evidence.zip" download="完整编排与仪器回执.zip">五层链路、脚本与回执</a><span role="status" class="muted small"></span></div>'+
      '<p><label>执行范围　<select name="priority-tier"><option value="">全部（'+rows.length+'）</option>'+
      data.labels.map((x,i)=>'<option value="'+i+'">'+text(x)+'（'+counts[i]+'）</option>').join('')+'</select></label>　<label>实验或房间　<input type="search" name="priority-search" placeholder="实验号、名称、房间"></label></p><p data-priority-count aria-live="polite"></p><div data-priority-list></div></section>';
  }
  function bind(root) {
    const panel=root.querySelector('#bx-priority');
    if(!panel)return;
    const tier=panel.querySelector('[name=priority-tier]'), search=panel.querySelector('[name=priority-search]'), list=panel.querySelector('[data-priority-list]');
    function update() {
      const q=search.value.trim().toLowerCase();
      const selected=rows.filter(e=>(tier.value===''||e.tier===Number(tier.value))&&[e.code,e.title,e.group,e.scene,...Object.keys(e.objects)].join(' ').toLowerCase().includes(q));
      panel.querySelector('[data-priority-count]').textContent=(tier.value===''?'':data.definitions[Number(tier.value)]+'　')+selected.length+' 项';
      list.innerHTML=selected.map(e=>'<details data-priority-code="'+text(e.code)+'"><summary><b>'+text(e.code)+'</b>　'+text(e.title)+'　<small>'+text(data.labels[e.tier])+'</small></summary><div></div></details>').join('');
    }
    list.addEventListener('toggle', event=>{
      const item=event.target, code=item.dataset.priorityCode;
      if(!code||!item.open||item.lastElementChild.hasChildNodes())return;
      item.lastElementChild.innerHTML=content(rows.find(e=>e.code===code));
    },true);
    tier.addEventListener('change',update);search.addEventListener('input',update);update();
  }
  window.benchPriority={view,bind};
})();
