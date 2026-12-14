// Can a player track and check objectives in a floating window? Compare ?variant=A, B and C.
const panel = document.querySelector('main');
const get = id => panel.querySelector('#' + id) || document.getElementById(id);
const form = panel.querySelector('form');
const layouts = ['A · Checklist', 'B · One at a time', 'C · By type'];
const url = new URL(location.href);
let variant = Math.max(0, layouts.findIndex(l => l.startsWith(url.searchParams.get('variant') || 'A')));
let editing = false, pip, index = 0, phase = 0;
const demo = [
  { type: 'story', name: 'Investigate A.P.’s apartment', who: 'Brendan' },
  { type: 'quest', name: 'Check the dealership', who: 'Troy' },
  { type: 'story', name: 'Access the hidden room', who: 'Both' },
  { type: 'story', name: 'Study the office documentation', who: 'Both' },
];
const local = new Map();
let snapshot = {};
const isDemo = () => get('source').value === 'demo';
function objectives() {
  if (isDemo()) return demo;
  const key = `${snapshot.mode}:${snapshot.map}`;
  if (!local.has(key)) local.set(key, []);
  return local.get(key);
}
function row(item) {
  const label = document.createElement('label');
  label.className = item.type;
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = !!item.done;
  box.disabled = !editing;
  box.onchange = () => {
    item.done = box.checked;
    get('feedback').textContent = `${item.done ? 'Checked' : 'Reopened'} locally: ${item.name}`;
    render();
  };
  const caption = document.createElement('span');
  const type = document.createElement('small');
  type.textContent = `${item.type} · ${item.who}`;
  caption.append(type, item.name);
  label.append(box, caption);
  return label;
}
function render() {
  const demoMode = isDemo();
  const state = demoMode ? ['Loading', 'In raid', 'Ended'][phase] :
    snapshot.error || (!snapshot.reading ? 'Waiting for logs' : snapshot.state?.replace('_', ' ') || 'Waiting for raid');
  get('state').textContent = `${demoMode ? 'Demo' : 'Local'} · ${state}`;
  get('state').dataset.live = String(!demoMode && state === 'in raid');
  get('map').textContent = demoMode ? 'Streets of Tarkov' : snapshot.map || 'No map yet';
  get('event').textContent = demoMode ? ['Match found', 'Raid started', 'Review your checks'][phase] :
    (snapshot.quests?.[0] || 'No recent trader quest events');
  get('advance').hidden = !demoMode;
  get('advance').textContent = ['Start demo raid', 'End demo raid', 'Replay demo'][phase];
  get('edit').textContent = editing ? 'Finish editing' : 'Edit';
  form.hidden = !editing || (!demoMode && !snapshot.map);
  const visible = objectives().filter(i => get(i.type).ariaPressed === 'true');
  get('count').textContent = `${visible.filter(i => i.done).length}/${visible.length} done`;
  const list = get('list');
  list.replaceChildren();
  list.className = ['', 'focus', 'compact'][variant];
  if (!visible.length) {
    list.textContent = objectives().length ? 'Enable a filter to show objectives.' :
      'No local objectives yet. Add one in Edit when a map is available.';
  } else if (variant === 0) {
    list.append(...visible.map(row));
  } else if (variant === 1) {
    index %= visible.length;
    const next = document.createElement('button');
    next.textContent = `Next objective · ${index + 1}/${visible.length}`;
    next.onclick = () => { index++; render(); };
    list.append(row(visible[index]), next);
  } else {
    for (const type of ['quest', 'story']) {
      const group = visible.filter(i => i.type === type);
      if (!group.length) continue;
      const title = document.createElement('small');
      title.textContent = `${type} · ${group.filter(i => !i.done).length} left`;
      list.append(title, ...group.map(row));
    }
  }
  get('layout').textContent = layouts[variant];
}
function cycle(delta) {
  variant = (variant + delta + layouts.length) % layouts.length;
  url.searchParams.set('variant', layouts[variant][0]);
  history.replaceState(null, '', url);
  render();
}
get('prev').onclick = () => cycle(-1);
get('next').onclick = () => cycle(1);
get('edit').onclick = () => { editing = !editing; render(); };
for (const type of ['story', 'quest']) {
  get(type).onclick = () => {
    get(type).ariaPressed = String(get(type).ariaPressed !== 'true');
    render();
  };
}
form.onsubmit = e => {
  e.preventDefault();
  const name = form.querySelector('input').value.trim();
  if (!name) return;
  const type = form.querySelector('select').value;
  objectives().push({ name, type, who: 'You' });
  get(type).ariaPressed = 'true';
  index = objectives().filter(i => get(i.type).ariaPressed === 'true').length - 1;
  get('feedback').textContent = `Added locally: ${name}`;
  form.reset();
  render();
};
get('advance').onclick = () => { phase = (phase + 1) % 3; render(); };
function key(e) {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') cycle(e.key === 'ArrowRight' ? 1 : -1);
  if (e.key.toLowerCase() === 'i') get('edit').click();
}
document.addEventListener('keydown', key);
get('pop').onclick = async () => {
  if (pip) return pip.close();
  try {
    pip = await window.documentPictureInPicture.requestWindow({ width: 410, height: 530 });
    pip.document.head.append(document.querySelector('style').cloneNode(true));
    pip.document.body.append(panel);
    pip.document.addEventListener('keydown', key);
    get('pop').textContent = 'Bring back';
    pip.addEventListener('pagehide', () => {
      document.body.append(panel);
      pip = null;
      get('pop').textContent = 'Open overlay';
    }, { once: true });
  } catch {
    get('notice').textContent = 'Could not open the overlay. Try desktop Chrome or Edge. The checklist still works here.';
  }
};
async function refresh() {
  if (isDemo()) return;
  let data;
  try {
    const res = await fetch('/raid?t=' + url.searchParams.get('t'), { signal: AbortSignal.timeout(1800) });
    data = await res.json();
  } catch { data = { error: 'Tray offline' }; }
  if (isDemo() || JSON.stringify(data) === JSON.stringify(snapshot)) return;
  if (snapshot.map !== data.map || snapshot.mode !== data.mode) {
    editing = false;
    form.reset();
    get('feedback').textContent = '';
  }
  snapshot = data;
  render();
}
get('source').onchange = () => {
  editing = false;
  form.reset();
  get('feedback').textContent = '';
  render();
  refresh();
};
setInterval(refresh, 2000);
render();
