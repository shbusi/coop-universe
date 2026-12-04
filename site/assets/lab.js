import { h, spr } from './common.js';
import { BREEDS, LOCI, LOCUS_ORDER, TRAIT_NAMES, SWATCH, cross, phenotype, describe, formatGenotype } from '/game/genetics.js';
import { RELATIONS, relationF, consequences, BASE_HATCH } from '/game/pedigree.js';
import { SEEDS, ETYMOLOGY, BRANCHES, seedFor } from '/game/karma-seeds.js';

const $ = (id) => document.getElementById(id);
const pctTxt = (p) => (p === 1 ? '100%' : p < 0.001 ? '<0.1%' : `${+(p * 100).toFixed(1)}%`);
const clone = (g) => JSON.parse(JSON.stringify(g));
const swatchOf = (color) => {
  const key = Object.keys(SWATCH).find((k) => color.includes(k)) || '파트리지';
  return h('i', { class: `sw${color.includes('횡반') ? ' barred' : ''}`, style: `background:${SWATCH[key]}` });
};

const state = { M: clone(BREEDS['silkie-blue'].g), F: clone(BREEDS['silkie-blue'].g), preset: { M: 'silkie-blue', F: 'silkie-blue' }, relation: 'none' };
state.F.B = ['b', 'W'];

function parentCard(sex) {
  const el = $(sex === 'M' ? 'father' : 'mother');
  const g = state[sex];
  const ph = phenotype(g, sex);
  const alleleSelect = (k, i) => {
    const opts = LOCI[k].sexLinked && sex === 'F' && i === 1 ? ['W'] : LOCI[k].alleles;
    return h('select', { 'aria-label': `${LOCI[k].name} ${i + 1}`, disabled: opts.length === 1,
      onchange: (e) => { g[k][i] = e.target.value; state.preset[sex] = ''; render(); } }, opts.map((a) => h('option', { value: a, selected: g[k][i] === a }, a)));
  };
  el.replaceChildren(...[
    h('h3', {}, spr('hen'), sex === 'M' ? '수탉 (아빠)' : '암탉 (엄마)'),
    h('select', { class: 'preset', 'aria-label': '품종 프리셋', onchange: (e) => {
      if (!e.target.value) return;
      state[sex] = clone(BREEDS[e.target.value].g);
      state.preset[sex] = e.target.value;
      if (sex === 'F') state.F.B = [state.F.B[0], 'W'];
      renderSeeds();
render();
    } }, h('option', { value: '' }, state.preset[sex] ? '품종 프리셋 고르기…' : '직접 조합 (프리셋 아님)'),
      Object.entries(BREEDS).map(([k, b]) => h('option', { value: k, selected: state.preset[sex] === k }, b.name))),
    h('p', { class: 'look' }, swatchOf(ph.color), describe(ph)),
    sex === 'F' ? h('p', { class: 'muted' }, `알: ${ph.egg}`) : null,
    h('code', { class: 'geno' }, formatGenotype(g, sex)),
    h('details', {}, h('summary', {}, '유전자 직접 고르기'),
      h('ul', { class: 'items loci' }, LOCUS_ORDER.map((k) => h('li', {},
        h('span', { class: 'grow' }, LOCI[k].name, h('div', { class: 'muted' }, LOCI[k].note)),
        alleleSelect(k, 0), alleleSelect(k, 1)))))].filter(Boolean));
}

const KARMA_TEXT = {
  none: '혈연이 없어 숨은 결함이 겹칠 일이 거의 없습니다.',
  light: '조금 가까운 사이입니다. 한 번은 괜찮지만 반복되면 쌓입니다.',
  warn: '숨어 있던 열성 결함이 드러나기 시작합니다. 원하는 형질을 고정하는 대가입니다.',
  heavy: '근교약세: 부화율과 활력이 눈에 띄게 떨어집니다. 이 선택은 다음 세대까지 따라갑니다.',
};
const LEVEL_BRANCH = { none: 'share', light: 'care', warn: 'show', heavy: 'lineage' };
const LANG = { pli: 'pi', sa: 'sa', lzh: 'lzh' };
const seedQuote = (s, full) => h('blockquote', { class: 'seed' },
  h('p', {}, s.ko),
  h('p', { class: 'orig', lang: LANG[s.lang] }, s.original),
  full && s.en ? h('p', { class: 'muted', lang: 'en' }, `“${s.en.text}” — ${s.en.by}`) : null,
  h('cite', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.ref)),
  full ? h('p', { class: 'muted small' }, `${BRANCHES[s.branch]} · ${s.moment}`, h('br'), `${s.license.name}${s.license.commercial ? '' : ' — 상용화 전 재확인'}`) : null);
function renderSeeds() {
  $('seeds').replaceChildren(...SEEDS.map((s) => h('div', { class: 'card' }, h('div', { class: 'muted' }, s.tradition), seedQuote(s, true))));
  $('etym').replaceChildren(...ETYMOLOGY.map((e) => h('li', {}, h('b', { style: 'min-width:150px' }, e.term), h('span', { class: 'grow' }, e.text, ' ', h('a', { href: e.ref, target: '_blank', rel: 'noopener', class: 'muted' }, '출처')))));
}

function renderKarma() {
  const F = relationF(state.relation);
  const c = consequences(F);
  const pct = (x) => `${+(x * 100).toFixed(1)}%`;
  const meter = (label, v, base) => h('li', {}, h('span', { class: 'grow' }, label),
    h('span', { class: 'pbar' }, h('i', { style: `width:${Math.round(v / base * 100)}%` })), h('b', {}, pct(v)));
  $('karma').className = `card karma k-${c.level}`;
  $('karma').replaceChildren(
    h('div', { class: 'karma-head' },
      h('h3', {}, '이 교배의 업보'),
      h('label', {}, '두 부모의 관계 ',
        h('select', { onchange: (e) => { state.relation = e.target.value; renderKarma(); } },
          Object.entries(RELATIONS).map(([k, r]) => h('option', { value: k, selected: state.relation === k }, r.name))))),
    h('p', {}, h('b', {}, `근교계수 ${pct(F)}`), ' · ', KARMA_TEXT[c.level]),
    h('ul', { class: 'bars' }, meter('예상 부화율', c.hatch, BASE_HATCH), meter('활력', c.vigor, 1), meter('숨은 결함 드러날 확률', c.hidden, 0.4)),
    seedQuote(seedFor(LEVEL_BRANCH[c.level])),
    h('p', { class: 'muted' }, '근교계수는 실제 혈통에서 계산한 값(Wright)이고, 부화율·활력·결함 수치는 방향만 실제와 같은 게임 가정값입니다. 게임에서는 부화일·품평회에서 이 대가가 원인과 함께 되돌아옵니다.'));
}

function render() {
  renderKarma();
  if (state.F.B[1] !== 'W') state.F.B = [state.F.B[0], 'W'];
  parentCard('M'); parentCard('F');
  const r = cross(state.M, state.F, { top: 12 });
  $('notes').replaceChildren(...r.notes.map((n) => h('p', { class: 'card lab-note' }, n)));
  $('combos').replaceChildren(...r.combos.map((c) => h('div', { class: 'card combo' },
    h('div', { class: 'combo-head' }, swatchOf(c.phenotype.color), h('b', {}, pctTxt(c.p)), h('span', { class: 'muted' }, c.sex === 'M' ? '수평아리' : '암평아리')),
    h('p', {}, c.text),
    c.sex === 'F' ? h('p', { class: 'muted' }, c.phenotype.egg) : null)));
  $('traits').replaceChildren(...Object.entries(r.traits).map(([t, d]) => {
    const split = JSON.stringify(d.M.map((x) => x.label).sort()) !== JSON.stringify(d.F.map((x) => x.label).sort()) || t === 'egg';
    const bars = (list) => h('ul', { class: 'bars' }, list.map((x) => h('li', {},
      h('span', { class: 'grow' }, t === 'color' ? swatchOf(x.label) : null, x.label),
      h('span', { class: 'pbar' }, h('i', { style: `width:${Math.round(x.p * 100)}%` })), h('b', {}, pctTxt(x.p)))));
    return h('div', { class: 'card' }, h('h3', {}, TRAIT_NAMES[t]),
      split ? [h('div', { class: 'muted' }, '수평아리'), bars(d.M), h('div', { class: 'muted' }, '암평아리'), bars(d.F)] : bars(d.all));
  }));
}

$('loci').replaceChildren(...LOCUS_ORDER.map((k) => h('li', {}, h('b', { style: 'min-width:96px' }, LOCI[k].name),
  h('code', {}, LOCI[k].alleles.join(' / ')), h('span', { class: 'grow muted' }, LOCI[k].note))));
renderSeeds();
render();
