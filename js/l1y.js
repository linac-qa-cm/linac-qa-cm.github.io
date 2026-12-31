/* L1 年度品保：把輸入值算成要顯示、要印的文字，並判定每一項合不合格。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), L2 = root.L2 || require('./l2.js'), Tune = root.Tune || require('./tune.js');
  const { num, ok, rnd, fix, avg } = C;

  const PH = ['6X', '10X', '6FFF'], EL = ['6E', '9E'], E = [...PH, ...EL];
  const FS = ['5', '20', '30'], CONE = ['6', '10', '20', '25'], MU = [10, 50, 100, 200];
  const ISO = [['col', 'A3-19 準直儀輻射旋轉中心', 2], ['gan', 'A3-20 旋轉臂輻射旋轉中心', 2], ['cou', 'A3-21 治療床輻射旋轉中心', 3]];
  const AX = { LNG: [-20, -10, 10, 20], LAT: [-15, -10, 10, 15], VRT: [-20, -10, 10, 20] };
  const TABS = [['機械安全', ['y0', 'y1', 'y2', 'y3'], '機械'], ['因子', ['y4', 'y5'], '因子'], ['深度劑量', ['y6'], '深度'], ['線性葉片', ['y7', 'y8', 'y9'], '線性'], ['總評', [], '總評'], ['歷次', [], '歷次']];
  const SEC = [
    ['y0', '儀器與溫壓', ''], ['y1', 'A3-19 ~ 21', '輻射旋轉中心'], ['y2', 'A3-22 / 30', '區域監測器、安全連鎖'], ['y3', 'A3-23', '治療床位移'], ['y4', 'A3-24', '光子照野因子'], ['y5', 'A3-25', '電子錐因子'],
    ['y6', 'A3-26', '深度劑量比'], ['y7', 'A3-29', '監測游離腔線性'], ['y8', 'A3-31', '葉片穿透率'], ['y9', 'A3-32', '葉片再現性']
  ];

  // 基準值清單：鍵 → [名稱, 小數位（null 表示照填的印）]
  const BASE = {};
  PH.forEach(e => FS.forEach(f => { BASE[`sf_${e}_${f}`] = [`A3-24 ${e} ${f}*${f} 照野因子參考值`, null]; }));
  EL.forEach(e => CONE.forEach(k => { BASE[`kf_${e}_${k}`] = [`A3-25 ${e} ${k}*${k} 電子錐因子參考值`, null]; }));
  PH.forEach(e => { BASE['q_' + e] = [`A3-26 ${e} 參考值`, 4]; });
  EL.forEach(e => { BASE['rp_' + e] = [`A3-26 ${e} R80 處 % 參考值`, 0]; });
  EL.forEach(e => { BASE['rd_' + e] = [`A3-26 ${e} R80 基準深度 (mm)`, 2]; });
  PH.forEach(e => ['a', 'b'].forEach(k => { BASE[`t${k}_${e}`] = [`A3-31 ${e} 穿透率 ${k.toUpperCase()} 參考值 (%)`, 2]; }));

  function blank(id, date) {
    const by = (ks, f) => Object.fromEntries(ks.map(k => [k, f(k)])), bl = () => '';
    return {
      id, m: 'L1Y', date, insp: '', rev: '', meter: '', chamber: '', T: '', P: '', Pu: 'mmHg',
      iso: by(ISO.map(x => x[0]), bl), area: '', lock: '', ct: by(Object.keys(AX), () => ({ o: '', v: ['', '', '', ''] })),
      s0: by(PH, bl), s: by(PH, () => by(FS, bl)), k0: by(EL, bl), k: by(EL, () => by(CONE, bl)),
      q: by(PH, bl), r80: by(EL, bl), rp: by(EL, bl), lin: by(PH, () => ['', '', '', '']), tr: by(PH, () => ({ o: '', a: '', b: '' })), rep: '', note: null
    };
  }

  function need(rep) {
    const n = {}, get = p => p.split('.').reduce((a, k) => (a === undefined || a === null ? a : a[k]), rep);
    const put = (s, ps) => { n[s] = ps.filter(p => String(get(p) ?? '').trim() === ''); n[s].all = ps.length; };
    put('y0', ['date', 'meter', 'chamber', 'T', 'P']);
    put('y1', ISO.map(([k]) => 'iso.' + k)); put('y2', ['area', 'lock']);
    put('y3', Object.keys(AX).flatMap(a => [`ct.${a}.o`, ...[0, 1, 2, 3].map(i => `ct.${a}.v.${i}`)]));
    put('y4', PH.flatMap(e => [`s0.${e}`, ...FS.map(f => `s.${e}.${f}`)]));
    put('y5', EL.flatMap(e => [`k0.${e}`, ...CONE.map(k => `k.${e}.${k}`)]));
    put('y6', [...PH.map(e => 'q.' + e), ...EL.flatMap(e => ['r80.' + e, 'rp.' + e])]);
    put('y7', PH.flatMap(e => [0, 1, 2, 3].map(i => `lin.${e}.${i}`)));
    put('y8', PH.flatMap(e => ['o', 'a', 'b'].map(k => `tr.${e}.${k}`))); put('y9', ['rep']);
    return n;
  }

  // 同一天的月報已經量過的值，直接帶進還空著的格子；回傳帶了幾格
  function pull(rep, mo) {
    if (!mo) return 0; let n = 0;
    const put = (o, k, v) => { if (String(o[k] ?? '').trim() === '' && String(v ?? '').trim() !== '') { o[k] = String(v); n++; } };
    const mean = a => { const v = avg(a); return ok(v) ? String(rnd(v, 5)) : ''; };
    if (!rep.T && !rep.P) rep.Pu = mo.Pu || 'mmHg';
    ['meter', 'chamber', 'T', 'P'].forEach(k => put(rep, k, mo[k]));
    PH.forEach(e => { put(rep.s0, e, mean(mo.i5[e])); put(rep.lin[e], 2, mean(mo.i5[e])); });      // 5 cm、10×10、100 MU
    EL.forEach(e => put(rep.k0, e, mean(mo.r[e])));                                              // dmax、15×15
    return n;
  }

  const dec = s => (String(s).trim().split('.')[1] || '').length, less = s => String(s).replace(/[<＜≤]/g, '').replace(/mm/i, '').trim();

  function run(rep, ctx) {
    const o = {}, bad = {}, tip = {}, fails = [], fail = {}, info = {};
    const B = k => { const h = C.base(ctx.base, k, rep.date); return h ? h.v : ''; }, Bn = k => num(B(k));
    Object.keys(BASE).forEach(k => { const d = BASE[k][1]; o['b.' + k] = d === null || !d ? String(B(k)) : ok(Bn(k)) ? fix(Bn(k), d) : ''; });
    const no = (sec, key, text) => { bad[key] = 1; fail[sec] = 1; fails.push(text); };
    const asis = (v, d) => { const n = num(v); return ok(n) ? n.toFixed(Math.max(d, dec(v))) : ''; };

    /* 儀器與溫壓 */
    const me = C.pick(ctx.cals, rep.meter, 'pelec', rep.date), ck = C.pick(ctx.cals, rep.chamber, 'ndw', rep.date), T = num(rep.T), P = C.mmHg(rep.P, rep.Pu);
    info.meter = me; info.chamber = ck; o.pelec = me ? fix(num(me.v), 4) : ''; o.ndw = ck ? fix(num(ck.v), 3) : ''; o.ctp = fix(C.ctp(T, P), 4); o.T = ok(T) ? String(T) : ''; o.P = ok(P) ? String(rnd(P, 2)) : '';
    if (rep.meter && !me) tip.meter = '這個檢查日期之前沒有這台靜電計的校正紀錄';
    if (rep.chamber && !ck) tip.chamber = '這個檢查日期之前沒有這支游離腔的 ND,W 校正紀錄';
    if (ok(T) && (T < 10 || T > 35)) tip.T = '溫度不太對，請確認';
    if (ok(P) && (P < 700 || P > 800)) tip.P = '氣壓不太對，請確認單位';

    /* A3-19 ~ 21 */
    ISO.forEach(([k, t, lim]) => {
      const s = String(rep.iso[k]).trim(), v = num(less(s)); o['iso.' + k] = s ? `${/[<＜≤]/.test(s) ? '<' : ''}${ok(v) ? v.toFixed(Math.max(1, dec(less(s)))) : less(s)} mm` : '';
      if (ok(v) && v > lim) no('y1', 'iso.' + k, `${t}直徑 ${less(s)} mm（容許值 ${lim} mm）`);
    });
    /* A3-22 / A3-30 */
    [['area', 'A3-22 區域監測器'], ['lock', 'A3-30 安全連鎖']].forEach(([k, t]) => { o[k] = { Y: 'ok', N: '不正常' }[rep[k]] || ''; if (rep[k] === 'N') no('y2', k, `${t}功能不正常`); });
    /* A3-23 治療床位移：差值 = 讀值 −（起點 + 位移），單位 cm */
    const cm = []; let full = true;
    Object.keys(AX).forEach(a => AX[a].forEach((s, i) => {
      const d = num(rep.ct[a].v[i]) - (num(rep.ct[a].o) + s); o[`cd.${a}.${i}`] = fix(d, 2); if (!ok(d)) { full = false; return; }
      cm.push(Math.abs(rnd(d * 10, 1)));
      if (Math.abs(rnd(d * 10, 1)) > 2) no('y3', `cd.${a}.${i}`, `A3-23 治療床 ${a} 移動 ${s} cm 相差 ${fix(d * 10, 1)} mm（容許值 2 mm）`);
    }));
    o.cmax = cm.length ? fix(Math.max(...cm), 1) : ''; o.couch = fail.y3 ? '不合格' : full ? 'ok' : '';

    /* A3-24 照野因子、A3-25 電子錐因子 */
    const factor = (sec, name, es, ks, zero, src, pre) => es.forEach(e => {
      const z = num(rep[zero][e]); o[`${zero}.${e}`] = fix(z, 2);
      ks.forEach(k => {
        const v = num(rep[src][e][k]), q = v / z, er = (q - Bn(`${pre}_${e}_${k}`)) * 100, id = `${src}e.${e}.${k}`;
        o[`${src}.${e}.${k}`] = asis(rep[src][e][k], 2); o[`${src}r.${e}.${k}`] = fix(q, 3); o[id] = fix(er, 2);
        if (ok(er) && Math.abs(rnd(er, 2)) > 2) no(sec, id, `${name} ${e} ${k}*${k} 誤差 ${fix(er, 2)}%（容許值 2%）`);
      });
    });
    factor('y4', 'A3-24 照野因子', PH, FS, 's0', 's', 'sf'); factor('y5', 'A3-25 電子錐因子', EL, CONE, 'k0', 'k', 'kf');

    /* A3-26 */
    PH.forEach(e => {
      const v = num(rep.q[e]), er = (v - Bn('q_' + e)) * 100; o['q.' + e] = asis(rep.q[e], 4); o['qe.' + e] = fix(er, 2);
      if (ok(v) && v > 1.5) tip.q = '光子請填小數，例如 0.6692';
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('y6', 'qe.' + e, `A3-26 ${e} 誤差 ${fix(er, 2)}%（容許值 2%）`);
    });
    EL.forEach(e => {
      const v = num(rep.rp[e]), er = v - Bn('rp_' + e); o['r80.' + e] = asis(rep.r80[e], 2); o['rp.' + e] = asis(rep.rp[e], 1); o['re.' + e] = ok(er) ? fix(er, Math.max(1, dec(rep.rp[e]))) : '';
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('y6', 're.' + e, `A3-26 ${e} R80 處誤差 ${fix(er, 2)}%（容許值 2%）`);
    });

    /* A3-29 線性：以 100 MU 為 1 */
    PH.forEach(e => MU.forEach((mu, i) => {
      const q = num(rep.lin[e][i]) / num(rep.lin[e][2]), er = (q - mu / 100) * 100;
      o[`m.${e}.${i}`] = num(rep.lin[e][i]) >= 10 ? fix(num(rep.lin[e][i]), 2) : fix(num(rep.lin[e][i]), 3); o[`mr.${e}.${i}`] = fix(q, 1); o[`mr3.${e}.${i}`] = fix(q, 3); o[`me.${e}.${i}`] = fix(er, 1); o[`me2.${e}.${i}`] = fix(er, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('y7', `me2.${e}.${i}`, `A3-29 ${e} ${mu} MU 誤差 ${fix(er, 2)}%（容許值 2%）`);
    }));

    /* A3-31 穿透率：不可超過參考值 0.5% */
    PH.forEach(e => {
      const t = rep.tr[e]; o['to.' + e] = asis(t.o, 2);
      ['a', 'b'].forEach(k => {
        const p = num(t[k]) / num(t.o) * 100, er = p - Bn(`t${k}_${e}`); o[`t${k}.${e}`] = asis(t[k], 3); o[`tr${k}.${e}`] = ok(p) ? fix(p, 2) + '%' : ''; o[`e${k}.${e}`] = ok(er) ? fix(er, 3) + '%' : '';
        if (ok(er) && rnd(er, 3) > 0.5) no('y8', `e${k}.${e}`, `A3-31 ${e} 葉片穿透率 ${k.toUpperCase()} 比參考值高 ${fix(er, 3)}%（容許值 0.5%）`);
      });
    });
    PH.forEach(e => ['a', 'b'].forEach(k => { const h = o[`b.t${k}_${e}`]; o[`p.t${k}_${e}`] = h ? h + '%' : ''; }));

    /* A3-32 */
    const rs = String(rep.rep).trim(), rv = num(less(rs)); o.rep = rs ? `${/[<＜≤]/.test(rs) ? '< ' : ''}${less(rs)} mm` : '';
    if (ok(rv) && rv > 1) no('y9', 'rep', `A3-32 葉片位置再現性 ${less(rs)} mm（容許值 1 mm）`);

    const n = need(rep), r = L2.judge(SEC, n, fail, s => s === 'y0' && (tip.meter || tip.chamber));
    const auto = L2.words('數值皆符合標準並建立基準值。', r, fails, L2.changes(ctx.own || ctx.base, rep.id, BASE), Tune.text(rep, o));
    return { o, bad, tip, st: r.st, need: n, left: r.left, total: r.total, fails, info, auto, note: rep.note === null || rep.note === undefined ? auto : rep.note };
  }

  root.L1Y = { E, PH, EL, FS, CONE, MU, ISO, AX, SEC, TABS, BASE, blank, run, need, pull };
  if (typeof module !== 'undefined') module.exports = root.L1Y;
})(typeof window !== 'undefined' ? window : globalThis);
