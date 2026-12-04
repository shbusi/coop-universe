// 시즌 종목: 실제 닭 · 주 팀 · 순위 · 주 컵 · 우승 예상 투표 · 실제 영상
import { h } from './common.js';
import { boot } from './header.js';
import { t, raw, currentLang } from './i18n.js';
import { REGIONS } from '/game/regions.js';

await boot('events');

const $ = (id) => document.getElementById(id);
const LOCALE = { en: 'en-US', es: 'es-US', zh: 'zh-CN', tl: 'fil-PH', vi: 'vi-VN', ko: 'ko-KR' }[currentLang()];
const day = (d) => new Intl.DateTimeFormat(LOCALE, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const US = Object.fromEntries(REGIONS.us.areas.map((a) => [a.id, a.name]));
const usName = (id) => US[id] || id;
const mine = (() => { try { return localStorage.getItem('coopTeam'); } catch { return null; } })();
const fmtVal = (type, v) => t(`ev.units.${type}`, { v: Number.isInteger(v) ? v : v.toFixed(type === 'laying' ? 2 : 1) });
const MEDAL = ['🥇', '🥈', '🥉'];

const [data, twin] = await Promise.all([
  fetch('/api/events').then((r) => r.json()).catch(() => ({ events: [], cup: [] })),
  fetch('/api/twin').then((r) => r.json()).catch(() => ({ birds: [] })),
]);
const birds = Object.fromEntries((twin.birds || []).map((b) => [b.id, b]));
const BREEDS = raw('breeds') || {};

$('cup').replaceChildren(data.cup.length
  ? h('ol', { class: 'items cup' }, data.cup.map((c, i) => h('li', { class: c.state === mine ? 'mine' : '' },
      h('span', { class: 'rank' }, String(i + 1)), h('span', { class: 'grow' }, usName(c.state)),
      c.golds ? h('span', { class: 'muted' }, t('ev.golds', { g: c.golds })) : '', h('b', {}, t('ev.cupRow', { p: c.points })))))
  : h('p', { class: 'muted' }, t('ev.cupNone')));

const order = { live: 0, judging: 1, soon: 2, done: 3 };
const list = [...data.events].sort((a, b) => order[a.phase] - order[b.phase] || (a.phase === 'done' ? b.closes.localeCompare(a.closes) : a.opens.localeCompare(b.opens)));

function eventCard(ev) {
  const phaseText = t(`ev.phase.${ev.phase}`, { date: day(ev.phase === 'soon' ? ev.opens : ev.closes) });
  const showRank = ev.phase === 'done' || ev.phase === 'live';
  const rows = ev.ranking.map((r) => {
    const b = birds[r.bird];
    const name = b?.name || r.bird.slice(0, 6);
    const breed = b ? (BREEDS[b.breed] || b.breed) : '';
    const place = showRank && r.rank ? (r.rank <= 3 && ev.phase === 'done' ? MEDAL[r.rank - 1] : `#${r.rank}`) : '·';
    return h('li', { class: `${r.state === mine ? 'mine' : ''} ${ev.phase === 'done' && r.rank === 1 ? 'win' : ''}` },
      h('span', { class: 'rank' }, place),
      h('a', { class: 'grow', href: `/twin#bird-${r.bird}` }, name, breed ? h('span', { class: 'muted' }, ` · ${breed}`) : ''),
      h('span', { class: 'team' }, t('ev.team', { s: usName(r.state) })),
      h('b', {}, showRank && r.value != null ? fmtVal(ev.type, r.value) : h('span', { class: 'muted' }, t('ev.noResult'))));
  });
  const note = Object.entries(ev.results || {}).map(([id, r]) => r.note && h('li', {}, `${birds[id]?.name || id.slice(0, 6)}: ${r.note}`)).filter(Boolean);
  return h('article', { class: `card event ${ev.phase}`, id: `ev-${ev.id}` },
    h('header', { class: 'event-head' }, h('h2', {}, ev.title || t(`ev.names.${ev.type}`)), h('span', { class: `phase ${ev.phase}` }, phaseText)),
    ev.title ? h('p', { class: 'muted' }, t(`ev.names.${ev.type}`)) : '',
    h('p', {}, t(`ev.how.${ev.type}`)),
    h('h3', { class: 'sub-head' }, t('ev.entrants')),
    h('ol', { class: 'items podium' }, rows),
    note.length ? h('ul', { class: 'muted small' }, note) : '',
    h('details', { class: 'rules' }, h('summary', {}, t('ev.rulesTitle')), h('ul', {}, ev.welfare.map((c) => h('li', {}, t(`ev.rules.${c}`))))),
    h('p', { class: 'event-links' },
      ev.poll && ev.phase !== 'done' ? h('a', { class: 'btn sm', href: `/twin#poll-${ev.poll}` }, t('ev.predict')) : '',
      ev.video ? h('a', { class: 'btn outline sm', href: `https://www.youtube.com/watch?v=${ev.video}`, rel: 'noopener', target: '_blank' }, t('ev.watch')) : ''));
}
$('list').replaceChildren(...(list.length ? list.map(eventCard) : [h('p', { class: 'muted' }, t('ev.none'))]));
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
