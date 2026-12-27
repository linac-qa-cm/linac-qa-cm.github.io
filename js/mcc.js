/* 讀 BeamAdjust 的量測原檔（.mcc），算平坦性與對稱性。算法：中心歸一到 100，平坦性 (最大−最小)/(最大+最小)，取照野中央 80%；對稱性用左右面積差。 */
(function (root) {
  'use strict';
  function lerp(p, x) {
    if (x <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const [a, u] = p[i - 1], [b, v] = p[i]; return u + (v - u) * (x - a) / (b - a); }
    return p[p.length - 1][1];
  }
  function axis(raw) {
    const c = lerp(raw, 0), p = raw.map(([x, v]) => [x, v / c * 100]), on = p.map((q, i) => (q[1] >= 50 ? i : -1)).filter(i => i >= 0), l = on[0], r = on[on.length - 1];
    if (!l || r >= p.length - 1) return null;                              // 照野邊緣不在範圍內
    const cut = (a, b) => a[0] + (50 - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
    const L = cut(p[l - 1], p[l]), R = cut(p[r], p[r + 1]), m = (L + R) / 2, w = (R - L) / 2, at = x => lerp(p, x);
    const g = [m - .8 * w, m + .8 * w, ...p.map(q => q[0]).filter(x => x > m - .8 * w && x < m + .8 * w)].map(at), hi = Math.max(...g), lo = Math.min(...g);
    const area = s => { let a = 0; const n = 4000; for (let i = 0; i < n; i++) a += at(m + s * w * (i + .5) / n); return a; }, A = area(-1), B = area(1);
    const mean = d => (at(-d) + at(d)) / 2;
    return { p, L, R, c: m, w, flat: (hi - lo) / (hi + lo) * 100, sym: Math.abs(A - B) / (A + B) * 200, m3: mean(30), m8: mean(80) };
  }
  const MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
  function read(text) {
    const pts = new Map(); let h = null;
    for (const b of text.matchAll(/BEGIN_SCAN +\d+([\s\S]*?)END_SCAN +\d+/g)) {
      const k = Object.fromEntries([...b[1].matchAll(/^\s*([A-Z_]+)=(.*?)\s*$/gm)].map(m => [m[1], m[2]])), y = parseFloat(k.SCAN_OFFAXIS_INPLANE), d = b[1].match(/BEGIN_DATA\s*\n([\s\S]*?)END_DATA/);
      h = h || k; if (!d || !isFinite(y)) continue;
      d[1].trim().split(/\r?\n/).forEach(l => { const [x, v] = l.trim().split(/\s+/).map(Number); if (isFinite(x) && isFinite(v)) pts.set(x + ',' + y, [x, y, v]); });
    }
    if (!h) return null;
    const a = [...pts.values()], X = a.filter(q => q[1] === 0).map(q => [q[0], q[2]]).sort((u, v) => u[0] - v[0]), Y = a.filter(q => q[0] === 0).map(q => [q[1], q[2]]).sort((u, v) => u[0] - v[0]);
    if (X.length < 5 || Y.length < 5) return null;
    const x = axis(X), y = axis(Y); if (!x || !y) return null;
    const dt = (h.MEAS_DATE || '').match(/(\d+)-(\w{3})-(\d{4})\s+(\d+:\d+(?::\d+)?)/), n = Math.round(parseFloat(h.ENERGY));
    return { kind: 'mcc', e: n + (/^E/i.test(h.MODALITY) ? 'E' : h.FILTER === 'FFF' ? 'FFF' : 'X'), when: dt ? `${dt[3]}-${MON[dt[2].toUpperCase()]}-${dt[1].padStart(2, '0')} ${dt[4]}` : '', dev: h.LINAC || '',
      ssd: parseFloat(h.SSD) / 10, fs: `${parseFloat(h.FIELD_INPLANE) / 10} × ${parseFloat(h.FIELD_CROSSPLANE || h.FIELD_INPLANE) / 10}`, det: h.DETECTOR_NAME || h.DETECTOR || '', sn: h.DETECTOR_SN || '', X: x, Y: y };
  }

  /* 曲線頁：一個能量一頁，上面 X、下面 Y */
  function page(p, name, title) {
    return (pen, P) => {
      pen.page();
      const c = (r, g, b) => P.rgb(r / 255, g / 255, b / 255), navy = c(31, 58, 95), mute = c(85, 97, 110), grid = c(221, 220, 214), blue = c(31, 98, 178), pale = c(238, 244, 251), rule = c(201, 209, 219), T = (s, x, y, o) => pen.text(s, x, y, o);
      const x0 = 45, x1 = 550, f2 = v => v.toFixed(2), sg = v => (v > 0 ? '+' : '') + f2(v);
      T('平坦性及對稱性量測結果', x0, 58, { sz: 18, b: true, color: navy }); T(title, x1, 58, { sz: 12, al: 'r', color: mute });
      pen.rect(x0, 72, x1, 136, c(246, 248, 251)); pen.line(x0, 72, x1, 72, 1.6, navy); pen.line(x0, 136, x1, 136, .8, rule); pen.line(x0, 104, x1, 104, .5, rule);
      [['能量', p.e], ['量測時間', p.when.slice(0, 16).replace(/-/g, '.')], ['照野', p.fs + ' cm'], ['SSD', p.ssd + ' cm'], ['量測儀器', p.det || 'OCTAVIUS'], ['儀器序號', p.sn], ['量測原檔', name]].forEach(([a, b], i) => {
        const x = x0 + 12 + (i % 4) * 126, y = 72 + (i > 3 ? 32 : 0); T(a, x, y + 12, { sz: 9, color: mute });
        const w = i === 6 ? 236 : 118, z = Math.min(11.5, 11.5 * w / pen.width(b || ' ', 11.5)); T(b, x, y + 26, { sz: z });
      });
      [['X', 'X 軸 (Cross-plan)', p.X, 176], ['Y', 'Y 軸 (In-plan)', p.Y, 486]].forEach(([k, t, d, top]) => {
        const L = x0 + 32, R = 398, U = top + 12, D = top + 236, px = x => L + (x + 140) / 280 * (R - L), py = v => U + (120 - v) / 120 * (D - U);
        T(t, x0, top - 6, { sz: 13, b: true, color: navy });
        pen.rect(px(d.c - .8 * d.w), U, px(d.c + .8 * d.w), D, pale);
        for (let v = 0; v <= 120; v += 20) { pen.line(L, py(v), R, py(v), v ? .5 : .9, v ? grid : mute); T(String(v), L - 5, py(v) + 3, { sz: 9, al: 'r', color: mute }); }
        for (let x = -120; x <= 120; x += 40) { pen.line(px(x), D, px(x), D + 3.5, .7, mute); T(String(x), px(x), D + 14, { sz: 9, al: 'c', color: mute }); }
        d.p.forEach((q, i) => { if (i) pen.line(px(d.p[i - 1][0]), py(d.p[i - 1][1]), px(q[0]), py(q[1]), 1.4, blue); });
        T('離軸距離 (mm)', (L + R) / 2, D + 29, { sz: 10, al: 'c', color: mute });
        T('相對劑量 (%)', L, U - 3, { sz: 9, color: mute }); T('平坦性計算範圍（照野 80%）', px(d.c), py(50), { sz: 9.5, al: 'c', color: mute });
        const a = 418, w = x1 - a, big = (n, v, u, y) => { pen.rect(a, y, x1, y + 56, c(246, 248, 251)); T(n, a + 12, y + 17, { sz: 10, color: mute }); const r = T(v, a + 12, y + 43, { sz: 21, b: true }); T(u, r.x1 + 4, y + 43, { sz: 11, color: mute }); };
        const rows = p.e === '6FFF' ? [['3 cm 平均', f2(d.m3), '%'], ['8 cm 平均', f2(d.m8), '%'], ['對稱性', f2(d.sym), '%']] : [['平坦性', '±' + f2(d.flat), '%'], ['對稱性', f2(d.sym), '%']];
        rows.forEach(([n, v, u], i) => big(n, v, u, U + i * 62));
        const y = U + rows.length * 62 + 12; [['照野大小', f2((d.R - d.L) / 10) + ' cm'], ['中心偏移', sg(d.c) + ' mm']].forEach(([n, v], i) => { T(n, a + 12, y + i * 19, { sz: 10, color: mute }); T(v, x1 - 8, y + i * 19, { sz: 11, al: 'r' }); });
      });
      pen.line(x0, 790, x1, 790, .5, rule); T('由 BeamAdjust 量測原檔（.mcc）計算並繪圖。', x0, 804, { sz: 9.5, color: mute });
    };
  }
  root.MCC = { read, page };
  if (typeof module !== 'undefined') module.exports = root.MCC;
})(typeof window !== 'undefined' ? window : globalThis);
