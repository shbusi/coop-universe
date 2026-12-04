import { h, spr, stat } from './common.js';
import { boot } from './header.js';
import { t, raw, currentLang } from './i18n.js';
import { findArea } from '/game/regions.js';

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

// 내 주: 주 팀에 들어갔으면 그 주, 아니면 미국 닭장 위치
function myState() {
  const team = store.get('coopTeam');
  if (team) return team;
  try { const h = JSON.parse(store.get('coopHome') || 'null'); return h?.region === 'us' ? h.area : null; } catch { return null; }
}
const LOCALE = { en: 'en-US', es: 'es-US', zh: 'zh-CN', tl: 'fil-PH', vi: 'vi-VN', ko: 'ko-KR' }[currentLang()];
const day = (d) => new Intl.DateTimeFormat(LOCALE, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const pc = (x) => `${Math.round(x * 100)}%`;
const post = async (path, body) => {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, state: myState() }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
};
let comm = { polls: [], adoptions: {}, predictions: {}, sharp: [] };
const commLoad = fetch('/api/community').then((r) => (r.ok ? r.json() : comm)).then((j) => { comm = j; }).catch(() => {});

function crowdLine(batch) {
  const pr = comm.predictions?.[batch];
  return pr?.total ? h('p', { class: 'muted crowd' }, t('comm.crowd', { n: pr.total, mode: pr.mode })) : null;
}

function guessBox(b) {
  const key = `guess:${b.batch}`;
  const saved = store.get(key);
  // 다른 사람들의 예상은 내가 예상한 뒤에만 보여 준다 (먼저 보면 따라가게 된다)
  if (saved != null) return h('div', {}, h('p', { class: 'guess done' }, t('hook.guessed', { g: saved, due: day(b.due) })), crowdLine(b.batch));
  const max = b.fertile ?? b.eggsSet ?? 50;
  const input = h('input', { type: 'number', min: 0, max, value: '', inputmode: 'numeric', 'aria-label': t('hook.guess') });
  const box = h('form', { class: 'guess', onsubmit: (e) => {
    e.preventDefault();
    const v = Math.round(Number(input.value));
    if (!Number.isFinite(v) || v < 0 || v > max || input.value === '') return;
    post('/api/community/guess', { batch: b.batch, guess: v })
      .catch((err) => (err.message === 'already_guessed' ? null : err))
      .then(async (err) => {
        if (err) { box.querySelector('.err')?.remove(); box.append(h('span', { class: 'err muted' }, t('comm.err'))); return; }
        store.set(key, String(v));
        comm = await fetch('/api/community').then((r) => r.json()).catch(() => comm);
        box.replaceWith(guessBox(b));
      });
  } }, h('label', {}, t('hook.guess'), ' ', input), h('button', { class: 'btn', type: 'submit' }, t('hook.lock')));
  return b.day >= b.of ? null : box;
}

// ── 이번 주 투표: 진행 중에는 참여 수만, 마감 후 결과 · 가장 많이 고른 주 · 농장 실행 여부
function pollCard(p) {
  const votedKey = `voted:${p.id}`;
  const mine = store.get(votedKey);
  const usName = (id) => findArea('us', id)?.name || id;
  const head = [h('h3', {}, spr(p.kind === 'pair' ? 'egg' : p.kind === 'name' ? 'chick' : 'heart'), t(`comm.kind.${p.kind}`)), p.title ? h('p', {}, p.title) : null];
  if (p.phase !== 'open') {
    const n = p.tally.total || 0;
    const w = p.options.find((o) => o.id === p.winner);
    return h('div', { class: 'card poll closed', id: `poll-${p.id}` }, ...head,
      h('ul', { class: 'bars' }, p.options.map((o) => {
        const c = p.tally.counts?.[o.id] || 0;
        return h('li', { class: o.id === p.winner ? 'win' : '' }, h('span', { class: 'grow' }, `${o.id} · ${o.label}`),
          h('span', { class: 'pbar' }, h('i', { style: `width:${n ? Math.round((c / n) * 100) : 0}%` })), h('b', {}, n ? pc(c / n) : '–'));
      })),
      w ? h('p', {}, h('b', {}, t('comm.result', { w: w.label, p: pc((p.tally.counts?.[w.id] || 0) / Math.max(1, n)), n }))) : null,
      p.winnerTopState ? h('p', { class: 'muted' }, t('comm.topState', { s: usName(p.winnerTopState) })) : null,
      h('p', { class: p.status === 'done' ? 'ok' : 'muted' }, p.status === 'done' ? t('comm.done', { date: day(p.doneAt || p.closes) }) : t('comm.pending')));
  }
  const st = myState();
  const msg = h('p', { class: 'muted', role: 'status' });
  const card = h('div', { class: 'card poll', id: `poll-${p.id}` }, ...head,
    h('ul', { class: 'items opts' }, p.options.map((o) => h('li', { class: mine === o.id ? 'mine' : '' },
      h('span', { class: 'grow' }, h('b', {}, `${o.id} `), o.label,
        p.kind === 'pair' ? [' · ', h('a', { href: `/lab?sire=${o.sire}&dam=${o.dam}&rel=${o.relation}` }, t('comm.seeLab'))] : null),
      mine ? null : h('button', { class: 'btn', type: 'button', onclick: async () => {
        try { await post('/api/community/vote', { poll: p.id, option: o.id }); store.set(votedKey, o.id); card.replaceWith(pollCard(p)); }
        catch (e) { if (e.message === 'already_voted') { store.set(votedKey, o.id); card.replaceWith(pollCard(p)); } else msg.textContent = t('comm.err'); }
      } }, t('comm.vote'))))),
    h('p', { class: 'muted' }, mine ? t('comm.voted', { date: day(p.closes) }) : `${t('comm.closes', { date: day(p.closes) })} · ${t('comm.votes', { n: p.tally.total })}`),
    h('p', { class: 'muted small' }, st ? t('comm.forState', { s: usName(st) }) : h('a', { href: '/world' }, t('comm.noState'))),
    p.kind === 'name' ? nameForm(p) : null,
    h('p', { class: 'muted small' }, t('comm.commentHint')), msg);
  return card;
}
function nameForm(p) {
  const input = h('input', { type: 'text', maxlength: 20, 'aria-label': t('comm.suggest') });
  const out = h('span', { class: 'muted', role: 'status' });
  return h('form', { class: 'guess', onsubmit: async (e) => {
    e.preventDefault();
    try { await post('/api/community/name', { poll: p.id, name: input.value }); input.value = ''; out.textContent = t('comm.suggested'); }
    catch (err) { out.textContent = err.message === 'bad_name' ? t('comm.badName') : err.message === 'too_many' ? t('comm.tooMany') : t('comm.err'); }
  } }, h('label', {}, t('comm.suggest'), ' ', input), h('button', { class: 'btn', type: 'submit' }, t('comm.send')), out);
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

  await commLoad;
  const polls = (comm.polls || []).filter((p) => p.phase === 'open' || p.closes >= tw.today.slice(0, 8) + '01' || p.status === 'done');
  if (polls.length) {
    $('polls').append(...polls.slice(0, 6).map(pollCard));
    $('polls-wrap').hidden = false;
  }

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
        h('b', {}, g === e.count ? t('hook.exact', { k: e.count }) : t('hook.result', { g, k: e.count })), h('span', { class: 'muted' }, ` ${e.breed} · ${e.date}`),
        comm.predictions?.[e.batch]?.total ? h('span', { class: 'muted' }, ` · ${t('comm.crowdDone', { n: comm.predictions[e.batch].total, p: pc(comm.predictions[e.batch].exact || 0) })}`) : null);
    }));
    $('guesses-wrap').hidden = false;
  }

  $('birds').append(...(tw.birds.length ? [...tw.birds].sort((a, b) => isSealed(b) - isSealed(a)).map((b) => isSealed(b) ? sealedCard(b) : birdCard(b)) : [h('div', { class: 'card' }, h('p', {}, t('twin.none')))]));

  function birdCard(b) {
    return h('div', { class: `card bird-card ${b.traits.rarity} ${b.status}`, id: `bird-${b.id}` },
    h('div', { class: 'bird-pic' }, birdSprite(b)),
    h('h3', {}, b.name || t('twin.noName'), h('span', { class: `chip rar-${b.traits.rarity}` }, RARITY[b.traits.rarity])),
    comm.adoptions?.[b.id] ? h('p', { class: 'adopted' }, spr('heart'), t('comm.adopted', { s: findArea('us', comm.adoptions[b.id].state)?.name || comm.adoptions[b.id].state })) : null,
    h('ul', { class: 'items' },
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.breedSex')), `${b.breed} · ${SEX[b.sex]}`),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.age')), b.ageDays == null ? '–' : t('twin.ageVal', { d: b.ageDays, stage: STAGE[b.stage] })),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.look')), `${PAT[b.traits.pattern] ?? b.traits.pattern} · ${TEMP[b.traits.temper] ?? b.traits.temper}`),
      h('li', {}, h('span', { class: 'grow muted' }, t('twin.status')), ST[b.status])),
    h('details', { class: 'proof' }, h('summary', {}, `${t('twin.proof')} ${b.fingerprint.slice(0, 12)}…`),
      h('code', {}, b.fingerprint), h('pre', {}, JSON.stringify(b.birth, null, 1))));
  }
  function sealedCard(b) {
    const card = h('div', { class: 'card bird-card sealed', id: `bird-${b.id}` },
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

  // 시청자가 정한 일도 농장 소식에 남긴다
  const decided = (comm.polls || []).filter((p) => p.status === 'done' && p.winner).map((p) => ({ date: p.doneAt || p.closes, type: 'vote', p }));
  const events = [...tw.events, ...decided].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  if (events.length) {
    $('events').append(...events.map((e) => h('li', {}, h('span', { class: 'date' }, e.date),
      spr(e.type === 'set' ? 'egg' : e.type === 'hatch' ? 'chick' : e.type === 'vote' ? 'heart' : 'hen'),
      h('span', { class: 'grow' }, e.type === 'vote' ? `${t('comm.decided')}: ${t(`comm.kind.${e.p.kind}`)} → ${e.p.options.find((o) => o.id === e.p.winner)?.label}` : EV[e.type](e)))));
    $('events-wrap').hidden = false;
  }
  // /events 에서 넘어온 링크(#bird-… / #poll-…)는 그려진 뒤에 스크롤
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch (e) {
  $('birds').append(h('div', { class: 'card' }, h('p', {}, t('twin.loadErr', { msg: e.message }))));
}
