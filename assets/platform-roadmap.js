/* Uses authenticated site data only. */
window.renderPlatformPlan = async function (host, esc, load, retry, documentMode=false) {
  const optional = name => load(name).catch(()=>null);
  try {
    const [p,lines,skills] = documentMode ? [await load("platform-roadmap")] : await Promise.all([load("platform-roadmap"),optional("sop-review"),optional("skill-v13-status")]);
    if (!host.isConnected) return;
    const date = v=>esc(v.slice(0,16).replace("T"," "))+" UTC";
    const second=p.round2.modules;
    const third=p.round3.modules;
    const currentTask=id=>third[id]||second[id];
    const issueLink=(num,label)=>'<a href="https://github.com/asimfish/ominilab/issues/'+Number(num)+'" target="_blank" rel="noopener noreferrer">'+esc(label+' #'+num)+'</a>';
    const states=["受阻","验证中","开发中","待启动","已验收"];
    const events=p.events.slice().sort((a,b)=>b[0].localeCompare(a[0]));
    const tasks=p.work.map(([id,title,group,phase,owner,method,gate,source])=>{
      const history=events.filter(e=>e[1]===id);
      const [time,,status,result,block,next,proof]=history[0];
      return {id,title,group,phase,owner,method,gate,source,time,status,result,block,next,proof,history};
    });
    const count=s=>tasks.filter(t=>t.status===s).length;
    const day=p.production.at(-1);
    const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
    const metric=(label,v,footer)=>'<div><span>'+label+'</span><b>'+v+'</b><small>'+footer+'</small></div>';
    const history=([time,id,status,result,,,proof])=>'<li><time>'+date(time)+'</time> · '+esc(id+' '+status)+'<br>'+esc(result)+' <small>'+esc(proof)+'</small></li>';
    const row=(title,body)=>'<div><dt>'+title+'</dt><dd>'+esc(body)+'</dd></div>';
    if(documentMode){
      const response=await fetch('data/platform-document.md');
      if(!response.ok)throw Error('document');
      const template=await response.text();
      if(!host.isConnected)return;
      // Expand the private Markdown template once for reading, source view and export.
      const line=v=>String(v).replace(/[\r\n]+/g,' ').trim();
      const facts=rows=>rows.map(([k,v])=>'- **'+line(k)+'**　'+line(v)).join('\n');
      const entries={
        round:facts(tasks.filter(t=>second[t.id]).map(t=>[t.id+' · '+second[t.id].task,second[t.id].name+' · 工单 #'+second[t.id].issue])),
        followups:facts(tasks.filter(t=>third[t.id]).map(({id})=>[id+' · '+third[id].task,third[id].name+' · 工单 #'+third[id].issue])),
        progress:'> 进度截至 '+events[0][0]+' · '+count('已验收')+' / '+tasks.length+' 个模块已验收\n\n目标是每天正式交付 '+p.target+' 个完整实验。'+(day?day.day+' 实际交付 '+day.full+' 个。':'目前尚无已登记的正式日产量。')+'下文的产能测算用于安排验证资源。',
        capacity:facts(p.benchmarks.slice(0,3)),
        layers:facts(p.layers.map(([,name,example,desc])=>[name,example+'。'+desc])),
        benchmarks:facts(p.benchmarks.slice(3))
      };
      const ids=[...template.matchAll(/^<!-- module (\d+) -->$/gm)].map(m=>m[1]);
      if(ids.length!==tasks.length||tasks.some(t=>!ids.includes(t.id)))throw Error('module coverage');
      for(const t of tasks){
        entries['module '+t.id]=['### '+t.id+' '+line(t.title),line(t.method),
          facts([['状态',t.status],['验收条件',t.gate],['已有结果',t.result],['待解决',t.block],['下一步',t.next]]),
          '> '+line(t.owner)+' · '+t.time+' · '+line(t.proof)].join('\n\n');
      }
      const markdown=template.replace(/^<!-- ([a-z0-9 ]+) -->$/gm,(_,key)=>{
        if(!Object.hasOwn(entries,key))throw Error('unknown section');
        return entries[key];
      });
      // The plan uses headings, paragraphs, quotes and bold list labels. Escape all content.
      const blocks=text=>text.trim().split(/\n\n+/).map(b=>{
        if(b.startsWith('# '))return '<h2>'+esc(b.slice(2))+'</h2>';
        if(b.startsWith('> '))return '<blockquote>'+esc(b.slice(2))+'</blockquote>';
        if(b.startsWith('- '))return '<ul>'+b.split('\n').map(v=>'<li>'+esc(v.slice(2)).replace(/^\*\*([^*]+)\*\*/, '<strong>$1</strong>')+'</li>').join('')+'</ul>';
        return '<p>'+esc(b)+'</p>';
      }).join('');
      const [intro,...sections]=markdown.split(/^## /m);
      const titles=sections.map(s=>s.split('\n')[0]);
      const contents=sections.map((s,i)=>{
        const [body,...modules]=s.slice(titles[i].length).split(/^### /m);
        const parts=modules.map(m=>{
          const end=m.indexOf('\n');
          return '<div class="rm-chunk"><h4>'+esc(m.slice(0,end))+'</h4>'+blocks(m.slice(end))+'</div>';
        });
        return '<div class="rm-chapter"><h3 tabindex="-1">'+esc(titles[i])+'</h3>'+blocks(body)+parts.join('')+'</div>';
      });
      host.classList.add('rm','rm-document');
      host.innerHTML=`<div class="rm-doc-tools"><a href="#portfolio/sop/roadmap">← 返回改造计划</a>
        <div><button type="button" class="rm-source">查看源码</button>
        <button type="button" class="rm-download">下载 .md</button>
        <button type="button" class="rm-print">打印 / 保存 PDF</button></div></div>
        <pre class="rm-markdown" hidden></pre>
        <div class="rm-paper">
        <nav aria-label="文档目录"><b>目录</b>${titles.map((title,i)=>`<button type="button" data-chapter="${i}">${esc(title)}</button>`).join('')}</nav>
        <article>${blocks(intro)}${contents.join('')}
        <a href="#portfolio/sop/roadmap">返回改造计划 →</a></article></div>`;
      const source=host.querySelector('.rm-markdown'), paper=host.querySelector('.rm-paper');
      source.textContent=markdown;
      host.querySelector('.rm-source').onclick=e=>{
        source.hidden=!source.hidden;
        paper.hidden=!source.hidden;
        e.currentTarget.textContent=source.hidden?'查看源码':'返回阅读';
      };
      host.querySelector('.rm-download').onclick=()=>{
        const url=URL.createObjectURL(new Blob([markdown],{type:'text/markdown;charset=utf-8'}));
        const a=document.createElement('a');
        a.href=url;
        a.download='OmniLab-Platform-Plan.md';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      };
      host.querySelector('.rm-print').onclick=()=>window.print();
      const headings=host.querySelectorAll('.rm-chapter h3');
      host.querySelectorAll('[data-chapter]').forEach(btn=>btn.onclick=()=>{
        const title=headings[btn.dataset.chapter];
        title.focus({preventScroll:true});
        title.scrollIntoView({block:'start'});
      });
      return;
    }
    const latest=lines?.map(x=>x.date).sort().at(-1);
    const summary=lines?.flatMap(x=>x.rows);
    const tally=k=>summary.reduce((n,t)=>n+t[k],0);
    const tests=lines?.filter(x=>x.rc);
    host.classList.add("rm");
    const steps=[
      ['先减少重复仿真','让相同的动作共用一次验证结果','12 次取放烧杯的测试都从同一段抓取动作开始。先验证抓取，成功后再分别测试不同的放置位置。','把同一个任务同时提交两次，应只运行一次。重复运行率目标低于 1%。'],
      ['让每次验证更快','先筛动作，再运行完整仿真','倾倒前，先计算底盘停在哪里、夹爪握在哪里、两臂怎么走。淘汰够不到或会碰撞的轨迹，再在只保留相关物体的工位里试倒。','用同一批种子对照全屋和工位回放。检查有没有错删可行动作，并比较每小时通过的不同轨迹数。'],
      ['把成功动作带到下个实验','换实验时只换必要的参数','例如三种材料都要用马弗炉。开门动作共用一份代码，门把手位置、开门角度和机器人起点由场景提供。','先在新实验中直接回放，再统计首次迁移成功率。成熟技能的目标是至少 85%。'],
      ['验证整套数据能否交付','在另一台机器上从头做完实验','把镜像交给另一台机器，从启动相机到自动评分完整跑一次。每一步都从上一步的结束状态继续。再换一套物品布局，检验用这些轨迹训练出的策略。','分别保留完整实验与子任务成绩。只有通过验收并交付的完整实验，才计入日产量。']
    ];
    const blockers=tasks.filter(t=>t.status==='受阻');
    const jump=(id,label)=>'<button type="button" class="rm-jump" data-module="'+id+'">'+esc(label)+' ↗</button>';
    const roadmap=steps.map(([label,title,example,measure],i)=>{
      const members=tasks.filter(t=>t.phase===i);
      return `<article class="rm-step"><div class="rm-num">0${i+1}</div>
        <div><small>${label}</small><h3>${title}</h3>
        <p>${example}</p><p class="rm-measure"><b>怎么验证</b>${measure}</p>
        <div class="rm-related">${members.map(t=>jump(t.id,t.title)).join('')}</div></div></article>`;
    }).join('');
    host.innerHTML=`
      <div class="rm-lead">
        <div><h2>目标是每天交付 ${p.target} 个完整实验</h2>
        <p>先减少重复运行，再让验证过的动作跨实验复用。提速后仍要逐项检查物理、轨迹和科学结果。</p></div>
        <div class="rm-progress"><b>${count('已验收')} / ${tasks.length} 项改造已验收</b>
        <span>${count('验证中')} 项验证中 · ${count('开发中')} 项开发中 · ${count('待启动')} 项待启动</span>
        ${blockers.length?'<button class="rm-blocked" type="button">'+blockers.length+' 项受阻 · 查看原因 →</button>':''}
        <small>进度更新于 ${date(events[0][0])}</small></div>
      </div>
      <div class="rm-navigation"><div class="rm-nav" role="group" aria-label="选择改造计划视图">
        ${['方案总览','模块进度','产能与验收','GitHub'].map((s,i)=>'<button type="button" data-rm-page="'+i+'" aria-pressed="'+(!i)+'">'+s+'</button>').join('')}
      </div>
      <a class="rm-doc-link" href="#portfolio/sop/roadmap/document">阅读完整文档 →</a></div>
      <div data-panel="0">
        <div class="rm-reading"><div class="rm-route">${roadmap}</div>
        <aside class="rm-focus">
          ${blockers.length?'<h3>当前卡点</h3>'+blockers.map(t=>'<div>'+jump(t.id,t.title)+'<p>'+esc(t.block)+'</p><p><b>下一步</b>'+esc(t.next)+'</p></div>').join(''):''}
          <h3>正在验证</h3>
          ${tasks.filter(t=>t.status==='验证中').sort((a,b)=>b.time.localeCompare(a.time)).map(t=>'<div>'+jump(t.id,t.title)+'<p>'+esc(t.result)+'</p></div>').join('')||'<p>暂无验证中的模块。</p>'}
        </aside></div>
      <h3>四层能力库</h3>
      <p>由科学子任务向下拆解，验证通过的能力向上复用。资产形状和物性作为调用参数传入。</p>
      <div class="rm-layers">${p.layers.map(([k,n,example,desc],i)=>`<a href="#portfolio/libraries/${k}"><small>L${4-i}　↗</small><b>${esc(n)}</b><code>${esc(example)}</code><span>${esc(desc)}</span></a>`).join('')}</div>

      </div>
      <div data-panel="1" hidden>
      <h3>${tasks.length} 个模块</h3>
      <p>点击模块查看当前结果、下一步和验收条件。</p>
      <div class="rm-tools">
        <div role="group" aria-label="按进度筛选">${['全部',...states].map((s,i)=>'<button type="button" data-filter="'+s+'" aria-pressed="'+(!i)+'">'+s+' '+(i?count(s):tasks.length)+'</button>').join('')}</div>
        <label>实施阶段 <select aria-label="实施阶段"><option value="">全部阶段</option>${p.phases.map((s,i)=>'<option value="'+i+'">P'+i+' · '+esc(s)+'</option>').join('')}</select></label>
      </div>
      <div class="rm-list"></div>

      <details><summary>更新记录 · ${events.length}</summary><ol>${events.map(history).join('')}</ol></details>
      </div>
      <div data-panel="2" hidden><h3>正式产量</h3>
      <div class="rm-kpis">
        ${metric("已验收专项",count('已验收')+" / "+tasks.length,count("验证中")+" 项验证中 · "+count("受阻")+" 项受阻")}
        ${metric('完整实验 / 日',day?day.full:'待登记',day?esc(day.day)+' UTC':'需完整签署与交付记录')}
        ${metric('新通过轨迹 / 小时',day?(day.traces/24).toFixed(2):'待登记','按日历小时去重 · 目标 ≥6')}
        ${metric('有效模型轮 / 小时',day?(day.rounds/24).toFixed(2):'待登记','不含平台故障 · 目标 12–25')}
      </div>
      ${day?.day!==yesterday?'<small>上一个 UTC 日尚未结算。'+(day?'产量显示最近结算日 '+esc(day.day)+' 的记录。':'暂无正式产量记录。')+'</small>':''}
      <h3>关联台账</h3>
      <div class="rm-kpis">
        ${metric('执行项开发通过',summary?tally('done')+' / '+tally('total'):'暂无数据',latest?'最新卡 '+date(latest):'实验台账未加载')}
        ${metric('可复用技能',skills?skills.totals.reusable+' / '+skills.totals.skills:'暂无数据',skills?date(skills.generated_utc):'技能台账未加载')}
        ${metric('离线评分正例',tests?.length?tests.reduce((n,l)=>n+l.rc.positive,0):'暂无数据','仅为评分器测试')}
        ${metric('离线拒绝反例',tests?.length?tests.reduce((n,l)=>n+l.rc.negative,0):'暂无数据','单独记录正式模型成绩')}
      </div>
      <p><a href="#portfolio/sop/progress">逐实验查看卡片与更新时间 →</a>　<a href="#portfolio/sop/efficiency">查看技能复用情况 →</a></p>
      <details><summary>性能基准与验收方法</summary><dl>
      ${p.benchmarks.map(b=>row(...b)).join('')}</dl></details>

      <details><summary>如何维护与计数</summary><p>专项负责人在里程碑、阻塞或解除时提交结果、证据、下一步和 UTC 时间，CP2 复核验收。编号代表分工，状态仅反映产出，不表示代理在线。历史记录保留。</p>
      <p>关联台账随站点数据更新。正式产量按完整 UTC 日登记，同实验、题号、种子、入口和轨迹只计一次。重复执行和预检不计新增，未回填显示待登记。</p>
      ${p.production.map(d=>'<p>'+esc(d.day)+' · '+d.full+' 个实验 · '+d.traces+' 条轨迹 · '+d.rounds+' 轮 · '+esc(d.proof)+'</p>').join('')}</details>
      </div>
      <div data-panel="3" hidden>      <div class="rm-git">
        <h3>GitHub · ${tasks.length} 个模块与集成评审</h3>
        <div class="rm-views rm-round" role="group" aria-label="交付轮次"><button type="button" data-round="3" aria-pressed="true">第三轮 · ${Object.keys(third).length} 项</button><button type="button" data-round="2" aria-pressed="false">第二轮</button><button type="button" data-round="1" aria-pressed="false">首轮与集成</button></div>
        <small aria-live="polite">读取快照中…</small> <button type="button" class="rm-refresh">刷新</button>
        <div class="rm-views"></div><div class="rm-branches"></div>
        <p>各轮按快照时间分别记录分支、提交和 CI。横线表示暂无记录。合并后仍需专项验收。CP2 审核模块 PR，CP2 自己的改动交总部或仓库所有者审核。</p>
      </div>
</div>`;
    const panel=host.querySelector('.rm-git');
    const box=panel.querySelector('.rm-branches'), note=panel.querySelector('small');
    const tabs=panel.querySelector('.rm-views:not(.rm-round)'), refresh=panel.querySelector('.rm-refresh');
    const batches={'2':p.round2,'3':p.round3};
    let snapshot, view='全部', round='3';
    const rounds=panel.querySelector('.rm-round');
    const labels={WAITING:'待首轮合入',RESERVED:'待首次提交', MISSING:'未找到分支', PUSHED:'有提交', OPEN:'待评审', DRAFT:'草稿', MERGED:'已合并', CLOSED:'已关闭'};
    const checks={CANCELLED:'有检查取消', ERROR:'错误', FAILURE:'失败', SUCCESS:'通过', EXPECTED:'待运行', PENDING:'运行或排队'};
    const renderGit=()=>{
      if(round==='1'&&!snapshot){
        box.replaceChildren();tabs.replaceChildren();note.textContent='正在读取首轮快照…';return;
      }
      const current=batches[round];
      const label={'1':'首轮与集成','2':'第二轮','3':'第三轮'}[round];
      note.textContent=label+'快照 '+date((current||snapshot).at)+'　·　按发布进度更新';
      const rows=current
        ?tasks.filter(t=>current.modules[t.id]).map(t=>{const m=current.modules[t.id];return {...m,id:t.id,title:m.task+' · '+m.name,number:m.pr};})
        :[{id:'cp2',title:'仓库规范与集成'},...tasks.filter(t=>p.issues[t.id])].map(t=>({...t,...snapshot.rows[t.id]}));
      const groups={'全部':()=>true,'待评审':r=>r.state==='OPEN','草稿':r=>r.state==='DRAFT','检查异常':r=>['ERROR','FAILURE','CANCELLED'].includes(r.ci),'已合并':r=>r.state==='MERGED','待首次提交':r=>['RESERVED','PUSHED','MISSING'].includes(r.state),...(round==='2'?{'待首轮合入':r=>r.state==='WAITING'}:{})};
      tabs.innerHTML=Object.keys(groups).map(k=>'<button type="button" aria-pressed="'+(view===k)+'" data-view="'+k+'">'+k+' '+rows.filter(groups[k]).length+'</button>').join('');
      const repo='https://github.com/asimfish/ominilab/';
      const link=(href,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+repo+href+'">'+esc(label)+'</a>';
      box.innerHTML=rows.filter(groups[view]).map(r=>{
        const path=r.branch.split('/').map(encodeURIComponent).join('/');
        const ref=r.state==='MERGED'||r.state==='RESERVED'||!r.head?esc(r.branch):link('tree/'+path,r.branch);
        const code=r.head&&r.state!=='RESERVED'?link(current&&r.number?'pull/'+r.number+'/commits':'commit/'+r.head,r.head.slice(0,8)):'—';
        return '<div><b>'+esc(r.id.toUpperCase()+' · '+r.title)+(r.issue?'　'+issueLink(r.issue,'工单'):'')+'</b><code>'+ref+'</code><span>'+code+'</span><span>'+(r.number?link('pull/'+r.number,'#'+r.number)+' ':'')+labels[r.state]+'</span><span class="ci-'+(r.ci||'none')+'">CI '+(checks[r.ci]||'—')+'</span></div>';
      }).join('')||'<p>此筛选下没有记录。</p>';
    };
    tabs.onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;renderGit();}};
    rounds.onclick=e=>{
      if(!e.target.dataset.round)return;
      round=e.target.dataset.round; view='全部';
      rounds.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn===e.target)));
      renderGit();update();
    };
    async function update(){
      if(!panel.isConnected||refresh.disabled)return;
      const target=round;
      refresh.disabled=true;
      try{
        const path=target==='1'?'data/platform-github.json':'data/platform-roadmap.json';
        const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)});
        if(!res.ok)throw Error();
        const next=await res.json();
        if(target==='1'){
          if(!snapshot||next.at>snapshot.at)snapshot=next;
        }else{
          const previous=batches[target], fresh=next['round'+target];
          const ids=Object.keys(previous.modules);
          if(ids.length!==Object.keys(fresh.modules).length||!ids.every(id=>{
            const a=previous.modules[id], b=fresh.modules[id];
            return b?.branch===a.branch&&b.issue===a.issue&&b.task===a.task;
          }))throw Error();
          if(fresh.at>previous.at)batches[target]=fresh;
        }
        if(target===round)renderGit();
      }catch{
        const kept=target==='1'?snapshot:batches[target];
        if(target===round)note.textContent='刷新失败　'+(kept?'保留快照 '+date(kept.at):'请稍后重试');
      }finally{
        refresh.disabled=false;
        if(target!==round)update();
      }
    }
    renderGit();
    refresh.onclick=update;
    update();
    const timer=setInterval(()=>{
      if(!panel.isConnected)clearInterval(timer);
      else if(!document.hidden)update();
    },60000);
    let filter='全部';
    const select=host.querySelector('select'),list=host.querySelector('.rm-list');
    function render(){
      const items=tasks.filter(t=>(filter==='全部'||filter===t.status)&&(!select.value||Number(select.value)===t.phase));
      list.innerHTML=p.groups.map((g,i)=>{
        const rows=items.filter(t=>t.group===i);
        if(!rows.length)return '';
        return '<h4>'+esc(g)+'</h4>'+rows.map(t=>`<details class="rm-task" data-task="${t.id}">
          <summary><span class="rm-id">${t.id}</span><b>${esc(t.title)}</b><span class="rm-tag rm-s${states.indexOf(t.status)}">${esc(t.status)}</span><span class="rm-action">${esc(t.status==='受阻'?t.block:t.next)}</span></summary>
          <div class="rm-body"><small>OmniLab-${t.id} · ${esc(t.owner)} · ${[third[t.id]&&issueLink(third[t.id].issue,'第三轮'),second[t.id]&&issueLink(second[t.id].issue,'第二轮'),p.issues[t.id]&&issueLink(p.issues[t.id],'首轮')].filter(Boolean).join(' · ')}　 /　P${t.phase} ${esc(p.phases[t.phase])}　 /　${date(t.time)}</small>
          <dl>${row('本轮任务',currentTask(t.id).task+' · '+currentTask(t.id).name)+row('方案',t.method)+row('当前结果',t.result)+row('待解决',t.block)+row('下一步',t.next)+row('验收',t.gate)+row('依据',t.source+' · '+t.proof)}</dl>
          ${t.history.length>1?'<ol>'+t.history.slice(1).map(history).join('')+'</ol>':''}</div></details>`).join('');
      }).join('')||'<p role="status">当前筛选条件下没有专项。</p>';
    }
    host.querySelectorAll('[data-filter]').forEach(btn=>btn.onclick=()=>{
      filter=btn.dataset.filter;
      host.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el===btn)));
      render();
    });
    const nav=host.querySelector('.rm-nav');
    function showPage(key){
      nav.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.rmPage===key)));
      host.querySelectorAll('[data-panel]').forEach(el=>el.hidden=el.dataset.panel!==key);
    }
    nav.onclick=e=>{if(e.target.dataset.rmPage) showPage(e.target.dataset.rmPage);};
    const blocked=host.querySelector('.rm-blocked');
    if(blocked)blocked.onclick=()=>{
      select.value='';
      host.querySelector('[data-filter="受阻"]').click();
      showPage('1');
      list.querySelectorAll('details').forEach(el=>el.open=true);
      nav.querySelector('[data-rm-page="1"]').focus({preventScroll:true});
      nav.scrollIntoView({block:'start'});
    };
    host.querySelectorAll('[data-module]').forEach(btn=>btn.onclick=()=>{
      select.value='';
      host.querySelector('[data-filter="全部"]').click();
      showPage('1');
      const item=list.querySelector('[data-task="'+btn.dataset.module+'"]');
      item.open=true;
      item.querySelector('summary').focus({preventScroll:true});
      item.scrollIntoView({block:'start'});
    });
    select.onchange=render;
    render();
  }catch(e){ if(host.isConnected)retry(); }
};
