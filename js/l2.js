/* L2 月報：把輸入值算成要顯示、要印的文字，並判定每一項合不合格。畫面和 PDF 都用同一份結果。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), Tune = root.Tune || require('./tune.js');
  const { num, ok, rnd, fix, sgn, avg } = C;

  const E = ['6X', '10X', '6E', '9E', '12E'];
  const PH = ['6X', '10X'], EL = ['6E', '9E', '12E'];
  const JAW = ['X1', 'X2', 'Y1', 'Y2'];
  const FS = ['5', '10', '20', '30'], FS2 = ['10', '20'];
  const VK = ['90X1', '90X2', '270X1', '270X2'];
  const ANG = [0, 90, 180, 270];
  const FLAT = [['fx', '平坦性 X'], ['fy', '平坦性 Y'], ['sx', '對稱性 X'], ['sy', '對稱性 Y']];

  // 章節：畫面導覽、狀態燈和 PDF 都照這個順序
  const SEC = [
    ['a1', 'A2-1 / A2-4', '輸出劑量'], ['a2', 'A2-2 / A2-3', '安全連鎖'], ['a5', 'A2-5', '光子 PDD'], ['a6', 'A2-6', '電子 PDD'],
    ['a7', 'A2-7 ~ 10', '平坦性、對稱性'], ['a11', 'A2-11', '光照野'], ['a12', 'A2-12', '角度'], ['a13', 'A2-13', '十字線'],
    ['a14', 'A2-14 / 15', '照野指示器'], ['a16', 'A2-16', 'MLC 與遮檔器'], ['a17', 'A2-17', '葉片速度'], ['a18', 'A2-18', '葉片位置']
  ];

  // 畫面分頁：每一頁放哪幾節
  const TABS = [['劑量', ['a1', 'a5', 'a6'], '劑量'], ['平坦對稱', ['a7'], '平坦'], ['機械安全', ['a2', 'a13', 'a11', 'a14', 'a12'], '機械'], ['葉片', ['a16', 'a18', 'a17'], '葉片'], ['總評', [], '總評'], ['歷次', [], '歷次']];
  const ADD15 = ['C+D+E+F+G', '4+3+3+2+2 cm'];                      // 15 cm 的疊法，照原表單

  // 基準值清單：鍵 → [名稱, 小數位（null 表示文字）]
  const BASE = {};
  E.forEach(e => { BASE['c_' + e] = [`A2-1 ${e} ${/X/.test(e) ? 'Cλ' : 'CE'}`, 3]; });
  E.forEach(e => { BASE['dep_' + e] = [`A2-1 ${e} 量測深度 (mm)`, 0]; });
  E.forEach(e => { BASE['add_' + e] = [`A2-1 ${e} 加板 Add (mm)`, null]; });
  PH.forEach(e => { BASE['pdd_' + e] = [`A2-5 ${e} 參考值`, 2]; });
  EL.forEach(e => { BASE['d80_' + e] = [`A2-6 ${e} d80 深度 (mm)`, 0]; });
  EL.forEach(e => { BASE['plate_' + e] = [`A2-6 ${e} d80 加板代號`, null]; });
  EL.forEach(e => { BASE['r80_' + e] = [`A2-6 ${e} 參考值`, 4]; });
  E.forEach(e => { BASE['od_' + e] = [`${e} 輸出劑量基準 (cGy)`, 2]; });      // 維修後、年度校驗後量到的輸出，只拿來比較
  E.forEach(e => FLAT.forEach(([k, t]) => { BASE[k + '_' + e] = [`A2-7 ${e} ${t} 參考值`, 2]; }));
  VK.forEach(k => { BASE['v_' + k] = [`A2-17 G${k.slice(0, -2)} ${k.slice(-2)} 參考速度 (cm/sec)`, 3]; });

  /* 2026 年的舊月報：當時 PDF 印的 Ngas，照那個數字算，結果才會跟交出去的一樣。
     只認這幾份，而且游離腔沒改過；其他月報（包括新的）都由校正紀錄的 NK 換算。 */
  const PRINTED = Object.fromEntries([['01', 4.730], ['02', 4.730], ['03', 4.730], ['04', 4.730], ['05', 4.748], ['06', 4.748], ['07', 4.748], ['08', 4.748], ['09', 4.748], ['10', 4.743, '1139'], ['11', 4.748], ['12', 4.748]].map(([m, v, sn]) => ['L2-2026' + m, { v, sn: sn || '10897', ym: '2026-' + m }]));
  const printed = rep => { const p = PRINTED[rep.id]; return p && p.sn === rep.chamber && String(rep.date).slice(0, 7) === p.ym ? p.v : NaN; };

  function blank(id, date) {
    const three = () => ['', '', ''], four = () => ['', '', '', ''], two = () => ['', ''];
    const by = (ks, f) => Object.fromEntries(ks.map(k => [k, f()]));
    return {
      id, m: 'L2', date, insp: '', rev: '', meter: '', chamber: '', T: '', P: '', Pu: 'mmHg',
      r: by(E, three), stop: '', lock: '', p15: by(PH, three), d80: by(EL, three), d80x: by(EL, () => ({ d: '', r: '' })),
      fs: by(E, () => ({ fx: '', fy: '', sx: '', sy: '' })),
      lf: by(PH, () => Object.fromEntries(['L', 'R', 'D'].flatMap(s => JAW.map(j => [s + j, ''])))),
      g: four(), c: four(), cross: '', fsz: by(FS, four), mlc: by(FS2, two), jaw: by(FS2, two),
      v: by(VK, () => ({ t: four(), v: '' })), ga: '0', leaf: by(FS2, two), same: {}, note: null
    };
  }

  // 每一節需要填的欄位，用來算「還有幾格沒填」
  function need(rep) {
    const n = {};
    const get = p => p.split('.').reduce((a, k) => (a === undefined || a === null ? a : a[k]), rep);
    const put = (s, ps) => { n[s] = ps.filter(p => String(get(p) ?? '').trim() === ''); n[s].all = ps.length; };
    put('a1', ['date', 'meter', 'chamber', 'T', 'P', ...E.flatMap(e => [0, 1, 2].map(i => `r.${e}.${i}`))]);
    put('a2', ['stop', 'lock']);
    put('a5', PH.flatMap(e => [0, 1, 2].map(i => `p15.${e}.${i}`)));
    put('a6', EL.flatMap(e => [0, 1, 2].map(i => `d80.${e}.${i}`)));
    put('a7', E.flatMap(e => FLAT.map(([k]) => `fs.${e}.${k}`)));
    put('a11', PH.flatMap(e => ['L', 'R'].flatMap(s => JAW.map(j => `lf.${e}.${s}${j}`))));
    put('a12', ['g', 'c'].flatMap(a => [0, 1, 2, 3].map(i => `${a}.${i}`)));
    put('a13', ['cross']);
    put('a14', FS.flatMap(f => [0, 1, 2, 3].map(i => `fsz.${f}.${i}`)));
    put('a16', ['mlc', 'jaw'].flatMap(a => FS2.flatMap(f => [0, 1].map(i => `${a}.${f}.${i}`))));
    put('a17', []);
    n.a17 = VK.filter(k => !ok(speed(rep.v[k]))).flatMap(k => [0, 1, 2, 3].filter((i, _, l, t = rep.v[k].t.map(num)) => !ok(t[i]) || (i % 2 && t[i] === t[i - 1])).map(i => `v.${k}.t.${i}`)); n.a17.all = 16;
    put('a18', FS2.flatMap(f => [0, 1].map(i => `leaf.${f}.${i}`)));
    return n;
  }

  // 葉片速度：25 cm ÷ |結束 − 初始|，初始和結束填反也一樣，正向與逆向平均；兩個秒數相同算不出來，算還沒填；舊報告只留了速度的，就用那個速度
  function speed(x) {
    const d = num(x.v), t = x.t.map(num); if (!t.every(ok)) return ok(d) && x.t.every(s => String(s).trim() === '') ? d : NaN;
    const a = Math.abs(t[1] - t[0]), b = Math.abs(t[3] - t[2]);
    return a > 0 && b > 0 ? (25 / a + 25 / b) / 2 : NaN;
  }

  // 光子 PDD 參考值：以前填兩位就印兩位；月報重做的多一位，跟上面的 ratio 對得起來
  const digit = (k, v, d) => (/^pdd_/.test(k) && (String(v).split('.')[1] || '').length > 2 ? 3 : d);

  /* ctx = { cals: 校正紀錄, base: 基準值文件 } */
  function run(rep, ctx) {
    const o = {}, bad = {}, tip = {}, fails = [], fail = {}, info = {};
    const B = k => { const h = C.base(ctx.base, k, rep.date); return h ? h.v : ''; };
    const Bn = k => num(B(k));
    Object.keys(BASE).forEach(k => { const d = BASE[k][1]; o['b.' + k] = d === null ? String(B(k)) : (ok(Bn(k)) ? (d ? fix(Bn(k), digit(k, B(k), d)) : String(B(k))) : ''); });
    EL.forEach(e => { o['raw.r80_' + e] = String(B('r80_' + e)); }); VK.forEach(k => { o['raw.v_' + k] = String(B('v_' + k)); });   // 表單上照填的位數印
    const no = (sec, key, text) => { bad[key] = 1; fail[sec] = 1; fails.push(text); };

    /* A2-1 / A2-4 輸出劑量 */
    const me = C.pick(ctx.cals, rep.meter, 'pelec', rep.date), ck = C.pick(ctx.cals, rep.chamber, 'nk', rep.date);
    const own = printed(rep), pe = me ? num(me.v) : NaN, ng = ok(own) ? own : ck ? rnd(C.ngas(num(ck.v), num(ck.aion)), 3) : NaN;
    const T = num(rep.T), P = C.mmHg(rep.P, rep.Pu), c = C.ctp(T, P);
    info.meter = me; info.chamber = ok(own) ? { ...ck, q: 'nk', v: own, sn: rep.chamber, date: '當時報告用的' } : ck;
    o.pelec = fix(pe, 4); o.ngas = fix(ng, 3); o.ctp = fix(c, 4);
    o.T = ok(T) ? String(T) : ''; o.P = ok(P) ? String(rnd(P, 2)) : '';
    if (rep.meter && !me) tip.meter = '這個檢查日期之前沒有這台靜電計的校正紀錄';
    if (rep.chamber && !ck && !ok(own)) tip.chamber = '這個檢查日期之前沒有這支游離腔的 NK 校正紀錄';
    if (ok(T) && (T < 10 || T > 35)) tip.T = '溫度不太對，請確認';
    if (ok(P) && (P < 700 || P > 800)) tip.P = '氣壓不太對，請確認單位';
    const a = {};
    E.forEach(e => {
      a[e] = avg(rep.r[e]); o['avg.' + e] = fix(a[e], 2);
      const d = C.dose21(a[e], c, pe, ng, Bn('c_' + e)), er = d - 100;
      o['dose.' + e] = fix(d, 2); o['mu.' + e] = fix(d / 100, 4); o['err.' + e] = sgn(er, 2); o['odd.' + e] = sgn((d / Bn('od_' + e) - 1) * 100, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('a1', 'err.' + e, `${/X/.test(e) ? 'A2-1' : 'A2-4'} ${e} 輸出劑量誤差 ${sgn(er, 2)}%（容許值 ±2%）`);
    });

    /* A2-2 / A2-3 */
    if (rep.stop === 'N') no('a2', 'stop', 'A2-2 緊急關閉按鈕功能不正常');
    if (rep.lock === 'N') no('a2', 'lock', 'A2-3 楔形濾器、電子錐連鎖裝置功能不正常');

    /* A2-5 光子 PDD */
    PH.forEach(e => {
      const b = avg(rep.p15[e]), q = b / a[e], er = (q - Bn('pdd_' + e)) * 100;
      o['p15a.' + e] = fix(b, 2); o['pr.' + e] = fix(q, 3); o['raw.pr.' + e] = fix(q, 4); o['pe.' + e] = sgn(er, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) > 2) no('a5', 'pe.' + e, `A2-5 ${e} 誤差 ${sgn(er, 2)}%（容許值 ±2%）`);
    });

    /* A2-6 電子 PDD：超過 2% 就在 2 mm 內另一個深度加測，兩個誤差一正一負即合格 */
    info.x = {};
    EL.forEach(e => {
      const x = rep.d80x[e], d1 = Bn('d80_' + e), d2 = num(x.d), q = C.d80(d1, Bn('r80_' + e), avg(rep.d80[e]), a[e], d2, num(x.r));
      const j = (u, w) => (q.two ? `${u} / ${w}` : u);
      o['dd.' + e] = ok(d1) ? `${d1}mm${B('plate_' + e)}${q.two ? `/${d2}mm` : ''}` : '';
      o['da.' + e] = j(fix(q.m1, 2), fix(q.m2, 2)); o['dr.' + e] = j(fix(q.q1, 4), fix(q.q2, 4)); o['de.' + e] = j(sgn(q.e1, 2), sgn(q.e2, 2));
      o['da1.' + e] = fix(q.m1, 2); o['dr1.' + e] = fix(q.q1, 4); o['de1.' + e] = sgn(q.e1, 2);
      o['dr2.' + e] = q.two ? fix(q.q2, 4) : ''; o['de2.' + e] = q.two ? sgn(q.e2, 2) : '';
      o['a80.' + e] = ok(d1) ? String(d1 - 10) : ''; o['x80.' + e] = ok(d2) ? String(d2 - 10) : '';   // 疊的厚度 = 深度 − 10 mm，跟表單上每一格 Add 的算法一樣
      info.x[e] = q.over || x.d !== '' || x.r !== '';
      if (q.tip) tip['x.' + e] = q.tip;
      if (q.state === 'wait') fail.a6x = 1;
      if (q.state === 'bad') no('a6', 'de.' + e, `A2-6 ${e} 誤差 ${sgn(q.e1, 2)}%、${d2} mm 處 ${sgn(q.e2, 2)}%（容許值 ±2% 或 ±2 mm）`);
    });

    /* A2-7 ~ A2-10 平坦性、對稱性 */
    E.forEach(e => FLAT.forEach(([k, t]) => {
      const m = num(rep.fs[e][k]), er = m - Bn(k + '_' + e), lim = /X/.test(e) && k[0] === 'f' ? 2 : 3;
      o[`fm.${e}.${k}`] = fix(m, 2); o[`fe.${e}.${k}`] = sgn(er, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) > lim) no('a7', `fe.${e}.${k}`, `A2-7~10 ${e} ${t} 誤差 ${sgn(er, 2)}%（容許值 ±${lim}%）`);
    }));

    /* A2-11 光照野與輻射照野：誤差 = 輻射 − 光照野；有光照野報告的 R−L 就用報告的 */
    let mx = [];
    PH.forEach(e => JAW.forEach(j => {
      const L = num(rep.lf[e]['L' + j]), R = num(rep.lf[e]['R' + j]), D = num(rep.lf[e]['D' + j]), er = ok(D) ? D : R - L;
      o[`lf.${e}.L${j}`] = fix(L, 2); o[`lf.${e}.R${j}`] = fix(R, 2);
      if (!ok(L) || !ok(R)) return;
      o[`ld.${e}.${j}`] = sgn(er, 2); mx.push([rnd(er, 2), `${e} ${j}`]);
      if (Math.abs(rnd(er, 2)) > 2) no('a11', `ld.${e}.${j}`, `A2-11 ${e} ${j} 相差 ${sgn(er, 2)} mm（容許值 ±2 mm）`);
    }));
    [o.lfmax, tip.lfmax] = most(mx, v => sgn(v, 2));

    /* A2-12 角度 */
    ['g', 'c'].forEach(w => ANG.forEach((an, i) => {
      const v = num(rep[w][i]), er = ((v - an + 540) % 360) - 180;
      o[`${w}.${i}`] = fix(v, 2);
      if (ok(er) && Math.abs(rnd(er, 2)) >= 0.5) no('a12', `${w}.${i}`, `A2-12 ${w === 'g' ? 'Gantry' : 'Collimator'} ${an} 度相差 ${sgn(er, 2)} 度（容許值小於 0.5 度）`);
    }));

    /* A2-13 十字線旋轉直徑 */
    const cr = num(String(rep.cross).replace(/[<＜≤]/g, ''));
    o.cross = String(rep.cross).trim() ? `${/[<＜≤]/.test(rep.cross) ? '< ' : ''}${ok(cr) ? cr.toFixed(1) : rep.cross} mm` : '';
    if (ok(cr) && cr > 2) no('a13', 'cross', `A2-13 十字線旋轉直徑 ${cr.toFixed(1)} mm（容許值 2 mm）`);

    /* A2-14 / 15、A2-16、A2-18：單邊讀數與標準值相差多少 */
    const grid = (sec, src, pre, sizes, lim, name) => {
      const list = [];
      sizes.forEach(f => {
        const v = src[f].map(num), half = f * 5, L = lim || Math.max(2, f * 0.1);
        v.forEach((x, i) => {
          o[`${pre}.${f}.${i}`] = fix(x, 1);
          if (!ok(x)) return;
          const er = rnd(x - half, 1); list.push([Math.abs(er), `${f}×${f} ${JAW[i]}`]);
          if (Math.abs(er) > L) no(sec, `${pre}.${f}.${i}`, `${name} ${f}×${f} ${JAW[i]} 相差 ${sgn(er, 1)} mm（容許值 ±${L} mm）`);
        });
        o[`${pre}.${f}.X`] = fix(v[0] + v[1], 1); if (v.length > 2) o[`${pre}.${f}.Y`] = fix(v[2] + v[3], 1);
      });
      [o[pre + '.max'], tip[pre + '.max']] = most(list, x => fix(x, 1));
    };
    grid('a14', rep.fsz, 'fsz', FS, 0, 'A2-14 / A2-15');
    grid('a16', rep.mlc, 'mlc', FS2, 2, 'A2-16 多葉準直儀');
    grid('a16', rep.jaw, 'jaw', FS2, 2, 'A2-16 備用輻射遮檔器');
    grid('a18', rep.leaf, 'leaf', FS2, 1, 'A2-18 葉片位置');

    /* A2-17 葉片速度：誤差照表單寫法，參考值 − 實測值 */
    VK.forEach(k => {
      const v = speed(rep.v[k]), er = Bn('v_' + k) - v;
      o['vm.' + k] = fix(v, 3); o['ve.' + k] = sgn(er, 3);
      if (ok(er) && Math.abs(rnd(er, 3)) > 0.5) no('a17', 've.' + k, `A2-17 G${k.slice(0, -2)} ${k.slice(-2)} 速度相差 ${sgn(er, 3)} cm/sec（容許值 0.5 cm/sec）`);
    });

    const n = need(rep), r = judge(SEC, n, fail, s => (s === 'a1' && (tip.meter || tip.chamber)) || (s === 'a6' && fail.a6x));
    const auto = [words('測試結果皆符合標準。', r, fails, changes(ctx.base, rep.id, BASE, ctx.since, rep.date), Tune.text(rep, o)), twice(rep, [['r', '輸出劑量', E], ['p15', 'A2-5', PH], ['d80', 'A2-6', EL]])].filter(Boolean).join('\n');
    return { o, bad, tip, st: r.st, need: n, left: r.left, total: r.total, fails, info, auto, note: rep.note === null || rep.note === undefined ? auto : rep.note };
  }

  // 每一節與總評的狀態（L1 也用這個）
  function judge(sec, n, fail, wait) {
    const st = {}; let left = 0;
    sec.forEach(([s]) => { const m = n[s].length; left += m; st[s] = fail[s] ? 'fail' : m === n[s].all ? 'none' : m || wait(s) ? 'part' : 'pass'; });
    const all = sec.map(([s]) => st[s]);
    return { st, left, total: all.includes('fail') ? 'fail' : all.every(x => x === 'pass') ? 'pass' : '' };
  }
  // 分析及評估的自動文字
  function words(good, r, fails, ch, tune) {
    const l = []; if (tune && fails.length) l.push(tune + '。');
    if (!fails.length) l.push(Tune.join(tune, good));           // 預設就寫符合標準，有超出才改寫超出的項目
    else l.push(`${fails.join('；')}，超出容許值。${r.left === 0 ? '其餘項目符合標準。' : ''}`);
    if (ch.length) l.push(`基準值異動：${ch.join('；')}。`);
    return l.join('\n');
  }

  // 沿用前一次的重複讀數，在分析及評估寫明
  function twice(rep, items) {
    const f = rep.same || {}, l = items.map(([k, t, es]) => [t, es, es.filter(e => f[`${k}.${e}.1`] || f[`${k}.${e}.2`])]).filter(x => x[2].length); if (!l.length) return '';
    const all = l.length === items.length && l.every(x => x[2].length === x[1].length);
    return `${all ? '各能量' : l.map(([t, , es]) => `${t} ${es.join('、')}`).join('；')}讀數穩定，重複讀數沿用前一次數值。`;
  }

  // 最大誤差：回傳數字與「是哪一格」，同樣大的全部列出
  function most(list, f) {
    if (!list.length) return ['', ''];
    const m = Math.max(...list.map(x => Math.abs(x[0]))), hit = list.filter(x => Math.abs(x[0]) === m);
    return [f(hit[0][0]), m === 0 ? '' : hit.map(x => x[1]).join('、')];
  }

  // 這份報告改過的基準值，自動寫進分析及評估；同一個原因的放在一起
  function changes(doc, rid, BASE, since, date) {
    const g = new Map();
    Object.keys(BASE).forEach(k => ((doc || {})[k] || []).forEach(x => {
      if (!x.rid || x.rid !== rid || (x.src && since !== undefined)) return;      // 月報勾「設為新基準」的，下面另外寫一句
      const w = v => (BASE[k][1] && ok(num(v)) ? fix(num(v), BASE[k][1]) : String(v) === '' ? '空白' : v), y = x.why || '';
      if (!g.has(y)) g.set(y, []);
      g.get(y).push(`${BASE[k][0]} ${w(x.old)} 改為 ${w(x.v)}`);
    }));
    return [...g].map(([y, l]) => l.join('、') + (y ? `（${y}）` : '')).concat(since === undefined ? [] : renew(doc, rid, BASE, since, date));
  }
  // 上一份報告之後，由檢測或別份月報重做的基準：每次寫一句；自己這份設的也寫一句
  function renew(doc, rid, BASE, since, date) {
    const g = new Map(), mine = new Map(), nm = k => (k.startsWith('od_') ? '輸出劑量' : /^(tref|pdd)_/.test(k) ? 'A2-5' : k.startsWith('r80_') ? 'A2-6' : /^[fs][xy]_/.test(k) ? '平坦性與對稱性' : '');
    Object.keys(BASE).forEach(k => ((doc || {})[k] || []).forEach(x => {
      const own = x.rid === rid; if (!x.src || !nm(k) || (!own && (x.from > date || x.from <= since))) return;
      const G = own ? mine : g, y = own ? `${x.src}後重做` : `${String(x.day || x.from).replace(/-/g, '.')} ${x.src}後重做`, m = G.get(y) || G.set(y, new Map()).get(y), e = k.split('_')[1].replace('8FFF', '6FFF'); m.set(nm(k), (m.get(nm(k)) || new Set()).add(e));
    }));
    const say = ([y, m]) => `${y}${[...m].map(([n, es]) => `${n}（${[...es].join('、')}）`).join('、')}的基準值`;
    return [...g].map(say).concat([...mine].map(x => say(x) + '，本次起使用'));
  }

  const api = { E, PH, EL, JAW, FS, FS2, VK, ANG, FLAT, SEC, TABS, ADD15, BASE, blank, run, need, speed, judge, digit, words, changes, twice };
  root.L2 = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
