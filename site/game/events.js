// 시즌 종목: 실제 농장에서 기록하는 네 가지 대회. 싸움 대신 기록 · 기술 · 품평으로 겨룬다.
// 출전 개체는 실제 닭(트윈 공개 개체)이고, 각자 한 주(州) 팀을 대표한다 (입양한 팀 또는 운영자가 정한 팀).
export const EVENTS = {
  laying:  { unit: 'eggs', better: 'high', perDay: true },   // 산란 대회: 기간 중 알 수 ÷ 출전 일수 (1900년대 미국 농업시험장 전통)
  crowing: { unit: 'crows', better: 'high', perDay: false }, // 우는 소리: 정해진 아침 30분 동안 자연스럽게 운 횟수
  agility: { unit: 'sec', better: 'low', perDay: false },    // 장애물: 코스 기록(초). 칭찬 · 간식으로만, 하루 3번까지, 거부하면 기권
  show:    { unit: 'pts', better: 'high', perDay: false },   // 품평회(Best in Show): 체형 · 깃털 · 건강 · 기질 각 25점
};
export const EVENT_TYPES = Object.keys(EVENTS);
// 복지 규칙: 화면 · 영상 · 운영 화면에 그대로 보인다 (문구는 i18n ev.rules.<type>)
export const WELFARE = {
  laying: ['light16', 'noForce', 'restFirst'],
  crowing: ['noProvoke', 'natural', 'restFirst'],
  agility: ['treatsOnly', 'threeTries', 'optOut'],
  show: ['healthFirst', 'noBathStress', 'restFirst'],
};
// 주 컵 점수: 1 · 2 · 3위 10 · 6 · 4점, 출전만 해도 1점. 동점은 같은 순위.
export const CUP_POINTS = [10, 6, 4];
export const CUP_ENTRY = 1;

/** 기록 → 비교값. 산란은 하루 평균 (출전 일수가 다른 닭도 공정하게) */
export function value(type, r) {
  if (!r || r.value == null) return null;
  return EVENTS[type].perDay ? (r.days > 0 ? r.value / r.days : null) : r.value;
}

/** 순위: [{ bird, state, value, rank }] — 기록 없는 개체(기권 포함)는 뒤로, 순위 없음 */
export function ranking(ev) {
  const dir = EVENTS[ev.type].better === 'low' ? 1 : -1;
  const rows = ev.entrants.map((e) => ({ ...e, value: value(ev.type, ev.results?.[e.bird]) }));
  const scored = rows.filter((r) => r.value != null).sort((a, b) => dir * (a.value - b.value));
  let rank = 0, prev = null;
  scored.forEach((r, i) => { if (prev === null || r.value !== prev) rank = i + 1; r.rank = rank; prev = r.value; });
  return [...scored, ...rows.filter((r) => r.value == null).map((r) => ({ ...r, rank: null }))];
}

/** 끝난 종목들 → 주 컵 표 [{ state, points, golds, entries }] */
export function stateCup(events) {
  const cup = {};
  for (const ev of events.filter((e) => e.status === 'done')) {
    for (const r of ranking(ev)) {
      const c = (cup[r.state] ||= { state: r.state, points: 0, golds: 0, entries: 0 });
      c.entries += 1;
      c.points += CUP_ENTRY + (r.rank ? CUP_POINTS[r.rank - 1] || 0 : 0);
      if (r.rank === 1) c.golds += 1;
    }
  }
  return Object.values(cup).sort((a, b) => b.points - a.points || b.golds - a.golds || a.state.localeCompare(b.state));
}

export const phaseOf = (ev, date) => (ev.status === 'done' ? 'done' : date < ev.opens ? 'soon' : date > ev.closes ? 'judging' : 'live');
