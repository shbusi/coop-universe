// 공개 게임 페이지 공통: 다국어 초기화 + 위쪽 메뉴 + 바닥글
import { initI18n, t, mountSwitcher } from './i18n.js';

const el = (tag, attrs = {}, text) => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (text) e.textContent = text; return e; };

export async function boot(active) {
  const lang = await initI18n();
  const nav = document.querySelector('[data-nav]');
  if (nav) {
    const link = (href, key, cls) => {
      const a = el('a', { class: cls, href }, t(`nav.${key}`));
      if (active === key) a.setAttribute('aria-current', 'page');
      return a;
    };
    nav.replaceChildren(link('/world', 'world', 'btn outline sm hide-sm'), link('/lab', 'lab', 'btn outline sm hide-sm'), link('/twin', 'twin', 'btn outline sm hide-sm'), link('/events', 'events', 'btn outline sm hide-sm'),
      link('/support', 'support', 'btn sm'), el('span', { 'data-lang-switch': '' }));
  }
  const foot = document.querySelector('[data-foot]');
  if (foot) {
    const left = el('span');
    left.append('© coop-universe · ', el('a', { href: '/terms' }, t('footer.terms')), ' · ', el('a', { href: '/privacy' }, t('footer.privacy')),
      ' · ', el('a', { href: '/assets/fonts/Galmuri-LICENSE.txt' }, t('footer.font')));
    foot.replaceChildren(left, el('a', { href: '/blueprint', lang: 'ko' }, t('footer.blueprint')));
  }
  mountSwitcher();
  return lang;
}
