import { h, spr } from './common.js';
import { boot } from './header.js';
import { t, raw, pheno, describeT, currentLang } from './i18n.js';
import { BREEDS, LOCI, LOCUS_ORDER, SWATCH, cross, phenotype, formatGenotype, surprises } from '/game/genetics.js';
import { RELATIONS, relationF, consequences, BASE_HATCH } from '/game/pedigree.js';

await boot('lab');
const ko = currentLang() === 'ko';
const $ = (id) => document.getElementById(id);
const pctTxt = (p) => (p === 1 ? '100%' : p < 0.001 ? '<0.1%' : `${+(p * 100).toFixed(1)}%`);
const clone = (g) => JSON.parse(JSON.stringify(g));
const breedName = (k) => (ko ? BREEDS[k].name : t(`breeds.${k}`));
const locus = (k) => (ko ? [LOCI[k].name, LOCI[k].note] : raw(`loci.${k}`));
// 색 견본은 엔진의 한국어 라벨로 판정
const swatchOf = (color) => {
  const key = Object.keys(SWATCH).find((k) => color.includes(k)) || '파트리지';
  return h('i', { class: `sw${color.includes('횡반') ? ' barred' : ''}`, style: `background:${SWATCH[key]}` });
};

const state = { M: clone(BREEDS['silkie-blue'].g), F: clone(BREEDS['silkie-blue'].g), preset: { M: 'silkie-blue', F: 'silkie-blue' }, relation: 'none' };
state.F.B = ['b', 'W'];
// 투표 카드에서 넘어온 짝: /lab?sire=<품종>&dam=<품종>&rel=<관계>
{
  const q = new URLSearchParams(location.search);
  for (const [sex, k] of [['M', q.get('sire')], ['F', q.get('dam')]]) if (k && BREEDS[k]) { state[sex] = clone(BREEDS[k].g); state.preset[sex] = k; }
  if (RELATIONS[q.get('rel')]) state.relation = q.get('rel');
  state.F.B = [state.F.B[0], 'W'];
}

function parentCard(sex) {
  const el = $(sex === 'M' ? 'father' : 'mother');
  const g = state[sex];
  const ph = phenotype(g, sex);
  const alleleSelect = (k, i) => {
    const opts = LOCI[k].sexLinked && sex === 'F' && i === 1 ? ['W'] : LOCI[k].alleles;
    return h('select', { 'aria-label': `${locus(k)[0]} ${i + 1}`, disabled: opts.length === 1,
      onchange: (e) => { g[k][i] = e.target.value; state.preset[sex] = ''; render(); } }, opts.map((a) => h('option', { value: a, selected: g[k][i] === a }, a)));
  };
  el.replaceChildren(...[
    h('h3', {}, spr('hen'), t(sex === 'M' ? 'lab.father' : 'lab.mother')),
    h('select', { class: 'preset', 'aria-label': t('lab.presetAria'), onchange: (e) => {
      if (!e.target.value) return;
      state[sex] = clone(BREEDS[e.target.value].g);
      state.preset[sex] = e.target.value;
      if (sex === 'F') state.F.B = [state.F.B[0], 'W'];
      render();
    } }, h('option', { value: '' }, t(state.preset[sex] ? 'lab.preset' : 'lab.custom')),
      Object.keys(BREEDS).map((k) => h('option', { value: k, selected: state.preset[sex] === k }, breedName(k)))),
    h('p', { class: 'look' }, swatchOf(ph.color), describeT(ph)),
    sex === 'F' ? h('p', { class: 'muted' }, t('lab.egg', { egg: pheno('egg', ph.egg) })) : null,
    h('code', { class: 'geno' }, formatGenotype(g, sex)),
    h('details', {}, h('summary', {}, t('lab.pickGenes')),
      h('ul', { class: 'items loci' }, LOCUS_ORDER.map((k) => h('li', {},
        h('span', { class: 'grow' }, locus(k)[0], h('div', { class: 'muted' }, locus(k)[1])),
        alleleSelect(k, 0), alleleSelect(k, 1)))))].filter(Boolean));
}

function renderKarma() {
  const F = relationF(state.relation);
  const c = consequences(F);
  const pct = (x) => `${+(x * 100).toFixed(1)}%`;
  const meter = (key, v, base) => h('li', {}, h('span', { class: 'grow' }, t(key)),
    h('span', { class: 'pbar' }, h('i', { style: `width:${Math.round(v / base * 100)}%` })), h('b', {}, pct(v)));
  $('karma').className = `card karma k-${c.level}`;
  $('karma').replaceChildren(
    h('div', { class: 'karma-head' },
      h('h3', {}, t('karma.title')),
      h('label', {}, `${t('karma.relation')} `,
        h('select', { onchange: (e) => { state.relation = e.target.value; renderKarma(); } },
          Object.keys(RELATIONS).map((k) => h('option', { value: k, selected: state.relation === k }, t(`rel.${k}`)))))),
    h('p', {}, h('b', {}, t('karma.coef', { F: pct(F) })), ' · ', t(`karma.${c.level}`)),
    h('ul', { class: 'bars' }, meter('karma.hatch', c.hatch, BASE_HATCH), meter('karma.vigor', c.vigor, 1), meter('karma.hidden', c.hidden, 0.4)),
    h('p', { class: 'echo' }, t(`karma.echo.${c.level}`)),
    h('p', { class: 'muted' }, t('karma.foot')));
}

function render() {
  renderKarma();
  if (state.F.B[1] !== 'W') state.F.B = [state.F.B[0], 'W'];
  parentCard('M'); parentCard('F');
  const r = cross(state.M, state.F, { top: 12 });
  const sp = surprises(state.M, state.F, r);
  $('surprise').replaceChildren(h('h3', {}, spr('lock'), t('hook.surpriseTitle')),
    ...(sp.length ? [h('p', { class: 'muted' }, t('hook.surpriseLead')), h('ul', { class: 'items' }, sp.map((x) => h('li', {},
      x.trait === 'color' ? swatchOf(x.label) : null, h('span', { class: 'grow' }, `${t(`traits.${x.trait}`)}: ${pheno(x.trait, x.label)}`), h('b', {}, pctTxt(x.p)))))]
      : [h('p', { class: 'muted' }, t('hook.surpriseNone'))]));
  $('notes').replaceChildren(...r.noteCodes.map((n) => h('p', { class: 'card lab-note' },
    t(`notes.${n.code}`, { M: n.M && pheno('color', n.M), F: n.F && pheno('color', n.F), p: n.p != null ? `${Math.round(n.p * 100)}%` : '' }))));
  $('combos').replaceChildren(...r.combos.map((c) => h('div', { class: 'card combo' },
    h('div', { class: 'combo-head' }, swatchOf(c.phenotype.color), h('b', {}, pctTxt(c.p)), h('span', { class: 'muted' }, t(c.sex === 'M' ? 'lab.male' : 'lab.female'))),
    h('p', {}, describeT(c.phenotype)),
    c.sex === 'F' ? h('p', { class: 'muted' }, pheno('egg', c.phenotype.egg)) : null)));
  $('traits').replaceChildren(...Object.entries(r.traits).map(([tr, d]) => {
    const split = JSON.stringify(d.M.map((x) => x.label).sort()) !== JSON.stringify(d.F.map((x) => x.label).sort()) || tr === 'egg';
    const bars = (list) => h('ul', { class: 'bars' }, list.map((x) => h('li', {},
      h('span', { class: 'grow' }, tr === 'color' ? swatchOf(x.label) : null, pheno(tr, x.label)),
      h('span', { class: 'pbar' }, h('i', { style: `width:${Math.round(x.p * 100)}%` })), h('b', {}, pctTxt(x.p)))));
    return h('div', { class: 'card' }, h('h3', {}, t(`traits.${tr}`)),
      split ? [h('div', { class: 'muted' }, t('lab.male')), bars(d.M), h('div', { class: 'muted' }, t('lab.female')), bars(d.F)] : bars(d.all));
  }));
}

$('loci').replaceChildren(...LOCUS_ORDER.map((k) => h('li', {}, h('b', { style: 'min-width:120px' }, locus(k)[0]),
  h('code', {}, LOCI[k].alleles.join(' / ')), h('span', { class: 'grow muted' }, locus(k)[1]))));
render();
