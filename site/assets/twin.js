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

// 궁금증 장치는 이 브라우저에만 저장한다 (계정 · 서버 저장 없음)
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
// 태어난 지 7일 안 된 개체는 처음 볼 때 봉인 상태 (열어 보기 전까지 무늬 · 희귀도 숨김)
const isSealed = (b) => b.ageDays != null && b.ageDays <= 7 && b.status === 'alive' && !store.get(`seen:${b.id}`);

function guessBox(b) {
  const key = `guess:${b.batch}`;
  const saved = store.get(key);
  if (saved != null) return h('p', { class: 'guess done' }, t('hook.guessed', { g: saved, due: b.due }));
  const max = b.fertile ?? b.eggsSet ?? 50;
  const input = h('input', { type: 'number', min: 0, max, value: '', inputmode: 'numeric', 'aria-label': t('hook.guess') });
  const box = h('form', { class: 'guess', onsubmit: (e) => {
    e.preventDefault();
    const v = Math.round(Number(input.value));
    if (!Number.isFinite(v) || v < 0 || v > max || input.value === '') return;
    store.set(key, String(v));
    box.replaceWith(guessBox(b));
  } }, h('label', {}, t('hook.guess'), ' ', input), h('button', { class: 'btn', type: 'submit' }, t('hook.lock')));
  return b.day >= b.of ? null : box;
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
      isSealed(b) ? h('img', { class: 'spr', src: '/assets/px/egg.svg', alt: '' }) : birdSprite(b), h('span', {}, b.name || b.breed)));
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
      b.fertile != null ? h('p', { class: 'muted' }, t('twin.fertile', { n: b.fertile }))
        : h('p', { class: 'muted locked' }, spr('lock'), t('hook.candleLocked', { d: Math.max(0, 7 - b.day) })),
      guessBox(b))));
    $('incubator-wrap').hidden = false;
  }

  // 내 예상 결과: 부화 소식이 나온 배치 중 예상해 둔 것
  const results = tw.events.filter((e) => e.type === 'hatch' && store.get(`guess:${e.batch}`) != null);
  if (results.length) {
    $('guesses').append(...results.map((e) => {
      const g = Number(store.get(`guess:${e.batch}`));
      return h('div', { class: `card guess-result${g === e.count ? ' exact' : ''}` }, spr('chick'),
        h('b', {}, g === e.count ? t('hook.exact', { k: e.count }) : t('hook.result', { g, k: e.count })), h('span', { class: 'muted' }, ` ${e.breed} · ${e.date}`));
    }));
    $('guesses-wrap').hidden = false;
  }

  $('birds').append(...(tw.birds.length ? [...tw.birds].sort((a, b) => isSealed(b) - isSealed(a)).map((b) => isSealed(b) ? sealedCard(b) : birdCard(b)) : [h('div', { class: 'card' }, h('p', {}, t('twin.none')))]));

  function birdCard(b) {
    return h('div', { class: `card bird-card ${b.traits.rarity} ${b.status}` },
    h('div', { class: 'bird-pic' }, birdSprite(b)),
    h('h3', {}, b.name || t('twin.noName'), h('span', { class: `chip rar-${b.traits.rarity}` }, RARITY[b.traits.rarity])),
    h('ul', { class: 'items' },
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.breedSex')), `${b.breed} · ${SEX[b.sex]}`),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.age')), b.ageDays == null ? '–' : t('twin.ageVal', { d: b.ageDays, stage: STAGE[b.stage] })),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.look')), `${PAT[b.traits.pattern] ?? b.traits.pattern} · ${TEMP[b.traits.temper] ?? b.traits.temper}`),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.status')), ST[b.status])),
    h('details', { class: 'proof' }, h('summary', {}, `${t('twin.proof')} ${b.fingerprint.slice(0, 12)}…`),
      h('code', {}, b.fingerprint), h('pre', {}, JSON.stringify(b.birth, null, 1))));
  }
  function sealedCard(b) {
    const card = h('div', { class: 'card bird-card sealed' },
      h('div', { class: 'bird-pic' }, h('img', { class: 'spr egg-wobble', src: '/assets/px/egg.svg', alt: '' })),
      h('h3', {}, t('hook.sealed'), h('span', { class: 'chip' }, '?')),
      h('p', { class: 'muted' }, t('hook.sealedLead', { d: b.ageDays })),
      h('button', { class: 'btn', onclick: () => {
        store.set(`seen:${b.id}`, '1');
        const open = birdCard(b); open.classList.add('just-opened');
        card.replaceWith(open);
      } }, t('hook.open')));
    return card;
  }

  if (tw.events.length) {
    $('events').append(...tw.events.map((e) => h('li', {}, h('span', { class: 'date' }, e.date), spr(e.type === 'set' ? 'egg' : e.type === 'hatch' ? 'chick' : 'hen'), h('span', { class: 'grow' }, EV[e.type](e)))));
    $('events-wrap').hidden = false;
  }
} catch (e) {
  $('birds').append(h('div', { class: 'card' }, h('p', {}, t('twin.loadErr', { msg: e.message }))));
}
