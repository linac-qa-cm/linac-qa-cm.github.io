/* L2 年度品保：把輸入值算成要顯示、要印的文字，並判定每一項合不合格。項目編號跟 L1 年度不同，照 L2 的表單。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), L2 = root.L2 || require('./l2.js'), Tune = root.Tune || require('./tune.js');
  const { num, ok, rnd, fix, sgn, avg } = C;

  const PH = ['6X', '10X'], EL = ['6E', '9E', '12E'], E = [...PH, ...EL];
  const FS = ['5', '20', '30'], CONE = ['6', '14', '20'], WF = ['5', '10', '20'], MU = [10, 50, 100, 200], RF = ['10', '20'];
  const ISO = [['col', 'A3-19 準直儀輻射旋轉中心', 2], ['gan', 'A3-20 旋轉臂輻射旋轉中心', 2], ['cou', 'A3-21 治療床輻射旋轉中心', 3]];
  const AX = { LNG: [-20, -10, 10, 20], LAT: [-15, -10, 10, 15], VRT: [-20, -10, 10, 20] };
  const TABS = [['機械安全', ['y0', 'y1', 'y2', 'y3'], '機械'], ['因子', ['y4', 'y5', 'y10', 'y11'], '因子'], ['深度劑量', ['y6'], '深度'], ['線性葉片', ['y7', 'y8', 'y9'], '線性'], ['總評', [], '總評'], ['歷次', [], '歷次']];
  const SEC = [
    ['y0', '儀器與溫壓', ''], ['y1', 'A3-19 ~ 21', '輻射旋轉中心'], ['y2', 'A3-22 / 24', '區域監測器、安全連鎖'], ['y3', 'A3-23', '治療床位移'], ['y4', 'A3-25', '光子照野因子'], ['y5', 'A3-26', '電子錐因子'],
    ['y6', 'A3-27', '深度劑量比'], ['y10', 'A3-28', '穿透因子'], ['y11', 'A3-29', '楔形濾器'], ['y7', 'A3-30', '監測游離腔線性'], ['y8', 'A3-31', '葉片穿透率'], ['y9', 'A3-32', '葉片再現性']
  ];

  // 基準值清單：鍵 → [名稱, 小數位（null 表示照填的印）]
  const BASE = {};
  PH.forEach(e => FS.forEach(f => { BASE[`sf_${e}_${f}`] = [`A3-25 ${e} ${f}*${f} 照野因子參考值`, null]; }));
  PH.forEach(e => { BASE['s9_' + e] = [`A3-25 ${e} SAD 90 的 30*30 照野因子參考值`, null]; });
  EL.forEach(e => CONE.forEach(k => { BASE[`kf_${e}_${k}`] = [`A3-26 ${e} ${k}*${k} 電子錐因子參考值`, null]; }));
  PH.forEach(e => { BASE['q_' + e] = [`A3-27 ${e} 參考值`, null]; });
  EL.forEach(e => { BASE['rd_' + e] = [`A3-27 ${e} R80 參考值 (mm)`, 2]; });
  PH.forEach(e => { BASE['tf_' + e] = [`A3-28 ${e} 穿透因子參考值`, null]; });
  PH.forEach(e => WF.forEach(f => { BASE[`wf_${e}_${f}`] = [`A3-29 ${e} ${f}*${f} 楔形因子參考值`, null]; }));
  PH.forEach(e => ['a', 'b'].forEach((k, i) => { BASE[`t${k}_${e}`] = [`A3-31 ${e} 穿透率 X${i + 1} 參考值 (%)`, 3]; }));

  // 同一個讀數（10 cm、10*10、100 MU）：這幾格空著就用 A3-25 的
  const SAME = Object.fromEntries(PH.flatMap(e => [`tn.${e}`, `w0.${e}`, `lin.${e}.2`].map(k => [k, 's0.' + e])));

  function blank(id, date) {
    const by = (ks, f) => Object.fromEntries(ks.map(k => [k, f(k)])), bl = () => '', four = () => ['', '', '', ''];
    return {
      id, m: 'L2Y', date, insp: '', rev: '', meter: '', chamber: '', T: '', P: '', Pu: 'mmHg',
      iso: by(ISO.map(x => x[0]), bl), area: '', lock: '', ct: by(Object.keys(AX), () => ({ o: '', v: four() })),
      s0: by(PH, bl), s: by(PH, () => by(FS, bl)), rt: by(PH, () => ({ a: '', b: '' })), k0: by(EL, bl), k: by(EL, () => by(CONE, bl)),
      q: by(PH, bl), r80: by(EL, bl), ty: by(PH, bl), tn: by(PH, bl), w0: by(PH, bl), w: by(PH, () => by(WF, bl)),
      lin: by(PH, four), tr: by(PH, () => ({ o: '', a: '', b: '' })), rep: by(RF, four), note: null
    };
  }

  const at = (o, p) => p.split('.').reduce((a, k) => (a === undefined || a === null ? a : a[k]), o), bare = v => String(v ?? '').trim() === '';
  const val = (rep, p) => { const v = at(rep, p); return bare(v) && SAME[p] ? at(rep, SAME[p]) : v; };

  function need(rep) {
    const n = {}, put = (s, ps) => { n[s] = ps.filter(p => bare(val(rep, p)) && !(SAME[p] && bare(at(rep, SAME[p])))); n[s].all = ps.length; };
    put('y0', ['date', 'meter', 'chamber', 'T', 'P']);
    put('y1', ISO.map(([k]) => 'iso.' + k)); put('y2', ['area', 'lock']);
    put('y3', Object.keys(AX).flatMap(a => [`ct.${a}.o`, ...[0, 1, 2, 3].map(i => `ct.${a}.v.${i}`)]));
    put('y4', PH.flatMap(e => [`s0.${e}`, ...FS.map(f => `s.${e}.${f}`)]));
    put('y5', EL.flatMap(e => [`k0.${e}`, ...CONE.map(k => `k.${e}.${k}`)]));
    put('y6', [...PH.map(e => 'q.' + e), ...EL.map(e => 'r80.' + e)]);
    put('y10', PH.map(e => 'ty.' + e)); put('y11', PH.flatMap(e => WF.map(f => `w.${e}.${f}`)));
    put('y7', PH.flatMap(e => [0, 1, 2, 3].map(i => `lin.${e}.${i}`)));
    put('y8', PH.flatMap(e => ['o', 'a', 'b'].map(k => `tr.${e}.${k}`))); put('y9', RF.flatMap(f => [0, 1, 2, 3].map(i => `rep.${f}.${i}`)));
    return n;
  }

  // 同一天的月報已經量過的值，直接帶進還空著的格子；回傳帶了幾格
  function pull(rep, mo) {
    if (!mo) return 0; let n = 0;
    const put = (o, k, v) => { if (bare(o[k]) && !bare(v)) { o[k] = String(v); n++; } };
    const mean = a => { const v = avg(a); return ok(v) ? String(rnd(v, 5)) : ''; };
    if (!rep.T && !rep.P) rep.Pu = mo.Pu || 'mmHg';
    ['meter', 'chamber', 'T', 'P'].forEach(k => put(rep, k, mo[k]));
    PH.forEach(e => put(rep.tr[e], 'o', mean(mo.r[e])));                    // 5 cm、10*10、100 MU，葉片穿透率的 open
    return n;
  }

  const dec = s => (String(s).trim().split('.')[1] || '').length, less = s => String(s).replace(/[<＜≤]/g, '').replace(/mm/i, '').trim();
  const trim = (v, n = 2) => (ok(v) ? String(rnd(v, n)) : '');            // 0.1、0，不補零

  function run(rep, ctx) {
    const o = {}, bad = {}, tip = {}, fails = [], fail = {}, info = {};
    const B = k => { const h = C.base(ctx.base, k, rep.date); return h ? h.v : ''; }, Bn = k => num(B(k)), V = p => num(val(rep, p));
    Object.keys(BASE).forEach(k => { const d = BASE[k][1]; o['b.' + k] = d === null ? String(B(k)) : ok(Bn(k)) ? fix(Bn(k), d) : ''; });
    const no = (sec, key, text) => { bad[key] = 1; fail[sec] = 1; fails.push(text); };
    const over = er => ok(er) && Math.abs(rnd(er, 2)) > 2;
    const asis = (v, d) => { const n = num(v); return ok(n) ? n.toFixed(Math.max(d, dec(v))) : ''; }, raw = v => (ok(num(v)) ? String(v).trim() : '');

    /* 儀器與溫壓：Ngas 由校正紀錄換算；匯入的舊報告照當時印的那個數字 */
    const me = C.pick(ctx.cals, rep.meter, 'pelec', rep.date), ck = C.pick(ctx.cals, rep.chamber, 'nk', rep.date), T = num(rep.T), P = C.mmHg(rep.P, rep.Pu), ng = rep.ng && rep.ng.sn === rep.chamber ? num(rep.ng.v) : NaN;
    info.meter = me; info.chamber = ck; o.pelec = me ? fix(num(me.v), 4) : ''; o.ngas = fix(ok(ng) ? ng : ck ? C.ngas(num(ck.v), num(ck.aion)) : NaN, 3); o.ctp = fix(C.ctp(T, P), 4); o.T = ok(T) ? String(T) : ''; o.P = ok(P) ? String(rnd(P, 2)) : '';
    if (rep.meter && !me) tip.meter = '這個檢查日期之前沒有這台靜電計的校正紀錄';
    if (rep.chamber && !ck) tip.chamber = '這個檢查日期之前沒有這支游離腔的 NK 校正紀錄';
    if (ok(T) && (T < 10 || T > 35)) tip.T = '溫度不太對，請確認';
    if (ok(P) && (P < 700 || P > 800)) tip.P = '氣壓不太對，請確認單位';

    /* A3-19 ~ 21 */
    ISO.forEach(([k, t, lim]) => {
      const s = String(rep.iso[k]).trim(), v = num(less(s)); o['iso.' + k] = s ? `${/[<＜≤]/.test(s) ? '<' : ''}${ok(v) ? v.toFixed(Math.max(1, dec(less(s)))) : less(s)} mm` : '';
      if (ok(v) && v > lim) no('y1', 'iso.' + k, `${t}直徑 ${less(s)} mm（容許值 ${lim} mm）`);
    });
    /* A3-22 / A3-24 */
    [['area', 'A3-22 區域監測器'], ['lock', 'A3-24 安全連鎖']].forEach(([k, t]) => { o[k] = { Y: 'ok', N: '不正常' }[rep[k]] || ''; if (rep[k] === 'N') no('y2', k, `${t}功能不正常`); });
    /* A3-23 治療床位移：差值 = 讀值 −（起點 + 位移），單位 cm */
    const cm = []; let full = true;
    Object.keys(AX).forEach(a => { o[`ct.${a}.o`] = raw(rep.ct[a].o); AX[a].forEach((s, i) => {
      const d = num(rep.ct[a].v[i]) - (num(rep.ct[a].o) + s); o[`ct.${a}.v.${i}`] = raw(rep.ct[a].v[i]); o[`cd.${a}.${i}`] = trim(d); if (!ok(d)) { full = false; return; }
      cm.push(Math.abs(rnd(d * 10, 1)));
      if (Math.abs(rnd(d * 10, 1)) > 2) no('y3', `cd.${a}.${i}`, `A3-23 治療床 ${a} 移動 ${s} cm 相差 ${fix(d * 10, 1)} mm（容許值 2 mm）`);
    }); });
    o.cmax = cm.length ? fix(Math.max(...cm), 1) : ''; o.couch = fail.y3 ? '不合格' : full ? 'ok' : '';

    /* A3-25 照野因子的 SAD 90 重測：30*30 假體不夠大、散射不完整，SAD 100 超出時改看這裡。SAD 90 有自己的 Reference（s9_），不跟 SAD 100 的比 */
    const again = [], e90 = {}, by90 = [], ask90 = [];
    PH.forEach(e => {
      const a = num(rep.rt[e].a), b = num(rep.rt[e].b), q = b / a, er = (q - Bn('s9_' + e)) * 100; o['rtr.' + e] = fix(q, 3); o['rte.' + e] = fix(er, 2); e90[e] = ok(er) ? er : NaN;
      if (ok(q)) again.push([e, `SAD 90cm 10*10, ${raw(rep.rt[e].a)}nC    30*30, ${raw(rep.rt[e].b)}nC, Ratio =${fix(q, 5)}, Reference= ${B('s9_' + e)}, Error= ${fix(er, 3)}`]);
    });

    /* A3-25 照野因子、A3-26 電子錐因子 */
    const factor = (sec, name, es, ks, zero, src, pre) => es.forEach(e => {
      const z = num(rep[zero][e]); o[`${zero}.${e}`] = fix(z, 2);
      ks.forEach(k => {
        const v = num(rep[src][e][k]), q = v / z, er = (q - Bn(`${pre}_${e}_${k}`)) * 100, id = `${src}e.${e}.${k}`, r = src === 's' && k === '30' && o['rte.' + e] ? `，SAD 90 重測 ${o['rte.' + e]}%` : '';
        o[`${src}.${e}.${k}`] = asis(rep[src][e][k], 2); o[`${src}r.${e}.${k}`] = fix(q, 3); o[id] = fix(er, 2);
        if (src === 's' && k === '30' && over(er)) {
          if (!ok(e90[e])) { ask90.push(e); tip['ask90.' + e] = '30*30 超出 2%，請補量 SAD 90'; return; }
          tip['by90.' + e] = `30*30 以 SAD 90 判定：${o['rte.' + e]}`; if (!over(e90[e])) { by90.push(e); return; } bad['rte.' + e] = 1;
        }
        if (over(er)) no(sec, id, `${name} ${e} ${k}*${k} 誤差 ${fix(er, 2)}%（容許值 2%${r}）`);
      });
    });
    factor('y4', 'A3-25 照野因子', PH, FS, 's0', 's', 'sf');
    const line = again.length === 1 && again[0][0] === '6X' ? [again[0][1]] : again.map(([e, t]) => `${e}  ${t}`);   // 只有 6X 就跟原表單一樣不寫能量
    if (by90.length) line.push('30*30 因假體尺寸不足，以 SAD 90 cm 量測，與相同假體之 Pinnacle 計算值比較'); ['rt', 'rt2', 'rt3'].forEach((k, i) => { o[k] = line[i] || ''; });
    factor('y5', 'A3-26 電子錐因子', EL, CONE, 'k0', 'k', 'kf');

    /* A3-27：光子看比值，電子看 R80 深度 */
    PH.forEach(e => {
      const v = num(rep.q[e]), er = (v - Bn('q_' + e)) * 100; o['q.' + e] = raw(rep.q[e]); o['qe.' + e] = fix(er, 2);
      if (ok(v) && v > 1.5) tip.q = '光子請填小數，例如 0.6772';
      if (over(er)) no('y6', 'qe.' + e, `A3-27 ${e} 誤差 ${fix(er, 2)}%（容許值 2%）`);
    });
    EL.forEach(e => {
      const er = num(rep.r80[e]) - Bn('rd_' + e); o['r80.' + e] = asis(rep.r80[e], 2); o['re.' + e] = fix(er, 2);
      if (over(er)) no('y6', 're.' + e, `A3-27 ${e} R80 相差 ${fix(er, 2)} mm（容許值 2 mm）`);
    });

    /* A3-28 穿透因子 */
    PH.forEach(e => {
      const q = num(rep.ty[e]) / V('tn.' + e), er = (q - Bn('tf_' + e)) * 100; o['ty.' + e] = asis(rep.ty[e], 2); o['tn.' + e] = asis(val(rep, 'tn.' + e), 2); o['tf.' + e] = fix(q, 3); o['te.' + e] = fix(er, 2);
      if (over(er)) no('y10', 'te.' + e, `A3-28 ${e} 穿透因子誤差 ${fix(er, 2)}%（容許值 2%）`);
    });
    /* A3-29 楔形濾器 */
    PH.forEach(e => { o['w0.' + e] = asis(val(rep, 'w0.' + e), 2); WF.forEach(f => {
      const q = num(rep.w[e][f]) / V('w0.' + e), er = (q - Bn(`wf_${e}_${f}`)) * 100, id = `we.${e}.${f}`; o[`w.${e}.${f}`] = raw(rep.w[e][f]); o[`wr.${e}.${f}`] = fix(q, 3); o[id] = sgn(er, 2);
      if (over(er)) no('y11', id, `A3-29 ${e} ${f}*${f} 楔形因子誤差 ${sgn(er, 2)}%（容許值 2%）`);
    }); });

    /* A3-30 線性：以 100 MU 為 1。表單上 10X 50 MU 那格印三位小數 */
    PH.forEach(e => MU.forEach((mu, i) => {
      const v = V(`lin.${e}.${i}`), q = v / V(`lin.${e}.2`), er = (q - mu / 100) * 100;
      o[`m.${e}.${i}`] = fix(v, v >= 10 ? 2 : 3); o[`mr.${e}.${i}`] = fix(q, e === '10X' && i === 1 ? 3 : 1); o[`mr3.${e}.${i}`] = fix(q, 3); o[`me.${e}.${i}`] = fix(er, 1); o[`me2.${e}.${i}`] = fix(er, 2);
      if (over(er)) no('y7', `me2.${e}.${i}`, `A3-30 ${e} ${mu} MU 誤差 ${fix(er, 2)}%（容許值 2%）`);
    }));

    /* A3-31 穿透率：不可超過參考值 0.5% */
    PH.forEach(e => {
      const t = rep.tr[e];
      ['a', 'b'].forEach((k, i) => {
        const p = num(t[k]) / num(t.o) * 100, er = p - Bn(`t${k}_${e}`), h = o[`b.t${k}_${e}`]; o[`tr${k}.${e}`] = ok(p) ? fix(p, 2) + '%' : ''; o[`e${k}.${e}`] = ok(er) ? fix(er, 3) + '%' : ''; o[`p.t${k}_${e}`] = h ? h + '%' : '';
        if (ok(er) && rnd(er, 3) > 0.5) no('y8', `e${k}.${e}`, `A3-31 ${e} 葉片穿透率 X${i + 1} 比參考值高 ${fix(er, 3)}%（容許值 0.5%）`);
      });
    });

    /* A3-32 再現性：第二次 − 第一次 */
    RF.forEach(f => { rep.rep[f].forEach((v, i) => { o[`rp.${f}.${i}`] = raw(v); }); [0, 1].forEach(i => {
      const d = num(rep.rep[f][i + 2]) - num(rep.rep[f][i]); o[`rd.${f}.${i}`] = trim(d);
      if (ok(d) && Math.abs(rnd(d, 2)) > 1) no('y9', `rd.${f}.${i}`, `A3-32 ${f}*${f} X${i + 1} 兩次相差 ${trim(d)} mm（容許值 1 mm）`);
    }); });

    const n = need(rep); ask90.forEach(e => { ['a', 'b'].forEach(k => { if (!(num(rep.rt[e][k]) > 0)) n.y4.push(`rt.${e}.${k}`); }); n.y4.all += 2; });
    const r = L2.judge(SEC, n, fail, s => s === 'y0' && (tip.meter || tip.chamber));
    const auto = L2.words(ask90.length ? `A3-25 照野因子 ${ask90.map(e => `${e} 30*30 誤差 ${o[`se.${e}.30`]}%`).join('、')}，待補量 SAD 90 cm 判定。` : '本次年度QA項目均在容許值內。', r, fails, L2.changes(ctx.own || ctx.base, rep.id, BASE), Tune.text(rep, o));
    return { o, bad, tip, st: r.st, need: n, left: r.left, total: r.total, fails, info, auto, note: rep.note === null || rep.note === undefined ? auto : rep.note };
  }

  root.L2Y = { E, PH, EL, FS, CONE, WF, MU, RF, ISO, AX, SEC, TABS, BASE, SAME, blank, run, need, pull };
  if (typeof module !== 'undefined') module.exports = root.L2Y;
})(typeof window !== 'undefined' ? window : globalThis);
