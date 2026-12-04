// coop-universe 닭 유전 엔진 (프로토타입, 단순화 모델)
// - 유전자는 서로 독립적으로 유전된다고 가정한다 (실제로는 일부 연관이 있음).
// - B(횡반)만 성염색체(Z) 연관. 수탉은 ZZ, 암탉은 ZW.
// - 실제 품종의 유전형은 계통마다 다르다. 프리셋은 이해를 돕기 위한 대표값이다.

export const LOCI = {
  E:   { name: '확장 흑색', alleles: ['E', 'e+'], note: 'E 가 있으면 온몸이 검은 계열, e+/e+ 는 야생형(적갈 파트리지)' },
  I:   { name: '우성 백색', alleles: ['I', 'i'], note: 'I 하나만 있어도 검은 색소를 가려 흰색' },
  C:   { name: '열성 백색', alleles: ['C', 'c'], note: 'c/c 이면 다른 색 유전자와 상관없이 흰색' },
  Bl:  { name: '블루 희석', alleles: ['Bl', 'bl'], note: '불완전 우성: bl/bl 블랙 · Bl/bl 블루 · Bl/Bl 스플래시' },
  Lav: { name: '라벤더', alleles: ['Lav', 'lav'], note: 'lav/lav 이면 검정을 연보라 회색으로 희석' },
  B:   { name: '횡반 (성 연관)', alleles: ['B', 'b'], sexLinked: true, note: 'Z 염색체 위. 암탉은 하나만 가짐' },
  H:   { name: '실키 깃털', alleles: ['H', 'h'], note: 'h/h 이면 솜털 같은 실키 깃털' },
  Cr:  { name: '관모', alleles: ['Cr', 'cr'], note: 'Cr/Cr 큰 관모 · Cr/cr 작은 관모' },
  R:   { name: '장미볏', alleles: ['R', 'r'], note: 'P 와 함께 볏 모양 결정' },
  P:   { name: '완두볏', alleles: ['P', 'p'], note: 'R_P_ 호두볏 · R_pp 장미볏 · rrP_ 완두볏 · rrpp 홑볏' },
  Pti: { name: '발깃털', alleles: ['Pti', 'pti'], note: '하나만 있어도 다리에 깃털' },
  Fm:  { name: '검은 피부', alleles: ['Fm', 'fm'], note: '오골계처럼 피부 · 뼈가 검게' },
  F:   { name: '곱슬 깃털', alleles: ['F', 'f'], note: 'F/f 곱슬(프리즐) · F/F 는 깃털이 약해짐' },
  O:   { name: '청란', alleles: ['O', 'o'], note: '하나만 있어도 푸른 알 (암탉에서 보임)' },
};
const ORDER = Object.keys(LOCI);
const DEFAULT = Object.fromEntries(ORDER.map((k) => [k, [LOCI[k].alleles[1], LOCI[k].alleles[1]]]));
DEFAULT.C = ['C', 'C']; DEFAULT.H = ['H', 'H']; DEFAULT.Lav = ['Lav', 'Lav']; // 야생형이 우성인 자리

// 대표 유전형 (단순화). sex: 'M' 수탉, 'F' 암탉. 암탉의 B 는 [대립유전자, 'W'].
const preset = (name, g) => ({ name, g: { ...DEFAULT, ...g } });
export const BREEDS = {
  'silkie-white': preset('실키 (화이트)', { C: ['c', 'c'], H: ['h', 'h'], Fm: ['Fm', 'Fm'], Pti: ['Pti', 'Pti'], Cr: ['Cr', 'Cr'], R: ['R', 'R'], P: ['P', 'P'] }),
  'silkie-black': preset('실키 (블랙)', { E: ['E', 'E'], H: ['h', 'h'], Fm: ['Fm', 'Fm'], Pti: ['Pti', 'Pti'], Cr: ['Cr', 'Cr'], R: ['R', 'R'], P: ['P', 'P'] }),
  'silkie-blue': preset('실키 (블루)', { E: ['E', 'E'], Bl: ['Bl', 'bl'], H: ['h', 'h'], Fm: ['Fm', 'Fm'], Pti: ['Pti', 'Pti'], Cr: ['Cr', 'Cr'], R: ['R', 'R'], P: ['P', 'P'] }),
  'cheonggye': preset('청계 (푸른 알)', { O: ['O', 'O'], P: ['P', 'P'] }),
  'barred-rock': preset('플리머스 록 (횡반)', { E: ['E', 'E'], B: ['B', 'B'] }),
  'leghorn-white': preset('레그혼 (화이트)', { E: ['E', 'E'], I: ['I', 'I'] }),
  'australorp': preset('오스트랄로프 (블랙)', { E: ['E', 'E'] }),
  'blue-orpington': preset('오핑턴 (블루)', { E: ['E', 'E'], Bl: ['Bl', 'bl'] }),
  'lavender-orpington': preset('오핑턴 (라벤더)', { E: ['E', 'E'], Lav: ['lav', 'lav'] }),
  'polish': preset('폴리쉬 (관모)', { E: ['E', 'E'], Cr: ['Cr', 'Cr'] }),
  'brahma-black': preset('브라마 (블랙 계열)', { E: ['E', 'E'], P: ['P', 'P'], Pti: ['Pti', 'Pti'] }),
  'ogol': preset('오골계 (블랙)', { E: ['E', 'E'], Fm: ['Fm', 'Fm'] }),
  'frizzle': preset('프리즐 (블랙)', { E: ['E', 'E'], F: ['F', 'f'] }),
  'wild': preset('야생형 (적갈)', {}),
};

// 성별에 맞게 B 자리를 정리한 유전형 사본
export function normalize(g, sex) {
  const out = {};
  for (const k of ORDER) {
    const [a, b] = g[k] || DEFAULT[k];
    if (LOCI[k].sexLinked) out[k] = sex === 'F' ? [a === 'W' ? b : a, 'W'] : [a === 'W' ? 'b' : a, b === 'W' ? 'b' : b];
    else out[k] = [a, b];
  }
  return out;
}

const has = (pair, allele) => pair.includes(allele);
const count = (pair, allele) => pair.filter((x) => x === allele).length;

// ---- 표현형 (겉모습) 판정. 형질 묶음별로 나눠서 계산한다.
const GROUPS = {
  color: ['E', 'I', 'C', 'Bl', 'Lav', 'B'],
  comb: ['R', 'P'], feather: ['H'], crest: ['Cr'], frizzle: ['F'], legs: ['Pti'], skin: ['Fm'], egg: ['O'],
};
export const TRAIT_NAMES = { color: '깃털 색', comb: '볏', feather: '깃털 종류', crest: '관모', frizzle: '곱슬', legs: '다리', skin: '피부', egg: '알 색' };

export const SWATCH = { 흰색: '#f4f4f4', 블랙: '#1f1f24', 블루: '#6b7f99', 스플래시: '#c9d3dc', 라벤더: '#b7a9c9', 파트리지: '#8a4b2a' };

const PHENO = {
  color(g, sex) {
    if (count(g.C, 'c') === 2) return '흰색 (열성 백색)';
    if (has(g.I, 'I')) return '흰색 (우성 백색)';
    const dil = count(g.Lav, 'lav') === 2 ? '라벤더' : ['블랙', '블루', '스플래시'][count(g.Bl, 'Bl')];
    let base = has(g.E, 'E') ? dil : dil === '블랙' ? '파트리지' : `${dil} 파트리지`;
    const nB = count(g.B, 'B');
    if (nB) base = `${sex === 'M' && nB === 2 ? '밝은 ' : ''}횡반 ${base}`;
    return base;
  },
  comb(g) { const r = has(g.R, 'R'), p = has(g.P, 'P'); return r && p ? '호두볏' : r ? '장미볏' : p ? '완두볏' : '홑볏'; },
  feather(g) { return count(g.H, 'h') === 2 ? '실키 깃털' : '보통 깃털'; },
  crest(g) { return ['관모 없음', '작은 관모', '큰 관모'][count(g.Cr, 'Cr')]; },
  frizzle(g) { return ['곱슬 아님', '곱슬 (프리즐)', '심한 곱슬 (깃털 약함)'][count(g.F, 'F')]; },
  legs(g) { return has(g.Pti, 'Pti') ? '발깃털' : '맨다리'; },
  skin(g) { return has(g.Fm, 'Fm') ? '검은 피부' : '보통 피부'; },
  egg(g, sex) { return sex === 'M' ? (has(g.O, 'O') ? '(수탉) 청란 유전자 보유' : '(수탉) 청란 유전자 없음') : has(g.O, 'O') ? '푸른 알' : '푸르지 않은 알'; },
};

export function phenotype(g, sex) {
  const n = normalize(g, sex);
  return Object.fromEntries(Object.keys(GROUPS).map((t) => [t, PHENO[t](n, sex)]));
}

export const describe = (p) => [p.color, p.feather !== '보통 깃털' ? p.feather : null, p.crest !== '관모 없음' ? p.crest : null,
  p.frizzle !== '곱슬 아님' ? p.frizzle : null, p.comb, p.legs === '발깃털' ? '발깃털' : null, p.skin === '검은 피부' ? '검은 피부' : null].filter(Boolean).join(' · ');

export const formatGenotype = (g, sex) => {
  const n = normalize(g, sex);
  return ORDER.map((k) => (LOCI[k].sexLinked && sex === 'F' ? `${n[k][0]}/W` : `${n[k][0]}/${n[k][1]}`)).join(' ');
};

// ---- 교배: 정확한 확률 계산 (몬테카를로 아님)
const sortPair = (k, a, b) => {
  const al = LOCI[k].alleles;
  return al.indexOf(a) <= al.indexOf(b) || b === 'W' ? [a, b] : [b, a];
};

function locusDist(k, father, mother, sex) {
  const m = new Map();
  const add = (pair, p) => { const key = pair.join('/'); m.set(key, { pair, p: (m.get(key)?.p || 0) + p }); };
  for (const a of father[k]) {
    if (LOCI[k].sexLinked) add(sex === 'M' ? sortPair(k, a, mother[k][0]) : [a, 'W'], 0.5);
    else for (const b of mother[k]) add(sortPair(k, a, b), 0.25);
  }
  return [...m.values()];
}

function groupDist(group, dists, sex) {
  let rows = [{ g: {}, p: 1 }];
  for (const k of GROUPS[group]) rows = rows.flatMap((r) => dists[k].map((d) => ({ g: { ...r.g, [k]: d.pair }, p: r.p * d.p })));
  const m = new Map();
  for (const r of rows) {
    const label = PHENO[group](r.g, sex);
    m.set(label, (m.get(label) || 0) + r.p);
  }
  return [...m].map(([label, p]) => ({ label, p })).sort((a, b) => b.p - a.p);
}

export function cross(fatherG, motherG, { top = 12 } = {}) {
  const father = normalize(fatherG, 'M'), mother = normalize(motherG, 'F');
  const bySex = {};
  for (const sex of ['M', 'F']) {
    const dists = Object.fromEntries(ORDER.map((k) => [k, locusDist(k, father, mother, sex)]));
    bySex[sex] = { dists, traits: Object.fromEntries(Object.keys(GROUPS).map((t) => [t, groupDist(t, dists, sex)])) };
  }
  // 형질별 확률: 수 · 암 각각, 그리고 전체(반반)
  const traits = {};
  for (const t of Object.keys(GROUPS)) {
    const m = new Map();
    for (const sex of ['M', 'F']) for (const { label, p } of bySex[sex].traits[t]) m.set(label, (m.get(label) || 0) + p / 2);
    traits[t] = { all: [...m].map(([label, p]) => ({ label, p })).sort((a, b) => b.p - a.p), M: bySex.M.traits[t], F: bySex.F.traits[t] };
  }
  // 겉모습 조합 상위 목록 (형질 묶음끼리는 독립)
  const combos = [];
  for (const sex of ['M', 'F']) {
    let rows = [{ p: 0.5, ph: {} }];
    for (const t of Object.keys(GROUPS)) rows = rows.flatMap((r) => bySex[sex].traits[t].map((d) => ({ p: r.p * d.p, ph: { ...r.ph, [t]: d.label } })))
      .sort((a, b) => b.p - a.p).slice(0, 200);
    combos.push(...rows.map((r) => ({ sex, p: r.p, phenotype: r.ph, text: describe(r.ph) })));
  }
  combos.sort((a, b) => b.p - a.p);

  const notes = [], noteCodes = []; // notes: 한국어 문장, noteCodes: 다국어 표시용 { code, ...값 }
  const colorM = traits.color.M.map((x) => x.label), colorF = traits.color.F.map((x) => x.label);
  if (colorM.length === 1 && colorF.length === 1 && colorM[0] !== colorF[0])
    noteCodes.push({ code: 'sexlink', M: colorM[0], F: colorF[0] }),
    notes.push(`성 감별 교배: 수평아리는 모두 '${colorM[0]}', 암평아리는 모두 '${colorF[0]}' — 부화 직후 깃털 색으로 암수를 구별할 수 있습니다.`);
  const ff = traits.frizzle.all.find((x) => x.label.startsWith('심한'));
  if (ff) noteCodes.push({ code: 'ff', p: ff.p });
  if (ff) notes.push(`⚠️ 새끼의 ${Math.round(ff.p * 100)}% 가 F/F (심한 곱슬)입니다. 깃털이 약해 체온 유지가 어려우므로, 곱슬끼리 교배하지 않는 것이 좋습니다 (복지).`);
  const big = traits.crest.all.find((x) => x.label === '큰 관모');
  if (big && big.p > 0) noteCodes.push({ code: 'bigcrest' });
  if (big && big.p > 0) notes.push('큰 관모 개체는 시야가 가려지고 머리뼈가 약할 수 있어 관리가 필요합니다.');
  return { traits, combos: combos.slice(0, top), notes, noteCodes, father, mother };
}

export { ORDER as LOCUS_ORDER, DEFAULT as DEFAULT_GENOTYPE };

/** 부모 어느 쪽도 겉으로 보이지 않는데 새끼에게 나올 수 있는 모습 (숨은 유전자) — 성별 표시인 알 색은 뺀다 */
export function surprises(fatherG, motherG, r = cross(fatherG, motherG)) {
  const pM = phenotype(fatherG, 'M'), pF = phenotype(motherG, 'F');
  return Object.keys(r.traits).filter((t) => t !== 'egg')
    .flatMap((t) => r.traits[t].all.filter((x) => x.p > 0 && x.label !== pM[t] && x.label !== pF[t]).map((x) => ({ trait: t, label: x.label, p: x.p })))
    .sort((a, b) => b.p - a.p);
}
