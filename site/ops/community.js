// 운영자용 시청자 참여 관리 (한국어). 저장은 /api/ops/community (로그인 필요)
import { h } from '/assets/common.js';
import { BREEDS } from '/game/genetics.js';
import { RELATIONS } from '/game/pedigree.js';
import { REGIONS } from '/game/regions.js';

const $ = (id) => document.getElementById(id);
const KIND = { pair: '짝짓기 (부화기에 넣을 짝)', name: '이름 짓기', choice: '자유 선택' };
const REL = { none: '남남', cousin2: '육촌', cousin: '사촌', half: '이복 남매', full: '친남매', parent: '부모-자식', full3: '3대 친남매' };
const ERR = { pair_inbreeding: '근교계수 12.5% 이상인 짝은 후보가 될 수 없습니다.', pair_frizzle: '심한 곱슬(F/F)이 나오는 짝은 후보가 될 수 없습니다.',
  need_two_options: '선택지는 2개 이상이어야 합니다.', bad_dates: '날짜를 확인하세요 (마감 ≥ 시작).', empty_label: '선택지 이름이 비었습니다.' };
const US = REGIONS.us.areas;
const EN = (await import('/i18n/en.js')).default; // 공개 선택지 이름은 영어로 자동 생성
const today = new Date().toISOString().slice(0, 10);
let data;

const say = (m, bad) => { $('status').textContent = m; $('status').style.color = bad ? 'var(--danger)' : ''; };
async function load() {
  const r = await fetch('/api/ops/community');
  if (r.status === 401) { location.href = '/login'; return; }
  data = await r.json();
  render();
}
async function save(next) {
  say('저장 중…');
  const r = await fetch('/api/ops/community', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ polls: next.polls, adoptions: next.adoptions }) });
  const j = await r.json();
  if (!r.ok) { say(ERR[j.error] || `저장 실패: ${j.error}`, true); return false; }
  say('저장했습니다');
  await load();
  return true;
}
const clone = () => JSON.parse(JSON.stringify({ polls: data.polls, adoptions: data.adoptions }));
const phase = (p) => (p.status !== 'open' ? p.status : today < p.opens ? '예정' : today > p.closes ? '마감' : '진행 중');

function pollCard(p) {
  const ex = data.extra[p.id] || { tally: { counts: {}, byState: {}, total: 0 }, names: [] };
  const t = ex.tally;
  const leader = Object.entries(t.counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const edit = (fn) => { const n = clone(); fn(n.polls.find((x) => x.id === p.id), n); save(n); };
  const states = (opt) => Object.entries(t.byState).map(([s, v]) => [s, v[opt] || 0]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, n]) => `${s} ${n}`).join(', ');
  return h('div', { class: 'card' },
    h('h3', {}, `${KIND[p.kind]} · ${phase(p)}`), p.title ? h('p', {}, p.title) : null,
    h('p', { class: 'muted' }, `${p.opens} ~ ${p.closes} · ${t.total}표 (댓글 ${t.comments || 0})`),
    h('ul', { class: 'items' }, p.options.map((o) => h('li', {}, h('span', { class: 'grow' }, h('b', {}, `${o.id} `), o.label,
      o.sire ? h('span', { class: 'muted' }, ` (${BREEDS[o.sire]?.name} × ${BREEDS[o.dam]?.name}, ${REL[o.relation]})`) : null,
      states(o.id) ? h('div', { class: 'muted' }, states(o.id)) : null), h('b', {}, `${t.counts[o.id] || 0}표`), p.result === o.id ? ' ✓' : ''))),
    p.kind === 'name' && ex.names.length ? h('details', {}, h('summary', {}, `이름 제안 ${ex.names.length}개 (승인 전 비공개)`),
      h('ul', { class: 'items' }, ex.names.map((n) => h('li', {}, h('span', { class: 'grow' }, n.name, h('span', { class: 'muted' }, ` ${n.state || ''} ${n.at}`)),
        p.options.length < 4 && !p.options.some((o) => o.label === n.name)
          ? h('button', { class: 'btn sm', onclick: () => edit((x) => x.options.push({ label: n.name })) }, '후보로') : null)))) : null,
    p.status === 'open' ? h('p', {},
      h('button', { class: 'btn sm', onclick: () => edit((x) => { x.result = leader || x.options[0].id; }) }, `결과 확정 (${leader || '표 없음'})`), ' ',
      h('button', { class: 'btn sm', disabled: !p.result, onclick: () => edit((x) => { x.status = 'done'; x.doneAt = today; }) }, '농장에서 실행함'), ' ',
      h('button', { class: 'btn outline sm', onclick: () => confirm('이 투표를 취소할까요?') && edit((x) => { x.status = 'cancelled'; }) }, '취소')) : null,
    p.status === 'done' ? h('p', { class: 'muted' }, `실행: ${p.doneAt}`) : null);
}

function newForm() {
  const kind = h('select', {}, Object.entries(KIND).map(([k, v]) => h('option', { value: k }, v)));
  const title = h('input', { type: 'text', maxlength: 120, placeholder: '설명 (공개 화면에 그대로 · 영어 권장)' });
  const opens = h('input', { type: 'date', value: today });
  const closes = h('input', { type: 'date', value: new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10) });
  const rows = h('div', {});
  const breedSel = () => h('select', {}, Object.entries(BREEDS).map(([k, b]) => h('option', { value: k }, b.name)));
  const relSel = () => h('select', {}, Object.keys(RELATIONS).map((k) => h('option', { value: k }, REL[k] || k)));
  const addRow = () => {
    if (rows.children.length >= 4) return;
    const label = h('input', { type: 'text', maxlength: 60, placeholder: '선택지 이름 (공개)' });
    const sire = breedSel(), dam = breedSel(), rel = relSel();
    const pair = h('span', { class: 'pair' }, ' 수탉 ', sire, ' 암탉 ', dam, ' 관계 ', rel);
    const row = h('p', {}, h('b', {}, `${'ABCD'[rows.children.length]} `), label, pair);
    row.get = () => ({ label: label.value || (kind.value === 'pair' ? `${EN.breeds[sire.value] || sire.value} × ${EN.breeds[dam.value] || dam.value}` : ''), sire: sire.value, dam: dam.value, relation: rel.value });
    rows.append(row); sync();
  };
  const sync = () => rows.querySelectorAll('.pair').forEach((e) => { e.hidden = kind.value !== 'pair'; });
  kind.onchange = sync;
  addRow(); addRow();
  $('new').replaceChildren(
    h('p', {}, '종류 ', kind), h('p', {}, title), h('p', {}, '시작 ', opens, ' 마감 ', closes), rows,
    h('p', {}, h('button', { class: 'btn outline sm', type: 'button', onclick: addRow }, '선택지 추가'), ' ',
      h('button', { class: 'btn', type: 'button', onclick: async () => {
        const n = clone();
        n.polls.unshift({ kind: kind.value, title: title.value, opens: opens.value, closes: closes.value, options: [...rows.children].map((r) => r.get()) });
        if (await save(n)) newForm();
      } }, '투표 열기')));
}

async function renderResolve() {
  const hatched = data.twin.hatched;
  if (!hatched.length) { $('resolve').replaceChildren(h('p', { class: 'muted' }, '부화가 끝난 공개 배치가 없습니다.')); return; }
  $('resolve').replaceChildren(h('ul', { class: 'items' }, hatched.map((e) => h('li', {}, h('span', { class: 'grow' }, `${e.date} ${e.breed} · 실제 ${e.count}마리`),
    h('button', { class: 'btn sm', onclick: async (ev) => {
      const r = await fetch('/api/ops/community', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ batch: e.batch, actual: e.count }) });
      const j = await r.json();
      ev.target.replaceWith(h('span', { class: 'muted' }, r.ok ? `확정 · 예상 ${j.summary.total}개` : j.error === 'already_resolved' ? '이미 확정됨' : `실패: ${j.error}`));
    } }, '예상 확정')))));
}

function renderAdopt() {
  const birds = data.twin.birds;
  const bird = h('select', {}, birds.map((b) => h('option', { value: b.id }, `${b.name || '(이름 없음)'} · ${b.breed} · ${b.hatchDate || ''}`)));
  const st = h('select', {}, US.map((a) => h('option', { value: a.id }, a.name)));
  const name = h('input', { type: 'text', maxlength: 20, placeholder: '지은 이름' });
  const poll = h('select', {}, h('option', { value: '' }, '(투표 없음)'), data.polls.filter((p) => p.kind === 'name').map((p) => h('option', { value: p.id }, `${p.id} ${p.title}`)));
  const list = Object.entries(data.adoptions).map(([id, a]) => h('li', {}, h('span', { class: 'grow' }, `${birds.find((b) => b.id === id)?.name || id} → ${a.state} ${a.name || ''}`),
    h('button', { class: 'btn outline sm', onclick: () => { const n = clone(); delete n.adoptions[id]; save(n); } }, '삭제')));
  $('adopt').replaceChildren(
    birds.length ? h('p', {}, bird, ' ', st, ' ', name, ' ', poll, ' ', h('button', { class: 'btn sm', onclick: () => {
      const n = clone(); n.adoptions[bird.value] = { state: st.value, name: name.value, poll: poll.value || null, date: today }; save(n);
    } }, '입양 기록')) : h('p', { class: 'muted' }, '공개 개체가 없습니다.'),
    h('p', { class: 'muted' }, '이름은 운영 화면의 개체 이름에도 직접 넣어 주세요 (출생 증명은 이름과 무관해 바뀌지 않습니다).'),
    h('ul', { class: 'items' }, list));
}

function render() {
  $('polls').replaceChildren(...(data.polls.length ? data.polls.map(pollCard) : [h('div', { class: 'card' }, h('p', { class: 'muted' }, '아직 투표가 없습니다.'))]));
  newForm(); renderResolve(); renderAdopt();
}
load();
