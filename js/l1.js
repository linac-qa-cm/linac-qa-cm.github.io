/* L1 月報（TG-51）：把輸入值算成要顯示、要印的文字，並判定每一項合不合格。畫面和 PDF 都用同一份結果。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), L2 = root.L2 || require('./l2.js'), Tune = root.Tune || require('./tune.js');
  const { num, ok, rnd, fix, avg } = C;

  const E = ['6X', '10X', '6FFF', '6E', '9E'], PH = ['6X', '10X', '6FFF'], EL = ['6E', '9E'], LF = ['6X', '10X'];
  const FE = ['6X', '10X', '6FFF', '8FFF', '6E', '9E'];                 // 8FFF 是 6FFF 在 8 cm 處那一列
  const JAW = ['X1', 'X2', 'Y1', 'Y2'], FS = ['5', '10', '20', '30'], ANG = [0, 90, 180, 270], GA = ['90', '270'];
  const LEAF = ['LeafPosition 5c', 'Leaf Pos A -10', 'Leaf Pos B -10', 'Leaf Pos 15cm'];
  const FLAT = L2.FLAT, flat = e => FLAT.filter(([k]) => e !== '8FFF' || k[0] === 'f');
  const nameOf = (e, t) => (e === '8FFF' ? `6FFF 8 cm ${t}` : e === '6FFF' && /平坦/.test(t) ? `6FFF 3 cm ${t}` : `${e} ${t}`);

  const SEC = [
    ['a1', 'A2-1 / A2-4', '輸出劑量'], ['a2', 'A2-2 / A2-3', '安全連鎖'], ['a5', 'A2-5', '光子 PDD'], ['a6', 'A2-6', '電子 PDD'],
    ['a7', 'A2-7 ~ 10', '平坦性、對稱性'], ['a11', 'A2-11', '光照野'], ['a12', 'A2-12', '角度'], ['a13', 'A2-13', '十字線'],
    ['a14', 'A2-14 / 15', '照野指示器'], ['a18', 'A3-18', '葉片位置'], ['a17', 'A2-17', '葉片速度']
  ];

  const TABS = [['劑量', ['a1', 'a5', 'a6'], '劑量'], ['平坦對稱', ['a7'], '平坦'], ['機械安全', ['a2', 'a13', 'a11', 'a14', 'a12'], '機械'], ['葉片', ['a18', 'a17'], '葉片'], ['總評', [], '總評'], ['歷次', [], '歷次']];

  // 基準值清單：鍵 → [名稱, 小數位（null 表示照填的印）]
  const BASE = {};
  PH.forEach(e => { BASE['dd_' + e] = [`L1 ${e} %dd(10)x`, 1]; BASE['pion_' + e] = [`L1 ${e} Pion`, 4]; BASE['ppol_' + e] = [`L1 ${e} Ppol`, 4]; BASE['sw_' + e] = [`L1 ${e} 固態水修正`, 4]; });
  EL.forEach(e => {
    BASE['i50_' + e] = [`L1 ${e} I50 (cm)`, 2]; BASE['kecal_' + e] = [`L1 ${e} kecal`, 3]; BASE['pgr_' + e] = [`L1 ${e} PQgr`, 4]; BASE['pion_' + e] = [`L1 ${e} Pion`, 4];
    BASE['ppol_' + e] = [`L1 ${e} Ppol`, 4]; BASE['sw_' + e] = [`L1 ${e} 固態水修正`, 4];
  });
  PH.forEach(e => { BASE['tpr_' + e] = [`A2-1 ${e} TPR(I5/I10)`, 3]; BASE['ir_' + e] = [`A2-5 ${e} TPR(I15/I10)`, 3]; BASE['tref_' + e] = [`A2-5 ${e} 參考值 TPR15/5`, 3]; });
  EL.forEach(e => { BASE['d80_' + e] = [`A2-6 ${e} d80 深度 (mm)`, 0]; BASE['r80_' + e] = [`A2-6 ${e} 參考值`, 4]; });
  FE.forEach(e => flat(e).forEach(([k, t]) => { BASE[`${k}_${e}`] = [`A2-7 ${nameOf(e, t)} 參考值`, /FFF/.test(e) && k[0] === 'f' ? null : 2]; }));
  E.forEach(e => { BASE['od_' + e] = [`${e} 輸出劑量基準 (cGy)`, 2]; });      // 維修後、年度校驗後量到的輸出，只拿來比較
  BASE.flatdate = ['A2-7 基準值日期', null];
  BASE.mlcref = ['A2-17 參考速度 (cm/sec)', null];

  function blank(id, date) {
    const three = () => ['', '', ''], four = () => ['', '', '', ''], by = (ks, f) => Object.fromEntries(ks.map(k => [k, f(k)]));
    return {
      id, m: 'L1', date, insp: '', rev: '', meter: '', chamber: '', T: '', P: '', Pu: 'mmHg',
      r: by(E, three), stop: '', lock: '', i5: by(PH, three), d80: by(EL, three), d80x: by(EL, () => ({ d: '', r: '' })),
      fs: by(FE, e => Object.fromEntries(flat(e).map(([k]) => [k, '']))), lf: by(LF, () => ({ X: '', Y: '' })), lfm: '',
      g: four(), c: ['', '', 'x', ''], cross: '', fsz: by(FS, four), leaf: four(), dr: by(GA, () => ''), same: {}, note: null
    };
  }

  // 最大誤差沒填：四個 X、Y 裡離 10 cm 最多的，換成 mm；單位不對（差超過 2 cm）就不算
  function lfAuto(rep) {
    const d = LF.flatMap(e => ['X', 'Y'].map(k => Math.abs(num(rep.lf[e][k]) - 10)));
    return d.every(x => ok(x) && x <= 2) ? rnd(Math.max(...d) * 10, 2) : NaN;
  }

  function need(rep) {
    const n = {}, get = p => p.split('.').reduce((a, k) => (a === undefined || a === null ? a : a[k]), rep);
    const put = (s, ps) => { n[s] = ps.filter(p => String(get(p) ?? '').trim() === ''); n[s].all = ps.length; };
    put('a1', ['date', 'meter', 'chamber', 'T', 'P', ...E.flatMap(e => [0, 1, 2].map(i => `r.${e}.${i}`))]);
    put('a2', ['stop', 'lock']);
    put('a5', PH.flatMap(e => [0, 1, 2].map(i => `i5.${e}.${i}`)));
    put('a6', EL.flatMap(e => [0, 1, 2].map(i => `d80.${e}.${i}`)));
    put('a7', FE.flatMap(e => flat(e).map(([k]) => `fs.${e}.${k}`)));
    put('a11', LF.flatMap(e => ['X', 'Y'].map(a => `lf.${e}.${a}`))); if (!n.a11.length && !ok(lfAuto(rep)) && String(rep.lfm ?? '').trim() === '') n.a11.push('lfm');
    put('a12', ['g', 'c'].flatMap(a => [0, 1, 2, 3].map(i => `${a}.${i}`)));
    if (rep.c[2] === 'x') n.a12.all -= 1;                                // 180 度預設 x，不算已填
    put('a13', ['cross']);
    put('a14', FS.flatMap(f => [0, 1, 2, 3].map(i => `fsz.${f}.${i}`)));
    put('a18', [0, 1, 2, 3].map(i => `leaf.${i}`));
    put('a17', GA.map(g => `dr.${g}`));
    return n;
  }

  /* ctx = { cals: 校正紀錄, base: 基準值文件 } */
  function run(rep, ctx) {
    const o = {}, bad = {}, tip = {}, fails = [], fail = {}, info = {};
    const B = k => { const h = C.base(ctx.base, k, rep.date); return h ? h.v : ''; }, Bn = k => num(B(k));
    Object.keys(BASE).forEach(k => { const d = BASE[k][1]; o['b.' + k] = d === null ? String(B(k)) : ok(Bn(k)) ? (d ? fix(Bn(k), d) : String(B(k))) : ''; });
    E.forEach(e => { o['b.sw_' + e] = fix(Bn('sw_' + e), 3); });         // 表單上印三位、兩位
    PH.forEach(e => { o['b.ir_' + e] = fix(Bn('ir_' + e), 2); });
    const no = (sec, key, text) => { bad[key] = 1; fail[sec] = 1; fails.push(text); };

    /* A2-1 / A2-4 輸出劑量 */
    const me = C.pick(ctx.cals, rep.meter, 'pelec', rep.date), ck = C.pick(ctx.cals, rep.chamber, 'ndw', rep.date);
    const pe = me ? num(me.v) : NaN, own = num(rep.nd), nd = ok(own) ? own : ck ? num(ck.v) : NaN, T = num(rep.T), P = C.mmHg(rep.P, rep.Pu), c = C.ctp(T, P);
    info.meter = me; info.chamber = ok(own) ? { q: 'ndw', v: own, date: '當時報告用的' } : ck;
    o.pelec = fix(pe, 4); o.ndw = fix(nd, 3); o.ctp = fix(c, 4); o.T = ok(T) ? T.toFixed(Math.max(1, dec(rep.T))) : ''; o.P = fix(P, 2);
    if (rep.meter && !me) tip.meter = '這個檢查日期之前沒有這台靜電計的校正紀錄';
    if (rep.chamber && !ck && !ok(own)) tip.chamber = '這個檢查日期之前沒有這支游離腔的 ND,W 校正紀錄';
    if (ok(T) && (T < 10 || T > 35)) tip.T = '溫度不太對，請確認';
    if (ok(P) && (P < 700 || P > 800)) tip.P = '氣壓不太對，請確認單位';
    const a = {};
    E.forEach(e => {
      const x = /E$/.test(e), b = k => Bn(`${k}_${e}`);
      const cf = x ? C.cf51e(nd, b('i50'), b('kecal'), b('pgr'), b('ppol'), b('pion')) : C.cf51(nd, b('dd'), b('pion'), b('ppol'));
      a[e] = avg(rep.r[e]);
      const d = C.dose51(a[e], c, pe, cf, b('sw')) / (x ? 1 : b('tpr')), er = d - 100;
      o['avg.' + e] = fix(a[e], 2); o['cf.' + e] = fix(cf, 3); o['dose.' + e] = fix(d, 2); o['err.' + e] = ok(er) ? fix(er, 2) + '%' : ''; o['odd.' + e] = C.sgn((d / Bn('od_' + e) - 1) * 100, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('a1', 'err.' + e, `${x ? 'A2-4' : 'A2-1'} ${e} 輸出劑量誤差 ${fix(er, 2)}%（容許值 ±2%）`);
    });

    /* A2-2 / A2-3 */
    if (rep.stop === 'N') no('a2', 'stop', 'A2-2 緊急關閉按鈕功能不正常');
    if (rep.lock === 'N') no('a2', 'lock', 'A2-3 楔形濾器、電子錐連鎖裝置功能不正常');

    /* A2-5 光子 TPR15/5：誤差照表單寫法，實測 − 參考 */
    PH.forEach(e => {
      const m5 = avg(rep.i5[e]), t = a[e] * Bn('ir_' + e) / m5, er = (t - Bn('tref_' + e)) * 100;
      o['i5a.' + e] = fix(m5, 2); o['tm.' + e] = fix(t, 3); o['raw.tm.' + e] = fix(t, 4); o['te.' + e] = ok(er) ? fix(er, 2) + '%' : '';
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('a5', 'te.' + e, `A2-5 ${e} 誤差 ${fix(er, 2)}%（容許值 ±2%）`);
    });

    /* A2-6 電子 PDD：規則與 L2 相同 */
    info.x = {};
    EL.forEach(e => {
      const x = rep.d80x[e], d1 = Bn('d80_' + e), q = C.d80(d1, Bn('r80_' + e), avg(rep.d80[e]), a[e], num(x.d), num(x.r)), f2 = v => fix(v, 2);
      const j = (u, w) => (q.two ? `${u} / ${w}` : u), mm = e === '6E' ? 'mm' : ' mm';
      o['dd.' + e] = ok(d1) ? j(d1 + mm, num(x.d) + mm) : ''; o['da.' + e] = j(f2(q.m1), f2(q.m2)); o['dr.' + e] = j(fix(q.q1, 4), fix(q.q2, 4)); o['de.' + e] = j(f2(q.e1), f2(q.e2));
      o['da1.' + e] = f2(q.m1); o['dr1.' + e] = fix(q.q1, 4); o['de1.' + e] = f2(q.e1); o['dr2.' + e] = q.two ? fix(q.q2, 4) : ''; o['de2.' + e] = q.two ? f2(q.e2) : '';
      o['stk80.' + e] = ok(d1) ? String(rnd(d1 / 10, 2)) : '';
      info.x[e] = q.over || x.d !== '' || x.r !== '';
      if (q.tip) tip['x.' + e] = q.tip;
      if (q.state === 'wait') fail.a6x = 1;
      if (q.state === 'bad') no('a6', 'de.' + e, `A2-6 ${e} 誤差 ${f2(q.e1)}%、${num(x.d)} mm 處 ${f2(q.e2)}%（容許值 ±2% 或 ±2 mm）`);
    });

    /* A2-7 ~ A2-10 平坦性、對稱性 */
    FE.forEach(e => flat(e).forEach(([k, t]) => {
      const m = num(rep.fs[e][k]), er = m - Bn(`${k}_${e}`), lim = !/E$/.test(e) && k[0] === 'f' ? 2 : 3;
      o[`fm.${e}.${k}`] = fix(m, 2); o[`fe.${e}.${k}`] = fix(er, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) > lim) no('a7', `fe.${e}.${k}`, `A2-7~10 ${nameOf(e, t)} 誤差 ${fix(er, 2)}%（容許值 ±${lim}%）`);
    }));

    /* A2-11 光照野與輻射照野：表格填照野總寬 (cm)，最大誤差是單邊相差 (mm) */
    LF.forEach(e => ['X', 'Y'].forEach(k => {
      const v = num(rep.lf[e][k]); o[`lf.${e}.${k}`] = fix(v, 2);
      if (ok(v) && Math.abs(v - 10) > 2) tip.lf = '照野寬度的單位是 cm，例如 10.03';
    }));
    const lm = String(rep.lfm ?? '').trim() === '' ? lfAuto(rep) : Math.abs(num(rep.lfm)); o.lfmax = fix(lm, 2);
    if (ok(lm) && rnd(lm, 2) > 2) no('a11', 'lfm', `A2-11 光照野與輻射照野最大誤差 ${fix(lm, 2)} mm（容許值 ±2 mm）`);

    /* A2-12 角度 */
    ['g', 'c'].forEach(w => ANG.forEach((an, i) => {
      const v = num(rep[w][i]), er = ((v - an + 540) % 360) - 180; o[`${w}.${i}`] = ok(v) ? fix(v, 2) : String(rep[w][i]).trim();
      if (ok(er) && Math.abs(rnd(er, 2)) >= 0.5) no('a12', `${w}.${i}`, `A2-12 ${w === 'g' ? 'Gantry' : 'Collimator'} ${an} 度相差 ${fix(er, 2)} 度（容許值小於 0.5 度）`);
    }));

    /* A2-13 十字線：表單上已經印了 < 和 mm */
    const less = s => String(s).replace(/[<＜≤]/g, '').replace(/mm/i, '').trim(), cr = num(less(rep.cross));
    o.cross = ok(cr) ? cr.toFixed(Math.max(1, dec(less(rep.cross)))) : less(rep.cross);
    if (ok(cr) && cr > 2) no('a13', 'cross', `A2-13 十字線旋轉直徑 ${o.cross} mm（容許值 2 mm）`);

    /* A2-14 / A2-15 照野指示器 */
    FS.forEach(f => {
      const v = rep.fsz[f].map(num), L = Math.max(2, f * 0.1);
      v.forEach((x, i) => {
        o[`fsz.${f}.${i}`] = ok(x) ? x.toFixed(Math.max(1, dec(rep.fsz[f][i]))) : ''; if (!ok(x)) return;
        const er = rnd(x - f * 5, 1);
        if (Math.abs(er) > L) no('a14', `fsz.${f}.${i}`, `A2-14 / A2-15 ${f}×${f} ${JAW[i]} 相差 ${fix(er, 1)} mm（容許值 ±${L} mm）`);
      });
      o[`fsz.${f}.X`] = fix(v[0] + v[1], 1); o[`fsz.${f}.Y`] = fix(v[2] + v[3], 1);
    });

    /* A3-18 葉片位置 */
    LEAF.forEach((t, i) => {
      const s = String(rep.leaf[i]).replace(/mm/i, '').trim(), v = num(less(s)), lt = /[<＜≤]/.test(s);
      o['leaf.' + i] = s ? `${lt ? '< ' : ''}${less(s)} mm` : '';
      if (ok(v) && v > 1) no('a18', 'leaf.' + i, `A3-18 ${t} 相差 ${less(s)} mm（容許值 1 mm）`);
    });

    /* A2-17 葉片速度：42 cm ÷（112 MU ÷ 劑量率）；差異 = 實測 − 參考 */
    GA.forEach(g => {
      const r = num(rep.dr[g]), v = 42 / (112 / r) / 60, er = v - Bn('mlcref');
      o['dr.' + g] = ok(r) ? r.toFixed(Math.max(1, dec(rep.dr[g]))) : ''; o['v.' + g] = tail(v); o['vd.' + g] = tail(er);
      if (ok(er) && Math.abs(rnd(er, 3)) > 0.5) no('a17', 'vd.' + g, `A2-17 G${g} 速度相差 ${fix(er, 3)} cm/sec（容許值 0.5 cm/sec）`);
    });

    const n = need(rep), r = L2.judge(SEC, n, fail, s => (s === 'a1' && (tip.meter || tip.chamber)) || (s === 'a6' && fail.a6x));
    const auto = [L2.words('結果均符合標準。', r, fails, L2.changes(ctx.base, rep.id, BASE, ctx.since, rep.date), Tune.text(rep, o)), L2.twice(rep, [['r', '輸出劑量', E], ['i5', 'A2-5', PH], ['d80', 'A2-6', EL]])].filter(Boolean).join('\n');
    return { o, bad, tip, st: r.st, need: n, left: r.left, total: r.total, fails, info, auto, note: rep.note === null || rep.note === undefined ? auto : rep.note };
  }
  const dec = s => (String(s).trim().split('.')[1] || '').length;
  const tail = v => (ok(v) ? String(rnd(v, 6)) : '');               // 去掉尾端的 0，跟表單一樣印到第六位

  root.L1M = { E, PH, EL, FE, LF, JAW, FS, ANG, GA, LEAF, FLAT, SEC, TABS, BASE, flat, nameOf, blank, run, need };
  if (typeof module !== 'undefined') module.exports = root.L1M;
})(typeof window !== 'undefined' ? window : globalThis);
