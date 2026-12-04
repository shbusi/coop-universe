import { h, spr, stat, empty } from './common.js';

const $ = (id) => document.getElementById(id);
const SEX = { hen: '암', rooster: '수', unknown: '?' };
const STAGE = { chick: '병아리', grower: '중닭', adult: '성계', unknown: '' };
const RARITY = { legendary: '전설', rare: '희귀', common: '일반' };
const ST = { alive: '사육 중', sold: '분양됨', dead: '무지개다리' };
const EV = { set: (e) => `${e.breed} 알 ${e.count ?? '?'}개 입란`, hatch: (e) => `${e.breed} ${e.count}마리 부화`, born: (e) => `${e.name || e.breed} 탄생` };

// 같은 개체는 언제나 같은 색: 특성 hue 로 스프라이트 색을 돌린다
const tint = (t) => `filter:sepia(.45) hue-rotate(${t.hue}deg) saturate(${t.rarity === 'common' ? 1.1 : 1.8})`;

function birdSprite(b, cls = '') {
  return h('img', { class: `spr ${cls}`, src: `/assets/px/${b.stage === 'chick' ? 'chick' : 'hen'}.svg`, alt: '', style: tint(b.traits) });
}

try {
  const res = await fetch('/api/twin');
  if (!res.ok) throw new Error(res.status);
  const t = await res.json();
  const alive = t.birds.filter((b) => b.status === 'alive');

  // 마당: 살아 있는 개체가 돌아다닌다
  const shown = alive.slice(0, 40);
  shown.forEach((b, i) => {
    // 닭장 오른쪽부터 끝까지 고르게 나누고, 많으면 두 줄로
    const rows = shown.length > 12 ? 2 : 1, row = i % rows, k = Math.floor(i / rows), per = Math.ceil(shown.length / rows);
    const left = 24 + (66 * (k + 0.5)) / per;
    $('yard').append(h('div', { class: `yard-bird ${b.stage}`, style: `left:${left.toFixed(1)}%;bottom:${22 + row * 34}px;animation-delay:${-(i * 1.7) % 9}s;animation-duration:${8 + (i % 5) * 2}s`, title: `${b.name || b.breed}` },
      birdSprite(b), h('span', {}, b.name || b.breed)));
  });
  if (!alive.length) $('yard').append(h('p', { class: 'yard-empty' }, '아직 공개된 닭이 없습니다. 첫 병아리를 기다리는 중!'));

  $('twin-stats').append(
    stat(t.stats.birdsAlive, '농장에 사는 닭', 'hen'),
    stat(Object.keys(t.stats.byBreed).length, '품종', 'coop'),
    stat(t.incubating.reduce((a, b) => a + (b.eggsSet || 0), 0), '부화기 속 알', 'egg'),
    stat(t.stats.hatchRate == null ? '–' : `${t.stats.hatchRate}%`, '누적 부화율', 'chick'));

  if (t.incubating.length) {
    $('incubator').append(...t.incubating.map((b) => h('div', { class: 'card incu' },
      h('h3', {}, spr('egg'), `${b.breed} · ${b.eggsSet ?? '?'}개`),
      h('div', { class: 'bar' }, h('b', { style: `width:${Math.min(100, Math.round((b.day / b.of) * 100))}%;--c:var(--coop)` })),
      h('p', {}, b.day >= b.of ? '부화 예정일이 지났어요. 곧 소식이 올라옵니다!' : `${b.day}일째 / ${b.of}일 · 예정 ${b.due}`),
      b.fertile != null ? h('p', { class: 'muted' }, `검란 결과 유정란 ${b.fertile}개`) : null)));
    $('incubator-wrap').hidden = false;
  }

  $('birds').append(...(t.birds.length ? t.birds.map((b) => h('div', { class: `card bird-card ${b.traits.rarity} ${b.status}` },
    h('div', { class: 'bird-pic' }, birdSprite(b)),
    h('h3', {}, b.name || '(이름 없음)', h('span', { class: `chip rar-${b.traits.rarity}` }, RARITY[b.traits.rarity])),
    h('ul', { class: 'items' },
      h('li', {}, h('span', { class: 'grow muted' }, '품종 · 암수'), `${b.breed} · ${SEX[b.sex]}`),
      h('li', {}, h('span', { class: 'grow muted' }, '나이'), b.ageDays == null ? '–' : `${b.ageDays}일 · ${STAGE[b.stage]}`),
      h('li', {}, h('span', { class: 'grow muted' }, '무늬 · 성격'), `${b.traits.pattern} · ${b.traits.temper}`),
      h('li', {}, h('span', { class: 'grow muted' }, '상태'), ST[b.status])),
    h('details', { class: 'proof' }, h('summary', {}, `출생 증명 ${b.fingerprint.slice(0, 12)}…`),
      h('code', {}, b.fingerprint), h('pre', {}, JSON.stringify(b.birth, null, 1)))))
    : [h('div', { class: 'card' }, h('p', {}, '공개된 개체가 아직 없습니다.'))]));

  if (t.events.length) {
    $('events').append(...t.events.map((e) => h('li', {}, h('span', { class: 'date' }, e.date), spr(e.type === 'set' ? 'egg' : e.type === 'hatch' ? 'chick' : 'hen'), h('span', { class: 'grow' }, EV[e.type](e)))));
    $('events-wrap').hidden = false;
  }
} catch (e) {
  $('birds').append(h('div', { class: 'card' }, h('p', {}, `트윈 데이터를 불러오지 못했습니다 (${e.message}).`)));
}
