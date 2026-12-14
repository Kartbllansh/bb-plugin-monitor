import { DOMParser, parseHTML } from 'linkedom';
export const RBC = (() => {
  'use strict';

  // These are public feeds and the latest cards on the published category pages.
  const editions = {
    rbcnews: 'Главные новости', autonews: 'Autonews', realty: 'Недвижимость',
    business: 'Бизнес', economics: 'Экономика', finances: 'Финансы',
    technology_and_media: 'Технологии и медиа', quote: 'Инвестиции', society: 'Общество',
    politics: 'Политика'
  };
  const sections = {
    auto: ['autonews', 'business', 'economics'],
    realty: ['realty', 'economics', 'business', 'finances'],
    metals: ['business', 'economics', 'quote'],
    finance: ['finances', 'quote', 'economics', 'business'],
    it: ['technology_and_media', 'business', 'society'],
    ai: ['technology_and_media', 'business', 'society'],
    custom: ['business', 'economics', 'finances', 'technology_and_media', 'society', 'politics', 'autonews', 'realty']
  };
  const clean = s => String(s || '').replace(/[\u200b\u00ad]/g, '').replace(/\s+/gu, ' ').trim();

  // Inert template fragments never enter the page or request embedded resources.
  function fragment(html) {
    return parseHTML(/<html[\s>]/i.test(html) ? html : '<html><body>'+html+'</body></html>').document.documentElement;
  }
  function plain(s) {
    if (!s || typeof s !== 'string') return '';
    if (!/[<&]/.test(s)) return clean(s);
    const f = fragment(s);
    f.querySelectorAll('script,style,noscript,svg').forEach(el => el.remove());
    return clean(f.textContent);
  }
  function pageData(f) {
    const json = f.querySelector('script#__NEXT_DATA__')?.textContent;
    if (!json) return {};
    try { return JSON.parse(json)?.props?.pageProps || {}; }
    catch { return {}; }
  }
  function item(source, link, date, name, summary) {
    let u;
    try { u = new URL(link); } catch { return null; }
    if (u.username || u.password || u.port || !/^https?:$/.test(u.protocol)) return null;
    if (!['www.rbc.ru', 'www.autonews.ru', 'realty.rbc.ru'].includes(u.hostname)) return null;
    if (!/\/[a-f0-9]{24}\/?$/i.test(u.pathname)) return null;
    const time = Date.parse(date);
    const title = plain(name);
    if (!Number.isFinite(time) || !title) return null;
    return {source, time, title, url: 'https://' + u.hostname + u.pathname, lead: plain(summary)};
  }
  function rss(source, xml) {
    if (/<!DOCTYPE/i.test(xml)) return [];
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) return [];
    return Array.from(doc.querySelectorAll('rss > channel > item'), node => {
      const field = key => node.querySelector(key)?.textContent;
      return item(source, field('link'), field('pubDate'), field('title'), field('description'));
    }).filter(Boolean);
  }
  function cards(source, html) {
    const rows = pageData(fragment(html)).materials?.items;
    if (!Array.isArray(rows)) return [];
    return rows.filter(r => r && !r.partner).map(r =>
      item(source, r.url, r.publishDate, r.header || r.title, r.anons || r.anonsText || r.subtitle)
    ).filter(Boolean);
  }
  async function discover(source, topic, since, until, get) {
    const keys = ['rbcnews', ...(sections[topic] || sections.custom)];
    const items = [], warnings = [], failed = [], limited = [], reasons = new Set();
    // Two concurrent requests at most. Keep feed order stable even if a request is slow.
    for (let k = 0; k < keys.length; k += 2) {
      const batch = await Promise.all(keys.slice(k, k + 2).map(async key => {
        const feed = ['rbcnews', 'autonews', 'realty'].includes(key);
        const url = feed ? 'https://rssexport.rbc.ru/' + key + '/news/30/full.rss'
          : 'https://www.rbc.ru/' + (key === 'quote' ? 'quote' : 'rubric/' + key);
        try {
          const raw = await get(url);
          const rows= feed ? rss(source, raw) : cards(source, raw);
          return {key, rows, reason: rows.length ? '' : feed && /<html[\s>]/i.test(raw) ? 'Вместо RSS получена страница HTML.' : 'В ответе не удалось распознать записи.'};
        } catch (e) { return {key, rows: [], reason: e?.code && typeof e.code==='string' ? e.message : 'Не удалось прочитать данные.'}; }
      }));
      for (const {key, rows, reason} of batch) {
        if (reason) reasons.add(reason);
        if (!rows.length) { failed.push(editions[key]); continue; }
        if (rows.every(x => x.time > since)) limited.push(editions[key]);
        items.push(...rows);
      }
    }
    const summary = [...reasons].slice(0,3).join(' ');
    if (!items.length) throw Object.assign(Error(summary || 'Не удалось получить ленты и рубрики РБК.'),{code:'discovery'});
    if (failed.length) warnings.push('РБК. Не удалось прочитать «' + failed.join('», «') + '». ' + summary);
    if (limited.length) warnings.push('РБК. В начале периода возможны пропуски в ' +
      (limited.length === 1 ? 'ленте' : 'лентах') + ' «' + limited.join('», «') + '».');
    return {items, warnings};
  }

  function article(source, html, url) {
    const doc = fragment(html);
    const meta = pageData(doc).material || {};
    const legacy = doc.querySelector('.js-article-body, .article__text');
    const body = legacy || doc.querySelector('article.article-feature-item, main article');
    const lead = clean(doc.querySelector('.article__header__anons, .article__text__overview, [class*="styles_lead__"] p')?.textContent)
      || clean(doc.querySelector('meta[name="description"],meta[property="og:description"]')?.getAttribute('content'));
    // Only the public lead is used for subscriber material. Never read a hidden body.
    if (meta.isPaywall || doc.querySelector('.article__paywall, .js-article-paywall, [itemprop="isAccessibleForFree"][content="false"]') ||
        body?.querySelector('a[href*="/story/pro?from=included_"]')) {
      return {text: '', lead, status: 'paywall'};
    }
    const parts = [];
    if (body) {
      body.querySelectorAll('script, style, noscript, iframe, svg, aside, figure, [hidden], [aria-hidden="true"],' +
        '.article__main-image, .article__picture, .article__text__overview, .article__inline-item, .cta-socials-block, .fox-tail'
      ).forEach(node => node.remove());
      const selector = legacy ? 'p, h2, h3, li' : 'p.paragraph, h2, h3, ul li, ol li';
      for (const n of body.querySelectorAll(selector)) {
        if (n.closest('nav, footer, header, .tabs-content') || n.parentElement?.closest('li')) continue;
        const line = clean(n.textContent);
        if (!line || line === lead) continue;
        if (/^(?:читайте также|читайте по теме)\s*[:.]?$/iu.test(line)) break;
        if (/^(?:Содержание$|Еще больше интересного об автопроме|Оставайтесь на связи с РБК|Читайте «РБК|Подписывайтесь на |Подпишитесь на |Следите за новостями РБК)/iu.test(line)) continue;
        parts.push(line);
      }
    }
    const text = parts.join('\n\n');
    if (!text) return {text, lead, status: lead ? 'lead' : 'title'};
    return {text, lead, status: meta.isContentTruncated || parts.length < 2 || text.length < 180 ? 'partial' : 'full'};
  }

  return {discover, article};
})();
