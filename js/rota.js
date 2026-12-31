/* 輪值：誰這個月做什麼。資料在 conf，名字只在雲端，程式裡沒有。
   rota-2027      { y, m: [12 個月的 { L1, L2, B }], yr: { L1Y, L2Y, CB }, ok, pd }   B 是近接、CT、備份；ok 是看過確定了；pd 是紙本已經勾到幾月
   rsw-2027-03-L1 { n, w }   換班：n 是換成誰，w 是跟哪一格對調。原本的順序不動，所以之後的輪值不會跟著亂
   rbk-2027-03    { at }     那個月的備份做好了
   rch-…          { o, n, f, at }   換人：從 f 那個月起，o 的位子都由 n 接。rota- 裡的名字當作「位子」不去改，顯示時才換成接手的人，三個人的順序和隔年就不會亂 */
(function (root) {
  'use strict';
  const ROLE = ['L2', 'B', 'L1'], T = { L1: 'L1', L2: 'L2', B: '近接、CT、備份' }, YT = { L2Y: 'L2', CB: '近接和 CT Sim', L1Y: 'L1' };
  const moN = s => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; }, add = (s, n) => { const t = moN(s) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
  const short = n => (/^[\u3400-\u9fff]{3}$/.test(n || '') ? n.slice(1) : n || '');      // 三個字的名字只寫後兩個字
  const back = ym => add(ym, -18);                                    // 1 月備份前年 7 月，往下接
  const cell = k => { const [ym, role] = k.split('.'); return { ym, role, id: `rsw-${ym}-${role}`, t: `${+ym.slice(5)} 月 ${T[role]}` }; };

  // 隔年：每月照順序往下接；年校整理也往下輪一位
  function next(p, y) {
    const col = r => p.m.map(x => x[r]), n = new Set(col('L2')).size || 1, ext = r => { const a = col(r); for (let i = 12; i < 24; i++) a.push(a[i - n]); return a.slice(12); };
    const l2 = col('L2'), after = who => { const i = l2.indexOf(who); return i < 0 ? who : l2[i + 1] || l2[i + 1 - n]; }, a = Object.fromEntries(ROLE.map(r => [r, ext(r)]));
    return { id: 'rota-' + y, y, m: p.m.map((_, i) => Object.fromEntries(ROLE.map(r => [r, a[r][i]]))), yr: Object.fromEntries(Object.entries(p.yr || {}).map(([k, v]) => [k, after(v)])), auto: 1 };
  }
  const year = (conf, y, n = 3) => { const s = conf['rota-' + y], p = s || !n ? null : year(conf, y - 1, n - 1); return s || (p ? next(p, +y) : null); };   // 還沒排的年度，照去年往下算
  const changes = conf => Object.keys(conf).filter(k => k.startsWith('rch-')).map(k => conf[k]).sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.at - b.at));
  const now = (conf, n, ym, t = 0) => changes(conf).reduce((x, c) => (c.f <= ym && c.at > t && c.o === x ? c.n : x), n);      // 這個位子那個月是誰；t 之後才換的人才算
  const seats = (conf, ym) => { const b = year(conf, +ym.slice(0, 4)); return b ? [...new Set(ROLE.map(r => b.m[+ym.slice(5) - 1][r]))] : []; };
  const crew = (conf, ym) => [...new Set(seats(conf, ym).map(n => now(conf, n, ym)))];
  function at(conf, ym, role) {
    const b = year(conf, +ym.slice(0, 4)); if (!b) return null; const was = now(conf, b.m[+ym.slice(5) - 1][role], ym), s = conf[`rsw-${ym}-${role}`], n = s && now(conf, s.n, ym, s.at || 0);
    return s && n !== was ? { n, was, w: s.w || '' } : { n: was, was, w: '' };
  }
  // 要寫進資料庫的動作：[id, 內容]，內容是 null 就刪掉
  const put1 = (conf, k, n, w) => { const c = cell(k), a = at(conf, c.ym, c.role); return n === a.was ? [c.id, null] : [c.id, { id: c.id, n, ...(w ? { w } : {}), at: Date.now() }]; };
  function swap(conf, a, b) { const x = cell(a), y = cell(b), p = at(conf, x.ym, x.role), q = at(conf, y.ym, y.role); return [put1(conf, a, q.n, b), put1(conf, b, p.n, a)]; }
  function undo(conf, k) { const c = cell(k), a = at(conf, c.ym, c.role), l = [[c.id, null]]; if (a && a.w) { const o = cell(a.w), z = at(conf, o.ym, o.role); if (z && z.w === k) l.push([o.id, null]); } return l; }
  // 換人：會動到哪幾格（只數那一年剩下的月份，之後每年都照接）。done 是年校整理那項做完的月份，還沒做完就給 ''
  const yrYm = (y, done) => done || `${y}-12`;
  function impact(conf, o, f, done) {
    const y = +f.slice(0, 4), b = year(conf, y), m = []; for (let i = +f.slice(5); i <= 12; i++) ROLE.forEach(r => { const ym = `${y}-${String(i).padStart(2, '0')}`; if (at(conf, ym, r).n === o) m.push(ym + '.' + r); });
    return { m, yr: Object.keys(b.yr || {}).filter(k => yrYm(y, done(y, k)) >= f && now(conf, b.yr[k], yrYm(y, done(y, k))) === o) };
  }
  const change = (o, n, f) => { const t = Date.now(), id = 'rch-' + t.toString(36); return [id, { id, o, n, f, at: t }]; };
  // 取消換人：之後才按的換班裡如果寫了新的人，也改回原本的人
  function unchange(conf, id) {
    const c = conf[id], l = [[id, null]]; if (!c) return l;
    Object.keys(conf).filter(k => k.startsWith('rsw-')).forEach(k => { const s = conf[k], ym = k.slice(4, 11); if (s.n === c.n && s.at > c.at && ym >= c.f && !seats(conf, ym).includes(c.n)) l.push([k, { ...s, n: c.o }]); }); return l;
  }
  // 顯示的名字換回位子的名字，存年校整理用
  const seat = (conf, n, ym) => { const l = seats(conf, ym), s = l.find(x => now(conf, x, ym) === n); return s || n; };
  // 年校整理改人：那個人本來排在別項，兩項就對調
  function yrSet(b, k, n) { const yr = { ...b.yr }, o = Object.keys(yr).find(x => x !== k && yr[x] === n); if (o) yr[o] = yr[k]; yr[k] = n; return yr; }

  const api = { ROLE, T, YT, add, short, back, cell, next, year, changes, now, crew, at, put1, swap, undo, yrYm, impact, change, unchange, seat, yrSet };
  root.Rota = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
