/* 雲端：Google 登入、名單、資料表和檔案。下面的網址和金鑰本來就是公開的，資料由資料庫的權限保護。 */
(function (root) {
  'use strict';
  if (root.claude || root.__nocloud) return;                     // 測試環境有自己的模擬
  const URL_ = 'https://avxvecsvjzuiicupxrgm.supabase.co', KEY = 'sb_publishable_p51-1Cy1zkPaFDQJBNBwIg_1IGPjUmV';
  const sb = (root.__sb || root.supabase).createClient(URL_, KEY, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const $ = q => document.querySelector(q), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const must = r => { if (r.error) throw r.error; return r.data; };
  const mem = { get: () => { try { return JSON.parse(localStorage.getItem('qa.me')); } catch (e) { return null; } }, set: v => { try { v ? localStorage.setItem('qa.me', JSON.stringify(v)) : localStorage.removeItem('qa.me'); } catch (e) { /* 存不了就每次重查 */ } } };
  let me = null, open = () => {};
  const ready = new Promise(r => { open = r; });

  function gate(html) { const g = $('#gate'); g.hidden = !html; document.body.classList.toggle('locked', !!html); if (html) g.innerHTML = `<div class="gbox"><h1>加速器 QA</h1>${html}</div>`; }
  const login = t => { gate(`${t ? `<p class="warn">${esc(t)}</p>` : '<p>請用你的 Google 帳號登入。</p>'}<button class="btn main big" id="glogin" type="button">用 Google 登入</button>`);
    $('#glogin').onclick = async e => { e.target.disabled = true; const r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }); if (r.error) login('Google 登入還沒設定好，或網路有問題。'); }; };

  async function check() {
    const q = new URLSearchParams(location.search), bad = q.get('error_description') || new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (bad) { history.replaceState(null, '', location.pathname); return login('登入沒有成功：' + bad); }
    gate('<p>連線中…</p>');
    const s = (await sb.auth.getSession()).data.session; if (!s) return login();
    const email = String(s.user.email || '').toLowerCase(), old = mem.get();
    try {
      let m = must(await sb.from('members').select('*').eq('email', email))[0];
      if (!m) { must(await sb.from('members').insert({ email, name: (s.user.user_metadata || {}).full_name || '' })); m = { email, ok: false }; }
      if (!m.ok) { mem.set(null); gate(`<p>已經用 <b>${esc(email)}</b> 登入，等管理的人同意後就能使用。</p><button class="btn main big" id="gre" type="button">再檢查一次</button><button class="btn big" id="gout" type="button">換帳號</button>`); $('#gre').onclick = check; $('#gout').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); login(); }; return; }
      me = m; mem.set(m);
    } catch (e) {
      if (old && old.ok && old.email === email) me = old;          // 沒網路，但這台登入過：先用這台存的資料
      else { gate('<p class="warn">連不上雲端，請確認網路。</p><button class="btn main big" id="gre" type="button">再試一次</button>'); $('#gre').onclick = check; return; }
    }
    gate(''); open(me);
  }

  /* 資料表：做成跟原本一樣的用法 */
  const db = {
    doc(key) { const [t, id] = key.split('/'); return { set: async v => { must(await sb.from(t).upsert({ id, data: v })); }, delete: async () => { must(await sb.from(t).delete().eq('id', id)); } }; },
    collection(t) {
      return { onSnapshot(cb, err) {
        let timer = 0, turn = 0;
        const load = async () => {
          const n = ++turn;
          try { const rows = []; for (let i = 0; ; i += 1000) { const d = must(await sb.from(t).select('id,data').order('id').range(i, i + 999)); rows.push(...d); if (d.length < 1000) break; }
            if (n === turn) cb({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } }); } catch (e) { if (n === turn) err(e); }
        };
        const soon = () => { clearTimeout(timer); timer = setTimeout(load, 250); };
        load(); sb.channel('t-' + t).on('postgres_changes', { event: '*', schema: 'public', table: t }, soon).subscribe();
        document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); }); root.addEventListener('online', soon);
      } };
    }
  };
  root.claude = { use: async n => (n === 'db' ? (await ready, db) : null) };

  /* 檔案：每份報告一個資料夾，meta.json 記檔名和讀到的數字 */
  const box = () => sb.storage.from('files'), sent = new Set();
  const down = async p => new Uint8Array(await must(await box().download(p, { cacheNonce: String(Date.now()) })).arrayBuffer());
  const up = async (p, b, type) => must(await box().upload(p, new Blob([b], { type }), { upsert: true, contentType: type, cacheControl: '0' }));
  const hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  const files = {
    async put(id, v) {
      const m = { at: v.at, pick: v.pick, files: [] };
      for (const f of v.files) { let key = null; if (f.bytes) { key = `${await hash(f.bytes)}.${f.ext || 'pdf'}`; const p = `${id}/${key}`; if (!sent.has(p)) { await up(p, f.bytes, f.ext === 'jpg' ? 'image/jpeg' : f.ext === 'mcc' ? 'application/octet-stream' : 'application/pdf'); sent.add(p); } } m.files.push({ name: f.name, pages: f.pages, key, ext: f.ext }); }
      await up(`${id}/meta.json`, JSON.stringify(m), 'application/json');
      const keep = new Set(m.files.map(f => f.key)), all = must(await box().list(id)); const rm = all.map(x => x.name).filter(n => /^[0-9a-f]{24}\.(pdf|jpg|mcc)$/.test(n) && !keep.has(n)).map(n => `${id}/${n}`);
      if (rm.length) { must(await box().remove(rm)); rm.forEach(p => sent.delete(p)); }
    },
    async get(id, local) {
      const all = must(await box().list(id)); if (!all.some(x => x.name === 'meta.json')) return local;
      const m = JSON.parse(new TextDecoder().decode(await down(`${id}/meta.json`))); if (local && (local.at || 0) >= m.at) return local;
      const v = { at: m.at, pick: m.pick || {}, files: [] };
      for (const f of m.files) { if (f.key) sent.add(`${id}/${f.key}`); v.files.push({ name: f.name, pages: f.pages, ext: f.ext, bytes: f.key ? await down(`${id}/${f.key}`) : null }); }
      return v;
    },
    async del(id) { const all = must(await box().list(id)); if (all.length) must(await box().remove(all.map(x => `${id}/${x.name}`))); },
    savePdf: (id, b) => up(`${id}/report.pdf`, b, 'application/pdf'), getPdf: id => down(`${id}/report.pdf`)
  };

  root.Cloud = {
    ready, files, get me() { return me; },
    members: async () => must(await sb.from('members').select('*').order('asked_at')),
    allow: async email => must(await sb.from('members').update({ ok: true }).eq('email', email)),
    remove: async email => must(await sb.from('members').delete().eq('email', email)),
    async signOut() {
      try { Object.keys(localStorage).filter(k => k.startsWith('qa.')).forEach(k => localStorage.removeItem(k)); indexedDB.deleteDatabase('qa-files'); } catch (e) { /* 清不掉不影響登出 */ }
      await sb.auth.signOut({ scope: 'local' }); location.href = location.pathname;
    }
  };
  document.addEventListener('DOMContentLoaded', check);
})(window);
