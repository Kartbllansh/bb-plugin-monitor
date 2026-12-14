;(function (root) {
  'use strict';

  const MAX_ITEMS=3000;
  const sources = { ved: 'Ведомости', rbc: 'РБК', kom: 'Коммерсантъ' };
  const coverage = {
    full: 'текст', lead: 'анонс', title: 'заголовок',
    partial: 'фрагмент', paywall: 'ограниченный доступ'
  };
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const fail = message => { throw new Error(message); };
  const clean = s => typeof s === 'string'
    ? s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
      .replace(/[\ud800-\udfff]/gu, '\ufffd').replace(/\s+/gu, ' ').trim()
    : '';

  // Only these fields belong to the snapshot. Display order, scores and UI state do not.
  function snapshot(items) {
    if (!Array.isArray(items)) fail('Откройте подборку новостей.');
    const seen = new Set(), rows = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') fail('Не удалось прочитать публикацию. Обновите подборку.');
      const { id, source, time, status } = item;
      if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) {
        fail('Номера публикаций должны быть уникальными положительными числами. Обновите подборку.');
      }
      seen.add(id);
      const title = clean(item.title), url = clean(item.url);
      if (!title || !url || typeof source !== 'string' || !own(sources, source) ||
          typeof status !== 'string' || !own(coverage, status) ||
          !Number.isSafeInteger(time) || !Number.isFinite(new Date(time + 10800000).getTime())) {
        fail('Проверьте данные публикации №' + id + ' или исключите её из подборки.');
      }
      rows.push({ id, source, time, status, title, url, lead: clean(item.lead), text: clean(item.text) });
    }
    return rows.sort((a, b) => a.id - b.id);
  }

  // Synchronous mix for accidental snapshot mismatches, not an authentication token.
  function fingerprint(rows,goal) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (const row of rows) {
      const s = JSON.stringify(row);
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        a = Math.imul(a ^ c, 2654435761);
        b = Math.imul(b ^ c, 1597334677);
      }
    }
    for(const c of clean(goal)){a=Math.imul(a^c.codePointAt(0),2654435761);b=Math.imul(b^a,1597334677)}
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return ((b & 255) * 4294967296 + (a >>> 0)).toString(16).padStart(10, '0').toUpperCase();
  }

  function code(items,goal) { return fingerprint(snapshot(items),goal); }

  function checked(mode, items) {
    if (mode !== 'rank' && mode !== 'brief') fail('Выберите приоритеты или сводку.');
    if (!Array.isArray(items) || !items.length) fail('Сначала найдите новости.');
    if (items.length > MAX_ITEMS) fail('Оставьте до 100 публикаций. Сократите период или уточните фильтры.');
    return snapshot(items);
  }

  function readAnswer(str) {
    if (typeof str !== 'string' || !str.trim()) fail('Вставьте ответ из чата.');
    if (str.length > 2000000) fail('Ответ слишком длинный. Вставьте только полученный JSON.');
    let body = str.trim();
    if (body.startsWith('```') && body.endsWith('```')) {
      body = body.slice(3, -3).trim().replace(/^json\s*/i, '').trim();
    }
    if (!body.endsWith('}')) fail('Похоже, ответ обрезан. Скопируйте JSON целиком до последней закрывающей скобки.');
    try { return JSON.parse(body); }
    catch { fail('Не удалось прочитать JSON. Скопируйте ответ целиком, без пояснений.'); }
  }

  function plain(s, label, limit) {
    const value = clean(s);
    if (!value || value.length > limit || /<\/?[a-z!][^>]*>|https?:\/\//i.test(value)) {
      fail(label + ' должно содержать обычный текст без ссылок, до ' + limit + ' знаков.');
    }
    return value;
  }

  function parse(mode, items, str, goal) {
    const rows = checked(mode, items), answer = readAnswer(str);
    if (!answer || !own(answer, 'mode') || !own(answer, 'code') || !own(answer, 'items')) {
      fail('В ответе нужны поля mode, code и items. Скопируйте задание заново.');
    }
    if (answer.mode !== mode) fail(mode === 'rank' ? 'Нужен ответ для расстановки приоритетов.' : 'Нужен ответ для утренней сводки.');
    if (clean(answer.code).toUpperCase() !== fingerprint(rows,goal)) {
      fail('Код подборки или цель не совпадает. Верните прежние условия или скопируйте новое задание.');
    }
    const entries = answer.items, ids = new Set(rows.map(r => r.id));
    if (!Array.isArray(entries)) fail('Поле items должно содержать список результатов.');
    if (mode === 'rank') {
      const result = {};
      if (entries.length !== rows.length) fail('Число оценок не совпадает с числом новостей. Нужна одна оценка для каждой публикации.');
      for (const item of entries) {
        if (!item || !own(item, 'id') || !ids.has(item.id)) fail('В рейтинге встретился неизвестный номер публикации.');
        if (own(result, item.id)) fail('Публикация №' + item.id + ' оценена дважды. Запросите исправленный рейтинг.');
        if (!own(item, 'score') || !Number.isFinite(item.score) || item.score < 0 || item.score > 100) {
          fail('Оценка публикации №' + item.id + ' должна быть числом от 0 до 100.');
        }
        result[item.id] = { score: item.score, reason: plain(own(item, 'reason') && item.reason, 'Обоснование оценки №' + item.id, 2000) };
      }
      return result;
    }
    if (entries.length < 1 || entries.length > 7) fail('В сводке должно быть от 1 до 7 тезисов.');
    return entries.map((item, index) => {
      if (!item || !own(item, 'ids') || !Array.isArray(item.ids) || !item.ids.length ||
          item.ids.some(id => !ids.has(id)) || new Set(item.ids).size !== item.ids.length) {
        fail('Проверьте источники тезиса №' + (index + 1) + '. Нужны номера публикаций из этой подборки без повторов.');
      }
      return { text: plain(own(item, 'text') && item.text, 'Поле text в тезисе №' + (index + 1), 600), ids: item.ids.slice() };
    });
  }

  root.Brain = Object.freeze({ parse, code });
})(globalThis);
