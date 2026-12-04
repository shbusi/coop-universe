import { PILLARS, STATUS, h, pct, hatchStats, roadmapCard, stat, empty } from '/assets/common.js';

const $ = (id) => document.getElementById(id);
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD (로컬 시간)
const addDays = (d, n) => { const t = new Date(d + 'T00:00'); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv'); };
let S;

async function api(method, body) {
  const res = await fetch('/api/ops/state', {
    method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body),
  });
  if (res.status === 401) { location.href = '/login'; throw new Error('unauthorized'); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
  return res.json();
}

// 저장은 순서대로 하나씩 보낸다. 빠르게 연달아 고쳐도 늦게 도착한 옛 응답이 최신 상태를 덮어쓰지 않는다.
let queue = Promise.resolve();
function save() {
  render();
  $('save-status').textContent = '저장 중…';
  const snapshot = JSON.stringify(S);
  queue = queue.then(async () => {
    try { await api('PUT', JSON.parse(snapshot)); $('save-status').textContent = '저장됨'; }
    catch (e) { $('save-status').textContent = `저장 실패: ${e.message}`; $('save-status').classList.add('fail'); return; }
    $('save-status').classList.remove('fail');
  });
}

const pubToggle = (item) => h('label', { class: 'pub' },
  h('input', { type: 'checkbox', checked: item.public, onchange: (e) => { item.public = e.target.checked; save(); } }), '공개');
const del = (list, item) => h('button', { class: 'ghost', title: '삭제', 'aria-label': '삭제',
  onclick: () => { if (confirm('삭제할까요?')) { S[list] = S[list].filter((x) => x !== item); save(); } } }, '✕');
const pillarChip = (p) => h('span', { class: 'chip', style: `--c:var(--${p})` }, PILLARS[p]);
const byDateDesc = (key) => (a, b) => b[key].localeCompare(a[key]);

function renderDash() {
  const hs = hatchStats(S.batches);
  const pending = S.batches.filter((b) => b.hatched == null && b.setDate)
    .map((b) => ({ ...b, due: addDays(b.setDate, 21) })).sort((a, b) => a.due.localeCompare(b.due));
  const latest = [...S.reviews].sort(byDateDesc('month'))[0];
  const doing = S.roadmap.filter((r) => r.status === 'doing');
  const done = S.roadmap.filter((r) => r.status === 'done').length;

  $('dash').replaceChildren(
    stat(`${pct(done, S.roadmap.length)}%`, `로드맵 진행 (${done}/${S.roadmap.length})`),
    stat(hs.set ? `${hs.rate}%` : '–', `누적 부화율 (${hs.hatched}/${hs.set})`),
    stat(S.logs.filter((l) => l.date.slice(0, 7) === today().slice(0, 7)).length, '이번 달 일지'),
    h('div', { class: 'card' }, h('h3', {}, '부화 대기 중'),
      pending.length ? h('ul', { class: 'items' }, pending.map((b) =>
        h('li', {}, h('span', { class: 'grow' }, `${b.breed} ${b.eggsSet ?? '?'}개`), h('span', { class: 'date' }, `예정 ${b.due}`))))
        : h('p', {}, '진행 중인 배치가 없습니다.')),
    h('div', { class: 'card' }, h('h3', {}, '지금 진행 중'),
      doing.length ? h('ul', { class: 'items' }, doing.map((r) => h('li', {}, pillarChip(r.pillar), h('span', { class: 'grow' }, r.title))))
        : h('p', {}, '진행 중으로 표시한 항목이 없습니다.')),
    h('div', { class: 'card' }, h('h3', {}, latest ? `최근 평가 · ${latest.month}` : '최근 평가'),
      latest ? Object.keys(PILLARS).map((p) => h('div', {},
        h('div', { class: 'muted' }, `${PILLARS[p]} ${latest.scores[p] ?? '–'} / 5`),
        h('div', { class: 'bar' }, h('b', { style: `width:${pct(latest.scores[p] ?? 0, 5)}%;background:var(--${p})` }))))
        : h('p', {}, '아직 월간 평가가 없습니다.')),
  );
}

function renderRoadmap() {
  $('roadmap').replaceChildren(...Object.keys(PILLARS).map((p) =>
    roadmapCard(p, S.roadmap.filter((r) => r.pillar === p), (r) => h('li', {},
      h('span', { class: 'grow' }, r.title),
      h('select', { onchange: (e) => { r.status = e.target.value; save(); } },
        Object.entries(STATUS).map(([v, label]) => h('option', { value: v, selected: r.status === v }, label))),
      pubToggle(r), del('roadmap', r)))));
}

function renderLogs() {
  $('logs').replaceChildren(...[...S.logs].sort(byDateDesc('date')).map((l) => h('li', {},
    h('span', { class: 'date' }, l.date), pillarChip(l.pillar), h('span', { class: 'grow' }, l.text), pubToggle(l), del('logs', l))));
  if (!S.logs.length) $('logs').append(empty('아직 기록이 없습니다.'));
}

function renderBatches() {
  const numInput = (b, key, placeholder) => h('input', { type: 'number', min: 0, value: b[key] ?? '', placeholder, 'aria-label': placeholder,
    onchange: (e) => { b[key] = e.target.value === '' ? null : +e.target.value; save(); } });
  $('batches').replaceChildren(...[...S.batches].sort(byDateDesc('setDate')).map((b) => h('li', {},
    h('span', { class: 'grow' }, h('b', {}, b.breed), ` · 입란 ${b.setDate} · ${b.eggsSet ?? '?'}개`,
      h('div', { class: 'muted' }, b.hatched != null
        ? `부화율 ${pct(b.hatched, b.eggsSet)}%` + (b.fertile ? ` (유정란 대비 ${pct(b.hatched, b.fertile)}%)` : '')
        : `부화 예정 ${addDays(b.setDate, 21)}`)),
    h('span', { class: 'batch-inputs' }, numInput(b, 'fertile', '유정란'), numInput(b, 'hatched', '부화')), pubToggle(b), del('batches', b))));
  if (!S.batches.length) $('batches').append(empty('아직 배치가 없습니다.'));
}

function renderReviews() {
  $('reviews').replaceChildren(...[...S.reviews].sort(byDateDesc('month')).map((r) => h('li', {},
    h('span', { class: 'date' }, r.month),
    h('span', { class: 'grow' },
      h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, Object.keys(PILLARS).map((p) =>
        h('span', { class: 'chip', style: `--c:var(--${p})` }, `${PILLARS[p]} ${r.scores[p] ?? '–'}`))),
      r.note && h('div', { class: 'muted' }, r.note)),
    del('reviews', r))));
  if (!S.reviews.length) $('reviews').append(empty('아직 평가가 없습니다.'));
}

function render() { renderDash(); renderRoadmap(); renderLogs(); renderBatches(); renderReviews(); }

function onSubmit(formId, build) {
  $(formId).addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    build(Object.fromEntries(new FormData(f)), f);
    for (const el of f.querySelectorAll('input[type=text], input:not([type]), input[type=number]')) el.value = '';
    save();
  });
}
const newId = () => crypto.randomUUID();

onSubmit('f-roadmap', (d) => S.roadmap.push({ id: newId(), pillar: d.pillar, title: d.title, status: 'todo', public: !!d.public }));
onSubmit('f-logs', (d) => S.logs.push({ id: newId(), date: d.date, pillar: d.pillar, text: d.text, public: !!d.public }));
onSubmit('f-batches', (d) => S.batches.push({ id: newId(), setDate: d.setDate, breed: d.breed, eggsSet: +d.eggsSet, fertile: null, hatched: null, public: !!d.public }));
onSubmit('f-reviews', (d) => {
  S.reviews = S.reviews.filter((r) => r.month !== d.month); // 같은 달은 덮어쓴다
  S.reviews.push({ id: newId(), month: d.month, note: d.note,
    scores: Object.fromEntries(Object.keys(PILLARS).map((p) => [p, d[`score-${p}`] === '' ? null : +d[`score-${p}`]])) });
});

// 폼 초기값
for (const sel of document.querySelectorAll('select[name=pillar]'))
  sel.append(...Object.entries(PILLARS).map(([v, label]) => h('option', { value: v }, label)));
$('score-inputs').append(...Object.entries(PILLARS).map(([p, label]) =>
  h('input', { type: 'number', name: `score-${p}`, min: 1, max: 5, placeholder: label, title: `${label} (1~5)`, style: 'width:92px' })));
for (const el of document.querySelectorAll('input[type=date]')) el.value = today();
document.querySelector('input[type=month]').value = today().slice(0, 7);

$('tabs').addEventListener('click', (e) => {
  const tab = e.target.dataset.tab;
  if (!tab) return;
  for (const b of $('tabs').children) b.classList.toggle('on', b === e.target);
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== tab;
});
$('logout').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/'; });

S = await api('GET');
render();
