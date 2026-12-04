import { h, spr, stat } from './common.js';
import { boot } from './header.js';
import { t, raw } from './i18n.js';

await boot('twin');

const $ = (id) => document.getElementById(id);
const SEX = raw('twin.sex'), STAGE = raw('twin.stage'), RARITY = raw('twin.rarity'), ST = raw('twin.st'), EV = raw('twin.ev');
const PAT = raw('twin.pattern'), TEMP = raw('twin.temper');

// 같은 개체는 언제나 같은 색: 특성 hue 로 스프라이트 색을 돌린다
const tint = (t) => `filter:sepia(.45) hue-rotate(${t.hue}deg) saturate(${t.rarity === 'common' ? 1.1 : 1.8})`;

function birdSprite(b, cls = '') {
  return h('img', { class: `spr ${cls}`, src: `/assets/px/${b.stage === 'chick' ? 'chick' : 'hen'}.svg`, alt: '', style: tint(b.traits) });
}

try {
  const res = await fetch('/api/twin');
  if (!res.ok) throw new Error(res.status);
  const tw = await res.json();
  const alive = tw.birds.filter((b) => b.status === 'alive');

  // 마당: 살아 있는 개체가 돌아다닌다
  const shown = alive.slice(0, 40);
  shown.forEach((b, i) => {
    // 닭장 오른쪽부터 끝까지 고르게 나누고, 많으면 두 줄로
    const rows = shown.length > 12 ? 2 : 1, row = i % rows, k = Math.floor(i / rows), per = Math.ceil(shown.length / rows);
    const left = 24 + (66 * (k + 0.5)) / per;
    $('yard').append(h('div', { class: `yard-bird ${b.stage}`, style: `left:${left.toFixed(1)}%;bottom:${22 + row * 34}px;animation-delay:${-(i * 1.7) % 9}s;animation-duration:${8 + (i % 5) * 2}s`, title: `${b.name || b.breed}` },
      birdSprite(b), h('span', {}, b.name || b.breed)));
  });
  if (!alive.length) $('yard').append(h('p', { class: 'yard-empty' }, t('twin.empty')));

  $('twin-stats').append(
    stat(tw.stats.birdsAlive, t('twin.sAlive'), 'hen'),
    stat(Object.keys(tw.stats.byBreed).length, t('twin.sBreeds'), 'coop'),
    stat(tw.incubating.reduce((a, b) => a + (b.eggsSet || 0), 0), t('twin.sEggs'), 'egg'),
    stat(tw.stats.hatchRate == null ? '–' : `${tw.stats.hatchRate}%`, t('twin.sRate'), 'chick'));

  if (tw.incubating.length) {
    $('incubator').append(...tw.incubating.map((b) => h('div', { class: 'card incu' },
      h('h3', {}, spr('egg'), `${b.breed} · ${t('twin.eggs', { n: b.eggsSet ?? '?' })}`),
      h('div', { class: 'bar' }, h('b', { style: `width:${Math.min(100, Math.round((b.day / b.of) * 100))}%;--c:var(--coop)` })),
      h('p', {}, b.day >= b.of ? t('twin.overdue') : t('twin.day', { day: b.day, of: b.of, due: b.due })),
      b.fertile != null ? h('p', { class: 'muted' }, t('twin.fertile', { n: b.fertile })) : null)));
    $('incubator-wrap').hidden = false;
  }

  $('birds').append(...(tw.birds.length ? tw.birds.map((b) => h('div', { class: `card bird-card ${b.traits.rarity} ${b.status}` },
    h('div', { class: 'bird-pic' }, birdSprite(b)),
    h('h3', {}, b.name || t('twin.noName'), h('span', { class: `chip rar-${b.traits.rarity}` }, RARITY[b.traits.rarity])),
    h('ul', { class: 'items' },
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.breedSex')), `${b.breed} · ${SEX[b.sex]}`),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.age')), b.ageDays == null ? '–' : t('twin.ageVal', { d: b.ageDays, stage: STAGE[b.stage] })),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.look')), `${PAT[b.traits.pattern] ?? b.traits.pattern} · ${TEMP[b.traits.temper] ?? b.traits.temper}`),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.status')), ST[b.status])),
    h('details', { class: 'proof' }, h('summary', {}, `${t('twin.proof')} ${b.fingerprint.slice(0, 12)}…`),
      h('code', {}, b.fingerprint), h('pre', {}, JSON.stringify(b.birth, null, 1)))))
    : [h('div', { class: 'card' }, h('p', {}, t('twin.none')))]));

  if (tw.events.length) {
    $('events').append(...tw.events.map((e) => h('li', {}, h('span', { class: 'date' }, e.date), spr(e.type === 'set' ? 'egg' : e.type === 'hatch' ? 'chick' : 'hen'), h('span', { class: 'grow' }, EV[e.type](e)))));
    $('events-wrap').hidden = false;
  }
} catch (e) {
  $('birds').append(h('div', { class: 'card' }, h('p', {}, t('twin.loadErr', { msg: e.message }))));
}
