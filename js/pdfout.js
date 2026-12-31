/* 產生 PDF：用程式畫表格，版面固定，不受瀏覽器列印設定影響。座標一律從紙張左上角算起，單位 pt。 */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), L2 = root.L2 || require('./l2.js'), PD = root.PD || require('./pd.js'), L1M = root.L1M || require('./l1.js'), L1Y = root.L1Y || require('./l1y.js'), L2Y = root.L2Y || require('./l2y.js');
  const H = 841.89, WID = 595.28;            // A4
  const LAT = c => c < 0x2E80 && !(c >= 0x2500 && c <= 0x27BF);

  /* ---------- 字型 ---------- */
  // load(path) 回傳 Uint8Array；罕用字分塊存放，用到才下載
  async function fonts(doc, load, text) {
    const f = {
      lat: await doc.embedFont(await load('serif.ttf'), { subset: true }),
      latb: await doc.embedFont(await load('serif-bold.ttf'), { subset: true }),
      kai: await doc.embedFont(await load('kai.ttf'), { subset: true }), ext: {}, lost: new Set()
    };
    const have = new Set(f.kai.getCharacterSet()), hl = new Set(f.lat.getCharacterSet());
    f.pick = (c, b) => {
      if (LAT(c) && hl.has(c)) return b ? f.latb : f.lat;
      if (have.has(c)) return f.kai;
      const x = f.ext[c >> 11]; return x && x.set.has(c) ? x.font : null;
    };
    for (const ch of new Set(text)) {
      const c = ch.codePointAt(0);
      if (c < 0x20 || (LAT(c) && hl.has(c)) || have.has(c)) continue;
      const k = c >> 11;
      if (!(k in f.ext) && ((c >= 0x3400 && c < 0x4DC0) || (c >= 0x4E00 && c < 0xA000))) {
        try { const font = await doc.embedFont(await load(`ext/kai-${(k << 11).toString(16)}.ttf`), { subset: true }); f.ext[k] = { font, set: new Set(font.getCharacterSet()) }; } catch (e) { f.ext[k] = null; }
      }
      if (!f.pick(c, false)) f.lost.add(ch);
    }
    return f;
  }

  /* ---------- 畫筆 ---------- */
  class Pen {
    constructor(P, doc, f) { this.P = P; this.doc = doc; this.f = f; this.pg = null; this.ink = P.rgb(0, 0, 0); }
    page() { this.pg = this.doc.addPage([WID, H]); return this; }
    // 標記：[b]粗體[/b]、[u]底線[/u]、_{下標}
    parse(s, b) {
      const out = []; let bold = !!b, u = false, i = 0; const re = /\[(\/?)([bu])\]|_\{([^}]*)\}/g; let m;
      const add = (t, sub) => { if (t) out.push({ t, b: bold, u, sub: !!sub }); };
      while ((m = re.exec(s))) { add(s.slice(i, m.index)); if (m[2] === 'b') bold = m[1] ? !!b : true; else if (m[2] === 'u') u = !m[1]; else add(m[3], true); i = re.lastIndex; }
      add(s.slice(i)); return out;
    }
    // 拆成同字型的小段
    runs(s, sz, b) {
      const out = [];
      this.parse(String(s), b).forEach(p => {
        const z = p.sub ? sz * .67 : sz;
        for (const ch of p.t) {
          const c = ch.codePointAt(0), font = this.f.pick(c, p.b) || this.f.kai, t = this.f.pick(c, p.b) ? ch : '〓', q = out[out.length - 1];
          if (q && q.font === font && q.b === p.b && q.u === p.u && q.sub === p.sub) q.t += t;
          else out.push({ font, t, b: p.b, u: p.u, sub: p.sub, z });
        }
      });
      out.forEach(r => { r.w = r.font.widthOfTextAtSize(r.t, r.z); });
      return out;
    }
    width(s, sz = 12, b) { return this.runs(s, sz, b).reduce((a, r) => a + r.w, 0); }
    // y 是基線位置
    text(s, x, y, { sz = 12, b = false, al = 'l', color } = {}) {
      const P = this.P, rs = this.runs(s, sz, b), w = rs.reduce((a, r) => a + r.w, 0), ink = color || this.ink;
      let cx = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x; const x0 = cx;
      rs.forEach(r => {
        const latin = r.font === this.f.lat || r.font === this.f.latb, fake = r.b && !latin;
        if (fake) this.pg.pushOperators(P.pushGraphicsState(), P.setTextRenderingMode(P.TextRenderingMode.FillAndOutline), P.setLineWidth(r.z * .02), P.setStrokingRgbColor(ink.red, ink.green, ink.blue));
        this.pg.drawText(r.t, { x: cx, y: H - y - (r.sub ? sz * .17 : 0), size: r.z, font: r.font, color: ink });
        if (fake) this.pg.pushOperators(P.popGraphicsState());
        if (r.u) this.line(cx, y + 2.2, cx + r.w, y + 2.2, .6);
        cx += r.w;
      });
      return { x0, x1: x0 + w };
    }
    line(x0, y0, x1, y1, w = .5, color) { this.pg.drawLine({ start: { x: x0, y: H - y0 }, end: { x: x1, y: H - y1 }, thickness: w, color: color || this.ink }); }
    rect(x0, y0, x1, y1, color) { this.pg.drawRectangle({ x: x0, y: H - y1, width: x1 - x0, height: y1 - y0, color }); }
    // 依寬度換行：中文逐字、英數整串不拆；句尾標點不放行首，左括號不放行尾
    wrap(s, w, sz, wide) {
      const W = wide || (t => this.width(t, sz));
      const CL = /^[，。；：、）」』％！？)\]]$/, OP = /^[（「『(\[]$/, out = [];
      String(s).split('\n').forEach(par => {
        let cur = [];
        (par.match(/[A-Za-z0-9_.,+\-±%()/:×~<>=]+|\s+|[^\sA-Za-z0-9]/g) || []).forEach(t => {
          if (!cur.length && !t.trim()) return;
          if (!cur.length || W(cur.join('') + t) <= w) { cur.push(t); return; }
          const next = [];
          if (CL.test(t)) do next.unshift(cur.pop()); while (cur.length > 1 && CL.test(next[0]));
          while (cur.length > 1 && OP.test(cur[cur.length - 1])) next.unshift(cur.pop());
          out.push(cur.join('').trimEnd()); cur = [...next, t].filter((x, i) => i || x.trim());
        });
        out.push(cur.join(''));
      });
      return out;
    }
  }

    const ymd = d => String(d || '').replace(/-/g, '.');

  async function open(env) {
    const { PDFLib: P, fontkit } = env, doc = await P.PDFDocument.create();
    doc.registerFontkit(fontkit);
    return { P, doc };
  }

  /* ================= 月報：照現行表單的座標畫，字、線、底色都不變，只填數字 ================= */
  const LEFT = new Set(['hosp', 'hosp2', 'dept', 'insp', 'rev', 'meter', 'pelec', 'chamber', 'ngas', 'T', 'P', 'ctp', 'date', 'flatdate', 'flatmore', 'note', 'ga', 'chsn', 'rt', 'rt2', 'rt3', 'formNo', 'formRev', 'chk.pass', 'chk.fail', 'stop.Y', 'stop.N', 'lock.Y', 'lock.N']);
  class Form {
    constructor(P, doc, f, mw) { Object.assign(this, { P, doc, f, mw }); this.names = new Map(); }
    page(F) {
      const { P } = this; this.F = F; this.pg = this.doc.addPage([F.w, F.h]); this.names.clear();
      const box = (r, c) => this.pg.drawRectangle({ x: r[0], y: F.h - r[3], width: r[2] - r[0], height: r[3] - r[1], color: c });
      F.f.forEach(([c, rs]) => rs.forEach(r => box(r, P.rgb(...c))));
      F.l.forEach(r => box(r, P.rgb(0, 0, 0)));
      F.d.forEach(([x0, y0, x1, y1, w]) => this.pg.drawLine({ start: { x: x0, y: F.h - y0 }, end: { x: x1, y: F.h - y1 }, thickness: w, dashArray: [w, w] }));
      F.t.forEach(t => this.run(t, t[7], t[8]));
    }
    font(k, c) {
      const f = this.f;
      if (k === 'K' || k === 'M') { if (c < 0x2000 && f.has.half.has(c)) return f.half; if (k === 'M' && f.has.sung.has(c)) return f.sung; return f.pick(c, false); }
      if (k === 'J' && f.has.sans.has(c)) return f.sans; if (k === 'JB' && f.has.sansb.has(c)) return f.sansb;
      if (k === 'TBI' && f.has.bi.has(c)) return f.bi;
      return f.pick(c, k === 'TB');
    }
    // 一個字在原表單裡佔多寬（相對於字級）
    adv(k, ch, font, z) {
      const c = ch.codePointAt(0);
      if (k === 'K' && c < 0x2000) return z / 2;
      if (k === 'M' && c < 0x80) return (this.mw[ch] || .474) * z;
      return font.widthOfTextAtSize(ch, z);
    }
    key(font) { if (!this.names.has(font)) this.names.set(font, this.pg.node.newFontDictionary(font.name, font.ref)); return this.names.get(font); }
    put(font, s, x, y, z, sx, skew, color, bold) {
      const P = this.P, c = color ? P.rgb(...color) : P.rgb(0, 0, 0);
      const ops = [P.pushGraphicsState(), P.setFillingRgbColor(c.red, c.green, c.blue)];
      if (bold) ops.push(P.setTextRenderingMode(P.TextRenderingMode.FillAndOutline), P.setLineWidth(z * .028), P.setStrokingRgbColor(c.red, c.green, c.blue));
      ops.push(P.beginText(), P.setFontAndSize(this.key(font), z), P.setTextMatrix(sx, 0, skew, 1, x, this.F.h - y), P.showText(font.encodeText(s)), P.endText(), P.popGraphicsState());
      this.pg.pushOperators(...ops);
    }
    // 照原座標印固定文字；xs 是每個字的 x，或是 [起點, 終點]
    run([k, z, y, b, color, , skew], s, xs, x1) {
      if (k === 'S') return this.symbol(s, xs, y, z);
      if (k === 'W1' || k === 'W2') return this.box(xs[0], y, z, k === 'W1' ? 'shadow' : s === '\uf052' || s === 'R' ? 'tick' : 'open');
      if (k[0] === 'T' || k === 'A') {                    // 英數整段一起印，寬度拉到跟原稿一樣
        let font = null, buf = ''; const segs = [];
        for (const ch of s) { const f = this.font(k, ch.codePointAt(0)) || this.f.kai; if (f !== font && buf) { segs.push([font, buf]); buf = ''; } font = f; buf += ch; }
        if (buf) segs.push([font, buf]);
        const w = segs.reduce((a, [f, t]) => a + f.widthOfTextAtSize(t, z), 0), q = (xs[1] - xs[0]) / w; let x = xs[0];
        segs.forEach(([f, t]) => { this.put(f, t, x, y, z, q, skew, color, false); x += f.widthOfTextAtSize(t, z) * q; });
        return;
      }
      [...s].forEach((ch, i) => {
        if (!ch.trim()) return;
        const c = ch.codePointAt(0);
        if (c === 0x25A1) return this.box(xs[i], y, z, 'square');
        const f = this.font(k, c); if (!f) return;
        const nat = f.widthOfTextAtSize(ch, z); let w = i + 1 < xs.length ? xs[i + 1] - xs[i] : this.adv(k, ch, f, z);
        let q = 1; if (c < 0x2000) q = Math.min(1.35, w / nat);
        if (c === 0xB1 || c === 0xD7) q = w / nat;
        this.put(f, ch, xs[i], y, z, q, skew, color, b);
      });
    }
    // 數字插槽：照原本的字型、字級、位置印；太長才縮字，不會超出格子
    slot(name, text) {
      const g = this.F.s[name]; if (!g) return;
      const s = String(text ?? ''); if (!s) return;
      const [k, z, y, b, color, sq, skew, at, room] = g, key = name.split('#')[0];
      if (/^(chk|stop|lock)\../.test(name)) return this.box(at[0], y, z, s, color);
      const fs = [...s].map(ch => [ch, this.font(k, ch.codePointAt(0)) || this.f.kai]);
      const ws = fs.map(([ch, f]) => this.adv(k, ch, f, z) * (k[0] === 'T' ? sq : 1)), w = ws.reduce((a, v) => a + v, 0);
      const cx = (at[0] + at[1]) / 2, left = LEFT.has(key);
      const max = left ? { rev: 38, insp: this.F.nm ? 150 : 66, chamber: 85, meter: 85, date: 90, chsn: 30 }[key] || 480 : room ? 2 * Math.min(cx - room[0], room[1] - cx) - 2 : Math.max(60, at[1] - at[0]);
      const q = Math.min(1, max / w); let x = left ? at[0] : cx - w * q / 2;
      fs.forEach(([ch, f], i) => {
        const nat = f.widthOfTextAtSize(ch, z), c = ch.codePointAt(0);
        if (ch.trim()) this.put(f, ch, x, y, z, (c < 0x2000 ? ws[i] / nat : 1) * q, skew, color, b && k === 'K');
        x += ws[i] * q;
      });
      return x;
    }
    symbol(s, xs, y, z) {                                // 分數線與乘號
      if (s[0] === '\uf0b4') return this.put(this.f.lat, '×', xs[0], y, z, (xs[1] - xs[0]) / this.f.lat.widthOfTextAtSize('×', z), 0, 0, false);
      this.pg.drawRectangle({ x: xs[0], y: this.F.h - y + z * .238, width: xs[1] - xs[0], height: z * .048, color: this.P.rgb(0, 0, 0) });
    }
    box(x, y, z, kind) {                                 // 勾選框，照 Wingdings 的樣子
      const P = this.P, k = z / 12, H = this.F.h, K = P.rgb(0, 0, 0), up = v => H - y + v * k;
      const fr = (a, b, w, t) => this.pg.drawRectangle({ x: x + a * k, y: up(b), width: w * k, height: w * k, borderColor: K, borderWidth: t * k });
      if (kind === 'square') return this.pg.drawRectangle({ x: x + z * .06, y: H - y - z * .1, width: z * .87, height: z * .87, borderColor: K, borderWidth: z * .045 });
      if (kind === 'solid') return this.pg.drawRectangle({ x: x + .9 * k, y: up(.3), width: 7.3 * k, height: 7.3 * k, color: K });
      if (kind === 'shadow') {                           // ❑ 右下有陰影
        this.pg.drawRectangle({ x: x + 1.9 * k, y: up(-.45), width: 7.9 * k, height: 7.9 * k, color: K });
        this.pg.drawRectangle({ x: x + 1.1 * k, y: up(.55), width: 7.5 * k, height: 7.5 * k, color: P.rgb(1, 1, 1), borderColor: K, borderWidth: .75 * k }); return;
      }
      fr(1.15, 0, 8.35, .62);
      if (kind === 'tick') {
        const pt = a => a.map(([u, v]) => `${x + u * k} ${-(up(v))}`).join(' L ');
        this.pg.drawSvgPath('M ' + pt([[2.5, 3.9], [3.3, 4.3], [4.55, 2.35], [8.3, 7.6], [8.75, 7.3], [4.75, .95], [4.3, .95]]) + ' Z', { x: 0, y: 0, color: K });
      }
    }
  }

  // 每個插槽要印的字。L2 與 L1 的寫法不同，各自照原表單
  function values(rep, vm, org) {
    const o = vm.o, v = { ...o }, d = String(rep.date || '').split('-'), hosp = String(org.hospital || ''), L1 = rep.m === 'L1';
    const kind = (on, off) => (on ? 'tick' : off), Y1 = rep.m === 'L1Y', Y2 = rep.m === 'L2Y';
    v.insp = rep.insp; v.rev = rep.rev; v.note = vm.note;
    v['chk.pass'] = kind(vm.total === 'pass', L1 ? 'open' : 'shadow'); v['chk.fail'] = kind(vm.total === 'fail', L1 ? 'square' : 'shadow');
    ['stop', 'lock'].forEach(k => { v[k + '.Y'] = kind(rep[k] === 'Y', 'open'); v[k + '.N'] = kind(rep[k] === 'N', L1 ? 'square' : 'open'); });
    const me = vm.info.meter, model = me ? (/unidos/i.test(me.model) ? (L1 ? 'PTW  UNIDOSE' : 'PTW UNIDOSE') : me.model) : '', sn = vm.info.chamber ? vm.info.chamber.sn : '';
    v.meter = model;
    if (Y1) {
      const cut = /醫院$/.test(hosp) ? hosp.length - 2 : hosp.length;
      v.hosp = hosp.slice(0, cut); v.hosp2 = hosp.slice(cut); v.dept = org.dept; [v.Y, v.M, v.D] = d; v.meter = me ? 'PTW T10008' : ''; v.chamber = sn ? `Farmer ${sn}` : '';
      v.T = o.T ? `(${o.T})` : '(    )'; v.P = o.P ? `( ${o.P})` : '(      )';
      v['chk.pass'] = vm.total === 'pass' ? 'solid' : 'shadow'; v['chk.fail'] = vm.total === 'fail' ? 'solid' : 'shadow';
      L1Y.PH.forEach(e => ['a', 'b'].forEach(k => { v[`b.t${k}_${e}`] = o[`p.t${k}_${e}`]; }));
      if (org.formNo) v.formNo = `編號：${String(org.formNo).replace(/-(QM)-/, '－$1－')}`; if (org.formRev) v.formRev = `最後修訂日期：${String(org.formRev).replace(/月(\d)日/, '月0$1日')}`;
    } else if (Y2) {
      const cut = /醫院$/.test(hosp) ? hosp.length - 2 : hosp.length;
      v.hosp = hosp.slice(0, cut); v.hosp2 = hosp.slice(cut); v.dept = org.dept; [v.Y, v.M, v.D] = d; v.chamber = sn ? `Farmer ${sn}` : '';
      v.T = o.T ? `( ${o.T})` : '(      )'; v.P = o.P ? `( ${o.P})` : '(      )';
      v['chk.pass'] = vm.total === 'pass' ? 'solid' : 'shadow'; v['chk.fail'] = vm.total === 'fail' ? 'solid' : 'shadow';
      L2Y.PH.forEach(e => ['a', 'b'].forEach(k => { v[`b.t${k}_${e}`] = o[`p.t${k}_${e}`]; }));
    } else if (L1) {
      v.hosp = [hosp, org.dept].filter(Boolean).join('   '); v.date = d.length === 3 ? `${d[0]} 年 ${d[1]}月 ${d[2]}日` : ''; v.chsn = sn; v.flatdate = o['b.flatdate'];
      const [d0, ...more] = String(v.flatdate).split(/、(?=\d{4}\.)/); if (more.length) { v.flatdate = d0; v.flatmore = more.map(t => t.replace(/^([\d.]+)（(.+)）$/, '；$2 為 $1')).join(''); }      // 只換了幾個能量：另一個日期印在「的基準值」後面的空位
      L1M.E.forEach(e => [0, 1, 2].forEach(i => { v[`r${i}.${e}`] = read(rep.r[e][i]); }));
      L1M.PH.forEach(e => [0, 1, 2].forEach(i => { v[`i5.${e}.${i}`] = read(rep.i5[e][i]); }));
      L1M.EL.forEach(e => [0, 1, 2].forEach(i => { v[`d80.${e}.${i}`] = read(rep.d80[e][i]); }));
    } else {
      const cut = /醫院$/.test(hosp) ? hosp.length - 2 : hosp.length;
      v.hosp = hosp.slice(0, cut); v.hosp2 = hosp.slice(cut); v.dept = org.dept; [v.Y, v.M, v.D] = d; v.chamber = sn ? `Farmar ${sn}` : '';
      v.T = o.T ? `(${o.T})` : '(    )'; v.P = o.P ? `( ${o.P})` : '(      )'; v.ga = '';
      L2.E.forEach(e => [0, 1, 2].forEach(i => { v[`r${i}.${e}`] = read(rep.r[e][i]); }));
      L2.PH.forEach(e => [0, 1, 2].forEach(i => { v[`p15.${e}.${i}`] = read(rep.p15[e][i]); }));
      L2.EL.forEach(e => { v['dm.' + e] = o['b.dep_' + e] ? `${o['b.dep_' + e]} mm` : ''; });
      L2.EL.forEach(e => { v['b.r80_' + e] = o['raw.r80_' + e]; });
      L2.VK.forEach(k => { v['b.v_' + k] = o['raw.v_' + k]; if (C.ok(C.num(rep.v[k].v)) && rep.v[k].t.every(t => String(t).trim() === '')) v['vm.' + k] = String(rep.v[k].v).trim(); });
      L2.E.forEach(e => { v['fd.' + e] = /X/.test(e) ? '10cm' : o['b.dep_' + e] ? `${o['b.dep_' + e]}mm` : ''; });
    }
    return v;
  }

  async function monthly(rep, vm, org, env, attach) {
    const { P, doc } = await open(env), L1 = rep.m === 'L1', Y1 = rep.m === 'L1Y', FM = env.forms, v = values(rep, vm, org); let pages = FM[rep.m.toLowerCase()];
    // L1 的 A2-11 從 2026 年 11 月起改成 SAD 100、深度 5 cm；之前的報告照當時的擺位印
    if (L1 && rep.date && rep.date < '2026-11-01') { const o = FM.l1rlf; pages = [pages[0], { ...pages[1], t: pages[1].t.map(t => (t[7] === 'SAD = 100cm' ? o[0] : t[7] === 'Depth = 5 cm' ? o[1] : t)) }]; }
    const f = await fonts(doc, env.load, JSON.stringify([v, pages.map(p => p.t.filter(t => !/^[SW]/.test(t[0])).map(t => t[7]))]) + '分析及評估（續）：編號最後修訂日期－');
    f.has = {};
    for (const [k, n] of [['half', 'half.ttf'], ['sung', 'sung.ttf'], ...(L1 ? [['sans', 'sans.ttf'], ['sansb', 'sans-bold.ttf'], ['bi', 'serif-bi.ttf']] : [])]) { f[k] = await doc.embedFont(await env.load(n), { subset: true }); f.has[k] = new Set(f[k].getCharacterSet()); }
    ['half', 'sung', 'sans', 'sansb', 'bi'].forEach(k => { f.has[k] = f.has[k] || new Set(); });
    const p = new Form(P, doc, f, FM.mw), pen = new Pen(P, doc, f);
    for (const F of pages) {
      p.page(F);
      Object.keys(F.s).forEach(k => { if (k !== 'note' && k !== 'ga') p.slot(k, v[k.split('#')[0]]); });
      if (v.flatmore && F.s.flatdate) { p.F = { ...F, s: { flatmore: [...F.s.flatdate.slice(0, 7), [286.6, 286.6]] } }; p.slot('flatmore', v.flatmore); p.F = F; }
      if (F.s.ga) angle(p, F.s.ga, String(rep.ga));
      if (L1 && F === pages[0] && FM.ctp) { const [a, b, c, d] = FM.ctpAt, im = await doc.embedPng('data:image/png;base64,' + FM.ctp); p.pg.drawImage(im, { x: a, y: F.h - d, width: c - a, height: d - b }); }
      if (F.s.note) (rep.m === 'L2Y' ? note2 : note)(p, pen, F, v.note, rep.m);
    }
    /* --- 附件：照順序接在後面 --- */
    for (const a of attach || []) {
      if (a.draw) { a.draw(pen, P); continue; }
      const src = await P.PDFDocument.load(a.bytes, { ignoreEncryption: true });
      (await doc.copyPages(src, a.pages)).forEach(g => doc.addPage(g));
    }
    doc.setTitle(`${/Y$/.test(rep.m) ? rep.m.slice(0, 2) + ' 年度品保' : rep.m + ' 月報'} ${ymd(rep.date)}`); doc.setProducer('QA'); doc.setCreator('QA');
    return { bytes: await doc.save(), pages: doc.getPageCount(), lost: [...f.lost] };
  }
  // A2-18 的 G0 / G90 / G180 / G270：量的那個角度粗體加底線
  function angle(p, g, ga) {
    const [, z, y, , , , , at] = g; let x = at[0];
    ['0', '90', '180', '270'].forEach((a, i) => {
      if (i) { p.put(p.f.lat, ' / ', x, y, z, 1, 0, 0, false); x += p.f.lat.widthOfTextAtSize(' / ', z); }
      const f = a === ga ? p.f.latb : p.f.lat, s = 'G' + a, w = f.widthOfTextAtSize(s, z); p.put(f, s, x, y, z, 1, 0, 0, false);
      if (a === ga) p.pg.drawRectangle({ x, y: p.F.h - 479.95, width: w, height: 1.2, color: p.P.rgb(0, 0, 0) });
      x += w;
    });
  }
  // 分析及評估：一行就跟原表單一樣；寫得長才往下接，還不夠才加一頁
  function note(p, pen, F, text, m) {
    const L1 = m === 'L1', Y1 = m === 'L1Y';
    const g = F.s.note, [k, z] = g, x0 = g[7][0], P = p.P, black = P.rgb(0, 0, 0), lh = L1 ? 8.28 : Y1 ? 22 : 20, end = L1 ? 498 : Y1 ? 795 : 790;
    const right = L1 ? 551 : 536, w = right - x0, wide = s => [...s].reduce((a, ch) => a + p.adv(k, ch, p.font(k, ch.codePointAt(0)) || p.f.kai, z), 0);
    let y = g[2], left = x0;
    pen.wrap(text, w, z, wide).forEach((s, i) => {
      if (y > end) {
        p.pg = p.doc.addPage([F.w, F.h]); p.names.clear(); y = 90; left = x0;
        const t = [...'分析及評估（續）：'], xs = t.map((_, n) => x0 + n * z); p.run(['K', z, y, 0, 0, 1, 0], t.join(''), xs); y += lh * 1.4;
      }
      let x = left; const at = [...s].map(ch => { const q = x; x += p.adv(k, ch, p.font(k, ch.codePointAt(0)) || p.f.kai, z); return q; });
      p.run([k, z, y, 0, 0, 1, 0], s, at);
      if (!L1 && s) p.pg.drawRectangle({ x: 56.64, y: F.h - y - (Y1 ? 2.65 : 2.64), width: x - 56.64, height: .6, color: black });
      y += lh;
    });
  }
  // L2 年度：第一行接在「分析及評估：」後面，之後從左邊開始，每一行都有底線
  function note2(p, pen, F, text) {
    const [k, z, y0] = F.s.note, first = F.s.note[7][0], x0 = 56.64, right = 538.7, black = p.P.rgb(0, 0, 0), lh = 27.36, B = '\u0001';
    const of = ch => p.font(LAT(ch.codePointAt(0)) ? 'T' : k, ch.codePointAt(0)) || p.f.kai, adv = ch => (ch === B ? first - x0 : of(ch).widthOfTextAtSize(ch, z)), wide = s => [...s].reduce((a, ch) => a + adv(ch), 0);
    let y = y0; const l = pen.wrap(B + text, right - x0, z, wide);
    l.forEach((s, i) => {
      if (y > 795) {
        p.pg = p.doc.addPage([F.w, F.h]); p.names.clear(); y = 90; const t = [...'分析及評估（續）：']; p.run(['K', 12, y, 0, 0, 1, 0], t.join(''), t.map((_, n) => x0 + n * 12)); y += lh * 1.2;
      }
      let x = i ? x0 : first; const a = x; [...s.replace(B, '')].forEach(ch => { const f = of(ch); if (ch.trim()) p.put(f, ch, x, y, z, 1, 0, 0, false); x += adv(ch); });
      const end = i === l.length - 1 ? 551.5 : Math.min(right, x + z); if (s.replace(B, '')) p.pg.drawRectangle({ x: a, y: F.h - y - (i === l.length - 1 ? 2.44 : 2.95), width: end - a, height: .65, color: black });
      y += lh;
    });
  }
  // 讀數至少印兩位小數；填了三位就照填的印
  function read(v) { const n = C.num(v); return C.ok(n) ? n.toFixed(Math.min(4, Math.max(2, (String(v).split('.')[1] || '').length))) : ''; }

  /* ================= Point dose 1 頁 ================= */
  async function point(d, vm, org, env) {
    const { P, doc } = await open(env), o = vm.o, M = PD.MACH[d.m], me = vm.meter, ck = vm.chamber;
    const f = await fonts(doc, env.load, JSON.stringify([d, o, org])), p = new Pen(P, doc, f); p.page();
    const c = (r, g, b) => P.rgb(r / 255, g / 255, b / 255), navy = c(31, 58, 95), mute = c(85, 97, 110), rule = c(196, 204, 214), pale = c(244, 247, 251), good = c(23, 107, 63), no = c(179, 32, 31), white = c(255, 255, 255);
    const x0 = 48, x1 = 547, W = x1 - x0, T = (s, x, y, q) => p.text(s, x, y, q), fit = (s, x, y, w, q = {}) => T(s, x, y, { ...q, sz: Math.min(q.sz || 12, (q.sz || 12) * w / Math.max(1, p.width(s || '', q.sz || 12, q.b))) });

    T('Point Dose 量測報告', x0, 62, { sz: 20, b: true, color: navy }); T([org.hospital, org.dept].filter(Boolean).join('　'), x1, 60, { sz: 12, al: 'r' }); p.line(x0, 74, x1, 74, 1.6, navy);
    // 病人與計畫：小標在上、內容在下，不畫格子
    const col = [0, 118, 236, 398];
    [[['病歷號', d.pid], ['姓名', d.pname], ['計畫名稱', d.plan], ['量測日期', ymd(d.date)]], [['機器', M.name], ['能量', d.e], ['假體', d.phantom], ['量測點', d.point]]].forEach((r, i) => r.forEach(([a, v], k) => {
      const x = x0 + col[k], y = 96 + i * 42, w = (col[k + 1] || W) - col[k] - 10; T(a, x, y, { sz: 10, color: mute }); fit(v || '', x, y + 17, w, { sz: 13 });
    }));
    // 結果：一眼看到誤差和判定
    const ry = 178, rh = 74, tone = vm.res === 'fail' ? no : vm.res === 'pass' ? good : mute; p.rect(x0, ry, x1, ry + rh, pale); p.rect(x0, ry, x0 + 4, ry + rh, tone);
    T('合計誤差', x0 + 20, ry + 22, { sz: 11, color: mute }); const e = T(o.sum.err || '—', x0 + 20, ry + 55, { sz: 30, b: true }); if (o.sum.err) T('%', e.x1 + 4, ry + 55, { sz: 15 });
    [['實測劑量', o.sum.dose, 'cGy', 172], ['TPS 劑量', o.sum.tps, 'cGy', 274], ['容許值', o.tol ? '±' + o.tol : '', '%', 376]].forEach(([a, v, u, x]) => { T(a, x0 + x, ry + 22, { sz: 11, color: mute }); const r = T(v || '—', x0 + x, ry + 52, { sz: 17 }); if (v) T(u, r.x1 + 3, ry + 52, { sz: 11, color: mute }); });
    if (vm.res) { p.rect(x1 - 70, ry + 22, x1 - 14, ry + 52, tone); T(vm.res === 'pass' ? '合格' : '不合格', x1 - 42, ry + 42.5, { sz: 15, b: true, al: 'c', color: white }); }
    // 讀數表：只留橫線
    const nb = d.beams.length, h = nb > 14 ? 16 : nb > 10 ? 19 : 23, z = nb > 14 ? 11 : 12; let y = 278;
    const cx = [x0 + 145, x0 + 199, x0 + 253, x0 + 307, x0 + 366, x0 + 428, x1 - 24];
    p.rect(x0, y, x1, y + 34, navy); T('射束', x0 + 10, y + 21, { sz: 12, color: white });
    [['讀數 1', 'nC'], ['讀數 2', 'nC'], ['讀數 3', 'nC'], ['平均', 'nC'], ['實測', 'cGy'], ['TPS', 'cGy'], ['誤差', '%']].forEach(([a, u], i) => { T(a, cx[i], y + 15, { sz: 11.5, al: 'c', color: white }); T(u, cx[i], y + 28, { sz: 9.5, al: 'c', color: white }); });
    y += 34;
    d.beams.forEach((q, i) => { const b = y + h / 2 + 4; fit(q.n || '', x0 + 10, b, 100, { sz: z }); [read(q.r[0]), read(q.r[1]), read(q.r[2]), o.beams[i].avg, o.beams[i].dose, o.beams[i].tps, o.beams[i].err].forEach((v, k) => T(v, cx[k], b, { sz: z, al: 'c' })); y += h; p.line(x0, y, x1, y, .5, rule); });
    if (nb > 1) { p.rect(x0, y, x1, y + h, pale); const b = y + h / 2 + 4; T('合計', x0 + 10, b, { sz: z, b: true }); [[4, o.sum.dose], [5, o.sum.tps], [6, o.sum.err]].forEach(([k, v]) => T(v, cx[k], b, { sz: z, b: true, al: 'c' })); y += h; }
    p.line(x0, y, x1, y, 1.2, navy);
    T('誤差 = (實測 − TPS) ÷ TPS × 100%，以合計判定。', x0, y + 16, { sz: 10, color: mute });
    // 備註
    y += 44; T('備註', x0, y, { sz: 11, color: mute }); (d.memo ? p.wrap(d.memo, W - 40, 12) : ['']).slice(0, 4).forEach(s => { T(s, x0 + 40, y); p.line(x0 + 36, y + 5, x1, y + 5, .5, rule); y += 20; });
    // 簽名
    const sy = Math.max(y + 22, 716); [['量測人員簽名', d.by, x0], ['覆核人員簽名', d.rev, x0 + 262]].forEach(([a, v, x]) => { T(a, x, sy, { sz: 12 }); p.line(x + 80, sy + 5, x + 237, sy + 5, .7); T(v || '', x + 158, sy, { sz: 13, al: 'c' }); });
    // 儀器與修正因子：小字三行放頁尾，需要查核時看得到就好
    const g = sy + 30, day = q => (q ? `（${ymd(q.date)}）` : ''), sm = { sz: 9.5, color: mute }; p.line(x0, g, x1, g, .5, rule);
    const L1 = d.m === 'L1', dot = '　';
    [[me ? `靜電計 ${me.model} ${me.sn}` : '靜電計', `P_{elec} ${o.pelec}${day(me)}`, ck ? `游離腔 ${ck.model} ${ck.sn}` : '游離腔', `${L1 ? 'N_{D,W}' : 'N_{gas}'} ${o.fac} cGy/nC${day(ck)}`],
      [`溫度 ${o.T} °C`, `氣壓 ${o.P} mmHg`, `C_{tp} ${o.ctp}`, ...(L1 ? [`k_{Q} ${o.kq}`, `CF ${o.cf}`, `固態水修正 ${o.sw}`] : [`C_{λ} ${o.cl}`]), `1 nC = ${o.k} cGy`],
      [`${M.proto}：` + (L1 ? `實測劑量 = 讀數 × C_{tp} × P_{elec} × CF${d.sw === 'Y' ? ' ÷ 固態水修正' : ''}，CF = N_{D,W} × k_{Q} × P_{ion} × P_{pol}` : '實測劑量 = 讀數 × C_{tp} × P_{elec} × N_{gas} × C_{λ}')]
    ].forEach((r, i) => fit(r.join(dot), x0, g + 15 + i * 14, W, sm));
    doc.setTitle(`Point dose ${M.name} ${ymd(d.date)}`); doc.setProducer('QA'); doc.setCreator('QA');
    return { bytes: await doc.save(), pages: doc.getPageCount(), lost: [...f.lost] };
  }

  root.PdfOut = { monthly, point, values };
  if (typeof module !== 'undefined') module.exports = root.PdfOut;
})(typeof window !== 'undefined' ? window : globalThis);
