// 스튜디오: 이야기 계획(/game/story.js)을 화면에 재생한다. 사람이 미리 보거나, 렌더러가 녹화한다.
// ?fmt=short|long  ?ep=<id>  ?lang=en  ?to=YYYY-MM-DD  ?src=/api/twin  ?render=1 (꾸밈 없이 녹화용)
import { h } from './common.js';
import { detectLang } from './i18n.js';
import { episodes, beatText, fmt } from '/game/story.js';
import { usMap } from './usmap.js';

const q = new URLSearchParams(location.search);
const lang = detectLang();
const en = (await import('/i18n/en.js')).default;
const dict = lang === 'en' ? en : (await import(`/i18n/${lang}.js`)).default;
const site = q.get('site') || location.host;
const render = q.get('render') === '1';
document.body.classList.toggle('render', render);

const view = await (await fetch(q.get('src') || '/api/twin')).json();
// 주 대항 데이터: 렌더러가 넘긴 view.states 가 있으면 그것, 없으면 사이트에서
const states = view.states ?? await fetch('/api/states').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const community = view.community ?? await fetch('/api/community').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const seasonEvents = view.seasonEvents ?? await fetch('/api/events').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const eps = episodes(view, { ...(q.get('to') ? { to: q.get('to') } : {}), states, community, events: seasonEvents });
const all = [...(eps.long ? [eps.long] : []), ...eps.shorts, ...eps.series];
const fmtWanted = q.get('fmt');
const plan = all.find((p) => p.id === q.get('ep')) || (fmtWanted && all.find((p) => p.fmt === fmtWanted));

const stage = document.getElementById('stage');
const frame = document.getElementById('frame');
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === 'zh' ? 'zh-CN' : lang, { month: 'long', day: 'numeric', timeZone: 'UTC' });
const text = (b) => beatText(dict, { ...b, params: { url: site, ...b.params, ...(b.params.due ? { due: day(b.params.due) } : {}) } }, en);
const tint = (tr) => `filter:sepia(.45) hue-rotate(${tr.hue}deg) saturate(${tr.rarity === 'common' ? 1.1 : 1.8})`;
const egg = (cls = '') => h('img', { class: `spr egg ${cls}`, src: '/assets/px/egg.svg', alt: '' });

function countTo(el, from, to, sec, wrap = (n) => n) {
  const t0 = performance.now();
  const tick = () => {
    const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
    el.textContent = wrap(Math.round(from + (to - from) * k));
    if (k < 1) requestAnimationFrame(tick);
  };
  tick();
}

// 장면마다 그리는 법
function scene(b) {
  const s = h('div', { class: `scene ${b.scene}` });
  s.append = (...xs) => Element.prototype.append.apply(s, xs.flat().filter((x) => x != null));
  const tx = () => h('div', { class: 'txt' }, text(b));
  switch (b.scene) {
    case 'hook': case 'crack': case 'tease':
      s.append(b.egg ? egg(b.glow ? 'glow' : '') : null, tx()); break;
    case 'wait': {
      const big = h('div', { class: 'big day' });
      const bar = h('i');
      s.append(b.egg ? egg(b.glow ? 'glow' : '') : null, b.params.from != null ? big : tx(), h('div', { class: 'bar' }, bar));
      if (b.params.from != null) countTo(big, b.params.from, b.params.to, b.dur * 0.8, (d) => fmt(dict, 'story.wait', { d }, en));
      requestAnimationFrame(() => { bar.style.transitionDuration = `${b.dur * 0.8}s`; bar.style.width = '100%'; });
      break;
    }
    case 'reveal': {
      const big = h('div', { class: 'big' }, '0');
      s.append(big, tx());
      countTo(big, 0, b.big ?? 0, Math.min(1.2, b.dur / 2), (n) => `${n}${b.suffix || ''}`);
      break;
    }
    case 'bird':
      s.append(h('img', { class: 'spr', src: `/assets/px/${b.bird.stage === 'chick' ? 'chick' : 'hen'}.svg`, alt: '', style: tint(b.bird.traits) }),
        b.bird.name ? h('div', { class: 'sub' }, b.bird.name) : null,
        b.key === 'story.rareReveal' ? h('div', { class: `chip ${b.bird.traits.rarity}` }, text(b)) : tx());
      break;
    case 'proof':
      s.append(tx(), h('div', { class: 'mono' }, `${b.params.fp}…`)); break;
    case 'stats': {
      const st = b.stats;
      s.append(h('div', { class: 'tiles' }, ...[[st.birdsAlive, 'hen'], [Object.keys(st.byBreed).length, 'coop'], [st.hatchRate == null ? '–' : `${Math.round(st.hatchRate)}%`, 'egg']]
        .map(([n, icon]) => h('div', {}, h('b', {}, n), h('img', { class: 'spr tile', src: `/assets/px/${icon}.svg`, alt: '' })))), tx()); break;
    }
    case 'incubator': {
      const bar = h('i');
      s.append(egg(), tx(), h('div', { class: 'bar' }, bar));
      requestAnimationFrame(() => { bar.style.transitionDuration = '2s'; bar.style.width = `${Math.round((b.batch.day / b.batch.of) * 100)}%`; });
      break;
    }
    case 'state':
      s.append(h('div', { class: 'sub' }, b.state), h('div', { class: 'big name' }, text(b))); break;
    case 'fact':
      s.append(h('div', { class: 'txt fact' }, text(b))); break;
    case 'map':
      s.append(h('div', { class: 'mapwrap' }, usMap({ teams: b.teams, counts: true, animate: true, activeOnly: true })), tx());
      break;
    case 'versus': {
      const [[a, na], [c, nc]] = b.pair;
      const side = (id, n, win) => h('div', { class: `vs-side${win ? ' win' : ''}` }, h('div', { class: 'sub' }, id), h('div', { class: 'big' }, '0'));
      const A = side(a, na, na > nc), C = side(c, nc, nc > na);
      s.append(h('div', { class: 'vs' }, A, h('div', { class: 'txt' }, 'VS'), C));
      countTo(A.lastChild, 0, na, 1.5); countTo(C.lastChild, 0, nc, 1.5);
      break;
    }
    case 'options':
      s.append(tx(), h('ol', { class: 'table opts' }, b.options.map((o, i) => h('li', { style: `animation-delay:${0.5 + i * 0.5}s` }, h('b', {}, o.id), ` ${o.label}`))));
      break;
    case 'bars': {
      const rows = b.options.map((o) => {
        const p = (b.counts[o.id] || 0) / Math.max(1, b.total);
        const bar = h('i');
        requestAnimationFrame(() => { bar.style.transitionDuration = '1.8s'; bar.style.width = `${Math.round(p * 100)}%`; });
        return h('li', { class: o.id === b.winner ? 'win' : '' }, h('span', {}, `${o.id} ${o.label}`), h('div', { class: 'bar' }, bar), h('b', {}, `${Math.round(p * 100)}%`));
      });
      s.append(h('ul', { class: 'vbars' }, rows), tx());
      break;
    }
    case 'table':
      s.append(h('ol', { class: 'table' }, b.rows.map(([name, score], i) => h('li', { style: `animation-delay:${0.4 + i * 0.6}s` }, h('b', {}, `${i + 1}`), ` ${name} `, h('span', {}, score)))));
      break;
    case 'podium': {
      // 시작: 출전 닭과 주 (기록은 ?). 결과: 3위 → 2위 → 1위 순서로 공개
      const val = (r) => (r.value == null ? '?' : fmt(dict, `ev.units.${r.type}`, { v: Number.isInteger(r.value) ? r.value : r.value.toFixed(r.type === 'laying' ? 2 : 1) }, en));
      const rows = b.reveal ? [...b.rows].reverse() : b.rows;
      s.append(tx(), h('ol', { class: `table podium${b.reveal ? ' reveal' : ''}` }, rows.map((r, i) => h('li', { class: r.rank === 1 && b.reveal ? 'win' : '', style: `animation-delay:${(b.reveal ? 1 : 0.4) + i * (b.reveal ? 1.3 : 0.4)}s` },
        h('b', {}, b.reveal ? `#${r.rank}` : '·'), ` ${r.name} `, h('span', {}, `${r.stateName} · ${b.reveal ? val(r) : '?'}`)))));
      break;
    }
    case 'loop':
      s.append(egg(), tx()); break;
    default:
      s.append(tx());
  }
  return s;
}

function fit() {
  if (!plan) return;
  const [w, hgt] = plan.fmt === 'short' ? [1080, 1920] : [1920, 1080];
  const k = render ? 1 : Math.min(innerWidth / w, (innerHeight - 8) / hgt);
  frame.style.cssText = `width:${w * k}px;height:${hgt * k}px`;
  stage.style.transform = `scale(${k})`; stage.style.transformOrigin = 'top left';
}

if (!plan) {
  // 고를 수 있는 에피소드 목록
  const pk = document.getElementById('picker');
  const link = (p) => h('li', {}, h('a', { href: `?ep=${p.id}&lang=${lang}` }, `${p.fmt} · ${p.id}`), ` — ${Math.round(p.duration)}s`);
  pk.append(h('h2', {}, `${eps.from} → ${eps.to}`), h('ul', {}, all.length ? all.map(link) : h('li', {}, 'No episodes this week.')));
  pk.hidden = false;
  window.STUDIO = { ready: true, empty: true };
} else {
  stage.classList.add(plan.fmt);
  const brand = h('div', { class: 'brand' }, 'COOP-UNIVERSE · TWIN FARM');
  const chapter = h('div', { class: 'chapter' });
  const prog = h('div', { class: 'prog' });
  stage.append(brand, chapter, prog);
  fit(); addEventListener('resize', fit);
  let current = null;
  const play = () => new Promise((resolve) => {
    let i = 0, t = 0;
    const starts = plan.fmt === 'long' ? plan.chapters.flatMap((c) => c.beats.map(() => c)) : [];
    prog.style.transition = `width ${plan.duration}s linear`;
    requestAnimationFrame(() => { prog.style.width = '100%'; });
    const next = () => {
      if (i >= plan.beats.length) { document.body.dataset.done = '1'; resolve(t); return; }
      const b = plan.beats[i];
      if (starts[i]) chapter.textContent = fmt(dict, starts[i].key, {}, en);
      const el = scene(b);
      current?.remove(); stage.append(el); current = el;
      i++; t += b.dur;
      setTimeout(next, b.dur * 1000);
    };
    next();
  });
  await document.fonts.ready;
  window.STUDIO = { ready: true, id: plan.id, fmt: plan.fmt, duration: plan.duration, play };
  if (!render) {
    const btn = h('button', { style: 'position:fixed;right:12px;bottom:12px;font:inherit;padding:8px 16px', onclick: () => { btn.remove(); play(); } }, '▶ Play');
    document.body.append(btn);
  }
}
