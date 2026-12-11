/* Sample a world-space wrist and contact target from an empirically observed same-hand template. */
(function(root) {
  "use strict";
  function random(seed) {
    let s=seed>>>0;
    return function() {
      s=(s+0x6d2b79f5)>>>0;
      let t=Math.imul(s^(s>>>15),1|s);
      t=(t+Math.imul(t^(t>>>7),61|t))^t;
      return ((t^(t>>>14))>>>0)/4294967296;
    };
  }
  function compile(rows) {
    const groups=new Map();
    for (const r of rows) {
      const side=r.hand_binding.handedness,hand=side==="left"?"hand1":side==="right"?"hand2":null;
      const phase=r.phases[r.template_phase||"PRELOAD"];
      if (!hand || r.hand_binding.hand_id!==hand || r.hand_binding.arm_id!==(side==="left"?"arm1":"arm2") ||
          !r.active_joint_order.every(k=>k.startsWith(hand+"_")) ||
          !phase.keypoints.every(p=>p.pad.startsWith("/Hand/"+hand+"_"))) throw Error("模板手别不一致");
      if(!phase.keypoints.length) continue;
      const key=r.asset+"|"+side;
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(r);
    }
    return groups;
  }
  function point(m,p,w) {
    return m.slice(0,3).map(row=>row[0]*p[0]+row[1]*p[1]+row[2]*p[2]+w*row[3]);
  }
  function multiply(a,b) {
    return a.map(r=>[0,1,2,3].map(i=>r[0]*b[0][i]+r[1]*b[1][i]+r[2]*b[2][i]+r[3]*b[3][i]));
  }
  function draw(group,rng) {
    if (!group||!group.length) throw Error("该手没有已验收模板");
    const r=group[Math.floor(rng()*group.length)], old=r.measured_world_from_object_at_placement;
    const dx=(rng()*4-2)/1000,dy=(rng()*4-2)/1000,angle=(rng()*6-3)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const pose=old.map(row=>row.slice());
    for(let i=0;i<3;i++){pose[0][i]=c*old[0][i]-s*old[1][i];pose[1][i]=s*old[0][i]+c*old[1][i];}
    pose[0][3]+=dx;pose[1][3]+=dy;
    const phase=r.phases[r.template_phase||"PRELOAD"];
    return {asset:r.asset,side:r.hand_binding.handedness,hand:r.hand_binding.hand_id,arm:r.hand_binding.arm_id,
      template:r.sample_id,template_plan:r.plan_sha256,template_phase:r.template_phase||"PRELOAD",template_tick:phase.tick,
      status:"proposed",world_from_object:pose,world_from_palm:multiply(pose,phase.object_from_palm),
      joint_order:r.active_joint_order.slice(),joint_target_rad:r.closure_target_rad.slice(),
      contacts:phase.keypoints.map(p=>({pad:p.pad,source_face:p.source_face?.slice()??null,world_m:point(pose,p.position_object_m,1),
        ...(p.force_normal_on_object?{force_normal_on_object_world:point(pose,p.force_normal_on_object,0),observed_force_N:p.force_N}
                                   :{outward_normal_world:point(pose,p.outward_normal_object,0)})}))};
  }
  const api={random,compile,draw};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.OLGraspPose=api;
}(globalThis));
