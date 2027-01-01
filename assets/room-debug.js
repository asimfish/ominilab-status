import { mountRoom } from './viewer3d.js';

export function openRoom(panel, url, link) {
  let api, room, alive = true, ready = false, selected = null, rig = null, version = 0;
  const opened = new Map();
  function elem(tag, parent, label) {
    const e = document.createElement(tag);
    if (label) e.textContent = label;
    parent.append(e);
    return e;
  }
  function button(parent, text, action) {
    const b = elem('button', parent, text);
    b.type = 'button'; b.className = 'btn secondary'; b.addEventListener('click', action);
    return b;
  }
  function select(parent, label, options, change) {
    const l = elem('label', parent, label);
    const s = elem('select', l);
    s.setAttribute('aria-label', label);
    for (const [v, text] of options) { const opt = elem('option', s, text); opt.value = v; }
    s.addEventListener('change', () => change(s.value));
    return s;
  }
  panel.className = 'room-debug';
  const heading = elem('div', panel); heading.className = 'debug-heading';
  elem('h3', heading, '在线 3D 调试场景');
  const gallery = elem('a', heading, '在场景库打开'); gallery.href = link;
  const canvas = elem('div', panel); canvas.className = 'debug-canvas';
  const loading = elem('p', panel, '正在载入房间与物体…'); loading.setAttribute('role','status');
  const toolbar = elem('fieldset', panel); toolbar.disabled = true;
  toolbar.className = 'debug-tools'; toolbar.setAttribute('aria-label','视图与物体');
  const view = select(toolbar, '视角', [], id => {
    const v = room.views[Number(id)]; api.clearSelection(); api.viewpoint(v.eye,v.target,v.fitNarrow); onPick(null);
  });
  select(toolbar, '显示', [['model','模型'],['both','模型与碰撞体'],['col','仅碰撞体']], mode => api.setMode(mode));
  const ceiling = button(toolbar, '显示天花板', () => {
    const show = ceiling.getAttribute('aria-pressed') !== 'true';
    api.setCut(!show); ceiling.setAttribute('aria-pressed', String(show));
  });
  ceiling.setAttribute('aria-pressed','false');
  const picker = select(toolbar, '选择物体', [['','在场景中点击或从列表选择']], id => {
    if (id) { api.selectId(id); api.focus(); } else { api.clearSelection(); onPick(null); }
  });
  const focus = button(toolbar, '聚焦', () => api.focus());
  const isolate = button(toolbar, '单独查看', () => {
    const on = isolate.getAttribute('aria-pressed') !== 'true';
    api.isolate(on); isolate.setAttribute('aria-pressed',String(on));
  });
  const joint = button(toolbar, '打开关节', () => {
    if (!rig || !selected) return;
    const on = !opened.get(selected.id);
    if (api.selSet(rig, 'all', on)) {
      opened.set(selected.id,on); joint.textContent = on ? '关闭关节' : '打开关节';
      joint.setAttribute('aria-pressed',String(on));
    }
  });
  const full = button(toolbar, '全屏', async () => {
    try { if (document.fullscreenElement === panel) await document.exitFullscreen(); else await panel.requestFullscreen(); }
    catch { loading.textContent='此浏览器无法进入全屏。'; }
  });
  full.hidden = !panel.requestFullscreen;
  elem('p',panel,'拖动旋转，滚轮或双指缩放。点选物体可聚焦或单独查看。').className='debug-hint';
  function onPick(hit) {
    const request = ++version;
    if (isolate.getAttribute('aria-pressed')==='true') api.isolate(false);
    isolate.setAttribute('aria-pressed','false');
    selected = hit; rig=null; picker.value=hit ? hit.id : '';
    focus.disabled = isolate.disabled = !hit;
    joint.hidden = true; joint.disabled = true;
    if (!hit || !hit.art) return;
    fetch(new URL(hit.art,document.baseURI)).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(value => {
      if (!alive || request!==version) return;
      rig=value; joint.hidden=false; joint.disabled=false;
      joint.textContent=opened.get(hit.id) ? '关闭关节' : '打开关节';
      joint.setAttribute('aria-pressed',String(!!opened.get(hit.id)));
    }).catch(() => { if (alive && request===version) loading.textContent='关节记录载入失败。'; });
  }
  async function load() {
    const res=await fetch(url); if (!res.ok) throw Error();
    room=await res.json(); if (!alive) return;
    room.views.forEach((v,i) => view.add(new Option(v.name,String(i))));
    room.instances.forEach(x => picker.add(new Option(x.name,x.id)));
    const missing = new Set();
    api=mountRoom(canvas,url,(message) => {
      if (!alive) return;
      if (!message) {
        ready=true;toolbar.disabled=false;
        loading.textContent=missing.size ? '有 '+missing.size+' 个资源未载入，请重新打开场景。' : room.instances.length+' 个可选对象';
      } else loading.textContent=message;
      if (!ready) toolbar.disabled=true;
    },onPick,(resource) => missing.add(resource));
    onPick(null);
  }
  load().catch(() => { if (alive) loading.textContent='3D 场景未能载入。请检查连接或在场景库打开。'; });
  return {dispose() { alive=false;version++;if (api) api.dispose(); }};
}
