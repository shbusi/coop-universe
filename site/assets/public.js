import { PILLARS, STATUS, h, hatchStats, roadmapCard, stat } from './common.js';

const $ = (id) => document.getElementById(id);

try {
  const res = await fetch('/api/public');
  if (!res.ok) throw new Error(res.status);
  const data = await res.json();

  for (const p of Object.keys(PILLARS)) {
    const items = data.roadmap.filter((r) => r.pillar === p);
    if (!items.length) continue;
    $('roadmap').append(roadmapCard(p, items, (r) =>
      h('li', {}, h('span', { class: 'grow' }, r.title), h('span', { class: `chip ${r.status}` }, STATUS[r.status]))));
  }

  if (data.batches.length) {
    const s = hatchStats(data.batches);
    $('hatch').append(stat(s.count, '부화 배치', 'coop'), stat(s.set, '입란 수 (결과 확정분)', 'egg'), stat(s.hatched, '부화 수', 'chick'), stat(s.set ? `${s.rate}%` : '–', '부화율', 'hen'));
    $('hatch-wrap').hidden = false;
  }

  if (data.logs.length) {
    const logs = [...data.logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
    $('logs').append(...logs.map((l) => h('li', {},
      h('span', { class: 'date' }, l.date),
      h('span', { class: 'chip', style: `--c:var(--${l.pillar})` }, PILLARS[l.pillar]),
      h('span', { class: 'grow' }, l.text))));
    $('logs-wrap').hidden = false;
  }

  const KIND = { community: '동호회', market: '분양 · 장터', info: '정보' };
  if (data.links?.length) {
    $('links').append(...data.links.map((l) => h('li', {},
      h('span', { class: 'chip' }, KIND[l.kind] || '링크'),
      h('span', { class: 'grow' }, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer nofollow' }, l.title),
        l.note ? h('div', { class: 'muted' }, l.note) : null))));
    $('links-wrap').hidden = false;
  }

  $('live').hidden = !data.roadmap.length && !data.batches.length && !data.logs.length && !data.links?.length;
} catch {
  // API 가 없으면(정적 미리보기 등) 청사진 본문만 보여준다.
}
