import { DOMParser, parseHTML } from 'linkedom';
/* Vedomosti and Kommersant: public feeds and visible article blocks only. */
export const VK = (() => {
  'use strict';
  const V = 'https://www.vedomosti.ru';
  const K = 'https://www.kommersant.ru';
  const bases = {ved: V, kom: K};
  const byTopic = {
    auto:   ['auto',       '/rubric/4',   4],
    metals: ['business',   '/rubric/4',   4],
    realty: ['realty',     '/realty',     4],
    finance:['finance',    '/finance',   40],
    it:     ['technology', '/rubric/138',138],
    ai:     ['technology', '/rubric/138',138],
    custom: ['business',   '/lenta',      4]
  };
  const MSK = 3 * 3600000;
  const day = time => new Date(time + MSK).toISOString().slice(0, 10);
  const mskStamp = t => new Date(t).toLocaleString('ru-RU', {
    timeZone:'Europe/Moscow', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
  }).replace(',', '');
  const norm = s => (s || '').replace(/[\u00ad\u200b\ufeff]/g, '').replace(/\s+/gu, ' ').trim();

  // Template contents are inert. Never adopt any of these nodes into a live DOM.
  function fragment(raw) {
    const root = parseHTML(/<html[\s>]/i.test(raw) ? raw : '<html><body>'+raw+'</body></html>').document.documentElement;
    for (const n of root.querySelectorAll('script,style,noscript,template,svg,iframe,object,embed,[hidden],[aria-hidden="true"]')) n.remove();
    for (const n of root.querySelectorAll('[style]')) {
      if (/\b(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(n.getAttribute('style'))) n.remove();
    }
    for (const br of root.querySelectorAll('br')) br.replaceWith(' ');
    return root;
  }
  const text = (node, query) => norm(node.querySelector(query)?.textContent);
  const plain = s => norm(/<[a-z!/][^>]*>|&(?:#\d+|[a-z]+);/i.test(s) ? fragment(s).textContent : s);

  // Limit outgoing article requests to publisher pages, never to RSS enclosures.
  function articleURL(source, link) {
    try {
      const u = new URL(link, bases[source]);
      const host = new URL(bases[source]).hostname;
      if (u.hostname !== host && u.hostname !== host.slice(4)) return '';
      if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return '';
      const path = u.pathname.replace(/\/$/, '');
      const ok = source === 'kom' ? /^\/doc\/\d+$/.test(path) :
        /^\/[\w-]+(?:\/[\w-]+)+$/.test(path) && /\/(?:\d{4}\/\d{2}\/\d{2}\/|spravka\/)/.test(path);
      return ok ? bases[source] + path : '';
    } catch { return ''; }
  }

  // Only short, known reasons go into the interface. An exception may contain a
  // URL, the response from a gateway or internal browser details.
  const causes = new Map(Object.entries({
    timeout:'истекло время ожидания', dns:'не найден адрес сайта',
    tls:'ошибка защищённого соединения', connection:'сбой соединения',
    empty:'пустой ответ', size:'слишком большой ответ', redirect:'неожиданное перенаправление',
    session:'запустите монитор заново', browser:'браузер не получил данные',
    local:'нет связи с локальной программой', http:'ошибка HTTP',
    stopped:'сбор остановлен', budget:'истекло время сбора',
    html:'сайт вернул HTML вместо RSS', format:'неизвестный формат ответа',
    xml:'повреждённая RSS-лента', emptyRSS:'в RSS нет записей',
    badItems:'не распознаны заголовки, даты или ссылки', cards:'на странице не найдены публикации',
    recovered:'часть повреждённой ленты восстановлена', unknown:'не удалось прочитать данные'
  }));
  function cause(error) {
    if (error?.code === 'http' && /^[1-5]\d\d$/.test(String(error.status))) {
      const http = {401:'сайт запросил вход',403:'сайт отказал в доступе',404:'страница не найдена',
        408:'истекло время ожидания',429:'сайт ограничил число запросов',451:'доступ ограничен',
        500:'внутренняя ошибка сайта',502:'сайт временно недоступен',503:'сервис временно недоступен',504:'сайт не ответил вовремя'};
      return (http[error.status]||'не удалось загрузить данные')+' (HTTP '+Number(error.status)+')';
    }
    return causes.get(error?.code) || causes.get('unknown');
  }
  function fail(code) { throw Object.assign(Error(causes.get(code)), {code}); }
  function rss(source, raw) {
    const start = raw.replace(/^(?:(?:<\?xml\b[^>]*\?>|<!--[\s\S]*?-->)\s*)+/i,'');
    if (/^<(?:!doctype\s+html\b|html\b|head\b|body\b|title\b|meta\b|script\b|div\b|p\b)/i.test(start)) fail('html');
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(raw) || !/^<rss\b/.test(start)) fail('format');
    const parser = new DOMParser();
    const parse = xml => parser.parseFromString(xml,'application/xml');
    const doc = parse(raw);
    const recovered = !!doc.querySelector('parsererror');
    let rows;
    if (!recovered) {
      if (doc.documentElement.localName !== 'rss' || !doc.querySelector('channel')) fail('format');
      rows = doc.querySelectorAll('channel > item');
      if (!rows.length) fail('emptyRSS');
    } else {
      // One malformed item or a truncated tail should not lose all complete
      // entries. Keep only independently valid items within a recognized feed.
      if (!/<channel\b/.test(start)) fail('xml');
      rows = [];
      const clean = start.replace(/<!--[\s\S]*?-->/g, '').replace(/&nbsp;/g, '&#160;');
      for (const chunk of clean.split(/<item(?:\s[^<>]*)?>/).slice(1,1001)) {
        const stop = chunk.indexOf('</item>');
        if (stop < 0) continue;
        const part = parse('<item>' + chunk.slice(0,stop) + '</item>');
        if (!part.querySelector('parsererror')) rows.push(part.documentElement);
      }
      if (!rows.length) fail('xml');
    }
    const items = [];
    for (const it of rows) {
      const title = plain(text(it, 'title'));
      const time = Date.parse(text(it, 'pubDate') || text(it,'published'));
      const url = articleURL(source, text(it, 'link')) || articleURL(source, text(it, 'guid'));
      if (!title || !url || !Number.isFinite(time)) continue;
      const lead = plain(text(it, 'description'));
      items.push({source, time, url, title, lead: lead === title ? '' : lead});
    }
    if (!items.length) fail('badItems');
    return {items, reason:recovered ? causes.get('recovered') : ''};
  }

  function komCards(raw) {
    const root = fragment(raw), items = [];
    // Current public sections and the older calendar template use different markup.
    const rows = root.querySelectorAll('a.docs__item[href],.news-card,.rubric_lenta__item_text,.uho__text');
    if (!rows.length) fail(/<(?:html|body|div|main|article|head|p|a|title)\b/i.test(raw) ? 'cards' : 'format');
    for (const row of rows) {
      const date = text(row, '.news-card__date,.rubric_lenta__item_tag,.uho__tag,time');
      const match = /^(\d\d)\.(\d\d)\.(\d{4}),?\s+(\d\d):(\d\d)(?::(\d\d))?$/.exec(date);
      let time;
      if (match) {
        const [,d,m,y,h,min,sec='00'] = match;
        time = Date.parse(y + '-' + m + '-' + d + 'T' + h + ':' + min + ':' + sec + '+03:00');
      } else {
        const iso = row.querySelector('time[datetime]')?.getAttribute('datetime') || '';
        if (!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(iso)) continue;
        time = Date.parse(/[Zz]$|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + '+03:00');
      }
      const a = row.matches('a') ? row : row.querySelector('.rubric_lenta__item_name a[href],.uho__name a[href],.news-card__title a[href],a[href^="/doc/"]');
      const url = articleURL('kom', a?.getAttribute('href'));
      const title = text(row, '.news-card__title,.rubric_lenta__item_name,.uho__name');
      const lead = text(row, '.news-card__desc,.rubric_lenta__item_subtitle,.uho__subtitle');
      if (url && title && Number.isFinite(time)) items.push({source:'kom', time, url, title, lead});
    }
    if (!items.length) fail('badItems');
    return {items, reason:''};
  }

  function lists(source, topic) {
    const [ved, kom] = byTopic[topic] || byTopic.custom;
    if (source === 'ved') {
      return ['/rss/news', '/rss/articles', '/rss/rubric/' + ved].map(p => V + p);
    }
    const section = topic === 'finance' ? 'finance' : 'business';
    return ['/rss/news.xml', '/rss/daily.xml', '/rss/section-' + section + '.xml', kom].map(p => K + p);
  }
  const allowedLists = Array.from(new Set([
    ...Object.keys(byTopic).flatMap(t => [...lists('ved',t), ...lists('kom',t)]),
    K + '/theme/88'
  ]));
  const isList = u => allowedLists.includes(u) || /^https:\/\/www\.kommersant\.ru\/archive\/rubric\/(?:4|40|138)\/day\/\d{4}-\d{2}-\d{2}$/.test(u);

  const failed = message => Object.assign(Error(message), {code:'discovery'});
  const oldest = items => items.reduce((t,x) => Math.min(t,x.time),Infinity);
  // Keep the explanation short even when seven requests return the same error.
  function diagnostics(groups) {
    const messages = new Map();
    for (const {reason,label} of groups) {
      if (!reason) continue;
      if (!messages.has(reason)) messages.set(reason,[]);
      messages.get(reason).push(label);
    }
    return [...messages].map(([reason, labels]) => {
      const what = labels.length === groups.length ? 'Все ленты' : labels.join(', ');
      return what + ' — ' + reason + '.';
    });
  }
  async function discover(source, topic, since, until, get) {
    if (source !== 'kom' && source !== 'ved') throw failed('Неизвестное издание.');
    if (!Object.prototype.hasOwnProperty.call(byTopic,topic)) topic = 'custom';
    const urls = lists(source,topic);
    const names = source === 'ved' ? ['Новости','Статьи','Рубрика'] :
      ['Новости','Газета',topic === 'finance' ? 'Финансы' : 'Бизнес', topic === 'custom' ? 'Лента сайта' : 'Рубрика'];
    const load = async (url,label) => {
      try {
        const content = await get(url);
        if (content == null || content === '') fail('empty');
        if (typeof content !== 'string') fail('format');
        const raw = content.trim();
        if (!raw) fail('empty');
        return {label,...(url.includes('/rss/') ? rss(source, raw) : komCards(raw))};
      } catch (error) {
        return {label, items:[], reason:cause(error)};
      }
    };
    const primary = urls.map((url,i) => load(url,names[i]));
    const reserve = new Map();
    const supplement = (url,label) => {
      if (!urls.includes(url) && !reserve.has(url)) reserve.set(url,load(url,label));
    };
    // Start fallback as soon as the relevant request settles, without waiting
    // for the slowest unrelated section or a global collection deadline.
    const checkNews = primary[0].then(({items}) => {
      const start = oldest(items);
      const gap = !items.length || start > since + 3600000;
      if (source === 'kom') {
        if (!items.length) supplement(K + '/lenta','Резервная лента');
        if (topic === 'auto' && gap) supplement(K + '/theme/88','Авторынок');
        if (gap && Number.isFinite(since) && topic !== 'custom' &&
            day(since) < day(Number.isFinite(start) ? start : until)) {
          supplement(K + '/archive/rubric/' + byTopic[topic][2] + '/day/' + day(since),'Архив');
        }
      } else if (gap) {
        supplement(V + '/rss/rubric/business','Бизнес');
      }
    });
    const checkTopic = source === 'kom' && topic === 'auto' && primary[3].then(({items}) => {
      if (!items.length) supplement(K + '/theme/88','Авторынок');
    });
    await Promise.all([checkNews,checkTopic]);
    const groups = await Promise.all([...primary, ...reserve.values()]);
    const seen = new Map();
    for (const {items} of groups) {
      for (const item of items) {
        const previous = seen.get(item.url);
        if (!previous) seen.set(item.url,item);
        else if (!previous.lead && item.lead) previous.lead = item.lead;
      }
    }
    const warnings = diagnostics(groups);
    if (!seen.size) throw failed(warnings.join(' ') || 'Ленты не содержат доступных публикаций.');
    const start = oldest(groups[0].items);
    if (Number.isFinite(start) && start > since + 3600000) {
      warnings.push('Общая лента начинается ' + mskStamp(start) + ' МСК. Ранее охват неполный');
    }
    return {items:[...seen.values()],warnings};
  }

  function article(source, html, url) {
    if (url && !articleURL(source,url)) return {text:'',lead:'',status:'title'};
    const root = fragment(html);
    const ved = source === 'ved';
    const head = root.querySelector('meta[name="description"]') || root.querySelector('meta[property="og:description"]');
    let lead = norm(head?.getAttribute('content'));
    if (/^(подробнее на сайте|подробности читайте на|читайте на сайте|последние новости)/i.test(lead)) lead = '';
    const article = root.querySelector(ved ? '.article__body,.article__boxes' : '.doc-body,.article_text_wrapper') || root.querySelector('[itemprop="articleBody"]');
    const scope = article || root;
    const gate = root.querySelector('.box-paywall,.doc-paywall,.paywall,[class*="paywall__"],[data-paywall="true"]');
    const restricted = /вы видите \d+\s*% этого материала|подпишитесь, чтобы дочитать|продолжение (?:статьи )?доступно (?:только )?по подписке|полный текст доступен (?:только )?подписчикам/i;
    const paywall = !!gate || restricted.test(norm(scope.textContent));
    const blocks = ved ? '.box-paragraph__text,.box-heading__text,.box-list__item' :
      '.doc-text-block__paragraph,.doc-text-block__title,.highlighted-text-block__text,.info-block__content,.doc__text > p';
    let nodes = scope.querySelectorAll(blocks);
    const recognized = nodes.length > 0;
    if (!recognized && article) nodes = article.querySelectorAll('p');
    const paragraphs = [], seen = new Set();
    for (const node of nodes) {
      if (gate && (gate.contains(node) || gate.compareDocumentPosition(node) & 4)) break;
      if (node.closest('aside,nav,footer,.related-block,.box-inset-link,.subscription-email,.doc-authors-block')) continue;
      const p = node.matches('.info-block__content') ?
        norm([...node.querySelectorAll('.info-block__text')].map(e => e.textContent).join(' ')) : norm(node.textContent);
      if (restricted.test(p)) break;
      if (!p || seen.has(p)) continue;
      paragraphs.push(p);
      seen.add(p);
    }
    if (!lead && paragraphs.length) lead = paragraphs[0];
    const body = paragraphs.join('\n\n');
    const complete = recognized && !!article && paragraphs.length >= 2 && !/(?:…|\.\.\.)$/.test(body);
    const status = paywall ? 'paywall' : complete ? 'full' : body ? 'partial' : lead ? 'lead' : 'title';
    return {text:body,lead,status};
  }
  return Object.freeze({discover, article, allowedLists, isList});
})();
