/* CT、Brachy 四份表單的共用定義：名稱、日期欄、歷次要看哪些數字、怎麼算。首頁、歷次和匯出 Excel 都用這一份。 */
(function (root) {
  'use strict';
  const MAT = ['PMP', 'LDPE', 'Polystyrene', 'Acrylic', 'Delrin', 'Telflon', 'Air'];
  const n = v => { const x = parseFloat(String(v ?? '').replace(/[<≦≤≧>]/g, '')); return isNaN(x) ? NaN : x; };
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const DEF = {
    CTM: { name: 'CT 月保', grp: 'CT', sec: 'monthly', date: 'madate', by: 'matester', rev: 'mareviewer', note: 'manalysis', text: '均在合格範圍內。' },
    CTY: { name: 'CT 年保', grp: 'CT', year: 1, sec: 'annual', date: 'adate', by: 'atester', rev: 'areviewer', note: 'analysis', text: '其測驗結果均符合容許值。' },
    BM: { name: 'Brachy 月保', grp: 'Brachy', sec: 'bmonthly', date: 'bm_date', by: 'bm_tester', rev: 'bm_reviewer', note: 'bm_an', text: '均符合容許值。' },
    BY: { name: 'Brachy 年保', grp: 'Brachy', year: 1, sec: 'bannual', date: 'bn_date', by: 'bn_tester', rev: 'bn_reviewer', note: 'bn_an', text: '均符合容許值，功能正常。' }
  };
  const roi = (r, c, sd, k, b) => { const d = r.d, u = mean([1, 2, 3, 4].map(i => n(d[k + i]))) - n(d[c]); return { u, n: (n(d[sd]) - n(r.S[b])) / n(r.S[b]) * 100 }; };
  function calc(r) {
    const d = r.d, S = r.S, o = {};
    if (r.m === 'CTM') { const q = roi(r, 'muc', 'musd', 'mu', 'base_w'); o.u = q.u; o.n = q.n; MAT.forEach((_, i) => { o['e' + i] = n(d['mm' + i]) - n(S['cat' + i]); }); }
    if (r.m === 'CTY') {
      o.thk = n(d.fwhm) * n(S.zf) - n(S.thick); MAT.forEach((_, i) => { o['e' + i] = n(d['m' + i]) - n(S['cat' + i]); });
      [['h', 'hc', 'hsd', 'hr', 'base_hn'], ['a', 'ac', 'asd', 'ar', 'base_an'], ['g', 'gc', 'gsd', 'gr', 'base_gn']].forEach(([p, ...a]) => { const q = roi(r, ...a); o[p + 'u'] = q.u; o[p + 'n'] = q.n; });
      o.dose = mean([n(d.d1), n(d.d2), n(d.d3)]);
    }
    if (r.m === 'BM') { o.v = n(d.bmeas4) - n(S.bs_std); o.A = n(S.bA0) * Math.exp(-0.693 / n(S.bhalf) * n(d.bt_d)); o.ae = (o.A - n(d.bmeas)) / n(d.bmeas) * 100; }
    return o;
  }
  // 一列：[名稱, 取值(報告, 算好的), 小數位, 差多少標黃]
  const f = (t, k, d, w) => [t, r => n(r.d[k]), d, w], c = (t, k, d, w) => [t, (r, o) => o[k], d, w], s = (t, k, d) => [t, r => n(r.S[k]), d], tx = (t, k) => [t, r => r.d[k] || ''];
  const HIST = {
    CTM: [['檢查床與雷射', [f('縱向水平 °', 'mlev_v', 2, .5), f('橫向水平 °', 'mlev_h', 2, .25), f('床垂直 cm', 'mv6a', 2, .1), f('床縱向 cm', 'mv6b', 2, .1), tx('雷射與切面 mm', 'mv7'), f('雷射間隔 目視 cm', 'mv8a', 2, .1), f('雷射間隔 掃描 cm', 'mv8b', 2, .1), tx('雷射左右 mm', 'mv9a'), tx('雷射上下 mm', 'mv9b'), f('床與切面 目視 cm', 'mv10a', 2, .1), f('床與切面 掃描 cm', 'mv10b', 2, .1)]],
      ['水假體', [f('水 CT 值 HU', 'muc', 2, 3.5), c('不均勻度 HU', 'u', 2, 2.5), f('雜訊', 'musd', 2), s('雜訊基準值', 'base_w', 2), c('雜訊誤差 %', 'n', 2, 10)]],
      ['CT 值', MAT.map((t, i) => f(t, 'mm' + i, 2, 15))], ['CT 值與基準值差', MAT.map((t, i) => c(t, 'e' + i, 2, 15))]],
    CTY: [['影像', [c('切片厚度誤差 mm', 'thk', 2, .75), f('高對比 頭部', 'hr_h', 0), f('高對比 腹部', 'hr_a', 0), tx('低對比 頭部 mm', 'lc_h'), tx('低對比 腹部 mm', 'lc_a'), tx('切片位置 mm', 'pos')]],
      ['水假體', [f('頭部 水 CT 值', 'hc', 2, 3.5), c('頭部 不均勻度', 'hu', 2, 2.5), c('頭部 雜訊誤差 %', 'hn', 2, 10), f('腹部 水 CT 值', 'ac', 2, 3.5), c('腹部 不均勻度', 'au', 2, 2.5), c('腹部 雜訊誤差 %', 'an', 2, 10), f('重組 水 CT 值', 'gc', 2, 3.5), c('重組 不均勻度', 'gu', 2, 2.5), c('重組 雜訊誤差 %', 'gn', 2, 10)]],
      ['劑量與寬度', [c('平均測量值 nC', 'dose', 3, .01), s('劑量基準值 nC', 'dose_base', 3), f('輻射寬度 10 mm', 'w10', 1, 1), f('輻射寬度 20 mm', 'w20', 1, 2)]],
      ['CT 值', MAT.map((t, i) => f(t, 'm' + i, 2, 15))], ['CT 值與基準值差', MAT.map((t, i) => c(t, 'e' + i, 2, 15))]],
    BM: [['射源強度', [s('換射源活度 Ci', 'bA0', 3), [`換射源時間`, r => r.S.bsrc_dt || ''], f('經過天數', 'bt_d', 2), c('計算值 Ci', 'A', 3), f('測量值 Ci', 'bmeas', 3), c('誤差 %', 'ae', 2, .5), f('AK 強度', 'bak', 3)]],
      ['時間與位置', [f('射源速率 sec', 'bmeas4', 2, .5), c('速率誤差 sec', 'v', 2, .5), f('停留 30 s', 'bt30', 2, .5), f('停留 60 s', 'bt60', 2, .5), tx('停留位置 mm', 'bpos')]],
      ['功能', [tx('安全系統', 'bm1'), tx('備用電池', 'bm2'), tx('射源導線', 'bm3')]]],
    BY: [['功能', [tx('安全系統', 'bn1'), tx('裝療器與裝療管', 'bn2')]]]
  };
  root.CTD = { DEF, HIST, calc, num: n };
  if (typeof module !== 'undefined') module.exports = root.CTD;
})(typeof window !== 'undefined' ? window : globalThis);
