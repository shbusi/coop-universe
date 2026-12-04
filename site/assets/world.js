import { h, spr } from './common.js';
import { boot } from './header.js';
import { t, currentLang } from './i18n.js';
import { REGIONS, findArea } from '/game/regions.js';
import { daylight, yearDaylight, layFactor } from '/game/sky.js';
import { STATE_BREEDS } from '/game/states.js';
import { usMap } from './usmap.js';
import { PATHS } from '/game/us-map.js';

await boot('world');
const L = window.L;
const lang = currentLang();
const LOCALE = { en: 'en-US', es: 'es-US', zh: 'zh-CN', tl: 'fil-PH', vi: 'vi-VN', ko: 'ko-KR' }[lang];
const $ = (id) => document.getElementById(id);
const pct = (x) => `${Math.round(x * 100)}%`;
const areaName = (region, a) => (region === 'kr' ? (lang === 'ko' ? a.name : a.en) : a.name);

let saved = null;
try { saved = JSON.parse(localStorage.getItem('coopHome') || 'null'); } catch {}
const state = {
  region: saved && REGIONS[saved.region] ? saved.region : lang === 'ko' ? 'kr' : 'us',
  area: saved?.area || null,
};

let mapCfg = { vworldKey: null };
try { mapCfg = await (await fetch('/api/map/config')).json(); } catch {}

const map = L.map('world-map', { zoomControl: true, attributionControl: true });
let base = null, markers = L.layerGroup().addTo(map);
function setBase(region) {
  if (base) map.removeLayer(base);
  if (REGIONS[region].map === 'vworld' && mapCfg.vworldKey) {
    base = L.tileLayer(`https://api.vworld.kr/req/wmts/1.0.0/${mapCfg.vworldKey}/Base/{z}/{y}/{x}.png`, { maxZoom: 19, minZoom: 6, attribution: '© VWorld (MOLIT)' });
  } else {
    base = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' });
  }
  base.addTo(map);
}

function renderTabs() {
  $('region-tabs').replaceChildren(...Object.entries(REGIONS).map(([k, r]) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(k === state.region), class: k === state.region ? 'on' : '',
    onclick: () => { if (state.region !== k) { state.region = k; state.area = null; selectRegion(); } },
  }, `${r.flag} ${t(`world.${k}`)}`)));
}

function selectRegion() {
  const reg = REGIONS[state.region];
  renderTabs(); setBase(state.region);
  const list = [...reg.areas].sort((a, b) => areaName(state.region, a).localeCompare(areaName(state.region, b), LOCALE));
  $('area').replaceChildren(h('option', { value: '' }, t('world.pick')), ...list.map((a) => h('option', { value: a.id, selected: a.id === state.area }, areaName(state.region, a))));
  markers.clearLayers();
  for (const a of reg.areas) {
    L.circleMarker([a.lat, a.lon], { radius: a.id === state.area ? 9 : 5, weight: 2, color: '#2b2231', fillColor: a.id === state.area ? '#f57c1f' : '#fff8ec', fillOpacity: 1 })
      .bindTooltip(areaName(state.region, a)).on('click', () => selectArea(a.id)).addTo(markers);
  }
  if (state.area && findArea(state.region, state.area)) selectArea(state.area, true);
  else { map.setView(reg.center, reg.zoom); renderHere(null); }
}

function selectArea(id, keepZoom) {
  state.area = id;
  try { localStorage.setItem('coopHome', JSON.stringify({ region: state.region, area: id })); } catch {}
  $('area').value = id;
  const a = findArea(state.region, id);
  markers.eachLayer((m) => { const on = m.getLatLng().lat === a.lat && m.getLatLng().lng === a.lon;
    m.setStyle({ fillColor: on ? '#f57c1f' : '#fff8ec' }); m.setRadius(on ? 9 : 5); });
  map.setView([a.lat, a.lon], keepZoom ? Math.max(map.getZoom() || 0, 7) : 8);
  renderHere(a);
}
$('area').addEventListener('change', (e) => (e.target.value ? selectArea(e.target.value) : null));

const hm = (hours) => t('world.hm', { h: Math.floor(hours), m: Math.round((hours % 1) * 60) });
const clock = (d, tz) => (d ? new Intl.DateTimeFormat(LOCALE, { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d) : '–');
const card = (icon, label, value, sub) => h('div', { class: 'card' }, h('div', { class: 'stat-label' }, spr(icon), label), h('div', { class: 'stat' }, value), sub ? h('p', { class: 'muted' }, sub) : null);

async function renderHere(a) {
  $('here-title').textContent = a ? `${t('world.today')} · ${areaName(state.region, a)}` : t('world.today');
  $('breed').textContent = a?.breed ? t('world.breed', { b: a.breed }) : '';
  const f = state.region === 'us' && a ? STATE_BREEDS[a.id] : null;
  $('breed-fact').textContent = f ? [t(f.how === 'uncertain' ? 'states.factUncertain' : 'states.factDeveloped', { b: f.breed, s: a.name, y: f.year }),
    f.symbol ? t('states.factSymbol', { s: a.name, sym: f.symbol }) : '', f.rare ? t('states.factRare') : ''].filter(Boolean).join(' ') : '';
  renderTeams();
  if (!a) { $('here').replaceChildren(h('div', { class: 'card' }, h('p', {}, t('world.pickFirst')))); $('year').replaceChildren(); return; }
  const d = daylight(a.lat, a.lon, new Date());
  const dayCard = card('sun', t('world.daylight'), d.polar ? t(`world.polar.${d.polar}`) : hm(d.hours),
    d.polar ? null : `${t('world.sunrise')} ${clock(d.sunrise, a.tz)} · ${t('world.sunset')} ${clock(d.sunset, a.tz)}`);
  const wxCard = h('div', { class: 'card' }, h('div', { class: 'stat-label' }, spr('cloud'), t('world.weather')), h('p', { class: 'muted' }, '…'));
  const layCard = h('div', { class: 'card' });
  const drawLay = (tempC) => {
    const f = layFactor(d.hours, tempC);
    layCard.replaceChildren(h('div', { class: 'stat-label' }, spr('egg'), t('world.laying')), h('div', { class: 'stat' }, pct(f.total)),
      h('p', { class: 'muted' }, t('world.layText'), h('br'), [t('world.layLight', { p: pct(f.light) }), tempC == null ? null : t('world.layTemp', { p: pct(f.temp) })].filter(Boolean).join(' · ')));
  };
  drawLay(null);
  $('here').replaceChildren(dayCard, wxCard, layCard);
  renderYear(a);
  const want = `${state.region}:${a.id}`;
  try {
    const res = await fetch(`/api/weather?region=${state.region}&area=${encodeURIComponent(a.id)}`);
    const wx = await res.json();
    if (`${state.region}:${state.area}` !== want) return; // 그새 다른 지역을 골랐으면 무시
    if (!res.ok) throw new Error(wx.error || res.status);
    const sum = wx.source === 'kma' ? t(`world.pty.${wx.pty}`) : wx.summary;
    const extra = [wx.humidity != null ? t('world.humidity', { n: wx.humidity }) : null, wx.precipChance != null ? t('world.precip', { n: wx.precipChance }) : null].filter(Boolean).join(' · ');
    wxCard.replaceChildren(h('div', { class: 'stat-label' }, spr('cloud'), t('world.weather')),
      h('div', { class: 'stat' }, `${Math.round(wx.tempC)}°C / ${Math.round(wx.tempC * 9 / 5 + 32)}°F`),
      h('p', { class: 'muted' }, [sum, extra].filter(Boolean).join(' · ')),
      h('p', { class: 'muted small' }, t(`world.src.${wx.source}`)));
    drawLay(wx.tempC);
  } catch (e) {
    if (`${state.region}:${state.area}` !== want) return;
    wxCard.replaceChildren(h('div', { class: 'stat-label' }, spr('cloud'), t('world.weather')),
      h('p', { class: 'muted' }, e.message === 'no_key' || e.message === 'kma_not_registered' ? t('world.wxNotReady') : t('world.wxErr', { code: e.message })));
  }
}

function renderYear(a) {
  const ys = yearDaylight(a.lat, a.lon);
  const month = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
  const now = new Date().getMonth();
  $('year').replaceChildren(...ys.map((hrs, m) => {
    const f = layFactor(hrs).light;
    return h('div', { class: `ybar${m === now ? ' now' : ''}`, title: `${hm(hrs)} · ${pct(f)}` },
      h('span', { class: 'yv' }, hrs.toFixed(1)),
      h('i', { style: `height:${Math.round((hrs / 24) * 100 * 2.2)}px;opacity:${0.35 + 0.65 * f}` }),
      h('span', { class: 'ym' }, month.format(new Date(Date.UTC(2026, m, 15)))));
  }));
}

// ── 주 팀: 주마다 닭장 수만 센다 (누가 어디인지는 저장하지 않음)
let st = null;
const getTeam = () => { try { return localStorage.getItem('coopTeam'); } catch { return null; } };
const usName = (id) => findArea('us', id)?.name || id;
function renderTeams() {
  const wrap = $('teams-wrap');
  wrap.hidden = state.region !== 'us' || !st;
  if (wrap.hidden) return;
  const teams = st.teams || {};
  const mine = getTeam();
  const names = Object.fromEntries(REGIONS.us.areas.map((a) => [a.id, a.name]));
  $('tiles').replaceChildren(usMap({ teams, here: state.area, mine, names, counts: true, onPick: (id) => selectArea(id) }));
  const empty = Object.keys(PATHS).filter((id) => !teams[id]).length;
  const se = st.season;
  const dd = (d) => new Intl.DateTimeFormat(LOCALE, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  $('teams-info').replaceChildren(
    h('p', {}, h('b', {}, t('states.total', { n: st.total, k: Object.keys(PATHS).length - empty })), ' · ', t('states.empty', { n: empty })),
    h('p', {}, spr('heart'), t('states.rivalry', { a: usName(st.rivalry[0]), b: usName(st.rivalry[1]) })),
    h('p', { class: 'muted' }, se.phase === 'pre' ? t('states.pre', { date: dd(se.starts), d: se.daysLeft })
      : se.phase === 'bracket' ? t('states.round', { r: se.round + 1, date: dd(se.roundEnds) }) : t('states.champion', { date: dd(se.until) })));
  const a = state.area && findArea('us', state.area);
  const btn = $('join');
  btn.hidden = !a; $('join-hint').hidden = !!a;
  if (a) {
    btn.textContent = mine === a.id ? t('states.joined', { s: a.name }) : t('states.join', { s: a.name });
    btn.disabled = mine === a.id;
  }
  const q = (st.standings || []).filter((x) => x.qualified);
  $('standings').replaceChildren(q.length
    ? h('ol', { class: 'items' }, q.slice(0, 10).map((x) => h('li', {}, h('span', { class: 'grow' }, usName(x.id)), h('span', { class: 'muted' }, t('states.coops', { n: x.coops })), ' ', h('b', {}, t('states.score', { s: x.score })))))
    : h('p', { class: 'muted' }, t('states.standingsNone', { n: 3 })));
}
$('join').addEventListener('click', async () => {
  const msg = $('join-msg'); msg.textContent = '';
  try {
    const res = await fetch('/api/states', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ area: state.area, prev: getTeam() }) });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error);
    try { localStorage.setItem('coopTeam', state.area); } catch {}
    st.teams = j.teams; st.total = Object.values(j.teams).reduce((a, b) => a + b, 0);
    renderTeams();
  } catch (e) { msg.textContent = e.message === 'too_many' ? t('states.tooMany') : t('states.joinErr'); }
});
fetch('/api/states').then((r) => r.json()).then((j) => { st = j; renderTeams(); }).catch(() => {});
// 예상을 가장 잘 맞힌 주 (평균 오차, 표본 5개 이상)
fetch('/api/community').then((r) => r.json()).then((c) => {
  $('sharp').replaceChildren(h('p', { class: 'muted' }, t('comm.sharpLead')), c.sharp?.length
    ? h('ol', { class: 'items' }, c.sharp.map((x) => h('li', {}, h('span', { class: 'grow' }, usName(x.state)), h('b', {}, t('comm.sharpRow', { e: x.error.toFixed(1) })))))
    : h('p', { class: 'muted' }, t('comm.sharpNone')));
}).catch(() => {});

fetch('/api/events').then((r) => r.json()).then((d) => {
  const mine = getTeam();
  $('cup').replaceChildren(d.cup?.length
    ? h('ol', { class: 'items cup' }, d.cup.slice(0, 10).map((c, i) => h('li', { class: c.state === mine ? 'mine' : '' }, h('span', { class: 'rank' }, String(i + 1)),
        h('span', { class: 'grow' }, usName(c.state)), h('b', {}, t('ev.cupRow', { p: c.points })))))
    : h('p', { class: 'muted' }, t('ev.cupNone')));
}).catch(() => {});

selectRegion();
