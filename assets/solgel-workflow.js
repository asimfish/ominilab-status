(async function () {
  "use strict";
  const root = document.querySelector("#sg-content");
  const status = document.querySelector("#sg-status");
  function el(tag, parent, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = String(text);
    parent.appendChild(node);
    return node;
  }
  function section(id, name) {
    const node = el("section", root);
    node.id = id;
    el("h2", node, name);
    return node;
  }
  function jobLink(section, slug, text) {
    const row=el("p",section);
    const link=el("a",row,text);
    link.href="https://github.com/asimfish/ominilab-status-src/actions/workflows/solgel-"+slug+".yml";
    row.append(document.createTextNode("　通过项目 GitHub 写入账号选择 Run workflow。作业记录内可查看回执。"));
  }
  function table(node, headers, rows) {
    const frame = el("div", node);
    frame.className = "scroll numbers";
    const t = el("table", frame);
    const head = el("tr", el("thead", t));
    headers.forEach(h => { el("th", head, h).scope = "col"; });
    const body = el("tbody", t);
    for (const cells of rows) {
      const tr = el("tr", body);
      cells.forEach(c => el("td", tr, c));
    }
  }
  function list(node, items) {
    const ul = el("ul", node);
    items.forEach(item => el("li", ul, item));
  }
  function details(node, label) {
    const box = el("details", node);
    el("summary", box, label);
    return box;
  }
  function result(record) {
    if (!record) return "本次运行无此行";
    if (!record.observed) return "未执行";
    const values = {pass:"通过", fail:"失败", missing:"证据不足"};
    return values[record.outcome] || record.outcome;
  }
  try {
    const response = await fetch("data/solgel-workflow.json");
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    const physicalURL="assets/vanguard/solgel/workflow/physical-diagnostics.json";
    let physicalReport=null;
    try {
      const evidence=await fetch(physicalURL);
      if (evidence.ok) physicalReport=await evidence.json();
    } catch (error) {
      console.warn("物理诊断记录加载失败",error);
    }
    if (physicalReport?.schema==="solgel-physical-diagnostics/1" && physicalReport.member_run) {
      const member=physicalReport.member_run;
      if (!data.runs.some(r=>r.run===member.run)) data.runs.unshift(member);
    }
    if (physicalReport?.terminal_a8_seeds) {
      data.collection.batch_results={...data.collection.batch_results,A8:physicalReport.terminal_a8_seeds};
    }
    const acceptance=physicalReport?.member_acceptance;
    const baseline=physicalReport?.member_run;
    const coldSnapshot=physicalReport?.qualified_cold_progress;
    if (acceptance && baseline && coldSnapshot) {
      const observedAt=new Date(coldSnapshot.utc).toISOString().slice(0,19).replace("T"," ");
      status.textContent="整链验收"+acceptance.status+" · 基线记录 "+baseline.steps+" / "+coldSnapshot.planned
        +" 个操作 · 修正后冷启动记录 "+coldSnapshot.observed+" / "+coldSnapshot.planned+" · 最近核验 "+observedAt+" UTC";
    } else {
      status.textContent = data.acceptance + " · 存档更新于 " + data.updated_utc;
    }
    let witnesses={};
    try {
      const mediaResponse=await fetch("assets/vanguard/solgel/workflow/witness.json");
      if (mediaResponse.ok) witnesses=await mediaResponse.json();
    } catch (error) {
      console.warn("存档视频索引加载失败",error);
    }
    const execution = section("execution", "Agent 执行");
    jobLink(execution,"execution","启动冻结的 207 行 Agent 整链");
    el("p", execution, data.execution.description);
    const formal=physicalReport?.formal_submission;
    if (formal) {
      el("h3",execution,formal.name+" · 资源区 10 正式整链");
      el("p",execution,"受理于 "+formal.submitted_utc+"，低优先级 CPU 作业，最长 5 小时。");
      table(execution,["操作编号","平台状态","供应商作业编号","原生启动 UTC","已记录操作","末行"],[[
        formal.operation,formal.operation_state,formal.job_id??"待分配",formal.native_start??"等待原生心跳",
        (formal.observed_actions??0)+" / "+formal.planned,formal.last_row??"尚无"]]);
      const phase={startup_timeout:"启动超时",running:"运行中",starting:"启动中",native_finished:"原生完成",native_row_failed:"逐行失败"};
      el("p",execution,"原生进程"+(phase[formal.native_status]??"等待启动")+"。"+(formal.ended_utc?"结束于 "+formal.ended_utc+"，退出码 "+formal.native_returncode+"。":"")+"状态核验于 "+formal.checked_utc+"。");
    }
    if (formal?.dev_runs?.length) {
      el("h3",execution,"dev 正式整链");
      const labels={native_row_failed:"逐行失败",native_finished:"原生完成"};
      table(execution,["运行名","机器","原生启动 UTC","DRIVE 就绪 UTC","结束 UTC","原生状态","已通过操作","首个失败"],formal.dev_runs.map(r=>[
        r.name,r.machine,r.start,r.drive,r.end,labels[r.state]??r.state,r.actions+" / "+formal.planned,r.first_fail??"无"]));
    }
    const currentRun=physicalReport?.member_run;
    const jobRows=[...data.execution.jobs];
    if (currentRun) {
      jobRows.unshift([currentRun.label,currentRun.scope,
        "已记录 "+currentRun.steps+" / 207 个计划操作，运行器通过 "+currentRun.ok+" 个",
        currentRun.first_fail ? "中断于 "+currentRun.first_fail : "已记录至末行"]);
    }
    table(execution, ["作业","调度方式","已记录的进度","判定"], jobRows);
    const handoffRuns=data.runs.filter(r=>r.handoffs?.length);
    if (data.execution.handoffs?.length && !handoffRuns.some(r=>r.run==="sop_c70pin")) {
      handoffRuns.push({label:"207 行 C70 对照",handoffs:data.execution.handoffs});
    }
    for (const run of handoffRuns) {
      const box=details(execution,run.label+" · 子任务交接记录");
      table(box,["SOP 操作","事件 / 行号","仿真 tick","状态 SHA-256"],
        run.handoffs.map(e=>[e.operation,(e.event==="start" ? "进入 " : "完成 ")+(e.first || e.last || ""),
          e.tick,e.sha256]));
    }
    const collection = section("collection", "采集");
    jobLink(collection,"collection","启动或接入训练采集批次");
    el("p", collection, data.collection.summary);
    const latestBatches=physicalReport?.collection_snapshot?.batches;
    const stages=data.collection.stages.map(row=>{
      const batch=row[0]==="训练采集批次" && latestBatches?.[row[1]];
      return batch ? [row[0],row[1],"已判 "+batch.attempted+" / "+batch.target+" 个种子，AG6 通过 "+batch.accepted+" 个。"] : row;
    });
    table(collection, ["环节","输入 / 条件","实测结果"], stages);
    const bundleBase="assets/vanguard/solgel/workflow/";
    const native=physicalReport?.native_commands;
    if (native?.file==="A4_41001_native_commands.zip" && /^[a-f0-9]{64}$/.test(native.sha256)) {
      const row=el("p",collection);
      const a=el("a",row,"下载 A4 种子 41001 的原生控制指令");
      a.href=bundleBase+native.file; a.download=native.file;
      row.append(document.createTextNode("　独立回放，"+native.native_samples+" 个 120 Hz 物理采样，"+native.transitions+" 个完整的 30 Hz 状态转移。每个转移保存随后四次实际下发的位置和速度目标。"));
      el("code",details(collection,"原生控制指令 ZIP 的 SHA-256"),native.sha256);
    }
    const paired=physicalReport?.paired_native_commands;
    for (const rec of physicalReport?.additional_controls || []) {
      if (!["A12_b50_3_setup_21211_native_commands.zip","A8_81001_native_commands.zip","A12_b50_3_setup_21211_rgb_native_commands.zip","A8_81001_rgb_native_commands.zip"].includes(rec.file) || !/^[a-f0-9]{64}$/.test(rec.sha256)) continue;
      const row=el("p",collection);
      const a=el("a",row,"下载 "+rec.task+" 种子 "+rec.seed+(rec.frames?" 的双视角、状态和原生控制指令合包":" 的原生控制指令"));
      a.href=bundleBase+rec.file; a.download=rec.file;
      row.append(document.createTextNode("　"+rec.native_samples+" 个 120 Hz 物理采样，"+rec.transitions+" 个完整的 30 Hz 状态转移。"));
      if (rec.frames) row.append(document.createTextNode("两路相机各 "+rec.frames+" 帧。"));
      el("code",details(collection,rec.task+" 原生控制指令 ZIP 的 SHA-256"),rec.sha256);
    }
    if (paired?.file==="A4_41001_rgb_native_commands.zip" && /^[a-f0-9]{64}$/.test(paired.sha256)) {
      const row=el("p",collection);
      const a=el("a",row,"下载 A4 双视角、状态和原生控制指令合包");
      a.href=bundleBase+paired.file; a.download=paired.file;
      row.append(document.createTextNode("　头部和 Arm0 腕部各 "+paired.frames+" 帧，按同一物理 tick 对齐 "+paired.transitions+" 个转移。计入种子 41001 一次。"));
      el("code",details(collection,"双视角和控制指令合包的 SHA-256"),paired.sha256);
    }
    try {
      const reply=await fetch(bundleBase+"collections.json");
      if (reply.ok) {
        const batches=await reply.json();
        if (batches.length) {
          el("h3",collection,"下载训练批次");
          el("p",collection,"每个 ZIP 包含按训练种子筛选的完整 LeRobot v2.1 状态与动作记录、统计量和校验清单。首条样本也在对应批次中。");
          const names={A4:"加热浓缩",A12_b50_3_setup:"称量杯上秤",A8:"取出坩埚"};
          for (const b of batches) {
            if (!Object.hasOwn(names,b.task) || !/^[A-Za-z0-9_]+\.zip$/.test(b.file) || !/^[a-f0-9]{64}$/.test(b.sha256)) continue;
            const row=el("p",collection);
            const a=el("a",row,names[b.task]+" · 下载 ZIP");
            a.href=bundleBase+b.file; a.download=b.file;
            row.append(document.createTextNode("　接收 "+b.admitted+" / "+b.attempted+" 次 · "+b.frames.toLocaleString("zh-CN")+" 帧 · "+b.fps+" fps"));
            el("code",details(collection,names[b.task]+" ZIP 的 SHA-256"),b.sha256);
          }
        }
      }
    } catch (error) {
      console.warn("训练批次索引加载失败",error);
    }
    if (data.collection.artifacts?.length) {
      const files=el("div",collection);
      el("h3",files,"已核验的状态与动作样本");
      el("p",files,"每条记录包含关节与底盘状态、动作、仿真 tick 和子步骤。头部与腕部图像另行核验。");
      for (const sample of data.collection.artifacts) {
        const row=el("p",files);
        const a=el("a",row,sample.operation+" · 下载 Parquet");
        a.href=sample.url; a.download=sample.url.split("/").pop();
        row.append(document.createTextNode("　"+sample.frames+" 帧 · "+sample.fps+" fps · 训练种子 "+sample.seed));
        const sampleView=Object.values(witnesses).find(w=>w.kind==="image" && w.task===sample.task && w.seed===sample.seed);
        if (sampleView) {
          const imageLink=el("a",row,"查看同 tick 头部与腕部抽帧");
          imageLink.className="sample-view";
          imageLink.href=sampleView.url;
        }
        const hash=details(files,sample.task+" 样本 SHA-256");
        el("code",hash,sample.sha256);
      }
    }
    if (data.collection.batch_results) {
      const trials=details(collection,"训练扰动逐种子判定");
      const seedRows=[];
      for (const [task,seeds] of Object.entries(data.collection.batch_results)) {
        for (const [seed,outcome] of Object.entries(seeds)) {
          seedRows.push([task,seed,outcome.accepted ? "AG6 通过" : "未通过",outcome.reasons.join(" · ") || "—"]);
        }
      }
      table(trials,["任务","种子","采集判定","触发项"],seedRows);
    }
    try {
      const response=await fetch(bundleBase+"paired-episodes.json");
      if (response.ok) {
        const raw=await response.json();
        const ready=raw.filter(item=>/^[A-Za-z0-9_]+\.zip$/.test(item.file) && /^[a-f0-9]{64}$/.test(item.sha256));
        if (ready.length) {
          el("h3",collection,"头部与腕部全程配对样本");
          el("p",collection,"每包包含该训练种子的原始 Parquet 和两路同 tick 的视频。样本已计入对应的数值训练批次。");
          for (const r of ready) {
            const line=el("p",collection);
            const a=el("a",line,r.task+" · 种子 "+r.seed+" · 下载配对包");
            a.href=bundleBase+r.file; a.download=r.file;
            line.append(document.createTextNode("　每路 "+r.frames+" 帧 · "+r.fps+" fps"));
            el("code",details(collection,"配对包 SHA-256"),r.sha256);
          }
        }
      }
    } catch (error) { console.warn("配对样本索引读取失败",error); }
    if (physicalReport?.training_sample_audit) {
      const report=physicalReport.training_sample_audit,receipt=report.receipt;
      const panel=details(collection,"训练数据逐帧复验 · "+receipt.totals.verified_transitions+" 个状态转移");
      el("p",panel,"在采集作业中选择 verify 可重新检查三个数据包。每条 30 Hz 动作标签包含下一帧的 22 路实测关节位置和相邻帧间的四轮平均转速。每条轨迹的末帧在包内没有下一帧，转移数按帧数减一计算。120 Hz 原生指令可单独下载。");
      table(panel,["任务","已判种子","入选","剔除","数值帧","复验转移","与留出种子重合"],
        report.batches.map(b=>[b.task,String(b.attempted),String(b.admitted),String(b.excluded),String(b.frames),String(b.verified_transitions),String(b.heldout_overlap)]));
      el("p",panel,"本批共 "+receipt.training_attempts+" 个训练种子，预登记留出种子共 "+report.holdout_count+" 个，两个集合重合 "+receipt.heldout_overlap+" 个。");
      if (/^[0-9]{1,20}$/.test(receipt.job)) el("a",panel,"查看此次采集归档复验回执").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+receipt.job;
    }
    if (physicalReport?.camera_mounts?.length) {
      const panel=details(collection,"头部与腕部相机安装位姿");
      el("p",panel,"将已渲染画面的相机参数变回同一 tick 的底盘或活动手坐标系，逐帧核对登记的安装位姿。A8 换手时，腕部画面随动作切换到另一只手。");
      table(panel,["样本","核验帧对 / 全集","头部安装误差 mm","腕部安装误差 mm","切换动作手次数"],
        physicalReport.camera_mounts.map(m=>[m.episode,m.frames+" / "+m.expected,m.head.max_mount_translation_error_mm.toFixed(6),m.wrist.max_mount_translation_error_mm.toFixed(6),String(m.wrist.mount_changes.length)]));
    }
    const policy = details(collection, "预登记留出设计与策略评测");
    table(policy, ["采集任务","用途","每项预留次数"], data.policies.map(t=>[t.id,t.name,t.n]));
    el("p", policy, data.collection.policy);
    for (const sample of physicalReport?.wrist_contact_frames || []) {
      const frames=sample.rows.reduce((sum,r)=>sum+r.frames,0);
      const inside=sample.rows.reduce((sum,r)=>sum+r.inside,0);
      const panel=details(collection,sample.episode+" 腕部画面 · "+inside+" / "+frames+" 帧投影落在中央 80%");
      el("p",panel,"按动作列出距画面边缘最近的一帧。青色、绿色和粉色分别标记左右指垫中心和杯口中心，黄色框为中央 80%。");
      const img=el("img",panel);
      img.alt=sample.episode+" 各接触窗口的实测腕部帧和投影";
      img.loading="lazy"; img.width=256*sample.rows.length; img.height=314;
      img.style.maxWidth="100%"; img.style.height="auto";
      img.src="data:image/jpeg;base64,"+sample.jpeg_base64;
    }
    if (physicalReport?.vessel_stability) {
      const records=Object.entries(physicalReport.vessel_stability.episodes);
      const rows=records.flatMap(([name,episode])=>episode.rows.map(r=>[
        name,r.row,String(r.centred_windows),r.hf_mm.toFixed(3),r.hf_deg.toFixed(3),
        String(r.hf_exceedances),r.hf_exceedances ? "超限" : "通过"
      ]));
      const panel=details(collection,"持杯与持坩埚稳定性 · "+rows.filter(r=>r[6]==="超限").length+" / "+rows.length+" 个动作超限");
      el("p",panel,"按 120 Hz 还原夹持期间物体在手内的位姿，用总部的 17 tick 居中滤波器测量高频抖动。窗口两端各排除 8 tick，B2 上限为 0.5 mm 和 0.5°。采集批次的 AG6 判定另列在逐种子表中。");
      table(panel,["训练样本","动作","完整滤波窗口","高频位移峰值 mm","高频角度峰值 °","超限次数","B2"],rows);
    }
    if (physicalReport?.rendered_vessels?.length) {
      const panel=details(collection,"B1 同步渲染 · 持杯与持坩埚");
      el("p",panel,"每个物理时刻同时核对头部和腕部画面，比较渲染与原生物体在手坐标系里的位置。B1 位移上限为 0.5 mm。");
      table(panel,["样本","动作","两路均核对 / 原生窗口帧","位移误差峰值 mm","超限帧"],physicalReport.rendered_vessels.flatMap(s=>
        Object.entries(s.rows).map(([id,r])=>[s.episode,id,r.paired+" / "+r.examined,r.paired?r.peak_mm.toFixed(6):"—",String(r.above_tolerance)])));
    }
    if (physicalReport?.a8_hold_windows) {
      const panel=details(collection,"A8 种子 81001 · 已采齐的持坩埚窗口");
      table(panel,["动作","两相机同 tick / 窗口帧","两指与坩埚口投影落在中央 80%","手内位置误差峰值 mm"],
        physicalReport.a8_hold_windows.map(r=>[r.row,r.paired+" / "+r.examined,String(r.inside),r.peak_mm.toFixed(6)]));
      el("p",panel,"s78 的腕部原帧在炉腔内偏暗。投影位置和两路位姿同步可逐帧复查，遮挡与照明仍需复核。");
    }
    if (physicalReport?.a8_hold_pixels) {
      const f=physicalReport.a8_hold_pixels;
      const panel=details(collection,"A8 炉内取坩埚 · 六个时刻的原始亮度");
      el("p",panel,"每个动作取起始、中点和末帧。每组三列的上排为头部，下排为腕部，图片保留原曝光。腕部画面中央区域的灰度中位数如下，量程 0–255。");
      table(panel,["动作","仿真 tick","中央区域灰度中位数"],f.frames.filter(r=>r.view==="wrist").map(r=>[r.row,String(r.tick),String(r.p50)]));
      const img=el("img",panel);img.alt="A8 入炉抓取与移出过程中同 tick 的头部和腕部图像";img.loading="lazy";
      img.width=768;img.height=1144;img.style.maxWidth="100%";img.style.height="auto";img.src="data:image/jpeg;base64,"+f.jpeg_base64;
    }
    if (physicalReport?.a8_handle_framing) {
      const f=physicalReport.a8_handle_framing;
      const total=f.rows.reduce((n,r)=>n+r.frames,0),inside=f.rows.reduce((n,r)=>n+r.inside,0);
      const panel=details(collection,"A8 炉门把手与两指 · "+inside+" / "+total+" 帧投影落在中央 80%");
      el("p",panel,"每个夹持动作取最靠近画面边缘的一帧。青色和绿色标记两指，粉色标记随门运动的把手抓点。");
      const img=el("img",panel);img.alt="A8 炉门把手抓点和两指的腕部原帧投影";img.loading="lazy";
      img.width=256*f.rows.length;img.height=306;img.style.maxWidth="100%";img.style.height="auto";
      img.src="data:image/jpeg;base64,"+f.jpeg_base64;
    }
    if (physicalReport?.a8_door_images) {
      const shot=physicalReport.a8_door_images;
      const panel=details(collection,"A8 种子 81001 · 炉门抓取、打开与换手支撑");
      el("p",panel,"每列来自同一物理时刻，上方为头部、下方为动作手腕部。取样时刻为 "+shot.frames.map(r=>r.tick).join("、")+" tick。");
      const img=el("img",panel);
      img.alt="A8 打开炉门及换手支撑的三对原生回放图像";
      img.loading="lazy";img.width=768;img.height=562;img.style.maxWidth="100%";img.style.height="auto";
      img.src="data:image/jpeg;base64,"+shot.jpeg_base64;
    }
    const evaluation = section("evaluation", "整链评测");
    jobLink(evaluation,"evaluation","重新评测整链原始日志");
    el("p", evaluation, "运行器按操作计数。F4 单独计入自动生成的移动行，下表的通过、失败和缺证均以同一运行的机器人行为分母。局部回放的表外范围不纳入整链结论。");
    table(evaluation, ["记录","运行范围","运行器 OK / 已执行","已执行机器人行 · 通过 / 失败 / 缺证","整张步骤表 · F4 通过 / 机器人行","首个运行器中断"], data.runs.map(r=>{
      const h=r.headline;
      return [r.label,r.scope,r.ok+" / "+r.steps,
        [r.observed_robot.pass,r.observed_robot.fail,r.observed_robot.missing].join(" / "),
        h.robot_passed_first_attempt+" / "+h.robot_steps,r.first_fail || "范围内均执行"];
    }));
    if (acceptance) {
      el("h3",evaluation,"成员整链验收"+acceptance.status);
      el("p",evaluation,"执行 "+acceptance.source+" 有 "+acceptance.unobserved+" 个计划操作未记录。F4 按有记录的行计数，含导航。实测超限行按行去重。");
      table(evaluation,["子任务","已记录 / 计划操作","F4 通过 / 失败 / 缺证","实测超限行","运行情况"],
        acceptance.operations.map(op=>[op.id,op.observed+" / "+op.planned,[op.f4.pass,op.f4.fail,op.f4.missing].join(" / "),
          op.observed?String(op.exceeding_rows.length):"—",op.first_stop?"中断于 "+op.first_stop:op.observed===0?"未到达":op.observed===op.planned?"已执行完":"部分执行"]));
    }
    list(evaluation, data.evaluation);
    const gateRows=data.runs.filter(r=>r.ag6).map(r=>[r.label,r.ag6.verdict,
      Object.entries(r.ag6.gates).filter(([,ok])=>!ok).map(([name])=>name).join(" · ") || "全部通过"]);
    if (gateRows.length) table(collection, ["复现记录","AG6","未达标门槛"], gateRows);

    const link = el("a", evaluation, "下载逐行证据及输入 SHA-256（JSON）");
    link.href="data/solgel-workflow.json"; link.download="solgel-workflow.json";
    if (physicalReport?.member_run) {
      const memberFile=el("a",evaluation,"下载本次成员整链的逐行复评、底盘实测和输入校验值");
      memberFile.href=physicalURL; memberFile.download="physical-diagnostics.json";
    }
    if (physicalReport?.qualified_cold_progress) {
      const p=physicalReport.qualified_cold_progress;
      el("h3",execution,"通过 H04 独立复验后的整链冷启动");
      const state=({running:"运行中",scoring:"运行摘要已生成，等待评测回执",evaluated:"已评测",unconfirmed:"最近已记录，当前进程未确认",ended_without_summary:"原生进程已结束，缺少运行摘要"})[p.status];
      el("p",execution,p.utc.slice(0,19).replace("T"," ")+" UTC 快照 · "+state+" · 已记录 "+p.observed+" / "+p.planned+" 个计划操作，运行器通过 "+p.runner_ok+" 个，最近一行 "+p.last_row+"。");
      el("p",execution,"从 k01 冷启动，快照含同一次原生运行的日志前缀及 H04 输入校验值。");
      if (p.status==="ended_without_summary") {
        el("p",execution,"最后一次写日志在 "+p.log_modified_utc.slice(0,19).replace("T"," ")+" UTC。完整日志前缀止于 "+p.last_row+"，退出原因未记录。");
      }
      if (p.status==="unconfirmed" && p.log_modified_utc) {
        el("p",execution,"日志最后更新于 "+p.log_modified_utc.slice(0,19).replace("T"," ")+" UTC，最近一次查询未能确认原生进程。");
      }

      if (physicalReport.cold_observer_job) {
        const note=el("p",execution,"在整链执行入口选择 observe 查看已启动作业，选择 start 启动成员基线。");
        el("a",note,"查看状态查询作业").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+physicalReport.cold_observer_job;
      }

    }
    if (physicalReport?.cabinet_51) {
      const c=physicalReport.cabinet_51;
      el("h3",execution,"dev Isaac 5.1 柜前回放");
      el("p",execution,c.run+" · k01 至 "+c.last_row+"，"+c.actions+" / 12 个计划操作通过。Arm1 开门角度 "+c.door_deg+"°。完成于 "+c.end.slice(0,19).replace("T"," ")+" UTC。");
    }
    const subs=section("subtasks","子任务评测");
    jobLink(subs,"subtask","按执行编号复评或独立回放子任务");
    const plateScores=physicalReport?.plate_member_scores;
    if (plateScores) {
      const names={"plate-4090-control":"原抓杯动作","plate-4090-high":"高位转腕后垂直下降","plate-4090-s23":"从称量台首次取杯开始","plate-4090-seed":"回用同一放置点的抓杯关节种子"};
      el("h3",evaluation,"复评 4090 原生抓放杯试验");
      el("p",evaluation,"在整链评测表单的 source 填写下表编号，可用冻结 F4 重算该次记录，并查看 H01–H14 各自的实际覆盖。");
      table(evaluation,["运行编号","试验","起始行","H04 已执行 / 计划操作","H05 已执行 / 计划操作","首个失败行"],
        Object.entries(plateScores.cases).map(([key,c])=>[key,names[key],c.start,...c.operations.map(op=>op.recorded+" / "+op.planned),c.first_fail??"—"]));
      el("a",evaluation,"查看从 s23 开始的整表复评回执").href=plateScores.jobs.evaluation.link;
      el("h3",subs,"按操作复评 4090 原始记录");
      el("p",subs,"在子任务评测表单选 score，填写同一运行编号，再选 H01–H14。每次作业核对原始日志、步骤表和冻结评分结果。");
      el("a",subs,"查看 plate-4090-seed 的 H05 复评与搅拌读回").href=plateScores.jobs.subtask.link;
      const runs=physicalReport.h04_upstream.plate_runs;
      const longRun=runs.c51_s23_h04_h05, load=longRun.s26_loaded_drive, stir=longRun.stirrer;
      el("p",subs,"从 s23 开始的同一次运行分别加入 "+longRun.water_ml.s28.toFixed(1)+" mL、"+longRun.water_ml.s29.toFixed(1)+" mL 水。回盖"+(longRun.thread_engaged?"接合":"未接合")+"，搅拌器在 "+stir.good+" / "+stir.samples+" 次采样中读到杯在台且转速达到 "+stir.rpm.join(" / ")+" rpm。");
      const jerk=load.worst_50ms.jerk_m_s3, phase=load.jerk_phase;
      el("p",subs,"s26 载杯到站误差 "+(load.arrived.pos_err_m*1000).toFixed(1)+" mm，杯在 Arm0 中滑移 "+load.slip_mm.Arm0.toFixed(1)+" mm。50 ms 采样的加加速度峰值 "+jerk.peak.toFixed(3)+" m/s³，门槛 "+jerk.limit.toFixed(1)+" m/s³。"+(phase?"峰值发生在第 "+phase.segment+" 段行驶前转动车轮朝向时。":""));
      const seeded=runs.s30g_pick_seed, placement=seeded.s30g;
      if (placement?.seat_from_pick_used && placement.seat?.released) {
        const seat=placement.seat;
        el("p",subs,"Arm1 在 s30g 找到了原杯位的抓杯关节姿态。杯底接触支撑后松手，实测支撑力 "+seat.guard.load_N.toFixed(3)+" N，杯位误差 "+(seat.xy_error_m*1000).toFixed(1)+" mm。");
      }
      if (seeded.s32_transport) {
        table(subs,["s32.move 接触连杆","接触对象","接触峰值 / 门槛","当时底盘离起点"],seeded.s32_transport.contacts.map(c=>[c.link,c.partner??"—",c.peak_N.toFixed(1)+" / "+seeded.s32_transport.threshold_N+" N",c.base_displacement_mm.toFixed(2)+" mm"]));
      }
      const h05=plateScores.jobs.subtask.h05;
      if (h05) {
        el("p",subs,"该次 H05 实测 "+h05.recorded+" / "+h05.planned+" 个计划操作，接收杯预检共 "+h05.receiver_precheck_samples+" 次。"+(h05.native_boundary.status==="recorded"?"已核对完整 H04 与 H05 的同次交接。":"本次自 s30a 起步，完整 H04 至 H05 的交接仍需从 s23 起步复验。"));
        if (h05.portion_rows.length) table(subs,["加液行","目标量","实测量","物料守恒","出流时搅拌读回"],
          h05.portion_rows.map(p=>[p.row,p.requested_ml+" mL",Number.isFinite(p.measured_ml)?p.measured_ml+" mL":"无读数",p.material?.conserved?"通过":"未证实",p.stirring_at_flow]));
      }
      const receiver=physicalReport.h04_upstream.h05_receiver_routes;
      if (receiver) {
        const seat=receiver.candidate;
        el("p",subs,"H05 接收杯工位 I2_Kp 的原位置在 3 cm / 2° 到站容差下未通过底盘和手臂占地检查。候选 ("+seat[0]+", "+seat[1]+", "+seat[2]+"°) 的两段规划均正向入台，仍待持杯行驶与抓放实测。");
        table(subs,["H05 规划行","末段直行","末端规划微调"],receiver.routes.map(r=>[r.row,r.final_approach.length_m.toFixed(2)+" m",(r.final_snap_m*100).toFixed(1)+" cm"]));
      }
      const keys={"plate-4090-control":"s30b_park_native","plate-4090-high":"s30f_high_plate","plate-4090-s23":"c51_s23_h04_h05","plate-4090-seed":"s30g_pick_seed"};
      table(subs,["运行编号","s30f 连杆峰值","冻结 F4 通过 / 实测行","s30g 放杯结果","失败阶段"],Object.entries(keys).map(([key,tr])=>{
        const r=runs[tr],impact=r.s30f?.link_contact?.peak_N;
        return [key,Number.isFinite(impact)?impact.toFixed(1)+" N":"—",r.passed+" / "+r.scored_rows.length,r.s30g?.code??"未执行",r[r.first_fail]?.where??r[r.first_fail]?.phase??"—"];
      }));
    }
    if (physicalReport?.connected_trials) {
      const cases=Object.entries(physicalReport.connected_trials);
      el("h3",evaluation,"H04 至 H05 连续运行与 H05 持杯复验");
      el("p",evaluation,"将运行编号填入整链评测的 source，可重算 H01–H14 在该次运行的覆盖。在子任务表单选择 score 与同一编号，可逐行复评 H04 或 H05。");
      table(evaluation,["运行编号","起始行","H04 成功 / 实际 / 计划","H05 成功 / 实际 / 计划","完整 H04 交接","首个失败行"],cases.map(([key,r])=>{
        const cover=op=>{const c=r.operations[op];return c.successful+" / "+c.recorded+" / "+c.planned;};
        return [key,r.start,cover("H04"),cover("H05"),r.boundary.status==="recorded"?"已核对":"本次未证实",r.first_fail??"无"];
      }));
      const jobs=physicalReport.connected_member_jobs;
      if (jobs) {
        el("a",evaluation,"查看连续 H04 运行的逐行复评结果").href=jobs.evaluation.link;
        el("a",subs,"查看 H05 持杯运输与首份加液的复评结果").href=jobs.subtask.link;
      }
      for (const [key,r] of cases) {
        const box=details(subs,key+" · 载杯运输与实际加液");
        const move=r.s32_transport;
        if(move) el("p",box,"s32 运输结果 "+move.code+"，连杆峰值 "+move.peak_N.toFixed(1)+" N，门槛 "+move.threshold_N+" N。");
        if(r.h05.portions.length) table(box,["实际加液行","目标","实测","出流时搅拌读回"],r.h05.portions.map(v=>[v.row,v.requested_ml+" mL",Number.isFinite(v.measured_ml)?v.measured_ml+" mL":"无读数",v.stirring_at_flow]));
        else el("p",box,"本次没有加液行记录。");
      }
    }
    if (formal) {
      el("h3",subs,"柜前与搅拌加液复验");
      table(subs,["运行","现场","范围","原生操作通过 / 已执行","冻结 F4 通过 / 含移动","末行","首个失败"],formal.segments.map(s=>[
        s.run,s.platform,s.scope,s.ok+" / "+s.actions,s.f4_pass+" / "+s.observed,s.last,s.first_fail??"无"]));
      el("h3",evaluation,"正式候选配置的清单 C");
      table(evaluation,["运行","通过","失败","未测齐"],formal.segments.map(s=>[
        s.run,String(s.checklist.pass??0),String(s.checklist.fail??0),String(s.checklist.unmeasured??0)]));
      const receipts=el("p",evaluation);
      el("a",receipts,"整链归档评测回执").href=formal.archive_jobs.evaluation;
      receipts.append(document.createTextNode("　"));
      el("a",receipts,"H05 归档评测回执").href=formal.archive_jobs.subtask;
    }
    if (physicalReport?.h05_entry_clearance) {
      const r=physicalReport.h05_entry_clearance;
      el("h3",subs,"H05 首份加液的停臂对照");
      const j1=r.arm0_j1_rad.toFixed(3);
      el("p",subs,"Arm0 第一关节实测 "+j1+" rad 时，"+r.start_deg+"° 起始倾转通过双臂净空检查。持杯臂未找到同时通过安全高度与连杆净空检查的横移路径。出流采样 "+r.flow_ticks+" 个，实测连杆接触峰值 "+r.peak_link_N.toFixed(1)+" N。");
    }
    if (physicalReport?.h04_h05_motion) {
      el("h3",evaluation,"载杯到站与运动质量");
      el("p",evaluation,"按同次底盘轨迹在六个采样相位上重算 50 ms 运动峰值。");
      const movements=Object.entries(physicalReport.h04_h05_motion);
      const labels={speed_m_s:"速度 (m/s)",acceleration_m_s2:"加速度 (m/s²)",jerk_m_s3:"加加速度 (m/s³)",yaw_deg_s:"角速度 (°/s)",yaw_deg_s2:"角加速度 (°/s²)"};
      table(evaluation,["载杯行","指标","实测峰值","上限","判定"],movements.flatMap(([row,motion])=>
        Object.entries(motion.measures).map(([name,measure])=>[row,labels[name],measure.peak.toFixed(3),String(measure.limit),measure.passed?"通过":"超限"])));
    }
    if (physicalReport?.h05_dock) {
      const {crossing,hold,screen,dock_replay}=physicalReport.h05_dock;
      const panel=details(subs,"H05 持杯稳定性与加料停靠点");
      table(panel,["原停靠点操作","高频位移 mm","高频转角 °","超过 0.5 mm 或 0.5° 的时刻数","B2"],hold.map(r=>[r.row,r.hf_mm.toFixed(3),r.hf_deg.toFixed(3),String(r.hf_exceedances),r.b2_pass?"通过":"超限"]));
      const carry=hold.find(r=>r.row==="s32.move");
      if(carry) el("p",panel,"载杯行驶时最大倾角 "+carry.tilt_rad.toFixed(5)+" rad，上限 "+carry.tilt_limit_rad+" rad。");
      el("p",panel,"原停靠点检查了 "+crossing.trials+" 条横移候选，"+crossing.arm+" 条触发双臂间距保护，"+crossing.height+" 条低于工具安全高度。实际出流采样 "+crossing.flow_ticks+" 个。");
      el("p",panel,"候选站位 ("+screen.station.join(", ")+") 的到站偏差抽样通过 "+screen.passed+" / "+screen.arrivals+" 组，共检查 "+screen.joints+" 个关节构型。");
      if(dock_replay){
        const c=dock_replay.covered;
        el("p",panel,"候选站位独立 Isaac 回放已记录 "+c.recorded+" / "+c.planned+" 项，成功 "+c.successful+" 项。首个失败行 "+(dock_replay.first_fail??"无")+"。");
        if(dock_replay.doses.length) table(panel,["候选加料行","运行结果","出流采样","实测转移量"],dock_replay.doses.map(r=>[r.row,r.code,String(r.flow_samples??"无读数"),r.readback_ml==null?"无读数":r.readback_ml.toFixed(2)+" mL"]));
      }
    }
    if (physicalReport?.h05_tilt_branches) {
      const r=physicalReport.h05_tilt_branches;
      el("h3",subs,"H05 持杯臂倾转关节解");
      el("p",subs,"从相同抓杯前状态重放，检查 "+r.checked+" 组完整关节解，"+r.cleared+" 组通过倾转及入口净空检查。H05 已执行 "+r.covered.recorded+" / "+r.covered.planned+" 项。");
      table(subs,["加液行","运行器结果","实际出流采样","实测转移量"],r.doses.map(d=>[d.row,d.code,d.flow_samples,Number.isFinite(d.transferred_ml)?d.transferred_ml.toFixed(2)+" mL":"无读数"]));
    }
    if (physicalReport?.h04_upstream) {
      const record=physicalReport.h04_upstream.upstream, drive=record.carry, release=record.placement;
      const panel=details(subs,"H04 从称量台取杯、运输和落台 · 4090 同次运行");
      el("p",panel,"起点采用 C51 在 S2_L 的 "+record.source.source_bodies+" 个实测刚体位姿和 "+record.source.source_dof+" 个关节位置。三扇门和仪器由参考存档初始化。机器人抓起烧杯，行驶 "+drive.path_m.toFixed(3)+" m，松手后杯位误差 "+(release.xy_error_m*1000).toFixed(1)+" mm。物料账本记录 "+record.ledger_solids_g.toFixed(3)+" g 固体，物理杯重 "+release.support.weight_N.toFixed(3)+" N。");
      let approach="距 I2 目标点最后 20 cm 内记录 "+drive.terminal_samples+" 个物理时刻，底盘向台沿前进 "+(drive.terminal_forward_m*100).toFixed(2)+" cm，横向跨度 "+drive.terminal_lateral_mm.toFixed(2)+" mm";
      if (Number.isFinite(drive.terminal_max_heading_error_deg)) approach+="，相对进站朝向最大偏差 "+drive.terminal_max_heading_error_deg.toFixed(2)+"°，底盘 y 最低 "+drive.terminal_min_y_m.toFixed(3)+" m";
      el("p",panel,approach+"。");
      const limits={speed_m_s:"速度 m/s",acceleration_m_s2:"加速度 m/s²",jerk_m_s3:"加加速度 m/s³",yaw_deg_s:"转速 °/s",yaw_deg_s2:"转动加速度 °/s²"};
      table(panel,["载杯运动指标","50 ms 实测峰值","门槛","结果"],Object.entries(drive.worst_50ms).map(([k,v])=>[limits[k],v.peak.toFixed(3),String(v.limit),v.passed?"通过":"超限"]));
      const verdict={pass:"通过",fail:"失败",missing:"缺证"};
      table(panel,["原生行","冻结 F4"],record.scored_rows.map(([row,score])=>[row,verdict[score]??score]));
      const variants=physicalReport.h04_upstream.comparisons;
      if (Object.keys(variants).length) {
        const entries=Object.entries(variants);
        const labels={c51_upstream_deeper:"降低瓶盖抓持高度",c51_loaded_profile:"降低抓持高度并调整载杯轮速"};
        table(panel,["同源运行","冻结 F4 通过 / 实测行","首个失败行","运行器代码","失败阶段","失败时瓶盖滑移","H05 实测 / 计划行"],
          [["reference",record],...entries].map(([k,r])=>{
            const stop=r[r.first_fail];
            return [labels[k]??"参考抓持高度",r.passed+" / "+r.scored_rows.length,r.first_fail??"—",
              stop?.code??"—",stop?.phase??"—",Number.isFinite(stop?.drift_mm)?stop.drift_mm.toFixed(3)+" mm":"—",r.h05_recorded+" / "+r.h05_planned];
          }));
        if (variants.c51_loaded_profile?.carry) {
          table(panel,["运动指标","参考控制峰值","调整轮速后的峰值","门槛"],
            Object.entries(variants.c51_loaded_profile.carry.worst_50ms).map(([k,v])=>[limits[k],
              drive.worst_50ms[k].peak.toFixed(3),v.peak.toFixed(3),String(v.limit)]));
        }
      }
      const screen=physicalReport.h04_upstream.pre_drive;
      if (screen) {
        el("p",panel,"从原抓杯位置出发，空闲 Arm0 转向行驶姿态时与持杯 Arm1 的第 5 连杆相碰。接触峰值 "+screen.peak_N.toFixed(1)+" N，门槛 "+screen.limit_N+" N。相碰时底盘距该行起点 "+screen.base_displacement_at_impact_mm.toFixed(3)+" mm。");
      }
      const park=physicalReport.h04_upstream.park_trial;
      if (park) {
        const m=park["s30b.move"];
        el("p",panel,"独立复验从放回水瓶后的 s30a 开始，恢复 "+park.source.source_bodies+" 个刚体。s30b 指定空闲臂向外停放。");
        table(panel,["s30b 运输结果","两臂连杆峰值","冻结 F4 通过 / 实测行","首个失败行","H05 实测 / 计划行"],
          [[m?.code??"未执行",m?.link_contact?m.link_contact.peak_N.toFixed(1)+" N":"—",park.passed+" / "+park.scored_rows.length,
            park.first_fail??"—",park.h05_recorded+" / "+park.h05_planned]]);
        if (m?.carry_preparation?.Arm1?.ok===false) el("p",panel,"持杯臂的紧凑运输姿态求解失败，机器人沿用抓杯后的姿态完成这段行驶。");
        const contact=park[park.first_fail]?.link_contact;
        if (contact && !contact.ok) {
          const peak=Object.values(contact.hits).find(h=>h.N===contact.peak_N);
          const other=Object.entries(peak?.partners??{}).find(([,n])=>n===contact.peak_N)?.[0];
          el("p",panel,park.first_fail+" 连杆接触峰值 "+contact.peak_N.toFixed(1)+" N，门槛 "+contact.threshold_N+" N。"+(other?"接触对象 "+other:""));
        }
      }
    }
    if (physicalReport?.s29r_thread_alignment) {
      const g=physicalReport.s29r_thread_alignment;
      const panel=details(subs,"H04 回盖 · 瓶口与瓶盖的逐帧对中");
      el("p",panel,"每个物理时刻同时检查滑架位置、径向和轴向距离、旋转角及倾角。最后一列取指垫接触点中心相对瓶盖顶面的高度，正值表示在顶面上方。");
      const labels={s27_standoff_cap:"参考控制",s29r_feedback:"指端位置反馈",s29r_precision:"收紧 IK 判定容差",s29r_staged:"分段下压",
        c51_upstream_deeper:"从 S2_L 抓杯，降低瓶盖抓持高度",c51_loaded_profile:"从 S2_L 抓杯，降低抓持高度并调整轮速",archive:"dev 存档接合时刻"};
      table(panel,["回盖控制","五项同时达标帧 / 核查帧","最接近接合时的径向误差 mm","末次采样指垫高度 mm"],
        [...Object.entries(g.local),["archive",g.archived_dev_engagement]].map(([key,r])=>[
          labels[key]??key,r.passed_together+" / "+r.samples,r.closest.radial_mm.toFixed(3),
          r.pad_band?(-r.pad_band.last_below_top_mm).toFixed(3):"—"]));
      for (const [key,r] of Object.entries(g.local)) {
        const e=r.engagement;
        if (e) el("p",panel,labels[key]+"在 tick "+e.tick+" 接合，径向误差 "+e.radial_mm.toFixed(3)+" mm。");
      }
    }
    if (physicalReport?.s27_local_entry) {
      const trials=physicalReport.s27_local_entry.runs;
      const panel=details(subs,"H04 取水前进站和抓瓶 · 4090 独立复验");
      el("p",panel,"本组试验从 dev 的 s27 空手存档开始，候选站位将起始底盘向外移 13 cm。前一步 s26 的实测放杯记录见上方从称量台取杯的同源运行。");
      const names={s27_guarded:"原始起点，共用默认包络",s27_sized_original:"原始起点，分层包络",
        s27_standoff:"候选站位，参考抓法",s27_standoff_pick:"候选站位，42 mm 抓高、24° 俯角",s27_standoff_cap:"候选站位，修正递瓶位姿"};
      table(panel,["试验","进站","终点 20 cm 内横向跨度","抓瓶","抓瓶连杆峰值","开盖","首个失败行","H05 已记录行数"],
        Object.entries(trials).map(([key,v])=>[names[key],v.arrived.ok?"到达":"路线未通过",
          v.approach?v.approach.lateral_span_mm.toFixed(2)+" mm":"—",v.pick?.code??"未执行",
          v.pick?.contact?v.pick.contact.peak_N+" N":"—",v.cap?.code??"未执行",v.first_fail??"—",String(v.h05_rows)]));
      if (physicalReport.s27_local_f4) {
        const scores=physicalReport.s27_local_f4;
        table(panel,["回盖控制","冻结 F4 逐行复评","瓶盖在手指间最大偏移","H05 实际行"],
          [["s27_standoff_cap","参考控制"],["s29r_feedback","指端实测位置反馈"]].map(([key,label])=>{
            const s=scores[key];
            return [label,s.scored_rows.map(([row,outcome])=>row+" "+(outcome==="pass"?"通过":"失败")).join("，"),
              s.recap.max_drift_mm.toFixed(3)+" mm",s.h05_recorded+" / "+s.h05_planned];
          }));
      }
    }
    el("p",subs,"选择 H01–H14 和运行来源。score 复算这次整链中该项的实际记录，replay 从这次运行保存的入口独立执行该项。");
    el("p",subs,"按当前 SOP 的 14 个操作查看计划、对应运行行和实测量。旧表依据相同行号对应到 SOP，跨版本数据保留各自的运行来源；HQ 的相机、轨迹及关键帧验收另行记录。");
    {
      if (physicalReport) {
        const report=physicalReport;
        if (report.schema==="solgel-physical-diagnostics/1" && report.counts_toward_full_acceptance===false) {
          const snapshot=report.collection_snapshot;
          if (snapshot && /^[0-9]{1,20}$/.test(snapshot.request)) {
            const progress=el("p",collection,"采集回执（"+snapshot.utc.slice(0,16).replace("T"," ")+" UTC）　");
            el("a",progress,"查看该次作业").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+snapshot.request;
            table(collection,["采集任务","已尝试种子","已通过准入","计划尝试数"],
                  Object.entries(snapshot.batches).map(([name,v])=>[name,v.attempted,v.accepted,v.target]));
          }
          if (report.runtime && [report.runtime.original,report.runtime.repeat].every(id=>/^[0-9]{1,20}$/.test(id))) {
            el("h3",execution,"试剂柜停靠配置复测");
            el("p",execution,report.runtime.note);
            const jobs=el("p",execution);
            for (const [label,id] of [["首次成员运行",report.runtime.original],["修正配置后的整链运行",report.runtime.repeat]]) {
              if (jobs.childNodes.length) jobs.append(document.createTextNode("　"));
              el("a",jobs,label).href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+id;
            }
            if (/^[0-9]{1,20}$/.test(report.runtime.score_job||"")) {
              jobs.append(document.createTextNode("　"));
              el("a",jobs,"修正运行的终局复评回执").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+report.runtime.score_job;
            }
            el("p",evaluation,"运行表单默认复评最近完成的成员整链。也可填写指定的成员执行编号，或填写 frozen 复评历史基线。");
          }
          const panel=details(subs,"子任务物理诊断");
          const current=report.current_operation;
          if (current && [current.request,current.source].every(id=>/^[0-9]{1,20}$/.test(id))) {
            const row=el("p",subs,"成员整链 "+current.source+" 的 "+current.operation+" 已记录 "+current.observed+" / "+current.planned+" 个操作。");
            el("a",row,"查看同一整链的子任务复评回执").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+current.request;
          }
          const ex=report.operation_example;
          if (ex && [ex.request,ex.source].every(id=>/^[0-9]{1,20}$/.test(id))) {
            const coverage=Number.isInteger(ex.observed) ? "，覆盖 "+ex.observed+" / "+ex.planned+" 个操作" : "";
            const row=el("p",subs,"成员执行 "+ex.source+" 的 "+ex.operation+" 复评"+coverage+"。");
            el("a",row,"查看子任务复评作业").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+ex.request;
          }
          el("p",panel,"独立诊断用于定位中断原因。整链和各子任务的正式分数按原场景单列。");
          table(panel,["子任务","动作或条件","实测结果","判定"],report.rows);
          const source=el("a",panel,"下载诊断记录及输入、日志 SHA-256");
          source.href=physicalURL;
          source.download="physical-diagnostics.json";
        }
      }
    }
    if (physicalReport?.native_final_approach) {
      for (const [key,test] of Object.entries(physicalReport.native_final_approach)) {
        const full=key.startsWith("member_");
        const label=full?"成员整链基线":"H04 修正回放";
        const panel=details(full?evaluation:subs,label+" · N3 进站侧移 · "+test.exceeded+" 行实测超过 5 cm");
        el("p",panel,"用最后一个运动段距目标 20 cm 内的连续底盘采样计算侧移下界。"+test.total+" 次进站中，"+test.measurable+" 次至少留有两个采样点。低于限值的下界仍需完整轨迹确认。");
        table(panel,["动作","工位","末端采样数","侧移下界 cm","判定"],test.rows.map(v=>[
          v.row,v.station,String(v.sample_count),v.lateral_lower_bound_m===null?"—":(100*v.lateral_lower_bound_m).toFixed(1),
          v.over_5cm===true?"超限":v.over_5cm===null?"采样不足":"待完整轨迹"]));
      }
    }
    if (physicalReport?.i2_approach_candidate) {
      const v=physicalReport.i2_approach_candidate;
      const panel=details(subs,"H04 台前候选工位与离线检查");
      el("p",panel,"I2_N 候选坐标 ("+v.station.join(", ")+")，单位为米、米、度。四段路线的末段均沿台面法线驶入。");
      table(panel,["起点","终点","末段直进 m"],v.routes.map(r=>[r.start,r.goal,r.straight_m.toFixed(2)]));
      el("p",panel,"在先前六个取水操作的原生记录上，两臂 "+v.reached+" / "+v.cases+" 个采样目标可达。"+v.configurations+" 个名义姿态的固定设施最小间距为 "+v.fixed_min_mm.toFixed(1)+" mm，两臂最小间距为 "+v.arm_min_mm.toFixed(1)+" mm。独立载杯导航的结果见下表，六个取水动作仍待在此工位连续回放。");
      if (v.nominal_path) {
        const p=v.nominal_path;
        el("p",panel,"六个取水动作按 30 Hz 全段检查，两臂 "+p.solved+" / "+p.samples+" 个名义目标可达。"
          +p.arm+" 在 "+p.row+" 的最大相邻帧关节变化为 "+p.max_step_deg.toFixed(1)+"°，该动作原始轨迹最大为 "
          +p.source_max_step_deg.toFixed(1)+"°。动态执行取决于指令时序和夹持状态。");
      }
      if (v.retimed) {
        const r=v.retimed;
        el("p",panel,"按 120 Hz 重排六个动作的时间，从 "+r.source_s.toFixed(1)+" 秒延长到 "+r.duration_s.toFixed(1)+" 秒，保留 "+r.waypoints+" 组双臂姿态。关节峰值速度为限值的 "+(100*r.max_velocity_ratio).toFixed(1)+"%，加速度为 "+(100*r.max_acceleration_ratio).toFixed(1)+"%。瓶体、瓶盖和夹持力仍待同次物理回放。");
        if (r.clearance_120hz) {
          const c=r.clearance_120hz;
          el("p",panel,"逐个检查 "+c.samples+" 个 120 Hz 控制时刻，固定设施最小间距 "+c.min_fixed_mm.toFixed(2)+" mm，两臂最小间距 "+c.min_mutual_mm.toFixed(2)+" mm。低于 30 mm 的时刻共 "+c.under_30mm+" 个。");
          if (r.joint_limit_proximity) {
            const m=r.joint_limit_proximity;
            const side=m.side==="lower"?"下限":"上限";
            el("p",panel,"在 "+m.row+" 的第 "+m.control_tick+" 个控制 tick，"+m.arm+" 第 "+m.joint_number+" 关节距"+side+"仅 "+m.margin_deg.toFixed(6)+"°。全段有 "+m.ticks_below_point_one_degree+" 个时刻至少一处关节距限位小于 0.1°。带载跟踪与接触仍待原生仿真验证。");
          }
        } else {
          el("p",panel,"30 Hz 原始关键帧修正肘位后，固定设施最小间距 "+r.fixed_30hz_mm.toFixed(2)+" mm，两臂最小间距 "+r.mutual_30hz_mm.toFixed(2)+" mm。");
        }
      }
      if (v.perturbed) {
        const s=v.perturbed;
        el("p",panel,"对 "+s.poses+" 组到站偏差姿态复核几何间距，固定设施最小 "+s.min_fixed_mm.toFixed(2)+" mm，两臂最小 "+s.min_mutual_mm.toFixed(2)+" mm。");
      }
    }
    if (physicalReport?.i2_loaded_drives?.length) {
      const panel=details(subs,"载杯轮驱 · 4090 独立物理试验");
      el("p",panel,"从已记录的持杯姿态起步，由两指夹住自由刚体烧杯。A4 使用原生驱动设定值。C51 以实测手臂关节姿态和抓杯记录中的两指闭合值恢复。每条路线含三段直线、两次转向，底盘指标复核六个 50 ms 采样相位。");
      const profiles={standard:"原转向曲线",slower_steering:"慢回正",gentle_turn:"慢回正与慢转弯",centered_pivot:"按轮心几何回正",wheel_feedback:"轮速反馈回正"};
      table(panel,["载杯来源","路线","控制器","双指均超过 10 N 的物理 tick","到站误差 mm","直进末段侧移 mm","持杯漂移 mm","加加速度 m/s³","速度与加速度等五项上限"],
        physicalReport.i2_loaded_drives.map(v=>[v.source+" · "+v.arm+" · "+v.ledger_ml.toFixed(1)+" mL",v.start+" → "+v.goal,profiles[v.profile],v.bilateral_over_10N+" / "+v.aligned_samples,
          v.position_mm.toFixed(2),v.final_lateral_mm.toFixed(2),v.drift_mm.toFixed(3),v.jerk.toFixed(3),v.all_motion_limits?"通过":"超限"]));
      el("p",panel,"本试验记录持杯导航。H04 右臂抓杯、放杯和同次冷启动仍需独立核验。");
    }
    for (const receipt of physicalReport?.archive_scores || []) {
      const full=receipt.scope==="all";
      const line=el("p",full?evaluation:subs, full
        ? "用归档重算这次整链时，在来源栏填 archive-46313919857。"
        : "重算修正后的 H04 时，操作选 H04，模式选 score，来源填 h04-qualified。");
      if (/^[0-9]{1,20}$/.test(receipt.job)) {
        const name=full?"查看归档整链复评回执":"查看 H04 修正回放复评回执";
        el("a",line,name).href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+receipt.job;
      }
    }
    for (const trial of physicalReport?.h04_trials || []) {
      const panel=details(subs,"H04 原入口复验 · "+trial.label+" · "+trial.executed+" / "+trial.planned+" 个操作");
      const f=trial.outcomes;
      el("p",panel,"冻结 F4 的机器人行通过 "+(f.pass||0)+"、失败 "+(f.fail||0)+"、缺证 "+(f.missing||0)+"。");
      table(panel,["行号","运行器","冻结 F4","证据判据","手内位移峰值 (mm)"],
        trial.rows.map(r=>[r.id,r.code,({pass:"通过",fail:"失败",missing:"缺证"})[r.outcome],r.reasons.join(" · ") || "—",r.hand_drift_mm==null?"—":r.hand_drift_mm.toFixed(2)]));
    }
    if (physicalReport?.weighing) {
      const panel=details(subs,"H02、H03 · 天平净重、加料量和防风罩");
      el("p",panel,"模拟天平由秤盘上的容器质量和物料账本计算净重。每种试剂分别去皮，规定量和读数单位均为克。");
      const names={MnOAc:"醋酸锰",LiOAc:"醋酸锂",CA:"柠檬酸"};
      const lines=[];
      for (const [op,record] of Object.entries(physicalReport.weighing)) {
        for (const entry of Object.values(record.cases)) {
          for (const r of entry.doses) {
            lines.push([op,entry.source==="baseline"?"整链基线":"独立回放",names[r.reagent],
              [r.tare,r.dose,r.read].join(" → "),r.target_g.toFixed(3),r.transferred_g.toFixed(3),r.read_g.toFixed(3),
              r.pan_ok?"目标杯在盘":"待核对",r.dose_and_read_pass?"通过":"未通过",
              r.balance?(r.balance.conserved?"守恒":"未通过"):"缺末态账本",
              r.shield==="removed"?"已拆除":"待核对",r.net_readings+" 次"]);
          }
        }
        if (/^[0-9]{1,20}$/.test(record.job)) {
          const link=el("a",el("p",panel),"查看 "+op+" 成员评分作业");
          link.href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+record.job;
        }
      }
      table(panel,["操作","来源","试剂","去皮 → 加料 → 读数","目标 g","实加 g","净重 g","秤盘","剂量与读数","源瓶与接收杯总账","防风罩","净重采样"],lines);
      el("p",panel,"三次读数的动作各持续 120 个物理 tick（1 秒），每次只保存末端净重。正式称量还需防风门关闭的位置读回，以及连续 2 秒的稳定读数。");
    }
    if (physicalReport?.weighing_shield) {
      const s=physicalReport.weighing_shield;
      const panel=details(subs,"H02、H03 · 4090 房间副本的防风门实测");
      const doors={door_left:"左门",door_right:"右门",door_top:"顶门"};
      el("p",panel,"独立场景恢复了 "+s.reactivated_prims+" 个称量室部件或关节。在重力下用场景自带驱动器逐扇开门再回关，共采样 "+s.samples+" 个物理时刻。此次试验没有机械臂和称量杯。");
      table(panel,["测试门","开门指令 mm","开门末端实测 mm","回关后 2 秒内三门最大偏差 mm"],
        s.rows.map(r=>[doors[r.door],s.command_mm.toFixed(1),r.open_final_mm.toFixed(3),r.closed_window_max_all_doors_mm.toFixed(3)]));
    }
    if (physicalReport?.weighing_pan_support) {
      const s=physicalReport.weighing_pan_support;
      const panel=details(subs,"H02、H03 · 空杯在秤盘上的承重");
      el("p",panel,"按整链 s02、s17 记录的位置，在恢复防风罩的独立场景里各放入一只直立空杯。下表取自由落稳后连续 2 秒的 "+s.samples_per_window+" 次同步采样。");
      table(panel,["整链位置来源","空杯质量 g","秤盘竖直支撑力范围 N","杯心距盘心最大 mm","三门最大闭合偏差 mm"],
        s.rows.map(r=>[r.row+" · "+r.vessel,r.empty_mass_g.toFixed(3),r.support_min_N.toFixed(5)+"–"+r.support_max_N.toFixed(5),
          r.max_xy_mm.toFixed(3),r.max_abs_door_mm.toFixed(6)]));
      el("p",panel,"这里测得的是空杯支撑力。机械臂送杯、去皮与加料后的连续净重仍需同一次原生运行。");
    }
    if (physicalReport?.h05_material) {
      const evidence=physicalReport.h05_material;
      const panel=details(subs,"H05 · 加盐溶液时的物料和搅拌读回");
      el("p",panel,"当前步骤表要求把盐溶液分四次加入搅拌中的柠檬酸溶液，每次 5 mL。下表按各自的原生运行计数。");
      const names={"archive-46313919857":"207 步基线","h04-qualified":"修正 H04 段","C69":"C69 早期单次倾倒"};
      table(panel,["运行","H05 操作","接收杯在台且 400 rpm 的前置读回","实测加液","出流期间的搅拌读回"],
        Object.entries(names).map(([key,label])=>{
          const c=evidence.cases[key], amounts=c.portion_rows.map(x=>x.measured_ml+" mL");
          const observed=c.portion_rows.map(x=>({pass:"通过",fail:"未通过",incomplete:"不完整",missing:"缺少读回"})[x.stirring_at_flow]);
          return [label,c.planned?c.recorded+" / "+c.planned:"早期 A3 表",c.receiver_precheck_passed?String(c.receiver_precheck_samples):"未观测",
            amounts.join("、")||"未观测",observed.join("、")||"未观测"];
        }));
      const sample=evidence.cases.C69.portion_rows[0];
      if (sample?.material?.conserved) {
        const m=sample.material;
        el("p",panel,"C69 这一次倾倒记录了 "+sample.flow_ticks+" 个出流 tick。源杯减少 "+m.source_loss_ml+" mL，接收杯增至 "+m.destination_after_ml+" mL。接收杯账本增加醋酸锰四水合物 "+m.salt_gain_g.MnOAc2_4H2O+" g、醋酸锂二水合物 "+m.salt_gain_g.LiOAc_2H2O+" g，两杯账本总量守恒。");
      }
      el("p",panel,"成员可选 score、archive-46313919857、H05 重新执行此项检查。");
      el("a",panel,"查看 H05 评分作业").href="https://github.com/asimfish/ominilab-status-src/actions/runs/"+evidence.job;
    }
    const replayURL="assets/vanguard/solgel/workflow/subtask-replays.json";
    let replay=null;
    try {
      const response=await fetch(replayURL);
      if (response.ok) replay=await response.json();
    } catch (error) {
      console.warn("独立回放记录加载失败",error);
    }
    const replayStatus={waiting:"等待入口",running:"回放中",evaluated:"已评测",missing_entry:"源运行未产生入口",
      entry_not_empty:"入口手部占用",launcher_error:"启动未完成",evaluation_error:"评测中断"};
    if (replay) {
      el("h3",subs,"从入口快照独立回放");
      el("p",subs,"来源　"+replay.source+" · 更新于 "+replay.updated_utc+"。每项使用原整链的步骤表和该项入口状态。F4 只统计本次独立回放实际执行的机器人行。");
      const rows=Object.entries(replay.operations).map(([id,r])=>{
        const counts=r.robot_outcomes;
        return [id,r.entry_row ? r.entry_row+" · tick "+r.entry_tick : "待生成",
          r.status==="waiting" && r.entry_row ? "已取得入口，等待调度" : (replayStatus[r.status] || r.status),
          (r.executed ?? "—")+" / "+r.planned,r.checks ? (r.checks.restore_ok ? "通过" : "失败") : "待判",
          counts ? [counts.pass||0,counts.fail||0,counts.missing||0].join(" / ") : "待判",
          r.first_fail || r.last || "—"];
      });
      table(subs,["子任务","源入口","独立回放","实际 / 计划操作","入口恢复","F4 通过 / 失败 / 缺证","中断行或最近记录"],rows);
      const file=el("a",subs,"下载独立回放的输入、日志校验值和判据");
      file.href=replayURL; file.download="subtask-replays.json";
    }
    const label=el("label",subs,"查看运行　");
    const select=el("select",label);
    data.runs.forEach((r,i)=>{el("option",select,r.label+" · "+r.scope).value=String(i);});
    const target=el("div",subs);
    function show() {
      target.replaceChildren();
      const run=data.runs[Number(select.value)];
      const records=new Map(run.records.map(r=>[r.id,r]));
      for (const op of data.operations) {
        const observed=op.rows.filter(p=>records.get(p.id)?.observed).length;
        const task=details(target,op.id+"　"+op.name+"　"+observed+" / "+op.rows.length+" 计划操作有记录");
        el("p",task,op.instruments);
        const witness=witnesses[op.id];
        if (witness) {
          const figure=el("figure",task);
          const isImage=witness.kind==="image";
          el("figcaption",figure,(isImage ? "训练样本抽帧 · " : "独立存档回放 · ")+witness.label);
          el("p",figure,witness.note);
          if (isImage) {
            const image=el("img",figure);
            image.loading="lazy";
            image.src=witness.url;
            image.alt=witness.label+"，每行左侧为头部视角，右侧为同 tick 的腕部视角";
            image.width=512;
            image.height=1128;
          } else {
            const video=el("video",figure);
            video.controls=true;
            video.preload="none";
            video.playsInline=true;
            video.src=witness.url;
            video.setAttribute("aria-label",witness.label);
          }
          const source=el("a",figure,"下载来源与 SHA-256");
          source.href="assets/vanguard/solgel/workflow/witness.json";
          source.download="solgel-witness.json";
        }
        const rows=[];
        function add(id,planned,record) {
          const issues=record ? [...record.reasons,...record.failed_checks] : [];
          if (record?.code && record.code!=="OK") issues.unshift(record.code);
          const measures=(record?.metrics || []).map(([k,v])=>k+"="+v);
          for (const issue of record?.collection_issues || []) {
            issues.push("AG6 / "+issue.reason);
            for (const [key,value] of Object.entries(issue)) {
              if (key!=="reason") measures.push(key+"="+value);
            }
          }
          const limits=record?.hq_limits || [];
          const exceeded=limits.filter(([,value,max])=>value>max);
          const physical=exceeded.length ? exceeded.map(([key,value,max])=>key+" "+value+" > "+max).join(" · ") :
            (limits.length ? limits.length+" 项在限内，其余待核" : "待核");
          rows.push([id, (record?.domain || planned.domain || "待归类")+" / "+(record?.behavior || planned.behavior || record?.skill || planned.skill), result(record), physical, issues.join(" · ") || "—", measures.join(" · ") || "—"]);
        }
        for (const plan of op.rows) {
          const move=records.get(plan.id+".move");
          if (move) add(move.id,plan,move);
          add(plan.id,plan,records.get(plan.id));
        }
        table(task,["操作行","TASKLIB 领域 / 行为","F4","HQ 已测门槛","失败原因 / 未达标项","记录中的实测值"],rows);
        const planned=new Set(op.rows.map(p=>p.id));
        const extra=run.records.filter(r=>r.sop===op.id && !planned.has(r.id.split(".")[0]));
        if (extra.length) {
          rows.length=0;
          for (const record of extra) add(record.id,record,record);
          el("h4",task,"该次诊断运行的附加操作");
          table(task,["诊断行","领域 / 行为","F4","HQ 已测门槛","失败原因 / 未达标项","记录中的实测值"],rows);
        }
      }
    }
    select.addEventListener("change",show); show();
    const active=document.getElementById(location.hash.slice(1));
    if (active) active.scrollIntoView();
  } catch (err) {
    status.textContent="验收记录读取失败，请刷新页面重试。";
    console.error(err);
  }
})();
