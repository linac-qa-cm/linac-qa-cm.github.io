/* 讀水箱（MEPHYSTO）的 .mcc：PDD 和 X、Y 剖面，算出年度表單要用的數字，並檢查容易漏掉的步驟。
   提醒分兩級：red 要處理完才能完成存檔；yel 看過、按確認就能繼續。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js');
  const { ok, fix, sgn } = C;
  const SHIFT = -1.2;                                   // 電子：PDI 先 shift −1.2 mm，再轉 PDD
  const MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
  const TYPE = { PDD: 'PDD', INPLANE_PROFILE: 'Y', CROSSPLANE_PROFILE: 'X' };

  function lerp(p, x) {
    if (x < p[0][0] || x > p[p.length - 1][0]) return NaN;
    for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const [a, u] = p[i - 1], [b, v] = p[i]; return u + (v - u) * (x - a) / (b - a); }
    return p[0][1];
  }
  // 最大劑量之後，第一次降到 v% 的深度
  function range(p, v) {
    let i = 0; p.forEach((q, k) => { if (q[1] > p[i][1]) i = k; });
    for (; i < p.length - 1; i++) if (p[i][1] >= v && p[i + 1][1] < v) return p[i][0] + (p[i][1] - v) / (p[i][1] - p[i + 1][1]) * (p[i + 1][0] - p[i][0]);
    return NaN;
  }
  // 剖面：中心歸一到 100，照野用 50% 寬度，平坦性、對稱性取中央 80%（對稱性用 Varian 的點對點差）
  function profile(raw) {
    const c = lerp(raw, 0), p = raw.map(([x, v]) => [x, v / c * 100]), on = p.map((q, i) => (q[1] >= 50 ? i : -1)).filter(i => i >= 0), l = on[0], r = on[on.length - 1];
    if (!ok(c) || !l || r >= p.length - 1) return { p };
    const cut = (a, b) => a[0] + (50 - a[1]) / (b[1] - a[1]) * (b[0] - a[0]), L = cut(p[l - 1], p[l]), R = cut(p[r], p[r + 1]), m = (L + R) / 2, w = .4 * (R - L);
    const g = [m - w, m + w].map(x => lerp(p, x)).concat(p.filter(q => q[0] > m - w && q[0] < m + w).map(q => q[1])), hi = Math.max(...g), lo = Math.min(...g);
    let s = 0; for (let i = 0; i <= 800; i++) { const d = w * i / 800; s = Math.max(s, Math.abs(lerp(p, m - d) - lerp(p, m + d))); }
    return { p, c: m, w: R - L, flat: (hi - lo) / (hi + lo) * 100, sym: s };
  }

  function read(text) {
    const l = [];
    for (const b of text.matchAll(/BEGIN_SCAN +\d+([\s\S]*?)END_SCAN +\d+/g)) {
      const k = Object.fromEntries([...b[1].matchAll(/^\s*([A-Z_]+)=(.*?)\s*$/gm)].map(m => [m[1], m[2]])), d = b[1].match(/BEGIN_DATA\s*\n([\s\S]*?)END_DATA/), type = TYPE[k.SCAN_CURVETYPE], n = Math.round(parseFloat(k.ENERGY));
      if (!d || !type || !ok(n)) continue;
      const raw = d[1].trim().split(/\r?\n/).map(x => x.trim().split(/\s+/).map(Number)).filter(q => q.length > 1 && q.every(isFinite)).map(q => [q[0], q[1]]).sort((a, c) => a[0] - c[0]); if (raw.length < 10) continue;
      const el = /^E/i.test(k.MODALITY), dt = (k.MEAS_DATE || '').match(/(\d+)-(\w{3})-(\d{4})\s+(\d+:\d+(?::\d+)?)/), mm = x => parseFloat(k[x]), cone = (k.WEDGE || k.APPLICATOR || '').match(/app\D*(\d+)/i);
      const s = { type, e: n + (el ? 'E' : k.FILTER === 'FFF' ? 'FFF' : 'X'), when: dt ? `${dt[3]}-${MON[dt[2].toUpperCase()]}-${dt[1].padStart(2, '0')} ${dt[4]}` : '', dev: k.LINAC || '', fy: mm('FIELD_INPLANE') / 10, fx: mm('FIELD_CROSSPLANE') / 10, cone: cone ? Number(cone[1]) : null,
        ssd: mm('SSD') / 10, depth: mm('SCAN_DEPTH'), fixed: k.CORRECTIONS || '', epom: mm('EPOM_DEPTH_SHIFT') || 0 };
      s.id = `${s.type}-${s.e}-${s.when}${el && type === 'PDD' ? (s.fixed ? '-PDD' : '-PDI') : ''}`;
      if (type === 'PDD') { const m = Math.max(...raw.map(q => q[1])); s.p = raw.map(q => [q[0], C.rnd(q[1] / m * 100, 4)]); s.d100 = lerp(s.p, 100); s.r80 = range(s.p, 80); s.r50 = range(s.p, 50); }
      else { const q = profile(raw); Object.assign(s, { p: q.p.map(x => [x[0], C.rnd(x[1], 3)]), c: q.c, w: q.w, flat: q.flat, sym: q.sym }); }
      l.push(s);
    }
    return l.length ? { kind: 'tank', scans: l } : null;
  }

  const isE = s => /E$/.test(s.e), at = (s, x) => lerp(s.p, x);
  const sid = s => s.w / 10 * 1000 / (s.ssd * 10 + s.depth);        // 換算回 SSD 100 cm 處的照野寬度，cm

  /* 看一條量測有沒有問題。ctx = { m: 'L1' 或 'L2', ref: 6E、9E 的 R80 基準深度, tk: 已經確認過的, all: 全部量測 }
     回傳 { l: 提醒, use: 能不能填進表單, sh: 要補的 shift, note } */
  function check(s, ctx) {
    const l = [], tk = (ctx.tk || {})[s.id] || {}, L2 = ctx.m === 'L2', add = (lv, code, t, x) => l.push({ lv, code, t, done: lv === 'yel' && !!(tk.ok || {})[code], ...x });
    let use = true, sh = 0, note = '';
    if (s.type === 'PDD' && isE(s)) {
      if (!s.fixed) {
        if (ctx.all.some(x => x.type === 'PDD' && x.e === s.e && x.when === s.when && x.fixed)) return { l, use: false, sh, note: '已經有轉換後的檔，這份只留存', old: true };
        add('red', 'pdi', '這是還沒轉換的 PDI。請在 MEPHYSTO 先 shift −1.2 mm，再轉成 PDD，重新放一次'); use = false;
      } else {
        const ref = (ctx.ref || {})[s.e], d = s.r80 - ref, seen = s.epom || s.p[0][0] < 0;
        if (tk.sh !== undefined) { sh = tk.sh; note = sh ? '已補 shift −1.2 mm' : '照檔案的數字，沒有再補 shift'; }
        else if (seen || Math.abs(d) <= .6) note = ok(d) ? `R80 跟基準差 ${sgn(d, 2)} mm，看起來已經 shift` : '檔案裡有記錄 shift';
        else { add('yel', 'shift', ok(d) && Math.abs(d + SHIFT) <= .6 ? `R80 比基準深 ${fix(d, 2)} mm，很像還沒 shift −1.2 mm` : ok(d) ? `R80 跟基準差 ${sgn(d, 2)} mm，請確認有沒有 shift −1.2 mm` : '沒有 R80 基準可以比，請確認有沒有 shift −1.2 mm', { pick: true }); use = false; }
      }
      if (s.cone !== null && s.cone !== s.fx) add('yel', 'cone', `照野寫 ${s.fy}×${s.fx}，電子錐是 ${s.cone}×${s.cone}`);
      if (L2 && (s.fx !== 10 || s.fy !== 10)) { add('yel', 'fs', `照野是 ${s.fy}×${s.fx}，年度表單用的是 10×10，這一條不會填進表單`); use = false; }
      if (!L2 && (s.cone === null ? s.fx : s.cone) !== 15) { add('yel', 'fs', '年度表單用的是 15×15，這一條不會填進表單'); use = false; }
    }
    if (s.type === 'PDD' && !isE(s)) {
      if (s.fixed) add('yel', 'fixed', `光子的檔案做過修正（${s.fixed.replace(/;$/, '')}）`);
      if (s.fx !== 10 || s.fy !== 10) { add('yel', 'fs', `照野是 ${s.fy}×${s.fx}，年度表單用的是 10×10，這一條不會填進表單`); use = false; }
      if (!ok(s.d100)) { add('yel', 'short', '量測範圍不到 100 mm，算不出 D100'); use = false; }
    }
    if (L2 && s.type === 'PDD' && !isE(s) && !s.epom && s.p[0][0] >= 0) add('yel', 'pshift', 'L2 光子要先 shift，檔案裡看不到 shift 的紀錄，請確認是不是已經 shift');
    if (s.epom && !isE(s)) add('yel', 'epom', `檔案裡記錄 shift ${s.epom} mm`);
    if (s.type !== 'PDD') {
      const set = s.type === 'X' ? s.fx : s.fy, w = sid(s), lim = /FFF$/.test(s.e) ? set * .1 : .5; use = false;
      if (!ok(w)) add('yel', 'edge', '照野邊緣不在量測範圍內，算不出寬度');
      else if (Math.abs(w - set) > lim) add('yel', 'width', `${s.type} 方向量到 ${fix(w, 1)} cm 寬，設定是 ${set} cm`);
      if (Math.abs(s.c) > 2) add('yel', 'cax', `中心偏了 ${fix(Math.abs(s.c), 1)} mm`);
      if (s.cone !== null && s.cone !== s.fx) add('yel', 'cone', `照野寫 ${s.fy}×${s.fx}，電子錐是 ${s.cone}×${s.cone}`);
    }
    if (s.ssd !== 100) add('yel', 'ssd', `SSD 是 ${s.ssd} cm，不是 100 cm`);
    if (L2 ? /L1|edge/i.test(s.dev) : /L2|synergy/i.test(s.dev)) add('yel', 'dev', `檔案裡的機器是 ${s.dev}`);
    return { l, use, sh, note };
  }
  const open = r => r.l.filter(x => !x.done);

  /* 要填進 A3-26 的數字：同一個能量用最後量的那一條 */
  function fill(all, ctx) {
    const o = { q: {}, r80: {}, rp: {}, m: {} };
    all.filter(s => s.type === 'PDD').sort((a, b) => (a.when < b.when ? -1 : 1)).forEach(s => {
      const r = check(s, { ...ctx, all }); if (!r.use) return;
      if (!isE(s)) { o.q[s.e] = fix(s.d100 / 100, 4); return; }
      const mine = s.r80 + r.sh, ref = ok((ctx.ref || {})[s.e]) ? ctx.ref[s.e] : C.rnd(mine, 2); o.r80[s.e] = fix(ref, 2); o.rp[s.e] = fix(at(s, ref - r.sh), 2); o.m[s.e] = fix(mine, 2);
    });
    return o;
  }

  const api = { SHIFT, read, check, open, fill, sid, isE };
  root.Tank = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
