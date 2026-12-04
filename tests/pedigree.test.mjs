import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inbreeding, offspringF, relationF, consequences, RELATIONS } from '../site/game/pedigree.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);

test('교과서 값: 남남 0, 육촌 1/64, 사촌 1/16, 배다른 남매 1/8, 친남매 1/4, 부녀 1/4', () => {
  near(relationF('none'), 0);
  near(relationF('cousin2'), 1 / 64);
  near(relationF('cousin'), 1 / 16);
  near(relationF('half'), 1 / 8);
  near(relationF('full'), 1 / 4);
  near(relationF('parent'), 1 / 4);
});

test('친남매 교배를 반복하면 업보가 쌓인다: 0.25 → 0.375 → 0.5', () => {
  const ped = { p: {}, m: {} };
  let [a, b] = ['p', 'm'];
  const Fs = [];
  for (let i = 1; i <= 4; i++) {
    ped[`s${i}`] = { sire: a, dam: b }; ped[`d${i}`] = { sire: a, dam: b };
    Fs.push(inbreeding(ped, `s${i}`));
    [a, b] = [`s${i}`, `d${i}`];
  }
  [0, 0.25, 0.375, 0.5].forEach((v, i) => near(Fs[i], v));
  near(relationF('full3'), 0.5);
});

test('근친 개체끼리의 자식 교배: 부모 F가 공선조 계수에 반영', () => {
  // 친남매 자식 x(F=.25)를 할아버지 p와 교배: f(p,x) = ½(f(p,s)+f(p,d)), f(p,s) = ½(f(p,p)+f(p,m)) = ½·½ = ¼ → ¼
  // x 자신의 근친: f(x,x) = ½(1+F_x) = 0.625
  const ped = { p: {}, m: {}, s: { sire: 'p', dam: 'm' }, d: { sire: 'p', dam: 'm' }, x: { sire: 's', dam: 'd' } };
  near(offspringF(ped, 'p', 'x'), 0.25);
  near(offspringF(ped, 'x', 'x'), 0.625);
});

test('혈통 순환은 오류', () => {
  assert.throws(() => inbreeding({ a: { sire: 'b' }, b: { sire: 'a' }, c: { sire: 'a', dam: 'b' } }, 'c'), /순환/);
});

test('인과: F가 오르면 부화율·활력이 떨어진다', () => {
  const a = consequences(0), b = consequences(0.25), c = consequences(0.5);
  assert.ok(a.hatch > b.hatch && b.hatch > c.hatch);
  assert.ok(a.vigor > b.vigor && b.vigor > c.vigor);
  assert.equal(a.level, 'none'); assert.equal(b.level, 'heavy');
  assert.ok(Object.keys(RELATIONS).length >= 6);
});
