/* 計算核心：只做數字，不碰畫面。瀏覽器與 Node 都能載入。 */
(function (root) {
  'use strict';

  /* ---------- 讀數字與四捨五入 ---------- */
  // 使用者輸入的文字轉數字；全形數字、空白、千分位都接受，看不懂就回 NaN
  function num(s) {
    if (typeof s === 'number') return s;
    if (s === null || s === undefined) return NaN;
    s = String(s).normalize('NFKC').replace(/[\s,]/g, '').replace(/[−–]/g, '-');
    return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  }
  const ok = v => typeof v === 'number' && isFinite(v);
  // 先去掉二進位小數的尾差，再四捨五入（18.495 → 18.50）
  function rnd(v, n) {
    if (!ok(v)) return NaN;
    const c = Number(Math.abs(v).toPrecision(12));
    if (c < 1e-6) return 0;
    const r = Number(Math.round(Number(c + 'e' + n)) + 'e-' + n);
    return (v < 0 ? -r : r) || 0;
  }
  const fix = (v, n) => (ok(v) ? rnd(v, n).toFixed(n) : '');
  const sgn = (v, n) => { if (!ok(v)) return ''; const r = rnd(v, n); return (r > 0 ? '+' : '') + r.toFixed(n); };
  function avg(list) {
    const v = (list || []).map(num).filter(ok);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  }

  /* ---------- 溫壓修正 ---------- */
  const mmHg = (p, unit) => (unit === 'hPa' ? num(p) / 1013.25 * 760 : num(p));
  const ctp = (t, p) => (273 + t) / 295 * (760 / p);

  /* ---------- TG-21（L2） ---------- */
  // PTW 30013（壓克力壁與帽）：由校正報告的 N_K 與 Aion 換算 Ngas，單位 cGy/nC
  function ngas(nk, aion) {
    const nx = rnd(nk * 1e7 / 0.008792 / 1e9, 4);
    return nx * 2.58e-4 * 33.7 * aion * 0.99 * 1.005 / 1.02 * 100;
  }
  const dose21 = (m, c, pelec, ng, cl) => c * pelec * ng * m * cl;

  /* ---------- TG-51（L1，光子） ---------- */
  // PTW 30013 的 kQ；dd 是 %dd(10)x
  const kq = dd => 0.9652 + 2.141e-3 * dd - 2.623e-5 * dd * dd;
  const cf51 = (ndw, dd, pion, ppol) => kq(dd) * ndw * pion * ppol;
  // 電子：R50 由 I50 換算，k'R50 用圓柱型游離腔的式子
  const cf51e = (ndw, i50, kecal, pgr, ppol, pion) => ndw * kecal * (0.9905 + 0.071 * Math.exp(-(1.029 * i50 - 0.06) / 3.67)) * pgr * ppol * pion;
  // sw 是固態水/水讀數比；不修正時給 1
  const dose51 = (m, c, pelec, cf, sw) => m * c * pelec * cf / sw;

  /* ---------- 電子 PDD（A2-6，L1、L2 同一套規則） ---------- */
  // 超過 2% 就在 2 mm 內另一個深度加測，兩個誤差一正一負即合格
  function d80(d1, ref, m1, max, d2, m2) {
    const q1 = m1 / max, e1 = (q1 - ref) * 100, q2 = m2 / max, e2 = (q2 - ref) * 100, two = ok(d2) && ok(e2), over = ok(e1) && Math.abs(rnd(e1, 2)) > 2;
    const r = { m1, m2, q1, e1, q2, e2, two, over, tip: '', state: '' };
    if (!over) return r;
    const deep = e1 > 0, dir = deep ? '深' : '淺', want = deep ? d1 + 1 : d1 - 1, set = (state, tip) => Object.assign(r, { state, tip });
    if (!two) return set('wait', `誤差超過 2%，請往${dir}處加測，例如 ${want} mm`);
    const gap = Math.abs(d2 - d1), cross = rnd(e1, 2) * rnd(e2, 2) <= 0 || Math.abs(rnd(e2, 2)) <= 2;
    if (cross && gap <= 2) return set('ok', '在 2 mm 內，合格');
    if (!cross && gap < 2 && (d2 > d1) === deep) return set('wait', `兩個誤差同號，請再往${dir}處量到 ${deep ? d1 + 2 : d1 - 2} mm`);
    if (!cross && (d2 > d1) !== deep) return set('wait', `方向反了，請往${dir}處加測，例如 ${want} mm`);
    return set('bad', '2 mm 內沒有回到參考值，不合格');
  }

  /* ---------- 依日期找資料 ---------- */
  // 校正紀錄：同一支儀器、同一種係數，取檢查日當天或之前最近的一筆
  function pick(cals, sn, q, date) {
    const mine = (cals || []).filter(c => c.sn === sn && c.q === q && ok(num(c.v))).sort((a, b) => (a.date < b.date ? -1 : 1));
    const hit = mine.filter(c => !date || c.date <= date);
    return hit.length ? hit[hit.length - 1] : null;
  }
  // 還沒有人改過就用這裡的：SAD 90 的 30*30，用同一塊假體在計畫系統算 10*10 和 30*30 的劑量相除
  const DEF = { s9_6X: [{ v: '1.152', from: '2000-01-01' }], s9_10X: [{ v: '1.115', from: '2000-01-01' }] };
  // L1 有假體的平坦性、對稱性：2025.09.20 那組 .mcc 當初始基準，只比較（8FFF 是 6FFF 在 8 cm 那一列）
  const PH0 = '2025-09-20';
  Object.entries({ '6X': [1.98, 2.09, .61, .59], '10X': [1.33, 1.47, .25, .34], '6FFF': [96.58, 96.58, .60, .26], '8FFF': [82.34, 81.82], '6E': [1.97, 2.02, .37, .28], '9E': [1.14, 1.13, .27, .32] })
    .forEach(([e, a]) => a.forEach((v, i) => { DEF[`ph_${['fx', 'fy', 'sx', 'sy'][i]}_${e}`] = [{ v, from: PH0 }]; }));
  // 基準值：同一項目可以有很多版，取檢查日當天或之前最近的一版
  function base(doc, key, date) {
    const a = [...(DEF[key] || []), ...((doc || {})[key] || [])].sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0));      // 同一天的，後寫的算數
    if (!a.length) return null;
    const hit = a.filter(x => !date || x.from <= date);
    return hit.length ? hit[hit.length - 1] : a[0].src ? null : a[0];   // 之後才由檢測設的基準，不回頭用在更早的報告
  }

  const api = { num, ok, rnd, fix, sgn, avg, mmHg, ctp, ngas, dose21, kq, cf51, cf51e, dose51, d80, pick, base, PH0 };
  root.Calc = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
