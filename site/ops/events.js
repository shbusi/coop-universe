// 운영자용 시즌 종목 관리 (한국어). 저장은 /api/ops/events, 우승 예상 투표는 /api/ops/community 에 함께 만든다.
import { h } from '/assets/common.js';
import { REGIONS } from '/game/regions.js';
import { EVENTS, WELFARE, ranking } from '/game/events.js';

const $ = (id) => document.getElementById(id);
const EN = (await import('/i18n/en.js')).default;
const KO = (await import('/i18n/ko.js')).default;
const US = REGIONS.us.areas;
const UNIT = { laying: '알 (기간 합계)', crowing: '번 (아침 30분)', agility: '초', show: '점 (100점 만점)' };
const ERR = { bad_type: '종목을 고르세요.', bad_dates: '날짜를 확인하세요 (마감 ≥ 시작).', need_two_entrants: '출전 닭은 2마리 이상이어야 합니다.' };
const today = new Date().toISOString().slice(0, 10);
let list = [], comm;

const say = (m, bad) => { $('status').textContent = m; $('status').style.color = bad ? 'var(--danger)' : ''; };
async function load() {
  const [e, c] = await Promise.all([fetch('/api/ops/events'), fetch('/api/ops/community')]);
  if (e.status === 401 || c.status === 401) { location.href = '/login'; return; }
  list = (await e.json()).events; comm = await c.json();
  render();
}
async function save(next) {
  say('저장 중…');
  const r = await fetch('/api/ops/events', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
  const j = await r.json();
  if (!r.ok) { say(ERR[j.error] || `저장 실패: ${j.error}`, true); return false; }
  say('저장했습니다'); await load(); return true;
}
const clone = () => JSON.parse(JSON.stringify(list));
const birdName = (id) => comm.twin.birds.find((b) => b.id === id)?.name || id.slice(0, 6);

function eventCard(ev) {
  const edit = (fn) => { const n = clone(); fn(n.find((x) => x.id === ev.id)); return save(n); };
  const inputs = ev.entrants.map((x) => {
    const r = ev.results[x.bird] || {};
    const value = h('input', { type: 'number', step: '0.1', min: 0, value: r.value ?? '', style: 'width:80px' });
    const days = h('input', { type: 'number', min: 0, value: r.days ?? '', style: 'width:60px', placeholder: '일수' });
    const note = h('input', { type: 'text', maxlength: 120, value: r.note ?? '', placeholder: '메모 (공개 · 영어 권장)' });
    const row = h('li', {}, h('span', { class: 'grow' }, `${birdName(x.bird)} (${x.state})`), value, ' ', UNIT[ev.type], ' ', EVENTS[ev.type].perDay ? days : '', ' ', note);
    row.get = () => [x.bird, { value: value.value, days: days.value, note: note.value }];
    return row;
  });
  const rows = h('ul', { class: 'items' }, inputs);
  const video = h('input', { type: 'text', maxlength: 11, value: ev.video || '', placeholder: '실제 영상 유튜브 id (11자)' });
  const rank = ranking(ev).filter((r) => r.rank).map((r) => `${r.rank}. ${birdName(r.bird)} (${r.state})`).join(' · ');
  return h('div', { class: 'card' },
    h('h3', {}, `${KO.ev.names[ev.type]} ${ev.title ? `· ${ev.title}` : ''}`),
    h('p', { class: 'muted' }, `${ev.id} · ${ev.opens} ~ ${ev.closes} · ${ev.status === 'done' ? '결과 발표됨' : '진행'}${ev.poll ? ` · 예상 투표 ${ev.poll}` : ''}`),
    h('p', { class: 'muted small' }, `복지: ${WELFARE[ev.type].map((c) => KO.ev.rules[c]).join(' / ')}`),
    rows, rank ? h('p', {}, `현재 순위: ${rank}`) : '',
    h('p', {}, video, ' ',
      h('button', { class: 'btn sm', onclick: () => edit((e) => { e.results = Object.fromEntries(inputs.map((r) => r.get())); e.video = video.value || null; }) }, '기록 저장'), ' ',
      ev.status === 'done'
        ? h('button', { class: 'btn outline sm', onclick: () => edit((e) => { e.status = 'open'; }) }, '발표 취소')
        : h('button', { class: 'btn sm', onclick: () => confirm('기록을 저장하고 결과를 발표할까요? 주 컵 점수에 들어갑니다.') && edit((e) => { e.results = Object.fromEntries(inputs.map((r) => r.get())); e.video = video.value || null; e.status = 'done'; e.doneAt = today; }) }, '결과 발표'), ' ',
      h('button', { class: 'btn outline sm', onclick: () => confirm('이 종목을 지울까요?') && save(clone().filter((x) => x.id !== ev.id)) }, '삭제')));
}

function newForm() {
  const birds = comm.twin.birds;
  const type = h('select', {}, Object.keys(EVENTS).map((k) => h('option', { value: k }, KO.ev.names[k])));
  const title = h('input', { type: 'text', maxlength: 120, placeholder: '부제 (선택 · 공개 · 영어 권장, 예: Winter Cup)' });
  const opens = h('input', { type: 'date', value: today });
  const closes = h('input', { type: 'date', value: new Date(Date.now() + 27 * 864e5).toISOString().slice(0, 10) });
  const poll = h('input', { type: 'checkbox', checked: true });
  const rows = h('div', {});
  const addRow = () => {
    if (rows.children.length >= 16) return;
    const bird = h('select', {}, birds.map((b) => h('option', { value: b.id }, `${b.name || '(이름 없음)'} · ${b.breed}`)));
    const st = h('select', {}, US.map((a) => h('option', { value: a.id }, a.name)));
    const syncState = () => { const a = comm.adoptions[bird.value]; if (a) st.value = a.state; };
    bird.onchange = syncState; syncState();
    const row = h('p', {}, bird, ' 대표 ', st, ' ', h('button', { class: 'btn outline sm', type: 'button', onclick: () => row.remove() }, '빼기'));
    row.get = () => ({ bird: bird.value, state: st.value });
    rows.append(row);
  };
  if (!birds.length) { $('new-event').replaceChildren(h('p', { class: 'muted' }, '공개 개체가 없어 종목을 만들 수 없습니다.')); return; }
  addRow(); addRow();
  $('new-event').replaceChildren(
    h('p', {}, '종목 ', type, ' ', title), h('p', {}, '시작 ', opens, ' 마감 ', closes),
    rows, h('p', {}, h('button', { class: 'btn outline sm', type: 'button', onclick: addRow }, '출전 닭 추가')),
    h('p', {}, h('label', {}, poll, ' 우승 예상 투표도 함께 열기 (출전 4마리 이하일 때, 마감은 종목 시작 전날까지가 좋아요)')),
    h('p', {}, h('button', { class: 'btn', type: 'button', onclick: async () => {
      const entrants = [...rows.children].map((r) => r.get());
      const ev = { type: type.value, title: title.value, opens: opens.value, closes: closes.value, entrants, results: {}, status: 'open' };
      if (poll.checked && entrants.length >= 2 && entrants.length <= 4) {
        const id = `w${crypto.randomUUID().slice(0, 7)}`;
        const name = EN.ev.names[type.value];
        const options = entrants.map((x) => ({ label: `${birds.find((b) => b.id === x.bird)?.name || 'Bird'} (${US.find((a) => a.id === x.state)?.name})` }));
        const r = await fetch('/api/ops/community', { method: 'PUT', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ polls: [{ id, kind: 'choice', title: `${name}${title.value ? ` · ${title.value}` : ''}: who wins?`, opens: today, closes: opens.value < today ? today : opens.value, options }, ...comm.polls], adoptions: comm.adoptions }) });
        if (!r.ok) { say(`예상 투표 저장 실패: ${(await r.json()).error}`, true); return; }
        ev.poll = id;
      }
      const n = clone(); n.unshift(ev);
      if (await save(n)) newForm();
    } }, '종목 열기')));
}

function render() {
  $('events').replaceChildren(...(list.length ? list.map(eventCard) : [h('div', { class: 'card' }, h('p', { class: 'muted' }, '아직 종목이 없습니다.'))]));
  newForm();
}
load();
