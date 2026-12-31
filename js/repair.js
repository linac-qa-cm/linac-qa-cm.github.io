/* 維修後（或年度校驗後）檢測，還有月報的「設為新基準」：算法跟月報同一套，只看這次勾的項目，不印報告。
   每一項可以只比較，或在完成存檔時設為新基準；舊的基準留著，用日期分版本。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), L2 = root.L2 || require('./l2.js'), L1M = root.L1M || require('./l1.js');
  const { num, ok, rnd, fix, sgn } = C;
  const KIND = { fix: '維修後', cal: '年度校驗後' };
  const CAN = ['a1', 'a5', 'a6', 'a7'];                    // 這幾項可以重做基準

  // 只留「不是這份報告自己設的」基準，才比得出差多少
  const strip = (doc, rid) => Object.fromEntries(Object.entries(doc || {}).map(([k, a]) => [k, a.filter(x => !(x.src && x.rid === rid))]));

  function make(M, m) {
    const L1 = m === 'L1', id = m + 'R', FE = L1 ? M.FE : M.E, PDD = L1 ? 'tref_' : 'pdd_';
    const TABS = [['維修', [], '維修'], ...M.TABS.slice(0, 4), ['比較與基準', [], '比較'], ['歷次', [], '歷次']];
    const flat = e => (e === '8FFF' ? ['fx', 'fy'] : ['fx', 'fy', 'sx', 'sy']);

    function blank(rid, date) {
      const r = M.blank(rid, date); Object.assign(r, { m: id, kind: 'fix', why: '', sel: { a1: 1, a7: 1 }, nb: {}, from: '', memo: '' });
      if (L1) r.fsp = Object.fromEntries(FE.map(e => [e, Object.fromEntries(flat(e).map(k => [k, '']))]));   // 有假體：另外存，跟有假體自己的基準比，不判合格
      return r;
    }
    const has = v => String(v ?? '').trim() !== '';
    // 勾了 A2-5、A2-6 就要用到輸出劑量的讀數
    const uses = (r, s) => !!r.sel[s] || (s === 'a1' && !!(r.sel.a5 || r.sel.a6));

    function run(rep, ctx) {
      const own = strip(ctx.base, rep.id), v = M.run(rep, { cals: ctx.cals, base: own }), n = {}, SEC = M.SEC.filter(([s]) => uses(rep, s));
      const get = p => p.split('.').reduce((a, k) => (a === undefined || a === null ? a : a[k]), rep), part = { a1: 'r', a5: L1 ? 'i5' : 'p15', a6: 'd80', a7: 'fs' };
      M.SEC.forEach(([s]) => {
        if (!uses(rep, s)) { n[s] = []; n[s].all = 0; return; }
        let l = v.need[s]; const all = l.all, src = part[s];
        if (src) {                                          // 有些能量這次不用測：整個能量都空的就不催
          const es = Object.keys(rep[src]), on = e => { const x = rep[src][e]; return (Array.isArray(x) ? x : Object.values(x)).some(has); }, any = es.some(on);
          if (any) l = l.filter(p => { const [k, e] = p.split('.'); return k !== src || on(e) || (s === 'a1' && ['a5', 'a6'].some(q => rep.sel[q] && rep[part[q]][e] && (x => x.some(has))(rep[part[q]][e]))) || (s === 'a7' && e === '8FFF' && on('6FFF')); });
          if (s === 'a1' && !rep.sel.a1) l = l.filter(p => p.startsWith('r.'));   // 只算比值，不用儀器和溫壓
        }
        n[s] = l; n[s].all = all;
      });
      const st = Object.fromEntries(Object.entries(v.st).filter(([s, x]) => x === 'fail' && uses(rep, s)).map(([s]) => [s, 1]));
      const r = L2.judge(SEC, n, st, s => (s === 'a1' && rep.sel.a1 && (v.tip.meter || v.tip.chamber)) || (s === 'a6' && M.EL.some(e => v.tip['x.' + e] && !/合格$/.test(v.tip['x.' + e]))));
      M.SEC.forEach(([s]) => { if (!uses(rep, s)) r.st[s] = 'skip'; });
      if (!SEC.length) r.total = '';
      if (L1) FE.forEach(e => flat(e).forEach(k => { const h = C.base(own, `ph_${k}_${e}`, rep.date), z = num((rep.fsp[e] || {})[k]), b = h ? num(h.v) : NaN; v.o[`phb.${e}.${k}`] = fix(b, 2); v.o[`phe.${e}.${k}`] = ok(z) ? fix(z - b, 2) : ''; }));
      return { ...v, need: n, st: r.st, left: r.left, total: r.total, cmp: compare(rep, v, own), note: rep.memo };
    }

    /* 比較表：每一列是一個能量，cells 是 [標題, 基準鍵, 基準, 實測, 差, 單位] */
    function compare(rep, v, base) {
      const B = k => { const h = C.base(base, k, rep.date); return h ? num(h.v) : NaN; }, D = k => (/^(tref|pdd)_/.test(k) ? 4 : M.BASE[k][1] ?? 2), T = {}, o = x => num(String(v.o[x] ?? '').replace('%', ''));
      const row = (g, e, cells) => { if (!cells.some(c => ok(c.now))) return; (T[g] = T[g] || []).push({ key: `${g}.${e}`, e, cells: cells.map(c => ({ ...c, now: ok(c.now) ? rnd(c.now, D(c.k)) : NaN })) }); };
      if (rep.sel.a1) M.E.forEach(e => { const d = o('dose.' + e), b = B('od_' + e); row('a1', e, [{ t: '跟 100 cGy 比', k: 'od_' + e, was: 100, now: d, d: d - 100, u: '%', fixed: true, lim: 2 }, { t: '跟上次基準比', k: 'od_' + e, was: b, now: d, d: (d - b) / b * 100, u: '%', lim: 2 }]); });
      if (rep.sel.a5) M.PH.forEach(e => { const q = o((L1 ? 'raw.tm.' : 'raw.pr.') + e), b = B(PDD + e); row('a5', e, [{ t: L1 ? 'TPR15/5' : '15 cm ÷ 5 cm', k: PDD + e, was: b, now: q, d: (q - b) * 100, u: '%', lim: 2 }]); });
      if (rep.sel.a6) M.EL.forEach(e => { const q = o('dr1.' + e), b = B('r80_' + e); row('a6', e, [{ t: 'd80', k: 'r80_' + e, was: b, now: q, d: (q - b) * 100, u: '%', lim: 2 }]); });
      if (rep.sel.a7) M.E.forEach(e => row('a7', e, (e === '6FFF' ? ['6FFF', '8FFF'] : [e]).flatMap(x => flat(x).map(k => { const b = B(`${k}_${x}`), z = num(rep.fs[x][k]), y = k[1].toUpperCase(); return { t: k[0] === 's' ? `對稱 ${y}` : e === '6FFF' ? `${x === '8FFF' ? 8 : 3} cm ${y}` : `平坦 ${y}`, k: `${k}_${x}`, was: b, now: z, d: z - b, u: '%', lim: /X$|FFF$/.test(x) && k[0] === 'f' ? 2 : 3 }; }))));
      return T;
    }

    /* 完成存檔要寫進基準的項目 → [{ k, v, old }]；同一個鍵只寫一次 */
    function picks(rep, vm, base) {
      const l = [], own = strip(base, rep.id), add = (k, v) => { if (l.some(x => x.k === k)) return; const h = C.base(own, k, rep.date); l.push({ k, v, old: h ? h.v : '' }); };
      Object.values(vm.cmp).flat().filter(r => rep.nb[r.key]).forEach(r => r.cells.forEach(c => { if (ok(c.now)) add(c.k, /FFF$/.test(c.k) && c.k[0] === 'f' ? fix(c.now, 2) : /^(r80|tref|pdd)_/.test(c.k) ? fix(c.now, 4) : c.now); }));
      if (L1 && Object.keys(vm.cmp.a7 || {}).length && (vm.cmp.a7 || []).some(r => rep.nb[r.key])) add('flatdate', flatDay((C.base(own, 'flatdate', rep.date) || {}).v, M.E, e => rep.nb['a7.' + e], rep.date.replace(/-/g, '.')));
      return l;
    }
    // 月報直接換基準：keys 是有勾的 { 'a7.6X': 1 }，用這份量到的值，四項都可以換
    function month(rep, v, keys, base) { const r = { ...rep, sel: { a1: 1, a5: 1, a6: 1, a7: 1 }, nb: keys }; return picks(r, { cmp: compare(r, v, strip(base, rep.id)) }, base); }
    return { ...M, TABS, blank, run, picks, month, uses, KIND, CAN, mach: m, ph: L1 };
  }

  // 平坦對稱的基準日期：只換了幾個能量，就寫「原本的日期、新的日期（6X、9E）」
  function flatDay(was, E, on, day) {
    const p = String(was || '').split(/、(?=\d{4}\.)/).map(s => s.match(/^([\d.]+)(?:（(.+)）)?$/)).filter(Boolean), of = e => (p.find(m => m[2] && m[2].split('、').includes(e)) || p.find(m => !m[2]) || [])[1];
    const g = new Map(); E.forEach(e => { const d = on(e) ? day : of(e) || day; g.set(d, [...(g.get(d) || []), e]); });
    const l = [...g].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)); return l.map(([d, es], i) => (i ? `${d}（${es.join('、')}）` : d)).join('、');
  }

  /* 把這份設的基準寫進去（先拿掉同一份上次設的，再放新的），其他版本不動 */
  function write(base, rep, list, src, why, at) {
    const b = strip(base, rep.id); list.forEach(x => { b[x.k] = [...(b[x.k] || []), { v: x.v, from: rep.from || rep.date, why, old: x.old, rid: rep.id, src, day: rep.date, at }]; });
    Object.keys(b).forEach(k => { if (!b[k].length) delete b[k]; }); return b;
  }
  const mine = (base, rid) => Object.entries(base || {}).filter(([, a]) => a.some(x => x.src && x.rid === rid)).map(([k]) => k);

  const api = { KIND, CAN, strip, write, mine, L1R: make(L1M, 'L1'), L2R: make(L2, 'L2') };
  root.Repair = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
