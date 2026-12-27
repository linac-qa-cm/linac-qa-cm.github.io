/* 讀附件 PDF：BeamAdjust 的平坦性、對稱性，以及光照野／輻射照野報告。只在這台電腦上讀，不上傳。 */
(function (root) {
  'use strict';

  // 把一頁文字依高度分行、由左到右排好；每個字塊保留位置
  function rows(items) {
    const t = items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width }));
    t.sort((a, b) => b.y - a.y || a.x - b.x);
    const out = [];
    t.forEach(i => { const r = out[out.length - 1]; if (r && Math.abs(r.y - i.y) < 3) r.t.push(i); else out.push({ y: i.y, t: [i] }); });
    out.forEach(r => r.t.sort((a, b) => a.x - b.x));
    return out;
  }

  /* BeamAdjust 一頁 → { e:'6X', ax:'X', flat, sym, ... }；不是 BeamAdjust 回傳 null */
  function beamAdjust(rs) {
    const s = rs.map(r => r.t.map(i => i.s).join(' ')).join('\n');
    if (!/Analyze-?\s*Report/i.test(s) || !/Flatness/i.test(s)) return null;
    const g = re => { const m = s.match(re); return m ? m[1].trim() : ''; };
    const cm = g(/Comment:\s*(\S+)/), mo = g(/Modality:\s*(\w+)/), en = parseFloat(g(/Energy\s*\[Me?V\]:\s*([\d.]+)/));
    const pt = g(/Profile Type:\s*(\w+)/), un = /^E/i.test(mo) ? 'E' : 'X';
    const set = isFinite(en) ? en + un : '', ax = /^cross/i.test(pt) ? 'X' : /^in/i.test(pt) ? 'Y' : '';
    const k = cm.match(/^(\d+)\s*(XFFF|FFF|X|E)[\s_-]*([XY])?/i);
    const e = k ? k[1] + k[2].toUpperCase().replace('XFFF', 'FFF') : set;
    return {
      e, ax: (k && k[3] ? k[3].toUpperCase() : '') || ax, cm, set, axSet: ax, depth: parseFloat(g(/Depth\s*\[mm\]:\s*([\d.]+)/)),
      when: g(/Measurement Date:\s*(\d{4}-\d\d-\d\d[ T]\d\d:\d\d(?::\d\d)?)/), proto: g(/Protocol:\s*(\S+)/),
      flat: g(/Flatness\s*±?\s*\[\s*%\s*\]\s*(-?[\d.]+)/), sym: g(/Symmetry\s*±?\s*\[\s*%\s*\]\s*(-?[\d.]+)/)
    };
  }

  /* 光照野報告一頁 → { dev, date, e:{ '6X':{LX1..RY2,DX1..} } } */
  function lfrf(rs) {
    const s = rs.map(r => r.t.map(i => i.s).join(' ')).join('\n');
    if (!/Radiation Field Coincidence/i.test(s)) return null;
    // 有些 PDF 會把一列拆成更小的字塊，先接回一整個數字
    const all = rs.map(r => ({ y: r.y, t: r.t }));
    const heads = [];
    all.forEach(r => r.t.forEach(i => { if (/^(\d{1,2}X|\d{1,2}X?FFF)$/.test(i.s)) heads.push({ e: i.s.replace('XFFF', 'FFF'), x: i.x, y: r.y }); }));
    const e = {};
    all.forEach(r => {
      r.t.forEach((i, n) => {
        if (!/^[XY][12]$/.test(i.s)) return;
        const v = [];
        for (let k = n + 1; k < r.t.length && v.length < 3; k++) {
          if (/^[XY][12]$/.test(r.t[k].s)) break;
          const x = r.t[k].s.replace(/[−–]/g, '-');
          if (/^[+-]?\d+(\.\d+)?$/.test(x)) v.push(x);
        }
        if (v.length < 2) return;
        // 表格上方、水平位置最接近的能量標題，就是這張表的能量
        const h = heads.filter(q => q.y > r.y && q.x <= i.x + 30).sort((a, b) => (b.x - a.x) || (a.y - b.y))[0];
        if (!h) return;
        const t = e[h.e] || (e[h.e] = {});
        t['L' + i.s] = v[0]; t['R' + i.s] = v[1]; t['D' + i.s] = v[2] || '';
      });
    });
    const dm = s.match(/(\d{4})[.\/-](\d\d)[.\/-](\d\d)/), dv = s.match(/\bL[12]_\w+/);
    return { e, date: dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : '', dev: dv ? dv[0] : '' };
  }

  /* 讀一個 PDF：回傳 { kind, pages:[{ i, ...}] }；kind 是 ba、lf 或空字串 */
  async function read(pdfjs, bytes) {
    const task = pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false }), doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i), rs = rows((await p.getTextContent()).items);
      const b = beamAdjust(rs), l = b ? null : lfrf(rs);
      pages.push(b ? { i: i - 1, kind: 'ba', ...b } : l ? { i: i - 1, kind: 'lf', ...l } : { i: i - 1, kind: '' });
    }
    const n = doc.numPages; await task.destroy();
    const has = k => pages.some(p => p.kind === k);
    return { kind: has('ba') ? 'ba' : has('lf') ? 'lf' : '', n, pages };
  }

  root.ReadPDF = { read, rows, beamAdjust, lfrf };
  if (typeof module !== 'undefined') module.exports = root.ReadPDF;
})(typeof window !== 'undefined' ? window : globalThis);
