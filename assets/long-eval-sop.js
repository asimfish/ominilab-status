/* Protected SOP view. The ticket book and paired policy studies are separate populations. */
(() => {
'use strict';
const page = 'long-eval.html', base = '#portfolio/sop/evaluation/';
const plans = {FC35:['IOD',9],C69:['LIMN',11]};
const methods = ['dp','flow'], ops = ['subtask_collect','subtask_train','subtask_evaluate','whole_collect','whole_train','whole_evaluate'];
const move = {review:'复核试次',gap:'核对缺测',collect:'补采双视角',train:'复核训练',starts:'验证起点',evaluate:'继续评测',complete:'已结算'};
const graph = [[],[1],[2,4],[1],[3,4],[5],[6],[7],[8],[9]];
const esc = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n=>String(n).padStart(2,'0');
const fmt = n=>n.toLocaleString('zh-CN');
const sum = (r,k)=>r.reduce((n,v)=>n+v[k],0);
const nat = x=>Number.isSafeInteger(x)&&x>=0;
const valid = x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const current = ok=>ok?' aria-current="page"':'';
const insist = b=>{if(!b)throw Error('SOP_CHECK');};
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
const next = (r,u=r.supplement,z=Object.values(r.methods))=>r.done?'complete':z.some(v=>v.waiting)?'review':
 z.some(v=>v.missing)?'gap':u?.pending?'collect':u&&!u.verified?'train':['support','development'].includes(r.state)?'starts':'evaluate';
// Recompute integer-and-text ledgers before exposing a result or download.
async function checksum(ledger){
 const {proof,...body}=ledger;
 await compareDigest(body,proof);
}
async function compareDigest(body,proof){
 const ordered=(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v;
 const bytes=new TextEncoder().encode(JSON.stringify(body,ordered)+'\n');
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 insist(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===proof);
}
async function trialCheck(d){
 const a=d.sopTrials,ids=new Set();
 insist(a.schema==='ominilab.sop.trials/1'&&a.source===d.sop.proof&&valid(a.reader)&&a.proof===d.sources.sopTrials&&
    a.formal===0&&a.whole===0&&same(Object.keys(a.by).sort(),['C69','FC35']));
 for(const [k,b] of Object.entries(d.sop.plants)){
   const studies=a.by[k];let total=0;
   insist(Object.keys(studies).every(key=>b.tasks.some(t=>t.key===key)));
   for(const t of b.tasks){
     const v=studies[t.key];
     if(!v){insist(methods.every(m=>!t.methods[m].scored&&!t.methods[m].missing));continue;}
     insist(valid(v.report)&&valid(v.registration)&&v.registration===t.registration&&
        v.models.dp!==v.models.flow&&methods.every(m=>valid(v.models[m]))&&v.rows.length>0);
     const seeds=new Map();
     for(const r of v.rows){
       insist(nat(r.n)&&r.n>0&&r.n<=20&&methods.includes(r.method)&&valid(r.receipt)&&!ids.has(r.receipt)&&
        ['PASS','FAIL','NO_RESULT'].includes(r.state)&&valid(r.startId)&&
        (r.reason===null||typeof r.reason==='string'&&r.reason.length<=100)&&
        (r.state==='NO_RESULT'?r.decisions===null:nat(r.decisions)&&r.decisions>0)&&
        (!seeds.has(r.n)||seeds.get(r.n)===r.startId));
       seeds.set(r.n,r.startId);ids.add(r.receipt);total++;
     }
     insist(new Set(seeds.values()).size===seeds.size);
     for(const m of methods){
       const q=t.methods[m],rows=v.rows.filter(z=>z.method===m);
       insist(rows.every((z,i)=>z.n===i+1)&&rows.length===q.scored+q.missing&&
         rows.filter(z=>z.state==='PASS').length===q.wins&&rows.filter(z=>z.state==='NO_RESULT').length===q.missing);
     }
   }
   insist(total===b.measured+b.gaps);
 }
 insist(a.count===ids.size&&same(Object.keys(a.screening).sort(),['A3','A4']));
 for(const key of ['A3','A4']){
   const v=a.screening[key],p=key==='A3'?d.policies.preparation.place:d.policies.confirmation.by.A4;
   const s=p.rows.filter(z=>(z.method||'script')==='script'),closed=s.filter(z=>z.receipt);
   insist(v.proof===p.plan&&v.registered===p.total&&v.target===20&&v.started===s.length&&v.reviewed===closed.length&&
     v.passed===closed.filter(z=>z.state==='PASS').length&&v.missing===closed.filter(z=>z.state==='NO_RESULT').length&&
     v.eligible===closed.filter(z=>z.eligible===true).length);
 }
 const b=a.independent,h=a.by.FC35.A7;
 insist(b.total===20&&b.previousReplaced===0&&b.formal===0&&b.credit===0&&b.checks===5&&b.prior===h.registration&&
    valid(b.registered)&&b.registered!==b.prior&&methods.every(m=>b.weights[m]===h.models[m])&&
    h.rows.some(v=>v.receipt===b.trigger&&v.state==='NO_RESULT')&&b.rows.length<=b.total&&
    b.reviewed===b.rows.filter(z=>z.receipt).length&&b.passes===b.rows.filter(z=>z.state==='PASS').length&&
    b.missing===b.rows.filter(z=>z.state==='NO_RESULT').length&&new Set(b.rows.map(v=>v.start)).size===b.rows.length&&
    b.rows.every((v,i)=>v.n===i+1&&valid(v.start)&&Date.parse(v.utc)<=Date.parse(d.sop.at)&&
      (v.state===null?v.receipt===null&&v.attempts===null&&v.guard===null:
        valid(v.receipt)&&!ids.has(v.receipt)&&['PASS','FAIL','NO_RESULT'].includes(v.state)&&nat(v.attempts)&&
        v.attempts>0&&v.attempts<=8&&(v.guard===true||v.state==='NO_RESULT'))));
 const ledger=d.sopRetest;
 insist(ledger&&ledger.schema==='ominilab.sop.retest.scripts/1'&&ledger.proof===d.sources.sopRetest&&valid(ledger.reader)&&
   ledger.registration===b.registered&&ledger.source===b.proof&&ledger.plant==='FC35'&&ledger.task==='A7'&&
   ledger.stage===5&&ledger.method==='script'&&ledger.retained===10&&valid(ledger.earlier)&&
   ledger.policyTrials===0&&ledger.credit===0&&ledger.whole===0&&ledger.formal===0&&
   ledger.issued===ledger.events.length&&ledger.issued+ledger.retained===b.rows.length&&
   ledger.reviewed===ledger.events.filter(t=>t.review).length&&ledger.reviewed+ledger.retained===b.reviewed&&
   new Set(ledger.events.map(t=>t.intent)).size===ledger.issued&&
   ledger.events.every((t,i)=>{
      const v=b.rows[i+ledger.retained];
      const r=t.recovery;
      if(t.n===13){
        if(!r||[r.receipt,r.before,r.log].some(x=>!valid(x))||new Set([r.receipt,r.before,r.log]).size!==3||
           !Number.isSafeInteger(r.free)||r.minimum!==100*2**30||r.free<=r.minimum||r.credit!==0||r.starts!==0||
           !(Date.parse(t.sent)<=Date.parse(r.utc)&&Date.parse(r.utc)<=Date.parse(v.utc))||t.release!=='r40')return false;
      }else if(r!==undefined)return false;
      return v.n===t.n&&/^r[1-9][0-9]{0,4}$/.test(t.release)&&valid(t.work)&&valid(t.intent)&&
        Date.parse(t.sent)<=Date.parse(v.utc)&&v.start===t.start&&
        (v.receipt===null?t.review===null&&t.process===null:valid(t.review)&&valid(t.process));
   }));
 await compareDigest(b.rows.slice(0,ledger.retained).map(({n,start,receipt})=>({n,start,receipt})),ledger.earlier);
 await Promise.all([checksum(b),checksum(a),checksum(ledger)]);
}
const signalLabels={observation_rejected:'模型拒收观测',frame_timeout:'RTX 图像超时',watchdog:'启动重试已耗尽',
 camera_exit:'相机服务退出',physics_start:'物理场景初始化超时',guard_wait:'保护检查等待超时',
 startup_exhausted:'启动重试耗尽',startup_wait:'启动等待超时',channel_closed:'进程通信中断',incomplete:'输出不完整'};
const workLabels={calibrated:'已完成标定，待启动仿真',queued:'已发单，等待原生启动',native:'已启动，等待动作记录',prefix:'已记录仿真动作',device:'等待 GPU',decisions:'已记录模型决策',returned:'已返回，待复核',interrupted:'中断待核'};
// Hash the received bytes before parsing. Work orders use the host's numeric rate
// representation, including 0.0, and sort keys such as "10" before "5".
const heldBytes=new WeakMap();
async function contentId(s){
 const a=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('');
}
function exactJSON(x,native=false,field=''){
 if(native&&field==='rate'&&Number.isInteger(x))return x+'.0';
 if(x===null||typeof x!=='object')return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(v=>exactJSON(v,native)).join(',')+']';
 return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+exactJSON(x[k],native,k)).join(',')+'}';
}
function releaseRows(d,id){
 const p=d.sop.plants[id],r=d.sopRuns.fits[id];
 const active=p.tasks.filter(t=>!t.done).map(t=>t.key).sort();
 const entries=[
  {fit:r.fit,development:r.dev,pairs:r.pairs},
  {steps:r.steps,weights:r.models,trainingReceipt:r.receipt,developmentUsed:r.devUsed},
  {closed:p.closed,required:p.tasks.length,open:active,scored:p.measured,missing:p.gaps,waiting:p.pending,
   methods:Object.fromEntries(p.tasks.map(t=>[t.key,t.methods]))},
  {records:p.captures,ratesReady:p.ready,admitted:p.admitted},
  {mixed:p.mixed},{evaluated:p.evaluated}];
 return d.sop.phases.map((v,i)=>({...v,...entries[i]}));
}
async function reviewFile(raw,r,d,id,packet){
 const obj=packet(),s=d.sop.plants[id],v=r.live;
 const iso=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t)&&new Date(t).toISOString().replace('.000Z','Z')===t;
 insist(r.schema==='ominilab.sop.pipeline.review/1'&&r.plant===id&&r.release===v.release&&
   iso(r.at)&&r.at>=v.at&&Date.parse(r.at)<=Date.now()+300000&&r.source===obj.snapshot&&
   r.publishedAt===d.stamp.at&&r.snapshot===heldBytes.get(d)&&valid(r.snapshot)&&valid(r.program)&&
   r.dispatch===false&&r.formal===false&&r.starts===0&&r.whole===0&&r.credit===0&&
   r.official===obj.project.lane.lane&&r.upstream===d.sopCompletion.upstream.commit&&
   r.ready===s.ready&&r.trials===d.sopTrials.proof&&valid(r.proof));
 const names='at controls credit dispatch formal handoff live official open orders packet plant program proof publishedAt ready release schema separation snapshot source stages starts stopping trials upstream whole'.split(' ');
 insist(same(Object.keys(r).sort(),names)&&raw===exactJSON(r,true)+'\n');
 const {proof,...body}=r;
 insist(await contentId(exactJSON(body,true)+'\n')===proof&&
   await contentId(exactJSON(obj)+'\n')===r.packet);
 insist(r.program===d.sopCompletion.returnProgram);
 const orders=Object.fromEntries(await Promise.all(obj.orders.map(async t=>[t.stage,await contentId(exactJSON(t,true)+'\n')])));
 for(const [value,expected] of [[r.orders,orders],[r.open,s.outstanding],[r.stages,releaseRows(d,id)],
   [r.handoff,d.sopHandoff.plants[id]],...['controls','separation','stopping'].map(k=>[r[k],obj.execution[k]])]){
    insist(exactJSON(value)===exactJSON(expected));
 }
 return v;
}
function startupCheck(v,orders,base){
 const use=orders.filter(x=>x.plant==='C69'&&x.key!=='A0'&&x.start!==null);
 insist(v&&Array.isArray(v.rows)&&v.rows.length===use.length&&valid(v.reader)&&
   v.starts===0&&v.trials===0&&v.credit===0&&v.formal===0&&v.whole===0);
 const fields=(x,names)=>same(Object.keys(x).sort(),names.split(' ').sort());
 insist(fields(v,'at reader rows retries affected assigned trials starts credit formal whole '+(base?'source':'schema plant launcher worker assignment ledger proof')));
 const snap=new Map((base?.rows||[]).map(o=>[o.intent,o]));
 const seen=new Set();
 let retries=0,affected=0,assigned=0;
 for(let i=0;i<use.length;i++){
   const r=v.rows[i],x=use[i],h=snap.get(r.intent);
   insist(fields(r,'intent start key method n logs child')&&['intent','start','key','method','n'].every(k=>x[k]===r[k])&&
     valid(r.intent)&&valid(r.start)&&!seen.has(r.intent)&&methods.includes(r.method)&&
     Array.isArray(r.logs)&&r.logs.length<=7);
   seen.add(r.intent);
   const seq=r.n*2-(r.method==='dp'?1:0);
   const child=r.key==='A12_weigh_CA'?seq>=5:r.key==='A12_weigh_MnOAc'?seq>=4:false;
   insist(child?valid(r.child):r.child===null);
   if(h)insist(same({...r,logs:r.logs.slice(0,h.logs.length)},h));
   for(const f of r.logs)insist(fields(f,'bytes guardStack timeoutStack log')&&valid(f.log)&&nat(f.bytes)&&f.bytes>=1&&f.bytes<=524288&&
      typeof f.guardStack==='boolean'&&typeof f.timeoutStack==='boolean');
   if(child)assigned++;
   if(r.logs.length)affected++;
   retries+=r.logs.length;
 }
 insist(v.retries===retries&&v.affected===affected&&v.assigned===assigned);
}
async function readProgress(file,d,id,packet){
 insist(file&&file.size>0&&file.size<=524288);
 const raw=await file.text(),r=JSON.parse(raw);
 const review=r.schema==='ominilab.sop.pipeline.review/1';
 const v=review?await reviewFile(raw,r,d,id,packet):r;
 // Only compact CLI exports. Use the authenticated page to identify tasks.
 insist((review||JSON.stringify(v)+'\n'===raw)&&v.schema==='ominilab.sop.local/1'&&v.plant===id&&
   v.work===d.sop.proof&&v.activity===d.sopActivity.proof&&v.published===d.stamp.at&&
   /^r[1-9][0-9]{0,4}$/.test(v.release)&&valid(v.source)&&valid(v.reader)&&
   v.whole===0&&v.formal===0&&v.credit===0&&v.starts===0&&nat(v.updates));
 await checksum(v);
 const iso=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t)&&new Date(t).toISOString().replace('.000Z','Z')===t;
 insist(iso(v.at)&&iso(v.observed)&&v.at>=v.observed&&v.observed>=d.sopActivity.at&&
   Date.parse(v.at)<=Date.now()+300000&&Array.isArray(v.rows)&&Array.isArray(v.low));
 if(id==='FC35'){
   const meter=v.meter,s=d.sopControls.plants.FC35,seen=new Map(),ids=new Set();
   insist(meter.source===d.sopControls.proof&&meter.registration===s.registration&&
     iso(meter.at)&&meter.at>=v.published&&meter.at<=v.at&&meter.credit===0&&meter.formal===0&&meter.whole===0);
   for(const t of meter.rows){
     const step=['queued','started','returned','reviewed'].indexOf(t.state);
     insist(step>=0&&nat(t.n)&&t.n>0&&t.n<=72&&t.lane===1+(t.n-1)%3&&
       valid(t.intent)&&!ids.has(t.intent)&&!seen.has(t.n)&&iso(t.sent)&&s.registered<=t.sent&&t.sent<=meter.at&&
       (t.n<=3||seen.get(t.n-3)?.checked&&seen.get(t.n-3).checked<=t.sent));
     let last=t.sent;
     for(const [i,time]of [t.started,t.ended,t.checked].entries()){
       if(step>i){insist(iso(time)&&last<=time&&time<=meter.at);last=time;}
       else insist(time===null);
     }
     ids.add(t.intent);seen.set(t.n,t);
   }
   for(const t of s.rows){
     const other=seen.get(t.n);
     insist(other?.intent===t.intent&&other.sent===t.at&&(!t.started||t.started===other.started)&&
       (!t.finished||t.finished===other.ended)&&(!t.reviewed||t.reviewed===other.checked));
   }
 }else insist(v.meter===undefined);
 const cohort=d.sop.plants[id],keys=new Set(cohort.tasks.map(t=>t.key));
 const prev=new Map(d.sopActivity.rows.map(t=>[t.intent,t]));
 const seen=new Set(),traces=new Set();
 for(const row of v.rows){
   insist(keys.has(row.key)&&row.plant===id&&valid(row.intent)&&!seen.has(row.intent)&&
     Object.hasOwn(workLabels,row.signal)&&['script',...methods].includes(row.method)&&nat(row.n)&&row.n>=1&&row.n<=100&&
     typeof row.retake==='boolean'&&(!row.retake||(id==='FC35'&&row.key==='A7'&&row.method==='script'))&&
     (row.method!=='script'||id==='FC35')&&iso(row.sent)&&row.sent<=v.observed&&/^r[1-9][0-9]{0,4}$/.test(row.release));
   const key=[row.key,row.method,row.retake,row.n].join('/'),old=prev.get(row.intent);
   insist(!traces.has(key));traces.add(key);seen.add(row.intent);
   if(old)insist(['key','plant','method','n','retake','sent','release'].every(k=>row[k]===old[k])&&
      (!old.start||row.start===old.start));
   if(row.signal==='queued')insist(row.start===null&&row.trace===null);
   else if(row.signal!=='interrupted')insist(valid(row.start));
   if(row.started===null)insist(row.delay===null&&(!row.start||row.signal==='calibrated'));
   else insist(iso(row.started)&&nat(row.delay)&&row.started<=v.observed&&Date.parse(row.sent)+1000*row.delay===Date.parse(row.started));
   if(row.signal==='calibrated')insist(id==='C69'&&row.key==='A0'&&row.started===null);
   if(['device','prefix'].includes(row.signal))insist(id==='FC35'&&valid(row.trace));
   if(row.signal==='decisions')insist(methods.includes(row.method)&&valid(row.trace));
   if(row.signal==='decisions'&&id==='C69')insist(nat(row.lower)&&row.lower>0);
   else insist(row.lower===null);
 }
 if(id==='C69'){
   const prev=d.sopCompletion.collection.startup,meta=v.startup;
   insist(meta&&meta.reader===prev.reader&&meta.source===prev.proof&&iso(meta.at)&&meta.at>=prev.at&&meta.at<=v.at);
   startupCheck(meta,v.rows,prev);
 }else insist(v.startup===undefined);
 const arms=id==='C69'?d.sopLearning.tasks:{};
 insist(same(Object.keys(v.training).sort(),Object.keys(arms).sort()));
 for(const [k,t]of Object.entries(v.training)){
   const base=arms[k],s=t.steps;
   insist(t.release===base.release&&['verified','replaying','trained','training','loading','admitted','reviewing'].includes(t.phase)&&
     (!base.verified||base.verified===t.verified)&&(t.phase==='verified'?valid(t.verified):t.verified===null));
   for(const m of methods)insist(nat(s[m])&&s[m]%200===0&&s[m]<=8000&&s[m]>=(base.arms[m]?.step||0));
   insist((!s.flow||s.dp===8000)&&(!['verified','trained','replaying'].includes(t.phase)||s.flow===8000));
 }
 for(const x of v.low)insist(cohort.outstanding.includes(x.task)&&['dp','flow','script'].includes(x.method)&&
   nat(x.free)&&nat(x.minimum)&&x.minimum>0&&x.free<=x.minimum);
 return {value:v,review:review?r:null};
}
async function cabinetBatchCheck(d){
 const b=d.sopCabinetBatch,s=d.sop.plants.C69,raw=d.policies.preparation.cabinet.cameras,prog=raw.progress;
 const row=s.tasks.find(z=>z.key==='A0'),t=row.supplement,job=d.sopLearning.tasks.A0;
 insist(b&&b.schema==='ominilab.sop.cabinet.batch/1'&&valid(b.reader)&&valid(b.plan)&&
    b.sop===d.sop.proof&&b.study===d.sopLearning.proof&&b.progress===prog.proof&&t.proof===prog.proof&&
    b.proof===d.sources.sopCabinetBatch&&b.measured===0&&b.whole===0&&b.credit===0&&b.excludedEvaluation===20&&
    b.ready===Boolean(job?.paired)&&b.registration===row.registration&&b.proofs.length===12&&t.pending===0&&
    t.pairs===raw.total&&sum(b.proofs,'frames')===t.pairs&&sum(b.proofs.filter(x=>x.source==='prior'),'frames')===raw.earlier);
 await checksum(b);
 const all=[...b.proofs,...b.excluded],rc=b.recovery;
 insist(valid(b.evaluationOrder)&&b.excluded.length===13&&new Set(all.map(x=>x.acquisition)).size===25&&
   same(all.map(x=>x.seed).sort((u,v)=>u-v),Array.from({length:25},(_,i)=>10002+i))&&
   all.every(x=>x.role===(x.seed<=10006?'dev':'fit')));
 for(const x of b.excluded)insist(x.selected===0&&valid(x.acquisition)&&(
   x.reason==='speed'?x.native==='PASS'&&[10010,10011].includes(x.seed)&&valid(x.trace):
   x.trace===null&&(x.reason==='failed'&&x.native==='FAIL'||x.reason==='missing'&&x.native==='NO_RESULT')));
 insist(same(['failed','missing','speed'].map(k=>b.excluded.filter(x=>x.reason===k).length),[10,1,2]));
 insist(b.ready?rc.reason==='cpu.nodev'&&rc.source===b.admission&&rc.credit===0&&valid(rc.previous)&&valid(rc.resumed)&&
     rc.intent===job.receipts.review.intent&&rc.result===job.receipts.review.proof&&
     Date.parse(rc.at)>=Date.parse(job.receipts.review.issued)&&Date.parse(rc.at)<=Date.parse(job.receipts.review.returned):
     rc===null);
 for(const field of ['trace','seed','acquisition','camera','review','paired'])insist(new Set(b.proofs.map(x=>x[field])).size===12);
 for(const [i,x]of b.proofs.entries()){
   const c=prog.rows.find(z=>z.seed===x.seed);
   insist(nat(x.seed)&&x.position===i+1&&x.role===(i<t.fit?'fit':'dev')&&nat(x.frames)&&x.frames>8&&x.actions===x.frames-1&&
      [x.acquisition,x.camera,x.trace,x.review,x.paired].every(valid)&&
      (x.source==='prior'?!c:x.source==='extension'&&c.checked.ok&&c.checked.proof===x.review&&
        c.archived===c.goal&&c.goal===x.frames&&c.split===(x.role==='fit'?'training':'development')));
   insist(b.ready?valid(x.features)&&x.windows===x.frames-8&&x.used===(x.role==='fit'?x.windows:Math.ceil(x.windows/4)):
       x.features===null&&x.windows===null&&x.used===null);
 }
 for(const key of ['fit','dev']){
   const a=b.groups[key],r=b.proofs.filter(x=>x.role===key);
   insist(a.records===t[key]&&a.records===r.length&&a.pairs===sum(r,'frames')&&a.actions===sum(r,'actions')&&
     (b.ready?valid(b.admission)&&a.windows===sum(r,'windows')&&a.selected===sum(r,'used')&&
        a.selected===job.paired[key+'Windows']:b.admission===null&&a.windows===null&&a.selected===null));
 }
 if(b.registration!==null){
   const model=d.policies.specialists.groups.A0.fit;
   insist(b.ready&&valid(b.registration)&&job.phase==='verified'&&job.spec===model.spec&&model.registeredModels===b.registration&&
       methods.every(m=>model.models[m].weights===job.arms[m].weights&&job.arms[m].step===t.models[m]&&job.arms[m].step===8000)&&
       ['fit','dev'].every(k=>same(model[k],b.proofs.filter(z=>z.role===k).map(z=>z.seed)))&&
       model.trials.length===b.excludedEvaluation&&!b.proofs.some(z=>model.trials.includes(z.seed)));
 }
}
function visibleTasks(d,id){
 // A signed work order retains its original collection ledger. Apply a registration only after the model checks.
 const rows=d.sop.plants[id].tasks;
 if(id!=='C69'||!d.sopCabinetBatch.registration)return rows;
 return rows.map(t=>{
    if(t.key!=='A0')return t;
    const v={...t,supplement:{...t.supplement,verified:true}};
    return {...v,next:next(v)};
 });
}
async function activityCheck(d){
 const v=d.sopActivity,run=d.sopRuns;
 insist(v.schema==='ominilab.sop.activity/1'&&v.proof===d.sources.sopActivity&&valid(v.reader)&&valid(v.cut)&&
  v.starts===0&&v.assessed===0&&v.whole===0&&v.credit===0&&Date.parse(v.at)>=Date.parse(run.at)&&
  ['sopRuns','sopGrades','sopRecovery','sopRetest'].every(k=>v.links[k]===d[k].proof));
 await checksum(v);
 const settled=new Set(d.sopGrades.rows.map(e=>e.intent));
 d.sopRecovery.interrupted.filter(z=>z.proof).forEach(z=>settled.add(z.intent));
 const pending=new Map(run.events.filter(e=>!settled.has(e.intent)).map(e=>[e.intent,{...e,retake:false}]));
 for(const q of d.sopRetest.events)if(q.review===null){
   insist(!pending.has(q.intent));
   pending.set(q.intent,{...q,plant:'FC35',key:'A7',at:q.sent,method:'script',retake:true,phase:'started'});
 }
 insist(pending.size===v.rows.length);
 for(const x of v.rows){
    const ref=pending.get(x.intent);
    insist(ref&&['plant','key','method','n','release','start','retake'].every(k=>ref[k]===x[k])&&
      Date.parse(x.sent)===Date.parse(ref.at)&&Date.parse(x.sent)<=Date.parse(v.at)&&Object.hasOwn(workLabels,x.signal));
    if(x.start===null||x.signal==='calibrated')insist(x.started===null&&x.delay===null);
    else insist(valid(x.start)&&nat(x.delay)&&Date.parse(x.started)===Date.parse(x.sent)+1000*x.delay&&Date.parse(x.started)<=Date.parse(v.at));
    insist(x.trace===null||valid(x.trace));
    if(ref.phase==='started'){
       insist(['device','prefix','decisions','native','calibrated'].includes(x.signal)&&valid(x.start)&&
        (['native','calibrated'].includes(x.signal)||valid(x.trace))&&
        (x.signal!=='calibrated'||(x.plant==='C69'&&x.key==='A0'&&x.trace===null))&&
        (!['device','prefix'].includes(x.signal)||x.plant==='FC35')&&
        (x.signal!=='decisions'||methods.includes(x.method)));
    }else insist(x.trace===null&&x.signal===({sent:'queued',checking:'returned',returned:'returned',interrupted:'interrupted'})[ref.phase]);
    if(x.signal==='decisions'&&x.plant==='C69')insist(nat(x.lower)&&x.lower>0);
    else insist(x.lower===null);
    pending.delete(x.intent);
 }
 insist(!pending.size);
}
async function missingCheck(d){
 const log=d.sopMissing,trial=d.sopTrials;
 insist(log.schema==='ominilab.sop.missing/1'&&log.proof===d.sources.sopMissing&&valid(log.reader)&&
    log.trials===trial.proof&&log.credit===0&&log.scored===0&&log.whole===0&&log.formal===0&&
    Array.isArray(log.rows)&&Object.keys(log.summary).length===2);
 const received=new Map(log.rows.map(q=>[q.receipt,q]));
 insist(received.size===log.rows.length);
 for(const plant of ['FC35','C69']){
   const counts={};let used=0;
   for(const [key,task]of Object.entries(trial.by[plant]))for(const x of task.rows)if(x.state==='NO_RESULT'){
     const q=received.get(x.receipt);
     insist(q&&q.plant===plant&&q.task===key&&q.method===x.method&&q.n===x.n&&q.startId===x.startId&&
       q.state===x.state&&q.scored===false&&q.credit===0&&valid(q.logs)&&nat(q.sources)&&q.sources>=2&&
       (q.minimum===null||(plant==='C69'&&nat(q.minimum)&&q.minimum>0))&&Object.hasOwn(signalLabels,q.signal));
     used++;received.delete(x.receipt);counts[q.signal]=(counts[q.signal]||0)+1;
   }
   const stats=log.summary[plant];
   insist(used===d.sop.plants[plant].gaps&&Object.keys(stats).length===Object.keys(counts).length&&
     Object.entries(counts).every(([k,v])=>stats[k]===v));
 }
 insist(received.size===0);
 await checksum(log);
}
// Independently reproduce the registered one-sided binomial checks from ordered outcomes.
function upperBound(k,n,alpha){
 if(k===n||alpha===0)return 1;
 let a=0,b=1;
 for(let step=0;step<60;step++){
   const p=(a+b)/2;
   let cdf=0,bin=1;
   for(let j=0;j<=k;j++){
     cdf+=bin*p**j*(1-p)**(n-j);
     bin=bin*(n-j)/(j+1);
   }
   if(cdf>alpha)a=p;else b=p;
 }
 return b;
}
function boundary(rows){
 const n=rows.length,gaps=rows.filter(x=>x.state==='NO_RESULT').map(x=>x.n);
 let decision='continue',target=20,lastLook=null,bounds=null;
 for(const [i,risk]of [[8,0],[18,.019],[20,.016]]){
   if(i>n){target=i;break;}
   const subset=rows.slice(0,i);
   if(subset.some(t=>t.state==='NO_RESULT'))break;
   const k=subset.filter(r=>r.state==='PASS').length;
   const lo=1-upperBound(i-k,i,risk),hi=upperBound(k,i,.005);
   lastLook=i;
   bounds=[Math.floor(lo*1e6),Math.ceil(hi*1e6)];
   decision=lo>=.8?'high':hi<=.5?'low':i===20?'inconclusive':'continue';
   if(decision!=='continue'){insist(i===n);target=i;break;}
 }
 if(gaps.length){
   decision=n===20?'missing':'continue';target=20;bounds=null;lastLook=null;
 }
 return {decision,target,lastLook,bounds,gaps};
}
async function readinessCheck(d){
 const v=d.sopReadiness;
 insist(v.schema==='ominilab.sop.readiness/1'&&v.stage===7&&valid(v.reader)&&valid(v.selection)&&
    v.proof===d.sources.sopReadiness&&v.credit===0&&v.formal===0&&v.starts===0&&v.dispatch===false&&
    same(Object.keys(v.plants),['C69','FC35'])&&Object.keys(v.links).length===6);
 await checksum(v);
 for(const q of ['sop','sopActivity','sopStopping','sopReplication','sopSeparation','sopHandoff'])insist(v.links[q]===d[q].proof);
 for(const [id,s] of Object.entries(v.plants)){
   const tasks=d.sop.plants[id].tasks, stop=d.sopStopping.plants[id];
   insist(s.plant===id&&s.rows.length===tasks.length&&same(s.open,s.rows.filter(r=>!r.complete).map(r=>r.key))&&
     s.closed===tasks.length-s.open.length&&s.eligible===!s.open.length&&s.remaining===stop.toReview);
   const arms=[],work=[];
   for(const [i,t] of tasks.entries()){
     const r=s.rows[i],k=t.key,z=stop.tasks[k],study=id==='FC35'?d.sopReplication.tasks[k]:null;
     const use=!!study?.complete;
     insist(r.key===k&&r.complete===(t.done||use)&&r.selected===(use?'independent':'original')&&
       r.registration===(use?study.cut.model:t.registration)&&r.needsRepeat===(z.replacement&&!use)&&
       r.history===sum(Object.values(z.methods),'missing')&&same(Object.keys(r.methods),methods));
     for(const m of methods){
       const a=r.methods[m],ref=use?study.methods[m]:t.methods[m];
       const active=d.sopActivity.rows.filter(f=>f.plant===id&&f.key===k&&f.method===m&&!f.retake);
       insist(['wins','scored','missing'].every(f=>nat(a[f])&&a[f]===ref[f])&&
          a.reviewed===a.scored+a.missing&&a.complete===(use?true:ref.done)&&
          a.look===(use?a.scored:z.methods[m].target)&&[8,18,20].includes(a.look)&&
          a.remaining===a.look-a.reviewed&&nat(a.remaining)&&a.complete===(!a.remaining&&!a.missing)&&
          a.orders.length===active.length&&(!a.complete||!a.orders.length)&&
          a.orders.every((q,j)=>q.n===active[j].n&&q.phase===active[j].signal));
       arms.push(a);work.push(...a.orders);
     }
     insist(r.complete===methods.every(m=>r.methods[m].complete));
   }
   insist(s.methods===arms.filter(a=>a.complete).length&&s.scored===sum(arms,'scored')&&
     s.gaps===sum(arms,'missing')&&s.remaining===sum(arms,'remaining')&&
     s.orders===work.length&&s.interrupted===work.filter(v=>v.phase==='interrupted').length&&
     s.repeat===s.rows.filter(r=>r.needsRepeat).length);
 }
}
async function replicationCheck(d){
 const r=d.sopReplication, source=d.sopStopping.plants.FC35, old=d.sopTrials.by.FC35;
 const int=x=>Number.isInteger(x)&&x>=0;
 insist(r.schema==='ominilab.sop.replication.readback/1'&&r.plant==='FC35'&&r.stage===6&&
     r.proof===d.sources.sopReplication&&valid(r.protocol)&&r.work===d.sop.proof&&
     r.stop===d.sopStopping.proof&&r.controls===d.sopControls.proof&&r.scripts===d.sopRetest.proof&&
     r.origin===d.sopSeparation.proof&&r.dispatch===false&&r.formal===0&&r.whole===0&&r.credit===0&&
     same(Object.keys(r.tasks).sort(),['A4','A7']));
 const seen=new Set(Object.values(d.sopTrials.by).flatMap(x=>Object.values(x).flatMap(t=>t.rows.map(v=>v.receipt))));
 for(const key of ['A4','A7']){
   const z=r.tasks[key],b=key==='A4'?d.sopControls.plants.FC35:d.sopTrials.independent;
   const c=source.tasks[key],m=Object.values(c.methods),graded=b.rows.filter(x=>x.receipt);
   const legal=graded.filter(x=>key==='A7'||x.eligible),handoff=z.cut.baseline,registered=z.cut.model;
   const picked=graded.length===b.total&&legal.length>=20?legal.slice(0,20).map(x=>x.n):[];
   insist(c.replacement&&!c.settled&&z.task===key&&z.original===b.prior&&z.source===old[key].report&&
       z.protocol===d.sopSeparation.controls[key].registration&&z.protocol!==z.original&&
       z.originalGap===sum(m,'missing')&&z.remaining===sum(m,'remaining')&&
       z.required===b.total&&z.reviewed===graded.length&&z.available===legal.length&&
       same(z.support,picked)&&same(z.unscored,graded.filter(x=>x.state==='NO_RESULT').map(x=>x.n))&&
       z.formal===0&&z.whole===0&&z.pooled===0&&z.previousReplaced===0);
   const a=z.cut.pairs;
   insist(a.length<=20&&new Set(a).size===a.length&&a.every(valid)&&
       (handoff===null||valid(handoff)&&z.reviewed===b.total)&&
       (registered===null||valid(registered)&&registered!==z.original&&valid(handoff)&&!z.remaining&&picked.length===20)&&
       (key!=='A7'||(handoff===null?registered===null:registered===z.protocol))&&
       (a.length?valid(registered)&&valid(z.report):z.report===null&&z.rows.length===0));
   const starts=new Map();
   for(const x of z.rows){
     insist(['dp','flow'].includes(x.method)&&valid(x.receipt)&&!seen.has(x.receipt)&&valid(x.startId)&&
       int(x.n)&&x.n>0&&x.n<=a.length&&x.script===picked[x.n-1]&&['PASS','FAIL','NO_RESULT'].includes(x.state));
     seen.add(x.receipt);
     if(starts.has(x.n))insist(starts.get(x.n)===x.startId);
     starts.set(x.n,x.startId);
     const f=x.clocks;
     insist(x.state==='NO_RESULT'?f===null:
       f&&int(f.decisions)&&f.decisions>0&&f.views===2*f.decisions&&int(f.commands)&&
       (f.commands===f.decisions*4||(key==='A4'&&x.state==='FAIL'&&
       f.commands>4*(f.decisions-1)&&f.commands<4*f.decisions)));
   }
   insist(starts.size===a.length&&new Set(starts.values()).size===starts.size);
   for(const arm of ['dp','flow']){
     const list=z.rows.filter(x=>x.method===arm),q=z.methods[arm],edge=boundary(list);
     insist(list.every((x,j)=>x.n===j+1)&&q.wins===list.filter(x=>x.state==='PASS').length&&
        q.missing===edge.gaps.length&&q.scored===list.length-q.missing&&
        q.finished===(edge.decision!=='continue')&&(list.length===a.length||q.finished));
   }
   const blocked=[];
   if(z.remaining)blocked.push('previous');
   if(z.reviewed!==b.total)blocked.push('scripts');else if(picked.length<20)blocked.push('insufficient');
   if(!handoff)blocked.push('handoff');
   else if(!registered)blocked.push('models');
   else if(['dp','flow'].some(t=>!z.methods[t].finished||z.methods[t].missing))blocked.push('pairs');
   insist(same(z.blockers,blocked)&&z.complete===(blocked.length===0));
   insist(new Set(z.terminal.map(w=>w.n)).size===z.terminal.length);
   for(const f of z.terminal){
     const ctrl=graded.find(t=>t.n===f.n),gap=f.missing;
     insist(key==='A4'&&ctrl&&ctrl.review===f.review&&valid(f.source)&&ctrl.eligible===f.eligible&&
         ctrl.state==='NO_RESULT'&&f.state===ctrl.state&&f.inferred===0&&f.policy===0&&f.credit===0&&
         int(gap.begin)&&int(gap.end)&&gap.end>gap.begin&&gap.code==='EXCEPTION'&&
         gap.terminal.length>0&&gap.streams.length===3);
     gap.streams.forEach((stream,i)=>{
       const stride=2**i,needed=Math.floor(gap.end/stride)-Math.ceil(gap.begin/stride)+1;
       insist(stream.stream===['ticks','cl_ticks','link_ticks'][i]&&stream.stride===stride&&
           stream.required===needed&&stream.observed===needed-stream.missing.length&&
           stream.last===Math.floor((gap.end-1)/stride)*stride&&
           same(stream.missing,gap.end%stride?[]:[gap.end]));
     });
   }
 }
 await checksum(r);
}
async function stoppingCheck(d){
 const a=d.sopStopping;
 insist(a.schema==='ominilab.sop.stopping/1'&&a.proof===d.sources.sopStopping&&a.formal===false&&
    [a.proof,a.reader,a.scorer,a.rule].every(valid)&&a.starts===0&&a.credit===0&&a.whole===0&&
    a.handoff===d.sopHandoff.proof&&a.trials===d.sopTrials.proof&&a.losses===d.sopMissing.proof&&
    same(a.looks,[8,18,20])&&same(Object.keys(a.plants).sort(),['C69','FC35']));
 for(const [id,g]of Object.entries(d.sop.plants)){
    const b=a.plants[id],gaps=[],incomplete=[],arms=[];
    insist(b.plant===id&&b.ready===g.ready&&b.settled===g.closed&&Object.keys(b.tasks).length===g.tasks.length);
    for(const item of g.tasks){
       const key=item.key,t=b.tasks[key],log=d.sopTrials.by[id][key]?.rows||[];
       insist(t.registration===item.registration&&t.ledger===d.sopHandoff.plants[id].comparisons[key].evidence&&
          t.settled===item.done&&same(Object.keys(t.methods).sort(),methods));
       for(const m of methods){
          const v=t.methods[m],obs=item.methods[m],entries=log.filter(r=>r.method===m);
          const {decision,target,lastLook,bounds,gaps:missing}=boundary(entries);
          insist(v.decision===decision&&v.target===target&&v.lastLook===lastLook&&same(bounds,v.boundsPPM)&&same(missing,v.gaps)&&
           v.reviewed===entries.length&&v.waiting===obs.waiting&&v.reviewed+v.waiting<=20&&v.missing===missing.length&&
           v.scored===obs.scored&&v.wins===obs.wins&&v.remaining===target-v.reviewed&&
           v.finished===(decision!=='continue')&&(!v.finished||v.waiting===0)&&v.settled===obs.done&&
           v.replacement===!!missing.length&&v.settled===(v.finished&&!v.replacement));
          arms.push(v);
       }
       insist(t.finished===methods.every(m=>t.methods[m].finished)&&
          t.replacement===methods.some(m=>t.methods[m].replacement));
       if(t.replacement){gaps.push(key);if(t.finished)incomplete.push(key);}
    }
    insist(b.openMethods===arms.filter(t=>!t.finished).length&&b.reviewed===g.measured+g.gaps&&
      b.gapMethods===arms.filter(t=>t.replacement).length&&same(b.gapTasks,gaps)&&same(b.finishedWithGaps,incomplete)&&
      b.toReview===sum(arms,'remaining')&&b.incompleteReviews===sum(arms.filter(t=>t.replacement),'remaining'));
 }
 await checksum(a);
}
async function separationCheck(d){
 const v=d.sopSeparation,a=d.sopControls,g=d.policies.gateTest;
 insist(v.schema==='ominilab.sop.separation/1'&&v.proof===d.sources.sopSeparation&&v.program===d.sop.proof&&
   v.prior===g.proof&&[v.reader,v.proof,v.inventory,v.specialistSource].every(valid)&&
   v.credit===0&&v.starts===0&&v.formal===false&&v.whole===0&&v.lowBits===32&&v.overlap===0&&v.reserved===36);
 const diff=v.added;
 insist(same(Object.keys(diff).sort(),['adjacent','historic','neighbors','omitted','retests','specialist'])&&
   Object.values(diff).every(nat)&&v.excluded===v.base+Object.values(diff).reduce((x,y)=>x+y,0)&&
   diff.retests===diff.adjacent&&diff.retests===92&&diff.neighbors===100&&diff.omitted===146&&
   diff.historic===0&&diff.specialist===74&&v.base===1864);
 const controls=v.controls;
 insist(controls.A4.scripts===72&&controls.A7.scripts===20&&controls.A7.registration===d.sopRetest.registration&&
   Object.keys(controls).length===2&&Object.values(controls).every(x=>x.scripts===x.neighbors&&valid(x.registration)));
 const group=v.specialists,rows=Object.values(group);
 insist(rows.length===11&&same(Object.keys(group).sort(),d.sop.plants.C69.tasks.map(q=>q.key).sort())&&
   rows.every(t=>[t.fit,t.dev,t.shared,t.excluded].every(nat)&&t.shared<=t.fit+t.dev&&t.fit>0));
 for(const id of Object.keys(plans)){
   const b=v.plants[id],k=d.sop.plants[id],c=g.table[id],y=d.policies.transition.by[id];
   insist(b.plant===id&&b.prior===c.origins&&b.whole===k.registered&&b.whole===y.schedule&&c.reserved===v.base&&
     b.fit===8&&b.dev===2&&b.holdout===8&&b.reserved===b.fit+b.dev+b.holdout&&b.assignments===c.assigned&&
     b.joint===y.checkedExamples&&b.joint===k.fit+k.dev&&b.known===b.knownFit+b.knownDev&&b.additional===b.known-b.joint&&
     b.overlap===0&&b.independent===(id==='FC35'?diff.retests:0)&&
     b.knownFit===(id==='FC35'?k.fit:sum(rows,'fit'))&&b.knownDev===(id==='FC35'?k.dev:sum(rows,'dev'))&&
     (id==='FC35'?b.additional===0:b.joint===sum(rows,'shared')&&b.additional===75));
 }
 insist(a.schema==='ominilab.sop.controls/1'&&a.proof===d.sources.sopControls&&a.at===d.stamp.at&&a.stage===5&&
   a.jobs===d.sopRuns.proof&&a.origin===v.proof&&a.formal===0&&a.whole===0&&a.credit===0&&
   [a.reader,a.scriptSource,a.proof].every(valid));
 const h=a.plants.FC35,original=d.sopTrials.by.FC35.A4,events=h.rows,seen=new Map();
 const anchors=methods.flatMap(m=>[1,2].map(n=>original.rows.find(z=>z.n===n&&z.method===m)));
 insist(h.registration===controls.A4.registration&&original.registration===h.prior&&h.prior!==h.registration&&
   anchors.every(z=>z.state==='NO_RESULT')&&same(h.triggers,anchors.map(z=>z.receipt))&&
   h.lanes===3&&h.total===72&&h.required===20&&h.startsPolicy===0&&h.replaced===0&&h.credit===0&&
   same(h.checkpoints,['timing','base','bottle','destination','neighbor','clearance','grasps'])&&
   h.issued===events.length&&h.issued<=h.total&&h.issued>0&&h.registered<=a.at);
 for(const t of events){
   const status=['queued','started','returned','reviewed'].indexOf(t.status);
   insist(status>=0&&nat(t.n)&&t.n>0&&t.n<=h.total&&!seen.has(t.n)&&t.lane===(t.n-1)%3+1&&
     /^A4@[A-Za-z0-9._-]+$/.test(t.entry)&&/^r[1-9][0-9]*$/.test(t.release)&&
     valid(t.episode)&&valid(t.intent)&&h.registered<=t.at&&t.at<=a.at&&
     (t.n<=3||seen.get(t.n-3)?.review&&seen.get(t.n-3).reviewed<=t.at));
   let time=t.at;
   for(const [i,keys]of [['started','start'],['finished','exit','process'],['reviewed','review','receipt']].entries()){
     const stamp=t[keys[0]];
     if(status>i){
       insist(keys.slice(1).every(k=>valid(t[k]))&&time<=stamp&&stamp<=a.at);
       time=stamp;
     }else insist(keys.every(k=>t[k]===null));
   }
   if(status===3)insist(same(t.failed,h.checkpoints.filter(k=>t.failed.includes(k)))&&
      t.eligible===(t.failed.length===0)&&['PASS','FAIL','NO_RESULT','START_STATE_OUT_OF_BOUNDS'].includes(t.state)&&
      (t.state!=='PASS'||t.eligible));
   else insist(t.eligible===false&&!t.failed.length&&t.state===null);
   seen.set(t.n,t);
 }
 for(const key of ['intent','episode','review','start','receipt']){
   const ids=events.map(z=>z[key]).filter(Boolean);
   insist(ids.length===new Set(ids).size);
 }
 insist(h.started===events.filter(t=>t.start).length&&h.returned===events.filter(t=>t.exit).length&&
   h.reviewed===events.filter(t=>t.review).length&&h.eligible===events.filter(t=>t.eligible).length&&
   h.passes===events.filter(t=>t.state==='PASS').length);
 const q=a.plants.C69,c=q.control,f=d.sopRuns.events.filter(t=>t.intent===q.intent),e=f[0];
 insist(f.length===1&&q.schema==='ominilab.sop.prestart/1'&&e.plant==='C69'&&q.task===e.key&&q.task==='A12_b50_3_setup'&&
   q.registration===d.sopTrials.by.C69[q.task].registration&&q.method===e.method&&q.ordinal===e.n&&q.method==='dp'&&q.ordinal===2&&
   q.phase===e.phase&&q.start===e.start&&q.currentProcess===e.process&&q.currentProcess!==q.process&&q.result===e.result&&
   e.at<=q.at&&q.at<=q.requested&&q.requested<=a.at&&q.starts===0&&q.credit===0&&q.formal===0&&q.whole===0&&q.replaced===0&&
   [q.program,q.intent,q.process,q.snapshot,q.ticket,q.rechecked,q.request,q.proof,c.view,c.rig,c.prior.dp,c.prior.flow].every(valid));
 insist(c.gpu===0&&same(c.threshold,[24,0.85])&&c.rows.length===8&&c.failed===1&&c.rows.every((r,i)=>
   r.tick===[124,1660,3196,4732][i>>1]&&r.view===(i%2?'wrist':'head')&&
   [r.reference,r.image,r.source].every(valid)&&Number.isFinite(r.psnr)&&Number.isFinite(r.ssim)&&
   r.passed===(r.psnr>=c.threshold[0]&&r.ssim>=c.threshold[1])&&r.passed===(i!==5)));
 const {request,requested,phase,start,currentProcess,result,...originalCamera}=q;
 await Promise.all([checksum(v),checksum(a),checksum(originalCamera)]);
}
function originRecord(d,id){
 const z=d.sopSeparation,a=d.sopControls;
 return {separation:{proof:z.proof,inventory:z.inventory,base:z.base,added:z.added,excluded:z.excluded,
   summary:z.plants[id],details:id==='C69'?z.specialists:z.controls,lowBits:z.lowBits,overlap:z.overlap,
   credit:0,whole:0,starts:0,formal:false},controls:{plant:id,proof:a.proof,origin:a.origin,controls:a.plants[id],
   credit:0,whole:0,formal:0}};
}
async function handoffCheck(d){
 const z=d.sopHandoff;
 insist(z.schema==='ominilab.sop.handoff/1'&&valid(z.reader)&&z.sop===d.sop.proof&&z.trials===d.sopTrials.proof&&
    z.segments===d.sopSegments.proof&&z.proof===d.sources.sopHandoff&&valid(z.proof)&&z.credit===0&&z.dispatch===false&&
    same(Object.keys(z.plants).sort(),['C69','FC35']));
 for(const [id,g] of Object.entries(d.sop.plants)){
   const a=z.plants[id],p=d.sopSegments.plants[id],t=d.policies.transition.by[id],rows=a.comparisons;
   insist(a.plant===id&&a.ratesReady===g.ready&&a.settled===g.closed&&same(a.open,g.tasks.filter(x=>!x.done).map(x=>x.key))&&
     same(a.external,p.external)&&a.samples===g.measured&&a.excluded===g.gaps&&a.waiting===g.pending&&a.credit===0&&
     a.dispatch===false&&a.continuityProof===null&&a.starts===18&&a.starts===t.starts&&a.overlap===0&&a.overlap===t.overlap&&
     a.schedule===t.schedule&&a.assignment===t.registrations&&a.training===t.checkedExamples&&a.training===g.fit+g.dev&&
     a.screened===t.checkedTrialAssignments&&a.boundaries.length===p.groups.length-1&&Object.keys(rows).length===g.tasks.length);
   for(const task of g.tasks){
     const entry=d.sopTrials.by[id][task.key],pair=rows[task.key],seeds=new Map(),counts={dp:0,flow:0,both:0,neither:0,unpaired:0,missing:0};
     insist(pair.closed===task.done&&pair.rows===(entry?.rows.length||0)&&(entry?valid(pair.evidence):pair.evidence===null));
     if(entry)await checksum({...entry,proof:pair.evidence});
     for(const x of entry?.rows||[]){
       const prev=seeds.get(x.n)||{id:x.startId};
       insist(prev.id===x.startId&&!prev[x.method]);prev[x.method]=x.state;seeds.set(x.n,prev);
     }
     for(const v of seeds.values()){
       const a=v.dp,b=v.flow;
       if(a==='NO_RESULT'||b==='NO_RESULT')counts.missing++;
       else if(!a||!b)counts.unpaired++;
       else counts[a==='PASS'?(b==='PASS'?'both':'dp'):(b==='PASS'?'flow':'neither')]++;
     }
     insist(Object.keys(pair.outcomes).length===6&&Object.entries(counts).every(([name,n])=>n===pair.outcomes[name])&&
       pair.starts===seeds.size&&pair.pairs===seeds.size-counts.missing-counts.unpaired);
   }
   insist(a.paired===sum(Object.values(rows),'pairs')&&a.seeds===sum(Object.values(rows),'starts')&&
     a.samples+a.excluded===sum(Object.values(rows),'rows')&&a.pairReady===a.boundaries.filter(e=>e.paired).length);
   a.boundaries.forEach((e,i)=>{
     const [l,before]=p.groups[i],[r,after]=p.groups[i+1],keys=[...new Set([l,r])];
     insist(e.left===i+1&&e.right===i+2&&e.end===before.at(-1)&&e.start===after[0]&&
       same(e.pending,keys.filter(k=>a.open.includes(k)))&&same(e.aux,keys.filter(k=>!Object.hasOwn(rows,k)))&&
       e.paired===(!e.pending.length&&!e.aux.length));
   });
 }
 await checksum(z);
}
async function learningCheck(d){
 const s=d.sopLearning,v=d.sop.plants.C69;
 insist(s.schema==='ominilab.sop.training/1'&&s.at<=d.stamp.at&&valid(s.producer)&&valid(s.reader)&&
   s.proof===d.sources.sopLearning&&!s.credit&&!s.whole&&!s.measured&&Object.keys(s.tasks).length>0);
 for(const [key,z] of Object.entries(s.tasks)){
  const u=v.tasks.find(t=>t.key===key)?.supplement,a=z.receipts,b=z.paired,p=z.arms;
  insist(u&&z.task===key&&/^r[1-9][0-9]*$/.test(z.release)&&nat(z.n)&&z.n>0&&!z.measured&&!z.whole&&!z.credit&&
    !u.pending&&[z.order,z.receipt,z.source].every(valid)&&a.review&&(!a.train||a.review.proof)&&(!a.replay||a.train?.proof));
  let prior='';
  for(const k of ['review','train','replay']){
   const item=a[k];if(!item)continue;
   insist(valid(item.intent)&&item.issued>=prior&&item.issued<=s.at&&
      (item.proof===null?item.returned===null:valid(item.proof)&&item.returned>=item.issued&&item.returned<=s.at));
   prior=item.returned;
  }
  insist(a.review.proof?b&&[b.proof,b.order].every(valid)&&['fit','dev','pairs'].every(k=>b[k]===u[k]&&nat(b[k])&&b[k]>0)&&
    nat(b.fitWindows)&&nat(b.devWindows)&&b.fitWindows+b.devWindows<b.pairs:b===null);
  if(z.spec){
    insist(valid(z.spec)&&a.train&&Object.keys(p).length===2&&methods.every(m=>{
      const r=p[m];
      return nat(r.step)&&r.step%200===0&&r.step<=8000&&(!r.step?r.lossMicro===null&&r.milliseconds===null&&r.trace===null:
        nat(r.lossMicro)&&nat(r.milliseconds)&&valid(r.trace))&&
        (!r.proof?r.weights===null:valid(r.proof)&&r.step===8000&&valid(r.weights));
    })&&(!p.flow.step||p.dp.proof));
  }else insist(!Object.keys(p).length&&!a.train?.proof);
  if(a.train?.proof)insist(p.dp.proof&&p.flow.proof&&p.dp.weights!==p.flow.weights);
  insist(a.replay?.proof?valid(z.verified):z.verified===null);
  const state=z.verified?'verified':a.replay?'replaying':a.train?.proof?'trained':Object.values(p).some(x=>x.step)?'training':
    a.train?'loading':b?'admitted':'reviewing';
  insist(state===z.phase);
  const study=d.policies.specialists.groups[key]?.fit;
  if(u.verified||(key==='A0'&&d.sopCabinetBatch.registration)){
    const t=study;
    insist(z.verified&&t.spec===z.spec&&methods.every(m=>t.models[m].weights===p[m].weights));
    const rows=t.dev.map(x=>t.cases[x]);
    insist(t.review===z.verified&&t.fitWindows===b.fitWindows&&t.devWindows===b.devWindows&&
      rows.length===b.dev&&new Set(t.dev).size===b.dev&&Object.keys(t.cases).length===b.dev&&
      t.dev.every(seed=>nat(seed)&&!t.fit.includes(seed))&&rows.every(x=>nat(x.n)&&x.n>0)&&sum(rows,'n')===b.devWindows);
    for(const m of [...methods,'hold']){
      const mean=rows.reduce((n,x)=>n+x[m]*x.n,0)/b.devWindows;
      const total=m==='hold'?t.hold:t.models[m].values;
      insist(rows.every(x=>Number.isFinite(x[m])&&x[m]>=0)&&
          ['arm_mrad','finger_mm','wheel_rad_s'].every(k=>Number.isFinite(total[k])&&total[k]>=0)&&
          Math.abs(total.arm_mrad-mean)<1e-8);
    }
  }
 }
 await checksum(s);
}
async function switchStudyCheck(d){
 const x=d.sopSwitchStudy,old=d.sop.plants.C69.tasks.find(v=>v.key==='A7'),ref=d.sopCompletion.collection.switchCheck;
 insist(x.schema==='ominilab.sop.a7.calibration/1'&&x.stage===5&&x.task==='A7'&&x.plant==='C69'&&
   x.work===d.sop.proof&&x.proof===d.sources.sopSwitchStudy&&x.diagnostic===d.sopSwitchHistory.receipt&&
   x.historical===ref.intent&&x.previous===old.registration&&x.previous!==x.registration&&x.study==='supplementary'&&
   x.at===d.stamp.at&&x.enrolled<=x.at&&x.enrolled>=d.sopSwitchHistory.at&&x.priorClaims===0&&x.whole===0&&x.credit===0&&
   !old.done&&old.state==='calibration'&&x.formal===false&&x.dispatch===false&&x.pooled===0&&
   x.history===64&&x.samples===4&&x.images===8&&x.psnr===24&&x.ssimMilli===850&&x.cameraSeed===71006&&
   x.horizon===15700&&x.ordinals===20&&same(x.looks,[8,18,20])&&
   [x.enrollment,x.program,x.reader,x.nativeReader,x.reviewer,x.registration,x.precommit,x.training,x.roster,
      x.calendar,x.unchangedWeights.dp,x.unchangedWeights.flow].every(valid)&&x.unchangedWeights.dp!==x.unchangedWeights.flow);
 await checksum(x);
 const ids=new Set([x.historical]),proofs=new Set(),pair=new Map(),taken={dp:0,flow:0};
 let cursor=x.enrolled;
 for(const t of [...x.rows,...(x.pending?[x.pending]:[])]){
   insist(methods.includes(t.method)&&nat(t.n)&&t.n===taken[t.method]+1&&t.n<=20&&t.sent>=cursor&&t.sent<=x.at&&
     valid(t.intent)&&!ids.has(t.intent)&&(!t.started?t.started===null&&t.control===null:
       t.started>=t.sent&&t.started<=x.at&&valid(t.control))&&(!t.returned?t.returned===null:
       t.returned>=(t.started||t.sent)&&t.returned<=x.at));
   ids.add(t.intent);
   if(t===x.pending){
     insist((t.signal==='queued'&&!t.started&&!t.returned)||(t.signal==='started'&&t.started&&!t.returned)||
       (t.signal==='returned'&&t.started&&t.returned)||(t.signal==='interrupted'&&t.returned));
     continue;
   }
   insist(t.signal==='reviewed'&&t.started&&t.returned&&t.assessed>=t.returned&&t.assessed<=x.at&&
      valid(t.receipt)&&valid(t.assessment)&&!proofs.has(t.receipt)&&['PASS','FAIL','NO_RESULT'].includes(t.state));
   cursor=t.assessed;proofs.add(t.receipt);taken[t.method]++;
   if(t.state!=='NO_RESULT'){
     insist(nat(t.decisions)&&t.decisions>0&&t.frames===2*t.decisions&&t.ticks===4*t.decisions);
     pair.set(t.n,(pair.get(t.n)||0)+1);
   }
 }
 const todo=[];
 for(const m of methods){
   const v=x.methods[m],rows=x.rows.filter(t=>t.method===m);
   insist(old.methods[m].scored===0&&old.methods[m].missing===0&&old.methods[m].waiting===0&&
     v.assessed===rows.length&&v.wins===rows.filter(t=>t.state==='PASS').length&&
     v.missing===rows.filter(t=>t.state==='NO_RESULT').length&&v.scored===rows.length-v.missing&&
     (v.finished===true?(x.looks.includes(v.assessed)&&(!v.missing||v.assessed===20)&&v.target===v.assessed):
      v.finished===false&&v.assessed<20&&v.target===(v.missing?20:x.looks.find(k=>k>v.assessed))));
   if(!v.finished)todo.push({n:v.assessed+1,method:m});
 }
 todo.sort((a,b)=>a.n-b.n);
 const current=x.pending||x.next;
 insist(x.comparable===[...pair.values()].filter(n=>n===2).length&&
   x.complete===methods.every(m=>x.methods[m].finished&&!x.methods[m].missing)&&
   (!x.pending||x.next===null)&&(todo.length?current?.n===todo[0].n&&current.method===todo[0].method:current===null));
}
async function completionCheck(d){
 const v=d.sopCompletion,u=v.upstream,c=v.collection,w=d.sopNative.rendering,flow=d.sopPortfolio;
 insist(v.schema==='ominilab.sop.completion/1'&&v.proof===d.sources.sopCompletion&&v.work===d.sop.proof&&
   v.native===d.sopNative.proof&&v.credit===0&&v.whole===0&&v.formal===false&&v.dispatch===false&&
   [v.proof,v.reader,u.evidence,u.ledger,u.code,u.outputs,c.proof,c.finish,c.queue].every(valid));
 insist(u.registered===flow.core&&u.commit!==u.registered&&/^[a-f0-9]{40}$/.test(u.commit)&&
   u.rows===d.stamp.rows&&u.ledger===flow.ledger&&u.subtasks===flow.tasks&&u.files===601&&valid(u.priorEvidence)&&
   /^[a-f0-9]{40}$/.test(u.previous)&&new Set([u.previous,u.commit,u.registered]).size===3&&
   w.stage==='succeeded'&&c.queue===w.queue&&c.workers===w.devices.length&&c.workers===4&&
   c.prior===9&&c.added===24&&c.fit===29&&c.dev===4&&c.pairs===169961&&c.missing===0&&
   same(Object.keys(c.tasks).sort(),Object.keys(w.plan).sort()));
 insist(u.checks.suites===4&&u.checks.tests===53&&u.checks.scope==='isolated'&&valid(u.checks.report)&&
   u.checks.credit===0&&u.checks.admitted===0);
 insist(u.projection&&u.checks&&u.projection.report!==u.checks.report&&
   u.projection.tests===149&&u.projection.suites===5&&u.projection.scope==='isolated'&&
   valid(u.projection.report)&&u.projection.credit===0&&u.projection.admitted===0);
 insist(u.chemistry.tests===17&&u.chemistry.suites===2&&u.chemistry.scope==='isolated'&&valid(u.chemistry.report)&&
   ![u.checks.report,u.projection.report].includes(u.chemistry.report)&&u.chemistry.credit===0&&u.chemistry.admitted===0);
 insist(valid(v.returnProgram)&&u.capture.tests===94&&u.capture.suites===3&&u.capture.scope==='isolated'&&valid(u.capture.report)&&
   ![u.checks.report,u.projection.report,u.chemistry.report].includes(u.capture.report)&&u.capture.credit===0&&u.capture.admitted===0);
 insist(u.delivery.tests===28&&u.delivery.suites===3&&u.delivery.scope==='isolated'&&valid(u.delivery.report)&&
   ![u.checks.report,u.projection.report,u.chemistry.report,u.capture.report].includes(u.delivery.report)&&
   u.delivery.credit===0&&u.delivery.admitted===0);
 const wet=u.wet;
 insist(wet&&wet.tests===20&&wet.paired===8&&wet.scope==='synthetic'&&valid(wet.protocol)&&valid(wet.report)&&
   new Set([wet.protocol,wet.report,u.delivery.report,u.capture.report,u.chemistry.report,u.projection.report,u.checks.report]).size===7&&
   wet.credit===0&&wet.admitted===0&&wet.observations===0&&wet.quantity===null);
 const rc=u.restore;
 insist(rc.suites===4&&rc.tests===90&&rc.scope==='isolated'&&rc.sourceTick==='integer'&&rc.restoreTick===0&&
   rc.counters===3&&rc.credit===0&&rc.admitted===0&&rc.nativeContinuity===null&&valid(rc.report)&&
   ![wet.report,u.delivery.report,u.capture.report,u.chemistry.report,u.projection.report,u.checks.report].includes(rc.report)&&
   rc.bySuite.lane_candidate===23&&rc.bySuite.vb2_first_frame===12&&rc.bySuite.lane_draft===27&&
   rc.bySuite.engine_gap_inventory===28&&Object.keys(rc.bySuite).length===4);
 const balance=u.refusedBalance;
 insist(balance&&balance.suites===2&&balance.tests===64&&balance.scope==='isolated'&&
   balance.bySuite.balance_failure===9&&balance.bySuite.episode_v3===55&&Object.keys(balance.bySuite).length===2&&
   balance.priorLogsUnchanged===true&&balance.original==='unstable'&&balance.public==='UNSTABLE'&&
   balance.credit===0&&balance.admitted===0&&balance.readings===null&&balance.nativeMass===null&&valid(balance.report)&&
   ![rc.report,wet.report,u.delivery.report,u.capture.report,u.chemistry.report,u.projection.report,u.checks.report].includes(balance.report));
 const refill=u.refill;
 insist(refill&&refill.suites===2&&refill.tests===52&&refill.scope==='isolated'&&
   refill.bySuite.resident_switch===7&&refill.bySuite.resident_refill===45&&Object.keys(refill.bySuite).length===2&&
   refill.optedIn===false&&refill.remainingGroups===2&&refill.throughput===null&&refill.observedSwitches===null&&
   refill.credit===0&&refill.admitted===0&&valid(refill.report)&&
   ![balance.report,rc.report,wet.report,u.delivery.report,u.capture.report,u.chemistry.report,u.projection.report,u.checks.report].includes(refill.report));
 const ps=d.policies.placementStudy,sc=ps.screen,dev=ps.development,arm=d.sop.plants.FC35.tasks.find(t=>t.key==='A3');
 const sr=d.policies.preparation.place.rows,done=new Map(sr.filter(v=>v.receipt).map(v=>[v.n,v]));
 const pending=Array.from({length:100},(_,i)=>i+1).filter(i=>!done.has(i));
 const prefix=pending.length?pending[0]-1:100,eligible=[...done.values()].filter(v=>v.eligible);
 const selected=eligible.filter(v=>v.n<=prefix).sort((a,b)=>a.n-b.n).slice(0,20);
 insist(ps.schema==='ominilab.sop.place.study/1'&&ps.proof===d.sources.placementStudy&&ps.whole===0&&ps.official===0&&
   [ps.proof,ps.reader,ps.controller,ps.binding,sc.evidence,dev.proof,dev.models.dp,dev.models.flow].every(valid)&&
   dev.models.dp!==dev.models.flow&&dev.matched===8&&dev.passed.dp===8&&dev.passed.flow===8&&
   dev.decisions===450&&dev.commands===1800&&dev.images===900&&dev.heldout===0&&dev.credit===0&&
   sc.registered===100&&sc.minimum===20&&sc.launched===sr.length&&sc.reviewed===done.size&&sc.prefix===prefix&&
   sc.eligible===eligible.length&&sc.needed===Math.max(0,20-eligible.length)&&same(sc.pending,pending)&&
   sc.secured===selected.length&&['PASS','FAIL'].every(k=>(sc.byVerdict[k]||0)===selected.filter(q=>q.state===k).length)&&
   Number.isInteger(ps.through)&&ps.through>=0&&ps.through<=20&&ps.registration===arm.registration&&
   ps.starts.every(valid)&&new Set(ps.starts).size===ps.starts.length&&ps.starts.length<=40);
 if(ps.registration===null)insist(!ps.through&&!ps.starts.length&&!arm.done);
 else insist(valid(ps.registration)&&!pending.length&&sc.secured===20&&ps.state.registration===ps.registration&&
      ps.state.through===ps.through&&methods.every(m=>['waiting','scored','missing','wins','done','rate'].every(k=>
       ps.state.methods[m][k]===arm.methods[m][k])));
 if(!ps.through)await checksum(ps);
 const auditSwitch=c.switchCheck,stopped=d.sopRuns.events.find(e=>e.intent===auditSwitch.intent);
 insist(valid(auditSwitch.receipt)&&stopped.plant==='C69'&&stopped.key==='A7'&&
   stopped.n===1&&stopped.method==='dp'&&stopped.phase==='interrupted'&&stopped.start===null&&stopped.result===null&&
   stopped.process===auditSwitch.process&&stopped.at<=auditSwitch.at&&auditSwitch.at<=d.stamp.at&&auditSwitch.started===false&&
   auditSwitch.formal===false&&auditSwitch.whole===0&&auditSwitch.credit===0&&auditSwitch.admitted===false&&
   [auditSwitch.first,auditSwitch.original,auditSwitch.reference,auditSwitch.reader,auditSwitch.metric].every(valid));
 const {receipt:switchPin,...originalCheck}=auditSwitch;
 await compareDigest(originalCheck,switchPin);
 insist(auditSwitch.rows.length===8&&auditSwitch.rows.every((z,i)=>{
   const pair=i>>1;
   return z.row===['s51','s54','s61','s69'][pair]&&z.tick===[3712,16764,25052,35800][pair]&&
    z.arm===(pair%2?'Arm0':'Arm1')&&z.view===(i%2?'wrist':'head')&&valid(z.reference)&&valid(z.result)&&
    nat(z.psnrMicro)&&nat(z.ssimMicro)&&z.ssimMicro<=1000000&&
    z.passed===(z.psnrMicro>=24000000&&z.ssimMicro>=850000)&&z.passed===![1,2,3].includes(i);
 }));
 const diagnostic=d.sopSwitchHistory;
 insist(valid(diagnostic?.receipt)&&diagnostic.original===auditSwitch.original&&
   diagnostic.metric===auditSwitch.metric&&diagnostic.reference===auditSwitch.reference&&
   diagnostic.gpu===0&&diagnostic.seed===71006&&diagnostic.trainingOnly===true&&
   diagnostic.at>=auditSwitch.at&&diagnostic.at<=d.stamp.at&&diagnostic.heldout===0&&diagnostic.whole===0&&
   diagnostic.formal===false&&diagnostic.admitted===false&&diagnostic.started===false&&diagnostic.credit===0&&
   [diagnostic.reader,diagnostic.producer,diagnostic.request,diagnostic.exit,diagnostic.diagnosis,diagnostic.origin].every(valid));
 const {receipt:diagnosticPin,...switchReview}=diagnostic;
 await compareDigest(switchReview,diagnosticPin);
 insist(diagnostic.runs.length===3&&diagnostic.runs.every((r,j)=>
   r.history===[0,16,64][j]&&r.rows.length===8&&r.passed===[5,8,8][j]&&
   r.minPsnrMicro===Math.min(...r.rows.map(t=>t.psnrMicro))&&r.minSsimMicro===Math.min(...r.rows.map(t=>t.ssimMicro))&&
   r.rows.every((t,i)=>{const f=auditSwitch.rows[i];
    return t.tick===f.tick&&t.row===f.row&&t.view===f.view&&t.reference===f.reference&&valid(t.result)&&
      nat(t.psnrMicro)&&nat(t.ssimMicro)&&t.ssimMicro<=1e6&&
      t.passed===(t.psnrMicro>=24e6&&t.ssimMicro>=85e4)&&t.passed===(j>0||f.passed);
   })));
 await switchStudyCheck(d);
 const boot=c.startup;
 insist(boot.schema==='ominilab.sop.startup/1'&&boot.plant==='C69'&&boot.ledger===d.sopRuns.proof&&
   [boot.reader,boot.launcher,boot.proof,boot.assignment,boot.worker].every(valid)&&
   Date.parse(boot.at)>=Date.parse(d.sopRuns.at)&&Date.parse(boot.at)<=Date.parse(d.sopActivity.at));
 startupCheck(boot,d.sopRuns.events,null);
 await checksum(boot);
 const archive=u.storage;
 insist(archive.tests===14&&archive.scope==='temporary'&&archive.credit===0&&archive.admitted===0&&
   [archive.program,archive.suite,archive.report].every(valid)&&new Set([archive.program,archive.suite,archive.report]).size===3);
 const cb=u.callback;
 insist(cb.tests===16&&cb.scope==='synthetic'&&cb.controlHz===120&&cb.solverHz===1200&&cb.credit===0&&cb.admitted===0&&
   [cb.program,cb.receiver,cb.suite,cb.report].every(valid)&&new Set([cb.program,cb.receiver,cb.suite,cb.report]).size===4);
 const rows=Object.values(c.tasks),seeds=new Set(),audit=[];
 for(const [key,q] of Object.entries(c.tasks)){
   const batch=w.plan[key],group=d.policies.production.groups[key],added=group.records.filter(z=>z.stage==='added');
   insist(same(q,group.stats.added)&&Object.values(group.stats.pending).every(v=>v===0)&&
    q.fit+q.dev===batch.retained+batch.fit+batch.dev&&q.pairs===batch.priorPairs+batch.pairs&&
    added.length===q.fit+q.dev&&added.filter(z=>z.split==='fit').length===q.fit&&
    added.filter(z=>z.split==='dev').length===q.dev&&sum(added,'frames')===q.pairs);
   for(const z of added){
     insist(!seeds.has(z.seed)&&nat(z.seed)&&z.missing===0&&z.frames===z.admission.frames&&z.admission.psnr>=24&&
       z.admission.ssim>=.85&&[z.review,z.pair,z.execution,z.admission.proof].every(valid));
     seeds.add(z.seed);audit.push([key,z.seed,z.review,z.pair,z.admission.proof]);
   }
 }
 insist(seeds.size===c.added+c.prior&&['fit','dev','pairs'].every(k=>sum(rows,k)===c[k]));
 audit.sort((a,b)=>a[0]===b[0]?a[1]-b[1]:a[0]<b[0]?-1:1);
 await Promise.all([checksum(v),compareDigest(audit,c.proof)]);
}
async function nativeCheck(d){
 const v=d.sopNative,w=v.rendering,plans=Object.values(w.plan),line=d.sop.plants.C69;
 insist(v.schema==='ominilab.sop.native/1'&&v.at<=d.stamp.at&&v.proof===d.sources.sopNative&&valid(v.proof)&&
    !v.issued&&!v.credit&&!v.formal&&valid(v.reader)&&w.credit===0&&w.partial===4&&w.priority==='low_priority'&&
    w.asOf<=v.at&&[w.queue,w.preflight,w.cutover,w.request,...w.devices].every(valid)&&
    w.devices.length<=4&&w.devices.length===new Set(w.devices).size&&plans.length===3&&
    sum(plans,'retained')===9&&sum(plans,'priorPairs')===27372&&sum(plans,'fit')===20&&sum(plans,'dev')===4&&sum(plans,'pairs')===142589);
 const prior=Object.values(v.policies);
 insist(prior.length===3&&prior.every(t=>t.registration===line.tasks.find(q=>q.key===t.task).registration&&
    methods.includes(t.method)&&nat(t.n)&&t.n>0&&t.n<=20&&t.at<=v.at&&[t.request,t.registration,t.source].every(valid)&&
    (t.start===null?t.spec===null&&t.launch===null:valid(t.start)&&valid(t.spec)&&Date.parse(t.launch)>=Date.parse(t.at)&&
       Date.parse(t.launch)<=Date.parse(v.at))&&(!t.returnProof? t.phase===(t.start?'started':'requested'):
       valid(t.returnProof)&&['interrupted','returned'].includes(t.phase))&&t.credit===0&&
    !d.sopRuns.events.some(j=>j.plant==='C69'&&j.key===t.task&&j.method===t.method&&j.n===t.n)));
 for(const [key,batch] of Object.entries(w.plan)){
    const stats=d.policies.production.groups[key].stats;
    insist(Object.values(batch).every(nat)&&batch.retained<=stats.added.fit+stats.added.dev&&batch.priorPairs<=stats.added.pairs);
 }
 await checksum(v);
}
async function segmentsCheck(d){
 const z=d.sopSegments;
 insist(z.schema==='ominilab.sop.segments/1'&&z.work===d.sop.proof&&z.flow===d.sopPortfolio.proof&&
   valid(z.reader)&&valid(z.proof)&&z.proof===d.sources.sopSegments&&z.admitted===0&&z.whole===0&&
   Object.keys(z.plants).length===2);
 for(const id of Object.keys(plans)){
  const w=z.plants[id],g=d.sop.plants[id],iod=id==='FC35',t=d.policies.transition.by[id].build,
    attached=d.sopPortfolio.lanes[g.related].policy,rows=w.groups.flatMap(x=>x[1]),
    steps=new Map(w.steps.map(a=>[a[0],a])),keys=g.tasks.map(v=>v.key);
  insist(w.plant===id&&w.source===t.receipt&&w.program===t.planned&&w.independent===d.sopTrials.proof&&
    [w.source,w.program,w.protocol,w.archive,w.inventory,w.sampler].every(valid)&&
    w.actionRows===steps.size&&steps.size===(iod?121:100)&&w.expanded===rows.length&&w.expanded===new Set(rows).size&&
    w.expanded===w.actionRows+w.moves&&w.moves===(iod?0:28)&&w.spans===w.groups.length&&w.spans===(iod?64:12)&&
    same(rows.filter(i=>!i.endsWith('.move')),w.steps.map(t=>t[0]))&&w.steps.every(t=>t.length===5&&t[1]&&t[2]&&
       ['robot_mobile','state','instrument_api'].includes(t[3]))&&w.matched===w.steps.filter(t=>t[4]!==null).length&&
    w.matched===(iod?117:0)&&w.unmatched+w.drift.length+w.matched===w.actionRows&&w.drift.length===(iod?4:0)&&
    w.drift.every(a=>steps.get(a.row)[1]===a.current&&steps.get(a.row)[2]===a.skill&&!steps.get(a.row)[4])&&
    same(w.external,iod?[]:['A0'])&&same(w.standins.map(a=>a.row),iod?[]:['s50'])&&w.posted===0&&w.cutoutApproved===0&&
    w.window===8&&w.actionHz===120&&w.pairHz===30&&w.channels===(iod?26:208)&&
    same(Object.keys(w.by).sort(),[...keys].sort())&&sum(w.extra,'count')+sum(Object.values(w.by),'programRows')===w.expanded);
  w.extra.forEach(z=>{
    const [k,rows]=w.groups[z.segment-1];
    insist(!keys.includes(k)&&k===z.key&&z.first===rows[0]&&z.last===rows.at(-1)&&z.count===rows.length);
  });
  g.tasks.forEach((v,i)=>{
    const a=w.by[v.key],here=w.groups.flatMap(([key],j)=>key===v.key?[j+1]:[]),
      local=here.flatMap(n=>w.groups[n-1][1]),bare=local.filter(t=>steps.has(t));
    insist(valid(a.manifest)&&valid(a.control)&&a.order===attached[i].order&&
       [a.approaches,a.programRows,a.trajectories,a.fitPairs,a.devPairs,a.fitWindows,a.devWindows,a.aligned,a.draws,a.context].every(nat)&&
       a.trajectories===v.fit+v.dev&&a.draws===v.draws&&a.fitPairs+a.devPairs===v.observations&&
       a.fitPairs-7*v.fit===a.fitWindows&&a.devPairs-7*v.dev===a.devWindows&&
       a.origin===v.entry[0].station&&a.start===a.rows[0]&&a.end===a.rows.at(-1)&&a.rows.length===a.count&&
       a.count===sum(v.entry,'length')&&a.separate===w.external.includes(v.key)&&same(here,a.segments)&&
       a.programRows===local.length&&a.approaches===local.length-bare.length&&
       (a.separate?!local.length&&a.count===44:same(bare.filter(t=>a.rows.includes(t)),a.rows)&&
        a.operation===steps.get(a.start)[1]&&a.context===bare.length-a.count)&&
       a.aligned===a.rows.filter(i=>steps.get(i)?.[4]).length&&
       (iod||v.key!=='A4'||a.origin!==a.operation&&same([a.origin,a.operation],d.policies.plants[id].tasks.find(t=>t.k===v.key).route.stations)));
  });
 }
 await checksum(z);
}
async function portfolioCheck(d){
 const v=d.sopPortfolio,lanes=Object.values(v.lanes),rows=lanes.flatMap(l=>l.rows);
 insist(v.schema==='ominilab.sop.portfolio/1'&&v.proof===d.sources.sopPortfolio&&valid(v.proof)&&
  /^[0-9a-f]{40}$/.test(v.core)&&v.ledger===d.sop.official.book&&v.dispatch===false&&v.trainingAdmitted===false&&
  v.formal===false&&v.approved===0&&v.tasks===59&&v.files===729&&v.policies===20&&lanes.length===7&&
  [v.reader,v.source,...Object.values(v.programs),...Object.values(v.archive),...Object.values(v.pins)].every(valid)&&
  ['sop','sopRuns','sopTrials','sopGrades'].every(k=>v.links[k]===d[k].proof)&&
  rows.length===v.tasks&&new Set(rows.map(x=>x.task)).size===59&&sum(rows,'files')===v.files&&
  v.matched===rows.filter(x=>x.same).length&&v.planned===rows.filter(x=>x.planned).length&&
  v.segments===sum(rows,'planned')&&v.intake===rows.filter(x=>x.segments).length&&v.attached===sum(rows,'segments')&&
  v.planned===21&&v.segments===125&&v.intake===14&&v.attached===84);
 for(const key of d.order){
   const w=v.lanes[key],line=d.lines[key],g=Object.values(d.sop.plants).find(g=>g.related===key),tasks=line.tasks;
   insist(w.lane===key&&valid(w.work)&&w.plant===(g?.id||null)&&w.approved===0&&w.handoffs===tasks.length-2&&
     w.rows.length===tasks.length&&w.matched===w.rows.filter(x=>x.same).length&&
     same(w.policy.map(y=>y.task),g?g.tasks.map(b=>b.key):[])&&w.policy.every(y=>valid(y.order)));
   w.rows.forEach((x,i)=>{
     const task=tasks[i?i-1:tasks.length-1],stage=i?5:7,cell=line.stages[stage].by[task.t];
     insist(x.task===task.t&&x.stage===stage&&x.public===task.versions.public_input&&x.receipt===cell.receipt&&
       x.open===cell.open&&x.files===task.files&&x.same===(x.prior===x.public)&&nat(x.planned)&&nat(x.segments)&&
       nat(x.blockers)&&x.blockers>0&&[x.public,x.prior,x.config,x.tickets,x.entry].every(valid)&&
       (x.segments?x.archive==='INTAKE_ONLY'&&x.segments===x.planned:x.archive==='WHOLE_ONLY'));
   });
 }
 await checksum(v);
}
async function recoveryCheck(d){
 const x=d.sopRecovery,s=d.sopLearning,r=d.sopRuns,c=d.policies.preparation.cabinet.cameras.progress,b=x.batch;
 const h=b.history,unclaimed=!!h&&b.claimed===false;
 insist(x.schema===(h?'ominilab.sop.recovery/2':'ominilab.sop.recovery/1')&&valid(x.reader)&&x.reader!==x.proof&&
   x.proof===d.sources.sopRecovery&&x.learning===s.proof&&x.execution===r.proof&&x.camera===c.proof&&
   x.official===0&&x.whole===0&&x.credit===0&&x.fits.length===2&&b.plan===c.resumption&&
   [b.package,b.submission,b.plan,b.update].every(valid)&&b.at<=d.stamp.at&&b.file===b.at.replaceAll(':','')+'.json'&&
   ['SUBMITTING','QUEUED','PENDING','CREATING','STARTING','RUNNING','SUCCEEDED','COMPLETED','FAILED','STOPPED','CANCELLED'].includes(b.status)&&b.cameras.length===2);
 insist(!!h===!!c.preempted);
 if(h){
   const p=h.second;
   insist(typeof b.claimed==='boolean'&&b.claimed===c.claimed&&b.at<=c.at&&['at','status','file','update'].every(v=>b[v]===c.allocation[v])&&
     (unclaimed||!['SUBMITTING','QUEUED','PENDING','CREATING','STARTING'].includes(b.status)));
   insist(same(h,c.preempted)&&h.order===b.plan&&h.pairs===24576&&h.total===45056&&h.reused===0&&
     p.interrupted.length===2&&Object.keys(h.attempts).length===2&&
     [h.source,h.preempted,p.release,p.order,p.operation,p.stop].every(valid)&&
     new Set([h.source,p.release,b.package]).size===3&&h.preempted!==p.stop&&p.order!==b.plan);
 }
 const branches=new Set();
 for(const [i,z] of b.cameras.entries()){
   const row=c.rows.find(t=>t.seed===z.seed),e=row?.continuation;
   insist(e&&z.slot===i&&z.seed===[10025,10021][i]&&valid(z.prior)&&z.claim===e.claim&&
     z.prior===e.previous&&z.planned===row.goal&&row.slot===i&&e.plan===b.plan&&!!row.checked===!!e.finished&&
     z.oldPieces===(i?0:10)&&z.oldReused===0);
   if(unclaimed)insist(z.claim===null&&z.physical===null&&row.archived===0&&row.pieces===0&&row.proof===null&&row.checked===null&&e.finished===null);
   else insist(valid(z.claim)&&valid(z.physical)&&!branches.has(z.physical));
   if(h){
     const prev=h.second.interrupted[i];
     insist(z.preemptedPieces===6&&z.discardedPairs===2048*(z.oldPieces+z.preemptedPieces)&&
       h.attempts[z.seed]===z.previous&&prev.claim===z.calibration&&prev.pairs===0&&prev.seed===z.seed&&prev.slot===i&&
       [z.previous,z.calibration].every(valid)&&new Set([z.prior,z.claim,z.previous,z.calibration]).size===4);
   }
   branches.add(z.physical);
 }
 insist(sum(b.cameras,'planned')===48641&&(!h||sum(b.cameras,'discardedPairs')===h.total));
 for(const [i,z] of x.fits.entries()){
   const t=s.tasks[z.task],a=t?.receipts.train;
   insist(z.task===['A12_weigh_CA','A12_weigh_MnOAc'][i]&&a&&z.receipt===a.proof&&z.order===a.intent&&z.spec===t.spec&&
    z.fit===t.paired.fit&&z.development===t.paired.dev&&z.exit===137&&z.reused===(i===0)&&
    z.fromStep===(i?3400:8000)&&z.steps===8000&&(i||z.retained===z.weights.dp)&&
    [z.old,z.recovery,z.payload,z.retained,z.archive].every(valid)&&
    a.issued<=z.at&&z.at<=z.start&&z.start<=z.finished&&z.finished<=a.returned&&
    methods.every(m=>z.weights[m]===t.arms[m].weights&&t.arms[m].step===z.steps));
 }
 const stopped=r.events.filter(t=>t.phase==='interrupted'),checked=new Set(d.sopGrades.rows.map(t=>t.intent));
 insist(stopped.length===x.interrupted.length);
 for(const [i,z] of x.interrupted.entries()){
   const t=stopped[i];
   insist(t.intent===z.intent&&z.start===t.start&&!checked.has(z.intent)&&!t.result&&z.credit===0&&
     Number.isSafeInteger(z.code)&&z.code!==0&&t.at<=z.ended&&z.ended<=d.stamp.at);
   if(z.proof===null)insist(z.reason==='unfinished'&&z.fileCount===0&&z.reader===null&&z.checked===null);
   else insist(t.plant==='FC35'&&[z.reader,z.proof,z.start].every(valid)&&z.ended<=z.checked&&z.checked<=d.stamp.at&&
     nat(z.fileCount)&&z.fileCount>0&&(z.reason==='no_result'||z.reason==='frame_timeout'&&t.key==='A4'&&methods.includes(t.method)));
   checked.add(t.intent);
 }
 await checksum(x);
}
async function check(d) {
 const {sop:s,policies:p,stamp:t}=d,o=s.official;
 insist(d.schema==='long-eval/1'&&s.schema==='ominilab.sop.f4/1'&&s.at===t.at&&Number.isFinite(Date.parse(s.at))&&
  s.transferred===0&&s.automaticDispatch===false&&s.proof===d.sources.sop&&s.policy===d.sources.activeCoverage&&
  s.policy===p.handoff.proof&&s.transition===p.transition.proof&&[s.proof,s.program,s.policy,s.transition,o.book,o.rules,o.reader].every(valid)&&
  o.rules===t.table&&o.head===t.head&&o.reader===t.reader&&o.book===d.sources.ledger&&
  o.lines===7&&d.order.length===7&&new Set(d.order).size===7&&d.order.every(k=>/^[A-Z0-9]+$/.test(k))&&
  o.tasks===59&&o.checks===524&&o.checks===d.totals.needed&&o.received===d.totals.receipts&&
  same(Object.keys(s.plants).sort(),['C69','FC35'])&&d.stages.length===10&&d.stages.every((v,i)=>v.n===i+1&&same(v.after,graph[i]))&&
  s.phases.length===6&&s.phases.every((q,i)=>q.id===ops[i]&&q.stage===[5,5,5,7,7,9][i]&&q.ordinal===i+1));
 const all=d.order.map(k=>d.lines[k]),cells=all.flatMap(r=>d.stages.map(q=>r.stages[q.n]));
 insist(new Set(all.flatMap(l=>l.tasks.map(q=>q.t))).size===o.tasks&&cells.length===70&&sum(cells,'valid')===o.received&&
  sum(cells,'needed')===o.checks&&cells.every(v=>nat(v.valid)&&v.valid<=v.needed&&Object.keys(v.by).length===v.needed));
 for(const [k,[linked,total]] of Object.entries(plans)){
  const g=s.plants[k],b=p.plants[k],h=p.handoff.current[k],t=p.transition.by[k],rows=g.tasks;
  insist(g.id===k&&g.related===linked&&g.label===b.label&&g.program===b.scenes.version&&rows.length===total&&
   g.weights.dp!==g.weights.flow&&methods.every(m=>valid(g.weights[m])&&g.weights[m]===b.study.weights[m]&&g.weights[m]===t.models[m])&&
   g.modelReceipt===b.study.training&&g.steps===b.study.steps&&g.steps*b.study.batch===g.draws&&g.draws===40000&&
   g.registered===b.batch.origins&&g.admitted===b.batch.admitted&&g.ready===h.ready&&g.outstanding.length+g.closed===total&&
   g.ready===!g.outstanding.length&&same(g.outstanding,rows.filter(q=>!q.done).map(q=>q.key))&&g.mapped===rows.filter(q=>q.scenes.length).length&&
   ['draws','observations','fit','dev'].every(a=>sum(rows,a)===g[a])&&g.closed===h.closed&&g.measured===h.valid&&g.gaps===h.gaps&&g.pending===h.pending&&
   g.captures===t.captures&&g.mixed===t.mixed&&g.evaluated===t.valid&&[g.mixed,g.captures,g.evaluated].every(nat)&&
   (g.ready||(!g.captures&&!g.mixed&&!g.evaluated&&!g.admitted))&&(!g.mixed||g.captures>=10)&&(!g.evaluated||g.mixed===2)&&
   same([b.batch.fit,b.batch.dev,b.batch.count],[8,2,8])&&same(t.curriculum.map(v=>[v.subtask,v.full]),[[40000,0],[28000,12000],[12000,28000]]));
  const lane=d.lines[linked],work=lane.stages[5];
  const official=lane.tasks.filter(v=>Object.hasOwn(work.by,v.t));
  insist(g.scientific.length===work.needed&&official.length===work.needed&&g.scientific.every((v,i)=>{
   const t=official[i];return v.key===t.t&&v.name===t.name&&v.native===t.native.length&&v.offline===!!t.seed0&&
     v.prior===t.observed.length&&v.received===(work.by[t.t].receipt==='valid')&&v.simple===t.entry;
  }));
  const arms=rows.flatMap(r=>methods.map(m=>r.methods[m]));
  insist(sum(arms,'scored')===g.measured&&sum(arms,'missing')===g.gaps&&sum(arms,'waiting')===g.pending);
  for(const [i,r] of rows.entries()){
   const orig=b.tasks[i],x=h.by[r.key],j=b.study.tasks[r.key],u=r.supplement;
   insist(/^[a-zA-Z0-9_]+$/.test(r.key)&&r.key===orig.k&&r.name===orig.title&&r.entry.length===orig.route.segments&&valid(r.route)&&
    same(r.scenes,b.scenes.cells.filter(c=>c.tasks.includes(r.key)).map(c=>c.key))&&
    r.entry.every(e=>e.first&&nat(e.length)&&e.length>0&&orig.route.stations.includes(e.station))&&
    r.fit===j.train&&['dev','observations','draws'].every(a=>r[a]===j[a]&&nat(r[a]))&&
    r.registration===x.registration&&r.state===x.state&&r.done===(x.state==='closed')&&r.next===next(r)&&
    (!u||k==='C69'&&[u.fit,u.dev,u.pairs,u.pending].every(nat)&&valid(u.proof)&&methods.every(m=>nat(u.models[m]))));
   if(u?.kind==='setup')insist(u.proof===p.setupStudy.optimization.proof&&u.verified===p.setupStudy.trained&&u.pairs===p.setupStudy.frames);
   for(const m of methods){
    const a=r.methods[m];
    insist([a.wins,a.scored,a.missing,a.waiting].every(nat)&&a.wins<=a.scored&&a.rate===(a.scored?a.wins/a.scored:null)&&
     ['wins','scored','missing','waiting','rate','done'].every(f=>a[f]===x.methods[m][f])&&(!a.done||[8,18,20].includes(a.scored)&&!a.missing&&!a.waiting));
   }
   insist(r.done===methods.every(m=>r.methods[m].done));
  }
 }
 const receipt=d.sopRuns;
 insist(receipt.schema==='ominilab.sop.runs/1'&&valid(receipt.proof)&&receipt.proof===d.sources.sopRuns&&
   receipt.formal===0&&receipt.credit===0&&receipt.tests.route===11&&receipt.tests.blocked===41&&valid(receipt.tests.proof)&&
   Number.isFinite(Date.parse(receipt.at))&&Date.parse(receipt.at)<=Date.parse(s.at));
 for(const name of Object.keys(plans)){
   const f=receipt.fits[name],g=s.plants[name];
   insist(f.files===g.fit+g.dev&&f.fit===g.fit&&f.dev===g.dev&&f.pairs===g.observations&&f.devUsed===0&&
     f.draws===g.draws&&f.draws===40000&&nat(f.bytes)&&f.bytes>0&&valid(f.order)&&valid(f.receipt)&&f.checks===14&&
     methods.every(m=>f.steps[m]===g.steps&&f.models[m]===g.weights[m]));
 }
 const active=new Set();
 for(const e of receipt.events){
   const key=[e.plant,e.key,e.n,e.method].join('/');
   insist(Object.hasOwn(plans,e.plant)&&s.plants[e.plant].tasks.some(t=>t.key===e.key)&&
     !active.has(key)&&nat(e.n)&&e.n>0&&e.n<=100&&[...methods,'script'].includes(e.method)&&
     /^r[1-9][0-9]{0,4}$/.test(e.release)&&Date.parse(e.at)<=Date.parse(receipt.at)&&valid(e.intent)&&
     [e.start,e.process,e.result].every(t=>t===null||valid(t))&&
     ((e.phase==='sent'&&!e.start&&!e.process&&!e.result)||(e.phase==='started'&&e.start&&!e.process&&!e.result)||
      (e.phase==='checking'&&e.process&&!e.result)||(e.phase==='interrupted'&&e.process&&!e.result)||
      (e.phase==='returned'&&e.start&&e.process&&e.result)));
   active.add(key);
 }
 const marks=d.sopGrades,seen=new Set(),bound=new Set();
 insist(marks.schema==='ominilab.sop.grades/1'&&marks.execution===receipt.proof&&valid(marks.reader)&&
     valid(marks.proof)&&marks.proof===d.sources.sopGrades&&marks.credit===0&&marks.formal===0);
 for(const v of marks.rows){
   const j=receipt.events.find(e=>e.intent===v.intent);
   insist(j?.phase==='returned'&&v.returned===j.result&&v.source===j.start&&valid(v.evidence)&&valid(v.reader)&&
      v.scope===(j.method==='script'?'script':'policy')&&v.credit===0&&v.formal===0&&nat(v.files)&&v.files>=2&&
      (v.scope==='script'?v.checkpoint===null:valid(v.checkpoint))&&
      (['PASS','FAIL','NO_RESULT'].includes(v.state)||v.scope==='script'&&
        (v.state==='START_STATE_OUT_OF_BOUNDS'||v.state==='PREFIX_FAIL'&&j.plant==='FC35'&&j.key==='A3'))&&
      ((v.decisions===null&&v.views===null)||(nat(v.decisions)&&v.decisions*2===v.views))&&
      !seen.has(v.intent)&&!bound.has(v.evidence));
   seen.add(v.intent);bound.add(v.evidence);
 }
 await Promise.all([checksum(receipt),checksum(marks),trialCheck(d),missingCheck(d),activityCheck(d),cabinetBatchCheck(d),portfolioCheck(d),segmentsCheck(d),nativeCheck(d),learningCheck(d),handoffCheck(d),stoppingCheck(d),replicationCheck(d),readinessCheck(d),separationCheck(d),completionCheck(d),recoveryCheck(d)]);
 return d;
}
function draw(host,d,id,n){
 const s=d.sop,g=s.plants[id],r=visibleTasks(d,id),q=d.stages[n-1],l=d.lines[g.related],z=l.stages[n];
 const stageHref=(j,key=id)=>base+key+'/'+j;
 const policy=(i,key)=>page+'#policy/'+id+'/'+i+(key?'/'+encodeURIComponent(key):'');
 const ledger=(k=g.related)=>page+'#line/'+k+'/'+n;
 const nav=(i,title)=>`<a href="${stageHref(i)}" ${current(i===n)}><span>${pad(i)}</span> ${i===5?'<b class="se-wide-title">'+esc(title)+'</b><b class="se-short-title">子任务</b>':esc(title)}</a>`;
 const routes=d.sopSegments,prog=routes.plants[id],iod=id==='FC35',by=prog.by;
 const gaps=r.filter(v=>!v.scenes.length),frozen=r.length-g.closed,changed=v=>by[v.key].aligned!==by[v.key].count;
 const scope=iod?'4 行工位变更，需核查操作前后的衔接。':'历史拆分使用另一套编号，功能相近的场景仍需核对。';
 const stepMap=new Map(prog.steps.map(t=>[t[0],t]));
 const methodLabels={state:'状态',instrument_api:'仪器',robot_mobile:'机器人'};
 const extraNames={navigation:'导航',observation:'观测',transfer_standin:'状态替代',A5:'A5 · 仪器与状态'};
 const segmentLabel=k=>r.find(v=>v.key===k)?.name||extraNames[k]||k;
 const native=d.sopNative,cam=native.rendering,jobName=k=>esc(r.find(t=>t.key===k).name);
 const learn=d.sopLearning,study=iod?{}:learn.tasks;
 const phasesFit={reviewing:'复核样本',admitted:'已核准样本',loading:'读取训练数据',training:'训练中',trained:'待复算',replaying:'复算开发集',verified:'复算通过'};
 const recovery=d.sopRecovery,groupRuns=new Map(recovery.interrupted.map(z=>[z.intent,z]));
 const resumed=new Map(recovery.fits.map(x=>[x.task,x]));
 const trainReturn=(key,detail=false)=>{
   const z=resumed.get(key);
   if(!z)return '';
   if(detail)return '<p>原进程退出码 '+z.exit+' · <code>'+z.old+'</code></p><p>接续训练回执 <code>'+z.recovery+'</code></p>';
   return '<p class="se-recovered">'+(z.reused?'沿用已完成的 DP 权重，重新训练 Flow。':'旧任务的 3,400 步无完整权重。两模型都从头训练，DP 前 17 个记录点的损失与旧日志一致。')+'</p>';
 };
 const stock=d.policies.preparation.cabinet.cameras,progress=stock.progress;
 const statusBatch=({SUBMITTING:'申请中',QUEUED:'排队中',PENDING:'等待资源',CREATING:'准备节点',STARTING:'启动中',RUNNING:'运行中',SUCCEEDED:'已返回',COMPLETED:'已返回',FAILED:'失败',STOPPED:'停止',CANCELLED:'取消'})[recovery.batch.status];
 const interruptedBatch=['STOPPED','CANCELLED','FAILED'].includes(recovery.batch.status);
 const interruptions=recovery.batch.history,unclaimed=recovery.batch.claimed===false;
 const excluded=interruptions?interruptions.total:20480;
 const cb=d.sopCabinetBatch,cbStudy=d.sopLearning.tasks.A0;
 const cbLabel=cb.registration?'双模型已登记':cbStudy?phasesFit[cbStudy.phase]:'等待训练输入核验';
 const cbView=iod?'':`<section class="se-batch">
    <h4>取料柜 A0 · ${cbLabel}</h4>
    <p>共 ${fmt(stock.total)} 对双视角图像。原有 ${fmt(stock.earlier)} 对，补采 ${fmt(progress.ready)} 对。训练和开发按整条示教分开，${cb.excludedEvaluation} 个独立评测起点全部留出。</p>
    <div class="se-split">${['fit','dev'].map(k=>{
       const z=cb.groups[k];
       return `<div><b>${k==='fit'?'训练':'开发'} · ${z.records} 条</b>
       <span>${fmt(z.pairs)} 对图像</span>
       <small>${fmt(z.actions)} 个动作${z.selected===null?' · 窗口待核':' · '+fmt(z.selected)+(k==='fit'?' 个可抽样窗口':' 个复算窗口')}</small></div>`;
    }).join('')}</div>
    <p>每条示教保留一个末帧。输入核验后，训练可用窗口为图像对数减 8，开发每 4 个窗口取一个。</p>
    <details class="se-batch-list se-accepted"><summary>查看全部 ${cb.proofs.length} 条示教及用途</summary><ol>${cb.proofs.map(x=>
      `<li data-record="${x.seed}"><b>${x.seed}</b><span>${x.role==='fit'?'训练':'开发'} · ${x.source==='prior'?'原有':'补采'}</span>
      <span>${fmt(x.frames)} 对图像</span><span>${x.used===null?'窗口待核':fmt(x.used)+(x.role==='fit'?' 可抽样':' 复算')}</span></li>`).join('')}</ol>
       <p>从第 05 步的执行回执可核对每条记录的原生轨迹、双视角凭证、输入与训练划分。</p>
    </details>
    <details class="se-batch-list se-excluded"><summary>其余 ${cb.excluded.length} 条为何未入选</summary>
      <p>原生失败 10 条，缺测 1 条。另有 2 条执行成功，速度信号未通过检查。以下记录都没有用于训练和开发。</p>
      <ol>${cb.excluded.map(x=>`<li data-excluded="${x.seed}"><b>${x.seed}</b><span>原${x.role==='fit'?'训练':'开发'}组</span><span>${{FAIL:'原生失败',PASS:'原生成功',NO_RESULT:'原生缺测'}[x.native]}</span><span>${x.reason==='speed'?'速度信号不合格':'不采样'}</span></li>`).join('')}</ol>
      ${cb.recovery?'<p>加载器首次启动时无法读取系统随机设备。修复后从同一工单重新核验，未增加试次。</p>':''}
    </details></section>`;
 const supply=iod?'':'<details class="se-stock"><summary>取料柜 · '+cb.proofs.length+' 条已核 · '+fmt(stock.total)+' 对图像</summary>'+cbView+
   '<p>其中两条补采任务因资源回收重新开始，已排除旧进程的 '+fmt(excluded)+' 对图像。</p>'+
   recovery.batch.cameras.map(v=>{
     const z=progress.rows.find(row=>row.seed===v.seed),status=z.checked?z.checked.ok?'回读合格':'核验失败':z.archived===z.goal?'待整条回读':interruptedBatch?'中断前归档':unclaimed?'等待节点':'已归档';
     return '<div data-seed="'+z.seed+'"><b>'+z.seed+' · '+(z.split==='training'?'训练':'开发')+'</b><progress max="'+z.goal+'" value="'+z.archived+'" aria-label="轨迹 '+z.seed+' 双视角归档"></progress><span>'+status+' '+fmt(z.archived)+' / '+fmt(z.goal)+' 对</span></div>';
   }).join('')+
   (interruptions?'<details class="se-attempts"><summary>查看中断记录与排除原因</summary>'+
    '<p>原节点留下 '+fmt(excluded-interruptions.pairs)+' 对。第一次补采因资源回收中断，两条轨迹各留下 '+fmt(interruptions.pairs/2)+' 对。第二次在校准时中断，尚未采集图像。以上片段均不计入训练和开发。</p>'+
    recovery.batch.cameras.map(x=>'<p>轨迹 '+x.seed+' · 排除 '+fmt(x.discardedPairs)+' 对 · 复用 0 对</p>').join('')+
    '<p>两次作业停止回执</p><code>'+esc(interruptions.preempted)+'</code><code>'+esc(interruptions.second.stop)+'</code></details>':'')+
   '<p>归档截至 '+progress.at.slice(5,16).replace('T',' ')+' UTC。接续作业于 '+recovery.batch.at.slice(5,16).replace('T',' ')+' UTC 确认为'+statusBatch+'。'+(interruptedBatch?'未完成轨迹须从头补采，不能拼接两次会话的图像。':'仅整条回读合格后计入可训练数据。')+'</p></details>';
 const validation=x=>{
   if(!x.verified)return '';
   const fit=d.policies.specialists.groups[x.task]?.fit;
   if(!fit||fit.review!==x.verified)return '';
   const metrics=[['arm_mrad','手臂 · mrad'],['finger_mm','夹爪 · mm'],['wheel_rad_s','轮速 · rad/s']];
   return `<div class="se-errors"><b>开发集动作误差</b>
     <div><span>指标</span><span>DP</span><span>Flow</span><span>保持</span></div>
     ${metrics.map(([key,what])=>`<div><span>${what}</span>${[...methods,'hold'].map(m=>
       `<span>${(m==='hold'?fit.hold:fit.models[m].values)[key].toFixed(3)}</span>`).join('')}</div>`).join('')}
     <p>按 ${fmt(fit.devWindows)} 个窗口加权，误差越小越好。保持列为维持实测位置的对照。开发集不计入闭环成功率。</p></div>`;
 };
 const trainingPanel=iod?'':`<details class="se-learning">
   <summary>专项训练 · ${Object.keys(study).length} 项已接入 · ${Object.values(study).filter(v=>v.phase==='verified').length} 项通过复算</summary>
   ${Object.values(study).map(x=>`<article data-model="${esc(x.task)}">
     <header><b>${jobName(x.task)}</b><span>${phasesFit[x.phase]}</span></header>
     ${trainReturn(x.task)}
     ${x.paired?`<p>训练 ${x.paired.fit} 条 · 开发 ${x.paired.dev} 条 · 共 ${fmt(x.paired.pairs)} 对图像</p>`:''}
     ${methods.map(m=>{const z=x.arms[m],step=z?.step||0;return `<div class="se-optimizer"><b>${m==='dp'?'DP':'Flow'}</b>
       <progress value="${step}" max="8000" aria-label="${jobName(x.task)} ${m} 已记录训练步数"></progress>
       <span>${step?fmt(step)+' / 8,000 步':m==='flow'&&x.arms.dp?.step&&!x.arms.dp?.proof?'等待 DP':'待记录'}</span></div>`}).join('')}
     <details><summary>${x.verified?'查看开发集误差与训练凭证':'查看训练凭证'}</summary>${validation(x)}${trainReturn(x.task,true)}
       <p>来源为 ${esc(x.release.toUpperCase())} 的第 05 步工作单。每个模型独立优化 8,000 步，每 200 步记录一次损失。</p>
       ${x.paired?`<p>可用训练窗口 ${fmt(x.paired.fitWindows)} 个，复算开发窗口 ${fmt(x.paired.devWindows)} 个。</p>`:''}
       ${Object.entries(x.receipts).map(([id,z])=>`<p><b>${({review:'数据复核',train:'双模型训练',replay:'独立复算'})[id]}</b> · ${z.proof?'已返回':'已提交'} ${(z.returned||z.issued).slice(5,16).replace('T',' ')} UTC<br><code>${z.proof||z.intent}</code></p>`).join('')}
       ${methods.filter(m=>x.arms[m]?.step).map(m=>`<p>${m==='dp'?'DP':'Flow'} · 最新一段平均损失 ${(x.arms[m].lossMicro/1e6).toFixed(5)}<br>${x.arms[m].weights?'权重':'训练日志'} <code>${x.arms[m].weights||x.arms[m].trace}</code></p>`).join('')}
     </details></article>`).join('')}
   <p>记录截至 ${learn.at.replace('T',' ').replace('Z',' UTC')}。独立闭环成功率见下方子任务。</p></details>`;
 const states={requested:'等待启动',started:'已有启动记录',returned:'执行已返回',interrupted:'执行中断'};
 const observed=cam.devices.length+' / 4 个采集进程已登记';
 const workState=({not_started:'已提交',running:'采集中',queued:'排队中',succeeded:'采集进程已返回',completed:'采集进程已返回',interrupted:'中断',failed:'执行失败',stopped:'已停止'})[cam.stage]||'待复核';
 const verified=d.sopCompletion,up=verified.upstream,paired=verified.collection;
 const cameras=paired.switchCheck;
 const cal=d.sopSwitchStudy;
 const armName64=m=>m==='dp'?'DP':'Flow';
 const calLabel={queued:'已发单，等待设备或相机检查',started:'相机通过，已启动',returned:'已返回，待独立复核',interrupted:'执行中断，待核对'};
 const calCurrent=cal.pending?`${armName64(cal.pending.method)} #${cal.pending.n} ${calLabel[cal.pending.signal]}`:
   cal.next?`下一项为 ${armName64(cal.next.method)} #${cal.next.n}`:cal.complete?'两种策略已结算':'仍有缺测';
 const refusal=iod?'':`<details id="se-switch">
   <summary>${jobName('A7')} · 独立批次 · ${calCurrent}</summary>
   <section id="se-switch-study" aria-label="坩埚搬运独立批次">
    <strong>64 帧校准 · ${cal.rows.length} 次已复核</strong>
    <p>只在检查训练图像时回放每个采样点之前的 64 帧。两种策略沿用原权重、20 个起点和原有评分标准。新批次单独统计。</p>
    <div class="se-errors">
     <div><span>策略</span><span>成功 / 计分</span><span>缺测</span><span>复核点</span></div>
     ${methods.map(m=>{const q=cal.methods[m];return `<div data-study-method="${m}">
       <span>${armName64(m)}</span><span>${q.scored?q.wins+' / '+q.scored:'未计分'}</span>
       <span>${q.missing}</span><span>${q.finished?'停止':q.assessed+' / '+q.target}</span></div>`;}).join('')}
    </div>
    ${cal.rows.length?`<details><summary>逐次结果 · ${cal.comparable} 个可比起点</summary>
      ${cal.rows.map(t=>`<p>${armName64(t.method)} #${t.n} · ${({PASS:'成功',FAIL:'失败',NO_RESULT:'缺测'})[t.state]}${t.first?' · '+esc(t.first):''}
        ${t.frames?' · '+fmt(t.frames)+' 帧':''}</p>`).join('')}</details>`:''}
    <p>状态截至 ${esc(cal.at.replace('T',' ').replace('Z',' UTC'))}，未计入整链通过数。可用实验包在执行机查询最新进度。</p>
    <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-C69-pipeline.json calibration A7 status 1 dp</code>
   </section>
   <strong>原工单 · DP #1 启动前中断 · 3 / 8 张图像未达标</strong>
   <p>固定视角通过。切换机械臂后，下列 3 张图像未同时达到 PSNR ≥ 24 dB 和 SSIM ≥ 0.85。策略未启动，这张工作单不计入成功率。</p>
   <div class="se-errors" aria-label="双视角切换复核">
    <div><span>工步 / 视角</span><span>PSNR</span><span>SSIM</span><span>复核</span></div>
    ${cameras.rows.map(t=>`<div data-check="${t.passed?'pass':'refused'}"><span>${esc(t.row)} · ${t.view==='head'?'头部':'腕部'}</span>
     <span>${(t.psnrMicro/1e6).toFixed(2)}</span><span>${(t.ssimMicro/1e6).toFixed(3)}</span><span>${t.passed?'通过':'未达标'}</span></div>`).join('')}
   </div>
   <p>已对照训练轨迹的 4 组原图逐张复算。首次中断时间为 ${esc(cameras.at.replace('T',' ').replace('Z',' UTC'))}。</p>
   <p>图像复核凭证 <code>${cameras.receipt}</code></p>
   <h4>校准排查 · 仅训练图像</h4>
   <p>对照训练轨迹 ${d.sopSwitchHistory.seed}，在每个采样点前连续回放历史帧。表内两项指标分别取该组的最低值。</p>
   <div class="se-errors" aria-label="回放历史对图像的影响">
    <div><span>历史帧</span><span>PSNR</span><span>SSIM</span><span>通过</span></div>
    ${d.sopSwitchHistory.runs.map(z=>`<div data-history="${z.history}"><span>${z.history} 帧</span><span>${(z.minPsnrMicro/1e6).toFixed(2)}</span><span>${(z.minSsimMicro/1e6).toFixed(3)}</span><span>${z.passed} / 8</span></div>`).join('')}
   </div>
   <p>16 帧和 64 帧均通过图像检查。原工单仍在启动前中断，未使用独立评测起点。</p>
   <p>训练图像诊断凭证 <code>${d.sopSwitchHistory.receipt}</code></p>
  </details>`;
 const events=iod?'':`<details class="se-prior">
   <summary>双视角补采 · ${paired.prior+paired.added} / 33 条已核 · ${fmt(paired.pairs)} 对图像</summary>
   <p class="se-intake">新增训练 ${paired.fit} 条，开发 ${paired.dev} 条，缺帧 ${paired.missing}。每条均核对双视角、动作轨迹和数据划分。</p>
   <p>首批 9 条共 27,372 对。续采 ${paired.added} 条的进度见下表。4 条中断记录已排除。</p>
   <ol>${Object.entries(cam.plan).map(([key,t])=>{
      const batches=d.policies.production.groups[key].stats;
      return `<li><b>${jobName(key)}</b><span>计划训练 ${t.fit} 条 · 开发 ${t.dev} 条</span>
       <span>已核 ${fmt(batches.added.pairs-t.priorPairs)} / ${fmt(t.pairs)} 对</span></li>`;
    }).join('')}</ol>
   <p>以下三次评测由原生程序直接发起。SOP 只回读原始记录，结果须经独立复核后计分。</p>
   <ol>${Object.values(native.policies).map(t=>`<li><b>${jobName(t.task)}</b>
     <span>${t.method==='dp'?'DP':'Flow'} · 第 ${t.n} 次 · ${states[t.phase]}</span>
     <span>${t.launch?'启动':'提交'} ${(t.launch||t.at).slice(5,16).replace('T',' ')} UTC</span></li>`).join('')}</ol>
   <p>${workState}，${observed}。状态截至 ${esc(cam.asOf.replace('T',' ').replace('Z',' UTC'))}。仅统计通过完整回读的图像。</p>
  </details>`;
 const transition=d.sopHandoff,readiness=transition.plants[id],edges=readiness.boundaries;
 const {plants:stopLines,...stopSource}=d.sopStopping,stopLine=stopLines[id];
 const stopText=(key,m)=>{
   const x=stopLine.tasks[key].methods[m];
   const pct=v=>(v/10000).toLocaleString('zh-CN',{maximumFractionDigits:2})+'%';
   const reason={high:'达到高成功率停止条件',low:'达到低成功率停止条件',inconclusive:'20 次结算，未分层',
    continue:'下一检查点为第 '+x.target+' 次',missing:'20 次已结束，仍有缺测'};
   const main=x.replacement&&!x.finished?'本批复核至第 20 次':reason[x.decision];
   const extra=x.replacement?'第 '+x.gaps.join('、')+' 次缺测，须独立复测':x.lastLook!==null?
     '第 '+x.lastLook+' 次停止区间 '+pct(x.boundsPPM[0])+' – '+pct(x.boundsPPM[1]):'尚未到首次检查点';
   return `<div data-arm="${m}" data-gap="${x.replacement?'yes':'no'}"><b>${m==='dp'?'DP':'Flow'} · 已核 ${x.reviewed} 次</b>
     <span>${main}${x.remaining?'，还需核 '+x.remaining+' 次':''}</span>
     <small>${extra}</small></div>`;
 };
 const stopping=[5,6,9,10].includes(n)?`<details id="se-stops">
   <summary>停止规则与复测 · ${stopLine.gapTasks.length} 个任务受缺测影响</summary>
   <p>每种策略在第 8、18、20 次复核后判断能否停止。区间上限不超过 50% 或下限达到 80% 时提前停止。20 次无缺测即可结算。</p>
   <p>有缺测的策略须复核至第 20 次，原批次保留。要取得最终成功率，须另做独立复测。两批成绩分开统计。</p>
   <div class="se-facts">
    <div><b>${stopLine.openMethods} 组</b>仍在等结果的任务与策略组合</div>
    <div><b>${stopLine.gapMethods} 组</b>已出现缺测，需独立复测</div>
    <div><b>${stopLine.toReview} 次</b>距各组下次检查尚需复核</div>
   </div>
   <p>次数包含已发单、待核及尚未启动的试次，按当前批次计算。后续复测和脚本验证另计。</p>
   <label>选择要核对的任务　<select id="se-stop-pick">
    <option value="all">全部 ${r.length} 项</option>
    <option value="gaps">有缺测 ${stopLine.gapTasks.length} 项</option>
    <option value="open">未结算 ${r.length-stopLine.settled} 项</option>
    <option value="closed">已结算 ${stopLine.settled} 项</option>
   </select></label>
   <ol>${r.map(t=>`<li data-rate="${esc(t.key)}"><a href="${policy(3,t.key)}">${esc(t.name)} ↗</a>
     ${methods.map(m=>stopText(t.key,m)).join('')}</li>`).join('')}</ol>
   <p>原始试次、判定和缺测序号随执行回执导出。停止判断仅用于子任务，整链采集须等待本实验全部子任务结算。</p>
  </details>`:'';
 const handover=[6,7,9,10].includes(n)?`<details class="se-handoff"${n===6?' open':''}>
   <summary>子任务交接 · ${readiness.pairReady} / ${edges.length} 处两端策略已结算</summary>
   <p>按现行程序逐段检查。独立评测能核对前后任务的成绩，物理交接仍需连续运行验证。</p>
   <div class="se-facts">
    <div><b>${readiness.paired} / ${readiness.seeds}</b>登记种子可对照两种策略</div>
    <div><b>${fmt(readiness.training)} 条轨迹</b>子任务联合批次已回读</div>
    <div><b>${readiness.starts} 个整链起点</b>训练 8 · 开发 2 · 独立评测 8</div>
   </div>
   <div class="se-pick"><label>相邻程序段<select id="se-boundary">
     ${edges.map(e=>`<option value="${e.left}">${pad(e.left)} → ${pad(e.right)} · ${esc(e.end)} → ${esc(e.start)}</option>`).join('')}
   </select></label><div><button type="button" id="se-back">上一处</button><button type="button" id="se-forward">下一处</button></div></div>
   <div class="se-contact" aria-live="polite"></div>
   ${readiness.external.length?`<p>主程序外单列 · ${readiness.external.map(jobName).join('、')}。仍需独立结算，未计为相邻段。</p>`:''}
   <details class="se-by-seed"><summary>按同一登记种子比较 DP 与 Flow · ${r.length} 项</summary>
     <p>仅比较双方均有计分的种子。单侧有效结果仍计入该模型的成功率。缺测不计失败。同一种子不保证两次运行状态完全一致。</p>
     <div class="se-match-list">${r.map(v=>{
       const t=readiness.comparisons[v.key],c=t.outcomes;
       return `<article data-match="${esc(v.key)}"><b>${esc(v.name)}</b>
        <strong>${t.starts?t.pairs+' / '+t.starts+' 可对照':'未取得结果'}</strong>
        ${t.starts?`<span>都成功 ${c.both} · 仅 DP ${c.dp} · 仅 Flow ${c.flow} · 都失败 ${c.neither}</span>
        <small>有缺测 ${c.missing} · 仅一侧有结果 ${c.unpaired}</small>`:''}
        </article>`;
     }).join('')}</div>
   </details>
   <p>${readiness.screened} 项子任务评测起点分配已检查，与整链起点重叠 ${readiness.overlap} 项。${readiness.open.length?'还需 '+readiness.open.length+' 项完成双策略评测。':'需继续核对整链采集条件。'}</p>
  </details>`:'';
 const programDetail=`<details class="se-program"${[3,6,7].includes(n)?' open':''}>
   <summary>整链操作对照 · ${prog.spans} 段 · ${prog.expanded} 行</summary>
   <div class="se-facts">
    <div><b>${prog.actionRows} 行</b>主程序${prog.moves?'，另加 '+prog.moves+' 行移动':''}</div>
    <div><b>${prog.matched} / ${prog.actionRows} 行</b>与历史编号、工位和动作一致</div>
    <div><b>${prog.cutoutApproved} 项</b>已核准使用裁剪子场景</div>
   </div>
   <p>${iod?'程序包含导航和观测。需复核的工位变更如下。':'取料柜 A0 的 44 行独立执行，尚未接入本段。A5 单列，s50 用状态替代转移操作。'}</p>
   ${iod?`<ul class="se-drift">${prog.drift.map(a=>`<li><b>${esc(a.row)}</b> ${esc(a.before)} → ${esc(a.current)}</li>`).join('')}</ul>`:''}
   <div class="se-pick"><label>查看程序段<select id="se-program-list">
     ${prog.groups.map(([k,a],i)=>`<option value="${i}">${pad(i+1)} · ${esc(segmentLabel(k))} · ${esc(a[0])}</option>`).join('')}
   </select></label><div><button type="button" id="se-prev">上一段</button><button type="button" id="se-next">下一段</button></div></div>
   <div class="se-passage" aria-live="polite"></div>
   <p>此处展示采集器与策略执行器共用的程序。交接是否成功由连续运行记录判定。</p>
  </details>`;
 const tiles=['联合 '+fmt(g.fit)+' 训练 · '+fmt(g.dev)+' 开发','联合各 '+fmt(g.steps)+' 步',g.closed+' / '+r.length+' 已结算',
  g.admitted?g.captures+' / 10 条':g.ready?'待核准':'待 '+frozen+' 项结算',g.mixed?g.mixed+' / 2 阶段':'待连续采集',g.evaluated?g.evaluated+' 次计分':'待整链训练'];

 const stageHint={
  1:'核对实验顺序、起点与首个操作工位，逐项打开任务登记。',
  2:fmt(g.observations)+' 对双视角观测已进入联合训练与开发批次。可查看各任务的场景与工位。',
  3:'共 '+r.length+' 个策略子任务已登记入口。'+scope+' 已有 '+g.mapped+' 项可查看历史参考。',
  4:'独立闭环按成功数除以可计分试次计算。待核、缺测、脚本基线与开发误差另列。',
  5:g.ready?'子任务的双策略评测均已结算。':'按当前环节筛选下方子任务。所有子任务的两种策略都结算后，才可开始完整实验采集。',
  6:g.ready?'已收齐两种策略的结果，继续核查连续起点与采集授权。':'仍需 '+frozen+' 个子任务各自的两种策略结算记录。可按“未结算”筛选。',
  7:'连续采集计划为训练 8 条、开发 2 条。另留 8 个独立起点，两种策略各自从同组起点完整执行。',
  8:'对照同一次运行的动作、图像、物理状态与科学观测。分别检查缺测、失败和正式凭证。',
  9:'整链从独立初态连续执行。不得用分段成功率相乘来估算整链成绩。',
  10:'导出所选实验的全量工作单，含阶段依赖、原始记录索引和未结算项。正式数据集签收见七线总账。'
 };
 const phases=s.phases.map((b,i)=>`<a class="se-phase${b.stage===n?' se-active':''}" data-phase="${i+1}" href="${policy(i+1)}">
  <span>${esc(b.label)}<span aria-hidden="true"> ↗</span></span><strong>${tiles[i]}</strong></a>`).join('');
 const score=v=>`<strong>${v.scored?v.wins+' / '+v.scored:'未计分'}</strong><small>${[v.scored?(v.rate*100).toFixed(v.wins&&v.wins!==v.scored?1:0)+'%':'',v.waiting?v.waiting+' 待核':'',v.missing?v.missing+' 缺测':'',v.done?'已结算':''].filter(Boolean).join(' · ')}</small>`;
 const a=d.sopTrials,tracks=a.by[id],screens=id==='FC35'?a.screening:{},second=id==='FC35'?a.independent:null;
 const trialLabels={PASS:'成功',FAIL:'失败',NO_RESULT:'缺测'};
 const faults=d.sopMissing,signals=new Map(faults.rows.map(x=>[x.receipt,x]));
 const labelFor=x=>signals.has(x.receipt)?signalLabels[signals.get(x.receipt).signal]:x.reason;
 const logFor=x=>{
   const f=signals.get(x.receipt);
   return !f?'':`<p class="se-log-bound">原生日志 · ${signalLabels[f.signal]}${f.minimum?'。最后一条进度记录为 '+fmt(f.minimum)+' 次决策，实际总数未知。':'。'}该次不进入成功率分母。</p>
        <p>日志索引 <code>${f.logs}</code></p>`;
 };
 const replay=v=>{
  const t=tracks[v.key],f=screens[v.key],b=v.key==='A7'?second:null;
  const start=f?`<div class="se-checkpoint"><strong>起点筛选 · 已复核 ${f.reviewed} / ${f.registered}</strong>
     <progress max="${f.registered}" value="${f.reviewed}" aria-label="已复核脚本"></progress>
     <p>已启动 ${f.started} 次，${f.missing} 次缺测。可用起点 ${f.eligible} 个，其中脚本成功 ${f.passed} 次。全部复核后按登记顺序选取前 ${f.target} 个可用起点。</p></div>`:'';
  const again=d.sopRetest;
  const timeline=b?`<details class="se-retake"><summary>查看独立复测的 ${b.rows.length} 条启动记录</summary>
     <p>前 ${again.retained} 条由原生执行器发起。第 05 步后续已启动 ${again.issued} 条，复核 ${again.reviewed} 条。脚本用于验证起点，模型试次另计。</p>
     ${again.events.filter(x=>x.recovery).map(x=>`<p class="se-disk-recovered">脚本 ${pad(x.n)} 首次派发时磁盘空间不足，未启动仿真。恢复到 ${Math.floor(x.recovery.free/2**30)} GiB 后沿用原工单，只占用一个起点。</p>`).join('')}
     <ol>${b.rows.slice().reverse().map(t=>{
        const job=again.events.find(w=>w.n===t.n);
        const origin=job?'SOP · '+esc(job.release.toUpperCase()):'接入前';
        return `<li><b>脚本 ${pad(t.n)}</b><span>${origin}</span><span>${t.state?trialLabels[t.state]:'待复核'}</span>
          <time datetime="${esc(t.utc)}">${esc(t.utc.slice(5,16).replace('T',' '))} UTC</time></li>`;
     }).join('')}</ol>
     <p>第 05 步的执行回执含本批独立发单凭证。试次明细含同编号的启动与判定凭证。</p>
   </details>`:'';
  const independent=b?`<div class="se-checkpoint"><strong>独立复测 · 脚本已复核 ${b.reviewed} / ${b.total}</strong>
    <progress max="${b.total}" value="${b.reviewed}" aria-label="已复核独立脚本"></progress>
    <p>原批的启动缺测保留。另用 20 个新起点，已启动 ${b.rows.length} 次，脚本成功 ${b.passes} 次，缺测 ${b.missing} 次。两批成绩分开统计。</p>${timeline}</div>`:'';
  if(!t)return start+independent;
  const values=t.rows.map(q=>`<li data-outcome="${q.state}" data-kind="${q.method}">
      <b>${q.method==='dp'?'DP':'Flow'} · ${pad(q.n)}</b>
      <span>${trialLabels[q.state]}${labelFor(q)?' · '+esc(labelFor(q)):''}</span>
      <span>${q.decisions?fmt(q.decisions)+' 次决策':'无可计分结果'}</span>
      <details><summary>核对凭证</summary>
        ${logFor(q)}<p>起点指纹 <code>${q.startId}</code>${q.decisions?' · 双视角共 '+fmt(q.decisions*2)+' 帧':''}</p>
        <p>结果 <code>${q.receipt}</code></p><p>权重 <code>${t.models[q.method]}</code></p>
      </details></li>`).join('');
  return start+independent+`<details class="se-exams"><summary>独立评测 · ${t.rows.length} 条记录</summary>
    <div class="se-trial-tools"><label>筛选　<select aria-label="${esc(v.name)}的试次"><option value="all">全部试次</option><option value="dp">DP</option><option value="flow">Flow</option><option value="FAIL">失败</option><option value="NO_RESULT">缺测</option><option value="PASS">成功</option></select></label><span role="status">${t.rows.length} 条</span></div>
    <ol>${values}</ol><p>评测报告 <code>${t.report}</code></p></details>`;
 };
 const more=v=>{
  const a=v.supplement,extra=!a?'':`<p><b>专用批次</b>　已核 ${fmt(a.pairs)} 对图像，训练 ${a.fit} 条、开发 ${a.dev} 条。${a.pending?'待核 '+fmt(a.pending)+' 对。':''}${a.verified?'DP 和 Flow 已各复核 '+fmt(a.models.dp)+' 步。':'专用权重待复核。'}</p>`;
  const a0=by[v.key],pos=v.entry.map(t=>esc(t.first)+' · '+esc(t.station)+' · '+t.length+' 步').join('，');
  return `<div class="se-more"><p><b>登记起点</b>　${esc(a0.origin)}　<b>首个操作工位</b>　${esc(a0.operation)}</p>
    <p><b>入口明细</b>　${pos}</p>
    <p><b>当前程序</b>　${a0.separate?'整链外独立采集 · '+a0.count+' 行':'第 '+a0.segments.join('、')+' 段 · '+a0.count+' 行登记操作'+(a0.approaches?' · '+a0.approaches+' 行移动':'')+(a0.context?' · '+a0.context+' 行上下文':'')}</p>
    <p><b>历史子场景</b>　${a0.separate?'单独登记':a0.aligned+' / '+a0.count+' 行编号、工位与动作一致'}${v.scenes.length?'。参考 '+v.scenes.map(esc).join('、'):'。尚无功能对照'}</p>
    <p><b>联合批次</b>　训练 ${fmt(a0.fitPairs)} 对观测，开发 ${fmt(a0.devPairs)} 对。每种策略从 ${fmt(a0.fitWindows)} 个训练窗口抽取 ${fmt(v.draws)} 次，占 ${(100*v.draws/g.draws).toFixed(2)}%。</p>
    ${extra}${replay(v)}<div class="se-shortcuts">${s.phases.slice(0,3).map(b=>`<a href="${policy(b.ordinal,v.key)}">${esc(b.label)} ↗</a>`).join('')}</div></div>`;
 };
 const nextGroup=v=>v.done?'done':v.next==='train'?'fitting':['collect','starts'].includes(v.next)?'collection':'evaluation';
 const workGroups=[['collection','采集与起点'],['fitting','训练与复算'],['evaluation','闭环评测'],['done','已结算']]
  .map(([key,label])=>({key,label,count:r.filter(t=>nextGroup(t)===key).length}));
 const focus=n===5?`<div class="se-focus" role="group" aria-label="按当前环节筛选子任务">
  ${workGroups.map(({key,label,count})=>`<button type="button" data-focus="${key}" aria-pressed="false" aria-controls="se-records"${count?'':' disabled'}><span>${label}</span><b>${count}</b></button>`).join('')}
  </div><span id="se-found" class="se-sr" role="status">共 ${r.length} 项</span>`:'';
 const pendingText=v=>{
   if(n!==5||v.done)return '';
   if(!iod&&v.key==='A7')return '<small class="se-active-text">DP 第 1 次 · 视角复核未通过</small>';
   const learning=study[v.key],released=jobs.filter(j=>j.key===v.key&&!graded.has(j.intent)),requests=released.filter(j=>!groupRuns.get(j.intent)?.proof);
   if(v.next==='train'&&learning){
     const stage=learning.phase;
     const ticks=methods.map(m=>learning.arms[m]?.step||0);
     if(ticks.some(Boolean))return `<small class="se-active-text">DP ${fmt(ticks[0])} 步 · Flow ${fmt(ticks[1])} 步</small>`;
     return `<small class="se-active-text">${phasesFit[stage]}</small>`;
   }
   if(!requests.length)return released.length?'<small class="se-active-text">中断已核缺测 '+released.length+' 次'+(released.every(j=>groupRuns.get(j.intent)?.reason==='frame_timeout')?' · RTX 等待图像超时':'')+'</small>':'';
   const last=requests.at(-1);
   const method={dp:'DP',flow:'Flow',script:'脚本'}[last.method];
   return `<small class="se-active-text">${method} 第 ${last.n} 次 · ${positions.has(last.intent)?workLabels[positions.get(last.intent).signal]:statusText[last.phase]}${requests.length>1?' · 共 '+requests.length+' 条未复核':''}</small>`;
 };
 const row=(v,i)=>{
  const open=n===1||n===3&&(!v.scenes.length||iod&&changed(v));
  return `<div class="se-row" data-task="${esc(v.key)}">
   <div class="se-name"><button aria-expanded="${open}" aria-controls="se-more-${i}">${esc(v.name)}</button>
    <small>${esc(v.key)}${by[v.key].separate?' · 单独采集':n===3&&changed(v)?' · 待映射':''}</small>
    ${v.supplement?`<small class="se-extra-line">专用批次 · 训练 ${v.supplement.fit} / 开发 ${v.supplement.dev}${v.supplement.verified?' · 各 '+fmt(v.supplement.models.dp)+' 步':v.supplement.pending?' · 待核 '+fmt(v.supplement.pending)+' 对':study[v.key]?.paired?' · 数据已核准':' · 待复核'}</small>`:''}${pendingText(v)}</div>
   <a href="${policy(1,v.key)}" data-cell="联合训练 / 开发" aria-label="${esc(v.name)}联合采集，训练${v.fit}条开发${v.dev}条"><strong>${v.fit} / ${v.dev}</strong><small>${fmt(v.observations)} 对</small></a>
   <a href="${policy(2,v.key)}" data-cell="联合抽样" aria-label="${esc(v.name)}联合训练，抽样${v.draws}次"><strong>${fmt(v.draws)}</strong><small>${(100*v.draws/g.draws).toFixed(2)}%</small></a>
   ${methods.map((m,j)=>`<a href="${policy(3,v.key)}" data-cell="${j?'Flow':'DP'}"><span class="se-sr">${esc(v.name)} ${j?'Flow':'DP'} </span>${score(v.methods[m])}</a>`).join('')}
   ${ctrlVisible&&v.key===ctrlKey?`<button type="button" data-next="review" id="se-control-link" aria-controls="se-controls">${iod?'核对起点 ↑':'核对相机 ↑'}</button>`:!iod&&v.key==='A7'&&[5,9].includes(n)?'<button type="button" data-next="review" id="se-switch-link" aria-controls="se-switch">独立批次 ↑</button>':`<a data-next="${v.next}" href="${policy(({collect:1,train:2,starts:1})[v.next]||3,v.key)}">${v.next==='train'&&study[v.key]?phasesFit[study[v.key].phase]:move[v.next]} ↗</a>`}
   <div id="se-more-${i}" class="se-extra"${open?'':' hidden'}>${more(v)}</div>
  </div>`;
 };
 const related=[g.related,...d.order.filter(k=>k!==g.related)].map(k=>{
  const v=d.lines[k],j=v.stages[n];
  return `<a href="${ledger(k)}">${esc(v.name)} <b>${j.valid} / ${j.needed}</b> ↗</a>`;
 }).join('');
 const links=`<div class="se-toggle" aria-label="实验线">${Object.keys(plans).map(k=>`<a href="${stageHref(n,k)}"${current(id===k)}>${esc(s.plants[k].label)} <span>${k}</span></a>`).join('')}</div>`;
 const flow=d.sopPortfolio,unit=flow.lanes[g.related],count=unit.rows.length;
 const flowRows=[...unit.rows.slice(1),unit.rows[0]].map(t=>{
   const key=t.task.slice(t.task.lastIndexOf('-')+1),title=l.tasks.find(x=>x.t===t.task).name;
   return `<li><b>${esc(key)} · ${esc(title)}</b>
     <span>${t.files} 份输入 · ${t.same?'版本一致':'版本已变更'}</span>
     <span>${t.segments?'旧拆分 '+t.segments+' 段':'原计划用整场景'}</span>
     <span>${t.receipt==='valid'?'已签收':'第 '+pad(t.stage)+' 步待签收'}</span></li>`;
 }).join('');
 const project=`<details class="se-project"${n===3?' open':''}><summary>主仓流水线 · ${g.related} 已核 ${count} 题 · ${count-unit.matched} 题变更</summary>
   <div class="se-trial-tools"><span>公开输入 ${count} / ${count} 已核 · 策略任务 ${r.length} 项</span>
   <button type="button" id="se-flow-save">导出流水线工作单</button></div>
   <p class="se-source-check">主仓 ${esc(up.commit.slice(0,8))} · 已核对 ${up.subtasks} 题、${up.files} 份程序文件和 ${fmt(up.rows)} 条记录。原登记版本 ${esc(up.registered.slice(0,8))}。</p>
   <p>液位读取器通过 ${up.wet.tests} 项合成测试，其中 ${up.wet.paired} 项检查两台固定相机的读数。归档确认、中断记录和导航制动共 ${up.delivery.tests} 项测试通过。软件检查不计入实验成绩。</p>
   <details><summary>查看历史版本的软件测试</summary>
    <p>存储 ${up.storage.tests} 项，数据加载、液位和动作报警 ${up.checks.tests} 项，图像复用、监督执行与评分凭据 ${up.projection.tests} 项。</p>
    <p>物料量、时间窗和数值边界 ${up.chemistry.tests} 项，故障记录、回合进度、Sol-gel 接液半径与评测范围 ${up.capture.tests} 项。</p>
   </details>
   ${iod?`<p class="se-sample-check">碘钟采样接口已通过 ${up.callback.tests} 项合成测试。控制观测为 ${up.callback.controlHz} Hz，粒子记录须从求解器逐步取回，频率为 ${fmt(up.callback.solverHz)} Hz。接口测试不计入原生样本。</p>`:''}
   <p>${unit.matched===count?'本线旧清单均使用整场景。':'输入有变化的题需重新绑定起点与子场景。'}历史对照可用于查找场景。训练资格与科学题签收需逐项核验。</p>
   <ol>${flowRows}</ol>
   <p>七线共 ${flow.tasks} 题，${fmt(flow.files)} 份公开输入已核对，${flow.tasks-flow.matched} 题较旧清单变化。旧计划有 ${flow.planned} 题、${flow.segments} 段，其中 ${flow.intake} 题、${flow.attached} 段进入登记。主仓子场景获准训练 ${flow.approved} 题。</p>
   <p>工作单附带策略入口、输入摘要与验收凭证。导出不会启动实验。主仓版本 <code>${flow.core.slice(0,12)}</code></p>
   <p>工作单指纹 <code>${flow.proof}</code></p>
 </details>`;
 const science=`<details class="se-science"><summary>科学子任务 · ${g.scientific.length} 项 · 离线采样 / 简单仿真 / 真实仿真</summary>
   <p>下列为正式实验题，不与控制策略逐项换算。种子绑定和控制入口尚需独立验收。</p>
   <div class="se-sci" role="list">${g.scientific.map(v=>`<a role="listitem" href="${page}#line/${g.related}/5/${esc(v.key)}">
     <b>${esc(v.key.slice(-4))} · ${esc(v.name)} ↗</b>
     <span>离线 · ${v.offline?'种子 0 已绑定':'已核公共输入'}</span>
     <span>简单 · ${v.simple==='control'?'有控制入口':v.simple==='held'?'入口暂缓':'入口待核'}</span>
     <span>真实 · ${v.native?'已回读 '+v.native+' 局':v.prior?'仅历史 '+v.prior+' 局':'待收录'}</span></a>`).join('')}</div>
   </details>`;
 const run=d.sopRuns,fit=run.fits[id],jobs=run.events.filter(j=>j.plant===id);
 const grades={...d.sopGrades,rows:d.sopGrades.rows.filter(q=>jobs.some(j=>j.intent===q.intent))};
 const graded=new Map(grades.rows.map(q=>[q.intent,q]));
 const outcome={PASS:'通过',FAIL:'失败',NO_RESULT:'缺测',START_STATE_OUT_OF_BOUNDS:'起点超界',PREFIX_FAIL:'进入任务前失败'};
 const statusText={sent:'已发单 · 等待启动',started:'已有启动记录',checking:'核对返回记录',interrupted:'执行中断',returned:'已返回 · 待复核'};
 const stopped=jobs.filter(j=>j.phase==='interrupted'),confirmed=stopped.map(j=>groupRuns.get(j.intent)).filter(z=>z.proof);
 const obs=d.sopActivity,activity=obs.rows.filter(x=>x.plant===id);
 const orderOf=['returned','interrupted','decisions','device','prefix','native','calibrated','queued'];
 const word={calibrated:'已标定',queued:'待启动',native:'原生已启动',prefix:'仿真动作',device:'等 GPU',decisions:'模型决策',returned:'等待复核',interrupted:'中断待核'};
 const elapsed=(x,y)=>{const seconds=(Date.parse(y)-Date.parse(x))/1000;
  return seconds<60?seconds+' 秒':seconds<3600?Math.floor(seconds/60)+' 分':Math.floor(seconds/3600)+' 小时 '+Math.floor(seconds%3600/60)+' 分';};
 const clock=v=>esc(v.slice(5,16).replace('T',' '));
 const startup=paired.startup;
 const initDetail=!iod&&[5,9].includes(n)?`<details id="se-prestart">
   <summary>启动重试 · ${startup.affected} 个试次，${startup.retries} 次重试</summary>
   <p>已核对 ${startup.rows.length} 条 Sol-gel 原生启动记录。取料柜使用单独的相机登记。下表只列执行动作前留下重试日志的编号，同一编号仍按一次试次计算。</p>
   <ul class="se-boot">${startup.rows.filter(x=>x.logs.length).map(x=>{
     const traces=x.logs.filter(q=>q.guardStack).length,task=r.find(t=>t.key===x.key);
     return `<li data-resets="${x.logs.length}"><span>${esc(task.name)} · ${x.method==='dp'?'DP':'Flow'} #${x.n}</span>
       <b>${x.logs.length} 次重试</b><small>${traces?'检测到 '+traces+' 份初始化调用栈':'无初始化调用栈'}</small></li>`;
   }).join('')}</ul>
   <p>复核时间 ${clock(startup.at)} UTC。柠檬酸与乙酸锰称量已有 ${startup.assigned} 条独立 CPU 分配记录。硬件检查和重试均不增加模型成绩。</p>
 </details>`:'';
 const positions=new Map(activity.map(v=>[v.intent,v]));
 const groups=orderOf.map(key=>[key,activity.filter(v=>v.signal===key)]).filter(([,items])=>items.length);
 const activeLog=activity.length?`<details id="se-activity"><summary>未复核进度 · ${groups.map(([key,z])=>word[key]+' '+z.length).join(' · ')}</summary>
   <p>工单截止 ${clock(run.at)} UTC，日志采样于 ${clock(obs.at)} UTC。含独立复测脚本。决策数为日志中已打印的下界，计分以复核结果为准。</p>
   ${!iod&&startup.retries?`<p>已有 ${startup.affected} 个原生试次在执行动作前共重试 ${startup.retries} 次。可在「评测」查看对应编号。</p>`:''}
   <ol>${groups.map(([key,items])=>items.map(x=>{
     const task=r.find(v=>v.key===x.key),link=policy(x.method==='script'?1:3,x.key);
     const method=({dp:'DP',flow:'Flow',script:'脚本'})[x.method];
     return `<li data-signal="${key}">
       <div><a href="${link}">${esc(task.name)} ↗</a><small>${esc(x.key)} · ${x.retake?'独立复测 · ':''}${method} #${x.n}</small></div>
       <div><b>${workLabels[key]}</b><small>${x.lower?'至少 '+fmt(x.lower)+' 次决策':x.started?'原生启动 '+clock(x.started):x.start?'待核原生启动':'截至发单表已等 '+elapsed(x.sent,run.at)}</small></div>
       <div>${clock(x.sent)} 发单<small>${x.release.toUpperCase()}${x.started?' · 启动前 '+elapsed(x.sent,x.started):''}</small></div>
     </li>`;
   }).join('')).join('')}</ol>
   <p>启动前用时包含校验和排队。等待设备只按最近的原生日志标注。快照无法判断进程此刻是否仍在执行。</p>
  </details>`:'';
 const checkInfo=j=>{
   if(j.intent===cameras.intent)return '启动前中断<small>切换视角后 3 张图像未达标</small>';
   const z=groupRuns.get(j.intent);
   if(!z?.proof){const sample=positions.get(j.intent);return sample&&j.phase==='started'?workLabels[sample.signal]+(sample.lower?'<small>至少 '+fmt(sample.lower)+' 次决策</small>':''):statusText[j.phase];}
   return '中断 · 已核缺测<small>'+(z.reason==='frame_timeout'?'RTX 等待图像超时':'无可评分结果')+' · 退出码 '+z.code+'</small>';
 };
 const readState=j=>graded.has(j.intent)?'reviewed':groupRuns.get(j.intent)?.proof?'absent':
   j.phase==='sent'?'queued':j.phase==='started'?'started':'pending';
 const statesRun=[['queued','待启动'],['started','已启动'],['pending','待复核'],['reviewed','已复核'],['absent','中断已核']];
 const issueLog=`<details id="se-runlog"><summary>执行回执 · ${jobs.length} 条工作单指令 · ${jobs.filter(j=>j.result).length} 条已返回 · ${graded.size} 条已复核${stopped.length?' · 另有 '+confirmed.length+' / '+stopped.length+' 条中断已核缺测':''}</summary>
   <p>截至 ${esc(run.at.slice(0,19).replace('T',' '))} UTC，只列从 SOP 发出的指令。脚本验证起点，模型成绩按任务表的配对与停止规则统计。</p>
   <div class="se-workstates" role="group" aria-label="按工作单进度筛选">
   ${statesRun.map(([value,text])=>{
       const count=jobs.filter(v=>readState(v)===value).length;
       return `<button type="button" data-se-run="${value}" aria-pressed="false" aria-controls="se-work-list"${count?'':' disabled'}><span>${text}</span><strong>${count}</strong></button>`;
   }).join('')}</div>
   <div class="se-run-filter"><label>筛选记录　<select id="se-runs"><option value="all">全部记录</option><option value="wait">全部未复核</option>${statesRun.filter(([v])=>v!=='absent').map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}<option value="script">脚本复核</option><option value="policy">模型复核</option><option value="absent">中断且已核缺测</option><option value="problem">中断、失败与剔除</option></select></label><span role="status" id="se-runs-count">${jobs.length} 条</span></div>
   <ol id="se-work-list">${jobs.slice().reverse().map(j=>{
     const t=r.find(v=>v.key===j.key),label=({script:'脚本',dp:'DP',flow:'Flow'})[j.method];
     const v=graded.get(j.intent),detail=v?(v.scope==='script'?'脚本 · ':'模型 · ')+outcome[v.state]:checkInfo(j);
     const issue=j.phase==='interrupted'||(v&&v.state!=='PASS');
     return `<li data-workstate="${readState(j)}" data-review="${v?.scope||(groupRuns.get(j.intent)?.proof?'absent':'wait')}" data-problem="${issue?'yes':'no'}"><a href="${policy(j.method==='script'?1:3,t.key)}">${esc(t.name)} · ${label} #${j.n} ↗</a>
      <span class="${v||groupRuns.get(j.intent)?.proof?'se-grade':''}">${detail}${v?.decisions?'<small>'+fmt(v.decisions)+' 次决策 · '+fmt(v.views)+' 帧</small>':''}</span><time datetime="${esc(j.at)}">${esc(j.at.slice(5,16).replace('T',' '))} UTC</time></li>`;
   }).join('')}</ol>
   <p><strong>联合训练回读</strong>　${fmt(fit.files)} 条轨迹，${fmt(fit.pairs)} 对双视角观测。每个模型抽样 ${fmt(fit.draws)} 次，开发集误用 ${fit.devUsed} 次。</p>
   <p>训练回执 <code>${fit.receipt}</code></p>
   <p>派发记录 <code>${run.proof}</code></p>
   <button type="button" id="se-receipts">导出执行回执</button>
   ${n===5?`<details class="se-reader"><summary>核对快照之后的进度</summary>
   <p>在证据主机的项目目录，用本页导出的第 05 步工作单查询。输出分列已发布的六阶段结果和最新执行记录，只读，不会创建试次。</p>
   <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-${id}-05.json status</code></details>`:''}
  </details>`;
 const sep=d.sopSeparation,split=sep.plants[id],ctrl=d.sopControls.plants[id];
 const cameraStatus=ctrl.start?(ctrl.phase==='returned'?'已返回':'已启动，待复核'):ctrl.phase==='interrupted'?'复核中断，未启动':'等待重校，未启动';
 const ctrlKey=iod?'A4':ctrl.task;
 const ctrlVisible=[5,6,9,10].includes(n);
 const title=iod?'倾倒起点 · 已核 '+ctrl.reviewed+' / '+ctrl.total+'，合格 '+ctrl.eligible:
   '烧杯去皮 · DP 第 2 次'+cameraStatus;
 const entryNames={timing:'时序',base:'底座',bottle:'试剂瓶',destination:'目标烧杯',neighbor:'周围物品',clearance:'间距',grasps:'抓持'};
 const stateNames={queued:'已发单',started:'已开始',returned:'待复核',PASS:'脚本通过',FAIL:'脚本失败',NO_RESULT:'缺测',START_STATE_OUT_OF_BOUNDS:'起点越界'};
 const placementView=iod&&[5,6,9].includes(n)?(()=>{
   const study=d.policies.placementStudy,q=study.screen,dev=study.development;
   const open=q.pending.length,notStarted=q.registered-q.launched;
   const state=study.registration?(study.through?'已复核至第 '+study.through+' 对':'评测名单已冻结'):
     open?'还需复核 '+open+' 条脚本':q.needed?'合格起点不足':'可复核名单并冻结';
   return `<details id="se-placement">
   <summary>放瓶起点 · 已核 ${q.reviewed} / ${q.registered}，合格 ${q.eligible}</summary>
   <p class="se-place-note">A3 · ${esc(state)}</p>
   <div class="se-origins">
     <span><b>${q.launched} / ${q.registered}</b>脚本已启动</span>
     <span><b>${q.launched-q.reviewed} 条</b>启动后待复核</span>
     <span><b>${notStarted} 条</b>尚未启动</span>
   </div>
   <p>按编号选取最早的 ${q.minimum} 个合格起点，等全部脚本复核后冻结名单。起点合格时，脚本操作失败的样本也保留。</p>
   <div class="se-repeat-grid">
     <section><h4>独立脚本 · 已确定 ${q.secured} / ${q.minimum}</h4>
     <p>编号 1 至 ${q.prefix} 已连续复核。已确定的起点中，脚本通过 ${q.byVerdict.PASS||0} 条，失败 ${q.byVerdict.FAIL||0} 条。</p>
     ${open?`<small>待核编号　${q.pending.join('、')}</small>`:''}</section>
     <section><h4>开发对照 · 每种策略 ${dev.matched} 次</h4>
     <p>DP 通过 ${dev.passed.dp} 次，Flow 通过 ${dev.passed.flow} 次。每次核对 ${dev.decisions} 次决策、${dev.commands.toLocaleString('en-US')} 个控制时刻和 ${dev.images} 张图像。</p>
     <small>开发对照与脚本均不进入独立模型成功率。</small></section>
   </div>
   ${n===5?`<p>导出实验包后，在证据主机只读检查名单</p>
   <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-FC35-pipeline.json placement A3 status</code>`:''}
   </details>`;
 })():'';
 const repetition=iod&&[5,6,9].includes(n)?`<details id="se-repeat">
   <summary>独立复测 · 倾倒与混合</summary>
   <p>两项任务均有缺测。先保留原批次的所有结果，再独立验证新起点。原批次和复测各自统计，脚本成绩不进入模型成功率。距停止点的次数包含尚未启动的名额。</p>
   <div class="se-repeat-grid">${['A4','A7'].map(key=>{
     const q=stopLine.tasks[key],b=key==='A4'?ctrl:d.sopTrials.independent;
     const pending=methods.reduce((a,m)=>a+q.methods[m].remaining,0);
     const gaps=methods.reduce((a,m)=>a+q.methods[m].missing,0);
     const s=d.sopReplication.tasks[key];
     const units=methods.map(m=>{const t=s.methods[m];return (m==='dp'?'DP':'Flow')+' '+(t.scored?t.wins+'/'+t.scored:'未计分')+(t.missing?' · 缺测 '+t.missing:'');});
     const nextSteps={previous:'还需复核原批次',scripts:'还需核对 '+(b.total-b.reviewed)+' 条脚本',insufficient:'起点不足 20 个',handoff:'待封存起点',models:'待登记模型',pairs:'待成对复核'};
     const steps=s.blockers.filter(k=>k!=='handoff'||s.blockers.length===1);
     return `<section data-repeat="${key}"><h4>${key} · ${jobName(key)}</h4>
       <p><b>原批次</b>　缺测 ${gaps} 次 · ${pending?'距停止点还差 '+pending+' 次':'已到停止点'}</p>
       <p><b>独立脚本</b>　已核 ${b.reviewed} / ${b.total}，通过 ${b.passes} 次</p>
       <small>${key==='A4'?'起点合格 '+b.eligible+' 个，全部复核后按编号选前 '+b.required+' 个。':'20 个编号按登记顺序保留。'}</small>
       <p><b>独立模型</b>　${units.join(' · ')}</p>
       <small>${s.cut.pairs.length} 份配对回执 · ${s.support.length?'起点名单已齐':'待核对完整名单'}</small>
       <p class="se-repeat-wait">${s.complete?'独立复测已结算':steps.map(t=>nextSteps[t]).join('，')}</p>
     </section>`;
   }).join('')}</div>
   ${d.sopReplication.tasks.A4.terminal.map(v=>`<section class="se-clock-gap" data-terminal="${v.n}">
     <h4>倾倒脚本 #${v.n} · ${v.eligible?'起点合格':'起点不合格'}，操作缺测</h4>
     <p>动作 ${esc(v.missing.terminal)} 异常退出，最后时刻 ${v.missing.end} 的采样不完整。原始记录已保留。</p>
     <div>${v.missing.streams.map((q,i)=>`<span>${['位姿','接触','手部'][i]} <b>${q.observed} / ${q.required}</b></span>`).join('')}</div>
   </section>`).join('')}
   ${n===6?`<p>用导出的实验包核对原批次、复测起点和两种策略的独立成绩。</p>
   <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-FC35-pipeline.json stopping</code>`:''}
   ${n===5?`<p>从本页导出实验包后，可在证据主机查看倾倒复测的最新条件。查询不会发单。</p>
   <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-FC35-pipeline.json replication A4 status</code>`:''}
 </details>`:'';
 const controlView=ctrlVisible?`<details id="se-controls">
  <summary>${esc(title)}</summary>
  ${iod?`<p>前两次 DP 和 Flow 共 4 次缺测。另登记 72 个起点，分 3 组按序核验。每组须先核完上一次。最终按编号取前 20 个合格起点，脚本失败也保留。</p>
    <div class="se-origins"><span><b>${ctrl.started} / ${ctrl.total}</b>已启动脚本</span><span><b>${ctrl.reviewed} 次</b>独立复核</span>
      <span><b>${ctrl.eligible} 个</b>合格起点，目标 ${ctrl.required}</span></div>
    <p>七项校验涵盖时序、底座、试剂瓶、目标烧杯、周围物品、间距和抓持。脚本结果不计入策略成功率。</p>
    <ol class="se-controls-list">${ctrl.rows.map(t=>`<li data-probe="${t.n}" data-bad="${!!t.failed.length}">
      <span>第 ${t.n} 次 · 第 ${t.lane} 组</span><code>${esc(t.entry)}</code>
      <b>${stateNames[t.state||t.status]}</b><span>${t.failed.length?esc(t.failed.map(k=>entryNames[k]).join('、'))+'未达标':t.eligible?'起点合格':'等待核验'}</span>
    </li>`).join('')}</ol>`:`<p>首次相机校验有 1 张图未达标。该次校验没有启动策略，也没有产生新成绩。原工单仅追加一次相机重校，原图、模型和试次编号保留。</p>
    <div class="se-origins"><span><b>7 / 8</b>首次校验通过</span><span><b>≥ 24 dB</b>PSNR 门槛</span><span><b>≥ 0.85</b>SSIM 门槛</span></div>
    <div class="se-errors"><div><span>时刻 · 视角</span><span>PSNR</span><span>SSIM</span><span>首次校验</span></div>
    ${ctrl.control.rows.map(x=>`<div data-optics="${x.passed?'ok':'refused'}"><span>${x.tick} · ${x.view==='head'?'头部':'腕部'}</span><span>${x.psnr.toFixed(2)}</span><span>${x.ssim.toFixed(3)}</span><span>${x.passed?'通过':'未达标'}</span></div>`).join('')}
    </div><p>原工单状态　${cameraStatus}。本表只展示首次校验。</p>`}
  <a href="${policy(3,ctrlKey)}">查看${esc(r.find(v=>v.key===ctrlKey).name)}的策略成绩 ↗</a>
 </details>`:'';
 const origins=[5,6,7,9,10].includes(n)?`<details id="se-origins"${n===7?' open':''}>
   <summary>整链起点 · 预留 ${split.reserved} 个，重叠 ${split.overlap} 个</summary>
   <p>本线仅完成起点登记。已结算 ${g.closed} / ${r.length} 个子任务，全部取得成功率后才可申请整链采集。</p>
   <div class="se-origins">${[['训练',split.fit],['开发',split.dev],['独立评测',split.holdout]].map(([key,num])=>`<span data-purpose="${key}"><b>${num} 个</b>${key}预留</span>`).join('')}</div>
   <p>两线合计 ${sep.reserved} 个预留起点，彼此不同。与 ${fmt(sep.excluded)} 个已登记或排除的随机种子逐一比对，低 ${sep.lowBits} 位也无重复。没有产生整链数据。</p>
   <details class="se-origin-source"><summary>核对比对范围与训练集划分</summary>
     <p>原清单 ${fmt(sep.base)} 个，另核入 ${sep.added.specialist} 个训练与开发样本、${sep.added.omitted} 个排除项、${sep.added.neighbors} 个邻近物体种子、${sep.added.retests} 个复测起点和 ${sep.added.adjacent} 个复测邻近物体种子。以上均按种子去重。</p>
     <p>本线联合训练与开发共 ${split.joint} 条。${iod?'另有 72 个倾倒和 20 个混合复测起点，单独编号。':'合并各子任务已登记清单后，共 '+split.known+' 条，训练 '+split.knownFit+' 条、开发 '+split.knownDev+' 条。下表“重合”指也用于联合批次的记录，角色保持一致。'}</p>
     ${iod?'':`<div class="se-split-table"><div><span>子任务</span><span>训练</span><span>开发</span><span>重合</span></div>
     ${r.map(x=>{const z=sep.specialists[x.key];return `<div data-origin="${esc(x.key)}"><span>${esc(x.name)}</span><span>${z.fit}</span><span>${z.dev}</span><span>${z.shared}</span></div>`;}).join('')}</div>`}
     <p>用本阶段工作单在证据主机复核</p><code>python3 -B f4_eval/long_eval/sop_cli.py SOP-${id}-flow-${pad(n)}.json origins</code>
   </details>
 </details>`:'';
 const recordGroups=[
   ['now','执行进度','#se-activity,#se-local,#se-runlog,#se-stops'],
   ['data','采集','#se-data-evidence,.se-stock,.se-prior,.se-program,#se-controls,#se-switch,#se-placement'],
   ['train','训练','#se-fit-evidence,.se-learning'],
   ['review','评测','#se-stops,#se-origins,#se-controls,#se-switch,#se-eval-evidence,#se-prestart,#se-repeat,#se-placement'],
   ['audit','验收','.se-science,.se-project,.se-signoff,#se-repeat,#se-prestart'],
   ['all','全部','details']
 ];
 const taskPanels=n===5?`<div class="se-chooser" role="group" aria-label="第 05 步材料分类">
   ${recordGroups.map(([key,label])=>`<button type="button" data-scope="${key}" aria-pressed="${key==='now'}">${label}</button>`).join('')}
  </div>
  <details id="se-data-evidence">
    <summary>联合批次 · ${fmt(fit.files)} 条轨迹 · ${fmt(fit.pairs)} 对图像</summary>
    <div class="se-origins"><span><b>${fit.fit} 条</b>训练集</span><span><b>${fit.dev} 条</b>开发集</span>
       <span><b>${fmt(fit.pairs)} 对</b>同一时刻的双视角图像</span></div>
    <p>按子任务拆分的训练与开发条数见下表。${iod?'':'联合批次与专项补采可能共用轨迹，数量分开列示。'}计分只使用独立起点上的模型闭环试次。</p>
    <a href="${policy(1)}">按子任务查看采集结果与划分 ↗</a>
  </details>
  <details id="se-fit-evidence">
    <summary>联合训练 · DP 与 Flow 各 ${fmt(g.steps)} 步</summary>
    <div class="se-origins"><span><b>${fmt(g.steps)} 步</b>每个模型</span><span><b>${fit.draws/g.steps} 个窗口</b>每步抽取</span><span><b>${fmt(fit.draws)} 次</b>每个模型的抽样数</span></div>
    <p>两个模型分别训练，使用同一份抽样顺序。开发集未用于训练。</p>
    <details class="se-fit-verify"><summary>核对两份模型权重、抽样顺序和训练回执</summary>
    <div class="se-fit-keys">${[['dp','DP'],['flow','Flow Matching']].map(([m,label])=>`<div data-fit-model="${m}"><b>${label}</b><span>${fmt(fit.steps[m])} 步</span><code>${fit.models[m]}</code></div>`).join('')}</div>
    <p>模型权重以 SHA-256 标识。抽样顺序 <code>${fit.order}</code></p>
    <p>训练回执 <code>${fit.receipt}</code></p></details>
    <a href="${policy(2)}">查看训练记录和开发集误差 ↗</a>
  </details>
  <details id="se-eval-evidence">
    <summary>独立闭环 · ${g.measured} 次计分 · ${g.gaps} 次缺测</summary>
    <div class="se-fit-keys">${[['dp','DP'],['flow','Flow Matching']].map(([m,label])=>{
      const samples=r.map(t=>t.methods[m]);
      const sum=name=>samples.reduce((a,x)=>a+x[name],0);
      return `<div data-eval-model="${m}"><b>${label}</b><span>结算 ${samples.filter(t=>t.done).length} / ${r.length} 项</span><small>${sum('wins')} 次成功 · ${sum('scored')} 次计分 · ${sum('missing')} 次缺测</small></div>`;
    }).join('')}</div>
    <p>每个子任务分别按成功次数除以可计分次数计算成功率。暂无可计分试次时显示「未计分」。脚本结果、缺测和待复核记录均不进入分母。</p>
    <a href="${policy(3)}">按子任务查看 DP 与 Flow 的独立评测 ↗</a>
  </details>`:'';
 const gate=d.sopReadiness.plants[id];
 const gateArm=(r,method)=>{
    const v=r.methods[method],label=method==='dp'?'DP':'Flow';
    const note=v.complete?'已结算':v.remaining?'还需复核 '+v.remaining+' 次':'缺测，需独立复测';
    return `<div data-arm="${method}"><b>${label}</b> ${v.scored?`${v.wins} / ${v.scored}`:'未计分'}
      <small>${note}${v.missing?' · 缺测 '+v.missing:''}</small></div>`;
 };
 const gateRow=u=>{
    const pending=methods.flatMap(m=>u.methods[m].orders.map(q=>(m==='dp'?'DP':'Flow')+' #'+q.n+' '+workLabels[q.phase]));
    const text=u.complete?(u.selected==='independent'?'独立复测已结算':'原批次已结算'):
       !u.registration?'先完成起点核对':u.needsRepeat?'缺测，需另行复测':'待双策略结算';
    return `<li data-check-task="${esc(u.key)}"${u.complete&&gate.open.length?' hidden':''}>
       <div><a href="${policy(3,u.key)}">${jobName(u.key)} ↗</a><small>${esc(u.key)}</small></div>
       ${gateArm(u,'dp')}${gateArm(u,'flow')}
       <div><b>${text}</b>${pending.length?'<small>'+pending.map(esc).join('<br>')+'</small>':''}
       ${u.selected==='independent'?'<small>原批次 '+u.history+' 次缺测保留</small>':''}</div></li>`;
 };
 const gateView=n===7?`<section class="se-gate-review" aria-labelledby="se-gate-title">
   <div class="se-state"><h4 id="se-gate-title">整链采集前核对</h4>
      <b>${gate.eligible?'双策略已结算，待核准':'还有 '+gate.open.length+' 项未结算'}</b></div>
   <div class="se-gate-counts">
    <div><b>${gate.methods} / ${gate.rows.length*2}</b><small>已结算的模型结果</small></div>
    <div><b>${gate.remaining} 次</b><small>距各自下一复核点</small></div>
    <div><b>${gate.repeat} 项</b><small>需独立复测的子任务</small></div>
   </div>
   <details id="se-gate-list">
     <summary>逐项核对 DP 与 Flow · ${gate.orders} 份未结工单${gate.interrupted?' · '+gate.interrupted+' 份中断':''}</summary>
     <div class="se-pick"><label>子任务<select id="se-gate-pick">
       <option value="open"${gate.open.length?' selected':''}>未结算（${gate.open.length}）</option>
       <option value="repeat">需独立复测（${gate.repeat}）</option>
       <option value="all"${!gate.open.length?' selected':''}>全部（${gate.rows.length}）</option></select></label>
       <button type="button" id="se-gate-save">导出核对单 ↓</button></div>
     <p>分数为成功数 / 可计分次数。待复核次数包含已发单名额，后续新增试次和独立复测另计。</p>
     <ul>${gate.rows.map(gateRow).join('')}</ul>
     <p id="se-gate-empty" hidden role="status">当前筛选没有符合条件的子任务。</p>
     <p>用本线实验包重算核对单。此命令不会启动采集。</p>
     <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-${id}-pipeline.json readiness</code>
   </details>
 </section>`:'';
 const content=`<section class="se-stage${n===5?' se-operations':''}">
  <div class="se-state"><div><span>SOP ${pad(n)}</span><h3>${esc(q.title)}</h3></div>
  <a class="se-book" href="${ledger()}">${esc(l.name)}正式签收 ${z.valid} / ${z.needed} ↗</a></div>
  <p>${esc(stageHint[n])}</p>
  ${gateView}
  ${[7,9].includes(n)?`<div class="se-mix">${d.policies.transition.by[id].curriculum.map((t,i)=>`<div><b>${['子任务预训练','衔接训练','整链微调'][i]}</b><span>${t.executed?'已执行':'计划'} · ${fmt(t.subtask+t.full)} 次</span><progress max="40000" value="${t.subtask}" aria-label="子任务抽样"></progress>子任务 ${t.subtask/400}% · 整链 ${t.full/400}%</div>`).join('')}</div>`:''}
  ${taskPanels}
  ${n===5?activeLog:''}
  ${n===5?`<details id="se-local"><summary>读入执行机回执</summary>
   <p>导出本线实验包，在证据主机的项目目录执行一次。选取生成的回执，核对六阶段的记录和最新进度。</p>
   <code>python3 -B f4_eval/long_eval/sop_cli.py SOP-${id}-pipeline.json pipeline &gt; ${id}-review.json</code>
   <div class="se-local-actions"><input type="file" id="se-file" accept=".json,application/json" aria-label="选择执行机回执或进度文件" hidden>
   <button type="button" id="se-pick">选择回执或进度文件</button><button type="button" id="se-clear" hidden>清除对照</button>
   <span>只在当前页面读取，文件不会上传。仍支持原有进度文件。</span></div>
   <p id="se-note" role="status"></p><div id="se-comparison"></div>
   </details>`:''}
  ${placementView}
  ${controlView}
  ${initDetail}
  ${repetition}
  ${handover}
  ${stopping}
  ${origins}
  ${[5,9,10].includes(n)?trainingPanel:''}
  ${[3,5,10].includes(n)?supply:''}
  ${[3,5,6,10].includes(n)?events:''}
  ${[5,9].includes(n)?refusal:''}
  ${programDetail}
  ${project}
  ${[5,6,10].includes(n)?issueLog:''}
  ${[3,5,6].includes(n)?science:''}
  ${[6,7].includes(n)?`<details id="se-restore">
    <summary>交接时钟 · 原生连续性待核</summary>
    <p>恢复记录要与上一段退出时刻和三项计数逐一匹配。新一段从第 0 个时刻恢复。时刻和计数只接受非负整数，布尔值和浮点数都会被拒绝。</p>
    <p>交接检查通过后，还需独立观察恢复状态并完整采集下一段。连续采集整条实验时，不能用分段恢复替代。</p>
    <small>${up.restore.suites} 组软件测试共通过 ${up.restore.tests} 项，原生连续交接计入 ${up.restore.admitted} 次。<a href="https://github.com/asimfish/ominilab/blob/${esc(up.commit)}/docs/development/experiment-sop.md#restore-receipt" referrerpolicy="no-referrer">查看恢复规程 ↗</a></small>
  </details>`:''}
  ${n===9?`<details id="se-refill">
    <summary>并行评测 · 当前沿用登记顺序</summary>
    <p>仅在两种任务混排且各剩一组时，才可预先选择让第一个空闲槽优先领取另一种任务。组内轮次和种子不变，领取后仍须通过准入和复位检查。</p>
    <p>本批次未启用换题。核对 ${up.refill.bySuite.resident_switch} 项换题规则与 ${up.refill.bySuite.resident_refill} 项补位规则，未测量现场换题次数或吞吐提升。</p>
    <a href="https://github.com/asimfish/ominilab/blob/${esc(up.commit)}/docs/development/experiment-sop.md#first-task-switch" referrerpolicy="no-referrer">查看补位规则 ↗</a>
  </details>`:''}
  ${!iod&&[4,8].includes(n)?`<details id="se-balance">
    <summary>天平拒读 · 质量未知</summary>
    <p>单次称量若因读数不稳被拒，原始日志保留 <code>unstable</code>。公开记录写作 <code>UNSTABLE</code>，不填质量，也不记为称量成功。</p>
    <p>核对独立登记、同局天平日志、主机调用和回执。调用与回复的联锁标志必须同时为真，拒读窗口必须正好覆盖 120 拍。</p>
    <small>拒读检查 ${up.refusedBalance.bySuite.balance_failure} 项，整局记录检查 ${up.refusedBalance.bySuite.episode_v3} 项。通过 ${up.refusedBalance.tests} 项软件测试，计入称量 ${up.refusedBalance.admitted} 次。<a href="https://github.com/asimfish/ominilab/blob/${esc(up.commit)}/docs/development/experiment-sop.md#failed-balance-read" referrerpolicy="no-referrer">查看拒读核验规程 ↗</a></small>
  </details>`:''}
  ${[4,8].includes(n)?`<details id="se-wet" class="se-wet"${n===8?' open':''}>
   <summary>液位复核 · 实收量未知</summary>
   <p>模型的头部与腕部画面用于控制。核对液量还需要两台固定相机独立拍摄同一只杯子。本次软件核验只用合成数据，未提供实测液量。</p>
   <ol>
    <li>采集前登记接收杯、时钟、相机位置、固定标记和标定记录。</li>
    <li>逐帧比对前后窗口与留出样本。缺少任一视角、配准超限或两侧读数冲突时，保留未知。</li>
    <li>两侧均通过后计算覆盖两侧读数的净变化区间。回流、漏失和其他流入仍需分别核对。</li>
   </ol>
   <p><a href="https://github.com/asimfish/ominilab/blob/${esc(up.commit)}/docs/development/measurements.md#paired-wet-level" referrerpolicy="no-referrer">双视图复核规程 ↗</a> · ${up.wet.tests} 项软件测试，通过 ${up.wet.tests} 项</p>
  </details>`:''}
  <details class="se-signoff"${[4,8,10].includes(n)?' open':''}><summary>验收要求与七线凭证</summary>
   <p>${esc(q.why)} ${esc(q.engineering.open)}</p>
   <div class="se-shortcuts">${q.after.map(j=>`<a href="${stageHref(j)}">前置 ${pad(j)} ${esc(d.stages[j-1].short)}</a>`).join('')}
    <a href="${page}#audit/science">科学证据 ↗</a><a href="${page}#audit/delivery">交付记录 ↗</a></div>
   <p>七线本阶段逐题签收 · 双策略试次单独统计</p><div class="se-ledgers">${related}</div>
  </details>
 </section>`;
 host.innerHTML=`<div class="se-top"><div><h2>采集、训练与评测</h2><p>总账快照 <time datetime="${esc(s.at)}">${esc(s.at.slice(0,19).replace('T',' '))} UTC</time></p></div>
   <div class="se-actions">${links}<div class="se-export">
    <button id="se-save" type="button" title="导出本阶段工作单">单步工单</button>
    <button id="se-packet" type="button" aria-controls="se-packet-note" title="下载本线第 05 至 10 步工单、原始试次与回执">导出实验包 ↓</button>
   </div></div></div>
  <section id="se-packet-note" role="status" hidden>
   <div><strong tabindex="-1">${esc(g.label)} · 已请求下载实验包</strong><button type="button" aria-label="收起实验包说明">收起</button></div>
   <p>在证据主机项目目录运行下方命令，生成第 05 至 10 步复核回执。回到第 05 步读入该文件可核对最新进度。导出和复核均不会启动实验。</p>
   <code></code></section>
  <div class="se-shell"><nav aria-label="选择 SOP 阶段" class="se-nav">${d.stages.map(o=>nav(o.n,o.short)).join('')}</nav>
  <div class="se-main"><div class="se-summary"><div><b>${g.closed}<span> / ${r.length}</span></b> 子任务已结算</div>
  <div><b>${g.measured}</b> 可计分</div><div><b>${g.gaps}</b> 缺测</div><div><b>${g.pending}</b> 待核</div>
  <a href="${stageHref(7)}">整链采集 · ${g.admitted?'已放行':'待放行'}</a></div>
  <nav class="se-steps" aria-label="六步评测明细">${phases}</nav>
  ${content}
  <div class="se-work">
    <div class="se-filters"><h3>${esc(g.label)} · 子任务</h3>
     <label>显示 <select id="se-filter"><option value="all">全部 ${r.length} 项</option>
      ${n===5?workGroups.slice(0,3).map(x=>`<option value="${x.key}">${x.label} ${x.count} 项</option>`).join(''):''}
      <option value="open">未结算 ${frozen} 项</option><option value="gaps">待核或缺测</option>
      <option value="scene">缺历史参考</option><option value="unmapped">操作待对照</option><option value="done">已结算 ${g.closed} 项</option></select></label>
    </div>
    ${focus}
    <p>联合批次按模型列出抽样次数。${iod?'':'专用批次单列，两批可能共用轨迹。'}DP 和 Flow 显示成功数 / 计分数。点任务名可核对每次评测。</p>
    <div class="se-trial-tools se-export"><span>独立评测 · ${g.measured} 次计分 · ${g.gaps} 次缺测</span><button id="se-trial-download" type="button">导出试次明细</button></div>
    <div class="se-head" aria-hidden="true"><span>任务与场景</span><span>联合训练 / 开发</span><span>联合抽样</span><span>DP</span><span>Flow</span><span>进度</span></div>
    <div id="se-records">${r.map(row).join('')}</div><p class="se-empty" role="status" hidden>当前筛选没有记录。</p>
   </div>
   <details class="se-source"><summary>数据来源与签收范围</summary>
   <p>两线策略工作单与 ${s.official.lines} 线 ${s.official.tasks} 题的正式签收分开。总账已签 ${s.official.received} / ${s.official.checks} 项，策略评测自动写入 0 项。导出不触发派发。</p>
   <p>工作单 SHA-256 <code>${s.proof}</code></p><p>总账 SHA-256 <code>${s.official.book}</code></p></details>
  </div></div>`;
 const chooser=host.querySelector('.se-chooser');
 const chooseSet=key=>{
   if(!chooser)return;
   const [, ,selector]=recordGroups.find(group=>group[0]===key);
   chooser.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.scope===key)));
   for(const box of chooser.parentElement.querySelectorAll(':scope > details')){
     box.hidden=!box.matches(selector);
   }
 };
 const showRecord=box=>{
   if(chooser&&box.hidden){
     const group=recordGroups.find(g=>box.matches(g[2]));
     chooseSet(group[0]);
   }
 };
 if(chooser){
   chooseSet('now');
   chooser.addEventListener('click',e=>{
     const b=e.target.closest('button[data-scope]');
     if(b)chooseSet(b.dataset.scope);
   });
   chooser.parentElement.addEventListener('click',e=>{
     const box=e.target.closest('.se-operations > details');
     if(box)showRecord(box);
   },true);
 }
 host.querySelector('#se-control-link')?.addEventListener('click',()=>{
    const p=host.querySelector('#se-controls');
    showRecord(p);p.open=true;p.querySelector('summary').focus({preventScroll:true});
    p.scrollIntoView({block:'center',behavior:'instant'});
 });
 host.querySelector('#se-switch-link')?.addEventListener('click',()=>{
    const details=host.querySelector('#se-switch');
    showRecord(details);details.open=true;details.querySelector('summary').focus({preventScroll:true});
    details.scrollIntoView({block:'center',behavior:'instant'});
 });
 host.querySelector('#se-stop-pick')?.addEventListener('change',e=>{
    const key=e.target.value;
    for(const row of host.querySelectorAll('#se-stops [data-rate]')){
      const v=stopLine.tasks[row.dataset.rate];
      row.hidden=!(key==='all'||(key==='gaps'?v.replacement:key==='open'?!v.settled:v.settled));
    }
 });
 const picker=host.querySelector('#se-program-list'),prev=host.querySelector('#se-prev'),after=host.querySelector('#se-next');
 function segment(index){
    const [k,ids]=prog.groups[index],t=r.find(t=>t.key===k);
    prev.disabled=index===0;after.disabled=index===prog.groups.length-1;picker.value=String(index);
    const name=i=>prog.groups[i]?esc(segmentLabel(prog.groups[i][0])):'';
    const times=ids.map(row=>{
       const step=stepMap.get(row),move=!step,st=move?stepMap.get(row.slice(0,-5)):step;
       const local=by[k]?.rows.includes(row),a=prog.drift.find(v=>v.row===row);
       const label=prog.standins.some(v=>v.row===row)?'状态替代':move?'接近工位':a?'工位已变':step[4]?'历史一致':'待映射';
       return `<li><b>${esc(row)}</b><span>${esc(st?.[1]||'移动')}</span><span>${move?'移动':methodLabels[step[3]]+' · '+esc(step[2])}</span>
          <span>${label}${!local&&t&&!move?' · 上下文':''}</span></li>`;
    }).join('');
    host.querySelector('.se-passage').innerHTML=`<p>${name(index-1)||'起点'} → <b>${esc(segmentLabel(k))}</b> → ${name(index+1)||'终点'}</p>
      <ol>${times}</ol>${t?`<a href="${policy(3,k)}">查看${esc(t.name)}的独立评测 ↗</a>`:'<p>此段独立列出，无对应的子任务策略分数。</p>'}`;
 }
 picker.onchange=()=>segment(picker.selectedIndex);
 prev.onclick=()=>segment(picker.selectedIndex-1);
 after.onclick=()=>segment(picker.selectedIndex+1);
 segment(iod?0:6);
 const edgePicker=host.querySelector('#se-boundary');
 if(edgePicker){
   const left=host.querySelector('#se-back'),right=host.querySelector('#se-forward'),panel=host.querySelector('.se-contact');
   function showEdge(i){
     const e=edges[i];
     edgePicker.selectedIndex=i;left.disabled=!i;right.disabled=i===edges.length-1;
     panel.innerHTML=[e.left,e.right].map((j,t)=>{
        const key=prog.groups[j-1][0],row=readiness.comparisons[key],task=r.find(t=>t.key===key);
        const state=!row?'无独立策略成绩':row.closed?'两种策略已结算':move[task.next];
        return `<section><small>${pad(j)} · ${t?'首行':'末行'} ${esc(t?e.start:e.end)}</small>
          <b>${esc(segmentLabel(key))}</b><span>${esc(state)}</span>
          <button type="button" data-pick="${j}">查看第 ${pad(j)} 段</button></section>`;
     }).join('')+`<p>${e.paired?'两端的独立评测都已结算。':e.pending.length?'待结算 · '+e.pending.map(jobName).join('、')+'。':''}
        ${e.aux.length?'包含 '+e.aux.map(k=>esc(segmentLabel(k))).join('、')+'，该段不单独计分。':''} 连续交接未验证。</p>`;
     panel.querySelectorAll('[data-pick]').forEach(button=>button.onclick=()=>{
       showRecord(host.querySelector('.se-program'));host.querySelector('.se-program').open=true;
       segment(Number(button.dataset.pick)-1);picker.focus();picker.scrollIntoView({block:'center'});
     });
   }
   edgePicker.onchange=()=>showEdge(edgePicker.selectedIndex);
   left.onclick=()=>showEdge(edgePicker.selectedIndex-1);
   right.onclick=()=>showEdge(edgePicker.selectedIndex+1);
   showEdge(Math.max(0,edges.findIndex(e=>e.pending.length&&!e.aux.length)));
 }
 const all=Array.from(host.querySelectorAll('.se-row'));
 all.forEach((item,i)=>{
  const button=item.querySelector('button'),more=item.querySelector('.se-extra');
  button.onclick=()=>{more.hidden=!more.hidden;button.setAttribute('aria-expanded',String(!more.hidden));};
 });
 {
  const filter=host.querySelector('#se-filter');
  const controls=Array.from(host.querySelectorAll('.se-focus button'));
  filter.onchange=()=>{
   const tests={all:()=>true,open:v=>!v.done,done:v=>v.done,scene:v=>!v.scenes.length,unmapped:changed,gaps:v=>methods.some(m=>v.methods[m].missing||v.methods[m].waiting)};
   const value=filter.value;
   const match=tests[value]||((v)=>nextGroup(v)===value);
   all.forEach((item,i)=>item.hidden=!match(r[i]));
   const count=all.filter(el=>!el.hidden).length;
   host.querySelector('.se-empty').hidden=count>0;
   controls.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.focus===value)));
   if(controls.length)host.querySelector('#se-found').textContent=filter.selectedOptions[0].text+'，显示 '+count+' 项';
  };
  controls.forEach(el=>el.onclick=()=>{
   filter.value=el.dataset.focus===filter.value?'all':el.dataset.focus;
   filter.onchange();
  });
 }
 const local=host.querySelector('#se-local');
 if(local){
   const pick=local.querySelector('#se-pick'),input=local.querySelector('#se-file'),clear=local.querySelector('#se-clear'),
      note=local.querySelector('#se-note'),out=local.querySelector('#se-comparison');
   const label={dp:'DP',flow:'Flow',script:'脚本'};
   const reset=()=>{input.value='';note.textContent='';out.replaceChildren();clear.hidden=true;};
   pick.onclick=()=>input.click();
   clear.onclick=()=>{reset();pick.focus();};
   input.onchange=async()=>{
     const file=input.files?.[0];if(!file)return;
     reset();pick.disabled=true;
     try{
       const {value:compare,review}=await readProgress(file,d,id,packet);
       const {rows,low,training}=compare;
       const rowsById=new Map(activity.map(t=>[t.intent,t]));
       const fitted=Object.entries(training).filter(([k,t])=>!study[k].verified||t.phase!==study[k].phase);
       const result=[];
       if(review){
          const [collect,train,rates,longData,mix,test]=review.stages;
          const stats=[fmt(collect.fit)+' 训练 · '+fmt(collect.development)+' 开发',
             'DP '+fmt(train.steps.dp)+' · Flow '+fmt(train.steps.flow)+' 步',
             fmt(rates.closed)+' / '+fmt(rates.required)+' 已结算',
             longData.records?fmt(longData.records)+' 条':longData.ratesReady?'待连续采集':'待子任务结算',
             mix.mixed?fmt(mix.mixed)+' 项':'待连续采集',test.evaluated?fmt(test.evaluated)+' 次':'待整链训练'];
          result.push('<section data-local-review><b>六阶段记录与本页一致</b><p>工单 05 至 10 已核对 · '+esc(review.at.slice(0,19).replace('T',' '))+' UTC</p><ol>'+
            review.stages.map((v,i)=>'<li><span>'+esc(v.label)+'</span><strong>'+stats[i]+'</strong></li>').join('')+
            '</ol><p>以上为发布时的记录。下方显示执行机的最新变化，计分以独立复核为准。</p></section>');
       }
       for(const [key,t]of fitted)result.push(`<div><b>${jobName(key)}</b><span>${phasesFit[t.phase]}</span><span>DP ${fmt(t.steps.dp)} · Flow ${fmt(t.steps.flow)} 步</span></div>`);
       for(const x of rows){
         const prior=rowsById.get(x.intent);
         const change=!prior?'新增记录':prior.signal!==x.signal?workLabels[prior.signal]+' → '+workLabels[x.signal]:
             x.lower&&prior.lower&&x.lower>prior.lower?'决策下界增加 '+fmt(x.lower-prior.lower):'状态未变';
         result.push(`<div><b>${jobName(x.key)}<small>${x.retake?'独立复测 · ':''}${label[x.method]} #${x.n}</small></b>
          <span>${workLabels[x.signal]}${x.lower?'<small>至少 '+fmt(x.lower)+' 次决策</small>':''}</span><span>${change}</span></div>`);
       }
       if(compare.meter){
          const submitted=compare.meter.rows,checked=submitted.filter(x=>x.checked).length,
           delta=checked-d.sopControls.plants.FC35.reviewed;
          const pending=submitted.filter(x=>!x.checked).map(x=>'#'+x.n).join('、')||'无';
          result.push(`<div data-local-meter><b>倾倒复测<small>脚本核验进度</small></b><span>复核 ${checked} / 72<small>比快照多 ${delta} 条</small></span><span>待核 ${pending}</span></div>`);
       }
       if(compare.startup){
         const boot=compare.startup;
         result.push(`<div data-local-startup><b>启动重试<small>限表内待复核试次</small></b><span>${boot.affected} 个试次</span><span>${boot.retries} 次重试</span></div>`);
       }
       const missing=[...new Set(low.map(x=>x.task))];
       note.textContent=compare.observed.slice(0,19).replace('T',' ')+' UTC · 文件中有 '+rows.length+' 项待复核。与快照相比，'+compare.updates+' 条主工单记录有变化。';
       out.innerHTML=(missing.length?`<p>发单前空间不足 · ${missing.map(jobName).join('、')}</p>`:'')+
         result.join('')+'<p>本地文件已核对批次和内容摘要。这里只显示训练变化和仍待复核的指令，未列出的试次请查执行回执。</p>';
       clear.hidden=false;
     }catch{reset();note.textContent='无法核对。请使用同一实验、同一快照的完整回执或进度文件。';}
     finally{pick.disabled=false;}
   };
 }
 const saveFile=(file,filename)=>{
   const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)+'\n'],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download=filename;host.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 };
 if(n===7){
    const box=host.querySelector('#se-gate-list'),pick=box.querySelector('select');
    pick.onchange=()=>{
       let total=0;
       for(const [i,row]of [...box.querySelectorAll('[data-check-task]')].entries()){
         const item=gate.rows[i];
         row.hidden=pick.value==='repeat'?!item.needsRepeat:pick.value==='open'?item.complete:false;
         total+=Number(!row.hidden);
       }
       box.querySelector('#se-gate-empty').hidden=total!==0;
    };
    box.querySelector('#se-gate-save').onclick=()=>{
       const {plants,...proof}=d.sopReadiness;
       saveFile({...proof,line:plants[id]},'SOP-'+id+'-readiness.json');
    };
 }
 for(const group of host.querySelectorAll('.se-exams')){
    group.querySelector('select').onchange=e=>{
      const filter=e.target.value;let count=0;
      for(const el of group.querySelectorAll('li')){
        el.hidden=!(filter==='all'||el.dataset.kind===filter||el.dataset.outcome===filter);
        if(!el.hidden)count++;
      }
      group.querySelector('[role=status]').textContent=count?count+' 条':'没有符合条件的记录';
    };
 }
 const trialFile=()=>({schema:a.schema,plant:id,at:s.at,
    source:a.source,ledger:a.proof,trials:tracks,screening:screens,independent:second,formal:0,whole:0});
 host.querySelector('#se-trial-download').onclick=()=>saveFile(trialFile(),'SOP-'+id+'-trials.json');
 const downloads=host.querySelector('#se-receipts');
 const filter=host.querySelector('#se-runs');
 const stateButtons=host.querySelectorAll('#se-runlog [data-se-run]');
 for(const el of stateButtons)el.onclick=()=>{
    filter.value=filter.value===el.dataset.seRun?'all':el.dataset.seRun;
    filter.dispatchEvent(new Event('change'));
 };
 if(filter)filter.onchange=()=>{
   const pick=filter.value;let visible=0;
   for(const el of stateButtons)el.setAttribute('aria-pressed',String(el.dataset.seRun===pick));
   for(const el of host.querySelectorAll('#se-runlog li')){
     el.hidden=!(pick==='all'||el.dataset.workstate===pick||el.dataset.review===pick||(pick==='problem'&&el.dataset.problem==='yes'));
     if(!el.hidden)visible++;
   }
   host.querySelector('#se-runs-count').textContent=visible?visible+' 条':'没有符合条件的记录';
 };
 const receiptFile=stage=>({schema:'ominilab.sop.execution/1',at:run.at,plant:id,stage,
   snapshot:s.proof,ledger:run.proof,fit,commands:jobs,grades,review:recovery.proof,interruptions:stopped.map(j=>groupRuns.get(j.intent)),recoveries:iod?[]:recovery.fits,camera:iod?null:recovery.batch,...(iod?{retest:d.sopRetest}:{}),
   ...originRecord(d,id),stopping:{...stopSource,line:stopLine},...(!iod?{cameraInputs:cb}:{}),activity:{...obs,rows:activity},missing:{...faults,rows:faults.rows.filter(x=>x.plant===id),summary:{[id]:faults.summary[id]}},credit:0,formal:0});
 if(downloads)downloads.onclick=()=>saveFile(receiptFile(n),'SOP-'+id+'-receipts.json');
 const order=(stage=n)=>({schema:'ominilab.sop.work/1',at:s.at,plant:id,stage,proof:s.proof,official:s.official,
    stages:d.stages.map(({n,title,after})=>({n,title,after})),phases:s.phases,work:g,automaticDispatch:false,transferred:0});
 host.querySelector('#se-save').onclick=()=>saveFile(order(),'SOP-'+id+'-'+pad(n)+'.json');
 const projectOrder=stage=>({schema:flow.schema,plant:id,stage,proof:s.proof,
   ...(iod?{replication:d.sopReplication}:{switchStudy:d.sopSwitchStudy}),
   verifiedInputs:iod?Object.fromEntries(Object.entries(verified).filter(([k])=>k!=='collection')):verified,
   portfolio:flow.proof,core:flow.core,ledger:flow.ledger,pins:flow.pins,archive:flow.archive,lane:unit,
   ...(!iod?{native,learning:learn}:{}),handoff:{reader:transition.reader,proof:transition.proof,schema:transition.schema,
     sop:transition.sop,trials:transition.trials,segments:transition.segments,line:readiness},segments:{schema:routes.schema,flow:routes.flow,reader:routes.reader,proof:routes.proof,plan:prog,admitted:0,whole:0},
   order:order(stage),formal:false,dispatch:false,trainingAdmitted:false});
 host.querySelector('#se-flow-save').onclick=()=>saveFile(projectOrder(n),'SOP-'+id+'-flow-'+pad(n)+'.json');
 const packet=()=>({schema:'ominilab.sop.packet/1',plant:id,stage:5,snapshot:s.proof,at:s.at,
    project:projectOrder(5),orders:[5,6,7,8,9,10].map(order),trials:trialFile(),execution:receiptFile(5),
    phases:s.phases,dispatch:false,formal:false,credit:0});
 const fileName='SOP-'+id+'-pipeline.json';
 const note=host.querySelector('#se-packet-note');
 host.querySelector('#se-packet').onclick=()=>{
    saveFile(packet(),fileName);
    note.hidden=false;
    note.querySelector('code').textContent='python3 -B f4_eval/long_eval/sop_cli.py '+fileName+' pipeline > '+id+'-review.json';
    note.querySelector('strong').focus({preventScroll:true});
 };
 note.querySelector('button').onclick=()=>{
    note.hidden=true;
    host.querySelector('#se-packet').focus({preventScroll:true});
 };

 host.dataset.line=id;host.dataset.stage=n;
}
let cache,loading,served=0;
async function load(){
 if(cache&&Date.now()-served<60000)return cache;
 if(loading)return loading;
 const active=new AbortController(),timeout=setTimeout(()=>active.abort(),20000);
 loading=fetch('data/long-eval.json',{cache:'no-store',credentials:'same-origin',signal:active.signal})
 .then(r=>{if(!r.ok)throw Error('HTTP');return r.text();}).then(async text=>{
    const data=await check(JSON.parse(text));
    heldBytes.set(data,await contentId(text));cache=data;served=Date.now();return cache;})
 .finally(()=>{clearTimeout(timeout);loading=null;});
 return loading;
}
window.OLSopEvaluation=async(host,args,continued=false)=>{
 const [key='FC35',step='5']=args;
 const good=args.length<=2&&Object.hasOwn(plans,key)&&/^(?:[1-9]|10)$/.test(step);
 if(!good){
  host.innerHTML='<p role="alert">实验线或阶段无效。<a href="'+base+'FC35/5">返回子任务评测</a></p>';return;
 }
 host.setAttribute('aria-busy','true');host.innerHTML='<p role="status">正在核对采集、训练和闭环试次…</p>';
 try{
  const data=await load();
  if(!host.isConnected)return;
  draw(host,data,key,Number(step));
  if(continued){
   const focus=host.querySelector('.se-nav [aria-current]');
   focus?.focus({preventScroll:true});
   const top=host.getBoundingClientRect().top+scrollY-86;
   window.scrollTo({top:Math.max(0,top),behavior:'instant'});
  }
 }catch(err){
  if(host.isConnected){
   cache=null;
   host.innerHTML='<div role="alert"><p>'+(err.message==='SOP_CHECK'?'工作单与总账不一致，已停止显示成绩。':'未能读取工作单，请检查登录状态或连接。')+'</p><button type="button">重新核对</button> <a href="'+page+'">打开评测页</a></div>';
   host.querySelector('button').onclick=()=>window.OLSopEvaluation(host,args);
  }
 }finally{host.setAttribute('aria-busy','false');}
};
})();
