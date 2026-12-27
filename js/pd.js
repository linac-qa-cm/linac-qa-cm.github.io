/* Point dose：L1 用 TG-51，L2 用 TG-21。病人資料只留在畫面和 PDF，這裡不存檔。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js');
  const { num, ok, fix, sgn, avg } = C;

  const MACH = {
    L1: { name: 'L1 Edge', proto: 'TG-51', e: ['6X', '10X', '6FFF'], q: 'ndw' },
    L2: { name: 'L2 Synergy', proto: 'TG-21', e: ['6X', '10X'], q: 'nk' }
  };
  // L1 的基準值；L2 直接用月報 A2-1 的 Cλ
  const BASE = {};
  MACH.L1.e.forEach(e => {
    BASE['dd_' + e] = [`L1 ${e} %dd(10)x`, 1];
    BASE['pion_' + e] = [`L1 ${e} Pion`, 4];
    BASE['ppol_' + e] = [`L1 ${e} Ppol`, 4];
    BASE['sw_' + e] = [`L1 ${e} 固態水修正`, 4];
  });

  const beam = n => ({ n: n || '', tps: '', r: ['', '', ''] });
  const blank = date => ({
    m: 'L1', e: '6X', date, pid: '', pname: '', plan: '', phantom: '', point: '', meter: '', chamber: '',
    T: '', P: '', Pu: 'mmHg', sw: 'Y', tol: '3', beams: [beam('整個計畫')], by: '', rev: '', memo: ''
  });

  /* ctx = { cals, L1: 基準值文件, L2: 基準值文件 } */
  function run(d, ctx) {
    const o = {}, tip = {}, M = MACH[d.m];
    const me = C.pick(ctx.cals, d.meter, 'pelec', d.date), ck = C.pick(ctx.cals, d.chamber, M.q, d.date);
    const T = num(d.T), P = C.mmHg(d.P, d.Pu), c = C.ctp(T, P), pe = me ? num(me.v) : NaN;
    const b1 = k => { const h = C.base(ctx.L1, k, d.date); return h ? num(h.v) : NaN; };
    if (d.meter && !me) tip.meter = '這個量測日期之前沒有這台靜電計的校正紀錄';
    if (d.chamber && !ck) tip.chamber = `這個量測日期之前沒有這支游離腔的 ${d.m === 'L1' ? 'ND,W' : 'NK'} 校正紀錄`;
    if (ok(T) && (T < 10 || T > 35)) tip.T = '溫度不太對，請確認';
    if (ok(P) && (P < 700 || P > 800)) tip.P = '氣壓不太對，請確認單位';
    o.T = ok(T) ? String(T) : ''; o.P = ok(P) ? String(C.rnd(P, 2)) : ''; o.ctp = fix(c, 4); o.pelec = fix(pe, 4);

    let k = NaN;                                            // 1 nC 等於多少 cGy
    if (d.m === 'L1') {
      const ndw = ck ? num(ck.v) : NaN, dd = b1('dd_' + d.e), pi = b1('pion_' + d.e), pp = b1('ppol_' + d.e), s = b1('sw_' + d.e);
      const cf = C.cf51(ndw, dd, pi, pp), sw = d.sw === 'Y' ? s : 1;
      o.fac = fix(ndw, 3); o.kq = fix(C.kq(dd), 4); o.cf = fix(cf, 4); o.sw = d.sw === 'Y' ? fix(s, 4) : '不修正';
      k = C.dose51(1, c, pe, cf, sw);
    } else {
      const ng = ck ? C.rnd(C.ngas(num(ck.v), num(ck.aion)), 3) : NaN, h = C.base(ctx.L2, 'c_' + d.e, d.date), cl = h ? num(h.v) : NaN;
      o.fac = fix(ng, 3); o.cl = fix(cl, 3);
      k = C.dose21(1, c, pe, ng, cl);
    }
    o.k = fix(k, 4);

    // 每條射束各算一次，合計才判定
    let sm = 0, st = 0, full = true, any = false; const lim = num(d.tol);
    o.beams = d.beams.map(b => {
      const dec = Math.max(2, ...b.r.map(x => (String(x).split('.')[1] || '').length));
      const a = avg(b.r), q = a * k, t = num(b.tps);
      if (ok(a) || ok(t)) any = true;
      if (!ok(q) || !ok(t)) full = false; else { sm += q; st += t; }
      return { avg: fix(a, Math.min(dec, 4)), dose: fix(q, 2), tps: fix(t, 2), err: ok(q) && t > 0 ? sgn((q - t) / t * 100, 2) : '' };
    });
    const done = full && any && st > 0, er = done ? (sm - st) / st * 100 : NaN;
    o.sum = { dose: done ? fix(sm, 2) : '', tps: done ? fix(st, 2) : '', err: sgn(er, 2) };
    o.tol = ok(lim) ? String(lim) : '';
    const res = done && ok(lim) ? (Math.abs(C.rnd(er, 2)) <= lim ? 'pass' : 'fail') : '';
    return { o, tip, res, meter: me, chamber: ck, k };
  }

  const api = { MACH, BASE, blank, beam, run };
  root.PD = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
