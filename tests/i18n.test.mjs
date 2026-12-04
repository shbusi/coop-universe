import { test } from 'node:test';
import assert from 'node:assert/strict';

const LANGS = ['en', 'es', 'zh', 'tl', 'vi', 'ko'];
const dicts = Object.fromEntries(await Promise.all(LANGS.map(async (l) => [l, (await import(`../site/i18n/${l}.js`)).default])));
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);

// 한국어는 유전 라벨 · 프리셋 · 유전자 설명을 엔진 원문으로 쓰므로 제외
const KO_SKIP = /^(color|ph\.|loci\.|breeds\.)/;

test('모든 언어가 영어와 같은 키를 가진다', () => {
  const ref = keys(dicts.en);
  for (const l of LANGS.filter((x) => x !== 'en')) {
    const missing = ref.filter((k) => get(dicts[l], k) == null && !(l === 'ko' && KO_SKIP.test(k)));
    assert.deepEqual(missing, [], `${l} 누락`);
  }
});

test('자리표시자 {x} 가 언어마다 같다', () => {
  for (const k of keys(dicts.en)) {
    const v = get(dicts.en, k);
    if (typeof v !== 'string') continue;
    const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    for (const l of LANGS) { const w = get(dicts[l], k); if (typeof w === 'string') assert.equal(ph(w), ph(v), `${l}:${k}`); }
  }
});

test('화면 문구에 종교 용어가 없다 (카르마는 공기처럼)', () => {
  const banned = /karma|karmic|업보|카르마|sutta|scripture|buddh|불교|경전|因果报应|业报|nghiệp|kármico/i;
  for (const l of LANGS) for (const k of keys(dicts[l])) { const v = get(dicts[l], k); if (typeof v === 'string') assert.ok(!banned.test(v), `${l}:${k}`); }
});

test('색 이름 조합', () => {
  assert.equal(dicts.en.color({ light: true, barred: true, dil: '블루', partridge: true }), 'Light barred blue partridge');
  assert.equal(dicts.zh.color({ dil: '블루', partridge: true }), '蓝鹧鸪色');
  assert.equal(dicts.es.color({ white: 'rec' }), 'Blanco (recesivo)');
});
