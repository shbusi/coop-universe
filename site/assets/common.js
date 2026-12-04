export const PILLARS = { coop: '양계·부화', farm: '농사', youtube: '유튜브', game: '게임' };
export const ICONS = { coop: 'hen', farm: 'sprout', youtube: 'play', game: 'pad' };
export const spr = (name, cls = '') => h('img', { class: `spr ${cls}`.trim(), src: `/assets/px/${name}.svg`, alt: '' });

// 1~5 점을 하트 다섯 칸으로 표시
export const hearts = (n) => h('span', { class: 'hearts', role: 'img', 'aria-label': n == null ? '평가 없음' : `${n}점 / 5점` },
  [1, 2, 3, 4, 5].map((i) => spr(n != null && i <= n ? 'heart' : 'heart-empty')));

export const STATUS = { todo: '예정', doing: '진행 중', done: '완료' };

// 사용자 입력은 항상 텍스트 노드로만 넣는다 (innerHTML 미사용).
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export function hatchStats(batches) {
  const done = batches.filter((b) => b.eggsSet && b.hatched != null);
  const set = done.reduce((s, b) => s + b.eggsSet, 0);
  const hatched = done.reduce((s, b) => s + b.hatched, 0);
  return { count: batches.length, set, hatched, rate: pct(hatched, set) };
}

export function roadmapCard(pillar, items, renderItem) {
  const done = items.filter((r) => r.status === 'done').length;
  return h('div', { class: 'card pillar', style: `--c:var(--${pillar})` },
    h('h3', {}, spr(ICONS[pillar]), PILLARS[pillar], h('span', { class: 'muted', style: 'margin-left:auto;font-weight:400' }, `${done}/${items.length}`)),
    h('div', { class: 'bar' }, h('b', { style: `width:${pct(done, items.length)}%;--c:var(--${pillar})` })),
    h('ul', { class: 'items' }, items.length ? items.map(renderItem) : empty('항목 없음')));
}

export const stat = (value, label, icon) =>
  h('div', { class: 'card' }, h('div', { class: 'stat-label' }, icon && spr(icon), label), h('div', { class: 'stat' }, value));
export const empty = (text) => h('li', { class: 'empty' }, text);
