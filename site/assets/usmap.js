// 실측 미국 주 지도 (SVG). 작은 북동부 주는 오른쪽에 칸을 따로 그려 누르기 쉽게 한다 (뉴스 지도와 같은 방식).
import { VIEWBOX, PATHS, CENTERS } from '/game/us-map.js';
import { tileLevel } from '/game/states.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v);
  e.append(...kids.flat().filter(Boolean));
  return e;
};
// 오른쪽 칸으로 빼는 작은 주 (위에서 아래로 대략 지리 순서)
export const CALLOUTS = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
const BIG_LABEL = 2500; // 이보다 넓은 주는 지도 위에 코드 표시

/** opts: teams {id:n}, here, mine, names {id:name}, onPick(id), counts(bool), animate(bool) */
export function usMap({ teams = {}, here = null, mine = null, names = {}, onPick = null, counts = false, animate = false, activeOnly = false } = {}) {
  const max = Math.max(1, ...Object.values(teams));
  const cls = (id) => `st lv${tileLevel(teams[id] || 0, max)}${id === here ? ' here' : ''}${id === mine ? ' mine' : ''}`;
  const pick = () => (onPick ? { tabindex: 0, role: 'button' } : {});
  const title = (id) => el('title', {}, `${names[id] || id} · ${teams[id] || 0}`);
  const svg = el('svg', { viewBox: '0 0 1015 610', 'data-src': VIEWBOX, class: `usmap${animate ? ' anim' : ''}`, role: 'img' });
  const ids = Object.keys(PATHS);
  ids.forEach((id, i) => {
    const p = el('path', { d: PATHS[id], class: cls(id), 'data-id': id, style: animate ? `animation-delay:${(i * 0.025).toFixed(3)}s` : null, ...pick(id) }, title(id));
    if (onPick) p.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } });
    if (onPick) p.addEventListener('click', () => onPick(id));
    svg.append(p);
  });
  // 큰 주 라벨
  for (const id of ids) {
    const [x, y, a] = CENTERS[id];
    if (a < BIG_LABEL || CALLOUTS.includes(id) || (activeOnly && !teams[id])) continue;
    svg.append(el('text', { x, y, class: 'lbl' }, counts ? `${id} ${teams[id] || 0}` : id));
  }
  // 작은 주 칸
  CALLOUTS.forEach((id, i) => {
    const bx = 922, by = 196 + i * 31, [cx, cy] = CENTERS[id];
    svg.append(el('line', { x1: cx, y1: cy, x2: bx, y2: by + 12, class: 'lead' }));
    const box = el('g', { class: 'callout', ...pick(id) },
      el('rect', { x: bx, y: by, width: 26, height: 22, class: cls(id) }, title(id)),
      el('text', { x: bx + 30, y: by + 12, class: 'lbl side' }, counts ? `${id} ${teams[id] || 0}` : id));
    if (onPick) box.addEventListener('click', () => onPick(id));
    svg.append(box);
  });
  return svg;
}
