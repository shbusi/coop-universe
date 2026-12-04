import { h, spr } from './common.js';
import { boot } from './header.js';
import { t, currentLang } from './i18n.js';
import { REGIONS, findArea } from '/game/regions.js';
import { daylight, yearDaylight, layFactor } from '/game/sky.js';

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

selectRegion();
