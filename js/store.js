/* 存檔：有雲端就存雲端，兩台筆電看到同一份；連不上就先存在這台電腦，連上後自動補傳。
   Point dose 存在 pdose，只有病歷號，沒有姓名。附件先存這台電腦，再傳到雲端。 */
(function (root) {
  'use strict';
  const COL = ['reports', 'cal', 'base', 'conf', 'pdose'];
  const d = { reports: {}, cal: {}, base: {}, conf: {}, pdose: {} };
  const dirty = new Set(), busy = {}, seen = {};
  let db = null, mode = 'wait', onData = () => {}, onStatus = () => {};
  const copy = x => JSON.parse(JSON.stringify(x));

  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem('qa.' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('qa.' + k, JSON.stringify(v)); } catch (e) { /* 這台不能存就算了，雲端還有 */ } }
  };
  const mark = () => ls.set('dirty', [...dirty]);
  function status(m) { mode = m; onStatus(m); }

  async function push(key) {
    if (!db || busy[key]) return;
    busy[key] = true;
    try {
      while (dirty.has(key)) {
        dirty.delete(key); mark(); onStatus('saving');
        const [c, id] = key.split('/'), v = d[c][id];
        if (v === undefined) await db.doc(key).delete(); else await db.doc(key).set(copy(v));
      }
      status('cloud');
    } catch (e) {
      dirty.add(key); mark(); status('error'); again();
    }
    busy[key] = false;
  }

  let wait = 0;
  const again = () => { clearTimeout(wait); wait = setTimeout(() => { [...dirty].forEach(push); pushFiles(); }, 15000); };   // 沒傳成功，15 秒後再試
  root.addEventListener('online', () => { [...dirty].forEach(push); pushFiles(); });

  function put(c, id, v) { d[c][id] = copy(v); ls.set(c, d[c]); dirty.add(c + '/' + id); mark(); if (db) push(c + '/' + id); }
  function del(c, id) { delete d[c][id]; ls.set(c, d[c]); dirty.add(c + '/' + id); mark(); if (db) push(c + '/' + id); }

  async function start(data, stat) {
    onData = data; onStatus = stat;
    COL.forEach(c => { d[c] = ls.get(c) || {}; });
    (ls.get('dirty') || []).forEach(k => dirty.add(k));
    COL.forEach(c => onData(c));
    const use = root.claude && root.claude.use;
    const late = setTimeout(() => { if (mode === 'wait') onStatus('slow'); }, 10000);
    let got = null;
    try { got = use ? await root.claude.use('db') : null; } catch (e) { got = null; }
    clearTimeout(late);
    if (!got) { status('local'); return; }
    db = got;
    COL.forEach(c => db.collection(c).onSnapshot(s => {
      const n = {};
      s.docs.forEach(x => { n[x.id] = copy(x.data()); });
      // 還沒傳上去的修改以這台為準
      dirty.forEach(k => { const [cc, id] = k.split('/'); if (cc === c) { if (d[c][id] === undefined) delete n[id]; else n[id] = d[c][id]; } });
      Object.keys(busy).forEach(k => { const [cc, id] = k.split('/'); if (busy[k] && cc === c && d[c][id] !== undefined) n[id] = d[c][id]; });
      d[c] = n; ls.set(c, n);
      if (!s.metadata || !s.metadata.fromCache) seen[c] = true;
      if (COL.every(x => seen[x]) && mode !== 'error') status('cloud');
      onData(c);
    }, () => status('error')));
    [...dirty].forEach(push); pushFiles();
  }

  /* 附件存在瀏覽器的 IndexedDB，重新整理也不用再拖一次 */
  function idb(mode2, fn) {
    return new Promise(res => {
      let r; try { r = indexedDB.open('qa-files', 1); } catch (e) { return res(null); }
      r.onupgradeneeded = () => r.result.createObjectStore('f');
      r.onerror = () => res(null);
      r.onsuccess = () => {
        try { const q = fn(r.result.transaction('f', mode2).objectStore('f')); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); } catch (e) { res(null); }
      };
    });
  }
  const disk = { get: id => idb('readonly', s => s.get(id)), set: (id, v) => idb('readwrite', s => s.put(v, id)), del: id => idb('readwrite', s => s.delete(id)) };
  const C = () => root.Cloud && root.Cloud.files, todo = () => ls.get('fdirty') || {}, note = (id, w) => { const t = todo(); if (w) t[id] = w; else delete t[id]; ls.set('fdirty', t); };
  let sending = false, more = false;
  async function pushFiles() {                  // 附件排隊上傳；失敗的留著下次再傳
    if (!C() || !db) return; if (sending) { more = true; return; } sending = true;
    do { more = false;
      for (const [id, w] of Object.entries(todo())) {
        try { onStatus('saving'); const v = w === 'del' ? null : await disk.get(id); if (w === 'del') await C().del(id); else if (v) await C().put(id, v); if (todo()[id] === w) note(id); else more = true; if (!dirty.size) status('cloud'); }
        catch (e) { status('error'); again(); more = false; break; }
      }
    } while (more);
    sending = false;
  }
  const files = {
    async get(id) { const l = await disk.get(id); if (!C() || !db || todo()[id]) return l; try { const v = await C().get(id, l); if (v && v !== l) await disk.set(id, v); return v; } catch (e) { return l; } },
    async set(id, v) { v.at = Date.now(); await disk.set(id, v); if (C()) { note(id, v.at); pushFiles(); } },
    async del(id) { await disk.del(id); if (C()) { note(id, 'del'); pushFiles(); } }
  };

  root.Store = { get d() { return d; }, get cloud() { return !!db; }, get unsent() { return dirty.size + Object.keys(todo()).length; }, put, del, start, files, ls, retry: () => [...dirty].forEach(push) };
})(window);
