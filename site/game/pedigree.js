// 혈통 엔진: 근교계수(Wright) 계산과 '인과(카르마)' 효과
// pedigree: { [id]: { sire?: id, dam?: id } } — 부모를 모르면 비워 둔다 (창시 개체, 서로 무관으로 가정)

export function makeKinship(ped) {
  const depthMemo = new Map();
  const depth = (id) => {
    if (id == null || !ped[id]) return 0;
    if (!depthMemo.has(id)) {
      depthMemo.set(id, -1); // 순환 방지
      const { sire, dam } = ped[id];
      depthMemo.set(id, 1 + Math.max(depth(sire), depth(dam)));
    }
    const d = depthMemo.get(id);
    if (d < 0) throw new Error(`혈통 순환: ${id}`);
    return d;
  };
  const memo = new Map();
  // 공선조 계수 f(a,b): a와 b에서 무작위로 고른 유전자가 같은 조상에서 온 같은 사본일 확률
  const kin = (a, b) => {
    if (a == null || b == null) return 0;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (memo.has(key)) return memo.get(key);
    let v;
    if (a === b) {
      const p = ped[a] || {};
      v = 0.5 * (1 + kin(p.sire, p.dam));
    } else {
      // 더 아래 세대(젊은) 쪽을 부모로 펼친다 — 젊은 쪽은 다른 쪽의 조상일 수 없다
      const [young, other] = depth(a) >= depth(b) ? [a, b] : [b, a];
      const p = ped[young];
      v = p ? 0.5 * (kin(p.sire, other) + kin(p.dam, other)) : 0;
    }
    memo.set(key, v);
    return v;
  };
  return kin;
}

/** 개체의 근교계수 F = 부모 사이의 공선조 계수 */
export function inbreeding(ped, id) {
  const p = ped[id];
  return p ? makeKinship(ped)(p.sire, p.dam) : 0;
}

/** 두 개체를 교배하면 태어날 새끼의 근교계수 */
export const offspringF = (ped, sire, dam) => makeKinship(ped)(sire, dam);

// ── 인과 효과 (게임 가정값) ──────────────────────────────
// 근친 교배는 숨어 있던 열성 결함을 드러내 부화율과 활력을 떨어뜨린다(근교약세).
// 방향은 실제 연구와 같지만 크기는 게임 밸런스용 가정값이다.
export const BASE_HATCH = 0.85;
export function consequences(F) {
  const hatch = BASE_HATCH * (1 - 0.8 * F);
  const vigor = Math.max(0, 1 - 1.2 * F); // 활력 (질병 저항 · 산란 지속)
  const hidden = F * 0.4; // 숨은 열성 결함이 드러날 확률
  const level = F >= 0.25 ? 'heavy' : F >= 0.125 ? 'warn' : F > 0 ? 'light' : 'none';
  return { F, hatch, vigor, hidden, level };
}

// 실험실용 관계 시나리오: 작은 혈통을 직접 만들어 F를 계산한다 (값을 하드코딩하지 않음)
export const RELATIONS = {
  none: { name: '남남 (혈연 없음)', ped: { s: {}, d: {} } },
  cousin2: { name: '육촌', ped: { g1: {}, g2: {}, a: { sire: 'g1', dam: 'g2' }, b: { sire: 'g1', dam: 'g2' }, x1: {}, x2: {}, x3: {}, x4: {},
    c: { sire: 'a', dam: 'x1' }, e: { sire: 'x2', dam: 'b' }, s: { sire: 'c', dam: 'x3' }, d: { sire: 'x4', dam: 'e' } } },
  cousin: { name: '사촌', ped: { g1: {}, g2: {}, a: { sire: 'g1', dam: 'g2' }, b: { sire: 'g1', dam: 'g2' }, x1: {}, x2: {},
    s: { sire: 'a', dam: 'x1' }, d: { sire: 'x2', dam: 'b' } } },
  half: { name: '배다른 남매', ped: { p: {}, m1: {}, m2: {}, s: { sire: 'p', dam: 'm1' }, d: { sire: 'p', dam: 'm2' } } },
  full: { name: '친남매', ped: { p: {}, m: {}, s: { sire: 'p', dam: 'm' }, d: { sire: 'p', dam: 'm' } } },
  parent: { name: '아빠와 딸', ped: { m: {}, s: {}, d: { sire: 's', dam: 'm' } } },
  full3: { name: '3대째 친남매 교배', ped: (() => {
    const p = { p0: {}, m0: {} };
    let [a, b] = ['p0', 'm0'];
    for (let i = 1; i <= 3; i++) { p[`s${i}`] = { sire: a, dam: b }; p[`d${i}`] = { sire: a, dam: b }; [a, b] = [`s${i}`, `d${i}`]; }
    p.s = p.s3; p.d = p.d3; delete p.s3; delete p.d3;
    return p;
  })() },
};
export const relationF = (key) => offspringF(RELATIONS[key].ped, 's', 'd');
