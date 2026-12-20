import * as THREE from "three";

// Calibrated pixel centers in a USD camera frame (+Y up, -Z forward).
// In these measured 5.1 rigs, fish-eye rays begin on the near surface.
function ray(spec, x, y) {
  // The square v3.2 fish-eye was set to (511.5,511.5) in edge coordinates.
  const shift = spec.square_fish ? .5 : 0;
  const u = (x + shift - spec.K[0][2]) / spec.K[0][0];
  const v = (spec.K[1][2] - shift - y) / spec.K[1][1];
  if (!spec.fish) return new THREE.Vector3(u, v, -1).normalize();
  const theta = Math.hypot(u, v);
  const s = theta ? Math.sin(theta) / theta : 1;
  return new THREE.Vector3(u*s, v*s, -Math.cos(theta));
}

function outline(spec, color) {
  const [w,h] = spec.size;
  const border = [];
  if (spec.square_fish) {
    // A 190-degree diagonal covers all four corners. The edges bend on a unit sphere.
    for (const [x,y,dx,dy] of [[0,0,w,0],[w,0,0,h],[w,h,-w,0],[0,h,0,-h]]) {
      for (let k=0;k<12;k++) border.push(ray(spec,x+dx*k/12,y+dy*k/12));
    }
  } else if (spec.fish) {
    for (let k=0; k<48; ++k) {
      const arg = 2*Math.PI*k/48;
      border.push(ray(spec,w/2+(w/2-1)*Math.cos(arg),h/2+(h/2-1)*Math.sin(arg)));
    }
  } else {
    for (const [x,y] of [[0,0],[0,h],[w,h],[w,0]]) border.push(ray(spec,x,y));
  }
  const lines = [];
  for (let i = 0; i < border.length; i++) {
    const a = border[i].clone().multiplyScalar(0.20);
    const b = border[(i+1)%border.length].clone().multiplyScalar(0.20);
    lines.push(a,b);
    if (!spec.fish || i%12===0) lines.push(new THREE.Vector3(),a);
  }
  lines.push(new THREE.Vector3(),new THREE.Vector3(0,0,-.25));
  const geometry = new THREE.BufferGeometry().setFromPoints(lines);
  const frame = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color, transparent:true, opacity:.93, depthTest:false, depthWrite:false, toneMapped:false
  }));
  frame.renderOrder = 5;
  return frame;
}

function sensor(spec, color, offset) {
  const {name, size:[width,height], step} = spec;
  const dirs = [];
  for (let y=step/2; y<height; y+=step) {
    for (let x=step/2; x<width; x+=step) dirs.push(ray(spec,x+.5,y+.5));
  }
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(dirs.length*3),3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", pos);
  const dots = new THREE.Points(geometry, new THREE.PointsMaterial({
    color, size:3.3, sizeAttenuation:false, transparent:true, opacity:.86, depthWrite:false, toneMapped:false
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 4;
  group.add(dots,outline(spec,color));
  return {
    group,name,color, size:48+dirs.length*2,
    update(view, start, show) {
      group.visible = show;
      if (!show) return 0;
      let i = start + offset;
      const matrix = [];
      for (let j=0; j<12; j++,i+=4) matrix.push(view.getFloat32(i,true));
      group.matrix.set(...matrix,0,0,0,1);
      group.matrixWorldNeedsUpdate = true;
      let count=0;
      for (const dir of dirs) {
        const mm = view.getUint16(i,true);
        i += 2;
        if (!mm) continue;
        const m = (mm + (spec.fish ? 20 : 0))/1000;
        pos.setXYZ(count++,m*dir.x,m*dir.y,m*dir.z);
      }
      geometry.setDrawRange(0,count);
      pos.needsUpdate = true;
      return count;
    }
  };
}

const palette = [0x00bdd9,0xf18a12,0x16bf82,0xe95064,0x6a61ef,0xe25aca,0x2269fa];
export async function measurements(meta, layout, count, stage, current) {
  if (count !== meta.frames || layout.length !== 7 || !Number.isSafeInteger(meta.bytes) || meta.bytes>32000000)
    throw Error("采集时钟或机位不匹配");
  const res = await fetch(meta.url);
  if (!res.ok) throw Error("载入深度点失败 " + res.status);
  const stream = res.body.pipeThrough(new DecompressionStream("gzip"));
  const data = await new Response(stream).arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),
    c=>c.toString(16).padStart(2,"0")).join("");
  if (data.byteLength !== meta.bytes || hash !== meta.sha256) throw Error("深度点校验失败");
  if (!current()) return;
  const view = new DataView(data);
  const group = new THREE.Group();
  let bytes = 0;
  const sensors = layout.map((spec,i) => {
    const result = sensor(spec,palette[i],bytes);
    bytes += result.size;
    group.add(result.group);
    return result;
  });
  if (data.byteLength !== count*bytes) throw Error("深度帧数不符");
  const redraw = stage.attachMeasurements(group);
  return {
    update(i, selected) {
      const visible = selected !== "off";
      group.visible = visible;
      let n = 0;
      if (visible) for (const cam of sensors)
        n += cam.update(view,i*bytes,selected==="all" || selected===cam.name);
      redraw();
      return n;
    }
  };
}
