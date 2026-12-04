import { h, spr } from './common.js';
import { BREEDS, LOCI, LOCUS_ORDER, TRAIT_NAMES, SWATCH, cross, phenotype, describe, formatGenotype } from '/game/genetics.js';

const $ = (id) => document.getElementById(id);
const pctTxt = (p) => (p === 1 ? '100%' : p < 0.001 ? '<0.1%' : `${+(p * 100).toFixed(1)}%`);
const clone = (g) => JSON.parse(JSON.stringify(g));
const swatchOf = (color) => {
  const key = Object.keys(SWATCH).find((k) => color.includes(k)) || '파트리지';
  return h('i', { class: `sw${color.includes('횡반') ? ' barred' : ''}`, style: `background:${SWATCH[key]}` });
};

const state = { M: clone(BREEDS['silkie-blue'].g), F: clone(BREEDS['silkie-blue'].g), preset: { M: 'silkie-blue', F: 'silkie-blue' } };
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

function render() {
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
render();
