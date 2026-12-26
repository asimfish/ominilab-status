(async function () {
  'use strict';
  const root = document.querySelector('#evidence');
  const esc = window.OL.esc;
  window.OL.initTheme(document.querySelector('#themeBtn'));
  const params = new URL(location.href).searchParams;
  const view = ['run','collect','eval','tasks'].includes(params.get('view')) ? params.get('view') : 'run';
  document.querySelector('nav a[href="?view=' + view + '"]').setAttribute('aria-current', 'page');
  const names = {A1u:'开盖', A3:'放到工作台', A4:'定量倾倒'};
  const outcomes = {admitted:'质检入库', failed:'评测失败', prefix:'前置中止', pass:'通过', fail:'失败', missing:'缺证据'};
  const link = (text, fields) => '<a href="?' + esc(new URLSearchParams(fields).toString()) + '">' + esc(text) + '</a>';
  const p = text => '<p>' + esc(text) + '</p>';
  const details = (title, body) => '<details><summary>' + esc(title) + '</summary>' + body + '</details>';
  const tick = span => span ? span.map(esc).join('–') : '未执行';
  function table(titles, rows) {
    return '<div class="scroll"><table><thead><tr>' + titles.map(t => '<th scope="col">'+esc(t)+'</th>').join('') + '</tr></thead><tbody>' + rows.map(row => '<tr>'+row.map(cell => '<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function select(label, name, options, value) {
    return '<label>'+esc(label)+'<select name="'+esc(name)+'">'+options.map(([id,text]) => '<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
  }
  const roles={embodied:'机械臂',mobile:'移动底盘',instrument:'仪器接口',compute:'计算',unresolved:'执行者待核实'};
  function mixingDuration(measurement, hz) {
    if(!measurement?.flow_windows?.length||!(hz>0)) return null;
    const seconds=measurement.flow_ticks/hz;
    const segments=measurement.flow_windows.length;
    return {seconds,segments,passed:segments===1&&seconds>=2&&seconds<=3};
  }
  function nativeStage(row,section) {
    const op=row.tasklib;
    const args=op?.parameters;
    if(!args) return null;
    if(row.skill==='move_to'&&op.domain==='D1'&&op.operation==='NAVIGATE_TO') {
      const moves={
        S0:[8,'W_PREP',null,'从后段起点前往备液台'],
        S4:[9,'W_PREP','beaker_B','将空 B 杯运回备液台'],
        S5:[10,'W_IA_N',null,'回到搅拌器观察 A 杯']
      };
      const move=moves[row.id];
      if(move&&args.station===move[1]&&args.holding===move[2]&&(row.id!=='S0'||section==='ian'))
        return {...row,sop:move[0],label:move[3],type:'navigate',execution:'mobile'};
    }
    if(row.id==='A.i.obs'&&row.skill==='check_state'&&op.domain==='D6'&&op.operation==='OBSERVE_STATE'&&
       args.object==='beaker_A'&&args.colour==='clear')
      return {...row,sop:4,label:'记录加碘后 A 杯的模拟颜色',type:'D6.OBSERVE_STATE',execution:'compute'};
    return null;
  }
  function protocolRows(reference,run) {
    const baseline=new Map(reference.rows.map(r=>[r.id,r]));
    const result=[];
    for(const row of run.rows) {
      const known=baseline.get(row.id);
      if(known&&known.skill===row.skill) {
        const type=known.type||((row.tasklib?.operation==='OBSERVE_STATE')?'D6.OBSERVE_STATE':null);
        result.push({...known,type});
        baseline.delete(row.id);
      } else {
        const added=nativeStage(row,run.section);
        if(added) result.push(added);
      }
    }
    return result.concat(Array.from(baseline.values()));
  }
  function stageCoverage(stage,protocol,run) {
    const known=protocol.filter(row=>row.sop===stage.id);
    const observed=run.rows.filter(row=>row.ticks&&known.some(src=>src.id===row.id&&src.skill===row.skill));
    const fail=observed.find(row=>row.f4==='fail');
    const mix=stage.id===9?observed.find(row=>row.id==='A7.3')?.pour_diagnostic:null;
    const mixing=mixingDuration(mix,run.physics_hz);
    const observer=observed.find(row=>row.id==='A8.1');
    const iodine=observed.find(row=>row.id==='A.i.2');
    const clear=observed.find(row=>row.id==='A.i.obs')?.checks.find(c=>c.kind==='color_is'&&c.want==='clear');
    let status='部分执行或证据待核查';
    if(fail) status='失败于 '+fail.id;
    else if(mixing&&!mixing.passed) status='混合出流时长判据失败';
    else if(mix?.flow_ticks>0&&(!Number.isInteger(mix.timer_start_tick)||mix.timer_start_tick!==mix.flow_windows?.[0]?.[0])) status='缺首个出流 tick 同步起表记录';
    else if(iodine?.pour_diagnostic?.flow_ticks>0&&(!clear?.ok||!Number.isFinite(clear.hold_s)||clear.hold_s<2)) status='缺加碘后 2 秒无色观测';
    else if(observer&&(!Number.isFinite(observer.clock_reading_s)||!(observer.observed_hold_ticks>=2*run.physics_hz))) status='缺变蓝计时或 2 秒保持记录';
    else if(!observed.length) status='未见对应执行记录';
    else if(observed.length===known.length&&observed.every(row=>row.f4==='pass')) status='对应执行行全部通过';
    return {status,count:observed.length+' / '+known.length};
  }
  function scienceView(d, run, sopId, atom) {
    const reference=d.runs.find(r=>r.id===d.parent);
    const protocol=protocolRows(reference,run);
    const byId=new Map(run.rows.map(r=>[r.id,r]));
    const stageLink=s=>link(s.title,{view:'tasks',run:run.id,sop:s.id});
    const atomLink=type=>link(type,{view:'tasks',run:run.id,atom:type});
    const stages=d.science.stages;
    const live=r=>{const row=byId.get(r.id);return row&&row.skill===r.skill&&row.ticks?row:null;};
    if(!sopId&&!atom) {
      const index=table(['科学子任务','输入','完成产物','本次记录','匹配行 / 参考行'],stages.map(stage=>{
        const coverage=stageCoverage(stage,protocol,run);
        return [stageLink(stage),esc(stage.input),esc(stage.output),esc(coverage.status),esc(coverage.count)];
      }));
      return details('查看 11 个科学子任务与原子操作',index);
    }
    const stage=stages.find(s=>s.id===Number(sopId));
    const rows=protocol.filter(r=>(!sopId||r.sop===stage?.id)&&(!atom||r.type===atom));
    const target=stage ? '<h2>'+esc(stage.title)+'</h2>'+p('输入 · '+stage.input)+p('目标产物 · '+stage.output)+p('验收依据 · '+stage.criterion)+p('需核查 · '+stage.review) :
      '<h2>'+esc(atom||'科学子任务')+'</h2>'+p('使用这个原子操作的科学子任务和位置，按归档步骤表顺序排列。');
    const steps=table(['科学任务','原子操作 / 执行者','本次运行与证据'],rows.map(r=>{
      const observed=live(r);
      const label=r.type?atomLink(r.type):esc('类别待核实');
      return [stageLink(stages.find(s=>s.id===r.sop)),esc(r.label||r.skill)+'<br>'+label+'<br>'+esc(roles[r.execution]||'执行者待核实')+' · '+esc(r.skill),
              observed?link(r.id,{view:'run',run:run.id,row:r.id})+' · '+esc(outcomes[observed.f4]||observed.f4)+' · '+tick(observed.ticks):
              esc(r.id)+' · 缺本次匹配记录'];
    }));
    const transfers=rows.map(live).filter(r=>r?.pour_diagnostic);
    let measurements=stage?transfers.map(row=>{
      const measurement=row.pour_diagnostic;
      let out=p('本次转移 '+row.id+' · '+(measurement.dose?measurement.dose.poured+' mL':measurement.flow_ticks===0?'0 个出流 tick':'无剂量读回'));
      if(Number.isFinite(measurement.dst_ml)) out+=p('转移后接收杯账本 '+Number(measurement.dst_ml.toFixed(3))+' mL。');
      const mixing=stage.id===9?mixingDuration(measurement,run.physics_hz):null;
      if(mixing) out+=p('一次连续出流 2–3 秒判据'+(mixing.passed?'通过':'失败')+'。实测 '+mixing.segments+' 段，共 '+Number(mixing.seconds.toFixed(3))+' 秒。');
      if(stage.id===9&&Number.isInteger(measurement.timer_start_tick)&&measurement.flow_windows?.length) {
        out+=p('计时启动 tick '+measurement.timer_start_tick+'，首个出流 tick '+measurement.flow_windows[0][0]+'。');
      }
      return out;
    }).join(''):'';
    if(stage) {
      const coverage=stageCoverage(stage,protocol,run);
      if(coverage.status.startsWith('缺')) measurements+=p(coverage.status+'。');
      for(const row of rows.map(live).filter(Boolean)) {
        const clear=row.id==='A.i.obs'&&row.checks.find(c=>c.kind==='color_is'&&c.want==='clear');
        if(clear&&Number.isFinite(clear.hold_s)) measurements+=p('A.i.obs · 模拟状态记录无色 '+clear.hold_s+' 秒，碘液累计入账 '+clear.lugol_credited_ml+' mL。');
        if(row.instrument) {
          const state=row.instrument.after;
          const values=[];
          if(Number.isFinite(state.rpm)) values.push(state.rpm+' rpm');
          if(typeof state.stirring==='boolean') values.push(state.stirring?'已启动':'已停止');
          if(values.length) measurements+=p(row.id+' · 搅拌器读回 '+values.join('，')+'。');
        }
        if(Number.isFinite(row.clock_reading_s)) {
          measurements+=p(row.id+' · 本次计时器读数 '+row.clock_reading_s+' 秒。');
          const color=row.checks.find(c=>c.kind==='color_is'&&c.want==='blue');
          if(Number.isFinite(color?.seen_at_s)) measurements+=p('仿真首次观测到蓝色时刻 '+Number(color.seen_at_s.toFixed(3))+' 秒。');
          if(Number.isInteger(row.observed_hold_ticks)&&run.physics_hz>0) measurements+=p('连续确认蓝色状态 '+(row.observed_hold_ticks/run.physics_hz)+' 秒。');
        }
      }
    }
    return target+'<form>'+select('运行','run',d.runs.map(r=>[r.id,r.id]),run.id)+'</form>'+(run.caption?p(run.caption):'')+measurements+
      p('先列本次运行的动作，再列尚缺记录的参考动作。新增工位移动和褪色观察按本次任务库参数归类。')+steps+
      '<p>'+link('返回子任务评测',{view:'tasks',run:run.id})+'</p>';
  }
  function pourDetails(row,runId) {
    const info=row.pour_diagnostic;
    if(!info) return '';
    let body=p('本步经过 '+info.elapsed_ticks+' 个物理 tick，记录到 '+(info.flow_ticks??'未知')+' 个出流 tick、'+(info.miss_ticks??'未知')+' 个错流 tick。');
    if(info.dose) body+=p('实际转移 '+info.dose.poured+' '+info.dose.unit+'，目标 '+info.dose.target+' '+info.dose.unit+'。');
    if(info.flow_windows?.length) body+=p('有出流的物理 tick 区间 '+info.flow_windows.map(tick).join('、')+'。');
    if(info.no_chain) body+=p('此次尝试的所有倾倒路径均未通过规划。');
    if(info.skill_result) body+=p('底层技能回执 '+info.skill_result.code);
    const prior=info.previous_grip;
    if(prior) body+='<p>'+link('查看上一步 '+prior.row,{view:'run',run:runId,row:prior.row})+
      ' 的物理接触记录。两指最小力 '+prior.force_min_N.map(v=>esc(v.toFixed(2))).join(' / ')+' N，采样窗口 '+tick(prior.ticks)+'。</p>';
    return details('倾倒执行与接触记录',body);
  }
  function selected(d) {
    const fallback=d.runs[0];
    return d.runs.find(r=>r.id===params.get('run'))||fallback;
  }
  function dataset(d,run) {
    if(run.id===d.parent) return {episodes:d.episodes,batch:d.batch,camera:d.camera};
    return run.collection;
  }
  function visualReview(run) {
    const doc=run.camera_grip;
    if(!doc) return '';
    const rows=Object.entries(doc.cups).map(([cup,pair])=>[esc(cup),esc(pair.original.source_tick),
      esc(pair.original.close_peak_mm.toFixed(2)),esc(pair.sidewall.close_peak_mm.toFixed(2)),
      esc(pair.original.lift_mm.toFixed(2)+' / '+pair.sidewall.lift_mm.toFixed(2))]);
    return details('头部、腕部与抓杯对照',
      p('Isaac 4.5 配对复验从 FC35 同一合指前姿态启动，记录 144 个合指及保持 tick，随后抬升 30 mm。')+
      table(['杯','初始 tick','原合指最大位移 mm','对心后最大位移 mm','实测抬升 mm（原 / 对心后）'],rows));
  }
  function runPage(d) {
    const run = selected(d);
    const collection=dataset(d,run);
    const baseline = run.id === d.parent;
    const heading = view === 'eval' ? '整链评测' : '执行记录';
    const fullCabinet=d.runs.find(r=>r.native_capture&&r.section==='cab_chain'&&r.status==='COMPLETE'&&r.headline.chain_completed_no_intervention);
    const completeLink=fullCabinet&&fullCabinet.id!==run.id?'<p>'+link('查看从药柜到停机的完整脚本运行',{view,run:fullCabinet.id})+'</p>':'';
    const box = '<form>'+select('运行','run',d.runs.map(r=>[r.id,r.id]),run.id)+'</form>'+(run.caption?p(run.caption):'')+completeLink;
    const h = run.headline;
    const missing = run.preflight.refused;
    const failed = run.rows.find(r => r.f4 === 'fail');
    const controllers=[...new Set(run.rows.filter(r=>r.ticks).map(r=>r.controller))].filter(Boolean);
    const summary = p('归档步骤表 '+h.steps_planned+' 行，日志执行 '+h.steps_ran+' 行。F4 机器人行首试通过 '+h.robot_passed_first_attempt+'/'+h.robot_steps+'。') +
      (controllers.length?p('已执行行的控制器 · '+controllers.map(c=>c==='scripted'?'脚本控制器':c).join('、')):'')+
      (run.section==='ian'?p('本次仅执行从搅拌工位开始的后段，结束状态 '+run.status+'。'):
       run.status.startsWith('STOPPED_AT ')?p('本次整链提前中止。首试通过数只覆盖已尝试的动作，后续化学步骤见 11 步科学流程。'):'')+
      (run.native_receipt?p('独立复验 · '+run.native_receipt.kit+' · '+run.native_receipt.started+' 至 '+run.native_receipt.ended):'')+
      p(baseline ? 'FC35 为脚本示教。V1.2 综合验收未通过。' : '原生运行状态 '+run.status+'。步骤表随执行写出，提前失败时只覆盖已到达的部分。') +
      (failed ? p('首个失败步骤 '+failed.id+' · '+failed.code) : '') +
      (missing.length ? p('对归档步骤表重跑静态预检，仪器绑定待补的行有 '+missing.map(x=>x.id).join('、')+'。') : p('归档步骤表通过 F4 执行类别静态预检。'));
    const rowFilter=params.get('row');
    const rows=run.rows.filter(r=>!rowFilter||r.id===rowFilter);
    const reference=d.runs.find(r=>r.id===d.parent);
    const protocol=protocolRows(reference,run);
    const records=table(['步骤','操作 / 工位','仿真 tick','F4 结果与原始判据'],rows.map(r=>{
      const refs=collection?collection.episodes.filter(ep=>ep.source_rows.includes(r.id)):[];
      const metrics=r.checks.map(c=>'<li><b>'+esc(c.kind)+'</b> · '+esc(c.ok===true?'通过':c.ok===false?'失败':'未判定')+'<br><code>'+esc(JSON.stringify(c))+'</code></li>').join('');
      const evidence=details((outcomes[r.f4]||r.f4)+' · '+r.code, (r.reasons.length?p(r.reasons.join(' / ')):'')+'<ul>'+metrics+'</ul>');
      const operation=r.tasklib?details('任务库执行参数',p(r.tasklib.domain+' · '+r.tasklib.operation)+
        table(['参数','执行值'],Object.entries(r.tasklib.parameters||{}).map(([key,value])=>[esc(key),esc(typeof value==='string'?value:JSON.stringify(value))]))):'';
      const ref=protocol.find(src=>src.id===r.id&&src.skill===r.skill);
      const taxonomy=ref?'<br>'+link('科学任务 '+ref.sop,{view:'tasks',run:run.id,sop:ref.sop})+(ref.type?' · '+link('原子操作',{view:'tasks',run:run.id,atom:ref.type}):''):'';
      const motion=r.held_motion;
      const drift=r.grip?p(r.grip.object+' 在手部坐标中的位移 '+r.grip.drift_mm+' mm，持稳采样占比 '+Number((r.grip.held_frac*100).toFixed(1))+'%。物理接触窗口 '+tick(r.grip.ticks)+'。'):'';
      const vibration=motion?p(motion.arm+' 手中 '+motion.object+'，双指接触窗口 '+tick(motion.ticks)+'，比较 '+motion.pairs+' 对相邻物理 tick。手系最大单步位移 '+motion.max_step_mm.toFixed(3)+' mm，最大单步转角 '+motion.max_step_deg.toFixed(3)+'°。两项限值为 0.5 mm 和 0.5°，结果'+(motion.pass_adjacent?'通过':'超限')+'。'):'';
      const grip=drift||vibration?details('持物稳定性',drift+vibration):'';
      const motionEnd=run.native_capture?.arrival_translation?.[r.id];
      const arrival=motionEnd?details('到站末半秒底盘平移',p('水平位置差分 · tick '+motionEnd.first_tick+'–'+motionEnd.last_tick+' · 最大 '+motionEnd.max_mm_s.toFixed(3)+' mm/s。'+motionEnd.pairs+' 对相邻 tick 中，'+motionEnd.at_or_above_1+' 对达到或超过 1 mm/s。')):'';
      return [esc(r.id)+taxonomy,esc(r.label||ref?.label||r.skill)+'<br><span class="meta">'+esc([r.station,r.domain,r.type].filter(Boolean).join(' · '))+'</span>',tick(r.ticks), evidence + operation + pourDetails(r,run.id) + grip + arrival + (run.native_capture?link('原生采集窗口',{view:'collect',row:r.id,run:run.id}):'') + (refs.length?link('对应 '+refs.length+' 个采集回合',{view:'collect',row:r.id,run:run.id}):'')];
    }));
    const figure=baseline ? '<p><a href="assets/vanguard/iodine_clock/grip_review/sop.txt">11 步科学验收与缺项</a></p>' : '';
    const milestones=d.science.stages.map(stage=>{
      const coverage=stageCoverage(stage,protocol,run);
      return [esc(stage.id),link(stage.title,{view:'tasks',run:run.id,sop:stage.id}),esc(coverage.status),esc(coverage.count)];
    });
    const sop = view==='eval' ? details('11 步科学流程覆盖',p('按 FC35 参考动作和本次新增动作核对。覆盖数量用于定位证据，科学验收还需核对观测和每步判据。')+table(['阶段','科学步骤','本次记录','匹配行 / 参考行'],milestones)):'';
    const videos=[
      [run.clip,'nativeClip',({'A7.3':'B 杯倒入 A 杯','A.i.2':'碘液入 A 杯','A.w.2':'水入 A 杯'})[run.clip?.step]+' · 原速四机位片段'],
      [run.grip_clip,'gripClip','工作台抓取水瓶 · 原速四机位片段'],
      [run.observation_clip,'observationClip','观察 A 杯变蓝 · 原速四机位片段']
    ];
    const clip=videos.filter(([video])=>video&&(!rowFilter||rowFilter===video.step)).map(([video,id,title])=>
      '<h3>'+esc(title)+'</h3><video class="evidence-media" id="'+id+'" preload="metadata" controls playsinline src="assets/vanguard/iodine_clock/'+esc(video.file)+'"></video>'+
      p(run.id+' · '+video.step+' · tick '+tick([video.first_tick,video.last_tick])+' · '+video.fps+' fps')+
      (video.camera_revision==='centered-head-operation-v2'?p('右上是固定在两臂中间的头部镜头，右下是从工位斜侧拍摄的操作近景。'):'')+
      (video.wrist_framing?p('腕部取景 · 两个指尖和目标点的投影距画边至少 10%。全片 '+video.wrist_framing.passed+'/'+video.frames+' 帧，夹持接触时段 '+video.wrist_framing.hold_passed+'/'+video.wrist_framing.hold_frames+' 帧。'):'')).join('');
    return '<h2>'+heading+'</h2>'+box+summary+clip+figure+sop+(rowFilter?'':visualReview(run))+details('来源与评测器指纹',p('F4 SHA-256 '+run.tool)+p('运行日志 SHA-256 '+run.sha['RUN_LOG.jsonl']))+
      (rowFilter?'<p>'+link('查看这次运行的所有步骤',{view,run:run.id})+'</p>':'')+records;
  }
  function nativeCapture(run,rowFilter) {
    const capture=run.native_capture;
    if(!capture||!/^[a-f0-9]{64}$/.test(capture.sha256)) return '';
    const rows=run.rows.filter(r=>(!rowFilter||r.id===rowFilter)&&capture.windows[r.id]);
    return '<h3>原生执行采集</h3>'+p(run.id+' 原始记录包含 '+capture.counts.state+' 个状态采样、'+capture.counts.links+' 个连杆采样和 '+capture.counts.contacts+' 个接触力采样。')+
      p('表中计数从步骤起点之后算到终点。同一交界采样只归入前一步。')+
      table(['步骤','仿真 tick','状态','连杆','接触力'],rows.map(r=>{const n=capture.windows[r.id];return [
        link(r.id,{view:'run',run:run.id,row:r.id}),tick(r.ticks),esc(n.state),esc(n.links),esc(n.contacts)];}));
  }
  function batchPage(d) {
    const selectedRun=selected(d);
    const collection=dataset(d,selectedRun);
    const isBaseline=selectedRun.id===d.parent;
    if(view==='tasks'&&(params.has('sop')||params.has('atom'))) return scienceView(d,selectedRun,params.get('sop'),params.get('atom'));
    const task=params.get('task')||'', outcome=params.get('outcome')||'', row=params.get('row')||'', tag=params.get('tag')||'';
    const headline=view==='tasks'?'子任务评测':'采集记录';
    const runSelect=select('来源运行','run',d.runs.map(r=>[r.id,r.id]),selectedRun.id)+(selectedRun.caption?p(selectedRun.caption):'');
    const capture=view==='collect'?nativeCapture(selectedRun,row):'';
    if(!collection) return '<h2>'+headline+'</h2><form>'+runSelect+'</form>'+
      capture+p(selectedRun.id+' 尚无已登记的示教采集批次。')+'<p>'+link('查看本次执行证据',{view:'run',run:selectedRun.id})+'</p>'+
      (view==='tasks'?scienceView(d,selectedRun,null,null):'');
    const taskOptions=[...new Set(collection.episodes.map(e=>e.task))].sort().map(t=>[t,names[t]||t]);
    const rows=collection.episodes.filter(e=>(!task||e.task===task)&&(!outcome||e.outcome===outcome)&&(!row||e.source_rows.includes(row))&&(!tag||e.tag===tag));
    const n=status=>rows.filter(e=>e.outcome===status).length;
    const form='<form>'+runSelect+select('子任务','task',[['','全部'],...taskOptions],task)+select('回合结果','outcome',[['','全部'],...['admitted','failed','prefix'].map(k=>[k,outcomes[k]])],outcome)+'</form>';
    const description=p('采集批次 '+collection.batch+' 的来源运行是 '+selectedRun.id+(collection.camera?'，相机 '+collection.camera:'')+'。每个回合保留独立的种子和时间步。');
    const counts=p('当前选择 '+rows.length+' 个回合，实际进入 '+(rows.length-n('prefix'))+' 个，质检入库 '+n('admitted')+' 个，评测失败 '+n('failed')+' 个，前置中止 '+n('prefix')+' 个。');
    const records=table(['回合 / 种子','父运行步骤','执行窗口','结果与证据'],rows.map(e=>{
      const flags=e.executed ? e.executed.map(x=>p(x.id+' · '+x.code)) .join('') : p('中止于 '+e.stopped_at+' · '+e.reason);
      return [link(e.tag,{view,tag:e.tag,run:selectedRun.id})+'<br><span class="meta">'+esc(e.seed)+'</span>',e.source_rows.map(r=>link(r,{view:'run',run:selectedRun.id,row:r})).join(' · '),tick(e.ticks),
        details(outcomes[e.outcome],flags+(e.reasons||[]).map(p).join('')+(e.frames?p('导出 '+e.frames+' 帧 · '+(e.views.join(' / ')||'轨迹')):'')+p('原始日志 SHA-256 '+e.log_sha256)+(e.receipt_sha256?p('数据回执 SHA-256 '+e.receipt_sha256):''))];
    }));
    let hold='';
    if(isBaseline&&view==='tasks'&&(!task||task==='A1u')&&!tag&&!row&&!outcome){
      const trials=d.scripted_holdout;
      hold='<h3>开盖 · 脚本专家留出基线</h3>'+p(trials.length+' 个预登记种子，'+trials.filter(t=>t.completed&&t.f4_ok).length+' 个有通过证据。学习策略需单独评测。')+
        details('查看留出回合',table(['回合','种子','入口','F4'],trials.map(t=>[esc(t.run_tag),esc(t.seed),esc(t.entry),t.completed?(t.f4_ok?'通过':'失败'):'缺执行记录'])));
    }
    if(isBaseline&&view==='tasks'&&(!task||task==='A1u')&&!tag&&!row&&!outcome&&d.policy){
      const policy=d.policy;
      hold+='<h3>开盖 · 学习策略闭环评测</h3>'+p('相机 '+policy.camera+' · 流程验证。训练完成 '+policy.steps+' 步。锁定检查点需要 '+policy.plan_count+' 个训练种子中至少通过 '+policy.minimum+' 个。')+
        p('检查点 SHA-256 '+policy.checkpoint);
      const status={pass:'通过',fail:'失败',started:'已启动，缺评分回执',unstarted:'未启动'};
      for(const job of policy.jobs){
        if(job.state==='submitted'){
          hold+=p(job.id+' · 平台已受理，等候运行回执。')+details('查看提交记录',p('提交回执 SHA-256 '+job.receipt_sha256));
          continue;
        }
        const label={timeout:'进程超时',ended_without_gate:'作业结束，缺汇总',in_progress:'等待汇总',completed:'评测已汇总'}[job.state];
        hold+=p(job.id+' · '+label+' · 已启动 '+job.started+'/'+policy.plan_count+' 个种子，已出评分 '+job.committed+' 个。'+
          (job.state==='completed'?'通过 '+job.wins+' 个，锁点门槛'+(job.gate_pass?'通过。':'未通过。'):'本次尚无完整策略成功率。'))+
          details('查看策略评测种子',table(['回合','入口','对应采集回合','评测结果'],job.trials.map(t=>[esc(t.tag)+'<br>'+esc(t.seed),esc(t.entry),link(t.source,{view:'collect',tag:t.source,run:selectedRun.id}),esc(status[t.status])]))+
            (job.receipt_sha256?p('作业回执 SHA-256 '+job.receipt_sha256):''));
      }
    }
    return '<h2>'+headline+'</h2>'+description+form+capture+counts+((tag||row)?'<p>'+link('清除回合与步骤筛选',{view,run:selectedRun.id})+'</p>':'')+hold+((view==='tasks'&&!tag&&!row&&!outcome&&!task)?scienceView(d,selectedRun,null,null):'')+records;
  }
  try {
    const response=await fetch('assets/vanguard/iodine_clock/flow.json'+(window.OL_BUILD?'?v='+encodeURIComponent(window.OL_BUILD):''));
    if(!response.ok) throw new Error('HTTP '+response.status);
    const data=await response.json();
    for(const anchor of document.querySelectorAll('nav a')) {
      const target=new URL(anchor.href);
      target.searchParams.set('run',selected(data).id);
      anchor.href=target.search;
    }
    const run=selected(data);
    const engine=run.engine==='4.5'?'Isaac 4.5 对照':'Isaac 5.1 正式环境';
    const identification=p(run.id+' · '+engine+' · '+run.acceptance);
    const fingerprint=p('原始轨迹按需提供 · SHA-256 '+run.trace_sha256);
    root.innerHTML=identification+((view==='run'||view==='eval')?runPage(data):batchPage(data))+fingerprint;
    root.addEventListener('change', event=>{
      const input=event.target.closest('select'); if(!input) return;
      const url=new URL(location.href); url.searchParams.delete('row'); url.searchParams.delete('tag');
      if(input.value) url.searchParams.set(input.name,input.value); else url.searchParams.delete(input.name);
      location.assign(url);
    });
  } catch(error) {root.textContent='运行记录加载失败，请刷新重试。'+error.message;}
  root.setAttribute('aria-busy','false');
})();
