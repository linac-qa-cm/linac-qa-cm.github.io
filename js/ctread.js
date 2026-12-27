/* 讀回同一個網頁印出來的 CT、Brachy PDF：把字照位置排成一行一行，再用欄位名稱找數字。 */
(function (root) {
  'use strict';
  const V = '([<≦]?\\s*[-+−]?\\d[\\d.]*(?:-\\d+)?)', cl = s => String(s ?? '').replace(/\s+/g, '').replace(/−/g, '-');
  async function lines(pdfjs, bytes) {         // 不同電腦的字高有一點差，用三種行距各排一次
    const task = pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false }), doc = await task.promise, sets = [[], [], []], TOL = [3.2, 2.2, 4.4];
    for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
      const it = (await (await doc.getPage(i)).getTextContent()).items.filter(x => x.str && x.str.trim()).map(x => ({ s: x.str, x: x.transform[4], y: x.transform[5], w: x.width }));
      it.sort((a, b) => b.y - a.y); TOL.forEach((tol, k) => { const L = []; it.forEach(t => { const l = L.find(q => Math.abs(q.y - t.y) < tol); if (l) l.t.push(t); else L.push({ y: t.y, t: [t] }); });
      sets[k].push(L.map(l => { let e = -99; return l.t.sort((a, b) => a.x - b.x).map(t => { const g = t.x - e; e = t.x + t.w; return (g > 1.5 ? ' ' : '') + t.s; }).join('').replace(/\u00a0/g, ' ').replace(/ +/g, ' ').trim(); }).join('\n')); });
    }
    const n = doc.numPages; await task.destroy(); return { pages: sets[0], sets, n };
  }
  const kind = t => (/CT-SIM\s*每月/.test(t) ? 'CTM' : /CT-SIM\s*年度/.test(t) ? 'CTY' : /近接治療設備每月/.test(t) ? 'BM' : /近接治療設備年品/.test(t) ? 'BY' : '');
  function parse(pages) {
    const T = pages.join('\n'), m = kind(T.replace(/ /g, '')) || kind(T); if (!m) return null;
    const d = {}, S = {}, chk = [], re = (s, f = '') => new RegExp(s.replace(/#/g, V), f), hit = (s, t = T, f = '') => (t.match(re(s, f)) || []).slice(1).map(cl), all = (s, t = T) => [...t.matchAll(re(s, 'g'))].map(x => x.slice(1).map(cl)), put = (o, ks, vs) => ks.forEach((k, i) => { if (vs && vs[i]) o[k] = vs[i]; });
    const name = (a, b) => { const x = T.match(/(?:測試|檢查)人員簽名[:：] *(\S*)/), y = T.match(/覆核人員簽名[:：] *(\S*)/); d[a] = x && !/覆核|總評/.test(x[1]) ? x[1] : ''; d[b] = y ? y[1] : ''; };
    const words = (k, end) => { const x = T.match(new RegExp('分析及評估[:：] *([\\s\\S]*?)(?=\\n(?:' + end + ')|$)')); d[k] = x ? x[1].trim() : ''; };
    const mats = (p, v) => ['PMP', 'LDPE', 'Polystyrene', 'Acrylic', 'Delrin', 'Telflon', 'Air'].forEach((n, i) => { const x = hit(n + '\\s*#\\s+#\\s+#'); put(S, ['cat' + i], x); if (x[1]) d[p + i] = x[1]; if (x[2]) chk.push(['e' + i, x[2]]); });
    const ov = /■\s*不合格/.test(T) ? '不合格' : '合格', dt = T.match(/(?:測試|檢查)日期[:：]\s*(\d{4}\.\d{2}\.\d{2})/), date = dt ? dt[1] : '';
    const roi = t => all('中央 ?ROI ?CT ?值[:：]\\s*#', t), four = t => all('#\\s*,\\s*#\\s*,\\s*#\\s*,\\s*#', t);
    if (m === 'CTM') {
      Object.assign(S, { m8: '60', m10: '60' }); d.madate = date; name('matester', 'mareviewer'); const mm = T.match(/廠牌[:：] *(.*?) *型號[:：] *(.*?) *測試日期/); if (mm) { S.mabrand = mm[1]; S.mamodel = mm[2]; }
      const r4 = T.match(/窗寬\/窗高 +(.+?)(?: +符合.*)?$/m); if (r4) d.mr4 = r4[1].trim();
      put(d, ['mlev_v'], hit('縱向水平[:：]\\s*#')); put(d, ['mlev_h'], hit('橫向水平[:：]\\s*#'));
      const a = hit('垂直[:：]\\s*#\\s*cm.*?垂直[:：]\\s*#'), b = hit('縱向[:：]\\s*#\\s*cm.*?縱向[:：]\\s*#'); put(S, ['m6v', 'm6h'], [a[0], b[0]]); put(d, ['mv6a', 'mv6b'], [a[1], b[1]]);
      put(d, ['mv7'], [(T.match(re('誤差[:：]\\s*≦\\s*#\\s*mm')) || [])[1]].map(cl)); const e = all('目視[:：]\\s*#'), g = all('掃描[:：]\\s*#'); put(d, ['mv8a', 'mv10a'], [e[0] && e[0][0], e[1] && e[1][0]]); put(d, ['mv8b', 'mv10b'], [g[0] && g[0][0], g[1] && g[1][0]]);
      put(d, ['mv9a'], hit('左右誤差[:：]\\s*#')); put(d, ['mv9b'], hit('上下誤差[:：]\\s*#')); put(d, ['mu1', 'mu2', 'mu3', 'mu4'], four(T)[0]); put(d, ['muc'], roi(T)[0]); put(d, ['musd'], hit('標準差\\)[:：]\\s*#'));
      const bs = all('基準值=\\s*#'); put(S, ['base_5', 'base_w'], bs.map(x => x[0])); put(S, ['kvp_m11', 'kvp_m12'], all('kvp[:：]\\s*#').map(x => x[0])); put(S, ['mas_m11', 'mas_m12'], all('mAs[:：]\\s*#').map(x => x[0]));
      mats('mm'); words('manalysis', '附件|<註'); chk.push(['u', (hit('(?:^|\\s)均勻度[:：]\\s*#', T, 'm') || [])[0]], ['n', hit('雜訊誤差[:：]\\s*#')[0]]);
    }
    if (m === 'CTY') {
      S.zf = '0.42'; d.adate = date; name('atester', 'areviewer'); const mm = T.match(/廠牌[:：] *(.*?) *型號[:：] *(.*?) *測試日期/); if (mm) { S.abrand = mm[1]; S.amodel = mm[2]; }
      const r = T.match(/目視及手動測試 +(\S+)/), k = T.match(/假影[:：] *(\S+)/); if (r) d.r13 = r[1]; if (k) d.fake19 = k[1];
      put(d, ['pos'], hit('誤差[:：]\\s*<\\s*#\\s*mm')); put(S, ['thick'], hit('設定為\\s*#')); put(d, ['hr_h'], hit('頭部[:：]\\s*#\\s*line')); put(d, ['hr_a'], hit('腹部[:：]\\s*#\\s*line')); put(d, ['lc_h'], hit('頭部[:：]\\s*#\\s*mm')); put(d, ['lc_a'], hit('腹部[:：]\\s*#\\s*mm')); mats('m');
      put(d, ['temp'], hit('溫度[:：]\\s*#')); put(d, ['pres'], hit('壓力[:：]\\s*#')); put(S, ['kvp_dose', 'mas_dose'], hit('#\\s*kVp,\\s*#\\s*mA')); put(S, ['dose_base'], hit('基準值[:：]\\s*#\\s*nC')); put(d, ['d1', 'd2', 'd3'], hit('測量值[:：]\\s*#\\s*/\\s*#\\s*/\\s*#'));
      put(S, ['nom10'], hit('10mm ?基準[:：]\\s*#')); put(S, ['nom20'], hit('20mm ?基準[:：]\\s*#')); put(d, ['w10'], hit('10mm ?測量值[:：]\\s*#')); put(d, ['w20'], hit('20mm ?測量值[:：]\\s*#')); put(S, ['kvp_brain', 'mas_brain'], hit('Brain\\s*kVp\\s*#\\s*mAs\\s*#')); put(S, ['kvp_abd', 'mas_abd'], hit('Abdomen\\s*kVp\\s*#\\s*mAs\\s*#')); put(S, ['kvp_h6', 'mas_h6'], hit('表格中\\s*kVp\\s*#\\s*mAs\\s*#')); put(d, ['fwhm'], hit('Z=\\s*#\\s*x'));
      const p3 = pages[2] || '', c = all('中央 ?ROI ?CT ?值[:：]\\s*#\\s*標準差[:：]\\s*#', p3), f = four(p3); [['h', 'hr'], ['a', 'ar'], ['g', 'gr']].forEach(([x, y], i) => { put(d, [x + 'c', x + 'sd'], c[i]); put(d, [1, 2, 3, 4].map(z => y + z), f[i]); });
      put(S, ['base_hn'], hit('頭部[:：]\\s*#', p3)); put(S, ['base_an'], hit('腹部[:：]\\s*#', p3)); put(S, ['base_gn'], hit('重組[:：]\\s*#', p3)); words('analysis', '<註|附件'); chk.push(['dose', hit('平均測量值[:：]\\s*#')[0]], ['thk', hit('=\\s*#\\s*mm')[0]]); all('−?[^\\n]*雜訊誤差=\\s*#', p3).forEach((x, i) => chk.push([['h', 'a', 'g'][i] + 'n', x[0]]));
    }
    if (m === 'BM' || m === 'BY') {
      const P = m === 'BM' ? 'bm' : 'bn', mm = T.match(/機器名稱[:：] *(.*?) *檢查日期/), ok = [...T.matchAll(/(\S+) +功能正常/g)].map(x => x[1]).filter(x => x.length <= 6); d[P + '_date'] = date; name(P + '_tester', P + '_reviewer'); if (mm) S[P + '_mach'] = mm[1];
      put(d, (m === 'BM' ? [1, 2, 3] : [1, 2]).map(i => P + i), ok); words(P + '_an', '編號|附件');
    }
    if (m === 'BM') {
      S.bkair = '0.1091'; put(S, ['bs_std', 'bs_dist'], hit('標準值[:：]\\s*#\\s*s\\s*/\\s*#\\s*mm')); put(d, ['bmeas4'], hit('測量值[:：]\\s*#\\s*sec')); put(d, ['bpos'], hit('誤差值[:：]\\s*<\\s*#\\s*mm')); put(d, ['bt_lim'], hit('誤差值[:：]\\s*<\\s*#\\s*sec')); put(d, ['bt30', 'bt60'], hit('測量值[:：]\\s*#\\s*s\\s*/\\s*#\\s*s(?!ec)'));
      put(S, ['bs30', 'bs60'], hit('(?:^|\\n)\\s*#\\s*s\\s*/\\s*#\\s*s(?!ec)')); const i = T.match(/校驗儀器[:：] *(.+)/); if (i) S.binst = i[1].trim(); put(S, ['bA0'], hit('=\\s*#\\s*x\\s*e')); put(S, ['bhalf'], hit('0\\.693/\\s*#')); put(d, ['bt_d'], hit('\\)\\s*x\\s*#')); put(d, ['bmeas'], hit('Error[^\\n]*/\\s*#')); chk.push(['A', hit('=\\s*#\\s*Ci')[0]], ['ae', hit('計算誤差值[:：]\\s*#')[0]]);
    }
    return { m, date, d, S, ov, chk: chk.filter(x => x[1] !== undefined) };
  }
  // 每份應該要有的格子；少了就列出來
  const seq = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)), NEED = {
    CTM: ['mr4', 'mlev_v', 'mlev_h', 'mv6a', 'mv6b', 'mv7', 'mv8a', 'mv8b', 'mv9a', 'mv9b', 'mv10a', 'mv10b', ...seq('mu', 1, 4), 'muc', 'musd', ...seq('mm', 0, 6)],
    CTY: ['r13', 'pos', 'hr_h', 'hr_a', 'lc_h', 'lc_a', ...seq('m', 0, 6), 'fake19', 'temp', 'pres', 'd1', 'd2', 'd3', 'w10', 'w20', 'fwhm', 'hc', 'hsd', ...seq('hr', 1, 4), 'ac', 'asd', ...seq('ar', 1, 4), 'gc', 'gsd', ...seq('gr', 1, 4)],
    BM: ['bm1', 'bm2', 'bm3', 'bmeas4', 'bpos', 'bt_lim', 'bt30', 'bt60', 'bmeas'], BY: ['bn1', 'bn2']
  };
  function check(r) {                          // 用讀到的數字重算，跟 PDF 上印的結果比
    const o = root.CTD.calc(r), dp = s => (String(s).split('.')[1] || '').length;
    return { miss: NEED[r.m].filter(k => !r.d[k]), off: r.chk.filter(([k, v]) => !(Math.abs(o[k] - Number(v)) <= 0.6 * 10 ** -dp(v))).map(x => x[0]), all: NEED[r.m].length };
  }
  function best(sets) {                        // 挑讀到最多格的那一種；基準值三種互補
    const l = sets.map(parse).filter(Boolean); if (!l.length) return null;
    const S = Object.assign({}, ...l.map(x => x.S)), sc = r => { const c = check(r); return c.miss.length * 10 + c.off.length; }; l.forEach(r => { r.S = { ...S, ...r.S }; });
    return l.sort((a, b) => sc(a) - sc(b))[0];
  }
  root.CTR = { lines, parse, best, check, kind };
})(window);
