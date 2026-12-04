// 다국어: 미국에서 많이 쓰는 언어 우선. 기본 영어.
// 사용: data-i18n="key" (textContent), data-i18n-attr="attr:key;attr2:key2". 번역에는 HTML을 넣지 않는다.
export const LANGS = { en: 'English', es: 'Español', zh: '简体中文', tl: 'Tagalog', vi: 'Tiếng Việt', ko: '한국어' };
const HTML_LANG = { en: 'en', es: 'es', zh: 'zh-Hans', tl: 'tl', vi: 'vi', ko: 'ko' };
const ALIAS = { fil: 'tl', 'zh-cn': 'zh', 'zh-sg': 'zh', 'zh-hans': 'zh' };

export function detectLang(search = location.search, stored = safeGet(), navs = navigator.languages || [navigator.language]) {
  const q = new URLSearchParams(search).get('lang');
  for (const cand of [q, stored, ...navs]) {
    if (!cand) continue;
    const c = cand.toLowerCase();
    if (LANGS[c]) return c;
    if (ALIAS[c]) return ALIAS[c];
    const base = c.split('-')[0];
    if (base === 'zh' && /tw|hk|hant/.test(c)) continue; // 번체는 아직 없음 → 다음 후보
    if (LANGS[base]) return base;
    if (ALIAS[base]) return ALIAS[base];
  }
  return 'en';
}
function safeGet() { try { return localStorage.getItem('lang'); } catch { return null; } }

let lang = 'en', dict = {}, fallback = {};
export const currentLang = () => lang;

const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
/** 가공하지 않은 값 (배열 · 객체) */
export const raw = (key) => get(dict, key) ?? get(fallback, key);

export function t(key, params = {}) {
  let v = get(dict, key);
  if (v == null) v = get(fallback, key);
  if (v == null) return key;
  if (typeof v === 'function') return v(params);
  return String(v).replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m));
}

export function apply(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  });
}

export function mountSwitcher() {
  document.querySelectorAll('[data-lang-switch]').forEach((host) => {
    const sel = document.createElement('select');
    sel.className = 'lang-switch';
    sel.setAttribute('aria-label', t('nav.language'));
    for (const [code, name] of Object.entries(LANGS)) {
      const o = document.createElement('option');
      o.value = code; o.textContent = name; o.selected = code === lang;
      sel.append(o);
    }
    sel.addEventListener('change', () => {
      try { localStorage.setItem('lang', sel.value); } catch {}
      const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.href;
    });
    host.replaceChildren(sel);
  });
}

export async function initI18n() {
  lang = detectLang();
  fallback = (await import('/i18n/en.js')).default;
  dict = lang === 'en' ? fallback : (await import(`/i18n/${lang}.js`)).default;
  document.documentElement.lang = HTML_LANG[lang];
  apply();
  return lang;
}

// ── 유전 엔진 라벨 번역 (엔진은 한국어 라벨을 키로 쓴다) ──
const DIL = ['블랙', '블루', '스플래시', '라벤더'];
export function parseColor(ko) {
  if (ko.startsWith('흰색')) return { white: ko.includes('열성') ? 'rec' : 'dom' };
  const w = ko.split(' ');
  return { light: w.includes('밝은'), barred: w.includes('횡반'), partridge: w.includes('파트리지'), dil: w.find((x) => DIL.includes(x)) || null };
}
export function pheno(trait, label) {
  if (lang === 'ko') return label;
  if (trait === 'color') { const f = get(dict, 'color') || get(fallback, 'color'); return f(parseColor(label)); }
  return t(`ph.${label}`);
}
const PLAIN = { feather: '보통 깃털', crest: '관모 없음', frizzle: '곱슬 아님' };
export function describeT(p) {
  return [pheno('color', p.color), ...['feather', 'crest', 'frizzle'].map((k) => (p[k] !== PLAIN[k] ? pheno(k, p[k]) : null)),
    pheno('comb', p.comb), p.legs === '발깃털' ? pheno('legs', p.legs) : null, p.skin === '검은 피부' ? pheno('skin', p.skin) : null]
    .filter(Boolean).join(' · ');
}
